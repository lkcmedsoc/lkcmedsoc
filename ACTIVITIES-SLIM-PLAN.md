# Activities slim-down plan (2026-12-11)

Decisions made with the user:

- **Keep `activities-site/`** (live at activities.lkcmedsoc.com). **Delete `activities-app/`** (the React rebuild).
- **Docs are the record.** Supabase keeps only what the website, RSVP and check-in need, plus simple budget totals.
- **Budget:** planned and spent amounts per activity, split by category, with funding by source. A Treasurer overview belongs in a **separate dashboard** (a later task), not in the activities app.
- **Drop** claims, the change log and all the old approval and finance machinery.

Supabase project: `brwdgbitxisadwbuwbdi`, schema `activities`.

## 1. What stays

**Tables kept:** `activities` (slimmed), `sessions`, `rsvps`, `checkins`, `event_secrets`, `posts`, `post_photos`, `post_categories`, `house_cup_*`, `policy_*`, `issues`, `issue_notes`, `feedback`, `meetings`, `suggestions`, `suggestion_log`, `drive_templates`, `drive_sync`, `drive_folders`, `doc_types` (the Drive function uses these), plus `_preview_approved` and `_preview_covers`. The user still has to review the preview. Don't touch these two.

**Columns kept on `activities.activities`:** id, ay, body_id, kind, title, description, status, start_date, end_date, start_time, end_time, when_text, venue, visibility, team_only, public_summary, cover_url, photos_url, slug, featured, takes_rsvp, rsvp_open, rsvp_capacity, rsvp_deadline, guest_rsvp_open, guests_erased_at, drive_folder_id, drive_folder_url, submitted_at, created_by, created_at, updated_by, updated_at.

**Columns dropped:** audience, expected_pax, scale, is_fop, medical_related, funding_pots, sao_funding_amount, has_sponsors, ticketed, has_guest_of_honour, workplan_variation, safety_risk, reputational_risk, has_participant_list, external_guests, injury_risk, significant_injury_risk, has_prizes, community_engagement, sphere_event_id, in_annual_workplan, sao_type, guests_text, participants_text, committee_applying, committee_size, committee_reason, budget_club, budget_school, budget_other, midyear_note, final_note, sao_remarks, workplan_sn.
Before you drop a column, check whether a kept DB function, view or the main site uses it: `scale`, `sao_type` and `sao_funding_amount` feed `activity_track` and `activity_list.track`. Rewrite those to work without the column, or tell the user and keep the column.

## 2. Tables dropped

allocations, applications, approvals, approver_roles, budget_lines, spending_entries, spending_caps, pots, rams_rows, rams_library, timelines, checklist_items, publicity_items, publicity_channels, inventory_drafts, claims, change_log. Also drop every function and trigger that only serves them, including `log_change` and its `log_*` triggers on every table (posts included), `finance_lock_guard`, `refresh_checklist`, `submit_activity`, `decide_step`, `submission_blockers`, `required_docs`, `uses_funds`, `sao_funding`, `set_allocations_bulk`, `spending_keeps`, `confirm/dismiss_inventory_draft`, `decide_application`, the `*_approver` functions, `unlock_accounts` and `finance_locked`. Also remove the publicity and checklist inserts in `events_after_ins` and the pots code in `activities_before`. `budget_categories` is replaced (see 3).

Before dropping anything, export the dropped tables' rows **and the dropped columns** (id + column values) to `sql/backups/activities-slim-2026-12-11/*.json`.

## 3. New budget (simple)

- `activities.budget_categories`: rebuild as (name, kind `'spend'|'income'`, ord). Spend categories come from the existing 15 rows. Trim them to about 8 plain ones if they overlap, and list your trims for the user. Income categories come from the old `pots` names: MedSoc Fund, Subscription Fees, SAO Grant, SAG, SWC, Sponsorship.
- `activities.budget(activity_id, category, planned numeric, spent numeric, note, updated_at, updated_by)` with primary key (activity_id, category).
- RLS: read for ExCo or the activity's event team; write for ExCo or the event team while the year is open. Reuse `is_exco()`, `can_see_activity()`, `is_event_team()` and `records.ay_open()`.
- View `activities.budget_overview`: one row per activity (ay, committee, body, title, status) with planned and spent totals split by spend and income. This is ready for the separate Treasurer dashboard later.
- Seed: for activities that had budget_club, budget_school or sao_funding_amount, insert matching `planned` income rows (Subscription Fees, SAO Grant, …) before those columns are dropped.
- activities-site: on the activity page, replace the old budget, spending and finance sections with one small "Budget" card. It is a table of categories with Planned and Spent inputs, plus income rows, totals and a link to the Drive budget sheet.

## 4. activities-site changes

- Remove these tabs and their code: **Review, Approvers, To do, Finance** (`finance.js`, and whatever `waiting.js` and `detail.js` hold for approvals, checklists, publicity, RAMS and spending).
- Remove every read or write of a dropped table, column or function. Grep the files for each name.
- Keep Activities, Documents, Events, House Cup, My events and Write-ups working.
- Update `activities-site/menu.json` if it lists removed tabs. If `shared/menu.json`, `records/menu.json` or `gazette-site/menu.json` link to the removed tabs, update those too.

## 5. Other code

- `site/src` (main website), `supabase/functions/drive`, `gazette-site` and `records`: grep for every dropped name and fix whatever uses one.
- Delete the `activities-app/` folder. Remove it from README.md, `site/ISR-WRITES.md` (Vercel project list) and HANDOVER-records.md. **Deleting the Vercel project itself is for the user.**

## 6. Order (the live site must not break)

1. Export backups. Create the new budget tables and view, and seed them. Stop the auto-fill of checklist and publicity rows. This is safe while the old code is live.
2. Change the code in activities-site, site and the other apps. Build the site: `cd site && npm run build`. Serve activities-site locally and check every tab loads with no console errors.
3. Commit locally. **Do not push.** The user batches pushes because of the Vercel limit.
4. Write all drops into `sql/activities_slim.sql`. **Don't run the drops.** Run them only after the user has pushed and the deploy is live, because the live activities-site still reads the old tables until then.

## Later (not this task)

- Treasurer dashboard: an overview of `budget_overview` filtered by year, committee and status. Decide where it lives.
