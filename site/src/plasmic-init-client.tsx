'use client';
import * as React from 'react';
import { PlasmicRootProvider } from '@plasmicapp/loader-nextjs';
import { PLASMIC } from './plasmic-init';
import EventsHub from '@/components/hubs/EventsHub';
import EventActions from '@/components/hubs/EventActions';
import NewsHub from '@/components/hubs/NewsHub';
import PostPageHub from '@/components/hubs/PostPageHub';
import PostBody from '@/components/hubs/PostBody';
import UpcomingEventCards from '@/components/events/UpcomingEventCards';
import RollingNumber from '@/components/blocks/RollingNumber';
import HeroSpotlight from '@/components/blocks/HeroSpotlight';
import HouseStrip from '@/components/blocks/HouseStrip';
import EventPageHub from '@/components/hubs/EventPageHub';
import PeopleHub from '@/components/hubs/PeopleHub';
import HonourHub from '@/components/hubs/HonourHub';
import { HonourWriteup, BodyAbout } from '@/components/hubs/HonourParts';
import { CommitteePageHub, HousePageHub, HousesHub } from '@/components/hubs/BodyHubs';
import GroupsHub from '@/components/groups/GroupsHub';
import GroupPageHub from '@/components/groups/GroupPageHub';
import { GroupAbout, GroupSocialIcon } from '@/components/groups/GroupPageParts';
import Avatar from '@/components/Avatar';
import FlagshipEvents from '@/components/flagship/FlagshipEvents';
import EventsListing from '@/components/events/EventsListing';

export function ClientPlasmicRootProvider(props: Omit<React.ComponentProps<typeof PlasmicRootProvider>, 'loader'>) {
  return <PlasmicRootProvider loader={PLASMIC} {...props} />;
}

// The pieces that appear in Plasmic's "Add" menu. They show real, live data.


// Layout pieces for Plasmic. Drag them onto a page, then change the words, photos and links in the right-hand panel.
import Reveal from '@/components/blocks/Reveal';
import SafeImage from '@/components/SafeImage';

