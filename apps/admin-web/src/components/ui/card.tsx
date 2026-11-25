import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '../../lib/cn';

export type CardProps = HTMLAttributes<HTMLDivElement>;

export function Card({ className, ...props }: CardProps) {
  return (
    <div
      className={cn('rounded-2xl border border-border bg-surface-raised p-4 shadow-sm', className)}
      {...props}
    />
  );
}

export function CardHeader({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 text-base font-semibold text-foreground', className)}>{children}</div>
  );
}
