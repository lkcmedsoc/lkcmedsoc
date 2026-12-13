import Link from 'next/link';
import { plasmicExact, PlasmicView } from '@/lib/plasmic-page';

// A page designed in Plasmic with the path /404 replaces this one (the response is still a 404).
export default async function NotFound() {
  const designed = await plasmicExact('/404');
  if (designed) return <PlasmicView data={designed} />;
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 text-center">
      <h1 className="display text-5xl">Page not found</h1>
      <p className="mt-4 text-muted">That address does not exist (any more). Try the menu above, or go <Link className="underline" href="/">home</Link>.</p>
    </div>
  );
}
