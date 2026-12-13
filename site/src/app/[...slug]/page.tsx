import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPageRendered } from '@/lib/content';
import { plasmicExact, PlasmicView } from '@/lib/plasmic-page';

type Props = { params: Promise<{ slug: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getPageRendered((await params).slug.join('/'));
  return { title: page?.title ?? 'Page' };
}

// Words for these pages live in /content/*.md (TinaCMS will edit those same files).
// Any page designed in Plasmic at this exact address (/privacy, /contact, a brand-new page) is shown instead of the Markdown one.
export default async function ContentPage({ params }: Props) {
  const slug = (await params).slug.join('/');
  const designed = await plasmicExact(`/${slug}`);
  if (designed) return <PlasmicView data={designed} />;
  const page = await getPageRendered(slug);
  if (!page) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="display text-5xl">{page.title}</h1>
      <div className="prose-lkc mt-6" dangerouslySetInnerHTML={{ __html: page.html }} />
    </article>
  );
}
