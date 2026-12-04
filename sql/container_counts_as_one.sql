-- A counted thing that holds something is one thing. Fixtures are not counted and are left alone.
--   * putting something inside a counted thing whose quantity is more than 1 is refused, with a message
--   * while a counted thing holds something, its quantity cannot be set above 1
--   * when everything is taken out, the quantity can be raised again
-- A standing item with nothing inside it (seven chairs in a room) keeps its quantity, even once it is on the map.
-- These are triggers on app.things, so they hold for the list, the Add form, the table editor and every other route. Safe to run more than once.
create or replace function app.things_hold_one() returns trigger language plpgsql as $f$
begin
  if not new.fixture and new.qty > 1 and coalesce(new.code, '') <> '' and exists (select 1 from app.things c where c.inside = new.code) then
    perform app.fail('"' || new.name || '" holds things, so it counts as one. Its quantity cannot be more than 1 while something is inside it.');
  end if;
  return new;
end $f$;

create or replace function app.things_into_one() returns trigger language plpgsql as $f$
declare p app.things;
begin
  if coalesce(new.inside, '') <> '' then
    select * into p from app.things where code = new.inside and not fixture;
    if found and p.qty > 1 then
      perform app.fail('"' || p.name || '" has a quantity of ' || p.qty || ', so nothing can be put inside it. Change its quantity to 1 first.');
    end if;
  end if;
  return null;
end $f$;

drop trigger if exists things_hold_one on app.things;
create trigger things_hold_one before insert or update of qty, code on app.things for each row execute function app.things_hold_one();
drop trigger if exists things_into_one on app.things;
create trigger things_into_one after insert or update of inside on app.things for each row execute function app.things_into_one();
