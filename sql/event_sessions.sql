-- Sessions and "who can join" for activities (2026-12-10).
--
-- An activity is what gets proposed and approved (one A1 proposal). A session is one time and place people can turn up to.
-- An activity with no sessions works as before: its own dates, times and venue are the one occasion.
-- Who can join: visibility Members = NTU students, Public = anyone, and team_only = only the organising team and its volunteers
-- (overseas trips, ward visits). Team-only activities are still listed on the calendar but never take RSVPs.

alter table activities.activities add column if not exists team_only boolean not null default false;

create table if not exists activities.sessions (
  id          uuid primary key default gen_random_uuid(),
  activity_id uuid not null references activities.activities(id) on delete cascade,
  label       text,                 -- short name shown on the card, e.g. "M1s" or "Night Festival"
  start_date  date not null,
  end_date    date,                 -- empty: the same day
  start_time  time,
  end_time    time,
  venue       text,                 -- empty: the activity's venue
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index if not exists sessions_activity_idx on activities.sessions (activity_id);

alter table activities.sessions enable row level security;
drop policy if exists sessions_read on activities.sessions;
create policy sessions_read on activities.sessions for select to authenticated using (activities.can_see_activity(activity_id));
drop policy if exists sessions_write on activities.sessions;
create policy sessions_write on activities.sessions for all to authenticated
  using (activities.can_work_activity(activity_id)) with check (activities.can_work_activity(activity_id));
grant select, insert, update, delete on activities.sessions to authenticated;

create or replace function activities.sessions_before() returns trigger
language plpgsql set search_path to 'activities', 'public' as $$
begin
  new.label := nullif(trim(coalesce(new.label, '')), '');
  new.venue := nullif(trim(coalesce(new.venue, '')), '');
  if new.end_date = new.start_date then new.end_date := null; end if;
  return new;
end $$;
drop trigger if exists sessions_before_trg on activities.sessions;
create trigger sessions_before_trg before insert or update on activities.sessions for each row execute function activities.sessions_before();

-- Team-only activities never take RSVPs.
create or replace function activities.rsvp_is_open(a activities.activities)
 returns boolean language sql stable as $$
  select a.rsvp_open and not a.team_only and a.status = 'Approved' and a.start_date is not null
     and now() < coalesce(a.rsvp_deadline, ((coalesce(a.end_date, a.start_date) + 1)::timestamp at time zone 'Asia/Singapore'))
$$;

create or replace function activities.events_before()
 returns trigger language plpgsql security definer set search_path to 'activities', 'public' as $function$
begin
  new.sphere_event_id := nullif(trim(coalesce(new.sphere_event_id, '')), '');
  new.public_summary  := nullif(trim(coalesce(new.public_summary, '')), '');
  -- leaving Approved (completed, cancelled, sent back) closes sign-ups; so does making it team-only
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status <> 'Approved' then
    new.rsvp_open := false;
    new.guest_rsvp_open := false;
  end if;
  if new.team_only then
    new.rsvp_open := false;
    new.guest_rsvp_open := false;
  end if;
  if new.rsvp_open and new.status <> 'Approved' then
    raise exception 'RSVP can open only after the activity is approved';
  end if;
  if new.rsvp_open and new.start_date is null then
    raise exception 'Set the event date before opening RSVP';
  end if;
  if new.guest_rsvp_open and not new.rsvp_open then
    raise exception 'Open RSVP first, then allow guests';
  end if;
  if new.guest_rsvp_open and new.visibility <> 'Public' then
    raise exception 'Guests need a public event page: set visibility to Public';
  end if;
  return new;
end $function$;

create or replace function activities.set_event_page(aid uuid, s jsonb)
 returns void language plpgsql security definer set search_path to 'activities', 'public' as $function$
begin
  if not can_work_activity(aid) then raise exception 'Not allowed'; end if;
  if s ? 'cover_url' and nullif(trim(s ->> 'cover_url'), '') is not null
     and trim(s ->> 'cover_url') !~ ('^https://[^/]+/storage/v1/object/public/event-covers/' || aid::text || '/[A-Za-z0-9._-]+$') then
    raise exception 'That cover picture was not uploaded through this event page.';
  end if;
  update activities set
    sphere_event_id = case when s ? 'sphere_event_id' then s ->> 'sphere_event_id' else sphere_event_id end,
    visibility      = case when s ? 'visibility'      then s ->> 'visibility' else visibility end,
    team_only       = case when s ? 'team_only'       then (s ->> 'team_only')::boolean else team_only end,
    public_summary  = case when s ? 'public_summary'  then s ->> 'public_summary' else public_summary end,
    start_time      = case when s ? 'start_time'      then nullif(s ->> 'start_time', '')::time else start_time end,
    end_time        = case when s ? 'end_time'        then nullif(s ->> 'end_time', '')::time else end_time end,
    rsvp_open       = case when s ? 'rsvp_open'       then (s ->> 'rsvp_open')::boolean else rsvp_open end,
    rsvp_capacity   = case when s ? 'rsvp_capacity'   then nullif(s ->> 'rsvp_capacity', '')::int else rsvp_capacity end,
    rsvp_deadline   = case when s ? 'rsvp_deadline'   then nullif(s ->> 'rsvp_deadline', '')::timestamptz else rsvp_deadline end,
    guest_rsvp_open = case when s ? 'guest_rsvp_open' then (s ->> 'guest_rsvp_open')::boolean else guest_rsvp_open end,
    photos_url      = case when s ? 'photos_url'      then nullif(trim(s ->> 'photos_url'), '') else photos_url end,
    cover_url       = case when s ? 'cover_url'       then nullif(trim(s ->> 'cover_url'), '') else cover_url end
  where id = aid;
end $function$;

-- One event, with who can join and every session.
create or replace function activities.public_event(aid uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'activities', 'public' as $function$
declare a activities%rowtype; signed boolean := records.me_email() <> ''; going int;
begin
  select * into a from activities where id = aid;
  -- Students-only (Members) events are listed for everyone; only RSVP and check-in need an NTU sign-in (rsvp() and the check-in functions still check).
  if not found or not event_visible(a, true) then return null; end if;
  select count(*) into going from rsvps where activity_id = aid and status = 'Going';
  return jsonb_build_object(
    'id', a.id, 'title', a.title, 'summary', a.public_summary, 'kind', a.kind,
    'body', (select name from records.bodies where id = a.body_id),
    'venue', a.venue, 'start_date', a.start_date, 'end_date', coalesce(a.end_date, a.start_date),
    'start_time', a.start_time, 'end_time', a.end_time,
    'visibility', a.visibility, 'status', a.status, 'team_only', a.team_only,
    'rsvp_open', rsvp_is_open(a), 'guest_rsvp_open', (a.guest_rsvp_open and rsvp_is_open(a)),
    'capacity', a.rsvp_capacity,
    'spots_left', case when a.rsvp_capacity is null then null else greatest(a.rsvp_capacity - going, 0) end,
    'deadline', a.rsvp_deadline,
    'checkin_open', checkin_open(a),
    'photos_url', a.photos_url,
    'cover_url', nullif(trim(a.cover_url), ''),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'label', s.label, 'start_date', s.start_date, 'end_date', coalesce(s.end_date, s.start_date),
        'start_time', s.start_time, 'end_time', s.end_time, 'venue', coalesce(s.venue, a.venue))
        order by s.start_date, s.start_time nulls first, s.sort) from sessions s where s.activity_id = aid), '[]'::jsonb),
    'my_rsvp', case when signed then
        (select jsonb_build_object('status', r.status, 'code', r.code)
           from rsvps r where r.activity_id = aid and r.email = records.me_email() and r.status <> 'Cancelled')
      end
  );
