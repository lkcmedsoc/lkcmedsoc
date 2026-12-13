'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { fetchBodies } from '@/lib/records-client';
import { slugify, type Body } from '@/lib/records';
import { useHubSeed } from '@/components/hubs/HubSeed';
import { cn } from '@/lib/utils';

/** Every house as a tall photo panel with its colour along the foot. Hover (or focus) opens one to show its name and a link; on phones they sit in a swipeable row. */
export default function HouseStrip({ linkText = 'Meet the house', className = '' }: { linkText?: string; className?: string }) {
  const seed = useHubSeed();
  const [bodies, setBodies] = useState<Body[] | null>(seed?.bodies ?? null);
  useEffect(() => { if (!bodies) void fetchBodies().then(setBodies).catch(() => setBodies([])); }, [bodies]);
  const houses = (bodies ?? []).filter((b) => b.level === 'House' && b.status === 'Active').sort((a, b) => a.name.localeCompare(b.name));
  if (!houses.length) return null;
  return (
    <ul className={cn('-mx-4 flex h-[26rem] snap-x gap-2 overflow-x-auto px-4 md:mx-0 md:overflow-visible md:px-0', className)}>
      {houses.map((h) => (
        <li key={h.name} className="flex min-w-0 shrink-0 snap-center max-md:w-56 md:flex-1 md:transition-[flex-grow] md:duration-700 md:ease-[cubic-bezier(.23,1,.32,1)] md:hover:flex-[5] md:has-[:focus-visible]:flex-[5]">
          <Link href={`/about/house-system/${slugify(h.name)}`} className="no-fx group relative isolate flex w-full min-w-0 flex-col justify-end overflow-hidden rounded-2xl bg-p900">
            {h.header
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={h.header} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-700 group-hover:scale-105" />
              : null}
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1d0f1b]/95 via-[#1d0f1b]/35 to-[#1d0f1b]/10" />
            <span className="flex flex-col gap-2 p-4">
              <span className="font-display text-2xl leading-[.95] whitespace-nowrap text-white uppercase self-start max-md:text-3xl md:rotate-180 md:[writing-mode:vertical-rl] md:transition-all md:duration-500 md:group-hover:rotate-0 md:group-hover:[writing-mode:horizontal-tb] md:group-hover:text-3xl md:group-focus-visible:rotate-0 md:group-focus-visible:[writing-mode:horizontal-tb]">{h.name}</span>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold whitespace-nowrap text-pink max-md:inline-flex md:hidden md:group-hover:inline-flex md:group-focus-visible:inline-flex">{linkText}<ArrowRight className="size-4" /></span>
            </span>
            <span aria-hidden className="h-1.5 w-full" style={{ background: h.color || '#fff' }} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
