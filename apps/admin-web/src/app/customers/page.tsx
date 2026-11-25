'use client';

import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { z } from 'zod';

import { errorMessage, type LoadState } from '../../components/async-boundary';
import { OpsIcon } from '../../components/ops/ops-icon';
import { useOpsSync } from '../../components/ops/ops-sync';
import { CorporateDataTable } from '../../components/pilot/corporate-data-table';
import {
  ColumnVisibilityMenu,
  ListPaginationFooter,
  ListSearchField,
  PilotListCard,
  PilotListPageHeader,
  PilotPage,
  SegmentedFilter,
} from '../../components/pilot/list-page-chrome';
import { Button } from '../../components/ui/button';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { StatusBadge } from '../../components/ui/status-badge';
import { createAdminClient } from '../../lib/api';
import { cn } from '../../lib/cn';
import { accountStatusLabel, filterCustomers } from '../../lib/finance-ops';
import { adminCustomersSchema } from '../../lib/schemas';
import { accountStatusTone } from '../../lib/status-tone-bridge';
import { useDeferredLoad } from '../../lib/use-deferred-load';

import { CustomerDetailDialog } from './customer-detail-dialog';

type Customer = z.infer<typeof adminCustomersSchema>['data'][number];
type VerificationFilter = 'all' | 'phone' | 'email' | 'unverified';

const EMPTY_CUSTOMERS: Customer[] = [];
const PAGE_SIZES = [10, 20, 50];

function customerName(customer: Customer): string {
  return customer.displayName?.trim() || 'İsimsiz müşteri';
}

