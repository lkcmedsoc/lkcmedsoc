import * as React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, FileText, Search as SearchIcon } from 'lucide-react';
import { driveCall } from '@/lib/supabase';
import { relDays } from '@/lib/dates';
import { friendly } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Empty, Skeleton } from '@/components/ui/misc';

type Hit = { id: string; name: string; url: string; modified: string; activity_id: string | null; activity: string | null; ay: string | null };

/** Searches inside every activity document in the shared drive (Drive's own full-text search), limited to what you can see. */
export default function SearchScreen() {
  const [q, setQ] = React.useState('');
  const [hits, setHits] = React.useState<Hit[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true); setError('');
    try { setHits(await driveCall<Hit[]>({ action: 'search', q: q.trim() })); }
    catch (err) { setError(friendly(err)); setHits(null); }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[28px] font-bold leading-tight">Search documents</h1>
      <p className="mt-1 text-muted">Looks inside every proposal, closing report, budget and form in the activity folders, across all years.</p>
      <form onSubmit={run} className="mt-5 flex gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. transport, Dover Park, first aid" className="pl-9" aria-label="Search documents" />
        </div>
        <Button type="submit" disabled={busy || q.trim().length < 2}>{busy ? 'Searching…' : 'Search'}</Button>
      </form>
      {error ? <p className="mt-4 rounded-lg bg-bad-soft px-3 py-2 text-bad">{error}</p> : null}
      <div className="mt-6">
        {busy ? <Skeleton className="h-40" /> : hits === null ? null : hits.length === 0 ? (
          <Empty title="Nothing found">Try another word. Search reads the text of Google Docs, Sheets and PDFs; scanned photos without text won't match.</Empty>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            {hits.map((h) => (
              <li key={h.id} className="flex items-start gap-3 px-4 py-3">
                <FileText className="mt-0.5 size-5 shrink-0 text-p500" />
                <div className="min-w-0 flex-1">
                  <a href={h.url} target="_blank" rel="noopener" className="font-medium hover:text-p900 hover:underline">{h.name}</a>
                  <div className="text-[13px] text-muted">
                    {h.activity_id ? <Link to={'/a/' + h.activity_id} className="text-p900 hover:underline">{h.activity}</Link> : 'Not linked to an activity'}
                    {h.ay ? ' · ' + h.ay : ''} · edited {relDays(h.modified.slice(0, 10))}
                  </div>
                </div>
                <a href={h.url} target="_blank" rel="noopener" className="rounded-full p-1.5 text-muted hover:bg-p100 hover:text-p900" aria-label={'Open ' + h.name}><ExternalLink className="size-4" /></a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
