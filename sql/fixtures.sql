-- Fixtures: places that are built in and basically not movable (wall cabinets, the TV, a shelving unit).
-- A fixture may or may not hold items (the existing "holds" flag still says that).
-- Fixtures cannot be edited, moved, resized or deleted by the body in charge of the room; only an admin (app.is_super) can.
-- They can still hold items, and shelves/boxes can still be added inside them.
--
-- Wall view: elev_b / elev_h say where a place sits up a wall, as a percentage of the wall's height
-- (b = from the floor, h = how tall). Left empty, the wall view works it out from the stack order.
-- Safe to run more than once.

alter table app.things add column if not exists fixture boolean not null default false;
alter table app.things add column if not exists elev_b numeric;
alter table app.things add column if not exists elev_h numeric;

create or replace view app.locations as
 select code, id as ord, name, room, inside,
        case when holds then owner else 'Not storage'::text end as assigned,
        contact, shared, map_l, map_t, map_w, map_h, notes, icon, stack, stack_order, layer, qty, counted, added, photo,
        updated_at, holds, owner, fixture, elev_b, elev_h
   from app.things t
  where kind = 'place'::text;

create or replace function app.locations_view_write() returns trigger language plpgsql as $f$
declare h boolean; o text;
begin
  h := lower(btrim(coalesce(new.assigned, ''))) <> 'not storage';
  o := case when h then coalesce(new.assigned, '') else coalesce(new.owner, '') end;
  if tg_op = 'INSERT' then
    insert into app.things (id, kind, code, name, room, inside, owner, holds, contact, shared, map_l, map_t, map_w, map_h, notes, icon, stack, stack_order, layer, qty, counted, added, photo, updated_at, fixture, elev_b, elev_h)
    values (coalesce(new.ord, nextval(pg_get_serial_sequence('app.things', 'id'))), 'place', new.code, coalesce(new.name, ''), coalesce(new.room, ''), coalesce(new.inside, ''),
      o, h, coalesce(new.contact, ''), coalesce(new.shared, ''), new.map_l, new.map_t, new.map_w, new.map_h, coalesce(new.notes, ''), coalesce(new.icon, ''),
      coalesce(new.stack, ''), coalesce(new.stack_order, 0), coalesce(new.layer, 0), coalesce(new.qty, 0), coalesce(new.counted, false), coalesce(new.added, ''), coalesce(new.photo, ''),
      coalesce(new.updated_at, now()), coalesce(new.fixture, false), new.elev_b, new.elev_h)
    returning id into new.ord;
    return new;
  elsif tg_op = 'UPDATE' then
    update app.things set code = new.code, name = coalesce(new.name, ''), room = coalesce(new.room, ''), inside = coalesce(new.inside, ''), owner = o, holds = h,
      contact = coalesce(new.contact, ''), shared = coalesce(new.shared, ''), map_l = new.map_l, map_t = new.map_t, map_w = new.map_w, map_h = new.map_h,
      notes = coalesce(new.notes, ''), icon = coalesce(new.icon, ''), stack = coalesce(new.stack, ''), stack_order = coalesce(new.stack_order, 0), layer = coalesce(new.layer, 0),
      qty = coalesce(new.qty, 0), counted = coalesce(new.counted, false), added = coalesce(new.added, ''), photo = coalesce(new.photo, ''), updated_at = new.updated_at,
      fixture = coalesce(new.fixture, false), elev_b = new.elev_b, elev_h = new.elev_h
    where id = old.ord and kind = 'place';
    return new;
  else
    delete from app.things where id = old.ord and kind = 'place';
    return old;
  end if;
end $f$;

-- editing / deleting a fixture needs an admin (everything that edits or deletes a place asks can_manage)
create or replace function app.can_manage(p_email text, p_code text) returns boolean language plpgsql as $f$
declare l app.locations;
begin
  if coalesce(p_email, '') = '' then return false; end if;
  select * into l from app.locations where code = p_code;
  if not found then return false; end if;
  if l.fixture and not app.is_super(p_email) then return false; end if;
  if app.governs_room(p_email, l.room) then return true; end if;
  if coalesce(l.inside, '') <> '' and exists (select 1 from app.locations where code = l.inside) then
    return app.is_holder(p_email, p_code);
  end if;
  return false;
end $f$;

-- the map: fixtures cannot be moved, resized or restacked by anyone but an admin
do $do$
declare d text; old_s text := $q$    update app.locations set map_l = (e->'v'->>0)::numeric$q$;
begin
  d := pg_get_functiondef('app.save_map(text,text,jsonb,text)'::regprocedure);
  if position('is a fixture' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'save_map changed; patch not applied'; end if;
  d := replace(d, old_s,
    $q$    if loc.fixture and not app.is_super(p_email) then perform app.fail(loc.name || ' is a fixture, so it can''t be moved or resized.'); end if;$q$ || E'\n' || old_s);
  execute d;
end $do$;

-- the client gets the flag and the wall position
do $do$
declare d text; old_s text := $q$'holds', l.holds,$q$;
begin
  d := pg_get_functiondef('app.locations_for_client(text)'::regprocedure);
  if position('''fixture''' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'locations_for_client changed; patch not applied'; end if;
  d := replace(d, old_s, old_s || $q$ 'fixture', l.fixture,
          'elev', case when l.elev_b is not null and l.elev_h is not null then jsonb_build_array(l.elev_b, l.elev_h) else null end,$q$);
  execute d;
end $do$;

-- copying a room's layout keeps fixtures and wall positions
do $do$
declare d text; old_s text := $q$added = app.today(), photo = ''$q$;
begin
  d := pg_get_functiondef('app.copy_layout(text,text,text,boolean,text)'::regprocedure);
  if position('fixture = l.fixture' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'copy_layout changed; patch not applied'; end if;
  d := replace(d, old_s, old_s || ', fixture = l.fixture, elev_b = l.elev_b, elev_h = l.elev_h');
  execute d;
end $do$;

-- Things that are not storage (a TV, a sofa) still belong to somebody: the map colours them by owner.
-- Only a body's name is shared this way (people's names stay hidden from guests, as before).
do $do$
declare d text; old_s text := $q$else '' end as holder$q$;
begin
  d := pg_get_functiondef('app.locations_for_client(text)'::regprocedure);
  if position('bb.name = ta.owner' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'locations_for_client changed; patch not applied'; end if;
  d := replace(d, old_s, $q$when kk.kind = 'none' then case when exists (select 1 from app.bodies bb where bb.name = ta.owner) then app.s(ta.owner) else '' end
               else '' end as holder$q$);
  execute d;
end $do$;
