import * as React from 'react';
import * as M from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/utils';

export function Menu({ trigger, children, align = 'end' }: { trigger: React.ReactNode; children: React.ReactNode; align?: 'start' | 'end' }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={6} className="anim-fade z-[420] min-w-48 rounded-xl border border-line bg-white p-1 shadow-[0_12px_32px_-12px_rgb(29_15_27/0.35)]">
          {children}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

export function MenuItem({ onSelect, children, danger, disabled }: { onSelect: () => void; children: React.ReactNode; danger?: boolean; disabled?: boolean }) {
  return (
    <M.Item onSelect={onSelect} disabled={disabled}
      className={cn('flex h-9 cursor-pointer select-none items-center gap-2 rounded-md px-2.5 text-[15px] outline-none data-[highlighted]:bg-p100 data-[disabled]:opacity-50 [&_svg]:size-4', danger ? 'text-bad' : 'text-ink')}>
      {children}
    </M.Item>
  );
}
