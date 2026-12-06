-- Body access: a checklist of what each person may do on a body, appointed by the body's own leaders. Replaces the old all-or-nothing "manager".
-- Run once in the Supabase SQL editor (project: lkcmedsoc-inventory). Safe to run more than once. Run after ay_handover.sql.
--
-- WHO HAS WHAT on a body (not ExCo):
--   * admins: everything.
--   * the body's top leaders (a position marked "top", in an open year): everything, automatically. Nothing to tick.
--   * anyone else, including outside emails such as a group's Gmail: only the boxes ticked for them on that body's Access list:
--       page     edit the public page (text, images, colour, social links)
--       team     edit the team (roster)
--       contact  edit the contact email
--       events   plan, submit, run and complete events; guest data
--       spend    handle spending
--       appoint  give other people access to this body
--   * people on a committee's access list or leadership have the same boxes on that committee's student groups.
-- Anyone with "appoint" can add people (ANY email, which also lets that email sign up), change boxes and remove people, but only
--   - for their own body (the ExCo body is admin-only),
--   - with boxes they hold themselves (you cannot hand out more than you have),
--   - for people whose boxes are within their own, and never for themselves.
-- Every grant, change and removal is written to records.access_log (who, whom, when, what).
-- A person with a position in an open year can still work on that body's events, as before.
-- Existing managers keep every box ticked, so nothing changes for them today. New people start with everything unticked.

-- ---------- columns ----------
alter table records.body_managers add column if not exists can_page boolean not null default true;
alter table records.body_managers add column if not exists can_team boolean not null default true;
alter table records.body_managers add column if not exists can_contact boolean not null default true;
alter table records.body_managers add column if not exists can_events boolean not null default true;
alter table records.body_managers add column if not exists can_spend boolean not null default true;
alter table records.body_managers add column if not exists can_appoint boolean not null default true;
-- existing rows now have every box ticked; new rows start unticked
alter table records.body_managers alter column can_page set default false;
alter table records.body_managers alter column can_team set default false;
alter table records.body_managers alter column can_contact set default false;
alter table records.body_managers alter column can_events set default false;
alter table records.body_managers alter column can_spend set default false;
alter table records.body_managers alter column can_appoint set default false;
alter table records.body_managers add column if not exists added_by text;
alter table records.body_managers add column if not exists added_at timestamptz;
alter table records.body_managers drop constraint if exists body_managers_source_check;
alter table records.body_managers add constraint body_managers_source_check check (source in ('manual', 'auto', 'delegated'));

create table if not exists records.access_log (
  id bigserial primary key, at timestamptz not null default now(), by_email text, body_id uuid, email text not null,
  action text not null, perms jsonb
);
alter table records.access_log enable row level security;   -- no policies: only the functions below can read or write it

-- ---------- who may do what ----------
create or replace function records.has_cap(b uuid, cap text) returns boolean
language sql stable security definer set search_path = records, public as $$
  select exists (
    select 1 from body_managers m
    where m.body_id = b and m.email = me_email()
      and case cap when 'page' then m.can_page when 'team' then m.can_team when 'contact' then m.can_contact
                   when 'events' then m.can_events when 'spend' then m.can_spend when 'appoint' then m.can_appoint else false end)
$$;

create or replace function records.has_any(b uuid) returns boolean
language sql stable security definer set search_path = records, public as $$
  select exists (
    select 1 from body_managers m
    where m.body_id = b and m.email = me_email()
      and (m.can_page or m.can_team or m.can_contact or m.can_events or m.can_spend or m.can_appoint))
$$;

-- one capability on one body: admin, the body's top leader, a ticked box, or the same on the parent committee
create or replace function records.can_do(b uuid, cap text) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_admin() or is_leader_of(b) or has_cap(b, cap)
      or exists (select 1 from bodies c join bodies p on p.name = c.parent_committee
                 where c.id = b and (is_leader_of(p.id) or has_cap(p.id, cap)))
$$;

