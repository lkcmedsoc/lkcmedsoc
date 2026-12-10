'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DataProvider } from '@plasmicapp/loader-nextjs';
import { browserClient } from '@/lib/supabase';
import { fetchBodies } from '@/lib/records-client';
import { committeeMap, type Body } from '@/lib/records';
import type { PublicEvent } from '@/lib/events';
import { toEvent } from './EventsHub';

/** One event for a page designed in Plasmic at /events/[slug]. Give it the address part (the short name or the id); it provides $ctx.eventPage. */
export default function EventPageHub({ children, className = '', eventKey = '' }: { children?: ReactNode; className?: string; eventKey?: string }) {
  const [state, setState] = useState<{ ev: PublicEvent | null; cmap: Record<string, string>; bodies: Body[] } | null>(null);
  useEffect(() => {
    if (!eventKey) return;
    let off = false;
    (async () => {
      try {
        const sb = browserClient().schema('activities');
        const id = (await sb.rpc('event_key_id', { k: eventKey })).data as string | null;
        const [ev, bodies] = await Promise.all([id ? sb.rpc('public_event', { aid: id }) : Promise.resolve({ data: null }), fetchBodies().catch(() => [] as Body[])]);
        if (!off) setState({ ev: (ev.data as PublicEvent | null) ?? null, cmap: committeeMap(bodies), bodies });
      } catch { if (!off) setState({ ev: null, cmap: {}, bodies: [] }); }
    })();
    return () => { off = true; };
  }, [eventKey]);
  const data = useMemo(() => {
    const item = state?.ev ? toEvent(state.ev, state.cmap, state.bodies) : null;
    return { isLoading: !state && !!eventKey, notFound: !!state && !state.ev, found: !!item, item, ...(item ?? {}) };
  }, [state, eventKey]);
  return <DataProvider name="eventPage" data={data}><div className={className}>{children}</div></DataProvider>;
}
