-- A fixture (built into the room) can only sit inside another fixture, never inside an item.
do $$
declare d text; nd text;
begin
  d := pg_get_functiondef('app.save_location_core'::regproc);
  nd := replace(d, 'if n_fixture then n_counted := false; end if;',
$q$if n_fixture then n_counted := false; end if;
  if n_fixture and ins <> '' and not coalesce(par.fixture, false) then
    perform app.fail('A fixture can only sit inside another fixture, never inside an item.');
  end if;$q$);
  if position('never inside an item' in nd) = 0 then raise exception 'pattern not found'; end if;
  execute nd;
end $$;
