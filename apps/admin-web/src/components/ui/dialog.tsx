'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';
import { OpsIcon } from '../ops/ops-icon';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export type DialogContentSize = 'default' | 'wide' | 'sheet';

const sizeClass: Record<DialogContentSize, string> = {
  default: 'w-[min(34rem,92vw)]',
  wide: 'w-[min(46rem,94vw)]',
  sheet: 'right-0 top-0 h-full w-[min(48rem,100vw)] translate-x-0 translate-y-0 rounded-none border-l',
};

export function DialogContent({
  children,
  className,
  title,
  description,
  size = 'default',
  hideTitle,
  footer,
}: {
  children: ReactNode;
  className?: string;
  title: string;
  description?: string;
  size?: DialogContentSize;
  hideTitle?: boolean;
  footer?: ReactNode;
}) {
  const isSheet = size === 'sheet';
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px]" />
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden border border-border-strong bg-surface-raised text-foreground shadow-2xl ring-1 ring-black/5 focus:outline-none dark:ring-white/10',
          isSheet
            ? cn('h-full max-h-[100dvh]', sizeClass.sheet)
            : cn(
                'top-1/2 left-1/2 max-h-[84vh] -translate-x-1/2 -translate-y-1/2 rounded-2xl',
                sizeClass[size],
              ),
          className,
        )}
      >
        {hideTitle ? (
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
        ) : (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-base font-semibold tracking-tight text-foreground">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1 text-sm text-foreground-muted">
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>
            <DialogPrimitive.Close
              aria-label="Pencereyi kapat"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-foreground-muted transition-colors hover:border-border hover:bg-surface-sunken hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <OpsIcon name="close" />
            </DialogPrimitive.Close>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-border bg-surface-sunken/40 px-6 py-3.5">
            {footer}
          </div>
        ) : null}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
