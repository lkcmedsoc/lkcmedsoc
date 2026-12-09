import * as React from 'react';
import { act, rec, sb, must } from './supabase';
import { friendly } from './utils';

export type Me = { email: string; name?: string | null; is_admin?: boolean; can_manage?: boolean };
type Session = {
  ready: boolean;
  me: Me | null;
  exco: boolean;
  /** can file or work on activities for at least one body (event team, leader or ExCo) */
  team: boolean;
  signIn: (note?: string) => void;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = React.createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState({ ready: false, me: null as Me | null, exco: false, team: false });

  const refresh = React.useCallback(async () => {
    const s = await sb.auth.getSession();
    if (!s.data.session) { setState({ ready: true, me: null, exco: false, team: false }); return; }
    try {
      const me = must(await rec.rpc('whoami')) as Me;
      const [ex, filer] = await Promise.all([act.rpc('is_exco'), act.rpc('can_file_events')]);
      const exco = !!ex.data;
      setState({ ready: true, me, exco, team: exco || !!filer.data || !!me?.can_manage || !!me?.is_admin });
    } catch {
      setState({ ready: true, me: null, exco: false, team: false });
    }
  }, []);

  React.useEffect(() => {
    refresh();
    const { data } = sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') refresh(); });
    // Signed in or out in the website's header: pick it up without reloading the page.
    const onHeader = (e: Event) => { e.preventDefault(); sb.auth.getSession().then(() => refresh()); };
    window.addEventListener('lkc-auth-change', onHeader);
    return () => { data.subscription.unsubscribe(); window.removeEventListener('lkc-auth-change', onHeader); };
  }, [refresh]);

  const signIn = React.useCallback((note?: string) => {
    window.LKCSignIn?.open({ sb, redirect: location.origin + location.pathname, friendly, note, onSignedIn: refresh });
  }, [refresh]);

  const signOut = React.useCallback(async () => { await sb.auth.signOut(); await refresh(); }, [refresh]);

  return <Ctx.Provider value={{ ...state, signIn, signOut, refresh }}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = React.useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}
