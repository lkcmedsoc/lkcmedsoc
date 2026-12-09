import type { Metadata } from 'next';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';
import { base, event, faq } from '../data';
import { Heading, SymBody, SymHero, Toggles } from '../parts';

export const metadata: Metadata = { title: 'FAQs & contact · Research Symposium 2027' };
export const revalidate = 300;

export default async function SymposiumFaq() {
  const designed = await plasmicData(base + '/faq');
  if (designed) return <PlasmicView data={designed} />;
  return (
    <>
      <SymHero here="/faq" title="FAQs & contact" />
      <SymBody>
        <div>
          <Heading title="Frequently asked questions" />
          <div className="mt-6"><Toggles items={faq.map(([q, a]) => [q, <p key={q}>{a}</p>])} /></div>
        </div>
        <div>
          <Heading title="Contact the organising committee" />
          <p className="mt-4 text-lg">{event.email ? <a className="link-arrow" href={'mailto:' + event.email}>{event.email}</a> : 'Contact details will be announced.'}</p>
        </div>
      </SymBody>
    </>
  );
}
