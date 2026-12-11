-- Activities slim-down: the DROPS. Written 2026-12-11. Safe to run more than once.
--
-- RUN THIS ONLY AFTER the new activities-site is pushed and live (and the `drive` Edge Function is redeployed):
-- the old site still reads every table and column dropped here.
--
-- Before it: sql/activities_budget.sql was applied (budget tables, view, seed, auto-fill stopped).
-- Backups of everything dropped are in sql/backups/activities-slim-2026-12-11/*.json (taken 2026-12-11; activities rows
-- changed after that are not in the column backup, so re-export first if there is a long gap).
--
-- KEPT AGAINST THE PLAN (the Gazette site and the Drive function still use them):
--   approver_roles, approvers_flat, is_approver, appoint_approver, revoke_approver, can_review_body, can_approve_body
--     (Gazette write-up review and its Approvers tab)
--   checklist_items (+ checklist_before, doc_types, drive_templates): now just the per-activity list of Drive documents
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
end $$;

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
end $$;

-- public_event without the old 'large' flag (it came from activity_track and nothing shows it any more)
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
end $$;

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

-- checklist_items stays as the Drive document list: remove the rows the old checklist made for forms Drive has no template for
delete from activities.checklist_items c
where c.status = 'Not started' and c.doc_url is null and c.drive_file_id is null
  and c.doc_code not in (select doc_code from activities.drive_templates);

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
        'claims_touch', 'touch'])
  loop
    execute 'drop function if exists ' || r.sig;
  end loop;
end $$;

-- 5. The columns -----------------------------------------------------------------------------------------------

drop index if exists activities.activities_sphere_id_uq;
alter table activities.activities
  drop column if exists audience, drop column if exists expected_pax, drop column if exists scale, drop column if exists is_fop,
  drop column if exists medical_related, drop column if exists funding_pots, drop column if exists sao_funding_amount,
  drop column if exists has_sponsors, drop column if exists ticketed, drop column if exists has_guest_of_honour,
  drop column if exists workplan_variation, drop column if exists safety_risk, drop column if exists reputational_risk,
  drop column if exists has_participant_list, drop column if exists external_guests, drop column if exists injury_risk,
  drop column if exists significant_injury_risk, drop column if exists has_prizes, drop column if exists community_engagement,
  drop column if exists sphere_event_id, drop column if exists in_annual_workplan, drop column if exists sao_type,
  drop column if exists guests_text, drop column if exists participants_text, drop column if exists committee_applying,
  drop column if exists committee_size, drop column if exists committee_reason, drop column if exists budget_club,
  drop column if exists budget_school, drop column if exists budget_other, drop column if exists midyear_note,
  drop column if exists final_note, drop column if exists sao_remarks, drop column if exists workplan_sn;

commit;
