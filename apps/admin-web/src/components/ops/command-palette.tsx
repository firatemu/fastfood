'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  getAdminColorModeSnapshot,
  setAdminColorMode,
  subscribeAdminColorMode,
} from '../../lib/admin-color-mode';
import type { AdminNavItemDef } from '../../lib/admin-nav';
import { cn } from '../../lib/cn';

import { useBranchContext } from './branch-context';
import { NAV_ICON, OpsIcon } from './ops-icon';

function normalizeTurkish(raw: string): string {
  return raw
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/[ıİ]/g, 'i')
    .replace(/[şŞ]/g, 's')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[üÜ]/g, 'u')
    .replace(/[öÖ]/g, 'o')
    .replace(/[çÇ]/g, 'c');
}

type PaletteItem = {
  id: string;
  group: 'Hızlı işlemler' | 'Sayfalar' | 'Şube değiştir';
  label: string;
  subtitle?: string;
  icon: string;
  keywords: string;
  onSelect: () => void;
};

export function CommandPalette({
  open,
  onOpenChange,
  sections,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections: Array<{ id: string; label: string; items: AdminNavItemDef[] }>;
}) {
  const router = useRouter();
  const branch = useBranchContext();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  function handleOpenChange(next: boolean) {
    if (next) {
      setQuery('');
      setActiveIndex(0);
    }
    onOpenChange(next);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!open) {
          setQuery('');
          setActiveIndex(0);
        }
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: 'action:new-product',
        group: 'Hızlı işlemler',
        label: 'Yeni ürün oluştur (Product Studio)',
        subtitle: 'Katalog ürünü, fiyat, medya, modifiye ve alerjen tanımla',
        icon: 'add_box',
        keywords: 'yeni urun ekle katalog product studio olustur',
        onSelect: () => {
          onOpenChange(false);
          router.push('/catalog/products/new');
        },
      },
      {
        id: 'action:new-promotion',
        group: 'Hızlı işlemler',
        label: 'Yeni promosyon oluştur (Kampanya Stüdyosu)',
        subtitle: 'İndirim, kupon kodu, koşul ve şube kapsamı tanımla',
        icon: 'local_offer',
        keywords: 'yeni promosyon kampanya kupon indirim olustur',
        onSelect: () => {
          onOpenChange(false);
          router.push('/promotions/new');
        },
      },
      {
        id: 'action:toggle-theme',
        group: 'Hızlı işlemler',
        label: 'Tema görünümünü değiştir (Açık / Koyu)',
        subtitle: 'Kurumsal açık ve koyu mod arasında anında geçiş yap',
        icon: 'contrast',
        keywords: 'tema acik koyu dark light gorunum',
        onSelect: () => {
          const current = getAdminColorModeSnapshot();
          setAdminColorMode(current === 'dark' ? 'light' : 'dark');
          onOpenChange(false);
        },
      },
    ];

    for (const section of sections) {
      for (const item of section.items) {
        list.push({
          id: `nav:${item.id}`,
          group: 'Sayfalar',
          label: item.label,
          subtitle: section.label,
          icon: NAV_ICON[item.id] ?? 'circle',
          keywords: `${item.label} ${section.label} ${item.href}`,
          onSelect: () => {
            onOpenChange(false);
            router.push(item.href);
          },
        });
      }
    }

    for (const row of branch.branches.slice(0, 12)) {
      list.push({
        id: `branch:${row.id}`,
        group: 'Şube değiştir',
        label: row.name,
        subtitle: row.code ? `Şube kodu: ${row.code}` : 'Aktif şubeyi seç',
        icon: 'storefront',
        keywords: `${row.name} ${row.code ?? ''} sube degistir`,
        onSelect: () => {
          branch.setBranchId(row.id);
          onOpenChange(false);
        },
      });
    }

    return list;
  }, [branch, onOpenChange, router, sections]);

  const filtered = useMemo(() => {
    const needle = normalizeTurkish(query);
    if (!needle) return items.slice(0, 14);
    return items
      .filter((item) => normalizeTurkish(`${item.label} ${item.subtitle ?? ''} ${item.keywords}`).includes(needle))
      .slice(0, 16);
  }, [items, query]);

  const grouped = useMemo(() => {
    const map = new Map<PaletteItem['group'], PaletteItem[]>();
    for (const item of filtered) {
      const bucket = map.get(item.group) ?? [];
      bucket.push(item);
      map.set(item.group, bucket);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (event.key === 'Enter' && filtered[safeIndex]) {
      event.preventDefault();
      filtered[safeIndex].onSelect();
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-label="Hızlı komut paleti"
          className="fixed top-[14vh] left-1/2 z-50 w-[min(92vw,38rem)] -translate-x-1/2 overflow-hidden rounded-2xl border border-border-strong bg-surface-raised text-foreground shadow-md focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Hızlı komut paleti</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Sayfalar, hızlı aksiyonlar ve şubeler arasında klavye ile arayın.
          </DialogPrimitive.Description>

          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
            <span className="text-foreground-subtle">
              <OpsIcon name="search" />
            </span>
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Sayfa, şube veya hızlı işlem ara…"
              className="w-full bg-transparent text-base text-foreground placeholder:text-foreground-subtle focus:outline-none"
            />
            <kbd className="rounded-md border border-border bg-surface-sunken px-1.5 py-0.5 font-mono text-xs text-foreground-muted">
              ESC
            </kbd>
          </div>

          <div className="max-h-[52vh] overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-foreground-muted">
                &ldquo;{query}&rdquo; için eşleşen sayfa veya işlem bulunamadı.
              </div>
            ) : (
              grouped.map(([group, groupItems]) => (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-3 py-1.5 text-xs font-semibold tracking-wider text-foreground-subtle uppercase">
                    {group}
                  </p>
                  <ul className="space-y-0.5">
                    {groupItems.map((item) => {
                      const flatIndex = filtered.indexOf(item);
                      const isActive = flatIndex === safeIndex;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={item.onSelect}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                              isActive
                                ? 'bg-primary/12 text-foreground'
                                : 'text-foreground-muted hover:bg-surface-sunken/70 hover:text-foreground',
                            )}
                          >
                            <span
                              className={cn(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                                isActive
                                  ? 'border-primary/40 bg-primary/15 text-primary'
                                  : 'border-border bg-surface-sunken text-foreground-muted',
                              )}
                            >
                              <OpsIcon name={item.icon} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-foreground">
                                {item.label}
                              </span>
                              {item.subtitle ? (
                                <span className="block truncate text-xs text-foreground-subtle">
                                  {item.subtitle}
                                </span>
                              ) : null}
                            </span>
                            {isActive ? (
                              <kbd className="rounded border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-foreground-subtle">
                                ↵
                              </kbd>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border bg-surface-sunken/60 px-4 py-2 text-xs text-foreground-subtle">
            <span>↑↓ ile gezin · Enter ile aç</span>
            <span className="font-mono">⌘K / Ctrl+K</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

// Re-export helper so callers don't need extra imports
export { subscribeAdminColorMode };
