-- TEMPORARY: a "bringing / not bringing" flag on every item (not fixtures). Applied to the live database.
-- To remove later: drop function app.set_bringing, remove the SET_BRINGING line from app.api, drop the 'bringing'
-- key from app.items_for_client, recreate app.items without t.bringing, then alter table app.things drop column bringing.
alter table app.things add column if not exists bringing boolean not null default false;
create or replace view app.items as
 select id, owner as body, name, added, qty, room, legacy_location as location, notes as remarks, photo as photo_url, description,
        inside as loc_code, updated_at, code, in_room, bringing
 from app.things t where not fixture;
-- app.items_for_client gets  'bringing', i.bringing  after 'inRoom'.
-- app.set_bringing(email, items jsonb, value boolean, requestId): checks each item (verified_item + can_edit_item), sets the
-- flag, replies with a slim {slim:true, items:[...], gone:[]}. app.api dispatches action SET_BRINGING to it.
