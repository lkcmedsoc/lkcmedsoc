import * as React from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { act, must } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { fmtDate, sgToday } from '@/lib/dates';
import { friendly } from '@/lib/utils';
import { recall, remember } from '@/lib/prefs';
import { toneFor } from '@/lib/tones';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Badge, Empty, Skeleton } from '@/components/ui/misc';
import { Dialog, Sheet } from '@/components/ui/dialog';

// House Cup: each house's share of every reason's points, scaled by the reason's weight; totals add up to 100.
// ExCo add reasons, set weights, enter points and lock a finished year. Raw points load only in the editor.
type House = { id: string; name: string; color: string | null; total: number; rank: number };
type Reason = { id: string; name: string; weight: number; awarded_on: string | null; cells: { house_id: string; share: number; weighted: number }[] };
type Cup = { houses: House[]; reasons: Reason[]; is_final: boolean; weights_total: number };
type Editing = { id: string | null; name: string; weight: string; awarded_on: string; scores: Record<string, string> };

const f1 = (n: number) => Number(n || 0).toFixed(1);
const f2 = (n: number) => Number(n || 0).toFixed(2).replace(/\.?0+$/, '');
const ord = (n: number) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

export default function HouseCupScreen() {
  const s = useSession();
  const [years, setYears] = React.useState<string[]>([]);
  const [ay, setAy] = React.useState('');
  const [cup, setCup] = React.useState<Cup | null>(null);
  const [weights, setWeights] = React.useState<Record<string, string>>({});
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [confirm, setConfirm] = React.useState<null | 'final' | 'delete'>(null);

  const load = React.useCallback(async (want?: string) => {
    try {
      const ys = must(await act.rpc('house_cup_years')) as string[];
      setYears(ys);
      const pick = want && ys.includes(want) ? want : (recall('cup_ay') && ys.includes(recall('cup_ay')!) ? recall('cup_ay')! : ys[0]);
      if (!pick) { setCup({ houses: [], reasons: [], is_final: false, weights_total: 0 }); return; }
      setAy(pick); remember('cup_ay', pick);
      setCup(must(await act.rpc('house_cup', { p_ay: pick })) as Cup);
      setWeights({});
    } catch (e) { toast.error(friendly(e)); setCup({ houses: [], reasons: [], is_final: false, weights_total: 0 }); }
  }, []);
  React.useEffect(() => { if (s.ready) load(); }, [s.ready, load]);

  const i = years.indexOf(ay);
  const go = (step: number) => { const n = years[i + step]; if (n) load(n); };   // newest first: +1 is older
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName || '')) return;
      if (e.key === 'ArrowLeft') go(1); else if (e.key === 'ArrowRight') go(-1);
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });

  async function openReason(id: string | null) {
    const houses = cup?.houses || [];
    if (!id) { setEditing({ id: null, name: '', weight: '', awarded_on: sgToday(), scores: Object.fromEntries(houses.map((h) => [h.id, ''])) }); return; }
    try {
      const r = must(await act.rpc('house_cup_reason_points', { p_reason: id })) as { id: string; name: string; weight: number; awarded_on: string; scores: Record<string, number> };
      setEditing({ id: r.id, name: r.name, weight: String(r.weight), awarded_on: r.awarded_on || '', scores: Object.fromEntries(houses.map((h) => [h.id, r.scores[h.id] === undefined ? '' : String(r.scores[h.id])])) });
    } catch (e) { toast.error(friendly(e)); }
  }
  async function saveReason() {
    if (!editing) return;
    const houses = cup?.houses || [];
    const scores: Record<string, number> = {};
    for (const h of houses) {
      const raw = (editing.scores[h.id] || '').trim(), n = Number(raw);
      if (raw === '' || !isFinite(n)) { toast.error(`Enter a number for ${h.name} (0 if they earned none)`); return; }
      if (n < 0) { toast.error("Points can't be negative"); return; }
      scores[h.id] = n;
    }
    if (!editing.name.trim()) { toast.error('Give the reason a name'); return; }
    const w = Number(editing.weight);
    if (editing.weight === '' || !isFinite(w) || w < 0 || w > 100) { toast.error('The weight must be between 0 and 100'); return; }
    try {
      must(await act.rpc('save_house_cup_reason', { p_id: editing.id, p_ay: ay, p_name: editing.name, p_weight: w, p_on: editing.awarded_on || null, p_scores: scores }));
      toast.success('Saved'); setEditing(null); load(ay);
    } catch (e) { toast.error(friendly(e)); }
  }
  async function deleteReason() {
    try { must(await act.rpc('delete_house_cup_reason', { p_id: editing!.id })); toast.success('Deleted'); setConfirm(null); setEditing(null); load(ay); }
    catch (e) { toast.error(friendly(e)); }
  }
  async function saveWeights() {
    try {
      must(await act.rpc('save_house_cup_weights', { p_ay: ay, p_weights: Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Number(v)])) }));
      toast.success('Weights saved'); load(ay);
    } catch (e) { toast.error(friendly(e)); }
  }
  async function setFinal(on: boolean) {
    try { must(await act.rpc('set_house_cup_final', { p_ay: ay, p_final: on })); toast.success(on ? 'Year marked final' : 'Year reopened'); setConfirm(null); load(ay); }
    catch (e) { toast.error(friendly(e)); }
  }

  if (!cup) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  const houses = cup.houses.slice().sort((a, b) => a.name.localeCompare(b.name));
  const canEdit = s.exco && !cup.is_final;
  const top = Math.min(...cup.houses.map((h) => h.rank), 99);
  const dirty = Object.keys(weights).length > 0;
  const off = cup.reasons.length > 0 && Math.round(Number(cup.weights_total) * 100) !== 10000;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => go(1)} disabled={i >= years.length - 1} aria-label="Earlier year"><ChevronLeft /></Button>
          <div>
            <h1 className="text-[28px] font-bold leading-tight">House Cup</h1>
            <div className="text-muted">{ay || 'No years yet'}</div>
          </div>
          <Button variant="ghost" size="icon" onClick={() => go(-1)} disabled={i <= 0} aria-label="Later year"><ChevronRight /></Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {cup.is_final ? <Badge tone="ok">Final</Badge> : cup.reasons.length ? <Badge tone="warn">Provisional</Badge> : null}
          {s.exco && !cup.is_final ? <Button onClick={() => openReason(null)}><Plus />Add house points</Button> : null}
          {s.exco && dirty ? <><Button onClick={saveWeights}>Save weights</Button><Button variant="outline" onClick={() => setWeights({})}>Undo</Button></> : null}
          {s.exco && cup.reasons.length ? <Button variant="outline" onClick={() => (cup.is_final ? setFinal(false) : setConfirm('final'))}>{cup.is_final ? 'Reopen year' : 'Mark year final'}</Button> : null}
        </div>
      </div>
      {off ? <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[14px] text-warn">Weights add to {f2(cup.weights_total)}%, not 100%. Scores are scaled to fit until they're fixed.</p> : null}

      <div className="mt-6">
        {!houses.length ? <Empty title="No houses yet">Houses are set up in Records.</Empty>
          : !cup.reasons.length ? <Empty title={`No house points for ${ay} yet`}>{s.exco ? 'Add the first reason, such as Sports Day, with each house\'s points.' : 'Check back soon.'}</Empty>
          : (
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white">
              <table className="w-full min-w-[640px] border-collapse text-[15px]">
                <thead className="bg-p50 text-[13px] text-muted">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Reason</th>
                    <th className="px-3 py-2.5 text-right font-medium">Weight</th>
                    {houses.map((h) => <th key={h.id} className="px-3 py-2.5 text-right font-medium"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: toneFor(h.color, h.name).bg }} />{h.name}</span></th>)}
                  </tr>
                </thead>
                <tbody>
                  {cup.reasons.map((r) => {
                    const cells = new Map(r.cells.map((c) => [c.house_id, c]));
                    return (
                      <tr key={r.id} className="border-t border-line">
                        <td className="px-4 py-2.5">
                          {s.exco ? <button className="text-left font-medium hover:text-p900 hover:underline" onClick={() => openReason(r.id)}>{r.name}</button> : <span className="font-medium">{r.name}</span>}
                          <div className="text-[13px] text-muted">{fmtDate(r.awarded_on)}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {canEdit ? <span className="inline-flex items-center gap-1"><Input className="h-8 w-20 text-right" inputMode="decimal" aria-label={'Weight for ' + r.name}
                            value={weights[r.id] ?? String(r.weight)} onChange={(e) => setWeights((w) => { const n = { ...w }; if (e.target.value === '' || Number(e.target.value) === Number(r.weight)) delete n[r.id]; else n[r.id] = e.target.value; return n; })} />%</span>
                            : f2(r.weight) + '%'}
                        </td>
                        {houses.map((h) => { const c = cells.get(h.id) || { share: 0, weighted: 0 }; return (
                          <td key={h.id} className="px-3 py-2.5 text-right tabular-nums"><div>{f1(c.weighted)}</div><div className="text-[13px] text-muted">{Math.round(c.share * 100)}%</div></td>
                        ); })}
                      </tr>
                    );
                  })}
                  <tr className="border-t-2 border-line bg-p50 font-bold">
                    <td className="px-4 py-2.5">Total</td><td className="px-3 py-2.5 text-right">100</td>
                    {houses.map((h) => <td key={h.id} className="px-3 py-2.5 text-right tabular-nums text-p900">{f2(h.total)}</td>)}
                  </tr>
                  <tr className="border-t border-line">
                    <td className="px-4 py-2.5 text-muted">Place</td><td />
                    {houses.map((h) => <td key={h.id} className="px-3 py-2.5 text-right"><span className={h.rank === top ? 'rounded-full bg-p900 px-2 py-0.5 text-[13px] font-bold text-white' : 'text-muted'}>{ord(h.rank)}</span></td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
      </div>
      <p className="mt-3 text-[13px] text-muted">Each cell is the house's share of the points all houses earned for that reason, times the reason's weight. The totals add up to 100.</p>

      <Sheet open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }} title={editing?.id ? 'Edit house points' : 'Add house points'} description="Use any scale (100s or 10,000s): only each house's share counts."
        footer={<>{editing?.id ? <Button variant="danger" className="mr-auto" onClick={() => setConfirm('delete')}>Delete</Button> : null}<Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={saveReason}>{editing?.id ? 'Save changes' : 'Add'}</Button></>}>
        {editing ? (
          <div className="grid gap-5">
            <Field label="Reason"><Input value={editing.name} maxLength={80} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Sports Day" /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Date"><Input type="date" value={editing.awarded_on} onChange={(e) => setEditing({ ...editing, awarded_on: e.target.value })} /></Field>
              <Field label="Weight (%)"><Input inputMode="decimal" value={editing.weight} onChange={(e) => setEditing({ ...editing, weight: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {houses.map((h) => (
                <Field key={h.id} label={h.name}><Input inputMode="decimal" placeholder="points" value={editing.scores[h.id] ?? ''} onChange={(e) => setEditing({ ...editing, scores: { ...editing.scores, [h.id]: e.target.value } })} /></Field>
              ))}
            </div>
          </div>
        ) : null}
      </Sheet>
      <Dialog open={confirm === 'final'} onOpenChange={(o) => !o && setConfirm(null)} title={`Mark ${ay} final?`} description="Points and weights are locked until the year is reopened."
        footer={<><Button variant="outline" onClick={() => setConfirm(null)}>Not yet</Button><Button onClick={() => setFinal(true)}>Mark final</Button></>} />
      <Dialog open={confirm === 'delete'} onOpenChange={(o) => !o && setConfirm(null)} title={`Delete “${editing?.name}”?`} description="Its points for every house are deleted too."
        footer={<><Button variant="outline" onClick={() => setConfirm(null)}>Keep it</Button><Button variant="danger" onClick={deleteReason}>Delete</Button></>} />
    </div>
  );
}
