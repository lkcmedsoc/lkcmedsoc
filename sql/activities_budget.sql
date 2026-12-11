-- Activities slim-down, step 1 (applied to the live DB 2026-12-11; safe to re-run).
-- Adds the simple budget (categories, per-activity budget rows, overview view),
-- seeds planned income from the old budget_club / budget_school / sao_funding_amount
-- columns, and stops the checklist / publicity auto-fill. Drops nothing.
-- The old activities.budget_categories stays until sql/activities_slim.sql swaps it for budget_cats.

create table if not exists activities.budget_cats (
  name text primary key,
  kind text not null check (kind in ('spend', 'income')),
  ord  integer not null default 0
);
alter table activities.budget_cats enable row level security;
drop policy if exists bcat_read on activities.budget_cats;
create policy bcat_read on activities.budget_cats for select using (true);
drop policy if exists bcat_write on activities.budget_cats;
create policy bcat_write on activities.budget_cats for all using (activities.is_exco()) with check (activities.is_exco());
grant select, insert, update, delete on activities.budget_cats to authenticated;

insert into activities.budget_cats (name, kind, ord) values
  ('Food and drinks', 'spend', 1),
  ('Printing and attire', 'spend', 2),
  ('Venue and equipment', 'spend', 3),
  ('Transport', 'spend', 4),
  ('Publicity', 'spend', 5),
  ('Honorarium, tokens and prizes', 'spend', 6),
  ('Welfare and bonding', 'spend', 7),
  ('Other', 'spend', 8),
  ('MedSoc Fund', 'income', 11),
  ('Subscription Fees', 'income', 12),
  ('SAO Grant', 'income', 13),
  ('SAG', 'income', 14),
  ('SWC', 'income', 15),
  ('Sponsorship', 'income', 16)
on conflict (name) do nothing;

create table if not exists activities.budget (
  activity_id uuid not null references activities.activities(id) on delete cascade,
  category    text not null references activities.budget_cats(name) on update cascade,
  planned     numeric(12,2) not null default 0,
  spent       numeric(12,2) not null default 0,
  note        text,
  updated_at  timestamptz not null default now(),
  updated_by  text,
  primary key (activity_id, category)
);
alter table activities.budget enable row level security;

create or replace function activities.can_edit_budget(aid uuid) returns boolean
language sql stable security definer set search_path = 'activities', 'public' as $$
  select exists (select 1 from activities a where a.id = aid
    and (is_exco() or (is_event_team(a.body_id) and records.ay_open(a.ay))))
$$;

create or replace function activities.budget_touch() returns trigger
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  new.updated_at := now();
  new.updated_by := nullif(records.me_email(), '');
  return new;
end $$;
drop trigger if exists budget_touch_trg2 on activities.budget;
create trigger budget_touch_trg2 before insert or update on activities.budget
  for each row execute function activities.budget_touch();

drop policy if exists budget_read on activities.budget;
create policy budget_read on activities.budget for select using (activities.is_exco() or activities.can_see_activity(activity_id));
drop policy if exists budget_ins on activities.budget;
create policy budget_ins on activities.budget for insert with check (activities.can_edit_budget(activity_id));
drop policy if exists budget_upd on activities.budget;
create policy budget_upd on activities.budget for update using (activities.can_edit_budget(activity_id)) with check (activities.can_edit_budget(activity_id));
drop policy if exists budget_del on activities.budget;
create policy budget_del on activities.budget for delete using (activities.can_edit_budget(activity_id));
grant select, insert, update, delete on activities.budget to authenticated;

create or replace view activities.budget_overview with (security_invoker = true) as
select a.id as activity_id, a.ay,
       coalesce(nullif(b.parent_committee, ''), b.name) as committee,
       b.name as body, a.title, a.status, a.kind, a.start_date,
       coalesce(sum(x.planned) filter (where c.kind = 'spend'), 0)  as planned_spend,
       coalesce(sum(x.spent)   filter (where c.kind = 'spend'), 0)  as spent_spend,
       coalesce(sum(x.planned) filter (where c.kind = 'income'), 0) as planned_income,
       coalesce(sum(x.spent)   filter (where c.kind = 'income'), 0) as received_income
from activities.activities a
join records.bodies b on b.id = a.body_id
left join activities.budget x on x.activity_id = a.id
left join activities.budget_cats c on c.name = x.category
group by a.id, a.ay, b.parent_committee, b.name, a.title, a.status, a.kind, a.start_date;
grant select on activities.budget_overview to authenticated;

-- Seed planned income from the old columns: club -> MedSoc Fund, school -> SAO Grant,
-- SAO funding amount -> SAO Grant when larger than the school figure.
insert into activities.budget (activity_id, category, planned)
select id, 'MedSoc Fund', budget_club from activities.activities where coalesce(budget_club, 0) > 0
on conflict (activity_id, category) do nothing;
insert into activities.budget (activity_id, category, planned)
select id, 'SAO Grant', greatest(coalesce(budget_school, 0), coalesce(sao_funding_amount, 0))
from activities.activities where coalesce(budget_school, 0) > 0 or coalesce(sao_funding_amount, 0) > 0
on conflict (activity_id, category) do nothing;

-- Stop the auto-fill of publicity rows (and checklist rows) for new activities.
create or replace function activities.events_after_ins() returns trigger
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  insert into event_secrets (activity_id) values (new.id) on conflict do nothing;
  return null;
end $$;
create or replace function activities.activities_after() returns trigger
language plpgsql security definer set search_path = 'activities', 'public' as $$
begin
  return null;  -- checklist auto-fill (refresh_checklist) stopped; the checklist is being dropped
end $$;
