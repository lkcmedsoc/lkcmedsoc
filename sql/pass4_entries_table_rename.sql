-- Pass 4a: the one real table app.things is now app.entries (it holds items and containers; "thing" is not a word we use any more).
--   table things -> entries, sequence/pkey/indexes/triggers things_* -> entries_*, column legacy_location -> extra_detail
--   functions things_code/hold_one/inroom/into_one/settle -> entries_*, thing_within -> entry_within
--   every function body that mentions them is rewritten. The app.items view still shows extra_detail as `location` (the item field "Extra detail").
-- Not touched here: the JSON key 'things' inside rooms.layout (pass 4d), words inside user-facing messages.
do $m$
declare r record; d text; d2 text; n int := 0; bad text;
begin
  if (select count(*) from pg_proc where pronamespace = 'app'::regnamespace and prokind = 'f') <> 90 then raise exception 'expected 90 functions'; end if;
  alter table app.things rename to entries;
  alter sequence app.things_id_seq rename to entries_id_seq;
  alter table app.entries rename column legacy_location to extra_detail;
  alter table app.entries rename constraint things_pkey to entries_pkey;
  alter table app.entries rename constraint things_kind_check to entries_kind_check;
  alter index app.things_code_idx rename to entries_code_idx;
  alter index app.things_inside_idx rename to entries_inside_idx;
  alter index app.things_kind_idx rename to entries_kind_idx;
  alter index app.things_owner_idx rename to entries_owner_idx;
  alter index app.things_room_idx rename to entries_room_idx;
  alter trigger things_code on app.entries rename to entries_code;
  alter trigger things_hold_one on app.entries rename to entries_hold_one;
  alter trigger things_inroom on app.entries rename to entries_inroom;
  alter trigger things_into_one on app.entries rename to entries_into_one;
  alter trigger things_settle on app.entries rename to entries_settle;
  alter trigger things_touch on app.entries rename to entries_touch;
  alter function app.things_code() rename to entries_code;
  alter function app.things_hold_one() rename to entries_hold_one;
  alter function app.things_inroom() rename to entries_inroom;
  alter function app.things_into_one() rename to entries_into_one;
  alter function app.things_settle() rename to entries_settle;
  alter function app.thing_within(text, text) rename to entry_within;
  for r in select p.oid from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' loop
    d := pg_get_functiondef(r.oid);
    d2 := regexp_replace(d, 'app[.]things(?![A-Za-z0-9])', 'app.entries', 'g');
    d2 := regexp_replace(d2, 'app[.]things_id_seq', 'app.entries_id_seq', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])things_(code|hold_one|inroom|into_one|settle|touch)(?![A-Za-z0-9_])', 'entries_\1', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])thing_within(?![A-Za-z0-9_])', 'entry_within', 'g');
    d2 := regexp_replace(d2, '(?<![A-Za-z0-9_])legacy_location(?![A-Za-z0-9_])', 'extra_detail', 'g');
    if d2 <> d then execute d2; n := n + 1; end if;
  end loop;
  select string_agg(p.proname, ', ') into bad from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f'
    and pg_get_functiondef(p.oid) ~ 'app[.]things|things_(code|hold_one|inroom|into_one|settle|touch|id_seq)|thing_within|legacy_location';
  if bad is not null then raise exception 'old names left in: %', bad; end if;
  raise notice 'functions rewritten: %', n;
end $m$;
