-- "Directly in the room": a thing stands on its own in a room (not inside anything). Items with no home and no tick are "Needs a home".
alter table app.things add column if not exists in_room boolean not null default false;

-- a thing inside something is not directly in the room
create or replace function app.things_inroom() returns trigger language plpgsql as $$
begin
  if coalesce(new.inside, '') <> '' then new.in_room := false; end if;
  return new;
end $$;
drop trigger if exists things_inroom on app.things;
create trigger things_inroom before insert or update on app.things for each row execute function app.things_inroom();

-- what already stands on its own: every top-level thing that isn't a fixture, plus the empty ones that went back to items
update app.things set in_room = true where kind = 'place' and not fixture and coalesce(inside, '') = '';
update app.things set in_room = true where kind = 'item' and coalesce(inside, '') = ''
  and (room, name) in (('Curie House Room','Curie House Flag'),('Fleming House Room','FLM Coffee table'),('Fleming House Room','FLM Sofa'),
    ('MedSoc Room','El Print Boxes'),('Music Room','Plastic Cabinet'),('WLT House Room','WLT Coffee table'),('WLT House Room','WLT Sofa'));

create or replace view app.items as
  select id, owner as body, name, added, qty, room, legacy_location as location, notes as remarks, photo as photo_url,
         description, inside as loc_code, updated_at, code, in_room
  from app.things t where kind = 'item';
create or replace view app.locations as
  select code, id as ord, name, room, inside,
         case when holds then owner else 'Not storage' end as assigned,
         contact, shared, notes, icon, qty, counted, added, photo, updated_at, holds, owner, fixture, in_room
  from app.things t where kind = 'place';

-- a container that empties goes back to an item, still in the room if that is where it was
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

do $$
declare d text; d2 text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'clean_item';
  d2 := replace(d, E'  return out;\nend', E'  if p ? ''inRoom'' then out := out || jsonb_build_object(''inRoom'', coalesce(p->>''inRoom'', '''') in (''true'', ''Y'', ''y'', ''1'')); end if;\n  return out;\nend');
  if d2 = d then raise exception 'clean_item patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'add_item_core';
  d2 := replace(d, E'  perform app.audit(p_email, ''ADD'', nid, null,', E'  if (it->>''inRoom'') = ''true'' and coalesce(code, '''') = '''' then\n    if not app.governs_room(p_email, it->>''room'') then perform app.fail(''Only the body in charge of '' || (it->>''room'') || '' (or an admin) can place something directly in the room.''); end if;\n    update app.things set in_room = true where id = nid;\n  end if;\n  perform app.audit(p_email, ''ADD'', nid, null,');
  if d2 = d then raise exception 'add_item_core patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'update_item_core';
  d2 := replace(d, E'  perform app.audit(p_email, ''UPDATE'', ex.id, before,', E'  if it ? ''inRoom'' then\n    if (it->>''inRoom'') = ''true'' and coalesce(code, '''') = '''' then\n      if not app.governs_room(p_email, it->>''room'') then perform app.fail(''Only the body in charge of '' || (it->>''room'') || '' (or an admin) can place something directly in the room.''); end if;\n      update app.things set in_room = true where id = ex.id;\n    else\n      update app.things set in_room = false where id = ex.id;\n    end if;\n  end if;\n  perform app.audit(p_email, ''UPDATE'', ex.id, before,');
  if d2 = d then raise exception 'update_item_core patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'get_data';
  d2 := replace(d, '''code'', i.code,', '''code'', i.code, ''inRoom'', i.in_room,');
  if d2 = d then raise exception 'get_data patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'locations_for_client';
  d2 := replace(d, '''holds'', l.holds, ''fixture'', l.fixture,', '''holds'', l.holds, ''fixture'', l.fixture, ''inRoom'', l.in_room,');
  if d2 = d then raise exception 'locations_for_client patch did not apply'; end if;
  execute d2;
end $$;
