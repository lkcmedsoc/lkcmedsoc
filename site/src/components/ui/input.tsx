import * as React from 'react';
import { cn } from '@/lib/utils';

// shadcn/ui input, recoloured to the brand.
export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(({ className, type, ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      'flex h-11 w-full min-w-0 rounded-lg border border-line bg-white px-3.5 text-base text-ink transition-[border-color,box-shadow] outline-none placeholder:text-muted',
      'focus-visible:border-p500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';
