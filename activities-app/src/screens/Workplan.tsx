import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { act, must } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { ACTIVITY_FIELDS, committeeOf, defaultAy, fetchAll, loadBodies, loadYears, type Activity, type Body, type Year } from '@/lib/data';
import { fmtDate, sgToday, whenText } from '@/lib/dates';
import { blank, download, friendly, money } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/dialog';
import { Badge, Empty, Skeleton } from '@/components/ui/misc';
import { recall, remember } from '@/lib/prefs';

type Row = Activity & { committee: string };

/** The report columns SAO asks for (Q, R): worked out from the status and the date, at each checkpoint. */
function reportStatus(a: Activity, checkpoint: string): string {
  if (a.status === 'Cancelled') return 'Cancelled';
  const today = sgToday();
  const last = a.end_date || a.start_date;
  if (!a.start_date || !last) return checkpoint < today ? 'No date recorded' : 'Planned';
  if (a.start_date > checkpoint) return 'Planned for later';
  if (a.start_date > today) return 'Planned';
  if (a.status === 'Completed') return 'Held';
  return last < today ? 'Held (closing report pending)' : 'Under way';
}
function checkpoints(ay: string) {
  const y = 2000 + Number(ay.slice(2, 4));
  return { mid: `${y + 1}-02-15`, end: `${y + 1}-08-15` };
}

