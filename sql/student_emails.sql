-- Alternate sign-in emails. A person adds one (say a personal Gmail) from My record; it only starts working once they have signed in with it
-- and confirmed, so nobody can attach an address they do not own. After that, signing in with either address gives the same record, roles and access.
-- Run once; safe to run again. Changes records.my_matric, whoami, email_allowed, accounts_list; Inventory's copy picks aliases up via app.refresh_bodies.

create table if not exists records.student_emails (
  email text primary key check (email = lower(trim(email))),
  matric text not null references records.students(matric) on delete cascade,
  added_by text,
  added_at timestamptz not null default now(),
  confirmed_at timestamptz
);
alter table records.student_emails enable row level security;   -- no policies: only the functions below read or write it

-- who am I: the roster email, or a confirmed alternate email
create or replace function records.my_matric() returns text
language sql stable security definer set search_path = records, public as $$
  select coalesce(
    (select matric from students where lower(email) = me_email() limit 1),
    (select matric from student_emails where email = me_email() and confirmed_at is not null limit 1))
$$;

create or replace function records.whoami() returns jsonb
language sql stable security definer set search_path = records, public as $$
  select jsonb_build_object(
    'email', me_email(), 'is_admin', is_admin(), 'matric', my_matric(),
    'name', (select coalesce(preferred_name, full_name) from students where matric = my_matric()),
    'can_manage', exists (select 1 from bodies where status = 'Active' and can_edit_body(id)))
$$;

-- an address with a request waiting (or confirmed) may sign up: the account has no records until it is confirmed
create or replace function records.email_allowed(e text) returns boolean
language sql stable security definer set search_path = records, public as $$
  select exists (select 1 from students where lower(email) = lower(trim(e)) and status in ('Active', 'Absent', 'Graduated'))
      or exists (select 1 from student_emails where email = lower(trim(e)))
      or exists (select 1 from signin_allowlist a where a.entry = lower(trim(e)) or a.entry = '@' || split_part(lower(trim(e)), '@', 2))
      or exists (select 1 from admins where lower(email) = lower(trim(e)))
      or exists (select 1 from body_managers where lower(email) = lower(trim(e)))
      or exists (select 1 from bodies b, unnest(string_to_array(coalesce(b.contact_email, ''), ',')) x where trim(x) <> '' and lower(trim(x)) = lower(trim(e)))
$$;

-- My alternate emails (from my main login)
create or replace function records.alias_list() returns jsonb
language sql stable security definer set search_path = records, public as $$
  select coalesce(jsonb_agg(jsonb_build_object('email', email, 'confirmed', confirmed_at is not null, 'added_at', added_at) order by added_at), '[]'::jsonb)
  from student_emails where matric = my_matric()
$$;

create or replace function records.alias_add(p_email text) returns void
language plpgsql security definer set search_path = records, public as $$
declare em text := lower(trim(coalesce(p_email, ''))); m text := my_matric();
begin
  if m is null then raise exception 'Your email is not linked to a student record.'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That does not look like an email address'; end if;
  if exists (select 1 from students where lower(email) = em) or exists (select 1 from student_emails where email = em) then
    raise exception 'That email is already used for an account or record.';
  end if;
  if exists (select 1 from auth.users where lower(email) = em and deleted_at is null) then
    raise exception 'That email already has its own account. Use another one.';
  end if;
  if (select count(*) from student_emails where matric = m) >= 3 then raise exception 'You can add up to 3 alternate emails.'; end if;
  insert into student_emails (email, matric, added_by) values (em, m, me_email());
end $$;

create or replace function records.alias_remove(p_email text) returns void
language plpgsql security definer set search_path = records, public as $$
declare em text := lower(trim(coalesce(p_email, '')));
begin
  delete from student_emails where email = em and (matric = my_matric() or activities.is_exco());
end $$;

-- When someone signs in with an alternate email that is waiting: whose record is it asking to join?
create or replace function records.alias_pending() returns jsonb
language sql stable security definer set search_path = records, public as $$
  select (select jsonb_build_object('email', a.email, 'name', s.full_name)
          from student_emails a join students s on s.matric = a.matric
          where a.email = me_email() and a.confirmed_at is null and not exists (select 1 from students x where lower(x.email) = me_email()))
$$;

