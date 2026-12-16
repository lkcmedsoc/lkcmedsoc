// The sign-in lightbox, the same on every LKCMedSoc site (the website's SignInDialog.tsx loads this file too). shadcn/ui style:
// a Dialog with labelled inputs, full-width buttons and an InputOTP row for the emailed code, in the LKCMedSoc colours and DIN.
// It brings its own styles (everything is under .lkcsi), so no app stylesheet can change how it looks.
// The master copy is shared/signin.js; run `node tools/sync-shared.mjs` to copy it into each app.
//
//   LKCSignIn.open({ sb, redirect, friendly, onSignedIn, onClose, note, codeLength })
//     sb          the app's Supabase client (needs sb.auth)
//     redirect    where email links (confirm / reset) bring the person back to
//     friendly    optional: turns an error into plain words
//     onSignedIn  called after a successful sign-in (the lightbox has closed itself)
//     onClose     called when the person closes the lightbox without signing in
//     note        optional green message shown at the top
//     codeLength  optional: digits in the emailed code (default CODE_LENGTH, 8: Supabase's Email OTP Length)
//   LKCSignIn.close()
//   LKCSignIn.hasPassword()   false for an account made with Continue with Google (it has no password to change)
//
// Continue with Google: for the shared Gmail accounts of bodies (ExCo, committees, student groups, houses and year levels), and for a personal Gmail a student has added to their record as an alternate email.
// It goes through Supabase's Google sign-in, so the session is the same shared one as an email sign-in. Google's page cannot open inside
// a frame, so the whole window goes to Google; Google sends it back to the app it came from (inside the website header's frame, that
// is the app around the frame). Who may sign in is decided by the sign-up list in the database (records.email_allowed).
//
// Google Identity Services first: on the page itself the official Google button is shown, and its ID token goes to Supabase with
// sb.auth.signInWithIdToken (no redirect, and Google's own screen names lkcmedsoc.com instead of the supabase.co address).
// Google only works for addresses listed as Authorised JavaScript origins on the client (see SIGN-IN.md). If Google's script does not
// load, is blocked, or the button does not appear (an address not listed yet, e.g. localhost), the redirect button above is used
// instead, so signing in never breaks. A small "Google not working?" link always offers the redirect too. Inside a frame, redirect only.
(function () {
  'use strict';
  var FONT = 'https://brwdgbitxisadwbuwbdi.supabase.co/storage/v1/object/public/fonts/';
  // shadcn/ui look (new-york): Dialog, Label, Input, Button, Alert, Separator and InputOTP, in the LKCMedSoc colours and DIN.
  var CSS = [
    "@font-face{font-family:'DIN';src:url('" + FONT + "DIN-Regular.woff2') format('woff2');font-weight:400;font-display:swap}",
    "@font-face{font-family:'DIN';src:url('" + FONT + "DIN-Bold.woff2') format('woff2');font-weight:700;font-display:swap}",
    ".lkcsi{--fg:#2a0f28;--primary:#4d0a49;--muted:#6a5a69;--border:#ddd2dc;--input:#d9c8d7;--accent:#f5eff5;--ring:#8e2a88;--ringsoft:rgba(142,42,136,.28);--bad:#b3261e;--ok:#1d7a4d;" +
      "position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;overflow-y:auto;padding:16px;background:rgba(29,15,27,.6);" +
      "font-family:'DIN','DIN Alternate','Barlow','Segoe UI',system-ui,sans-serif;font-size:14px;line-height:1.5;color:var(--fg);-webkit-font-smoothing:antialiased}",
    ".lkcsi *{box-sizing:border-box}",
    ".lkcsi-panel{position:relative;display:grid;gap:20px;width:100%;max-width:400px;border:1px solid var(--border);border-radius:12px;background:#fff;padding:24px;box-shadow:0 10px 15px -3px rgba(29,15,27,.12),0 4px 6px -4px rgba(29,15,27,.1)}",
    "@media (prefers-reduced-motion:no-preference){.lkcsi{animation:lkcsi-fade .15s ease-out}.lkcsi-panel{animation:lkcsi-zoom .15s ease-out}}",
    "@keyframes lkcsi-fade{from{opacity:0}}@keyframes lkcsi-zoom{from{opacity:0;transform:scale(.96)}}",
    ".lkcsi-x{position:absolute;right:14px;top:14px;display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted);cursor:pointer;opacity:.8}",
    ".lkcsi-x:hover{opacity:1;background:var(--accent);color:var(--fg)}",
    ".lkcsi-x svg{width:16px;height:16px}",
    ".lkcsi-head{display:grid;gap:6px;padding-right:28px}",
    ".lkcsi-head h2{margin:0;font-size:18px;font-weight:700;line-height:1.2;letter-spacing:-.01em;color:var(--primary)}",
    ".lkcsi-head p{margin:0;font-size:14px;color:var(--muted)}",
    ".lkcsi-head b{color:var(--fg)}",
    ".lkcsi-form{display:grid;gap:16px}",
    ".lkcsi-field{display:grid;gap:8px}",
    ".lkcsi-lrow{display:flex;align-items:center;justify-content:space-between;gap:8px}",
    ".lkcsi-label{font-size:14px;font-weight:700;line-height:1;color:var(--fg)}",
    ".lkcsi-input{display:block;width:100%;height:38px;margin:0;border:1px solid var(--input);border-radius:8px;background:#fff;padding:4px 12px;font:inherit;font-size:16px;color:var(--fg);box-shadow:0 1px 2px rgba(29,15,27,.05);outline:none;transition:border-color .15s,box-shadow .15s}",
    "@media (min-width:640px){.lkcsi-input{font-size:14px}}",
    ".lkcsi-input::placeholder{color:#9a8b98}",
    ".lkcsi .lkcsi-input:focus,.lkcsi .lkcsi-input:focus-visible{outline:none!important;border-color:var(--ring);box-shadow:0 0 0 3px var(--ringsoft)}",
    ".lkcsi-pw{position:relative}",
    ".lkcsi-pw .lkcsi-input{padding-right:40px}",
    ".lkcsi-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);display:grid;place-items:center;width:30px;height:30px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted);cursor:pointer}",
    ".lkcsi-eye:hover{background:var(--accent);color:var(--fg)}",
    ".lkcsi-eye svg{width:16px;height:16px}",
    ".lkcsi-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;height:38px;margin:0;border:1px solid transparent;border-radius:8px;padding:0 16px;font:inherit;font-size:14px;font-weight:700;white-space:nowrap;cursor:pointer;transition:background-color .15s,box-shadow .15s}",
    ".lkcsi-btn.primary{background:var(--primary);color:#fff;box-shadow:0 1px 2px rgba(29,15,27,.1)}",
    ".lkcsi-btn.primary:hover{background:#6a1765}",
    ".lkcsi-btn.outline{border-color:var(--input);background:#fff;color:var(--fg);box-shadow:0 1px 2px rgba(29,15,27,.05)}",
    ".lkcsi-btn.outline:hover{background:var(--accent)}",
    ".lkcsi-btn svg{width:18px;height:18px;flex:none}",
    ".lkcsi-btn:disabled{opacity:.5;pointer-events:none}",
    ".lkcsi-link{display:inline;margin:0;border:0;padding:0;background:none;font:inherit;font-size:14px;color:var(--primary);text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(77,10,73,.35);cursor:pointer}",
    ".lkcsi-link:hover{text-decoration-color:currentColor}",
    ".lkcsi-link.quiet{font-size:13px;color:var(--muted);text-decoration:none}",
    ".lkcsi-link.quiet:hover{color:var(--fg);text-decoration:underline}",
    ".lkcsi button:focus{outline:none!important}",
    ".lkcsi button:focus-visible{outline:none!important;box-shadow:0 0 0 3px var(--ringsoft);border-color:var(--ring)}",
    ".lkcsi-foot{margin:0;text-align:center;font-size:14px;color:var(--muted)}",
    ".lkcsi-foot .lkcsi-dot{margin:0 6px}",
    ".lkcsi-alert{margin:0;border:1px solid;border-radius:8px;padding:10px 12px;font-size:14px;line-height:1.4}",
    ".lkcsi-alert.bad{border-color:rgba(179,38,30,.3);background:#fef2f2;color:var(--bad)}",
    ".lkcsi-alert.ok{border-color:rgba(29,122,77,.3);background:#f0fdf4;color:var(--ok)}",
    ".lkcsi-sep{display:flex;align-items:center;gap:12px;font-size:13px;color:var(--muted)}",
    ".lkcsi-sep::before,.lkcsi-sep::after{content:'';flex:1;height:1px;background:var(--border)}",
    ".lkcsi-rule{display:flex;align-items:center;gap:6px;margin:0;font-size:13px;line-height:1.3;color:var(--muted);transition:color .15s}",
    ".lkcsi-rule svg{width:14px;height:14px;flex:none}",
    ".lkcsi-rule.ok{color:var(--ok)}",
    ".lkcsi-hint{margin:-8px 0 0;text-align:center;font-size:12px;color:var(--muted)}",
    // InputOTP: one real input (so paste, the phone's code suggestion and password managers work) drawn over a row of boxes
    ".lkcsi-otp{position:relative;display:flex;align-items:center;justify-content:center;gap:8px}",
    ".lkcsi-otp-group{display:flex;flex:1 1 0;max-width:176px}",
    ".lkcsi-slot{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 0;min-width:0;height:44px;border:1px solid var(--input);border-left-width:0;background:#fff;font-size:18px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--fg);box-shadow:0 1px 2px rgba(29,15,27,.05);transition:border-color .15s,box-shadow .15s}",
    ".lkcsi-slot:first-child{border-left-width:1px;border-radius:8px 0 0 8px}",
    ".lkcsi-slot:last-child{border-radius:0 8px 8px 0}",
    ".lkcsi-slot.on{z-index:1;border-color:var(--ring);box-shadow:0 0 0 3px var(--ringsoft)}",
    ".lkcsi-otp.bad .lkcsi-slot{border-color:rgba(179,38,30,.55)}",
    ".lkcsi-caret{width:1px;height:18px;background:var(--fg)}",
    "@media (prefers-reduced-motion:no-preference){.lkcsi-caret{animation:lkcsi-blink 1s step-end infinite}}",
    "@keyframes lkcsi-blink{50%{opacity:0}}",
    ".lkcsi-otp-sep{flex:none;width:8px;height:2px;border-radius:2px;background:var(--input)}",
    ".lkcsi-otp-in{position:absolute;inset:0;z-index:2;width:100%;height:100%;margin:0;border:0;padding:0;background:transparent;color:transparent;caret-color:transparent;font-size:16px;letter-spacing:-.5em;outline:none;cursor:text;-webkit-text-fill-color:transparent}",
    ".lkcsi .lkcsi-otp-in:focus,.lkcsi .lkcsi-otp-in:focus-visible{outline:none!important;box-shadow:none!important}",
    ".lkcsi-otp-in::selection{background:transparent}"
  ].join('\n');
  var G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  // Where Google sends the person back to: the page they are on, or, inside the website header's frame, the app around the frame
  // (document.referrer: only its address is known, so the app's front page). Only LKCMedSoc addresses (and localhost) are used.
  function returnUrl(o) {
    if (window.self !== window.top) {
      try {
        var r = new URL(document.referrer);
        if (/(^|\.)lkcmedsoc\.com$/.test(r.hostname) || r.hostname === 'localhost') return r.origin + '/';
      } catch (e) { /* no referrer */ }
    }
    return o.redirect && !/\/sign-in$/.test(o.redirect) ? o.redirect : location.href.split('#')[0];
  }
  // ---- Google Identity Services (the on-page Google button) ----
  var GIS_CLIENT_ID = '670485583889-faa0hdrce3f9no59kivehagq4tvs8she.apps.googleusercontent.com';
  var gisLoading = null;
  function loadGis() {
    if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
    if (!gisLoading) gisLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script'), t = setTimeout(function () { gisLoading = null; reject(new Error('Google script timed out')); }, 6000);
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = function () { clearTimeout(t); window.google && window.google.accounts && window.google.accounts.id ? resolve() : (gisLoading = null, reject(new Error('Google script unusable'))); };
      s.onerror = function () { clearTimeout(t); gisLoading = null; reject(new Error('Google script blocked')); };
      document.head.appendChild(s);
    });
    return gisLoading;
  }
  function randomHex(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function sha256hex(str) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  // Puts Google's own button in `holder`. Resolves true once the button has really appeared, false if anything failed (the caller then keeps the redirect button).
  function gisButton(o, holder, onDone, onError) {
    if (window.self !== window.top || !window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve(false);
    var raw = randomHex(16);
    // Google's own check of this page's address for our client: 403 when the address is not an Authorised JavaScript origin (its button would
    // still draw, then fail when clicked). Asked first, so those pages quietly keep the redirect button.
    var allowed = typeof fetch === 'function'
      ? fetch('https://accounts.google.com/gsi/status?client_id=' + encodeURIComponent(GIS_CLIENT_ID), { credentials: 'omit' }).then(function (res) { if (res.status === 403) throw new Error('origin not allowed'); })
      : Promise.resolve();
    return Promise.all([allowed, loadGis(), sha256hex(raw)]).then(function (r) {
      var g = window.google.accounts.id;
      g.initialize({
        client_id: GIS_CLIENT_ID, nonce: r[2], ux_mode: 'popup', use_fedcm_for_button: true, auto_select: false, cancel_on_tap_outside: true,
        callback: function (resp) {
          if (!resp || !resp.credential) return;
          o.sb.auth.signInWithIdToken({ provider: 'google', token: resp.credential, nonce: raw }).then(function (res) {
            if (res.error) return onError(res.error);
            onDone();
          }, onError);
        }
      });
      holder.replaceChildren();
      g.renderButton(holder, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', logo_alignment: 'left', width: Math.max(200, Math.min(400, holder.parentNode.clientWidth || 352)) });
      // Google gives no error when an address is not allowed: its button simply does not draw. So wait for a real iframe of button height.
      return new Promise(function (resolve) {
        var tries = 0, t = setInterval(function () {
          var f = holder.querySelector('iframe, div[role=button]');
          if (f && f.getBoundingClientRect().height >= 30) { clearInterval(t); resolve(true); }
          else if (++tries > 20) { clearInterval(t); resolve(false); }
        }, 250);
      });
    }).catch(function () { return false; });
  }
  // The message for a refusal after Google (a Gmail that is not on the sign-up list), same wording as the redirect route.
  function refusal(e) {
    var d = (e && e.message) || '';
    return /Database error saving new user|sign-in list/i.test(d)
      ? "That Google account can't sign in here, because its address isn't registered. Body Gmail accounts are registered by their body; for a personal Gmail, sign in with your NTU email first and add it under My record > Other emails you can sign in with."
      : 'Google sign-in did not finish: ' + (d || 'please try again');
  }
  function google(o, btn) {
    btn.disabled = true;
    o.sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnUrl(o), skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } })
      .then(function (r) {
        if (r.error || !r.data || !r.data.url) throw r.error || new Error('Google sign-in is not available right now.');
        try { window.top.location.href = r.data.url; } catch (e) { location.href = r.data.url; }
      })
      .catch(function (e) { btn.disabled = false; alert((e && e.message) || 'Google sign-in is not available right now.'); });
  }

  // Coming back from Google with a refusal (e.g. a Gmail that is not on the sign-up list): say so in plain words and tidy the address,
  // before the app reads it. Supabase puts the reason after # (or ? for some errors).
  (function () {
    if (window.self !== window.top) return;
    var raw = (location.hash || '').slice(1) + '&' + (location.search || '').slice(1);
    if (raw.indexOf('error_description=') < 0) return;
    var q = new URLSearchParams(raw), d = q.get('error_description') || '';
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* old browser */ }
    var msg = /Database error saving new user|sign-in list/i.test(d)
      ? "That Google account can't sign in here, because its address isn't registered. Body Gmail accounts are registered by their body; for a personal Gmail, sign in with your NTU email first and add it under My record > Other emails you can sign in with."
      : 'Google sign-in did not finish: ' + d;
    setTimeout(function () { alert(msg); }, 0);
  })();
  function icon(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var X = icon('<path d="M18 6 6 18M6 6l12 12"/>');
  var EYE = icon('<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>');
  var EYE_OFF = icon('<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c4.16 0 7.84 2.66 9.94 6.65a1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.44 2.49M14.08 14.16a3 3 0 0 1-4.24-4.24M17.48 17.5A10.75 10.75 0 0 1 2.06 12.35a1 1 0 0 1 0-.7 10.8 10.8 0 0 1 4.45-5.14M2 2l20 20"/>');
  var CODE_LENGTH = 8;   // must match Supabase: Authentication > Providers > Email > Email OTP Length

  var root = null, prevOverflow = '', onKey = null, uid = 0;

  function el(tag, attrs) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); }
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) n.appendChild(typeof arguments[i] === 'string' ? document.createTextNode(arguments[i]) : arguments[i]);
    return n;
  }
  // a labelled field (shadcn Label + Input); extra sits at the right of the label row (e.g. "Forgot password?")
  function field(label, input, extra, hint) {
    var id = 'lkcsi-f' + (++uid), real = input.tagName === 'INPUT' ? input : input.querySelector('input');
    real.id = id;
    if (hint) { hint.id = id + '-hint'; real.setAttribute('aria-describedby', hint.id); }
    var lab = el('label', { 'class': 'lkcsi-label', 'for': id, text: label });
    return el('div', { 'class': 'lkcsi-field' }, extra ? el('div', { 'class': 'lkcsi-lrow' }, lab, extra) : lab, input, hint);
  }
  // the password rule under a new password: a grey circle, then a green tick once it is met
  var MIN_PW = 8;   // keep at or above Supabase's minimum (Authentication > Providers > Email > Minimum password length)
  var DOT = icon('<circle cx="12" cy="12" r="9"/>'), TICK = icon('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>');
  function rule(input) {
    var p = el('p', { 'class': 'lkcsi-rule' });
    function paint() {
      var ok = input.value.length >= MIN_PW;
      p.classList.toggle('ok', ok);
      p.innerHTML = (ok ? TICK : DOT) + '<span>At least ' + MIN_PW + ' characters</span>';
    }
    input.addEventListener('input', paint); paint();
    return p;
  }
  // a password box with a show / hide eye
  function secret(input) {
    var b = el('button', { type: 'button', 'class': 'lkcsi-eye', 'aria-pressed': 'false', 'aria-label': 'Show password' }); b.innerHTML = EYE;
    b.addEventListener('click', function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.innerHTML = show ? EYE_OFF : EYE; b.setAttribute('aria-pressed', String(show));
      b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      input.focus();
    });
    return el('div', { 'class': 'lkcsi-pw' }, input, b);
  }
  // the code boxes (shadcn InputOTP): two groups with a dash between them. One real input lies over the boxes, so typing,
  // pasting the whole code and the phone's "from Messages / Mail" suggestion all work. onFull runs when every box is filled.
  function otp(len, onFull) {
    var input = el('input', { type: 'text', 'class': 'lkcsi-otp-in', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]*',
      maxlength: String(len), spellcheck: 'false', 'aria-label': 'The ' + len + '-digit code from your email' });
    var wrap = el('div', { 'class': 'lkcsi-otp' }), slots = [], half = len >= 6 ? Math.ceil(len / 2) : len, group = null;
    for (var i = 0; i < len; i++) {
      if (i === 0 || i === half) {
        if (i === half) wrap.appendChild(el('div', { 'class': 'lkcsi-otp-sep', role: 'separator', 'aria-hidden': 'true' }));
        group = el('div', { 'class': 'lkcsi-otp-group', 'aria-hidden': 'true' }); wrap.appendChild(group);
      }
      var slot = el('div', { 'class': 'lkcsi-slot' }); slots.push(slot); group.appendChild(slot);
    }
    wrap.appendChild(input);
    function paint() {
      var v = input.value, focused = document.activeElement === input, at = Math.min(v.length, len - 1);
      slots.forEach(function (sl, j) {
        sl.textContent = v[j] || '';
        var on = focused && j === at;
        sl.classList.toggle('on', on);
        if (on && !v[j]) sl.appendChild(el('div', { 'class': 'lkcsi-caret' }));
      });
    }
    function toEnd() { try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* not focusable yet */ } }
    input.addEventListener('input', function () {
      var v = input.value.replace(/\D/g, '').slice(0, len);
      if (v !== input.value) input.value = v;
      wrap.classList.remove('bad'); paint();
      if (v.length === len && onFull) onFull();
    });
    ['focus', 'blur', 'keyup', 'click', 'select'].forEach(function (ev) { input.addEventListener(ev, function () { if (ev !== 'blur') toEnd(); paint(); }); });
    paint();
    return { node: wrap, input: input, value: function () { return input.value; }, bad: function () { wrap.classList.add('bad'); } };
  }
  function ensureStyle() {
    if (document.getElementById('lkcsi-style')) return;
    var s = el('style', { id: 'lkcsi-style' }); s.textContent = CSS; document.head.appendChild(s);
  }

  function close(silent, o) {
    if (!root) return;
    root.remove(); root = null;
    document.body.style.overflow = prevOverflow;
    window.removeEventListener('keydown', onKey);
    if (!silent && o && o.onClose) o.onClose();
  }

  function open(o) {
    o = o || {};
    ensureStyle();
    close(true);
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    var W = o.text || {};   // optional wording overrides from the host page (Studio props); missing keys keep the wording below
    function T(k, d) { return typeof W[k] === 'string' && W[k] ? W[k] : d; }
    var LEN = o.codeLength || CODE_LENGTH, A = /^(8|11|18)$/.test(String(LEN)) ? 'an ' : 'a ';   // "an 8-digit code"
    var panel = el('div', { 'class': 'lkcsi-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lkcsi-title' });
    root = el('div', { 'class': 'lkcsi' }, panel);
    root.addEventListener('mousedown', function (e) { if (e.target === root) close(false, o); });
    onKey = function (e) { if (e.key === 'Escape') close(false, o); };
    window.addEventListener('keydown', onKey);
    document.body.appendChild(root);
    draw('signin', o.note ? { text: o.note, ok: true } : null);

    // Steps (mode): signin, signup, forgot, then code (type the code from the email) and newpw (after a reset code).
    // keep: what was typed, put back after an error. ctx: { email, kind: 'signup' | 'recovery' } for the code step.
    function draw(mode, msg, keep, ctx) {
      keep = keep || {};
      var email = el('input', { type: 'email', 'class': 'lkcsi-input', placeholder: 'yourname@e.ntu.edu.sg', autocomplete: 'username' });
      var pw = el('input', { type: 'password', 'class': 'lkcsi-input', autocomplete: mode === 'signup' || mode === 'newpw' ? 'new-password' : 'current-password' });
      var pw2 = el('input', { type: 'password', 'class': 'lkcsi-input', autocomplete: 'new-password' });
      var form, code = mode === 'code' ? otp(LEN, function () { if (form.requestSubmit) form.requestSubmit(); }) : null;
      function link(label, fn, cls) { var b = el('button', { type: 'button', 'class': 'lkcsi-link' + (cls ? ' ' + cls : ''), text: label }); b.addEventListener('click', fn); return b; }
      function to(m) { return function () { draw(m, null, { email: email.value }); }; }

      var labels = { signin: T('signinButton', 'Sign in'), signup: T('signupButton', 'Create account'), forgot: T('forgotButton', 'Email me a code'), code: 'Confirm', newpw: 'Save password' };
      var titles = { signin: T('signinTitle', 'Sign in'), signup: T('signupTitle', 'Create an account'), forgot: T('forgotTitle', 'Reset your password'), code: 'Check your email', newpw: 'Set a new password' };
      function N(x) { return x.replace('{n}', LEN); }
      var desc = mode === 'signin' ? T('signinIntro', 'Use your NTU email. One account works on every LKCMedSoc site.')
        : mode === 'signup' ? (W.signupIntro ? N(W.signupIntro) : 'Use your NTU email. We email you a ' + LEN + '\u2011digit code to confirm it is yours.')
        : mode === 'forgot' ? (W.forgotIntro ? N(W.forgotIntro) : 'We email you ' + A + LEN + '\u2011digit code. Type it in, then choose a new password.')
        : mode === 'newpw' ? 'You stay signed in afterwards.'
        : null;
      var head = el('div', { 'class': 'lkcsi-head' }, el('h2', { id: 'lkcsi-title', text: titles[mode] }));
      // NTU's Outlook often files the code email under Junk, hence the reminder.
      if (mode === 'code') head.appendChild(el('p', null, (ctx.kind === 'recovery' ? 'If an account exists for ' : 'Sent to '),
        el('b', { text: ctx.email }), (ctx.kind === 'recovery' ? ', y' : '. Y') + "our code is on its way. If you don't receive it in a few minutes, check your junk mail."));
      else head.appendChild(el('p', { text: desc }));

      var go = el('button', { type: 'submit', 'class': 'lkcsi-btn primary', text: labels[mode] });
      var alert_ = msg ? el('p', { 'class': 'lkcsi-alert ' + (msg.ok ? 'ok' : 'bad'), role: msg.ok ? 'status' : 'alert', text: msg.text }) : null;
      var forgotLink = mode === 'signin' ? link(T('forgotLink', 'Forgot password?'), to('forgot'), 'quiet') : null;

      var foot = null;
      if (mode === 'signin') foot = el('p', { 'class': 'lkcsi-foot' }, T('noAccount', 'No account yet? '), link(T('createOne', 'Create one'), to('signup')));
      else if (mode === 'signup') foot = el('p', { 'class': 'lkcsi-foot' }, T('haveAccount', 'Already have an account? '), link(T('signInLink', 'Sign in'), to('signin')));
      else if (mode === 'forgot') foot = el('p', { 'class': 'lkcsi-foot' },
        link('I already have a code', function () {
          var e = email.value.trim().toLowerCase();
          if (!e) { fail('Enter your email first'); return; }
          draw('code', null, null, { email: e.indexOf('@') < 0 ? e + '@e.ntu.edu.sg' : e, kind: 'recovery' });
        }), el('span', { 'class': 'lkcsi-dot', 'aria-hidden': 'true', text: '·' }), link('Back to sign in', to('signin')));
      else if (mode === 'code') foot = el('p', { 'class': 'lkcsi-foot' }, "Didn't get it? ", link('Send a new code', function () { resend(); }),
        el('span', { 'class': 'lkcsi-dot', 'aria-hidden': 'true', text: '·' }), link('Back', function () { draw(ctx.kind === 'signup' ? 'signup' : 'forgot', null, { email: ctx.email }); }));

      form = el('form', { 'class': 'lkcsi-form', novalidate: '' },
        alert_,
        mode === 'signin' || mode === 'signup' || mode === 'forgot' ? field(T('emailLabel', 'Email'), email) : null,
        mode === 'code' ? code.node : null,
        mode === 'signin' ? field(T('passwordLabel', 'Password'), secret(pw), forgotLink) : null,
        mode === 'signup' || mode === 'newpw' ? field(mode === 'newpw' ? 'New password' : 'Password', secret(pw), null, rule(pw)) : null,
        mode === 'signup' || mode === 'newpw' ? field('Repeat password', secret(pw2)) : null,
        go);

      var close_ = el('button', { type: 'button', 'class': 'lkcsi-x', 'aria-label': 'Close' }); close_.innerHTML = X;
      close_.addEventListener('click', function () { close(false, o); });
      var alt = [];
      if (mode === 'signin') {
        var gb = el('button', { type: 'button', 'class': 'lkcsi-btn outline' }); gb.innerHTML = G + '<span>' + T('googleButton', 'Continue with Google').replace(/</g, '&lt;') + '</span>';
        gb.addEventListener('click', function () { google(o, gb); });
        // Google's own button goes in `gholder`; it replaces the redirect button `gb` only once it has really appeared.
        var gholder = el('div', { 'class': 'lkcsi-gis', style: 'display:none;justify-content:center;min-height:40px' });
        var gbox = el('div', { style: 'display:grid;gap:8px' }, gholder);
        var gmore = el('p', { 'class': 'lkcsi-hint', style: 'display:none;margin:0' }, link('Google button not working? Continue another way', function () { google(o, gb); }, 'quiet'));
        alt = [el('div', { 'class': 'lkcsi-sep', text: 'or' }), gb, gbox, gmore, el('p', { 'class': 'lkcsi-hint', text: 'For Gmail accounts: a body’s Gmail, or a personal Gmail you added to your record.' })];
        setTimeout(function () {
          if (!gholder.isConnected) return;
          gholder.style.display = 'flex';   // visible while drawing, so Google measures it; hidden again below if it fails
          gisButton(o, gholder, done, function (e) { alert(refusal(e)); }).then(function (ok) {
            if (!gholder.isConnected) return;
            if (ok) { gb.style.display = 'none'; gmore.style.display = ''; }
            else { gholder.replaceChildren(); gholder.style.display = 'none'; }
          });
        }, 0);
      }
      panel.replaceChildren.apply(panel, [close_, head, form].concat(alt, [foot]).filter(Boolean));
      email.value = keep.email || ''; pw.value = keep.pw || ''; pw2.value = keep.pw2 || '';
      pw.dispatchEvent(new Event('input'));   // the password rule shows the kept password's state
      (mode === 'code' ? code.input : mode === 'newpw' ? pw : keep.email && mode !== 'forgot' ? pw : email).focus();
      if (mode === 'code' && msg && !msg.ok) code.bad();

      var auth = o.sb.auth, back = o.redirect || location.origin + location.pathname;
      function typed() { return { email: email.value, pw: pw.value, pw2: pw2.value }; }
      function fail(m) { draw(mode, { text: m, ok: false }, typed(), ctx); }
      function say(e) { return o.friendly ? o.friendly(e) : (e && e.message) || 'Something went wrong'; }
      function done() { close(true); if (o.onSignedIn) o.onSignedIn(); }
      function resend() {
        var p = ctx.kind === 'signup' ? auth.resend({ type: 'signup', email: ctx.email, options: { emailRedirectTo: back } }) : auth.resetPasswordForEmail(ctx.email, { redirectTo: back });
        p.then(function (r) { draw('code', r.error ? { text: say(r.error), ok: false } : { text: 'A new code is on its way. Only the newest one works.', ok: true }, null, ctx); });
      }
      var busy = false;
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (busy) return;
        busy = true; go.disabled = true;
        var again = function (m) { busy = false; go.disabled = false; fail(m); };
        if (mode === 'code') {
          if (code.value().length < LEN) return again('Type all ' + LEN + ' digits of the code from the email');
          auth.verifyOtp({ email: ctx.email, token: code.value(), type: ctx.kind }).then(function (r) {
            if (r.error) return again(/expired|invalid/i.test(r.error.message || '') ? 'That code is wrong or has expired. Check it, or send a new one.' : say(r.error));
            if (ctx.kind === 'signup') done(); else draw('newpw');
          });
          return;
        }
        if (mode === 'newpw') {
          if (pw.value.length < MIN_PW) return again('Use at least ' + MIN_PW + ' characters');
          if (pw.value !== pw2.value) return again('The two passwords differ');
          auth.updateUser({ password: pw.value }).then(function (r) {
            if (r.error) return again(say(r.error));
            // the same new password for their other linked sign-in emails (Records, sql/sync_password.sql); a failure here never blocks the reset
            var sync; try { sync = o.sb.schema('records').rpc('sync_password'); } catch (e) { sync = null; }
            Promise.resolve(sync).then(done, done);
          });
          return;
        }
        var e = email.value.trim().toLowerCase();
        if (!e) return again('Enter your email');
        if (e.indexOf('@') < 0) e += '@e.ntu.edu.sg';   // just the name was typed: students' NTU address (anyone else types the whole address)
        if (mode === 'signin') {
          auth.signInWithPassword({ email: e, password: pw.value }).then(function (r) { if (r.error) return again(say(r.error)); done(); });
        } else if (mode === 'signup') {
          if (pw.value.length < MIN_PW) return again('Use at least ' + MIN_PW + ' characters');
          if (pw.value !== pw2.value) return again('The two passwords differ');
          auth.signUp({ email: e, password: pw.value, options: { emailRedirectTo: back } }).then(function (r) {
            if (r.error) return again(say(r.error));
            if (r.data && r.data.session) return done();
            draw('code', null, null, { email: e, kind: 'signup' });
          });
        } else {
          auth.resetPasswordForEmail(e, { redirectTo: back }).then(function (r) {
            if (r.error) return again(say(r.error));
            draw('code', null, null, { email: e, kind: 'recovery' });
          });
        }
      });
    }
  }

  // Does the signed-in account have a password? Accounts made with Continue with Google have none, so apps hide
  // "Change password" for them. Reads the shared session (sso.js); when unsure it says yes, so the option never goes missing wrongly.
  function hasPassword() {
    try {
      var st = window.LKCSession ? window.LKCSession.storage : window.localStorage;
      var raw = st.getItem('sb-brwdgbitxisadwbuwbdi-auth-token');
      if (!raw) return true;
      var u = JSON.parse(raw).user || {}, m = u.app_metadata || {};
      var p = m.providers || (m.provider ? [m.provider] : null);
      return !p || p.indexOf('email') >= 0;
    } catch (e) { return true; }
  }

  window.LKCSignIn = { open: open, close: function () { close(true); }, hasPassword: hasPassword };
})();
