import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Work in progress', robots: { index: false, follow: false } };

export default function WorkInProgress() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-24 text-center">
      <p className="eyebrow">Coming soon</p>
      <h1 className="display mt-3 text-6xl">Work in progress</h1>
      <p className="mt-4 text-muted">This part of the LKCMedSoc site is still being built. Check back soon.</p>
      <p className="mt-8"><a className="underline" href="https://inventory.lkcmedsoc.com">Go to Inventory</a> · <Link className="underline" href="/work-in-progress">Refresh</Link></p>
    </div>
  );
}
