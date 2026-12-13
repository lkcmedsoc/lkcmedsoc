'use client';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState, type ReactNode } from 'react';
import { DataProvider } from '@plasmicapp/loader-nextjs';
import { browserClient, photoUrl } from '@/lib/supabase';
import { fetchBodies } from '@/lib/records-client';
import { committeeMap, type Body } from '@/lib/records';
import { eventTone } from '@/lib/tones';
import type { PublicEvent } from '@/lib/events';
import { fmtTime, whenText, ymd } from '@/lib/dates';
import { useHubSeed } from './HubSeed';
import { usePaging } from './paging';
// Every event opens in the dialog from the list; a flagship event's own page is the dialog's "Full event page" link.
const eventHref = (id: string, slug?: string | null) => `/events/${slug || id}`;

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export type EventsHubRef = {
  setSearch: (query: string) => void;
  setCommittee: (name: string) => void; toggleCommittee: (name: string) => void;
  setMonth: (key: string) => void; toggleMonth: (key: string) => void;
  setRsvpOnly: (on: boolean) => void; toggleRsvpOnly: () => void;
  setOpenToEveryone: (on: boolean) => void; toggleOpenToEveryone: () => void;
  nextPage: () => void; prevPage: () => void; goToPage: (page: number) => void;
  clearFilters: () => void;
  openEvent: (id: string) => void; closeEvent: () => void;
  prevMonth: () => void; nextMonth: () => void; setCalendarMonth: (key: string) => void;
};

const monthKey = (e: PublicEvent) => { const d = ymd(e.start_date); return d ? `${d[0]}-${String(d[1]).padStart(2, '0')}` : 'tbc'; };
const monthLabel = (k: string) => (k === 'tbc' ? 'Date to be confirmed' : `${LONG[+k.split('-')[1] - 1]} ${k.split('-')[0]}`);

const daysBetween = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
const shiftMonth = (k: string, by: number) => { const [y, m] = k.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const todayKey = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };

export function toEvent(e: PublicEvent, cmap: Record<string, string>, bodies: Body[]) {
  const d = ymd(e.start_date); const committee = e.body ? cmap[e.body] ?? '' : '';
  const committeeBody = bodies.find((b) => b.level === 'Committee' && b.name === committee);
  const organiserBody = e.body ? bodies.find((b) => b.name === e.body) : undefined;
  const byGroup = !!organiserBody && organiserBody.level !== 'Committee';
  // Run by a group (a CCA, project or student group): show and colour it as the group, falling back to its committee's colour.
  const tone = eventTone((byGroup ? organiserBody?.color : null) || committeeBody?.color);
  const endDate = e.end_date && e.end_date > (e.start_date ?? '') ? e.end_date : (e.start_date ?? '');
  const dayCount = e.start_date && endDate ? daysBetween(e.start_date, endDate) + 1 : 1;
  const spotsText = !e.rsvp_open ? '' : e.spots_left == null ? 'RSVP open' : e.spots_left === 0 ? 'Full: waitlist open' : `${e.spots_left} spot${e.spots_left === 1 ? '' : 's'} left`;
  return {
    color: tone.bg, onColor: tone.fg, tint: tone.tint, overlay: tone.overlay, isMultiDay: dayCount > 1, dayCount, multiDayText: dayCount > 1 ? `${dayCount}-day event` : '', organiserText: e.body ? `Organised by ${e.body}` : '', lastDate: endDate,
    id: e.id, key: e.session_id || e.id, sessionLabel: e.session_label ?? '', seriesPos: e.series_pos ?? 0, moreDates: e.series_pos === 1 && (e.series_left ?? 0) > 1 ? (e.series_left ?? 1) - 1 : 0, title: e.title, venue: e.venue ?? '', summary: e.summary ?? '', organiser: e.body ?? '', committee, committeeShort: committee.replace(/ Committee$/, ''), groupLabel: byGroup ? (e.body ?? '') : committee.replace(/ Committee$/, ''),
    startDate: e.start_date ?? '', endDate: e.end_date ?? '', startTime: fmtTime(e.start_time), endTime: fmtTime(e.end_time), whenText: whenText(e),
    day: d ? String(d[2]) : '', dayRange: (() => { const z = ymd(endDate); return d && z && dayCount > 1 && z[1] === d[1] ? `${d[2]}–${z[2]}` : ''; })(), tileMonth: (() => { const z = ymd(endDate); return d && z && dayCount > 1 && z[1] !== d[1] ? `${SHORT[d[1] - 1]}–${SHORT[z[1] - 1]}` : ''; })(), monthShort: d ? SHORT[d[1] - 1] : 'TBC', monthKey: monthKey(e), monthLabel: monthLabel(monthKey(e)),
    cover: e.cover_url ? photoUrl(e.cover_url) : '', hasCover: !!e.cover_url,
    link: eventHref(e.id, e.slug), sessionLink: e.session_id ? `${eventHref(e.id, e.slug)}#s-${e.session_id}` : eventHref(e.id, e.slug), featured: !!e.featured, takesRsvp: !!e.takes_rsvp, rsvpOpen: !!e.rsvp_open, guestRsvpOpen: !!e.guest_rsvp_open, checkinOpen: !!e.checkin_open,
    spotsLeft: e.spots_left ?? null, spotsText, isFull: e.rsvp_open ? e.spots_left === 0 : false, ntuOnly: !e.team_only && e.visibility === 'Members', teamOnly: !!e.team_only,
    joinText: e.team_only ? 'Team only' : e.visibility === 'Members' ? 'Students only' : 'Open to all',
  };
}

