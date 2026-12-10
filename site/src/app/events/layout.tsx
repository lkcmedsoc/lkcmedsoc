import type { ReactNode } from 'react';

// `modal` shows an event in a dialog over /events when it is opened from the list (see @modal/(.)[id]).
// Opening /events/<id> directly, from a shared link or a QR code, shows the full page instead.
export default function EventsLayout({ children, modal }: { children: ReactNode; modal: ReactNode }) {
  return <>{children}{modal}</>;
}
