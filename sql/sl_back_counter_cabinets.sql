-- Student Lounge, back wall (under the TV): the real row is 5 two-door cabinets with a one-door cabinet at each end.
-- The model had 4 two-door (SL-MC-07 to 10) and one one-door (SL-SC-07, left end). Adds the fifth two-door (SL-MC-06) and the right-hand one-door end (SL-SC-06),
-- as empty Communal cabinets (change owner and names in the table), and stretches the counter over them (0.9 m to 6.05 m).
do $$
declare lay jsonb; mc text; sc text;
begin
  if exists (select 1 from app.things where room = 'Student Lounge' and name in ('SL-MC-06', 'SL-SC-06')) then raise exception 'already done'; end if;
  select layout->'things' into lay from app.rooms where name = 'Student Lounge';
  mc := app.new_loc_code();
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
    values ('place', mc, 'SL-MC-06', 'Student Lounge', '', 'Communal', 'cabinet', 0, false, app.today(), true, true, false);
  sc := app.new_loc_code();
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
    values ('place', sc, 'SL-SC-06', 'Student Lounge', '', 'Communal', 'cabinet', 0, false, app.today(), true, true, false);
  lay := jsonb_set(lay, array[mc], jsonb_build_object('p', jsonb_build_array(47.5, 93.5, 8.5, 6.5), 'elev', jsonb_build_array(0, 28), 'layer', 15, 'order', 0));
  lay := jsonb_set(lay, array[sc], jsonb_build_object('p', jsonb_build_array(56, 93.5, 4.5, 6.5), 'elev', jsonb_build_array(0, 28), 'layer', 14, 'order', 0));
  update app.rooms set layout = jsonb_set(jsonb_set(layout, '{things}', lay), '{shell,counters,0,x1}', '6.05'::jsonb), layout_ver = layout_ver + 1 where name = 'Student Lounge';
end $$;

-- TV: centred over the second 2-door cabinet from the right (SL-MC-07, 3.9 m to 4.75 m), same 1.4 m width.
update app.rooms set layout = jsonb_set(jsonb_set(layout, '{shell,extras,0,x0}', '3.625'::jsonb), '{shell,extras,0,x1}', '5.025'::jsonb), layout_ver = layout_ver + 1
 where name = 'Student Lounge' and layout->'shell'->'extras'->0->>'n' = 'TV';

-- "Student Lounge Cabinet Top": a fixture over the whole back-wall row (like "MedSoc Room Cabinet Top"), so things can be placed on top of the cabinets.
do $$
declare lay jsonb; c text; mx int;
begin
  if exists (select 1 from app.things where room = 'Student Lounge' and name = 'Student Lounge Cabinet Top') then raise exception 'already done'; end if;
  select layout->'things' into lay from app.rooms where name = 'Student Lounge';
  select max((v->>'layer')::int) into mx from jsonb_each(lay) e(k,v);
  c := app.new_loc_code();
  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
    values ('place', c, 'Student Lounge Cabinet Top', 'Student Lounge', '', '', 'box', 0, false, app.today(), true, true, false);
  lay := jsonb_set(lay, array[c], jsonb_build_object('p', jsonb_build_array(9, 93.5, 51.5, 6.5), 'elev', jsonb_build_array(28, 2.5), 'layer', coalesce(mx,0) + 1));
  update app.rooms set layout = jsonb_set(layout, '{things}', lay), layout_ver = layout_ver + 1 where name = 'Student Lounge';
end $$;
