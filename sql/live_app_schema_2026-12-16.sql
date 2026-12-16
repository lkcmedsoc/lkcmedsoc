-- Snapshot of the live `app` schema outside its functions (tables, views, triggers, indexes, row level security), taken 2026-12-16
-- from the live database. The functions are in live_app_functions_2026-12-16.sql.
-- Reference copy, not a migration: do not run it over a database that has moved on.
--
-- Things worth knowing before a rename (Pass 3 in TERMINOLOGY-PLAN.md):
--   * One real table, app.things, holds items and containers; kind = 'item' or 'container' tells them apart.
--   * app.items is a view of app.things WHERE NOT fixture, so it includes every kind = 'container' row that is not a fixture.
--   * app.containers is a view of app.things WHERE kind = 'container', with INSTEAD OF trigger containers_view_write. It has no `holds` filter,
--     so it includes pillars, TVs and sofas. It also writes the text 'Not storage' into `assigned` when holds is false.
--   * app.items_old, app.locations_old and app.items_location_backup_20261202 are old copies from before things existed.
--   * No row level security policies exist in `app`: RLS is on, and the app reaches the data only through the functions.

-- ===== tables

create table app.things (
  id bigint not null,
  kind text not null default 'item'::text,
  code text,
  name text not null default ''::text,
  room text not null default ''::text,
  inside text not null default ''::text,
  owner text not null default ''::text,
  contact text not null default ''::text,
  shared text not null default ''::text,
  notes text not null default ''::text,
  icon text not null default ''::text,
  qty integer not null default 0,
  counted boolean not null default false,
  added text not null default ''::text,
  photo text not null default ''::text,
  description text not null default ''::text,
  legacy_location text not null default ''::text,
  updated_at timestamp with time zone default now(),
  holds boolean not null default true,
  fixture boolean not null default false,
  in_room boolean not null default false,
  bringing boolean not null default false,
  constraint things_kind_check CHECK ((kind = ANY (ARRAY['item'::text, 'container'::text]))),
  constraint things_pkey PRIMARY KEY (id)
);

create table app.rooms (
  name text not null,
  ord integer not null default 0,
  floorplan text not null default ''::text,
  bodies text not null default ''::text,
  width numeric,
  depth numeric,
  door text not null default ''::text,
  layout jsonb not null default '{}'::jsonb,
  layout_ver integer not null default 0,
  constraint rooms_door_check CHECK ((door = ANY (ARRAY[''::text, 'N'::text, 'E'::text, 'S'::text, 'W'::text]))),
  constraint rooms_pkey PRIMARY KEY (name)
);

create table app.audit (
  id bigint not null,
  at timestamp with time zone not null default now(),
  email text not null default ''::text,
  action text not null default ''::text,
  row_ref text,
  before jsonb,
  after jsonb,
  constraint audit_pkey PRIMARY KEY (id)
);

create table app.requests (
  email text not null,
  request_id text not null,
  at timestamp with time zone not null default now(),
  constraint requests_pkey PRIMARY KEY (email, request_id)
);

-- old copies, kept from before items and places were merged into app.things

create table app.items_old (
  id bigint not null,
  body text not null default ''::text,
  name text not null default ''::text,
  added text not null default ''::text,
  qty integer not null default 0,
  room text not null default ''::text,
  location text not null default ''::text,
  remarks text not null default ''::text,
  photo_url text not null default ''::text,
  description text not null default ''::text,
  loc_code text not null default ''::text,
  constraint items_pkey PRIMARY KEY (id)
);

create table app.locations_old (
  code text not null,
  ord bigint not null,
  name text not null default ''::text,
  room text not null default ''::text,
  inside text not null default ''::text,
  assigned text not null default ''::text,
  contact text not null default ''::text,
  shared text not null default ''::text,
  map_l numeric,
  map_t numeric,
  map_w numeric,
  map_h numeric,
  notes text not null default ''::text,
  icon text not null default ''::text,
  stack text not null default ''::text,
  stack_order integer not null default 0,
  layer integer not null default 0,
  qty integer not null default 0,
  counted boolean not null default false,
  added text not null default ''::text,
  photo text not null default ''::text,
  constraint locations_pkey PRIMARY KEY (code)
);

