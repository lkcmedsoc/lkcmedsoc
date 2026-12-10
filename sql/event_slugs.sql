-- Short, readable event addresses: /events/christmas-2026 as well as /events/<uuid>. Applied live 2026-12-10.
-- * activities.slug (unique, lower-case-dashes, <= 60, never uuid-shaped, never research-symposium*).
-- * make_slug(title, date, self): title + year (unless the title has one), -2/-3 on a clash. Not callable by the public.
-- * Trigger slug_before: an event gets its slug when first Approved/Completed; after that it is fixed, so shared links never break.
-- * event_key_id(text): uuid or slug -> uuid (public).
-- * public_event() now returns 'slug' (patched in place from the live definition: 'id', a.id, 'slug', a.slug).
-- * set_event_page() accepts "slug" (validated; a taken or reserved address is refused with a plain message).
alter table activities.activities add column if not exists slug text;
create unique index if not exists activities_slug_key on activities.activities (slug) where slug is not null;
alter table activities.activities add constraint activities_slug_shape check (slug is null or (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60 and slug !~ '^[0-9a-f]{8}-[0-9a-f]{4}-' and slug not like 'research-symposium%'));
-- (functions make_slug, slug_before, event_key_id and the patches to public_event / set_event_page are as applied live;
--  re-read them with pg_get_functiondef before changing.)
update activities.activities set slug = activities.make_slug(title, start_date, id) where slug is null and status in ('Approved','Completed');

-- Featured carousel (2026-12-10): activities.featured (ExCo only, via set_event_page); public_event() returns 'featured' and
-- 'large' (activity_list.track = 'SAO_LARGE'). Both patched in place from the live definitions.
alter table activities.activities add column if not exists featured boolean not null default false;

-- takes_rsvp (2026-12-10): "this event takes RSVPs" (set in the editor; implied by RSVP being open). Lets listings say "RSVP closed"
-- only for events that use sign-ups. public_event() returns 'takes_rsvp' = takes_rsvp or rsvp_open; set_event_page() accepts it.
alter table activities.activities add column if not exists takes_rsvp boolean not null default false;
