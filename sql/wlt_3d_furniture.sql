-- WLT House Room: furniture from the user's two photos (positions by eye; room 9 x 6 m, cabinet wall on the south side).
-- The sofa is a cream leather L-shape in the middle of the room facing the TV (was a plain sofa on the north wall); the coffee table
-- is black and sits between sofa and TV. Added: black dining table (window end), two black desks on the north wall, black chairs (qty 5),
-- black moon chairs (qty 2), Poang chairs (qty 2), small stool tables (qty 2), grey beanbags (qty 2).
do $$
declare c text; t jsonb;
begin
  if exists (select 1 from app.things where room = 'WLT House Room' and name = 'WLT Black dining table') then return; end if;
  select layout->'things' into t from app.rooms where name = 'WLT House Room';

  update app.things set name = 'WLT Cream leather L-shaped sofa, facing south' where code = 'L-98HAH';
  update app.things set name = 'WLT Black coffee table' where code = 'L-C5JTN';
  t := jsonb_set(t, '{L-98HAH,p}', '[44,36,26,22]');
  t := jsonb_set(t, '{L-C5JTN,p}', '[48,66,12,10]');

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'WLT Black dining table', 'WLT House Room', '', 'Wu Lien-Teh', 'table', 1, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p":[6,24,13,40],"layer":30,"order":0}'::jsonb);

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'WLT Black desk', 'WLT House Room', '', 'Wu Lien-Teh', 'table', 2, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p":[20,1,16,11],"also":[[42,1,16,11]],"layer":31,"order":0}'::jsonb);

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'WLT Black chair', 'WLT House Room', '', 'Wu Lien-Teh', 'chair', 5, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p":[19.8,30,5,7.5],"also":[[19.8,50,5,7.5],[0.5,30,5,7.5],[0.5,50,5,7.5],[26,14,5,7.5]],"layer":32,"order":0}'::jsonb);

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'WLT Black moon chair', 'WLT House Room', '', 'Wu Lien-Teh', 'chair', 2, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p":[32,58,8,11],"also":[[84,48,8,11]],"layer":33,"order":0}'::jsonb);

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'WLT Poang chair (cream)', 'WLT House Room', '', 'Wu Lien-Teh', 'chair', 2, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p":[84,66,9,11],"also":[[8,72,9,11]],"layer":34,"order":0}'::jsonb);

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'WLT Stool table', 'WLT House Room', '', 'Wu Lien-Teh', 'table', 2, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p":[50,16,6,8],"also":[[4,78,6,8]],"elev":[0,45],"layer":35,"order":0}'::jsonb);

  insert into app.things (kind, code, name, room, inside, owner, icon, qty, counted, added, holds, fixture, in_room)
  values ('place', app.new_loc_code(), 'WLT Grey beanbag', 'WLT House Room', '', 'Wu Lien-Teh', 'beanbag', 2, true, app.today(), true, false, true) returning code into c;
  t := t || jsonb_build_object(c, '{"p":[62,18,10,13],"also":[[74,12,10,13]],"layer":36,"order":0}'::jsonb);

  update app.rooms set layout = jsonb_set(layout, '{things}', t), layout_ver = layout_ver + 1 where name = 'WLT House Room';
end $$;
select name, qty from app.things where room = 'WLT House Room' and in_room order by name;
