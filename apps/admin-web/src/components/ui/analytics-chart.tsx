'use client';

import { cn } from '../../lib/cn';

export type HorizontalBarDatum = {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  sublabel?: string;
};

/**
 * Bespoke zero-dependency horizontal bar chart for corporate revenue & branch comparisons.
 */
export function HorizontalBarChart({
  data,
  emptyLabel = 'Görselleştirilecek veri bulunamadı.',
  className,
}: {
  data: HorizontalBarDatum[];
  emptyLabel?: string;
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div className={cn('rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-foreground-muted', className)}>
        {emptyLabel}
      </div>
    );
  }

  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className={cn('space-y-3', className)} role="list">
      {data.map((item) => {
        const pct = item.value <= 0 ? 0 : Math.max(3, Math.round((item.value / max) * 100));
        return (
          <div key={item.id} role="listitem" className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <div className="min-w-0 truncate font-medium text-foreground">
                {item.label}
                {item.sublabel ? (
                  <span className="ml-2 text-xs font-normal text-foreground-subtle">
                    {item.sublabel}
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-foreground tabular-nums">
                {item.displayValue}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary/80 to-primary transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Compact SVG sparkline for KPI cards and trend panels.
 */
export function TrendSparkline({
  values,
  className,
}: {
  values: number[];
  className?: string;
}) {
  if (values.length < 2) return null;
  const width = 120;
  const height = 32;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);

  const points = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const areaPoints = `${pad},${height - pad} ${points.join(' ')} ${width - pad},${height - pad}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn('h-8 w-28 overflow-visible text-primary', className)}
      aria-hidden="true"
    >
      <polygon points={areaPoints} fill="currentColor" fillOpacity="0.12" />
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