PLASMIC.registerComponent(Reveal, {
  name: 'Reveal', displayName: 'Fade in on scroll', description: 'Wrap anything to make it fade in when it scrolls into view.',
  props: { children: 'slot', delay: { type: 'number', defaultValue: 0, displayName: 'Delay (ms)' } },
  importPath: '@/components/blocks/Reveal',
});
// Header building blocks: behaviour from code, everything inside is designed in Studio.
// The site's own header with its content editable. Student Groups' sub-items come from the database, so they are left empty here.
const linkFields = { label: { type: 'string' as const }, href: { type: 'string' as const, displayName: 'Link' }, note: { type: 'string' as const, displayName: 'One-line description' } };
const defaultItems = NAV.map((n) => ({ label: n.label, href: n.href, note: n.note ?? '', children: n.href === '/student-groups' ? [] : (n.children ?? []).map((c) => ({ label: c.label, href: c.href, note: c.note ?? '' })) }));
PLASMIC.registerComponent(SiteHeaderBlock, {
  name: 'SiteHeaderBlock', displayName: 'Site header (editable content)',
  description: "The site's own header: same look, sticky slide-away, drop-down curtains, search and phone menu, with its words and links editable. Menu items edited here replace the shared menu for this header only.",
  props: {
    logoText: { type: 'string', defaultValue: 'LKCMedSoc', displayName: 'Logo text' },
    tagline: { type: 'string', defaultValue: 'Students\u2019 Medical Society', displayName: 'Words beside the logo (wide screens)' },
    menuItems: {
      type: 'array', displayName: 'Menu items',
      description: "Top-level items and the links in each drop-down. Student Groups' list is filled from the database when its sub-items are empty. The apps' shared menu (menu.json) is not changed by edits here.",
      itemType: { type: 'object', nameFunc: (i: { label?: string }) => i?.label, fields: { ...linkFields, children: { type: 'array', displayName: 'Drop-down links', itemType: { type: 'object', nameFunc: (i: { label?: string }) => i?.label, fields: linkFields } } } },
      defaultValue: defaultItems,
    },
    highlights: {
      type: 'array', displayName: 'Highlight cards',
      description: 'A card beside a drop-down. Add one per menu you want it on. There are none by default.',
      itemType: {
        type: 'object', nameFunc: (i: { menu?: string; title?: string }) => `${i?.menu ?? ''}: ${i?.title ?? ''}`,
        fields: {
          menu: { type: 'choice', options: ['student-groups', 'about', 'resources'], displayName: 'Show on this menu' },
          eyebrow: { type: 'string', displayName: 'Small label' }, title: { type: 'string' }, body: { type: 'string' },
          linkText: { type: 'string', displayName: 'Link text' }, url: { type: 'string', displayName: 'Link' },
        },
      },
      defaultValue: [],
    },
    ctaText: { type: 'string', defaultValue: 'Apply', displayName: 'Button text' },
    ctaUrl: { type: 'string', defaultValue: 'https://www.ntu.edu.sg/medicine/education/bachelor-of-medicine-and-bachelor-of-surgery-%28mbbs%29', displayName: 'Button link' },
    showSignIn: { type: 'boolean', defaultValue: true, displayName: 'Show the Sign in button', description: 'Opens a sign-in lightbox. Once signed in it shows the person\u2019s initial with a Sign out menu. On phones it is a row at the top of the menu.' },
    signInText: { type: 'string', defaultValue: 'Sign in', displayName: 'Sign in button text' },
    searchText: { type: 'string', defaultValue: 'Search pages and CCAs', displayName: 'Phone menu: search box wording' },
    signedInText: { type: 'string', defaultValue: 'Signed in as', displayName: 'Phone menu: "Signed in as" wording' },
    signOutText: { type: 'string', defaultValue: 'Sign out', displayName: 'Phone menu: Sign out button' },
    quickTitle: { type: 'string', defaultValue: 'Quick links for students', displayName: 'Phone menu: quick links heading' },
    resourcesText: { type: 'string', defaultValue: 'Resources', displayName: 'Phone menu: Resources button' },
    hereText: { type: 'string', defaultValue: 'You are here', displayName: 'Phone menu: current page marker' },
    signInWords: { type: 'object', displayName: 'Sign-in dialog wording', description: 'Leave a box empty to keep the usual wording. In the two code introductions, {n} becomes the number of digits (the wording "an" assumes 8).', fields: {
      signinTitle: { type: 'string', defaultValue: 'Sign in', displayName: 'Sign in: title' },
      signinIntro: { type: 'string', defaultValue: 'Use your NTU email. One account works on every LKCMedSoc site.', displayName: 'Sign in: intro' },
      signinButton: { type: 'string', defaultValue: 'Sign in', displayName: 'Sign in: button' },
      emailLabel: { type: 'string', defaultValue: 'Email', displayName: 'Email field label' },
      passwordLabel: { type: 'string', defaultValue: 'Password', displayName: 'Password field label' },
      forgotLink: { type: 'string', defaultValue: 'Forgot password?', displayName: 'Forgot password link' },
      googleButton: { type: 'string', defaultValue: 'Continue with Google', displayName: 'Google button' },
      noAccount: { type: 'string', defaultValue: 'No account yet? ', displayName: 'Footer: no account' },
      createOne: { type: 'string', defaultValue: 'Create one', displayName: 'Footer: create link' },
      signupTitle: { type: 'string', defaultValue: 'Create an account', displayName: 'Create account: title' },
      signupIntro: { type: 'string', defaultValue: 'Use your NTU email. We email you a {n}\u2011digit code to confirm it is yours.', displayName: 'Create account: intro' },
      signupButton: { type: 'string', defaultValue: 'Create account', displayName: 'Create account: button' },
      haveAccount: { type: 'string', defaultValue: 'Already have an account? ', displayName: 'Footer: have account' },
      signInLink: { type: 'string', defaultValue: 'Sign in', displayName: 'Footer: sign in link' },
      forgotTitle: { type: 'string', defaultValue: 'Reset your password', displayName: 'Reset: title' },
      forgotIntro: { type: 'string', defaultValue: 'We email you an {n}\u2011digit code. Type it in, then choose a new password.', displayName: 'Reset: intro' },
      forgotButton: { type: 'string', defaultValue: 'Email me a code', displayName: 'Reset: button' },
    } },
    hideOnScrollDown: { type: 'boolean', defaultValue: true, displayName: 'Slide away when scrolling down', description: 'Slides off when scrolling down past 80px and comes straight back on any scroll up. Never hides inside Studio.' },
    pinned: { type: 'choice', options: ['fixed', 'sticky'], defaultValue: 'fixed', displayName: 'Pinned to', description: 'fixed: the window, so it works anywhere on the page. sticky: only works if its parent box is as tall as the page.' },
    previewOpenMenu: { type: 'choice', options: ['none', 'student-groups', 'about', 'resources'], defaultValue: 'none', displayName: 'Show this drop-down open (Studio only)', description: 'Holds a drop-down open on the canvas so you can see it. Has no effect on the live site. The desktop menu shows at 1024px wide or more.' },
  },
  importPath: '@/components/SiteHeaderBlock',
});
PLASMIC.registerComponent(HoverLift, {
  name: 'HoverLift', displayName: 'Hover lift', description: 'Wrap a card or any block so it rises slightly with the brand shadow when hovered. Links that wrap a card already do this without it.',
  props: { children: 'slot' }, importPath: '@/components/blocks/HoverLift',
});
PLASMIC.registerComponent(SafeImage, {
  name: 'SafeImage', displayName: 'Photo', description: 'A photo that resizes itself and never shows a broken box.',
  props: {
    src: { type: 'imageUrl', displayName: 'Photo' }, alt: { type: 'string', displayName: 'Description (for screen readers)' },
    ratio: { type: 'choice', options: ['16/9', '4/3', '1/1', '3/4'], defaultValue: '4/3', displayName: 'Shape' },
  },
  importPath: '@/components/SafeImage',
});