end $function$;

-- Coming up: one row per occasion. An activity with sessions gives a row for each session that has not ended
-- (its own dates, times and venue, plus session_id and session_label); one without sessions gives one row as before.
create or replace function activities.upcoming_events()
 returns setof jsonb language sql stable security definer set search_path to 'activities', 'public' as $function$
  select q.j from (
    select public_event(x.id) as j, x.start_date, x.start_time
    from activities x
    where x.status in ('Approved', 'Completed') and x.visibility in ('Members', 'Public')
      and coalesce(x.end_date, x.start_date) >= sg_today()
      and not exists (select 1 from sessions s where s.activity_id = x.id)
    union all
    select public_event(x.id) || jsonb_build_object(
             'session_id', s.id, 'session_label', s.label,
             'start_date', s.start_date, 'end_date', coalesce(s.end_date, s.start_date),
             'start_time', s.start_time, 'end_time', s.end_time, 'venue', coalesce(s.venue, x.venue)),
           s.start_date, s.start_time
    from activities x join sessions s on s.activity_id = x.id
    where x.status in ('Approved', 'Completed') and x.visibility in ('Members', 'Public')
      and coalesce(s.end_date, s.start_date) >= sg_today()
  ) q
  where q.j is not null
  order by q.start_date, q.start_time nulls last
