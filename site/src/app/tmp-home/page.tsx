import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import UpcomingEventCards from '@/components/events/UpcomingEventCards';
import HeroSpotlight from '@/components/blocks/HeroSpotlight';
import RollingNumber from '@/components/blocks/RollingNumber';
import HouseStrip from '@/components/blocks/HouseStrip';
import PostCard from '@/components/PostCard';
import { listPosts, type Post } from '@/lib/posts';
import { getBodies } from '@/lib/records';

// TEMPORARY full-page preview of the home page with the proposed changes (delete after review). Real data, not the Plasmic draft.
export const dynamic = 'force-dynamic';

export default async function P() {
  let posts: Post[] = []; let groupCount = 0; let houseCount = 8;
  try { posts = (await listPosts({ limit: 3 })).items; } catch { /* preview only */ }
  try { const b = await getBodies(); const g = b.filter((x) => (x.level === 'CCA/Project' || x.level === 'Student group') && x.status === 'Active'); groupCount = g.length; houseCount = b.filter((x) => x.level === 'House' && x.status === 'Active').length || 8; } catch { /* preview only */ }
  return (
    <div className="bg-p50">
      <style>{`@keyframes door-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}} .door{animation:door-in .7s cubic-bezier(.23,1,.32,1) both} @media (prefers-reduced-motion:reduce){.door{animation:none}}`}</style>
      {/* HERO: the latest news photo behind the headline */}
      <HeroSpotlight>
        <h1 className="font-display text-6xl leading-[.88] uppercase text-white md:text-9xl">We are<br />LKCMedSoc</h1>
        <p className="mt-6 max-w-xl text-xl font-bold text-pink">One of the newest medical schools in the world, and a student body that built itself to match.</p>
        <p className="mt-3 max-w-xl text-mist">The student body for every LKCMedicine medical student: {groupCount || 52} student groups, {houseCount} houses and a calendar built by students.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Link href="/student-groups" className="no-fx inline-flex items-center gap-2 rounded-full bg-pink px-6 py-3 font-bold text-p950">Find your group<ArrowRight className="size-4" /></Link><Link href="/events" className="no-fx inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-3 font-bold text-white">What is on</Link></div>
      </HeroSpotlight>

      {/* NUMBERS: dark plum band straight under the hero, digits roll into place */}
      <section aria-label="MedSoc in numbers" className="text-white" style={{ backgroundColor: '#2a0628' }}>
        <dl className="mx-auto grid max-w-6xl divide-y divide-white/10 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[['800+', 'Medical students'], [String(groupCount || 52), 'Student groups'], ['150+', 'Events a year']].map(([v, l]) => (
            <div key={l} className="flex flex-col gap-2 py-7 sm:px-8 sm:py-9 sm:first:pl-0 sm:last:pr-0">
              <dt className="font-display text-7xl leading-none text-white md:text-8xl"><RollingNumber value={v} /></dt>
              <dd className="text-sm font-bold tracking-[.08em] text-pink uppercase">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* HOUSES: straight under the hero, the panels that open on hover */}
      <section className="pt-10 text-white" style={{ backgroundColor: '#2a0628' }}>
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-5xl leading-none uppercase text-white md:text-6xl">{houseCount} houses, one family</h2>
            <Link href="/about/house-system" className="no-fx inline-flex items-center gap-1.5 text-sm font-bold text-pink hover:underline">The house system<ArrowRight className="size-4" /></Link>
          </div>
          <HouseStrip />
        </div>
        {/* the same slanted edge the other pages use, so dark plum meets the pale page on a diagonal, not a hard line */}
        <svg aria-hidden viewBox="0 0 1440 36" preserveAspectRatio="none" className="mt-14 -mb-px block h-9 w-full"><polygon points="0,36 1440,0 1440,36" fill="#f5eff5" /></svg>
      </section>

      {/* COMING UP: the Events page's own rows */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-6">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="font-display text-5xl uppercase leading-none text-p900">Coming up</h2>
          <Link href="/events" className="link-arrow text-sm font-bold">All events <ArrowRight className="inline size-4" /></Link>
        </div>
        <UpcomingEventCards count={4} />
      </section>

      {/* STUDENT GROUPS */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <Link href="/student-groups" className="no-fx group flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-p950 p-8 text-white md:p-10">
          <div><h2 className="font-display text-5xl leading-none uppercase text-white md:text-6xl">{groupCount || 52} ways to belong</h2><p className="mt-3 max-w-xl text-mist">Service, clinical interest, arts and sport. Find the group that fits and see who runs it.</p></div>
          <span className="inline-flex items-center gap-2 rounded-full bg-pink px-6 py-3 font-bold text-p950">Browse the directory<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
        </Link>
      </section>

      {/* LATEST FROM THE GAZETTE */}
      {posts.length ? (
        <section className="mx-auto max-w-6xl px-4 pb-24">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="font-display text-5xl uppercase leading-none text-p900">Latest news</h2>
            <Link href="/gazette" className="link-arrow text-sm font-bold">All news <ArrowRight className="inline size-4" /></Link>
          </div>
          <div className="grid gap-6 md:grid-cols-3">{posts.map((p) => <PostCard key={p.slug} post={p} />)}</div>
        </section>
      ) : null}

      {/* A WORD FROM THE PRESIDENT (hidden on the live page until the message is written) */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <figure className="flex flex-wrap items-center gap-6 rounded-2xl bg-mist p-8 md:gap-10 md:p-10">
          <span aria-hidden className="grid size-24 shrink-0 place-items-center rounded-full bg-p900 font-display text-4xl text-white">JF</span>
          <div className="min-w-0 flex-1 basis-80">
            <blockquote className="text-xl leading-relaxed text-p950 md:text-2xl">[Two or three sentences from the president: what student life here is like and who the society is for.]</blockquote>
            <figcaption className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-bold text-p900">Jireh Foo, President<Link href="/about" className="no-fx inline-flex items-center gap-1.5 hover:underline">About MedSoc<ArrowRight className="size-4" /></Link></figcaption>
          </div>
        </figure>
      </section>

      {/* SUPPORTED BY */}
      <section className="mx-auto max-w-6xl px-4 pb-24">
        <p className="mb-6 text-center text-xs font-bold tracking-[.14em] text-p500 uppercase">Supported by</p>
        <ul className="flex flex-wrap justify-center gap-4">{[1, 2, 3, 4, 5].map((n) => <li key={n} className="flex h-[88px] w-[200px] max-w-full items-center justify-center rounded-xl border border-line bg-white p-4 text-sm text-muted">Partner logo</li>)}</ul>
      </section>
    </div>
  );
}