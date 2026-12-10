import type { Metadata } from 'next';
import PageHero from '@/components/blocks/PageHero';
import EventsListing from '@/components/events/EventsListing';
import FlagshipEvents from '@/components/flagship/FlagshipEvents';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';

export const metadata: Metadata = { title: 'Events' };
export const revalidate = 300;

export default async function EventsPage() {
  // A page designed in Plasmic at this path replaces the coded one below.
  const designed = await plasmicData('/events');
  if (designed) return <PlasmicView data={designed} />;
  return (
    <>
      <PageHero title="Events" intro="What is coming up across MedSoc. Open to everyone unless marked “Students only”; you only sign in when you RSVP." />
      <section className="band band-pale band-last" style={{ zIndex: 20 }}>
        <div className="mx-auto max-w-6xl px-4">
          <FlagshipEvents className="mb-14" />
          <EventsListing />
          <FlagshipEvents show="past" className="mt-20" />
        </div>
      </section>
    </>
  );
}