// ---------------------------------------------------------------------------------------------------------------------------
// Everything below is for designing whole pages in Plasmic Studio.
//  - Create pages at the real paths (/, /events, /gazette, /student-groups, /resources, /about, /about/leadership, /about/house-system): when one is
//    published it replaces the coded page; otherwise the coded page shows.
//  - Create Plasmic components named exactly "Header" and "Footer" to replace the site header and footer the same way.
//  - Build them from the blocks below plus Plasmic's own boxes, text and images. The blocks that show live data load it themselves.
// ---------------------------------------------------------------------------------------------------------------------------
import HoverLift from '@/components/blocks/HoverLift';
import SiteHeaderBlock from '@/components/SiteHeaderBlock';
import { NAV } from '@/lib/nav';
import NavMenu from '@/components/nav/NavMenu';
import MobileMenu from '@/components/nav/MobileMenu';
import SiteSearch from '@/components/SiteSearch';

// The site's colours and fonts, as tokens you can pick from in Studio. They follow the values in the site's stylesheet.
const colour = (name: string, displayName: string, cssVar: string) => PLASMIC.registerToken({ name, displayName, type: 'color', value: `var(--color-${cssVar})` });
colour('plum-darkest', 'Plum, darkest (header, footer)', 'p950');
colour('plum', 'Plum', 'p900');
colour('magenta', 'Magenta', 'p500');
colour('orchid', 'Orchid', 'p300');
colour('pale', 'Pale', 'p50');
colour('lilac', 'Lilac', 'lilac');
colour('mist', 'Mist', 'mist');
colour('pink', 'Pink', 'pink');
colour('yellow', 'Yellow (notices only)', 'acid');
colour('grey', 'Grey', 'silver');
colour('ink', 'Text', 'ink');
PLASMIC.registerToken({ name: 'font-display', displayName: 'Display font (DIN Engschrift)', type: 'font-family', value: "'DIN Engschrift', 'DIN', 'Arial Narrow', sans-serif" });
PLASMIC.registerToken({ name: 'font-body', displayName: 'Body font (DIN)', type: 'font-family', value: "'DIN', 'DIN Alternate', 'Barlow', 'Segoe UI', system-ui, sans-serif" });

