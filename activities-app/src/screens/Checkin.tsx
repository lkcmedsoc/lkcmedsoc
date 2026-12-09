import * as React from 'react';
import { useParams } from 'react-router-dom';
import { websiteEvent } from '@/lib/site';
import { CircleCheck, CircleX } from 'lucide-react';
import { act, must } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { blank, friendly } from '@/lib/utils';
import { recall, remember } from '@/lib/prefs';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';

type Result = { ok: boolean; title: string; lines?: string[] };

/** Opened by scanning the organisers' door screen (#/checkin/<event>/<code>). */
export default function CheckinScreen() {
  const { id = '', code = '' } = useParams();
  const s = useSession();
  const [title, setTitle] = React.useState('');
  const [result, setResult] = React.useState<Result | null>(null);
  const [need, setNeed] = React.useState<'name' | 'guest' | null>(null);
  const [text, setText] = React.useState('');

  const asStudent = React.useCallback(async (name?: string) => {
    try {
      const r = must(await act.rpc('check_in_with_code', { aid: id, p_code: code, p_name: blank(name) })) as { status: string; name: string; walk_in?: boolean };
      setNeed(null);
      setResult({ ok: true, title: r.status === 'already' ? 'Already checked in' : "You're checked in", lines: [r.name, r.walk_in ? 'No RSVP found, so you were added as a walk-in.' : ''] });
    } catch (e) {
      const m = friendly(e);
      if (/name/i.test(m)) setNeed('name'); else setResult({ ok: false, title: 'Not checked in', lines: [m] });
    }
  }, [id, code]);

  const asGuest = React.useCallback(async (gcode: string) => {
    try {
      const r = must(await act.rpc('guest_check_in', { aid: id, p_event_code: code, p_guest_code: gcode })) as { status: string; name: string };
      remember('guest_' + id, gcode);
      setNeed(null);
      setResult({ ok: true, title: r.status === 'already' ? 'Already checked in' : "You're checked in", lines: [r.name] });
    } catch (e) { setNeed('guest'); setResult({ ok: false, title: 'Not checked in', lines: [friendly(e)] }); }
  }, [id, code]);

  React.useEffect(() => {
    if (!s.ready) return;
    (async () => {
      const ev = (await act.rpc('public_event', { aid: id })).data as { title: string } | null;
      if (!ev) { setResult({ ok: false, title: 'Not checked in', lines: [s.me ? 'This event is not open.' : 'Sign in with your NTU email to check in. Guests: enter your registration code.'] }); if (!s.me) setNeed('guest'); return; }
      setTitle(ev.title);
      if (s.me) asStudent();
      else { const saved = recall('guest_' + id); if (saved) asGuest(saved); else setNeed('guest'); }
    })();
  }, [s.ready, s.me, id, asStudent, asGuest]);

  return (
    <div className="mx-auto grid max-w-md gap-5 py-6 text-center">
      {title ? <p className="text-muted">{title}</p> : null}
      {result ? (
        <div className="grid justify-items-center gap-2">
          {result.ok ? <CircleCheck className="size-16 text-ok" strokeWidth={1.5} /> : <CircleX className="size-16 text-bad" strokeWidth={1.5} />}
          <h1 className="text-2xl font-bold">{result.title}</h1>
          {result.lines?.filter(Boolean).map((l) => <p key={l} className={result.ok ? '' : 'text-muted'}>{l}</p>)}
        </div>
      ) : need ? null : <Skeleton className="mx-auto h-24 w-48" />}

      {need === 'name' ? (
        <form className="grid gap-3 text-left" onSubmit={(e) => { e.preventDefault(); asStudent(text); }}>
          <Field label="Your name" hint="We couldn't find you on the roster. Add your name to check in."><Input value={text} onChange={(e) => setText(e.target.value)} autoComplete="name" /></Field>
          <Button type="submit">Check in</Button>
        </form>
      ) : null}
      {need === 'guest' ? (
        <form className="grid gap-3 text-left" onSubmit={(e) => { e.preventDefault(); if (text.trim()) asGuest(text.trim()); }}>
          <Field label="Guests: your registration code"><Input value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <Button type="submit">Check in</Button>
          {!s.me ? <Button type="button" variant="ghost" onClick={() => s.signIn()}>NTU student? Sign in instead</Button> : null}
        </form>
      ) : null}
      <a href={websiteEvent(id)} className="text-[14px] text-p900 underline decoration-p300">Back to the event</a>
    </div>
  );
}
