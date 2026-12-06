-- Per-year enrolment: who was on each academic year's student list, and in which year of study.
--
-- Until now each student had one row with a class year and a status that people (and the yearly update) typed in, and the
-- reasons ended up in free-text notes. Now the school's student lists are kept year by year, and class year and status are
-- worked out from them:
--   on the newest year's list                      -> Active, class year from their year of study
--   last seen in Year 5                            -> Graduated, class of the year they were last listed
--   last seen in Years 1 to 4                      -> Absent, with absent_from = the first year they were missing
--   missing for a while, then listed again          -> those years show as leave in the timeline (LOA is no longer a status)
-- Students who are on no list (exchange students, retainees, alumni from before the lists) are left as they are.
--
-- enrolment_lists says which years of study each year's lists cover: an absence only counts when the list for the year
-- of study a student would have been in exists (AY22/23 has no Year 2 list, for example).
-- The list contents themselves are personal data and are loaded straight into the database, never into this repo.

create table if not exists records.enrolment_lists (
  ay      text primary key,
  levels  smallint[] not null,          -- years of study whose lists we have, e.g. {1,3,4,5}
  source  text                          -- where the lists came from, in words
);

create table if not exists records.enrolment (
  ay      text not null references records.enrolment_lists(ay) on delete cascade,
  matric  text not null references records.students(matric) on update cascade on delete cascade,
  level   smallint check (level between 1 and 5),   -- null: on the list, but the list does not say which year
  primary key (ay, matric)
);
create index if not exists enrolment_matric on records.enrolment (matric);

-- Which lists exist for each year (the names in them are loaded separately, never stored in this repo).
insert into records.enrolment_lists (ay, levels, source) values
 ('AY13/14','{1}','Pioneer batch email list (one intake)'),
 ('AY14/15','{1,2}','October 2014 mailing list (no years of study)'),
 ('AY15/16','{1,2,3}','AY15/16 newsletter list (Year 1 block; Years 2 and 3 mixed)'),
 ('AY16/17','{1,2,3,4}','August 2016 mailing list (no years of study)'),
 ('AY17/18','{1,2,3,4,5}','AY17 Student List (M1 to M5)'),
 ('AY18/19','{1,2,3,4,5}','Student List Contacts M1 to M5 (to CITS)'),
 ('AY19/20','{1,2,3,4,5}','Student List AY1920 (M1 to M5)'),
 ('AY20/21','{1,2,3,4,5}','Year 1 to 5 Emails (M1 to M5)'),
 ('AY21/22','{1,2,3,4,5}','AY2021-22 Mailing List for MedSoc'),
 ('AY22/23','{1,3,4,5}','All-student email list (Years 3 to 5) and Year 1 Email List; no Year 2 list'),
 ('AY23/24','{1,2,3,4,5}','For MedSoc AY2023-24 Student List and Year 1 NTU emails'),
 ('AY24/25','{1,2,3,4,5}','AY2024-25 Student Mailing List and M1 Class List'),
 ('AY25/26','{1,2,3,4,5}','Nominal roll, August 2025'),
 ('AY26/27','{1,2,3,4,5}','LKCMedSoc Year 1 to Year 5')
on conflict (ay) do nothing;

alter table records.enrolment_lists enable row level security;
alter table records.enrolment enable row level security;
drop policy if exists enrolment_lists_read on records.enrolment_lists;
create policy enrolment_lists_read on records.enrolment_lists for select to authenticated using (records.is_admin() or activities.is_exco());
drop policy if exists enrolment_read on records.enrolment;
create policy enrolment_read on records.enrolment for select to authenticated using (records.is_admin() or activities.is_exco());

alter table records.students add column if not exists absent_from text;

-- 'AY19/20' -> 2020, and back.
create or replace function records.ay_end(p text) returns int language sql immutable as $$ select 2000 + right(p, 2)::int $$;
create or replace function records.ay_label(p_end int) returns text language sql immutable as $$
  select 'AY' || lpad(((p_end - 1) % 100)::text, 2, '0') || '/' || lpad((p_end % 100)::text, 2, '0') $$;

