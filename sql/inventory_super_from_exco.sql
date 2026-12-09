-- Inventory superuser = a records admin, or someone on the Executive Committee body (roster people and its mailboxes).
-- The per-body "Super Admin" permission is retired: strip it from the stored permissions and stop honouring it.
update app.bodies set
  perms_1 = btrim(regexp_replace(regexp_replace(perms_1, '(^|,\s*)Super Admin(\s*,|$)', '\2', 'gi'), '^\s*,\s*', '')),
  perms_2 = btrim(regexp_replace(regexp_replace(perms_2, '(^|,\s*)Super Admin(\s*,|$)', '\2', 'gi'), '^\s*,\s*', '')),
  perms_3 = btrim(regexp_replace(regexp_replace(perms_3, '(^|,\s*)Super Admin(\s*,|$)', '\2', 'gi'), '^\s*,\s*', ''))
where perms_1 ilike '%super admin%' or perms_2 ilike '%super admin%' or perms_3 ilike '%super admin%';

create or replace function app.user_bodies_raw(p_email text)
returns table(name text, own boolean, child boolean, roomb boolean, sup boolean)
language sql as $$
  with m as (
    select b.*, app.contains_email(b.emails_1, p_email) i1, app.contains_email(b.emails_2, p_email) i2,
           app.contains_email(b.emails_3, p_email) i3
    from app.bodies b where coalesce(p_email, '') <> ''
  ), p as (
    select m.*, (case when i1 then app.perm_list(perms_1) else '{}'::text[] end
              || case when i2 then app.perm_list(perms_2) else '{}'::text[] end
              || case when i3 then app.perm_list(perms_3) else '{}'::text[] end) as perms
    from m
  )
  select p.name, 'edit own inventory' = any (perms), 'edit child ccas' = any (perms), 'edit assigned rooms' = any (perms),
         (p.category = 'ExCo' and (i1 or i2 or i3))
  from p;
$$;
