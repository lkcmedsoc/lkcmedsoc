import { getBodies, getLeaders, slugify, type Body, type Leader } from './records';
import { serverClient } from './supabase';
import { getCategories, getPost, listPosts, type Category, type Post } from './posts';
import type { PublicEvent } from './events';
import { getHonour, type HonourData } from './honour';
import { renderMarkdown } from './markdown';
import { loadHouseCup, type HouseCupYear } from './house-cup';

/**
 * The public data the Plasmic hubs start with, fetched on the server so a page designed in Plasmic is rendered with live content in its
 * first HTML (no loading state, and search engines see it). Each part is only fetched when the page actually uses a hub that needs it, and a
 * part that fails is simply left out: that hub then loads its own data in the browser as before.
 */
export type HubSeed = { bodies?: Body[]; leaders?: Leader[]; ay?: string; events?: PublicEvent[]; posts?: Post[]; categories?: Category[]; post?: Post & { html: string }; honour?: HonourData; cups?: HouseCupYear[]; rand: number };

async function fetchEvents(): Promise<PublicEvent[] | undefined> {
  try {
    const r = await serverClient().schema('activities').rpc('upcoming_events');
    return r.error ? undefined : ((r.data ?? []) as PublicEvent[]);
  } catch { return undefined; }
}

function pageParam(designJson: string, name: string): string {
  try { const d = JSON.parse(designJson) as { entryCompMetas?: { params?: Record<string, string> }[] }; return d.entryCompMetas?.[0]?.params?.[name] ?? ''; } catch { return ''; }
}

export async function getHubSeed(designJson: string): Promise<HubSeed | null> {
  const uses = (name: string) => designJson.includes(name);
  const groups = uses('GroupsHub'), events = uses('EventsHub') || uses('EventsListing') || uses('UpcomingEvents'), news = uses('NewsHub') || uses('HeroPhotoFan') || uses('HeroSpotlight'), people = uses('PeopleHub');
  const groupOne = uses('GroupPageHub'), honourUse = uses('HonourHub'), bodyUse = uses('CommitteePageHub') || uses('HousePageHub') || uses('HousesHub'), cupUse = uses('HousePageHub') || uses('HousesHub');
  const postUse = uses('PostPageHub');
  if (!groups && !events && !news && !people && !groupOne && !honourUse && !bodyUse && !postUse && !uses('HouseStrip')) return null;
  const [bodies, lead, ev, posts, categories, honour, cups, onePost] = await Promise.all([
    getBodies().catch(() => undefined),
    groups || people || groupOne || bodyUse ? getLeaders().catch(() => undefined) : undefined,
    events || groupOne || bodyUse ? fetchEvents() : undefined,
    // The hubs show cards only: drop the full write-up and photo list, which would otherwise be stored in every cached copy of the page.
    news || groupOne || bodyUse ? listPosts({ limit: 60 }).then((r) => r.items.map((p) => ({ ...p, body: '', photos: [] }))).catch(() => undefined) : undefined,
    news ? getCategories().catch(() => undefined) : undefined,
    honourUse ? getHonour(pageParam(designJson, 'ay')).catch(() => undefined) : undefined,
    cupUse ? loadHouseCup(serverClient()).catch(() => undefined) : undefined,
    postUse ? getPost(pageParam(designJson, 'slug')).then((p) => (p ? { ...p, html: renderMarkdown(p.body) } : undefined)).catch(() => undefined) : undefined,
  ]);
  return {
    // The long write-ups are not needed by the hubs; keep the page light. A single group's page keeps its own write-up.
    bodies: bodies?.map((b) => ((groupOne && slugify(b.name) === pageParam(designJson, 'body')) || (bodyUse && [pageParam(designJson, 'committee'), pageParam(designJson, 'house')].includes(slugify(b.name))) ? b : { ...b, about: null })),
    leaders: lead?.leaders, ay: lead?.ay, events: ev, posts, categories, honour, cups, post: onePost, rand: groups ? dailyRand() : 0,
  };
}

/**
 * The shuffle seed for GroupsHub's "random" order: the same all day (Singapore time), a new order the next day.
 * It must not change on every render. Vercel only bills a cached page again when its output changes, and a fresh Math.random() made every
 * regeneration a billed ISR write (see site/ISR-WRITES.md).
 */
function dailyRand(): number {
  const day = Math.floor((Date.now() + 8 * 3600e3) / 864e5);
  let h = (day * 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
