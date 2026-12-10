'use client';
import * as React from 'react';
import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group';
import { cn } from '@/lib/utils';

// shadcn/ui toggle group, as a brand segmented control.
export function ToggleGroup({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return <ToggleGroupPrimitive.Root data-slot="toggle-group" className={cn('inline-flex w-fit items-center gap-1 rounded-lg border border-line bg-white p-1', className)} {...props} />;
}
export function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3.5 text-sm font-bold text-muted transition-colors outline-none hover:text-p900 [&_svg]:size-4',
        'data-[state=on]:bg-p900 data-[state=on]:text-white',
        className,
      )}
      {...props}
    />
  );
}