// Layout
PLASMIC.registerComponent(FlagshipEvents, {
  name: 'FlagshipEvents', displayName: 'Flagship events', description: 'Big events with their own pages (/events/<name>). Coming up, or past. Draws nothing when the list is empty. The list is in src/lib/flagship.ts.',
  props: {
    show: { type: 'choice', options: ['current', 'past'], defaultValue: 'current', displayName: 'Which' },
    title: { type: 'string', displayName: 'Heading (optional)' },
  },
  importPath: '@/components/flagship/FlagshipEvents',
});
PLASMIC.registerComponent(EventsListing, {
  name: 'EventsListing', displayName: 'Events listing',
  description: 'The whole events listing in one piece: next event, search, filters, list or month view, and pages. Built in code (shadcn); set its wording here.',
  props: {
    pageSize: { type: 'number', defaultValue: 8, displayName: 'Events per page' },
    showNextUp: { type: 'boolean', defaultValue: true, displayName: 'Show the next event big' },
    defaultView: { type: 'choice', options: ['list', 'month'], defaultValue: 'list', displayName: 'Starts in' },
    defaultCommittee: { type: 'string', displayName: 'Only this committee (optional)' },
    defaultRsvpOnly: { type: 'boolean', defaultValue: false, displayName: 'Start with RSVP-open only' },
    searchPlaceholder: { type: 'string', defaultValue: 'Search by event, venue or body', displayName: 'Search box hint' },
    emptyTitle: { type: 'string', defaultValue: 'Nothing on the calendar yet', displayName: 'No events: heading' },
    emptyText: { type: 'string', defaultValue: 'Committees add their events here once they are approved. Check back soon.', displayName: 'No events: text' },
  },
  importPath: '@/components/events/EventsListing',
});
PLASMIC.registerComponent(UpcomingEventCards, {
  name: 'UpcomingEventCards', displayName: 'Upcoming events (cards)',
  description: 'The next few events as photo cards with a date tab. Short and visual; for the home page. Loads its own events.',
  props: { count: { type: 'number', defaultValue: 4, displayName: 'How many' }, committee: { type: 'string', displayName: 'Only this committee (optional)' } },
  importPath: '@/components/events/UpcomingEventCards',
});
PLASMIC.registerComponent(HeroSpotlight, {
  name: 'HeroSpotlight', displayName: 'Hero spotlight (latest news photo)',
  description: 'The home hero: a full-width photo from the latest news, slowly changing, with your own headline and buttons on top (put them in the slot) and a small "Latest news" card for the story shown. Loads its own stories.',
  props: {
    children: { type: 'slot', defaultValue: { type: 'text', value: 'Put the headline, intro and buttons here.' } },
    seconds: { type: 'number', defaultValue: 8, displayName: 'Seconds per photo' },
    label: { type: 'string', defaultValue: 'Latest news', displayName: 'Card label' },
    readText: { type: 'string', defaultValue: 'Read the story', displayName: 'Card link wording' },
    stories: { type: 'number', defaultValue: 5, displayName: 'How many stories to rotate (1 to 10)' },
  },
  importPath: '@/components/blocks/HeroSpotlight',
});
PLASMIC.registerComponent(HouseStrip, {
  name: 'HouseStrip', displayName: 'House panels (hover to open)',
  description: 'Every house as a tall photo panel with its colour along the bottom. Hover one to open it. A swipeable row on phones. Loads the houses itself.',
  props: { linkText: { type: 'string', defaultValue: 'Meet the house', displayName: 'Link wording' } }, importPath: '@/components/blocks/HouseStrip',
});
PLASMIC.registerComponent(RollingNumber, {
  name: 'RollingNumber', displayName: 'Rolling number (odometer)',
  description: 'A number whose digits roll into place when it scrolls into view. "800+" rolls to 800 and keeps the +. Takes its size from the text style you give it.',
  props: { value: { type: 'string', defaultValue: '800+', displayName: 'Number' }, seconds: { type: 'number', defaultValue: 1.6, displayName: 'Seconds to roll' } },
  importPath: '@/components/blocks/RollingNumber',
});

// Header and footer: ready-made, or build your own from the parts
PLASMIC.registerComponent(NavMenu, {
  name: 'NavMenu', displayName: 'Menu (desktop)', description: 'The main menu with drop-down panels, read from the site menu. Place it inside a bar set to position: relative.',
  props: { seeAllText: { type: 'string', defaultValue: 'See all', displayName: 'Link under each menu title ("See all about")' }, hereText: { type: 'string', defaultValue: 'You are here', displayName: 'Marker on the current page' } }, importPath: '@/components/nav/NavMenu',
});
PLASMIC.registerComponent(MobileMenu, {
  name: 'MobileMenu', displayName: 'Menu button (phones)', description: 'A round button that opens the full-screen phone menu.',
  props: {}, importPath: '@/components/nav/MobileMenu',
});
PLASMIC.registerComponent(SiteSearch, {
  name: 'SiteSearch', displayName: 'Search button', description: 'Opens the search for pages and CCAs.',
  props: { label: { type: 'string', defaultValue: 'Search' } }, importPath: '@/components/SiteSearch',
});

