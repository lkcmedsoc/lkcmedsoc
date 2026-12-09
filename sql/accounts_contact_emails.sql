-- People tab: list every body's contact email (role mailboxes like sms-president@e.ntu.edu.sg, and group Gmails) as its own row,
-- tied to the body or bodies it belongs to. Before this, only addresses that were also a student, admin or old access-list entry showed.
-- Changes accounts_list() only (read-only, ExCo only); it now also returns 'bodies' (names) and a 'contact' role. Safe to run more than once.
create or replace function records.accounts_list() returns jsonb
language plpgsql stable security definer set search_path to 'records', 'public' as $function$
declare r jsonb;
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  with ppl as (
    select lower(trim(email)) e, 'student' src, full_name, preferred_name, matric, house, grad_year, status, kind, until, absent_from, null::text body
      from students where coalesce(email, '') <> ''
    union all select lower(trim(email)), 'admin', null, null, null, null, null::int, null, null, null::date, null, null from admins
    union all select lower(trim(email)), 'manager', null, null, null, null, null::int, null, null, null::date, null, null from body_managers
    union all select entry, 'list', null, null, null, null, null::int, null, null, null::date, null, null from signin_allowlist where entry like '%@%' and entry not like '@%'
    union all select lower(trim(x)), 'contact', null, null, null, null, null::int, null, null, null::date, null, b.name
      from bodies b, unnest(string_to_array(coalesce(b.contact_email, ''), ',')) x where trim(x) <> ''
  ), one as (
    select e, max(full_name) full_name, max(preferred_name) preferred_name, max(matric) matric, max(house) house, max(grad_year) grad_year,
           max(status) status, max(kind) kind, max(until) until, max(absent_from) absent_from,
           array_remove(array_agg(distinct case when src <> 'student' then src end), null) roles,
           array_remove(array_agg(distinct body order by body), null) bodies
    from ppl group by e
  ), joined as (
    select coalesce(o.e, lower(u.email)) e, o.full_name, o.preferred_name, o.matric, o.house, o.grad_year, o.status, o.kind, o.until, o.absent_from, o.roles, o.bodies,
           (o.e is not null) listed, u.id uid, u.email_confirmed_at, u.last_sign_in_at, u.created_at
    from one o full join (select * from auth.users where deleted_at is null) u on lower(u.email) = o.e
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'email', e,
      'name', coalesce(preferred_name, full_name), 'full_name', full_name, 'preferred_name', preferred_name,
      'bodies', coalesce(to_jsonb(bodies), '[]'::jsonb),
      'matric', matric, 'house', house, 'grad_year', grad_year, 'status', status, 'kind', kind, 'until', until, 'absent_from', absent_from,
      'roles', coalesce(roles, '{}'),
      'approved', listed or email_allowed(e),
      'user_id', uid, 'signed_up', uid is not null, 'confirmed', email_confirmed_at is not null,
      'last_sign_in', last_sign_in_at, 'signed_up_at', created_at,
      'alumni', status = 'Graduated',
      'alumni_due', status = 'Active' and (
          (coalesce(kind, 'Regular') <> 'Exchange' and grad_year is not null and grad_year <= coalesce(open_base_year(), 0))
          or (kind = 'Exchange' and until is not null and until < current_date))
    ) order by (uid is null), coalesce(preferred_name, full_name, bodies[1], e)), '[]'::jsonb) into r
  from joined;
  return r;
end $function$;
