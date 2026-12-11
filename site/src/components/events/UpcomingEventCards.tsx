'use client';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { useEventsHub } from '@/components/hubs/EventsHub';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const venueOf = (v: string) => (/^(nil|n\/a|na|none|tbc|tba|-|–)$/i.test((v || '').trim()) ? '' : v);

/** The next few events as cards: photo, a date tab in the group's colour, title, group and place. A shorter, more visual "coming up" than the agenda rows. */
export default function UpcomingEventCards({ className = '', count = 4, committee = '' }: { className?: string; count?: number; committee?: string }) {
  const { hub } = useEventsHub({ limit: Math.max(1, count), defaultCommittee: committee });
  const items = hub.items.slice(0, Math.max(1, count));
  if (hub.isLoading) return <div className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-4', className)}>{Array.from({ length: Math.max(1, count) }, (_, i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>;
  if (hub.hasError || !items.length) return <p className={cn('text-muted', className)}>{hub.hasError ? 'Events could not be loaded right now.' : 'Nothing is on the calendar yet. Check back soon.'}</p>;
  return (
    <ul className={cn('-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4', className)}>
      {items.map((e) => {
        const venue = venueOf(e.venue);
        return (
          <li key={e.key} className="w-[17rem] shrink-0 snap-start sm:w-auto">
            <Link href={e.sessionLink} className="no-fx group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition-[border-color,box-shadow,transform] duration-300 ease-[cubic-bezier(.23,1,.32,1)] hover:-translate-y-1 hover:border-p300 hover:shadow-[0_18px_32px_-18px_rgb(29_15_27/.35)]">
              <div className="relative aspect-[4/3] overflow-hidden" style={{ background: e.color }}>
                {e.hasCover
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={e.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-105" />
                  : <span className="absolute inset-0 flex items-end p-4 text-sm font-bold tracking-[.08em] uppercase" style={{ color: e.onColor }}>{e.groupLabel || e.organiser}</span>}
                <div className="absolute top-3 left-3 flex min-w-14 flex-col items-center rounded-xl bg-white px-2.5 py-1.5 text-center shadow-[0_6px_16px_-8px_rgb(29_15_27/.5)]" style={{ color: e.color }}>
                  <span className="font-display text-3xl leading-[.85]">{e.dayRange || e.day || '–'}</span>
                  <span className="text-[.68rem] font-bold tracking-[.12em] uppercase">{e.tileMonth || e.monthShort}</span>
                </div>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[.06em] uppercase" style={{ color: e.color }}><span aria-hidden className="size-2 rounded-full" style={{ background: e.color }} />{e.groupLabel || e.organiser}</p>
                <h3 className="text-lg leading-snug font-bold text-balance text-p900">{e.title}{e.sessionLabel && <span className="font-normal text-p500">{`  ·  ${e.sessionLabel}`}</span>}</h3>
                <p className="mt-auto flex items-center gap-1.5 pt-1 text-sm text-muted">
                  {venue ? <><MapPin aria-hidden className="size-3.5 shrink-0" /><span className="truncate">{venue}</span></> : <span>{e.whenText.split(',')[0]}</span>}
                  <ArrowRight aria-hidden className="ml-auto size-4 shrink-0 text-p900 transition-transform group-hover:translate-x-1" />
                </p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
