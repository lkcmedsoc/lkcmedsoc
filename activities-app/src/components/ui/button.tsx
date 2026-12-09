import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Pill buttons (DESIGN.md): plum fill for the main action, outline for the rest. 150ms state changes, a 1px press.
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-[background-color,color,border-color,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-p900 text-white hover:bg-p950',
        outline: 'border border-line bg-white text-p900 hover:border-p300 hover:bg-p100',
        ghost: 'text-p900 hover:bg-p100',
        danger: 'border border-bad/40 bg-white text-bad hover:bg-bad-soft',
        link: 'rounded-none px-0 text-p900 underline decoration-p300 underline-offset-4 hover:decoration-p900',
      },
      size: { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-[15px]', icon: 'size-9' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button';
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = 'Button';
