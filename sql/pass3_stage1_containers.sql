-- Pass 3, stage 1: the database's own names say "container" (TERMINOLOGY-PLAN.md). Nothing the app sends or receives changes in this stage.
--   app.locations view   -> app.containers          app.items.loc_code column -> container_code
--   things.kind 'place'  -> 'container'              15 internal functions renamed (see the list below); every function body updated to match
-- Left for stage 2 because the app and the API use them: action names (SAVE_LOCATION ...), JSON keys (locations, locCode, location, canPlace),
-- the audit-log action text (LOCATION_SAVE, LOCATION_DELETE), can_place, check_placement, and the legacy_location column.
-- One transaction: if anything below fails, nothing changes. It first checks every function is still exactly as in
-- live_app_functions_2026-12-16.sql, so it can't overwrite newer edits. Roll back with pass3_stage1_rollback.sql.
do $mig$
declare r record; d text; d2 text; n int := 0; pre_c int; pre_i int; post_c int; post_i int; bad text; fns int;
  expected jsonb := '{"app.add_item(text,jsonb,text)": "2873a1fc4199a6ed375f004d73ddb06a", "app.add_item_core(text,jsonb)": "4aea2eb11bcffb7fb8ed768551669bf3", "app.api(text,text,jsonb)": "d9fadffe13f642ee697c622178abb972", "app.api_unknown()": "f319dc9b1cb9d60f8ad2c85b9990be69", "app.assign_items(text,text,jsonb,text)": "0b6b3ccb3587b6a31dc3c9d0526871fb", "app.assign_kind(text)": "9f6bdf0d2fa33b7a1905d64f8f6458ef", "app.audit(text,text,bigint,jsonb,jsonb)": "5a914385ffa024fa13b5e529be3a40b2", "app.bulk_edit(text,jsonb,text)": "14fd81fc55ee448b41d384ca22aa764a", "app.can_add(text)": "9cd4aca1964448b5c939fe318ac7cb8d", "app.can_edit_item(text,text,text)": "ed08ec7fa16fb5bfb7eda551cfc8b2c3", "app.can_manage(text,text)": "9ece7d59990e93bd1803151f89a7f421", "app.can_manage_at(text,text,text)": "1931169867c92ccbd314c5c48e87727b", "app.can_place(text,text)": "9c6441cffe995d10f73fd3e0c815d5d3", "app.can_share(text,text)": "fe324f02047873a7a9d19330d1995af6", "app.check_placement(text,text,text,text)": "37decb0ea6bc496d9bebf718f7f8d32b", "app.clean_item(jsonb,boolean,text,text,text)": "2d0b190477d155c47d14919fd6cb9cc7", "app.clean_text(text,integer,boolean)": "8e61ac15de53119477b6cd2ea17586c3", "app.contains_email(text,text)": "7a3d8e7f31bbf016ab8073311ea38d7e", "app.convert_item_to_place(text,text,jsonb,jsonb,text)": "bb70e2d8912738e89b578c0a38471805", "app.count_items_at(text)": "816d4493d3c4f8010bcefb93ec885b30", "app.delete_item(text,text,jsonb,text)": "56ed9b8d3b01668cab386f52ae053ae6", "app.delete_location(text,text,text)": "1137ef05d3cb4cb6c7f681cc7c944ce6", "app.delete_location_core(text,text,boolean)": "06432a78bddb42ade093a3f3e34212db", "app.delete_locations(text,jsonb,text)": "2c9973663298a68ca8cc384fc2090ded", "app.descendants(text)": "73ca34b20527fe6da215f76294eb6156", "app.duplicate_result(text)": "c8ec08fc852b4ea9b2516322bc41e63d", "app.eff_code(text)": "5c65313d3c79de517d60dbbce88d006d", "app.ensure_container(text,text)": "6f3d6e0927dc204524ac9108bbeddda2", "app.export_all()": "073c5c3a197997eeb2a2153624274c51", "app.fail(text,text)": "06113716fcf1c121ab83717e81fec215", "app.flip_item_to_place(bigint,text)": "8f9eb602d3cee0f4c7637c014b0cb65a", "app.get_audit(text,jsonb)": "0f12a2803be9cfe28bca9fc8bdf7f8e9", "app.get_data(text)": "051be765d9887e920355bb12c3dc95f7", "app.governed_rooms(text)": "4dc50f8acffa1896f038d14af976e387", "app.governors(text)": "67aa14616edcd20bdb4005b73d17123f", "app.governs_room(text,text)": "93600df6ed66aa8b48bfb18311a9ae65", "app.has_kids(text)": "71e1b972dfe9613fbc0438d612145d47", "app.import_all(jsonb)": "ecd03e4a75c55d3bf3482fd7d1fa7db5", "app.is_holder(text,text)": "19ec724e3475cdf4f9d4c1a767a5ba26", "app.is_shared_with_me(text,text)": "7bc78c06c948dd31034820cf7c251ebe", "app.is_super(text)": "79834fad37a7d4b70b4067b22721c690", "app.item_obj(app.items)": "4a428655bbd297b2553710643ceda216", "app.items_for_client(text,bigint[])": "68e5f1325dad709c9ff1efe1d2d4d419", "app.items_view_write()": "9c42bdc982e6d6c985e043ecffb55f72", "app.loc_label(text)": "e01d48b0a719f3c505ad045941aa9d59", "app.loc_obj(app.locations)": "e496c387542ad3bf2057e2d018f3ec76", "app.locations_for_client(text)": "aa772b77944742d2c9746ac03a739717", "app.locations_view_write()": "d85a85467a5edfcae997f381322ba7ed", "app.mark_request(text,text)": "4e71293c3fa7076ed42599d5d3a9c0ca", "app.move_out(text,text,jsonb,text)": "2306821f00370c36742a67c0f669702b", "app.nest_depth(text)": "b3c7cc4e5cf0324ccf3bfed2ba8f3f57", "app.new_loc_code()": "435c0586092439d83ff4c2176b12f078", "app.norm_assign(text,text)": "deb380a742bf12c8b72340c8b33d6fd6", "app.norm_email(text)": "73b89011aaea48dd74e08517efc9835f", "app.parse_dmy(text)": "1b873fc276ab6d305162ce9f7d856de7", "app.pct(text)": "672afe743cbab7c6ba5114cf871d88e8", "app.perm_list(text)": "3ecad57c50a6a3c4d23d14a22d922e99", "app.require_login(text)": "7b8120dad2957cf450b8d33709169c0f", "app.review_locations(text,jsonb,text)": "c813926ea4388cc2dcd84a118e102104", "app.s(text)": "e55132955dd3c3d011b36f6d39cde7dd", "app.save_location(text,jsonb,text)": "ee739bf76051a59cc939380848db3f86", "app.save_location_core(text,jsonb,text,jsonb)": "25ecc0776cb293a4aeecedf62b22779f", "app.save_locations(text,jsonb,text)": "1178abdf1bf70aaa3065757635c32413", "app.save_room_layout(text,text,jsonb,integer,text)": "f203b21db8479b1ec3e7261c70289ee5", "app.seen_request(text,text)": "a6645e03bb0460cf45f44ce9a2eb4956", "app.set_bringing(text,jsonb,boolean,text)": "fe4bf1c546d6a547904737344c2c83d8", "app.settle_container(text)": "14490f6ed99f6c3d00e0ff49533eb99e", "app.share_location(text,text,jsonb,text)": "b86109a584739be700d628291c2db815", "app.shared_list(text)": "586a236fe7cad29104723a4c7adc96a6", "app.slim_on()": "97fad712e96bad980aaf8283c63c204d", "app.slim_reply(text,bigint[],bigint[])": "d91d8f142fd08367ad9dfae440ee1098", "app.stale_msg()": "978c9cbe712505577afe7d2d38e56cf6", "app.subtree_height(text)": "35ad296e1f86d967c9d271897e9a40b4", "app.sync_bodies(jsonb,jsonb)": "e4444bb344a48c65815456cff2abce17", "app.thing_within(text,text)": "9665ca54b209078e1daab8f5da565e2f", "app.things_code()": "bc362f29c4b747e1c14fdfa182df716a", "app.things_hold_one()": "67d1327c5a9d125644deab1516ac51bb", "app.things_inroom()": "1308193f7ed277733047220cd722ff12", "app.things_into_one()": "cb3a72bccb597cd111c11fbbb0d480b4", "app.things_settle()": "4e5c4d1823d0a99fbb13179b989e7dbe", "app.today()": "b424520f2b8131b32c148f89e876e843", "app.top_code(text)": "2bd26da35765f4531b29a27595dccc36", "app.touch_updated()": "20c5190754b510e13ff5fe1820f242c9", "app.update_item(text,text,jsonb,text)": "113323ef680c6eaaf812e30de68aa81b", "app.update_item_core(text,text,jsonb)": "96af18d69a617df9b44c1043dd1bef21", "app.user_bodies(text)": "823361b5f0ce290b24fee75361ac215f", "app.user_bodies_raw(text)": "052c940923089c6e33b7016a43dc5012", "app.verified_item(text,jsonb)": "32d217e3ed5de54cc4db1738bed57a16", "app.who_edits(text,text)": "21e1a76539f4555bd06834baefb5952f", "app.who_manages(text,text)": "8e4d95ba9793b21e2bebba9249e420ff"}'::jsonb;
