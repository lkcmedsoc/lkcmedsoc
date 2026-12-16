-- Snapshot of the live `app` schema outside its functions (tables, views, triggers, indexes, row level security), taken 2026-12-16 and updated after the naming clean-up (NAMING.md)
-- from the live database. The functions are in live_app_functions_current.sql.
-- Reference copy, not a migration: do not run it over a database that has moved on.
--
-- Things worth knowing:
--   * One real table, app.entries, holds items and containers; kind = 'item' or 'container' tells them apart.
--   * app.items is a view of app.entries WHERE NOT fixture, so it includes every kind = 'container' row that is not a fixture.
--   * app.containers is a view of app.entries WHERE kind = 'container', with INSTEAD OF trigger containers_view_write. It has no `holds` filter,
--     so it includes pillars, TVs and sofas. It also writes the text 'Not storage' into `assigned` when holds is false.
--   * No row level security policies exist in `app`: RLS is on, and the app reaches the data only through the functions.

-- ===== tables

create table app.entries (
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
  extra_detail text not null default ''::text,
  updated_at timestamp with time zone default now(),
  holds boolean not null default true,
  fixture boolean not null default false,
  in_room boolean not null default false,
  bringing boolean not null default false,
  constraint entries_kind_check CHECK ((kind = ANY (ARRAY['item'::text, 'container'::text]))),
  constraint entries_pkey PRIMARY KEY (id)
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

-- ===== views

create or replace view app.items as
 SELECT id,
    owner AS body,
    name,
    added,
    qty,
    room,
    extra_detail AS location,
    notes AS remarks,
    photo AS photo_url,
    description,
    inside AS container_code,
    updated_at,
    code,
    in_room,
    bringing
   FROM app.entries t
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
   FROM app.entries t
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
CREATE TRIGGER entries_code BEFORE INSERT ON app.entries FOR EACH ROW EXECUTE FUNCTION app.entries_code();
CREATE TRIGGER entries_hold_one BEFORE INSERT OR UPDATE OF qty, code ON app.entries FOR EACH ROW EXECUTE FUNCTION app.entries_hold_one();
CREATE TRIGGER entries_inroom BEFORE INSERT OR UPDATE ON app.entries FOR EACH ROW EXECUTE FUNCTION app.entries_inroom();
CREATE TRIGGER entries_into_one AFTER INSERT OR UPDATE OF inside ON app.entries FOR EACH ROW EXECUTE FUNCTION app.entries_into_one();
CREATE TRIGGER entries_settle AFTER DELETE OR UPDATE OF inside ON app.entries FOR EACH ROW EXECUTE FUNCTION app.entries_settle();
CREATE TRIGGER entries_touch BEFORE UPDATE ON app.entries FOR EACH ROW EXECUTE FUNCTION app.touch_updated();

-- ===== indexes

CREATE UNIQUE INDEX audit_pkey ON app.audit USING btree (id);
CREATE UNIQUE INDEX requests_pkey ON app.requests USING btree (email, request_id);
CREATE UNIQUE INDEX rooms_pkey ON app.rooms USING btree (name);
CREATE UNIQUE INDEX entries_pkey ON app.entries USING btree (id);
CREATE UNIQUE INDEX entries_code_idx ON app.entries USING btree (code) WHERE (code IS NOT NULL);
CREATE INDEX entries_inside_idx ON app.entries USING btree (inside);
CREATE INDEX entries_kind_idx ON app.entries USING btree (kind);
CREATE INDEX entries_owner_idx ON app.entries USING btree (owner);
CREATE INDEX entries_room_idx ON app.entries USING btree (room);

-- ===== row level security (no policies exist in this schema)

alter table app.entries enable row level security;
alter table app.audit enable row level security;
alter table app.requests enable row level security;
alter table app.rooms enable row level security;
