import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, ExternalLink, FileText, FolderOpen, Pencil, RefreshCw, Sheet as SheetIcon } from 'lucide-react';
import { act, rec, driveCall, must } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { ACTIVITY_FIELDS, keyDates, loadYears, STATUS, type Activity, type Body, type Year } from '@/lib/data';
import { daysBetween, fmtDate, relDays, sgToday, whenText } from '@/lib/dates';
import { cn, friendly, money } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { BodyChip, Empty, Skeleton } from '@/components/ui/misc';
import { ActivityForm } from '@/screens/ActivityForm';
import { EventSection } from '@/screens/EventSection';
import { ActivityClaims } from '@/screens/Claims';

type Doc = { key: string; title: string; url: string; fileId: string | null; codes: string[] };
type Edit = { modified: string; created: string; by: string | null };

export default function ActivityScreen() {
  const { id = '' } = useParams();
  const s = useSession();
  const [a, setA] = React.useState<Activity | null | undefined>(undefined);
  const [body, setBody] = React.useState<Body | null>(null);
  const [parent, setParent] = React.useState<Body | null>(null);
  const [docs, setDocs] = React.useState<Doc[] | null>(null);
  const [edits, setEdits] = React.useState<Record<string, Edit>>({});
  const [years, setYears] = React.useState<Year[]>([]);
  const [editing, setEditing] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const tried = React.useRef(false);

  const load = React.useCallback(async () => {
    try {
      const row = must(await act.from('activities').select(ACTIVITY_FIELDS).eq('id', id).maybeSingle()) as unknown as Activity | null;
      setA(row);
      if (!row) return;
      const b = must(await rec.from('bodies').select('id,name,level,parent_committee,color').eq('id', row.body_id).maybeSingle()) as Body | null;
      setBody(b);
      if (b?.parent_committee && b.parent_committee !== 'N/A') setParent(must(await rec.from('bodies').select('id,name,level,parent_committee,color').eq('name', b.parent_committee).maybeSingle()) as Body | null);
      const [items, types, tpls] = await Promise.all([
        act.from('checklist_items').select('doc_code,doc_url,drive_file_id').eq('activity_id', id),
        act.from('doc_types').select('code,title,ord'),
        act.from('drive_templates').select('doc_code,copy_title'),
      ]);
      const tTitle = new Map(((tpls.data || []) as { doc_code: string; copy_title: string | null }[]).map((t) => [t.doc_code, t.copy_title]));
      const order = new Map(((types.data || []) as { code: string; title: string; ord: number }[]).map((t) => [t.code, t]));
      const seen = new Map<string, Doc>();
      for (const it of ((items.data || []) as { doc_code: string; doc_url: string | null; drive_file_id: string | null }[])
        .sort((x, y) => (order.get(x.doc_code)?.ord ?? 99) - (order.get(y.doc_code)?.ord ?? 99))) {
        if (!it.doc_url) continue;
        const key = it.drive_file_id || it.doc_url;
        const d = seen.get(key);
        if (d) d.codes.push(it.doc_code);
        else seen.set(key, { key, title: tTitle.get(it.doc_code) || order.get(it.doc_code)?.title || it.doc_code, url: it.doc_url, fileId: it.drive_file_id, codes: [it.doc_code] });
      }
      const list = Array.from(seen.values());
      setDocs(list);
      const ids = list.map((d) => d.fileId).filter(Boolean) as string[];
      if (ids.length) driveCall<Record<string, Edit>>({ action: 'edits', ids }).then(setEdits).catch(() => {});
    } catch (e) { toast.error(friendly(e)); setA(null); }
  }, [id]);

  React.useEffect(() => { load(); loadYears().then(setYears).catch(() => {}); }, [load]);

  const sync = React.useCallback(async (quiet = false) => {
    setSyncing(true);
    try {
      const r = await driveCall<{ copied?: string[]; warnings?: string[] }>({ aid: id });
      if (r.warnings?.length) toast.warning(r.warnings[0]);
      else if (!quiet || r.copied?.length) toast.success(r.copied?.length ? 'Drive folder ready' : 'Drive folder is up to date');
      await load();
    } catch (e) { if (!quiet) toast.error(friendly(e)); }
    setSyncing(false);
  }, [id, load]);

  // The folder is made the first time someone on the team opens the activity (so 150 workplan rows don't make 150 empty folders at once).
  React.useEffect(() => {
    if (a && !a.drive_folder_url && s.team && a.status !== 'Cancelled' && !tried.current) { tried.current = true; sync(true); }
  }, [a, s.team, sync]);

  async function setStatus(next: string) {
    try {
      must(await act.rpc('set_activity_status', { aid: id, new_status: next }));
      toast.success('Status changed');
      load();
    } catch (e) { toast.error(friendly(e)); }
  }

  if (a === undefined) return <div className="space-y-4"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-5 w-1/3" /><Skeleton className="h-48" /></div>;
  if (a === null) return <Empty title="Activity not found" action={<Button variant="outline" asChild><Link to="/activities">All activities</Link></Button>}>It doesn't exist, or you can't see it.</Empty>;

  const today = sgToday();
  const dates = keyDates(a);
  const statusOptions = [
    { value: 'Draft', label: 'Planned' },
    { value: 'Approved', label: 'Confirmed' },
    { value: 'Completed', label: 'Done' },
    { value: 'Cancelled', label: 'Cancelled' },
  ];
  const shownStatus = STATUS[a.status]?.label === 'Planned' ? 'Draft' : a.status;

  return (
    <div>
      <Link to="/activities" className="inline-flex items-center gap-1 text-[14px] text-muted hover:text-p900"><ArrowLeft className="size-4" />Activities</Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight">{a.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15px] text-muted">
            {body ? <BodyChip name={body.name} color={body.color} parentColor={parent?.color} /> : null}
            <span>{whenText(a)}</span>
            {a.venue ? <span>{a.venue}</span> : null}
            <span>{a.ay}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {a.drive_folder_url ? <Button variant="outline" asChild><a href={a.drive_folder_url} target="_blank" rel="noopener"><FolderOpen />Drive folder</a></Button> : null}
          <Button variant="outline" onClick={() => setEditing(true)}><Pencil />Edit</Button>
          <div className="w-36"><Select aria-label="Status" value={shownStatus} onChange={setStatus} options={statusOptions} /></div>
        </div>
      </div>
      {a.status === 'Draft' || STATUS[a.status]?.label === 'Planned' ? (
        <p className="mt-3 text-[14px] text-muted">Set it to <b className="font-medium text-ink">Confirmed</b> once the proposal is signed off in its Drive folder. That opens the event page and RSVP.</p>
      ) : null}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-10">
          {/* Documents */}
          <section aria-labelledby="docs-h">
            <div className="flex items-center justify-between gap-3">
              <h2 id="docs-h" className="text-xl font-bold">Documents</h2>
              <Button variant="ghost" size="sm" onClick={() => sync()} disabled={syncing}><RefreshCw className={cn(syncing && 'animate-spin')} />{a.drive_folder_url ? 'Fill in missing' : 'Set up Drive folder'}</Button>
            </div>
            {docs === null ? <Skeleton className="mt-3 h-24" /> : docs.length === 0 ? (
              <p className="mt-3 text-muted">{syncing ? 'Making the Drive folder and copying in the forms…' : 'No documents yet. Set up the Drive folder to get the forms this activity needs.'}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
                {docs.map((d) => {
                  const e = d.fileId ? edits[d.fileId] : undefined;
                  const untouched = e && new Date(e.modified).getTime() - new Date(e.created).getTime() < 60000;
                  const Icon = /budget|list|visitors/i.test(d.title) ? SheetIcon : FileText;
                  return (
                    <li key={d.key}>
                      <a href={d.url} target="_blank" rel="noopener" className="group flex items-center gap-3 px-4 py-3 hover:bg-p50">
                        <Icon className="size-5 shrink-0 text-p500" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium group-hover:text-p900">{d.title}</div>
                          <div className="text-[13px] text-muted">
                            {!e ? d.codes.join(', ') : untouched ? 'Not started' : `Edited ${relDays(e.modified.slice(0, 10), today)}${e.by ? ' by ' + e.by : ''}`}
                          </div>
                        </div>
                        <ExternalLink className="size-4 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-2 text-[13px] text-muted">Approvers sign off in the Proposal's approvals table. Comments and edits happen in Drive.</p>
          </section>

          <EventSection activity={a} onChanged={load} />
          <ActivityClaims activity={a} />
        </div>

        <aside className="grid content-start gap-8">
          <section aria-labelledby="dates-h">
            <h2 id="dates-h" className="text-xl font-bold">Key dates</h2>
            {dates.length === 0 ? <p className="mt-2 text-muted">Worked out once the activity has a date.</p> : (
              <ol className="mt-3 grid gap-3">
                {dates.map((k) => {
                  const past = k.date < today, near = !past && daysBetween(today, k.date) <= 7;
                  return (
                    <li key={k.label} className={cn('grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3', past && 'opacity-55')}>
                      <div className={cn('text-[14px] tabular-nums', near ? 'font-bold text-p900' : 'text-muted')}>{fmtDate(k.date)}</div>
                      <div>
                        <div className={cn('leading-snug', near && 'font-medium text-p900')}>{k.label}</div>
                        <div className="text-[13px] text-muted">{relDays(k.date, today)}{k.note ? ' · ' + k.note : ''}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section aria-labelledby="wp-h">
            <h2 id="wp-h" className="text-xl font-bold">In the workplan</h2>
            <dl className="mt-3 grid gap-2.5 text-[15px]">
              <Row k="SAO">{a.sao_type === 'Submission of Proposal Required' ? 'Needs its own proposal' : 'Covered by the workplan'}</Row>
              {a.participants_text ? <Row k="Participants">{a.participants_text}</Row> : null}
              {a.guests_text ? <Row k="Guests">{a.guests_text}</Row> : null}
              <Row k="Committee">{a.committee_applying ? `${a.committee_size ?? '?'} applying for records` : 'Not applying'}</Row>
              <Row k="Money">{[a.sao_funding_amount ? 'SAO ' + money(a.sao_funding_amount) : '', a.budget_club ? 'Club ' + money(a.budget_club) : '', a.budget_school ? 'School ' + money(a.budget_school) : '', a.budget_other || ''].filter(Boolean).join(' · ') || 'None planned'}</Row>
              {a.description ? <Row k="About"><span className="whitespace-pre-line">{a.description}</span></Row> : null}
            </dl>
          </section>
        </aside>
      </div>

      <ActivityForm open={editing} onOpenChange={setEditing} activity={a} years={years} onSaved={() => { setEditing(false); load(); if (a.drive_folder_url) sync(true); }} />
    </div>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3">
      <dt className="text-muted">{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}
