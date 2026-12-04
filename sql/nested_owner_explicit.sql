-- A place inside another one now has an owner of its own, like any other place: a body, a person, or Communal.
-- Before, "Communal" on a place inside another was turned into blank ("follows what it sits in"), so a shelf in a body's cabinet could never be
-- marked communal, and a shelf in a communal cabinet had to be left to follow. The screen no longer offers "Same as the container" at all.
-- Places already saved with a blank owner still follow the one above them until somebody edits them (nothing is rewritten here).
-- Safe to run more than once.
do $do$
declare d text;
begin
  d := pg_get_functiondef('app.save_location_core(text,jsonb,text,jsonb)'::regprocedure);
  if position('NESTED_OWNER_EXPLICIT' in d) > 0 then return; end if;
  d := replace(d, 'if raw not in ('''', ''communal'', ''not storage'') then',
                  '-- NESTED_OWNER_EXPLICIT: Communal is a real owner for a place inside another too' || E'\n    if raw not in ('''', ''not storage'') then');
  d := replace(d, E'  if ins <> '''' and asg = ''Communal'' then asg := ''''; con := ''''; end if;   -- a place inside another can''t be made communal; it follows what it sits in\n', '');
  if position('NESTED_OWNER_EXPLICIT' in d) = 0 or position('a place inside another can''t be made communal' in d) > 0 then
    raise exception 'save_location_core changed; patch not applied';
  end if;
  execute d;
end $do$;
