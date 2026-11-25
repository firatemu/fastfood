'use client';

export const RAIL_WIDTH_DEFAULT = 280;
export const RAIL_WIDTH_MIN = 232;
export const RAIL_WIDTH_MAX = 360;
const RECENTS_LIMIT = 4;

export type RailPreferences = {
  collapsed: boolean;
  width: number;
  favorites: readonly string[];
  closedGroups: readonly string[];
  recents: readonly string[];
};

const STORAGE_KEY = 'fastfood-admin-rail-v2';
const LEGACY_COLLAPSED_KEY = 'fastfood-admin-sidebar-collapsed';

const DEFAULTS: RailPreferences = {
  collapsed: false,
  width: RAIL_WIDTH_DEFAULT,
  favorites: [],
  closedGroups: [],
  recents: [],
};

const listeners = new Set<() => void>();
let cache: RailPreferences | null = null;

function clampWidth(value: unknown): number {
  const width = typeof value === 'number' && Number.isFinite(value) ? value : RAIL_WIDTH_DEFAULT;
  return Math.min(RAIL_WIDTH_MAX, Math.max(RAIL_WIDTH_MIN, Math.round(width)));
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

function read(): RailPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULTS,
        collapsed: window.localStorage.getItem(LEGACY_COLLAPSED_KEY) === '1',
      };
    }
    const parsed = JSON.parse(raw) as Partial<Record<keyof RailPreferences, unknown>>;
    return {
      collapsed: parsed.collapsed === true,
      width: clampWidth(parsed.width),
      favorites: [...new Set(stringList(parsed.favorites))],
      closedGroups: [...new Set(stringList(parsed.closedGroups))],
      recents: [...new Set(stringList(parsed.recents))].slice(0, RECENTS_LIMIT),
    };
  } catch {
    return DEFAULTS;
  }
}

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeRailPreferences(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cache = null;
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function getRailPreferences(): RailPreferences {
  cache ??= read();
  return cache;
}

export function getServerRailPreferences(): RailPreferences {
  return DEFAULTS;
}

export function updateRailPreferences(change: (current: RailPreferences) => RailPreferences) {
  const next = change(getRailPreferences());
  if (next === cache) return;
  cache = { ...next, width: clampWidth(next.width) };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Storage can be full or blocked; the in-memory value still drives this tab.
  }
  emit();
}

export function toggleListEntry(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

export function pushRecent(list: readonly string[], id: string): readonly string[] {
  if (list[0] === id) return list;
  return [id, ...list.filter((entry) => entry !== id)].slice(0, RECENTS_LIMIT);
}
