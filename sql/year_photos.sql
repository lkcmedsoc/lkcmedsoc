-- A photo for each academic year's MedSoc (the honour-roll header), uploaded by ExCo or an admin on the Years tab of the records app.
--   * stored in the existing (until now unused) public bucket honour-photos, as <ay-slug>/<file>
--   * only ExCo and admins (activities.is_exco(), which includes admins) can add, replace or remove one
--   * the website reads it through records.public_years (anon can read the year and its photo, nothing else)
-- Safe to run more than once.

alter table records.academic_years add column if not exists photo_url text;

-- The link must point into the honour-photos bucket of this project.
alter table records.academic_years drop constraint if exists academic_years_photo_url_check;
alter table records.academic_years add constraint academic_years_photo_url_check
  check (photo_url is null or photo_url ~ '^https://[^/]+/storage/v1/object/public/honour-photos/[A-Za-z0-9._/-]+$');

-- Public view for the website.
create or replace view records.public_years as select ay, photo_url from records.academic_years;
grant select on records.public_years to anon, authenticated;

-- The bucket already exists; make sure of its settings.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('honour-photos', 'honour-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists honour_photos_insert on storage.objects;
drop policy if exists honour_photos_update on storage.objects;
drop policy if exists honour_photos_delete on storage.objects;
create policy honour_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'honour-photos' and activities.is_exco());
create policy honour_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'honour-photos' and activities.is_exco());
create policy honour_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'honour-photos' and activities.is_exco());
