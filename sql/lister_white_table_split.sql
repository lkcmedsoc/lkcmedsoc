-- Lister: "White Table" was one entry with qty 2 but two tables stand in the room. One entry per model: split it in two.
do $$
declare w app.items; nid bigint; ncode text;
begin
  select * into w from app.items where code = 'L-RRFJG';
  if w.qty <> 2 then raise exception 'unexpected qty %', w.qty; end if;
  insert into app.items (body, name, added, qty, room, location, remarks, photo_url, description, loc_code)
    values (w.body, w.name, w.added, 1, w.room, w.location, w.remarks, w.photo_url, w.description, w.loc_code) returning id, code into nid, ncode;
  update app.things t set shared = s.shared, contact = s.contact, notes = s.notes, icon = 'table', bringing = s.bringing,
      kind = 'place', counted = true, in_room = true, inside = ''
    from app.things s where s.id = w.id and t.id = nid;
  update app.things set qty = 1 where id = w.id;
  update app.rooms set layout = jsonb_set(layout, array['things', ncode], '{"p":[13,22,20,13],"layer":27,"order":0}'::jsonb), layout_ver = layout_ver + 1 where name = 'Lister House Room';
end $$;
