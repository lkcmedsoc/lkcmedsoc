-- One password for all of a person's sign-in emails. Called by the person's own session right after they set or change a password:
-- it copies that login's password (as the stored hash, never readable) to their other linked logins: the student's NTU email
-- and any confirmed alternate emails. Nothing else is touched. Run once.
create or replace function records.sync_password() returns integer
language plpgsql security definer set search_path = records, auth, public as $$
declare me uuid := auth.uid(); m text := my_matric(); n integer;
begin
  if me is null or m is null then raise exception 'Your email is not linked to a student record.'; end if;
  update auth.users u set encrypted_password = (select encrypted_password from auth.users where id = me), updated_at = now()
   where u.id <> me and u.deleted_at is null and lower(u.email) in (
     select lower(email) from students where matric = m and email like '%@%'
     union select email from student_emails where matric = m and confirmed_at is not null);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function records.sync_password() from public, anon;
grant execute on function records.sync_password() to authenticated;
