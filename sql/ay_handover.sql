-- Year handover without dates or buttons to remember.
-- Run once in the Supabase SQL editor (project: lkcmedsoc-inventory). Safe to run more than once. Run after accounts_admin.sql.
--
-- 1. WHO CAN EDIT A BODY follows the team list. A person who is a top leader of a body (a position marked "top") in ANY OPEN YEAR can edit that
--    body, in addition to the managers listed by hand (body_managers) and admins. Nobody presses "Refresh managers" any more: enter the new
--    chair under Team for the next year and they can edit at once; when the old year is closed the old chair's access ends. The ExCo body is
--    left out on purpose: being ExCo is still only given by the manual managers list (admins edit it under ExCo view > ExCo access).
-- 2. TWO YEARS CAN BE OPEN AT ONCE (the current one and the next), so a group that elects early can enter its incoming team before the
--    new year starts. ExCo adds the next year and, at its own handover, finishes the old one (ExCo view > Years). No dates are involved.
-- 3. EXCO CAN EDIT ANY YEAR, open or not. (Rosters were admin-only; events already let ExCo through.)
-- 4. EVENTS CARRY ON ACROSS A HANDOVER. An event is workable while it is unfinished, and for 30 days after it ends, whichever year it was
--    drafted in. Who may work on it is the body's CURRENT team (a manager, a top leader, or a member in an open year). Change the 30 below.

-- ---------- 1. who can edit a body ----------
create or replace function records.is_leader_of(b uuid) returns boolean
language sql stable security definer set search_path = records, public as $$
  select exists (
    select 1 from participation p join bodies bo on bo.id = p.body_id
    where p.body_id = b and p.is_top and p.matric = my_matric() and ay_open(p.ay) and lower(bo.level) <> 'exco'
  )
$$;

create or replace function records.can_edit_body(b uuid) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_admin()
      or exists (select 1 from body_managers m where m.body_id = b and m.email = me_email())
      or is_leader_of(b)
      or exists (
        select 1
        from bodies c
        join bodies p on p.name = c.parent_committee
        where c.id = b and (is_leader_of(p.id) or exists (select 1 from body_managers m where m.body_id = p.id and m.email = me_email()))
      )
$$;

-- a committee head (for approvals): the committee's manager, or its top leader in an open year
create or replace function activities.is_committee_head(b uuid) returns boolean
language sql stable security definer set search_path = activities, public as $$
  select exists (
    select 1
    from records.bodies c
    join records.bodies p on (p.id = c.id and lower(c.level) like '%committee%') or (p.name = c.parent_committee)
    where c.id = b and (
      exists (select 1 from records.body_managers m where m.body_id = p.id and m.email = records.me_email())
      or records.is_leader_of(p.id))
  )
$$;

-- ---------- 3. ExCo can edit any year's roster ----------
drop policy if exists part_delete on records.participation;
drop policy if exists part_insert on records.participation;
drop policy if exists part_update on records.participation;
create policy part_delete on records.participation for delete to authenticated
  using (activities.is_exco() or (records.can_edit_body(body_id) and records.ay_open(ay)));
create policy part_insert on records.participation for insert to authenticated
  with check (activities.is_exco() or (records.can_edit_body(body_id) and records.ay_open(ay)));
create policy part_update on records.participation for update to authenticated
  using (activities.is_exco() or (records.can_edit_body(body_id) and records.ay_open(ay)))
  with check (activities.is_exco() or (records.can_edit_body(body_id) and records.ay_open(ay)));

-- ExCo (not only admins) add and finish years
drop policy if exists ay_write on records.academic_years;
create policy ay_write on records.academic_years for all to authenticated using (activities.is_exco()) with check (activities.is_exco());

-- ---------- 4. events: workable until finished ----------
create or replace function activities.act_open(p_ay text, p_status text, p_start date, p_end date) returns boolean
language sql stable security definer set search_path = activities, public as $$
  select records.ay_open(p_ay)                                                                       -- the event's own year is still open, or
      or (coalesce(p_end, p_start) is null and coalesce(p_status, '') not in ('Completed', 'Cancelled'))  -- it is unfinished and has no date yet, or
      or coalesce(coalesce(p_end, p_start) >= current_date - 30, false)                              -- it ended within the last 30 days (change 30 here)
$$;

create or replace function activities.can_work_activity(aid uuid) returns boolean
language sql stable security definer set search_path = activities, public as $$
  select exists (select 1 from activities a where a.id = aid
    and (is_exco() or (activities.is_event_team(a.body_id) and activities.act_open(a.ay, a.status, a.start_date, a.end_date) and a.status <> 'Cancelled')))
$$;

create or replace function activities.can_edit_plan(aid uuid) returns boolean
language sql stable security definer set search_path = activities, public as $$
  select exists (select 1 from activities a where a.id = aid
    and (is_exco() or (activities.is_event_team(a.body_id) and activities.act_open(a.ay, a.status, a.start_date, a.end_date) and a.status in ('Draft','Changes requested'))))
