-- Every item must say where it is kept: the form now requires "Where is it kept?" (a container, or "The room itself").
-- app.get_data sent 'requireLocation', false; it now sends true.
do $$
declare d text;
begin
  d := pg_get_functiondef('app.get_data'::regproc);
  d := replace(d, $q$'requireLocation', false$q$, $q$'requireLocation', true$q$);
  execute d;
end $$;
