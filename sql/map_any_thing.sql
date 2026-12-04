-- Anything that stands on its own in a room can go on the room's map, whether it started as an item or a place.
-- Saving a room file now turns any item named in "things" into a place first (a place is just an item that something can sit inside
-- or that has a position), takes it out of wherever it was kept, and marks it as standing in the room. Its quantity is kept.
-- Only the room's governors and admins can save a room file, and the function already checks that, so nothing else needs checking here.
-- Safe to run more than once.
do $do$
declare d text;
begin
  d := pg_get_functiondef('app.save_room_layout(text,text,jsonb,integer,text)'::regprocedure);
  if position('MAP_ANY_THING' in d) > 0 then return; end if;
  d := replace(d,
    '    if not exists (select 1 from app.locations l where l.code = k and l.room = v_room) then dropped := dropped + 1; continue; end if;',
    E'    -- MAP_ANY_THING: an item standing in this room becomes a place when it is put on the map\n'
    '    update app.things set kind = ''place'', counted = true, inside = '''', in_room = true\n'
    '      where code = k and room = v_room and kind = ''item'' and not fixture;\n'
    '    if not exists (select 1 from app.locations l where l.code = k and l.room = v_room) then dropped := dropped + 1; continue; end if;');
  if position('MAP_ANY_THING' in d) = 0 then raise exception 'save_room_layout changed; patch not applied'; end if;
  execute d;
end $do$;
