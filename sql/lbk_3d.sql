-- 3D room file for LBK House Room, built from photos. Same arrangement as Osler: glass on the west wall (far end),
-- cabinet + TV wall on the north, sofa and coffee table on the south side, door on the east wall (door position is a guess).
-- Copies Osler's shell and positions, matching things by name (OSL -> LBK, "Osler TV" -> "LBK TV").
update app.rooms l set door = o.door, width = o.width, depth = o.depth, layout_ver = l.layout_ver + 1,
  layout = jsonb_build_object('shell', o.layout->'shell',
    'things', (select jsonb_object_agg(t.code, e.value)
       from app.things t
       join jsonb_each(o.layout->'things') e on true
       join app.things ot on ot.code = e.key
       where t.room = l.name and t.inside = '' and t.kind = 'place'
         and t.name = replace(replace(ot.name, 'OSL', 'LBK'), 'Osler TV', 'LBK TV')))
from app.rooms o
where l.name = 'LBK House Room' and o.name = 'Osler House Room';
