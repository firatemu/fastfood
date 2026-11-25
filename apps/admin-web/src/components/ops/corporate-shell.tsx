'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type ReactNode,
} from 'react';

import { a5ScopeTag } from '../../lib/access-ops';
import {
  getAdminColorModeSnapshot,
  setAdminColorMode,
  subscribeAdminColorMode,
} from '../../lib/admin-color-mode';
import {
  ADMIN_NAV_SECTIONS,
  adminPageForPath,
  adminPagePermissionForPath,
  adminTitleForPath,
  breadcrumbsForPath,
  isNavActive,
  type AdminNavItemDef,
} from '../../lib/admin-nav';
import {
  isA2Path,
  isA4Path,
  isA5Path,
  isRouteIdentifiedBranchPath,
  routeBranchId,
} from '../../lib/admin-routes';
import { clearStaffSession } from '../../lib/api';
import { cn } from '../../lib/cn';
import {
  RAIL_WIDTH_DEFAULT,
  RAIL_WIDTH_MAX,
  RAIL_WIDTH_MIN,
  getRailPreferences,
  getServerRailPreferences,
  pushRecent,
  subscribeRailPreferences,
  toggleListEntry,
  updateRailPreferences,
  type RailPreferences,
} from '../../lib/rail-preferences';
import { useClientMounted } from '../../lib/use-client-mounted';
import { useStaffLoggedIn, useStaffSessionRestoring } from '../../lib/use-staff-logged-in';
import { Button } from '../ui/button';
import { Menu, MenuItem } from '../ui/menu';
import { Select, SelectItem } from '../ui/select';
import { Tooltip, TooltipProvider } from '../ui/tooltip';

import { useBranchContext } from './branch-context';
import { CommandPalette } from './command-palette';
import { NAV_ICON, OpsIcon } from './ops-icon';
import { useOpsSync } from './ops-sync';
import { navIconForPath, OpsTabs, type OpsTab } from './ops-tabs';
import { SyncIndicator } from './ops-ui';
import { hasStaffPermission, useStaffAccess } from './staff-access-context';
import { useRailCounters, type RailCounters } from './use-rail-counters';

