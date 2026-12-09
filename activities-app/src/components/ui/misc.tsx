import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toneFor } from '@/lib/tones';

type BadgeTone = 'neutral' | 'ok' | 'warn' | 'bad' | 'plum';
const BADGE: Record<BadgeTone, string> = {
  neutral: 'bg-p100 text-p900',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  plum: 'bg-p900 text-white',
};
export function Badge({ tone = 'neutral', className, children }: { tone?: BadgeTone; className?: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12.5px] font-medium leading-5', BADGE[tone], className)}>{children}</span>;
}

/** A committee or group name in its own colour (light tint at rest, as the website's chips). */
export function BodyChip({ name, color, parentColor, className }: { name: string; color?: string | null; parentColor?: string | null; className?: string }) {
  const t = toneFor(color, parentColor, name);
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2 py-0.5 text-[12.5px] font-medium leading-5', className)} style={{ background: t.tint, color: t.bg }}>
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: t.bg }} />
      <span className="truncate">{name}</span>
    </span>
  );
}

export function Switch({ checked, onCheckedChange, disabled, id, 'aria-label': ariaLabel }: { checked: boolean; onCheckedChange: (v: boolean) => void; disabled?: boolean; id?: string; 'aria-label'?: string }) {
  return (
    <SwitchPrimitive.Root id={id} aria-label={ariaLabel} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}
      className="relative inline-flex h-6 w-10 shrink-0 items-center rounded-full bg-line transition-colors data-[state=checked]:bg-p500 disabled:opacity-50">
      <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow-[0_1px_3px_rgb(29_15_27/0.3)] transition-transform duration-150 data-[state=checked]:translate-x-[18px]" />
    </SwitchPrimitive.Root>
  );
}

export function Checkbox({ checked, onCheckedChange, label, hint }: { checked: boolean; onCheckedChange: (v: boolean) => void; label: string; hint?: string }) {
  const id = React.useId();
  return (
    <div className="flex items-start gap-2.5">
      <CheckboxPrimitive.Root id={id} checked={checked} onCheckedChange={(v) => onCheckedChange(v === true)}
        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-p300 bg-white transition-colors data-[state=checked]:border-p500 data-[state=checked]:bg-p500">
        <CheckboxPrimitive.Indicator><Check className="size-3.5 text-white" strokeWidth={3} /></CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <label htmlFor={id} className="text-[15px] leading-snug">
        {label}
        {hint ? <span className="block text-[13px] text-muted">{hint}</span> : null}
      </label>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4', className)} aria-hidden="true" />;
}

/** Empty state that says what to do next, not just "nothing here". */
export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-p300 bg-white px-5 py-10 text-center">
      <p className="font-bold text-p900">{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-md text-[15px] text-muted">{children}</div> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
