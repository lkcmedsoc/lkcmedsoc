-- Fixtures: whoever governs the room (its committee, or an admin) may now edit, rename, reassign and delete them.
-- Before, only an admin (app.is_super) could. Safe to run more than once.
do $do$
declare d text;
begin
  d := pg_get_functiondef('app.can_manage(text,text)'::regprocedure);
  if position('l.fixture and not app.governs_room' in d) > 0 then return; end if;
  d := replace(d, 'if l.fixture and not app.is_super(p_email) then return false; end if;', 'if l.fixture and not app.governs_room(p_email, l.room) then return false; end if;');
  if position('l.fixture and not app.governs_room' in d) = 0 then raise exception 'can_manage changed; patch not applied'; end if;
  execute d;
end $do$;