function initials(customer: Customer): string {
  const words = customer.displayName?.trim().split(/\s+/).filter(Boolean) ?? [];
  return words.length
    ? words
        .slice(0, 2)
        .map((word) => word[0]?.toLocaleUpperCase('tr-TR'))
        .join('')
    : 'M';
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export default function CustomersPage() {
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const [state, setState] = useState<LoadState<Customer[]>>({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [verification, setVerification] = useState<VerificationFilter>('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'createdAt', desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [selected, setSelected] = useState<Customer | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setState((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    try {
      const result = await createAdminClient().request({
        path: 'admin/customers',
        schema: adminCustomersSchema,
      });
      setState(result.data.length ? { status: 'ready', data: result.data } : { status: 'empty' });
      markSynced();
    } catch (error) {
      setState({ status: 'error', error });
      markStale();
    }
  }, [markStale, markSynced]);

  useEffect(() => {
    registerRefresh(() => void load());
    return () => registerRefresh(null);
  }, [load, registerRefresh]);
  useDeferredLoad(() => void load(), [load]);

  useEffect(() => {
    if (!columnMenuOpen) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target))
        setColumnMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setColumnMenuOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [columnMenuOpen]);

  const customers = state.status === 'ready' ? state.data : EMPTY_CUSTOMERS;
  const filtered = useMemo(() => {
    const byTextAndStatus = filterCustomers(customers, {
      q: query,
      status: status === 'all' ? '' : status,
    });
    return byTextAndStatus.filter((customer) => {
      if (verification === 'phone') return customer.phoneVerified === true;
      if (verification === 'email') return customer.emailVerified === true;
      if (verification === 'unverified')
        return customer.phoneVerified !== true && customer.emailVerified !== true;
      return true;
    });
  }, [customers, query, status, verification]);

  const openDetail = useCallback((customer: Customer) => {
    if (document.activeElement instanceof HTMLElement) triggerRef.current = document.activeElement;
    setSelected(customer);
  }, []);

  const columns = useMemo<ColumnDef<Customer>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (row) => row.displayName ?? '',
        header: 'Müşteri',
        enableHiding: false,
        sortingFn: (a, b) => customerName(a.original).localeCompare(customerName(b.original), 'tr'),
        cell: ({ row }) => (
          <button
            type="button"
            className="flex w-full items-center gap-3 text-left"
            onClick={() => openDetail(row.original)}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
              {initials(row.original)}
            </span>
            <span className="min-w-0">
              <strong className="block truncate">{customerName(row.original)}</strong>
              <small className="font-mono text-xs text-foreground-subtle">
                {row.original.userId.slice(0, 8)}
              </small>
            </span>
          </button>
        ),
      },
      {
        id: 'phone',
        accessorFn: (row) => row.phone ?? '',
        header: 'Telefon',
        cell: ({ row }) => (
          <div className="text-sm">
            <strong>{row.original.phone || '—'}</strong>
            <p
              className={cn(
                'text-xs',
                row.original.phoneVerified ? 'text-success' : 'text-foreground-subtle',
              )}
            >
              {row.original.phone
                ? row.original.phoneVerified
                  ? 'Doğrulandı'
                  : 'Doğrulanmadı'
                : 'Telefon yok'}
            </p>
          </div>
        ),
      },
      {
        id: 'email',
        accessorFn: (row) => row.email ?? '',
        header: 'E-posta',
        cell: ({ row }) => (
          <div className="max-w-[12rem] text-sm">
            <strong className="block truncate" title={row.original.email ?? undefined}>
              {row.original.email || '—'}
            </strong>
            <p
              className={cn(
                'text-xs',
                row.original.emailVerified ? 'text-success' : 'text-foreground-subtle',
              )}
            >
              {row.original.email
                ? row.original.emailVerified
                  ? 'Doğrulandı'
                  : 'Doğrulanmadı'
                : 'E-posta yok'}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        accessorFn: (row) => row.status ?? '',
        header: 'Hesap',
        cell: ({ row }) => (
          <StatusBadge tone={accountStatusTone(row.original.status)}>
            {accountStatusLabel(row.original.status)}
          </StatusBadge>
        ),
      },
      {
        id: 'createdAt',
        accessorFn: (row) => row.createdAt ?? '',
        header: 'Kayıt tarihi',
        cell: ({ row }) => (
          <time className="text-sm text-foreground-muted" dateTime={row.original.createdAt ?? undefined}>
            {formatDate(row.original.createdAt)}
          </time>
        ),
      },
      {
        id: 'actions',
        header: 'İşlem',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <Button type="button" variant="ghost" size="sm" onClick={() => openDetail(row.original)}>
            İncele <OpsIcon name="arrow_outward" />
          </Button>
        ),
      },
    ],
    [openDetail],
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, pagination, columnVisibility },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const columnItems = table
    .getAllLeafColumns()
    .filter((column) => column.getCanHide())
    .map((column) => ({
      id: column.id,
      label: String(column.columnDef.header),
      visible: column.getIsVisible(),
      onChange: column.getToggleVisibilityHandler(),
    }));

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Müşteriler"
        description="Hesap durumunu, iletişim doğrulamasını ve Club geçmişini inceleyin."
        meta={
          <span className="inline-flex items-center gap-1 text-sm text-foreground-muted">
            <OpsIcon name="visibility" /> Görüntüleme yetkisi
          </span>
        }
      />
      <PilotListCard
        title="Müşteri dizini"
        description={
          state.status === 'ready'
            ? `${customers.length} kayıt görüntüleniyor`
            : 'Müşteri profilleri'
        }
        toolbar={
          <>
            <ListSearchField
              value={query}
              onChange={(value) => {
                setQuery(value);
                table.setPageIndex(0);
              }}
              placeholder="Ad, telefon, e-posta veya ID ara"
              ariaLabel="Müşteri ara"
              onClear={() => {
                setQuery('');
                table.setPageIndex(0);
              }}
            />
            <ColumnVisibilityMenu
              open={columnMenuOpen}
              onToggle={() => setColumnMenuOpen((open) => !open)}
              menuRef={menuRef}
              items={columnItems}
            />
            <Button type="button" variant="secondary" size="sm" onClick={() => void load()} aria-label="Müşterileri yenile">
              <OpsIcon name="refresh" />
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedFilter
            value={status}
            ariaLabel="Hesap durumu filtresi"
            onChange={(value) => {
              setStatus(value);
              table.setPageIndex(0);
            }}
            options={[
              { value: 'all', label: 'Tümü' },
              { value: 'ACTIVE', label: 'Aktif' },
              { value: 'PENDING_VERIFICATION', label: 'Doğrulama bekliyor' },
              { value: 'DISABLED', label: 'Devre dışı' },
              { value: 'SUSPENDED', label: 'Askıda' },
            ]}
          />
          <label className="flex items-center gap-2 text-sm text-foreground-muted">
            Doğrulama
            <select
              className="rounded-md border border-border bg-surface px-2 py-1"
              value={verification}
              onChange={(event) => {
                setVerification(event.target.value as VerificationFilter);
                table.setPageIndex(0);
              }}
            >
              <option value="all">Tümü</option>
              <option value="phone">Telefon doğrulandı</option>
              <option value="email">E-posta doğrulandı</option>
              <option value="unverified">Hiçbiri doğrulanmadı</option>
            </select>
          </label>
          <span className="text-xs text-foreground-subtle">
            Arama ve filtreler yalnızca getirilen en yeni 50 kayıtta çalışır.
          </span>
        </div>

        {state.status === 'loading' ? (
          <EmptyState title="Müşteriler yükleniyor" description="Güncel profiller getiriliyor." />
        ) : state.status === 'error' ? (
          <ErrorState
            title="Müşteriler alınamadı"
            message={errorMessage(state.error)}
            onRetry={() => void load()}
          />
        ) : state.status === 'empty' ? (
          <EmptyState
            title="Henüz müşteri kaydı yok"
            description="Müşteriler kayıt olduğunda burada görünecek."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Sonuç bulunamadı"
            description="Getirilen kayıtlarda eşleşme yok. Aramayı veya filtreleri değiştirin."
            action={
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setStatus('all');
                  setVerification('all');
                  table.setPageIndex(0);
                }}
              >
                Filtreleri temizle
              </Button>
            }
          />
        ) : (
          <CorporateDataTable table={table} ariaLabel="Müşteriler veri tablosu" />
        )}

        {state.status === 'ready' && filtered.length > 0 ? (
          <ListPaginationFooter
            summary={`${pagination.pageIndex * pagination.pageSize + 1}–${Math.min(
              (pagination.pageIndex + 1) * pagination.pageSize,
              filtered.length,
            )} / ${filtered.length} müşteri`}
            pageSize={pagination.pageSize}
            pageSizes={PAGE_SIZES}
            onPageSizeChange={(size) => table.setPageSize(size)}
            pageIndex={pagination.pageIndex}
            pageCount={table.getPageCount()}
            onPrevious={() => table.previousPage()}
            onNext={() => table.nextPage()}
            canPrevious={table.getCanPreviousPage()}
            canNext={table.getCanNextPage()}
          />
        ) : null}
      </PilotListCard>

      <CustomerDetailDialog
        customer={selected}
        onClose={() => setSelected(null)}
        onRestoreFocus={() => window.requestAnimationFrame(() => triggerRef.current?.focus())}
      />
    </PilotPage>
  );
}