import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { FileUp, Plus } from 'lucide-react';
import { act, rec, driveCall, must } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { committeeOf, defaultAy, fetchAll, loadYears, type Activity, type Body, type Year } from '@/lib/data';
import { fmtShort } from '@/lib/dates';
import { blank, csv, download, friendly, money, num } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Dialog, Sheet } from '@/components/ui/dialog';
import { Badge, Empty, Skeleton } from '@/components/ui/misc';
import { recall, remember } from '@/lib/prefs';

export const SOURCES = ['MedSoc Fund (LKC Events)', 'LKC CIP', 'NTU subscription fees', 'NTU SAO grant', 'Student Activities Grant (SAG)', 'House Fund', 'Other'];
export const CLAIM_STATUSES = ['Submitted', 'LOA approved', 'Submitted to NTU', 'Reimbursed', 'Returned'] as const;
const TONE: Record<string, 'neutral' | 'ok' | 'warn' | 'bad' | 'plum'> = { Submitted: 'neutral', 'LOA approved': 'plum', 'Submitted to NTU': 'plum', Reimbursed: 'ok', Returned: 'bad' };

export type Claim = {
  id: string; activity_id: string; claimant_email: string; claimant_name: string | null; amount: number; source: string; description: string | null;
  loa_file_id: string | null; receipts_file_id: string | null; status: string; treasurer_note: string | null; created_at: string;
};
const fileUrl = (id: string | null) => (id ? 'https://drive.google.com/open?id=' + id : null);

async function toBase64(f: File): Promise<string> {
  const buf = new Uint8Array(await f.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
async function upload(aid: string, kind: 'LOA' | 'Receipts', f: File): Promise<string> {
  if (f.size > 8 * 1024 * 1024) throw new Error(f.name + ' is over 8 MB. Compress it or split it, then try again.');
  const r = await driveCall<{ id: string }>({ action: 'upload', aid, kind, name: f.name, mime: f.type || 'application/pdf', data: await toBase64(f) });
  return r.id;
}
/** Keeps the Finance sheet the Treasurer pulls in (IMPORTRANGE) in step. Best effort: the ledger in the database is the record. */
function refreshSheet(ay: string) { driveCall({ action: 'claims_sheet', ay }).catch(() => {}); }

/** The claims on one activity, and the form to make one. Shown on the activity page. */
export function ActivityClaims({ activity: a }: { activity: Activity }) {
  const s = useSession();
  const [claims, setClaims] = React.useState<Claim[] | null>(null);
  const [open, setOpen] = React.useState(false);
  const load = React.useCallback(async () => {
    try { setClaims(must(await act.from('claims').select('*').eq('activity_id', a.id).order('created_at', { ascending: false })) as Claim[]); }
    catch { setClaims([]); }
  }, [a.id]);
  React.useEffect(() => { load(); }, [load]);
  const total = (claims || []).filter((c) => c.status !== 'Returned').reduce((t, c) => t + Number(c.amount), 0);

  return (
    <section aria-labelledby="cl-h">
      <div className="flex items-center justify-between gap-3">
        <h2 id="cl-h" className="text-xl font-bold">Claims</h2>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Plus />Make a claim</Button>
      </div>
      {claims === null ? <Skeleton className="mt-3 h-16" /> : claims.length === 0 ? (
        <p className="mt-2 text-muted">No claims yet. Paid for something? Claim it with the Treasurer's letter of approval and your receipts, within a week.</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            {claims.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <span className="w-24 font-medium tabular-nums">{money(c.amount)}</span>
                <span className="min-w-0 flex-1 text-[14px]">{c.claimant_name || c.claimant_email}<span className="text-muted"> · {c.source} · {fmtShort(c.created_at.slice(0, 10))}</span></span>
                <span className="flex items-center gap-3 text-[13px]">
                  {c.loa_file_id ? <a className="text-p900 underline decoration-p300" href={fileUrl(c.loa_file_id)!} target="_blank" rel="noopener">LOA</a> : null}
                  {c.receipts_file_id ? <a className="text-p900 underline decoration-p300" href={fileUrl(c.receipts_file_id)!} target="_blank" rel="noopener">Receipts</a> : null}
                  <Badge tone={TONE[c.status]}>{c.status}</Badge>
                </span>
                {c.treasurer_note ? <p className="basis-full text-[13px] text-muted">Treasurer: {c.treasurer_note}</p> : null}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-muted">{money(total)} claimed so far{s.exco ? '. Change a claim\'s status on the Claims page.' : '.'}</p>
        </>
      )}
      <ClaimForm open={open} onOpenChange={setOpen} activity={a} onSaved={() => { setOpen(false); load(); }} />
    </section>
  );
}

function ClaimForm({ open, onOpenChange, activity: a, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; activity: Activity; onSaved: () => void }) {
  const s = useSession();
  const [v, setV] = React.useState({ amount: '', source: SOURCES[0], description: '', name: '' });
  const [loa, setLoa] = React.useState<File | null>(null);
  const [receipts, setReceipts] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState('');
  React.useEffect(() => { if (open) { setV({ amount: '', source: SOURCES[0], description: '', name: s.me?.name || '' }); setLoa(null); setReceipts(null); } }, [open, s.me]);

  async function save() {
    const amount = num(v.amount);
    if (!amount || amount <= 0) { toast.error('Enter the amount in dollars, e.g. 56.20'); return; }
    if (!loa || !receipts) { toast.error('Attach the letter of approval and your receipts'); return; }
    try {
      setBusy('Uploading the letter of approval…');
      const loaId = await upload(a.id, 'LOA', loa);
      setBusy('Uploading your receipts…');
      const recId = await upload(a.id, 'Receipts', receipts);
      setBusy('Saving…');
      must(await act.from('claims').insert({ activity_id: a.id, amount, source: v.source, description: blank(v.description), claimant_name: blank(v.name), loa_file_id: loaId, receipts_file_id: recId }).select('id'));
      refreshSheet(a.ay);
      toast.success('Claim sent to the Treasurer');
      onSaved();
    } catch (e) { toast.error(friendly(e)); }
    setBusy('');
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Make a claim" description={a.title}
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={!!busy}>{busy || 'Send claim'}</Button></>}>
      <div className="grid gap-5">
        <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-4">
          <Field label="Amount ($)"><Input inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} placeholder="0.00" /></Field>
          <Field label="Paid from"><Select value={v.source} onChange={(x) => setV({ ...v, source: x })} options={SOURCES.map((x) => ({ value: x, label: x }))} /></Field>
        </div>
        <Field label="Your name"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="name" /></Field>
        <Field label="What it was for" hint="As on the letter of approval."><Input value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
        <FilePick label="Letter of approval (signed)" file={loa} onFile={setLoa} />
        <FilePick label="Receipts, in one file" hint="In your own name, in date order (Money bylaw 5.2)." file={receipts} onFile={setReceipts} />
        <p className="text-[13px] text-muted">Both files are saved in this activity's Drive folder, under Claims, so they stay with MedSoc.</p>
      </div>
    </Sheet>
  );
}

