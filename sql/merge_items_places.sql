-- Items and counted places become one list: every thing that is not a fixture is an item (a container is an item with things inside it).
-- `kind` stays only as an internal flag kept up to date by triggers; nothing outside the database should rely on it.

-- every thing needs an owner: nested containers that followed their parent now say so; the rest are Communal (what the list already showed)
do $$
declare n int := 1; g int := 0;
begin
  while n > 0 and g < 10 loop
    update app.things t set owner = nullif(a.owner, '')
      from app.things a
      where not t.fixture and t.kind = 'place' and coalesce(t.owner, '') = '' and coalesce(t.inside, '') <> '' and a.code = t.inside and coalesce(a.owner, '') <> '';
    get diagnostics n = row_count; g := g + 1;
  end loop;
  update app.things set owner = 'Communal' where not fixture and coalesce(owner, '') = '';
end $$;

create or replace function app.thing_within(p_code text, p_anc text) returns boolean language plpgsql stable as $$
declare cur text := p_code; g int := 0;
begin
  while coalesce(cur, '') <> '' and g < 20 loop
    if cur = p_anc then return true; end if;
    select inside into cur from app.things where code = cur;
    g := g + 1;
  end loop;
  return false;
end $$;

create or replace view app.items as
  select id, owner as body, name, added, qty, room, legacy_location as location, notes as remarks, photo as photo_url,
         description, inside as loc_code, updated_at, code, in_room
  from app.things t where not fixture;

create or replace function app.items_view_write() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    insert into app.things (id, kind, owner, name, added, qty, room, legacy_location, notes, photo, description, inside, counted, updated_at)
    values (coalesce(new.id, nextval(pg_get_serial_sequence('app.things', 'id'))), 'item', coalesce(new.body, ''), coalesce(new.name, ''), coalesce(new.added, ''),
      coalesce(new.qty, 0), coalesce(new.room, ''), coalesce(new.location, ''), coalesce(new.remarks, ''), coalesce(new.photo_url, ''),
      coalesce(new.description, ''), coalesce(new.loc_code, ''), true, coalesce(new.updated_at, now()))
    returning id into new.id;
    return new;
  elsif tg_op = 'UPDATE' then
    update app.things set owner = coalesce(new.body, ''), name = coalesce(new.name, ''), added = coalesce(new.added, ''), qty = coalesce(new.qty, 0),
      room = coalesce(new.room, ''), legacy_location = coalesce(new.location, ''), notes = coalesce(new.remarks, ''), photo = coalesce(new.photo_url, ''),
      description = coalesce(new.description, ''), inside = coalesce(new.loc_code, ''), updated_at = new.updated_at
    where id = old.id and not fixture;
    return new;
  else
    delete from app.things where id = old.id and not fixture;
    return old;
  end if;
end $$;

do $$
declare d text; d2 text;
begin
  -- editing an item that holds things: it can't leave its room or be put inside itself
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'update_item_core';
  d2 := replace(d, E'  before := app.item_obj(ex);\n  update app.items set body',
    E'  if coalesce(ex.code, '''') <> '''' then\n    if (it->>''room'') <> ex.room and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail(''Take what is inside "'' || ex.name || ''" out before moving it to another room.''); end if;\n    if coalesce(code, '''') <> '''' and (code = ex.code or app.thing_within(code, ex.code)) then perform app.fail(''"'' || ex.name || ''" can''''t be put inside itself.''); end if;\n  end if;\n  before := app.item_obj(ex);\n  update app.items set body');
  if d2 = d then raise exception 'update_item_core patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'assign_items';
  d2 := replace(d, E'    work := work || ex;\n',
    E'    if coalesce(ex.code, '''') <> '''' then\n      if new_room <> ex.room and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail(''Take what is inside "'' || ex.name || ''" out before moving it to another room.''); end if;\n      if v_code <> '''' and (v_code = ex.code or app.thing_within(v_code, ex.code)) then perform app.fail(''"'' || ex.name || ''" can''''t be put inside itself.''); end if;\n    end if;\n    work := work || ex;\n');
  if d2 = d then raise exception 'assign_items patch did not apply'; end if;
  execute d2;

  -- a thing with things inside it can't be deleted
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'delete_item';
  d2 := replace(d, E'  delete from app.items where id = ex.id;',
    E'  if coalesce(ex.code, '''') <> '''' and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail(''"'' || ex.name || ''" still has things inside it. Move or delete them first.''); end if;\n  delete from app.items where id = ex.id;');
  if d2 = d then raise exception 'delete_item patch did not apply'; end if;
  execute d2;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'bulk_edit';
  d2 := replace(d, E'      delete from app.items where id = ex.id;',
    E'      if coalesce(ex.code, '''') <> '''' and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail(''"'' || ex.name || ''" still has things inside it. Move or delete them first.''); end if;\n      delete from app.items where id = ex.id;');
  if d2 = d then raise exception 'bulk_edit patch did not apply'; end if;
  execute d2;
end $$;

-- the stand-alone quantity action is no longer needed: a counted thing is an item now
do $$
declare d text; d2 text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'api';
  d2 := replace(d, E'    when ''SET_THING_QTY''          then app.set_thing_qty(email, pl->>''code'', (pl->>''qty'')::int, rid)\n', '');
  if d2 = d then raise exception 'api patch did not apply'; end if;
  execute d2;
end $$;
drop function if exists app.set_thing_qty(text, text, int, text);
