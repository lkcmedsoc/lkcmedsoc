-- Inventory no longer keeps its own copy of who belongs to which body. app.bodies is now a VIEW over records.bodies, and
-- app.user_bodies_raw(email) works the answer out live from Records. Nothing to refresh, nothing to go stale.
--   Full rights (own items, assigned rooms, child CCAs): the body's contact emails, its manager list (records.body_managers), its top roles,
--   and any role with the Inventory box ticked on the Access tab. Other members of the open year: edit their own body's items.
--   Inactive bodies grant nothing. People on the ExCo body are Inventory superusers. Confirmed alternate sign-in emails count as the person's.
-- The old hand-set special cases became Inventory ticks: Sports Committee and Local Community Involvement Committee (every non-top role).
-- The old table is kept as app.bodies_old until you are happy (drop table app.bodies_old;). The refresh function and its triggers are gone.
-- (This file records what was applied; see the chat for the order. Run only once, on a database that still has the app.bodies table.)

-- 1. the special cases, as role boxes
insert into records.body_role_access (body_id, role_tier, can_inventory, updated_by)
select b.id, po.role_tier, true, 'migration: replaces the old Inventory per-body special case'
from records.bodies b join records.positions po on po.level = b.level
where b.name in ('Sports Committee', 'Local Community Involvement Committee')
  and po.role_tier not in (select distinct role_tier from records.participation where is_top)
on conflict (body_id, role_tier) do update set can_inventory = true;

-- 2. stop the copy
drop trigger if exists refresh_inventory_bodies on records.bodies;
drop trigger if exists refresh_inventory_bodies on records.body_managers;
drop trigger if exists refresh_inventory_bodies on records.participation;
drop trigger if exists refresh_inventory_bodies on records.students;
drop trigger if exists refresh_inventory_bodies on records.body_role_access;
drop trigger if exists refresh_inventory_bodies on records.student_emails;
drop function if exists app.refresh_bodies_trg() cascade;
drop function if exists app.refresh_bodies() cascade;
drop function if exists app.body_full_emails(uuid);

-- 3. the live lookup
create or replace function app.user_bodies_raw(p_email text)
returns table(name text, own boolean, child boolean, roomb boolean, sup boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select coalesce(p_email, '') e),
  contact as (
    select b.id from records.bodies b, me, regexp_split_to_table(coalesce(b.contact_email, ''), '[,;\s]+') x
    where me.e <> '' and x <> '' and app.norm_email(x) = me.e),
  who as (
    select s.matric from records.students s, me
     where me.e <> '' and s.status in ('Active', 'Absent') and app.norm_email(s.email) = me.e
    union
    select s.matric from records.student_emails a join records.students s on s.matric = a.matric, me
     where me.e <> '' and a.confirmed_at is not null and s.status in ('Active', 'Absent') and app.norm_email(a.email) = me.e),
  managed as (
    select m.body_id id from records.body_managers m, me where me.e <> '' and app.norm_email(m.email) = me.e),
  led as (
    select p.body_id id from records.participation p
      join who w on w.matric = p.matric
      left join records.body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
     where records.ay_open(p.ay) and (p.is_top or coalesce(r.can_inventory, false))),
  member as (
    select p.body_id id from records.participation p join who w on w.matric = p.matric where records.ay_open(p.ay)),
  hit as (
    select b.name, b.level, b.status,
           (b.id in (select id from contact) or b.id in (select id from managed) or b.id in (select id from led)) as full_rights,
           (b.id in (select id from member)) as is_member
    from records.bodies b)
  select h.name,
         h.status <> 'Inactive' and (h.full_rights or h.is_member),
         h.status <> 'Inactive' and h.full_rights,
         h.status <> 'Inactive' and h.full_rights,
         h.status <> 'Inactive' and h.level = 'ExCo' and (h.full_rights or h.is_member)
  from hit h
$$;

-- 4. app.bodies becomes a view of records.bodies
alter table app.bodies rename to bodies_old;
create view app.bodies as
  select b.name, (1000 + row_number() over (order by b.name))::int as ord, b.level as category, b.status as col_c, coalesce(b.parent_committee, '') as parent
  from records.bodies b;
grant select on app.bodies to service_role, authenticated, anon;
