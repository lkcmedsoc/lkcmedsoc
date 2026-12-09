-- One list of admins: records.admins. Inventory's "master admin" (a hardcoded Gmail) now comes from the same table.
insert into records.admins (email) values ('lkcmedsoc@gmail.com') on conflict do nothing;

create or replace function app.is_super(p_email text) returns boolean
language sql stable security definer set search_path = app, records, public as $$
  select coalesce(p_email, '') <> '' and (
    exists (select 1 from records.admins a where app.norm_email(a.email) = app.norm_email(p_email))
    or exists (select 1 from app.user_bodies(p_email) where sup));
$$;

drop function if exists app.master_admin();