-- One student's timeline and what follows from it. Null when the student is on no list.
-- years: [{ay, level, guessed, state}] from their first list to their last, state one of
--   listed, repeat (same year of study as the year before), away (missing, then back), unknown (that year's list for them is missing)
create or replace function records.student_years(p_matric text) returns jsonb
language plpgsql stable security definer set search_path = records, public as $$
declare
  lists record; r record;
  ays text[]; lv int[]; given boolean[]; on_list boolean[];
  cov smallint[][];
  n int; i int; j int; first_i int; last_i int; changed boolean; guard int := 0;
  cur text; st text; grad int; absent text; absent_note text; years jsonb := '[]'::jsonb; state text; prev_lv int;
  need_lo int; need_hi int; ok boolean;
begin
  select array_agg(ay order by ay) into ays from enrolment_lists;
  n := coalesce(array_length(ays, 1), 0);
  if n = 0 or not exists (select 1 from enrolment where matric = p_matric) then return null; end if;
  cur := ays[n];
  lv := array_fill(null::int, array[n]); given := array_fill(false, array[n]); on_list := array_fill(false, array[n]);
  for r in select e.ay, e.level from enrolment e where e.matric = p_matric loop
    i := array_position(ays, r.ay);
    on_list[i] := true; lv[i] := r.level; given[i] := r.level is not null;
  end loop;
  first_i := (select min(k) from generate_subscripts(on_list, 1) k where on_list[k]);
  last_i  := (select max(k) from generate_subscripts(on_list, 1) k where on_list[k]);

  -- Lists without years of study: count on from the year before, or back from the year after.
  loop
    changed := false; guard := guard + 1;
    for i in first_i .. last_i loop
      if on_list[i] and lv[i] is null then
        if i > first_i and on_list[i - 1] and lv[i - 1] is not null then lv[i] := least(lv[i - 1] + 1, 5); changed := true;
        elsif i < last_i and on_list[i + 1] and lv[i + 1] is not null then lv[i] := greatest(lv[i + 1] - 1, 1); changed := true;
        end if;
      end if;
    end loop;
    -- Still unknown at the start (a gap before the first levelled list): their first listing was Year 1.
    if not changed and lv[first_i] is null then lv[first_i] := 1; changed := true; end if;
    exit when not changed or guard > 20;
  end loop;

  prev_lv := null;
  for i in first_i .. last_i loop
    if on_list[i] then
      state := case when i > first_i and on_list[i - 1] and prev_lv is not null and lv[i] is not null and lv[i] <= prev_lv then 'repeat' else 'listed' end;
      prev_lv := lv[i];
    else
      -- Missing: it only counts if the lists for the years they could be in (same year, or one up) exist.
      select levels into lists from enrolment_lists where ay = ays[i];
      ok := prev_lv is null or (prev_lv = any(lists.levels) and least(prev_lv + 1, 5) = any(lists.levels));
      state := case when ok then 'away' else 'unknown' end;
    end if;
    years := years || jsonb_build_object('ay', ays[i], 'level', case when on_list[i] then lv[i] end,
                                         'guessed', on_list[i] and not given[i], 'state', state);
  end loop;

  if last_i = n then
    st := 'Active';
    grad := case when lv[n] is not null then ay_end(cur) + 5 - lv[n] end;
  elsif lv[last_i] = 5 then
    st := 'Graduated'; grad := ay_end(ays[last_i]);
  else
    st := 'Absent';
    grad := case when lv[last_i] is not null then ay_end(ays[last_i]) + 5 - lv[last_i] end;
    -- absent_from: the first later year whose lists cover every year of study they could then be in.
    for j in last_i + 1 .. n loop
      select levels into lists from enrolment_lists where ay = ays[j];
      need_lo := coalesce(lv[last_i], 1); need_hi := least(coalesce(lv[last_i], 1) + (j - last_i), 5);
      if (select bool_and(k = any(lists.levels)) from generate_series(need_lo, need_hi) k) then absent := ays[j]; exit; end if;
    end loop;
    if absent is distinct from ays[last_i + 1] then
      absent_note := 'Not on the ' || ays[last_i + 1] || ' lists we have, but they lack the year this student would have been in';
    end if;
  end if;

  return jsonb_build_object('years', years, 'status', st, 'grad_year', grad, 'absent_from', absent,
                            'last_listed', ays[last_i], 'absent_note', absent_note);
end $$;

-- Bring every student's class year, status and absent_from in line with the lists. Returns what changed.
-- Leaves alone: students on no list, exchange students and retainees.
create or replace function records.recompute_students(p_apply boolean default true)
returns table (matric text, field text, was text, now_is text)
language plpgsql security definer set search_path = records, public as $$
declare s record; y jsonb; new_status text; new_grad int; new_absent text;
begin
  for s in select st.* from students st
           where coalesce(st.kind, 'Regular') = 'Regular' and exists (select 1 from enrolment e where e.matric = st.matric) loop
    y := student_years(s.matric);
    continue when y is null;
    new_status := y ->> 'status';
    new_grad := coalesce((y ->> 'grad_year')::int, s.grad_year);
    new_absent := case when new_status = 'Absent' then y ->> 'absent_from' end;
    if new_status is distinct from s.status then matric := s.matric; field := 'status'; was := s.status; now_is := new_status; return next; end if;
    if new_grad is distinct from s.grad_year then matric := s.matric; field := 'grad_year'; was := s.grad_year::text; now_is := new_grad::text; return next; end if;
    if new_absent is distinct from s.absent_from then matric := s.matric; field := 'absent_from'; was := s.absent_from; now_is := new_absent; return next; end if;
    if p_apply and (new_status is distinct from s.status or new_grad is distinct from s.grad_year or new_absent is distinct from s.absent_from) then
      update students set status = new_status, grad_year = new_grad, absent_from = new_absent, updated_at = now() where students.matric = s.matric;
    end if;
  end loop;
end $$;

revoke execute on function records.student_years(text) from public, anon, authenticated;
revoke execute on function records.recompute_students(boolean) from public, anon, authenticated;

-- ---------- Statuses: Active, Absent, Graduated. No LOA or Dropped Out: anyone missing is Absent until they reappear,
-- and the missing years then show as LOA in their timeline. ----------
-- These replace the versions in accounts_admin.sql, signin_group_accounts.sql and inventory_from_records.sql: run this file after them.

alter table records.students drop constraint if exists students_status_check;
update records.students set status = 'Absent' where status in ('LOA', 'Dropped Out');
alter table records.students add constraint students_status_check check (status in ('Active', 'Absent', 'Graduated'));

-- Absent students may still sign in, as students on leave could before.
create or replace function records.email_allowed(e text)
returns boolean language sql stable security definer set search_path to 'records', 'public' as $function$
  select exists (select 1 from students  where lower(email) = lower(trim(e)) and status in ('Active', 'Absent', 'Graduated'))
      or exists (select 1 from signin_allowlist a
                 where a.entry = lower(trim(e)) or a.entry = '@' || split_part(lower(trim(e)), '@', 2))
      or exists (select 1 from admins     where lower(email) = lower(trim(e)))
      or exists (select 1 from body_managers where lower(email) = lower(trim(e)))
      or exists (select 1 from bodies b, unnest(string_to_array(coalesce(b.contact_email, ''), ',')) x
                 where trim(x) <> '' and lower(trim(x)) = lower(trim(e)))
$function$;

-- Adding someone to a roster: only people on that year's student list (i.e. in school that year).
-- Absent, dropped-out or not-yet-joined students are never on the list, so they are not found.
-- Alumni (Graduated) are found only for years they were in school. p_ay null: old behaviour (current students).
drop function if exists records.search_students(text);
create or replace function records.search_students(q text, p_ay text default null)
returns table(matric text, full_name text, preferred_name text, house text, status text)
language plpgsql stable security definer set search_path to 'records', 'public' as $function$
declare k text := replace(replace(trim(coalesce(q, '')), '%', ''), '_', '');
begin
  if not (is_admin() or exists (select 1 from bodies b where can_edit_body(b.id))) then
    raise exception 'Not allowed';
  end if;
  if length(k) < 2 then return; end if;
  return query
    select s.matric, s.full_name, s.preferred_name, s.house, s.status
    from students s
    where (s.full_name ilike '%' || k || '%'
           or coalesce(s.preferred_name, '') ilike '%' || k || '%'
           or s.matric ilike k || '%')
      and (
        (p_ay is null and s.status in ('Active', 'Absent'))
        or (p_ay is not null and exists (select 1 from enrolment e where e.ay = p_ay and e.matric = s.matric))
      )
    order by s.full_name
    limit 12;
end $function$;

-- Inventory body list: members' emails come from current students (Active or Absent), as before with LOA.
do $$ begin
  execute replace(pg_get_functiondef('app.refresh_bodies()'::regprocedure), $q$s.status in ('Active', 'LOA')$q$, $q$s.status in ('Active', 'Absent')$q$);
end $$;

-- Editing a student. Status and class year of anyone on the lists are worked out again at the next yearly update.
-- Notes are only ever what people write.
create or replace function records.student_update(p_matric text, p jsonb)
returns void language plpgsql security definer set search_path to 'records', 'public' as $function$
declare s students; ne text; before_v jsonb;
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  select * into s from students where matric = p_matric;
  if not found then raise exception 'No such student'; end if;
  if p ? 'status' and (p ->> 'status') not in ('Active', 'Absent', 'Graduated') then raise exception 'Unknown status'; end if;
  if p ? 'kind' and (p ->> 'kind') not in ('Regular', 'Retainee', 'Exchange') then raise exception 'Unknown type'; end if;
  if p ? 'grad_year' and nullif(p ->> 'grad_year', '') is not null and (p ->> 'grad_year')::int not between 2000 and 2100 then raise exception 'Graduation year looks wrong'; end if;
  if p ? 'email' then
    ne := lower(trim(coalesce(p ->> 'email', '')));
    if ne is distinct from lower(coalesce(s.email, '')) then
      if ne !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That does not look like an email address'; end if;
      if exists (select 1 from auth.users where lower(email) = lower(coalesce(s.email, '')) and deleted_at is null) then
        raise exception 'This person has an account. Use Change email on the account so their sign-in moves too.';
      end if;
      if exists (select 1 from students where lower(email) = ne and matric <> p_matric) then raise exception 'Another student already has that email'; end if;
    end if;
  end if;
  before_v := coalesce((select jsonb_object_agg(k, to_jsonb(s) -> k) from jsonb_object_keys(p) k), '{}'::jsonb);
  update students set
      preferred_name = case when p ? 'preferred_name' then nullif(trim(p ->> 'preferred_name'), '') else preferred_name end,
      house          = case when p ? 'house' then nullif(trim(p ->> 'house'), '') else house end,
      grad_year      = case when p ? 'grad_year' then nullif(p ->> 'grad_year', '')::int else grad_year end,
      status         = case when p ? 'status' then p ->> 'status' else status end,
      absent_from    = case when p ? 'status' and (p ->> 'status') <> 'Absent' then null else absent_from end,
      kind           = case when p ? 'kind' then p ->> 'kind' else kind end,
      until          = case when p ? 'until' then nullif(p ->> 'until', '')::date else until end,
      notes          = case when p ? 'notes' then nullif(trim(p ->> 'notes'), '') else notes end,
      email          = case when p ? 'email' then ne else email end,
      updated_at     = now()
    where matric = p_matric;
  insert into student_changes (by_email, matric, change) values (me_email(), p_matric, jsonb_build_object('before', before_v, 'after', p));
end $function$;

-- Accounts list: as before, plus absent_from.
create or replace function records.accounts_list() returns jsonb
language plpgsql stable security definer set search_path = records, public as $$
declare r jsonb;
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  with ppl as (
    select lower(trim(email)) e, 'student' src, full_name, preferred_name, matric, house, grad_year, status, kind, until, absent_from
      from students where coalesce(email, '') <> ''
    union all select lower(trim(email)), 'admin', null, null, null, null, null::int, null, null, null::date, null from admins
    union all select lower(trim(email)), 'manager', null, null, null, null, null::int, null, null, null::date, null from body_managers
    union all select entry, 'list', null, null, null, null, null::int, null, null, null::date, null from signin_allowlist where entry like '%@%' and entry not like '@%'
  ), one as (
    select e, max(full_name) full_name, max(preferred_name) preferred_name, max(matric) matric, max(house) house, max(grad_year) grad_year,
           max(status) status, max(kind) kind, max(until) until, max(absent_from) absent_from,
           array_remove(array_agg(distinct case when src <> 'student' then src end), null) roles
    from ppl group by e
  ), joined as (
    select coalesce(o.e, lower(u.email)) e, o.full_name, o.preferred_name, o.matric, o.house, o.grad_year, o.status, o.kind, o.until, o.absent_from, o.roles,
           (o.e is not null) listed, u.id uid, u.email_confirmed_at, u.last_sign_in_at, u.created_at
    from one o full join (select * from auth.users where deleted_at is null) u on lower(u.email) = o.e
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'email', e,
      'name', coalesce(preferred_name, full_name),
      'matric', matric, 'house', house, 'grad_year', grad_year, 'status', status, 'kind', kind, 'until', until, 'absent_from', absent_from,
      'roles', coalesce(roles, '{}'),
      'approved', listed or email_allowed(e),
      'user_id', uid, 'signed_up', uid is not null, 'confirmed', email_confirmed_at is not null,
      'last_sign_in', last_sign_in_at, 'signed_up_at', created_at,
      'alumni', status = 'Graduated',
      'alumni_due', status = 'Active' and (
          (coalesce(kind, 'Regular') <> 'Exchange' and grad_year is not null and grad_year <= coalesce(open_base_year(), 0))
          or (kind = 'Exchange' and until is not null and until < current_date))
    ) order by (uid is null), coalesce(preferred_name, full_name, e)), '[]'::jsonb) into r
  from joined;
  return r;
