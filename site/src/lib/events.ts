import type { CalEvent } from './calendar';

export type PublicEvent = CalEvent & {
  status?: string; visibility?: string;
  slug?: string | null; featured?: boolean; takes_rsvp?: boolean; // featured: pinned by ExCo
  rsvp_open?: boolean; guest_rsvp_open?: boolean; checkin_open?: boolean;
  spots_left?: number | null;
  cover_url?: string | null; // optional banner picture (a link, or a file name in the post-photos bucket)
  my_rsvp?: { status: string; code: string } | null;
  team_only?: boolean; // RSVP, closed: a fixed group takes part (an OCIP team, a cohort's mOSCE). The feed computes it: takes_rsvp and not rsvp_open. visibility is always 'Public' now, kept only so the site and Plasmic bindings keep reading the same keys.
  series_id?: string | null; series_pos?: number | null; series_left?: number | null; // dates that repeat share a series; pos 1 is the next one
  session_id?: string | null; session_label?: string | null; // set when this row is one session of a longer activity
  sessions?: (CalEvent & { label?: string | null })[]; // every session, on the single-event read
};
/** A list key that stays unique when an activity appears once per session. */
export const eventKey = (e: { id: string; session_id?: string | null }) => e.session_id || e.id;
