'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { browserClient } from '@/lib/supabase';
import { normalise, type Post } from '@/lib/posts';
import { postDate } from '@/lib/dates';
import { useHubSeed } from '@/components/hubs/HubSeed';
import { cn } from '@/lib/utils';

/**
 * The home hero: a full-width photo from the latest news, slowly changing, with your own headline and buttons over it (put them in the slot) and a small card
 * for the story shown. Photos that fail to load are skipped. With reduced motion, or one story, it stays on the first.
 */
export default function HeroSpotlight({ children, className = '', seconds = 8, label = 'Latest news', readText = 'Read the story', stories = 5 }: { children?: ReactNode; className?: string; seconds?: number; label?: string; readText?: string; stories?: number }) {
  const seed = useHubSeed();
  const [posts, setPosts] = useState<Post[] | null>(seed?.posts ?? null);
  const [broken, setBroken] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (posts) return;
    let off = false;
    void (async () => {
      try {
        const r = await browserClient().schema('activities').rpc('public_posts', { p_limit: 20, p_offset: 0, p_category: null, p_activity: null });
        if (!off && !r.error) setPosts(((((r.data as { items?: unknown[] } | null)?.items) ?? []) as unknown[]).map(normalise));
      } catch { /* the hero stays plain plum */ }
    })();
    return () => { off = true; };
  }, [posts]);
  const list = (posts ?? []).filter((p) => p.cover && !broken.includes(p.slug)).slice(0, Math.min(10, Math.max(1, stories || 5)));
  useEffect(() => {
    if (list.length < 2 || paused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') setI((n) => (n + 1) % list.length); }, Math.max(3, seconds) * 1000);
    return () => clearInterval(t);
  }, [list.length, paused, seconds]);
  const active = list.length ? i % list.length : 0;
  const story = list[active];
  return (
    <section className={cn('relative isolate overflow-hidden bg-[#1d0f1b] pt-28 text-white', className)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {list.map((p, k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.slug} src={p.cover} alt="" onError={() => setBroken((b) => [...b, p.slug])} className="absolute inset-0 -z-20 size-full object-cover transition-opacity duration-[1400ms] ease-in-out motion-reduce:transition-none" style={{ opacity: k === active ? 1 : 0 }} />
      ))}
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#2a0628]/95 via-[#2a0628]/70 to-[#2a0628]/20" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1d0f1b]/90 via-transparent to-transparent" />
      {/* the foot of the photo melts into the plum band that follows (the stats band: #2a0628) */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-56" style={{ background: 'linear-gradient(to bottom, rgba(42,6,40,0), #2a0628)' }} />
      <div className="mx-auto flex min-h-[34rem] max-w-6xl flex-col justify-between gap-12 px-4 pb-8">
        <div className="hero-slot max-w-3xl">{children}</div>
        {story ? (
          <div className="flex items-end justify-between gap-6 self-stretch max-md:flex-col max-md:items-stretch">
            <ul className="flex gap-2 max-md:order-2" aria-label="Choose a story">
              {list.map((p, k) => (
                <li key={p.slug}><button type="button" aria-label={`Show ${p.title}`} aria-current={k === active} onClick={() => setI(k)} className={cn('h-1.5 cursor-pointer rounded-full transition-all duration-500', k === active ? 'w-10 bg-pink' : 'w-5 bg-white/40 hover:bg-white/70')} /></li>
              ))}
            </ul>
            <Link href={`/gazette/${story.slug}`} className="no-fx group w-full max-w-md rounded-xl bg-black/35 p-4 ring-1 ring-white/15 backdrop-blur-sm">
              <span className="text-xs font-bold tracking-[.08em] text-pink uppercase">{label} · {story.category} · {postDate(story.published_at)}</span>
              <span className="mt-1 block text-xl leading-snug font-bold text-balance">{story.title}</span>
              <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-pink">{readText}<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
