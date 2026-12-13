'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Pages for a hub's list. `pageSize` 0 means no paging (everything is one page). The page goes back to 1 whenever `resetKey` changes
 * (the hubs pass their search and filters, so a new filter never leaves you on page 4 of nothing).
 */
export function usePaging(total: number, pageSize: number, resetKey: string) {
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [resetKey]);
  // After the reader changes page, the list is brought back into view so page 2 starts at its first row, not wherever the button was.
  // A coded list sets `listRef` on its container. A list built in Plasmic cannot, so the container is found from the button that was pressed:
  // the nearest ancestor holding several links (the cards, and the pager beside them).
  const listRef = useRef<HTMLElement | null>(null);
  const turned = useRef(false);
  const pressed = useRef<Element | null>(null);
  useEffect(() => {
    const note = (e: Event) => { pressed.current = e.target instanceof Element ? e.target : null; };
    document.addEventListener('pointerdown', note, true);
    return () => document.removeEventListener('pointerdown', note, true);
  }, []);
  const turn = (n: number) => { turned.current = true; setPage(n); };
  useEffect(() => {
    if (!turned.current) return;
    turned.current = false;
    let el: Element | null = listRef.current;
    if (!el) {
      el = pressed.current && document.contains(pressed.current) ? pressed.current : document.activeElement;
      while (el && el !== document.body && el.querySelectorAll('a[href]').length < 4) el = el.parentElement;
      if (!el || el === document.body) return;
    }
    const top = el.getBoundingClientRect().top;
    if (top < 80 || top > window.innerHeight * 0.6) window.scrollTo({ top: Math.max(0, top + window.scrollY - 96), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [page]);
  const size = pageSize > 0 ? Math.floor(pageSize) : 0;
  const pageCount = size ? Math.max(1, Math.ceil(total / size)) : 1;
  const current = Math.min(Math.max(1, page), pageCount);
  const clamp = (n: number) => Math.min(pageCount, Math.max(1, Math.round(Number(n) || 1)));
  return {
    size, page: current, pageCount, listRef,
    from: size ? (current - 1) * size : 0, to: size ? current * size : total,
    next: () => turn(clamp(current + 1)), prev: () => turn(clamp(current - 1)), go: (n: number) => turn(clamp(n)),
    fields: {
      page: current, pageCount, pageSize: size, hasNextPage: current < pageCount, hasPrevPage: current > 1,
      pageText: `Page ${current} of ${pageCount}`,
      pages: Array.from({ length: pageCount }, (_, i) => ({ number: i + 1, isCurrent: i + 1 === current })),
      rangeFrom: total ? (size ? (current - 1) * size + 1 : 1) : 0, rangeTo: size ? Math.min(current * size, total) : total,
    },
  };
}
