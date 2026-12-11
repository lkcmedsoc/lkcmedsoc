# Drive folders for activities

Every activity gets its own folder in **lkcmedsoc@gmail.com's own Google Drive** (not the NTU shared drive). The site copies in the templates the activity needs. The folder is the record: nobody types document links into the site. The Paperwork tab and the Documents page read the folder.

## What it is for

- `supabase/functions/drive/index.ts`, a Supabase Edge Function called `drive`. It signs in as lkcmedsoc@gmail.com with a refresh token.
- The site calls it after an activity is created, after **Edit details** is saved, and when someone presses **Set up Drive folder / Fill in missing documents** on the Paperwork tab. It only fills in what is missing and never deletes, so running it twice is harmless.
- It checks the caller's sign-in, then `activities.can_work_activity`, the same rule as the rest of the site.
- Other calls: `folder_files` (the Paperwork list), `folder_edits` (the Documents page), `remap_templates` (ExCo), `search`, `writeup` (ExCo, Gazette drafts).

## Folder layout (under the `Activities` folder)

- Student group: `<Committee> / <Group> / <AY> / <Activity title>`
- Committee's own activity: `<Committee> / <AY> / <Activity title>`
- `Houses / <House> / <AY> / ...`, `Years / <Year> / <AY> / ...`, `ExCo / <AY> / ...`
- If the title, body or AY changes, the activity's folder is renamed or moved to match.
- Each activity folder gets copies of the standard documents (A1 Proposal, A2/B2 Budget and accounts, B1/B4 Closing report). A copy is skipped if a file with the same name is already in the folder. The `{{TERM}}`, `{{AY}}`, `{{ACTIVITY}}`, `{{DATES}}`, `{{VENUE}}` placeholders are filled in on Google Docs and Sheets copies; Word files are copied as they are.
- `activities.drive_templates` says which template file each document code is copied from (ExCo can edit the rows).

## Ownership and sharing

- **Our account owns everything the site makes.** Folders and copies are created by lkcmedsoc@gmail.com, so they outlive any student's account. Every folder and copy has "editors can share" turned off, so only our account controls access.
- Files a student adds to a folder are **theirs**: they belong to that student's account and disappear if the account does. The Paperwork tab marks them ("Made by a team member"). Keep work in the documents the site made.
- Sharing (no notification emails): every ExCo account (from Records) is an editor of the `Activities` folder. Missing accounts are added on each run; **no one is removed automatically**, so at handover remove outgoing ExCo by hand in Drive. The committee, group, house or year contact email is an editor of its level folder. The activity folder can be shared by link (`DRIVE_LINK_ROLE`, default `writer`; or `reader` / `none`).

## Setup, step by step

1. In lkcmedsoc@gmail.com's Drive, make the folders `Activities` and `TEST Activities`, and copy the whole Templates folder (so the copies belong to this account).
2. Google Cloud console (project "LKCMedSoc Inventory"): **APIs & Services > Enable APIs**: Google Drive API, Google Docs API, Google Sheets API.
3. **OAuth consent screen**: set the publishing status to **In production**. A token from a test-mode app expires after 7 days.
4. **Credentials > Create OAuth client ID**: type Web application, authorised redirect URI `https://developers.google.com/oauthplayground`. Note the client ID and secret.
5. Open https://developers.google.com/oauthplayground. Settings (gear): tick **Use your own OAuth credentials** and enter the client ID and secret. Authorise the scope `https://www.googleapis.com/auth/drive`, sign in as **lkcmedsoc@gmail.com**, then **Exchange authorization code for tokens** and copy the refresh token.
6. Supabase dashboard > Edge Functions > **Secrets**:
   - `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`
   - `DRIVE_ROOT_ID` = the ID of `TEST Activities` while testing (the last part of the folder's URL)
   - `DRIVE_TEMPLATES_ID` = the ID of the copied Templates folder
   - optional: `SITE_URL` (default `https://activities.lkcmedsoc.com`), `DRIVE_LINK_ROLE`
   - remove `GOOGLE_SA_KEY` and `DRIVE_ID` (no longer used)
7. Deploy: `supabase functions deploy drive --no-verify-jwt --project-ref brwdgbitxisadwbuwbdi`. The function checks the sign-in itself, like `api`.
8. Sign in to the site as ExCo, open **Documents > ExCo tools** and press **Re-link templates**. It matches template names in `DRIVE_TEMPLATES_ID` against `activities.drive_templates` and reports anything it could not match.
9. Test on one activity (Paperwork tab > **Set up Drive folder**). Then change `DRIVE_ROOT_ID` to the real `Activities` folder.

Run `sql/activities_slim.sql` only after the new site is live and the function is deployed. It drops `checklist_items` and `drive_folders`.

**Never put secrets in this public repo.**

## Checking it

- Paperwork tab: the box at the top shows the folder path and any warning from the last run. "Drive is not connected yet" means the secrets are missing.
- Supabase > Edge Functions > `drive` > Logs show each Drive error in full.
- Documents page "Last edited" shows the newest file directly in each activity folder.
