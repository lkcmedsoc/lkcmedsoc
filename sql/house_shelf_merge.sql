-- House rooms: (1) the left/middle/right shelf units become one "<XXX> Shelf unit" (all their owners kept: first one owns, the rest are "also assigned to"),
-- (2) cabinets stop being grouped under a parent (CUR-03 -> Lower/Mid/Upper): the tiers become top-level, the empty parent goes. Tiers are NOT merged.
do $$
declare rm record; l app.things; m app.things; r app.things; lay jsonb; th jsonb; k text; x0 numeric; x1 numeric; y0 numeric; y1 numeric; lyr int;
        owners text[]; sh text; p jsonb; pre text;
begin
  for rm in select name, layout from app.rooms where name ~ 'House Room' loop
    select * into l from app.things where room = rm.name and kind = 'place' and name ~ ' Shelf unit left$';
    select * into m from app.things where room = rm.name and kind = 'place' and name ~ ' Shelf unit middle$';
    select * into r from app.things where room = rm.name and kind = 'place' and name ~ ' Shelf unit right$';
    if l.id is not null and m.id is not null and r.id is not null then
      pre := regexp_replace(m.name, ' Shelf unit middle$', '');
      owners := array(select distinct o from unnest(array[l.owner, r.owner]) o where o <> '' and o <> m.owner);
      sh := array_to_string(array(select btrim(s) from regexp_split_to_table(m.shared, ',') s where btrim(s) <> '' union select unnest(owners)), ', ');
      lay := rm.layout; th := coalesce(lay->'things', '{}'::jsonb);
      if th ? l.code and th ? m.code and th ? r.code then
        x0 := least((th->l.code->'p'->>0)::numeric, (th->m.code->'p'->>0)::numeric, (th->r.code->'p'->>0)::numeric);
        x1 := greatest((th->l.code->'p'->>0)::numeric + (th->l.code->'p'->>2)::numeric, (th->m.code->'p'->>0)::numeric + (th->m.code->'p'->>2)::numeric, (th->r.code->'p'->>0)::numeric + (th->r.code->'p'->>2)::numeric);
        y0 := least((th->l.code->'p'->>1)::numeric, (th->m.code->'p'->>1)::numeric, (th->r.code->'p'->>1)::numeric);
        y1 := greatest((th->l.code->'p'->>1)::numeric + (th->l.code->'p'->>3)::numeric, (th->m.code->'p'->>1)::numeric + (th->m.code->'p'->>3)::numeric, (th->r.code->'p'->>1)::numeric + (th->r.code->'p'->>3)::numeric);
        p := (th->m.code) || jsonb_build_object('p', jsonb_build_array(x0, y0, x1 - x0, y1 - y0));
        th := (th - l.code - r.code) || jsonb_build_object(m.code, p);
        update app.rooms set layout = jsonb_set(lay, '{things}', th), layout_ver = layout_ver + 1 where name = rm.name;
      end if;
      update app.things set inside = m.code where inside in (l.code, r.code);
      update app.things set name = pre || ' Shelf unit', shared = sh where id = m.id;
      delete from app.things where id in (l.id, r.id);
    end if;
    -- cabinets: lift tiers out of their parent, drop the empty parent
    update app.things t set inside = '' where t.room = rm.name and t.kind = 'place' and t.name ~* '^[a-z]+-0\d (Lower|Mid|Upper)$'
      and t.inside in (select p2.code from app.things p2 where p2.room = rm.name and p2.kind = 'place' and p2.name ~* '^[a-z]+-0\d$');
    delete from app.things p2 where p2.room = rm.name and p2.kind = 'place' and p2.name ~* '^[a-z]+-0\d$'
      and not exists (select 1 from app.things c where c.inside = p2.code);
  end loop;
end $$;
