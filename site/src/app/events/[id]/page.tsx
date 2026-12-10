import type { Metadata } from 'next';
import { serverClient } from '@/lib/supabase';
import EventView from '@/components/EventView';
import type { PublicEvent } from '@/lib/events';
import { whenText } from '@/lib/dates';
import { redirect } from 'next/navigation';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';
import { flagshipForEvent, flagshipHref, latestInSeries } from '@/lib/flagship';

export const revalidate = 300;
type Props = { params: Promise<{ id: string }> };

// The address holds either the event's id or its short name (slug); both resolve to the same event.
async function load(key: string): Promise<PublicEvent | null> {
  try {
    const sb = serverClient().schema('activities');
    const { data: id } = await sb.rpc('event_key_id', { k: key });
    if (!id) return null;
    const { data } = await sb.rpc('public_event', { aid: id as string });
    return (data as PublicEvent | null) ?? null;
  } catch { return null; }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const latest = latestInSeries(id);
  if (latest) return { title: latest.title };
  const ev = await load(id);
  const fl = ev ? flagshipForEvent(ev.id) : null;
  if (fl) return { title: fl.title };
  return ev ? { title: ev.title, description: `${whenText(ev)}${ev.venue ? ' · ' + ev.venue : ''}` } : { title: 'Event' };
}

// The server draws the public version (good for search and link previews); the browser then reloads it with the
// student's sign-in to show members-only events and their own RSVP.
export default async function EventPage({ params }: Props) {
  const { id } = await params;
  // /events/<series> (e.g. /events/research-symposium) always goes to the newest year's flagship page; posters use this address.
  const latest = latestInSeries(id);
  if (latest) redirect(flagshipHref(latest));
  const ev = await load(id);
  // An Activities event that has its own flagship page goes there.
  const flagship = ev ? flagshipForEvent(ev.id) : null;
  if (flagship) redirect(flagshipHref(flagship));
  // An old /events/<id> link moves to the short address once the event has one.
  if (ev?.slug && id !== ev.slug) redirect(`/events/${ev.slug}`);
  // A page designed in Plasmic at /events/[slug] replaces the coded one below.
  if (ev) { const designed = await plasmicData(`/events/${ev.slug || ev.id}`); if (designed) return <PlasmicView data={designed} />; }
  return <EventView id={ev?.id ?? id} initial={ev} />;
}
