-- 3D layout for MedSoc Room (7 x 8.5 m), from the 4 room photos. Positions are guesses: nudge in the room editor.
-- p = [x%, y%, w%, d%] of the room. North (y=0) = window wall, East = glass whiteboard, West = tall cupboards + pillar; South = door.
-- 1% of width = 0.07 m, 1% of depth = 0.085 m. Chairs are not things yet, so none are drawn.
insert into app.things (kind, code, name, room, icon, fixture)
select 'place', v.code, v.name, 'MedSoc Room', v.icon, true
from (values ('L-MRPIL','MedSoc Room Pillar','box'), ('L-MRTV1','MedSoc Room TV','tv')) v(code,name,icon)
where not exists (select 1 from app.things t where t.code = v.code);
update app.rooms set layout_ver = layout_ver + 1, layout = jsonb_build_object(
 'shell', '{"doors":{"S":[[0.3,1.3]]},"windows":{"N":[[0.9,6.4]]}}'::jsonb,
 'things', '{
  "L-8WMTH":{"p":[0,58,8,14],"elev":[0,37],"stack":"MRLC1","order":2,"layer":1},
  "L-HSPB7":{"p":[0,58,8,14],"elev":[37,37],"stack":"MRLC1","order":1,"layer":2},
  "L-NUU59":{"p":[0,72,8,14],"elev":[0,37],"stack":"MRLC2","order":2,"layer":3},
  "L-UV2NT":{"p":[0,72,8,14],"elev":[37,37],"stack":"MRLC2","order":1,"layer":4},
  "L-USU5A":{"p":[0,7,8,17.6],"elev":[0,28],"layer":5},
  "L-RTNHS":{"p":[8,0,23,7],"elev":[0,28],"layer":6},
  "L-35SW7":{"p":[31,0,23,7],"elev":[0,28],"layer":7},
  "L-NDY6Z":{"p":[54,0,23,7],"elev":[0,28],"layer":8},
  "L-SXQWA":{"p":[77,0,23,7],"elev":[0,28],"layer":9},
  "L-4FEH4":{"p":[0,0,8.6,7],"elev":[0,28],"layer":10},
  "L-3D7PJ":{"p":[98.8,10,1.2,75],"elev":[33,44],"layer":11},
  "L-24HDZ":{"p":[34,19,29,56],"layer":12},
  "L-MRPIL":{"p":[0,25,8.6,20],"layer":14},
  "L-MRTV1":{"p":[40,1,18.6,2.4],"elev":[31,28],"layer":15},
  "L-FYQVA":{"p":[9,0.5,11,8],"elev":[28,12],"layer":13}
 }'::jsonb)
where name = 'MedSoc Room';

-- Later changes (already applied): the corner piece is a fixture; MC-01 = 2 doors, SC-01 = 1 door beside the pillar; north cabinets 2 vented doors each.
insert into app.things (kind, code, name, room, icon, fixture)
select 'place','L-MRCRN','MedSoc Room Corner Counter','MedSoc Room','box',true
where not exists (select 1 from app.things where code='L-MRCRN');
update app.rooms set layout_ver = layout_ver + 1,
 layout = jsonb_set(layout, '{things}', (layout->'things') || '{
  "L-MRCRN":{"p":[0,0,8.6,7],"elev":[0,28],"layer":16},
  "L-USU5A":{"p":[0,7,8,11.8],"elev":[0,28],"layer":5},
  "L-4FEH4":{"p":[0,18.8,8,5.9],"elev":[0,28],"layer":10}
 }'::jsonb)
where name='MedSoc Room';
update app.rooms set layout_ver = layout_ver + 1,
 layout = jsonb_set(layout, '{shell,cabinets}', '{"L-RTNHS":{"doors":2,"vent":true,"face":"S"},"L-35SW7":{"doors":2,"vent":true,"face":"S"},"L-NDY6Z":{"doors":2,"vent":true,"face":"S"},"L-SXQWA":{"doors":2,"vent":true,"face":"S"}}'::jsonb, true)
where name='MedSoc Room';

-- One combined top over the north cabinets (already applied).
insert into app.things (kind, code, name, room, icon, fixture)
select 'place','L-MRTOP','MedSoc Room Cabinet Top','MedSoc Room','box',true
where not exists (select 1 from app.things where code='L-MRTOP');
update app.rooms set layout_ver = layout_ver + 1,
 layout = jsonb_set(jsonb_set(layout, '{things}', (layout->'things') || '{"L-MRTOP":{"p":[0,0,100,7.6],"elev":[28,2.5],"layer":17}}'::jsonb),
   '{shell,cabinets,L-MRTOP}', '{"doors":1,"face":"S"}'::jsonb, true)
where name='MedSoc Room';

-- Make the top L-shaped: extra rectangle down the west wall (already applied; needs the room3d.js "more" option).
update app.rooms set layout_ver = layout_ver + 1,
 layout = jsonb_set(layout, '{shell,cabinets,L-MRTOP}', '{"doors":1,"face":"S","more":[[0,7.6,9,17.1]]}'::jsonb)
where name = 'MedSoc Room';
