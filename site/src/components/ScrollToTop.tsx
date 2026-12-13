'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

// Next.js only scrolls a new page to the top when the new page's first element is off screen, and on this site it often is not (a shared layout, an absolutely positioned hero),
// so a link clicked halfway down a page landed halfway down the next one. This puts every page change at the top.
// Left alone: a link with a #hash (the browser scrolls to it), Back/Forward (the browser restores where you were), and changes to the query string only (filters keep their place).
export default function ScrollToTop() {
  const pathname = usePathname();
  const popped = useRef(false);
  const first = useRef(true);
  useEffect(() => {
    const mark = () => { popped.current = true; };
    window.addEventListener('popstate', mark);
    return () => window.removeEventListener('popstate', mark);
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (popped.current) { popped.current = false; return; }
    if (window.location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); // instant: html has scroll-behavior: smooth, which would make a long page scroll for a second
  }, [pathname]);
  return null;
}
