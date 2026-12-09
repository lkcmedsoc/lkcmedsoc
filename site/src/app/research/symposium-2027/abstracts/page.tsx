import type { Metadata } from 'next';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';
import { base, categories, event } from '../data';
import { FormEmbed, Heading, SymBody, SymHero, Toggles } from '../parts';

export const metadata: Metadata = { title: 'Call for abstracts · Research Symposium 2027' };
export const revalidate = 300;

const guidance: [string, React.ReactNode][] = [
  ['Submission tracks', <p key="t">Scholarly Project Track and General Track follow the same submission requirements, selection process and oral or poster presentation formats. Separate prizes will be awarded for each track.</p>],
  ['Abstract categories', <ul key="c">{categories.map((c) => <li key={c}>{c}</li>)}</ul>],
  ['Abstract formatting and structure', <>
    <ul><li>English only; maximum 300 words excluding title, authors and institutional affiliations.</li><li>Times New Roman, 12 pt, 1.15 line spacing.</li><li>Accepted formats: .docx, .doc and .pdf.</li><li>Limit abbreviations and acronyms; define them at first use. No figures.</li></ul>
    <p>Required structure:</p>
    <ol><li>Title</li><li>Lead Author</li><li>Co-author(s)</li><li>Institutional affiliation(s)</li><li>Introduction (including objectives)</li><li>Methods</li><li>Results</li><li>Discussion</li><li>Conclusion and Future Work</li></ol>
  </>],
  ['Title requirements', <p key="ti">Maximum 20 words. Choose a concise, descriptive title, avoid abbreviations and acronyms, and use title case (capitalise major words and the first and last words).</p>],
  ['Accepted study designs', <>
    <ul><li>Original research</li><li>Case reports</li><li>Systematic reviews</li><li>Narrative reviews incorporating a formal methodology section</li></ul>
    <p>General literature reviews without a formal methodology are not accepted.</p>
  </>],
  ['Authorship and supervisor approval', <>
    <p><strong>Lead Author (first author):</strong> Primary contact for symposium communications; verifies approval from all co-authors and funding bodies.</p>
    <p><strong>Senior Author (PI / Supervisor):</strong> Required for every abstract, usually the final author. Responsible for scientific quality and integrity, including freedom from plagiarism, and may be contacted by the committee.</p>
    <p>Written supervisor approval is mandatory: submit a screenshot of an official email or document acknowledging your participation.</p>
    <p>Presenters must be fluent in English and prepared to present and answer questions. The presenting-author eligibility rule is pending clarification by the committee.</p>
  </>],
  ['Abstract template', <p key="tp"><a className="link-arrow" href={event.templateUrl} target="_blank" rel="noopener noreferrer">Open the abstract template ↗</a></p>],
  ['Submission procedure', <>
    <p>Submit the abstract and supporting documentation, including supervisor approval, using the Microsoft Form below by {event.deadline}.</p>
    <p>File name: Abstract_Full Name (e.g. Abstract_John Tan).</p>
  </>],
  ['Abstract selection and presentation', <p key="s">Acceptance or rejection will be communicated by email on {event.decisionDay}. The abstract review committee will allocate accepted abstracts to oral or poster presentations and notify authors of the format. Up to two listed authors may present.</p>],
];

export default async function SymposiumAbstracts() {
  const designed = await plasmicData(base + '/abstracts');
  if (designed) return <PlasmicView data={designed} />;
  return (
    <>
      <SymHero here="/abstracts" title="Call for abstracts" intro={`Submission deadline: ${event.deadline}.`} />
      <SymBody>
        <div className="grid gap-4 sm:grid-cols-2">
          {[['Submission deadline', event.deadlineDay, '23:59 (GMT+8)'], ['Decision notification', event.decisionDay, 'By email']].map(([k, v, s]) => (
            <div key={k} className="rounded-xl bg-white p-6"><p className="eyebrow">{k}</p><p className="display mt-2 text-4xl text-p900">{v}</p><p className="text-muted">{s}</p></div>
          ))}
        </div>

        <div>
          <Heading title="Abstract guidance" />
          <div className="mt-6"><Toggles items={guidance} /></div>
        </div>

        <div>
          <Heading title="Submit your abstract">Review the guidelines and get your supervisor’s approval before submitting.</Heading>
          <div className="mt-6"><FormEmbed url={event.abstractUrl} title="Research Symposium 2027 abstract submission" /></div>
          <p className="mt-4"><a className="link-arrow" href="/symposium/call-for-abstracts.pdf" target="_blank" rel="noopener noreferrer">Call-for-abstracts poster (PDF)</a></p>
        </div>
      </SymBody>
    </>
  );
}
