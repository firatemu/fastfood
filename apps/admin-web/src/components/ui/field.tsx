import * as Label from '@radix-ui/react-label';
import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';

export type FieldProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
};

export function Field({ id, label, hint, error, children, className }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label.Root htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </Label.Root>
      {children}
      {hint ? <p className="text-xs text-foreground-subtle">{hint}</p> : null}
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
