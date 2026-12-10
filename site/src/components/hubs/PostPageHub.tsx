'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DataProvider } from '@plasmicapp/loader-nextjs';
import { browserClient } from '@/lib/supabase';
import { normalise, type Post } from '@/lib/posts';
import { postDate } from '@/lib/dates';
import { ayToSlug, exco } from '@/lib/ay';
import { useHubSeed } from './HubSeed';

/** One Gazette post for a page designed in Plasmic at /gazette/[slug]. Give it the post's address; it provides $ctx.postPage. */
export default function PostPageHub({ children, className = '', postKey = '' }: { children?: ReactNode; className?: string; postKey?: string }) {
  const seed = useHubSeed();
  const seeded = seed?.post && seed.post.slug === postKey ? seed.post : null;
  const [fetched, setFetched] = useState<{ key: string; post: Post | null; html: string } | null>(null);
  useEffect(() => {
    if (!postKey || seeded) return;
    let off = false;
    (async () => {
      try {
        const r = await browserClient().schema('activities').rpc('public_post', { p_slug: postKey });
        const post = r.data ? normalise(r.data) : null;
        const html = post ? (await import('@/lib/markdown')).renderMarkdown(post.body) : '';
        if (!off) setFetched({ key: postKey, post, html });
      } catch { if (!off) setFetched({ key: postKey, post: null, html: '' }); }
    })();
    return () => { off = true; };
  }, [postKey, seeded]);
  const data = useMemo(() => {
    const p: Post | null = seeded ?? (fetched?.key === postKey ? fetched.post : null);
    const html = seeded ? seeded.html : fetched?.key === postKey ? fetched.html : '';
    const loading = !p && !!postKey && !(fetched?.key === postKey);
    if (!p) return { isLoading: loading, notFound: !loading, found: false, item: null };
    const inText = (u: string) => !!u && p.body.includes(u.split('/').pop() as string);
    const photos = p.photos.filter((x) => !inText(x.url));
    const item = {
      slug: p.slug, title: p.title, category: p.category, categorySlug: p.categorySlug || 'all', categoryLink: `/gazette/${p.categorySlug || 'all'}`, subcategory: p.subcategory,
      summary: p.summary, dateText: postDate(p.published_at), author: p.author, from: p.bodyName,
      byline: [p.bodyName, p.author && `by ${p.author}`].filter(Boolean).join(' · '),
      cover: p.cover && !inText(p.cover) ? p.cover : '', hasCover: !!p.cover && !inText(p.cover),
      bodyHtml: html, tags: p.tags, photos, hasPhotos: photos.length > 0,
      event: p.event, eventLink: p.event ? `/events/${p.event.id}` : '', eventTitle: p.event?.title ?? '',
      ay: p.ay, ayText: p.ay ? `${exco(p.ay)} (${p.ay})` : '', ayLink: p.ay ? `/about/honour-roll/${ayToSlug(p.ay)}` : '',
    };
    return { isLoading: false, notFound: false, found: true, item, ...item };
  }, [seeded, fetched, postKey]);
  return <DataProvider name="postPage" data={data}><div className={className}>{children}</div></DataProvider>;
}
