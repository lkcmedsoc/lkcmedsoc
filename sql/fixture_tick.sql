-- "Fixture" is a tick in the place form: built into the room, not an inventory item, but it can still be owned/assigned.
-- Only the room's governors (or an admin) can set or clear it; the record lock already follows the flag (sql/fixture_governors.sql).
do $$
declare d text; nd text;
begin
  select pg_get_functiondef('app.save_location_core'::regproc) into d;
  nd := d;
  nd := replace(nd, 'n_qty int; n_counted boolean;', 'n_qty int; n_counted boolean; n_fixture boolean;');
  nd := replace(nd, E'  n_qty := coalesce(ex.qty, 0);\n  if p ? ''qty'' then',
$q$  n_fixture := case when p ? 'fixture' then coalesce(p->>'fixture', '') in ('true', 'Y', 'y', '1') else coalesce(ex.fixture, false) end;
  if n_fixture is distinct from coalesce(ex.fixture, false) and not app.governs_room(p_email, rm) then
    perform app.fail('Only the body in charge of ' || rm || ' (or an admin) can mark something as a fixture.');
  end if;
  if n_fixture then n_counted := false; end if;
  n_qty := coalesce(ex.qty, 0);
  if p ? 'qty' then$q$);
  nd := replace(nd, 'icon = n_icon, counted = n_counted,', 'icon = n_icon, counted = n_counted, fixture = n_fixture,');
  nd := replace(nd, 'notes, icon, counted, qty, photo, added)', 'notes, icon, counted, fixture, qty, photo, added)');
  nd := replace(nd, 'n_notes, n_icon, n_counted, n_qty,', 'n_notes, n_icon, n_counted, n_fixture, n_qty,');
  if (length(nd) - length(d)) < 300 or position('fixture = n_fixture' in nd) = 0 or position('n_counted, n_fixture, n_qty' in nd) = 0 or position('counted, fixture, qty' in nd) = 0 then
    raise exception 'patch did not apply';
  end if;
  execute nd;
end $$;
