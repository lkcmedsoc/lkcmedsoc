-- Rename the body level "CCA/Project" to "Student group".
-- Run AFTER the sites that accept both names have deployed (Website, Records, Activities, Gazette, Policy, Feedback). Safe to run more than once.
-- Run in the Supabase SQL editor (project: lkcmedsoc-inventory).
--
-- What it changes: the level text on bodies, positions (the points rules) and participation; the functions that name the level
-- (can_have_photo, set_allocations_bulk, top_leader); and the public_leadership view. The function and view text is rewritten from the
-- live definitions, so nothing else in them changes. set_allocations_bulk also keeps accepting the old name from pages not yet redeployed.

do $$
declare d text; f regprocedure; reloptions text[];
begin
  -- functions that spell the old name
  foreach f in array array['records.can_have_photo()'::regprocedure, 'activities.set_allocations_bulk(text,text,numeric,text[],boolean,uuid[])'::regprocedure] loop
    d := pg_get_functiondef(f);
    d := replace(d, '''CCA/Project''', '''Student group''');
    execute d;
  end loop;

  -- bulk allocation: an older page may still send 'CCA/Project'; read it as 'Student group'
  d := pg_get_functiondef('activities.set_allocations_bulk(text,text,numeric,text[],boolean,uuid[])'::regprocedure);
  d := replace(d, 'select lower(x) from unnest(p_levels) x', 'select case when lower(x) = ''cca/project'' then ''student group'' else lower(x) end from unnest(p_levels) x');
  execute d;

  -- top leader: a chair of a "student group" counts as before (the old "%cca%" / "%project%" tests stay)
  d := pg_get_functiondef('records.top_leader(text,text)'::regprocedure);
  if d not like '%student group%' then
    d := replace(d, 'or lower(lvl) like ''%project%'')', 'or lower(lvl) like ''%project%'' or lower(lvl) like ''%student group%'')');
    execute d;
  end if;

  -- the public leadership view
  select c.reloptions into reloptions from pg_class c where c.oid = 'records.public_leadership'::regclass;
  execute 'create or replace view records.public_leadership as ' || replace(pg_get_viewdef('records.public_leadership'::regclass), '''CCA/Project''', '''Student group''');
  if reloptions is not null then
    execute 'alter view records.public_leadership set (' || array_to_string(reloptions, ', ') || ')';
  end if;
end $$;

update records.bodies        set level = 'Student group'            where level = 'CCA/Project';
update records.positions     set level = 'Student group'            where level = 'CCA/Project';
update records.participation set governance_level = 'Student group' where governance_level = 'CCA/Project';
