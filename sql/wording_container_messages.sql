-- Wording pass: error messages in the inventory's database functions say "container", not "location", "storage point" or "owning body".
-- Only the message text changes. Safe to run more than once: a message that is already new is skipped. Nothing here is applied yet.
-- Not changed on purpose: save_room_layout's '"things" must be an object.' (it names a key in the room file), and the 'not storage' text,
-- which is a stored value the app compares against.
do $$
declare d text; d2 text; r record; changed int := 0;
begin
  for r in select * from (values
    ($a$assign_items$a$, $o$That storage point no longer exists. Refresh and try again.$o$, $n$That container no longer exists. Refresh and try again.$n$),
    ($a$check_placement$a$, $o$That storage point doesn''t exist. Refresh and try again.$o$, $n$That container doesn''t exist. Refresh and try again.$n$),
    ($a$clean_item$a$, $o$Owning body is required.$o$, $n$Owner is required.$n$),
    ($a$clean_item$a$, $o$Unknown owning body.$o$, $n$Unknown owner.$n$),
    ($a$delete_location_core$a$, $o$That location no longer exists. Refresh and try again.$o$, $n$That container no longer exists. Refresh and try again.$n$),
    ($a$delete_locations$a$, $o$Pick between 1 and 40 storage points to delete.$o$, $n$Pick between 1 and 40 containers to delete.$n$),
    ($a$ensure_container$a$, $o$You can''t put things inside "$o$, $n$You can''t put items inside "$n$),
    ($a$move_out$a$, $o$This item isn''t in a storage point.$o$, $n$This item isn''t in a container.$n$),
    ($a$review_locations$a$, $o$A reviewed storage point can''t be switched to not storage here.$o$, $n$A reviewed container can''t be switched to not storage here.$n$),
    ($a$review_locations$a$, $o$A storage point no longer exists. Refresh and try again.$o$, $n$A container no longer exists. Refresh and try again.$n$),
    ($a$review_locations$a$, $o$Use Unassign to make a storage point communal.$o$, $n$Use Unassign to make a container communal.$n$),
    ($a$save_location$a$, $o$Invalid location data.$o$, $n$Invalid container data.$n$),
    ($a$save_location_core$a$, $o$A location can''t be inside itself.$o$, $n$A container can''t be inside itself.$n$),
    ($a$save_location_core$a$, $o$Another storage point here is already called "$o$, $n$Another container here is already called "$n$),
    ($a$save_location_core$a$, $o$Give the location a name.$o$, $n$Give the container a name.$n$),
    ($a$save_location_core$a$, $o$That isn''t storage, so a container can''t sit in it.$o$, $n$That can''t hold anything, so a container can''t sit in it.$n$),
    ($a$save_location_core$a$, $o$The storage this container sits in doesn''t exist.$o$, $n$The container this one sits in doesn''t exist.$n$),
    ($a$save_location_core$a$, $o$That location no longer exists. Refresh and try again.$o$, $n$That container no longer exists. Refresh and try again.$n$),
    ($a$save_location_core$a$, $o$This location holds containers or items. Move them out before changing its room.$o$, $n$This container holds containers or items. Move them out before changing its room.$n$),
    ($a$save_locations$a$, $o$Create between 1 and 40 storage points at a time.$o$, $n$Create between 1 and 40 containers at a time.$n$),
    ($a$save_locations$a$, $o$Only new storage points can be created this way.$o$, $n$Only new containers can be created this way.$n$),
    ($a$share_location$a$, $o$Only the holder of a cabinet or locker can share it. Communal spots are already open to everyone.$o$, $n$Only the owner or holder of a container can share it. Communal containers are already open to everyone.$n$),
    ($a$share_location$a$, $o$That location no longer exists. Refresh and try again.$o$, $n$That container no longer exists. Refresh and try again.$n$)
  ) as t(fn, old_msg, new_msg) loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'app' and p.proname = r.fn and p.prokind = 'f';
    if d is null then raise exception 'app.% not found', r.fn; end if;
    if position(r.new_msg in d) > 0 and position(r.old_msg in d) = 0 then continue; end if;   -- already patched
    if position(r.old_msg in d) = 0 then raise exception 'app.%: message not found: %', r.fn, r.old_msg; end if;
    d2 := replace(d, r.old_msg, r.new_msg);
    execute d2;
    changed := changed + 1;
  end loop;
  raise notice 'messages changed: %', changed;
end $$;
