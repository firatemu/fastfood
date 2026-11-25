import {
  adminPagePermission,
  type AdminPageAction,
  type AdminPageKey,
  type AdminPagePermissionCode,
} from '@fastfood/domain-types';
import type { ReactNode } from 'react';

import { isRouteIdentifiedBranchPath } from './admin-routes';

export type AdminNavItemDef = {
  id: string;
  label: string;
  href: string;
  match?: 'exact' | 'prefix';
};

export type AdminNavSectionDef = {
  id: string;
  label: string;
  /**
   * Pinned sections render above the grouped domains and skip the group
   * header — used for the single landing entry.
   */
  pinned?: boolean;
  items: AdminNavItemDef[];
};

const NAV_PERMISSION_KEYS: Record<string, AdminPageKey> = {
  dash: 'dash',
  orders: 'orders',
  kitchen: 'kitchen',
  couriers: 'couriers',
  products: 'products',
  'home-slides': 'products',
  categories: 'categories',
  modifiers: 'modifiers',
  allergens: 'allergens',
  'branch-list': 'branch-list',
  'service-areas': 'service-areas',
  'service-map': 'service-areas',
  availability: 'availability',
  'customer-list': 'customer-list',
  support: 'customer-list',
  loyalty: 'loyalty',
  promotions: 'promotions',
  notifications: 'promotions',
  payments: 'payments',
  refunds: 'refunds',
  reports: 'reports',
  users: 'users',
  roles: 'roles',
  audit: 'audit',
  settings: 'settings',
};

/**
 * Canonical Admin IA — 23 entries in six areas.
 *
 * "overview" is pinned: the shell renders it above the grouped domains
 * without a group header. Everything else is grouped by the domain an Ops
 * manager thinks in: operations, catalog, network, commerce, governance.
 *
 * Labels are Turkish for Ops staff UI consistency with existing screens.
 * Every href, permission key and match rule is preserved from the original
 * ten-group taxonomy; only the grouping changed.
 */
export const ADMIN_NAV_SECTIONS: AdminNavSectionDef[] = [
  {
    id: 'overview',
    label: 'Genel Bakış',
    pinned: true,
    items: [{ id: 'dash', label: 'Genel bakış', href: '/', match: 'exact' }],
  },
  {
    id: 'operations',
    label: 'Operasyon',
    items: [
      { id: 'orders', label: 'Siparişler', href: '/orders', match: 'prefix' },
      { id: 'kitchen', label: 'Mutfak', href: '/kitchen', match: 'exact' },
      { id: 'couriers', label: 'Kurye / Teslimat', href: '/couriers', match: 'exact' },
      {
        id: 'availability',
        label: 'Ürün müsaitliği',
        href: '/branches/availability',
        match: 'exact',
      },
    ],
  },
  {
    id: 'catalog',
    label: 'Katalog',
    items: [
      { id: 'products', label: 'Ürünler', href: '/catalog/products', match: 'prefix' },
      { id: 'categories', label: 'Kategoriler', href: '/catalog/categories', match: 'exact' },
      { id: 'modifiers', label: 'Modifiye Grupları', href: '/catalog/modifiers', match: 'exact' },
      { id: 'allergens', label: 'Alerjenler', href: '/catalog/allergens', match: 'exact' },
      {
        id: 'home-slides',
        label: 'Vitrin Slaytları',
        href: '/catalog/home-slides',
        match: 'exact',
      },
    ],
  },
  {
    id: 'network',
    label: 'Şube & Müşteri',
    items: [
      { id: 'branch-list', label: 'Şubeler', href: '/branches', match: 'exact' },
      {
        id: 'service-areas',
        label: 'Servis Alanları',
        href: '/branches/service-areas',
        match: 'exact',
      },
      {
        id: 'service-map',
        label: 'Kapsama Haritası',
        href: '/branches/map',
        match: 'exact',
      },
      { id: 'customer-list', label: 'Müşteriler', href: '/customers', match: 'prefix' },
      { id: 'support', label: 'Müşteri Mesajları', href: '/support', match: 'prefix' },
      { id: 'loyalty', label: 'Sadakat', href: '/loyalty', match: 'exact' },
    ],
  },
  {
    id: 'commerce',
    label: 'Pazarlama & Finans',
    items: [
      { id: 'promotions', label: 'Promosyonlar', href: '/promotions', match: 'prefix' },
      { id: 'notifications', label: 'Bildirimler', href: '/notifications', match: 'prefix' },
      { id: 'payments', label: 'Ödemeler', href: '/payments', match: 'prefix' },
      { id: 'refunds', label: 'İadeler', href: '/refunds', match: 'exact' },
    ],
  },
  {
    id: 'governance',
    label: 'Yönetim',
    items: [
      { id: 'reports', label: 'Raporlar', href: '/reports', match: 'exact' },
      { id: 'users', label: 'Kullanıcılar', href: '/users', match: 'exact' },
      { id: 'roles', label: 'Roller ve Yetkiler', href: '/roles', match: 'exact' },
      { id: 'audit', label: 'Denetim Kaydı', href: '/audit', match: 'exact' },
      { id: 'settings', label: 'Ayarlar', href: '/settings', match: 'exact' },
    ],
  },
];

