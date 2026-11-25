import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';
import { OpsIcon } from '../ops/ops-icon';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { IconButton } from '../ui/icon-button';
import { Input } from '../ui/input';
import { PageHeader } from '../ui/page-header';

export function PilotPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('space-y-6 font-sans', className)}>{children}</div>;
}

export function PilotListPageHeader(props: {
  title: string;
  description: string;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <PageHeader
      title={props.title}
      description={props.description}
      actions={
        props.meta || props.actions ? (
          <div className="flex flex-wrap items-center gap-2">
            {props.meta}
            {props.actions}
          </div>
        ) : undefined
      }
    />
  );
}

export function PilotListCard({
  title,
  description,
  children,
  toolbar,
}: {
  title: string;
  description?: string;
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="space-y-4 p-0">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-4 py-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
            {title}
          </p>
          {description ? (
            <p className="mt-1 text-sm text-foreground-muted">{description}</p>
          ) : null}
        </div>
        {toolbar ? (
          <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
        ) : null}
      </div>
      <div className="space-y-4 px-4 pb-4">{children}</div>
    </Card>
  );
}

export function ListSearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  onClear,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  onClear?: () => void;
}) {
  return (
    <label className="relative flex min-w-[15rem] flex-1 items-center">
      <span className="pointer-events-none absolute left-3 inline-flex items-center text-foreground-subtle">
        <OpsIcon name="search" />
      </span>
      <Input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="pl-9 pr-9"
      />
      {value && onClear ? (
        <IconButton
          type="button"
          label="Aramayı temizle"
          className="absolute top-1/2 right-1.5 -translate-y-1/2"
          onClick={onClear}
        >
          ×
        </IconButton>
      ) : null}
    </label>
  );
}

export function ColumnVisibilityMenu({
  open,
  onToggle,
  menuRef,
  items,
}: {
  open: boolean;
  onToggle: () => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
  items: Array<{
    id: string;
    label: string;
    visible: boolean;
    onChange: (event: unknown) => void;
  }>;
}) {
  return (
    <div className="relative" ref={menuRef}>
      <Button type="button" variant="secondary" size="sm" aria-expanded={open} onClick={onToggle}>
        <OpsIcon name="view_column" /> Sütunlar
      </Button>
      {open ? (
        <div className="absolute top-full right-0 z-20 mt-1 min-w-[12rem] rounded-md border border-border bg-surface-raised p-2 shadow-md">
          {items.map((item) => (
            <label key={item.id} className="flex cursor-pointer items-center gap-2 px-2 py-1 text-sm">
              <input type="checkbox" checked={item.visible} onChange={item.onChange} />
              {item.label}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ListPaginationFooter({
  summary,
  pageSize,
  pageSizes,
  onPageSizeChange,
  pageIndex,
  pageCount,
  onPrevious,
  onNext,
  canPrevious,
  canNext,
}: {
  summary: string;
  pageSize: number;
  pageSizes: number[];
  onPageSizeChange: (size: number) => void;
  pageIndex: number;
  pageCount: number;
  onPrevious: () => void;
  onNext: () => void;
  canPrevious: boolean;
  canNext: boolean;
}) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm text-foreground-muted">
      <span>{summary}</span>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          Satır
          <select
            className="rounded-md border border-border bg-surface px-2 py-1 text-sm"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
          >
            {pageSizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="secondary" size="sm" disabled={!canPrevious} onClick={onPrevious} aria-label="Önceki sayfa">
          <OpsIcon name="chevron_left" />
        </Button>
        <span>
          {pageIndex + 1} / {pageCount}
        </span>
        <Button type="button" variant="secondary" size="sm" disabled={!canNext} onClick={onNext} aria-label="Sonraki sayfa">
          <OpsIcon name="chevron_right" />
        </Button>
      </div>
    </footer>
  );
}

export function SegmentedFilter<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string; hint?: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-sunken p-1" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cn(
            'rounded-md px-3 py-1.5 text-sm transition-colors',
            value === option.value
              ? 'bg-surface-raised font-medium text-foreground shadow-sm'
              : 'text-foreground-muted hover:text-foreground',
          )}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.hint ? <span className="ml-1 text-foreground-subtle">{option.hint}</span> : null}
        </button>
      ))}
    </div>
  );
}