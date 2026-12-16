-- Pass 3, stage 2a: the API starts accepting the new container names alongside the old ones. Nothing it sends back changes.
--   actions   SAVE_CONTAINER, CONVERT_ITEM_TO_CONTAINER, SAVE_CONTAINERS, SHARE_CONTAINER, REVIEW_CONTAINERS, DELETE_CONTAINER, DELETE_CONTAINERS
--             (the old *_LOCATION* / CONVERT_ITEM_TO_PLACE names still work)
--   payload   SAVE_CONTAINERS reads `containers` (or the old `locations`); item data reads `containerCode` (or the old `locCode`)
--   kept      the key `location` inside SAVE_CONTAINER / CONVERT_ITEM_TO_CONTAINER payloads, because the edge function's photo upload looks for it
-- Checks that app.api and app.clean_item are still exactly as in live_app_functions_after_pass3_stage1.sql first.
do $m$
declare d text; d2 text; o oid;
begin
  -- app.api
  select p.oid into o from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'api';
  if md5(pg_get_functiondef(o)) <> '7dbd1397dd95f827b17d7fca2f53c36b' then raise exception 'app.api changed since the snapshot'; end if;
  d := pg_get_functiondef(o); d2 := d;
  -- the dispatcher below uses the new names; the old ones are translated first (delete this shim once nothing sends them)
  d2 := replace(d2, '  return case p_action',
'  p_action := case p_action when ''SAVE_LOCATION'' then ''SAVE_CONTAINER'' when ''CONVERT_ITEM_TO_PLACE'' then ''CONVERT_ITEM_TO_CONTAINER'' when ''SAVE_LOCATIONS'' then ''SAVE_CONTAINERS''
    when ''SHARE_LOCATION'' then ''SHARE_CONTAINER'' when ''REVIEW_LOCATIONS'' then ''REVIEW_CONTAINERS'' when ''DELETE_LOCATION'' then ''DELETE_CONTAINER'' when ''DELETE_LOCATIONS'' then ''DELETE_CONTAINERS'' else p_action end;
  return case p_action');
  d2 := replace(d2, 'when ''SAVE_LOCATION''          then', 'when ''SAVE_CONTAINER''         then');
  d2 := replace(d2, 'when ''CONVERT_ITEM_TO_PLACE''  then', 'when ''CONVERT_ITEM_TO_CONTAINER'' then');
  d2 := replace(d2, 'when ''SAVE_LOCATIONS''         then app.save_containers(email, pl->''locations'', rid)', 'when ''SAVE_CONTAINERS''        then app.save_containers(email, coalesce(pl->''containers'', pl->''locations''), rid)');
  d2 := replace(d2, 'when ''SHARE_LOCATION''         then', 'when ''SHARE_CONTAINER''        then');
  d2 := replace(d2, 'when ''REVIEW_LOCATIONS''       then', 'when ''REVIEW_CONTAINERS''      then');
  d2 := replace(d2, 'when ''DELETE_LOCATION''        then', 'when ''DELETE_CONTAINER''       then');
  d2 := replace(d2, 'when ''DELETE_LOCATIONS''       then', 'when ''DELETE_CONTAINERS''      then');
  if (length(d2) - length(replace(d2, '_CONTAINER', ''))) / length('_CONTAINER') <> 14 then raise exception 'app.api: edit count wrong'; end if;
  execute d2;
  -- app.clean_item
  select p.oid into o from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'clean_item';
  if md5(pg_get_functiondef(o)) <> '2d0b190477d155c47d14919fd6cb9cc7' then raise exception 'app.clean_item changed since the snapshot'; end if;
  d := pg_get_functiondef(o);
  d2 := replace(d, 'if p ? ''locCode'' then out := out || jsonb_build_object(''locCode'', left(upper(app.s(p->>''locCode'')), 30)); end if;',
                   'if p ? ''containerCode'' or p ? ''locCode'' then out := out || jsonb_build_object(''locCode'', left(upper(app.s(coalesce(p->>''containerCode'', p->>''locCode''))), 30)); end if;');
  if d2 = d then raise exception 'app.clean_item: line not found'; end if;
  execute d2;
end $m$;
