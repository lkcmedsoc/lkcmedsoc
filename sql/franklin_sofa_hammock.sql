-- Franklin House Room: the missing dark L-shaped sofa (south of the coffee table, back to the south, so "facing north") and the
-- hammock (along the north window wall between the wooden and folding tables). Positions are by eye from the user's photos. Applied 2026-12-05.
-- Existing "FRK Sofa" (west wall, facing east) is kept as it was.
do $$
declare lay jsonb; c text;
begin
  if exists (select 1 from app.things where room = 'Franklin House Room' and name in ('FRK L-shaped sofa, facing north', 'FRK Hammock')) then return; end if;
  select layout->'things' into lay from app.rooms where name = 'Franklin House Room';
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'FRK L-shaped sofa, facing north', 'Franklin House Room', '', 'Rosalind Franklin', 'sofa', 1, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [14.7, 70, 23.2, 16.7], "layer": 47, "order": 0}');
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'FRK Hammock', 'Franklin House Room', '', 'Rosalind Franklin', 'sofa', 1, true, app.today(), true, false, true) returning code into c;
  lay := jsonb_set(lay, array[c], '{"p": [36.84, 1.67, 29.47, 8.89], "layer": 48, "order": 0}');
  update app.rooms set layout = jsonb_set(layout, '{things}', lay), layout_ver = layout_ver + 1 where name = 'Franklin House Room';
end $$;