// Live blocks (they load their own data)
// Student groups: the hub loads the data and holds the filters; design inside it with Studio's own elements bound to $ctx.groupsHub.
PLASMIC.registerComponent(GroupsHub, {
  name: 'GroupsHub', displayName: 'Student groups hub (start here)',
  description: 'Loads every student group and keeps the filters. It starts empty: build inside it with Studio\'s own elements, using its data ($ctx.groupsHub) and actions.',
  props: {
    limit: { type: 'number', defaultValue: 0, displayName: 'Show at most (0 = all)', description: 'For a small preview, e.g. 3 or 4 on the home page.' },
    pageSize: { type: 'number', defaultValue: 0, displayName: 'Items per page (0 = no pages)', description: 'Turns on paging. Use nextPage, prevPage and goToPage with $ctx page, pageCount, hasNextPage, hasPrevPage and pages. Takes over from "Show at most".' },
    defaultRecruitingOnly: { type: 'boolean', defaultValue: false, displayName: 'Start with recruiting student groups only', hidden: () => true }, // the site no longer uses a recruiting idea; kept so older designs still load
    defaultCommittee: { type: 'string', displayName: 'Start with this committee', description: 'A committee name or slug, e.g. careers. Leave empty for all.' },
    order: { type: 'choice', options: ['a-z', 'random'], defaultValue: 'a-z', displayName: 'Order', description: 'Random gives a different mix on each visit.' },
    children: {
      type: 'slot', displayName: 'Contents',
    },
  },
  providesData: true,
  // Actions Studio elements can run (Interactions > Run component action): a search box calls setSearch, a chip calls toggleCommittee, etc.
  refActions: {
    setSearch: { description: 'Set the search words', argTypes: [{ name: 'query', type: 'string' }] },
    toggleCommittee: { description: 'Turn a committee filter on or off (use the committee slug)', argTypes: [{ name: 'slug', type: 'string' }] },
    setRecruitingOnly: { description: 'Show only recruiting student groups (true) or all (false)', argTypes: [{ name: 'on', type: 'boolean' }] },
    toggleRecruitingOnly: { description: 'Flip the recruiting-only filter', argTypes: [] },
    nextPage: { description: 'Go to the next page', argTypes: [] },
    prevPage: { description: 'Go to the previous page', argTypes: [] },
    goToPage: { description: 'Go to a page number (1 is the first)', argTypes: [{ name: 'page', type: 'number' }] },
    clearFilters: { description: 'Reset the search and every filter', argTypes: [] },
  },
  importPath: '@/components/groups/GroupsHub',
});
// One student group's own page: the hub loads the group; the pieces below read it. Build the page at /student-groups/[committee]/[body].
PLASMIC.registerComponent(GroupPageHub, {
  name: 'GroupPageHub', displayName: 'Student group page hub (one student group)',
  description: 'Loads one student group with its colour, pictures, write-up, icon links, leaders, upcoming events, news and the other student groups in its committee. Draws nothing: use Studio elements with $ctx.groupPage.',
  props: {
    children: { type: 'slot' as const, displayName: 'Contents', defaultValue: { type: 'text' as const, value: "Design the page here with Studio's own elements, using $ctx.groupPage." } },
    committee: { type: 'string', displayName: 'Committee address', helpText: 'On a page at /student-groups/[committee]/[body], set this to $ctx.params.committee. Leave empty while designing: a real student group is shown as a preview.' },
    body: { type: 'string', displayName: 'Student group address', helpText: 'Set this to $ctx.params.body on that page.' },
  },
  providesData: true,
  importPath: '@/components/groups/GroupPageHub',
});
PLASMIC.registerComponent(GroupAbout, {
  name: 'GroupAbout', displayName: 'Widget: student group page write-up',
  description: "The student group's write-up, with every block the students can add (columns, toggles, callouts, photos, buttons, quotes, video) already styled in the student group's colour. Put it inside the Student group page hub.",
  props: {}, importPath: '@/components/groups/GroupPageParts', importName: 'GroupAbout',
});
PLASMIC.registerComponent(GroupSocialIcon, {
  name: 'GroupSocialIcon', displayName: 'Widget: student group social icon',
  description: 'An icon for a link kind (instagram, telegram, tiktok, youtube, facebook, linkedin, whatsapp, discord, x, email, website, join). Inside a repeat of $ctx.groupPage.links, bind "Which icon" to currentItem.kind. It takes the text colour, so colour it like any text.',
  props: {
    kind: { type: 'string', displayName: 'Which icon', helpText: 'Bind to currentItem.kind inside a repeat of $ctx.groupPage.links.' },
    size: { type: 'number', defaultValue: 22, displayName: 'Size in pixels' },
  },
  importPath: '@/components/groups/GroupPageParts', importName: 'GroupSocialIcon',
});

const eventProp = { type: 'object' as const, displayName: 'Event', description: 'Bind to the event (currentItem in a repeat). Leave empty inside the lightbox: it then reads the selected event.' };

PLASMIC.registerComponent(EventActions, {
  name: 'EventActions', displayName: 'Widget: event calendar, RSVP and ticket', description: "Add to calendar, RSVP (sign in or guest) and the ticket QR for the event. Inside the lightbox it uses the selected event.",
  props: { event: { type: 'object', displayName: 'Event', description: 'Leave empty inside the lightbox.' } }, importPath: '@/components/hubs/EventActions',
});