-- any capability at all (used to decide who sees a body in Manage body)
create or replace function records.can_edit_body(b uuid) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_admin() or is_leader_of(b) or has_any(b)
      or exists (select 1 from bodies c join bodies p on p.name = c.parent_committee
                 where c.id = b and (is_leader_of(p.id) or has_any(p.id)))
$$;

-- one-argument versions of can_do, so each old "can_edit_body(x)" can be pointed at exactly one box by renaming it
create or replace function records.cap_page(b uuid) returns boolean language sql stable security definer set search_path = records, public as $$ select can_do(b, 'page') $$;
create or replace function records.cap_team(b uuid) returns boolean language sql stable security definer set search_path = records, public as $$ select can_do(b, 'team') $$;
create or replace function records.cap_contact(b uuid) returns boolean language sql stable security definer set search_path = records, public as $$ select can_do(b, 'contact') $$;
create or replace function records.cap_events(b uuid) returns boolean language sql stable security definer set search_path = records, public as $$ select can_do(b, 'events') $$;
create or replace function records.cap_spend(b uuid) returns boolean language sql stable security definer set search_path = records, public as $$ select can_do(b, 'spend') $$;

-- a committee head (for approvals): a leader of the committee, or someone with access to it
create or replace function activities.is_committee_head(b uuid) returns boolean
language sql stable security definer set search_path = activities, public as $$
  select exists (
    select 1
    from records.bodies c
    join records.bodies p on (p.id = c.id and lower(c.level) like '%committee%') or (p.name = c.parent_committee)
    where c.id = b and (records.has_any(p.id) or records.is_leader_of(p.id))
  )
$$;

-- what I can do on a body (the screens hide what you cannot do)
create or replace function records.my_caps(b uuid) returns jsonb
language sql stable security definer set search_path = records, public as $$
  select jsonb_build_object('page', can_do(b, 'page'), 'team', can_do(b, 'team'), 'contact', can_do(b, 'contact'),
                            'events', can_do(b, 'events'), 'spend', can_do(b, 'spend'), 'appoint', can_do(b, 'appoint'))
$$;

-- ---------- the Access list of a body ----------
create or replace function records.access_list(b uuid) returns jsonb
language plpgsql stable security definer set search_path = records, public as $$
begin
  if not can_edit_body(b) then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'leaders', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(s.preferred_name, s.full_name), 'email', lower(s.email), 'title', coalesce(p.final_title, p.role_tier), 'ay', p.ay) order by p.ay desc, s.full_name)
                         from participation p join students s on s.matric = p.matric join bodies bo on bo.id = p.body_id
                         where p.body_id = b and p.is_top and ay_open(p.ay) and lower(bo.level) <> 'exco'), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object(
                  'email', m.email, 'name', (select coalesce(s.preferred_name, s.full_name) from students s where lower(s.email) = m.email limit 1),
                  'perms', jsonb_build_object('page', m.can_page, 'team', m.can_team, 'contact', m.can_contact, 'events', m.can_events, 'spend', m.can_spend, 'appoint', m.can_appoint),
                  'added_by', m.added_by, 'added_at', m.added_at, 'source', m.source) order by m.email)
                from body_managers m where m.body_id = b), '[]'::jsonb));
end $$;

