# Terminology plan

Status: decided with the user on 2026-12-16. Nothing in this plan is applied yet except the drill-down picker (uncommitted, in `inventory-site/index.html`). Revised the same day after an Opus audit (section "Audit changes" at the end).

## Locked terms

| Concept | Word | Notes |
|---|---|---|
| Any bunch of people | **body** | ExCo, committee, student group, house, year level. The one umbrella word, everywhere members see text. |
| One kind of body | **student group** | Only the specific kind. Keeps `/student-groups` and the "Student Groups" menu. |
| Who owns a container or item | **owner** | Always a body. Not "holder", not "assignee". |
| A physical space | **room** | Unchanged. |
| Anything that holds items or other containers | **container** | Replaces "place", "location", "storage location", "box", "cabinet", "shelf", "locker", "column" as generic words. Cabinet, shelf, locker stay as everyday names for particular containers. |
| A container built into the room | **fixture** | A flag, not a kind. A fixture may or may not hold items (the `holds` flag): a wall cabinet is a fixture and a container; a TV or pillar is a fixture and not a container. |
| A tracked object | **item** | Replaces "thing" and "piece". |
| Item standing in the room, in nothing | **Directly in the room** | Kept as is. |
| Item with no container | **Needs a home** | Kept as is. |

Hierarchy: `Room › Container › Container › item`, for example `Student Lounge › SL Glass Cabinet › Lower Shelf › Blood pressure cuff`.

An item that holds other items (a toolbox with spanners) is a container too. It is one record with two roles (see "Item or container" below).

## Out of scope

- Lockers assigned to individual people (not to a body). The user wants this as a separate app later. Do not design terms around person-assignment. The code that allows it stays untouched for now.
- "Group" as a layout or verb: `groupByPlace`, `buildGroups` ("grouped by place"), Policy version groups, the credit-hour sums in Activities and Gazette, CSS (`form-group`, `role="group"`, Tailwind `group`, OTP boxes). Leave alone.

## Pass 1: wording only (no schema, no behaviour change)

### 1a. "Group" rewording
- "group" meaning any body becomes **body**: Activities `docs.js` ("Group" column, "All groups", "Search activity or group"), `activities.js` ("Group or committee"), `access-hint.js` ("Ask your group leader", copies in `policy-site/`, `records/`, `activities-site/`, `gazette-site/`), Records `manage.js` ("This kind of group has no…", "Access follows…"), the home search hint and "Search people by name, title or group" in `site/src/plasmic-init-client.tsx`, README ("what each group owns"), DESIGN.md ("Committee and group colours").
- "group" meaning a student group becomes **student group**: Plasmic display names ("Group page hub (one group)", "Widget: group page write-up", "Widget: group social icon", "Group address", "Start with recruiting groups only"). SITEMAP.md "All groups (committees and CCAs)" is wrong, since committees are not student groups.
- "group Gmail / group email" becomes **body Gmail / body email**: the `signin.js` copy (identical in five apps, `tools/sync-shared.mjs` may manage it), Inventory index.html sign-in lines, Records "Group email", "Through the group's email", PERMISSIONS-PLAN.md, HANDOVER-records.md ("Email groups" means Google Groups, keep that distinct).
- Rename misnamed variables: `groups` in `site/src/app/layout.tsx` and `embed/header/page.tsx` are committees.
- Do **not** rename the Plasmic component names themselves (`GroupsHub`, `GroupPageHub`, …): they are referenced by published Studio pages. Only change `displayName` and descriptions, and check with the user before touching any published page.

### 1b. Inventory UI wording
- "place", "location", "storage location", "box" (as a generic), "Specific location", "Where is it kept?" become **container**, except everyday names of particular containers.
- Form field label: **"Kept in"** (replaces "Where is it kept?"). Done in the picker.
- "Container inside it (optional)": keep `#boxRow` and `#mBox` (hidden). The picker saves through them (`selectPlace`, `resolveBoxPath`, save). Do not delete them; only the visible label text can change.
- "Owning body" becomes **"Owner"** in filters and headings; "Any body" placeholder becomes **"Any owner"**; "Search by item, body, room or person" becomes "Search by item, owner, room or person". Confirm each against how it reads in context.
- "owner / holder / assigned / assignee" in the UI become **owner**. The person-locker case keeps its current wording until it moves out.
- "thing" / "piece" in UI text becomes **item**.
- "No place yet" (container-less card header) and the like follow the container rule.
- Update Help text, empty states, toasts, aria-labels, table-view headers, the Activity log text, the Move dialog and the 3D map labels.
- Docs: README, SITEMAP, DESIGN.md, PERMISSIONS-PLAN.md, HANDOVER-records.md, `inventory-site` comments that are user-facing.

