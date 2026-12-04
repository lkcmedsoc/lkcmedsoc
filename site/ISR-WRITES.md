# Vercel limits: ISR writes and deploys (audit and SOP)

Audited 2026-12-04 against the code in `site/` and the live deployment at preview.lkcmedsoc.com. (www.lkcmedsoc.com is still Wix and uses neither limit.) Fixes made the same day are marked **Fixed**.

Two separate Vercel limits matter to us:

- **ISR writes**: used while the site runs, when cached pages are rebuilt. Unrelated to deploys.
- **Deploys**: used each time code is pushed to GitHub. Unrelated to content edits.

---

## Part 1: ISR writes

### How Vercel counts them

- A write is new output stored in Vercel's durable ISR cache, counted in **8 KB units** (compressed). Serving from the CDN cache is free.
- A cached page is rebuilt at most once per `revalidate` window. It is rebuilt only when someone (a person, a bot or an uptime checker) requests it after the window has passed.
- **If the rebuilt page is byte-for-byte the same as the stored copy, no write is billed.** So writes come from *how often the output changes*, times *how big it is*, not from how many people visit.
- Anything that changes on every render (`Math.random()`, `Date.now()`, `new Date()`, generated IDs) turns every rebuild into a billed write.
- **Hobby allowance:** Vercel's docs no longer print it. Community reports say **200,000 writes/month**. Check the dashboard → Usage.
- **Going over on Hobby** can get the project **paused**: the whole site is offline until the next cycle, an upgrade, or support. Hobby can't pay for extra. On Pro, extra use is billed instead, and a spend cap can be set.
- Not confirmed in Vercel's docs: whether Next.js `fetch` data-cache entries and deploy-time prerenders count as writes. Assume they might.

### What the site does (after the 2026-12-04 fixes)

**Cached pages, rebuilt at most every 5 minutes:** `/`, `/events`, `/gazette`, `/resources`, `/about`, `/about/leadership`, `/student-groups`, `/about/house-system`, `/about/honour-roll`, `/sign-in`, `/work-in-progress`, the 404 page, and `/trial/*`.

**Not cached** (no ISR writes, but one function run per view):
- the Gazette listings and posts
- `/events/[id]`
- the committee, group, house and honour-roll-year pages
- `/embed/header`
- unknown addresses (bot scans), which get a 404

`/api/navigation` and `/api/honour` use the free CDN cache.

**A page is rebuilt as often as its shortest cached read.** The window is the smallest of: the page's `revalidate`; the root layout's reads; and every `serverClient(n)`, `lib/cms.ts` and other `fetch` with `next.revalidate` that it uses. Before the fix, `serverClient()` defaulted to 60 s, so every page that read events or posts was really rebuilt every **60 s**, whatever its own `revalidate` said.

### Findings

1. **Random seed on every Plasmic hub page: Fixed.**
   - **Cause:** `lib/hub-seed.ts` added `rand: Math.random()` to the data of every Plasmic page that uses a hub. Live, 7 pages carried a different number on each render, so every rebuild was a billed write, about 35 units each, up to once a minute per page. That's roughly 1.5 M units/month for a single busy page, many times the allowance.
   - **Fix:** the seed now changes once a day (Singapore time), and only pages with GroupsHub get one.
   - **Verified:** in a production build, forced rebuilds of all 9 main pages gave identical output.
   - **Remaining cost:** one changed copy per GroupsHub page per day (~3 pages × 30 days × ~35 units ≈ 3,000 units/month).
2. **Short windows: Fixed.**
   - Every 60 s window (page `revalidate`, `serverClient()` default, `lib/cms.ts`) is now 300 s.
   - Windows don't change write counts once output is stable. They do change how many rebuilds (function runs) happen.
   - **Side effect:** edits made in the apps or Plasmic now show on the site within about 5–10 minutes, instead of 1–2.
3. **Pages are big: not fixed.**
   - Each rebuild stores the HTML (~490–740 KB raw, ~125–157 KB brotli) and the RSC payload (~370–520 KB raw, ~110–140 KB brotli). That's about **35 units per changed page**.
   - About 100 KB of every page, even the 404, is the Plasmic Header/Footer runtime, CSS and design data. The Plasmic page designs carry most of the rest.
   - Hub seed posts no longer carry the post write-up and photo list. That saves little today, but stops the pages growing as posts get longer.
   - **Possible later fix:** have the Header/Footer fetch their Plasmic design in the browser, instead of inlining it in every page.

### Budget after the fixes

Writes ≈ (pages whose output changed) × ~35 units.

| Source | Pages affected | Units each time | Per month |
|---|---|---|---|
| GroupsHub daily reshuffle | ~3 | ~105 | ~3,000 |
| Daily drift (home countdown, past events dropping off) | ~10 | ~350 | ~10,000 |
| Each new post or event | 3–5 | ~100–175 | depends |
| Each change to a group/committee (changes the menu on all pages) | ~13 | ~450 | depends |
| Each deploy (first rebuild after a deploy differs from the build copy) | ~13 | ~450 | depends |

Baseline is ~13,000/month. That leaves ~185,000 units: room for **400+ posts, edits or deploys a month**.

### Fixes still open

- **On-demand revalidation:** an `/api/revalidate` route the apps call on publish, so edits show at once and the windows can be an hour. This needs the apps (Records, Activities, Gazette) to call it after saving. It's worth doing if 5–10 minute delays bother people.
- **Smaller pages:** see finding 3.

