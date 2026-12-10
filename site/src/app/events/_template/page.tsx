import type { Metadata } from 'next';
import { flagshipHref } from '@/lib/flagship';
import { Button, EventShell, Facts, Heading, LinkCards, OtherYears, Toggles } from '@/components/flagship/Kit';
import { event, faq, meta, tabs, theme } from './data';

// TEMPLATE overview page. Build pages only from the pieces in @/components/flagship/Kit, in any order:
// Heading, Button, Facts, Callout, LinkCards, Chips, Person, Schedule, Toggles, FormEmbed, Gallery, OtherYears.
// Simple Tailwind for layout (grid, gap, space-y) is fine. No CSS files, no <style>, no colours of your own: colours come from the theme in data.ts.

export const metadata: Metadata = { title: meta.title, description: meta.blurb };

const base = flagshipHref(meta);

export default function Overview() {
  const signUp = event.activityId ? `/events/${event.activityId}` : event.formUrl;
  return (
    <EventShell meta={meta} theme={theme} tabs={tabs} here="" intro={meta.blurb}
      actions={signUp ? <Button look="hero" href={signUp}>Sign up →</Button> : null}>
      <Facts items={[['Date', event.date], ['Time', event.time], ['Venue', event.venue]]} />

      <Heading eyebrow="About" title="What it is">
        <p>Two or three sentences about the event.</p>
      </Heading>

      <div className="space-y-6">
        <Heading title="Find out more" />
        <LinkCards items={[{ href: base + '/details', title: 'Details', text: 'Everything you need to know.' }]} />
      </div>

      <div className="space-y-6">
        <Heading title="Questions" />
        <Toggles items={faq} />
      </div>

      <OtherYears meta={meta} />
    </EventShell>
  );
}
