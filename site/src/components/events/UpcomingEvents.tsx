'use client';
import { useMemo } from 'react';
import { useEventsHub, type HubEvent } from '@/components/hubs/EventsHub';
import { Skeleton } from '@/components/ui/skeleton';
import { AgendaRow, dayLabel, todayIso } from './EventsListing';
import { cn } from '@/lib/utils';

/** The next few events as the same agenda rows the Events page uses (day heading, then white rows with time, group, venue and photo). For the home page and any other place that wants a short "coming up". */
export default function UpcomingEvents({ className = '', count = 5, committee = '' }: { className?: string; count?: number; committee?: string }) {
  const { hub } = useEventsHub({ limit: Math.max(1, count), defaultCommittee: committee });
  const today = todayIso();
  const days = useMemo(() => {
    const out: { key: string; label: string; events: HubEvent[] }[] = [];
    for (const e of hub.items.slice(0, Math.max(1, count))) {
      const k = e.startDate ? e.startDate.slice(0, 10) : '';
      const day = k ? (k < today ? today : k) : 'tbc';
      let d = out.find((x) => x.key === day);
      if (!d) { d = { key: day, label: day === 'tbc' ? 'Date to be confirmed' : dayLabel(day, today), events: [] }; out.push(d); }
      d.events.push(e);
    }
    return out;
  }, [hub.items, count, today]);
  if (hub.isLoading) return <div className={cn('flex flex-col gap-2', className)}>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[4.5rem] w-full rounded-xl" />)}</div>;
  if (hub.hasError || !days.length) return <p className={cn('text-muted', className)}>{hub.hasError ? 'Events could not be loaded right now.' : 'Nothing is on the calendar yet. Check back soon.'}</p>;
  return (
    <div className={cn('flex w-full flex-col gap-5', className)}>
      {days.map((d) => (
        <div key={d.key} className="flex flex-col gap-2">
          <h3 className="text-sm font-bold tracking-[.08em] text-muted uppercase">{d.label}</h3>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{d.events.map((e) => <li key={e.key}><AgendaRow event={e} /></li>)}</ul>
        </div>
      ))}
    </div>
  );
}
