import type { Metadata } from 'next';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';
import { base, event, rsvpUrl } from '../data';
import { Details, FormEmbed, Heading, SymBody, SymHero } from '../parts';

export const metadata: Metadata = { title: 'Registration · Research Symposium 2027' };
export const revalidate = 300;

export default async function SymposiumRegistration() {
  const designed = await plasmicData(base + '/registration');
  if (designed) return <PlasmicView data={designed} />;
  return (
    <>
      <SymHero here="/registration" title="Registration" intro="Join us at the 2nd Research Symposium." />
      <SymBody>
        <Details />
        {rsvpUrl ? (
          <div>
            <Heading title="Register">Sign up on LKCMedSoc Activities. Guests without an LKCMedSoc account can sign up too, and everyone gets a QR code for check-in on the day.</Heading>
            <a href={rsvpUrl} className="press mt-6 inline-block rounded-full bg-p900 px-6 py-3 font-bold text-white no-underline hover:bg-p500">Register on Activities ↗</a>
          </div>
        ) : (
          <div>
            <Heading title="Register" />
            <div className="mt-6"><FormEmbed url={event.registrationUrl} title="Research Symposium 2027 registration" /></div>
          </div>
        )}
      </SymBody>
    </>
  );
}
