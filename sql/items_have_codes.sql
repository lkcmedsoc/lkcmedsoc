-- Every item has a code, so any item can hold other items. A container is just an item with something inside:
-- the first thing put inside turns it into a container on the server (no client-side conversion), and the last one leaving turns it back.
-- Fixtures stay separate.

-- new codes must be unique across all things, not only places
create or replace function app.new_loc_code() returns text language plpgsql as $$
declare chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; i int; t int := 0;
begin
  while t < 50 loop
    c := 'L-';
    for i in 1..5 loop c := c || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
    if not exists (select 1 from app.things where code = c) then return c; end if;
    t := t + 1;
  end loop;
  perform app.fail('Couldn''t make a new code. Try again.');
  return null;
end $$;

-- items get a code when they are created
create or replace function app.things_code() returns trigger language plpgsql as $$
begin
  if new.kind = 'item' and coalesce(new.code, '') = '' then new.code := app.new_loc_code(); end if;
  return new;
end $$;
drop trigger if exists things_code on app.things;
create trigger things_code before insert on app.things for each row execute function app.things_code();

update app.things set code = app.new_loc_code() where kind = 'item' and coalesce(code, '') = '';

-- the item list carries each item's code
create or replace view app.items as
  select id, owner as body, name, added, qty, room, legacy_location as location, notes as remarks, photo as photo_url,
         description, inside as loc_code, updated_at, code
  from app.things t where kind = 'item';

-- an item turned into a container keeps its code; a container turned back keeps it too
create or replace function app.flip_item_to_place(p_id bigint, p_code text) returns text language plpgsql as $$
declare c text := upper(app.s(p_code)); cur text;
begin
  select code into cur from app.things where id = p_id and kind = 'item';
  if not found then perform app.fail('This item was changed by someone else. Please refresh and try again.'); end if;
  if c = '' then c := coalesce(nullif(cur, ''), app.new_loc_code()); end if;
  if exists (select 1 from app.things t where t.code = c and t.id <> p_id) then perform app.fail('That code is already used. Try again.'); end if;
  update app.things set kind = 'place', code = c, counted = true where id = p_id and kind = 'item';
  return c;
end $$;

-- putting something inside an item makes that item a container (the person must be able to edit the item)
create or replace function app.ensure_container(p_email text, p_code text) returns void language plpgsql as $$
declare t app.things;
begin
  if coalesce(p_code, '') = '' then return; end if;
  select * into t from app.things where code = upper(p_code) and kind = 'item';
  if not found then return; end if;
  if not app.can_edit_item(p_email, t.owner, t.room) then
    perform app.fail('You can''t put things inside "' || t.name || '". ' || app.who_edits(t.owner, t.room));
  end if;
  update app.things set kind = 'place', counted = true where id = t.id;
end $$;

-- when the last thing leaves a container it is an item again (keeps its code)
create or replace function app.settle_container(p_code text) returns void language plpgsql as $$
declare t app.things; own text; cur text; g int := 0;
begin
  if coalesce(p_code, '') = '' then return; end if;
  select * into t from app.things where code = p_code and kind = 'place';
  if not found or t.fixture or not t.counted then return; end if;
  if exists (select 1 from app.things c where c.inside = p_code) then return; end if;
  if exists (select 1 from app.rooms r where r.name = t.room and r.layout->'things' ? p_code) then return; end if;
  if coalesce(t.shared, '') <> '' or coalesce(t.contact, '') <> '' then return; end if;
  own := nullif(t.owner, ''); cur := t.inside;
  while own is null and coalesce(cur, '') <> '' and g < 12 loop
    select nullif(x.owner, ''), x.inside into own, cur from app.things x where x.code = cur;
    g := g + 1;
  end loop;
  if own is null or not exists (select 1 from app.bodies b where b.name = own) then return; end if;
  update app.things set kind = 'item', owner = own where id = t.id;
end $$;

-- patch the three functions that look a destination code up
do $$
declare d text; d2 text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'check_placement';
  d2 := replace(d, E'  if v_code = upper(app.s(p_existing)) then return v_code; end if;\n', E'  if v_code = upper(app.s(p_existing)) then return v_code; end if;\n  perform app.ensure_container(p_email, v_code);\n');
  if d2 = d then raise exception 'check_placement patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'assign_items';
  d2 := replace(d, E'  if v_code <> '''' then\n    select l.room into dest_room', E'  if v_code <> '''' then perform app.ensure_container(p_email, v_code); end if;\n  if v_code <> '''' then\n    select l.room into dest_room');
  if d2 = d then raise exception 'assign_items patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'get_data';
  d2 := replace(d, '''rowIndex'', i.id,', '''rowIndex'', i.id, ''code'', i.code,');
  if d2 = d then raise exception 'get_data patch did not apply'; end if;
  execute d2;
end $$;