### 1c. "Specific location" field
Retire for new items. Show `#mLocGroup` only when the item already has text in it (the existing `syncLocDetail` already hides it when empty and containers exist; remove the "Specific location" label for the no-containers case or relabel as "Extra detail").

## Pass 2: the picker (done, uncommitted)
Drill-down "Kept in" picker in `inventory-site/index.html`: top-level containers first, tap one with containers inside to open the next level, "Keep it in X" row at the top of each level, breadcrumb, search, opens at the current choice. It reads the hidden `<select id="placeBtn">` for choices and rules, so permissions are unchanged. Listeners are in capture phase because modal dialogs stop click propagation.
Follow-ups in this pass:
- Rename labels and identifiers in the picker to container wording (`placePick`, `placePanel`, `ppPath`, …) only if Pass 3 does not already cover it.
- Not done: "New container here" row (the old form could not create by typing either).
- Not done: the Move dialog has a similar long list; apply the same picker.
- Items that hold things appear as containers in the tree; "Inside an item" only lists items with nothing in them yet.

## Item or container
`app.things` already stores items and containers together (`kind = 'place'` marks containers). `sql/merge_items_places.sql` and `items_have_codes.sql` made every item carry a code. An item becomes a container the first time something is stored in it (server side, `CONVERT_ITEM_TO_PLACE`). The picker's separate "Inside an item" row is a leftover of the split; once items that hold things show in the main tree it only needs to list items that hold nothing yet.

## Pass 3: align code and database names (separate, later)
Do not mix with Pass 1.
- Database: `app.things` stays. `app.locations` (a view over `kind = 'place'`) becomes `app.containers`, with a compatibility view `app.locations` left in place until every deployed client has moved. About 90 references in `sql/` (`app.locations`, `loc_code`).
- App: `locations`, `locCode`, `locMap`, `loc_*` helper names (about 290 references in `inventory-site/index.html`). Server API payload names (`CONVERT_ITEM_TO_PLACE`, "place" in request fields) need a compatibility period because the site and API deploy separately and Vercel pushes are batched.
- Order: add the new view, deploy code that reads both names, switch, then drop the old view.

## Verification
- Grep each retired word across `inventory-site`, `site/src`, `records`, `activities-site`, `gazette-site`, `policy-site`, `shared`, `*.md` and confirm only intended leftovers remain (list them).
- Syntax-check inventory scripts (`node --check` on extracted script blocks).
- Open the Add/Edit form, Move dialog, Table view, Activity log, Help and the 3D map picker in the browser pane and read the copy.
- Do not publish Plasmic Studio pages; the user publishes.
- Pushes are batched (Vercel limit); hold the commit until the user says to push.

## Open points for the auditor
1. Is "container" correct for the 3D map objects (sofa, pillar, table, TV)? They are fixtures or items, not containers.
2. Is the Pass 1 / Pass 3 split safe, or does Pass 1 wording require anything in the database?
3. Anything in `sql/` or the API surfaced to users (error messages from SQL functions) that carries retired words?
4. Is "owner" safe, given Records already uses "owner" or "holder" in a different sense?

## Audit changes (Opus audit, 2026-12-16)

Decisions from the user: fixtures keep **"Assigned to"** (current wording, with the note that fixtures belong to the school); everything else is **owner**. "Ask your group leader" may read as "body leader".

Fixed already in the picker: it now remembers the exact container chosen (`pickedBox`), so two same-named shelves in one cabinet no longer collide and names containing `>` or `›` no longer split. Save uses `resolveBoxPath`. Focus moves into the list when drilling in, Escape returns focus to the field, `aria-controls` is set, disabled rows ignore clicks.

