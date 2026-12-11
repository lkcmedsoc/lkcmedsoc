# Google sign-in on our own pages

The sign-in lightbox (`shared/signin.js`, copied to every site by `node tools/sync-shared.mjs`) shows Google's official button, using Google Identity Services (GIS) and `supabase.auth.signInWithIdToken`. Google's own screen then names our site, not `brwdgbitxisadwbuwbdi.supabase.co`.

If GIS cannot be used (script blocked or not loaded, address not allowed, inside a frame, old browser), the lightbox keeps the older "Continue with Google" button, which redirects through Supabase. Sign-in never depends on GIS. Before the origins below are added, every page simply uses the redirect.

Not moved to GIS: Records' "Continue with Google" for confirming an alternate email (`records/app.js`, `viaGoogle`). It signs in as the Gmail and shows a "Link this email?" card, and doing that safely needs a server-side check of the ID token. It stays on the redirect, so the supabase.co redirect URI must stay until that changes.

## Google Cloud console (OAuth client `670485583889-faa0hdrce3f9no59kivehagq4tvs8she`)

Authorised JavaScript origins (exact, no trailing slash):

- https://lkcmedsoc.com
- https://www.lkcmedsoc.com (only if the website is also served there)
- https://preview.lkcmedsoc.com
- https://records.lkcmedsoc.com
- https://activities.lkcmedsoc.com
- https://feedback.lkcmedsoc.com
- https://gazette.lkcmedsoc.com
- https://policy.lkcmedsoc.com
- https://inventory.lkcmedsoc.com
- https://booking.lkcmedsoc.com (the inventory suite's second address, if it serves the sign-in)
- http://localhost and http://localhost:<port> for each port you test on (for example 3000 for the website, 8765, 8766, 8791)

Keep the authorised redirect URI `https://brwdgbitxisadwbuwbdi.supabase.co/auth/v1/callback`. Remove it only after the new code is live on every site and the Records alternate-email flow no longer uses the redirect.

## Supabase

Authentication > Providers > Google keeps this client ID and secret. Leave "Skip nonce check" off: the code sends Google the SHA-256 of a random nonce and Supabase the raw one.

## Branding verification (so Google shows "LKCMedSoc" and the logo)

1. Search Console: verify lkcmedsoc.com by DNS TXT record (DNS is on Wix).
2. Google Auth Platform > Branding: app name, logo, home page https://lkcmedsoc.com, privacy policy and terms of service URLs (the pages must exist and the home page must link to the privacy policy), authorised domain lkcmedsoc.com.
3. Publish the app, then press Verify branding.
