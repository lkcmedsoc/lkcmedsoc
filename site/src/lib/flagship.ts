// Flagship events: big events with their own pages at /events/<slug>, built from the event kit (see EVENT-PAGES.md).
// Each event's folder exports its `meta`; add one line to FLAGSHIPS below when a new event folder is merged.

import { meta as researchSymposium2027 } from '@/app/events/research-symposium-2027/data';

export type FlagshipMeta = {
  /** The folder name, which is also the address: /events/<slug>. */
  slug: string;
  /** The same for every year of a recurring event. /events/<series> always goes to the newest year. */
  series: string;
  title: string;
  /** First and last day, YYYY-MM-DD. The event counts as past the day after `end` (or `start`). */
  start: string;
  end?: string;
  dateText: string;
  venue?: string;
  /** One sentence for the cards on /events. */
  blurb: string;
  /** Card picture, a path in public/. */
  image?: string;
};

export const FLAGSHIPS: FlagshipMeta[] = [
  researchSymposium2027,
];

export const flagshipHref = (m: FlagshipMeta) => `/events/${m.slug}`;

/** Today in Singapore, YYYY-MM-DD. */
function todaySG() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(new Date());
}

const isPast = (m: FlagshipMeta, today = todaySG()) => (m.end ?? m.start) < today;

/** Coming up or on now, soonest first. */
export function currentFlagships() {
  const today = todaySG();
  return FLAGSHIPS.filter((m) => !isPast(m, today)).sort((a, b) => a.start.localeCompare(b.start));
}

/** Over, newest first. */
export function pastFlagships() {
  const today = todaySG();
  return FLAGSHIPS.filter((m) => isPast(m, today)).sort((a, b) => b.start.localeCompare(a.start));
}

/** The newest year of a series, for /events/<series>. */
export function latestInSeries(series: string) {
  return FLAGSHIPS.filter((m) => m.series === series).sort((a, b) => b.start.localeCompare(a.start))[0] ?? null;
}

/** Every year of a series, newest first. */
export function seriesYears(series: string) {
  return FLAGSHIPS.filter((m) => m.series === series).sort((a, b) => b.start.localeCompare(a.start));
}