begin
  -- 1. preflight
  select count(*) into fns from pg_proc where pronamespace = 'app'::regnamespace and prokind = 'f';
  if fns <> 90 then raise exception 'expected 90 functions in app, found %', fns; end if;
  for r in select p.oid::regprocedure::text as sig, md5(pg_get_functiondef(p.oid)) as m from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    if expected->>r.sig is distinct from r.m then raise exception 'app function changed since the snapshot: %', r.sig; end if;
  end loop;
  select count(*) into pre_c from app.locations;
  select count(*) into pre_i from app.items;

  -- 2. the kind value: 'place' -> 'container' (the touch trigger is paused so updated_at is not bumped on every container)
  alter table app.things disable trigger things_touch;
  alter table app.things drop constraint things_kind_check;
  update app.things set kind = 'container' where kind = 'place';
  alter table app.things add constraint things_kind_check check (kind = any (array['item'::text, 'container'::text]));
  alter table app.things enable trigger things_touch;

  -- 3. renames (the view's row type follows its name, so app.loc_obj(app.locations) becomes container_obj(app.containers))
  alter view app.locations rename to containers;
  alter view app.items rename column loc_code to container_code;
  alter trigger locations_view_write on app.containers rename to containers_view_write;
  alter function app.locations_for_client(text) rename to containers_for_client;
  alter function app.locations_view_write() rename to containers_view_write;
  alter function app.save_location_core(text,jsonb,text,jsonb) rename to save_container_core;
  alter function app.save_location(text,jsonb,text) rename to save_container;
  alter function app.save_locations(text,jsonb,text) rename to save_containers;
  alter function app.delete_location_core(text,text,boolean) rename to delete_container_core;
  alter function app.delete_location(text,text,text) rename to delete_container;
  alter function app.delete_locations(text,jsonb,text) rename to delete_containers;
  alter function app.share_location(text,text,jsonb,text) rename to share_container;
  alter function app.review_locations(text,jsonb,text) rename to review_containers;
  alter function app.loc_label(text) rename to container_label;
  alter function app.loc_obj(app.containers) rename to container_obj;
  alter function app.new_loc_code() rename to new_container_code;
  alter function app.convert_item_to_place(text,text,jsonb,jsonb,text) rename to convert_item_to_container;
  alter function app.flip_item_to_place(bigint,text) rename to flip_item_to_container;
  create or replace view app.containers as
   select code, id as ord, name, room, inside,
          case when holds then owner else 'Not storage'::text end as assigned,
          contact, shared, notes, icon, qty, counted, added, photo, updated_at, holds, owner, fixture, in_room
     from app.things t where kind = 'container'::text;

  -- 4. every function body: new view, function and column names, and the kind value
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    d := pg_get_functiondef(r.oid);
    d2 := regexp_replace(d, 'app[.]locations(?![A-Za-z0-9_])', 'app.containers', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])locations_for_client(?![A-Za-z0-9_])', 'containers_for_client', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])locations_view_write(?![A-Za-z0-9_])', 'containers_view_write', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])save_location_core(?![A-Za-z0-9_])', 'save_container_core', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])save_location(?![A-Za-z0-9_])', 'save_container', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])save_locations(?![A-Za-z0-9_])', 'save_containers', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])delete_location_core(?![A-Za-z0-9_])', 'delete_container_core', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])delete_location(?![A-Za-z0-9_])', 'delete_container', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])delete_locations(?![A-Za-z0-9_])', 'delete_containers', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])share_location(?![A-Za-z0-9_])', 'share_container', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])review_locations(?![A-Za-z0-9_])', 'review_containers', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])loc_label(?![A-Za-z0-9_])', 'container_label', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])loc_obj(?![A-Za-z0-9_])', 'container_obj', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])new_loc_code(?![A-Za-z0-9_])', 'new_container_code', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])convert_item_to_place(?![A-Za-z0-9_])', 'convert_item_to_container', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])flip_item_to_place(?![A-Za-z0-9_])', 'flip_item_to_container', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])loc_code(?![A-Za-z0-9_])', 'container_code', 'g');
    d2 := regexp_replace(d2, '''place''(::text)?', '''container''', 'g');
    d2 := replace(d2, '''A place''', '''A container''');
    if d2 <> d then execute d2; n := n + 1; end if;
  end loop;

  -- 5. postflight: nothing old left, and the same number of rows
  select string_agg(p.proname, ', ') into bad from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
     and pg_get_functiondef(p.oid) ~ ('app[.]locations(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])loc_code(?![A-Za-z0-9_])|''place''|(?<![A-Za-z0-9_])(locations_for_client|locations_view_write|save_location_core|save_location|save_locations|delete_location_core|delete_location|delete_locations|share_location|review_locations|loc_label|loc_obj|new_loc_code|convert_item_to_place|flip_item_to_place)(?![A-Za-z0-9_])');
  if bad is not null then raise exception 'old names left in: %', bad; end if;
  select count(*) into post_c from app.containers;
  select count(*) into post_i from app.items;
  if post_c <> pre_c or post_i <> pre_i then raise exception 'row counts changed: containers % -> %, items % -> %', pre_c, post_c, pre_i, post_i; end if;
  if exists (select 1 from app.things where kind not in ('item', 'container')) then raise exception 'unexpected kind left'; end if;
  raise notice 'functions rewritten: %', n;
end $mig$;
