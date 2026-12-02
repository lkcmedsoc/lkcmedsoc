-- Saving a room's 3D file. Whoever governs the room (app.governs_room: its committee, or an admin) may save it, fixtures included. A stale save is refused (version check).
--   layout = { "room": {"width": m, "depth": m, "door": "N|E|S|W|"},
--              "shell": { "windows": {N:[[from,to],..],..}, "doors": {..}, "counters": [..], "extras": [..], "views": {..} },
--              "things": { "<code>": {"p":[l,t,w,d], "stack":"", "order":0, "layer":0, "elev":[b,h]} } }
-- Things for codes that no longer exist are dropped. Safe to run more than once.

create or replace function app.save_room_layout(p_email text, p_room text, p_layout jsonb, p_expected_ver integer, p_rid text) returns jsonb language plpgsql as $f$
declare v_room text := app.s(p_room); r app.rooms; lay jsonb := p_layout; t jsonb := '{}'::jsonb; k text; v jsonb; p jsonb; e jsonb;
        rm jsonb; v_w numeric; v_d numeric; v_door text; n int := 0; dropped int := 0; sh jsonb;
begin
  perform app.require_login(p_email);
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  select * into r from app.rooms rr where rr.name = v_room;
  if not found then perform app.fail('Unknown room.'); end if;
  if not app.governs_room(p_email, v_room) then perform app.fail('Only the body in charge of ' || v_room || ' (or an admin) can change its 3D model.'); end if;
  if p_layout is null or jsonb_typeof(p_layout) <> 'object' then perform app.fail('That is not a room file.'); end if;
  if length(p_layout::text) > 120000 then perform app.fail('That room file is too big.'); end if;
  if coalesce(p_expected_ver, -1) <> r.layout_ver then perform app.fail('Someone changed this room''s 3D model since you downloaded it. Download the latest file and make your changes again.'); end if;

  -- the room itself
  rm := coalesce(lay->'room', '{}'::jsonb);
  if jsonb_typeof(rm) <> 'object' then perform app.fail('"room" must be an object.'); end if;
  v_w := coalesce(nullif(rm->>'width', '')::numeric, r.width); v_d := coalesce(nullif(rm->>'depth', '')::numeric, r.depth);
  v_door := upper(coalesce(rm->>'door', r.door));
  if coalesce(v_w, 0) < 1 or v_w > 200 or coalesce(v_d, 0) < 1 or v_d > 200 then perform app.fail('The room width and depth must be between 1 and 200 metres.'); end if;
  if v_door not in ('', 'N', 'E', 'S', 'W') then perform app.fail('The door wall must be N, E, S or W.'); end if;

  -- the shell
  sh := coalesce(lay->'shell', '{}'::jsonb);
  if jsonb_typeof(sh) <> 'object' then perform app.fail('"shell" must be an object.'); end if;
  for k in select jsonb_object_keys(sh) loop
    if k not in ('windows', 'doors', 'counters', 'extras', 'views') then perform app.fail('Unknown shell part "' || left(k, 30) || '".'); end if;
  end loop;

  -- the things
  v := coalesce(lay->'things', '{}'::jsonb);
  if jsonb_typeof(v) <> 'object' then perform app.fail('"things" must be an object.'); end if;
  for k in select jsonb_object_keys(v) loop
    if not exists (select 1 from app.locations l where l.code = k and l.room = v_room and l.inside = '') then dropped := dropped + 1; continue; end if;
    p := v->k;
    if jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'p') <> 'array' or jsonb_array_length(p->'p') <> 4 then perform app.fail(k || ': "p" must be four numbers [left, top, width, depth].'); end if;
    for i in 0..3 loop
      if jsonb_typeof(p->'p'->i) <> 'number' then perform app.fail(k || ': "p" must be four numbers.'); end if;
    end loop;
    if (p->'p'->>2)::numeric < 1 or (p->'p'->>3)::numeric < 1 or (p->'p'->>2)::numeric > 100 or (p->'p'->>3)::numeric > 100
       or (p->'p'->>0)::numeric < 0 or (p->'p'->>1)::numeric < 0 then perform app.fail(k || ': the size must be 1 to 100 and the position 0 or more.'); end if;
    e := p->'elev';
    if e is not null and e <> 'null'::jsonb and (jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 2 or jsonb_typeof(e->0) <> 'number' or jsonb_typeof(e->1) <> 'number'
       or (e->>0)::numeric < 0 or (e->>1)::numeric <= 0 or (e->>0)::numeric + (e->>1)::numeric > 105) then perform app.fail(k || ': "elev" must be [from the floor %, height %].'); end if;
    if coalesce(p->>'stack', '') <> '' and (p->>'stack') !~ '^[A-Za-z0-9_-]{1,20}$' then perform app.fail(k || ': invalid "stack".'); end if;
    t := t || jsonb_build_object(k, jsonb_strip_nulls(jsonb_build_object('p', p->'p', 'stack', nullif(p->>'stack', ''),
          'order', coalesce(nullif(p->>'order', '')::int, 0), 'layer', coalesce(nullif(p->>'layer', '')::int, 0), 'elev', case when e is not null and e <> 'null'::jsonb then e end)));
    n := n + 1;
  end loop;

  update app.rooms set layout = jsonb_build_object('shell', sh, 'things', t), layout_ver = layout_ver + 1, width = v_w, depth = v_d, door = v_door where name = v_room;
  perform app.audit(p_email, 'ROOM_LAYOUT', r.ord, jsonb_build_object('name', v_room, 'version', r.layout_ver),
    jsonb_build_object('name', v_room, 'version', r.layout_ver + 1, 'things', n, 'dropped', dropped));
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $f$;

