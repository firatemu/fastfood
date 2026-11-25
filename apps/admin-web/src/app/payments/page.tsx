'use client';

import { formatTryMinor } from '@fastfood/contracts';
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
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { paymentStatusLabel, paymentStatusTone } from '../../lib/finance-ops';
import { adminPaymentsSchema } from '../../lib/schemas';
import { opsToneToUi } from '../../lib/status-tone-bridge';
import { useDeferredLoad } from '../../lib/use-deferred-load';

type Row = z.infer<typeof adminPaymentsSchema>['data'][number];
function money(minor?: string, currency = 'TRY') {
  if (minor == null) return '—';
  try {
    return formatTryMinor(minor, currency);
  } catch {
    return '—';
  }
}
function dateTime(value?: string | Date) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('tr-TR', {
        timeZone: 'Europe/Istanbul',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
}
function methodLabel(row: Row): string {
  const method = row.paymentMethodCode ?? row.provider;
  const labels: Record<string, string> = {
    iyzico_hosted: 'Banka / kredi kartı',
    iyzico: 'Banka / kredi kartı',
    masterpass: 'Masterpass',
    card_on_delivery: 'Kapıda kredi kartı',
  };
  return method ? (labels[method] ?? 'Diğer yöntem') : 'Belirtilmedi';
}
function fulfillmentLabel(value?: string | null): string {
  return value === 'PICKUP' ? 'Gel-al' : value === 'DELIVERY' ? 'Teslimat' : '—';
}

export default function PaymentsPage() {
  const router = useRouter();
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const [state, setState] = useState<LoadState<Row[]>>({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('Tümü');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'created', desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const [columnsOpen, setColumnsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const PAGE_SIZES = [10, 20, 50];

  const load = useCallback(async () => {
    setState((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    try {
      const response = await createAdminClient().request({
        path: 'admin/payments',
        schema: adminPaymentsSchema,
      });
      setState(
        response.data.length ? { status: 'ready', data: response.data } : { status: 'empty' },
      );
      markSynced();
    } catch (cause) {
      setState({ status: 'error', error: cause });
      markStale();
    }
  }, [markStale, markSynced]);
  useEffect(() => {
    registerRefresh(() => void load());
    return () => registerRefresh(null);
  }, [load, registerRefresh]);
  useDeferredLoad(() => void load(), [load]);

  const rows = useMemo(
    () =>
      state.status !== 'ready'
        ? []
        : state.data.filter((row) => {
            if (status !== 'Tümü' && row.status !== status) return false;
            const q = query.trim().toLocaleLowerCase('tr-TR');
            return (
              !q ||
              [
                row.orderDisplayNumber,
                methodLabel(row),
                fulfillmentLabel(row.fulfillmentMode),
                paymentStatusLabel(row.status),
                dateTime(row.createdAt),
                money(row.amountMinor, row.currency),
              ].some((value) => value?.toLocaleLowerCase('tr-TR').includes(q))
            );
          }),
    [query, state, status],
  );
  const statuses = useMemo(
    () =>
      state.status === 'ready'
        ? [
            ...new Set(
              state.data.map((row) => row.status).filter((value): value is string => !!value),
            ),
          ]
        : [],
    [state],
  );
  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: 'order',
        accessorFn: (row) => row.orderDisplayNumber ?? '',
        header: 'Sipariş',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-xs font-bold text-primary">
              SP
            </span>
            <span>
              <Link href={`/payments/${row.original.id}`} className="font-semibold text-foreground hover:text-primary">
                {row.original.orderDisplayNumber ??
                  (row.original.status === 'PAID' ? 'Sipariş eşleşmedi' : 'Sipariş oluşmadı')}
              </Link>
              <small className="block text-xs text-foreground-muted">
                {fulfillmentLabel(row.original.fulfillmentMode)}
              </small>
            </span>
          </div>
        ),
      },
      {
        id: 'amount',
        accessorFn: (row) => (row.amountMinor ? BigInt(row.amountMinor) : 0n),
        header: 'Tutar',
        cell: ({ row }) => (
          <strong className="font-mono text-sm tabular-nums text-foreground">
            {money(row.original.amountMinor, row.original.currency)}
          </strong>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: 'Ödeme durumu',
        cell: ({ row }) => (
          <StatusBadge tone={opsToneToUi(paymentStatusTone(row.original.status))}>
            {paymentStatusLabel(row.original.status)}
          </StatusBadge>
        ),
      },
      {
        id: 'method',
        accessorFn: methodLabel,
        header: 'Ödeme yöntemi',
        cell: ({ row }) => <span className="text-sm text-foreground-muted">{methodLabel(row.original)}</span>,
      },
      {
        id: 'created',
        accessorFn: (row) => row.createdAt ?? '',
        header: 'İşlem tarihi',
        cell: ({ row }) => (
          <span className="text-sm tabular-nums text-foreground-muted">{dateTime(row.original.createdAt)}</span>
        ),
      },
    ],
    [],
  );
  // TanStack returns a stateful table instance that React Compiler intentionally skips memoizing.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, pagination, columnVisibility: visibility },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  const columnItems = table
    .getAllLeafColumns()
    .filter((column) => column.getCanHide())
    .map((column) => ({
      id: column.id,
      label: typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id,
      visible: column.getIsVisible(),
      onChange: column.getToggleVisibilityHandler(),
    }));

  const statusOptions = useMemo(
    () =>
      ['Tümü', ...statuses].map((value) => ({
        value,
        label: value === 'Tümü' ? value : paymentStatusLabel(value),
      })),
    [statuses],
  );

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Ödemeler"
        description="Sipariş bağlantısı, tahsilat tutarı ve işlem durumu tek tabloda."
        actions={
          <Button type="button" variant="secondary" onClick={() => void load()}>
            <OpsIcon name="refresh" /> Yenile
          </Button>
        }
      />

      <PilotListCard
        title="Son ödemeler"
        description="Sunucunun döndürdüğü son 50 kayıt · arama ve sıralama bu kayıtlar içinde yapılır"
        toolbar={
          <>
            <ListSearchField
              value={query}
              onChange={(value) => {
                setQuery(value);
                table.setPageIndex(0);
              }}
              placeholder="Sipariş, tutar veya ödeme yöntemi ara"
              ariaLabel="Ödeme ara"
              onClear={() => {
                setQuery('');
                table.setPageIndex(0);
              }}
            />
            <ColumnVisibilityMenu
              open={columnsOpen}
              onToggle={() => setColumnsOpen((open) => !open)}
              menuRef={menuRef}
              items={columnItems}
            />
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedFilter
            value={status}
            ariaLabel="Ödeme durumu filtresi"
            onChange={(value) => {
              setStatus(value);
              table.setPageIndex(0);
            }}
            options={statusOptions}
          />
          <span className="text-sm text-foreground-muted">{rows.length} kayıt</span>
        </div>

        {state.status === 'loading' ? (
          <EmptyState title="Ödeme kayıtları yükleniyor" description="Kayıtlar getiriliyor." />
        ) : state.status === 'error' ? (
          <ErrorState
            title="Ödemeler yüklenemedi"
            message={errorMessage(state.error)}
            onRetry={() => void load()}
          />
        ) : state.status === 'empty' ? (
          <EmptyState title="Henüz ödeme kaydı yok" description="İlk tahsilat kaydı oluştuğunda burada görünür." />
        ) : rows.length === 0 ? (
          <EmptyState title="Eşleşen ödeme yok" description="Aramayı veya durum filtresini değiştirin." />
        ) : (
          <CorporateDataTable
            table={table}
            ariaLabel="Ödemeler veri tablosu"
            onRowClick={(row) => router.push(`/payments/${row.id}`)}
          />
        )}

        {state.status === 'ready' && rows.length > 0 ? (
          <ListPaginationFooter
            summary={`Gösterilen ${table.getRowModel().rows.length} / ${rows.length} kayıt`}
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
    </PilotPage>
  );
}
