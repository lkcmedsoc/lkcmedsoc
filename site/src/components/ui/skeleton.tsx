import * as React from 'react';
import { cn } from '@/lib/utils';

// shadcn/ui skeleton.
export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="skeleton" className={cn('animate-pulse rounded-md bg-mist', className)} {...props} />;
}
