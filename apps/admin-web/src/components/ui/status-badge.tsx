import { cn } from '../../lib/cn';

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'primary';

export type StatusBadgeProps = {
  children: string;
  tone?: StatusTone;
  className?: string;
};

const toneClass: Record<StatusTone, string> = {
  neutral: 'bg-surface-sunken text-foreground-muted',
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/15 text-danger',
  primary: 'bg-primary/15 text-primary',
};

export function StatusBadge({ children, tone = 'neutral', className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
        toneClass[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
