-- One entry, several copies on the 3D map: things[code].also = [[left, top, width, depth], ...] are extra placements of the same entry.
-- At most qty - 1 of them (an entry cannot be drawn more times than there are of it). They share the entry's owner and location.
do $outer$
declare d text := pg_get_functiondef('app.save_room_layout(text,text,jsonb,integer,text)'::regprocedure);
        a1 text := $a$    e := p->'elev';$a$;
        a2 text := $a$'elev', case when e is not null and e <> 'null'::jsonb then e end)));$a$;
begin
  if position(a1 in d) = 0 or position(a2 in d) = 0 then raise exception 'anchor missing'; end if;
  d := replace(d, a1, $b$    if p->'also' is not null and p->'also' <> 'null'::jsonb then
      if jsonb_typeof(p->'also') <> 'array' then perform app.fail(k || ': "also" must be a list of [left, top, width, depth].'); end if;
      if jsonb_array_length(p->'also') + 1 > greatest(coalesce((select qty from app.things where code = k limit 1), 1), 1) then
        perform app.fail(k || ': it can be drawn at most as many times as there are of it.');
      end if;
      for j in 0..jsonb_array_length(p->'also') - 1 loop
        if jsonb_typeof(p->'also'->j) <> 'array' or jsonb_array_length(p->'also'->j) <> 4 then perform app.fail(k || ': each copy in "also" must be four numbers.'); end if;
        for i in 0..3 loop
          if jsonb_typeof(p->'also'->j->i) <> 'number' then perform app.fail(k || ': each copy in "also" must be four numbers.'); end if;
        end loop;
        if (p->'also'->j->>2)::numeric < 1 or (p->'also'->j->>3)::numeric < 1 or (p->'also'->j->>2)::numeric > 100 or (p->'also'->j->>3)::numeric > 100
           or (p->'also'->j->>0)::numeric < 0 or (p->'also'->j->>1)::numeric < 0 then perform app.fail(k || ': a copy''s size must be 1 to 100 and its position 0 or more.'); end if;
      end loop;
    end if;
    e := p->'elev';$b$);
  d := replace(d, a2, $b$'elev', case when e is not null and e <> 'null'::jsonb then e end,
          'also', case when jsonb_typeof(p->'also') = 'array' and jsonb_array_length(p->'also') > 0 then p->'also' end)));$b$);
  d := replace(d, 'v_door text; n int := 0;', 'v_door text; j int; n int := 0;');
  execute d;
end $outer$;

do $outer$
declare d text := pg_get_functiondef('app.locations_for_client(text)'::regprocedure);
        a1 text := $a$'map', lx.lay->'p',$a$;
begin
  if position(a1 in d) = 0 then raise exception 'anchor missing'; end if;
  d := replace(d, a1, $b$'map', lx.lay->'p', 'also', coalesce(lx.lay->'also', '[]'::jsonb),$b$);
  execute d;
end $outer$;
