'use client';
import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { isMenu, wip, type Highlight, type NavItem } from '@/lib/nav';
import type { SearchItem } from '@/components/SearchOverlay';
import { useSiteMenu } from '@/lib/useSiteMenu';
import ChildLink from './ChildLink';
import { useHere } from './useHere';

// The desktop menu: top-level links with a drop-down panel (a line about each page) under the ones that have children.
// The panels stretch across the nearest positioned ancestor, so put this inside a bar with "position: relative" (the site header is one).
export default function NavMenu({ groups = [], index = [], items, highlights = [], previewOpen = '', seeAllText = 'See all', hereText = 'You are here', className = '' }: { seeAllText?: string; hereText?: string; groups?: NavItem[]; index?: SearchItem[]; items?: NavItem[]; highlights?: Highlight[]; previewOpen?: string; className?: string }) {
  const { nav } = useSiteMenu(groups, index, items);
  // Underlines the section you are in; inside an app's header frame that is the menu holding the app (e.g. Resources).
  const here = useHere();
  return (
    <nav aria-label="Main" className={`hidden h-full items-center lg:flex ${className}`}>
      {nav.map((item) => {
        if (!item.children?.length) return <Link key={item.label} href={wip(item.href)} aria-current={here(item.href) ? 'page' : undefined} className="nav-link">{item.label}</Link>;
        const hl = highlights.find((h) => isMenu(item, h.menu) && (h.title || h.body || h.eyebrow));
        const forced = !!previewOpen && previewOpen !== 'none' && isMenu(item, previewOpen); // only ever set inside Studio
        return (
        <div key={item.label} className="group flex h-full items-center" data-open={forced}>
          <Link href={wip(item.href)} aria-current={here(item.href) || item.children!.some((c) => here(c.href)) ? 'page' : undefined} className="nav-link flex items-center gap-1">
            {item.label}<ChevronDown aria-hidden className="h-4 w-4 text-p300 transition-transform group-hover:rotate-180 group-focus-within:rotate-180 group-data-[open=true]:rotate-180" />
          </Link>
          <div className="invisible absolute inset-x-0 top-full translate-y-1 border-t border-p900 bg-p950 opacity-0 shadow-2xl transition duration-200 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-data-[open=true]:visible group-data-[open=true]:translate-y-0 group-data-[open=true]:opacity-100">
            <div className="mx-auto grid max-w-6xl grid-cols-12 gap-8 px-4 py-8">
              <div className={hl ? 'col-span-3' : 'col-span-4'}>
                <p className="display text-5xl text-white">{item.label}</p>
                {item.note ? <p className="mt-3 max-w-xs text-mist">{item.note}</p> : null}
                <Link href={wip(item.href)} className="link-arrow mt-5 inline-block !text-pink !decoration-p500">{seeAllText} {item.label.toLowerCase()}</Link>
              </div>
              <ul className={`${hl ? 'col-span-5 grid-cols-1' : 'col-span-8 grid-cols-2'} grid gap-x-6 gap-y-1`}>
                {item.children!.map((c) => (
                  <li key={c.href + c.label}>
                    <ChildLink c={c} here={here(c.href)} className={`group/link flex items-start justify-between gap-3 rounded-xl px-3 py-3 text-white no-underline hover:bg-p900 ${here(c.href) ? 'bg-p900 shadow-[inset_3px_0_0_var(--color-pink)]' : ''}`}>
                      <span><span className="block font-bold">{c.label}{here(c.href) ? <span className="ml-2 text-xs font-normal text-pink">{hereText}</span> : null}</span>{c.note ? <span className="block text-sm text-mist">{c.note}</span> : null}</span>
                      <ArrowRight aria-hidden className="mt-1 h-4 w-4 shrink-0 -translate-x-1 text-pink opacity-0 transition group-hover/link:translate-x-0 group-hover/link:opacity-100" />
                    </ChildLink>
                  </li>
                ))}
              </ul>
              {hl ? (
                <aside className="col-span-4 self-start rounded-2xl bg-p900 p-6">
                  {hl.eyebrow ? <p className="eyebrow !text-pink">{hl.eyebrow}</p> : null}
                  {hl.title ? <p className="display mt-2 text-4xl leading-[.95] text-white">{hl.title}</p> : null}
                  {hl.body ? <p className="mt-3 text-mist">{hl.body}</p> : null}
                  {hl.url && hl.linkText ? <Link href={wip(hl.url)} className="link-arrow mt-4 inline-block !text-pink !decoration-p500">{hl.linkText}</Link> : null}
                </aside>
              ) : null}
            </div>
          </div>
        </div>
        );
      })}
    </nav>
  );
}
