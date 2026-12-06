-- ExCo powers come from the ExCo team roster (run after body_access.sql).
-- Who counts as ExCo: admins, plus everyone on the ExCo team in the newest open year that has an ExCo team entered.
-- So at handover, entering the incoming ExCo in the new year passes the powers on, and the outgoing ExCo lose them then.
-- Until the new year's ExCo team is entered, the previous one keeps them.
-- The separate ExCo access list (body_managers rows on the ExCo body) is no longer used and is emptied here.
-- Accepted trade-off: anyone who is ExCo can add people to the ExCo team, and so make them ExCo.

create or replace function records.exco_year() returns text
language sql stable security definer set search_path = records, public as $$
  select p.ay from participation p join bodies b on b.id = p.body_id
  where lower(b.level) = 'exco' and ay_open(p.ay)
  order by ay_end(p.ay) desc limit 1
$$;

create or replace function activities.is_exco() returns boolean
language sql stable security definer set search_path = activities, public as $$
  select records.is_admin() or exists (
    select 1 from records.participation p join records.bodies b on b.id = p.body_id
    where lower(b.level) = 'exco' and b.status = 'Active'
      and p.ay = records.exco_year() and p.matric = records.my_matric())
$$;

-- empty the old list, logged
insert into records.access_log (by_email, body_id, email, action)
  select 'ExCo now from the roster', m.body_id, m.email, 'remove'
  from records.body_managers m join records.bodies b on b.id = m.body_id where lower(b.level) = 'exco';
delete from records.body_managers m using records.bodies b where b.id = m.body_id and lower(b.level) = 'exco';

revoke execute on function records.exco_year() from public, anon;
grant execute on function records.exco_year() to authenticated;

-- ExCo keep every box on the ExCo body itself (team, page, contact, events, spending), as the old list gave them.
create or replace function records.can_do(b uuid, cap text) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_admin() or is_leader_of(b) or has_cap(b, cap)
      or (activities.is_exco() and exists (select 1 from bodies x where x.id = b and lower(x.level) = 'exco'))
      or exists (select 1 from bodies c join bodies p on p.name = c.parent_committee
                 where c.id = b and (is_leader_of(p.id) or has_cap(p.id, cap)))
$$;

create or replace function records.can_edit_body(b uuid) returns boolean
language sql stable security definer set search_path = records, public as $$
  select is_admin() or is_leader_of(b) or has_any(b)
      or (activities.is_exco() and exists (select 1 from bodies x where x.id = b and lower(x.level) = 'exco'))
      or exists (select 1 from bodies c join bodies p on p.name = c.parent_committee
                 where c.id = b and (is_leader_of(p.id) or has_any(p.id)))
$$;
