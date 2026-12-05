-- Student Lounge: one more wooden cabinet column on the east wall, between the FOP column and the Chiang Mai column.
-- The wall had no gap, so the six columns from FOP to the south corner (now SIX with the new one) share the same stretch (42.5% to 100%) equally.
do $$
declare lay jsonb; k text; p jsonb; h numeric := 57.5 / 6; ord int; nm text; nc text;
        order_of text[] := array['Szdswwr', 'NEW', 'Sw9iq0w', 'Sb4btrn', 'Sfbdwb1', 'Sdywqhf']; idx int;
        tiers text[] := array['SL-SC11', 'SL-LC11', 'SL-MC11'];
begin
  select layout->'things' into lay from app.rooms where name = 'Student Lounge';
  if exists (select 1 from app.things where room = 'Student Lounge' and name = 'SL-SC11') then raise exception 'already done'; end if;
  -- move the five existing columns
  for k in select jsonb_object_keys(lay) loop
    p := lay->k;
    idx := array_position(order_of, p->>'stack');
    if idx is not null and (p->'p'->>0)::numeric = 96 then
      lay := jsonb_set(lay, array[k, 'p'], jsonb_build_array(96, round(42.5 + (idx - 1) * h, 2), 4, round(h, 2)));
    end if;
  end loop;
  -- the new column: small on top, large in the middle, medium at the bottom (same as its neighbours)
  for ord in 1..3 loop
    nm := tiers[ord]; nc := app.new_loc_code();
    insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
      values ('place', nc, nm, 'Student Lounge', '', 'Communal', 'cabinet', 0, false, app.today(), true, true, false);
    lay := jsonb_set(lay, array[nc], jsonb_build_object('p', jsonb_build_array(96, round(42.5 + h, 2), 4, round(h, 2)), 'layer', 27, 'order', ord, 'stack', 'Snewcol1'));
  end loop;
  update app.rooms set layout = jsonb_set(layout, '{things}', lay), layout_ver = layout_ver + 1 where name = 'Student Lounge';
end $$;
