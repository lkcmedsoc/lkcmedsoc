-- Any place can hold things: the "Not storage" setting is retired.
-- Before: a place marked "Not storage" (holds = false) refused items, containers and drops. Now every place takes contents,
-- fixtures included (a fixture is still locked against editing/moving/deleting by anyone but an admin; putting things in it is not editing it).
-- A place with nothing in it is simply an empty place. Safe to run more than once.

update app.things set holds = true where kind = 'place' and not holds;

-- 1. no place is of kind 'none' any more
create or replace function app.assign_kind(p_top text) returns text language plpgsql as $f$
declare a text;
begin
  select app.s(l.assigned) into a from app.locations l where l.code = p_top;
  a := coalesce(a, '');
  if a = '' or lower(a) in ('communal', 'not storage') then return 'communal'; end if;
  if exists (select 1 from app.bodies b where b.name = a) then return 'body'; end if;
  return 'person';
end $f$;

-- 2. saving a place: ignore a "holds = false" / "Not storage" request
do $do$
declare d text; old_s text := E'begin\n  if v_code = '''' and is_new then';
begin
  d := pg_get_functiondef('app.save_location_core(text,jsonb,text,jsonb)'::regprocedure);
  if position('Not storage retired' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'save_location_core changed; patch not applied'; end if;
  d := replace(d, old_s, E'begin\n  -- Not storage retired: every place can hold things\n  p := p - ''holds'';\n  if lower(btrim(app.s(p->>''assigned''))) = ''not storage'' then p := jsonb_set(p, ''{assigned}'', to_jsonb(coalesce(nullif(app.s(p->>''owner''), ''''), ''Communal''))); end if;\n  if v_code = '''' and is_new then');
  execute d;
end $do$;

-- 3. the view's write trigger: holds is always true
do $do$
declare d text; old_s text := $q$h := lower(btrim(coalesce(new.assigned, ''))) <> 'not storage';$q$;
begin
  d := pg_get_functiondef('app.locations_view_write()'::regprocedure);
  if position('h := true;' in d) > 0 then return; end if;
  if position(old_s in d) = 0 then raise exception 'locations_view_write changed; patch not applied'; end if;
  d := replace(d, old_s, 'h := true;');
  execute d;
end $do$;
