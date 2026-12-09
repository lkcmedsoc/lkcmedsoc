import * as React from 'react';
import { toast } from 'sonner';
import { act, must } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { ACTIVITY_FIELDS, defaultAy, loadBodies, myBodies, type Activity, type Body, type Year } from '@/lib/data';
import { blank, friendly, num, withAccessHint } from '@/lib/utils';
import { Sheet } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';

const KINDS = ['Event', 'Programme', 'Project', 'Merchandise', 'Publication'];

type Values = {
  body_id: string; ay: string; title: string; kind: string; description: string; start_date: string; end_date: string; when_text: string;
  venue: string; participants_text: string; guests_text: string; sao_type: string;
  committee_applying: boolean; committee_size: string; committee_reason: string;
  sao_funding_amount: string; budget_club: string; budget_school: string; budget_other: string;
  injury_risk: boolean; significant_injury_risk: boolean; external_guests: string; has_sponsors: boolean; has_prizes: boolean;
};

function fromActivity(a?: Partial<Activity>, ay = ''): Values {
  const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  return {
    body_id: s(a?.body_id), ay: a?.ay || ay, title: s(a?.title), kind: a?.kind || 'Event', description: s(a?.description),
    start_date: s(a?.start_date), end_date: s(a?.end_date), when_text: s(a?.when_text), venue: s(a?.venue),
    participants_text: s(a?.participants_text), guests_text: s(a?.guests_text), sao_type: a?.sao_type || 'Approval at Workplan Level',
    committee_applying: !!a?.committee_applying, committee_size: s(a?.committee_size), committee_reason: s(a?.committee_reason),
    sao_funding_amount: a?.sao_funding_amount ? s(a.sao_funding_amount) : '', budget_club: s(a?.budget_club), budget_school: s(a?.budget_school), budget_other: s(a?.budget_other),
    injury_risk: !!a?.injury_risk, significant_injury_risk: !!a?.significant_injury_risk, external_guests: a?.external_guests ? s(a.external_guests) : '',
    has_sponsors: !!a?.has_sponsors, has_prizes: !!a?.has_prizes,
  };
}

