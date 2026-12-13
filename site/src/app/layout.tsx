import type { Metadata } from 'next';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { SITE } from '@/lib/site';
import { getBodies, groupsOf, slugify } from '@/lib/records';
import { PlasmicOr } from '@/lib/plasmic-page';
import HideOnHost from '@/components/HideOnHost';
import ProseLightbox from '@/components/ProseLightbox';
import ScrollToTop from '@/components/ScrollToTop';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} · Students' Medical Society`, template: `%s · ${SITE.name}` },
  description: 'The student organisation representing all medical students at LKCMedicine.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Committees become the Student Groups menu; every CCA becomes a search result with its own page.
  const bodies = await getBodies().catch(() => []);
  const gs = groupsOf(bodies);
  const groups = gs.map((g) => ({ label: g.title, href: `/about/committee/${g.slug}` }));
  const index = gs.flatMap((g) => g.ccas.map((c) => ({ label: c.name, href: `/student-groups/${g.slug}/${slugify(c.name)}`, kind: 'CCA', hint: g.title })));
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <div className="site-chrome"><HideOnHost><PlasmicOr lookup="Header"><Header index={index} groups={groups} /></PlasmicOr></HideOnHost></div>
        <main className="flex-1">{children}</main>
        <div className="site-chrome"><HideOnHost><PlasmicOr lookup="Footer"><Footer /></PlasmicOr></HideOnHost></div>
        <ProseLightbox />
        <ScrollToTop />
      </body>
    </html>
  );
}
