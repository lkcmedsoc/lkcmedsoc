-- Snapshot of every function in the live `app` schema (90 functions), taken 2026-12-16 from the live database with pg_get_functiondef.
-- Purpose: the inventory's database code was only patched in place by the other files here, so the real definitions were not in the repo.
-- This is a reference copy, not a migration. Re-running it recreates the functions as they were on that date, so do not run it over newer changes.
-- Each definition was checked against its md5 in the database when this file was made.
-- Functions that read app.locations, loc_code or kind = 'place' (42, the ones a rename must touch) are marked [touches locations].

-- ===== app.add_item(text,jsonb,text)
CREATE OR REPLACE FUNCTION app.add_item(p_email text, p jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare nid bigint;
begin
  perform app.require_login(p_email);
  if p is null or jsonb_typeof(p) <> 'object' then perform app.fail('Invalid item data.'); end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  nid := app.add_item_core(p_email, p);
  perform app.mark_request(p_email, p_rid);
  return coalesce(app.slim_reply(p_email, array[nid], '{}'::bigint[]), app.get_data(p_email));
end $function$;

-- ===== app.add_item_core(text,jsonb) [touches locations]
CREATE OR REPLACE FUNCTION app.add_item_core(p_email text, p jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
AS $function$
#variable_conflict use_variable
declare it jsonb; code text; nid bigint; photo text := coalesce(p->>'_photoUrl', '');
begin
  if p is null or jsonb_typeof(p) <> 'object' then perform app.fail('Invalid item data.'); end if;
  it := app.clean_item(p, false, null, null, null);
  if not app.can_edit_item(p_email, it->>'body', it->>'room') then perform app.fail(app.who_edits(it->>'body', it->>'room')); end if;
  code := app.check_placement(p_email, coalesce(it->>'locCode', ''), it->>'room', '');
  insert into app.items (body, name, added, qty, room, location, remarks, photo_url, description, loc_code)
  values (it->>'body', it->>'name', app.today(), (it->>'qty')::int, it->>'room', it->>'location', it->>'remarks', photo, it->>'description', code)
  returning id into nid;
  if (it->>'inRoom') = 'true' and coalesce(code, '') = '' then
    if not app.governs_room(p_email, it->>'room') then perform app.fail('Only the body in charge of ' || (it->>'room') || ' (or an admin) can place something directly in the room.'); end if;
    update app.things set in_room = true where id = nid;
  end if;
  perform app.audit(p_email, 'ADD', nid, null, jsonb_build_object('body', it->>'body', 'name', it->>'name', 'qty', (it->>'qty')::int,
    'room', it->>'room', 'location', it->>'location', 'locCode', code, 'remarks', it->>'remarks', 'photoUrl', photo, 'description', it->>'description'));
  return nid;
end $function$;

-- ===== app.api(text,text,jsonb)
CREATE OR REPLACE FUNCTION app.api(p_email text, p_action text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  email text := app.norm_email(p_email);
  pl jsonb := coalesce(p_payload, '{}'::jsonb);
  rid text := case when app.s(pl->>'requestId') ~ '^[A-Za-z0-9_-]{8,64}$' then app.s(pl->>'requestId') else '' end;
begin
  if p_action = 'GET_DATA' then return app.get_data(email); end if;
  if p_action = 'GET_AUDIT' then return app.get_audit(email, pl); end if;
  if p_action = 'SYNC_BODIES' then
    if p_email <> '__sync__' then perform app.fail('Not allowed.'); end if;
    perform pg_advisory_xact_lock(7101);
    return app.sync_bodies(pl->'bodies', pl->'rooms');
  end if;

  if p_action in ('IMPORT_ALL', 'EXPORT_ALL') then
    if p_email <> '__sync__' then perform app.fail('Not allowed.'); end if;
    perform pg_advisory_xact_lock(7101);
    return case when p_action = 'IMPORT_ALL' then app.import_all(pl) else app.export_all() end;
  end if;

  -- every write waits its turn, so two people saving at once can't trip over each other
  perform pg_advisory_xact_lock(7101);
  perform set_config('app.slim', case when p_action in ('ASSIGN_ITEMS', 'ADD_ITEM', 'UPDATE_ITEM', 'DELETE_ITEM', 'MOVE_OUT', 'BULK_EDIT') and pl->>'slim' = 'true' then '1' else '' end, true);
  return case p_action
    when 'ADD_ITEM'               then app.add_item(email, pl->'itemData', rid)
    when 'UPDATE_ITEM'            then app.update_item(email, pl->>'rowIndex', pl->'itemData', rid)
    when 'BULK_EDIT'              then app.bulk_edit(email, pl, rid)
    when 'DELETE_ITEM'            then app.delete_item(email, pl->>'rowIndex', pl->'expected', rid)
    when 'SAVE_LOCATION'          then app.save_location(email, pl->'location', rid)
    when 'CONVERT_ITEM_TO_PLACE'  then app.convert_item_to_place(email, pl->>'rowIndex', pl->'expected', pl->'location', rid)
    when 'SAVE_LOCATIONS'         then app.save_locations(email, pl->'locations', rid)
    when 'SHARE_LOCATION'         then app.share_location(email, pl->>'code', pl->'bodies', rid)
    when 'SAVE_ROOM_LAYOUT'       then app.save_room_layout(email, pl->>'room', pl->'layout', coalesce(nullif(pl->>'expectedVer', ''), '-1')::int, rid)
    when 'REVIEW_LOCATIONS'       then app.review_locations(email, pl->'decisions', rid)
    when 'DELETE_LOCATION'        then app.delete_location(email, pl->>'code', rid)
    when 'DELETE_LOCATIONS'       then app.delete_locations(email, pl->'codes', rid)
    when 'MOVE_OUT'               then app.move_out(email, pl->>'rowIndex', pl->'expected', rid)
    when 'ASSIGN_ITEMS'           then app.assign_items(email, pl->>'code', pl->'items', rid)
    when 'SET_BRINGING'           then app.set_bringing(email, pl->'items', (pl->>'value')::boolean, rid)
    else app.api_unknown()
  end;
end $function$;

-- ===== app.api_unknown()
CREATE OR REPLACE FUNCTION app.api_unknown()
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
begin perform app.fail('Unknown action.'); return null; end $function$;

-- ===== app.assign_items(text,text,jsonb,text) [touches locations]
CREATE OR REPLACE FUNCTION app.assign_items(p_email text, p_code text, p_items jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  v_code text := upper(app.s(p_code)); dest_room text := ''; x jsonb; ex app.items; seen bigint[] := '{}';
  new_room text; may boolean; cur text; work app.items[] := '{}'; w app.items; wr text[] := '{}'; i int; chg bigint[] := '{}'; sl jsonb; mq int[] := '{}'; nid bigint; q int;
begin
  perform app.require_login(p_email);
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 60 then
    perform app.fail('Pick between 1 and 60 items.');
  end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  if v_code <> '' then perform app.ensure_container(p_email, v_code); end if;
  if v_code <> '' then
    select l.room into dest_room from app.locations l where l.code = v_code;
    if not found then perform app.fail('That container no longer exists. Refresh and try again.'); end if;
  end if;
  for x in select * from jsonb_array_elements(p_items) loop
    ex := app.verified_item(x->>'rowIndex', x->'expected');
    if ex.id = any (seen) then continue; end if;
    seen := seen || ex.id;
    new_room := case when v_code <> '' then dest_room else ex.room end;
    may := app.can_edit_item(p_email, ex.body, ex.room);
    if not may and v_code = '' then
      cur := upper(app.s(ex.loc_code));
      may := exists (select 1 from app.locations where code = cur) and (app.can_manage(p_email, cur) or app.is_holder(p_email, cur));
    end if;
    if not may then perform app.fail('You can''t edit "' || ex.name || '".'); end if;
    if new_room <> ex.room and not app.can_edit_item(p_email, ex.body, new_room) then
      perform app.fail('You can''t put "' || ex.name || '" in ' || new_room || '.');
    end if;
    if v_code <> '' then
      perform app.check_placement(p_email, v_code, new_room, case when new_room = ex.room then ex.loc_code else '' end);
    end if;
    if coalesce(ex.code, '') <> '' then
      if new_room <> ex.room and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail('Take what is inside "' || ex.name || '" out before moving it to another room.'); end if;
      if v_code <> '' and (v_code = ex.code or app.thing_within(v_code, ex.code)) then perform app.fail('"' || ex.name || '" can''t be put inside itself.'); end if;
    end if;
    work := work || ex;
    wr := wr || new_room; mq := mq || coalesce(nullif(x->>'moveQty', '')::int, 0);
  end loop;
  for i in 1..coalesce(array_length(work, 1), 0) loop
    w := work[i];
    q := mq[i];
    if q > 0 and q < w.qty and not exists (select 1 from app.locations where code = w.code) then
      insert into app.items (body, name, added, qty, room, location, remarks, photo_url, description, loc_code)
      values (w.body, w.name, w.added, q, wr[i], case when wr[i] = w.room then w.location else '' end, w.remarks, w.photo_url, w.description, v_code)
      returning id into nid;
      update app.things t set shared = s.shared, contact = s.contact, notes = s.notes, icon = s.icon, bringing = s.bringing
        from app.things s where s.id = w.id and t.id = nid;
      update app.items set qty = w.qty - q where id = w.id;
      chg := chg || w.id || nid;
      perform app.audit(p_email, 'ADD', nid, null, jsonb_build_object('name', w.name, 'qty', q, 'room', wr[i], 'locCode', v_code, 'splitFrom', w.id));
      perform app.audit(p_email, 'UPDATE', w.id, app.item_obj(w), app.item_obj(w) || jsonb_build_object('qty', w.qty - q));
      continue;
    end if;
    if upper(app.s(w.loc_code)) = v_code and wr[i] = w.room then continue; end if;
    update app.items set room = wr[i], loc_code = v_code where id = w.id; chg := chg || w.id;
    perform app.audit(p_email, 'UPDATE', w.id, app.item_obj(w), app.item_obj(w) || jsonb_build_object('locCode', v_code, 'room', wr[i]));
  end loop;
  perform app.mark_request(p_email, p_rid);
  sl := app.slim_reply(p_email, chg, '{}'::bigint[]);
  if sl is not null then return sl; end if;
  return app.get_data(p_email);
end $function$;

-- ===== app.assign_kind(text) [touches locations]
CREATE OR REPLACE FUNCTION app.assign_kind(p_top text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
declare a text;
begin
  select app.s(l.assigned) into a from app.locations l where l.code = p_top;
  a := coalesce(a, '');
  if a = '' or lower(a) in ('communal', 'not storage') then return 'communal'; end if;
  if exists (select 1 from app.bodies b where b.name = a) then return 'body'; end if;
  return 'person';
end $function$;

-- ===== app.audit(text,text,bigint,jsonb,jsonb)
CREATE OR REPLACE FUNCTION app.audit(p_email text, p_action text, p_ref bigint, p_before jsonb, p_after jsonb)
 RETURNS void
 LANGUAGE sql
AS $function$
  insert into app.audit (email, action, row_ref, before, after) values (p_email, p_action, p_ref::text, p_before, p_after);
$function$;

-- ===== app.bulk_edit(text,jsonb,text) [touches locations]
CREATE OR REPLACE FUNCTION app.bulk_edit(p_email text, p jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  chg bigint[] := '{}'; gone bigint[] := '{}'; slim_ok boolean := true; nid bigint; sl jsonb;
  r jsonb; dc text; nm text; ex app.items; trash jsonb := '[]'::jsonb; res jsonb; old text;
  nl int := 0; nu int := 0; na int := 0; nd int := 0; np int := 0; nc int := 0; loc jsonb;
  locs jsonb := coalesce(p->'locs', '[]'::jsonb); rows jsonb := coalesce(p->'rows', '[]'::jsonb);
  cv jsonb := coalesce(p->'converts', '[]'::jsonb);
  adds jsonb := coalesce(p->'adds', '[]'::jsonb); dels jsonb := coalesce(p->'deletes', '[]'::jsonb); dpl jsonb := coalesce(p->'delPlaces', '[]'::jsonb);
begin
  perform app.require_login(p_email);
  if p is null or jsonb_typeof(p) <> 'object' then perform app.fail('Invalid data.'); end if;
  if jsonb_typeof(locs) <> 'array' or jsonb_typeof(rows) <> 'array' or jsonb_typeof(adds) <> 'array' or jsonb_typeof(dels) <> 'array' or jsonb_typeof(dpl) <> 'array' or jsonb_typeof(cv) <> 'array' then perform app.fail('Invalid data.'); end if;
  if jsonb_array_length(locs) + jsonb_array_length(rows) + jsonb_array_length(adds) + jsonb_array_length(dels) + jsonb_array_length(dpl) + jsonb_array_length(cv) = 0 then perform app.fail('Nothing to save.'); end if;
  if jsonb_array_length(locs) + jsonb_array_length(rows) + jsonb_array_length(adds) + jsonb_array_length(dels) + jsonb_array_length(dpl) + jsonb_array_length(cv) > 400 then perform app.fail('Please save 400 rows or fewer at a time.'); end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;

  for r in select * from jsonb_array_elements(locs) loop
    nm := app.s(r->>'name');
    begin
      perform app.save_location_core(p_email, r);
    exception when sqlstate 'U0001' then
      perform app.fail('"' || coalesce(nullif(nm, ''), 'A place') || '": ' || sqlerrm);
    end;
    if coalesce(r->>'isNew', '') = 'true' then nl := nl + 1; else np := np + 1; end if;
  end loop;
  -- items turned into places (the same row becomes a counted place, keeping its photo and date)
  for r in select * from jsonb_array_elements(cv) loop
    loc := coalesce(r->'location', '{}'::jsonb);
    nm := app.s(loc->>'name');
    begin
      ex := app.verified_item(r->>'rowIndex', r->'expected');
      if not app.can_edit_item(p_email, ex.body, ex.room) then perform app.fail(app.who_edits(ex.body, ex.room)); end if;
      perform app.save_location_core(p_email,
        jsonb_build_object('isNew', false, 'code', app.flip_item_to_place(ex.id, loc->>'code'), 'name', loc->'name', 'room', loc->'room', 'inside', loc->'inside',
          'assigned', loc->'assigned', 'holds', loc->'holds', 'contact', loc->'contact', 'notes', left(app.s(loc->>'notes'), 300), 'icon', '', 'counted', true, 'qty', 1,
          'mapL', loc->'mapL', 'mapT', loc->'mapT', 'mapW', loc->'mapW', 'mapH', loc->'mapH'));
      perform app.audit(p_email, 'CONVERT_TO_PLACE', ex.id, app.item_obj(ex), jsonb_build_object('name', nm, 'room', app.s(loc->>'room')));
    exception when sqlstate 'U0001' then
      perform app.fail('"' || coalesce(nullif(nm, ''), 'An item') || '": ' || sqlerrm);
    end;
    nc := nc + 1;
  end loop;
  for r in select * from jsonb_array_elements(rows) loop
    nm := app.s(r->'itemData'->>'name');
    begin
      old := app.update_item_core(p_email, r->>'rowIndex', ((r->'itemData') || jsonb_build_object('expected', r->'expected')) - '_photoUrl');
      chg := chg || (r->>'rowIndex')::bigint;
    exception when sqlstate 'U0001' then
      perform app.fail('"' || coalesce(nullif(nm, ''), 'An item') || '": ' || sqlerrm);
    end;
    nu := nu + 1;
  end loop;
  for r in select * from jsonb_array_elements(adds) loop
    nm := app.s(r->>'name');
    begin
      nid := app.add_item_core(p_email, r - '_photoUrl'); chg := chg || nid;
    exception when sqlstate 'U0001' then
      perform app.fail('"' || coalesce(nullif(nm, ''), 'A new item') || '": ' || sqlerrm);
    end;
    na := na + 1;
  end loop;
  for r in select * from jsonb_array_elements(dels) loop
    nm := app.s(r->'expected'->>'name');
    begin
      ex := app.verified_item(r->>'rowIndex', r->'expected');
      if not app.can_edit_item(p_email, ex.body, ex.room) then perform app.fail(app.who_edits(ex.body, ex.room)); end if;
      if coalesce(ex.code, '') <> '' and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail('"' || ex.name || '" still has things inside it. Move or delete them first.'); end if;
      delete from app.items where id = ex.id; gone := gone || ex.id; if exists (select 1 from app.locations l where l.code = ex.code) then slim_ok := false; end if;
      perform app.audit(p_email, 'DELETE', ex.id, app.item_obj(ex), null);
      if ex.photo_url <> '' then trash := trash || to_jsonb(ex.photo_url); end if;
    exception when sqlstate 'U0001' then
      perform app.fail('"' || coalesce(nullif(nm, ''), 'An item') || '": ' || sqlerrm);
    end;
    nd := nd + 1;
  end loop;
  for dc in select * from jsonb_array_elements_text(dpl) loop
    begin
      perform app.delete_location_core(p_email, upper(dc), true);
    exception when sqlstate 'U0001' then
      perform app.fail('"' || coalesce((select l.name from app.locations l where l.code = upper(dc)), 'A place') || '": ' || sqlerrm);
    end;
    nd := nd + 1;
  end loop;
  perform app.mark_request(p_email, p_rid);
  if slim_ok and jsonb_array_length(locs) = 0 and jsonb_array_length(cv) = 0 and jsonb_array_length(dpl) = 0 then sl := app.slim_reply(p_email, chg, gone); end if;
  res := coalesce(sl, app.get_data(p_email)) || jsonb_build_object('updated', nu + np + nc, 'added', na + nl, 'deleted', nd);
  if jsonb_array_length(trash) > 0 then res := res || jsonb_build_object('_trash', trash); end if;
  return res;
end $function$;

-- ===== app.can_add(text)
CREATE OR REPLACE FUNCTION app.can_add(p_email text)
 RETURNS boolean
 LANGUAGE sql
AS $function$
  select coalesce(p_email, '') <> '' and (
    app.is_super(p_email)
    or exists (select 1 from app.user_bodies(p_email) ub where ub.own or ub.child)
    or exists (select 1 from app.governed_rooms(p_email)));
$function$;

-- ===== app.can_edit_item(text,text,text)
CREATE OR REPLACE FUNCTION app.can_edit_item(p_email text, p_body text, p_room text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
declare par text;
begin
  if coalesce(p_email, '') = '' then return false; end if;
  if app.is_super(p_email) then return true; end if;
  if exists (select 1 from app.user_bodies(p_email) ub where ub.own and ub.name = p_body) then return true; end if;
  select b.parent into par from app.bodies b where b.name = p_body;
  if coalesce(par, '') <> '' and exists (select 1 from app.user_bodies(p_email) ub where ub.child and ub.name = par) then return true; end if;
  if coalesce(p_room, '') <> '' and exists (
      select 1 from app.rooms r where r.name = p_room
        and exists (select 1 from app.user_bodies(p_email) ub where ub.roomb and ub.name = any (app.governors(r.bodies)))) then
    return true;
  end if;
  return false;
end $function$;

-- ===== app.can_manage(text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.can_manage(p_email text, p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
declare l app.locations;
begin
  if coalesce(p_email, '') = '' then return false; end if;
  select * into l from app.locations where code = p_code;
  if not found then return false; end if;
  if l.fixture and not app.governs_room(p_email, l.room) then return false; end if;
  if app.governs_room(p_email, l.room) then return true; end if;
  if coalesce(l.inside, '') <> '' and exists (select 1 from app.locations where code = l.inside) then
    return app.is_holder(p_email, p_code);
  end if;
  return false;
end $function$;

-- ===== app.can_manage_at(text,text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.can_manage_at(p_email text, p_room text, p_inside text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
begin
  if coalesce(p_email, '') = '' then return false; end if;
  if app.governs_room(p_email, p_room) then return true; end if;
  if coalesce(p_inside, '') <> '' and exists (select 1 from app.locations where code = p_inside) then
    return app.is_holder(p_email, p_inside);
  end if;
  return false;
end $function$;

-- ===== app.can_place(text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.can_place(p_email text, p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
declare rm text; t text; k text;
begin
  if coalesce(p_email, '') = '' then return false; end if;
  select l.room into rm from app.locations l where l.code = p_code;
  if not found then return false; end if;
  t := app.top_code(p_code);
  if app.assign_kind(t) = 'none' then return false; end if;
  k := app.assign_kind(app.eff_code(p_code));
  if app.governs_room(p_email, rm) then return true; end if;
  if k = 'communal' then return app.can_add(p_email); end if;
  return app.is_holder(p_email, p_code) or app.is_shared_with_me(p_email, t);
end $function$;

-- ===== app.can_share(text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.can_share(p_email text, p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
declare l app.locations; k text;
begin
  if coalesce(p_email, '') = '' then return false; end if;
  select * into l from app.locations where code = p_code;
  if not found or coalesce(l.inside, '') <> '' then return false; end if;
  k := app.assign_kind(l.code);
  if k in ('communal', 'none') then return false; end if;
  return app.governs_room(p_email, l.room) or app.is_holder(p_email, l.code);
end $function$;

-- ===== app.check_placement(text,text,text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.check_placement(p_email text, p_code text, p_room text, p_existing text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
declare v_code text := upper(app.s(p_code)); loc app.locations; t text; k text; who text; asg text;
begin
  if v_code = '' then return ''; end if;
  if v_code = upper(app.s(p_existing)) then return v_code; end if;
  perform app.ensure_container(p_email, v_code);
  select * into loc from app.locations l where l.code = v_code;
  if not found then perform app.fail('That container doesn''t exist. Refresh and try again.'); end if;
  t := app.top_code(v_code);
  if app.assign_kind(t) = 'none' then perform app.fail(app.loc_label(v_code) || ' isn''t storage, so items can''t be kept there.'); end if;
  if loc.room <> p_room then
    perform app.fail(app.loc_label(v_code) || ' is in ' || coalesce(nullif(loc.room, ''), 'another room') || ', not ' || p_room || '.');
  end if;
  if not app.can_place(p_email, v_code) then
    k := app.assign_kind(app.eff_code(v_code));
    select l.assigned into asg from app.locations l where l.code = app.eff_code(v_code);
    who := case when k = 'body' then asg when k = 'person' then 'someone else' else '' end;
    if who <> '' then who := who || '. Ask them to share it with your body'; end if;
    perform app.fail('You can''t store items in ' || app.loc_label(v_code) || case when who <> '' then '. It is assigned to ' || who || '.' else '.' end);
  end if;
  return v_code;
end $function$;

-- ===== app.clean_item(jsonb,boolean,text,text,text)
CREATE OR REPLACE FUNCTION app.clean_item(p jsonb, p_has_existing boolean, p_ex_body text, p_ex_room text, p_ex_desc text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare nm text; body text; room text; qtxt text; q numeric; out jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then perform app.fail('Invalid item data.'); end if;
  nm := app.clean_text(p->>'name', 120, false);
  body := app.s(p->>'body');
  room := app.s(p->>'room');
  if nm = '' then perform app.fail('Item name is required.'); end if;
  if body = '' then perform app.fail('Owner is required.'); end if;
  if room = '' then perform app.fail('Room is required.'); end if;
  qtxt := app.s(p->>'qty');
  if qtxt !~ '^-?[0-9]+(\.0+)?$' then perform app.fail('Quantity must be a whole number, 0 or more.'); end if;
  q := qtxt::numeric;
  if q < 0 or q > 100000 then perform app.fail('Quantity must be a whole number, 0 or more.'); end if;
  if not exists (select 1 from app.bodies b where b.name = body) and not (p_has_existing and p_ex_body = body) then perform app.fail('Unknown owner.'); end if;
  if not exists (select 1 from app.rooms r where r.name = room) and not (p_has_existing and p_ex_room = room) then perform app.fail('Unknown room.'); end if;
  out := jsonb_build_object('name', nm, 'qty', q::int, 'body', body, 'room', room,
    'location', app.clean_text(p->>'location', 120, false),
    'remarks', app.clean_text(p->>'remarks', 500, true),
    'description', case when not (p ? 'description') and p_has_existing then coalesce(p_ex_desc, '')
                        else app.clean_text(p->>'description', 200, false) end);
  if p ? 'locCode' then out := out || jsonb_build_object('locCode', left(upper(app.s(p->>'locCode')), 30)); end if;
  if p ? 'inRoom' then out := out || jsonb_build_object('inRoom', coalesce(p->>'inRoom', '') in ('true', 'Y', 'y', '1')); end if;
  return out;
end $function$;

-- ===== app.clean_text(text,integer,boolean)
CREATE OR REPLACE FUNCTION app.clean_text(v text, mx integer, allow_nl boolean)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare s text := coalesce(v, '');
begin
  s := regexp_replace(s, E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]', '', 'g');
  if not allow_nl then s := regexp_replace(s, E'[\\r\\n\\t]+', ' ', 'g'); end if;
  return left(btrim(s), mx);
end $function$;

-- ===== app.contains_email(text,text)
CREATE OR REPLACE FUNCTION app.contains_email(cell text, email text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select coalesce(cell, '') <> '' and coalesce(email, '') <> '' and exists (
    select 1 from regexp_split_to_table(cell, '[,;\s]+') p where p <> '' and app.norm_email(p) = email);
$function$;

-- ===== app.convert_item_to_place(text,text,jsonb,jsonb,text)
CREATE OR REPLACE FUNCTION app.convert_item_to_place(p_email text, p_id text, p_expected jsonb, p_loc jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare ex app.items; v_code text; new_photo text := coalesce(p_loc->>'_photoUrl', ''); res jsonb;
begin
  perform app.require_login(p_email);
  if p_loc is null or jsonb_typeof(p_loc) <> 'object' then perform app.fail('Invalid data.'); end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  ex := app.verified_item(p_id, p_expected);
  if not app.can_edit_item(p_email, ex.body, ex.room) then perform app.fail(app.who_edits(ex.body, ex.room)); end if;
  v_code := app.flip_item_to_place(ex.id, p_loc->>'code');
  perform app.save_location_core(p_email,
    jsonb_build_object('isNew', false, 'code', v_code, 'name', p_loc->'name', 'room', p_loc->'room', 'inside', p_loc->'inside',
      'assigned', p_loc->'assigned', 'holds', p_loc->'holds', 'contact', p_loc->'contact', 'notes', left(app.s(p_loc->>'notes'), 300), 'icon', '', 'counted', true, 'qty', 1,
      'mapL', p_loc->'mapL', 'mapT', p_loc->'mapT', 'mapW', p_loc->'mapW', 'mapH', p_loc->'mapH'),
    new_photo);
  perform app.mark_request(p_email, p_rid);
  perform app.audit(p_email, 'CONVERT_TO_PLACE', ex.id, app.item_obj(ex), jsonb_build_object('name', app.s(p_loc->>'name'), 'room', app.s(p_loc->>'room')));
  res := app.get_data(p_email);
  if new_photo <> '' and ex.photo_url <> '' then res := res || jsonb_build_object('_trash', jsonb_build_array(ex.photo_url)); end if;
  return res;
end $function$;

-- ===== app.count_items_at(text) [touches locations]
CREATE OR REPLACE FUNCTION app.count_items_at(p_code text)
 RETURNS integer
 LANGUAGE sql
AS $function$
  select count(*)::int from app.items where loc_code = p_code;
$function$;

-- ===== app.delete_item(text,text,jsonb,text) [touches locations]
CREATE OR REPLACE FUNCTION app.delete_item(p_email text, p_id text, p_expected jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare ex app.items; res jsonb;
begin
  perform app.require_login(p_email);
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  ex := app.verified_item(p_id, p_expected);
  if not app.can_edit_item(p_email, ex.body, ex.room) then perform app.fail(app.who_edits(ex.body, ex.room)); end if;
  if coalesce(ex.code, '') <> '' and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail('"' || ex.name || '" still has things inside it. Move or delete them first.'); end if;
  delete from app.items where id = ex.id;
  perform app.mark_request(p_email, p_rid);
  perform app.audit(p_email, 'DELETE', ex.id, app.item_obj(ex), null);
  res := case when not exists (select 1 from app.locations l where l.code = ex.code) and app.slim_on() then jsonb_build_object('slim', true, 'items', '[]'::jsonb, 'gone', jsonb_build_array(ex.id)) else app.get_data(p_email) end;
  if ex.photo_url <> '' then res := res || jsonb_build_object('_trash', jsonb_build_array(ex.photo_url)); end if;
  return res;
end $function$;

-- ===== app.delete_location(text,text,text)
CREATE OR REPLACE FUNCTION app.delete_location(p_email text, p_code text, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
begin
  perform app.require_login(p_email);
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  perform app.delete_location_core(p_email, upper(app.s(p_code)), false);
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $function$;

-- ===== app.delete_location_core(text,text,boolean) [touches locations]
CREATE OR REPLACE FUNCTION app.delete_location_core(p_email text, p_code text, p_skip_missing boolean)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
declare loc app.locations; d text; n int; it app.items; dl app.locations;
begin
  select * into loc from app.locations l where l.code = p_code;
  if not found then
    if p_skip_missing then return; end if;
    perform app.fail('That container no longer exists. Refresh and try again.');
  end if;
  if not app.can_manage(p_email, p_code) then perform app.fail(app.who_manages(loc.room, loc.inside)); end if;
  for d in select app.descendants(p_code) loop
    if not app.can_manage(p_email, d) then perform app.fail(app.who_manages((select l2.room from app.locations l2 where l2.code = d), (select l2.inside from app.locations l2 where l2.code = d))); end if;
  end loop;
  select count(*) into n from app.items i where i.loc_code = p_code or i.loc_code in (select app.descendants(p_code));
  if n > 300 then perform app.fail(n || ' items are stored here. Move some out first (300 at most can be released at once).'); end if;
  for it in select i.* from app.items i where i.loc_code = p_code or i.loc_code in (select app.descendants(p_code)) order by i.id loop
    update app.items set loc_code = '' where id = it.id;
    perform app.audit(p_email, 'UPDATE', it.id, app.item_obj(it), app.item_obj(it) || jsonb_build_object('locCode', ''));
  end loop;
  for dl in select l.* from app.locations l where l.code = p_code or l.code in (select app.descendants(p_code)) order by l.ord desc loop
    delete from app.locations where code = dl.code;
    perform app.audit(p_email, 'LOCATION_DELETE', dl.ord, app.loc_obj(dl), null);
  end loop;
end $function$;

-- ===== app.delete_locations(text,jsonb,text)
CREATE OR REPLACE FUNCTION app.delete_locations(p_email text, p_codes jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare c text; seen text[] := '{}';
begin
  perform app.require_login(p_email);
  if p_codes is null or jsonb_typeof(p_codes) <> 'array' or jsonb_array_length(p_codes) = 0 or jsonb_array_length(p_codes) > 40 then
    perform app.fail('Pick between 1 and 40 containers to delete.');
  end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  for c in select upper(app.s(x)) from jsonb_array_elements_text(p_codes) x loop
    if c = '' or c = any (seen) then continue; end if;
    seen := seen || c;
    perform app.delete_location_core(p_email, c, true);
  end loop;
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $function$;

-- ===== app.descendants(text) [touches locations]
CREATE OR REPLACE FUNCTION app.descendants(p_code text)
 RETURNS SETOF text
 LANGUAGE sql
AS $function$
  with recursive t(code, lvl) as (
    select l.code, 1 from app.locations l where l.inside = p_code and l.code <> p_code
    union
    select l.code, t.lvl + 1 from app.locations l join t on l.inside = t.code where l.code <> p_code and t.lvl < 12
  ) select distinct code from t;
$function$;

-- ===== app.duplicate_result(text)
CREATE OR REPLACE FUNCTION app.duplicate_result(p_email text)
 RETURNS jsonb
 LANGUAGE sql
AS $function$
  select app.get_data(p_email) || jsonb_build_object('duplicate', true);
$function$;

-- ===== app.eff_code(text) [touches locations]
CREATE OR REPLACE FUNCTION app.eff_code(p_code text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
declare cur text := p_code; par text; o text; g int := 0;
begin
  loop
    select l.inside, l.assigned into par, o from app.locations l where l.code = cur;
    if not found then return cur; end if;
    exit when coalesce(o, '') <> '' or coalesce(par, '') = '' or g >= 12 or not exists (select 1 from app.locations where code = par);
    cur := par; g := g + 1;
  end loop;
  return cur;
end $function$;

-- ===== app.ensure_container(text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.ensure_container(p_email text, p_code text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
declare t app.things;
begin
  if coalesce(p_code, '') = '' then return; end if;
  select * into t from app.things where code = upper(p_code) and kind = 'item';
  if not found then return; end if;
  if not app.can_edit_item(p_email, t.owner, t.room) then
    perform app.fail('You can''t put items inside "' || t.name || '". ' || app.who_edits(t.owner, t.room));
  end if;
  update app.things set kind = 'place', counted = true where id = t.id;
end $function$;

-- ===== app.export_all() [touches locations]
CREATE OR REPLACE FUNCTION app.export_all()
 RETURNS jsonb
 LANGUAGE sql
AS $function$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_array(i.id, i.body, i.name, i.added, i.qty, i.room, i.location, i.remarks, i.photo_url, i.description, i.loc_code) order by i.id) from app.items i), '[]'),
    'locations', coalesce((select jsonb_agg(jsonb_build_array(l.code, l.name, l.room, l.inside, l.assigned, l.contact, l.shared, l.notes, l.icon, l.qty, l.counted, l.added, l.photo, l.owner) order by l.ord) from app.locations l), '[]'),
    'audit', coalesce((select jsonb_agg(jsonb_build_array(a.at, a.email, a.action, a.row_ref, a.before::text, a.after::text) order by a.id) from (select * from app.audit order by id desc limit 3000) a), '[]'));
$function$;

-- ===== app.fail(text,text)
CREATE OR REPLACE FUNCTION app.fail(msg text, code text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
begin
  raise exception using errcode = case when code = 'AUTH' then 'U0002' else 'U0001' end, message = msg;
end $function$;

-- ===== app.flip_item_to_place(bigint,text) [touches locations]
CREATE OR REPLACE FUNCTION app.flip_item_to_place(p_id bigint, p_code text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
declare c text := upper(app.s(p_code)); cur text;
begin
  select code into cur from app.things where id = p_id and kind = 'item';
  if not found then perform app.fail('This item was changed by someone else. Please refresh and try again.'); end if;
  if c = '' then c := coalesce(nullif(cur, ''), app.new_loc_code()); end if;
  if exists (select 1 from app.things t where t.code = c and t.id <> p_id) then perform app.fail('That code is already used. Try again.'); end if;
  update app.things set kind = 'place', code = c, counted = true where id = p_id and kind = 'item';
  return c;
end $function$;

-- ===== app.get_audit(text,jsonb)
CREATE OR REPLACE FUNCTION app.get_audit(p_email text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare lim int; total int;
begin
  perform app.require_login(p_email);
  lim := greatest(1, least(coalesce(nullif(app.s(p->>'limit'), '')::numeric, 200)::int, 500));
  select count(*) into total from app.audit;
  return jsonb_build_object('total', total, 'entries', coalesce((
    select jsonb_agg(jsonb_build_object(
        'time', to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'user', a.email, 'action', a.action,
        'row', case when a.row_ref ~ '^[0-9]+$' then to_jsonb(a.row_ref::bigint) else null end,
        'before', a.before, 'after', a.after) order by a.id desc)
    from (select * from app.audit order by id desc limit lim) a), '[]'::jsonb));
end $function$;

-- ===== app.get_data(text) [touches locations]
CREATE OR REPLACE FUNCTION app.get_data(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  anon boolean := coalesce(p_email, '') = '';
  sup boolean := app.is_super(p_email);
  own text[]; child text[]; roomb text[]; gr text[];
  items_j jsonb; pb jsonb; ab jsonb; orooms jsonb; perms jsonb; re_j jsonb;
begin
  select coalesce(array_agg(name order by name) filter (where ub.own), '{}'),
         coalesce(array_agg(name order by name) filter (where ub.child), '{}'),
         coalesce(array_agg(name order by name) filter (where ub.roomb), '{}')
    into own, child, roomb from app.user_bodies(p_email) ub;
  select coalesce(array_agg(g), '{}') into gr from app.governed_rooms(p_email) g;

  items_j := app.items_for_client(p_email, null);

  select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'category', b.category, 'parent', b.parent) order by b.ord, b.name), '[]'::jsonb)
    into ab from app.bodies b;
  select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'category', b.category, 'parent', b.parent) order by b.ord, b.name), '[]'::jsonb)
    into pb from app.bodies b
    where sup or (not anon and (b.name = any (own) or (coalesce(b.parent, '') <> '' and b.parent = any (child))));
  select coalesce(jsonb_agg(jsonb_build_object('name', r.name,
      'width', case when coalesce(r.width, 0) > 0 and coalesce(r.depth, 0) > 0 then r.width else null end,
      'depth', case when coalesce(r.width, 0) > 0 and coalesce(r.depth, 0) > 0 then r.depth else null end,
      'door', coalesce(r.door, ''), 'layout', r.layout, 'layoutVer', r.layout_ver, 'bodies', to_jsonb(app.governors(r.bodies))) order by r.ord, r.name), '[]'::jsonb)
    into orooms from app.rooms r;

  select coalesce(jsonb_agg(jsonb_build_object('body', x.name, 'rooms', x.rooms) order by x.ord), '[]'::jsonb) into re_j
  from (select b.name, b.ord,
          coalesce((select jsonb_agg(r.name order by r.ord, r.name) from app.rooms r where b.name = any (app.governors(r.bodies))), '[]'::jsonb) as rooms
        from app.bodies b where b.name = any (roomb)) x;

  perms := jsonb_build_object(
    'isGuest', anon, 'isSuperAdmin', sup,
    'ownBodies', to_jsonb(own), 'childParents', to_jsonb(child),
    'childBodies', coalesce((select jsonb_agg(b.name order by b.ord, b.name) from app.bodies b where coalesce(b.parent, '') <> '' and b.parent = any (child)), '[]'::jsonb),
    'roomEditing', re_j,
    'managedRooms', case when sup then coalesce((select jsonb_agg(r.name order by r.ord, r.name) from app.rooms r), '[]'::jsonb) else to_jsonb(gr) end,
    'requireLocation', true);

  return jsonb_build_object(
    'email', coalesce(p_email, ''), 'items', items_j, 'permittedBodies', pb,
    'governedRooms', to_jsonb(gr), 'allBodies', ab, 'officialRooms', orooms,
    'locations', app.locations_for_client(p_email), 'permissions', perms);
end $function$;

-- ===== app.governed_rooms(text)
CREATE OR REPLACE FUNCTION app.governed_rooms(p_email text)
 RETURNS SETOF text
 LANGUAGE sql
AS $function$
  select r.name from app.rooms r
  where coalesce(p_email, '') <> '' and exists (
    select 1 from app.user_bodies(p_email) ub where ub.roomb and ub.name = any (app.governors(r.bodies)))
  order by r.ord, r.name;
$function$;

-- ===== app.governors(text)
CREATE OR REPLACE FUNCTION app.governors(p_bodies text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array(select btrim(x) from regexp_split_to_table(coalesce(p_bodies, ''), ',') x where btrim(x) <> '');
$function$;

-- ===== app.governs_room(text,text)
CREATE OR REPLACE FUNCTION app.governs_room(p_email text, p_room text)
 RETURNS boolean
 LANGUAGE sql
AS $function$
  select app.is_super(p_email) or (coalesce(p_email, '') <> '' and exists (select 1 from app.governed_rooms(p_email) g where g = p_room));
$function$;

-- ===== app.has_kids(text) [touches locations]
CREATE OR REPLACE FUNCTION app.has_kids(p_code text)
 RETURNS boolean
 LANGUAGE sql
AS $function$
  select exists (select 1 from app.locations where inside = p_code);
$function$;

-- ===== app.import_all(jsonb) [touches locations]
CREATE OR REPLACE FUNCTION app.import_all(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare r jsonb; ni int := 0; nl int := 0; na int := 0; mx bigint;
begin
  if jsonb_typeof(p->'items') <> 'array' or jsonb_typeof(p->'locations') <> 'array' then perform app.fail('Invalid data.'); end if;
  delete from app.things where true; delete from app.audit where true; delete from app.requests where true;
  for r in select * from jsonb_array_elements(coalesce(p->'audit','[]'::jsonb)) loop
    insert into app.audit (at, email, action, row_ref, before, after)
    values (coalesce(nullif(r->>'time','')::timestamptz, now()), app.s(r->>'user'), app.s(r->>'action'), nullif(r->>'row',''), r->'before', r->'after');
    na := na + 1;
  end loop;
  -- items first (they keep their sheet row numbers), then the places take the numbers after them
  for r in select * from jsonb_array_elements(p->'items') loop
    insert into app.items (id, body, name, added, qty, room, location, remarks, photo_url, description, loc_code, updated_at)
    values ((r->>'rowIndex')::bigint, app.s(r->>'body'), app.s(r->>'name'), app.s(r->>'date'), coalesce(nullif(r->>'qty','')::numeric,0)::int,
      app.s(r->>'room'), app.s(r->>'location'), app.s(r->>'remarks'), app.s(r->>'photoUrl'), app.s(r->>'description'), upper(app.s(r->>'locCode')),
      coalesce((select max(a.at) from app.audit a where a.row_ref = (r->>'rowIndex')), app.parse_dmy(app.s(r->>'date'))));
    ni := ni + 1;
  end loop;
  select coalesce(max(id),0) + 1 into mx from app.things;
  perform setval(pg_get_serial_sequence('app.things','id'), mx, false);
  for r in select * from jsonb_array_elements(p->'locations') loop
    if exists (select 1 from app.locations o where o.code = upper(app.s(r->>'code'))) then continue; end if;
    insert into app.locations (code, name, room, inside, assigned, owner, contact, shared, notes, icon, qty, counted, added, photo, updated_at)
    values (upper(app.s(r->>'code')), app.s(r->>'name'), app.s(r->>'room'), upper(app.s(r->>'inside')), app.s(r->>'assigned'), app.s(r->>'owner'), app.s(r->>'contact'), app.s(r->>'shared'), app.s(r->>'notes'), app.s(r->>'icon'),
      coalesce(nullif(r->>'qty','')::numeric,0)::int, coalesce((r->>'counted')::boolean,false), app.s(r->>'date'), app.s(r->>'photo'), coalesce(app.parse_dmy(app.s(r->>'date'))));
    nl := nl + 1;
  end loop;
  return jsonb_build_object('items', ni, 'locations', nl, 'audit', na);
end $function$;

-- ===== app.is_holder(text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.is_holder(p_email text, p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
declare cur text := p_code; par text; asg text; con text; k text; g int := 0;
begin
  if coalesce(p_email, '') = '' then return false; end if;
  loop
    select l.inside, l.assigned, l.contact into par, asg, con from app.locations l where l.code = cur;
    exit when not found;
    if coalesce(asg, '') <> '' and lower(asg) <> 'communal' and lower(asg) <> 'not storage' then
      k := app.assign_kind(cur);
      if k = 'body' and app.can_edit_item(p_email, app.s(asg), '') then return true; end if;
      if k = 'person' and app.contains_email(con, p_email) then return true; end if;
    end if;
    exit when coalesce(par, '') = '' or g >= 12;
    cur := par; g := g + 1;
  end loop;
  return false;
end $function$;

-- ===== app.is_shared_with_me(text,text)
CREATE OR REPLACE FUNCTION app.is_shared_with_me(p_email text, p_top text)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
declare x text;
begin
  foreach x in array app.shared_list(p_top) loop
    if exists (select 1 from app.bodies b where b.name = x) and app.can_edit_item(p_email, x, '') then return true; end if;
  end loop;
  return false;
end $function$;

-- ===== app.is_super(text)
CREATE OR REPLACE FUNCTION app.is_super(p_email text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'app', 'records', 'public'
AS $function$
  select coalesce(p_email, '') <> '' and (
    exists (select 1 from records.admins a where app.norm_email(a.email) = app.norm_email(p_email))
    or records.is_exco_email(p_email)
    or exists (select 1 from app.user_bodies(p_email) where sup));
$function$;

-- ===== app.item_obj(app.items) [touches locations]
CREATE OR REPLACE FUNCTION app.item_obj(i app.items)
 RETURNS jsonb
 LANGUAGE sql
AS $function$
  select jsonb_build_object('body', i.body, 'name', i.name, 'date', i.added, 'qty', i.qty, 'room', i.room,
    'location', i.location, 'remarks', i.remarks, 'photoUrl', i.photo_url, 'description', i.description, 'locCode', i.loc_code);
$function$;

-- ===== app.items_for_client(text,bigint[]) [touches locations]
CREATE OR REPLACE FUNCTION app.items_for_client(p_email text, p_ids bigint[])
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare
  anon boolean := coalesce(p_email, '') = '';
  sup boolean := app.is_super(p_email);
  own text[]; child text[]; gr text[];
begin
  select coalesce(array_agg(name) filter (where ub.own), '{}'), coalesce(array_agg(name) filter (where ub.child), '{}')
    into own, child from app.user_bodies(p_email) ub;
  select coalesce(array_agg(g), '{}') into gr from app.governed_rooms(p_email) g;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'rowIndex', i.id, 'code', i.code, 'inRoom', i.in_room, 'bringing', i.bringing, 'body', i.body, 'name', i.name, 'date', i.added, 'qty', i.qty, 'room', i.room,
      'location', i.location, 'remarks', i.remarks, 'photoUrl', i.photo_url, 'description', i.description,
      'locCode', upper(i.loc_code),
      'updated', to_char(i.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'canEdit', (not anon) and (sup or i.body = any (own) or coalesce(b.parent, '') = any (child) and coalesce(b.parent, '') <> '' or i.room = any (gr))
    ) order by i.id)
    from app.items i left join app.bodies b on b.name = i.body where p_ids is null or i.id = any (p_ids)), '[]'::jsonb);
end $function$;

-- ===== app.items_view_write() [touches locations]
CREATE OR REPLACE FUNCTION app.items_view_write()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
end $function$;

-- ===== app.loc_label(text) [touches locations]
CREATE OR REPLACE FUNCTION app.loc_label(p_code text)
 RETURNS text
 LANGUAGE sql
AS $function$
  select coalesce(nullif(l.name, ''), l.code) from app.locations l where l.code = p_code;
$function$;

-- ===== app.loc_obj(app.locations) [touches locations]
CREATE OR REPLACE FUNCTION app.loc_obj(l app.locations)
 RETURNS jsonb
 LANGUAGE sql
AS $function$
  select jsonb_build_object('code', l.code, 'name', l.name, 'room', l.room, 'inside', l.inside, 'assigned', l.assigned);
$function$;

-- ===== app.locations_for_client(text) [touches locations]
CREATE OR REPLACE FUNCTION app.locations_for_client(p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare anon boolean := coalesce(p_email, '') = '';
begin
  return coalesce((
    select jsonb_agg(x.o order by x.ord) from (
      select l.ord,
        jsonb_build_object(
          'code', l.code, 'name', l.name, 'room', l.room, 'inside', l.inside,
          'kind', k.kind, 'holder', k.holder,
          'icon', l.icon, 'stack', coalesce(lx.lay->>'stack', ''), 'stackOrder', coalesce((lx.lay->>'order')::int, 0), 'layer', coalesce((lx.lay->>'layer')::int, 0),
          'counted', l.counted, 'qty', l.qty, 'date', l.added, 'photoUrl', l.photo,
          'holds', l.holds, 'fixture', l.fixture, 'inRoom', l.in_room,
          'elev', lx.lay->'elev', 'owner', case when anon or (l.holds and l.inside = '') then '' else l.owner end,
          'updated', to_char(l.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
          'contact', case when k.mng or k.self then l.contact else '' end,
          'notes', case when anon then '' else l.notes end,
          'map', lx.lay->'p', 'also', coalesce(lx.lay->'also', '[]'::jsonb),
          'shared', to_jsonb(app.shared_list(k.top)),
          'canShare', app.can_share(p_email, l.code),
          'canPlace', app.can_place(p_email, l.code),
          'canManage', k.mng,
          'canMoveOut', k.mng or app.is_holder(p_email, l.code)
        ) as o
      from app.locations l
      cross join lateral (select (select rr.layout->'things'->l.code from app.rooms rr where rr.name = l.room) as lay) lx
      cross join lateral (
        select t.top, kk.kind, app.can_manage(p_email, l.code) as mng,
          (kk.kind = 'person' and app.contains_email(ta.contact, p_email)) as self,
          case when kk.kind = 'body' then app.s(ta.assigned)
               when kk.kind = 'person' then case when anon then 'A student' else app.s(ta.assigned) end
               when kk.kind = 'none' then case when exists (select 1 from app.bodies bb where bb.name = ta.owner) then app.s(ta.owner) else '' end
               else '' end as holder
        from (select app.top_code(l.code) as top, app.eff_code(l.code) as eff) t
        cross join lateral (select app.assign_kind(t.eff) as kind) kk
        left join app.locations ta on ta.code = t.eff
      ) k
    ) x), '[]'::jsonb);
end $function$;

-- ===== app.locations_view_write() [touches locations]
CREATE OR REPLACE FUNCTION app.locations_view_write()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare h boolean; o text;
begin
  h := true; o := coalesce(new.assigned, '');
  if tg_op = 'INSERT' then
    insert into app.things (id, kind, code, name, room, inside, owner, holds, contact, shared, notes, icon, qty, counted, added, photo, updated_at, fixture)
    values (coalesce(new.ord, nextval(pg_get_serial_sequence('app.things', 'id'))), 'place', new.code, coalesce(new.name, ''), coalesce(new.room, ''), coalesce(new.inside, ''),
      o, h, coalesce(new.contact, ''), coalesce(new.shared, ''), coalesce(new.notes, ''), coalesce(new.icon, ''),
      coalesce(new.qty, 0), coalesce(new.counted, false), coalesce(new.added, ''), coalesce(new.photo, ''), coalesce(new.updated_at, now()), coalesce(new.fixture, false))
    returning id into new.ord;
    return new;
  elsif tg_op = 'UPDATE' then
    update app.things set code = new.code, name = coalesce(new.name, ''), room = coalesce(new.room, ''), inside = coalesce(new.inside, ''), owner = o, holds = h,
      contact = coalesce(new.contact, ''), shared = coalesce(new.shared, ''), notes = coalesce(new.notes, ''), icon = coalesce(new.icon, ''),
      qty = coalesce(new.qty, 0), counted = coalesce(new.counted, false), added = coalesce(new.added, ''), photo = coalesce(new.photo, ''), updated_at = new.updated_at,
      fixture = coalesce(new.fixture, false)
    where id = old.ord and kind = 'place';
    return new;
  else
    delete from app.things where id = old.ord and kind = 'place';
    return old;
  end if;
end $function$;

-- ===== app.mark_request(text,text)
CREATE OR REPLACE FUNCTION app.mark_request(p_email text, p_rid text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
begin
  if coalesce(p_rid, '') = '' then return; end if;
  delete from app.requests where at < now() - interval '6 hours';
  insert into app.requests (email, request_id) values (p_email, p_rid)
    on conflict (email, request_id) do update set at = now();
end $function$;

-- ===== app.move_out(text,text,jsonb,text) [touches locations]
CREATE OR REPLACE FUNCTION app.move_out(p_email text, p_id text, p_expected jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare ex app.items; allowed boolean; c text; sl jsonb;
begin
  perform app.require_login(p_email);
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  ex := app.verified_item(p_id, p_expected);
  c := upper(app.s(ex.loc_code));
  if c = '' then perform app.fail('This item isn''t in a container.'); end if;
  allowed := app.can_edit_item(p_email, ex.body, ex.room) or
    (exists (select 1 from app.locations where code = c) and (app.can_manage(p_email, c) or app.is_holder(p_email, c)));
  if not allowed then perform app.fail(app.who_edits(ex.body, ex.room)); end if;
  update app.items set loc_code = '' where id = ex.id;
  perform app.mark_request(p_email, p_rid);
  perform app.audit(p_email, 'UPDATE', ex.id, app.item_obj(ex), app.item_obj(ex) || jsonb_build_object('locCode', ''));
  sl := app.slim_reply(p_email, array[ex.id], '{}'::bigint[]);
  if sl is not null then return sl; end if;
  return app.get_data(p_email);
end $function$;

-- ===== app.nest_depth(text) [touches locations]
CREATE OR REPLACE FUNCTION app.nest_depth(p_code text)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
declare cur text := p_code; par text; d int := 0;
begin
  loop
    select l.inside into par from app.locations l where l.code = cur;
    exit when not found or coalesce(par, '') = '' or d >= 12 or not exists (select 1 from app.locations where code = par);
    cur := par; d := d + 1;
  end loop;
  return d;
end $function$;

-- ===== app.new_loc_code() [touches locations]
CREATE OR REPLACE FUNCTION app.new_loc_code()
 RETURNS text
 LANGUAGE plpgsql
AS $function$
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
end $function$;

-- ===== app.norm_assign(text,text)
CREATE OR REPLACE FUNCTION app.norm_assign(p_assigned text, p_contact text, OUT o_assigned text, OUT o_contact text)
 RETURNS record
 LANGUAGE plpgsql
AS $function$
declare a text := app.clean_text(p_assigned, 80, false); m text; c text;
begin
  if a = '' or lower(a) = 'communal' then o_assigned := 'Communal'; o_contact := ''; return; end if;
  if lower(a) = 'not storage' then o_assigned := 'Not storage'; o_contact := ''; return; end if;
  select b.name into m from app.bodies b where lower(b.name) = lower(a) limit 1;
  if m is not null then o_assigned := m; o_contact := ''; return; end if;
  c := app.clean_text(p_contact, 120, false);
  if c <> '' and c !~ '^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$' then perform app.fail('The contact must be a single email address.'); end if;
  o_assigned := a; o_contact := c;
end $function$;

-- ===== app.norm_email(text)
CREATE OR REPLACE FUNCTION app.norm_email(raw text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare s text := lower(btrim(coalesce(raw, ''))); at_pos int; loc text; dom text;
begin
  if s = '' or s = 'anonymous' then return ''; end if;
  if position('@' in s) = 0 then return s; end if;
  at_pos := length(s) - position('@' in reverse(s)) + 1;   -- the last @
  if at_pos < 2 then return s; end if;
  loc := substr(s, 1, at_pos - 1);
  dom := substr(s, at_pos + 1);
  if dom = 'googlemail.com' then dom := 'gmail.com'; end if;
  if dom = 'gmail.com' then loc := replace(split_part(loc, '+', 1), '.', ''); end if;
  return loc || '@' || dom;
end $function$;

-- ===== app.parse_dmy(text)
CREATE OR REPLACE FUNCTION app.parse_dmy(t text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
begin
  if t ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}$' then return to_timestamp(t, 'DD/MM/YYYY'); end if;
  return null;
exception when others then return null;
end $function$;

-- ===== app.pct(text)
CREATE OR REPLACE FUNCTION app.pct(v text)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare t text := btrim(replace(coalesce(v, ''), '%', ''));
begin
  if t = '' or t !~ '^-?[0-9]+(\.[0-9]+)?$' then return null; end if;
  return greatest(0, least(100, t::numeric));
end $function$;

-- ===== app.perm_list(text)
CREATE OR REPLACE FUNCTION app.perm_list(cell text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case when coalesce(cell, '') = '' then '{}'::text[]
    else array(select btrim(x) from regexp_split_to_table(lower(cell), '[,;\n]') x) end;
$function$;

-- ===== app.require_login(text)
CREATE OR REPLACE FUNCTION app.require_login(p_email text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
begin
  if coalesce(p_email, '') = '' then perform app.fail('Please log in to make changes.'); end if;
end $function$;

-- ===== app.review_locations(text,jsonb,text) [touches locations]
CREATE OR REPLACE FUNCTION app.review_locations(p_email text, p_decisions jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare x jsonb; act text; loc app.locations; na record; plan jsonb := '[]'::jsonb; e jsonb;
begin
  perform app.require_login(p_email);
  if p_decisions is null or jsonb_typeof(p_decisions) <> 'array' or jsonb_array_length(p_decisions) > 400 then perform app.fail('Invalid review data.'); end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  for x in select * from jsonb_array_elements(p_decisions) loop
    act := app.s(x->>'action');
    if act = 'keep' then continue; end if;
    select * into loc from app.locations l where l.code = upper(app.s(x->>'code'));
    if not found then perform app.fail('A container no longer exists. Refresh and try again.'); end if;
    if loc.inside <> '' then perform app.fail('Containers follow what they sit in, so they aren''t reviewed.'); end if;
    if not app.governs_room(p_email, loc.room) then perform app.fail(app.who_manages(loc.room, '')); end if;
    if app.assign_kind(loc.code) = 'none' then continue; end if;
    if act = 'unassign' then
      plan := plan || jsonb_build_array(jsonb_build_object('code', loc.code, 'assigned', 'Communal', 'contact', ''));
    elsif act = 'reassign' then
      select a.o_assigned as asg, a.o_contact as con into na from app.norm_assign(x->>'assigned', x->>'contact') a;
      if na.asg = 'Communal' then perform app.fail('Use Unassign to make a container communal.'); end if;
      if na.asg = 'Not storage' then perform app.fail('A reviewed container can''t be switched to not storage here.'); end if;
      plan := plan || jsonb_build_array(jsonb_build_object('code', loc.code, 'assigned', na.asg, 'contact', na.con));
    else
      perform app.fail('Unknown review choice.');
    end if;
  end loop;
  for e in select * from jsonb_array_elements(plan) loop
    select * into loc from app.locations l where l.code = e->>'code';
    update app.locations set assigned = e->>'assigned', contact = e->>'contact', shared = '' where code = loc.code;
    perform app.audit(p_email, 'LOCATION_SAVE', loc.ord, app.loc_obj(loc) || jsonb_build_object('shared', loc.shared),
      app.loc_obj(loc) || jsonb_build_object('assigned', e->>'assigned', 'shared', ''));
  end loop;
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $function$;

-- ===== app.s(text)
CREATE OR REPLACE FUNCTION app.s(v text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$ select btrim(coalesce(v, '')) $function$;

-- ===== app.save_location(text,jsonb,text)
CREATE OR REPLACE FUNCTION app.save_location(p_email text, p jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
begin
  perform app.require_login(p_email);
  if p is null or jsonb_typeof(p) <> 'object' then perform app.fail('Invalid container data.'); end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  perform app.save_location_core(p_email, p, coalesce(p->>'_photoUrl', ''));
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $function$;

-- ===== app.save_location_core(text,jsonb,text,jsonb) [touches locations]
CREATE OR REPLACE FUNCTION app.save_location_core(p_email text, p jsonb, p_photo text DEFAULT ''::text, p_extra jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
declare
  v_code text := upper(app.s(p->>'code'));
  is_new boolean := coalesce(p->>'isNew', '') = 'true';
  ex app.locations; have boolean;
  nm text; rm text; ins text; par app.locations;
  asg text := ''; con text := ''; v_holds boolean := true; raw text; own_given boolean;
  carry boolean := false;
  ic text;
  n_qty int; n_counted boolean; n_fixture boolean; n_icon text; n_photo text; n_added text; n_notes text;
  q numeric; qtxt text; d text; it app.items; oldr text; ords bigint; before jsonb;
begin
  -- Not storage retired: every place can hold things
  p := p - 'holds';
  if lower(btrim(app.s(p->>'assigned'))) = 'not storage' then p := jsonb_set(p, '{assigned}', to_jsonb(coalesce(nullif(app.s(p->>'owner'), ''), 'Communal'))); end if;
  if v_code = '' and is_new then v_code := app.new_loc_code(); end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9-]{1,19}$' then perform app.fail('The code must be 2 to 20 letters, numbers or dashes.'); end if;
  select * into ex from app.locations l where l.code = v_code; have := found;
  if is_new and have then perform app.fail('That code is already used. Try again.'); end if;
  if not is_new and not have then perform app.fail('That container no longer exists. Refresh and try again.'); end if;

  nm := app.clean_text(p->>'name', 120, false);
  if nm = '' then perform app.fail('Give the container a name.'); end if;
  rm := app.s(p->>'room');
  if not exists (select 1 from app.rooms r where r.name = rm) then perform app.fail('Choose a room.'); end if;
  ins := upper(app.s(p->>'inside'));

  if not have or lower(ex.name) <> lower(nm) or ex.room <> rm or ex.inside <> ins then
    if exists (select 1 from app.locations o where o.code <> v_code and o.room = rm and o.inside = ins and lower(o.name) = lower(nm)) then
      perform app.fail('Another container here is already called "' || nm || '". Pick a different name.');
    end if;
  end if;

  if ins <> '' then
    select * into par from app.locations l where l.code = ins;
    if not found then perform app.fail('The container this one sits in doesn''t exist.'); end if;
    if app.assign_kind(par.code) = 'none' then perform app.fail('That can''t hold anything, so a container can''t sit in it.'); end if;
    if par.code = v_code then perform app.fail('A container can''t be inside itself.'); end if;
    if have and par.code in (select app.descendants(v_code)) then
      perform app.fail('A container can''t be put inside something that is inside it.');
    end if;
    if par.room <> rm then perform app.fail('A container must be in the same room as what it sits in.'); end if;
    if app.nest_depth(par.code) + 1 + (case when have then app.subtree_height(v_code) else 0 end) > 3 then
      perform app.fail('Containers can be nested 3 levels deep at most (for example cabinet, shelf, box, kit).');
    end if;
  end if;

  if have and not app.can_manage(p_email, v_code) then perform app.fail(app.who_manages(ex.room, ex.inside)); end if;
  -- the person must be able to manage where it ends up (not needed when an owner edits a place that stays where it is)
  if (not have or ex.room <> rm or ex.inside <> ins) and not app.can_manage_at(p_email, rm, ins) then perform app.fail(app.who_manages(rm, ins)); end if;

  carry := have and ex.room <> rm and ex.inside <> '' and ins <> '';
  if have and ex.room <> rm and not carry then
    if app.has_kids(v_code) or app.count_items_at(v_code) > 0 then
      perform app.fail('This container holds containers or items. Move them out before changing its room.');
    end if;
  end if;

  -- Holds items is its own flag. A caller may send holds explicitly (then "assigned" is the real owner), or the old way:
  -- assigned = 'Not storage' (then the existing owner is kept, so nothing is lost).
  if ins = '' then
    raw := lower(btrim(app.s(p->>'assigned')));
    own_given := raw <> '' and raw <> 'not storage';
    if coalesce(p->>'holds', '') <> '' then v_holds := lower(app.s(p->>'holds')) not in ('false', 'f', '0', 'n', 'no');
    else v_holds := raw <> 'not storage'; end if;
    if raw = 'not storage' then v_holds := false; end if;
    if v_holds or own_given then
      select a.o_assigned, a.o_contact into asg, con from app.norm_assign(p->>'assigned', p->>'contact') a;
    elsif have and coalesce(p->>'holds', '') = '' then
      asg := coalesce(ex.owner, ''); con := coalesce(ex.contact, '');
    end if;
  else
    -- A place inside another follows it (blank), or has an owner of its own (a body or a person).
    raw := lower(btrim(app.s(p->>'assigned')));
    -- NESTED_OWNER_EXPLICIT: Communal is a real owner for a place inside another too
    if raw not in ('', 'not storage') then
      select a.o_assigned, a.o_contact into asg, con from app.norm_assign(p->>'assigned', p->>'contact') a;
    elsif have and ex.inside <> '' and raw = '' and coalesce(p->>'holds', '') = '' then
      asg := coalesce(ex.owner, ''); con := coalesce(ex.contact, '');   -- an older screen that doesn't know about this: leave it as it is
    end if;
  end if;
  if not v_holds and have and (app.has_kids(v_code) or app.count_items_at(v_code) > 0) then
    perform app.fail('This holds containers or items. Move them out before marking it as not storage.');
  end if;

  ic := lower(app.s(p->>'icon'));
  if ic <> '' and ic <> all (array['cabinet','locker','table','fridge','sofa','shelf','sink','game','bean','bed','bag','tv','chair','box']) then ic := ''; end if;

  

  n_notes := app.clean_text(p->>'notes', 300, false);
  n_icon := case when p ? 'icon' then ic else coalesce(ex.icon, '') end;
  n_counted := case when p ? 'counted' then coalesce(p->>'counted', '') in ('true', 'Y', 'y', '1') else coalesce(ex.counted, false) end;
  n_fixture := case when p ? 'fixture' then coalesce(p->>'fixture', '') in ('true', 'Y', 'y', '1') else coalesce(ex.fixture, false) end;
  if n_fixture is distinct from coalesce(ex.fixture, false) and not app.governs_room(p_email, rm) then
    perform app.fail('Only the body in charge of ' || rm || ' (or an admin) can mark something as a fixture.');
  end if;
  if n_fixture then n_counted := false; end if;
  if n_fixture and ins <> '' and not coalesce(par.fixture, false) then
    perform app.fail('A fixture can only sit inside another fixture, never inside an item.');
  end if;
  n_qty := coalesce(ex.qty, 0);
  if p ? 'qty' then
    qtxt := app.s(p->>'qty');
    if qtxt !~ '^-?[0-9]+(\.0+)?$' then perform app.fail('Quantity must be a whole number, 0 or more.'); end if;
    q := qtxt::numeric;
    if q < 0 or q > 100000 then perform app.fail('Quantity must be a whole number, 0 or more.'); end if;
    n_qty := q::int;
  elsif coalesce(p->>'counted', '') in ('true', 'Y', 'y', '1') and (not have or coalesce(ex.qty, 0) = 0) then
    n_qty := 1;
  end if;
  n_photo := coalesce(ex.photo, '');
  if coalesce(p_photo, '') <> '' then n_photo := p_photo;
  elsif p_extra is not null and coalesce(p_extra->>'photo', '') <> '' then n_photo := p_extra->>'photo'; end if;
  n_added := coalesce(ex.added, '');
  if p_extra is not null and coalesce(p_extra->>'date', '') <> '' then n_added := p_extra->>'date'; end if;

  if have then
    update app.locations set name = nm, room = rm, inside = ins, assigned = case when v_holds then asg else 'Not storage' end, owner = asg, contact = con,
      notes = n_notes, icon = n_icon, counted = n_counted, fixture = n_fixture,
      qty = n_qty, photo = n_photo, added = n_added
    where code = v_code;
  else
    insert into app.locations (code, name, room, inside, assigned, owner, contact, notes, icon, counted, fixture, qty, photo, added)
    values (v_code, nm, rm, ins, case when v_holds then asg else 'Not storage' end, asg, con, n_notes, n_icon, n_counted, n_fixture, n_qty, n_photo, n_added);
  end if;
  select l.ord into ords from app.locations l where l.code = v_code;

  if carry then
    -- containers inside it move room too, and so do the items stored in it or them
    update app.locations set room = rm where code in (select app.descendants(v_code));
    for it in select i.* from app.items i where i.loc_code = v_code or i.loc_code in (select app.descendants(v_code)) loop
      oldr := it.room;
      update app.items set room = rm where id = it.id;
      perform app.audit(p_email, 'UPDATE', it.id, app.item_obj(it), app.item_obj(it) || jsonb_build_object('room', rm));
    end loop;
  end if;

  perform app.audit(p_email, 'LOCATION_SAVE', ords,
    case when have then app.loc_obj(ex) else null end,
    jsonb_build_object('code', v_code, 'name', nm, 'room', rm, 'inside', ins, 'assigned', case when v_holds then asg else 'Not storage' end));
end $function$;

-- ===== app.save_locations(text,jsonb,text)
CREATE OR REPLACE FUNCTION app.save_locations(p_email text, p_list jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare x jsonb;
begin
  perform app.require_login(p_email);
  if p_list is null or jsonb_typeof(p_list) <> 'array' or jsonb_array_length(p_list) = 0 or jsonb_array_length(p_list) > 40 then
    perform app.fail('Create between 1 and 40 containers at a time.');
  end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  for x in select * from jsonb_array_elements(p_list) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x->>'isNew', '') <> 'true' then perform app.fail('Only new containers can be created this way.'); end if;
    perform app.save_location_core(p_email, x);
  end loop;
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $function$;

-- ===== app.save_room_layout(text,text,jsonb,integer,text) [touches locations]
CREATE OR REPLACE FUNCTION app.save_room_layout(p_email text, p_room text, p_layout jsonb, p_expected_ver integer, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare v_room text := app.s(p_room); r app.rooms; lay jsonb := p_layout; t jsonb := '{}'::jsonb; k text; v jsonb; p jsonb; e jsonb;
        rm jsonb; v_w numeric; v_d numeric; v_door text; j int; n int := 0; dropped int := 0; sh jsonb;
begin
  perform app.require_login(p_email);
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  select * into r from app.rooms rr where rr.name = v_room;
  if not found then perform app.fail('Unknown room.'); end if;
  if not app.governs_room(p_email, v_room) then perform app.fail('Only the body in charge of ' || v_room || ' (or an admin) can change its 3D model.'); end if;
  if p_layout is null or jsonb_typeof(p_layout) <> 'object' then perform app.fail('That is not a room file.'); end if;
  if length(p_layout::text) > 120000 then perform app.fail('That room file is too big.'); end if;
  if coalesce(p_expected_ver, -1) <> r.layout_ver then perform app.fail('Someone changed this room''s 3D model since you downloaded it. Download the latest file and make your changes again.'); end if;

  rm := coalesce(lay->'room', '{}'::jsonb);
  if jsonb_typeof(rm) <> 'object' then perform app.fail('"room" must be an object.'); end if;
  v_w := coalesce(nullif(rm->>'width', '')::numeric, r.width); v_d := coalesce(nullif(rm->>'depth', '')::numeric, r.depth);
  v_door := upper(coalesce(rm->>'door', r.door));
  if coalesce(v_w, 0) < 1 or v_w > 200 or coalesce(v_d, 0) < 1 or v_d > 200 then perform app.fail('The room width and depth must be between 1 and 200 metres.'); end if;
  if v_door not in ('', 'N', 'E', 'S', 'W') then perform app.fail('The door wall must be N, E, S or W.'); end if;

  sh := coalesce(lay->'shell', '{}'::jsonb);
  if jsonb_typeof(sh) <> 'object' then perform app.fail('"shell" must be an object.'); end if;
  for k in select jsonb_object_keys(sh) loop
    if k not in ('windows', 'doors', 'counters', 'extras', 'views', 'notch') then perform app.fail('Unknown shell part "' || left(k, 30) || '".'); end if;
  end loop;

  v := coalesce(lay->'things', '{}'::jsonb);
  if jsonb_typeof(v) <> 'object' then perform app.fail('"things" must be an object.'); end if;
  for k in select jsonb_object_keys(v) loop
    -- MAP_ANY_THING: an item standing in this room becomes a place when it is put on the map
    update app.things set kind = 'place', counted = true, inside = '', in_room = true
      where code = k and room = v_room and kind = 'item' and not fixture;
    if not exists (select 1 from app.locations l where l.code = k and l.room = v_room) then dropped := dropped + 1; continue; end if;
    p := v->k;
    if jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'p') <> 'array' or jsonb_array_length(p->'p') <> 4 then perform app.fail(k || ': "p" must be four numbers [left, top, width, depth].'); end if;
    for i in 0..3 loop
      if jsonb_typeof(p->'p'->i) <> 'number' then perform app.fail(k || ': "p" must be four numbers.'); end if;
    end loop;
    if (p->'p'->>2)::numeric < 1 or (p->'p'->>3)::numeric < 1 or (p->'p'->>2)::numeric > 100 or (p->'p'->>3)::numeric > 100
       or (p->'p'->>0)::numeric < 0 or (p->'p'->>1)::numeric < 0 then perform app.fail(k || ': the size must be 1 to 100 and the position 0 or more.'); end if;
    if p->'also' is not null and p->'also' <> 'null'::jsonb then
      if jsonb_typeof(p->'also') <> 'array' then perform app.fail(k || ': "also" must be a list of [left, top, width, depth].'); end if;
      if jsonb_array_length(p->'also') + 1 > greatest(coalesce((select qty from app.things where code = k limit 1), 1), 1) then
        perform app.fail(k || ': it can be drawn at most as many times as there are of it.');
      end if;
      for j in 0..jsonb_array_length(p->'also') - 1 loop
        if jsonb_typeof(p->'also'->j) <> 'array' or jsonb_array_length(p->'also'->j) <> 4 then perform app.fail(k || ': each copy in "also" must be four numbers.'); end if;
        for i in 0..3 loop
          if jsonb_typeof(p->'also'->j->i) <> 'number' then perform app.fail(k || ': each copy in "also" must be four numbers.'); end if;
        end loop;
        if (p->'also'->j->>2)::numeric < 1 or (p->'also'->j->>3)::numeric < 1 or (p->'also'->j->>2)::numeric > 100 or (p->'also'->j->>3)::numeric > 100
           or (p->'also'->j->>0)::numeric < 0 or (p->'also'->j->>1)::numeric < 0 then perform app.fail(k || ': a copy''s size must be 1 to 100 and its position 0 or more.'); end if;
      end loop;
    end if;
    e := p->'elev';
    if e is not null and e <> 'null'::jsonb and (jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 2 or jsonb_typeof(e->0) <> 'number' or jsonb_typeof(e->1) <> 'number'
       or (e->>0)::numeric < 0 or (e->>1)::numeric <= 0 or (e->>0)::numeric + (e->>1)::numeric > 105) then perform app.fail(k || ': "elev" must be [from the floor %, height %].'); end if;
    if coalesce(p->>'stack', '') <> '' and (p->>'stack') !~ '^[A-Za-z0-9_-]{1,20}$' then perform app.fail(k || ': invalid "stack".'); end if;
    t := t || jsonb_build_object(k, jsonb_strip_nulls(jsonb_build_object('p', p->'p', 'stack', nullif(p->>'stack', ''),
          'order', coalesce(nullif(p->>'order', '')::int, 0), 'layer', coalesce(nullif(p->>'layer', '')::int, 0), 'elev', case when e is not null and e <> 'null'::jsonb then e end,
          'also', case when jsonb_typeof(p->'also') = 'array' and jsonb_array_length(p->'also') > 0 then p->'also' end)));
    n := n + 1;
  end loop;

  update app.rooms set layout = jsonb_build_object('shell', sh, 'things', t), layout_ver = layout_ver + 1, width = v_w, depth = v_d, door = v_door where name = v_room;
  perform app.audit(p_email, 'ROOM_LAYOUT', r.ord, jsonb_build_object('name', v_room, 'version', r.layout_ver),
    jsonb_build_object('name', v_room, 'version', r.layout_ver + 1, 'things', n, 'dropped', dropped));
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $function$;

-- ===== app.seen_request(text,text)
CREATE OR REPLACE FUNCTION app.seen_request(p_email text, p_rid text)
 RETURNS boolean
 LANGUAGE sql
AS $function$
  select coalesce(p_rid, '') <> '' and exists (
    select 1 from app.requests where email = p_email and request_id = p_rid and at > now() - interval '6 hours');
$function$;

-- ===== app.set_bringing(text,jsonb,boolean,text)
CREATE OR REPLACE FUNCTION app.set_bringing(p_email text, p_items jsonb, p_val boolean, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare x jsonb; ex app.items; ids bigint[] := '{}';
begin
  perform app.require_login(p_email);
  if p_val is null then perform app.fail('Choose bringing or not bringing.'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 200 then
    perform app.fail('Pick between 1 and 200 items.');
  end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  for x in select * from jsonb_array_elements(p_items) loop
    ex := app.verified_item(x->>'rowIndex', x->'expected');
    if not app.can_edit_item(p_email, ex.body, ex.room) then perform app.fail('You can''t edit "' || ex.name || '".'); end if;
    ids := ids || ex.id;
  end loop;
  update app.things set bringing = p_val where id = any (ids) and bringing is distinct from p_val;
  perform app.mark_request(p_email, p_rid);
  return jsonb_build_object('slim', true, 'items', app.items_for_client(p_email, ids), 'gone', '[]'::jsonb);
end $function$;

-- ===== app.settle_container(text) [touches locations]
CREATE OR REPLACE FUNCTION app.settle_container(p_code text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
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
end $function$;

-- ===== app.share_location(text,text,jsonb,text) [touches locations]
CREATE OR REPLACE FUNCTION app.share_location(p_email text, p_code text, p_bodies jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare v_code text := upper(app.s(p_code)); loc app.locations; clean text[] := '{}'; b text; newshared text;
begin
  perform app.require_login(p_email);
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  select * into loc from app.locations l where l.code = v_code;
  if not found then perform app.fail('That container no longer exists. Refresh and try again.'); end if;
  if not app.can_share(p_email, v_code) then
    perform app.fail('Only the owner or holder of a container can share it. Communal containers are already open to everyone.');
  end if;
  if p_bodies is not null and jsonb_typeof(p_bodies) = 'array' then
    for b in select app.s(x) from jsonb_array_elements_text(p_bodies) x loop
      if b = '' or b = any (clean) then continue; end if;
      if not exists (select 1 from app.bodies bb where bb.name = b) then perform app.fail('Unknown body: ' || b); end if;
      if b = app.s(loc.assigned) then continue; end if;
      clean := clean || b;
    end loop;
  end if;
  if coalesce(array_length(clean, 1), 0) > 30 then perform app.fail('That is too many bodies.'); end if;
  newshared := array_to_string(clean, ', ');
  update app.locations set shared = newshared where code = v_code;
  perform app.mark_request(p_email, p_rid);
  perform app.audit(p_email, 'LOCATION_SAVE', loc.ord, app.loc_obj(loc) || jsonb_build_object('shared', app.s(loc.shared)),
    app.loc_obj(loc) || jsonb_build_object('shared', newshared));
  return app.get_data(p_email);
end $function$;

-- ===== app.shared_list(text) [touches locations]
CREATE OR REPLACE FUNCTION app.shared_list(p_top text)
 RETURNS text[]
 LANGUAGE sql
AS $function$
  select array(select btrim(x) from app.locations l, regexp_split_to_table(coalesce(l.shared, ''), '[,;\n]') x
               where l.code = p_top and btrim(x) <> '');
$function$;

-- ===== app.slim_on()
CREATE OR REPLACE FUNCTION app.slim_on()
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$ select coalesce(current_setting('app.slim', true), '') = '1' $function$;

-- ===== app.slim_reply(text,bigint[],bigint[]) [touches locations]
CREATE OR REPLACE FUNCTION app.slim_reply(p_email text, p_ids bigint[], p_gone bigint[])
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
begin
  if not app.slim_on() then return null; end if;
  -- an item that is also a place (its code is in app.locations) changes the locations list: send everything
  if exists (select 1 from app.items i where i.id = any (p_ids) and exists (select 1 from app.locations l where l.code = i.code)) then return null; end if;
  return jsonb_build_object('slim', true, 'items', app.items_for_client(p_email, p_ids), 'gone', to_jsonb(p_gone));
end $function$;

-- ===== app.stale_msg()
CREATE OR REPLACE FUNCTION app.stale_msg()
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select 'This item was changed by someone else. Please refresh and try again.'::text $function$;

-- ===== app.subtree_height(text)
CREATE OR REPLACE FUNCTION app.subtree_height(p_code text)
 RETURNS integer
 LANGUAGE sql
AS $function$
  select coalesce(max(app.nest_depth(d) - app.nest_depth(p_code)), 0) from app.descendants(p_code) d;
$function$;

-- ===== app.sync_bodies(jsonb,jsonb)
CREATE OR REPLACE FUNCTION app.sync_bodies(p_bodies jsonb, p_rooms jsonb)
 RETURNS jsonb
 LANGUAGE sql
AS $function$
  select jsonb_build_object('bodies', 0, 'rooms', 0, 'note', 'Bodies now come from the records database. This sync is retired.')
$function$;

-- ===== app.thing_within(text,text)
CREATE OR REPLACE FUNCTION app.thing_within(p_code text, p_anc text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
AS $function$
declare cur text := p_code; g int := 0;
begin
  while coalesce(cur, '') <> '' and g < 20 loop
    if cur = p_anc then return true; end if;
    select inside into cur from app.things where code = cur;
    g := g + 1;
  end loop;
  return false;
end $function$;

-- ===== app.things_code() [touches locations]
CREATE OR REPLACE FUNCTION app.things_code()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.kind = 'item' and coalesce(new.code, '') = '' then new.code := app.new_loc_code(); end if;
  return new;
end $function$;

-- ===== app.things_hold_one()
CREATE OR REPLACE FUNCTION app.things_hold_one()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if not new.fixture and new.qty > 1 and coalesce(new.code, '') <> '' and exists (select 1 from app.things c where c.inside = new.code) then
    perform app.fail('"' || new.name || '" holds things, so it counts as one. Its quantity cannot be more than 1 while something is inside it.');
  end if;
  return new;
end $function$;

-- ===== app.things_inroom()
CREATE OR REPLACE FUNCTION app.things_inroom()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if coalesce(new.inside, '') <> '' then new.in_room := false; end if;
  return new;
end $function$;

-- ===== app.things_into_one()
CREATE OR REPLACE FUNCTION app.things_into_one()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare p app.things;
begin
  if coalesce(new.inside, '') <> '' then
    select * into p from app.things where code = new.inside and not fixture;
    if found and p.qty > 1 then
      perform app.fail('"' || p.name || '" has a quantity of ' || p.qty || ', so nothing can be put inside it. Change its quantity to 1 first.');
    end if;
  end if;
  return null;
end $function$;

-- ===== app.things_settle()
CREATE OR REPLACE FUNCTION app.things_settle()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if tg_op = 'DELETE' then perform app.settle_container(old.inside);
  elsif old.inside is distinct from new.inside then perform app.settle_container(old.inside);
  end if;
  return null;
end $function$;

-- ===== app.today()
CREATE OR REPLACE FUNCTION app.today()
 RETURNS text
 LANGUAGE sql
AS $function$
  select to_char(now() at time zone 'Asia/Singapore', 'DD/MM/YYYY');
$function$;

-- ===== app.top_code(text) [touches locations]
CREATE OR REPLACE FUNCTION app.top_code(p_code text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
declare cur text := p_code; par text; g int := 0;
begin
  loop
    select l.inside into par from app.locations l where l.code = cur;
    exit when not found or coalesce(par, '') = '' or g >= 12 or not exists (select 1 from app.locations where code = par);
    cur := par; g := g + 1;
  end loop;
  return cur;
end $function$;

-- ===== app.touch_updated()
CREATE OR REPLACE FUNCTION app.touch_updated()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.updated_at is not distinct from old.updated_at then new.updated_at := now(); end if;
  return new;
end $function$;

-- ===== app.update_item(text,text,jsonb,text)
CREATE OR REPLACE FUNCTION app.update_item(p_email text, p_id text, p jsonb, p_rid text)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
declare old_photo text; res jsonb;
begin
  perform app.require_login(p_email);
  if p is null or jsonb_typeof(p) <> 'object' then perform app.fail('Invalid item data.'); end if;
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  old_photo := app.update_item_core(p_email, p_id, p);
  perform app.mark_request(p_email, p_rid);
  res := coalesce(app.slim_reply(p_email, array[p_id::bigint], '{}'::bigint[]), app.get_data(p_email));
  if old_photo <> '' then res := res || jsonb_build_object('_trash', jsonb_build_array(old_photo)); end if;
  return res;
end $function$;

-- ===== app.update_item_core(text,text,jsonb) [touches locations]
CREATE OR REPLACE FUNCTION app.update_item_core(p_email text, p_id text, p jsonb)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
#variable_conflict use_variable
declare ex app.items; it jsonb; code text; old_code text; before jsonb; new_photo text := coalesce(p->>'_photoUrl', '');
begin
  if p is null or jsonb_typeof(p) <> 'object' then perform app.fail('Invalid item data.'); end if;
  ex := app.verified_item(p_id, p->'expected');
  it := app.clean_item(p, true, ex.body, ex.room, ex.description);
  old_code := upper(app.s(ex.loc_code));
  code := case when it ? 'locCode' then it->>'locCode' else old_code end;
  code := app.check_placement(p_email, code, it->>'room', case when it->>'room' = ex.room then old_code else '' end);
  if not app.can_edit_item(p_email, ex.body, ex.room) or not app.can_edit_item(p_email, it->>'body', it->>'room') then
    perform app.fail(case when not app.can_edit_item(p_email, ex.body, ex.room) then app.who_edits(ex.body, ex.room) else app.who_edits(it->>'body', it->>'room') end);
  end if;
  if coalesce(ex.code, '') <> '' then
    if (it->>'room') <> ex.room and exists (select 1 from app.things c where c.inside = ex.code) then perform app.fail('Take what is inside "' || ex.name || '" out before moving it to another room.'); end if;
    if coalesce(code, '') <> '' and (code = ex.code or app.thing_within(code, ex.code)) then perform app.fail('"' || ex.name || '" can''t be put inside itself.'); end if;
  end if;
  before := app.item_obj(ex);
  update app.items set body = it->>'body', name = it->>'name', qty = (it->>'qty')::int, room = it->>'room',
    location = it->>'location', remarks = it->>'remarks', photo_url = case when new_photo <> '' then new_photo else ex.photo_url end,
    description = it->>'description', loc_code = code
  where id = ex.id;
  if it ? 'inRoom' then
    if (it->>'inRoom') = 'true' and coalesce(code, '') = '' then
      if not app.governs_room(p_email, it->>'room') then perform app.fail('Only the body in charge of ' || (it->>'room') || ' (or an admin) can place something directly in the room.'); end if;
      update app.things set in_room = true where id = ex.id;
    else
      update app.things set in_room = false where id = ex.id;
    end if;
  end if;
  perform app.audit(p_email, 'UPDATE', ex.id, before, jsonb_build_object('body', it->>'body', 'name', it->>'name', 'qty', (it->>'qty')::int,
    'room', it->>'room', 'location', it->>'location', 'locCode', code, 'remarks', it->>'remarks',
    'photoUrl', case when new_photo <> '' then new_photo else ex.photo_url end, 'description', it->>'description'));
  return case when new_photo <> '' and ex.photo_url <> '' then ex.photo_url else '' end;
end $function$;

-- ===== app.user_bodies(text)
CREATE OR REPLACE FUNCTION app.user_bodies(p_email text)
 RETURNS TABLE(name text, own boolean, child boolean, roomb boolean, sup boolean)
 LANGUAGE plpgsql
AS $function$
begin
  if to_regclass('pg_temp._ub_cache') is null then
    create temp table _ub_cache (email text, name text, own boolean, child boolean, roomb boolean, sup boolean) on commit delete rows;
  end if;
  if not exists (select 1 from _ub_cache c where c.email = coalesce(p_email, '')) then
    insert into _ub_cache select coalesce(p_email, ''), r.name, r.own, r.child, r.roomb, r.sup from app.user_bodies_raw(p_email) r;
    insert into _ub_cache values (coalesce(p_email, ''), null, false, false, false, false);   -- marker: already worked out
  end if;
  return query select c.name, c.own, c.child, c.roomb, c.sup from _ub_cache c where c.email = coalesce(p_email, '') and c.name is not null;
end $function$;

-- ===== app.user_bodies_raw(text)
CREATE OR REPLACE FUNCTION app.user_bodies_raw(p_email text)
 RETURNS TABLE(name text, own boolean, child boolean, roomb boolean, sup boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select coalesce(p_email, '') e),
  contact as (
    select b.id from records.bodies b, me, regexp_split_to_table(coalesce(b.contact_email, ''), '[,;\s]+') x
    where me.e <> '' and x <> '' and app.norm_email(x) = me.e),
  who as (
    select s.matric from records.students s, me
     where me.e <> '' and s.status in ('Active', 'Absent') and app.norm_email(s.email) = me.e
    union
    select s.matric from records.student_emails a join records.students s on s.matric = a.matric, me
     where me.e <> '' and a.confirmed_at is not null and s.status in ('Active', 'Absent') and app.norm_email(a.email) = me.e),
  led as (
    select p.body_id id from records.participation p
      join who w on w.matric = p.matric
      left join records.body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
     where records.ay_open(p.ay) and (p.is_top or coalesce(r.can_inventory, false))),
  member as (
    select p.body_id id from records.participation p join who w on w.matric = p.matric where records.ay_open(p.ay)),
  hit as (
    select b.name, b.level, b.status,
           (b.id in (select id from contact) or b.id in (select id from led)) as full_rights,
           (b.id in (select id from member)) as is_member
    from records.bodies b)
  select h.name,
         h.status <> 'Inactive' and (h.full_rights or h.is_member),
         h.status <> 'Inactive' and h.full_rights,
         h.status <> 'Inactive' and h.full_rights,
         h.status <> 'Inactive' and h.level = 'ExCo' and (h.full_rights or h.is_member)
  from hit h
$function$;

-- ===== app.verified_item(text,jsonb)
CREATE OR REPLACE FUNCTION app.verified_item(p_id text, p_expected jsonb)
 RETURNS app.items
 LANGUAGE plpgsql
AS $function$
declare i app.items; n bigint;
begin
  if p_id is null or p_id !~ '^[0-9]{1,15}$' then perform app.fail(app.stale_msg()); end if;
  n := p_id::bigint;
  select * into i from app.items where id = n;
  if not found then perform app.fail(app.stale_msg()); end if;
  if p_expected is null or jsonb_typeof(p_expected) <> 'object' then perform app.fail('Invalid request. Please refresh and try again.'); end if;
  if app.s(i.body) <> app.s(p_expected->>'body') or app.s(i.name) <> app.s(p_expected->>'name') or app.s(i.room) <> app.s(p_expected->>'room') then
    perform app.fail(app.stale_msg());
  end if;
  return i;
end $function$;

-- ===== app.who_edits(text,text)
CREATE OR REPLACE FUNCTION app.who_edits(p_body text, p_room text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
declare par text; rb text; t text;
begin
  select b.parent into par from app.bodies b where b.name = p_body;
  select string_agg(x, ' and ') into rb from unnest(app.governors((select r.bodies from app.rooms r where r.name = p_room))) x where x <> p_body;
  t := 'Only ' || coalesce(nullif(p_body, ''), 'the owning body') || case when coalesce(par, '') <> '' then ' (or ' || par || ')' else '' end;
  if coalesce(rb, '') <> '' then t := t || ', ' || rb || ' (in charge of ' || p_room || ')'; end if;
  return t || ' and admins can edit this.';
end $function$;

-- ===== app.who_manages(text,text) [touches locations]
CREATE OR REPLACE FUNCTION app.who_manages(p_room text, p_inside text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
declare rb text; t text;
begin
  select string_agg(x, ' and ') into rb from unnest(app.governors((select r.bodies from app.rooms r where r.name = p_room))) x;
  t := 'Only ' || coalesce(nullif(rb, ''), 'admins') || case when coalesce(rb, '') <> '' then ' (in charge of ' || p_room || ')' else '' end;
  if coalesce(p_inside, '') <> '' and exists (select 1 from app.locations where code = p_inside) then t := t || ' or the holder of ' || app.loc_label(app.top_code(p_inside)); end if;
  return t || case when coalesce(rb, '') <> '' then ' and admins' else '' end || ' can change this.';
end $function$;

