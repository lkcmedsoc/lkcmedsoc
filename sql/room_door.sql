-- Which wall a room's door is on, so the wall views can be named from the doorway:
--   Front = the wall you face as you walk in, Back = the door wall, Left / Right as you see them from the doorway.
-- door is N, E, S or W (the sides of the top-down map), or '' when not set (the wall views then stay North / East / South / West).
-- Safe to run more than once.

alter table app.rooms add column if not exists door text not null default '';
alter table app.rooms drop constraint if exists rooms_door_check;
alter table app.rooms add constraint rooms_door_check check (door in ('', 'N', 'E', 'S', 'W'));

create or replace function app.save_room_door(p_email text, p_room text, p_door text, p_rid text) returns jsonb language plpgsql as $f$
declare v_room text := app.s(p_room); v_door text := upper(app.s(p_door)); r app.rooms;
begin
  perform app.require_login(p_email);
  if app.seen_request(p_email, p_rid) then return app.duplicate_result(p_email); end if;
  select * into r from app.rooms rr where rr.name = v_room;
  if not found then perform app.fail('Unknown room.'); end if;
  if not app.governs_room(p_email, v_room) then perform app.fail('Only the body in charge of the room can set where its door is.'); end if;
  if v_door not in ('', 'N', 'E', 'S', 'W') then perform app.fail('Pick the wall the door is on.'); end if;
  update app.rooms set door = v_door where name = v_room;
  perform app.audit(p_email, 'ROOM_DOOR', r.ord, jsonb_build_object('name', v_room, 'door', coalesce(r.door, '')), jsonb_build_object('name', v_room, 'door', v_door));
  perform app.mark_request(p_email, p_rid);
  return app.get_data(p_email);
end $f$;

-- the client gets each room's door wall
do $do$
declare d text; old_s text := $q$'bodies', to_jsonb(app.governors(r.bodies))) order by r.ord, r.name)$q$;
begin
  d := pg_get_functiondef('app.get_data(text)'::regprocedure);
  if position('''door'', coalesce(r.door' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'get_data changed; patch not applied'; end if;
  d := replace(d, old_s, $q$'door', coalesce(r.door, ''), 'bodies', to_jsonb(app.governors(r.bodies))) order by r.ord, r.name)$q$);
  execute d;
end $do$;

-- and can save it
do $do$
declare d text; old_s text := $q$    when 'SAVE_ROOM_SIZE'         then app.save_room_size(email, pl->>'room', pl->>'width', pl->>'depth', rid)$q$;
begin
  d := pg_get_functiondef('app.api(text,text,jsonb)'::regprocedure);
  if position('SAVE_ROOM_DOOR' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'api changed; patch not applied'; end if;
  d := replace(d, old_s, old_s || E'\n    when ''SAVE_ROOM_DOOR''         then app.save_room_door(email, pl->>''room'', pl->>''door'', rid)');
  execute d;
end $do$;
