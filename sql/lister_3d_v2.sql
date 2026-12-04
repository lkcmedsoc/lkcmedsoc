-- Lister furniture, second pass (from the photo of the lounge): wooden coffee table, L-shaped sofa facing east,
-- three tables in a row at the window end (folding + wooden together, one more folding), and a hammock by the window.
-- The name hints drive the 3D model: "facing east" turns the sofa, "wooden" makes a table oak, "hammock" draws a hammock.
do $$
declare lay jsonb; c text; u record;
begin
  update app.things set name = 'LST Wooden coffee table' where room = 'Lister House Room' and kind = 'place' and name = 'LST Coffee table';
  update app.things set name = 'LST L-shaped sofa, facing east' where room = 'Lister House Room' and kind = 'place' and name = 'LST L-shaped sofa';
  update app.things set name = 'LST Folding table 1' where room = 'Lister House Room' and kind = 'place' and name = 'LST Folding table left';
  update app.things set name = 'LST Folding table 2' where room = 'Lister House Room' and kind = 'place' and name = 'LST Folding table right';
  if not exists (select 1 from app.things where room = 'Lister House Room' and name = 'LST Hammock') then
    insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
    values ('place', app.new_loc_code(), 'LST Hammock', 'Lister House Room', '', 'Joseph Lister', 'sofa', 1, true, app.today(), true, false, true);
  end if;
  select layout->'things' into lay from app.rooms where name = 'Lister House Room';
  for u in select t.code, t.name from app.things t where t.room = 'Lister House Room' and t.kind = 'place' loop
    lay := case u.name
      when 'LST L-shaped sofa, facing east' then jsonb_set(lay, array[u.code], '{"p": [52, 24, 19, 35], "layer": 23, "order": 0}')
      when 'LST Wooden coffee table'        then jsonb_set(lay, array[u.code], '{"p": [71, 47, 14, 17], "elev": [0, 16], "layer": 24, "order": 0}')
      when 'LST Wooden table'               then jsonb_set(lay, array[u.code], '{"p": [13, 48, 20, 14], "layer": 25, "order": 0}')
      when 'LST Folding table 1'            then jsonb_set(lay, array[u.code], '{"p": [13, 62, 20, 13], "layer": 26, "order": 0}')
      when 'LST Folding table 2'            then jsonb_set(lay, array[u.code], '{"p": [13, 22, 20, 13], "layer": 27, "order": 0}')
      when 'LST Hammock'                    then jsonb_set(lay, array[u.code], '{"p": [1.5, 26, 8, 40], "layer": 28, "order": 0}')
      else lay end;
  end loop;
  update app.rooms set layout = jsonb_set(layout, '{things}', lay), layout_ver = layout_ver + 1 where name = 'Lister House Room';
end $$;
