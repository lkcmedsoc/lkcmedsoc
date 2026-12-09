import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft } from 'lucide-react';
import { act, must } from '@/lib/supabase';
import { friendly } from '@/lib/utils';

const checkinUrl = (id: string, code: string) => location.origin + location.pathname + '#/checkin/' + id + '/' + code;

/** The screen at the door: a QR code and a 6-digit code that change every minute. Students scan it or type the code. */
export default function DoorScreen() {
  const { id = '' } = useParams();
  const [state, setState] = React.useState<{ code?: string; title?: string; error?: string }>({});
  React.useEffect(() => {
    let alive = true;
    act.from('activities').select('title').eq('id', id).maybeSingle().then((r) => alive && setState((s) => ({ ...s, title: (r.data as { title: string } | null)?.title })));
    async function tick() {
      try { const r = must(await act.rpc('current_checkin_code', { aid: id })) as { code: string }; if (alive) setState((s) => ({ ...s, code: r.code, error: undefined })); }
      catch (e) { if (alive) setState((s) => ({ ...s, error: friendly(e) })); }
    }
    tick();
    const t = setInterval(tick, 15000);
    return () => { alive = false; clearInterval(t); };
  }, [id]);

  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
      <Link to={'/a/' + id} className="mb-6 inline-flex items-center gap-1 self-start text-[14px] text-muted hover:text-p900"><ArrowLeft className="size-4" />Back to the activity</Link>
      <h1 className="text-3xl font-bold">{state.title || 'Check in'}</h1>
      <p className="mt-2 text-lg text-muted">Scan with your phone camera, or type the code on the event page.</p>
      {state.error ? <p className="mt-6 rounded-lg bg-bad-soft px-4 py-2 text-bad">{state.error}</p> : state.code ? (
        <>
          <div className="mt-8 rounded-2xl bg-white p-5 shadow-[0_12px_40px_-16px_rgb(29_15_27/0.35)]">
            <QRCodeSVG value={checkinUrl(id, state.code)} size={Math.min(360, window.innerWidth - 80)} fgColor="#1d0f1b" marginSize={1} />
          </div>
          <div className="mt-6 text-6xl font-bold tracking-[0.18em] text-p900 tabular-nums">{state.code}</div>
          <p className="mt-2 text-muted">Changes every minute.</p>
        </>
      ) : <p className="mt-8 text-muted">Loading…</p>}
    </div>
  );
}
