# Event pages: SOP

How events get onto the website, and how a committee adds a page for a big event.

The first flagship page, the Research Symposium 2027 (`src/app/events/research-symposium-2027`), is a **level C exception**: it arrived as a finished design and is kept as the organisers built it, with its own stylesheet scoped to `.sym` and its own logo bar, under the site header. Its footer was dropped. New events should start from the template instead.

## 1. Which case is it?

| # | Case | Where it lives |
|---|---|---|
| 1 | **Ordinary event**: a date, a place, a blurb, sign-ups | An event on **Activities** only. It shows on `/events`, the homepage and the calendar, and gets its own page at `/events/<id>` with RSVP and check-in. |
| 2 | **Flagship event**: several pages people come back to over weeks (speakers, guidelines, forms) | An Activities event **plus** a page at `/events/<slug>` built from the **event kit** (this guide). |
| 3 | **Event app**: needs its own logins, database, scoring, live features, or another framework | Its own subdomain (`<name>.lkcmedsoc.com`) on a Vercel project owned by the society, with a named person responsible. Never merged into the site. Taken down after the event. |
| 4 | **News**: something to say, no page to visit | A Gazette post that links to the case 1, 2 or 3 page. Never the home of an event. |

Rules:
- Every event in cases 1–3 is on Activities, so `/events` always lists everything.
- **Anything that can be case 2 is case 2.** Before allowing case 3, try to move the hard part onto tools we already have: sign-ups and check-in → Activities; submissions and uploads → Microsoft/Google Forms; payments → the society's payment link; updates → Gazette posts. Only what is left (judges scoring, live leaderboards, custom apps) is case 3.
- If the same case 3 app comes back every year, build it properly into the site once.

## 2. Flagship pages (case 2), step by step

1. **Ask.** The organiser tells the website reviewer *(to decide: web lead / IT / ExCo)* the event, its address (`/events/<slug>`, e.g. `research-symposium-2027`) and the date it must be live. The reviewer confirms it is case 2, not case 1.
2. **Build from the kit.** Copy `src/app/events/_template/` to `src/app/events/<slug>/` and give your AI tool the brief in section 6. Pictures and PDFs go in `public/events/<slug>/`.
3. **Hand over** only those two folders *(to decide: a pull request, or a zip to the reviewer)*.
4. **Review** with the checklist in section 5.
5. **Publish and link.** Add the event's `meta` to `FLAGSHIPS` in `src/lib/flagship.ts`. Merge with the next batch of pushes (we have a Vercel deploy limit). Create the event on Activities so it shows in the events list. If people sign up through Activities, put its id in `event.activityId` (sign-ups then go to `/events/<id>`). If they sign up with a form instead, put the id in `meta.eventId`: every link to `/events/<id>` then comes to the flagship page. Never set both. Put the page in the Events menu's highlight card in Plasmic Studio for the season. Gazette posts at each milestone link to the page.
6. **After the event** (within two weeks): replace forms and sign-up buttons with a "closed" line, add a link to the recap post and photos. The page stays as the record and moves to "Past flagship events" on `/events` by itself, the day after `meta.end` (or `meta.start`).
7. **Next year:** copy last year's folder to a new slug (`…-2028`), keep the same `series`. Never edit an old year's page except to fix mistakes.

## 3. Looks (level B)

Fixed on every page: the site header and footer, the kit's layout and pieces, the site's body font.
The event chooses, in `theme` in `data.ts`: `dark` (hero, must take white text), `accent` (headings, buttons, tabs, links; must be readable on white), `highlight` / `onHighlight` (the main hero button), `surface` (page background), `logo` (shown on a white tile), `heroImage` (faint under the hero colour) and an optional heading `font` (a family name and a stylesheet link).
Check `dark` and `accent` against white at https://webaim.org/resources/contrastchecker/ (at least 4.5:1).
No CSS files, `<style>` tags or colours written into pages. If a team needs more than this, talk to the reviewer first; a new piece goes into the kit for everyone, not into one event's folder.

