import * as React from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

// shadcn/ui pagination, recoloured to the brand. Items are buttons here (the list pages in place).
export function Pagination({ className, ...props }: React.ComponentProps<'nav'>) {
  return <nav role="navigation" aria-label="Pages" data-slot="pagination" className={cn('mx-auto flex w-full justify-center', className)} {...props} />;
}
export function PaginationContent({ className, ...props }: React.ComponentProps<'ul'>) {
  return <ul data-slot="pagination-content" className={cn('flex flex-row items-center gap-1', className)} {...props} />;
}
export function PaginationItem(props: React.ComponentProps<'li'>) { return <li data-slot="pagination-item" {...props} />; }

const base = 'inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg px-3 text-sm font-bold transition-colors outline-none disabled:pointer-events-none disabled:opacity-40';
export function PaginationButton({ className, isActive, ...props }: React.ComponentProps<'button'> & { isActive?: boolean }) {
  return <button type="button" aria-current={isActive ? 'page' : undefined} className={cn(base, isActive ? 'bg-p900 text-white' : 'text-p900 hover:bg-mist', className)} {...props} />;
}
export function PaginationPrevious(props: React.ComponentProps<'button'>) {
  return <PaginationButton aria-label="Previous page" {...props}><ChevronLeftIcon className="size-4" /><span className="hidden sm:inline">Previous</span></PaginationButton>;
}
export function PaginationNext(props: React.ComponentProps<'button'>) {
  return <PaginationButton aria-label="Next page" {...props}><span className="hidden sm:inline">Next</span><ChevronRightIcon className="size-4" /></PaginationButton>;
}
