import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ExternalLink, Newspaper } from 'lucide-react';
import { act, driveCall } from '@/lib/supabase';
import { defaultAy, fetchAll, loadYears, type Year } from '@/lib/data';
import { fmtShort, sgToday } from '@/lib/dates';
import { friendly } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge, Empty, Skeleton } from '@/components/ui/misc';
import { recall, remember } from '@/lib/prefs';

type Row = { id: string; title: string; start_date: string | null; end_date: string | null; status: string; report_url: string | null; post: { id: string; status: string } | null };
const GAZETTE_APP = 'https://gazette.lkcmedsoc.com';

/** Activities that have happened, with their closing report and whether the Gazette has a post for them yet. */
export default function WriteupsScreen() {
  const [years, setYears] = React.useState<Year[]>([]);
  const [ay, setAy] = React.useState(recall('ay') || '');
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [busy, setBusy] = React.useState('');

  React.useEffect(() => { loadYears().then((ys) => { setYears(ys); if (!ay) setAy(defaultAy(ys) || ''); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const load = React.useCallback(async () => {
    if (!ay) return;
    setRows(null);
    try {
      const today = sgToday();
      const acts = (await fetchAll<Omit<Row, 'report_url' | 'post'>>(() => act.from('activities').select('id,title,start_date,end_date,status').eq('ay', ay).neq('status', 'Cancelled') as never))
        .filter((a) => a.start_date && (a.end_date || a.start_date)! <= today);
      const ids = acts.map((a) => a.id);
      const [items, posts] = ids.length ? await Promise.all([
        fetchAll<{ activity_id: string; doc_url: string | null }>(() => act.from('checklist_items').select('activity_id,doc_url').eq('doc_code', 'B1').in('activity_id', ids) as never),
        fetchAll<{ id: string; activity_id: string; status: string }>(() => act.from('posts').select('id,activity_id,status').in('activity_id', ids) as never),
      ]) : [[], []];
      const report = new Map(items.map((i) => [i.activity_id, i.doc_url]));
      const post = new Map(posts.map((p) => [p.activity_id, { id: p.id, status: p.status }]));
      setRows(acts.map((a) => ({ ...a, report_url: report.get(a.id) || null, post: post.get(a.id) || null }))
        .sort((x, y) => Number(!!x.post) - Number(!!y.post) || (y.start_date || '').localeCompare(x.start_date || '')));
    } catch (e) { toast.error(friendly(e)); setRows([]); }
  }, [ay]);
  React.useEffect(() => { load(); }, [load]);

  async function draft(r: Row) {
    setBusy(r.id);
    try {
      const out = await driveCall<{ post_id: string; words: number }>({ action: 'writeup', aid: r.id });
      toast.success(`Gazette draft made (${out.words} words). Review and publish it in the Gazette app.`);
      load();
    } catch (e) { toast.error(friendly(e)); }
    setBusy('');
  }

  const waiting = (rows || []).filter((r) => !r.post).length;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight">Write-ups</h1>
          <p className="mt-1 max-w-2xl text-muted">Every team writes a write-up in its closing report. Turn it into a Gazette draft here, then review and publish it in the Gazette app.</p>
        </div>
        <div className="w-36"><Select aria-label="Academic year" value={ay} onChange={(x) => { setAy(x); remember('ay', x); }} options={years.map((y) => ({ value: y.ay, label: y.ay }))} /></div>
      </div>
      {rows ? <p className="mt-3 text-[14px] text-muted">{waiting} of {rows.length} past activities have no Gazette post yet.</p> : null}
      <div className="mt-5">
        {rows === null ? <Skeleton className="h-48" /> : rows.length === 0 ? <Empty title="Nothing has happened yet">Activities appear here once their date has passed.</Empty> : (
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <Link to={'/a/' + r.id} className="font-medium hover:underline">{r.title}</Link>
                  <div className="text-[13px] text-muted">{fmtShort(r.start_date)}{r.report_url ? <> · <a href={r.report_url} target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 text-p900 underline decoration-p300">Closing report<ExternalLink className="size-3" /></a></> : ' · no closing report in Drive'}</div>
                </div>
                {r.post ? <Badge tone={r.post.status === 'Published' ? 'ok' : 'plum'}>{r.post.status === 'Published' ? 'In the Gazette' : 'Gazette: ' + r.post.status.toLowerCase()}</Badge>
                  : <Button variant="outline" size="sm" disabled={!r.report_url || busy === r.id} onClick={() => draft(r)}><Newspaper />{busy === r.id ? 'Reading…' : 'Make Gazette draft'}</Button>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="mt-4 text-[13px] text-muted">Drafts open in the <a className="text-p900 underline decoration-p300" href={GAZETTE_APP} target="_blank" rel="noopener">Gazette app</a> for review.</p>
    </div>
  );
}