create or replace function records.grant_access(b uuid, p_email text, p_perms jsonb) returns void
language plpgsql security definer set search_path = records, public as $$
declare em text := lower(trim(coalesce(p_email, ''))); me text := me_email(); lvl text; cap text; perms jsonb := coalesce(p_perms, '{}'::jsonb);
begin
  if not can_do(b, 'appoint') then raise exception 'You cannot give access to this group.'; end if;
  select level into lvl from bodies where id = b;
  if lower(coalesce(lvl, '')) = 'exco' and not is_admin() then raise exception 'Only admins change ExCo access.'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That does not look like an email address'; end if;
  if em = me and not is_admin() then raise exception 'You cannot change your own access.'; end if;
  foreach cap in array array['page', 'team', 'contact', 'events', 'spend', 'appoint'] loop
    if coalesce((perms ->> cap)::boolean, false) and not can_do(b, cap) then
      raise exception 'You cannot give "%" because you do not have it yourself.', cap;
    end if;
  end loop;
  if exists (select 1 from body_managers m where m.body_id = b and m.email = em
             and ((m.can_page and not can_do(b, 'page')) or (m.can_team and not can_do(b, 'team')) or (m.can_contact and not can_do(b, 'contact'))
               or (m.can_events and not can_do(b, 'events')) or (m.can_spend and not can_do(b, 'spend')) or (m.can_appoint and not can_do(b, 'appoint')))) then
    raise exception 'That person has more access than you, so only someone with at least their access can change it.';
  end if;
  insert into body_managers (body_id, email, source, can_page, can_team, can_contact, can_events, can_spend, can_appoint, added_by, added_at)
    values (b, em, case when is_admin() then 'manual' else 'delegated' end,
            coalesce((perms ->> 'page')::boolean, false), coalesce((perms ->> 'team')::boolean, false), coalesce((perms ->> 'contact')::boolean, false),
            coalesce((perms ->> 'events')::boolean, false), coalesce((perms ->> 'spend')::boolean, false), coalesce((perms ->> 'appoint')::boolean, false), me, now())
  on conflict (body_id, email) do update set
    can_page = excluded.can_page, can_team = excluded.can_team, can_contact = excluded.can_contact,
    can_events = excluded.can_events, can_spend = excluded.can_spend, can_appoint = excluded.can_appoint;
  insert into access_log (by_email, body_id, email, action, perms) values (me, b, em, 'grant', perms);
end $$;

create or replace function records.revoke_access(b uuid, p_email text) returns void
language plpgsql security definer set search_path = records, public as $$
declare em text := lower(trim(coalesce(p_email, ''))); me text := me_email(); lvl text;
begin
  if not can_do(b, 'appoint') then raise exception 'You cannot change access for this group.'; end if;
  select level into lvl from bodies where id = b;
  if lower(coalesce(lvl, '')) = 'exco' and not is_admin() then raise exception 'Only admins change ExCo access.'; end if;
  if em = me and not is_admin() then raise exception 'You cannot remove your own access.'; end if;
  if exists (select 1 from body_managers m where m.body_id = b and m.email = em
             and ((m.can_page and not can_do(b, 'page')) or (m.can_team and not can_do(b, 'team')) or (m.can_contact and not can_do(b, 'contact'))
               or (m.can_events and not can_do(b, 'events')) or (m.can_spend and not can_do(b, 'spend')) or (m.can_appoint and not can_do(b, 'appoint')))) then
    raise exception 'That person has more access than you, so only someone with at least their access can remove them.';
  end if;
  delete from body_managers where body_id = b and email = em;
  insert into access_log (by_email, body_id, email, action) values (me, b, em, 'remove');
end $$;

-- ExCo: everything one person can reach, and who gave it (for the People tab)
create or replace function records.accounts_access(p_email text) returns jsonb
language plpgsql stable security definer set search_path = records, public as $$
declare em text := lower(trim(coalesce(p_email, '')));
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  return jsonb_build_object(
    'access', coalesce((select jsonb_agg(jsonb_build_object('body', bo.name, 'level', bo.level,
                  'perms', jsonb_build_object('page', m.can_page, 'team', m.can_team, 'contact', m.can_contact, 'events', m.can_events, 'spend', m.can_spend, 'appoint', m.can_appoint),
                  'added_by', m.added_by, 'added_at', m.added_at, 'source', m.source) order by bo.name)
                from body_managers m join bodies bo on bo.id = m.body_id where m.email = em), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(jsonb_build_object('body', bo.name, 'title', coalesce(p.final_title, p.role_tier), 'ay', p.ay) order by bo.name)
                from participation p join students s on s.matric = p.matric join bodies bo on bo.id = p.body_id
                where lower(s.email) = em and p.is_top and ay_open(p.ay) and lower(bo.level) <> 'exco'), '[]'::jsonb));
