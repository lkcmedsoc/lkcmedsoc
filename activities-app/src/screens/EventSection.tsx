import * as React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Copy, ImagePlus, MonitorPlay, Users } from 'lucide-react';
import { act, sb, must, SUPABASE_URL } from '@/lib/supabase';
import type { Activity } from '@/lib/data';
import { fromSgLocalInput, toSgLocalInput } from '@/lib/dates';
import { friendly } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/dialog';
import { Attendance } from '@/screens/Attendance';
import { websiteEvent } from '@/lib/site';

const COVER_BUCKET = 'event-covers';

/** Crops a photo to a 16:9 JPEG, at most 1600px wide. */
function coverBlob(file: File): Promise<Blob> {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const want = 16 / 9, sw = img.width, sh = img.height;
      const [cw, ch] = sw / sh > want ? [Math.round(sh * want), sh] : [sw, Math.round(sw / want)];
      const ow = Math.min(1600, cw), oh = Math.round(ow / want), c = document.createElement('canvas');
      c.width = ow; c.height = oh;
      c.getContext('2d')!.drawImage(img, Math.round((sw - cw) / 2), Math.round((sh - ch) / 2), cw, ch, 0, 0, ow, oh);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that image'))), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read that image. Try a JPEG, PNG or WebP photo.')); };
    img.src = url;
  });
}
const coverPath = (u: string) => { const i = u.indexOf('/' + COVER_BUCKET + '/'); return i < 0 ? '' : u.slice(i + COVER_BUCKET.length + 2); };

export function EventSection({ activity: a, onChanged }: { activity: Activity; onChanged: () => void }) {
  const [counts, setCounts] = React.useState<{ going?: number; waitlist?: number; came?: number }>({});
  const [editing, setEditing] = React.useState(false);
  const [people, setPeople] = React.useState(false);
  const confirmed = a.status === 'Approved' || a.status === 'Completed';
  const link = websiteEvent(a.id);

  const loadCounts = React.useCallback(async () => {
    const r = await act.from('attendance_counts').select('*').eq('activity_id', a.id).maybeSingle();
    setCounts((r.data as typeof counts) || {});
  }, [a.id]);
  React.useEffect(() => { loadCounts(); }, [loadCounts]);

  const visLabel = a.visibility === 'Public' ? 'Anyone with the link' : a.visibility === 'Members' ? 'NTU students (signed in)' : 'No public page yet';

  return (
    <section aria-labelledby="ev-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ev-h" className="text-xl font-bold">Event page and RSVP</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => setPeople(true)}><Users />Attendance</Button>
          {confirmed ? <Button variant="ghost" size="sm" asChild><Link to={'/door/' + a.id}><MonitorPlay />Door screen</Link></Button> : null}
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit page</Button>
        </div>
      </div>
      <div className="mt-3 rounded-[var(--radius-card)] border border-line bg-white p-4">
        <dl className="grid grid-cols-3 gap-x-6 gap-y-3">
          <Stat k="Going" v={counts.going ?? 0} />
          <Stat k="Waitlist" v={counts.waitlist ?? 0} />
          <Stat k="Came" v={counts.came ?? 0} />
        </dl>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-[14px]">
          <span><span className="text-muted">Page: </span>{visLabel}</span>
          <span><span className="text-muted">RSVP: </span>{a.rsvp_open ? 'open' : 'closed'}{a.guest_rsvp_open ? ', guests welcome' : ''}</span>
          {a.visibility !== 'Hidden' ? (
            <span className="flex items-center gap-2">
              <a href={link} target="_blank" rel="noopener" className="text-p900 underline decoration-p300 hover:decoration-p900">Open the page</a>
              <button className="inline-flex items-center gap-1 text-muted hover:text-p900" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success('Link copied'))}><Copy className="size-3.5" />Copy link</button>
            </span>
          ) : null}
        </div>
        {!confirmed ? <p className="mt-3 text-[13px] text-muted">You can prepare the page now. RSVP and check-in open once the activity is Confirmed.</p> : null}
      </div>
      <EventSettings open={editing} onOpenChange={setEditing} activity={a} onSaved={() => { setEditing(false); onChanged(); }} />
      <Attendance open={people} onOpenChange={(o) => { setPeople(o); if (!o) loadCounts(); }} activity={a} />
    </section>
  );
}

function Stat({ k, v }: { k: string; v: number }) {
  return <div><dt className="text-[13px] text-muted">{k}</dt><dd className="text-2xl font-bold tabular-nums text-p900">{v}</dd></div>;
}

