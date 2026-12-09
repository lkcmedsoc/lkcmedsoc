-- Retire records.body_managers (the old "named people with ticked boxes" list). Every row was already covered by a body's contact email
-- or a current top role, and Records stopped using it for edit rights when role-based access arrived. What read it now reads the real sources:
--   activities.can_write_posts      contact email of a body (students are covered by their own clause)
--   records.email_allowed           (the manager clause is gone: contact emails and students already allow sign-up)
--   records.accounts_list           no 'manager' source
--   records.accounts_access         the People panel's "Access to bodies" now shows role boxes and group emails
--   records.accounts_change_email   no longer moves manager rows
--   app.user_bodies_raw             no manager rule (contact emails, top roles and the Inventory box cover it)
--   Drive function                  reads records.exco_emails()
-- The unused functions access_list, grant_access, revoke_access and refresh_managers are dropped. The table is renamed body_managers_old
-- (drop it when you are happy: drop table records.body_managers_old;). Run once.

create or replace function records.exco_emails() returns text[]
language sql stable security definer set search_path = records, public as $$
  select coalesce(array_agg(distinct e), '{}') from (
    select lower(trim(x)) e from bodies b, unnest(string_to_array(coalesce(b.contact_email, ''), ',')) x where lower(b.level) = 'exco' and b.status = 'Active' and trim(x) <> ''
    union
    select lower(s.email) from participation p join bodies b on b.id = p.body_id join students s on s.matric = p.matric
     where lower(b.level) = 'exco' and b.status = 'Active' and p.ay = exco_year() and s.email like '%@%'
    union
    select a.email from participation p join bodies b on b.id = p.body_id join student_emails a on a.matric = p.matric and a.confirmed_at is not null
     where lower(b.level) = 'exco' and b.status = 'Active' and p.ay = exco_year()
  ) x where e like '%@%'
$$;
revoke execute on function records.exco_emails() from public, anon, authenticated;
grant execute on function records.exco_emails() to service_role;

create or replace function activities.can_write_posts() returns boolean
language sql stable security definer set search_path to 'activities', 'public' as $$
  select records.me_email() <> '' and (
    records.is_admin()
    or exists (select 1 from records.students s where lower(s.email) = records.me_email() and s.status = 'Active')
    or exists (select 1 from records.student_emails a join records.students s on s.matric = a.matric where a.email = records.me_email() and a.confirmed_at is not null and s.status = 'Active')
    or exists (select 1 from records.bodies b, unnest(string_to_array(coalesce(b.contact_email, ''), ',')) x where trim(x) <> '' and lower(trim(x)) = records.me_email()))
$$;

do $$
declare d text;
begin
  -- email_allowed: drop the manager clause
  d := pg_get_functiondef('records.email_allowed(text)'::regprocedure);
  if position('body_managers' in d) > 0 then
    d := regexp_replace(d, '\s*or exists \(select 1 from body_managers where lower\(email\) = lower\(trim\(e\)\)\)', '');
    if position('body_managers' in d) > 0 then raise exception 'email_allowed changed; patch not applied'; end if;
    execute d;
  end if;
  -- accounts_list: no manager source
  d := pg_get_functiondef('records.accounts_list()'::regprocedure);
  if position('body_managers' in d) > 0 then
    d := regexp_replace(d, E'\\s*union all select lower\\(trim\\(email\\)\\), ''manager'', [^\\n]*?from body_managers', '');
    if position('body_managers' in d) > 0 then raise exception 'accounts_list changed; patch not applied'; end if;
    execute d;
  end if;
  -- accounts_change_email: no manager move
  d := pg_get_functiondef('records.accounts_change_email(uuid,text,boolean)'::regprocedure);
  if position('body_managers' in d) > 0 then
    d := regexp_replace(d, '\s*update body_managers set email = nw[^;]*;', '');
    if position('body_managers' in d) > 0 then raise exception 'accounts_change_email changed; patch not applied'; end if;
    execute d;
  end if;
end $$;

create or replace function records.accounts_access(p_email text) returns jsonb
language plpgsql stable security definer set search_path to 'records', 'public' as $$
declare em text := lower(trim(coalesce(p_email, '')));
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  return jsonb_build_object(
    'access', coalesce((
      select jsonb_agg(x order by x ->> 'body') from (
        select jsonb_build_object('body', bo.name, 'level', bo.level,
                 'perms', jsonb_build_object('page', r.can_page, 'team', r.can_team, 'contact', r.can_contact, 'events', r.can_events, 'spend', r.can_spend, 'appoint', r.can_appoint, 'inventory', r.can_inventory),
                 'added_by', r.updated_by, 'added_at', r.updated_at, 'source', 'role') x
        from participation p join students s on s.matric = p.matric join bodies bo on bo.id = p.body_id
        join body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
        where ay_open(p.ay) and (lower(s.email) = em or exists (select 1 from student_emails a where a.matric = s.matric and a.confirmed_at is not null and a.email = em))
          and (r.can_page or r.can_team or r.can_contact or r.can_events or r.can_spend or r.can_appoint or r.can_inventory)
        union all
        select jsonb_build_object('body', bo.name, 'level', bo.level,
                 'perms', jsonb_build_object('page', true, 'team', true, 'contact', true, 'events', true, 'spend', true, 'appoint', true, 'inventory', true),
                 'added_by', null, 'added_at', null, 'source', 'group email')
        from bodies bo, unnest(string_to_array(coalesce(bo.contact_email, ''), ',')) c
        where lower(bo.level) <> 'exco' and trim(c) <> '' and lower(trim(c)) = em) y), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(jsonb_build_object('body', bo.name, 'title', coalesce(p.final_title, p.role_tier), 'ay', p.ay) order by bo.name)
                       from participation p join students s on s.matric = p.matric join bodies bo on bo.id = p.body_id
                       where lower(s.email) = em and p.is_top and ay_open(p.ay) and lower(bo.level) <> 'exco'), '[]'::jsonb));
end $$;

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
  led as (
    select p.body_id id from records.participation p
      join who w on w.matric = p.matric
      left join records.body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
     where records.ay_open(p.ay) and (p.is_top or coalesce(r.can_inventory, false))),
  member as (
    select p.body_id id from records.participation p join who w on w.matric = p.matric where records.ay_open(p.ay)),
  hit as (
    select b.name, b.level, b.status,
           (b.id in (select id from contact) or b.id in (select id from led)) as full_rights,
           (b.id in (select id from member)) as is_member
    from records.bodies b)
  select h.name,
         h.status <> 'Inactive' and (h.full_rights or h.is_member),
         h.status <> 'Inactive' and h.full_rights,
         h.status <> 'Inactive' and h.full_rights,
         h.status <> 'Inactive' and h.level = 'ExCo' and (h.full_rights or h.is_member)
  from hit h
$$;

drop function if exists records.access_list(uuid);
drop function if exists records.grant_access(uuid, text, jsonb);
drop function if exists records.revoke_access(uuid, text);
drop function if exists records.refresh_managers(text);
drop function if exists records.refresh_managers();

alter table records.body_managers rename to body_managers_old;
