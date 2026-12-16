-- Pass 4d (applied to the live DB 2026-12-16, after the client that reads both spellings was live):
--   * app.audit rows: action LOCATION_* -> CONTAINER_*, CONVERT_TO_PLACE -> CONVERT_TO_CONTAINER, MERGE_INTO_LOCATION -> MERGE_INTO_CONTAINER,
--     and the key locCode -> containerCode inside before / after; ROOM_LAYOUT's `things` count -> `containers`
--   * app.rooms.layout: key `things` -> `containers`
--   * every function: writes those names, and no longer reads the old payload / layout names
--     (`location` in container payloads, `locs`, `delPlaces`, layout `things`, export/import `locations`, item key `locCode`)
-- Unchanged on purpose: the item field `location` (= Extra detail), canPlace / can_place / check_placement (the verb).
do $m$
declare r record; d text; d2 text; n int := 0; bad text; rooms_n int; audit_n int;
begin
  select count(*) into rooms_n from app.rooms; select count(*) into audit_n from app.audit;
  -- data
  update app.audit set action = case action
      when 'LOCATION_SAVE' then 'CONTAINER_SAVE' when 'LOCATION_DELETE' then 'CONTAINER_DELETE' when 'LOCATION_MAP' then 'CONTAINER_MAP'
      when 'CONVERT_TO_PLACE' then 'CONVERT_TO_CONTAINER' when 'MERGE_INTO_LOCATION' then 'MERGE_INTO_CONTAINER' else action end
    where action in ('LOCATION_SAVE', 'LOCATION_DELETE', 'LOCATION_MAP', 'CONVERT_TO_PLACE', 'MERGE_INTO_LOCATION');
  update app.audit set
      before = case when before ? 'locCode' then (before - 'locCode') || jsonb_build_object('containerCode', before->'locCode') else before end,
      after  = case when after  ? 'locCode' then (after  - 'locCode') || jsonb_build_object('containerCode', after->'locCode')  else after  end
    where before ? 'locCode' or after ? 'locCode';
  update app.audit set after = (after - 'things') || jsonb_build_object('containers', after->'things') where action = 'ROOM_LAYOUT' and after ? 'things';
  update app.rooms set layout = (layout - 'things') || jsonb_build_object('containers', layout->'things') where layout ? 'things';
  -- functions
  for r in select p.oid from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    d := pg_get_functiondef(r.oid); d2 := d;
    d2 := replace(d2, '''locCode''', '''containerCode''');
    d2 := replace(d2, '''LOCATION_SAVE''', '''CONTAINER_SAVE''');
    d2 := replace(d2, '''LOCATION_DELETE''', '''CONTAINER_DELETE''');
    d2 := replace(d2, '''CONVERT_TO_PLACE''', '''CONVERT_TO_CONTAINER''');
    d2 := replace(d2, 'layout->''things''', 'layout->''containers''');
    d2 := replace(d2, 'coalesce(lay->''containers'', lay->''things'', ''{}''::jsonb)', 'coalesce(lay->''containers'', ''{}''::jsonb)');
    d2 := replace(d2, 'jsonb_build_object(''shell'', sh, ''things'', t)', 'jsonb_build_object(''shell'', sh, ''containers'', t)');
    d2 := replace(d2, '''version'', r.layout_ver + 1, ''things'', n,', '''version'', r.layout_ver + 1, ''containers'', n,');
    d2 := replace(d2, '"things" must be an object.', '"containers" must be an object.');
    d2 := replace(d2, 'coalesce(pl->''container'', pl->''location'')', 'pl->''container''');
    d2 := replace(d2, 'coalesce(p->''containers'', p->''locs'', ''[]''::jsonb)', 'coalesce(p->''containers'', ''[]''::jsonb)');
    d2 := replace(d2, 'coalesce(p->''delContainers'', p->''delPlaces'', ''[]''::jsonb)', 'coalesce(p->''delContainers'', ''[]''::jsonb)');
    d2 := replace(d2, 'coalesce(r->''container'', r->''location'', ''{}''::jsonb)', 'coalesce(r->''container'', ''{}''::jsonb)');
    if r.oid = 'app.export_all()'::regprocedure or r.oid = 'app.import_all(jsonb)'::regprocedure then d2 := replace(d2, '''locations''', '''containers'''); end if;
    if d2 <> d then execute d2; n := n + 1; end if;
  end loop;
  select string_agg(p.proname, ', ') into bad from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
    and pg_get_functiondef(p.oid) ~ '''locCode''|LOCATION_(SAVE|DELETE)|CONVERT_TO_PLACE|layout->''things''|lay->''things''|''locs''|delPlaces|''things''|''locations''|pl->''location''|r->''location''';
  if bad is not null then raise exception 'old names left in: %', bad; end if;
  if (select count(*) from app.rooms) <> rooms_n or (select count(*) from app.audit) <> audit_n then raise exception 'row counts changed'; end if;
  raise notice 'functions rewritten: %', n;
end $m$;
