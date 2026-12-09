import * as React from 'react';
import { act, must } from '@/lib/supabase';
import { whenText } from '@/lib/dates';
import { friendly } from '@/lib/utils';
import { Badge, Empty, Skeleton } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { websiteEvent, websiteEvents } from '@/lib/site';

type Mine = { id: string; title: string; start_date: string | null; end_date: string | null; start_time: string | null; end_time: string | null; venue: string | null; rsvp_status: string; checked_in: boolean; photos_url: string | null };

export default function MyEventsScreen() {
  const [rows, setRows] = React.useState<Mine[] | null>(null);
  const [error, setError] = React.useState('');
  React.useEffect(() => { act.rpc('my_events').then((r) => { try { setRows(must(r) as Mine[]); } catch (e) { setError(friendly(e)); setRows([]); } }); }, []);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[28px] font-bold leading-tight">My events</h1>
      {error ? <p className="mt-3 text-bad">{error}</p> : null}
      <div className="mt-5">
        {rows === null ? <Skeleton className="h-40" /> : rows.length === 0 ? (
          <Empty title="Nothing yet" action={<Button variant="outline" asChild><a href={websiteEvents}>Browse events</a></Button>}>Events you RSVP to appear here, with your ticket.</Empty>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            {rows.map((ev) => (
              <li key={ev.id}>
                <a href={websiteEvent(ev.id)} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-p50">
                  <div className="min-w-0">
                    <div className="font-medium">{ev.title}</div>
                    <div className="text-[14px] text-muted">{whenText(ev)}{ev.venue ? ' · ' + ev.venue : ''}</div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    {ev.photos_url ? <Badge tone="ok">Photos</Badge> : null}
                    <Badge tone={ev.checked_in || ev.rsvp_status === 'Going' ? 'plum' : 'warn'}>{ev.checked_in ? 'Checked in' : ev.rsvp_status}</Badge>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
