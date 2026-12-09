import * as React from 'react';
import { toast } from 'sonner';
import { Camera, CameraOff, Download, Undo2 } from 'lucide-react';
import { act, must } from '@/lib/supabase';
import type { Activity } from '@/lib/data';
import { blank, csv, download, friendly } from '@/lib/utils';
import { Sheet, Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/misc';

type Person = { name: string; kind: string; rsvp_status: string | null; outcome: string; checked_in_at: string | null; checkin_id: string | null };
const FILTERS = ['All', 'Attended', 'Walk-in', 'No-show', 'Waitlisted', 'Cancelled'];

declare global { interface Window { jsQR?: (d: Uint8ClampedArray, w: number, h: number) => { data: string } | null; BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } } }

/** Reads QR codes from the camera: the browser's own detector where there is one, otherwise jsQR. Returns a stop function. */
async function startScanner(video: HTMLVideoElement, onCode: (t: string) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  video.srcObject = stream;
  await video.play();
  const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
  if (!detector && !window.jsQR) {
    await new Promise<void>((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
      s.onload = () => res(); s.onerror = () => rej(new Error('Could not load the scanner. Type the ticket code instead.'));
      document.head.appendChild(s);
    });
  }
  let stopped = false, last = '', lastAt = 0;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!;
  (async () => {
    while (!stopped) {
      try {
        let text = '';
        if (detector) { const r = await detector.detect(video); if (r.length) text = r[0].rawValue; }
        else if (video.videoWidth && window.jsQR) {
          canvas.width = video.videoWidth; canvas.height = video.videoHeight; ctx.drawImage(video, 0, 0);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          text = window.jsQR(img.data, img.width, img.height)?.data || '';
        }
        if (text && (text !== last || Date.now() - lastAt > 4000)) { last = text; lastAt = Date.now(); onCode(text); }
      } catch { /* keep scanning */ }
      await new Promise((r) => setTimeout(r, 250));
    }
  })();
  return () => { stopped = true; stream.getTracks().forEach((t) => t.stop()); };
}

