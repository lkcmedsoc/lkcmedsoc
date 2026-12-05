-- LBK House Room, second pass from the user's photos (positions by eye; room 9 x 6 m, cabinets N, windows W, glass door wall E, blue wall S).
-- Maroon leather sofa against the glass wall, white coffee table moved in front of it, three white tables (two at the window end,
-- one by the cabinets), two cream beanbags (one entry, qty 2, two copies on the map), glass whiteboard on the south wall at the window end.
-- "LBK Sofa" is renamed "LBK Sofa bed (sage)" (the pale sage sofa bed against the blue crest wall); room3d.js now draws "maroon" and "sofa bed" sofas in those colours.
-- Not modelled: black chairs, poufs, the white fridge and air purifier (still loose items). Applied 2026-12-05.
do $$
declare lay jsonb; c text;
begin
  if exists (select 1 from app.things where room = 'LBK House Room' and name = 'LBK Maroon leather sofa') then return; end if;
  select layout->'things' into lay from app.rooms where name = 'LBK House Room';
  update app.things set name = 'LBK Sofa bed (sage)' where room = 'LBK House Room' and kind = 'place' and name = 'LBK Sofa';
  select code into c from app.things where room = 'LBK House Room' and name = 'LBK Coffee table';
  lay := jsonb_set(lay, array[c], '{"p": [76.67, 30, 10, 15], "elev": [0, 17], "layer": 23, "order": 0}');
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK Maroon leather sofa', 'LBK House Room', '', 'Lim Boon Keng', 'sofa', 1, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [90, 16.67, 10, 36.67], "layer": 24, "order": 0}');
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK White table 1', 'LBK House Room', '', 'Lim Boon Keng', 'table', 1, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [54.44, 31.67, 15.56, 13.33], "layer": 25, "order": 0}');
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK White table 2', 'LBK House Room', '', 'Lim Boon Keng', 'table', 1, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [8.89, 75, 15.56, 13.33], "layer": 26, "order": 0}');
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK White table 3', 'LBK House Room', '', 'Lim Boon Keng', 'table', 1, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [8.89, 26.67, 15.56, 13.33], "layer": 27, "order": 0}');
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK Beanbag', 'LBK House Room', '', 'Lim Boon Keng', '', 2, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [81.11, 70, 11.11, 16.67], "also": [[43.33, 15, 11.11, 15]], "layer": 28, "order": 0}');
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK Whiteboard', 'LBK House Room', '', 'Lim Boon Keng', 'shelf', 0, false, app.today(), true, true, false) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [6.67, 98.8, 28.89, 1.2], "layer": 29, "order": 0, "elev": [33, 40]}');
  update app.rooms set layout = jsonb_set(layout, '{things}', lay), layout_ver = layout_ver + 1 where name = 'LBK House Room';
end $$;

-- Third pass (applied 2026-12-05): a fourth white table, 16 black chairs (one entry, qty 16, four around each table, each copy a map copy) and 2 blue poufs.
do $$
declare lay jsonb; c text; tb record; k int; cx numeric; ps jsonb := '[]'::jsonb;
begin
  if exists (select 1 from app.things where room = 'LBK House Room' and name = 'LBK White table 4') then return; end if;
  select layout->'things' into lay from app.rooms where name = 'LBK House Room';
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK White table 4', 'LBK House Room', '', 'Lim Boon Keng', 'table', 1, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [35.56, 55, 15.56, 13.33], "layer": 30, "order": 0}');
  for tb in select * from (values (4.9, 1.9, 2.7), (0.8, 4.5, 5.3), (0.8, 1.6, 2.4), (3.2, 3.3, 4.1)) v(x0, z0, z1) loop
    for k in 0..1 loop
      cx := tb.x0 + 0.35 + 0.7 * k;
      ps := ps || jsonb_build_array(jsonb_build_array(round((cx - 0.225) / 9 * 100, 2), round((tb.z0 - 0.5) / 6 * 100, 2), 5.0, 7.5));
      ps := ps || jsonb_build_array(jsonb_build_array(round((cx - 0.225) / 9 * 100, 2), round((tb.z1 + 0.05) / 6 * 100, 2), 5.0, 7.5));
    end loop;
  end loop;
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK Black chair', 'LBK House Room', '', 'Lim Boon Keng', '', 16, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], jsonb_build_object('p', ps->0, 'also', ps - 0, 'layer', 31, 'order', 0));
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'LBK Blue pouf', 'LBK House Room', '', 'Lim Boon Keng', '', 2, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [80, 46.67, 5, 7.5], "also": [[71.11, 48.33, 5, 7.5]], "layer": 32, "order": 0}');
  update app.rooms set layout = jsonb_set(layout, '{things}', lay), layout_ver = layout_ver + 1 where name = 'LBK House Room';
end $$;

-- Merge (applied 2026-12-05, from the user): the four white tables are ONE entry, 'LBK White table', qty 4.
-- Kept the code of 'LBK White table 1' (p [54.44,31.67,15.56,13.33]); the other three positions are stored as layout 'also' copies
-- ([8.89,75], [8.89,26.67], [35.56,55], same size); tables 2-4 deleted from app.things; layout_ver bumped.
