import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export type Option = { value: string; label: string };

/** A dropdown from a plain list of options. Empty string means "none". */
export function Select({ value, onChange, options, placeholder, className, id, 'aria-label': ariaLabel }: {
  value: string; onChange: (v: string) => void; options: Option[]; placeholder?: string; className?: string; id?: string; 'aria-label'?: string;
}) {
  const NONE = '__none__';
  return (
    <SelectPrimitive.Root value={value === '' ? NONE : value} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
      <SelectPrimitive.Trigger id={id} aria-label={ariaLabel}
        className={cn('inline-flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 text-left text-[15px] text-ink transition-colors hover:border-p300 focus:border-p500 focus:outline-none focus:ring-2 focus:ring-p500/20 data-[placeholder]:text-muted', className)}>
        <span className="truncate"><SelectPrimitive.Value placeholder={placeholder} /></span>
        <SelectPrimitive.Icon><ChevronDown className="size-4 shrink-0 text-muted" /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content position="popper" sideOffset={4}
          className="anim-fade z-[420] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-line bg-white shadow-[0_12px_32px_-12px_rgb(29_15_27/0.35)]">
          <SelectPrimitive.Viewport className="p-1">
            {placeholder !== undefined && (
              <SelectPrimitive.Item value={NONE} className="relative flex h-9 cursor-pointer select-none items-center rounded-md pl-8 pr-3 text-[15px] text-muted outline-none data-[highlighted]:bg-p100">
                <SelectPrimitive.ItemText>{placeholder}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            )}
            {options.map((o) => (
              <SelectPrimitive.Item key={o.value} value={o.value}
                className="relative flex min-h-9 cursor-pointer select-none items-center rounded-md py-1.5 pl-8 pr-3 text-[15px] text-ink outline-none data-[highlighted]:bg-p100 data-[state=checked]:font-medium">
                <SelectPrimitive.ItemIndicator className="absolute left-2.5"><Check className="size-4 text-p500" /></SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
