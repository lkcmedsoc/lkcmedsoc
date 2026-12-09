import * as React from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ArrowUpRight, LogOut, UserRound } from 'lucide-react';
import { SessionProvider, useSession } from '@/lib/session';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem } from '@/components/ui/menu';
import { ACCESS_TEXT, ACCESS_URL, cn } from '@/lib/utils';
import { websiteEvent, websiteEvents } from '@/lib/site';
import ActivitiesScreen from '@/screens/Activities';
import ActivityScreen from '@/screens/Activity';
import WorkplanScreen from '@/screens/Workplan';
import ClaimsScreen from '@/screens/Claims';
import SearchScreen from '@/screens/Search';
import WriteupsScreen from '@/screens/Writeups';
import CheckinScreen from '@/screens/Checkin';
import MyEventsScreen from '@/screens/MyEvents';
import HouseCupScreen from '@/screens/HouseCup';
import DoorScreen from '@/screens/Door';

type NavItem = { to: string; label: string; show: (s: ReturnType<typeof useSession>) => boolean };
const NAV: NavItem[] = [
  { to: '/activities', label: 'Activities', show: (s) => s.team },
  { to: '/search', label: 'Search', show: (s) => s.team },
  { to: '/claims', label: 'Claims', show: (s) => s.team },
  { to: '/workplan', label: 'Workplan', show: (s) => s.exco },
  { to: '/writeups', label: 'Write-ups', show: (s) => s.exco },
  { to: '/mine', label: 'My events', show: (s) => !!s.me },
  { to: '/house-cup', label: 'House Cup', show: () => true },
];

function Shell({ children }: { children: React.ReactNode }) {
  const s = useSession();
  const items = NAV.filter((n) => n.show(s));
  return (
    <div className="min-h-dvh">
      <header className="sticky top-[var(--lkc-top,0px)] z-30 border-b border-line bg-white/95 backdrop-blur-sm transition-[top] duration-200">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <NavLink to="/" className="shrink-0 text-[17px] font-bold tracking-[0.01em] text-p900">
            Activities
          </NavLink>
          <nav aria-label="Activities" className="-mb-px hidden h-full items-stretch gap-1 md:flex">
            {items.map((n) => <TopLink key={n.to} to={n.to} label={n.label} />)}
            <EventsLink />
          </nav>
          <div className="app-account ml-auto flex items-center gap-2">
            {!s.ready ? null : s.me ? (
              <Menu trigger={
                <Button variant="ghost" size="sm" className="max-w-56" aria-label="Your account">
                  <UserRound /><span className="truncate">{s.me.name || s.me.email}</span>
                </Button>}>
                <div className="px-2.5 py-1.5 text-[13px] text-muted">{s.me.email}</div>
                <MenuItem onSelect={() => s.signOut()}><LogOut />Sign out</MenuItem>
              </Menu>
            ) : <Button size="sm" onClick={() => s.signIn()}>Sign in</Button>}
          </div>
        </div>
        <nav aria-label="Activities" className="flex gap-1 overflow-x-auto px-3 md:hidden">
          {items.map((n) => <TopLink key={n.to} to={n.to} label={n.label} />)}
          <EventsLink />
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6">{children}</main>
      <Toaster position="bottom-center" toastOptions={{ className: 'font-sans', style: { borderRadius: 12 } }} />
    </div>
  );
}

function TopLink({ to, label }: { to: string; label: string }) {
  return (
    <NavLink to={to}
      className={({ isActive }) => cn(
        'flex h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-2.5 text-[15px] transition-colors md:h-14',
        isActive ? 'border-p500 font-medium text-p900' : 'border-transparent text-muted hover:text-p900',
      )}>
      {label}
    </NavLink>
  );
}

function EventsLink() {
  return (
    <a href={websiteEvents} className="flex h-11 shrink-0 items-center gap-1 whitespace-nowrap border-b-2 border-transparent px-2.5 text-[15px] text-muted transition-colors hover:text-p900 md:h-14">
      Events<ArrowUpRight className="size-3.5" />
    </a>
  );
}

/** Team members land on Activities, everyone else on Events. */
function Home() {
  const s = useSession();
  if (!s.ready) return null;
  if (s.team) return <Navigate to="/activities" replace />;
  if (s.me) return <Navigate to="/mine" replace />;
  return <ToWebsite href={websiteEvents} />;
}

/** Pages that need a sign-in show a short prompt instead. */
function NeedsSignIn({ children, team }: { children: React.ReactNode; team?: boolean }) {
  const s = useSession();
  if (!s.ready) return null;
  if (!s.me) return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-bold">Sign in to continue</h1>
      <p className="mt-2 text-muted">Use your NTU email, or your group's Google account.</p>
      <Button className="mt-5" onClick={() => s.signIn()}>Sign in</Button>
    </div>
  );
  if (team && !s.team) return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-bold">For event teams and ExCo</h1>
      <p className="mt-2 text-muted">You aren't listed on any committee or student group for this year. {ACCESS_TEXT}{' '}
        <a className="underline" href={ACCESS_URL} target="_blank" rel="noopener noreferrer">Open the Access screen</a></p>
    </div>
  );
  return <>{children}</>;
}

// Old links: #/a/<id>/<tab> and #/finance etc. land somewhere sensible.
function OldActivityLink() {
  const { id } = useParams();
  return <Navigate to={'/a/' + id} replace />;
}

/** Events live on the public website: old #/events and #/e/<id> links go there. */
function ToWebsite({ href }: { href: string }) {
  React.useEffect(() => { location.replace(href); }, [href]);
  return <p className="py-16 text-center text-muted">Opening the event on lkcmedsoc.com…</p>;
}
function OldEventLink() {
  const { id = '' } = useParams();
  return <ToWebsite href={websiteEvent(id)} />;
}

function ScrollTop() {
  const { pathname } = useLocation();
  React.useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <SessionProvider>
      <HashRouter>
        <ScrollTop />
        <Shell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/activities" element={<NeedsSignIn team><ActivitiesScreen /></NeedsSignIn>} />
            <Route path="/a/:id" element={<NeedsSignIn team><ActivityScreen /></NeedsSignIn>} />
            <Route path="/a/:id/:tab" element={<OldActivityLink />} />
            <Route path="/door/:id" element={<NeedsSignIn team><DoorScreen /></NeedsSignIn>} />
            <Route path="/search" element={<NeedsSignIn team><SearchScreen /></NeedsSignIn>} />
            <Route path="/claims" element={<NeedsSignIn team><ClaimsScreen /></NeedsSignIn>} />
            <Route path="/workplan" element={<NeedsSignIn team><WorkplanScreen /></NeedsSignIn>} />
            <Route path="/writeups" element={<NeedsSignIn team><WriteupsScreen /></NeedsSignIn>} />
            <Route path="/events" element={<ToWebsite href={websiteEvents} />} />
            <Route path="/e/:id" element={<OldEventLink />} />
            <Route path="/checkin/:id/:code" element={<CheckinScreen />} />
            <Route path="/mine" element={<NeedsSignIn><MyEventsScreen /></NeedsSignIn>} />
            <Route path="/house-cup" element={<HouseCupScreen />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      </HashRouter>
    </SessionProvider>
  );
}
