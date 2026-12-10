// TEMPLATE for a flagship event page. Copy this whole folder to src/app/events/<slug>/ (the folder name becomes the address),
// then change everything in this file. Folders starting with _ are not pages, so this template never shows on the site.
// Guide: EVENT-PAGES.md in the site folder.

import type { FlagshipMeta } from '@/lib/flagship';
import type { FlagshipTheme } from '@/components/flagship/theme';
import type { Tab } from '@/components/flagship/Kit';

// Put pictures and PDFs in public/events/<slug>/ and point to them with file('name.webp').
const file = (name: string) => `/events/my-event-2027/${name}`;

/** How the event is listed on /events. `slug` must match the folder name. `series` is the same every year. */
export const meta: FlagshipMeta = {
  slug: 'my-event-2027',
  series: 'my-event',
  title: 'My Event 2027',
  start: '2027-01-31',
  dateText: '31 January 2027',
  venue: 'LKCMedicine, Novena Campus',
  blurb: 'One sentence that makes people want to come.',
  image: file('cover.webp'),
};

/**
 * Level B looks: your colours, logo, hero photo and (optionally) a heading font. Leave a line out to use the site's.
 * `dark` must take white text; `accent` must be readable on white. Check both at https://webaim.org/resources/contrastchecker/
 */
export const theme: FlagshipTheme = {
  dark: '#1d0f1b',
  accent: '#4d0a49',
  highlight: '#ff9fe6',
  onHighlight: '#1d0f1b',
  // surface: '#f5eff5',
  // logo: file('logo.png'),
  // logoAlt: 'Organiser logos',
  // heroImage: file('hero.webp'),
  // font: { family: 'Barlow Condensed', href: 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&display=swap' },
};

/** The event's pages. '' is the overview (page.tsx); each other entry needs a folder with a page.tsx (see details/). */
export const tabs: Tab[] = [
  ['', 'Overview'],
  ['/details', 'Details'],
];

/** Everything the pages say. Add what you need; keep words here, not in the page files. */
export const event = {
  date: '31 January 2027',
  time: '2.00–5.00 PM',
  venue: 'LKCMedicine, Novena Campus',
  // Sign-ups: create the event on Activities and put its id here, so people RSVP on /events/<id>. Or use a Microsoft/Google Form link.
  activityId: '',
  formUrl: '',
  email: '',
};

export const faq: [string, string][] = [
  ['Who can come?', 'Everyone. Say so here.'],
];
