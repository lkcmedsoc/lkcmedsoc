import Link from 'next/link';
import { wip, type NavItem } from '@/lib/nav';

// here: this link is the page (or app) you are on. It then opens in the same tab, since you are already in it.
export default function ChildLink({ c, className, children, here = false }: { c: NavItem; className: string; children: React.ReactNode; here?: boolean }) {
  const current = here ? 'page' : undefined;
  const href = wip(c.href), live = href === c.href && c.external;
  if (live && !here) return <a href={href} target="_blank" rel="noopener" className={className}>{children}</a>;
  return live ? <a href={href} aria-current={current} className={className}>{children}</a> : <Link href={href} aria-current={current} className={className}>{children}</Link>;
}