end $$;

-- One student: the record, their year-by-year timeline, positions held, and the latest changes made here.
create or replace function records.student_get(p_matric text) returns jsonb
language plpgsql stable security definer set search_path = records, public as $$
declare s students;
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  select * into s from students where matric = p_matric;
  if not found then raise exception 'No such student'; end if;
  return jsonb_build_object(
    'student', to_jsonb(s) - 'photo_url' - 'show_photo',
    'years', student_years(p_matric),
    'positions', coalesce((select jsonb_agg(jsonb_build_object('ay', ay, 'body', body, 'title', final_title, 'points', points) order by ay desc, body)
                           from roster_view where matric = p_matric), '[]'::jsonb),
    'changes', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'by', by_email, 'change', change) order by at desc)
                         from (select * from student_changes where matric = p_matric order by at desc limit 8) c), '[]'::jsonb));
end $$;

-- Mark as Graduated: unchanged, except that it no longer writes into notes.
create or replace function records.accounts_mark_alumni() returns integer
language plpgsql security definer set search_path = records, public as $$
declare n integer;
begin
  if not activities.is_exco() then raise exception 'ExCo only'; end if;
  update students set status = 'Graduated', updated_at = now()
   where status = 'Active' and (
         (kind <> 'Exchange' and grad_year is not null and grad_year <= coalesce(open_base_year(), 0))
      or (kind = 'Exchange' and until is not null and until < current_date));
  get diagnostics n = row_count;
  return n;
