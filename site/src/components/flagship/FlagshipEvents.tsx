import Link from 'next/link';
import { currentFlagships, flagshipHref, pastFlagships } from '@/lib/flagship';

// The flagship events strip on /events: big events with their own pages. "current" lists those coming up or on now; "past" the ones
// that are over (their pages stay as the record). Shows nothing when the list is empty. Also in Plasmic's Add menu.
export default function FlagshipEvents({ show = 'current', title, className = '' }: { show?: 'current' | 'past'; title?: string; className?: string }) {
  const items = show === 'past' ? pastFlagships() : currentFlagships();
  if (!items.length) return null;
  const heading = title ?? (show === 'past' ? 'Past flagship events' : 'Flagship events');
  return (
    <section className={className} aria-label={heading}>
      <h2 className={show === 'past' ? 'display text-3xl text-p900' : 'h-xl text-p900'}>{heading}</h2>
      <div className={`mt-6 grid gap-4 ${show === 'past' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-2'}`}>
        {items.map((m) => (
          <Link key={m.slug} href={flagshipHref(m)} className="lift row-link flex flex-col overflow-hidden rounded-xl bg-white no-underline">
            {m.image && show === 'current' ? <span className="block overflow-hidden"><img src={m.image} alt="" className="aspect-[16/7] w-full object-cover" /></span> : null}
            <span className="flex flex-1 flex-col p-6">
              <span className="eyebrow">{m.dateText}{m.venue && show === 'current' ? ` · ${m.venue}` : ''}</span>
              <span className={`row-title display mt-2 block text-p900 ${show === 'past' ? 'text-2xl' : 'text-4xl'}`}>{m.title}</span>
              {show === 'current' ? <span className="mt-2 block text-muted">{m.blurb}</span> : null}
              <span className="mt-4 inline-block font-bold text-p500">{show === 'past' ? 'See what happened' : 'Find out more'} <span className="row-arrow inline-block">→</span></span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