$$;

create or replace function activities.can_edit_spend(aid uuid) returns boolean
language sql stable security definer set search_path = activities, public as $$
  select exists (
    select 1 from activities a
    where a.id = aid
      and (is_exco() or (records.can_edit_body(a.body_id) and activities.act_open(a.ay, a.status, a.start_date, a.end_date) and a.status in ('Approved', 'Completed')))
  )
$$;

create or replace function activities.cancel_activity(aid uuid) returns void
language plpgsql security definer set search_path = activities, public as $$
declare a activities%rowtype;
begin
  select * into a from activities where id = aid;
  if not found then raise exception 'Activity not found'; end if;
  if a.status in ('Completed','Cancelled') then raise exception 'This activity is already %', a.status; end if;
  if not (is_exco() or (activities.is_event_team(a.body_id) and activities.act_open(a.ay, a.status, a.start_date, a.end_date)
                        and a.status in ('Draft','Changes requested','Rejected'))) then
    raise exception 'Not allowed';
  end if;
  update activities set status = 'Cancelled' where id = aid;
end $$;

create or replace function activities.mark_completed(aid uuid) returns void
language plpgsql security definer set search_path = activities, public as $$
declare a activities%rowtype;
begin
  select * into a from activities where id = aid;
  if not found then raise exception 'Activity not found'; end if;
  if not (is_exco() or (activities.is_event_team(a.body_id) and activities.act_open(a.ay, a.status, a.start_date, a.end_date))) then raise exception 'Not allowed'; end if;
  if a.status <> 'Approved' then raise exception 'Only an approved activity can be completed'; end if;
  if coalesce(a.end_date, a.start_date) is null or coalesce(a.end_date, a.start_date) > current_date then
    raise exception 'The activity has not taken place yet';
  end if;
  update activities set status = 'Completed' where id = aid;
end $$;

create or replace function activities.submit_activity(aid uuid) returns jsonb
language plpgsql security definer set search_path = activities, public as $$
declare a activities%rowtype; blockers text[]; tr text; want_sao boolean;
begin
  select * into a from activities where id = aid;
  if not found then raise exception 'Activity not found'; end if;
  if not (is_exco() or (activities.is_event_team(a.body_id) and activities.act_open(a.ay, a.status, a.start_date, a.end_date))) then
    raise exception 'Not allowed';
  end if;
  if a.status not in ('Draft','Changes requested') then
    raise exception 'Only a draft or an activity with changes requested can be submitted';
  end if;
  select array_agg(b) into blockers from submission_blockers(aid) b;
  if blockers is not null then
    raise exception 'Cannot submit yet: %', array_to_string(blockers, ' ');
  end if;
  tr := activity_track(a);
  want_sao := tr <> 'NO_SAO';
  update activities set status = 'Submitted', submitted_at = now() where id = aid;
  insert into approvals (activity_id, step, ord) values
    (aid, 'COMMITTEE_HEAD', 1), (aid, 'EXCO_ATTACHE', 2), (aid, 'SLS', 3)
  on conflict (activity_id, step) do update
    set status = 'Pending', decided_by = null, decided_at = null, note = null;
  if want_sao then
    insert into approvals (activity_id, step, ord) values (aid, 'SAO', 4)
    on conflict (activity_id, step) do update
      set status = 'Pending', decided_by = null, decided_at = null, note = null;
  else
    delete from approvals where activity_id = aid and step = 'SAO';
  end if;
  update checklist_items set status = 'Submitted'
   where activity_id = aid and doc_code in ('A1','A2','A3') and status in ('Not started','Drafting');
  return jsonb_build_object('status', 'Submitted', 'track', tr);
end $$;

drop policy if exists act_delete on activities.activities;
drop policy if exists act_insert on activities.activities;
drop policy if exists act_update on activities.activities;
create policy act_delete on activities.activities for delete to authenticated
  using (activities.is_exco() or (activities.is_event_team(body_id) and activities.act_open(ay, status, start_date, end_date) and status = 'Draft'));
create policy act_insert on activities.activities for insert to authenticated
  with check (activities.is_exco() or (activities.is_event_team(body_id) and records.ay_open(ay)));
create policy act_update on activities.activities for update to authenticated
  using (activities.is_exco() or (activities.is_event_team(body_id) and activities.act_open(ay, status, start_date, end_date) and status in ('Draft','Changes requested')))
  with check (activities.is_exco() or (activities.is_event_team(body_id) and activities.act_open(ay, status, start_date, end_date) and status in ('Draft','Changes requested')));

revoke execute on function records.is_leader_of(uuid) from public, anon;
revoke execute on function activities.act_open(text, text, date, date) from public, anon;
grant execute on function records.is_leader_of(uuid) to authenticated;
grant execute on function activities.act_open(text, text, date, date) to authenticated;
