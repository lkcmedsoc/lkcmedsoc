-- The door wall of every house room is one all-glass wall (the user, 2026-12-05). The door range becomes the whole wall
-- (the 3D code draws every door span as floor-to-2.2 m glass with mullions). Franklin's south wall is only 0-4.5 m (L-shaped room).
-- Cynthia's invented glass on its north wall is dropped. Applied.
update app.rooms r set layout_ver = layout_ver + 1,
  layout = jsonb_set(
    case when r.name = 'Cynthia House Room' then jsonb_set(r.layout, '{shell,windows}', (r.layout->'shell'->'windows') - 'N') else r.layout end,
    '{shell,doors}',
    jsonb_build_object(r.door, case r.name when 'Franklin House Room' then '[[0.15,4.35]]'::jsonb else '[[0.15,5.85]]'::jsonb end))
where r.name like '%House Room' and r.door <> '' and r.layout->'shell' is not null;
