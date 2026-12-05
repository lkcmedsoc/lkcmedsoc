-- Open Space: 3D room file built from the user's photos (size ~25 m x 7 m is a guess).
-- Ping-pong tables (one entry, qty 2, two copies on the map), the white slatted 3-door cabinet (its body is a map-only
-- scenery extra ("s": no tooltip, like a window); the entry in the logs is just its top, the "worktop"), the vending machine (fixture), the south windows are the gym glass wall.
-- Safe to re-run: does nothing once Open Space has places.
do $$
declare pp text; wt text; vm text;
begin
  if exists (select 1 from app.things where room = 'Open Space' and kind = 'place') then return; end if;

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'Ping-pong Table', 'Open Space', '', 'Sports Committee', 'game', 2, true, app.today(), false, false, true)
  returning code into pp;
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'White Cabinet Worktop', 'Open Space', '', 'Sports Committee', 'cabinet', 0, false, app.today(), true, true, false)
  returning code into wt;
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'Vending Machine', 'Open Space', '', 'Sports Committee', 'fridge', 0, false, app.today(), false, true, false)
  returning code into vm;

  update app.rooms set width = '25', depth = '7', door = 'N', layout_ver = layout_ver + 1,
    layout = jsonb_build_object(
      'shell', jsonb_build_object(
        'doors', '{"N":[[1.5,3.3]]}'::jsonb,
        'windows', '{"S":[[0.15,24.85]]}'::jsonb,
        'views', '{"aerial":{"at":[12.5,0.9,3.5],"pos":[12.5,14,-12],"label":"Aerial"}}'::jsonb,
        'extras', '[{"n":"White slatted cabinet","s":true,"c":"#f2f1ee","x0":18.0,"x1":19.4,"z0":6.6,"z1":7.0,"y0":0.0,"y1":0.87}]'::jsonb),
      'things', jsonb_build_object(
        pp, '{"p":[30,39.1,10.96,21.8],"also":[[54,39.1,10.96,21.8]],"layer":30,"order":0}'::jsonb,
        wt, '{"p":[72,94.3,5.6,5.7],"layer":31,"order":0}'::jsonb,
        vm, '{"p":[12,88.6,3.6,11.4],"layer":32,"order":0}'::jsonb))
  where name = 'Open Space';
end $$;
select code, name, qty from app.things where room = 'Open Space' and kind = 'place';