// Headless controllers for events, news and the team: they give Studio data and actions, and draw nothing themselves.
const hubSlot = (what: string) => ({ type: 'slot' as const, displayName: 'Contents', defaultValue: { type: 'text' as const, value: `Design your layout here with Studio's own elements, using ${what}.` } });
PLASMIC.registerComponent(EventsHub, {
  name: 'EventsHub', displayName: 'Events hub (data and filters)',
  description: 'Loads the upcoming events and keeps the filters. Draws nothing: use Studio elements with $ctx.eventsHub and its actions.',
  props: {
    lightbox: { type: 'boolean', defaultValue: false, displayName: 'This page has an event lightbox', description: 'Turn on when the page holds a lightbox bound to $ctx.eventsHub.selected: events in the coded listing then open it instead of the plain dialog.' },
    children: hubSlot('$ctx.eventsHub'),
    limit: { type: 'number', defaultValue: 0, displayName: 'Show at most (0 = all)', description: 'For a small preview, e.g. 3 on the home page.' },
    pageSize: { type: 'number', defaultValue: 0, displayName: 'Items per page (0 = no pages)', description: 'Turns on paging. Use nextPage, prevPage and goToPage with $ctx page, pageCount, hasNextPage, hasPrevPage and pages. Takes over from "Show at most".' },
    defaultRsvpOnly: { type: 'boolean', defaultValue: false, displayName: 'Start with RSVP-open events only' },
    defaultCommittee: { type: 'string', displayName: 'Start with this committee', description: 'A committee name. Leave empty for all.' },
  },
  providesData: true,
  refActions: {
    setSearch: { description: 'Set the search words', argTypes: [{ name: 'query', type: 'string' }] },
    setCommittee: { description: 'Show one committee (empty text = all)', argTypes: [{ name: 'name', type: 'string' }] },
    toggleCommittee: { description: 'Pick a committee, or unpick it if already picked', argTypes: [{ name: 'name', type: 'string' }] },
    setMonth: { description: 'Show one month (key like 2026-11; empty text = all)', argTypes: [{ name: 'key', type: 'string' }] },
    toggleMonth: { description: 'Pick a month, or unpick it if already picked', argTypes: [{ name: 'key', type: 'string' }] },
    setRsvpOnly: { description: 'Show only events open for RSVP', argTypes: [{ name: 'on', type: 'boolean' }] },
    toggleRsvpOnly: { description: 'Flip the RSVP-open filter', argTypes: [] },
    setOpenToEveryone: { description: 'Hide NTU-students-only events', argTypes: [{ name: 'on', type: 'boolean' }] },
    toggleOpenToEveryone: { description: 'Flip the open-to-everyone filter', argTypes: [] },
    openEvent: { description: 'Open an event in the lightbox (pass its id)', argTypes: [{ name: 'id', type: 'string' }] },
    closeEvent: { description: 'Close the event lightbox', argTypes: [] },
    setWeek: { description: 'Show one week of the list (0 = this week, 1 = next)', argTypes: [{ name: 'n', type: 'number' }] },
    clearWeek: { description: 'Back to every upcoming event', argTypes: [] },
    prevWeek: { description: 'The week before (not before this week)', argTypes: [] },
    nextWeek: { description: 'The week after', argTypes: [] },
    prevMonth: { description: 'Month view: go to the previous month', argTypes: [] },
    nextMonth: { description: 'Month view: go to the next month', argTypes: [] },
    setCalendarMonth: { description: 'Month view: show one month (key like 2026-11)', argTypes: [{ name: 'key', type: 'string' }] },
    nextPage: { description: 'Go to the next page', argTypes: [] },
    prevPage: { description: 'Go to the previous page', argTypes: [] },
    goToPage: { description: 'Go to a page number (1 is the first)', argTypes: [{ name: 'page', type: 'number' }] },
    clearFilters: { description: 'Reset the search and every filter', argTypes: [] },
  },
  importPath: '@/components/hubs/EventsHub',
});
PLASMIC.registerComponent(PostPageHub, {
  name: 'PostPageHub', displayName: 'Post page hub (one article)',
  description: 'Loads one Gazette post for a page at /gazette/[slug]. Draws nothing: use $ctx.postPage (title, categoryLabel..., byline, dateText, cover, summary, tags, photos, eventLink, ayText, ayLink) and "Article body" with Html = $ctx.postPage.bodyHtml.',
  props: { children: hubSlot('$ctx.postPage'), postKey: { type: 'string', displayName: 'Post address', description: 'Bind to $ctx.params.slug.' } },
  providesData: true, importPath: '@/components/hubs/PostPageHub',
});
PLASMIC.registerComponent(PostBody, {
  name: 'PostBody', displayName: 'Widget: article body', description: 'The written article in the site reading style. Html = $ctx.postPage.bodyHtml.',
  props: { html: { type: 'string', displayName: 'Html' } }, importPath: '@/components/hubs/PostBody',
});
PLASMIC.registerComponent(EventPageHub, {
  name: 'EventPageHub', displayName: 'Event page hub (one event)',
  description: 'Loads one event for a page at /events/[slug]. Draws nothing: use $ctx.eventPage (title, whenText, venue, summary, cover, color, organiser, joinText...) and "Event: calendar, RSVP and ticket" with event = $ctx.eventPage.item.',
  props: {
    children: hubSlot('$ctx.eventPage'),
    eventKey: { type: 'string', displayName: 'Event address', description: 'Bind to $ctx.params.slug (the short name or the id).' },
  },
  providesData: true,
  importPath: '@/components/hubs/EventPageHub',
});
PLASMIC.registerComponent(NewsHub, {
  name: 'NewsHub', displayName: 'News hub (data and filters)',
  description: 'Loads the latest stories and keeps the filters. Draws nothing: use Studio elements with $ctx.newsHub and its actions.',
  props: {
    children: hubSlot('$ctx.newsHub'),
    limit: { type: 'number', defaultValue: 12, displayName: 'Show at most (0 = all)', description: 'For a small preview, e.g. 3 on the home page.' },
    pageSize: { type: 'number', defaultValue: 0, displayName: 'Items per page (0 = no pages)', description: 'Turns on paging. Use nextPage, prevPage and goToPage with $ctx page, pageCount, hasNextPage, hasPrevPage and pages. Takes over from "Show at most".' },
    defaultCategory: { type: 'string', defaultValue: '', helpText: 'A category name exactly as it appears in the Gazette, or several separated by commas.', displayName: 'Start with this category' },
    defaultCommittee: { type: 'string', displayName: 'Start with this committee', description: 'A committee name. Leave empty for all.' },
    archive: { type: 'boolean', defaultValue: false, displayName: 'Archive mode', description: 'Loads every story (up to 500) and reads ?ay=, ?category=, ?committee= and ?q= from the address. For /gazette/all.' },
  },
  providesData: true,
  refActions: {
    setYear: { description: 'Show one ExCo year, like AY25/26 (empty text = all years)', argTypes: [{ name: 'ay', type: 'string' }] },
    setSearch: { description: 'Set the search words', argTypes: [{ name: 'query', type: 'string' }] },
    setCategory: { description: 'Show one category (empty text = all)', argTypes: [{ name: 'name', type: 'string' }] },
    toggleCategory: { description: 'Pick a category, or unpick it if already picked', argTypes: [{ name: 'name', type: 'string' }] },
    setCommittee: { description: 'Show one committee (empty text = all)', argTypes: [{ name: 'name', type: 'string' }] },
    toggleCommittee: { description: 'Pick a committee, or unpick it if already picked', argTypes: [{ name: 'name', type: 'string' }] },
    nextPage: { description: 'Go to the next page', argTypes: [] },
    prevPage: { description: 'Go to the previous page', argTypes: [] },
    goToPage: { description: 'Go to a page number (1 is the first)', argTypes: [{ name: 'page', type: 'number' }] },
    clearFilters: { description: 'Reset the search and every filter', argTypes: [] },
  },
  importPath: '@/components/hubs/NewsHub',
});
PLASMIC.registerComponent(PeopleHub, {
  name: 'PeopleHub', displayName: 'People hub (data and search)',
  description: 'Loads the team (ExCo, committee heads, year and stream reps). Draws nothing: use Studio elements with $ctx.peopleHub.',
  props: {
    children: hubSlot('$ctx.peopleHub'),
    limit: { type: 'number', defaultValue: 0, displayName: 'Show at most (0 = all)', description: 'Applies to each flat list (exco, committeeHeads, yearReps, streamReps).' },
  },
  providesData: true,
  refActions: {
    setSearch: { description: 'Search people by name, title or body', argTypes: [{ name: 'query', type: 'string' }] },
    clearFilters: { description: 'Clear the search', argTypes: [] },
  },
  importPath: '@/components/hubs/PeopleHub',
});

