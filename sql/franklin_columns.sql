-- Franklin House Room: group each cabinet column into one fixture (FRK-01 .. FRK-06) that holds its Upper / Mid / Lower shelves.
-- Same as sql/curie_columns.sql (save_room_layout already accepts things inside a fixture). The room file still positions the shelves.
do $$
declare i int; tmpl app.things; pc text; n int;
begin
  for i in 1..6 loop
    select * into tmpl from app.things where room = 'Franklin House Room' and name = 'FRK-0' || i || ' Upper';
    if not found then raise exception 'FRK-0% Upper not found', i; end if;
    if exists (select 1 from app.things where room = 'Franklin House Room' and inside = '' and name = 'FRK-0' || i) then continue; end if;
    pc := app.new_loc_code();
    insert into app.things (kind, code, name, room, inside, owner, contact, shared, notes, icon, qty, counted, added, photo, description, legacy_location, holds, fixture)
    values ('place', pc, 'FRK-0' || i, tmpl.room, '', tmpl.owner, tmpl.contact, tmpl.shared, '', tmpl.icon, 0, false, tmpl.added, '', '', '', true, true);
    update app.things set inside = pc, owner = '' where room = 'Franklin House Room' and inside = '' and name ~ ('^FRK-0' || i || ' (Upper|Mid|Lower)$');
    get diagnostics n = row_count;
    if n < 2 then raise exception 'column % moved only % shelves', i, n; end if;
  end loop;
end $$;
