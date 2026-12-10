'use client';
import * as React from 'react';
import useEmblaCarousel, { type UseEmblaCarouselType } from 'embla-carousel-react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

// shadcn/ui carousel (Embla). Same parts and names as the shadcn original: Carousel, CarouselContent, CarouselItem, CarouselPrevious/Next,
// plus CarouselDots, which the original leaves to the app.
type Api = UseEmblaCarouselType[1];
type Ctx = { ref: UseEmblaCarouselType[0]; api: Api; prev: () => void; next: () => void; canPrev: boolean; canNext: boolean; index: number; count: number };
const CarouselContext = React.createContext<Ctx | null>(null);
function useCarousel() { const c = React.useContext(CarouselContext); if (!c) throw new Error('Carousel parts go inside <Carousel>'); return c; }

export function Carousel({ className, children, label = 'Carousel', ...props }: React.HTMLAttributes<HTMLDivElement> & { label?: string }) {
  const [ref, api] = useEmblaCarousel({ align: 'start', loop: false });
  const [state, setState] = React.useState({ canPrev: false, canNext: false, index: 0, count: 0 });
  const sync = React.useCallback((a: NonNullable<Api>) => setState({ canPrev: a.canScrollPrev(), canNext: a.canScrollNext(), index: a.selectedScrollSnap(), count: a.scrollSnapList().length }), []);
  React.useEffect(() => {
    if (!api) return;
    sync(api); api.on('select', sync).on('reInit', sync);
    return () => { api.off('select', sync).off('reInit', sync); };
  }, [api, sync]);
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); api?.scrollPrev(); } else if (e.key === 'ArrowRight') { e.preventDefault(); api?.scrollNext(); }
  };
  return (
    <CarouselContext.Provider value={{ ref, api, prev: () => api?.scrollPrev(), next: () => api?.scrollNext(), ...state }}>
      <div role="region" aria-roledescription="carousel" aria-label={label} onKeyDownCapture={onKeyDown} className={cn('relative scroll-mt-24', className)} {...props}>{children}</div>
    </CarouselContext.Provider>
  );
}

export function CarouselContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { ref } = useCarousel();
  return <div ref={ref} className="overflow-hidden rounded-2xl"><div className={cn('flex', className)} {...props} /></div>;
}

export function CarouselItem({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div role="group" aria-roledescription="slide" className={cn('flex min-w-0 shrink-0 grow-0 basis-full', className)} {...props} />;
}

const arrow = 'no-lift absolute top-1/2 z-10 -mt-5 grid size-10 cursor-pointer place-items-center rounded-full bg-white text-p900 shadow-[0_2px_10px_rgb(29_15_27/.35)] transition-colors hover:bg-mist disabled:pointer-events-none disabled:opacity-0';

export function CarouselPrevious({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { prev, canPrev } = useCarousel();
  return <button type="button" aria-label="Previous slide" disabled={!canPrev} onClick={prev} className={cn(arrow, 'left-3', className)} {...props}><ArrowLeft className="size-4" /></button>;
}

export function CarouselNext({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { next, canNext } = useCarousel();
  return <button type="button" aria-label="Next slide" disabled={!canNext} onClick={next} className={cn(arrow, 'right-3', className)} {...props}><ArrowRight className="size-4" /></button>;
}

export function CarouselDots({ className }: { className?: string }) {
  const { api, index, count } = useCarousel();
  if (count < 2) return null;
  return (
    <div className={cn('mt-3 flex justify-center gap-2', className)}>
      {Array.from({ length: count }, (_, i) => (
        <button key={i} type="button" aria-label={`Go to slide ${i + 1}`} aria-current={i === index ? 'true' : undefined} onClick={() => api?.scrollTo(i)}
          className={cn('no-lift h-2 cursor-pointer rounded-full transition-all', i === index ? 'w-6 bg-p900' : 'w-2 bg-p300 hover:bg-p500')} />
      ))}
    </div>
  );
}