function FilePick({ label, hint, file, onFile }: { label: string; hint?: string; file: File | null; onFile: (f: File | null) => void }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-p300 bg-p50 px-3 py-3 hover:border-p500">
        <FileUp className="size-5 shrink-0 text-p500" />
        <span className={file ? 'truncate' : 'text-muted'}>{file ? file.name : 'Choose a PDF or photo'}</span>
        <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0] || null)} />
      </label>
      {hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

// ---------- the Claims page: your claims, or (ExCo) every claim in the year ----------
type Row = Claim & { title: string; committee: string; ay: string };

export default function ClaimsScreen() {
  const s = useSession();
  const [years, setYears] = React.useState<Year[]>([]);
  const [ay, setAy] = React.useState(recall('ay') || '');
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [status, setStatus] = React.useState('');
  const [committee, setCommittee] = React.useState('');
  const [noting, setNoting] = React.useState<{ row: Row; text: string } | null>(null);

  React.useEffect(() => { loadYears().then((ys) => { setYears(ys); if (!ay) setAy(defaultAy(ys) || ''); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const load = React.useCallback(async () => {
    if (!ay) return;
    setRows(null);
    try {
      const acts = await fetchAll<{ id: string; title: string; body_id: string; ay: string }>(() => act.from('activities').select('id,title,body_id,ay').eq('ay', ay) as never);
      const bodies = must(await rec.from('bodies').select('id,name,level,parent_committee,color')) as Body[];
      const byBody = new Map(bodies.map((b) => [b.id, b])), byAct = new Map(acts.map((x) => [x.id, x]));
      // the row rules already limit this to what the person may see
      const all = await fetchAll<Claim>(() => act.from('claims').select('*').order('created_at', { ascending: false }) as never);
      setRows(all.filter((c) => byAct.has(c.activity_id)).map((c) => {
        const x = byAct.get(c.activity_id)!;
        return { ...c, title: x.title, ay: x.ay, committee: committeeOf(byBody.get(x.body_id)) };
      }));
    } catch (e) { toast.error(friendly(e)); setRows([]); }
  }, [ay]);
  React.useEffect(() => { load(); }, [load]);

  async function move(c: Row, next: string, note?: string) {
    try {
      must(await act.from('claims').update({ status: next, ...(note !== undefined ? { treasurer_note: blank(note) } : {}) }).eq('id', c.id).select('id'));
      refreshSheet(c.ay);
      setRows((rs) => rs && rs.map((r) => (r.id === c.id ? { ...r, status: next, treasurer_note: note !== undefined ? blank(note) : r.treasurer_note } : r)));
    } catch (e) { toast.error(friendly(e)); }
  }

  const shown = (rows || []).filter((r) => (!status || r.status === status) && (!committee || r.committee === committee));
  const committees = Array.from(new Set((rows || []).map((r) => r.committee))).sort();
  const totals = SOURCES.map((src) => [src, shown.filter((r) => r.source === src && r.status !== 'Returned').reduce((t, r) => t + Number(r.amount), 0)] as const).filter(([, n]) => n > 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight">Claims</h1>
          <p className="mt-1 text-muted">{s.exco ? 'Every claim in the year. Move each one along as you process it.' : 'Your claims, and your teams\'. Make a claim from the activity\'s page.'}</p>
        </div>
        {rows && rows.length ? (
          <Button variant="outline" onClick={() => download(`claims-${ay.replace('/', '-')}.csv`, csv([
            ['Date', 'Claimant', 'Email', 'Committee', 'Activity', 'Amount', 'Paid from', 'Status', 'LOA', 'Receipts', 'Note'],
            ...shown.map((r) => [r.created_at.slice(0, 10), r.claimant_name, r.claimant_email, r.committee, r.title, r.amount, r.source, r.status, fileUrl(r.loa_file_id), fileUrl(r.receipts_file_id), r.treasurer_note]),
          ]))}>Download CSV</Button>
        ) : null}
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <Select aria-label="Academic year" value={ay} onChange={(x) => { setAy(x); remember('ay', x); }} options={years.map((y) => ({ value: y.ay, label: y.ay }))} />
        <Select aria-label="Committee" value={committee} onChange={setCommittee} placeholder="All committees" options={committees.map((c) => ({ value: c, label: c }))} />
        <Select aria-label="Status" value={status} onChange={setStatus} placeholder="Any status" options={CLAIM_STATUSES.map((x) => ({ value: x, label: x }))} />
      </div>

      {totals.length ? (
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          {totals.map(([src, n]) => <div key={src}><dt className="text-[13px] text-muted">{src}</dt><dd className="text-lg font-bold tabular-nums text-p900">{money(n)}</dd></div>)}
        </dl>
      ) : null}

      <div className="mt-5">
        {rows === null ? <Skeleton className="h-40" /> : shown.length === 0 ? (
          <Empty title="No claims here">Claims are made from an activity's page: open the activity, then <b>Make a claim</b>.</Empty>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            {shown.map((r) => (
              <li key={r.id} className="grid gap-2 px-4 py-3 md:grid-cols-[7rem_minmax(0,1fr)_auto] md:items-center">
                <span className="text-lg font-bold tabular-nums md:text-base">{money(r.amount)}</span>
                <div className="min-w-0">
                  <Link to={'/a/' + r.activity_id} className="font-medium hover:underline">{r.title}</Link>
                  <div className="text-[13px] text-muted">{r.claimant_name || r.claimant_email} · {r.committee} · {r.source} · {fmtShort(r.created_at.slice(0, 10))}
                    {r.loa_file_id ? <> · <a className="text-p900 underline decoration-p300" href={fileUrl(r.loa_file_id)!} target="_blank" rel="noopener">LOA</a></> : null}
                    {r.receipts_file_id ? <> · <a className="text-p900 underline decoration-p300" href={fileUrl(r.receipts_file_id)!} target="_blank" rel="noopener">Receipts</a></> : null}
                  </div>
                  {r.treasurer_note ? <div className="text-[13px] text-muted">Note: {r.treasurer_note}</div> : null}
                </div>
                {s.exco ? (
                  <div className="flex items-center gap-2">
                    <div className="w-44"><Select aria-label={'Status of ' + r.title + ' claim'} value={r.status} onChange={(x) => move(r, x)} options={CLAIM_STATUSES.map((x) => ({ value: x, label: x }))} /></div>
                    <Button variant="ghost" size="sm" onClick={() => setNoting({ row: r, text: r.treasurer_note || '' })}>Note</Button>
                  </div>
                ) : <Badge tone={TONE[r.status]}>{r.status}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {s.exco ? <p className="mt-4 text-[13px] text-muted">The Finance folder's “Claims (from the site)” sheet updates with every change. Pull it into the Master Finance Tracker with IMPORTRANGE.</p> : null}
      <Dialog open={!!noting} onOpenChange={(o) => { if (!o) setNoting(null); }} title="Note to the claimant" description="Shown on the claim, e.g. what to fix before resubmitting."
        footer={<><Button variant="outline" onClick={() => setNoting(null)}>Cancel</Button><Button onClick={() => { if (noting) move(noting.row, noting.row.status, noting.text); setNoting(null); }}>Save note</Button></>}>
        <Textarea value={noting?.text || ''} onChange={(e) => setNoting((n) => n && { ...n, text: e.target.value })} aria-label="Note" />
      </Dialog>
    </div>
  );
}
