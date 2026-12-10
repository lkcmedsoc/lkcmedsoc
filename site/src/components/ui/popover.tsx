'use client';
import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';

// shadcn/ui popover, recoloured to the brand.
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;
export function PopoverContent({ className, align = 'end', sideOffset = 8, ...props }: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 w-80 origin-(--radix-popover-content-transform-origin) rounded-xl border border-line bg-white p-5 text-ink shadow-[0_12px_32px_-8px_rgb(29_15_27/.22),0_2px_6px_rgb(29_15_27/.06)] outline-none',
          'data-[state=open]:animate-[pop-in_.18s_cubic-bezier(.23,1,.32,1)]',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
