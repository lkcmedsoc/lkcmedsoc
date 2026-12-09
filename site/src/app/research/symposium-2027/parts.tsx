import Link from 'next/link';
import PageHero from '@/components/blocks/PageHero';
import { base, event, tabs } from './data';

// Shared pieces of the coded symposium pages. A page designed in Plasmic at the same path replaces the whole coded page (see each page.tsx).

/** The dark site hero, with the symposium's own page tabs under it. */
export function SymHero({ here, title, intro, children }: { here: string; title: string; intro?: string; children?: React.ReactNode }) {
  return (
    <>
      <PageHero title={title} intro={intro} back={here ? { label: 'Research Symposium 2027', href: base } : undefined}>{children}</PageHero>
      <nav aria-label="Research Symposium 2027" className="relative z-20 -mt-2 bg-p50">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 pt-6">
          {tabs.map(([url, label]) => {
            const on = url === here;
            return (
              <Link key={url} href={base + url} aria-current={on ? 'page' : undefined}
                className={`press rounded-full border px-4 py-2 text-sm font-bold no-underline ${on ? 'border-p900 bg-p900 text-white' : 'border-line bg-white text-p900 hover:border-p900'}`}>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

/** Pale body band that follows the hero. */
export function SymBody({ children }: { children: React.ReactNode }) {
  return (
    <section className="band band-pale band-last" style={{ zIndex: 10 }}>
      <div className="mx-auto max-w-6xl space-y-14 px-4">{children}</div>
    </section>
  );
}

export function Details() {
  const rows: [string, string][] = [['Date', event.date], ['Time (SGT)', event.time], ['Venue', event.venue]];
  return (
    <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
      {rows.map(([k, v]) => (
        <div key={k} className="bg-white p-5">
          <dt className="eyebrow">{k}</dt>
          <dd className="mt-1 text-lg font-bold text-p900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Heading({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <div>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 className={`h-xl text-p900 ${eyebrow ? 'mt-2' : ''}`}>{title}</h2>
      {children ? <div className="mt-4 max-w-2xl text-lg text-muted">{children}</div> : null}
    </div>
  );
}

/** Pink pill on the dark hero, plum pill on the pale body. */
export function Pill({ href, children, dark = false }: { href: string; children: React.ReactNode; dark?: boolean }) {
  const cls = dark ? 'bg-pink text-p950 hover:bg-white' : 'bg-p900 text-white hover:bg-p500';
  return <Link href={href} className={`press inline-block rounded-full px-6 py-3 font-bold no-underline ${cls}`}>{children}</Link>;
}

/** A Microsoft Form, embedded, with a way out to a new tab (forms often ask for a sign-in the frame cannot show). */
export function FormEmbed({ url, title }: { url: string; title: string }) {
  return (
    <div className="space-y-3">
      <a className="link-arrow" href={url.replace('&embed=true', '')} target="_blank" rel="noopener noreferrer">Open the form in a new tab ↗</a>
      <iframe src={url} title={title} loading="lazy" allowFullScreen className="h-[900px] w-full rounded-xl border border-line bg-white" />
    </div>
  );
}

/** Fold-out questions, in the same style as the toggles on group pages. */
export function Toggles({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="prose-lkc !max-w-3xl border-t border-line">
      {items.map(([q, a]) => (
        <details key={q} className="blk-toggle border-b border-line">
          <summary className="text-p900">{q}</summary>
          <div className="pb-4 [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mt-2 [&_ul]:list-disc">{a}</div>
        </details>
      ))}
    </div>
  );
}
