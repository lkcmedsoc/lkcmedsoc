import Link from 'next/link';
import { NAV } from '@/lib/nav';
import { SITE } from '@/lib/site';

type FooterLink = { label?: string; href?: string };
export type FooterProps = {
  title?: string; fullName?: string; address?: string; email?: string; exploreTitle?: string; followTitle?: string;
  links?: FooterLink[]; socials?: FooterLink[]; bigWord?: string; legal?: FooterLink[]; className?: string;
};
// The site footer. Every word and link can be changed in Studio ("Site footer (ready-made)"); left empty it uses the site's usual ones.
export default function Footer({ title, fullName, address, email, exploreTitle, followTitle, links, socials, bigWord, legal, className = '' }: FooterProps) {
  const explore: FooterLink[] = links?.length ? links : [{ label: 'Home', href: '/' }, ...NAV.map((n) => ({ label: n.label, href: n.href })), { label: 'Policy (sign in)', href: 'https://policy.lkcmedsoc.com/' }];
  const follow: FooterLink[] = socials?.length ? socials : SITE.socials;
  const legalLinks: FooterLink[] = legal?.length ? legal : [{ label: 'Privacy', href: '/privacy' }, { label: 'Terms', href: '/terms' }];
  const mail = email || SITE.email;
  const external = (h?: string) => !!h && /^https?:/.test(h);
  return (
    <footer className={`relative mt-24 w-full overflow-hidden bg-p950 text-mist ${className}`}>
      <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-10 pt-16 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="display text-4xl text-white">{title || 'Students\u2019 Medical Society'}</p>
          <p className="mt-2 max-w-sm text-sm text-p300">{fullName ?? SITE.fullName}</p>
          <p className="mt-6 max-w-sm text-sm">{address ?? SITE.address}</p>
          <p className="mt-2"><a className="text-white underline" href={`mailto:${mail}`}>{mail}</a></p>
        </div>
        <div>
          <p className="eyebrow eyebrow-light">{exploreTitle ?? 'Explore'}</p>
          <ul className="mt-3 space-y-2 text-sm">
            {explore.map((l) => <li key={(l.href ?? '') + l.label}>{external(l.href) ? <a className="text-mist no-underline hover:text-white" href={l.href}>{l.label}</a> : <Link className="text-mist no-underline hover:text-white" href={l.href || '/'}>{l.label}</Link>}</li>)}
          </ul>
        </div>
        <div>
          <p className="eyebrow eyebrow-light">{followTitle ?? 'Follow'}</p>
          <ul className="mt-3 space-y-2 text-sm">
            {follow.map((s) => <li key={s.label}><a className="text-mist no-underline hover:text-white" href={s.href} target="_blank" rel="noopener">{s.label} ↗</a></li>)}
          </ul>
        </div>
      </div>
      <div aria-hidden className="display select-none whitespace-nowrap px-4 text-center text-[19vw] leading-[.8] text-p900/70">{bigWord || SITE.name}</div>
      <div className="border-t border-p900 py-4 text-center text-xs text-p300">© {new Date().getFullYear()} {SITE.name}{legalLinks.map((l) => <span key={(l.href ?? '') + l.label}> · <Link className="text-p300 hover:text-white" href={l.href || '/'}>{l.label}</Link></span>)}</div>
    </footer>
  );
}
