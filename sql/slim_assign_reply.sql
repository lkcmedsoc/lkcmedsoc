-- ASSIGN_ITEMS can reply with only the items it changed ({slim:true, items:[...]}) when the client sends
-- payload.slim = true. Everything else (and duplicate retries) still replies with the full inventory.
-- app.get_data builds its items through app.items_for_client(email, null), so the two shapes can't drift.
create or replace function app.items_for_client(p_email text, p_ids bigint[]) returns jsonb
language plpgsql as $f$
declare
  anon boolean := coalesce(p_email, '') = '';
  sup boolean := app.is_super(p_email);
  own text[]; child text[]; gr text[];
begin
  select coalesce(array_agg(name) filter (where ub.own), '{}'), coalesce(array_agg(name) filter (where ub.child), '{}')
    into own, child from app.user_bodies(p_email) ub;
  select coalesce(array_agg(g), '{}') into gr from app.governed_rooms(p_email) g;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'rowIndex', i.id, 'code', i.code, 'inRoom', i.in_room, 'body', i.body, 'name', i.name, 'date', i.added, 'qty', i.qty, 'room', i.room,
      'location', i.location, 'remarks', i.remarks, 'photoUrl', i.photo_url, 'description', i.description,
      'locCode', upper(i.loc_code),
      'updated', to_char(i.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'canEdit', (not anon) and (sup or i.body = any (own) or coalesce(b.parent, '') = any (child) and coalesce(b.parent, '') <> '' or i.room = any (gr))
    ) order by i.id)
    from app.items i left join app.bodies b on b.name = i.body where p_ids is null or i.id = any (p_ids)), '[]'::jsonb);
end $f$;

do $$
declare d text; d2 text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'assign_items';
  d2 := d;
  if position('chg bigint[]' in d2) = 0 then
    d2 := replace(d2, E'i int;\nbegin', E'i int; chg bigint[] := ''{}'';\nbegin');
    d2 := replace(d2, 'update app.items set room = wr[i], loc_code = v_code where id = w.id;', 'update app.items set room = wr[i], loc_code = v_code where id = w.id; chg := chg || w.id;');
    d2 := replace(d2, E'  perform app.mark_request(p_email, p_rid);\n  return app.get_data(p_email);', E'  perform app.mark_request(p_email, p_rid);\n  if coalesce(current_setting(''app.slim'', true), '''') = ''1'' then\n    return jsonb_build_object(''slim'', true, ''items'', app.items_for_client(p_email, chg));\n  end if;\n  return app.get_data(p_email);');
    if d2 = d or position('app.slim' in d2) = 0 or position('chg := chg' in d2) = 0 or position('chg bigint[]' in d2) = 0 then raise exception 'assign_items patch did not apply'; end if;
    execute d2;
  end if;
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'api';
  if position('app.slim' in d) = 0 then
    d2 := replace(d, E'  perform pg_advisory_xact_lock(7101);\n  return case p_action\n', E'  perform pg_advisory_xact_lock(7101);\n  perform set_config(''app.slim'', case when p_action = ''ASSIGN_ITEMS'' and pl->>''slim'' = ''true'' then ''1'' else '''' end, true);\n  return case p_action\n');
    if d2 = d then raise exception 'api patch did not apply'; end if;
    execute d2;
  end if;
end $$;

-- get_data uses the shared function (checked: md5 of its items unchanged for admin and guest).
do $$
declare d text; d2 text; a int;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='get_data';
  if position('items_for_client' in d) > 0 then return; end if;
  a := position('  select coalesce(jsonb_agg(jsonb_build_object(' || E'\n' || '      ''rowIndex''' in d);
  if a = 0 then raise exception 'get_data markers not found'; end if;
  d2 := substr(d, 1, a - 1) || '  items_j := app.items_for_client(p_email, null);' || substr(d, position('left join app.bodies b on b.name = i.body;' in d) + length('left join app.bodies b on b.name = i.body;'));
  execute d2;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Slim replies for the other item writes (ADD_ITEM, UPDATE_ITEM, DELETE_ITEM, MOVE_OUT, BULK_EDIT),
-- only when the client asks (payload.slim = true) and only when nothing touched is itself a place;
-- otherwise the full inventory comes back exactly as before. A slim reply is {slim, items, gone}.
create or replace function app.slim_on() returns boolean language sql stable as
$$ select coalesce(current_setting('app.slim', true), '') = '1' $$;

create or replace function app.slim_reply(p_email text, p_ids bigint[], p_gone bigint[]) returns jsonb
language plpgsql as $f$
begin
  if not app.slim_on() then return null; end if;
  -- an item that is also a place (its code is in app.locations) changes the locations list: send everything
  if exists (select 1 from app.items i where i.id = any (p_ids) and exists (select 1 from app.locations l where l.code = i.code)) then return null; end if;
  return jsonb_build_object('slim', true, 'items', app.items_for_client(p_email, p_ids), 'gone', to_jsonb(p_gone));
