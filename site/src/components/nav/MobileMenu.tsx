'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, BookOpen, ChevronDown, ChevronRight, LogIn, LogOut, Menu, Search, X } from 'lucide-react';
import { wip, LINKS_LIVE, RESOURCES, APPLY, QUICK, type NavItem } from '@/lib/nav';
import { SITE } from '@/lib/site';
import { useSiteMenu } from '@/lib/useSiteMenu';
import SearchOverlay, { type SearchItem } from '@/components/SearchOverlay';
import ChildLink from './ChildLink';
import { useHere } from './useHere';
import SignInDialog, { type SignInWords } from './SignInDialog';
import { browserClient } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';

// The phone menu, built like shadcn/ui pieces in the brand colours: a Sheet that slides in from the right, a search field, an account
// card (a solid white Sign in button when signed out), the menu as an Accordion, quick links as small cards, and Resources and Apply
// pinned at the bottom as buttons.
const ring = 'outline-none focus-visible:ring-[3px] focus-visible:ring-pink/50';
const btn = `press inline-flex items-center justify-center gap-2 rounded-lg font-bold no-underline transition-colors ${ring}`;

export default function MobileMenu({ groups = [], index = [], menuItems, ctaText, ctaUrl, logoText, showSignIn = true, signInText, searchText = 'Search pages and CCAs', signedInText = 'Signed in as', signOutText = 'Sign out', quickTitle = 'Quick links for students', resourcesText = 'Resources', hereText = 'You are here', signInWords, className = '', onOpenChange }: { searchText?: string; signedInText?: string; signOutText?: string; quickTitle?: string; resourcesText?: string; hereText?: string; signInWords?: SignInWords; groups?: NavItem[]; index?: SearchItem[]; menuItems?: NavItem[]; ctaText?: string; ctaUrl?: string; logoText?: string; showSignIn?: boolean; signInText?: string; className?: string; onOpenChange?: (open: boolean) => void }) {
  const { nav, items } = useSiteMenu(groups, index, menuItems);
  const [open, setOpenState] = useState(false);
  const [find, setFind] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [signIn, setSignIn] = useState(false);
  const user = useSession();
  const path = usePathname();
  const here = useHere();
  // Only the closest match is "here": on /about/leadership that is Leadership, not About as well.
  const current = (kids: NavItem[] = []) => kids.filter((c) => here(c.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const setOpen = (v: boolean) => {
    // Opening the sheet inside an app's header frame: unfold the section that holds the app, so "You are here" shows straight away.
    if (v) { const cur = nav.find((i) => current(i.children)); if (cur) setExpanded(cur.label); }
    setOpenState(v); onOpenChange?.(v);
  };
  useEffect(() => { setOpen(false); setFind(false); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', esc); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const email = user?.email ?? '';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className={`press grid h-10 w-10 place-items-center rounded-full bg-p900 text-white lg:hidden ${ring} ${className}`}><Menu className="h-5 w-5" /></button>
      {open ? createPortal(
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div aria-hidden onClick={() => setOpen(false)} className="absolute inset-0 bg-black/50 motion-safe:animate-[lb-fade_.2s_ease-out]" />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 right-0 flex w-full flex-col border-l border-white/10 bg-p950 text-white shadow-2xl sm:max-w-sm motion-safe:animate-[sheet-in_.28s_cubic-bezier(.32,.72,0,1)]">
            {/* SheetHeader */}
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
              <span className="display text-3xl">{logoText || SITE.name}</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className={`grid h-9 w-9 place-items-center rounded-md text-p300 transition-colors hover:bg-white/10 hover:text-white ${ring}`}><X className="h-5 w-5" /></button>
            </div>

            <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-4 py-4">
              {/* Search, drawn as an input */}
              <button type="button" onClick={() => { setOpen(false); setFind(true); }} className={`flex h-11 w-full items-center gap-2.5 rounded-lg border border-white/15 bg-white/5 px-3 text-left text-sm text-p300 transition-colors hover:border-white/25 hover:bg-white/10 ${ring}`}>
                <Search aria-hidden className="h-4 w-4" />{searchText}
              </button>

              {/* Account: a clear button when signed out, a small card when signed in */}
              {showSignIn && user !== undefined ? (user ? (
                <div className="mt-3 flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 p-3">
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-p900 text-sm font-bold uppercase">{email.slice(0, 1) || '?'}</span>
                  <span className="min-w-0 flex-1"><span className="block text-xs text-p300">{signedInText}</span><span className="block truncate text-sm font-bold">{email}</span></span>
                  <button type="button" onClick={() => { void browserClient().auth.signOut(); }} className={`${btn} h-8 shrink-0 border border-white/20 px-2.5 text-xs text-white hover:bg-white/10`}><LogOut aria-hidden className="h-3.5 w-3.5" />{signOutText}</button>
                </div>
              ) : (
                <button type="button" onClick={() => { setOpen(false); setSignIn(true); }} className={`${btn} mt-3 h-11 w-full bg-white text-p950 hover:bg-mist`}><LogIn aria-hidden className="h-4 w-4" />{signInText || 'Sign in'}</button>
              )) : null}

              {/* Accordion */}
              <ul className="mt-5">
                {nav.map((item) => {
                  const kids = item.children ?? [];
                  const cur = current(kids);
                  const isOpen = expanded === item.label;
                  return (
                    <li key={item.label} className="border-b border-white/10">
                      {kids.length ? (
                        <>
                          <h3 className="m-0 text-white">
                            <button type="button" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : item.label)} className={`flex w-full items-center justify-between gap-3 rounded-md py-4 text-left text-lg font-bold text-white ${ring}`}>
                              <span className="flex items-center gap-2">{item.label}{cur && !isOpen ? <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-pink" /> : null}</span>
                              <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-p300 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                            </button>
                          </h3>
                          {isOpen ? (
                            <div className="pb-4 motion-safe:animate-[acc-in_.18s_ease-out]">
                              {item.note ? <p className="mb-2 text-sm text-p300">{item.note}</p> : null}
                              <ul className="grid gap-0.5">
                                {kids.map((c) => {
                                  const on = c.href === cur;
                                  return (
                                    <li key={c.href + c.label}>
                                      <ChildLink c={c} here={on} className={`group flex items-center gap-3 rounded-md px-3 py-2.5 no-underline transition-colors ${ring} ${on ? 'bg-white/10 text-white shadow-[inset_3px_0_0_var(--color-pink)]' : 'text-white hover:bg-white/5'}`}>
                                        <span className="min-w-0 flex-1">
                                          <span className="flex items-center gap-2 font-bold">{c.label}{on ? <span className="rounded-md border border-pink/40 px-1.5 py-px text-[11px] font-bold leading-4 text-pink">{hereText}</span> : null}</span>
                                          {c.note ? <span className="block text-sm text-p300">{c.note}</span> : null}
                                        </span>
                                        {on ? null : <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-white/30 transition-transform group-hover:translate-x-0.5" />}
                                      </ChildLink>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          ) : null}
                        </>
                      ) : <Link href={wip(item.href)} className={`flex items-center justify-between rounded-md py-4 text-lg font-bold text-white no-underline ${ring}`}>{item.label}<ChevronRight aria-hidden className="h-4 w-4 text-p300" /></Link>}
                    </li>
                  );
                })}
              </ul>

              {/* Quick links as small cards */}
              <p className="mt-7 text-xs font-bold uppercase tracking-wider text-p300">{quickTitle}</p>
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {QUICK.map((q) => <li key={q.label}><Link href={wip(q.href)} {...(LINKS_LIVE ? { target: '_blank', rel: 'noopener' } : {})} className={`press flex min-h-14 items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-bold text-white no-underline transition-colors hover:bg-white/10 ${ring}`}>{q.label}<ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 text-pink" /></Link></li>)}
              </ul>
            </nav>

            {/* SheetFooter */}
            <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-white/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Link href={wip(RESOURCES.href)} className={`${btn} h-11 border border-white/20 text-white hover:bg-white/10`}><BookOpen aria-hidden className="h-4 w-4" />{resourcesText}</Link>
              <Link href={wip(ctaUrl || APPLY.href)} {...(LINKS_LIVE ? { target: '_blank', rel: 'noopener' } : {})} className={`${btn} h-11 bg-pink text-p950 hover:bg-white`}>{ctaText || APPLY.label}<ArrowUpRight aria-hidden className="h-4 w-4" /></Link>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
      <SignInDialog open={signIn} onClose={() => setSignIn(false)} words={signInWords} />
      <SearchOverlay open={find} onClose={() => setFind(false)} items={items} />
    </>
  );
}
