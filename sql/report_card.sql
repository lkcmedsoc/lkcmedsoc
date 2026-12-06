-- Report card for all of ExCo, with name search (run after enrolment.sql).
-- ExCo already sees every student's positions through student_get (the People panel),
-- so the report card is opened to ExCo too and the People panel links to it.

create or replace function records.admin_report_card(m text)
returns table(full_name text, ay text, level text, body text, title text, points integer)
language plpgsql stable security definer set search_path to 'records', 'public' as $$
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  return query
    select s.full_name, p.ay, p.governance_level, b.name, p.final_title, p.points
    from students s
    left join participation p on p.matric = s.matric
    left join bodies b on b.id = p.body_id
    where s.matric = upper(trim(m))
    order by p.ay desc, p.points desc;
end $$;

-- Find a student by name, preferred name or matric, alumni and absent students included.
create or replace function records.report_card_search(q text)
returns table(matric text, full_name text, preferred_name text, status text, grad_year int)
language plpgsql stable security definer set search_path to 'records', 'public' as $$
declare k text := replace(replace(trim(coalesce(q, '')), '%', ''), '_', '');
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  if length(k) < 2 then return; end if;
  return query
    select s.matric, s.full_name, s.preferred_name, s.status, s.grad_year
    from students s
    where s.full_name ilike '%' || k || '%' or coalesce(s.preferred_name, '') ilike '%' || k || '%' or s.matric ilike k || '%'
    order by s.full_name
    limit 30;
end $$;
revoke all on function records.report_card_search(text) from public, anon;
grant execute on function records.report_card_search(text) to authenticated;