---

## Part 2: Deploys

### How the limit works

- Hobby allows about **100 deployments a day, across the whole Vercel account** (not per project). Check the current figure on Vercel's limits page.
- This repo has **8 Vercel projects**: `site`, `records`, `activities-site`, `activities-app`, `gazette-site`, `feedback-site`, `inventory-site`, `policy-site`. **Every push to GitHub starts a deploy attempt on all 8.**
- Each project's `vercel.json` has an `ignoreCommand` that skips the build when its folder didn't change. But skipped builds still appear to count: on 2026-11-18 the limit refused **all** projects, unchanged ones too.
- So the practical budget is roughly **12 pushes a day**. Past it, nothing can go live for 24 hours, not even an urgent fix. Vercel doesn't retry by itself: press **Redeploy** on each affected project afterwards.

### What needs a deploy and what doesn't

| Change | Deploy? | Goes live |
|---|---|---|
| Posts, events, groups, leaders (Records / Activities / Gazette apps) | No | within ~5–10 min (cache window) |
| Pages, header, footer published in Plasmic Studio | No | within ~5–10 min |
| Plasmic CMS page text | No | within ~5–10 min |
| `site/content/*.md` (when no Plasmic CMS entry exists) | **Yes** | after the deploy |
| Any code in any app folder, `shared/`, `vercel.json`, `next.config.ts` | **Yes** | after the deploy |

Prefer content edits for content: they use no deploys, and only a few ISR writes.

---

## SOP

### Before merging a change to `site/`

1. **No volatile values in server-rendered output.**
   - Not allowed in server components, layouts, `generateMetadata`, or props and seeds passed to client components: `Math.random()`, `Date.now()`, `new Date()`, `crypto.randomUUID()`, or "generated at" stamps.
   - Instead, compute them in the browser (`useEffect`), or round them to a day or week (like `dailyRand()` in `lib/hub-seed.ts` and `pickSpotlight`).
   - Check with this command, and confirm every hit is browser-only or rounded:
     ```bash
     grep -rnE "Math\.random|Date\.now\(\)|new Date\(\)|randomUUID" site/src
     ```
2. **Windows.**
   - 300 s is the standard. Use longer (`3600`, or `false`) for pages that rarely change. **Never below 300 s** without a written reason here.
   - The shortest cached read sets the real window. A `serverClient(60)` or `fetch(..., { next: { revalidate: 60 } })` anywhere in the page, or in the root layout, drags the page back to 60 s.
   - Confirm in the `next build` route table: the **Revalidate** column should say `5m` or more.
3. **New pages with a parameter in the address (`[param]`).** Either list the params in `generateStaticParams` with `dynamicParams = false`, or keep the page uncached. Never let arbitrary URLs create cache entries.
4. **Size.**
   - Don't pass whole DB rows, long text or photo lists to client components or hub seeds. Pass only the fields shown.
   - A page over ~750 KB raw HTML needs a reason. See "Measure a page" below.
5. **Determinism test** for any changed cached page. Run this in a production build (`next build && next start`):
   ```bash
   PID=$(python3 -c "import json;print(json.load(open('.next/prerender-manifest.json'))['preview']['previewModeId'])")
   for i in 1 2; do curl -s -o /dev/null -H "x-prerender-revalidate: $PID" http://localhost:3000/PATH; curl -s http://localhost:3000/PATH | md5; done
   ```
   The two hashes must match. Build in a copy of `site/` if another dev server is using `site/.next`.

### Pushing (all apps)

1. **Batch pushes.** Commit locally as often as you like; push a few times a day at most. Never push once per small fix.
2. **One urgent fix?** Check how many deploys were made today (Vercel dashboard → account → Usage, or the Deployments list) before pushing.
3. **After a batched push, check each changed project actually deployed.** `ignoreCommand` compares only the *last* commit with the one before it. If earlier commits in the batch touched a folder that the last one didn't, that project skips its build. Press **Redeploy** on it if so.
4. **Rate-limited?** Wait 24 hours, then press **Redeploy** on each project whose change didn't go live. Test locally in the meantime.

### Each month (whoever owns the website)

1. Vercel dashboard → Usage: note **ISR Writes** and **Deployments** in the log below.
2. If ISR writes are over 50 % before the 20th, find the route on the ISR Observability page and fix it before the month ends.
3. Keep usage alerts at 50 % and 80 % of the ISR write allowance.

### When ISR writes pass 80 %

1. Raise `revalidate` on the heaviest routes to `3600` (or `false`), and the matching `serverClient(…)` reads with them, then redeploy. Content then updates on the next window or deploy.
2. Hold non-urgent deploys: each one costs ~450 units.
3. Don't add new cached routes until the next cycle.

### Measure a page

Raw HTML size:
```bash
curl -s --compressed https://preview.lkcmedsoc.com/PATH | wc -c
```
Raw RSC payload size:
```bash
curl -s --compressed -H "RSC: 1" https://preview.lkcmedsoc.com/PATH | wc -c
```
Units per changed rebuild ≈ (compressed HTML + compressed RSC) ÷ 8 KB.

---

## Usage log

| Month | ISR writes | % of allowance | Deploys (peak day) | Notes |
|---|---|---|---|---|
| 2026-12 | | | | audit; random seed fixed, windows 60 s → 300 s (not yet deployed) |
