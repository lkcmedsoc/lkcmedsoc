import EventDialog from '@/components/events/EventDialog';
import HardNav from '@/components/events/HardNav';
import { flagshipForEvent, flagshipHref } from '@/lib/flagship';
import { serverClient } from '@/lib/supabase';

// An event opened from the list on /events: shown in a dialog, with the address set to /events/<id or short name>.
// Not cached (no ISR writes), like the full page at /events/[id]. The dialog loads the event in the browser, with the student's sign-in.
export const dynamic = 'force-dynamic';

// Next.js lets this route intercept every address one level under /events, including folders like
// research-symposium-2027. An address that is neither an event id nor an event's short name loads as a full page.
const EVENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EventModal({ params }: { params: Promise<{ id: string }> }) {
  const { id: key } = await params;
  let id = EVENT_ID.test(key) ? key : '';
  if (!id) {
    try { const { data } = await serverClient().schema('activities').rpc('event_key_id', { k: key }); id = (data as string | null) ?? ''; } catch { /* treat as not an event */ }
  }
  if (!id) return <HardNav href={`/events/${encodeURIComponent(key)}`} />;
  // An event with its own flagship page still opens in the dialog; that page is the dialog's "Full event page" link.
  const flagship = flagshipForEvent(id);
  return <EventDialog id={id} fullHref={flagship ? flagshipHref(flagship) : undefined} />;
}
