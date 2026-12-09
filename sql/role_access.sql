-- Role-based body access. Replaces "named people with ticked boxes" by "what each ROLE in a body may do".
-- Run once in the Supabase SQL editor (project: lkcmedsoc-inventory). Safe to run more than once. Run after body_access.sql.
--
-- WHO HAS WHAT on a body (not ExCo):
--   * admins: everything.
--   * the body's top roles (Head, Chairperson, House Representative, Year Representative), in an open year: everything, automatically.
--   * the body's contact email addresses (records.bodies.contact_email, comma separated): everything, automatically. This is how
--     a group's shared Gmail works. ExCo's contact email is not included.
--   * every other role (Vice-Head, Director, Member ...): only the boxes ticked for that role on that body, while their year is open.
--   * the same boxes on a committee carry over to the student groups under it (as before).
-- Anyone with "appoint" can change the boxes of a role, only with boxes they hold themselves.
--
-- Nothing is deleted. records.body_managers stays: sign-in, Inventory and Drive sharing still read it. It just no longer decides who may edit.
-- To roll back, re-run the has_cap and has_any definitions from body_access.sql.
-- Not carried over: one person, Thaddaeus Wu (Active Ageing Advocates Committee Member), had every box ticked by name. A Head who wants that
-- for the whole Committee Member role ticks it on the Access tab.

create table if not exists records.body_role_access (
  body_id uuid not null references records.bodies(id) on delete cascade,
  role_tier text not null,
  can_page boolean not null default false,
  can_team boolean not null default false,
  can_contact boolean not null default false,
  can_events boolean not null default false,
  can_spend boolean not null default false,
  can_appoint boolean not null default false,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (body_id, role_tier)
);
alter table records.body_role_access enable row level security;   -- no policies: only the functions below can read or write it

-- is the signed-in address one of this body's contact emails?
create or replace function records.is_contact_of(b uuid) returns boolean
language sql stable security definer set search_path = records, public as $$
  select coalesce(me_email(), '') <> '' and exists (
    select 1 from bodies bo, unnest(string_to_array(coalesce(bo.contact_email, ''), ',')) x
    where bo.id = b and lower(bo.level) <> 'exco' and lower(trim(x)) = lower(me_email()))
$$;

create or replace function records.has_cap(b uuid, cap text) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_contact_of(b) or exists (
    select 1 from participation p
    join body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
    where p.body_id = b and p.matric = my_matric() and ay_open(p.ay)
      and case cap when 'page' then r.can_page when 'team' then r.can_team when 'contact' then r.can_contact
                   when 'events' then r.can_events when 'spend' then r.can_spend when 'appoint' then r.can_appoint else false end)
$$;

create or replace function records.has_any(b uuid) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_contact_of(b) or exists (
    select 1 from participation p
    join body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
    where p.body_id = b and p.matric = my_matric() and ay_open(p.ay)
      and (r.can_page or r.can_team or r.can_contact or r.can_events or r.can_spend or r.can_appoint))
$$;

-- the Access tab: every role this kind of body has, what it may do, and who holds it now
create or replace function records.role_access_list(b uuid) returns jsonb
language plpgsql stable security definer set search_path = records, public as $$
declare lvl text; ct text;
begin
  if not can_edit_body(b) then raise exception 'Not allowed'; end if;
  select level, contact_email into lvl, ct from bodies where id = b;
  return jsonb_build_object(
    'contacts', case when lower(coalesce(lvl, '')) = 'exco' then '[]'::jsonb else
        coalesce((select jsonb_agg(trim(x)) from unnest(string_to_array(coalesce(ct, ''), ',')) x where trim(x) <> ''), '[]'::jsonb) end,
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'role', po.role_tier, 'points', po.points,
        'top', po.role_tier in (select distinct role_tier from participation where is_top),
        'perms', jsonb_build_object('page', coalesce(r.can_page, false), 'team', coalesce(r.can_team, false), 'contact', coalesce(r.can_contact, false),
                                    'events', coalesce(r.can_events, false), 'spend', coalesce(r.can_spend, false), 'appoint', coalesce(r.can_appoint, false)),
        'holders', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(s.preferred_name, s.full_name), 'ay', p.ay) order by s.full_name)
                             from participation p join students s on s.matric = p.matric
                             where p.body_id = b and p.role_tier = po.role_tier and ay_open(p.ay)), '[]'::jsonb)
      ) order by po.points desc, po.role_tier)
      from positions po
      left join body_role_access r on r.body_id = b and r.role_tier = po.role_tier
      where po.level = lvl or (lvl in ('Student group', 'CCA/Project') and po.level in ('Student group', 'CCA/Project'))), '[]'::jsonb));
