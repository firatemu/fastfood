'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

import { cn } from '../../lib/cn';
import {
  COLUMNS,
  defaultVisibility,
  loadVisibility,
  saveVisibility,
  toggleVisibility,
  visibleColumnIds,
  type ColumnId,
  type ColumnVisibility,
} from '../../lib/column-prefs';
import { Button } from '../ui/button';

import { OpsIcon } from './ops-icon';

export interface ColumnVisibilityMenuProps {
  open: boolean;
  onClose: () => void;
  visibility: ColumnVisibility;
  onChange: (next: ColumnVisibility) => void;
  anchorTop: number;
  anchorLeft: number;
}

export function ColumnVisibilityMenu(props: ColumnVisibilityMenuProps) {
  const firstToggleRef = useRef<HTMLInputElement | null>(null);
  const visibleCount = visibleColumnIds(props.visibility).length;
  const firstToggleId = COLUMNS.find((column) => !column.locked)?.id;

  useEffect(() => {
    if (props.open) firstToggleRef.current?.focus();
  }, [props.open]);

  if (!props.open) return null;

  const close = () => props.onClose();
  const reset = () => props.onChange(defaultVisibility());

  return (
    <div
      className="fixed z-50 w-[min(20.75rem,calc(100vw-1.5rem))] rounded-lg border border-border bg-surface-raised p-4 shadow-lg"
      role="dialog"
      aria-label="Kolon görünürlüğü"
      aria-modal="false"
      style={{ top: `${props.anchorTop}px`, left: `${props.anchorLeft}px` }}
      data-ff-columns-menu="open"
    >
      <header className="mb-3 flex items-start gap-3">
        <span
          className="flex size-9 items-center justify-center rounded-md border border-border bg-surface-sunken text-foreground-muted"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined">view_column</span>
        </span>
        <div className="min-w-0 flex-1">
          <strong className="block text-sm text-foreground">Tablo kolonları</strong>
          <span className="text-xs text-foreground-muted">{visibleCount} alan görünür</span>
        </div>
        <Button type="button" variant="ghost" size="sm" aria-label="Menüyü kapat" onClick={close}>
          <OpsIcon name="close" />
        </Button>
      </header>
      <p className="mb-3 text-xs text-foreground-muted">
        İş akışına göre alanları açıp kapatın. Seçiminiz bu tarayıcıda saklanır.
      </p>
      <ul className="max-h-64 space-y-1 overflow-auto">
        {COLUMNS.map((col) => {
          const enabled = col.locked ? true : props.visibility[col.id];
          return (
            <li key={col.id}>
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-md border border-transparent px-2 py-2 hover:border-border hover:bg-surface-sunken',
                  col.locked && 'opacity-80',
                )}
              >
                <input
                  type="checkbox"
                  ref={col.id === firstToggleId ? firstToggleRef : undefined}
                  className="size-4 rounded border-border"
                  checked={enabled}
                  disabled={col.locked}
                  onChange={() => props.onChange(toggleVisibility(props.visibility, col.id))}
                  data-ff-toggle-column={col.id}
                />
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm text-foreground">{col.label}</strong>
                  <span className="text-xs text-foreground-muted">{col.description}</span>
                </span>
                {col.locked ? (
                  <span className="text-xs font-medium text-foreground-subtle">Sabit</span>
                ) : null}
              </label>
            </li>
          );
        })}
      </ul>
      <footer className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-foreground-muted">
        <span>Tablo görünümü</span>
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          Varsayılana dön
        </Button>
      </footer>
    </div>
  );
}

export function useColumnVisibility(): {
  mounted: boolean;
  visibility: ColumnVisibility;
  setVisibility: (next: ColumnVisibility) => void;
  visibleIds: readonly ColumnId[];
} {
  const [mounted, setMounted] = useState(false);
  const [visibility, setVisibilityState] = useState<ColumnVisibility>(defaultVisibility);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setMounted(true);
      setVisibilityState(loadVisibility());
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const setVisibility = (next: ColumnVisibility) => {
    setVisibilityState(next);
    saveVisibility(next);
  };

  return {
    mounted,
    visibility,
    setVisibility,
    visibleIds: visibleColumnIds(visibility),
  };
}

export function useColumnMenuAnchor(triggerRef: RefObject<HTMLButtonElement | null>) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const node = triggerRef.current;
    if (node) {
      const rect = node.getBoundingClientRect();
      const width = Math.min(332, window.innerWidth - 24);
      const height = Math.min(460, window.innerHeight - 24);
      const top =
        rect.bottom + height + 8 <= window.innerHeight
          ? rect.bottom + 8
          : Math.max(12, rect.top - height - 8);
      setAnchor({
        top,
        left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
      });
    }
    setOpen(true);
  };

  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (target.closest('[data-ff-columns-menu="open"]')) return;
      if (target.closest('[data-ff-columns-trigger="true"]')) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onReposition = () => {
      const node = triggerRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const width = Math.min(332, window.innerWidth - 24);
      const height = Math.min(460, window.innerHeight - 24);
      const top =
        rect.bottom + height + 8 <= window.innerHeight
          ? rect.bottom + 8
          : Math.max(12, rect.top - height - 8);
      setAnchor({
        top,
        left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
      });
    };
    document.addEventListener('pointerdown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('pointerdown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, triggerRef]);

  return { open, toggle, close, anchor };
}