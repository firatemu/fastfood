'use client';

import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
} from '@tanstack/react-table';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { z } from 'zod';

import { errorMessage, type LoadState } from '../../../components/async-boundary';
import { useBranchContext } from '../../../components/ops/branch-context';
import { useOpsSync } from '../../../components/ops/ops-sync';
import { useOpsToast } from '../../../components/ops/ops-toast';
import { CorporateDataTable } from '../../../components/pilot/corporate-data-table';
import {
  ListPaginationFooter,
  ListSearchField,
  PilotListCard,
  PilotListPageHeader,
  PilotPage,
  SegmentedFilter,
} from '../../../components/pilot/list-page-chrome';
import { Button } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { StatusBadge } from '../../../components/ui/status-badge';
import { createAdminClient } from '../../../lib/api';
import { filterAvailabilityRows, type AvailabilityFilter } from '../../../lib/fulfillment-ops';
import {
  productAvailabilityListSchema,
  productAvailabilityPatchSchema,
} from '../../../lib/schemas';
import { useDeferredLoad } from '../../../lib/use-deferred-load';

import { AvailabilityEditorDialog } from './availability-editor-dialog';

type Row = z.infer<typeof productAvailabilityListSchema>['data'][number];
type Editor = { row: Row; branchId: string };

const EMPTY_ROWS: Row[] = [];
const PAGE_SIZES = [10, 20, 50];

