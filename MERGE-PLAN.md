# Merging containers into items and fixtures

Decided 2026-12-17. Status at the bottom.

## The model we are heading for
- **Two things only: items and fixtures.** An item is counted and owned by a body. A fixture is built into the room, is not counted, and is "Assigned to" a body. Underneath it stays one table (`app.entries`, with a `fixture` flag).
- **Either can hold things** ("Kept in") and **either can sit on the 3D map**. Holding is not a type: a thing "holds" when something is kept in it.
- **Sharing with other bodies** works on both items and fixtures.
- **No lockers** (person-assigned) and **no contact email** for now. Nothing uses them today.
- **Labels (QR)** are for fixtures and for anything that has something kept in it.
- The word **"container"** goes away from the screens, the API and the database. So do the `kind` column and the `app.containers` view.
- The Containers list screen is already gone. The Kept-in picker (drill-down over everything, things holding stuff first, quantity above 1 hidden) replaces its job.

## Stages (each leaves everything working)
1. **Words.** No screen says "container". Client text and database error messages. *Done 2026-12-17.*
2. **Behaviour.** A non-fixture "container" is edited as an item (kept in, owner, shared, remarks, map). The container form is for fixtures only. Sharing on items. Drop contact email and person lockers. Labels rule above.
3. **Names and tables.** Rename API actions, payload keys, audit actions and client names (`containers` -> fixtures plus items, `containerCode` -> kept-in code, `SAVE_CONTAINER` and friends). Drop `kind` and the `app.containers` view; add `app.fixtures`. Done in the three-step way (server accepts both, client moves, server drops old) with before/after checks, as in NAMING.md.

## Things to watch
- `kind` is kept up to date by the server today (`ensure_container`, `settle_container`): an item becomes a container when something is put inside it and goes back when emptied, except fixtures, things on the map, shared things and things with a contact. Stage 2 makes that unnecessary; stage 3 deletes it.
- The map's room files key positions by code and only draw containers. Stage 2/3 must let any item be drawn.
- Room "governors", assignment and sharing rules (`can_manage`, `is_holder`, `can_place`, `can_share`) all walk the `inside` chain of `app.containers`. They need to walk `app.entries` instead.
- 301 containers today (215 fixtures, 86 not), 967 plain items. One non-fixture container is shared (CIP Blue Container).

## Status
- Stage 1: done.
- Stage 2: partly done 2026-12-17.
  - Done: no person-assigned lockers or contact email (the server now refuses any assignee that is not a body; the form has no "A person" or email field). Labels only for fixtures and things with something kept in them. A holder opened from the item list shows "Also open to", and saves it.
  - Also done: sharing is labelled by what the thing is (items: "Also owned by", fixtures: "Also assigned to"). A new item or fixture has "Add things inside it after saving"; existing things have "Add something inside". The separate "Add container" button is gone.
  - Also done: the small "make a box" form for people with no body is gone. Adding needs an owner body (or being a room governor), as the rules say.
  - Still to do: the separate "place" form for non-fixture holders (they open the item form already; the place form is still used for fixtures and for new holders). The `contact` column and its plumbing stay until stage 3.
- Stage 3: started 2026-12-17.
  - Step 1 done: API actions renamed SAVE_ENTRY / SHARE_ENTRY / DELETE_ENTRY (payload key `entry`); the old names still work for pages already open; three dead actions and their functions dropped (83 functions). Edge function v19.
  - Step 3 done: items carry `keptIn` instead of `containerCode` on the wire (both sent for now; audit history keeps the old key). The `containers` list and the `kind`/`contact` fields in it are still as before: that list goes in step 4, when non-fixture holders become ordinary items.
  - Next: drop the old action names and the duplicate `containerCode` once no old page can be open; then the payload/response keys (`containers`, `containerCode`...), `contact`, then `kind` and the `app.containers` view.