export function Attendance({ open, onOpenChange, activity: a }: { open: boolean; onOpenChange: (o: boolean) => void; activity: Activity }) {
  const [people, setPeople] = React.useState<Person[]>([]);
  const [filter, setFilter] = React.useState('All');
  const [ticket, setTicket] = React.useState('');
  const [walk, setWalk] = React.useState({ name: '', email: '', kind: 'Student' });
  const [scanning, setScanning] = React.useState(false);
  const [erase, setErase] = React.useState(false);
  const video = React.useRef<HTMLVideoElement>(null);
  const stop = React.useRef<null | (() => void)>(null);

  const refresh = React.useCallback(async () => {
    try { setPeople(must(await act.from('attendance_flat').select('*').eq('activity_id', a.id).order('name')) as Person[]); }
    catch (e) { toast.error(friendly(e)); }
  }, [a.id]);
  React.useEffect(() => { if (!open) return; refresh(); const t = setInterval(refresh, 20000); return () => clearInterval(t); }, [open, refresh]);
  React.useEffect(() => () => stop.current?.(), []);
  React.useEffect(() => { if (!open) { stop.current?.(); stop.current = null; setScanning(false); } }, [open]);

  async function checkTicket(code: string) {
    try {
      const r = must(await act.rpc('check_in_rsvp_code', { aid: a.id, p_code: code.trim() })) as { status: string; name: string };
      toast.success((r.status === 'already' ? 'Already in: ' : 'Checked in: ') + r.name);
      refresh();
    } catch (e) { toast.error(friendly(e)); }
  }
  async function toggleScan() {
    if (stop.current) { stop.current(); stop.current = null; setScanning(false); return; }
    try { setScanning(true); await new Promise((r) => setTimeout(r)); stop.current = await startScanner(video.current!, checkTicket); }
    catch (e) { setScanning(false); toast.error(friendly(e)); }
  }
  async function addWalkIn() {
    if (!walk.name.trim()) { toast.error('Add a name'); return; }
    try {
      const r = must(await act.rpc('check_in_manual', { aid: a.id, p_name: walk.name, p_email: blank(walk.email), p_kind: walk.kind })) as { status: string };
      toast.success(r.status === 'already' ? 'Already checked in' : 'Added');
      setWalk({ name: '', email: '', kind: walk.kind });
      refresh();
    } catch (e) { toast.error(friendly(e)); }
  }
  async function undo(p: Person) {
    try { must(await act.from('checkins').delete().eq('id', p.checkin_id!).select('id')); toast.success('Removed'); refresh(); }
    catch (e) { toast.error(friendly(e)); }
  }
  async function exportCsv() {
    try {
      const rows = must(await act.from('participants').select('*').eq('activity_id', a.id).order('name')) as Record<string, string>[];
      const cols = ['name', 'email', 'kind', 'outcome', 'checked_in_at', 'method'];
      download(a.title.replace(/[^\w]+/g, '-').toLowerCase() + '-participants.csv', csv([cols, ...rows.map((r) => cols.map((c) => r[c]))]));
    } catch (e) { toast.error(friendly(e)); }
  }
  async function eraseGuests() {
    try { const n = must(await act.rpc('erase_guest_data', { aid: a.id })); toast.success(`Guest details erased (${n})`); setErase(false); refresh(); }
    catch (e) { toast.error(friendly(e)); }
  }

  const shown = people.filter((p) => filter === 'All' || p.outcome === filter);
  const live = a.status === 'Approved' || a.status === 'Completed';

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Attendance" description={a.title}>
      <div className="grid gap-6">
        {live ? (
          <section className="grid gap-3">
            <h3 className="font-bold">Check someone in</h3>
            <div className="flex gap-2">
              <Input value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="Ticket code" aria-label="Ticket code"
                onKeyDown={(e) => { if (e.key === 'Enter' && ticket.trim()) { checkTicket(ticket); setTicket(''); } }} />
              <Button onClick={() => { if (ticket.trim()) { checkTicket(ticket); setTicket(''); } }}>Check in</Button>
              <Button variant="outline" size="icon" onClick={toggleScan} aria-label={scanning ? 'Stop scanning' : 'Scan tickets'}>{scanning ? <CameraOff /> : <Camera />}</Button>
            </div>
            {scanning ? <video ref={video} className="aspect-video w-full rounded-lg bg-p950 object-cover" playsInline muted /> : null}
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem_auto]">
              <Input value={walk.name} onChange={(e) => setWalk({ ...walk, name: e.target.value })} placeholder="Walk-in's name" aria-label="Walk-in's name" />
              <Input type="email" value={walk.email} onChange={(e) => setWalk({ ...walk, email: e.target.value })} placeholder="Email (optional)" aria-label="Walk-in's email" />
              <Select aria-label="Student or guest" value={walk.kind} onChange={(k) => setWalk({ ...walk, kind: k })} options={[{ value: 'Student', label: 'Student' }, { value: 'Guest', label: 'Guest' }]} />
              <Button variant="outline" onClick={addWalkIn}>Add</Button>
            </div>
          </section>
        ) : <p className="text-muted">Check-in opens once the activity is Confirmed.</p>}

        <section className="grid gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
                className={'rounded-full border px-3 py-1 text-[13px] transition-colors ' + (filter === f ? 'border-p900 bg-p900 text-white' : 'border-line bg-white text-p900 hover:border-p300')}>
                {f} {f === 'All' ? people.length : people.filter((p) => p.outcome === f).length}
              </button>
            ))}
          </div>
          {shown.length === 0 ? <p className="text-muted">Nobody here yet.</p> : (
            <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
              {shown.map((p, i) => (
                <li key={i} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="text-[13px] text-muted">{p.kind}{p.rsvp_status ? ' · RSVP ' + p.rsvp_status.toLowerCase() : ''}{p.checked_in_at ? ' · ' + new Date(p.checked_in_at).toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Singapore' }) : ''}</div>
                  </div>
                  <Badge tone={p.outcome === 'Attended' || p.outcome === 'Walk-in' ? 'ok' : p.outcome === 'No-show' ? 'bad' : 'neutral'}>{p.outcome}</Badge>
                  {p.checkin_id ? <Button variant="ghost" size="icon" onClick={() => undo(p)} aria-label={'Undo check-in for ' + p.name}><Undo2 /></Button> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="grid gap-2 border-t border-line pt-5">
          <h3 className="font-bold">After the event</h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportCsv}><Download />Participant list (CSV)</Button>
            <Button variant="danger" onClick={() => setErase(true)}>Erase guest details</Button>
          </div>
          <p className="text-[13px] text-muted">Guests' names and emails are deleted once the event is over; counts stay. The CSV is the participant list (A4).</p>
        </section>
      </div>
      <Dialog open={erase} onOpenChange={setErase} title="Erase guest details?" description="Deletes every guest's name and email for this event. Counts stay. This can't be undone."
        footer={<><Button variant="outline" onClick={() => setErase(false)}>Keep them</Button><Button variant="danger" onClick={eraseGuests}>Erase</Button></>} />
    </Sheet>
  );
}
