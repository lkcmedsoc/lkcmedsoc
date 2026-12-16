-- Rolls back pass3_stage1_containers.sql: puts the old object names, the 'place' kind value and every function body back.
-- The function bodies come from live_app_functions_2026-12-16.sql, so run that file straight after this one (it restores them as they were).
-- Use only if stage 1 was applied and something is wrong; it does not undo changes made after the snapshot.
do $rb$
begin
  alter table app.things disable trigger things_touch;
  alter table app.things drop constraint things_kind_check;
  update app.things set kind = 'place' where kind = 'container';
  alter table app.things add constraint things_kind_check check (kind = any (array['item'::text, 'place'::text]));
  alter table app.things enable trigger things_touch;
  alter view app.containers rename to locations;
  alter view app.items rename column container_code to loc_code;
  alter trigger containers_view_write on app.locations rename to locations_view_write;
  alter function app.containers_for_client(text) rename to locations_for_client;
  alter function app.containers_view_write() rename to locations_view_write;
  alter function app.save_container_core(text,jsonb,text,jsonb) rename to save_location_core;
  alter function app.save_container(text,jsonb,text) rename to save_location;
  alter function app.save_containers(text,jsonb,text) rename to save_locations;
  alter function app.delete_container_core(text,text,boolean) rename to delete_location_core;
  alter function app.delete_container(text,text,text) rename to delete_location;
  alter function app.delete_containers(text,jsonb,text) rename to delete_locations;
  alter function app.share_container(text,text,jsonb,text) rename to share_location;
  alter function app.review_containers(text,jsonb,text) rename to review_locations;
  alter function app.container_label(text) rename to loc_label;
  alter function app.container_obj(app.locations) rename to loc_obj;
  alter function app.new_container_code() rename to new_loc_code;
  alter function app.convert_item_to_container(text,text,jsonb,jsonb,text) rename to convert_item_to_place;
  alter function app.flip_item_to_container(bigint,text) rename to flip_item_to_place;
  create or replace view app.locations as
   select code, id as ord, name, room, inside,
          case when holds then owner else 'Not storage'::text end as assigned,
          contact, shared, notes, icon, qty, counted, added, photo, updated_at, holds, owner, fixture, in_room
     from app.things t where kind = 'place'::text;
end $rb$;
-- then run sql/live_app_functions_2026-12-16.sql