export default function WorkplanScreen() {
  const s = useSession();
  const [years, setYears] = React.useState<Year[]>([]);
  const [ay, setAy] = React.useState(recall('ay') || '');
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [editing, setEditing] = React.useState<Row | null>(null);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => { loadYears().then((ys) => { setYears(ys); if (!ay) setAy(defaultAy(ys) || ''); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const load = React.useCallback(async () => {
    if (!ay) return;
    setRows(null);
    try {
      const [acts, bodies] = await Promise.all([fetchAll<Activity>(() => act.from('activities').select(ACTIVITY_FIELDS).eq('ay', ay) as never), loadBodies()]);
      const byId = new Map<string, Body>(bodies.map((b) => [b.id, b]));
      setRows(acts.map((a) => ({ ...a, committee: committeeOf(byId.get(a.body_id)) }))
        .sort((x, y) => x.committee.localeCompare(y.committee) || (x.workplan_sn ?? 9999) - (y.workplan_sn ?? 9999) || (x.start_date || '9').localeCompare(y.start_date || '9')));
    } catch (e) { toast.error(friendly(e)); setRows([]); }
  }, [ay]);
  React.useEffect(() => { load(); }, [load]);

  const groups = React.useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows || []) { if (!m.has(r.committee)) m.set(r.committee, []); m.get(r.committee)!.push(r); }
    return Array.from(m.entries());
  }, [rows]);
  const cp = ay ? checkpoints(ay) : null;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight">Workplan</h1>
          <p className="mt-1 max-w-2xl text-muted">The year's activities as SAO's Annual Workplan. Mid-year and end-of-year columns fill themselves from each activity's status; add reasons where something didn't happen.</p>
        </div>
        <div className="flex gap-2">
          <div className="w-36"><Select aria-label="Academic year" value={ay} onChange={(x) => { setAy(x); remember('ay', x); }} options={years.map((y) => ({ value: y.ay, label: y.ay }))} /></div>
          <Button onClick={() => setExporting(true)} disabled={!rows?.length}><Download />SAO workplan</Button>
        </div>
      </div>
      {cp ? <p className="mt-3 text-[14px] text-muted">Mid-year report due 15 Feb {cp.mid.slice(0, 4)} · end-of-year report due 15 Aug {cp.end.slice(0, 4)}</p> : null}

      <div className="mt-6 grid gap-8">
        {rows === null ? <Skeleton className="h-64" /> : rows.length === 0 ? <Empty title={`No activities in ${ay}`}>Activities added on the Activities page appear here as workplan rows.</Empty> : groups.map(([committee, list]) => (
          <section key={committee}>
            <h2 className="text-lg font-bold">{committee} <span className="font-normal text-muted">· {list.length}</span></h2>
            <div className="mt-2 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white">
              <table className="w-full min-w-[880px] table-fixed border-collapse text-[14px]">
                <colgroup><col /><col className="w-[10rem]" /><col className="w-[6.5rem]" /><col className="w-[7.5rem]" /><col className="w-[11rem]" /><col className="w-[11rem]" /><col className="w-[5rem]" /></colgroup>
                <thead className="bg-p50 text-left text-[12.5px] text-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Activity</th><th className="px-3 py-2 font-medium">When</th><th className="px-3 py-2 font-medium">SAO</th>
                    <th className="px-3 py-2 text-right font-medium">Budget</th><th className="px-3 py-2 font-medium">Mid-year</th><th className="px-3 py-2 font-medium">End of year</th><th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => {
                    const budget = Number(a.sao_funding_amount || 0) + Number(a.budget_club || 0) + Number(a.budget_school || 0);
                    return (
                      <tr key={a.id} className="border-t border-line align-top">
                        <td className="px-3 py-2.5"><Link to={'/a/' + a.id} className="font-medium hover:underline">{a.title}</Link>{a.participants_text ? <div className="text-[12.5px] text-muted">{a.participants_text}</div> : null}</td>
                        <td className="px-3 py-2.5 text-muted">{whenText(a)}</td>
                        <td className="px-3 py-2.5">{a.sao_type === 'Submission of Proposal Required' ? <Badge tone="warn">Proposal</Badge> : <span className="text-muted">Workplan</span>}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{budget ? money(budget) : ''}{a.budget_other ? <div className="text-[12.5px] text-muted">{a.budget_other}</div> : null}</td>
                        <td className="px-3 py-2.5">{cp ? reportStatus(a, cp.mid) : ''}{a.midyear_note ? <div className="text-[12.5px] text-muted">{a.midyear_note}</div> : null}</td>
                        <td className="px-3 py-2.5">{cp ? reportStatus(a, cp.end) : ''}{a.final_note ? <div className="text-[12.5px] text-muted">{a.final_note}</div> : null}{a.sao_remarks ? <div className="text-[12.5px] text-warn">SAO: {a.sao_remarks}</div> : null}</td>
                        <td className="px-3 py-2.5 text-right">{s.exco ? <Button variant="ghost" size="sm" onClick={() => setEditing(a)}>Notes</Button> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>

      <NotesSheet row={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <ExportSheet open={exporting} onOpenChange={setExporting} ay={ay} rows={rows || []} />
    </div>
  );
}

function NotesSheet({ row, onClose, onSaved }: { row: Row | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = React.useState({ mid: '', end: '', sao: '' });
  React.useEffect(() => { if (row) setV({ mid: row.midyear_note || '', end: row.final_note || '', sao: row.sao_remarks || '' }); }, [row]);
  async function save() {
    try {
      must(await act.from('activities').update({ midyear_note: blank(v.mid), final_note: blank(v.end), sao_remarks: blank(v.sao) }).eq('id', row!.id).select('id'));
      toast.success('Saved'); onSaved();
    } catch (e) { toast.error(friendly(e)); }
  }
  return (
    <Sheet open={!!row} onOpenChange={(o) => { if (!o) onClose(); }} title="Workplan notes" description={row?.title}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save}>Save</Button></>}>
      <div className="grid gap-5">
        <Field label="Mid-year: reasons, if it didn't happen" hint="Goes in the 15 February column."><Textarea value={v.mid} onChange={(e) => setV({ ...v, mid: e.target.value })} /></Field>
        <Field label="End of year: reasons, if it didn't happen" hint="Goes in the 15 August column."><Textarea value={v.end} onChange={(e) => setV({ ...v, end: e.target.value })} /></Field>
        <Field label="SAO's remarks"><Textarea value={v.sao} onChange={(e) => setV({ ...v, sao: e.target.value })} /></Field>
      </div>
    </Sheet>
  );
}

function ExportSheet({ open, onOpenChange, ay, rows }: { open: boolean; onOpenChange: (o: boolean) => void; ay: string; rows: Row[] }) {
  const y = 2000 + Number(ay.slice(2, 4) || 0);
  const [v, setV] = React.useState({ submitted: '', supported: '', endorsed: '', from: '', to: '' });
  React.useEffect(() => {
    if (!open) return;
    setV({ submitted: recall('wp_submitted') || '', supported: recall('wp_supported') || '', endorsed: recall('wp_endorsed') || '',
      from: recall('wp_from_' + ay) || `5 Sept ${y}`, to: recall('wp_to_' + ay) || `5 Sept ${y + 1}` });
  }, [open, ay, y]);
  const [busy, setBusy] = React.useState(false);

  async function build() {
    setBusy(true);
    try {
      remember('wp_submitted', v.submitted); remember('wp_supported', v.supported); remember('wp_endorsed', v.endorsed);
      remember('wp_from_' + ay, v.from); remember('wp_to_' + ay, v.to);
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await (await fetch('/sao-workplan-template.xlsx')).arrayBuffer());
      const ws = wb.worksheets[0];
      const today = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Singapore' });
      const fill: Record<string, string> = { AY: ay, TERM_FROM: v.from, TERM_TO: v.to, SUBMITTED_BY: v.submitted, SUPPORTED_BY: v.supported, ENDORSED_BY: v.endorsed, DATE: today };
      for (let r = 1; r <= 7; r++) {
        const c = ws.getCell(r, 1);
        if (typeof c.value === 'string') c.value = c.value.replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k] ?? '');
      }
      const cp = checkpoints(ay), first = 17, styleRow = ws.getRow(first);
      rows.forEach((a, i) => {
        const row = ws.getRow(first + i);
        if (first + i > 170) row.eachCell({ includeEmpty: true }, (c, n) => { c.style = styleRow.getCell(n).style; });
        const day = (d: string) => fmtDate(d, true).replace(/^\w{3} /, '');   // "10 Feb 2027"
        const date = a.start_date ? (a.end_date && a.end_date !== a.start_date ? `${day(a.start_date)} to ${day(a.end_date)}` : day(a.start_date)) : a.when_text || '';
        const vals: (string | number | null)[] = [
          a.committee, i + 1, a.sao_type || 'Approval at Workplan Level', a.title, a.description, a.guests_text || 'NA', a.participants_text || (a.expected_pax ?? ''),
          date, a.venue || 'TBC', a.committee_applying ? 'Yes' : 'No', a.committee_applying ? a.committee_size : 'NA', a.committee_applying ? a.committee_reason : 'NA',
          Number(a.sao_funding_amount || 0), Number(a.budget_club || 0), Number(a.budget_school || 0), a.budget_other || 0,
          reportStatus(a, cp.mid), reportStatus(a, cp.end), a.sao_remarks, a.midyear_note, a.final_note,
        ];
        vals.forEach((val, j) => { row.getCell(j + 1).value = val === null || val === undefined ? null : val; });
        row.commit();
      });
      const out = await wb.xlsx.writeBuffer();
      download(`${ay.replace('/', '_')} SMS SAO Workplan.xlsx`, out, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      onOpenChange(false);
    } catch (e) { toast.error(friendly(e)); }
    setBusy(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Download the SAO workplan" description={`${rows.length} activities in ${ay}, in SAO's template.`}
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={build} disabled={busy}>{busy ? 'Building…' : 'Download .xlsx'}</Button></>}>
      <div className="grid gap-5">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Term starts"><Input value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} /></Field>
          <Field label="Term ends"><Input value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} /></Field>
        </div>
        <Field label="Submitted by" hint="Name and role, e.g. the Honorary General Secretary."><Input value={v.submitted} onChange={(e) => setV({ ...v, submitted: e.target.value })} /></Field>
        <Field label="Supported by" hint="Usually the President."><Input value={v.supported} onChange={(e) => setV({ ...v, supported: e.target.value })} /></Field>
        <Field label="Endorsed by" hint="The staff advisor."><Input value={v.endorsed} onChange={(e) => setV({ ...v, endorsed: e.target.value })} /></Field>
        <p className="text-[13px] text-muted">These are remembered on this computer only.</p>
      </div>
    </Sheet>
  );
}