create or replace function records.alias_confirm() returns void
language plpgsql security definer set search_path = records, public as $$
begin
  update student_emails set confirmed_at = now() where email = me_email() and confirmed_at is null;
  if not found then raise exception 'Nothing to confirm.'; end if;
end $$;

create or replace function records.alias_decline() returns void
language sql security definer set search_path = records, public as $$
  delete from student_emails where email = me_email() and confirmed_at is null
$$;

-- ExCo: a person's alternate emails
create or replace function records.student_aliases(p_matric text) returns jsonb
language plpgsql stable security definer set search_path = records, public as $$
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'confirmed', confirmed_at is not null) order by added_at) from student_emails where matric = p_matric), '[]'::jsonb);
end $$;

revoke execute on function records.alias_list(), records.alias_add(text), records.alias_remove(text), records.alias_pending(),
  records.alias_confirm(), records.alias_decline(), records.student_aliases(text) from public, anon;
grant execute on function records.alias_list(), records.alias_add(text), records.alias_remove(text), records.alias_pending(),
  records.alias_confirm(), records.alias_decline(), records.student_aliases(text) to authenticated;

-- People tab: an alternate email's own account shows under the person's name
do $$
declare d text;
begin
  d := pg_get_functiondef('records.accounts_list()'::regprocedure);
  if position('student_emails' in d) = 0 then
    if position('    union all select lower(trim(email)), ''admin''' in d) = 0 then raise exception 'accounts_list changed; patch not applied'; end if;
    d := replace(d, '    union all select lower(trim(email)), ''admin''',
      '    union all select a.email, ''alias'', s.full_name, s.preferred_name, null, null, null::int, null, null, null::date, null, null from student_emails a join students s on s.matric = a.matric' || chr(10) ||
      '    union all select lower(trim(email)), ''admin''');
    execute d;
  end if;
end $$;

-- Inventory's copy: alternate emails count as the person's emails
create or replace function app.body_full_emails(b uuid) returns table(email text)
language sql stable security definer set search_path = '' as $$
  select lower(m.email) from records.body_managers m where m.body_id = b
  union
  select e from records.participation p
    join records.students s on s.matric = p.matric
    left join records.body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
    cross join lateral (select lower(s.email) e union select a.email from records.student_emails a where a.matric = s.matric and a.confirmed_at is not null) x
   where p.body_id = b and records.ay_open(p.ay) and s.status in ('Active', 'Absent') and e like '%@%'
     and (p.is_top or coalesce(r.can_inventory, false))
$$;

create or replace function app.refresh_bodies() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into app.bodies (name, ord, category, col_c, parent, emails_1, emails_2, emails_3, perms_1, perms_2, perms_3)
  select b.name,
         1000 + row_number() over (order by b.name),
         b.level, b.status, coalesce(b.parent_committee, ''),
         coalesce(lower(trim(b.contact_email)), ''),
         coalesce((select string_agg(distinct f.email, ', ') from app.body_full_emails(b.id) f
                   where f.email <> lower(coalesce(trim(b.contact_email), ''))), ''),
         coalesce((select string_agg(distinct x.e, ', ')
                   from records.participation p
                   join records.students s on s.matric = p.matric
                   cross join lateral (select lower(s.email) e union select a.email from records.student_emails a where a.matric = s.matric and a.confirmed_at is not null) x
                   where p.body_id = b.id and records.ay_open(p.ay) and s.status in ('Active', 'Absent') and x.e like '%@%'
                     and not exists (select 1 from app.body_full_emails(b.id) f where f.email = x.e)), ''),
         'Edit Own Inventory, Edit Assigned Rooms, Edit Child CCAs',
         'Edit Own Inventory, Edit Assigned Rooms, Edit Child CCAs',
         'Edit Own Inventory'
  from records.bodies b
  on conflict (name) do update set
    category = excluded.category, col_c = excluded.col_c, parent = excluded.parent,
    emails_1 = excluded.emails_1, emails_2 = excluded.emails_2, emails_3 = excluded.emails_3;
  delete from app.bodies where name not in (select name from records.bodies);
end $$;

drop trigger if exists refresh_inventory_bodies on records.student_emails;
create trigger refresh_inventory_bodies after insert or update or delete on records.student_emails
  for each statement execute function app.refresh_bodies_trg();

select app.refresh_bodies();
