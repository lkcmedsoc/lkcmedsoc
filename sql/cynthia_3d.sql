-- Cynthia House Room: 3D model built from the user's photos (room 10.5 x 6 m, door E, windows W, glass wall N near the door;
-- all sizes are by eye). Same cabinet wall as Curie (CYN-01..06, TV niche between 03 and 04, narrow shelf bay at its west end),
-- then what only Cynthia has: a white partition wall (map-only scenery), a 4-column shelf unit behind it at the window end,
-- a glass whiteboard on the north wall, a wooden table in the window corner, black leather sofa, dark L-shaped sofa and a wooden coffee table.
-- Fixtures are copied from Curie by name (CUR -> CYN). Safe to re-run: does nothing once Cynthia has places.
do $$
declare cur jsonb; t jsonb := '{}'::jsonb; r record; c text; e jsonb; nm text; l numeric; n int := 0;
begin
  if exists (select 1 from app.things where room = 'Cynthia House Room' and kind = 'place') then return; end if;
  select layout into cur from app.rooms where name = 'Curie House Room';

  for r in
    select x.code ccode, x.name cname, x.icon from app.things x
    where x.room = 'Curie House Room' and x.kind = 'place' and x.fixture and cur->'things' ? x.code and x.name <> 'CUR Shelf unit'
  loop
    nm := case r.cname when 'Curie TV' then 'CYN TV' when 'CUR TV shelf' then 'CYN TV niche shelf' else regexp_replace(r.cname, '^CUR', 'CYN') end;
    insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
    values ('place', app.new_loc_code(), nm, 'Cynthia House Room', '', 'Cynthia Goh', r.icon, 0, false, app.today(), true, true, false)
    returning code into c;
    e := cur->'things'->r.ccode;
    if r.cname = 'CUR TV shelf' then e := jsonb_set(e, '{p}', '[55.556, 92, 22.222, 8]');
    elsif r.cname = 'Curie TV' then e := jsonb_set(e, '{p}', '[61.52, 97.5, 10.29, 1.5]');
    else
      l := 33.333 + ((e->'p'->>0)::numeric - 17.5) / 12.96 * 11.111;
      e := jsonb_set(e, '{p}', jsonb_build_array(round(l, 3), 90, 11.111, 10));
    end if;
    if e ? 'stack' then e := jsonb_set(e, '{stack}', to_jsonb(regexp_replace(e->>'stack', '^CUR', 'CYN'))); end if;
    t := t || jsonb_build_object(c, e);
    n := n + 1;
  end loop;

  -- fixtures only Cynthia has
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'CYN Shelf unit', 'Cynthia House Room', '', 'Cynthia Goh', 'shelf', 0, false, app.today(), true, true, false) returning code into c;
  t := t || jsonb_build_object(c, '{"p": [25.71, 90, 7.62, 10], "layer": 40, "order": 0, "elev": [0, 85]}'::jsonb);
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'CYN Shelf unit (window end)', 'Cynthia House Room', '', 'Cynthia Goh', 'shelf', 0, false, app.today(), true, true, false) returning code into c;
  t := t || jsonb_build_object(c, '{"p": [0.95, 90, 18.1, 10], "layer": 41, "order": 0, "elev": [0, 85]}'::jsonb);
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'CYN Whiteboard', 'Cynthia House Room', '', 'Cynthia Goh', 'shelf', 0, false, app.today(), true, true, false) returning code into c;
  t := t || jsonb_build_object(c, '{"p": [7.62, 0, 24.76, 1.2], "layer": 42, "order": 0, "elev": [33, 40]}'::jsonb);

  -- furniture (counted places, standing in the room)
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'CYN Black leather sofa', 'Cynthia House Room', '', 'Cynthia Goh', 'sofa', 1, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p": [47.62, 1.67, 20.95, 15], "layer": 43, "order": 0}'::jsonb);
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'CYN L-shaped sofa, facing east', 'Cynthia House Room', '', 'Cynthia Goh', 'sofa', 1, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p": [31.43, 38.33, 14.29, 36.67], "layer": 44, "order": 0}'::jsonb);
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'CYN Wooden coffee table', 'Cynthia House Room', '', 'Cynthia Goh', 'table', 1, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p": [50.48, 56.67, 11.43, 11.67], "elev": [0, 17], "layer": 45, "order": 0}'::jsonb);
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'CYN Wooden table', 'Cynthia House Room', '', 'Cynthia Goh', 'table', 1, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p": [6.67, 20, 12.38, 13.33], "layer": 46, "order": 0}'::jsonb);

  update app.rooms set width = '10.5', depth = '6', door = 'E', layout_ver = layout_ver + 1,
    layout = jsonb_build_object(
      'shell', jsonb_build_object(
        'doors', '{"E":[[4.2,5.3]]}'::jsonb,
        'windows', '{"W":[[0.15,5.85]],"N":[[6.6,10.3]]}'::jsonb,
        'views', '{"aerial":{"at":[5.2,0.9,3.2],"pos":[14.5,6.5,-3.5],"label":"Aerial"}}'::jsonb,
        'extras', '[{"n":"Partition wall","s":true,"c":"#f2f0ec","x0":2.0,"x1":2.7,"z0":3.6,"z1":4.8,"y0":0.0,"y1":2.7}]'::jsonb),
      'things', t)
  where name = 'Cynthia House Room';
  raise notice 'cloned % fixtures from Curie', n;
end $$;
select code, name, fixture, qty from app.things where room = 'Cynthia House Room' and kind = 'place' order by name;

-- Fix (applied): the 3D code draws a stacked cabinet that touches the east wall in wood, and Cynthia has no wooden cabinet,
-- so the cabinet wall, TV, TV shelf and the narrow shelf bay moved 1.5 % (0.15 m) west and the partition 0.2 m west with them.
-- Also: door moved to the east wall's south end (z 4.2-5.3); partition shortened to z 3.6-4.8 so there is a walkway to the shelves.

-- Second fix (applied 2026-12-05, from the user): only ONE cabinet column each side of the TV, and one continuous shelf run from the
-- cabinets to the window. CYN-02 and CYN-05 deleted, 03/04/06 renumbered 02/03/04; room is now 8.5 x 6 m; the partition became a
-- free-standing pillar (map scenery, z 3.6-4.8) with a walkway to the shelves; shelf units meet end to end (x 0.1-3.68);
-- furniture, whiteboard, glass wall (N) and camera re-placed for the narrower room. Positions are by eye.