function normalizeNavQuery(raw: string): string {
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

const OPEN_TABS_KEY = 'fastfood-admin-open-tabs';
const RAIL_COLLAPSED_WIDTH = 76;

function readOpenTabs(): OpsTab[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(OPEN_TABS_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter(
      (tab): tab is OpsTab =>
        typeof tab === 'object' &&
        tab !== null &&
        typeof tab.href === 'string' &&
        typeof tab.label === 'string' &&
        typeof tab.icon === 'string',
    );
  } catch {
    return [];
  }
}

function a4ScopeTag(pathname: string): string | null {
  if (!isA4Path(pathname)) return null;
  if (
    pathname === '/promotions' ||
    pathname.startsWith('/promotions/') ||
    pathname === '/notifications' ||
    pathname.startsWith('/notifications/')
  ) {
    return 'Küresel pazarlama';
  }
  if (pathname === '/payments' || pathname.startsWith('/payments/') || pathname === '/refunds') {
    return 'Küresel ödeme';
  }
  return 'Küresel müşteri';
}

function ShellBreadcrumb({ pathname }: { pathname: string }) {
  const crumbs = breadcrumbsForPath(pathname);
  return (
    <nav aria-label="Sayfa konumu" className="min-w-0 flex-1">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-foreground-muted">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${index}`} className="inline-flex min-w-0 items-center gap-1">
              {index > 0 ? (
                <span className="text-foreground-subtle" aria-hidden="true">
                  /
                </span>
              ) : null}
              {crumb.href && !isLast ? (
                <Link
                  href={crumb.href}
                  className="truncate hover:text-foreground"
                  onClick={(e) => e.stopPropagation()}
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  className={cn(
                    'truncate',
                    isLast ? 'font-semibold text-foreground' : 'text-foreground-muted',
                  )}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

type RailEntry = { item: AdminNavItemDef; sectionLabel: string };

function highlightMatch(label: string, query: string): ReactNode {
  if (!query) return label;
  // normalizeNavQuery maps every character 1:1, so indexes line up with the label.
  const index = normalizeNavQuery(label).indexOf(query);
  if (index < 0) return label;
  return (
    <>
      {label.slice(0, index)}
      <mark className="pr-mark">{label.slice(index, index + query.length)}</mark>
      {label.slice(index + query.length)}
    </>
  );
}

function railLinks(root: HTMLElement | null): HTMLElement[] {
  return Array.from(root?.querySelectorAll<HTMLElement>('[data-admin-nav-link]') ?? []).filter(
    (element) => element.getClientRects().length > 0 && !element.closest('[inert]'),
  );
}

type RailLinkProps = {
  entry: RailEntry;
  active: boolean;
  collapsed: boolean;
  query: string;
  counter: number | undefined;
  favorite: boolean;
  onToggleFavorite: (id: string) => void;
  onNavigate: () => void;
};

function RailLink({
  entry,
  active,
  collapsed,
  query,
  counter,
  favorite,
  onToggleFavorite,
  onNavigate,
}: RailLinkProps) {
  const { item } = entry;
  const live = typeof counter === 'number' && counter > 0;
  const link = (
    <Link
      href={item.href}
      data-admin-nav-item={item.id}
      data-admin-nav-link
      className={cn('pr-link', active && 'is-active')}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? (live ? `${item.label}, ${counter} aktif` : item.label) : undefined}
      onClick={onNavigate}
    >
      <span className="pr-link__icon" aria-hidden="true">
        <OpsIcon name={NAV_ICON[item.id] ?? 'circle'} />
        {collapsed && live ? <span className="pr-dot" /> : null}
      </span>
      {collapsed ? null : (
        <span className="pr-link__label">{highlightMatch(item.label, query)}</span>
      )}
      {!collapsed && live ? (
        <span className="pr-count">
          <span className="sr-only">, </span>
          {counter > 99 ? '99+' : counter}
          <span className="sr-only"> aktif</span>
        </span>
      ) : null}
    </Link>
  );
  return (
    <li className={cn('pr-item', live && 'has-count')}>
      {collapsed ? (
        <Tooltip content={live ? `${item.label} · ${counter}` : item.label} side="right">
          {link}
        </Tooltip>
      ) : (
        link
      )}
      {collapsed ? null : (
        <button
          type="button"
          className={cn('pr-pin', favorite && 'is-on')}
          aria-label={favorite ? `${item.label} sabitlemesini kaldır` : `${item.label} sabitle`}
          aria-pressed={favorite}
          onClick={() => onToggleFavorite(item.id)}
        >
          <OpsIcon name="keep" />
        </button>
      )}
    </li>
  );
}

type ShellRailProps = {
  pathname: string;
  collapsed: boolean;
  mobileOpen: boolean;
  width: number;
  prefs: RailPreferences;
  sections: Array<{ id: string; label: string; pinned?: boolean; items: AdminNavItemDef[] }>;
  entries: ReadonlyMap<string, RailEntry>;
  navFilter: string;
  query: string;
  onFilterChange: (value: string) => void;
  counters: RailCounters;
  roleLabel: string;
  scopeLabel: string;
  isSuperAdmin: boolean;
  colorMode: string;
  railRef: RefObject<HTMLElement | null>;
  shellRef: RefObject<HTMLDivElement | null>;
  filterRef: RefObject<HTMLInputElement | null>;
  mobileCloseRef: RefObject<HTMLButtonElement | null>;
  onNavigate: () => void;
  onCloseMobile: () => void;
  onToggleCollapsed: () => void;
  onSignOut: () => void;
};

function ShellRail({
  pathname,
  collapsed,
  mobileOpen,
  width,
  prefs,
  sections,
  entries,
  navFilter,
  query,
  onFilterChange,
  counters,
  roleLabel,
  scopeLabel,
  isSuperAdmin,
  colorMode,
  railRef,
  shellRef,
  filterRef,
  mobileCloseRef,
  onNavigate,
  onCloseMobile,
  onToggleCollapsed,
  onSignOut,
}: ShellRailProps) {
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const shuttleRef = useRef<HTMLSpanElement>(null);
  const searching = query.length > 0;
  const isMac = useMemo(() => /Mac|iPhone|iPad/.test(navigator.platform), []);

  const activeId = useMemo(() => {
    for (const entry of entries.values()) {
      if (isNavActive(pathname, entry.item)) return entry.item.id;
    }
    return null;
  }, [entries, pathname]);

  const matches = useCallback(
    (entry: RailEntry) =>
      !searching || normalizeNavQuery(`${entry.item.label} ${entry.sectionLabel}`).includes(query),
    [query, searching],
  );

  const favorites = prefs.favorites
    .map((id) => entries.get(id))
    .filter((entry): entry is RailEntry => Boolean(entry) && matches(entry as RailEntry));
  const recents = searching
    ? []
    : prefs.recents
        .filter((id) => id !== activeId && !prefs.favorites.includes(id))
        .map((id) => entries.get(id))
        .filter((entry): entry is RailEntry => Boolean(entry))
        .slice(0, 3);

  function toggleFavorite(id: string) {
    updateRailPreferences((current) => ({
      ...current,
      favorites: toggleListEntry(current.favorites, id),
    }));
  }

  function toggleGroup(id: string) {
    updateRailPreferences((current) => ({
      ...current,
      closedGroups: toggleListEntry(current.closedGroups, id),
    }));
  }

  const placeShuttle = useCallback(() => {
    const nav = navRef.current;
    const shuttle = shuttleRef.current;
    if (!nav || !shuttle) return;
    const target = railLinks(nav).find((link) => link.getAttribute('aria-current') === 'page');
    if (!target) {
      shuttle.style.opacity = '0';
      return;
    }
    const navBox = nav.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    shuttle.style.opacity = '1';
    shuttle.style.height = `${box.height}px`;
    shuttle.style.width = `${box.width}px`;
    shuttle.style.transform = `translate(${box.left - navBox.left}px, ${box.top - navBox.top + nav.scrollTop}px)`;
    if (!shuttle.dataset.ready) {
      requestAnimationFrame(() => {
        if (shuttleRef.current) shuttleRef.current.dataset.ready = 'true';
      });
    }
  }, []);

  useLayoutEffect(() => {
    placeShuttle();
  });

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const observer = new ResizeObserver(() => placeShuttle());
    for (const list of nav.querySelectorAll('.pr-group__list, .pr-list')) observer.observe(list);
    observer.observe(nav);
    nav.addEventListener('transitionend', placeShuttle);
    return () => {
      observer.disconnect();
      nav.removeEventListener('transitionend', placeShuttle);
    };
  }, [placeShuttle, sections, collapsed, favorites.length, recents.length]);

  function startResize(event: ReactPointerEvent<HTMLDivElement>) {
    const shell = shellRef.current;
    const rail = railRef.current;
    if (!shell || !rail || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const left = rail.getBoundingClientRect().left;
    let next = width;
    shell.classList.add('is-rail-resizing');
    const move = (moveEvent: PointerEvent) => {
      next = Math.min(RAIL_WIDTH_MAX, Math.max(RAIL_WIDTH_MIN, moveEvent.clientX - left));
      shell.style.setProperty('--pr-col', `${next}px`);
    };
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
      shell.classList.remove('is-rail-resizing');
      updateRailPreferences((current) => ({ ...current, width: next }));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  }

  function nudgeWidth(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 32 : 8;
    const delta = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : undefined;
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      updateRailPreferences((current) => ({
        ...current,
        width: event.key === 'Home' ? RAIL_WIDTH_MIN : RAIL_WIDTH_MAX,
      }));
      return;
    }
    if (delta === undefined) return;
    event.preventDefault();
    updateRailPreferences((current) => ({ ...current, width: current.width + delta }));
  }

  function openFirstMatch() {
    const first = railLinks(navRef.current)[0];
    const href = first?.getAttribute('href');
    if (!href) return;
    onFilterChange('');
    onNavigate();
    router.push(href);
  }

  const renderLinks = (list: readonly RailEntry[], keyPrefix: string) =>
    list.map((entry) => (
      <RailLink
        key={`${keyPrefix}-${entry.item.id}`}
        entry={entry}
        active={entry.item.id === activeId}
        collapsed={collapsed}
        query={query}
        counter={counters[entry.item.id as keyof RailCounters]}
        favorite={prefs.favorites.includes(entry.item.id)}
        onToggleFavorite={toggleFavorite}
        onNavigate={onNavigate}
      />
    ));

  const shortcutHint = isMac ? '⌘K' : 'Ctrl K';

  return (
    <aside
      id="admin-rail"
      ref={railRef}
      className={cn('ops-rail pr-rail', collapsed && 'is-collapsed')}
      aria-label="Uygulama menüsü"
      role={mobileOpen ? 'dialog' : undefined}
      aria-modal={mobileOpen ? true : undefined}
    >
      <div className="pr-head">
        <Link href="/" className="pr-brand" aria-label="Burger Home ana sayfa" onClick={onNavigate}>
          {collapsed ? (
            <span className="pr-brand__mark" aria-hidden="true">
              BH
            </span>
          ) : (
            <>
              <Image
                className="pr-brand__wordmark"
                src="/brand/burger-home-wordmark.png"
                alt=""
                width={132}
                height={44}
                priority
              />
              <span className="pr-brand__caption">Yönetim merkezi · canlı</span>
            </>
          )}
        </Link>
        {mobileOpen ? (
          <button
            type="button"
            ref={mobileCloseRef}
            className="pr-icon-btn"
            aria-label="Menüyü kapat"
            onClick={onCloseMobile}
          >
            <OpsIcon name="close" />
          </button>
        ) : collapsed ? null : (
          <Tooltip content="Menüyü daralt  [" side="right">
            <button
              type="button"
              className="pr-icon-btn"
              aria-label="Menüyü daralt"
              onClick={onToggleCollapsed}
            >
              <OpsIcon name="left_panel_close" />
            </button>
          </Tooltip>
        )}
      </div>

      <div className="pr-search-row">
        {collapsed ? (
          <Tooltip content={`Sayfa ara · ${shortcutHint}`} side="right">
            <button
              type="button"
              className="pr-search-btn"
              aria-label="Sayfa ara"
              onClick={() => {
                onToggleCollapsed();
                requestAnimationFrame(() => filterRef.current?.focus());
              }}
            >
              <OpsIcon name="search" />
            </button>
          </Tooltip>
        ) : (
          <label className="pr-search">
            <OpsIcon name="search" />
            <input
              ref={filterRef}
              type="search"
              value={navFilter}
              onChange={(event) => onFilterChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && navFilter.length > 0) {
                  event.preventDefault();
                  onFilterChange('');
                } else if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  railLinks(navRef.current)[0]?.focus();
                } else if (event.key === 'Enter' && navFilter.length > 0) {
                  event.preventDefault();
                  openFirstMatch();
                }
              }}
              placeholder="Sayfa ara"
              aria-label="Menüde ara"
              aria-describedby="pr-search-hint"
              autoComplete="off"
              spellCheck={false}
              data-admin-nav-search
            />
            {navFilter ? (
              <button
                type="button"
                className="pr-search__clear"
                aria-label="Aramayı temizle"
                onClick={() => {
                  onFilterChange('');
                  filterRef.current?.focus();
                }}
              >
                <OpsIcon name="close" />
              </button>
            ) : (
              <kbd className="pr-kbd" aria-hidden="true">
                {shortcutHint}
              </kbd>
            )}
            <span id="pr-search-hint" className="sr-only">
              Enter ilk sonucu açar, aşağı ok sonuçlara geçer.
            </span>
          </label>
        )}
      </div>

      <nav ref={navRef} className="ops-side__nav pr-nav" aria-label="Birincil navigasyon">
        <span ref={shuttleRef} className="pr-shuttle" aria-hidden="true" />
        {searching && sections.length === 0 && favorites.length === 0 ? (
          <p className="pr-empty" data-admin-nav-empty>
            &ldquo;{navFilter}&rdquo; ile eşleşen sayfa yok.
          </p>
        ) : null}

        {favorites.length > 0 ? (
          <section className="pr-group pr-group--static" aria-label="Sabitlenenler">
            {collapsed ? (
              <div className="pr-divider" />
            ) : (
              <p className="pr-group__title">Sabitlenenler</p>
            )}
            <ul className="pr-list">{renderLinks(favorites, 'fav')}</ul>
          </section>
        ) : null}

        {recents.length > 0 && !collapsed ? (
          <section className="pr-group pr-group--static" aria-label="Son ziyaretler">
            <p className="pr-group__title">Son ziyaretler</p>
            <ul className="pr-list pr-list--quiet">{renderLinks(recents, 'recent')}</ul>
          </section>
        ) : null}

        {sections.map((section) => {
          const sectionEntries = section.items
            .map((item) => entries.get(item.id))
            .filter((entry): entry is RailEntry => Boolean(entry));
          if (section.pinned) {
            return (
              <ul key={section.id} className="pr-list" data-admin-nav-section={section.id}>
                {renderLinks(sectionEntries, section.id)}
              </ul>
            );
          }
          const open = collapsed || searching || !prefs.closedGroups.includes(section.id);
          const groupLive = sectionEntries.reduce(
            (sum, entry) => sum + (counters[entry.item.id as keyof RailCounters] ?? 0),
            0,
          );
          const bodyId = `pr-group-${section.id}`;
          return (
            <section key={section.id} className="pr-group" data-admin-nav-section={section.id}>
              {collapsed ? (
                <div className="pr-divider" />
              ) : (
                <button
                  type="button"
                  className="pr-group__head"
                  aria-expanded={open}
                  aria-controls={bodyId}
                  disabled={searching}
                  onClick={() => toggleGroup(section.id)}
                >
                  <span className="pr-group__title">{section.label}</span>
                  {!open && groupLive > 0 ? (
                    <span className="pr-group__live">{groupLive}</span>
                  ) : null}
                  {!open ? <span className="pr-group__count">{sectionEntries.length}</span> : null}
                  <span className="pr-group__chevron" aria-hidden="true">
                    <OpsIcon name="expand_more" />
                  </span>
                </button>
              )}
              <div id={bodyId} className="pr-group__body" data-open={open} inert={!open}>
                <ul className="pr-group__list">{renderLinks(sectionEntries, section.id)}</ul>
              </div>
            </section>
          );
        })}
      </nav>

      <div className="pr-foot">
        {collapsed ? (
          <Tooltip content="Menüyü genişlet  [" side="right">
            <button
              type="button"
              className="pr-icon-btn pr-foot__expand"
              aria-label="Menüyü genişlet"
              onClick={onToggleCollapsed}
            >
              <OpsIcon name="left_panel_open" />
            </button>
          </Tooltip>
        ) : null}
        <Menu
          trigger={
            <button type="button" className="pr-user" aria-label={`Oturum: ${roleLabel}`}>
              <span className="pr-user__avatar" aria-hidden="true">
                <OpsIcon name={isSuperAdmin ? 'shield_person' : 'person'} />
              </span>
              {collapsed ? null : (
                <>
                  <span className="pr-user__text">
                    <strong>{roleLabel}</strong>
                    <small>{scopeLabel}</small>
                  </span>
                  <OpsIcon name="unfold_more" />
                </>
              )}
            </button>
          }
        >
          <MenuItem onSelect={() => setAdminColorMode(colorMode === 'dark' ? 'light' : 'dark')}>
            {colorMode === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
          </MenuItem>
          <MenuItem onSelect={onToggleCollapsed}>
            {collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
          </MenuItem>
          <MenuItem onSelect={onSignOut}>Çıkış yap</MenuItem>
        </Menu>
      </div>

      {collapsed || mobileOpen ? null : (
        <div
          className="pr-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label="Menü genişliği"
          aria-valuemin={RAIL_WIDTH_MIN}
          aria-valuemax={RAIL_WIDTH_MAX}
          aria-valuenow={width}
          tabIndex={0}
          onPointerDown={startResize}
          onKeyDown={nudgeWidth}
          onDoubleClick={() =>
            updateRailPreferences((current) => ({ ...current, width: RAIL_WIDTH_DEFAULT }))
          }
        />
      )}
    </aside>
  );
}

export function CorporateShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useClientMounted();
  const loggedIn = useStaffLoggedIn();
  const restoring = useStaffSessionRestoring();
  const [navOpen, setNavOpen] = useState(false);
  const railPrefs = useSyncExternalStore(
    subscribeRailPreferences,
    getRailPreferences,
    getServerRailPreferences,
  );
  const sidebarCollapsed = railPrefs.collapsed && !navOpen;
  const [navFilter, setNavFilter] = useState('');
  const colorMode = useSyncExternalStore(
    subscribeAdminColorMode,
    getAdminColorModeSnapshot,
    () => 'dark',
  );
  const [openTabs, setOpenTabs] = useState<OpsTab[]>([]);
  const [tabsReady, setTabsReady] = useState(false);
  const railRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const branch = useBranchContext();
  const sync = useOpsSync();

  const access = useStaffAccess();
  const normalizedNavFilter = useMemo(() => normalizeNavQuery(navFilter), [navFilter]);
  const sections = useMemo(
    () =>
      ADMIN_NAV_SECTIONS.map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          const permission = adminPagePermissionForPath(item.href, 'view');
          if (permission && !hasStaffPermission(access, permission)) return false;
          if (normalizedNavFilter.length === 0) return true;
          return normalizeNavQuery(`${item.label} ${section.label}`).includes(normalizedNavFilter);
        }),
      })).filter((section) => section.items.length > 0),
    [access, normalizedNavFilter],
  );
  const railEntries = useMemo(() => {
    const entries = new Map<string, RailEntry>();
    for (const section of ADMIN_NAV_SECTIONS) {
      for (const item of section.items) {
        const permission = adminPagePermissionForPath(item.href, 'view');
        if (permission && !hasStaffPermission(access, permission)) continue;
        entries.set(item.id, { item, sectionLabel: section.label });
      }
    }
    return entries;
  }, [access]);
  const canSeeOrders = railEntries.has('orders') || railEntries.has('kitchen');
  const railCounters = useRailCounters(branch.branchId, canSeeOrders, sync.lastSyncAt);
  const navFilterRef = useRef<HTMLInputElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const isStandalone = pathname === '/login' || pathname.startsWith('/invite/');
  const pageKey = adminPageForPath(pathname);
  const pagePermission = pageKey ? adminPagePermissionForPath(pathname, 'view') : null;
  const pageDenied = Boolean(pagePermission && !hasStaffPermission(access, pagePermission));
  const pageTitle = adminTitleForPath(pathname);

  useEffect(() => {
    if (!mounted || !loggedIn) return;
    for (const section of ADMIN_NAV_SECTIONS) {
      const item = section.items.find((candidate) => isNavActive(pathname, candidate));
      if (!item) continue;
      updateRailPreferences((current) => {
        const recents = pushRecent(current.recents, item.id);
        const closedGroups = current.closedGroups.includes(section.id)
          ? current.closedGroups.filter((id) => id !== section.id)
          : current.closedGroups;
        return recents === current.recents && closedGroups === current.closedGroups
          ? current
          : { ...current, recents, closedGroups };
      });
      return;
    }
  }, [loggedIn, mounted, pathname]);

  useEffect(() => {
    if (!mounted) return;
    if (isStandalone) return;
    if (restoring) return;
    if (!loggedIn) {
      router.replace('/login');
      return;
    }
    if (access.loading) return;
    if (access.error) {
      clearStaffSession();
      router.replace('/login');
      return;
    }
    if (pageDenied) {
      const target = pagePermission
        ? `/access-denied?code=${encodeURIComponent(pagePermission)}`
        : '/access-denied';
      router.replace(target);
    }
  }, [
    access.error,
    access.loading,
    isStandalone,
    loggedIn,
    mounted,
    pageDenied,
    pagePermission,
    restoring,
    router,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOpenTabs(
        readOpenTabs().filter((tab) => {
          const permission = adminPagePermissionForPath(tab.href, 'view');
          return !permission || hasStaffPermission(access, permission);
        }),
      );
      setTabsReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [access]);

  useEffect(() => {
    if (!tabsReady || !loggedIn || access.loading || pageDenied) return;
    window.localStorage.setItem(OPEN_TABS_KEY, JSON.stringify(openTabs));
  }, [access.loading, loggedIn, openTabs, pageDenied, tabsReady]);

  useEffect(() => {
    if (!tabsReady) return;
    const timer = window.setTimeout(() => {
      setOpenTabs((current) => {
        const existing = current.find((tab) => tab.href === pathname);
        if (existing && existing.label === adminTitleForPath(pathname)) return current;
        const nextTab: OpsTab = {
          href: pathname,
          label: adminTitleForPath(pathname),
          icon: navIconForPath(pathname),
        };
        if (existing) return current.map((tab) => (tab.href === pathname ? nextTab : tab));
        return [...current, nextTab];
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [access.loading, loggedIn, pageDenied, pathname, tabsReady]);

  useEffect(() => {
    if (!navOpen) return;
    mobileCloseRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNavOpen(false);
        requestAnimationFrame(() => menuButtonRef.current?.focus());
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        railRef.current?.querySelectorAll<HTMLElement>('a, button') ?? [],
      ).filter(
        (element) => element.getClientRects().length > 0 && !element.hasAttribute('disabled'),
      );
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable[focusable.length - 1]?.focus();
      } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        event.preventDefault();
        focusable[0]?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navOpen]);

  useEffect(() => {
    const focusSearch = () => {
      navFilterRef.current?.focus();
      navFilterRef.current?.select();
    };
    const handleNavKeys = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          if (getRailPreferences().collapsed && window.matchMedia('(min-width: 768px)').matches) {
            updateRailPreferences((current) => ({ ...current, collapsed: false }));
            requestAnimationFrame(focusSearch);
          } else {
            focusSearch();
          }
        }
        return;
      }
      const target = event.target as HTMLElement | null;
      const typing =
        target?.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '');
      if (event.key === '[' && !typing && window.matchMedia('(min-width: 768px)').matches) {
        event.preventDefault();
        updateRailPreferences((current) => ({ ...current, collapsed: !current.collapsed }));
        return;
      }
      const insideRail = target ? railRef.current?.contains(target) : false;
      if (!insideRail) return;
      if (target?.tagName === 'INPUT' && event.key !== 'Escape') return;
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;

      const links = railLinks(railRef.current);
      if (links.length === 0) return;

      const currentIndex = links.indexOf(document.activeElement as HTMLElement);
      event.preventDefault();
      const nextIndex =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? links.length - 1
            : event.key === 'ArrowDown'
              ? Math.min(currentIndex + 1, links.length - 1)
              : Math.max(currentIndex - 1, 0);
      links[nextIndex]?.focus();
    };
    window.addEventListener('keydown', handleNavKeys);
    return () => window.removeEventListener('keydown', handleNavKeys);
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setNavOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function closeMobileNav() {
    setNavOpen(false);
    requestAnimationFrame(() => menuButtonRef.current?.focus());
  }

  function selectTab(href: string) {
    if (href !== pathname) router.push(href);
  }

  function closeTab(href: string) {
    const index = openTabs.findIndex((tab) => tab.href === href);
    if (index < 0) return;
    const remaining = openTabs.filter((tab) => tab.href !== href);
    if (href !== pathname) {
      setOpenTabs(remaining);
      return;
    }
    const nextTab = remaining[index] ??
      remaining[index - 1] ?? {
        href: '/',
        label: adminTitleForPath('/'),
        icon: navIconForPath('/'),
      };
    setOpenTabs(remaining.length ? remaining : [nextTab]);
    router.push(nextTab.href);
  }

  function closeOtherTabs() {
    const active = openTabs.find((tab) => tab.href === pathname);
    if (active) setOpenTabs([active]);
  }

  function closeTabsToRight() {
    const index = openTabs.findIndex((tab) => tab.href === pathname);
    if (index >= 0) setOpenTabs(openTabs.slice(0, index + 1));
  }

  function closeAllTabs() {
    const homeTab: OpsTab = {
      href: '/',
      label: adminTitleForPath('/'),
      icon: navIconForPath('/'),
    };
    setOpenTabs([homeTab]);
    if (pathname !== '/') router.push('/');
  }

  function signOut() {
    clearStaffSession();
    router.push('/login');
  }

  if (isStandalone) return <>{children}</>;
  if (!mounted || restoring || !loggedIn || access.loading) {
    return (
      <div className="ops-access-loading" role="status">
        Yetkiler yükleniyor…
      </div>
    );
  }
  if (access.error)
    return (
      <div className="ops-access-loading" role="alert">
        Oturum doğrulanamadı. Giriş sayfasına yönlendiriliyorsunuz.
      </div>
    );
  if (pageDenied)
    return (
      <div className="ops-access-loading" role="status">
        Erişim denetleniyor…
      </div>
    );

  const branchSelectValue = routeBranchId(pathname) ?? branch.branchId;

  function scopeControl() {
    if (!access.isSuperAdmin) {
      return (
        <span className="ops-scope-tag rounded-md border border-border px-2 py-1 text-xs text-foreground-muted">
          {branch.selected?.name ?? 'Atanmış şube'}
        </span>
      );
    }
    if (isA2Path(pathname)) {
      return <span className="ops-scope-tag">Küresel katalog</span>;
    }
    if (pathname === '/branches') {
      return <span className="ops-scope-tag">Küresel şube listesi</span>;
    }
    const a4 = a4ScopeTag(pathname);
    if (a4) return <span className="ops-scope-tag">{a4}</span>;
    if (isA5Path(pathname) && a5ScopeTag(pathname)) {
      return <span className="ops-scope-tag">{a5ScopeTag(pathname)}</span>;
    }
    return (
      <div className="min-w-[10rem]">
        <Select
          value={branchSelectValue}
          onValueChange={(next) => {
            branch.setBranchId(next);
            if (isRouteIdentifiedBranchPath(pathname)) {
              router.push(`/branches/${next}`);
            }
          }}
          placeholder={pathname === '/couriers' ? 'Teslimat şubesi' : 'Şube'}
        >
          {branch.branches.length === 0 ? (
            <SelectItem value={branch.branchId}>Şube yükleniyor</SelectItem>
          ) : (
            branch.branches.map((row) => (
              <SelectItem key={row.id} value={row.id}>
                {row.name}
              </SelectItem>
            ))
          )}
        </Select>
      </div>
    );
  }

  const railRoleLabel = access.isSuperAdmin ? 'Süper yönetici' : 'Şube personeli';
  const railScopeLabel = access.isSuperAdmin
    ? `Tüm şubeler · ${branch.branches.length}`
    : (branch.selected?.name ?? 'Atanmış şube');
  const railColumn = sidebarCollapsed ? RAIL_COLLAPSED_WIDTH : railPrefs.width;

  return (
    <div
      ref={shellRef}
      className={cn(
        'ops-shell corporate-shell min-h-screen bg-surface text-foreground',
        navOpen && 'ops-shell--nav',
        sidebarCollapsed && 'corporate-shell--collapsed',
      )}
      style={{ '--pr-col': `${railColumn}px` } as CSSProperties}
      data-admin-corporate-shell
      data-admin-theme="fastfood-navy"
      data-pass-rail
    >
      <a href="#admin-main" className="ops-skip">
        İçeriğe geç
      </a>
      {navOpen ? (
        <button
          type="button"
          className="ops-side__scrim"
          aria-label="Menüyü kapat"
          onClick={closeMobileNav}
        />
      ) : null}
      <TooltipProvider>
        <ShellRail
          pathname={pathname}
          collapsed={sidebarCollapsed}
          mobileOpen={navOpen}
          width={railPrefs.width}
          prefs={railPrefs}
          sections={sections}
          entries={railEntries}
          navFilter={navFilter}
          query={normalizedNavFilter}
          onFilterChange={setNavFilter}
          counters={railCounters}
          roleLabel={railRoleLabel}
          scopeLabel={railScopeLabel}
          isSuperAdmin={access.isSuperAdmin}
          colorMode={colorMode}
          railRef={railRef}
          shellRef={shellRef}
          filterRef={navFilterRef}
          mobileCloseRef={mobileCloseRef}
          onNavigate={() => setNavOpen(false)}
          onCloseMobile={closeMobileNav}
          onToggleCollapsed={() =>
            updateRailPreferences((current) => ({ ...current, collapsed: !current.collapsed }))
          }
          onSignOut={signOut}
        />
      </TooltipProvider>
      <header className="ops-topbar corporate-shell__topbar" role="banner">
        <button
          type="button"
          ref={menuButtonRef}
          className="ops-topbar__menu"
          aria-label={navOpen ? 'Menüyü kapat' : 'Menüyü aç'}
          aria-controls="admin-rail"
          aria-expanded={navOpen}
          onClick={() => setNavOpen((v) => !v)}
        >
          <OpsIcon name={navOpen ? 'close' : 'menu'} />
        </button>
        <div className="ops-topbar__context min-w-0 flex-1">
          <ShellBreadcrumb pathname={pathname} />
          <span className="sr-only">{pageTitle}</span>
        </div>
        <div className="ops-topbar__tools">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden items-center gap-2 rounded-xl border border-border bg-surface-sunken/70 px-3 py-1.5 text-xs font-medium text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground md:inline-flex"
            aria-label="Hızlı komut paletini aç (Ctrl+K)"
            title="Hızlı arama ve komutlar (⌘K / Ctrl+K)"
          >
            <OpsIcon name="search" />
            <span>Hızlı komut…</span>
            <kbd className="rounded border border-border bg-surface-raised px-1.5 py-0.5 font-mono text-[11px] text-foreground-subtle">
              ⌘K
            </kbd>
          </button>
          {scopeControl()}
          <SyncIndicator
            lastSyncAt={sync.lastSyncAt}
            stale={sync.stale}
            refreshing={sync.refreshing}
            onRefresh={() => void sync.refresh()}
          />
          <button
            type="button"
            className="ops-topbar__theme-toggle hidden lg:inline-flex"
            aria-label={colorMode === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
            aria-pressed={colorMode === 'light'}
            title={colorMode === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
            onClick={() => setAdminColorMode(colorMode === 'dark' ? 'light' : 'dark')}
          >
            <OpsIcon name={colorMode === 'dark' ? 'light_mode' : 'dark_mode'} />
            <span>{colorMode === 'dark' ? 'Açık tema' : 'Koyu tema'}</span>
          </button>
          {loggedIn ? (
            <Menu
              trigger={
                <Button variant="secondary" size="sm" type="button">
                  Hesap
                </Button>
              }
            >
              <MenuItem onSelect={() => setAdminColorMode(colorMode === 'dark' ? 'light' : 'dark')}>
                {colorMode === 'dark' ? 'Açık tema' : 'Koyu tema'}
              </MenuItem>
              <MenuItem onSelect={signOut}>Çıkış</MenuItem>
            </Menu>
          ) : (
            <Link href="/login">
              <Button variant="primary" size="sm">
                Giriş
              </Button>
            </Link>
          )}
        </div>
      </header>
      {tabsReady ? (
        <OpsTabs
          tabs={openTabs}
          activeHref={pathname}
          onSelect={selectTab}
          onClose={closeTab}
          onCloseOthers={closeOtherTabs}
          onCloseToRight={closeTabsToRight}
          onCloseAll={closeAllTabs}
          onRefresh={() => router.refresh()}
        />
      ) : null}
      <main id="admin-main" className="ops-main" aria-label="Yönetim içeriği">
        {children}
      </main>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} sections={sections} />
    </div>
  );
}
