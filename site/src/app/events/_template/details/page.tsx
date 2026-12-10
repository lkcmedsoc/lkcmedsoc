import type { Metadata } from 'next';
import { EventShell, Heading, Schedule } from '@/components/flagship/Kit';
import { meta, tabs, theme } from '../data';

// TEMPLATE inner page. Copy this folder for each tab in data.ts; `here` must match the tab's path.

export const metadata: Metadata = { title: `Details · ${meta.title}` };

export default function Details() {
  return (
    <EventShell meta={meta} theme={theme} tabs={tabs} here="/details" intro="A line under the title.">
      <div className="space-y-6">
        <Heading title="Running order" />
        <Schedule rows={[['2.00 pm', 'Welcome'], ['2.15 pm', 'First session']]} />
      </div>
    </EventShell>
  );
}
