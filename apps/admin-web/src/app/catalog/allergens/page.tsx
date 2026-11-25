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

import { errorMessage, type LoadState } from '../../../components/async-boundary';
import { OpsIcon } from '../../../components/ops/ops-icon';
import { useOpsSync } from '../../../components/ops/ops-sync';
import { CorporateDataTable } from '../../../components/pilot/corporate-data-table';
import {
  ColumnVisibilityMenu,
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
import { createAdminClient } from '../../../lib/api';
import { cn } from '../../../lib/cn';
import { adminAllergensSchema, adminProductsSchema } from '../../../lib/schemas';
import { useDeferredLoad } from '../../../lib/use-deferred-load';

import { AllergenEditorDialog, type AllergenDialogState } from './allergen-editor-dialog';

type Allergen = z.infer<typeof adminAllergensSchema>['data'][number];
type Product = z.infer<typeof adminProductsSchema>['data'][number];
type LinkFilter = 'all' | 'linked' | 'unlinked';

const EMPTY_ALLERGENS: Allergen[] = [];
const PAGE_SIZES = [10, 20, 50];

export default function AllergensPage() {
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const [state, setState] = useState<LoadState<Allergen[]>>({ status: 'loading' });
  const [products, setProducts] = useState<Product[] | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LinkFilter>('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<AllergenDialogState>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setState((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    try {
      const client = createAdminClient();
      const [allergensResult, productsResult] = await Promise.allSettled([
        client.request({ path: 'admin/allergens', schema: adminAllergensSchema }),
        client.request({ path: 'admin/products', schema: adminProductsSchema }),
      ]);
      if (allergensResult.status === 'rejected') throw allergensResult.reason;
      setState(
        allergensResult.value.data.length
          ? { status: 'ready', data: allergensResult.value.data }
          : { status: 'empty' },
      );
      setProducts(productsResult.status === 'fulfilled' ? productsResult.value.data : null);
      if (productsResult.status === 'fulfilled') markSynced();
      else markStale();
    } catch (cause) {
      setState({ status: 'error', error: cause });
      markStale();
      throw cause;
    }
  }, [markStale, markSynced]);

  useEffect(() => {
    registerRefresh(() => void load().catch(() => undefined));
    return () => registerRefresh(null);
  }, [load, registerRefresh]);
  useDeferredLoad(() => void load().catch(() => undefined), [load]);

  const allAllergens = state.status === 'ready' ? state.data : EMPTY_ALLERGENS;
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr-TR');
    return allAllergens.filter((allergen) => {
      if (filter === 'linked' && !allergen.products.length) return false;
      if (filter === 'unlinked' && allergen.products.length) return false;
      return (
        !needle ||
        [allergen.name, allergen.description, ...allergen.products.map((product) => product.name)]
          .filter((value): value is string => Boolean(value))
          .some((value) => value.toLocaleLowerCase('tr-TR').includes(needle))
      );
    });
  }, [allAllergens, filter, query]);

  const openEdit = useCallback((allergen: Allergen) => {
    setDialog({ kind: 'edit', id: allergen.id });
  }, []);

  const columns = useMemo<ColumnDef<Allergen>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (row) => row.name,
        header: 'Alerjen',
        enableHiding: false,
        cell: ({ row }) => (
          <button
            type="button"
            className="flex items-center gap-2 text-left"
            onClick={() => openEdit(row.original)}
          >
            <span
              className="flex size-8 items-center justify-center rounded-full bg-warning/15 text-xs font-bold text-warning"
              aria-hidden
            >
              !
            </span>
            <strong className="text-sm">{row.original.name}</strong>
          </button>
        ),
      },
      {
        id: 'description',
        accessorFn: (row) => row.description ?? '',
        header: 'Açıklama',
        cell: ({ row }) => (
          <span className={cn('text-sm', row.original.description ? 'text-foreground' : 'text-foreground-subtle')}>
            {row.original.description || 'Açıklama eklenmedi'}
          </span>
        ),
      },
      {
        id: 'products',
        accessorFn: (row) => row.products.length,
        header: 'Bağlı ürünler',
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <span
              className={cn(
                'font-mono text-sm font-semibold',
                row.original.products.length ? 'text-foreground' : 'text-foreground-subtle',
              )}
            >
              {row.original.products.length}
            </span>
            <span className="block max-w-[14rem] truncate text-xs text-foreground-muted">
              {row.original.products.length
                ? row.original.products
                    .slice(0, 2)
                    .map((product) => product.name)
                    .join(', ') +
                  (row.original.products.length > 2 ? ` +${row.original.products.length - 2}` : '')
                : 'Ürün bağlanmadı'}
            </span>
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'İşlem',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(row.original)}>
            Düzenle <OpsIcon name="arrow_outward" />
          </Button>
        ),
      },
    ],
    [openEdit],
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
        title="Alerjenler"
        description="Ürünlerde gösterilen alerjen bilgilerini ve bağlantılarını yönetin."
        actions={
          <Button type="button" onClick={() => setDialog({ kind: 'create' })}>
            <OpsIcon name="add" /> Yeni alerjen
          </Button>
        }
      />

      <PilotListCard
        title="Alerjen listesi"
        description="Ürün bağlantıları burada yapılan değişikliklere göre güncellenir."
        toolbar={
          <>
            <ListSearchField
              value={query}
              onChange={(value) => {
                setQuery(value);
                table.setPageIndex(0);
              }}
              placeholder="Alerjen veya ürün ara"
              ariaLabel="Alerjen ara"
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
            <Button type="button" variant="secondary" size="sm" onClick={() => void load().catch(() => undefined)}>
              <OpsIcon name="refresh" />
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedFilter
            value={filter}
            ariaLabel="Ürün bağlantısı filtresi"
            onChange={(value) => {
              setFilter(value);
              table.setPageIndex(0);
            }}
            options={[
              { value: 'all', label: 'Tümü' },
              { value: 'linked', label: 'Ürüne bağlı' },
              { value: 'unlinked', label: 'Bağlantısız' },
            ]}
          />
          <span className="text-sm text-foreground-muted">{filtered.length} alerjen</span>
        </div>

        {state.status === 'loading' ? (
          <EmptyState title="Alerjenler yükleniyor" description="Kayıtlar getiriliyor." />
        ) : state.status === 'error' ? (
          <ErrorState
            title="Alerjenler yüklenemedi"
            message={errorMessage(state.error)}
            onRetry={() => void load().catch(() => undefined)}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={state.status === 'empty' ? 'Henüz alerjen yok' : 'Eşleşen alerjen yok'}
            description={
              state.status === 'empty'
                ? 'İlk alerjeni ekleyerek başlayın.'
                : 'Aramayı veya bağlantı filtresini değiştirin.'
            }
            action={
              state.status === 'empty' ? (
                <Button type="button" onClick={() => setDialog({ kind: 'create' })}>
                  Yeni alerjen
                </Button>
              ) : undefined
            }
          />
        ) : (
          <CorporateDataTable table={table} ariaLabel="Alerjen veri tablosu" onRowClick={openEdit} />
        )}

        {filtered.length > 0 ? (
          <ListPaginationFooter
            summary={`${pagination.pageIndex * pagination.pageSize + 1}–${Math.min(
              (pagination.pageIndex + 1) * pagination.pageSize,
              filtered.length,
            )} / ${filtered.length} alerjen`}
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

      {dialog ? (
        <AllergenEditorDialog
          key={dialog.kind === 'edit' ? `edit-${dialog.id}` : 'create'}
          dialog={dialog}
          allergens={allAllergens}
          products={products}
          onClose={() => setDialog(null)}
          onReload={load}
          onOpenEdit={(id) => setDialog({ kind: 'edit', id })}
        />
      ) : null}
    </PilotPage>
  );
}