# Handover: Records database and Records app

This is for the next agent working on the LKCMedSoc **Records** database and the Records web app (`records/`). It covers what was built on 2026-12-06, the state it was left in, the rules to follow, and what is still open.

The work is committed and pushed as `fe433ef` on `main`. Every SQL file listed below has been applied to the live database.

---

## 1. Rules you must follow

- **Never commit personal data.** The repo is public, so no student names, matric numbers, emails or class lists in the repo. Load personal data into the database with the Supabase MCP `execute_sql` tool, and keep any working copies in your scratchpad only. Placeholder matrics starting `NOMATRIC-` are fine for alumni.
- **Batch your pushes.** Vercel has a deploy limit, so hold pushes and push in batches. Push only when the user asks.
- **Leave other sessions' work alone.** The working tree holds a lot of it, uncommitted: `activities-site/`, `site/`, `policy-*`, `tools/drive-templates`, `tools/workplan`, `supabase/functions/drive`, and some `sql/` files (`activities_v2`, `drive_*`, `student_group_level`, `ay2021_2122_roles`). Don't commit it with your work. Before pushing, check that each piece is safe to publish (`ay2021_2122_roles.sql` may contain role data).
- **Election Committee is on hold.**
- **Ask before decisions the user hasn't made.** The user is terse and decides quickly. Show them the choice.

## 2. Where things live

| Thing | Where |
|---|---|
| Database | Supabase project `brwdgbitxisadwbuwbdi`, schema `records` (some functions in `activities`) |
| Records app | `records/`, plain JS, no build step. Run it locally with the `records` launch config (`python3 -m http.server 8765 --directory records`), then sign in in the browser pane. The user has to sign in themselves. |
| Main app code | `records/app.js` (tabs, ExCo view, admin tools), `records/accounts.js` (People tab and side panel), `records/manage.js` (Manage body), `records/lib.js` |
| SQL sources, in run order | `accounts_admin.sql` → `ay_handover.sql` → `body_access.sql` → `enrolment.sql` → `report_card.sql` → `exco_from_roster.sql` |

The browser caches the app's JS. After an edit, fetch the changed files with `{cache:'reload'}` and reload the page.

## 3. Student status and class year

Status and class year are worked out from the school's student lists for each year. Nobody types them in.

- **`records.enrolment(ay, matric, level)`** holds about 7,700 rows, one for each student on each year's list, from AY13/14 to AY26/27. `level` is the year of study, and is null where that year's list has none.
- **`records.enrolment_lists(ay, levels[], source)`** records which years of study each year's lists cover:
  - AY13/14 covers Year 1 only.
  - AY14/15 to AY16/17 cover Years 1–2, 1–3 and 1–4.
  - AY22/23 has no Year 2 list.
  - Every other year covers Years 1–5.
- **Statuses are only Active, Absent and Graduated.** There is no "Dropped Out" and no "LOA" status. The rules:
  - On the newest list → **Active**.
  - Last listed in Year 5 → **Graduated**. Class year = the end year of that AY.
  - Otherwise → **Absent**, with `absent_from` set to the first later year whose lists would have included them.
  - If an absent student comes back, the years they missed show as **"LOA"** in their timeline. No reason is ever recorded. The user was explicit about this.
- **Class year** = AY end year + 5 − year of study.
- **`records.student_years(matric)`** returns the timeline plus status, grad_year and absent_from. **`records.recompute_students(apply)`** writes them, and should return 0 changes now.
- **`annual_sync(rows, base_year)`** is the yearly update in ExCo view > Years. It backs up the students table, adds new students, saves that year's lists, recomputes everyone, and logs status changes to `student_changes` as `yearly update`.
  - `base_year` is the year the AY starts (2027 for AY27/28).
  - A rehearsal of AY27/28 inside a rolled-back transaction gave sensible results.
- **All student `notes` were cleared** with the user's approval. A `students_backup` was taken first.
- **Known gap:** one student on the AY lists is not in `records.students` and was not added. Ask the user before adding them.

## 4. ExCo view after the reorganisation

Main tabs:
- **People** (all of ExCo) is for accounts and status. Its side panel shows the student's record, their account, access to bodies, years on the student lists, a summary of positions with an "Open report card" button, and recent changes.
- **Report card** (all of ExCo) searches by name, preferred name or matric through `records.report_card_search(q)`, alumni included, then calls `records.admin_report_card(m)`. Both functions check `activities.is_exco()`.
- **Year directory** (admins only) shows `roster_view` for one year:
  - grouped House → Year → ExCo → Committee → Student groups (`level = 'CCA/Project'`, with each student group under its parent committee);
  - one collapsible `<details>` per body;
  - filter by body or kind of body, sort by position, name or house, and Export CSV.
- **ExCo team** is the ExCo roster editor.
- **Years** opens and finishes years. Admins also see "Yearly student-list update" (the old Annual sync) here.

The **Admin tools** dropdown has:
- **Access**: records admins and the sign-in allowlist.
- **Positions**: points and title templates.
- **Email groups**: copy-paste lists for the Google Groups.

The old "Import old data" tool was removed, because it wrote statuses and notes the new model rejects.

## 5. Who counts as ExCo, and body access

- **`activities.is_exco()`** is true for admins, and for anyone on the ExCo team roster in `records.exco_year()`, the newest open year that has an ExCo team entered. There is no separate ExCo access list any more; the user chose this. The 7 old list entries were deleted, and the deletions are logged in `records.access_log`.
- **Handover:** enter the new ExCo team in the new year. The outgoing ExCo lose their access at that moment.
- **The user accepted the trade-off** that any ExCo member can make someone else ExCo by adding them to the ExCo team.
- **ExCo get every box on the ExCo body** through `can_do` and `can_edit_body`. This covers the team, page, contact email, events and spending.
- **Body access boxes** (`body_access.sql`, first applied 2026-12-06):
  - `body_managers` has six boxes: `can_page`, `can_team`, `can_contact`, `can_events`, `can_spend` and `can_appoint`.
  - Existing managers had every box ticked; new people start with none.
  - Top leaders of a body in an open year get everything automatically.
  - Policies and functions now call `cap_<box>()` instead of `can_edit_body()`.
- **The app has no `is_exco` from the server.** `whoami` doesn't return it; the app gets it from `records.accounts_ok()`.

## 6. Checked on screen (signed in as an admin)

- Year directory: grouping, collapsing, the body filter, and opening a report card from a matric number.
- Report card name search.
- People panel: the years timeline, the positions summary and "Open report card", and access to bodies.
- Years, with the update section.
- The Access tool.
- ExCo team showing 7 members.

The database checks covered:
- a non-admin ExCo member gets every box on the ExCo body;
- an ordinary student gets none and cannot use student search;
- all 7 ExCo pass `is_exco()`.

## 7. Not checked, or still open

- **Signed in as a non-admin ExCo member.** No screen was checked this way; only the database checks were done.
- **The live site after this push.** The Vercel deploy of `records/` wasn't checked.
- **`activities-site/`.** Its uncommitted changes may expect `body_access.sql`'s `my_caps` and `cap_*` functions, which are now live. They haven't been tested against them. (`activities-app/`, the React rebuild, was deleted on 2026-12-11.)
- **The Manage body tab.** ExCo members who lead no other body no longer see it. Before, the old ExCo list entries gave it to them, but it never listed the ExCo body anyway, so nothing they used is lost.
- **Year directory permissions.** It is admin-only because `roster_view`'s permissions weren't changed. Opening it to all of ExCo would need that view's permissions checked.