/** New activity, or editing one: the SAO workplan's fields, plus the few answers that pick which forms go in its Drive folder. */
export function ActivityForm({ open, onOpenChange, activity, years, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; activity?: Activity; years: Year[]; onSaved: (id: string) => void;
}) {
  const s = useSession();
  const [v, setV] = React.useState<Values>(() => fromActivity(activity, defaultAy(years)));
  const [bodies, setBodies] = React.useState<Body[]>([]);
  const [busy, setBusy] = React.useState(false);
  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((x) => ({ ...x, [k]: val }));

  React.useEffect(() => {
    if (!open) return;
    setV(fromActivity(activity, defaultAy(years)));
    (s.exco ? loadBodies() : myBodies()).then((bs) => {
      setBodies(bs.filter((b) => (b as Body & { status?: string }).status !== 'Inactive'));
      if (!activity && bs.length === 1) set('body_id', bs[0].id);
    }).catch(() => setBodies([]));
  }, [open, activity, years, s.exco]);

  const openYears = years.filter((y) => y.is_open || s.exco);
  const bodyOptions = bodies.map((b) => ({ value: b.id, label: b.name }));
  if (activity && !bodyOptions.some((o) => o.value === activity.body_id)) bodyOptions.unshift({ value: activity.body_id, label: 'Current body' });

  async function save() {
    if (!v.title.trim()) { toast.error('Give the activity a name'); return; }
    if (!v.body_id) { toast.error('Pick who runs it'); return; }
    if (v.start_date && v.end_date && v.end_date < v.start_date) { toast.error('The end date is before the start date'); return; }
    const row = {
      body_id: v.body_id, ay: v.ay, title: v.title.trim(), kind: v.kind, description: blank(v.description),
      start_date: blank(v.start_date), end_date: blank(v.end_date), when_text: blank(v.when_text), venue: blank(v.venue),
      participants_text: blank(v.participants_text), guests_text: blank(v.guests_text), has_guest_of_honour: !!blank(v.guests_text),
      sao_type: v.sao_type, committee_applying: v.committee_applying, committee_size: v.committee_applying ? num(v.committee_size) : null,
      committee_reason: v.committee_applying ? blank(v.committee_reason) : null,
      sao_funding_amount: num(v.sao_funding_amount) || 0, budget_club: num(v.budget_club), budget_school: num(v.budget_school), budget_other: blank(v.budget_other),
      injury_risk: v.injury_risk || v.significant_injury_risk, significant_injury_risk: v.significant_injury_risk,
      external_guests: Math.max(0, Math.round(num(v.external_guests) || 0)), has_sponsors: v.has_sponsors, has_prizes: v.has_prizes,
      in_annual_workplan: true,
    };
    setBusy(true);
    try {
      if (activity) {
        const r = must(await act.from('activities').update(row).eq('id', activity.id).select('id')) as { id: string }[];
        if (!r.length) throw new Error(withAccessHint("You don't have permission to change this activity."));
        toast.success('Saved');
        onSaved(activity.id);
      } else {
        const r = must(await act.from('activities').insert(row).select(ACTIVITY_FIELDS).single()) as unknown as Activity;
        toast.success('Added to the workplan');
        onSaved(r.id);
      }
    } catch (e) { toast.error(friendly(e)); }
    setBusy(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={activity ? 'Edit activity' : 'New activity'}
      description="One row of the SAO workplan. Everything else lives in the activity's Drive folder."
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : activity ? 'Save' : 'Add activity'}</Button></>}>
      <div className="grid gap-6">
        <section className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <Field label="Run by"><Select value={v.body_id} onChange={(x) => set('body_id', x)} options={bodyOptions} placeholder="Pick a committee or group" /></Field>
            <Field label="Year"><Select value={v.ay} onChange={(x) => set('ay', x)} options={openYears.map((y) => ({ value: y.ay, label: y.ay }))} /></Field>
          </div>
          <Field label="Name"><Input value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Camp Simba Reunion Camp" /></Field>
          <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <Field label="Kind"><Select value={v.kind} onChange={(x) => set('kind', x)} options={KINDS.map((k) => ({ value: k, label: k }))} /></Field>
            <Field label="Venue"><Input value={v.venue} onChange={(e) => set('venue', e.target.value)} placeholder="e.g. CSB Learning Studio" /></Field>
          </div>
          <Field label="What it is, and its objectives" hint="This goes into the workplan for SAO.">
            <Textarea value={v.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
        </section>

        <section className="grid gap-4">
          <h3 className="text-[15px] font-bold">When</h3>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Starts"><Input type="date" value={v.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
            <Field label="Ends (if more than a day)"><Input type="date" value={v.end_date} onChange={(e) => set('end_date', e.target.value)} /></Field>
          </div>
          <Field label="Not fixed yet?" hint="Shown until there's a date, e.g. “Jan–Mar 2027” or “Mid March”.">
            <Input value={v.when_text} onChange={(e) => set('when_text', e.target.value)} />
          </Field>
        </section>

        <section className="grid gap-4">
          <h3 className="text-[15px] font-bold">People</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Expected participants"><Input value={v.participants_text} onChange={(e) => set('participants_text', e.target.value)} placeholder="e.g. 50 kids, 50 facilitators" /></Field>
            <Field label="Speakers or guest of honour"><Input value={v.guests_text} onChange={(e) => set('guests_text', e.target.value)} placeholder="Leave empty if none" /></Field>
          </div>
          <Checkbox checked={v.committee_applying} onCheckedChange={(x) => set('committee_applying', x)} label="The event committee is applying for co-curricular records" />
          {v.committee_applying ? (
            <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <Field label="How many"><Input inputMode="numeric" value={v.committee_size} onChange={(e) => set('committee_size', e.target.value)} /></Field>
              <Field label="What they do"><Input value={v.committee_reason} onChange={(e) => set('committee_reason', e.target.value)} placeholder="e.g. plan programmes, buy logistics" /></Field>
            </div>
          ) : null}
        </section>

        <section className="grid gap-4">
          <h3 className="text-[15px] font-bold">Money (projected)</h3>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="SAO grant ($)"><Input inputMode="decimal" value={v.sao_funding_amount} onChange={(e) => set('sao_funding_amount', e.target.value)} /></Field>
            <Field label="Club fund ($)"><Input inputMode="decimal" value={v.budget_club} onChange={(e) => set('budget_club', e.target.value)} /></Field>
            <Field label="School funding ($)"><Input inputMode="decimal" value={v.budget_school} onChange={(e) => set('budget_school', e.target.value)} /></Field>
          </div>
          <Field label="Other funding" hint="Sponsors and donations, e.g. “Duke-NUS: $1000”."><Input value={v.budget_other} onChange={(e) => set('budget_other', e.target.value)} /></Field>
        </section>

        <section className="grid gap-4">
          <h3 className="text-[15px] font-bold">Which forms it needs</h3>
          <Field label="SAO approval">
            <Select value={v.sao_type} onChange={(x) => set('sao_type', x)} options={[
              { value: 'Approval at Workplan Level', label: 'Covered by the workplan' },
              { value: 'Submission of Proposal Required', label: 'Needs its own proposal to SAO' },
            ]} />
          </Field>
          <div className="grid gap-3">
            <Checkbox checked={v.injury_risk} onCheckedChange={(x) => set('injury_risk', x)} label="Someone could get hurt" hint="Adds a risk assessment." />
            <Checkbox checked={v.significant_injury_risk} onCheckedChange={(x) => set('significant_injury_risk', x)} label="Significant risk of injury, or overseas" hint="Adds an indemnity form." />
            <Checkbox checked={v.has_sponsors} onCheckedChange={(x) => set('has_sponsors', x)} label="Has sponsors" />
            <Checkbox checked={v.has_prizes} onCheckedChange={(x) => set('has_prizes', x)} label="Gives out prizes" hint="Adds the prize acknowledgement." />
          </div>
          <Field label="Outside visitors expected" hint="More than 5 at CSB adds the external visitors list."><Input inputMode="numeric" className="max-w-32" value={v.external_guests} onChange={(e) => set('external_guests', e.target.value)} /></Field>
        </section>
      </div>
    </Sheet>
  );
}
