'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase';
import { normalise, type Post } from '@/lib/posts';
import { postDate } from '@/lib/dates';
import { useHubSeed } from '@/components/hubs/HubSeed';
import { cn } from '@/lib/utils';

const ANGLES = [-9, -4.5, 0, 4.5, 9];
const LIFT = [26, 8, 0, 8, 26];

/** A fan of photo cards for the home hero: recent Gazette stories that have a photo, so the first thing people see is students. Fans open once on load; each card straightens and rises on hover. Phones get a swipeable row. */
export default function HeroPhotoFan({ count = 5, className = '' }: { count?: number; className?: string }) {
  const seed = useHubSeed();
  const [posts, setPosts] = useState<Post[] | null>(seed?.posts ?? null);
  const [broken, setBroken] = useState<string[]>([]); // photos that fail to load drop out, so the fan never shows a broken picture
  useEffect(() => {
    if (posts) return;
    let off = false;
    void (async () => {
      try {
        const r = await browserClient().schema('activities').rpc('public_posts', { p_limit: 20, p_offset: 0, p_category: null, p_activity: null });
        if (!off && !r.error) setPosts(((((r.data as { items?: unknown[] } | null)?.items) ?? []) as unknown[]).map(normalise));
      } catch { /* the hero simply shows no photos */ }
    })();
    return () => { off = true; };
  }, [posts]);
  const cards = (posts ?? []).filter((p) => p.cover && !broken.includes(p.slug)).slice(0, Math.min(5, Math.max(3, count || 5)));
  if (cards.length < 3) return null;
  const mid = (cards.length - 1) / 2;
  return (
    <>
      <style>{`@keyframes fan-open{from{opacity:0;transform:translateY(40px) rotate(0deg) scale(.94)}to{opacity:1;transform:translateY(var(--ly)) rotate(var(--rot)) scale(1)}} .fan-card{animation:fan-open .9s cubic-bezier(.23,1,.32,1) both;transform:translateY(var(--ly)) rotate(var(--rot))} @media (prefers-reduced-motion:reduce){.fan-card{animation:none}}`}</style>
      <ul className={cn('-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:justify-between md:overflow-visible md:px-0 md:pb-8', className)}>
        {cards.map((e, i) => {
          const off = i - mid;
          return (
            <li key={e.slug} className="shrink-0 snap-center md:hover:z-10" style={{ zIndex: 10 - Math.abs(Math.round(off)) }}>
              <Link
                href={`/gazette/${e.slug}`}
                className="fan-card no-fx group relative isolate block h-80 w-52 overflow-hidden rounded-2xl bg-p900 shadow-[0_24px_40px_-20px_rgb(0_0_0/.7)] ring-1 ring-white/15 transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(.23,1,.32,1)] md:h-[21rem] md:w-52 md:hover:!-translate-y-3 md:hover:!rotate-0 md:hover:shadow-[0_34px_50px -18px rgb(0_0_0/.8)]"
                style={{ ['--rot' as string]: `${ANGLES[Math.round(off + 2)] ?? off * 4.5}deg`, ['--ly' as string]: `${LIFT[Math.round(off + 2)] ?? Math.abs(off) * 10}px`, animationDelay: `${i * 90}ms` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={e.cover} alt="" onError={() => setBroken((b) => [...b, e.slug])} className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-700 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-105" />
                <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1d0f1b]/90 via-[#1d0f1b]/20 to-transparent" />
                <span className="absolute top-3 left-3 rounded-full bg-white px-2.5 py-1 text-xs font-bold tracking-[.06em] uppercase" style={{ color: '#4d0a49' }}>{postDate(e.published_at)}</span>
                <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 text-white">
                  <span className="text-xs font-bold tracking-[.08em] uppercase text-pink">{e.bodyName || e.category}</span>
                  <span className="font-display text-2xl leading-[.95] uppercase">{e.title}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
