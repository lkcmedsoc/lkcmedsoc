import { act, rec, must } from './supabase';
import { addDays, sgToday } from './dates';

export type Year = { ay: string; is_open: boolean };
export type Body = { id: string; name: string; level: string; parent_committee: string | null; color: string | null };

export const ACTIVITY_FIELDS =
  'id,ay,title,kind,status,description,start_date,end_date,start_time,end_time,when_text,venue,body_id,drive_folder_url,drive_folder_id,' +
  'visibility,rsvp_open,sao_type,guests_text,participants_text,expected_pax,committee_applying,committee_size,committee_reason,' +
  'sao_funding_amount,budget_club,budget_school,budget_other,midyear_note,final_note,sao_remarks,workplan_sn,' +
  'injury_risk,significant_injury_risk,has_participant_list,external_guests,has_sponsors,has_prizes,community_engagement,ticketed,' +
  'public_summary,rsvp_capacity,rsvp_deadline,guest_rsvp_open,photos_url,cover_url,sphere_event_id';

export type Activity = {
  id: string; ay: string; title: string; kind: string; status: string; description: string | null;
  start_date: string | null; end_date: string | null; start_time: string | null; end_time: string | null; when_text: string | null;
  venue: string | null; body_id: string; drive_folder_url: string | null; drive_folder_id: string | null;
  visibility: string; rsvp_open: boolean; sao_type: string | null; guests_text: string | null; participants_text: string | null;
  expected_pax: number | null; committee_applying: boolean | null; committee_size: number | null; committee_reason: string | null;
  sao_funding_amount: number | null; budget_club: number | null; budget_school: number | null; budget_other: string | null;
  midyear_note: string | null; final_note: string | null; sao_remarks: string | null; workplan_sn: number | null;
  injury_risk: boolean; significant_injury_risk: boolean; has_participant_list: boolean; external_guests: number;
  has_sponsors: boolean; has_prizes: boolean; community_engagement: boolean; ticketed: boolean;
  public_summary: string | null; rsvp_capacity: number | null; rsvp_deadline: string | null; guest_rsvp_open: boolean;
  photos_url: string | null; cover_url: string | null; sphere_event_id: string | null;
};

/** The database keeps the old status names; the site shows four plain ones. */
export const STATUS: Record<string, { label: string; tone: 'neutral' | 'ok' | 'warn' | 'bad' | 'plum' }> = {
  Draft: { label: 'Planned', tone: 'neutral' },
  Submitted: { label: 'Planned', tone: 'neutral' },
  'Changes requested': { label: 'Planned', tone: 'neutral' },
  Rejected: { label: 'Planned', tone: 'neutral' },
  Approved: { label: 'Confirmed', tone: 'plum' },
  Completed: { label: 'Done', tone: 'ok' },
  Cancelled: { label: 'Cancelled', tone: 'bad' },
};
export const statusLabel = (s: string) => STATUS[s]?.label ?? s;

export async function loadYears(): Promise<Year[]> {
  return must(await rec.from('academic_years').select('ay,is_open').order('ay', { ascending: false })) as Year[];
}
export const defaultAy = (ys: Year[]) => (ys.find((y) => y.is_open) || ys[0])?.ay;

export async function loadBodies(): Promise<Body[]> {
  return must(await rec.from('bodies').select('id,name,level,parent_committee,color').order('name')) as Body[];
}
export async function myBodies(): Promise<Body[]> {
  const r = await act.rpc('my_event_bodies');
  return (r.data || []) as Body[];
}

/** The committee an activity sits under: a student group's parent, or the body itself. */
export function committeeOf(b: Body | undefined): string {
  if (!b) return '';
  return b.parent_committee && b.parent_committee !== 'N/A' ? b.parent_committee : b.name;
}

export async function fetchAll<T>(make: () => { range: (a: number, b: number) => PromiseLike<{ data: T[] | null; error: unknown }> }): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await make().range(from, from + 999);
    if (r.error) throw r.error;
    out.push(...(r.data || []));
    if (!r.data || r.data.length < 1000) break;
  }
  return out;
}

// ---------- key dates, worked out from the Activities bylaw ----------
export type KeyDate = { label: string; date: string; note?: string };

function addMonths(d: string, months: number): string {
  // whole months back/forward, then the half month as 15 days
  const whole = Math.trunc(months), half = months - whole;
  const [y, m, day] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + whole, day));
  const s = t.toISOString().slice(0, 10);
  return half ? addDays(s, Math.round(half * 30)) : s;
}
function addWorkingDays(d: string, n: number): string {
  let s = d, left = n;
  while (left > 0) {
    s = addDays(s, 1);
    const dow = new Date(s + 'T00:00:00Z').getUTCDay();
    if (dow !== 0 && dow !== 6) left--;
  }
  return s;
}

/**
 * Activities bylaw 3.4–3.5 (proposal deadlines), 10.1 (closing) and Money bylaw 5.1 (claims).
 * Proposal required by SAO: 3 months ahead; any other workplan activity: 1.5 months; the person in charge sends it to the committee head 2 weeks before that.
 */
export function keyDates(a: Pick<Activity, 'start_date' | 'end_date' | 'sao_type' | 'status'>): KeyDate[] {
  if (!a.start_date) return [];
  const proposalRequired = a.sao_type === 'Submission of Proposal Required';
  const outside = addMonths(a.start_date, proposalRequired ? -3 : -1.5);
  const end = a.end_date || a.start_date;
  return [
    { label: 'Proposal to your committee head', date: addDays(outside, -14), note: '2 weeks before it goes out (Activities 3.5)' },
    { label: 'Proposal sent to the SAO and School', date: outside, note: proposalRequired ? '3 months ahead: SAO needs a full proposal (Activities 3.4)' : '1.5 months ahead (Activities 3.4)' },
    { label: 'The activity', date: a.start_date },
    { label: 'Summary and photos to your officer', date: addWorkingDays(end, 3), note: '3 working days after (Activities 10.1)' },
    { label: 'Receipts to the Treasurer', date: addDays(end, 7), note: '1 week after (Money 5.1)' },
    { label: 'Closing report, accounts and claims', date: addDays(end, 14), note: '2 weeks after (Activities 10.1)' },
  ];
}
export function nextKeyDate(a: Parameters<typeof keyDates>[0], today = sgToday()): KeyDate | null {
  if (a.status === 'Cancelled' || a.status === 'Completed') return null;
  return keyDates(a).find((k) => k.date >= today) ?? null;
}