end $f$;

create or replace function pg_temp._patch(d text, a text, b text) returns text language plpgsql as $f$
begin
  if position(a in d) = 0 then raise exception 'patch anchor not found: %', left(a, 60); end if;
  return replace(d, a, b);
end $f$;

do $$
declare d text;
begin
  -- assign_items: same gate as the rest
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='assign_items';
  if position('slim_reply' in d) = 0 then
    d := pg_temp._patch(d, 'chg bigint[] := ''{}'';', 'chg bigint[] := ''{}''; sl jsonb;');
    d := pg_temp._patch(d, E'  if coalesce(current_setting(''app.slim'', true), '''') = ''1'' then\n    return jsonb_build_object(''slim'', true, ''items'', app.items_for_client(p_email, chg));\n  end if;',
      E'  sl := app.slim_reply(p_email, chg, ''{}''::bigint[]);\n  if sl is not null then return sl; end if;');
    execute d;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='move_out';
  if position('slim_reply' in d) = 0 then
    d := pg_temp._patch(d, 'declare ex app.items; allowed boolean; c text;', 'declare ex app.items; allowed boolean; c text; sl jsonb;');
    d := pg_temp._patch(d, E'  return app.get_data(p_email);\nend', E'  sl := app.slim_reply(p_email, array[ex.id], ''{}''::bigint[]);\n  if sl is not null then return sl; end if;\n  return app.get_data(p_email);\nend');
    execute d;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='update_item';
  if position('slim_reply' in d) = 0 then
    d := pg_temp._patch(d, 'res := app.get_data(p_email);', 'res := coalesce(app.slim_reply(p_email, array[p_id::bigint], ''{}''::bigint[]), app.get_data(p_email));');
    execute d;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='delete_item';
  if position('slim_on' in d) = 0 then
    d := pg_temp._patch(d, 'res := app.get_data(p_email);', 'res := case when not exists (select 1 from app.locations l where l.code = ex.code) and app.slim_on() then jsonb_build_object(''slim'', true, ''items'', ''[]''::jsonb, ''gone'', jsonb_build_array(ex.id)) else app.get_data(p_email) end;');
    execute d;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='add_item';
  if position('slim_reply' in d) = 0 then
    d := pg_temp._patch(d, E'AS $function$\nbegin', E'AS $function$\ndeclare nid bigint;\nbegin');
    d := pg_temp._patch(d, 'perform app.add_item_core(p_email, p);', 'nid := app.add_item_core(p_email, p);');
    d := pg_temp._patch(d, 'return app.get_data(p_email);', 'return coalesce(app.slim_reply(p_email, array[nid], ''{}''::bigint[]), app.get_data(p_email));');
    execute d;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='bulk_edit';
  if position('slim_reply' in d) = 0 then
    d := pg_temp._patch(d, E'declare\n  r jsonb;', E'declare\n  chg bigint[] := ''{}''; gone bigint[] := ''{}''; slim_ok boolean := true; nid bigint; sl jsonb;\n  r jsonb;');
    d := pg_temp._patch(d, '- ''_photoUrl'');' || E'\n    exception when sqlstate ''U0001'' then\n      perform app.fail(''\"'' || coalesce(nullif(nm, ''''), ''An item'')', '- ''_photoUrl'');' || E'\n      chg := chg || (r->>''rowIndex'')::bigint;\n    exception when sqlstate ''U0001'' then\n      perform app.fail(''\"'' || coalesce(nullif(nm, ''''), ''An item'')');
    d := pg_temp._patch(d, 'perform app.add_item_core(p_email, r - ''_photoUrl'');', 'nid := app.add_item_core(p_email, r - ''_photoUrl''); chg := chg || nid;');
    d := pg_temp._patch(d, 'delete from app.items where id = ex.id;', 'delete from app.items where id = ex.id; gone := gone || ex.id; if exists (select 1 from app.locations l where l.code = ex.code) then slim_ok := false; end if;');
    d := pg_temp._patch(d, 'res := app.get_data(p_email) || ', E'if slim_ok and jsonb_array_length(locs) = 0 and jsonb_array_length(cv) = 0 and jsonb_array_length(dpl) = 0 then sl := app.slim_reply(p_email, chg, gone); end if;\n  res := coalesce(sl, app.get_data(p_email)) || ');
    execute d;
  end if;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='app' and p.proname='api';
  if position('''ASSIGN_ITEMS'', ''ADD_ITEM''' in d) = 0 then
    d := pg_temp._patch(d, 'case when p_action = ''ASSIGN_ITEMS'' and pl->>''slim'' = ''true''', 'case when p_action in (''ASSIGN_ITEMS'', ''ADD_ITEM'', ''UPDATE_ITEM'', ''DELETE_ITEM'', ''MOVE_OUT'', ''BULK_EDIT'') and pl->>''slim'' = ''true''');
    execute d;
  end if;
end $$;
