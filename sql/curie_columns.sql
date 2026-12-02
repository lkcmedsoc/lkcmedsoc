-- Curie House Room: group each cabinet column into one fixture (CUR-01 .. CUR-06) that holds its Upper / Mid / Lower shelves.
-- The shelves keep their own positions in the room file, so the 3D model is unchanged. A shelf's owner is blank (follows its column).
-- save_room_layout now accepts a thing that sits inside another fixture (it used to accept only top-level things).
do $$
declare i int; tmpl app.things; pc text; n int;
begin
  for i in 1..6 loop
    select * into tmpl from app.things where room = 'Curie House Room' and name = 'CUR-0' || i || ' Upper';
    if not found then raise exception 'CUR-0% Upper not found', i; end if;
    if exists (select 1 from app.things where room = 'Curie House Room' and inside = '' and name = 'CUR-0' || i) then continue; end if;
    pc := app.new_loc_code();
    insert into app.things (kind, code, name, room, inside, owner, contact, shared, notes, icon, qty, counted, added, photo, description, legacy_location, holds, fixture)
    values ('place', pc, 'CUR-0' || i, tmpl.room, '', tmpl.owner, tmpl.contact, tmpl.shared, '', tmpl.icon, 0, false, tmpl.added, '', '', '', true, true);
    update app.things set inside = pc, owner = '' where room = 'Curie House Room' and inside = '' and name ~ ('^CUR-0' || i || ' (Upper|Mid|Lower)$');
    get diagnostics n = row_count;
    if n < 2 then raise exception 'column % moved only % shelves', i, n; end if;
  end loop;
end $$;

do $$
declare d text; nd text;
begin
  d := pg_get_functiondef('app.save_room_layout'::regproc);
  nd := replace(d, 'l.code = k and l.room = v_room and l.inside = ''''', 'l.code = k and l.room = v_room');
  if nd = d then raise exception 'save_room_layout pattern not found'; end if;
  execute nd;
end $$;