-- the client gets each room's file and its version
do $do$
declare d text; old_s text := $q$'door', coalesce(r.door, ''),$q$;
begin
  d := pg_get_functiondef('app.get_data(text)'::regprocedure);
  if position('layoutVer' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'get_data changed; patch not applied'; end if;
  d := replace(d, old_s, old_s || $q$ 'layout', r.layout, 'layoutVer', r.layout_ver,$q$);
  execute d;
end $do$;

-- and can save it
do $do$
declare d text; old_s text := $q$    when 'SAVE_ROOM_DOOR'         then app.save_room_door(email, pl->>'room', pl->>'door', rid)$q$;
begin
  d := pg_get_functiondef('app.api(text,text,jsonb)'::regprocedure);
  if position('SAVE_ROOM_LAYOUT' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'api changed; patch not applied'; end if;
  d := replace(d, old_s, old_s || E'\n    when ''SAVE_ROOM_LAYOUT''       then app.save_room_layout(email, pl->>''room'', pl->''layout'', coalesce(nullif(pl->>''expectedVer'', ''''), ''-1'')::int, rid)');
  execute d;
end $do$;

-- the Student Lounge's windows, door, counter and TV move out of room3d.js into its file
update app.rooms set layout = jsonb_set(layout, '{shell}', $j${
  "windows": { "N": [[0.15, 3.4], [6.1, 9.9]], "W": [[0.15, 5.85]] },
  "doors": { "S": [[8.0, 9.4]] },
  "counters": [{ "x0": 0.9, "z0": 5.58, "x1": 4.75, "z1": 6, "y": 0.756 }],
  "extras": [{ "n": "TV", "x0": 2.35, "z0": 5.9, "x1": 3.75, "z1": 6, "y0": 1.2, "y1": 1.9, "c": "#0d0d10" }],
  "views": {
    "aerial": { "label": "Aerial", "pos": [-3.2, 6.2, 9.6], "at": [5, 0.6, 3] },
    "door": { "label": "From the door", "pos": [8.7, 1.65, 5.7], "at": [2.5, 1.0, 2.2] },
    "sofa": { "label": "From the sofa", "pos": [1.2, 1.6, 0.5], "at": [8, 1.0, 4.2] },
    "top": { "label": "Top-down", "pos": [5, 15.5, 3.02], "at": [5, 0, 3] }
  } }$j$::jsonb)
 where name = 'Student Lounge' and not (layout ? 'shell');
