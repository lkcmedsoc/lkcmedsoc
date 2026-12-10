import type { Metadata } from 'next';
import { serverClient } from '@/lib/supabase';
import EventView from '@/components/EventView';
import type { PublicEvent } from '@/lib/events';
import { whenText } from '@/lib/dates';
import { redirect } from 'next/navigation';
import { flagshipHref, latestInSeries } from '@/lib/flagship';

export const revalidate = 300;
type Props = { params: Promise<{ id: string }> };

async function load(id: string): Promise<PublicEvent | null> {
  try {
    const { data } = await serverClient().schema('activities').rpc('public_event', { aid: id });
    return (data as PublicEvent | null) ?? null;
  } catch { return null; }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const latest = latestInSeries(id);
  if (latest) return { title: latest.title };
  const ev = await load(id);
  return ev ? { title: ev.title, description: `${whenText(ev)}${ev.venue ? ' · ' + ev.venue : ''}` } : { title: 'Event' };
}

// The server draws the public version (good for search and link previews); the browser then reloads it with the
// student's sign-in to show members-only events and their own RSVP.
export default async function EventPage({ params }: Props) {
  const { id } = await params;
  // /events/<series> (e.g. /events/research-symposium) always goes to the newest year's flagship page; posters use this address.
  const latest = latestInSeries(id);
  if (latest) redirect(flagshipHref(latest));
  return <EventView id={id} initial={await load(id)} />;
}
