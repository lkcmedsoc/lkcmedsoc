# Names in this repository (read this before renaming anything)

The words people see are fixed in `TERMINOLOGY-PLAN.md` (body, student group, container, fixture, item, owner, Kept in). This file says what the same words are called **in code and in the database**, and lists the few places that deliberately still use an older word.

## The model
| Word | In the database | In the Inventory site and API |
|---|---|---|
| anything stored: an item or a container | table `app.entries` (`kind` = `'item'` or `'container'`; one row each) | |
| item | view `app.items` (entries that are not fixtures; includes containers that are not fixtures) | `items`, item key `containerCode` = the container it is kept in |
| container (holds items or other containers) | view `app.containers` (entries with `kind = 'container'`; includes pillars, TVs and sofas that hold nothing). `kind` is kept up to date by the server: an item becomes a container when something is put inside it, and goes back to an item when it is emptied (unless it is a fixture, on the map, shared or has a contact). Nobody sets it by hand | `containers`, `containerMap` (code to container), `containerCode` |
| fixture | `entries.fixture` flag (built into the room) | `fixture` |
| owner | `entries.owner` = a body | `body` on items, `owner` on containers |
| extra detail (free text on an item) | column `entries.extra_detail` | item key `location` (the one place the old word survives, see below) |
| room layout (3D positions) | `app.rooms.layout` = `{ shell, containers }` | room file keys `containers` and `_containers` |

Functions: `save_container`, `delete_container(s)`, `share_container`, `review_containers`, `containers_for_client`, `container_label`, `container_obj`, `new_container_code`, `convert_item_to_container`, `flip_item_to_container`, `entries_*` triggers, `entry_within`. API actions: `SAVE_CONTAINER`, `SAVE_CONTAINERS`, `SHARE_CONTAINER`, `REVIEW_CONTAINERS`, `DELETE_CONTAINER(S)`, `CONVERT_ITEM_TO_CONTAINER`, `BULK_EDIT` (payload `containers`, `delContainers`, `converts[].container`). Payload key for one container: `container`. Activity log actions: `CONTAINER_SAVE`, `CONTAINER_DELETE`, `CONTAINER_MAP`, `CONVERT_TO_CONTAINER`. QR label links: `/?c=CODE`.

## Still named the old way, on purpose (do not "fix" these)
- **`location` on items** = the "Extra detail" text field (API key, `app.items.location`, activity-log label). It is not a container.
- **`canPlace`, `can_place`, `check_placement`, `isPlaceMode`, `placed...`, "Place all"** = the verb: whether you may put an item somewhere, and putting containers on the 3D map.
- **`loc` and `place` as short local variable names** in `inventory-site/index.html` (a container object or its code) and the `kind === 'place'` value on rows of the table editor (client only). Read them as "container".
- **`groupByPlace`**. (The `holds` flag, "Not storage" and the `none` value of the client's `kind` were removed on 2026-12-17: every container can hold things.)
- **Words in older files**: `sql/*.sql` files written before 2026-12-16 (migrations, fixtures) use the old names (`app.things`, `app.locations`, `loc_code`). They are history: do not re-run them. The current definitions are `sql/live_app_functions_current.sql` and `sql/live_app_schema_current.sql`; `sql/live_app_functions_2026-12-16.sql` is the last snapshot with the old names. `TERMINOLOGY-PLAN.md` is the record of how the rename was done.

## How the rename was done (so the next one can copy it)
Live database, no staging copy: every change was a single transaction that (1) checked each function still matched the repo snapshot, (2) renamed objects, (3) rewrote function bodies from `pg_get_functiondef` with checked string replacements, (4) failed if any old name remained or row counts changed. Wire names went in two steps so site and API (which deploy separately) never disagreed: first the server accepted both spellings, then the client moved, then the server dropped the old ones. Outputs were compared by md5 before and after. The files are `sql/pass3_*.sql` and `sql/pass4_*.sql`.
