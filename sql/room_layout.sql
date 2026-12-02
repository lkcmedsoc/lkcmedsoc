-- Room layout file. Where things sit in a room (footprint, stacking, height up the wall) now lives in one JSON file per room,
-- app.rooms.layout, instead of columns on every thing. Only admins will save it (app.is_super), so fixtures are locked by that alone.
--   layout = { "things": { "<place code>": { "p": [left, top, width, depth], "stack": "...", "order": n, "layer": n, "elev": [fromFloor, height] } } }
-- locations_for_client reads positions from it and sends the client the same map / stack / elev fields as before.
-- The old per-thing columns (map_*, stack*, layer, elev_*) stop being read here; they are dropped in sql/room_layout_drop.sql.
-- Only the Student Lounge is carried over (its 3D model needs it). Every other room's layout is deleted on purpose.
-- Safe to run more than once.

alter table app.rooms add column if not exists layout jsonb not null default '{}'::jsonb;
alter table app.rooms add column if not exists layout_ver integer not null default 0;

-- carry the Student Lounge over, once
update app.rooms r set layout = jsonb_build_object('things', coalesce((
    select jsonb_object_agg(t.code, jsonb_strip_nulls(jsonb_build_object(
      'p', jsonb_build_array(t.map_l, t.map_t, t.map_w, t.map_h),
      'stack', nullif(t.stack, ''), 'order', t.stack_order, 'layer', t.layer,
      'elev', case when t.elev_b is not null and t.elev_h is not null then jsonb_build_array(t.elev_b, t.elev_h) end)))
    from app.things t where t.kind = 'place' and t.room = r.name and t.inside = '' and t.map_l is not null), '{}'::jsonb)),
  layout_ver = 1
where r.name = 'Student Lounge' and r.layout = '{}'::jsonb;

-- the client now gets positions from the room file
do $do$
declare d text;
begin
  d := pg_get_functiondef('app.locations_for_client(text)'::regprocedure);
  if position('lx.lay' in d) > 0 then return; end if;
  d := replace(d, E'from app.locations l\n      cross join lateral (',
    E'from app.locations l\n      cross join lateral (select (select rr.layout->''things''->l.code from app.rooms rr where rr.name = l.room) as lay) lx\n      cross join lateral (');
  d := replace(d, $q$'stack', l.stack, 'stackOrder', l.stack_order, 'layer', l.layer,$q$,
                  $q$'stack', coalesce(lx.lay->>'stack', ''), 'stackOrder', coalesce((lx.lay->>'order')::int, 0), 'layer', coalesce((lx.lay->>'layer')::int, 0),$q$);
  d := replace(d, $q$'elev', case when l.elev_b is not null and l.elev_h is not null then jsonb_build_array(l.elev_b, l.elev_h) else null end,$q$, $q$'elev', lx.lay->'elev',$q$);
  d := regexp_replace(d, 'case when l\.map_l is not null and l\.map_t is not null and l\.map_w is not null and l\.map_h is not null\s+then jsonb_build_array\(l\.map_l, l\.map_t, l\.map_w, l\.map_h\) else null end', 'lx.lay->''p''');
  if position('lx.lay->''p''' in d) = 0 or position('lx.lay->''elev''' in d) = 0 or position('lx.lay->>''stack''' in d) = 0 or position('lay) lx' in d) = 0 then
    raise exception 'locations_for_client changed; patch not applied';
  end if;
  execute d;
end $do$;

-- delete every other room's layout (and the Student Lounge's old columns, now copied into its file)
update app.things set map_l = null, map_t = null, map_w = null, map_h = null, stack = '', stack_order = 0, layer = 0, elev_b = null, elev_h = null
 where kind = 'place' and (map_l is not null or stack <> '' or elev_b is not null);