Plan corrections:
- **Pass 1 is not wording-only.** About 25 error messages live in live database functions (`save_location_core`, `bulk_edit`, `delete_location_core`, `share_location`, and others) and use retired words. 31 `app.*` functions read `app.locations`, and most are not stored in the repo. First dump the live function definitions into `sql/`, then add a Pass 1 SQL file that patches the messages. The view also writes the text `Not storage` (`sql/room_layout_drop.sql`).
- **Do not rename the view to `app.containers`.** It covers every `kind='place'` row, including pillars, TVs and sofas. Name it for what it holds, or filter on `holds`. A compatibility view needs its own INSTEAD OF trigger (`locations_view_write`), `app.loc_obj(app.locations)` blocks dropping the old one, and plpgsql bodies are not dependency-tracked, so scan every function body before dropping anything.
- **Never rename:** `?loc=CODE` (printed QR labels); the activity-log field keys `body`, `location`, `locCode` (change the labels in `AUDIT_FIELDS`, not the keys); `payload.location` and `permissions.requireLocation` in the API; the `teColOrder` column keys `place` and `location` in localStorage; compared data values `Communal`, `Not storage`, and the kinds `body`, `communal`, `person`, `none`.
- **Replace with care:** "All locations" / "Location: all locations" on the scope chip become **"All rooms"** (not containers); `location.href` and `location.origin` are the browser's own object; `placeSearch`, `placeholder`, `box-shadow`, `checkbox` are code or CSS; "Suggestion box" is a product name; "thing" also appears inside "something" and "nothing"; Records `holders` are people in roles.
- **Shared files:** edit only `shared/*` and run `node tools/sync-shared.mjs` (`--check` passes today). `signin.js` has 7 copies (site/public, records, activities, feedback, gazette, policy, inventory) and `access-hint.js` has 6 (feedback-site and inventory-site were missing from the list above).
- **Pass 3 needs a compatibility window:** the API must accept both `CONVERT_ITEM_TO_PLACE` and the new names, and both `location` and any new payload name, before the site switches, because Vercel pushes are batched.
- **Order:** commit the picker before Pass 1 edits the same file. Pass 1's SQL message patch and the site deploy are independent.

