import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';

export type KpiCardTone = 'default' | 'primary' | 'success' | 'warning' | 'danger';

export type KpiCardProps = {
  label: string;
  value: string;
  detail?: string;
  icon?: ReactNode;
  tone?: KpiCardTone;
  className?: string;
};

const toneAccent: Record<KpiCardTone, string> = {
  default: 'bg-border-strong',
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

/** The only KPI surface in admin. Pages must not invent a second metric card. */
export function KpiCard({
  label,
  value,
  detail,
  icon,
  tone = 'default',
  className,
}: KpiCardProps) {
  return (
    <article
      className={cn(
        'group relative flex min-h-[7.25rem] flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface-raised px-5 py-4 shadow-sm transition-colors hover:border-border-strong',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn('absolute inset-x-0 top-0 h-[2px] opacity-80', toneAccent[tone])}
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium tracking-wide text-foreground-muted uppercase">{label}</p>
        {icon ? (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-sunken text-foreground-muted">
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-2xl font-semibold leading-none tracking-tight text-foreground tabular-nums">
        {value}
      </p>
      {detail ? (
        <p className="mt-2 truncate text-xs text-foreground-subtle">{detail}</p>
      ) : (
        <span className="mt-2 h-4" />
      )}
    </article>
  );
}
