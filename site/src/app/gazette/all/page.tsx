import type { Metadata } from 'next';
import { plasmicData, PlasmicView } from '@/lib/plasmic-page';
import Listing, { type ListingSP } from '@/components/gazette/Listing';

export const metadata: Metadata = { title: 'Gazette archive' };
export const revalidate = 300;

export default async function ArchivePage({ searchParams }: { searchParams: Promise<ListingSP> }) {
  // A page designed in Plasmic at /gazette/all replaces the coded archive below.
  const designed = await plasmicData('/gazette/all');
  if (designed) return <PlasmicView data={designed} />;
  return <Listing sp={await searchParams} basePath="/gazette/all" />;
}
