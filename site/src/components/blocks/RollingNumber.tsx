'use client';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * A number whose digits roll into place like an odometer when it scrolls into view ("800+" rolls to 800 and keeps the "+").
 * Each digit is a column of 0 to 9 that slides to its value; the right-most digits settle first. With reduced motion, or no IntersectionObserver, it just shows the number.
 * Size it with the font size of the text around it (the columns are 1em tall).
 */
export default function RollingNumber({ value = '800+', seconds = 1.6, className = '' }: { value?: string; seconds?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const chars = String(value).split('');
  const digitAt = chars.map((c, i) => (/\d/.test(c) ? i : -1)).filter((i) => i >= 0);
  return (
    <span ref={ref} role="img" aria-label={String(value)} className={cn('inline-flex tabular-nums', className)} style={{ lineHeight: 1 }}>
      {chars.map((c, i) => {
        if (!/\d/.test(c)) return <span key={i} aria-hidden>{c}</span>;
        const d = Number(c);
        const rank = digitAt.length - 1 - digitAt.indexOf(i); // 0 for the last digit
        return (
          <span key={i} aria-hidden className="relative inline-block h-[1em] overflow-hidden">
            {/* the visible width is that of the real digit; the strip below slides behind it */}
            <span className="invisible">{c}</span>
            <span
              className="absolute inset-x-0 top-0 flex flex-col transition-transform ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none"
              style={{ transitionDuration: `${Math.max(0.2, seconds)}s`, transform: `translateY(calc(${on ? -d * 1.3 : 0}em - 0.15em))`, transitionDelay: `${rank * 110}ms` }}
            >
              {Array.from({ length: 10 }, (_, n) => <span key={n} className="flex h-[1.3em] items-center justify-center">{n}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}