$function$;

-- ---- Repeating sessions (2026-12-10) ----
-- A repeat in the editor creates ordinary session rows that share a series_id, so each date can still be moved, renamed,
-- removed, or added to someone's calendar on its own. The feed marks each row's place in its series so /events can show
-- one card per series (the next date) while the month view keeps every date.
alter table activities.sessions add column if not exists series_id uuid;
create index if not exists sessions_series_idx on activities.sessions (series_id) where series_id is not null;

create or replace function activities.upcoming_events()
 returns setof jsonb language sql stable security definer set search_path to 'activities', 'public' as $function$
  select q.j from (
    select public_event(x.id) as j, x.start_date, x.start_time
    from activities x
    where x.status in ('Approved', 'Completed') and x.visibility in ('Members', 'Public')
      and coalesce(x.end_date, x.start_date) >= sg_today()
      and not exists (select 1 from sessions s where s.activity_id = x.id)
    union all
    select public_event(r.activity_id) || jsonb_build_object(
             'session_id', r.id, 'session_label', r.label,
             'start_date', r.start_date, 'end_date', coalesce(r.end_date, r.start_date),
             'start_time', r.start_time, 'end_time', r.end_time, 'venue', coalesce(r.venue, r.act_venue),
             'series_id', r.series_id, 'series_pos', r.pos, 'series_left', r.left_n),
           r.start_date, r.start_time
    from (
      select s.*, x.venue as act_venue,
             case when s.series_id is null then null else row_number() over (partition by s.series_id order by s.start_date, s.start_time nulls first, s.sort) end as pos,
             case when s.series_id is null then null else count(*) over (partition by s.series_id) end as left_n
      from activities x join sessions s on s.activity_id = x.id
      where x.status in ('Approved', 'Completed') and x.visibility in ('Members', 'Public')
        and coalesce(s.end_date, s.start_date) >= sg_today()
    ) r
  ) q
  where q.j is not null
  order by q.start_date, q.start_time nulls last
$function$;

-- The single-event read also says which series each session belongs to.
create or replace function activities.public_event(aid uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'activities', 'public' as $function$
declare a activities%rowtype; signed boolean := records.me_email() <> ''; going int;
begin
  select * into a from activities where id = aid;
  if not found or not event_visible(a, true) then return null; end if;
  select count(*) into going from rsvps where activity_id = aid and status = 'Going';
  return jsonb_build_object(
    'id', a.id, 'title', a.title, 'summary', a.public_summary, 'kind', a.kind,
    'body', (select name from records.bodies where id = a.body_id),
    'venue', a.venue, 'start_date', a.start_date, 'end_date', coalesce(a.end_date, a.start_date),
    'start_time', a.start_time, 'end_time', a.end_time,
    'visibility', a.visibility, 'status', a.status, 'team_only', a.team_only,
    'rsvp_open', rsvp_is_open(a), 'guest_rsvp_open', (a.guest_rsvp_open and rsvp_is_open(a)),
    'capacity', a.rsvp_capacity,
    'spots_left', case when a.rsvp_capacity is null then null else greatest(a.rsvp_capacity - going, 0) end,
    'deadline', a.rsvp_deadline,
    'checkin_open', checkin_open(a),
    'photos_url', a.photos_url,
    'cover_url', nullif(trim(a.cover_url), ''),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'label', s.label, 'series_id', s.series_id, 'start_date', s.start_date, 'end_date', coalesce(s.end_date, s.start_date),
        'start_time', s.start_time, 'end_time', s.end_time, 'venue', coalesce(s.venue, a.venue))
        order by s.start_date, s.start_time nulls first, s.sort) from sessions s where s.activity_id = aid), '[]'::jsonb),
    'my_rsvp', case when signed then
        (select jsonb_build_object('status', r.status, 'code', r.code)
           from rsvps r where r.activity_id = aid and r.email = records.me_email() and r.status <> 'Cancelled')
      end
  );
end $function$;

-- Month view feed: every listed event/session, past included (upcoming_events() stays future-only for the list).
-- See calendar_events() in the live database; created 2026-12-10.
