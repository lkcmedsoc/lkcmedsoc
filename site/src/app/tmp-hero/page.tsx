import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import HeroPhotoFan from '@/components/blocks/HeroPhotoFan';
import { getBodies } from '@/lib/records';
import { listPosts, type Post } from '@/lib/posts';

// TEMPORARY: hero options side by side (delete after review).
export const dynamic = 'force-dynamic';

const Label = ({ n, name, note }: { n: string; name: string; note: string }) => (
  <div className="bg-black px-4 py-2 text-sm text-white"><b className="mr-3 rounded bg-pink px-2 py-0.5 text-p950">{n}</b><b>{name}</b> <span className="text-white/60">· {note}</span></div>
);
const Headline = ({ children = null as React.ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-6">
    <h1 className="font-display text-6xl leading-[.88] uppercase text-white md:text-8xl">We are<br />LKCMedSoc</h1>
    <div className="max-w-sm space-y-3">
      <p className="text-xl font-bold text-pink">One of the newest medical schools in the world, and a student body that built itself to match.</p>
      {children}
    </div>
  </div>
);

export default async function P() {
  let posts: Post[] = [];
  try { posts = (await listPosts({ limit: 20 })).items.filter((p) => p.cover); } catch { /* preview only */ }
  const houses = (await getBodies().catch(() => [])).filter((b) => b.level === 'House' && b.status === 'Active').sort((a, b) => a.name.localeCompare(b.name));
  const lead = posts[0]; const rest = posts.slice(1, 6);
  return (
    <div className="bg-p50">
      <div className="h-16" />

      <Label n="1" name="Photo fan" note="Gazette photos fan open; straighten on hover (the one you've seen)" />
      <section className="bg-[#2a0628] pt-12 pb-16"><div className="mx-auto flex max-w-6xl flex-col gap-10 px-4"><Headline /><HeroPhotoFan /></div></section>

      <Label n="2" name="Eight houses" note="Eight panels in the house colours with each house's own photo; hover opens one" />
      <section className="bg-[#2a0628] pt-12 pb-0"><div className="mx-auto flex max-w-6xl flex-col gap-10 px-4"><Headline><p className="text-sm text-mist">Every student belongs to a house for all five years. Meet yours.</p></Headline></div>
        <div className="mx-auto mt-10 flex h-[26rem] max-w-6xl gap-2 px-4 pb-14">
          {houses.map((h) => (
            <Link key={h.name} href={`/about/house-system/${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} className="no-fx group relative isolate flex min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-2xl transition-[flex-grow] duration-700 ease-[cubic-bezier(.23,1,.32,1)] hover:flex-[5]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {h.header ? <img src={h.header} alt="" className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-700 group-hover:scale-105" /> : null}
              <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1d0f1b]/95 via-[#1d0f1b]/35 to-[#1d0f1b]/10" />
              <span className="flex flex-col gap-2 p-4">
                <span className="font-display text-2xl leading-[.95] uppercase whitespace-nowrap text-white [writing-mode:vertical-rl] rotate-180 self-start transition-all duration-500 group-hover:[writing-mode:horizontal-tb] group-hover:rotate-0 group-hover:text-3xl">{h.name}</span>
                <span className="hidden items-center gap-1.5 text-sm font-bold text-pink group-hover:inline-flex whitespace-nowrap">Meet the house<ArrowRight className="size-4" /></span>
              </span>
              <span aria-hidden className="h-1.5 w-full" style={{ background: h.color || '#fff' }} />
            </Link>
          ))}
        </div>
      </section>

      <Label n="3" name="Story spotlight" note="Full-bleed Gazette photo with the headline over it; the next stories as a strip" />
      <section className="relative isolate overflow-hidden bg-[#1d0f1b] pt-28 text-white">
        {lead ? <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={lead.cover} alt="" className="absolute inset-0 -z-10 size-full object-cover" /><span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#2a0628]/95 via-[#2a0628]/70 to-[#2a0628]/20" /><span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1d0f1b]/90 to-transparent" /></> : null}
        <div className="mx-auto flex min-h-[34rem] max-w-6xl flex-col justify-between gap-12 px-4 pb-8">
          <div className="max-w-3xl space-y-6">
            <h1 className="font-display text-6xl leading-[.88] uppercase text-white md:text-9xl">We are<br />LKCMedSoc</h1>
            <p className="max-w-xl text-xl font-bold text-pink">One of the newest medical schools in the world, and a student body that built itself to match.</p>
            <div className="flex flex-wrap gap-3"><Link href="/student-groups" className="no-fx inline-flex items-center gap-2 rounded-full bg-pink px-6 py-3 font-bold text-p950">Find your group<ArrowRight className="size-4" /></Link><Link href="/events" className="no-fx inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-3 font-bold text-white">What is on</Link></div>
          </div>
          {lead ? <Link href={`/gazette/${lead.slug}`} className="no-fx group max-w-md self-end rounded-xl bg-black/35 p-4 backdrop-blur-sm ring-1 ring-white/15"><span className="text-xs font-bold tracking-[.08em] text-pink uppercase">From the Gazette · {lead.category}</span><span className="mt-1 block text-xl font-bold leading-snug">{lead.title}</span><span className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-pink">Read the story<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span></Link> : null}
        </div>
      </section>

      <Label n="4" name="Photo mosaic" note="Headline on the left, a mosaic of real photos on the right" />
      <section className="bg-[#2a0628] py-16 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 lg:grid-cols-[1fr_1.15fr]">
          <div className="space-y-6">
            <h1 className="font-display text-6xl leading-[.88] uppercase text-white md:text-8xl">We are<br />LKCMedSoc</h1>
            <p className="max-w-md text-xl font-bold text-pink">One of the newest medical schools in the world, and a student body that built itself to match.</p>
            <p className="max-w-md text-mist">The student body for every LKCMedicine medical student: 52 student groups, five houses and a calendar built by students.</p>
            <Link href="/student-groups" className="no-fx inline-flex items-center gap-2 rounded-full bg-pink px-6 py-3 font-bold text-p950">Find your group<ArrowRight className="size-4" /></Link>
          </div>
          <div className="grid h-[28rem] grid-cols-6 grid-rows-6 gap-2.5">
            {rest.slice(0, 5).map((p, i) => {
              const spans = ['col-span-3 row-span-4', 'col-span-3 row-span-2', 'col-span-3 row-span-2', 'col-span-2 row-span-2', 'col-span-4 row-span-2'][i];
              return <Link key={p.slug} href={`/gazette/${p.slug}`} className={`no-fx group relative overflow-hidden rounded-2xl ${spans}`}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.cover} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[cubic-bezier(.23,1,.32,1)] group-hover:scale-105" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#1d0f1b]/80 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" /><span className="absolute inset-x-0 bottom-0 p-3 text-sm font-bold leading-tight opacity-0 transition-opacity duration-300 group-hover:opacity-100">{p.title}</span></Link>;
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
