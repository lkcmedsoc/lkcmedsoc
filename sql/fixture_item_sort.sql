-- Sorting the 75 things that were neither a fixture nor an item (2026-12-03, decided with the user).
-- Fixtures (51): Student Lounge + MedSoc Room cupboards, shelves, counter, pillars, whiteboard, meeting table; Music Room Window.
-- Items (23, counted, drawn on the map): fridge, pool cue racks, drums, music room cabinet, lockers, every sofa / coffee table / table in the house rooms.
-- Deleted (1): the empty "-" in MedSoc Room.
do $$
declare nf int; ni int; nd int;
begin
  with u as (
    update app.things set fixture = true, counted = false
    where kind = 'place' and not fixture and not counted
      and ( (room = 'Student Lounge' and name not in ('Fridge', 'Pool Cue Racks'))
         or (room = 'MedSoc Room' and name <> '-')
         or (room = 'Music Room' and name = 'Window') )
    returning 1) select count(*) into nf from u;
  with u as (
    update app.things set counted = true, qty = 1
    where kind = 'place' and not fixture and not counted
      and ( (room = 'Student Lounge' and name in ('Fridge', 'Pool Cue Racks'))
         or room in ('Curie House Room', 'Osler House Room', 'LBK House Room', 'WLT House Room', 'Fleming House Room', 'Franklin House Room', 'Lockers')
         or (room = 'Music Room' and name <> 'Window') )
    returning 1) select count(*) into ni from u;
  with u as (
    delete from app.things t where t.kind = 'place' and t.room = 'MedSoc Room' and t.name = '-'
      and not exists (select 1 from app.things c where c.inside = t.code)
    returning 1) select count(*) into nd from u;
  if nf <> 51 or ni <> 23 or nd <> 1 then raise exception 'unexpected counts: fixtures %, items %, deleted %', nf, ni, nd; end if;
end $$;
