-- Activities v2 (the rebuilt activities-app): the SAO workplan's fields, a simple status the event team sets itself, and a claims ledger.
-- Nothing is dropped. Old tables (approvals, budget_lines, spending_entries, rams_rows, publicity_items, allocations, applications)
-- stay as they are; the new app no longer uses them. Safe to run more than once.

-- 1. The workplan's fields on each activity (SAO's Annual Workplan template, AY26/27)
alter table activities.activities
  add column if not exists sao_type           text,     -- 'Approval at Workplan Level' | 'Submission of Proposal Required'
  add column if not exists guests_text        text,     -- intended speakers / guest of honour
  add column if not exists participants_text  text,     -- e.g. '50 kids, 50 facils, 5 comm members'
  add column if not exists when_text          text,     -- a projected date before the real one is known, e.g. 'Jan-Mar 2027'
  add column if not exists committee_applying boolean,  -- event committee: applying (Y/N)
  add column if not exists committee_size     integer,
  add column if not exists committee_reason   text,
  add column if not exists budget_club        numeric,  -- subscription fee / club fund
  add column if not exists budget_school      numeric,  -- School / programme office funding
  add column if not exists budget_other       text,     -- other funding, e.g. 'Duke-NUS: $1000'
  add column if not exists midyear_note       text,     -- SAO mid-year report (by 15 Feb)
  add column if not exists final_note         text,     -- SAO end-of-year report (by 15 Aug)
  add column if not exists sao_remarks        text,
  add column if not exists workplan_sn        integer;
-- sao_funding_amount (existing) is the workplan's "SAO Grant" column.

alter table activities.activities drop constraint if exists activities_sao_type_check;
alter table activities.activities add constraint activities_sao_type_check
  check (sao_type is null or sao_type in ('Approval at Workplan Level', 'Submission of Proposal Required'));

-- 2. The event team edits its own activity at any stage (no approval locks on the site any more), while the year is open.
drop policy if exists act_update on activities.activities;
create policy act_update on activities.activities for update to authenticated
  using (activities.is_exco() or (activities.is_event_team(body_id) and records.ay_open(ay)))
  with check (activities.is_exco() or (activities.is_event_team(body_id) and records.ay_open(ay)));

-- 3. Status, set by the event team: Planned ('Draft'), Confirmed ('Approved', which opens the event page and RSVP),
--    Done ('Completed', once the activity has taken place), Cancelled. Approvers sign off in the Proposal doc, not here.
create or replace function activities.set_activity_status(aid uuid, new_status text) returns text
language plpgsql security definer set search_path to 'activities', 'public' as $f$
declare a activities%rowtype; last_day date;
begin
  select * into a from activities where id = aid;
  if not found then raise exception 'Activity not found'; end if;
  if not (is_exco() or (is_event_team(a.body_id) and records.ay_open(a.ay))) then raise exception 'Not allowed'; end if;
  if new_status not in ('Draft', 'Approved', 'Completed', 'Cancelled') then raise exception 'Unknown status %', new_status; end if;
  last_day := coalesce(a.end_date, a.start_date);
  if new_status = 'Completed' and (last_day is null or last_day > current_date) then
    raise exception 'It can be marked done once it has taken place';
  end if;
  update activities set status = new_status, submitted_at = case when new_status = 'Approved' then coalesce(submitted_at, now()) else submitted_at end
   where id = aid;
  return new_status;
end $f$;
grant execute on function activities.set_activity_status(uuid, text) to authenticated;

-- 4. Claims: one row per claim against an activity. The LOA and receipts are saved into the activity's Drive folder (Claims/).
create table if not exists activities.claims (
  id               uuid primary key default gen_random_uuid(),
  activity_id      uuid not null references activities.activities(id) on delete restrict,
  claimant_email   text not null default records.me_email(),
  claimant_name    text,
  amount           numeric(10,2) not null check (amount > 0),
  source           text not null,             -- see the app: MedSoc Fund (LKC Events), LKC CIP, NTU subscription, NTU SAO grant, SAG, Other
  description      text,
  loa_file_id      text,                       -- Drive file IDs
  receipts_file_id text,
  status           text not null default 'Submitted'
                   check (status in ('Submitted', 'LOA approved', 'Submitted to NTU', 'Reimbursed', 'Returned')),
  treasurer_note   text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  updated_by       text
);
create index if not exists claims_activity on activities.claims(activity_id);
alter table activities.claims enable row level security;

drop policy if exists claims_read on activities.claims;
drop policy if exists claims_insert on activities.claims;
drop policy if exists claims_update on activities.claims;
drop policy if exists claims_delete on activities.claims;
-- See: your own claims, your event team's claims, or everything if you are ExCo.
create policy claims_read on activities.claims for select to authenticated
  using (claimant_email = records.me_email() or activities.is_exco() or activities.can_see_activity(activity_id));
-- Claim: anyone on the activity's event team (or ExCo), as themselves.
create policy claims_insert on activities.claims for insert to authenticated
  with check (claimant_email = records.me_email() and status = 'Submitted' and (activities.is_exco() or activities.can_see_activity(activity_id)));
-- Change: ExCo (the Treasurer moves the status); the claimant may fix their own claim while it is still Submitted or Returned.
create policy claims_update on activities.claims for update to authenticated
  using (activities.is_exco() or (claimant_email = records.me_email() and status in ('Submitted', 'Returned')))
  with check (activities.is_exco() or (claimant_email = records.me_email() and status in ('Submitted', 'Returned')));
create policy claims_delete on activities.claims for delete to authenticated
  using (activities.is_exco() or (claimant_email = records.me_email() and status = 'Submitted'));
grant select, insert, update, delete on activities.claims to authenticated;

create or replace function activities.claims_touch() returns trigger
language plpgsql security definer set search_path to 'activities', 'public' as $f$
begin
  new.updated_at := now();
  new.updated_by := nullif(records.me_email(), '');
  -- only ExCo moves a claim past Submitted
  if tg_op = 'UPDATE' and new.status is distinct from old.status and not is_exco()
     and not (old.status = 'Returned' and new.status = 'Submitted') then
    raise exception 'Only the Treasurer changes a claim''s status';
  end if;
  return new;
end $f$;
drop trigger if exists claims_touch_trg on activities.claims;
create trigger claims_touch_trg before insert or update on activities.claims for each row execute function activities.claims_touch();
drop trigger if exists log_claims on activities.claims;
create trigger log_claims after insert or update or delete on activities.claims for each row execute function activities.log_change();