export function isNavActive(pathname: string, item: AdminNavItemDef): boolean {
  if (item.id === 'branch-list') {
    return pathname === '/branches' || isRouteIdentifiedBranchPath(pathname);
  }
  if (item.match === 'exact' || item.href === '/') {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function adminPageForPath(pathname: string): AdminPageKey | null {
  if (pathname === '/catalog') return 'products';
  for (const section of ADMIN_NAV_SECTIONS) {
    for (const item of section.items) {
      if (isNavActive(pathname, item)) return NAV_PERMISSION_KEYS[item.id] ?? null;
    }
  }
  return null;
}

export function adminPagePermissionForPath(
  pathname: string,
  action: AdminPageAction,
): AdminPagePermissionCode | null {
  const page = adminPageForPath(pathname);
  return page ? adminPagePermission(page, action) : null;
}

export type BreadcrumbItem = { label: string; href?: string };

/** Dynamic segment titles not represented as a single nav row. */
function detailTitleForPath(pathname: string): string | null {
  if (pathname === '/catalog/products/new') return 'Yeni ürün (Product Studio)';
  if (pathname.startsWith('/orders/') && pathname !== '/orders') return 'Sipariş operasyonu';
  if (pathname.startsWith('/catalog/products/') && pathname !== '/catalog/products') {
    return 'Ürün düzenle';
  }
  if (isRouteIdentifiedBranchPath(pathname)) return 'Şube kaydı';
  if (pathname.startsWith('/customers/') && pathname !== '/customers') return 'Müşteri kaydı';
  if (pathname.startsWith('/payments/') && pathname !== '/payments') return 'Ödeme kaydı';
  if (pathname === '/promotions/new') return 'Yeni promosyon';
  if (pathname.startsWith('/promotions/') && pathname !== '/promotions') return 'Promosyon kaydı';
  if (pathname.startsWith('/notifications/') && pathname !== '/notifications') {
    return 'Bildirim kaydı';
  }
  if (pathname.startsWith('/support/') && pathname !== '/support') return 'Müşteri mesajı';
  return null;
}

/** Single page title source for shell chrome and open tabs (ADR-024 Faz 2). */
export function adminTitleForPath(pathname: string): string {
  const detail = detailTitleForPath(pathname);
  if (detail) return detail;
  for (const section of ADMIN_NAV_SECTIONS) {
    for (const item of section.items) {
      if (isNavActive(pathname, item)) return item.label;
    }
  }
  return 'Admin';
}

export function breadcrumbsForPath(pathname: string): BreadcrumbItem[] {
  const crumbs: BreadcrumbItem[] = [{ label: 'Ops', href: '/' }];
  if (pathname === '/') {
    crumbs.push({ label: 'Genel bakış' });
    return crumbs;
  }
  if (isRouteIdentifiedBranchPath(pathname)) {
    crumbs.push({ label: 'Şubeler' });
    crumbs.push({ label: 'Şubeler', href: '/branches' });
    crumbs.push({ label: 'Şube kaydı' });
    return crumbs;
  }
  for (const section of ADMIN_NAV_SECTIONS) {
    for (const item of section.items) {
      if (isNavActive(pathname, item)) {
        crumbs.push({ label: section.label });
        crumbs.push({ label: item.label });
        return crumbs;
      }
    }
  }
  crumbs.push({ label: pathname });
  return crumbs;
}

/** Optional icons keyed by nav item id — filled by shell. */
export type NavIconMap = Record<string, ReactNode>;
