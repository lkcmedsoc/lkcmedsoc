import { createClient } from '@supabase/supabase-js';

// The publishable key is meant to be public: the database rules decide who sees what.
export const SUPABASE_URL = 'https://brwdgbitxisadwbuwbdi.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_iVGn5p_HufuRZYEiAP_IyA_qxizqqfM';

declare global {
  interface Window {
    LKCSession?: { storage: Storage };
    LKCSignIn?: { open: (o: Record<string, unknown>) => void; close: () => void };
  }
}

// sso.js (loaded in index.html) keeps the session in a cookie shared by every lkcmedsoc.com app, so one sign-in covers them all.
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: window.LKCSession?.storage, persistSession: true, detectSessionInUrl: true },
});
export const act = sb.schema('activities');
export const rec = sb.schema('records');

export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

/** Calls the Drive function (supabase/functions/drive) as the signed-in person. */
export async function driveCall<T = unknown>(body: Record<string, unknown>): Promise<T> {
  const s = await sb.auth.getSession();
  const tok = s.data.session?.access_token;
  if (!tok) throw new Error('Please sign in again.');
  const r = await fetch(SUPABASE_URL + '/functions/v1/drive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: 'Bearer ' + tok },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'Drive is not reachable right now.');
  return j.data as T;
}
