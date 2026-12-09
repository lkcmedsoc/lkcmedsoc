-- A seventh box on the Access tab: "Inventory". Role holders with it (and every top role) get the fuller Inventory rights
-- (own items, assigned rooms, child CCAs) for their body; other members of the open year keep "edit own inventory".
-- Run after role_access.sql and inventory_from_records.sql. Safe to run more than once.

alter table records.body_role_access add column if not exists can_inventory boolean not null default false;

create or replace function records.has_cap(b uuid, cap text) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_contact_of(b) or exists (
    select 1 from participation p
    join body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
    where p.body_id = b and p.matric = my_matric() and ay_open(p.ay)
      and case cap when 'page' then r.can_page when 'team' then r.can_team when 'contact' then r.can_contact
                   when 'events' then r.can_events when 'spend' then r.can_spend when 'appoint' then r.can_appoint
                   when 'inventory' then r.can_inventory else false end)
$$;
-- has_any is left alone on purpose: an Inventory tick alone does not open Manage body.

create or replace function records.my_caps(b uuid) returns jsonb
language sql stable security definer set search_path = records, public as $$
  select jsonb_build_object('page', can_do(b, 'page'), 'team', can_do(b, 'team'), 'contact', can_do(b, 'contact'),
                            'events', can_do(b, 'events'), 'spend', can_do(b, 'spend'), 'appoint', can_do(b, 'appoint'),
                            'inventory', can_do(b, 'inventory'))
$$;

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
                                    'events', coalesce(r.can_events, false), 'spend', coalesce(r.can_spend, false), 'appoint', coalesce(r.can_appoint, false),
                                    'inventory', coalesce(r.can_inventory, false)),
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
  foreach cap in array array['page', 'team', 'contact', 'events', 'spend', 'appoint', 'inventory'] loop
    if coalesce((perms ->> cap)::boolean, false) and not can_do(b, cap) then
      raise exception 'You cannot give "%" because you do not have it yourself.', cap;
    end if;
  end loop;
  if exists (select 1 from body_role_access r where r.body_id = b and r.role_tier = p_role
             and ((r.can_page and not can_do(b, 'page')) or (r.can_team and not can_do(b, 'team')) or (r.can_contact and not can_do(b, 'contact'))
               or (r.can_events and not can_do(b, 'events')) or (r.can_spend and not can_do(b, 'spend')) or (r.can_appoint and not can_do(b, 'appoint'))
               or (r.can_inventory and not can_do(b, 'inventory')))) then
    raise exception 'That role has more access than you, so only someone with at least its access can change it.';
  end if;
  insert into body_role_access (body_id, role_tier, can_page, can_team, can_contact, can_events, can_spend, can_appoint, can_inventory, updated_by, updated_at)
    values (b, p_role, coalesce((perms ->> 'page')::boolean, false), coalesce((perms ->> 'team')::boolean, false), coalesce((perms ->> 'contact')::boolean, false),
            coalesce((perms ->> 'events')::boolean, false), coalesce((perms ->> 'spend')::boolean, false), coalesce((perms ->> 'appoint')::boolean, false),
            coalesce((perms ->> 'inventory')::boolean, false), me, now())
  on conflict (body_id, role_tier) do update set
    can_page = excluded.can_page, can_team = excluded.can_team, can_contact = excluded.can_contact,
    can_events = excluded.can_events, can_spend = excluded.can_spend, can_appoint = excluded.can_appoint,
    can_inventory = excluded.can_inventory, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into access_log (by_email, body_id, email, action, perms) values (me, b, 'role:' || p_role, 'grant', perms);
end $$;

-- Inventory's copy: column 2 = managers + top roles + roles with the Inventory box; column 3 = other members of the open year.
create or replace function app.body_full_emails(b uuid) returns table(email text)
language sql stable security definer set search_path = '' as $$
  select lower(m.email) from records.body_managers m where m.body_id = b
  union
  select lower(s.email) from records.participation p
    join records.students s on s.matric = p.matric
    left join records.body_role_access r on r.body_id = p.body_id and r.role_tier = p.role_tier
   where p.body_id = b and records.ay_open(p.ay) and s.status in ('Active', 'Absent') and s.email like '%@%'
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
         coalesce((select string_agg(distinct lower(s.email), ', ')
                   from records.participation p
                   join records.students s on s.matric = p.matric
                   where p.body_id = b.id and records.ay_open(p.ay) and s.status in ('Active', 'Absent')
                     and not exists (select 1 from app.body_full_emails(b.id) f where f.email = lower(s.email))), ''),
         'Edit Own Inventory, Edit Assigned Rooms, Edit Child CCAs',
         'Edit Own Inventory, Edit Assigned Rooms, Edit Child CCAs',
         'Edit Own Inventory'
  from records.bodies b
  on conflict (name) do update set
    category = excluded.category, col_c = excluded.col_c, parent = excluded.parent,
    emails_1 = excluded.emails_1, emails_2 = excluded.emails_2, emails_3 = excluded.emails_3;
  delete from app.bodies where name not in (select name from records.bodies);
end $$;

drop trigger if exists refresh_inventory_bodies on records.body_role_access;
create trigger refresh_inventory_bodies after insert or update or delete on records.body_role_access
  for each statement execute function app.refresh_bodies_trg();
