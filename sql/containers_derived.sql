-- A container is just an item that holds things. When the last thing leaves a container, it turns back into a plain item.
-- Stays a container: fixtures, anything drawn on a room's 3D map (the map needs its code), anything shared or with a contact person,
-- and anything whose owner is not a real body (an item has to belong to a body, e.g. "Communal" lockers).
create or replace function app.settle_container(p_code text) returns void language plpgsql as $$
declare t app.things; own text; cur text; g int := 0;
begin
  if coalesce(p_code, '') = '' then return; end if;
  select * into t from app.things where code = p_code and kind = 'place';
  if not found or t.fixture or not t.counted then return; end if;
  if exists (select 1 from app.things c where c.inside = p_code) then return; end if;
  if exists (select 1 from app.rooms r where r.name = t.room and r.layout->'things' ? p_code) then return; end if;
  if coalesce(t.shared, '') <> '' or coalesce(t.contact, '') <> '' then return; end if;
  own := nullif(t.owner, ''); cur := t.inside;
  while own is null and coalesce(cur, '') <> '' and g < 12 loop
    select nullif(x.owner, ''), x.inside into own, cur from app.things x where x.code = cur;
    g := g + 1;
  end loop;
  if own is null or not exists (select 1 from app.bodies b where b.name = own) then return; end if;
  update app.things set kind = 'item', code = null, owner = own where id = t.id;
end $$;

create or replace function app.things_settle() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then perform app.settle_container(old.inside);
  elsif old.inside is distinct from new.inside then perform app.settle_container(old.inside);
  end if;
  return null;
end $$;

drop trigger if exists things_settle on app.things;
create trigger things_settle after update of inside or delete on app.things
  for each row execute function app.things_settle();

-- one-off: empty containers that are not on a map go back to plain items now
select app.settle_container(code) from app.things where kind = 'place' and counted and not fixture;
