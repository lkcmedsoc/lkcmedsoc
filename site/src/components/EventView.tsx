'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, MapPin } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { browserClient, friendly, photoUrl } from '@/lib/supabase';
import { whenText } from '@/lib/dates';
import { eventICS, googleCalUrl } from '@/lib/calendar';
import type { PublicEvent } from '@/lib/events';
import AuthBox from './AuthBox';
import { SpotsPill } from './EventCard';
import { Button } from './ui/button';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

const NOTICE = 'We use your name and email only to run this event: registration, attendance and safety. Guest details are deleted after the event. By ticking this box you agree.';
const input = 'w-full rounded-lg border border-p300 bg-white px-3 py-2.5';

type Guest = { status: string; name: string; code: string };

export default function EventView({ id, initial, bare = false }: { id: string; initial: PublicEvent | null; bare?: boolean }) {
  const sb = browserClient();
  const [ev, setEv] = useState<PublicEvent | null>(initial);
  const [signedIn, setSignedIn] = useState(false);
  const [guest, setGuest] = useState<Guest | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [name, setName] = useState('');
  const [needName, setNeedName] = useState(false);
  const [g, setG] = useState({ name: '', email: '', consent: false });
  const [loaded, setLoaded] = useState(false);
  // Upcoming and earlier dates are split after the page loads, so the server and browser agree on first paint.
  const [today, setToday] = useState('');
  useEffect(() => { setToday(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' })); }, []);
  // A link like /events/<id>#s-<session> opens that session: scrolled to and highlighted (its "earlier dates" list opens too).
  const [focusId, setFocusId] = useState('');
  useEffect(() => {
    const read = () => setFocusId(/^#s-(.+)$/.exec(window.location.hash)?.[1] ?? '');
    read(); window.addEventListener('hashchange', read); return () => window.removeEventListener('hashchange', read);
  }, []);
  useEffect(() => {
    if (!focusId || !today) return;
    const t = setTimeout(() => document.getElementById('s-' + focusId)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 200);
    return () => clearTimeout(t);
  }, [focusId, today, loaded]);

  // Reload with the student's session so we see members-only events and "my RSVP".
  const load = useCallback(async () => {
    const { data: s } = await sb.auth.getSession();
    setSignedIn(!!s.session);
    const act = sb.schema('activities');
    const r = await act.rpc('public_event', { aid: id });
    if (!r.error) setEv((r.data as PublicEvent | null) ?? null);
    const saved = !s.session ? safeGet('guest_' + id) : null;
    if (saved && !(r.data as PublicEvent | null)?.my_rsvp) {
      const gs = await act.rpc('guest_rsvp_status', { aid: id, p_code: saved });
      const d = gs.data as { status: string; name: string } | null;
      if (d && d.status !== 'Cancelled') setGuest({ status: d.status, name: d.name, code: saved });
      else { safeDel('guest_' + id); setGuest(null); }
    } else setGuest(null);
    setLoaded(true);
  }, [id, sb]);

  useEffect(() => {
    void load();
    const { data } = sb.auth.onAuthStateChange(() => { void load(); });
    return () => data.subscription.unsubscribe();
  }, [load, sb]);

  async function run<T>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> {
    setBusy(true); setMsg(null);
    try { const r = await fn(); if (ok) setMsg({ text: ok, ok: true }); setBusy(false); return r; }
    catch (e) { setMsg({ text: friendly(e), ok: false }); setBusy(false); return undefined; }
  }
  const must = <T,>(res: { data: T; error: unknown }) => { if (res.error) throw res.error; return res.data; };

  async function rsvp() {
    const r = await run(async () => must(await sb.schema('activities').rpc('rsvp', { aid: id, p_name: name.trim() || null })) as { status?: string } | null);
    if (r?.status) { setNeedName(false); await load(); setMsg({ text: r.status === 'Going' ? 'You are going' : 'Added to the waitlist', ok: true }); }
    else setNeedName(true); // like the portal: if it failed, ask for a name in case that is what was missing
  }
  async function cancelMine() {
    if (!confirm('Cancel your place?')) return;
    if (await run(async () => must(await sb.schema('activities').rpc('cancel_rsvp', { aid: id })), 'Cancelled') !== undefined) await load();
  }
  async function guestRsvp() {
    const r = await run(async () => must(await sb.schema('activities').rpc('guest_rsvp', { aid: id, p_name: g.name, p_email: g.email, p_consent: g.consent })) as { code?: string } | null);
    if (r?.code) { safeSet('guest_' + id, r.code); await load(); }
  }
  async function cancelGuest() {
    if (!guest || !confirm('Cancel your registration?')) return;
    if (await run(async () => must(await sb.schema('activities').rpc('guest_cancel_rsvp', { aid: id, p_code: guest.code })), 'Cancelled') !== undefined) { safeDel('guest_' + id); await load(); }
  }

  if (!ev) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-12">
        <h1 className="display text-4xl">{loaded ? 'Event not found' : 'Loading…'}</h1>
        {loaded ? <p className="text-muted">{signedIn ? 'This event is not open, or the link is wrong.' : 'This event may be for students only. Sign in with your NTU email to see it.'}</p> : null}
        {loaded && !signedIn ? <AuthBox onSignedIn={load} /> : null}
        <p><Link className="underline" href="/events">All events</Link></p>
      </div>
    );
  }

  const url = typeof window !== 'undefined' ? window.location.origin + '/events/' + (ev.slug || ev.id) : '';
  const done = ev.status === 'Completed';
  const ticketFor = guest ?? (ev.my_rsvp ? { status: ev.my_rsvp.status, code: ev.my_rsvp.code, name: '' } : null);

  function downloadIcs() {
    const blob = new Blob([eventICS(ev!, url)], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = ev!.title.replace(/[^\w]+/g, '-').toLowerCase() + '.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const allSessions = ev.sessions ?? [];
  const past = today ? allSessions.filter((x) => (x.end_date ?? x.start_date ?? '') < today) : [];
  const upcoming = today ? allSessions.filter((x) => (x.end_date ?? x.start_date ?? '') >= today) : allSessions;

  return (
    <article>
      {bare ? null : <div className="bg-p900 text-white">
        <div className="mx-auto max-w-3xl px-4 pt-8 pb-10">
          {ev.cover_url ? <img src={photoUrl(ev.cover_url)} alt="" className="mb-6 aspect-[16/9] w-full rounded-xl object-cover" /> : null}
          <div className="text-sm text-p300">{ev.body}</div>
          <h1 className="display mt-1 text-5xl text-white">{ev.title}</h1>
          <div className="mt-3 text-lg">{whenText(ev)}</div>
          {ev.venue ? <div className="text-p300">{ev.venue}</div> : null}
          {ev.team_only ? <span className="mt-3 inline-block rounded-full bg-mist px-2 py-0.5 text-xs text-p900">Team only: follow along here</span>
            : ev.visibility === 'Members' ? <span className="mt-3 inline-block rounded-full bg-mist px-2 py-0.5 text-xs text-p900">Students only</span> : null}
        </div>
      </div>}
      <div className={bare ? 'space-y-5' : 'mx-auto max-w-3xl space-y-5 px-4 py-8'}>
        {ev.summary && !bare ? <p className="whitespace-pre-wrap">{ev.summary}</p> : null}

        {ev.sessions?.length ? (
          <section aria-labelledby="sessions-h" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="sessions-h" className="text-sm font-bold tracking-[.12em] text-muted uppercase">Sessions</h2>
            </div>
            <ul className="divide-y divide-line border-y border-line">
              {upcoming.map((x) => <SessionRow key={x.id} x={x} ev={ev} url={url} done={done} focus={focusId === x.id} />)}
            </ul>
            {past.length ? (
              <details className="text-sm text-muted" open={past.some((x) => x.id === focusId) || undefined}>
                <summary className="cursor-pointer py-1 font-bold marker:text-p300 hover:text-p900">{past.length} earlier date{past.length === 1 ? '' : 's'}</summary>
                <ul className="mt-1 divide-y divide-line border-y border-line">
                  {past.map((x) => <SessionRow key={x.id} x={x} ev={ev} url={url} done focus={focusId === x.id} />)}
                </ul>
              </details>
            ) : null}
          </section>
        ) : null}

        {!done && ev.start_date && !ev.sessions?.length ? <div><AddToCalendar cal={ev} url={url} name={ev.title} compactOnPhone={false} /></div> : null}

        {msg ? <p role="status" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-green-100 text-ok' : 'bg-red-100 text-bad'}`}>{msg.text}</p> : null}

        {ticketFor ? (
          <div className="space-y-3 rounded-xl border border-line bg-p50 p-4" data-testid="ticket">
            <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${ticketFor.status === 'Waitlist' ? 'bg-amber-100 text-amber-800' : 'bg-p900 text-white'}`}>{ticketFor.status === 'Waitlist' ? 'On the waitlist' : 'You are going'}</span>
            {ticketFor.name ? <div>{ticketFor.name}</div> : null}
            <p className="text-sm text-muted">{ticketFor.status === 'Waitlist' ? 'We will move you up automatically if a place opens, and you can still check in on the day.' : 'Show this code at the door, or scan the event screen when you arrive.'}</p>
            <div className="inline-block rounded-xl border border-line bg-white p-2"><QRCodeSVG value={ticketFor.code} size={200} /></div>
            <div className="text-sm text-muted">Your code: {ticketFor.code}</div>
            <Button variant="danger" onClick={guest ? cancelGuest : cancelMine} disabled={busy}>Cancel my place</Button>
          </div>
        ) : !ev.rsvp_open ? (
          done ? <p className="text-sm text-muted">This event has finished.</p> : null
        ) : signedIn ? (
          <div className="space-y-3 rounded-xl border border-line bg-p50 p-4">
            <SpotsPill ev={ev} />
            {needName ? <input className={input} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" /> : null}
            <div><Button onClick={() => void rsvp()} disabled={busy}>{ev.spots_left === 0 ? 'Join the waitlist' : 'RSVP'}</Button></div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-3 rounded-xl border border-line bg-p50 p-4">
              <SpotsPill ev={ev} />
              <div>NTU student or staff? Sign in to RSVP in one tap.</div>
              {!showAuth ? <Button onClick={() => setShowAuth(true)}>Sign in to RSVP</Button> : null}
            </div>
            {showAuth ? <AuthBox onSignedIn={load} /> : null}
            {ev.guest_rsvp_open ? (
              <form className="space-y-3 rounded-xl border border-line bg-p50 p-4" onSubmit={(e) => { e.preventDefault(); void guestRsvp(); }}>
                <h3 className="text-lg font-bold">Not from NTU? Register as a guest</h3>
                <input className={input} placeholder="Full name" autoComplete="name" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} aria-label="Full name" />
                <input className={input} type="email" placeholder="Email" autoComplete="email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} aria-label="Email" />
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 size-4 accent-p900" checked={g.consent} onChange={(e) => setG({ ...g, consent: e.target.checked })} /><span>{NOTICE} Questions: lkcmedsoc@gmail.com.</span></label>
                <Button type="submit" disabled={busy}>Register as a guest</Button>
              </form>
            ) : null}
          </div>
        )}

        {signedIn && !bare ? <p><Button variant="outline" size="sm" onClick={() => void sb.auth.signOut()}>Sign out</Button></p> : null}
        {bare ? null : <p><Link className="underline" href="/events">All events</Link></p>}
        {ev.rsvp_open || ticketFor ? <p className="text-xs text-muted">Checking in on the day is done at the portal (scan the organisers&rsquo; QR code).</p> : null}
      </div>
    </article>
  );
}

function safeGet(k: string) { try { return localStorage.getItem('site_' + k); } catch { return null; } }
function safeSet(k: string, v: string) { try { localStorage.setItem('site_' + k, v); } catch { /* private window */ } }
function safeDel(k: string) { try { localStorage.removeItem('site_' + k); } catch { /* ignore */ } }

function SessionRow({ x, ev, url, done, focus }: { x: NonNullable<PublicEvent['sessions']>[number]; ev: PublicEvent; url: string; done: boolean; focus?: boolean }) {
  return (
    <li id={'s-' + x.id} aria-current={focus ? 'true' : undefined} className={`flex items-start justify-between gap-4 py-3.5 transition-colors ${focus ? '-mx-3 rounded-lg bg-mist/60 px-3' : ''}`}>
      <div className="min-w-0 space-y-0.5">
        {x.label ? <div className={`leading-snug font-bold ${done ? 'text-muted' : 'text-p900'}`}>{x.label}</div> : null}
        <div className={`text-sm ${done ? 'text-muted' : 'text-ink'}`}>{whenText(x)}</div>
        {x.venue ? <div className="flex items-start gap-1.5 text-sm text-muted"><MapPin aria-hidden className="mt-0.5 size-3.5 shrink-0" />{x.venue}</div> : null}
      </div>
      {!done && x.start_date ? <AddToCalendar cal={{ ...x, title: x.label ? `${ev.title}: ${x.label}` : ev.title, summary: ev.summary }} url={url} name={x.label || 'this date'} /> : null}
    </li>
  );
}

/** One "Add to calendar" button with a small menu: Google Calendar, or a .ics file for Apple and Outlook. */
function AddToCalendar({ cal, url, name, compactOnPhone = true }: { cal: Parameters<typeof googleCalUrl>[0] & { title: string }; url: string; name: string; compactOnPhone?: boolean }) {
  const item = 'flex w-full items-center rounded-lg px-3 py-2 text-left text-sm font-bold text-p900 transition-colors hover:bg-p50';
  const download = () => {
    const blob = new Blob([eventICS(cal, url)], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = cal.title.replace(/[^\w]+/g, '-').toLowerCase() + '.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  return (
    <Popover>
      <PopoverTrigger
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-sm font-bold text-p900 transition-colors hover:border-p500 hover:bg-p50"
        aria-label={`Add ${name} to calendar`}
      ><CalendarPlus aria-hidden className="size-4" /><span className={compactOnPhone ? 'max-sm:sr-only' : ''}>Add to calendar</span></PopoverTrigger>
      <PopoverContent className="w-56 p-1.5" align="start">
        <a className={item} href={googleCalUrl(cal, url)} target="_blank" rel="noopener">Google Calendar</a>
        <button type="button" className={item} onClick={download}>Apple / Outlook (.ics)</button>
      </PopoverContent>
    </Popover>
  );
}
