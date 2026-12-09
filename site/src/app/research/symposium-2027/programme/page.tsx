import type { Metadata } from 'next';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';
import { base, schedule, speakers } from '../data';
import { Details, Heading, SymBody, SymHero } from '../parts';

export const metadata: Metadata = { title: 'Programme & speakers · Research Symposium 2027' };
export const revalidate = 300;

export default async function SymposiumProgramme() {
  const designed = await plasmicData(base + '/programme');
  if (designed) return <PlasmicView data={designed} />;
  return (
    <>
      <SymHero here="/programme" title="Programme & speakers" intro="Meet our invited speakers for 2027." />
      <SymBody>
        <Details />

        {speakers.map((s) => (
          <article key={s.name} className="grid items-start gap-8 md:grid-cols-[280px_1fr]">
            <img src={s.photo} alt={s.name} className="aspect-[3/4] w-full max-w-[280px] rounded-xl object-cover object-top" />
            <div>
              <Heading eyebrow={s.role} title={s.name} />
              <p className="mt-4 font-bold text-p900">{s.title}</p>
              <div className="mt-4 max-w-3xl space-y-3">{s.bio.map((p, i) => <p key={i}>{p}</p>)}</div>
            </div>
          </article>
        ))}

        <div>
          <Heading title="Programme">All times are Singapore time (SGT).</Heading>
          <table className="mt-6 w-full max-w-3xl border-collapse overflow-hidden rounded-xl bg-white text-left">
            <thead><tr className="bg-p900 text-white"><th scope="col" className="px-5 py-3">Time</th><th scope="col" className="px-5 py-3">Session</th></tr></thead>
            <tbody>
              {schedule.map(([time, session]) => (
                <tr key={time} className="border-t border-line"><th scope="row" className="whitespace-nowrap px-5 py-3 font-bold text-p900">{time}</th><td className="px-5 py-3">{session}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4"><a className="link-arrow" href="/symposium/programme.pdf" download>Download the programme (PDF)</a></p>
        </div>
      </SymBody>
    </>
  );
}
