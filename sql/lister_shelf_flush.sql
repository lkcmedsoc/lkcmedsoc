-- Lister shelf: as deep and as tall as the cabinets beside it (flush front, full height).
update app.rooms set layout = jsonb_set(layout, '{things,L-M8X6R}', (layout->'things'->'L-M8X6R') || '{"p":[2.2,0,15,10],"elev":[0,99.5]}'::jsonb), layout_ver = layout_ver + 1 where name = 'Lister House Room';