## Pass 1 status (2026-12-16)
Done, uncommitted: shared sign-in and access-hint copy (synced to all apps); Inventory UI strings (container, Kept in, Owner, All rooms, item); Records, Activities copy; Plasmic display names and hints in `site/src/plasmic-init-client.tsx`; README, SITEMAP, DESIGN, PERMISSIONS-PLAN. Written but NOT applied to the database: `sql/wording_container_messages.sql` (23 message patches, all 23 old messages verified present in the live functions).
Left alone on purpose: the room-file help text (it names the JSON keys `things` and `_places`); code comments; the `groups` prop on Header/layout.tsx; "Email groups" in Records (Google Groups); `ACTIVITIES-SLIM-PLAN.md` (has the user's own uncommitted edits); table paste hint "name, details, quantity, location, container, photo link".
Still to do: dump the rest of the live `app.*` functions into `sql/` (only the message patch is written); Pass 3.

## Live database snapshot (2026-12-16)
`sql/live_app_functions_2026-12-16.sql` (90 functions, 42 touch locations) and `sql/live_app_schema_2026-12-16.sql` (tables, views, triggers, indexes, RLS) are reference copies of the live `app` schema. Findings that matter for Pass 3:
- `app.things` is the one real table; `app.items` is a view of it `WHERE NOT fixture`, so it also contains every non-fixture container. `app.locations` is a view of `kind = 'place'`, with the INSTEAD OF trigger `locations_view_write`.
- There are no RLS policies in `app`; RLS is on and access goes through the functions.
- `app.items_old`, `app.locations_old` and `app.items_location_backup_20261202` are leftovers from before the merge and can be considered for removal separately.

## Pass 3 status (2026-12-16)
**Stage 1 (database names) is APPLIED to the live database** (`sql/pass3_stage1_containers.sql`; rollback `sql/pass3_stage1_rollback.sql`, then re-run `live_app_functions_2026-12-16.sql`). It ran as one transaction after checking every function still matched the snapshot. Changes: view `app.locations` -> `app.containers` (no compatibility view: nothing outside `app` used it; the API goes through functions), `app.items.loc_code` -> `container_code`, `things.kind` `'place'` -> `'container'`, 15 functions renamed (`save_container`, `delete_container(s)`, `share_container`, `review_containers`, `containers_for_client`, `container_label`, `container_obj`, `new_container_code`, `convert_item_to_container`, `flip_item_to_container`, ...), all 48 affected function bodies rewritten.
Checked afterwards: `get_data` items and locations output and `export_all` are byte-identical to before (md5), 301 containers and 967 items, function count 90, and the new snapshot `sql/live_app_functions_after_pass3_stage1.sql` matches the live md5 for every changed function. `sql/live_app_schema_2026-12-16.sql` updated by hand.
**Not changed (stage 2, only if wanted):** what the site and API send each other: action names (`SAVE_LOCATION`, `CONVERT_ITEM_TO_PLACE`, ...), JSON keys (`locations`, `locCode`, `location`, `canPlace`, `requireLocation`), audit-log action text (`LOCATION_SAVE`), `can_place`/`check_placement`, the `legacy_location` column and the `?loc=` QR parameter. These need a dual-accept window because site and API deploy separately.

**Stage 2a (applied to the live DB 2026-12-16, `sql/pass3_stage2a_accept_both.sql`):** `app.api` accepts the new action names (`SAVE_CONTAINER`, `CONVERT_ITEM_TO_CONTAINER`, `SAVE_CONTAINERS`, `SHARE_CONTAINER`, `REVIEW_CONTAINERS`, `DELETE_CONTAINER`, `DELETE_CONTAINERS`) and translates the old ones first (a shim to delete later); `SAVE_CONTAINERS` reads `containers` or `locations`; `clean_item` reads `containerCode` or `locCode`. Outputs unchanged (md5 identical). Kept on purpose: the key `location` inside SAVE_CONTAINER / CONVERT payloads (the edge function's photo upload looks for it), the audit-log keys and action text (`locCode`, `LOCATION_SAVE`, stored in old rows), `canPlace`, `can_place`, `check_placement`, the item field `location` (= "Extra detail").
**Client (committed, not yet pushed):** `inventory-site/index.html` now uses `containerCode`, `containerMap`, `containers`, sends the new action names and `containerCode`, writes label links as `?c=CODE` (`?loc=CODE` still opens), and reads both old and new server keys (`normItem`, `containers || locations`, `requireContainer || requireLocation`).
**Stage 2b (do AFTER the client is deployed and stale tabs are gone):** make `get_data` / `items_for_client` / `item_obj` outputs emit `containers`, `containerCode`, `requireContainer` only; then delete the old-name fallbacks in the client and the action shim in `app.api`.

**Stage 2b (applied 2026-12-16, `sql/pass3_stage2b_new_names_only.sql`):** the API now sends `containers`, item `containerCode` and `permissions.requireContainer` only, and no longer accepts the old action names or the `locations` payload key. The client's fallbacks are removed. The container list is byte-identical to before (md5). **Pass 3 is complete.** Still named the old way on purpose: the `location` key in container save payloads (edge function photo upload), the activity-log keys and action text (`locCode`, `LOCATION_SAVE`, in old rows), `canPlace`/`can_place`/`check_placement` (the verb), the item field `location` (= Extra detail). The first two can be renamed later with an edge-function deploy and a rewrite of old log rows.

## Pass 4 status (2026-12-16): naming clean-up finished
Done after Pass 3, for a clean start: the three old tables dropped (backup JSON kept outside the repo, in `../LKCMedSoc-backups/`), `app.things` -> `app.entries`, `legacy_location` -> `extra_detail`, `things_*` helpers -> `entries_*`, payload key `location` -> `container` (edge function `api` v18), bulk-edit keys, activity-log actions and keys migrated, `rooms.layout.things` -> `containers` (room files too), and the Inventory client's `loc*` / `place*` identifiers, ids and CSS classes -> `container*`. See `NAMING.md` for the names and for what intentionally keeps an older word. SQL files: `pass4_entries_table_rename.sql`, `pass4_accept_both.sql`, `pass4_new_names_only.sql`.