create table app.items_location_backup_20261202 (
  id bigint,
  name text,
  body text,
  room text,
  legacy_location text,
  inside text,
  saved_at timestamp with time zone
);

-- ===== views

create or replace view app.items as
 SELECT id,
    owner AS body,
    name,
    added,
    qty,
    room,
    legacy_location AS location,
    notes AS remarks,
    photo AS photo_url,
    description,
    inside AS container_code,
    updated_at,
    code,
    in_room,
    bringing
   FROM app.things t
  WHERE NOT fixture;

create or replace view app.containers as
 SELECT code,
    id AS ord,
    name,
    room,
    inside,
        CASE
            WHEN holds THEN owner
            ELSE 'Not storage'::text
        END AS assigned,
    contact,
    shared,
    notes,
    icon,
    qty,
    counted,
    added,
    photo,
    updated_at,
    holds,
    owner,
    fixture,
    in_room
   FROM app.things t
  WHERE kind = 'container'::text;

create or replace view app.bodies as
 SELECT name,
    (1000 + row_number() OVER (ORDER BY name))::integer AS ord,
    level AS category,
    status AS col_c,
    COALESCE(parent_committee, ''::text) AS parent
   FROM records.bodies b;

-- ===== triggers

CREATE TRIGGER items_view_write INSTEAD OF INSERT OR DELETE OR UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.items_view_write();
CREATE TRIGGER containers_view_write INSTEAD OF INSERT OR DELETE OR UPDATE ON app.containers FOR EACH ROW EXECUTE FUNCTION app.containers_view_write();
CREATE TRIGGER things_code BEFORE INSERT ON app.things FOR EACH ROW EXECUTE FUNCTION app.things_code();
CREATE TRIGGER things_hold_one BEFORE INSERT OR UPDATE OF qty, code ON app.things FOR EACH ROW EXECUTE FUNCTION app.things_hold_one();
CREATE TRIGGER things_inroom BEFORE INSERT OR UPDATE ON app.things FOR EACH ROW EXECUTE FUNCTION app.things_inroom();
CREATE TRIGGER things_into_one AFTER INSERT OR UPDATE OF inside ON app.things FOR EACH ROW EXECUTE FUNCTION app.things_into_one();
CREATE TRIGGER things_settle AFTER DELETE OR UPDATE OF inside ON app.things FOR EACH ROW EXECUTE FUNCTION app.things_settle();
CREATE TRIGGER things_touch BEFORE UPDATE ON app.things FOR EACH ROW EXECUTE FUNCTION app.touch_updated();

-- ===== indexes

CREATE UNIQUE INDEX audit_pkey ON app.audit USING btree (id);
CREATE UNIQUE INDEX requests_pkey ON app.requests USING btree (email, request_id);
CREATE UNIQUE INDEX rooms_pkey ON app.rooms USING btree (name);
CREATE UNIQUE INDEX things_pkey ON app.things USING btree (id);
CREATE UNIQUE INDEX things_code_idx ON app.things USING btree (code) WHERE (code IS NOT NULL);
CREATE INDEX things_inside_idx ON app.things USING btree (inside);
CREATE INDEX things_kind_idx ON app.things USING btree (kind);
CREATE INDEX things_owner_idx ON app.things USING btree (owner);
CREATE INDEX things_room_idx ON app.things USING btree (room);
CREATE UNIQUE INDEX items_pkey ON app.items_old USING btree (id);
CREATE INDEX items_body_idx ON app.items_old USING btree (body);
CREATE INDEX items_loc_idx ON app.items_old USING btree (loc_code);
CREATE UNIQUE INDEX locations_pkey ON app.locations_old USING btree (code);
CREATE INDEX locations_inside_idx ON app.locations_old USING btree (inside);
CREATE INDEX locations_room_idx ON app.locations_old USING btree (room);

-- ===== row level security (no policies exist in this schema)

alter table app.things enable row level security;
alter table app.audit enable row level security;
alter table app.requests enable row level security;
alter table app.rooms enable row level security;
alter table app.items_old enable row level security;
alter table app.locations_old enable row level security;
alter table app.items_location_backup_20261202 enable row level security;
