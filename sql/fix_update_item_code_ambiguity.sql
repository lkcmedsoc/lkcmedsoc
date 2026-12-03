-- since items got a `code` column, `loc_code = code` inside update_item_core / add_item_core was ambiguous (variable vs column) and item saves failed
do $$
declare d text; d2 text; nm text;
begin
  foreach nm in array array['update_item_core','add_item_core'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = nm;
    if d like '%#variable_conflict%' then continue; end if;
    d2 := replace(d, E'AS $function$\n', E'AS $function$\n#variable_conflict use_variable\n');
    if d2 = d then raise exception '% patch did not apply', nm; end if;
    execute d2;
  end loop;
end $$;
