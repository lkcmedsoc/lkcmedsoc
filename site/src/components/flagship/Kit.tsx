import Link from 'next/link';
import { flagshipHref, seriesYears, type FlagshipMeta } from '@/lib/flagship';
import { themeVars, type FlagshipTheme } from './theme';

// The event kit: the pieces every flagship event page is built from. Event folders use these and write no CSS of their own.
// Colours come from the event's theme (theme.ts) through CSS variables, so the same pieces look like each event.
// Guide: EVENT-PAGES.md in the site folder.

export type Tab = [path: string, label: string];

/**
 * The whole page: themed hero (trail, logo, title, intro, buttons), the event's tabs, then the body.
 * `here` is this page's tab path ('' for the overview).
 */
export function EventShell({ meta, theme, tabs, here, title, intro, actions, children }: {
  meta: FlagshipMeta; theme: FlagshipTheme; tabs: Tab[]; here: string; title?: string; intro?: string; actions?: React.ReactNode; children: React.ReactNode;
}) {
  const base = flagshipHref(meta);
  const tab = tabs.find(([p]) => p === here);
  const heading = title ?? (here ? tab?.[1] ?? meta.title : meta.title);
  return (
    <div style={themeVars(theme)}>
      {theme.font?.href ? <link rel="stylesheet" href={theme.font.href} precedence="default" /> : null}
      <section className="band relative overflow-hidden text-white" style={{ zIndex: 30, background: 'var(--ev-dark)' }}>
        {theme.heroImage ? <img src={theme.heroImage} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[.18]" /> : null}
        <div className="relative mx-auto max-w-6xl px-4">
          <nav aria-label="Breadcrumb" className="text-sm font-bold text-white/70">
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <li><Link href="/events" className="no-underline hover:text-white">Events</Link></li>
              <li aria-hidden>›</li>
              <li>{here ? <Link href={base} className="no-underline hover:text-white">{meta.title}</Link> : <span aria-current="page" className="text-white">{meta.title}</span>}</li>
              {here ? <><li aria-hidden>›</li><li><span aria-current="page" className="text-white">{tab?.[1] ?? heading}</span></li></> : null}
            </ol>
          </nav>
          {theme.logo ? (
            <div className="mt-6 inline-flex rounded-lg bg-white px-4 py-3">
              <img src={theme.logo} alt={theme.logoAlt ?? ''} className="h-10 w-auto max-w-full md:h-12" />
            </div>
          ) : null}
          <h1 className="hero-title mt-6 max-w-4xl text-white !text-[clamp(3rem,9vw,7rem)]">{heading}</h1>
          {intro ? <p className="mt-4 max-w-2xl text-lg text-white/85 md:text-xl">{intro}</p> : null}
          {actions ? <div className="mt-6 flex flex-wrap gap-3">{actions}</div> : null}
        </div>
      </section>
      <section className="band band-last" style={{ zIndex: 10, background: 'var(--ev-surface)' }}>
        <div className="mx-auto max-w-6xl px-4">
          <EventTabs base={base} tabs={tabs} here={here} label={meta.title} />
          <div className="mt-10 space-y-14 [&_.h-xl]:text-[var(--ev-accent)] [&_.link-arrow]:text-[var(--ev-accent)]">{children}</div>
        </div>
      </section>
    </div>
  );
}

/** The event's own pages, as pills. On a phone they scroll sideways instead of wrapping. */
function EventTabs({ base, tabs, here, label }: { base: string; tabs: Tab[]; here: string; label: string }) {
  if (tabs.length < 2) return null;
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex w-max gap-2">
        {tabs.map(([p, l]) => {
          const on = p === here;
          return (
            <li key={p}>
              <Link href={base + p} aria-current={on ? 'page' : undefined}
                className={`press block whitespace-nowrap rounded-full border px-4 py-2 text-sm font-bold no-underline ${on ? 'border-[var(--ev-accent)] bg-[var(--ev-accent)] text-white' : 'border-line bg-white text-[var(--ev-accent)] hover:border-[var(--ev-accent)]'}`}>
                {l}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Section heading, with an optional small label above and a line of text below. */
export function Heading({ eyebrow, title, children, level = 2 }: { eyebrow?: string; title: string; children?: React.ReactNode; level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <div>
      {eyebrow ? <p className="eyebrow !text-[var(--ev-accent)] opacity-80">{eyebrow}</p> : null}
      <H className={`${level === 2 ? 'h-xl' : 'display text-4xl'} text-[var(--ev-accent)] ${eyebrow ? 'mt-2' : ''}`}>{title}</H>
      {children ? <div className="mt-4 max-w-2xl text-lg text-muted">{children}</div> : null}
    </div>
  );
}

/** A button. `hero` for the main one on the dark hero, `ghost` for a second one there; otherwise a solid accent button. */
export function Button({ href, children, look = 'solid' }: { href: string; children: React.ReactNode; look?: 'solid' | 'hero' | 'ghost' }) {
  const ext = /^https?:/.test(href);
  const cls = look === 'hero' ? 'bg-[var(--ev-highlight)] text-[var(--ev-on-highlight)] hover:brightness-105'
    : look === 'ghost' ? 'border border-white/50 text-white hover:border-white'
    : 'bg-[var(--ev-accent)] text-white hover:brightness-110';
  const props = { className: `press inline-block rounded-full px-6 py-3 font-bold no-underline ${cls}` };
  return ext ? <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a> : <Link href={href} {...props}>{children}</Link>;
}

/** Date, time and venue (or any short facts) in a row of white boxes. */
export function Facts({ items }: { items: [label: string, value: string][] }) {
  return (
    <dl className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
      {items.map(([k, v]) => (
        <div key={k} className="bg-white p-5">
          <dt className="eyebrow !text-[var(--ev-accent)] opacity-80">{k}</dt>
          <dd className="mt-1 text-lg font-bold text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A coloured panel for a call to action (call for abstracts, sign-ups). */
export function Callout({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl p-8 text-white md:p-12" style={{ background: 'var(--ev-dark)' }}>
      {eyebrow ? <p className="eyebrow !text-white/70">{eyebrow}</p> : null}
      <h2 className="h-xl mt-2 !text-white">{title}</h2>
      {children ? <div className="mt-4 max-w-2xl text-lg text-white/85 [&_a:not(.press)]:text-white">{children}</div> : null}
    </div>
  );
}

/** Cards that link somewhere (other pages of the event, resources). */
export function LinkCards({ items }: { items: { href: string; title: string; text?: string }[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {items.map((c) => (
        <Link key={c.href} href={c.href} className="lift row-link block rounded-xl bg-white p-6 no-underline">
          <span className="row-title display block text-3xl text-[var(--ev-accent)]">{c.title}</span>
          {c.text ? <span className="mt-2 block text-muted">{c.text}</span> : null}
          <span className="mt-4 inline-block font-bold text-[var(--ev-accent)]">Open <span className="row-arrow inline-block">→</span></span>
        </Link>
      ))}
    </div>
  );
}

/** Short labels in white boxes (topics, categories, tracks). */
export function Chips({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
      {items.map((c) => <li key={c} className="rounded-xl border border-line bg-white p-5 font-bold text-[var(--ev-accent)]">{c}</li>)}
    </ul>
  );
}

/** A person with a photo: speakers, judges, guests. */
export function Person({ photo, name, role, title, bio }: { photo?: string; name: string; role?: string; title?: string; bio?: string[] }) {
  return (
    <article className="grid items-start gap-8 md:grid-cols-[280px_1fr]">
      {photo ? <img src={photo} alt={name} className="aspect-[3/4] w-full max-w-[280px] rounded-xl object-cover object-top" /> : <div className="hidden md:block" />}
      <div>
        <Heading eyebrow={role} title={name} />
        {title ? <p className="mt-4 font-bold text-ink">{title}</p> : null}
        {bio?.length ? <div className="mt-4 max-w-3xl space-y-3">{bio.map((p, i) => <p key={i}>{p}</p>)}</div> : null}
      </div>
    </article>
  );
}

/** A two-column table: a running order, prizes, fees. */
export function Schedule({ rows, head = ['Time', 'Session'] }: { rows: [string, string][]; head?: [string, string] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full max-w-3xl border-collapse overflow-hidden rounded-xl bg-white text-left">
        <thead><tr className="text-white" style={{ background: 'var(--ev-accent)' }}><th scope="col" className="px-5 py-3">{head[0]}</th><th scope="col" className="px-5 py-3">{head[1]}</th></tr></thead>
        <tbody>
          {rows.map(([a, b]) => <tr key={a + b} className="border-t border-line"><th scope="row" className="whitespace-nowrap px-5 py-3 font-bold text-[var(--ev-accent)]">{a}</th><td className="px-5 py-3">{b}</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}

/** Fold-out questions or guidance. Answers can be plain text or small bits of JSX (lists, links). */
export function Toggles({ items }: { items: [question: string, answer: React.ReactNode][] }) {
  return (
    <div className="prose-lkc !max-w-3xl border-t border-line">
      {items.map(([q, a]) => (
        <details key={q} className="blk-toggle border-b border-line">
          <summary className="text-[var(--ev-accent)]">{q}</summary>
          <div className="pb-4 [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mt-2 [&_ul]:list-disc">{typeof a === 'string' ? <p>{a}</p> : a}</div>
        </details>
      ))}
    </div>
  );
}

/** A Microsoft or Google Form, embedded, with a way out to a new tab (forms often ask for a sign-in the frame cannot show). */
export function FormEmbed({ url, title, openUrl }: { url: string; title: string; openUrl?: string }) {
  return (
    <div className="space-y-3">
      <a className="link-arrow" href={openUrl ?? url.replace('&embed=true', '')} target="_blank" rel="noopener noreferrer">Open the form in a new tab ↗</a>
      <iframe src={url} title={title} loading="lazy" allowFullScreen className="h-[900px] w-full rounded-xl border border-line bg-white" />
    </div>
  );
}

/** Photos in a grid, each opening full size. */
export function Gallery({ items }: { items: { src: string; caption: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {items.map((g) => (
        <figure key={g.src}>
          <a href={g.src} className="block overflow-hidden rounded-lg"><img loading="lazy" src={g.src} alt={g.caption} className="aspect-square w-full object-cover" /></a>
          <figcaption className="mt-1 text-sm text-muted">{g.caption}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Links to the other years of a recurring event. Shows nothing for a first edition. */
export function OtherYears({ meta }: { meta: FlagshipMeta }) {
  const others = seriesYears(meta.series).filter((m) => m.slug !== meta.slug);
  if (!others.length) return null;
  return (
    <p className="text-muted">
      Other years:{' '}
      {others.map((m, i) => <span key={m.slug}>{i ? ' · ' : ''}<Link className="link-arrow" href={flagshipHref(m)}>{m.title}</Link></span>)}
    </p>
  );
}