end $$;

-- ---------- point each existing rule at the right box ----------
-- Functions: the old test "can_edit_body(x)" becomes "can_do(x, '<box>')".
do $$
declare f record; def text; newdef text;
begin
  for f in select * from (values
      ('records', 'save_my_body', 'page'), ('records', 'save_my_body_color', 'page'), ('records', 'save_my_body_socials', 'page'),
      ('records', 'save_my_body_contact', 'contact'), ('records', 'my_body_contact', 'contact'),
      ('activities', 'erase_guest_data', 'events'), ('activities', 'can_lead_activity', 'events'),
      ('activities', 'can_edit_spend', 'spend'), ('activities', 'is_event_team', 'events'),
      ('records', 'search_students', 'team')) as t(sch, fn, cap)
  loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = f.sch and p.proname = f.fn limit 1;
    if def is null then raise notice 'missing function %.%', f.sch, f.fn; continue; end if;
    newdef := replace(def, 'can_edit_body(', 'cap_' || f.cap || '(');
    if newdef <> def then execute newdef; end if;
  end loop;
end $$;

-- Policies: team rows need "team", funding applications need "events", body images need "page".
do $$
declare pol record; cap text; q text; w text;
begin
  for pol in select schemaname, tablename, policyname, cmd, roles, qual, with_check, permissive from pg_policies
             where (coalesce(qual, '') || coalesce(with_check, '')) like '%can_edit_body%'
  loop
    cap := case when pol.tablename = 'participation' then 'team' when pol.tablename = 'applications' then 'events' when pol.schemaname = 'storage' then 'page' end;
    if cap is null then continue; end if;
    q := replace(pol.qual, 'can_edit_body(', 'cap_' || cap || '(');
    w := replace(pol.with_check, 'can_edit_body(', 'cap_' || cap || '(');
    execute format('drop policy %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    execute format('create policy %I on %I.%I as %s for %s to %s %s %s', pol.policyname, pol.schemaname, pol.tablename, pol.permissive, pol.cmd,
                   array_to_string(pol.roles, ', '), case when q is null then '' else 'using (' || q || ')' end, case when w is null then '' else 'with check (' || w || ')' end);
  end loop;
end $$;

-- ---------- who may call what ----------
revoke execute on function records.cap_page(uuid) from public, anon;
revoke execute on function records.cap_team(uuid) from public, anon;
revoke execute on function records.cap_contact(uuid) from public, anon;
revoke execute on function records.cap_events(uuid) from public, anon;
revoke execute on function records.cap_spend(uuid) from public, anon;
grant execute on function records.cap_page(uuid) to authenticated;
grant execute on function records.cap_team(uuid) to authenticated;
grant execute on function records.cap_contact(uuid) to authenticated;
grant execute on function records.cap_events(uuid) to authenticated;
grant execute on function records.cap_spend(uuid) to authenticated;
revoke execute on function records.has_cap(uuid, text) from public, anon;
revoke execute on function records.has_any(uuid) from public, anon;
revoke execute on function records.can_do(uuid, text) from public, anon;
revoke execute on function records.my_caps(uuid) from public, anon;
revoke execute on function records.access_list(uuid) from public, anon;
revoke execute on function records.grant_access(uuid, text, jsonb) from public, anon;
revoke execute on function records.revoke_access(uuid, text) from public, anon;
revoke execute on function records.accounts_access(text) from public, anon;
grant execute on function records.has_cap(uuid, text) to authenticated;
grant execute on function records.has_any(uuid) to authenticated;
grant execute on function records.can_do(uuid, text) to authenticated;
grant execute on function records.my_caps(uuid) to authenticated;
grant execute on function records.access_list(uuid) to authenticated;
grant execute on function records.grant_access(uuid, text, jsonb) to authenticated;
grant execute on function records.revoke_access(uuid, text) to authenticated;
grant execute on function records.accounts_access(text) to authenticated;
