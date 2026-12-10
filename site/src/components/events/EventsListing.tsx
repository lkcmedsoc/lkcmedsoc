'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock, List, MapPin, Search, SlidersHorizontal, Users, X } from 'lucide-react';
import { useEventsHub, type HubEvent } from '@/components/hubs/EventsHub';
import { usePaging } from '@/components/hubs/paging';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination, PaginationButton, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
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
const awayText = (days: number | null) => (days == null || days < 0 ? '' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`);

export default function EventsListing({
  className = '', pageSize = 8, showNextUp = true, defaultView = 'list', defaultCommittee = '', defaultRsvpOnly = false,
  searchPlaceholder = 'Search by event, venue or group', emptyTitle = 'Nothing on the calendar yet', emptyText = 'Committees add their events here once they are approved. Check back soon.',
}: EventsListingProps) {
  const { hub, actions } = useEventsHub({ defaultCommittee, defaultRsvpOnly });
  const [view, setView] = useState<'list' | 'month'>(defaultView);

  const next = hub.next;
  // The spotlight already shows the next event, so the unfiltered list starts after it.
  const featured = showNextUp && !hub.isFiltering && !!next;
  const listed = useMemo(() => (featured ? hub.items.filter((e) => e.id !== next?.id) : hub.items), [featured, hub.items, next]);
  const paging = usePaging(listed.length, pageSize, [hub.activeSearch, hub.selectedCommittees.join('|'), hub.selectedMonth, hub.isRsvpOnly, hub.isOpenToEveryone].join('~'));
  const shown = listed.slice(paging.from, paging.to);
  const groups = useMemo(() => {
    const out: { key: string; label: string; events: HubEvent[] }[] = [];
    for (const e of shown) { const g = out.find((x) => x.key === e.monthKey); if (g) g.events.push(e); else out.push({ key: e.monthKey, label: e.monthLabel, events: [e] }); }
    return out;
  }, [shown]);
  const filterCount = hub.selectedCommitteeCount + (hub.isRsvpOnly ? 1 : 0) + (hub.isOpenToEveryone ? 1 : 0);

  return (
    <div className={cn('flex w-full flex-col gap-10', className)}>
      {featured && next && <NextUp event={next} away={awayText(hub.notice.daysAway)} />}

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

        {view === 'list' && hub.months.length > 1 && (
          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
            <ToggleGroup type="single" value={hub.selectedMonth || 'all'} onValueChange={(v) => v && actions.setMonth(v === 'all' ? '' : v)} aria-label="Month" className="border-0 bg-transparent p-0">
              <MonthChip value="all" label="All upcoming" />
              {hub.months.map((m) => <MonthChip key={m.key} value={m.key} label={m.label} count={m.count} />)}
            </ToggleGroup>
          </div>
        )}

        <div className="flex min-h-8 flex-wrap items-center gap-2">
          <p className="mr-1 text-sm font-bold text-ink" aria-live="polite">{hub.isLoading ? 'Loading events' : hub.countText}</p>
          {hub.selectedCommittees.map((c) => <ActiveFilter key={c} label={c.replace(/ Committee$/, '')} onRemove={() => actions.toggleCommittee(c)} />)}
          {hub.isRsvpOnly && <ActiveFilter label="RSVP open" onRemove={() => actions.setRsvpOnly(false)} />}
          {hub.isOpenToEveryone && <ActiveFilter label="Open to everyone" onRemove={() => actions.setOpenToEveryone(false)} />}
          {hub.activeSearch && <ActiveFilter label={`“${hub.activeSearch}”`} onRemove={() => actions.setSearch('')} />}
          {hub.isFiltering && <button type="button" onClick={actions.clearFilters} className="link-arrow ml-auto cursor-pointer text-sm">Clear all</button>}
        </div>
      </div>

      {hub.isLoading ? <ListSkeleton /> : hub.hasError ? (
        <Card className="items-start gap-2 p-6"><p className="font-bold text-bad">Events could not be loaded right now.</p><p className="text-muted">Please try again in a minute.</p></Card>
      ) : view === 'month' ? (
        <MonthView hub={hub} actions={actions} />
      ) : hub.allCount === 0 ? (
        <Empty icon={<CalendarDays />} title={emptyTitle} text={emptyText} />
      ) : hub.totalCount === 0 ? (
        <Empty icon={<Search />} title="No events match" text="Try another search, or clear the filters to see everything coming up." action={<Button variant="outline" onClick={actions.clearFilters}>Clear filters</Button>} />
      ) : listed.length === 0 ? (
        <p className="text-muted">Nothing else is scheduled after this yet.</p>
      ) : (
        <div className="flex flex-col gap-10">
          {groups.map((g) => (
            <section key={g.key} aria-labelledby={`m-${g.key}`} className="flex flex-col gap-3">
              <h2 id={`m-${g.key}`} className="flex items-baseline gap-3 font-display text-3xl leading-none uppercase sm:text-4xl">
                {g.label}
                <span className="font-sans text-sm font-bold tracking-normal text-muted normal-case">{g.events.length} event{g.events.length === 1 ? '' : 's'}</span>
              </h2>
              <ul className="flex flex-col gap-3">{g.events.map((e) => <li key={e.id}><EventRow event={e} /></li>)}</ul>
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

type Hub = ReturnType<typeof useEventsHub>['hub'];
type Actions = ReturnType<typeof useEventsHub>['actions'];

function NextUp({ event: e, away }: { event: HubEvent; away: string }) {
  return (
    <Link href={e.link} className="group grid overflow-hidden rounded-2xl bg-p950 text-white outline-offset-4 md:grid-cols-[1.1fr_1fr]">
      <div className="relative min-h-60 overflow-hidden bg-p900 md:min-h-[22rem]">
        {e.hasCover ? (
          <img src={e.cover} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-[1.03]" />
        ) : (
          <span aria-hidden className="absolute -right-4 -bottom-10 font-display text-[16rem] leading-none text-white/10">{e.day}</span>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-p950/70 to-transparent md:hidden" />
        <div className="absolute top-4 left-4 flex flex-wrap gap-2">
          <Badge variant="pink">Next up</Badge>
          {away && <Badge className="bg-p950/80 backdrop-blur-sm">{away}</Badge>}
        </div>
      </div>
      <div className="flex flex-col gap-5 p-6 sm:p-8 md:p-10">
        <Tags event={e} onDark />
        <h2 className="font-display text-5xl leading-[.9] text-balance text-white uppercase sm:text-6xl">{e.title}</h2>
        <Meta event={e} withDate className="text-mist" />
        {e.summary && <p className="line-clamp-3 max-w-[60ch] text-p50/85">{e.summary}</p>}
        <span className="mt-auto inline-flex w-fit items-center gap-2 rounded-full bg-pink px-5 py-2.5 text-sm font-bold text-p950 transition-colors group-hover:bg-white">
          {e.rsvpOpen ? 'View details and RSVP' : 'View details'}
          <ArrowRight className="size-4 transition-transform duration-300 ease-[cubic-bezier(.23,1,.32,1)] group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

function EventRow({ event: e }: { event: HubEvent }) {
  return (
    <Link href={e.link} className="group grid grid-cols-[4.5rem_1fr] items-stretch gap-4 rounded-xl border border-line bg-white p-3 transition-[border-color,box-shadow] duration-200 hover:border-p300 hover:shadow-[0_10px_24px_-14px_rgb(29_15_27/.35)] sm:grid-cols-[5.5rem_1fr_auto] sm:gap-5 sm:p-4">
      <div className="flex flex-col items-center justify-center gap-1 rounded-lg py-2.5 text-center" style={{ background: e.tint, color: e.color }}>
        <span className="text-xs font-bold tracking-[.12em] uppercase">{weekday(e.startDate) || 'TBC'}</span>
        <span className="pt-1 font-display text-5xl leading-[.8]">{e.day || '–'}</span>
        <span className="text-xs font-bold tracking-[.12em] uppercase">{e.monthShort}</span>
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-2 py-1">
        <Tags event={e} />
        <h3 className="font-display text-2xl leading-none text-balance text-p900 uppercase sm:text-[1.75rem]">{e.title}</h3>
        <Meta event={e} className="text-muted" />
        {e.summary && <p className="line-clamp-2 max-w-[70ch] text-sm text-ink/80">{e.summary}</p>}
      </div>
      <div className="relative hidden w-44 overflow-hidden rounded-lg bg-mist sm:block lg:w-56">
        {e.hasCover ? (
          <img src={e.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-[1.04]" />
        ) : (
          <div className="absolute inset-0 flex items-end p-3" style={{ background: e.color }}>
            <span className="font-display text-2xl leading-none uppercase" style={{ color: e.onColor }}>{e.committeeShort || e.organiser}</span>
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
  const group = e.committeeShort || e.organiser.replace(/ Committee$/, '');
  const tags = [
    group && <Badge key="c" variant={onDark ? 'onDark' : undefined} style={onDark ? undefined : { background: e.tint, color: e.color }}>{group}</Badge>,
    e.isMultiDay && <Badge key="m" variant={onDark ? 'onDark' : 'outline'}>{e.multiDayText}</Badge>,
    e.ntuOnly && <Badge key="n" variant={onDark ? 'onDark' : 'outline'}><Users />NTU students</Badge>,
    e.spotsText && <Badge key="r" variant={e.isFull ? 'secondary' : 'success'} className={onDark && !e.isFull ? 'bg-[#bff0d4] text-ok' : undefined}>{e.spotsText}</Badge>,
  ].filter(Boolean);
  return tags.length ? <div className="flex flex-wrap gap-1.5">{tags}</div> : null;
}

function Meta({ event: e, className = '', withDate = false }: { event: HubEvent; className?: string; withDate?: boolean }) {
  const time = timeText(e);
  return (
    <div className={cn('flex flex-wrap gap-x-5 gap-y-1.5 text-sm font-bold', className)}>
      {withDate && !e.isMultiDay && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden className="size-4 shrink-0" />{e.whenText.split(',')[0]}</span>}
      {e.isMultiDay && <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden className="size-4 shrink-0" />{e.whenText.split(',')[0]}</span>}
      {time && <span className="inline-flex items-center gap-1.5"><Clock aria-hidden className="size-4 shrink-0" />{time}</span>}
      {e.venue && <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin aria-hidden className="size-4 shrink-0" /><span className="min-w-0">{e.venue}</span></span>}
    </div>
  );
}

function MonthChip({ value, label, count }: { value: string; label: string; count?: number }) {
  return (
    <ToggleGroupItem value={value} className="h-9 shrink-0 rounded-full border border-line bg-white px-4 data-[state=on]:border-p900">
      {label}
      {count != null && <span className="text-xs opacity-70">{count}</span>}
    </ToggleGroupItem>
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
      <div className="h-px bg-line" />
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="f-rsvp" className="cursor-pointer font-normal">Only events taking RSVPs</Label>
          <Switch id="f-rsvp" checked={hub.isRsvpOnly} onCheckedChange={actions.setRsvpOnly} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="f-open" className="cursor-pointer font-normal">Only events open to everyone</Label>
          <Switch id="f-open" checked={hub.isOpenToEveryone} onCheckedChange={actions.setOpenToEveryone} />
        </div>
      </div>
    </div>
  );
}

function MonthView({ hub, actions }: { hub: Hub; actions: Actions }) {
  const cal = hub.calendar;
  const monthEvents = Array.from(new Map(cal.days.filter((d) => d.inMonth).flatMap((d) => d.events).map((e) => [e.id, e])).values());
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
        <div className="grid grid-cols-7">
          {cal.days.map((d, i) => (
            <div key={d.date} className={cn('flex min-h-14 flex-col gap-1 border-line p-1.5 sm:min-h-28 sm:p-2', i % 7 !== 6 && 'border-r', i < cal.days.length - 7 && 'border-b', !d.inMonth && 'bg-p50/60')}>
              <span className={cn('grid size-7 place-items-center rounded-full text-sm font-bold', d.isToday ? 'bg-p900 text-white' : d.inMonth ? 'text-ink' : 'text-muted/50')}>{d.day}</span>
              <div className="hidden flex-col gap-1 sm:flex">
                {d.events.map((e) => (
                  <Link key={e.id} href={e.link} title={e.title} className={cn('truncate rounded-md px-1.5 py-1 text-xs font-bold transition-opacity hover:opacity-80', !e.showLabel && 'opacity-70')} style={{ background: e.color, color: e.onColor }}>
                    {e.showLabel ? e.title : ' '}
                  </Link>
                ))}
              </div>
              {d.events.length > 0 && <div className="flex gap-1 px-1 sm:hidden">{d.events.slice(0, 3).map((e) => <span key={e.id} className="size-1.5 rounded-full" style={{ background: e.color }} />)}</div>}
            </div>
          ))}
        </div>
      </Card>
      {monthEvents.length === 0 ? (
        <p className="text-muted">No events in {cal.monthName}. Use the arrows to look at other months.</p>
      ) : (
        <ul className="flex flex-col gap-3 sm:hidden">{monthEvents.map((e) => <li key={e.id}><EventRow event={e} /></li>)}</ul>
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