**Level C (exception, reviewer's call):** an event's own design, kept as built. Allowed only when every style is scoped under one class on the event's wrapper (like `.sym`), it imports no fonts or packages, it has no footer of its own (an event bar under the site header is fine), and it undoes the site's global heading and list rules inside its scope. It costs more to review and to keep working, so it is not the default.

## 4. Navigation (built in)

- **Into the event:** `/events` shows "Flagship events" (coming up) at the top and "Past flagship events" at the bottom (`FlagshipEvents`, also in Plasmic's Add menu as "Flagship events": drop it into the Plasmic `/events` page). The Events menu's highlight card is set in Studio. Gazette posts link in.
- **Inside the event:** a trail (Events › Event › Page) in the hero and the event's tabs under it, which scroll sideways on phones. The header's "Events" item is lit on every `/events/...` page.
- **Across years:** `/events/<series>` always goes to the newest year (use it on posters and QR codes); each page lists the other years (`OtherYears`).

## 5. Review checklist

- [ ] Only `src/app/events/<slug>/` and `public/events/<slug>/` changed (plus the one line in `src/lib/flagship.ts`).
- [ ] `meta.slug` matches the folder name; `series` matches earlier years.
- [ ] No new packages, no `'use client'`, no fetching, no database, no API routes.
- [ ] Pages use only the kit's pieces and simple Tailwind layout; no CSS files, `<style>` or hard-coded colours.
- [ ] Theme colours pass contrast.
- [ ] Every link and form works; forms open in a new tab too.
- [ ] Permission to publish every photo, speaker bio and poster.
- [ ] Pictures are web-sized (WebP/JPEG, about 2000 px wide at most, under ~500 KB each).
- [ ] Looks right on a phone and on a laptop.
- [ ] `npx tsc --noEmit` and `npm run build` pass.

## 6. Brief for your AI tool (copy and paste)

> I am building a page for a student event on the LKCMedSoc website, a Next.js 15 App Router site with Tailwind 4. I have copied the template folder to `src/app/events/<slug>/`. Follow these rules exactly:
> 1. Only create or change files in `src/app/events/<slug>/` and `public/events/<slug>/`.
> 2. Put every word, date, link and image path in `data.ts`. Set `meta` (slug = folder name), `theme` (level B: dark, accent, highlight, onHighlight, surface, logo, heroImage, optional font) and `tabs`.
> 3. Every page is a server component that returns `<EventShell meta theme tabs here=...>` and builds its content only from these pieces in `@/components/flagship/Kit`: Heading, Button, Facts, Callout, LinkCards, Chips, Person, Schedule, Toggles, FormEmbed, Gallery, OtherYears. Read that file to see their props.
> 4. Simple Tailwind classes for layout (grid, flex, gap, space-y, margins) are allowed. No CSS files, no `<style>`, no inline colours, no `'use client'`, no new npm packages, no data fetching, no API routes, no header, footer or navigation of your own.
> 5. Sign-ups use the Activities event (`/events/<id>`) or a Microsoft/Google Form link. Submissions and uploads use Microsoft/Google Forms embedded with FormEmbed.
> 6. Images go in `public/events/<slug>/` as WebP or JPEG, at most about 2000 px wide.
> 7. Each tab in `tabs` needs a folder with a `page.tsx` whose `here` matches the tab's path.
> If something I ask for cannot be done within these rules, tell me instead of working around them.

## Files

| What | Where |
|---|---|
| Kit pieces | `src/components/flagship/Kit.tsx` |
| Theme fields and defaults | `src/components/flagship/theme.ts` |
| List of flagship events, past/current, series | `src/lib/flagship.ts` |
| `/events` strips (also a Plasmic component) | `src/components/flagship/FlagshipEvents.tsx` |
| `/events/<series>` redirect | `src/app/events/[id]/page.tsx` |
| Template | `src/app/events/_template/` |
