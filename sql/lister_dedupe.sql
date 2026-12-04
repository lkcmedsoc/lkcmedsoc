-- Lister: use the real house entries for the 3D furniture instead of the invented LST ones.
do $$
declare lay jsonb; t jsonb; r record;
begin
  select layout into lay from app.rooms where name='Lister House Room';
  t := lay->'things';
  for r in select * from (values
    ('L-WN6SM','L-N4377'),('L-KS8SP','L-R4MMF'),('L-UU5N5','L-8JRCZ'),
    ('L-DY2U7','L-KCLH4'),('L-DRART','L-RRFJG'),('L-U2QMU','L-6LAXS')) v(old,new) loop
    t := t || jsonb_build_object(r.new, t->r.old);
    t := t - r.old;
    update app.things set kind='place', counted=true, in_room=true, inside='',
      icon = case r.new when 'L-N4377' then 'sofa' when 'L-R4MMF' then 'sofa' when 'L-6LAXS' then 'sofa' else 'table' end
      where code=r.new and room='Lister House Room';
  end loop;
  t := t - 'L-HDJ3G';   -- second folding table: White Table is one entry (qty 2)
  delete from app.things where code in ('L-WN6SM','L-KS8SP','L-UU5N5','L-DY2U7','L-DRART','L-U2QMU','L-HDJ3G');
  update app.rooms set layout = jsonb_set(lay,'{things}',t), layout_ver = layout_ver+1 where name='Lister House Room';
end $$;