export default function ProductAvailabilityPage() {
  const branch = useBranchContext();
  const branchId = branch.branchId;
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const toast = useOpsToast();
  const [state, setState] = useState<LoadState<Row[]>>({ status: 'loading' });
  const [loadedBranchId, setLoadedBranchId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<AvailabilityFilter>('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [editor, setEditor] = useState<Editor | null>(null);
  const [draftAvailable, setDraftAvailable] = useState(true);
  const [draftReason, setDraftReason] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);
  const currentBranchId = useRef(branchId);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    currentBranchId.current = branchId;
  }, [branchId]);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setState((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    try {
      const response = await createAdminClient().request({
        path: `admin/branches/${branchId}/product-availability`,
        schema: productAvailabilityListSchema,
      });
      if (currentRequest !== requestId.current) return;
      setLoadedBranchId(branchId);
      setState(
        response.data.length ? { status: 'ready', data: response.data } : { status: 'empty' },
      );
      markSynced();
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setLoadedBranchId(branchId);
      setState({ status: 'error', error });
      markStale();
    }
  }, [branchId, markStale, markSynced]);

  useEffect(() => {
    registerRefresh(() => void load());
    return () => registerRefresh(null);
  }, [load, registerRefresh]);
  useDeferredLoad(() => void load(), [load]);

  const activeEditor = editor?.branchId === branchId ? editor : null;

  const allRows = state.status === 'ready' && loadedBranchId === branchId ? state.data : EMPTY_ROWS;
  const visibleRows = useMemo(
    () => filterAvailabilityRows(allRows, { q: query, filter }),
    [allRows, filter, query],
  );
  const counts = useMemo(
    () => ({
      all: allRows.length,
      available: allRows.filter((row) => row.isAvailable).length,
      unavailable: allRows.filter((row) => !row.isAvailable).length,
      inactive: allRows.filter((row) => row.isActive === false).length,
    }),
    [allRows],
  );

  const openEditor = useCallback(
    (row: Row, trigger: HTMLButtonElement) => {
      triggerRef.current = trigger;
      setDraftAvailable(row.isAvailable);
      setDraftReason(row.isAvailable ? '' : (row.reason ?? ''));
      setEditor({ row, branchId });
    },
    [branchId],
  );

  function closeEditor() {
    if (busy) return;
    setEditor(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  async function saveAvailability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeEditor || busy) return;
    const reason = draftReason.trim();
    const unchanged =
      draftAvailable === activeEditor.row.isAvailable &&
      (draftAvailable || reason === (activeEditor.row.reason ?? '').trim());
    if (unchanged) return;
    if (reason.length > 255) {
      toast.error('Gerekçe en fazla 255 karakter olabilir.');
      return;
    }
    setBusy(true);
    try {
      await createAdminClient().request({
        method: 'PATCH',
        path: `admin/branches/${activeEditor.branchId}/product-availability/${activeEditor.row.productId}`,
        body: { isAvailable: draftAvailable, ...(!draftAvailable && reason ? { reason } : {}) },
        schema: productAvailabilityPatchSchema,
      });
      setEditor(null);
      toast.success(
        draftAvailable
          ? `${activeEditor.row.name} bu şubede yeniden müsait.`
          : `${activeEditor.row.name} bu şubede durduruldu.`,
      );
      if (currentBranchId.current === activeEditor.branchId) await load();
    } catch (error) {
      toast.error(errorMessage(error));
      markStale();
    } finally {
      setBusy(false);
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (row) => row.name.toLocaleLowerCase('tr-TR'),
        header: 'Ürün',
        cell: ({ row }) => <span className="font-semibold text-foreground">{row.original.name}</span>,
      },
      {
        id: 'global',
        accessorFn: (row) => (row.isActive === false ? 0 : 1),
        header: 'Genel katalog',
        cell: ({ row }) => (
          <StatusBadge tone={row.original.isActive === false ? 'neutral' : 'primary'}>
            {row.original.isActive === false ? 'Pasif' : 'Aktif'}
          </StatusBadge>
        ),
      },
      {
        id: 'branch',
        accessorFn: (row) => (row.isAvailable ? 1 : 0),
        header: 'Şube durumu',
        cell: ({ row }) => (
          <StatusBadge tone={row.original.isAvailable ? 'success' : 'warning'}>
            {row.original.isAvailable ? 'Müsait' : 'Durduruldu'}
          </StatusBadge>
        ),
      },
      {
        id: 'reason',
        accessorFn: (row) => row.reason ?? '',
        header: 'Gerekçe',
        cell: ({ row }) => (
          <span className="text-sm text-foreground-muted" title={row.original.reason ?? undefined}>
            {row.original.isAvailable ? '—' : row.original.reason?.trim() || 'Belirtilmedi'}
          </span>
        ),
      },
      {
        id: 'action',
        header: 'İşlem',
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={(event) => openEditor(row.original, event.currentTarget)}
            aria-label={`${row.original.name} şube müsaitliğini düzenle`}
          >
            Düzenle
          </Button>
        ),
      },
    ],
    [openEditor],
  );
  // TanStack returns a stateful table instance that React Compiler intentionally skips memoizing.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: visibleRows,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const loadingForBranch = loadedBranchId !== branchId;
  const canShowTable = !loadingForBranch && state.status === 'ready';
  const branchName = branch.selected?.name ?? 'Seçili şube';
  const hasChanges =
    activeEditor !== null &&
    (draftAvailable !== activeEditor.row.isAvailable ||
      (!draftAvailable && draftReason.trim() !== (activeEditor.row.reason ?? '').trim()));

  const filterOptions = useMemo(
    () =>
      (
        [
          ['', 'Tümü', counts.all],
          ['available', 'Şubede müsait', counts.available],
          ['unavailable', 'Şubede durdurulan', counts.unavailable],
          ['globally-inactive', 'Genel pasif', counts.inactive],
        ] as const
      ).map(([value, label, count]) => ({ value, label, hint: String(count) })),
    [counts],
  );

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Ürün müsaitliği"
        description="Ürünlerin şubedeki satış durumunu yönetin."
        meta={
          <span className="text-sm text-foreground-muted">
            Seçili şube: <strong className="text-foreground">{branchName}</strong>
          </span>
        }
      />

      <p className="flex items-start gap-2 rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-xs text-info">
        <span aria-hidden className="grid size-4 shrink-0 place-items-center rounded-full border border-info text-xs font-serif">
          i
        </span>
        Genel katalogda pasif olan ürünler, şubede müsait görünse de müşterilere sunulmaz.
      </p>

      <PilotListCard
        title="Ürün listesi"
        description={`${counts.all} katalog ürünü · ${branchName}`}
        toolbar={
          <ListSearchField
            value={query}
            onChange={(value) => {
              setQuery(value);
              table.setPageIndex(0);
            }}
            placeholder="Ürün adı ara"
            ariaLabel="Ürün ara"
            onClear={() => {
              setQuery('');
              table.setPageIndex(0);
            }}
          />
        }
      >
        <SegmentedFilter
          value={filter}
          ariaLabel="Müsaitlik filtresi"
          onChange={(value) => {
            setFilter(value as AvailabilityFilter);
            table.setPageIndex(0);
          }}
          options={filterOptions}
        />

        {loadingForBranch || state.status === 'loading' ? (
          <EmptyState title="Ürün müsaitliği yükleniyor" description="Kayıtlar getiriliyor." />
        ) : state.status === 'error' ? (
          <ErrorState
            title="Ürün müsaitliği açılamadı"
            message={errorMessage(state.error)}
            onRetry={() => void load()}
          />
        ) : state.status === 'empty' ? (
          <EmptyState title="Ürün yok" description="Katalogda henüz ürün bulunmuyor." />
        ) : canShowTable && visibleRows.length === 0 ? (
          <EmptyState title="Eşleşen ürün yok" description="Aramayı veya filtreyi değiştirin." />
        ) : canShowTable ? (
          <CorporateDataTable table={table} ariaLabel="Şube ürün müsaitliği" />
        ) : null}

        {canShowTable && visibleRows.length > 0 ? (
          <ListPaginationFooter
            summary={`${visibleRows.length} ürün bulundu`}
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

      <AvailabilityEditorDialog
        editor={
          activeEditor
            ? { ...activeEditor, branchName }
            : null
        }
        draftAvailable={draftAvailable}
        draftReason={draftReason}
        busy={busy}
        hasChanges={hasChanges}
        onDraftAvailable={(value) => {
          setDraftAvailable(value);
          if (value) setDraftReason('');
        }}
        onDraftReason={setDraftReason}
        onClose={closeEditor}
        onSubmit={(event) => void saveAvailability(event)}
      />
    </PilotPage>
  );
}
