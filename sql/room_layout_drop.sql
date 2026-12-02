-- Retire the 2D map's database parts. Positions live in app.rooms.layout (sql/room_layout.sql, sql/room_layout_save.sql).
-- Drops: the map/stack/layer/elev columns of app.things, save_map, copy_layout, save_room_size, save_room_door and their API actions.
-- A room's size and door wall are now part of its room file. One transaction; run once after room_layout.sql and room_layout_save.sql.

-- the API no longer has the old actions
do $do$
declare d text;
begin
  d := pg_get_functiondef('app.api(text,text,jsonb)'::regprocedure);
  d := regexp_replace(d, E'\\n    when ''(SAVE_ROOM_SIZE|SAVE_ROOM_DOOR|SAVE_MAP|COPY_LAYOUT)''\\s+then [^\\n]*', '', 'g');
  if d ~ '(SAVE_MAP|COPY_LAYOUT|SAVE_ROOM_SIZE|SAVE_ROOM_DOOR)' then raise exception 'api: old actions still there'; end if;
  execute d;
end $do$;

drop function if exists app.save_map(text, text, jsonb, text);
drop function if exists app.copy_layout(text, text, text, boolean, text);
drop function if exists app.save_room_size(text, text, text, text, text);
drop function if exists app.save_room_door(text, text, text, text);

-- saving a place no longer carries a position
do $do$
declare d text;
begin
  d := pg_get_functiondef('app.save_location_core(text,jsonb,text,jsonb)'::regprocedure);
  d := regexp_replace(d, 'm1 := app\.pct\(p->>''mapL''\);.*?perform app\.fail\(''The map width and height must be above 0\.''\); end if;', '', 's');
  d := replace(d, 'ic text; m1 numeric; m2 numeric; m3 numeric; m4 numeric; anym boolean; allm boolean;', 'ic text;');
  d := replace(d, 'map_l = m1, map_t = m2, map_w = m3, map_h = m4, ', '');
  d := regexp_replace(d, ',\s*stack = case when anym then stack else '''' end, stack_order = case when anym then stack_order else 0 end, layer = case when anym then layer else 0 end', '');
  d := replace(d, 'contact, map_l, map_t, map_w, map_h, notes,', 'contact, notes,');
  d := replace(d, 'asg, con, m1, m2, m3, m4, n_notes,', 'asg, con, n_notes,');
  if d ~ '(anym|allm|\mm[1-4]\M|map_[lthw]|stack_order|\mlayer\M)' then raise exception 'save_location_core: position code still there'; end if;
  execute d;
end $do$;

-- the backup/sync helpers lose the position columns
do $do$
declare d text;
begin
  d := pg_get_functiondef('app.export_all()'::regprocedure);
  d := replace(d, 'l.shared, l.map_l, l.map_t, l.map_w, l.map_h, l.notes, l.icon, l.stack, l.stack_order, l.layer, l.qty,', 'l.shared, l.notes, l.icon, l.qty,');
  if d ~ '(map_l|stack_order)' then raise exception 'export_all not patched'; end if;
  execute d;
  d := pg_get_functiondef('app.import_all(jsonb)'::regprocedure);
  d := replace(d, 'contact, shared, map_l, map_t, map_w, map_h, notes, icon, stack, stack_order, layer, qty,', 'contact, shared, notes, icon, qty,');
  d := regexp_replace(d, E'app\\.s\\(r->>''shared''\\),\\s+nullif\\(r->>''mapL'',''''\\)::numeric, nullif\\(r->>''mapT'',''''\\)::numeric, nullif\\(r->>''mapW'',''''\\)::numeric, nullif\\(r->>''mapH'',''''\\)::numeric,\\s+app\\.s\\(r->>''notes''\\), app\\.s\\(r->>''icon''\\), app\\.s\\(r->>''stack''\\), coalesce\\(nullif\\(r->>''stackOrder'',''''\\)::numeric,0\\)::int, coalesce\\(nullif\\(r->>''layer'',''''\\)::numeric,0\\)::int,',
    'app.s(r->>''shared''), app.s(r->>''notes''), app.s(r->>''icon''),');
  if d ~ '(map_l|stackOrder|mapL)' then raise exception 'import_all not patched'; end if;
  execute d;
end $do$;

-- the view and its write trigger
drop function app.loc_obj(app.locations);
drop view app.locations;
create view app.locations as
 select code, id as ord, name, room, inside,
        case when holds then owner else 'Not storage'::text end as assigned,
        contact, shared, notes, icon, qty, counted, added, photo, updated_at, holds, owner, fixture
   from app.things t
  where kind = 'place'::text;
create or replace function app.loc_obj(l app.locations) returns jsonb language sql as $f$
  select jsonb_build_object('code', l.code, 'name', l.name, 'room', l.room, 'inside', l.inside, 'assigned', l.assigned);
$f$;

create or replace function app.locations_view_write() returns trigger language plpgsql as $f$
declare h boolean; o text;
begin
  h := true; o := coalesce(new.assigned, '');
  if tg_op = 'INSERT' then
    insert into app.things (id, kind, code, name, room, inside, owner, holds, contact, shared, notes, icon, qty, counted, added, photo, updated_at, fixture)
    values (coalesce(new.ord, nextval(pg_get_serial_sequence('app.things', 'id'))), 'place', new.code, coalesce(new.name, ''), coalesce(new.room, ''), coalesce(new.inside, ''),
      o, h, coalesce(new.contact, ''), coalesce(new.shared, ''), coalesce(new.notes, ''), coalesce(new.icon, ''),
      coalesce(new.qty, 0), coalesce(new.counted, false), coalesce(new.added, ''), coalesce(new.photo, ''), coalesce(new.updated_at, now()), coalesce(new.fixture, false))
    returning id into new.ord;
    return new;
  elsif tg_op = 'UPDATE' then
    update app.things set code = new.code, name = coalesce(new.name, ''), room = coalesce(new.room, ''), inside = coalesce(new.inside, ''), owner = o, holds = h,
      contact = coalesce(new.contact, ''), shared = coalesce(new.shared, ''), notes = coalesce(new.notes, ''), icon = coalesce(new.icon, ''),
      qty = coalesce(new.qty, 0), counted = coalesce(new.counted, false), added = coalesce(new.added, ''), photo = coalesce(new.photo, ''), updated_at = new.updated_at,
      fixture = coalesce(new.fixture, false)
    where id = old.ord and kind = 'place';
    return new;
  else
    delete from app.things where id = old.ord and kind = 'place';
    return old;
  end if;
end $f$;
create trigger locations_view_write instead of insert or delete or update on app.locations for each row execute function app.locations_view_write();

-- locations_for_client already reads the room file; get_data / others never used the columns
alter table app.things drop column if exists map_l, drop column if exists map_t, drop column if exists map_w, drop column if exists map_h,
  drop column if exists stack, drop column if exists stack_order, drop column if exists layer, drop column if exists elev_b, drop column if exists elev_h;
