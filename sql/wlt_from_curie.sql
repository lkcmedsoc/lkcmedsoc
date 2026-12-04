-- WLT House Room gets Curie's 3D model: same shell, every piece matched to WLT's own entry by name (CUR -> WLT).
do $$
declare cur jsonb; t jsonb := '{}'::jsonb; r record; w text; n int := 0;
begin
  select layout into cur from app.rooms where name = 'Curie House Room';
  update app.things set kind = 'place', counted = true, in_room = true, inside = '', icon = case when code = 'L-98HAH' then 'sofa' else 'table' end
    where code in ('L-98HAH', 'L-C5JTN') and room = 'WLT House Room';
  for r in
    select l.code ccode, l.name cname from app.locations l where l.room = 'Curie House Room' and cur->'things' ? l.code
  loop
    select l2.code into w from app.locations l2 where l2.room = 'WLT House Room'
      and l2.name = case r.cname when 'Curie TV' then 'WLT TV' when 'CUR TV shelf' then 'WLT TV niche shelf' else regexp_replace(r.cname, '^CUR', 'WLT') end;
    if w is null then raise exception 'no WLT match for %', r.cname; end if;
    t := t || jsonb_build_object(w, jsonb_set(cur->'things'->r.ccode, '{stack}', to_jsonb(regexp_replace(coalesce(cur->'things'->r.ccode->>'stack', ''), '^CUR', 'WLT')), (cur->'things'->r.ccode) ? 'stack'));
    n := n + 1;
  end loop;
  update app.rooms set layout = jsonb_build_object('shell', cur->'shell', 'things', t), layout_ver = layout_ver + 1, door = 'E' where name = 'WLT House Room';
  raise notice 'mapped %', n;
end $$;
