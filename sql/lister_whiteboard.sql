-- Lister whiteboard: a fixture standing on the south wall (replaces the drawn-on extra of the same name).
update app.things set kind='place', fixture=true, counted=false, in_room=false, qty=0, inside='', icon='' where code='L-ZPBC9' and room='Lister House Room';
update app.rooms set
  layout = jsonb_set(jsonb_set(layout, '{shell,extras}', coalesce((select jsonb_agg(e) from jsonb_array_elements(layout->'shell'->'extras') e where e->>'n' <> 'Whiteboard'), '[]'::jsonb)),
    '{things,L-ZPBC9}', '{"p":[8.9,99,33.3,1],"elev":[33.3,37],"layer":30,"order":0}'::jsonb),
  layout_ver = layout_ver + 1
where name = 'Lister House Room';