// The honour roll: every past ExCo term, and one term's team, write-up and news. Used on /about/honour-roll and /about/honour-roll/[ay].
PLASMIC.registerComponent(HonourHub, {
  name: 'HonourHub', displayName: 'Honour roll hub (terms and one term)',
  description: 'Loads every past ExCo term and the detail of one term (team, write-up, news). Draws nothing: use Studio elements with $ctx.honourHub.',
  props: {
    children: hubSlot('$ctx.honourHub'),
    term: { type: 'string', displayName: 'Term address', helpText: 'On a page at /about/honour-roll/[ay], set this to $ctx.params.ay. Leave empty while designing: the newest term is shown.' },
  },
  providesData: true,
  importPath: '@/components/hubs/HonourHub',
});
PLASMIC.registerComponent(HonourWriteup, {
  name: 'HonourWriteup', displayName: 'Widget: honour roll term write-up',
  description: "The term's write-up, styled. Put it inside the Honour roll hub (visible when $ctx.honourHub.term.hasWriteup).",
  props: {}, importPath: '@/components/hubs/HonourParts', importName: 'HonourWriteup',
});

// About pages: one committee, one house, and the house system overview.
PLASMIC.registerComponent(CommitteePageHub, {
  name: 'CommitteePageHub', displayName: 'Committee page hub (one committee)',
  description: 'Loads one committee with its colour, write-up, leaders, student groups, and the events and news of the committee and its student groups. Draws nothing: use Studio elements with $ctx.committeePage.',
  props: { children: hubSlot('$ctx.committeePage'), committee: { type: 'string', displayName: 'Committee address', helpText: 'On /about/committee/[committee] set this to $ctx.params.committee. Empty shows the first committee.' } },
  providesData: true, importPath: '@/components/hubs/BodyHubs', importName: 'CommitteePageHub',
});
PLASMIC.registerComponent(HousePageHub, {
  name: 'HousePageHub', displayName: 'House page hub (one house)',
  description: 'Loads one house with its colour, write-up, reps, events and news. Draws nothing: use Studio elements with $ctx.housePage.',
  props: { children: hubSlot('$ctx.housePage'), house: { type: 'string', displayName: 'House address', helpText: 'On /about/house-system/[house] set this to $ctx.params.house. Empty shows the first house.' } },
  providesData: true, importPath: '@/components/hubs/BodyHubs', importName: 'HousePageHub',
});
PLASMIC.registerComponent(HousesHub, {
  name: 'HousesHub', displayName: 'House system hub (all houses)',
  description: 'Loads every house with its colour and reps, and the events and news of all houses. Draws nothing: use Studio elements with $ctx.housesHub.',
  props: {
    children: hubSlot('$ctx.housesHub'),
    intro: { type: 'string', displayName: 'Intro line', helpText: 'Shown as $ctx.housesHub.intro. Empty uses the default.' },
    howItWorks: { type: 'string', displayName: 'How it works text', helpText: 'Shown as $ctx.housesHub.howItWorks. Empty uses the default.' },
  },
  providesData: true, importPath: '@/components/hubs/BodyHubs', importName: 'HousesHub',
});
PLASMIC.registerComponent(BodyAbout, {
  name: 'BodyAbout', displayName: 'Widget: committee or house write-up',
  description: "The write-up of the committee or house the page shows, styled in its colour. Put it inside the Committee page hub or House page hub, and set Source.",
  props: { source: { type: 'choice', options: ['committeePage', 'housePage'], defaultValue: 'committeePage', displayName: 'Source' } },
  importPath: '@/components/hubs/HonourParts', importName: 'BodyAbout',
});

PLASMIC.registerComponent(Avatar, {
  name: 'Avatar', displayName: 'Person photo (round)', description: 'A round photo, or initials when there is no photo. Use it to design your own people cards.',
  props: {
    name: { type: 'string', defaultValue: 'Alex Tan' },
    photo: { type: 'imageUrl', displayName: 'Photo' },
    size: { type: 'number', defaultValue: 64, displayName: 'Size (px)' },
    dark: { type: 'boolean', defaultValue: false, displayName: 'For dark backgrounds' },
  },
  importPath: '@/components/Avatar',
});

// ---------------------------------------------------------------------------------------------------------------------------
// Editable shells: the coded part keeps the brand shape (slanted band, photo frame); what goes inside is yours to edit and move.
// ---------------------------------------------------------------------------------------------------------------------------
import SignInForm from '@/app/sign-in/SignInPage';
PLASMIC.registerComponent(SignInForm, {
  name: 'SignInForm', displayName: 'Sign-in form',
  description: 'The email sign-in form with its signed-in state. Put it on a page at /sign-in to design that page.',
  props: {},
  importPath: '@/app/sign-in/SignInPage',
});
