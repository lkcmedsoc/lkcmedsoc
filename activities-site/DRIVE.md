# Drive folders for activities

Each activity gets its own folder in the **MedSoc shared drive**. The site copies in the templates that activity needs and keeps the links on the Paperwork tab and the **Documents** page.

## How it works

- `supabase/functions/drive/index.ts`, a Supabase Edge Function called `drive`. The site calls it after an activity is created, after **Edit details** is saved, after ExCo sets the status to Approved, and when someone presses **Set up Drive folder / Fill in missing documents** on the Paperwork tab. It only ever fills in what is missing. It never deletes, so running it twice is harmless.
- It checks the caller's sign-in and then `activities.can_work_activity`, the same rule the rest of the site uses.
- Folder layout under the `Activities` folder:
  - Student group: `<Committee> / <Group> / <AY> / <Activity title>`
  - Committee's own activity: `<Committee> / <AY> / <Activity title>`
  - `Houses / <House> / <AY> / …`, `Years / <Year> / <AY> / …`, `ExCo / <AY> / …`
  - If the title, body or AY changes, the activity's folder is renamed or moved to match.
- Templates: the table `activities.drive_templates` maps a document code (A1, A2, …) to a template file ID. `convert_to` turns an Office file into a Google Doc, Sheet or Slides on copy. SAO forms are copied as Word files. ExCo can change a row to swap a template (no code change needed). Every form the activity needs is copied when it is set up, closing ones included. Several checklist items share one file (B1 and B4 are the closing report; A2 and B2 the budget-and-accounts sheet), so each file is copied once. Placeholders like `{{TERM}}` (14th for AY26/27), `{{AY}}`, `{{ACTIVITY}}`, `{{DATES}}` and `{{VENUE}}` are filled in on each Google Docs/Sheets copy; Word files are copied as they are. The sorted masters and a "0 Start here" guide are in the shared drive's `Templates` folder.
- Sharing (no notification emails are sent):
  - **ExCo**: every ExCo account (ExCo body managers plus the ExCo contact email) is an editor of the `Activities` folder, so ExCo can edit everything. Missing accounts are added on each run. **No one is removed automatically**, so at handover, remove outgoing ExCo by hand: shared drive → `Activities` → Share.
  - **Committee folder**: the committee's contact email is an editor.
  - **Group, House or Year folder**: its contact email is an editor.
  - **Activity folder**: anyone with the link can edit (`DRIVE_LINK_ROLE`, default `writer`; or `reader` / `none`). The link appears only to people who can see the activity on the site, and the Paperwork tab has **Copy link for your team**.
- Tracking in the database: `activities.drive_folder_id/drive_folder_url`, `checklist_items.drive_file_id/doc_url`, `activities.drive_sync` (last run, warnings, folder path), and `activities.drive_folders` (cache of the level folders, service role only).

## Accounts

- The shared drive belongs to NTU's Google organisation, not to a person, so it survives graduations. Keep **at least one role-based NTU account that doesn't graduate as a Manager**, alongside `lkcmedsoc@gmail.com`. Otherwise, if NTU tightens its rules on outside accounts, nobody on the MedSoc side can manage the drive.
- The function signs in as a **Google service account** that is a *Content manager* of the shared drive. The templates it copies are in the shared drive's `Templates` folder, so being a drive member is enough.
- Fallback, if NTU won't let the service account join: use a refresh token for `lkcmedsoc@gmail.com` (already a Manager). Set the three `GOOGLE_DRIVE_*` secrets below instead of `GOOGLE_SA_KEY`. Its OAuth consent screen must be **In production**, because a token from a test-mode app expires after 7 days.

## One-time setup

1. Google Cloud console, project "LKCMedSoc Inventory" (670485583889): **APIs & Services → Enable APIs**: turn on **Google Drive API**, **Google Docs API** and **Google Sheets API** (Docs and Sheets fill in the copies).
2. **IAM & Admin → Service accounts → Create**. Name it e.g. `medsoc-drive`; it needs no roles. Then **Keys → Add key → JSON** and keep the file safe. **Never put it in this repo, which is public.**
3. In the shared drive: **Manage members** → add the service account's email (`…@….iam.gserviceaccount.com`) as **Content manager**.
4. Templates: done 2026-11-22. A sorted copy is in the shared drive under `Templates` (`1i5o-v74xcEGTiStXGK1Y0ZlUGUEyTYkp`), with a "0 Start here" guide. The service account reads it as a drive member, so no separate sharing is needed. The old Templates folder in lkcmedsoc's My Drive is no longer used.
5. Done 2026-11-22. The shared drive is `LKCMedSoc` (id `0AIZVEtVCQ5rpUk9PVA`). Top-level folders:
   - `Activities` `1mbMS4q-646uR5C8nycbtxfYPIwlnkODy`
   - `TEST Activities` `1M9Uqwt9WIsOH0jcP6dxLj6RL2W2zKQid`
   - also `Meetings`, `Finance`, `Agreements`, `Handover`, `Working Files`, and a `README: what goes where` doc. `Templates` holds the sorted copies.
   - In **Shared drive settings**, turn on "Allow people who aren't shared drive members to access files". It was off on 2026-11-22, and without it the committee, group and link sharing all fail.
6. Supabase dashboard → Edge Functions → **Secrets**:
   - `GOOGLE_SA_KEY` = the whole JSON key file contents
   - `DRIVE_ROOT_ID` = the `TEST Activities` ID while testing, then the `Activities` ID
   - `DRIVE_ID` = `0AIZVEtVCQ5rpUk9PVA` (the shared drive; used for the Documents page's "last edited")
   - optional: `SITE_URL` (default `https://activities.lkcmedsoc.com`)
   - optional: `DRIVE_LINK_ROLE` = `writer` (default), `reader` or `none`
7. Run `sql/drive_integration.sql` in the SQL editor (safe to run again).
8. Deploy: `supabase functions deploy drive --no-verify-jwt --project-ref brwdgbitxisadwbuwbdi`. The function checks the sign-in itself, like `api`.

## Checking it

- Paperwork tab: the box at the top shows the folder path and any warning from the last run. A warning such as "Could not share with anyone with the link" means NTU's drive settings block link sharing. Then set `DRIVE_LINK_ROLE=none` and rely on the body accounts.
- Supabase → Edge Functions → `drive` → Logs show each Drive error in full.

## Existing activities

Open the activity's Paperwork tab and press **Set up Drive folder**. Documents that already had a link typed in keep it, and only the empty ones get template copies. The old Documentation Drive is left as it is.
