'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, CalendarDays, MapPin, Users } from 'lucide-react';
import { browserClient, photoUrl } from '@/lib/supabase';
import { whenText } from '@/lib/dates';
import type { PublicEvent } from '@/lib/events';
import { fetchBodies } from '@/lib/records-client';
import { committeeMap } from '@/lib/records';
import { eventTone } from '@/lib/tones';
import EventView from '@/components/EventView';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * One event, shown over the list on /events. The address is /events/<id> while it is open, so it can be copied and shared;
 * closing it (button, Escape, the backdrop or the browser's Back) returns to the list where the visitor left it.
 */
export default function EventDialog({ id, fullHref }: { id: string; fullHref?: string }) {
  const router = useRouter();
  const [ev, setEv] = useState<PublicEvent | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [bodies, setBodies] = useState<Awaited<ReturnType<typeof fetchBodies>>>([]);
  useEffect(() => { void fetchBodies().then(setBodies).catch(() => {}); }, []);

  useEffect(() => {
    let live = true;
    void browserClient().schema('activities').rpc('public_event', { aid: id }).then(({ data, error }) => {
      if (!live) return;
      const found = !error && data ? (data as PublicEvent) : null;
      setEv(found);
      setState(found ? 'ready' : 'missing');
    });
    return () => { live = false; };
  }, [id]);

  const when = ev ? whenText(ev) : '';
  // Same colour the event has on the calendar: its committee's colour, else one picked from the name.
  const committee = ev?.body ? committeeMap(bodies)[ev.body] ?? '' : '';
  const own = ev?.body ? bodies.find((b) => b.name === ev.body && b.level !== 'Committee') : undefined;
  const tone = eventTone(own?.color || bodies.find((b) => b.level === 'Committee' && b.name === committee)?.color);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) router.back(); }}>
      <DialogContent aria-describedby={undefined}>
        {state === 'loading' ? (
          <div className="space-y-4 p-6 pt-16 sm:p-8 sm:pt-16" aria-busy>
            <DialogTitle className="sr-only">Loading the event</DialogTitle>
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : state === 'missing' || !ev ? (
          // Not found, or students only and not signed in: the full event view explains which, and offers sign-in.
          <div className="pt-12">
            <DialogTitle className="sr-only">Event</DialogTitle>
            <EventView id={id} initial={null} />
          </div>
        ) : (
          <>
            <div className="relative text-white" style={{ background: tone.bg }}>
              {ev.cover_url ? (
                <img src={photoUrl(ev.cover_url)} alt="" className="aspect-[16/9] w-full object-cover" />
              ) : (
                <div aria-hidden className="h-16" />
              )}
              <div className="space-y-4 px-6 pt-6 pb-7 sm:px-8 sm:pt-7 sm:pb-8">
                <div className="flex flex-wrap gap-1.5">
                  {ev.body && <Badge variant="onDark">{ev.body.replace(/ Committee$/, '')}</Badge>}
                  {(ev.team_only || ev.visibility === 'Members') && <Badge variant="onDark"><Users />{ev.team_only ? 'Team only' : 'Students only'}</Badge>}
                </div>
                <DialogTitle className="font-display text-4xl leading-[.9] text-balance text-white uppercase sm:text-5xl">{ev.title}</DialogTitle>
                <div className="flex flex-col gap-2 text-[.95rem] leading-snug font-bold text-white/90">
                  {when && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden className="size-[1.125rem] shrink-0" />{when}</span>}
                  {ev.venue && <span className="inline-flex items-start gap-1.5"><MapPin aria-hidden className="mt-px size-[1.125rem] shrink-0" />{ev.venue}</span>}
                </div>
              </div>
            </div>
            <div className="space-y-6 px-6 pt-7 pb-6 sm:px-8 sm:pt-8">
              {ev.summary ? <DialogDescription className="max-w-[62ch] text-base leading-7 whitespace-pre-wrap text-ink">{ev.summary}</DialogDescription> : null}
              <EventView id={id} initial={ev} bare />
            </div>
            {/* Stays in view while the details scroll. A plain link, so it loads the full page rather than reopening this dialog. */}
            <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t border-line bg-white/95 px-6 py-3 backdrop-blur-sm sm:px-8">
              <a href={fullHref ?? `/events/${id}`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-1 py-1 text-sm font-bold text-p900 underline decoration-p300 underline-offset-4 transition-colors hover:decoration-p900">
                Full event page<ArrowUpRight aria-hidden className="size-4" />
              </a>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
