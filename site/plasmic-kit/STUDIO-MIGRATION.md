# Moving the CSS stopgaps into Plasmic Studio

Each row is a fix that lives in `site/src/app/globals.css` only because it was quicker than driving Studio. To make Studio the one place to edit: set the value on the layer (Mobile variant), publish, check the live page, THEN delete the CSS. Deleting the CSS first breaks phones until Plasmic is published.

| Layer (Plasmic class) | Page | Studio change | CSS to delete afterwards |
|---|---|---|---|
| Home news card (`ρjQuFy`) | / | Mobile: Max width = none | `.ρjQuFy` in the card rule |
| Group card (`ρ_0FNFh`) | /student-groups | Mobile: Max width = none | `.ρ_0FNFh` |
| Honour roll card (`ρaEgE7`) | /about/honour-roll | Mobile: Max width = none | `.ρaEgE7` |
| House card (`ρxPoiY`) | /about/house-system | Mobile: Max width = none | `.ρxPoiY` |
| Leadership cards (`ρpyFxQ`, `ρy7WkC`) | /about/leadership | Mobile: Max width = none | both |
| Gazette list card (`ρespTg`) | /gazette | Mobile: Max width = none | `.ρespTg` |
| Hero headline (first text in the hero slot) | / | Mobile: font size about 80px (the CSS uses min(128px, (100vw - 32px) / 4.5)) | `.hero-slot > div > span:first-child` rule (keep the `hero-slot` class in HeroSpotlight.tsx; harmless) |
| Tab rows (`ρypIsu` Gazette, `ρb8EZc` archive, `ρfiNOz` leadership) | /gazette, /gazette/all, /about/leadership | Class name `tab-row` on each row layer | the three hashed classes in the tab-row rule (keep `.tab-row`) |
| Stat numbers (96px), titles, house cards | / | Mobile font sizes (not in CSS yet: this is new work) | none |

New pages to create in Studio (kits in this folder, paste into an empty page set to Vertical stack, then add Site header and Footer):

| Path | Kit |
|---|---|
| /404 | error-404-page.html |
| /work-in-progress | work-in-progress-page.html |
| /sign-in | sign-in-page.html, then insert the "Sign-in form" component in place of the dashed box |
| /privacy | privacy-page.html |
| /terms | terms-page.html |

Gazette category pages (/gazette/announcements, /activities, /publications, /creative): duplicate the Gazette page, set the path, set the News hub's Default category, move the active-tab underline.