function EventSettings({ open, onOpenChange, activity: a, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; activity: Activity; onSaved: () => void }) {
  const confirmed = a.status === 'Approved' || a.status === 'Completed';
  const init = () => ({
    visibility: a.visibility || 'Hidden', summary: a.public_summary || '', start: (a.start_time || '').slice(0, 5), end: (a.end_time || '').slice(0, 5),
    cap: a.rsvp_capacity == null ? '' : String(a.rsvp_capacity), deadline: toSgLocalInput(a.rsvp_deadline), rsvp: a.rsvp_open, guests: a.guest_rsvp_open,
    photos: a.photos_url || '', cover: a.cover_url || '', sphere: a.sphere_event_id || '',
  });
  const [v, setV] = React.useState(init);
  const [busy, setBusy] = React.useState(false);
  const uploaded = React.useRef<string[]>([]);
  React.useEffect(() => { if (open) { setV(init()); uploaded.current = []; } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: Partial<ReturnType<typeof init>>) => setV((x) => ({ ...x, ...patch }));

  async function addCover(f: File) {
    try {
      const blob = await coverBlob(f);
      const path = a.id + '/' + crypto.randomUUID().replace(/-/g, '').slice(0, 16) + '.jpg';
      const r = await sb.storage.from(COVER_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
      if (r.error) throw r.error;
      uploaded.current.push(path);
      set({ cover: SUPABASE_URL + '/storage/v1/object/public/' + COVER_BUCKET + '/' + path });
    } catch (e) { toast.error(friendly(e)); }
  }

  async function save() {
    setBusy(true);
    try {
      must(await act.rpc('set_event_page', { aid: a.id, s: {
        sphere_event_id: v.sphere, visibility: v.visibility, public_summary: v.summary, start_time: v.start, end_time: v.end,
        rsvp_capacity: v.cap, rsvp_deadline: fromSgLocalInput(v.deadline), rsvp_open: v.rsvp, guest_rsvp_open: v.guests, photos_url: v.photos, cover_url: v.cover,
      } }));
      // tidy up pictures that are no longer the cover
      const keep = coverPath(v.cover);
      const drop = [...uploaded.current, coverPath(a.cover_url || '')].filter((x, i, all) => x && x !== keep && all.indexOf(x) === i);
      if (drop.length) await sb.storage.from(COVER_BUCKET).remove(drop).catch(() => {});
      toast.success('Event page saved');
      onSaved();
    } catch (e) { toast.error(friendly(e)); }
    setBusy(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Event page" description="What students see when they open the link, and how RSVP works."
      footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <div className="grid gap-5">
        <Field label="Who can see the page">
          <Select value={v.visibility} onChange={(x) => set({ visibility: x, guests: x === 'Public' ? v.guests : false })} options={[
            { value: 'Hidden', label: 'No public page' }, { value: 'Members', label: 'NTU students (signed in)' }, { value: 'Public', label: 'Anyone with the link' },
          ]} />
        </Field>
        <Field label="Blurb" hint="A few lines: what it is, who it's for, what to bring."><Textarea value={v.summary} onChange={(e) => set({ summary: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Starts at"><Input type="time" value={v.start} onChange={(e) => set({ start: e.target.value })} /></Field>
          <Field label="Ends at"><Input type="time" value={v.end} onChange={(e) => set({ end: e.target.value })} /></Field>
        </div>
        <div className="grid gap-2">
          <span className="text-sm font-medium">Cover picture</span>
          {v.cover ? <img src={v.cover} alt="Cover preview" className="aspect-video w-full max-w-sm rounded-lg bg-mist object-cover" /> : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <label><ImagePlus />{v.cover ? 'Replace' : 'Add a picture'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) addCover(f); e.target.value = ''; }} /></label>
            </Button>
            {v.cover ? <Button variant="ghost" size="sm" onClick={() => set({ cover: '' })}>Remove</Button> : null}
          </div>
          <p className="text-[13px] text-muted">Optional. Shown on the website and the home page; cropped to a wide 16:9 shape.</p>
        </div>

        <div className="grid gap-4 border-t border-line pt-5">
          <label className="flex items-center justify-between gap-4">
            <span><span className="font-medium">RSVP is open</span><span className="block text-[13px] text-muted">{confirmed ? 'Students reply in one tap.' : 'Opens once the activity is Confirmed.'}</span></span>
            <Switch checked={v.rsvp} onCheckedChange={(x) => set({ rsvp: x })} disabled={!confirmed && !v.rsvp} aria-label="RSVP is open" />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span><span className="font-medium">Guests can register</span><span className="block text-[13px] text-muted">For people without an NTU sign-in, such as freshmen before their school email. Needs a page anyone can see.</span></span>
            <Switch checked={v.guests} onCheckedChange={(x) => set(x ? { guests: true, visibility: 'Public', rsvp: true } : { guests: false })} aria-label="Guests can register" />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Places" hint="Empty for no limit."><Input inputMode="numeric" value={v.cap} onChange={(e) => set({ cap: e.target.value })} /></Field>
            <Field label="RSVP closes" hint="Empty: end of the event day."><Input type="datetime-local" value={v.deadline} onChange={(e) => set({ deadline: e.target.value })} /></Field>
          </div>
        </div>

        <div className="grid gap-4 border-t border-line pt-5">
          <Field label="Photo album link" hint="After the event: the SharePoint album. A “See the photos” button appears on the page."><Input type="url" value={v.photos} onChange={(e) => set({ photos: e.target.value })} placeholder="https://" /></Field>
          <Field label="SPHERE event ID" hint="Optional, to keep the two linked."><Input value={v.sphere} onChange={(e) => set({ sphere: e.target.value })} /></Field>
        </div>
      </div>
    </Sheet>
  );
}
