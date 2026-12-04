-- Lister House Room: places + 3D room file, built from the user's photos (positions and room size are guesses).
-- Same arrangement as Osler/LBK: glass wall at the west end, cabinets + TV on the north wall, door on the east wall.
-- Photo extras: whiteboard on the south wall by the window, three tables at the window end (wooden + two folding),
-- black leather sofa on the south wall, dark L-shaped sofa and coffee table in the lounge. Hammock, chairs, bean bags,
-- sheep stools and the boxes/shoe rack in the north-east corner are not modelled (no records).
-- Safe to re-run: does nothing once Lister has places.
do $$
declare lay jsonb; cm jsonb;
begin
  if exists (select 1 from app.things where room = 'Lister House Room' and kind = 'place') then return; end if;

  -- cabinets, TV, shelf units, coffee table copied from LBK (not its single sofa)
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  select 'place', app.new_loc_code(), replace(replace(t.name, 'LBK TV', 'LST TV'), 'LBK', 'LST'), 'Lister House Room', '', 'Joseph Lister',
         t.icon, t.qty, t.counted, app.today(), t.holds, t.fixture, t.in_room
  from app.things t where t.room = 'LBK House Room' and t.kind = 'place' and t.inside = '' and t.name not in ('LBK Sofa', 'LBK Coffee table');

  -- furniture seen in the photos (items drawn on the map)
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  select 'place', app.new_loc_code(), v.n, 'Lister House Room', '', 'Joseph Lister', v.i, 1, true, app.today(), true, false, true
  from (values ('LST Leather sofa', 'sofa'), ('LST L-shaped sofa', 'sofa'), ('LST Coffee table', 'table'),
               ('LST Wooden table', 'table'), ('LST Folding table left', 'table'), ('LST Folding table right', 'table')) v(n, i);

  -- positions: LBK's entries by name for the copied things, then the new furniture
  select jsonb_object_agg(t.code, e.value) into lay
  from app.things t
  join app.things ot on ot.room = 'LBK House Room' and ot.kind = 'place' and replace(replace(ot.name, 'LBK TV', 'LST TV'), 'LBK', 'LST') = t.name
  join app.rooms o on o.name = 'LBK House Room'
  join jsonb_each(o.layout->'things') e on e.key = ot.code
  where t.room = 'Lister House Room' and t.kind = 'place';

  cm := jsonb_build_object(
    'LST Leather sofa',        '{"p": [56, 86, 24, 14], "layer": 22, "order": 0}'::jsonb,
    'LST L-shaped sofa',       '{"p": [52, 30, 12, 26], "layer": 23, "order": 0}'::jsonb,
    'LST Coffee table',        '{"p": [67, 38, 12, 14], "elev": [0, 17], "layer": 24, "order": 0}'::jsonb,
    'LST Wooden table',        '{"p": [24, 45, 17, 16], "layer": 25, "order": 0}'::jsonb,
    'LST Folding table left',  '{"p": [6, 50, 20, 14], "layer": 26, "order": 0}'::jsonb,
    'LST Folding table right', '{"p": [28, 14, 12, 26], "layer": 27, "order": 0}'::jsonb);
  select lay || jsonb_object_agg(t.code, cm->t.name) into lay from app.things t where t.room = 'Lister House Room' and t.kind = 'place' and cm ? t.name;

  update app.rooms r set width = o.width, depth = o.depth, door = o.door, layout_ver = r.layout_ver + 1,
    layout = jsonb_build_object('things', lay,
      'shell', jsonb_set(o.layout->'shell', '{extras}',
        coalesce(o.layout->'shell'->'extras', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
          'n', 'Whiteboard', 'c', '#c4d6d0', 'x0', 0.8, 'x1', 3.8, 'z0', o.depth - 0.06, 'z1', o.depth - 0.01, 'y0', 0.9, 'y1', 1.9))))
  from app.rooms o where r.name = 'Lister House Room' and o.name = 'LBK House Room';
end $$;