end $$;

create or replace function records.set_role_access(b uuid, p_role text, p_perms jsonb) returns void
language plpgsql security definer set search_path = records, public as $$
declare me text := me_email(); lvl text; cap text; perms jsonb := coalesce(p_perms, '{}'::jsonb);
begin
  if not can_do(b, 'appoint') then raise exception 'You cannot change access for this group.'; end if;
  select level into lvl from bodies where id = b;
  if lower(coalesce(lvl, '')) = 'exco' and not is_admin() then raise exception 'Only admins change ExCo access.'; end if;
  if not exists (select 1 from positions po where po.role_tier = p_role
                 and (po.level = lvl or (lvl in ('Student group', 'CCA/Project') and po.level in ('Student group', 'CCA/Project')))) then
    raise exception 'That role does not exist for this kind of group.';
  end if;
  if p_role in (select distinct role_tier from participation where is_top) then
    raise exception 'The top role always has everything. Nothing to change.';
  end if;
  foreach cap in array array['page', 'team', 'contact', 'events', 'spend', 'appoint'] loop
    if coalesce((perms ->> cap)::boolean, false) and not can_do(b, cap) then
      raise exception 'You cannot give "%" because you do not have it yourself.', cap;
    end if;
  end loop;
  if exists (select 1 from body_role_access r where r.body_id = b and r.role_tier = p_role
             and ((r.can_page and not can_do(b, 'page')) or (r.can_team and not can_do(b, 'team')) or (r.can_contact and not can_do(b, 'contact'))
               or (r.can_events and not can_do(b, 'events')) or (r.can_spend and not can_do(b, 'spend')) or (r.can_appoint and not can_do(b, 'appoint')))) then
    raise exception 'That role has more access than you, so only someone with at least its access can change it.';
  end if;
  insert into body_role_access (body_id, role_tier, can_page, can_team, can_contact, can_events, can_spend, can_appoint, updated_by, updated_at)
    values (b, p_role, coalesce((perms ->> 'page')::boolean, false), coalesce((perms ->> 'team')::boolean, false), coalesce((perms ->> 'contact')::boolean, false),
            coalesce((perms ->> 'events')::boolean, false), coalesce((perms ->> 'spend')::boolean, false), coalesce((perms ->> 'appoint')::boolean, false), me, now())
  on conflict (body_id, role_tier) do update set
    can_page = excluded.can_page, can_team = excluded.can_team, can_contact = excluded.can_contact,
    can_events = excluded.can_events, can_spend = excluded.can_spend, can_appoint = excluded.can_appoint,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into access_log (by_email, body_id, email, action, perms) values (me, b, 'role:' || p_role, 'grant', perms);
end $$;

revoke execute on function records.is_contact_of(uuid) from public, anon;
revoke execute on function records.role_access_list(uuid) from public, anon;
revoke execute on function records.set_role_access(uuid, text, jsonb) from public, anon;
grant execute on function records.is_contact_of(uuid) to authenticated;
grant execute on function records.role_access_list(uuid) to authenticated;
grant execute on function records.set_role_access(uuid, text, jsonb) to authenticated;