export type EventsHubProps = { children?: ReactNode; className?: string; limit?: number; pageSize?: number; defaultRsvpOnly?: boolean; defaultCommittee?: string };
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export type EventsHubOptions = { limit?: number; pageSize?: number; defaultRsvpOnly?: boolean; defaultCommittee?: string };
export type EventsHubData = ReturnType<typeof useEventsHub>['hub'];
export type HubEvent = ReturnType<typeof toEvent>;

/** The events, filters, month calendar and paging behind the Events hub, for code components that draw their own layout (EventsListing). */
export function useEventsHub({ limit = 0, pageSize = 0, defaultRsvpOnly = false, defaultCommittee = '' }: EventsHubOptions = {}) {
  const hubSeed = useHubSeed();
  const [state, setState] = useState<{ events: PublicEvent[]; cmap: Record<string, string>; bodies: Body[]; failed: boolean } | null>(() => (hubSeed?.events && hubSeed.bodies ? { events: hubSeed.events, cmap: committeeMap(hubSeed.bodies), bodies: hubSeed.bodies, failed: false } : null));
  const [q, setQ] = useState(''); const [picked, setPicked] = useState<string[]>(() => list(defaultCommittee)); const [month, setMonth] = useState('');
  const [rsvp, setRsvp] = useState(() => !!defaultRsvpOnly); const [open, setOpen] = useState(false);
  const [, setSignedIn] = useState(false);
  // The month view also shows what already happened, so it has its own feed (the list stays upcoming-only).
  const [calRaw, setCalRaw] = useState<PublicEvent[] | null>(null);
  useEffect(() => {
    let off = false;
    void (async () => { try { const r = await browserClient().schema('activities').rpc('calendar_events'); if (!off && !r.error) setCalRaw((r.data ?? []) as PublicEvent[]); } catch { /* fall back to the upcoming feed */ } })();
    return () => { off = true; };
  }, []);
  useEffect(() => { void browserClient().auth.getSession().then(({ data }) => setSignedIn(!!data.session)).catch(() => {}); }, []);
  useEffect(() => {
    if (state) return; // already seeded by the server
    let off = false;
    (async () => {
      try {
        const [ev, bodies] = await Promise.all([browserClient().schema('activities').rpc('upcoming_events'), fetchBodies().catch(() => [])]);
        if (ev.error) throw ev.error;
        if (!off) setState({ events: (ev.data ?? []) as PublicEvent[], cmap: committeeMap(bodies), bodies, failed: false });
      } catch { if (!off) setState({ events: [], cmap: {}, bodies: [], failed: true }); }
    })();
    return () => { off = true; };
  }, []);
  useEffect(() => { setRsvp(!!defaultRsvpOnly); setPicked(list(defaultCommittee)); }, [defaultRsvpOnly, defaultCommittee, state]);

  const all = useMemo(() => (state?.events ?? []).map((e) => toEvent(e, state?.cmap ?? {}, state?.bodies ?? [])), [state]);
  const calAll = useMemo(() => (calRaw ? calRaw.map((e) => toEvent(e, state?.cmap ?? {}, state?.bodies ?? [])) : all), [calRaw, state, all]);
  const pass = (e: (typeof all)[number], useMonth: boolean) => {
    if (q && !`${e.title} ${e.venue} ${e.organiser}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (picked.length && !picked.some((p) => p.toLowerCase() === e.committee.toLowerCase() || p.toLowerCase() === e.committeeShort.toLowerCase())) return false;
    if (useMonth && month && e.monthKey !== month) return false;
    if (rsvp && !e.rsvpOpen) return false;
    // "Events I can join": no sign-up needed, or RSVP is open. A fixed group (RSVP, closed) is not joinable.
    if (open && (e.teamOnly || (e.takesRsvp && !e.rsvpOpen))) return false;
    return true;
  };
  // The list shows one card for a repeating series (its next date); the month view below keeps every date.
  const matches = all.filter((e) => pass(e, true) && e.seriesPos <= 1);
  const [calKey, setCalKey] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const paging = usePaging(matches.length, pageSize, [q, picked.join('|'), month, rsvp, open].join('~'));
  const shown = pageSize > 0 ? matches.slice(paging.from, paging.to) : limit > 0 ? matches.slice(0, limit) : matches;
  const dirty = !!(q || picked.length || month || rsvp || open);
  const clear = () => { setQ(''); setPicked([]); setMonth(''); setRsvp(false); setOpen(false); };
  const isPicked = (name: string) => picked.some((p) => p.toLowerCase() === name.toLowerCase() || p.toLowerCase() === name.replace(/ Committee$/, '').toLowerCase());
  const actions: EventsHubRef = {
    setSearch: (v: string) => setQ(v ?? ''), setCommittee: (n: string) => setPicked(n ? [n] : []), toggleCommittee: (n: string) => setPicked((p) => (p.some((x) => x.toLowerCase() === (n ?? '').toLowerCase()) ? p.filter((x) => x.toLowerCase() !== (n ?? '').toLowerCase()) : [...p, n])),
    setMonth: (k: string) => setMonth(k ?? ''), toggleMonth: (k: string) => setMonth((m) => (m === k ? '' : k)),
    openEvent: (id: string) => setSelectedId(id ?? ''), closeEvent: () => setSelectedId(''),
    prevMonth: () => setCalKey((k) => shiftMonth(k || firstKey, -1)), nextMonth: () => setCalKey((k) => shiftMonth(k || firstKey, 1)), setCalendarMonth: (k: string) => setCalKey(k ?? ''),
    setRsvpOnly: (on: boolean) => setRsvp(!!on), toggleRsvpOnly: () => setRsvp((r) => !r),
    setOpenToEveryone: (on: boolean) => setOpen(!!on), toggleOpenToEveryone: () => setOpen((o) => !o), nextPage: paging.next, prevPage: paging.prev, goToPage: paging.go, clearFilters: clear,
  };

  const committees = Array.from(new Set(all.map((e) => e.committee).filter(Boolean))).sort().map((name) => ({ name, short: name.replace(/ Committee$/, ''), isSelected: isPicked(name), count: all.filter((e) => e.committee === name).length }));
  const months = Array.from(new Set(all.map((e) => e.monthKey))).filter((k) => k !== 'tbc').sort().map((key) => ({ key, label: monthLabel(key), short: SHORT[+key.split('-')[1] - 1], isSelected: month === key, count: all.filter((e) => e.monthKey === key).length }));
  const monthGroups = Array.from(new Set(shown.map((e) => e.monthKey))).sort().map((key) => ({ key, label: monthLabel(key), events: shown.filter((e) => e.monthKey === key) }));
  // The yellow notice strip: something important, meaning an event that opens for RSVP or starts within two weeks.
  const next = all[0]; const nd = next ? ymd(next.startDate) : null;
  const days = nd ? Math.round((Date.UTC(nd[0], nd[1] - 1, nd[2]) - Date.now()) / 864e5) : null;
  const notice = { show: !!next && (next.rsvpOpen || (days !== null && days <= 14)), text: next ? `${next.rsvpOpen ? 'RSVP open' : 'Coming up'}: ${next.title}` : '', link: next?.link ?? '', daysAway: days };

  // Month view: the chosen month (default: the month of the next event, else this month) as weeks of days. Filters apply except the month filter.
  const nowKey = todayKey();
  // The slides above the list. Any listed event qualifies unless its RSVP is closed (it takes RSVPs but they are shut or it is full) or it is team-only:
  //   Happening now: of those running today, the one that started most recently.  Next up: the soonest one still to start.
  //   Featured: the ones ExCo has pinned.  An event shows once, under the first label it earns.
  const spotlight = (() => {
    const ok = all.filter((e) => !(e.takesRsvp && (!e.rsvpOpen || e.isFull)) && !e.teamOnly && e.seriesPos <= 1 && e.startDate);
    const slides: { kind: 'now' | 'next' | 'featured'; label: string; days: number; event: (typeof all)[number] }[] = [];
    const add = (kind: 'now' | 'next' | 'featured', label: string, e?: (typeof all)[number]) => { if (e && !slides.some((s) => s.event.id === e.id)) slides.push({ kind, label, days: daysBetween(nowKey, e.startDate.slice(0, 10)), event: e }); };
    const running = ok.filter((e) => e.startDate.slice(0, 10) <= nowKey && e.lastDate >= nowKey).sort((a, b) => b.startDate.localeCompare(a.startDate));
    const coming = ok.filter((e) => e.startDate.slice(0, 10) > nowKey).sort((a, b) => a.startDate.localeCompare(b.startDate));
    add('now', 'Happening now', running[0]);
    add('next', 'Next up', coming[0]);
    ok.filter((e) => e.featured).sort((a, b) => a.startDate.localeCompare(b.startDate)).slice(0, 3).forEach((e) => add('featured', 'Featured', e));
    return slides;
  })();
  const firstKey = all[0]?.monthKey && all[0].monthKey !== 'tbc' ? all[0].monthKey : nowKey.slice(0, 7);
  const cKey = calKey || firstKey;
  const calEvents = calAll.filter((e) => pass(e, false));
  const [cy, cm] = cKey.split('-').map(Number);
  const lead = new Date(Date.UTC(cy, cm - 1, 1)).getUTCDay();
  const dim = new Date(Date.UTC(cy, cm, 0)).getUTCDate();
  const cells = Math.ceil((lead + dim) / 7) * 7;
  const calDays = Array.from({ length: cells }, (_, i) => {
    const d = new Date(Date.UTC(cy, cm - 1, 1 - lead + i));
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    const events = calEvents.filter((e) => e.startDate && date >= e.startDate.slice(0, 10) && date <= e.lastDate).map((e) => { const n = daysBetween(e.startDate.slice(0, 10), date) + 1; const wd = new Date(date + 'T00:00:00Z').getUTCDay(); return { ...e, isPast: e.lastDate < nowKey, dayNumber: n, isFirstDay: n === 1, showLabel: n === 1 || wd === 0, spanText: e.isMultiDay ? `Day ${n} of ${e.dayCount}` : '' }; });
    return { date, day: d.getUTCDate(), inMonth: d.getUTCMonth() === cm - 1, isToday: date === nowKey, hasEvents: events.length > 0, events };
  });
  const calendar = {
    key: cKey, label: monthLabel(cKey), year: cy, monthName: LONG[cm - 1], weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    days: calDays, weeks: Array.from({ length: cells / 7 }, (_, w) => ({ days: calDays.slice(w * 7, w * 7 + 7) })),
    eventCount: new Set(calDays.filter((d) => d.inMonth).flatMap((d) => d.events.map((e) => e.id))).size,
    months: Array.from({ length: 12 }, (_, i) => { const key = `${cy}-${String(i + 1).padStart(2, '0')}`; return { key, short: SHORT[i], isSelected: key === cKey, hasEvents: calEvents.some((e) => e.monthKey === key) }; }),
  };

  const hub = {
    isLoading: !state, hasError: !!state?.failed, items: shown, totalCount: matches.length, shownCount: shown.length, allCount: all.length, hasMatches: shown.length > 0,
    countText: `${matches.length} event${matches.length === 1 ? '' : 's'}${dirty ? ' match' : ' coming up'}`, monthGroups, committees, months, calendar, selected: all.find((e) => e.id === selectedId) ?? null, hasSelected: !!all.find((e) => e.id === selectedId), next: next ?? null, spotlight, notice,
    activeSearch: q, ...paging.fields, selectedCommittee: committees.find((c) => c.isSelected)?.name ?? '', selectedCommittees: committees.filter((c) => c.isSelected).map((c) => c.name), selectedCommitteeMap: Object.fromEntries(committees.map((c) => [c.name, c.isSelected])), selectedCommitteeCount: committees.filter((c) => c.isSelected).length, selectedMonth: month, isRsvpOnly: rsvp, isOpenToEveryone: open, isFiltering: dirty,
  };
  return { hub, actions };
}

// Loads the upcoming events and keeps the filters. It draws nothing itself: Studio gets the data ($ctx.eventsHub) and actions to build any layout.
const EventsHub = forwardRef<EventsHubRef, EventsHubProps>(function EventsHub({ children, className = '', ...options }, ref) {
  const { hub, actions } = useEventsHub(options);
  useImperativeHandle(ref, () => actions);
  // The coded rows (EventsListing) open an event through this: they announce it on the window, and a page with a lightbox designed in Studio shows it.
  useEffect(() => {
    const open = (e: Event) => actions.openEvent((e as CustomEvent<string>).detail);
    document.documentElement.dataset.eventLightbox = '1';
    window.addEventListener('lkc:open-event', open);
    return () => { window.removeEventListener('lkc:open-event', open); delete document.documentElement.dataset.eventLightbox; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <DataProvider name="eventsHub" data={hub}><div className={className}>{children}</div></DataProvider>;
});
export default EventsHub;
