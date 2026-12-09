import type { Metadata } from 'next';
import Link from 'next/link';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';
import { base, categories, event, gallery } from './data';
import { Details, Heading, Pill, SymBody, SymHero } from './parts';

export const metadata: Metadata = { title: 'Research Symposium 2027', description: `The ${event.edition} LKCMedSoc Research Symposium, ${event.date}.` };
export const revalidate = 300;

const explore = [
  ['/programme', 'Programme & speakers', 'The running order and our invited speakers.'],
  ['/abstracts', 'Abstract submission', 'Guidelines for both tracks, and the form.'],
  ['/registration', 'Registration', 'Plan your attendance.'],
];

export default async function SymposiumOverview() {
  // A page designed in Plasmic at this path replaces the coded one below.
  const designed = await plasmicData(base);
  if (designed) return <PlasmicView data={designed} />;
  return (
    <>
      <SymHero here="" title="Research Symposium 2027" intro={`${event.edition} · ${event.date}. Share your research, exchange ideas and learn together in an inclusive and supportive space.`}>
        <div className="mt-6 flex flex-wrap gap-3">
          <Pill dark href={base + '/abstracts'}>Submit an abstract →</Pill>
          <Link href={base + '/registration'} className="press inline-block rounded-full border border-p300 px-6 py-3 font-bold text-white no-underline hover:border-white">Register</Link>
        </div>
      </SymHero>
      <SymBody>
        <Details />

        <div className="grid items-center gap-8 md:grid-cols-2">
          <Heading eyebrow="About the event" title="Research starts with curiosity">
            <p>A space to share student research, exchange perspectives and learn from the research community.</p>
            <p className="mt-4"><Link className="link-arrow" href={base + '/programme'}>Meet the speakers</Link></p>
          </Heading>
          <img className="aspect-[4/3] w-full rounded-xl object-cover" src="/symposium/photo-1.webp" alt="Group photograph from the previous symposium" />
        </div>

        <div>
          <Heading eyebrow="Scientific focus" title="Five research categories" />
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {categories.map((c) => <li key={c} className="rounded-xl border border-line bg-white p-5 font-bold text-p900">{c}</li>)}
          </ul>
        </div>

        <div className="rounded-xl bg-p900 p-8 text-white md:p-12">
          <p className="eyebrow eyebrow-light">Call for abstracts</p>
          <h2 className="h-xl mt-2 text-white">Share your research</h2>
          <p className="mt-4 max-w-2xl text-lg text-mist">Submit your abstract by {event.deadline}. We welcome research from both the Scholarly Project and General tracks.</p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Pill dark href={base + '/abstracts'}>Submission guidelines →</Pill>
            <a className="font-bold text-white underline decoration-p300 underline-offset-4" href="/symposium/call-for-abstracts.pdf" target="_blank" rel="noopener noreferrer">Call-for-abstracts poster (PDF)</a>
          </div>
        </div>

        <div>
          <Heading title="Explore the symposium" />
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {explore.map(([url, title, text]) => (
              <Link key={url} href={base + url} className="lift row-link block rounded-xl bg-white p-6 no-underline">
                <span className="display block text-3xl text-p900">{title}</span>
                <span className="mt-2 block text-muted">{text}</span>
                <span className="mt-4 inline-block font-bold text-p500">Explore <span className="row-arrow">→</span></span>
              </Link>
            ))}
          </div>
        </div>

        <div>
          <Heading eyebrow="Looking back" title="Moments from our first symposium" />
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
            {gallery.map((g) => (
              <figure key={g.src}>
                <a href={g.src} className="block overflow-hidden rounded-lg"><img loading="lazy" src={g.src} alt={g.caption} className="aspect-square w-full object-cover" /></a>
                <figcaption className="mt-1 text-sm text-muted">{g.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </SymBody>
    </>
  );
}
