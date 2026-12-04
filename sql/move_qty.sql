-- Move part of a stack: assign_items accepts moveQty per item. Moving fewer than all splits the item:
-- a copy with that quantity goes to the destination and the original keeps the rest.
do $outer$
declare d text := pg_get_functiondef('app.assign_items(text,text,jsonb,text)'::regprocedure);
        a1 text := $a$chg bigint[] := '{}'; sl jsonb;$a$;
        a2 text := $a$wr := wr || new_room;$a$;
        a3 text := $a$    if upper(app.s(w.loc_code)) = v_code and wr[i] = w.room then continue; end if;$a$;
begin
  if position(a1 in d) = 0 or position(a2 in d) = 0 or position(a3 in d) = 0 then raise exception 'anchor missing'; end if;
  d := replace(d, a1, $b$chg bigint[] := '{}'; sl jsonb; mq int[] := '{}'; nid bigint; q int;$b$);
  d := replace(d, a2, $b$wr := wr || new_room; mq := mq || coalesce(nullif(x->>'moveQty', '')::int, 0);$b$);
  d := replace(d, a3, $b$    q := mq[i];
    if q > 0 and q < w.qty and not exists (select 1 from app.locations where code = w.code) then
      insert into app.items (body, name, added, qty, room, location, remarks, photo_url, description, loc_code)
      values (w.body, w.name, w.added, q, wr[i], case when wr[i] = w.room then w.location else '' end, w.remarks, w.photo_url, w.description, v_code)
      returning id into nid;
      update app.things t set shared = s.shared, contact = s.contact, notes = s.notes, icon = s.icon, bringing = s.bringing
        from app.things s where s.id = w.id and t.id = nid;
      update app.items set qty = w.qty - q where id = w.id;
      chg := chg || w.id || nid;
      perform app.audit(p_email, 'ADD', nid, null, jsonb_build_object('name', w.name, 'qty', q, 'room', wr[i], 'locCode', v_code, 'splitFrom', w.id));
      perform app.audit(p_email, 'UPDATE', w.id, app.item_obj(w), app.item_obj(w) || jsonb_build_object('qty', w.qty - q));
      continue;
    end if;
    if upper(app.s(w.loc_code)) = v_code and wr[i] = w.room then continue; end if;$b$);
  execute d;
end $outer$;
