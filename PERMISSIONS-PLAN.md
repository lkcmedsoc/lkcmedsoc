# Permissions consolidation plan

Nothing here has been applied. Order is lowest risk first.

## What exists (read from the live database)

| Question | Records / Activities | Inventory (`app` schema) |
|---|---|---|
| Is admin? | `records.is_admin()` = row in `records.admins` for `me_email()` | `app.master_admin()` hardcoded `lkcmedsoc@gmail.com`; the API Edge Function hardcodes the same |
| Is ExCo? | `activities.is_exco()` = admin **or** on the ExCo roster of the newest open year | `app.is_super(email)` = master admin or `user_bodies(email).sup` |
| Per body | `can_edit_body`, `can_do(b, cap)`, role grants (`body_role_access`), group contact email | `app.can_edit_item`, `governs_room`, `is_holder` walk the location tree, reading body names as text |
| Identity | `me_email()` from the Supabase JWT | the email passed in as a parameter by the API |

Key facts:
- `activities.is_exco()` already includes admins, so admin is a subset of ExCo in Records and Activities. Only Inventory's admin and ExCo notions stand apart.
- Inventory takes the email as a parameter, not from the JWT. That is why it can't simply call the Records functions.
- `body_managers` is still read by sign-in, Inventory membership and the Drive function.

## Target

One definition each, in `records`: `is_admin()`, `is_exco()`, `can_do(body, cap)`. Every app calls these. The only hardcoded address left is a bootstrap admin row in `admins`.

## Steps

1. **Admin.** Add `lkcmedsoc@gmail.com` to `records.admins` (if wanted). Make `app.master_admin()` and the Edge Function read `admins` instead of the hardcoded string. Effect: one list of admins. Risk: low, as long as the row exists first.
2. **ExCo.** Make `app.is_super(email)` use the ExCo roster (a variant of `is_exco` that takes an email). Effect: Inventory superusers = ExCo + admins, matching Activities. Risk: anyone who is `sup` in Inventory today but not on the ExCo roster loses it. List them first.
3. **Per-body access.** Add `records.can_do_email(email, body, cap)`, the same logic as `can_do` but taking an email. Point Inventory's `can_edit_item` and Drive's sharing at it. Effect: role grants and group contact emails work in Inventory and Drive too. Risk: medium; Inventory matches bodies by name text, so map names to ids first.
4. **Retire `body_managers`.** After step 3, remove its readers (sign-in, Inventory membership, Drive), then the table. Risk: medium; check the Accounts tab still lists group accounts.
5. **Policies.** The ~47 RLS policies already call `is_admin`/`is_exco`, so they need no change, except to confirm none reference `body_managers` directly.

## Before step 2 and 4: checks to run

- Who is `sup` in `app.user_bodies` but not on the ExCo roster?
- Which functions or policies still mention `body_managers`? (`pg_proc` and `pg_policies` text search.)
- Does the Edge Function `api` need `admins` reachable by its service role? (It should.)

## Decisions for you

- Keep `lkcmedsoc@gmail.com` as an admin row, or only your own account?
- Should Inventory room "governors" stay as their own thing (recommended: yes, rooms are physical, not organisational), with only admin/ExCo/body checks shared?

## Step 3 scope (per-body access in Inventory and Drive) — read from the live database

Findings:
- `app.bodies` (Inventory's copy) matches `records.bodies` by name with no unmatched rows, so no id mapping is needed.
- Inventory already copies Records: `app.refresh_bodies()` rebuilds `emails_1` (contact emails), `emails_2` (`body_managers`) and `emails_3` (this year's roster) and keeps the permission columns. A trigger on `body_managers` runs it.
- The copy does NOT read `body_role_access`, so role boxes ticked in Records (Head, "Give access" etc.) have no effect in Inventory yet. Only 1 role row exists today.
- Drive sharing (`ensureExco`) reads ExCo contact emails plus `body_managers` on the ExCo body. `exco_from_roster.sql` emptied those managers, so ExCo roster people are not added to the Drive root any more. Today only contact emails are.
- `body_managers` still has 166 rows and is read by: `email_allowed` (sign-in), `activities.can_write_posts`, `accounts_*`, `refresh_*`, and Drive.

Proposed changes, smallest first:
1. Drive: build the ExCo editor list from the roster (people on the ExCo team, their emails) plus the ExCo contact emails, not `body_managers`. Small; fixes a real gap.
2. Inventory: add a fourth email source in `refresh_bodies`: people who hold a role with an ECA/inventory-relevant grant (`body_role_access`) and the Head of each body. Permissions stay "own inventory, rooms, child CCAs" as today.
3. Add `records.can_do_email(email, body, cap)` only if a caller needs a live check; the copy-based approach in 2 may make it unnecessary.

Not touched: room "governors" (`app.rooms.bodies`), item assignment text, Inventory's permission columns.

Risks: widening Inventory rights to role holders (needs a rule for which role boxes imply Inventory); the 5-minute cache in the api for group emails; `refresh_bodies` runs on every `body_managers` change but not on `body_role_access` changes, so a trigger is needed there.

## Status (2026-12-09)
Done and live: step 1 (one admin list, `records.admins`), step 2 (Inventory superuser = admin or ExCo body), Inventory role box and alternate emails,
and Inventory's copy of bodies replaced by a live lookup (`sql/inventory_live_bodies.sql`; `app.bodies` is a view, `app.bodies_old` is the old table, drop it when happy).
Left: step 4 (retire `body_managers`: still read by sign-in, post-writing in Activities, the Accounts tab, Drive and Inventory's manager rule) and the Drive fix (ExCo editors from the roster).