end $$;

-- The yearly update: save the year's lists (M1 to M5), add new students, fill in house and email, then work out everyone's
-- status and class year from all the lists. Can be run again for the same year: that year's lists are replaced.
-- Each status change is logged in student_changes (by "yearly update"); notes are never touched.
create or replace function records.annual_sync(rows jsonb, base_year integer) returns jsonb
language plpgsql security definer set search_path = records, public as $$
declare
  the_ay text := ay_label(base_year + 1);
  n_listed int := 0; n_added int := 0; cohorts int;
  ch record; n_active int := 0; n_grad int := 0; n_absent int := 0;
begin
  if not is_admin() then raise exception 'Admins only'; end if;

  create temp table _official on commit drop as
    select upper(trim(x ->> 'matric'))                       as matric,
           nullif(trim(x ->> 'full_name'), '')               as full_name,
           nullif(trim(x ->> 'preferred_name'), '')          as preferred_name,
           nullif(trim(x ->> 'gender'), '')                  as gender,
           nullif(trim(x ->> 'house'), '')                   as house,
           nullif(lower(trim(x ->> 'email')), '')            as email,
           case upper(trim(x ->> 'cohort')) when 'M1' then 1 when 'M2' then 2 when 'M3' then 3 when 'M4' then 4 when 'M5' then 5 end as level
    from jsonb_array_elements(rows) x
    where coalesce(trim(x ->> 'matric'), '') <> '';

  select count(distinct level) into cohorts from _official where level is not null;
  if cohorts < 5 then
    raise exception 'All five cohorts (M1 to M5) are needed. Found % of 5. Nothing was changed.', cohorts;
  end if;

  insert into students_backup (taken_at, matric, full_name, preferred_name, gender, house, email, grad_year, status, notes, updated_at, photo_url, show_photo, kind, until)
    select now(), s.matric, s.full_name, s.preferred_name, s.gender, s.house, s.email, s.grad_year, s.status, s.notes, s.updated_at, s.photo_url, s.show_photo, s.kind, s.until
    from students s;

  insert into students (matric, full_name, preferred_name, gender, house, email, grad_year, status)
    select distinct on (o.matric) o.matric, coalesce(o.full_name, o.matric), o.preferred_name, o.gender, o.house, o.email, base_year + 6 - o.level, 'Active'
    from _official o
    where not exists (select 1 from students s where s.matric = o.matric);
  get diagnostics n_added = row_count;

  update students s set house = coalesce(o.house, s.house), email = coalesce(o.email, s.email), updated_at = now()
    from _official o where s.matric = o.matric;

  insert into enrolment_lists (ay, levels, source) values (the_ay, '{1,2,3,4,5}', 'Yearly update in Records')
    on conflict (ay) do update set levels = excluded.levels, source = excluded.source;
  delete from enrolment where ay = the_ay;
  insert into enrolment (ay, matric, level) select distinct on (matric) the_ay, matric, level from _official order by matric, level desc;
  get diagnostics n_listed = row_count;

  for ch in select * from recompute_students(true) loop
    if ch.field = 'status' then
      insert into student_changes (by_email, matric, change)
        values ('yearly update', ch.matric, jsonb_build_object('before', jsonb_build_object('status', ch.was), 'after', jsonb_build_object('status', ch.now_is)));
      if ch.now_is = 'Active' then n_active := n_active + 1;
      elsif ch.now_is = 'Graduated' then n_grad := n_grad + 1;
      elsif ch.now_is = 'Absent' then n_absent := n_absent + 1; end if;
    end if;
  end loop;

  return jsonb_build_object('year', the_ay, 'listed', n_listed, 'added', n_added,
                            'now_active', n_active, 'now_graduated', n_grad, 'now_absent', n_absent);
end $$;

revoke execute on function records.annual_sync(jsonb, integer) from public, anon;
grant execute on function records.annual_sync(jsonb, integer) to authenticated;
