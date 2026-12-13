'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, List, MapPin, Repeat, Search, SlidersHorizontal, Users, X } from 'lucide-react';
import { useEventsHub, type HubEvent } from '@/components/hubs/EventsHub';
import { usePaging } from '@/components/hubs/paging';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination, PaginationButton, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Carousel, CarouselContent, CarouselDots, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { cn } from '@/lib/utils';

/**
 * The events page below its hero: the next event, search and filters, and the upcoming events as a list grouped by month or as a
 * month calendar. Built from shadcn/ui parts in code; registered in Plasmic so the page around it (hero, callout) stays editable there.
 */
export type EventsListingProps = {
  className?: string;
  pageSize?: number;
  showNextUp?: boolean;
  defaultView?: 'list' | 'month';
  defaultCommittee?: string;
  defaultRsvpOnly?: boolean;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyText?: string;
};

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (date: string) => (date ? WEEKDAY[new Date(date.slice(0, 10) + 'T00:00:00Z').getUTCDay()] : '');
const timeText = (e: HubEvent) => (e.startTime ? (e.endTime ? `${e.startTime} to ${e.endTime}` : e.startTime) : '');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_M = MONTHS.map((m) => m.slice(0, 3));
const isoDay = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const addDays = (iso: string, n: number) => isoDay(new Date(new Date(iso + 'T00:00:00Z').getTime() + n * 864e5));
export const todayIso = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };
/** The Monday of the week that holds a date. */
const mondayOf = (iso: string) => addDays(iso, -((new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7));
export const dayLabel = (iso: string, today: string) => {
  const d = new Date(iso + 'T00:00:00Z');
  const base = `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} ${SHORT_M[d.getUTCMonth()]}`;
  return iso === today ? `Today, ${base}` : iso === addDays(today, 1) ? `Tomorrow, ${base}` : base;
};
// The list holds only events that have not ended, so a start in the past means it is running now.
const awayText = (days: number | null) => (days == null ? '' : days < 0 ? 'On now' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`);

export default function EventsListing({
  className = '', pageSize = 20, showNextUp = true, defaultView = 'list', defaultCommittee = '', defaultRsvpOnly = false,
  searchPlaceholder = 'Search by event, venue or group', emptyTitle = 'Nothing on the calendar yet', emptyText = 'Committees add their events here once they are approved. Check back soon.',
}: EventsListingProps) {
  const { hub, actions } = useEventsHub({ defaultCommittee, defaultRsvpOnly });
  const [view, setView] = useState<'list' | 'month'>(defaultView);
  // null = every upcoming event; a number = that week, counted from this week (0), as Monday to Sunday.
  const [week, setWeek] = useState<number | null>(null);
  const today = todayIso();
  const wStart = week === null ? '' : addDays(mondayOf(today), week * 7);
  const wEnd = week === null ? '' : addDays(wStart, 6);

  // The slides above the list (happening now, next up, featured); an event in them is not repeated in the unfiltered list.
  const slides = hub.spotlight;
  // The slides stay up while the reader picks a week or a month; only a search or a group/RSVP/open filter hides them.
  const narrowed = !!(hub.activeSearch || hub.selectedCommittees.length || hub.isRsvpOnly || hub.isOpenToEveryone);
  const featured = showNextUp && !narrowed && slides.length > 0;
  // An event in the slides is left out of the plain "all upcoming" list, but a week or month shows everything in it.
  const dedupe = featured && week === null && !hub.selectedMonth;
  const listed = useMemo(() => {
    const base = dedupe ? hub.items.filter((e) => !slides.some((s) => s.event.id === e.id)) : hub.items;
    return week === null ? base : base.filter((e) => e.startDate && e.startDate.slice(0, 10) <= wEnd && (e.lastDate || e.startDate.slice(0, 10)) >= wStart);
  }, [dedupe, hub.items, slides, week, wStart, wEnd]);
  const paging = usePaging(listed.length, pageSize, [hub.activeSearch, hub.selectedCommittees.join('|'), hub.selectedMonth, hub.isRsvpOnly, hub.isOpenToEveryone, week].join('~'));
  const shown = listed.slice(paging.from, paging.to);
  // Grouped by month (or, for one week, straight to days), then by day. An event already running sits under today (or the week's first day).
  const groups = useMemo(() => {
    const floor = week === null ? today : wStart > today ? wStart : today;
    const out: { key: string; label: string; days: { key: string; label: string; events: HubEvent[] }[] }[] = [];
    const dated = shown.map((e) => { const k = e.startDate ? e.startDate.slice(0, 10) : ''; return { e, day: k ? (k < floor ? floor : k) : 'tbc' }; }).sort((a, b) => (a.day === b.day ? 0 : a.day === 'tbc' ? 1 : b.day === 'tbc' ? -1 : a.day < b.day ? -1 : 1));
    for (const { e, day } of dated) {
      const mk = week !== null ? 'week' : day === 'tbc' ? 'tbc' : day.slice(0, 7);
      let g = out.find((x) => x.key === mk);
      if (!g) { g = { key: mk, label: week !== null ? '' : mk === 'tbc' ? 'Date to be confirmed' : `${MONTHS[+mk.slice(5, 7) - 1]} ${mk.slice(0, 4)}`, days: [] }; out.push(g); }
      let d = g.days.find((x) => x.key === day);
      if (!d) { d = { key: day, label: day === 'tbc' ? '' : dayLabel(day, today), events: [] }; g.days.push(d); }
      d.events.push(e);
    }
    return out;
  }, [shown, week, wStart, today]);
  const filterCount = hub.selectedCommitteeCount;

  return (
    <div className={cn('flex w-full flex-col gap-10', className)}>
      {featured && (
        <Carousel label="Featured events">
          <CarouselContent>
            {slides.map((s) => <CarouselItem key={s.event.key}><NextUp event={s.event} label={s.label} away={s.kind === 'now' ? '' : awayText(s.days)} /></CarouselItem>)}
          </CarouselContent>
          {slides.length > 1 && <><CarouselPrevious /><CarouselNext /></>}
          <CarouselDots />
        </Carousel>
      )}

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted" />
            <Input type="search" value={hub.activeSearch} onChange={(ev) => actions.setSearch(ev.target.value)} placeholder={searchPlaceholder} aria-label="Search events" className="pl-10" />
          </div>
          <div className="flex items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-11 border-line">
                  <SlidersHorizontal className="size-4" />
                  Filters
                  {filterCount > 0 && <Badge className="ml-0.5 min-w-5 px-1.5">{filterCount}</Badge>}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[min(22rem,calc(100vw-2rem))]">
                <FilterPanel hub={hub} actions={actions} />
              </PopoverContent>
            </Popover>
            <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as 'list' | 'month')} aria-label="View">
              <ToggleGroupItem value="list" aria-label="List view"><List />List</ToggleGroupItem>
              <ToggleGroupItem value="month" aria-label="Month view"><CalendarDays />Month</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        {(
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line">
            {view === 'list' ? <div role="tablist" aria-label="When" className="-mb-px flex items-center gap-1">
              <WhenTab active={week === null && !hub.selectedMonth} onClick={() => { setWeek(null); actions.setMonth(''); }}>All upcoming</WhenTab>
              <WhenTab active={week !== null} onClick={() => { actions.setMonth(''); setWeek(0); }}>This week</WhenTab>
              {hub.months.length > 1 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" role="tab" aria-selected={!!hub.selectedMonth} className={cn('inline-flex h-11 cursor-pointer items-center gap-1.5 border-b-2 px-3 text-sm font-bold transition-colors', hub.selectedMonth ? 'border-p900 text-p900' : 'border-transparent text-muted hover:text-p900')}>
                      {hub.selectedMonth ? hub.months.find((m) => m.key === hub.selectedMonth)?.label : 'Month'}
                      <ChevronDown aria-hidden className="size-4" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-48 p-1">
                    <ul className="flex max-h-72 flex-col overflow-y-auto">
                      {hub.months.map((m) => (
                        <li key={m.key}>
                          <PopoverClose asChild>
                            <button type="button" onClick={() => { setWeek(null); actions.setMonth(m.key); }} className={cn('w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm hover:bg-p50', hub.selectedMonth === m.key && 'bg-p50 font-bold text-p900')}>{m.label}</button>
                          </PopoverClose>
                        </li>
                      ))}
                    </ul>
                  </PopoverContent>
                </Popover>
              )}
            </div> : <span />}
            <Label className="flex cursor-pointer items-center gap-2 pb-2 text-sm font-bold text-ink">
              <Checkbox checked={hub.isOpenToEveryone} onCheckedChange={(v) => actions.setOpenToEveryone(v === true)} />
              Only events I can join
            </Label>
          </div>
        )}

        {view === 'list' && week !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setWeek((w) => Math.max(0, (w ?? 0) - 1))} disabled={week <= 0}><ChevronLeft className="size-4" />Back</Button>
              <Button variant="outline" size="sm" onClick={() => setWeek(0)} disabled={week === 0}>Today</Button>
              <Button variant="outline" size="sm" onClick={() => setWeek((w) => (w ?? 0) + 1)}>Next<ChevronRight className="size-4" /></Button>
            </div>
            <p className="text-sm font-bold text-ink">{rangeText(wStart, wEnd)}</p>
          </div>
        )}

        {hub.isFiltering && <div className="flex flex-wrap items-center gap-2">
          {hub.selectedCommittees.map((c) => <ActiveFilter key={c} label={c.replace(/ Committee$/, '')} onRemove={() => actions.toggleCommittee(c)} />)}
          {hub.activeSearch && <ActiveFilter label={`“${hub.activeSearch}”`} onRemove={() => actions.setSearch('')} />}
          {hub.isFiltering && <button type="button" onClick={actions.clearFilters} className="link-arrow ml-auto cursor-pointer text-sm">Clear all</button>}
        </div>}
      </div>

      {hub.isLoading ? <ListSkeleton /> : hub.hasError ? (
        <Card className="items-start gap-2 p-6"><p className="font-bold text-bad">Events could not be loaded right now.</p><p className="text-muted">Please try again in a minute.</p></Card>
      ) : view === 'month' ? (
        <MonthView hub={hub} actions={actions} />
      ) : hub.allCount === 0 ? (
        <Empty icon={<CalendarDays />} title={emptyTitle} text={emptyText} />
      ) : view === 'list' && week !== null && listed.length === 0 ? (
        <p className="text-muted">Nothing is scheduled for {week === 0 ? 'this week' : 'that week'}. Try the next one, or see everything coming up.</p>
      ) : hub.totalCount === 0 ? (
        <Empty icon={<Search />} title="No events match" text="Try another search, or clear the filters to see everything coming up." action={<Button variant="outline" onClick={actions.clearFilters}>Clear filters</Button>} />
      ) : listed.length === 0 ? (
        <p className="text-muted">Nothing else is scheduled after this yet.</p>
      ) : (
        <div ref={paging.listRef as React.RefObject<HTMLDivElement>} className="flex scroll-mt-24 flex-col gap-10">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label || undefined} className="flex flex-col gap-4">
              {g.label && <h2 className="font-display text-3xl leading-none uppercase sm:text-4xl">{g.label}</h2>}
              {g.days.map((d) => (
                <div key={d.key} className="flex flex-col gap-2">
                  {d.label && <h3 className="text-sm font-bold tracking-[.08em] text-muted uppercase">{d.label}</h3>}
                  <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">{d.events.map((e) => <li key={e.key}><AgendaRow event={e} /></li>)}</ul>
                </div>
              ))}
            </section>
          ))}
          {paging.pageCount > 1 && (
            <Pagination>
              <PaginationContent>
                <PaginationItem><PaginationPrevious onClick={paging.prev} disabled={!paging.fields.hasPrevPage} /></PaginationItem>
                {paging.fields.pages.map((p) => <PaginationItem key={p.number}><PaginationButton isActive={p.isCurrent} onClick={() => paging.go(p.number)} aria-label={`Page ${p.number}`}>{p.number}</PaginationButton></PaginationItem>)}
                <PaginationItem><PaginationNext onClick={paging.next} disabled={!paging.fields.hasNextPage} /></PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </div>
      )}
    </div>
  );
}

// On a page whose Events hub holds a lightbox designed in Studio, an event opens there; otherwise the link goes to the coded dialog as before.
function openInLightbox(e: React.MouseEvent, id: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || !document.documentElement.dataset.eventLightbox) return;
  e.preventDefault();
  window.dispatchEvent(new CustomEvent('lkc:open-event', { detail: id }));
}

type Hub = ReturnType<typeof useEventsHub>['hub'];
type Actions = ReturnType<typeof useEventsHub>['actions'];

function NextUp({ event: e, away, label }: { event: HubEvent; away: string; label: string }) {
  return (
    <Link href={e.sessionLink} onClick={(ev) => openInLightbox(ev, e.id)} className="no-fx no-lift group grid w-full overflow-clip rounded-2xl bg-p950 text-white outline-offset-4 md:h-[30rem] md:grid-cols-[1.1fr_1fr]">
      <div className={cn('relative overflow-hidden', e.hasCover ? 'aspect-[16/9] md:aspect-auto' : 'min-h-60 md:min-h-0')} style={{ background: e.color }}>
        {e.hasCover ? (
          <img src={e.cover} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-[1.03]" />
        ) : (
          <span aria-hidden className="absolute -right-4 -bottom-10 font-display text-[16rem] leading-none text-white/10">{e.day}</span>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/40 to-transparent md:hidden" />
        <div className="absolute top-4 left-4 flex flex-wrap gap-2">
          <Badge variant="pink">{label}</Badge>
          {away && <Badge className="bg-p950/80 backdrop-blur-sm">{away}</Badge>}
        </div>
      </div>
      <div className="flex min-h-0 flex-col gap-4 overflow-clip p-6 sm:p-8 md:p-9">
        <Tags event={e} onDark />
        <h2 className={cn('-mt-[.12em] max-h-[2.88em] shrink-0 line-clamp-3 overflow-hidden pt-[.12em] font-display leading-[.92] text-balance text-white uppercase', e.title.length > 38 ? 'text-2xl sm:text-3xl' : e.title.length > 26 ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-5xl')}>{e.title}</h2>
        {e.sessionLabel && <p className="-mt-2 text-lg font-bold text-pink">{e.sessionLabel}</p>}
        <Meta event={e} withDate className="text-mist" />
        {e.summary && <p className="line-clamp-2 max-w-[60ch] text-p50/85">{e.summary.replace(/\s+/g, ' ')}</p>}
        <span className="mt-auto inline-flex w-fit items-center gap-2 rounded-full bg-pink px-5 py-2.5 text-sm font-bold text-p950 transition-colors group-hover:bg-white">
          {e.rsvpOpen ? 'View details and RSVP' : 'View details'}
          <ArrowRight className="size-4 transition-transform duration-300 ease-[cubic-bezier(.23,1,.32,1)] group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

const rangeText = (a: string, b: string) => {
  const x = new Date(a + 'T00:00:00Z'); const y = new Date(b + 'T00:00:00Z');
  return x.getUTCMonth() === y.getUTCMonth() ? `${x.getUTCDate()} to ${y.getUTCDate()} ${SHORT_M[y.getUTCMonth()]}` : `${x.getUTCDate()} ${SHORT_M[x.getUTCMonth()]} to ${y.getUTCDate()} ${SHORT_M[y.getUTCMonth()]}`;
};

/** One line of the agenda: when, what, where and who, with a small photo. The day it falls on is the heading above it. */
export function AgendaRow({ event: e }: { event: HubEvent }) {
  const time = e.startTime ? (e.endTime ? `${e.startTime} to ${e.endTime}` : e.startTime) : '';
  const started = !!e.startDate && e.startDate.slice(0, 10) < todayIso();
  const untilText = e.lastDate ? (() => { const d = new Date(e.lastDate.slice(0, 10) + 'T00:00:00Z'); return `Until ${d.getUTCDate()} ${SHORT_M[d.getUTCMonth()]}`; })() : '';
  const when = e.isMultiDay && started && untilText ? untilText : e.isMultiDay ? e.whenText.split(',')[0].replace(/^\w{3} /, '').replace(/ to \w{3} /, ' to ') : time;
  const venue = /^(nil|n\/a|na|none|tbc|tba|-|–)$/i.test((e.venue || '').trim()) ? '' : e.venue;
  const status = e.teamOnly ? 'Team only' : e.takesRsvp && (!e.rsvpOpen || e.isFull) ? 'RSVP closed' : e.spotsText;
  return (
    <Link href={e.sessionLink} onClick={(ev) => openInLightbox(ev, e.id)} className="no-fx group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 transition-colors hover:bg-p50 sm:grid-cols-[7.5rem_1fr_auto]">
      <p className="col-span-2 text-sm font-bold text-p900 tabular-nums sm:col-span-1">{when || <span className="font-normal text-muted">Time TBC</span>}</p>
      <div className="min-w-0 space-y-1">
        <p className="text-lg leading-snug font-bold text-p900">{e.title}{e.sessionLabel && <span className="font-normal text-p500">{`  ·  ${e.sessionLabel}`}</span>}</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted">
          <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: e.color }}><span aria-hidden className="size-2 rounded-full" style={{ background: e.color }} />{e.groupLabel || e.organiser}</span>
          {venue && <span className="inline-flex min-w-0 items-center gap-1"><MapPin aria-hidden className="size-3.5 shrink-0" />{venue}</span>}
          {e.moreDates > 0 && <span className="inline-flex items-center gap-1"><Repeat aria-hidden className="size-3.5" />+{e.moreDates} more date{e.moreDates === 1 ? '' : 's'}</span>}
          {status && <span className={cn('font-bold', e.spotsText && !e.isFull && !e.teamOnly ? 'text-ok' : 'text-muted')}>{status}</span>}
        </p>
      </div>
      <div className="relative row-span-2 h-14 w-20 overflow-hidden rounded-md sm:row-span-1" style={{ background: e.tint }}>
        {e.hasCover && <img src={e.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-[1.05]" />}
      </div>
    </Link>
  );
}

function EventRow({ event: e }: { event: HubEvent }) {
  return (
    <Link href={e.sessionLink} onClick={(ev) => openInLightbox(ev, e.id)} className="no-fx group grid grid-cols-[4.5rem_1fr] items-stretch gap-4 rounded-xl border border-line bg-white p-3 transition-[border-color,box-shadow] duration-200 hover:border-p300 hover:shadow-[0_10px_24px_-14px_rgb(29_15_27/.35)] sm:grid-cols-[5.5rem_1fr_auto] sm:gap-5 sm:p-4">
      <div className="flex flex-col items-center justify-center gap-1 rounded-lg py-2.5 text-center" style={{ background: e.tint, color: e.color }}>
        {!e.dayRange && <span className="text-xs font-bold tracking-[.12em] uppercase">{weekday(e.startDate) || 'TBC'}</span>}
        <span className={cn('pt-1 font-display leading-[.8]', e.dayRange ? 'text-4xl' : 'text-5xl')}>{e.dayRange || e.day || '–'}</span>
        <span className="text-xs font-bold tracking-[.12em] uppercase">{e.tileMonth || e.monthShort}</span>
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-2 py-1">
        <Tags event={e} />
        <h3 className="text-xl leading-tight font-bold text-balance text-p900 sm:text-[1.375rem]">{e.title}</h3>
        {e.sessionLabel && <p className="-mt-1 text-sm font-bold text-p500">{e.sessionLabel}</p>}
        <Meta event={e} className="text-muted" />
        {e.summary && <p className="line-clamp-2 max-w-[70ch] text-sm text-ink/80">{e.summary.replace(/\s+/g, ' ')}</p>}
      </div>
      <div className="relative hidden w-44 overflow-hidden rounded-lg bg-mist sm:block lg:w-56">
        {e.hasCover ? (
          <img src={e.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-[1.04]" />
        ) : (
          <div className="absolute inset-0 flex items-end p-3" style={{ background: e.color }}>
            <span className="text-sm leading-tight font-bold tracking-[.08em] uppercase" style={{ color: e.onColor }}>{e.groupLabel || e.organiser}</span>
          </div>
        )}
        <span className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-white text-p900 shadow-[0_2px_8px_rgb(29_15_27/.2)] transition-transform duration-300 ease-[cubic-bezier(.23,1,.32,1)] group-hover:translate-x-0.5">
          <ArrowRight className="size-4" />
        </span>
      </div>
    </Link>
  );
}

function Tags({ event: e, onDark = false }: { event: HubEvent; onDark?: boolean }) {
  const group = e.groupLabel || e.organiser.replace(/ Committee$/, '');
  const tags = [
    group && <Badge key="c" variant={onDark ? 'onDark' : undefined} style={onDark ? undefined : { background: e.tint, color: e.color }}>{group}</Badge>,
    e.teamOnly && <Badge key="n" variant={onDark ? 'onDark' : 'outline'}><Users />{e.joinText}</Badge>,
    e.moreDates > 0 && <Badge key="s" variant={onDark ? 'onDark' : 'outline'}><Repeat />+{e.moreDates} more date{e.moreDates === 1 ? '' : 's'}</Badge>,
    e.takesRsvp && (!e.rsvpOpen || e.isFull) && !e.teamOnly && <Badge key="x" variant={onDark ? 'onDark' : 'outline'}>RSVP closed</Badge>,
    e.spotsText && <Badge key="r" variant={e.isFull ? 'secondary' : 'success'} className={onDark && !e.isFull ? 'bg-[#bff0d4] text-ok' : undefined}>{e.spotsText}</Badge>,
  ].filter(Boolean);
  return tags.length ? <div className="flex flex-wrap gap-1.5">{tags}</div> : null;
}

function Meta({ event: e, className = '', withDate = false }: { event: HubEvent; className?: string; withDate?: boolean }) {
  const time = timeText(e);
  const venue = /^(nil|n\/a|na|none|tbc|tba|-|–)$/i.test((e.venue || '').trim()) ? '' : e.venue;
  return (
    <div className={cn('flex flex-wrap gap-x-5 gap-y-1.5 text-sm font-bold', className)}>
      {withDate && !e.isMultiDay && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden className="size-4 shrink-0" />{e.whenText.split(',')[0]}</span>}
      {e.isMultiDay && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden className="size-4 shrink-0" />{e.whenText.split(',')[0]}</span>}
      {time && <span className="inline-flex items-center gap-1.5"><Clock aria-hidden className="size-4 shrink-0" />{time}</span>}
      {venue && <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin aria-hidden className="size-4 shrink-0" /><span className="min-w-0">{venue}</span></span>}
    </div>
  );
}

function WhenTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className={cn('h-11 cursor-pointer border-b-2 px-3 text-sm font-bold transition-colors', active ? 'border-p900 text-p900' : 'border-transparent text-muted hover:text-p900')}>{children}</button>
  );
}

function ActiveFilter({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Badge variant="secondary" className="h-7 gap-1 pr-1 pl-3 text-[.8rem]">
      {label}
      <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-p900 hover:text-white"><X className="size-3" /></button>
    </Badge>
  );
}

function FilterPanel({ hub, actions }: { hub: Hub; actions: Actions }) {
  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-bold text-p900">Committee</legend>
        {hub.committees.length === 0 && <p className="text-sm text-muted">No committees have upcoming events.</p>}
        {hub.committees.map((c) => (
          <div key={c.name} className="flex items-center gap-3">
            <Checkbox id={`c-${c.name}`} checked={c.isSelected} onCheckedChange={() => actions.toggleCommittee(c.name)} />
            <Label htmlFor={`c-${c.name}`} className="flex-1 cursor-pointer font-normal">{c.short}</Label>
            <span className="text-xs font-bold text-muted">{c.count}</span>
          </div>
        ))}
      </fieldset>
    </div>
  );
}

function MonthView({ hub, actions }: { hub: Hub; actions: Actions }) {
  const cal = hub.calendar;
  const monthEvents = Array.from(new Map(cal.days.filter((d) => d.inMonth).flatMap((d) => d.events).map((e) => [e.key, e])).values());
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto font-display text-4xl leading-none uppercase sm:text-5xl">{cal.label}</h2>
        <Button variant="outline" size="sm" className="size-10 border-line p-0" onClick={actions.prevMonth} aria-label="Previous month"><ChevronLeft className="size-5" /></Button>
        <Button variant="outline" size="sm" className="size-10 border-line p-0" onClick={actions.nextMonth} aria-label="Next month"><ChevronRight className="size-5" /></Button>
      </div>
      <Card className="overflow-hidden">
        <div className="grid grid-cols-7 border-b border-line bg-p50">
          {cal.weekdays.map((w) => <div key={w} className="py-2.5 text-center text-xs font-bold tracking-[.12em] text-muted uppercase">{w}</div>)}
        </div>
        {/* Phones: a plain grid with dots; the events are listed underneath. */}
        <div className="grid grid-cols-7 sm:hidden">
          {cal.days.map((d, i) => (
            <div key={d.date} className={cn('flex min-h-14 flex-col gap-1 border-line p-1.5', i % 7 !== 6 && 'border-r', i < cal.days.length - 7 && 'border-b', !d.inMonth && 'bg-p50/60')}>
              <span className={cn('grid size-7 place-items-center rounded-full text-sm font-bold', d.isToday ? 'bg-p900 text-white' : d.inMonth ? 'text-ink' : 'text-muted/50')}>{d.day}</span>
              {d.events.length > 0 && <div className="flex gap-1 px-1">{d.events.slice(0, 3).map((e) => <span key={e.key} className="size-1.5 rounded-full" style={{ background: e.color }} />)}</div>}
            </div>
          ))}
        </div>
        {/* Larger screens: one bar per event per week, running across the days it covers, as in a calendar app. */}
        <div className="hidden sm:block">
          {cal.weeks.map((w, wi) => {
            const seen = new Map<string, { e: (typeof w.days)[number]['events'][number]; a: number; b: number }>();
            w.days.forEach((d, c) => d.events.forEach((e) => { const x = seen.get(e.key); if (x) x.b = c; else seen.set(e.key, { e, a: c, b: c }); }));
            const segs = [...seen.values()].sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a) || x.e.title.localeCompare(y.e.title));
            const lanes: number[] = []; // last column used in each lane
            const placed = segs.map((sg) => { let l = lanes.findIndex((end) => end < sg.a); if (l < 0) l = lanes.length; lanes[l] = sg.b; return { ...sg, lane: l }; });
            const MAX = 3;
            const hidden = w.days.map((_, c) => placed.filter((p) => p.lane >= MAX && p.a <= c && p.b >= c).length);
            return (
              <div key={wi} className={cn('relative', wi < cal.weeks.length - 1 && 'border-b border-line')}>
                <div aria-hidden className="absolute inset-0 grid grid-cols-7">
                  {w.days.map((d, c) => <div key={d.date} className={cn('border-line', c < 6 && 'border-r', !d.inMonth && 'bg-p50/60')} />)}
                </div>
                <div className="relative grid grid-cols-7 grid-rows-[2.25rem_repeat(3,1.625rem)_1.25rem] gap-y-1 px-0 pb-1">
                  {w.days.map((d, c) => (
                    <span key={d.date} style={{ gridColumn: c + 1, gridRow: 1 }} className={cn('mt-1 ml-1.5 grid size-7 place-items-center rounded-full text-sm font-bold', d.isToday ? 'bg-p900 text-white' : d.inMonth ? 'text-ink' : 'text-muted/50')}>{d.day}</span>
                  ))}
                  {placed.filter((p) => p.lane < MAX).map((p) => {
                    const startsHere = w.days[p.a].date === p.e.startDate.slice(0, 10);
                    const endsHere = p.e.lastDate === w.days[p.b].date;
                    return (
                      <Link key={p.e.key} href={p.e.sessionLink} title={p.e.sessionLabel ? `${p.e.title}: ${p.e.sessionLabel}` : p.e.title}
                        style={{ gridColumn: `${p.a + 1} / ${p.b + 2}`, gridRow: p.lane + 2, background: p.e.color, color: p.e.onColor }}
                        className={cn('no-fx mx-1 truncate py-1 text-xs leading-[1.125rem] font-bold transition-opacity hover:opacity-80', p.e.isPast && 'opacity-60', startsHere ? 'rounded-l-md pl-1.5' : 'ml-0 rounded-l-none pl-1.5', endsHere ? 'rounded-r-md pr-1.5' : 'mr-0 rounded-r-none pr-1.5')}>
                        {!startsHere && <span aria-hidden>‹ </span>}{p.e.sessionLabel ? `${p.e.sessionLabel} · ${p.e.title}` : p.e.title}
                      </Link>
                    );
                  })}
                  {hidden.map((n, c) => n > 0 && <span key={c} style={{ gridColumn: c + 1, gridRow: MAX + 2 }} className="px-2 text-xs font-bold text-muted">+{n} more</span>)}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      {monthEvents.length === 0 ? (
        <p className="text-muted">No events in {cal.monthName}. Use the arrows to look at other months.</p>
      ) : (
        <ul className="flex flex-col gap-3 sm:hidden">{monthEvents.map((e) => <li key={e.key}><EventRow event={e} /></li>)}</ul>
      )}
    </div>
  );
}

function Empty({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <Card className="items-center gap-3 border-dashed border-p300 bg-transparent px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-mist text-p900 [&_svg]:size-6">{icon}</span>
      <p className="font-display text-3xl leading-none text-p900 uppercase">{title}</p>
      <p className="max-w-[46ch] text-muted">{text}</p>
      {action}
    </Card>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid grid-cols-[4.5rem_1fr] gap-4 rounded-xl border border-line bg-white p-3 sm:grid-cols-[5.5rem_1fr_14rem] sm:p-4">
          <Skeleton className="h-24" />
          <div className="flex flex-col justify-center gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
          <Skeleton className="hidden h-full sm:block" />
        </div>
      ))}
    </div>
  );
}
