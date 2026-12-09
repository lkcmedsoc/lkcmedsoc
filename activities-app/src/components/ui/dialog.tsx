import * as React from 'react';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A side panel for editing without leaving the page (right edge on desktop, full width on a phone). */
export function Sheet({ open, onOpenChange, title, description, children, footer }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="anim-fade fixed inset-0 z-[400] bg-p950/40" />
        <D.Content className="anim-slide fixed inset-y-0 right-0 z-[410] flex w-full max-w-xl flex-col bg-white shadow-[-16px_0_40px_-20px_rgb(29_15_27/0.45)] focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <D.Title className="text-lg font-bold text-p900">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-sm text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="-mr-1 rounded-full p-1.5 text-muted hover:bg-p100 hover:text-p900" aria-label="Close"><X className="size-5" /></D.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
          {footer ? <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** A centred dialog: kept for confirmations and short forms that need the person's full attention. */
export function Dialog({ open, onOpenChange, title, description, children, footer, className }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children?: React.ReactNode; footer?: React.ReactNode; className?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="anim-fade fixed inset-0 z-[400] bg-p950/40" />
        <D.Content className={cn('anim-rise fixed left-1/2 top-1/2 z-[410] w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-5 shadow-[0_24px_60px_-20px_rgb(29_15_27/0.5)] focus:outline-none', className)}>
          <D.Title className="text-lg font-bold text-p900">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-[15px] text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          {children ? <div className="mt-4">{children}</div> : null}
          {footer ? <div className="mt-5 flex justify-end gap-2">{footer}</div> : null}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
