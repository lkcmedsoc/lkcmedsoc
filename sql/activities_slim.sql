-- Activities slim-down: the DROPS. Written 2026-12-11. Safe to run more than once.
--
-- RUN THIS ONLY AFTER the new activities-site is pushed and live (and the `drive` Edge Function is redeployed):
-- the old site still reads every table and column dropped here.
--
-- Before it: sql/activities_budget.sql was applied (budget tables, view, seed, auto-fill stopped).
-- Backups of everything dropped are in sql/backups/activities-slim-2026-12-11/*.json (taken 2026-12-11; activities rows
-- changed after that are not in the column backup, so re-export first if there is a long gap).
--
-- Revision 2 (the website replaces the MedSoc event form): sql/activities_event_form.sql was applied live first (new columns
-- trimedsoc and remarks, route values, team_only -> RSVP, is_event_team). This script also retires `visibility` and
-- `team_only`: every Confirmed (Approved) or Done (Completed) event is on the public calendar, and the only other choice is
-- RSVP or no RSVP (rsvp_open, rsvp_capacity, rsvp_deadline, guest_rsvp_open). The feeds keep returning the keys the main
-- site and Plasmic read (visibility = 'Public', team_only = takes_rsvp and not rsvp_open).
-- COLUMNS KEPT FOR THE EVENT FORM: sao_type (3 routes), expected_pax, guests_text, when_text, trimedsoc, remarks.
--
-- KEPT AGAINST THE PLAN (the Gazette site and the Drive function still use them):
--   approver_roles, approvers_flat, is_approver, appoint_approver, revoke_approver, can_review_body, can_approve_body
--     (Gazette write-up review and its Approvers tab)
--   doc_types and drive_templates: drive_templates.doc_code still has a foreign key to doc_types, and drive_templates says which
--     documents an activity is copied. (checklist_items, its trigger function and drive_folders ARE dropped: Revision 3, the Drive
--     folder is the record. The new `drive` function must be deployed first.)
--   activities.budget_cats stays as the category table (a rename would break the deployed site); the OLD budget_categories is dropped.

begin;

-- 1. Rewrite the kept functions and the view so nothing kept refers to anything dropped ------------------------

create or replace function activities.activities_before() returns trigger
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  new.title := trim(new.title);
  new.updated_by := nullif(records.me_email(), '');
  new.updated_at := now();
  return new;
end $$;

create or replace function activities.events_before() returns trigger
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  new.public_summary  := nullif(trim(coalesce(new.public_summary, '')), '');
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status <> 'Approved' then
    new.rsvp_open := false;
    new.guest_rsvp_open := false;
  end if;
  if new.rsvp_open then new.takes_rsvp := true; end if;       -- an open RSVP means the event takes RSVPs
  if not new.takes_rsvp then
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
  return new;
end $$;

-- The public calendar: every Confirmed (Approved) or Done (Completed) event
create or replace function activities.event_visible(a activities.activities, signed boolean) returns boolean
language sql stable as $$
  select a.status in ('Approved', 'Completed')
$$;

create or replace function activities.rsvp_is_open(a activities.activities) returns boolean
language sql stable as $$
  select a.rsvp_open and a.status = 'Approved' and a.start_date is not null
     and now() < coalesce(a.rsvp_deadline, ((coalesce(a.end_date, a.start_date) + 1)::timestamp at time zone 'Asia/Singapore'))
$$;

create or replace function activities.events_after_ins() returns trigger
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  insert into event_secrets (activity_id) values (new.id) on conflict do nothing;
  return null;
end $$;

create or replace function activities.exco_set_status(aid uuid, new_status text, reason text) returns void
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  if not is_exco() then raise exception 'ExCo only'; end if;
  if nullif(trim(coalesce(reason, '')), '') is null then raise exception 'Give a reason'; end if;
  if new_status not in ('Draft', 'Submitted', 'Changes requested', 'Approved', 'Rejected', 'Completed', 'Cancelled') then
    raise exception 'Unknown status';
  end if;
  update activities set status = new_status where id = aid;
end $$;

create or replace function activities.set_event_page(aid uuid, s jsonb) returns void
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  if not can_work_activity(aid) then raise exception 'Not allowed'; end if;
  if s ? 'cover_url' and nullif(trim(s ->> 'cover_url'), '') is not null
     and trim(s ->> 'cover_url') !~ ('^https://[^/]+/storage/v1/object/public/event-covers/' || aid::text || '/[A-Za-z0-9._-]+$') then
    raise exception 'That cover picture was not uploaded through this event page.';
  end if;
  if s ? 'slug' and nullif(lower(trim(s ->> 'slug')), '') is not null then
    if lower(trim(s ->> 'slug')) !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(trim(s ->> 'slug')) > 60 then
      raise exception 'The web address can use lower-case letters, numbers and single dashes only (60 characters at most).';
    end if;
    if lower(trim(s ->> 'slug')) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-' or lower(trim(s ->> 'slug')) like 'research-symposium%' then
      raise exception 'That web address is reserved. Try another.';
    end if;
    if exists (select 1 from activities x where x.slug = lower(trim(s ->> 'slug')) and x.id <> aid) then
      raise exception 'Another event already uses that web address. Try another.';
    end if;
  end if;
  update activities set
    takes_rsvp      = case when s ? 'takes_rsvp' then (s ->> 'takes_rsvp')::boolean else takes_rsvp end,
    featured        = case when s ? 'featured' and is_exco() then (s ->> 'featured')::boolean else featured end,
    slug            = case when s ? 'slug'            then nullif(lower(trim(s ->> 'slug')), '') else slug end,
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
end $$;

-- public_event without the old 'large' flag (it came from activity_track and nothing shows it any more).
-- visibility and team_only are computed from the RSVP settings, so the site and Plasmic bindings keep their keys.
create or replace function activities.public_event(aid uuid) returns jsonb
language plpgsql stable security definer set search_path = 'activities', 'public' as $$
declare a activities%rowtype; signed boolean := records.me_email() <> ''; going int;
begin
  select * into a from activities where id = aid;
  if not found or not event_visible(a, true) then return null; end if;
  select count(*) into going from rsvps where activity_id = aid and status = 'Going';
  return jsonb_build_object(
    'id', a.id, 'slug', a.slug, 'featured', a.featured, 'takes_rsvp', (a.takes_rsvp or a.rsvp_open),
    'title', a.title, 'summary', a.public_summary, 'kind', a.kind,
    'body', (select name from records.bodies where id = a.body_id),
    'venue', a.venue, 'start_date', a.start_date, 'end_date', coalesce(a.end_date, a.start_date),
    'start_time', a.start_time, 'end_time', a.end_time,
    'visibility', 'Public', 'status', a.status, 'team_only', (a.takes_rsvp and not a.rsvp_open),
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
end $$;

create or replace function activities.upcoming_events() returns setof jsonb
language sql stable security definer set search_path = 'activities', 'public' as $$
  select q.j from (
    select public_event(x.id) as j, x.start_date, x.start_time
    from activities x
    where x.status in ('Approved', 'Completed')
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
      where x.status in ('Approved', 'Completed')
        and coalesce(s.end_date, s.start_date) >= sg_today()
    ) r
  ) q
  where q.j is not null
  order by q.start_date, q.start_time nulls last
$$;

create or replace function activities.calendar_events() returns setof jsonb
language sql stable security definer set search_path = 'activities', 'public' as $$
  select q.j from (
    select public_event(x.id) as j, x.start_date, x.start_time
    from activities x
    where x.status in ('Approved','Completed')
      and x.start_date is not null
      and not exists (select 1 from sessions s where s.activity_id = x.id)
    union all
    select public_event(s.activity_id) || jsonb_build_object(
             'session_id', s.id, 'session_label', s.label,
             'start_date', s.start_date, 'end_date', coalesce(s.end_date, s.start_date),
             'start_time', s.start_time, 'end_time', s.end_time, 'venue', coalesce(s.venue, x.venue),
             'series_id', s.series_id),
           s.start_date, s.start_time
    from activities x join sessions s on s.activity_id = x.id
    where x.status in ('Approved','Completed')
  ) q
  where q.j is not null
  order by q.start_date, q.start_time nulls last
$$;

-- post_card: the linked event shows when it is Confirmed or Done
create or replace function activities.post_card(p activities.posts) returns jsonb
language sql stable security definer set search_path = 'activities', 'public' as $$
  select jsonb_build_object(
    'slug', p.slug, 'title', p.title, 'summary', p.summary, 'category', p.category, 'ay', p.ay,
    'category_slug', (select slug from activities.post_categories where name = p.category),
    'category_tone', (select tone from activities.post_categories where name = p.category),
    'subcategory', p.subcategory,
    'subcategory_slug', (select slug from activities.post_categories where name = p.subcategory),
    'published_at', p.published_at, 'featured', p.featured, 'tags', to_jsonb(p.tags),
    'body', (select name from records.bodies where id = p.body_id),
    'author', case when p.show_author then p.author_name end,
    'cover', (select path from activities.post_photos where post_id = p.id order by ord, created_at limit 1),
    'event', (select jsonb_build_object('id', a.id, 'title', a.title, 'start_date', a.start_date)
              from activities.activities a where a.id = p.activity_id and a.status in ('Approved', 'Completed')))
$$;

-- activity_list: the basics only (no track, paperwork counts or budget totals; budget_overview has the money)
drop view if exists activities.activity_list;
create view activities.activity_list with (security_invoker = true) as
select a.id, a.ay, a.kind, a.title, a.status, a.start_date, a.end_date, a.body_id,
       b.name as body, b.level as body_level, b.parent_committee
from activities.activities a
join records.bodies b on b.id = a.body_id;
grant select on activities.activity_list to authenticated;

-- 2. Seed again (guarded: the old columns may already be gone), then drop the triggers on kept tables ----------

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'activities' and table_name = 'activities' and column_name = 'budget_club') then
    execute $q$ insert into activities.budget (activity_id, category, planned)
      select id, 'MedSoc Fund', budget_club from activities.activities where coalesce(budget_club, 0) > 0
      on conflict (activity_id, category) do nothing $q$;
    execute $q$ insert into activities.budget (activity_id, category, planned)
      select id, 'SAO Grant', greatest(coalesce(budget_school, 0), coalesce(sao_funding_amount, 0))
      from activities.activities where coalesce(budget_school, 0) > 0 or coalesce(sao_funding_amount, 0) > 0
      on conflict (activity_id, category) do nothing $q$;
  end if;
end $$;

drop trigger if exists log_activities on activities.activities;
drop trigger if exists log_posts on activities.posts;
drop trigger if exists log_approver_roles on activities.approver_roles;   -- approver_roles is kept
drop trigger if exists activities_after_trg on activities.activities;
drop function if exists activities.activities_after();

-- 2b. Revision 2 data steps (guarded: they read columns this script drops, so a re-run skips them) ------------------

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'activities' and table_name = 'activities' and column_name = 'team_only') then
    -- team-only events are RSVP, closed; the Limited events from the form that were visible at import time too
    execute 'update activities.activities set takes_rsvp = true, rsvp_open = false where team_only and not takes_rsvp';
    execute 'update activities.activities set takes_rsvp = true, rsvp_open = false where id::text like ''81e32a7d%'' and not takes_rsvp';
  end if;
end $$;

alter table activities.activities drop constraint if exists activities_sao_type_check;
update activities.activities set sao_type = 'SLS and SAO' where sao_type = 'Approval at Workplan Level';
update activities.activities set sao_type = 'SLS and SAO, full proposal' where sao_type = 'Submission of Proposal Required';
alter table activities.activities add constraint activities_sao_type_check
  check (sao_type is null or sao_type in ('SLS only', 'SLS and SAO', 'SLS and SAO, full proposal'));

-- 3. Views over the dropped tables, then the tables -----------------------------------------------------------

drop view if exists activities.allocation_sheet, activities.applications_flat, activities.budget_lines_checked,
                    activities.missing_receipts, activities.spending_flat, activities.pot_balance;

drop table if exists
  activities.allocations, activities.applications, activities.approvals, activities.budget_lines,
  activities.spending_entries, activities.spending_caps, activities.rams_rows, activities.rams_library,
  activities.timelines, activities.publicity_items, activities.publicity_channels, activities.inventory_drafts,
  activities.claims, activities.change_log, activities.pots
  cascade;

-- the old category table (read by the old site; the new one is activities.budget_cats)
drop table if exists activities.budget_categories;

-- Revision 3: the Drive folder is the record, so the per-activity document list and the shared-drive folder cache go.
-- (Backup of checklist_items: sql/backups/activities-slim-2026-12-11/checklist_items.json. Deploy the new `drive` function first.)
drop table if exists activities.checklist_items cascade;
drop table if exists activities.drive_folders;

-- 4. Functions that only served the dropped tables ------------------------------------------------------------

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig from pg_proc p
    where p.pronamespace = 'activities'::regnamespace
      and p.proname = any (array[
        'log_change', 'finance_lock_guard', 'finance_locked', 'refresh_checklist', 'submit_activity', 'decide_step',
        'submission_blockers', 'required_docs', 'uses_funds', 'sao_funding', 'activity_track', 'set_allocations_bulk',
        'spending_keeps', 'confirm_inventory_draft', 'dismiss_inventory_draft', 'decide_application', 'unlock_accounts',
        'can_decide_step', 'can_edit_plan', 'can_edit_spend', 'can_lead_activity', 'applications_before', 'budget_lines_after',
        'claims_touch', 'touch', 'checklist_before'])
  loop
    execute 'drop function if exists ' || r.sig;
  end loop;
end $$;

-- 5. The columns -----------------------------------------------------------------------------------------------

drop index if exists activities.activities_sphere_id_uq;
alter table activities.activities
  drop column if exists audience, drop column if exists scale, drop column if exists is_fop,
  drop column if exists medical_related, drop column if exists funding_pots, drop column if exists sao_funding_amount,
  drop column if exists has_sponsors, drop column if exists ticketed, drop column if exists has_guest_of_honour,
  drop column if exists workplan_variation, drop column if exists safety_risk, drop column if exists reputational_risk,
  drop column if exists has_participant_list, drop column if exists external_guests, drop column if exists injury_risk,
  drop column if exists significant_injury_risk, drop column if exists has_prizes, drop column if exists community_engagement,
  drop column if exists sphere_event_id, drop column if exists in_annual_workplan, 
  drop column if exists participants_text, drop column if exists committee_applying,
  drop column if exists committee_size, drop column if exists committee_reason, drop column if exists budget_club,
  drop column if exists budget_school, drop column if exists budget_other, drop column if exists midyear_note,
  drop column if exists final_note, drop column if exists sao_remarks, drop column if exists workplan_sn,
  drop column if exists visibility, drop column if exists team_only;   -- retired: see the Revision 2 note at the top

commit;
