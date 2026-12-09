// Dates are 'YYYY-MM-DD' strings and times 'HH:MM[:SS]', all in Singapore time (ported from activities-site/lib.js).
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => (n < 10 ? '0' : '') + n;

function ymd(s?: string | null): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? [+m[1], +m[2], +m[3]] : null;
}
export function addDays(s: string, n: number): string {
  const p = ymd(s);
  if (!p) return '';
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}
export function fmtDate(s?: string | null, withYear = false): string {
  const p = ymd(s);
  if (!p) return '';
  const dow = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
  return DAYS[dow] + ' ' + p[2] + ' ' + MONTHS[p[1] - 1] + (withYear ? ' ' + p[0] : '');
}
export function fmtShort(s?: string | null): string {
  const p = ymd(s);
  return p ? p[2] + ' ' + MONTHS[p[1] - 1] : '';
}
export function fmtTime(t?: string | null): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
  if (!m) return '';
  let h = +m[1];
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return h + (m[2] === '00' ? '' : ':' + m[2]) + ' ' + ap;
}
export type When = { start_date?: string | null; end_date?: string | null; start_time?: string | null; end_time?: string | null; when_text?: string | null };
/** "Thu 12 Nov, 2 to 4:30 pm"; falls back to the workplan's projected text ("Jan–Mar 2027"). */
export function whenText(ev: When): string {
  if (!ev.start_date) return ev.when_text || 'Date to be confirmed';
  const multi = ev.end_date && ev.end_date !== ev.start_date;
  let out = fmtDate(ev.start_date) + (multi ? ' to ' + fmtDate(ev.end_date) : '');
  if (ev.start_time) {
    out += ', ' + fmtTime(ev.start_time);
    if (ev.end_time) out += ' to ' + fmtTime(ev.end_time);
  }
  return out;
}
export function sgToday(now?: Date): string {
  const d = new Date((now ? now.getTime() : Date.now()) + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}
export function daysBetween(a: string, b: string): number {
  const x = ymd(a), y = ymd(b);
  if (!x || !y) return 0;
  return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 86400000);
}
/** "in 3 days", "today", "5 days ago" */
export function relDays(d: string, today = sgToday()): string {
  const n = daysBetween(today, d);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? 'in ' + n + ' days' : -n + ' days ago';
}
export function toSgLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
}
export const fromSgLocalInput = (s: string) => (s ? s + ':00+08:00' : '');

// ---------- calendar ----------
type CalEvent = When & { id: string; title: string; venue?: string | null; summary?: string | null; body?: string | null };
const icsEscape = (t: unknown) => String(t || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
function fold(line: string) {
  const out: string[] = [];
  let s = line;
  while (s.length > 70) { out.push(s.slice(0, 70)); s = ' ' + s.slice(70); }
  out.push(s);
  return out.join('\r\n');
}
const compact = (date: string, time: string) => date.replace(/-/g, '') + 'T' + String(time).replace(/:/g, '').slice(0, 4).padEnd(4, '0') + '00';
function plusHour(date: string, time: string): [string, string] {
  const m = /^(\d{1,2}):(\d{2})/.exec(time)!;
  const h = +m[1] + 1;
  return h >= 24 ? [addDays(date, 1), pad(h - 24) + ':' + m[2]] : [date, pad(h) + ':' + m[2]];
}
function span(ev: CalEvent) {
  const endDate = ev.end_date || ev.start_date!;
  if (!ev.start_time) return { allDay: true as const, start: ev.start_date!, end: addDays(endDate, 1) };
  const end: [string, string] = ev.end_time ? [endDate, ev.end_time] : plusHour(endDate, ev.start_time);
  return { allDay: false as const, start: [ev.start_date!, ev.start_time] as [string, string], end };
}
export function eventICS(ev: CalEvent, url: string, now = new Date()): string {
  if (!ev.start_date) return '';
  const sp = span(ev), stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LKCMedSoc//Activities//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Singapore', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800', 'TZNAME:SGT', 'END:STANDARD', 'END:VTIMEZONE', 'BEGIN:VEVENT', 'UID:' + ev.id + '@lkcmedsoc', 'DTSTAMP:' + stamp];
  if (sp.allDay) lines.push('DTSTART;VALUE=DATE:' + sp.start.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + sp.end.replace(/-/g, ''));
  else lines.push('DTSTART;TZID=Asia/Singapore:' + compact(sp.start[0], sp.start[1]), 'DTEND;TZID=Asia/Singapore:' + compact(sp.end[0], sp.end[1]));
  lines.push('SUMMARY:' + icsEscape(ev.title));
  if (ev.venue) lines.push('LOCATION:' + icsEscape(ev.venue));
  const desc = [ev.summary, ev.body ? 'Organised by ' + ev.body : '', url].filter(Boolean).join('\n\n');
  if (desc) lines.push('DESCRIPTION:' + icsEscape(desc));
  if (url) lines.push('URL:' + url);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
export function googleCalUrl(ev: CalEvent, url: string): string {
  if (!ev.start_date) return '';
  const sp = span(ev);
  const dates = sp.allDay ? sp.start.replace(/-/g, '') + '/' + sp.end.replace(/-/g, '') : compact(sp.start[0], sp.start[1]) + '/' + compact(sp.end[0], sp.end[1]);
  const details = [ev.summary, url].filter(Boolean).join('\n\n');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(ev.title) +
    '&dates=' + dates + '&ctz=Asia%2FSingapore&location=' + encodeURIComponent(ev.venue || '') + '&details=' + encodeURIComponent(details);
}
