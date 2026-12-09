-- Records: when a student is set to Absent by hand, fill students.absent_from
-- from student_years() (the first list they are missing from), unless a value
-- is given. Applied to records.student_update(text, jsonb) on 2026-12-07.
-- Run in the Supabase SQL editor (project brwdgbitxisadwbuwbdi).

do $$
declare d text;
begin
  select pg_get_functiondef('records.student_update(text,jsonb)'::regprocedure) into d;
  if (length(d) - length(replace(d, '  insert into student_changes (by_email, matric, change) values (me_email(), p_matric,', ''))) / length('  insert into student_changes (by_email, matric, change) values (me_email(), p_matric,') <> 1 then
    raise exception 'anchor not found exactly once';
  end if;
  d := replace(d, '  insert into student_changes (by_email, matric, change) values (me_email(), p_matric,',
    E'  if p ? ''status'' and (p ->> ''status'') = ''Absent'' then\n    update students set absent_from = coalesce(nullif(trim(p ->> ''absent_from''), ''''), (student_years(p_matric) ->> ''absent_from''), absent_from) where matric = p_matric;\n  end if;\n  insert into student_changes (by_email, matric, change) values (me_email(), p_matric,');
  execute d;
end $$;
