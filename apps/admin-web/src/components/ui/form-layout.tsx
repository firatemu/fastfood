import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';

export function FormLayout({
  children,
  columns = 1,
  className,
}: {
  children: ReactNode;
  columns?: 1 | 2;
  className?: string;
}) {
  return (
    <div className={cn('grid gap-4', columns === 2 ? 'md:grid-cols-2' : 'grid-cols-1', className)}>
      {children}
    </div>
  );
}
