'use client';

import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnOrderState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { isValidElement, useEffect, useState, type ReactNode } from 'react';

import { cn } from '../../lib/cn';

import { Button } from './button';
import { EmptyState } from './empty-state';
import { Input } from './input';
import { Skeleton } from './skeleton';

export type DataGridProps<TData> = {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  loading?: boolean;
  emptyTitle?: string;
  className?: string;
  ariaLabel?: string;
  /** Remembers column order and visibility for this grid. */
  storageKey?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  onRowClick?: (row: TData) => void;
  getRowId?: (row: TData) => string;
  exportFileName?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  initialSorting?: SortingState;
};

function cellText(value: unknown): string {
  if (value == null || typeof value === 'boolean') return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(cellText).join(' ');
  if (isValidElement(value)) {
    const props = value.props as { children?: ReactNode };
    return cellText(props.children);
  }
  return '';
}

function downloadExcel(fileName: string, headers: string[], rows: string[][]) {
  const escape = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const head = headers
    .map((header) => `<Cell><Data ss:Type="String">${escape(header)}</Data></Cell>`)
    .join('');
  const body = rows
    .map(
      (row) =>
        `<Row>${row
          .map((cell) => `<Cell><Data ss:Type="String">${escape(cell)}</Data></Cell>`)
          .join('')}</Row>`,
    )
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Veri"><Table><Row>${head}</Row>${body}</Table></Worksheet>
</Workbook>`;
  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.xls') ? fileName : `${fileName}.xls`;
  link.click();
  URL.revokeObjectURL(url);
}

function readStored(key: string): { order?: string[]; visibility?: VisibilityState } {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { order?: string[]; visibility?: VisibilityState }) : {};
  } catch {
    return {};
  }
}

export function DataGrid<TData>({
  data,
  columns,
  loading,
  emptyTitle = 'Kayıt yok',
  className,
  ariaLabel = 'Veri tablosu',
  storageKey,
  onRefresh,
  refreshing,
  onRowClick,
  getRowId,
  exportFileName = 'fastfood-admin',
  searchable = true,
  searchPlaceholder = 'Tabloda ara',
  initialSorting = [],
}: DataGridProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [columnOrder, setColumnOrder] = useState<ColumnOrderState>([]);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  useEffect(() => {
    if (!storageKey) return;
    const stored = readStored(`ff-grid:${storageKey}`);
    if (stored.order) setColumnOrder(stored.order);
    if (stored.visibility) setColumnVisibility(stored.visibility);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    localStorage.setItem(
      `ff-grid:${storageKey}`,
      JSON.stringify({ order: columnOrder, visibility: columnVisibility }),
    );
  }, [columnOrder, columnVisibility, storageKey]);

  // TanStack returns a stateful table instance that React Compiler intentionally skips memoizing.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnVisibility, columnOrder },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnOrderChange: setColumnOrder,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
    globalFilterFn: (row, _columnId, filter) => {
      const query = String(filter ?? '')
        .trim()
        .toLocaleLowerCase('tr-TR');
      if (!query) return true;
      return JSON.stringify(row.original).toLocaleLowerCase('tr-TR').includes(query);
    },
  });

  const pageCount = Math.max(1, table.getPageCount());
  const filteredCount = table.getFilteredRowModel().rows.length;
  const visibleColumns = table.getVisibleLeafColumns();

  function exportVisible() {
    const headers = visibleColumns.map((column) => cellText(column.columnDef.header) || column.id);
    const rows = table.getFilteredRowModel().rows.map((row) =>
      visibleColumns.map((column) => {
        const cell = row.getAllCells().find((item) => item.column.id === column.id);
        return cell ? cellText(flexRender(cell.column.columnDef.cell, cell.getContext())) : '';
      }),
    );
    downloadExcel(exportFileName, headers, rows);
  }

  function moveColumn(fromId: string, toId: string) {
    if (fromId === toId) return;
    const current = table.getAllLeafColumns().map((column) => column.id);
    const from = current.indexOf(fromId);
    const to = current.indexOf(toId);
    if (from < 0 || to < 0) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    setColumnOrder(next);
  }

  return (
    <section
      className={cn('rounded-2xl border border-border bg-surface-raised shadow-sm', className)}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-3">
        {searchable ? (
          <Input
            value={globalFilter}
            onChange={(event) => {
              setGlobalFilter(event.target.value);
              table.setPageIndex(0);
            }}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-10 max-w-sm rounded-xl"
          />
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <Button variant="secondary" size="sm" onClick={() => setColumnsOpen((open) => !open)}>
              Kolonlar
            </Button>
            {columnsOpen ? (
              <div className="absolute right-0 z-20 mt-2 w-64 rounded-2xl border border-border bg-surface-raised p-2 shadow-md">
                <p className="px-2 py-1 text-sm text-foreground-muted">
                  Sürükleyerek sıralayın, kutudan gizleyin.
                </p>
                <ul className="max-h-64 overflow-auto">
                  {table.getAllLeafColumns().map((column) => (
                    <li
                      key={column.id}
                      draggable
                      onDragStart={() => setDragId(column.id)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => {
                        if (dragId) moveColumn(dragId, column.id);
                        setDragId(null);
                      }}
                      className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-surface"
                    >
                      <span className="cursor-grab text-foreground-subtle" aria-hidden="true">
                        ↕
                      </span>
                      <input
                        type="checkbox"
                        checked={column.getIsVisible()}
                        onChange={column.getToggleVisibilityHandler()}
                        aria-label={`${cellText(column.columnDef.header) || column.id} kolonunu göster`}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {cellText(column.columnDef.header) || column.id}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <Button variant="secondary" size="sm" onClick={exportVisible}>
            Excel
          </Button>
          {onRefresh ? (
            <Button variant="secondary" size="sm" onClick={onRefresh} disabled={refreshing}>
              {refreshing ? 'Yenileniyor…' : 'Yenile'}
            </Button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2 p-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : data.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : (
        <div className="overflow-auto">
          <table className="min-w-full text-left text-base" aria-label={ariaLabel}>
            <thead className="bg-surface-sunken/70 text-sm text-foreground-muted">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => (
                    <th
                      key={header.id}
                      draggable={!header.isPlaceholder}
                      onDragStart={() => setDragId(header.column.id)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => {
                        if (dragId) moveColumn(dragId, header.column.id);
                        setDragId(null);
                      }}
                      className="px-3 py-2.5 font-medium"
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-lg text-left hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <span aria-hidden="true" className="text-foreground-subtle">
                            {header.column.getIsSorted() === 'asc'
                              ? '↑'
                              : header.column.getIsSorted() === 'desc'
                                ? '↓'
                                : '↕'}
                          </span>
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length}
                    className="px-3 py-8 text-center text-foreground-muted"
                  >
                    Aramanızla eşleşen kayıt yok.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      'border-t border-border even:bg-surface-sunken/25',
                      onRowClick && 'cursor-pointer hover:bg-primary/5',
                    )}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onRowClick(row.original);
                            }
                          }
                        : undefined
                    }
                    tabIndex={onRowClick ? 0 : undefined}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-2.5 text-foreground">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-sm text-foreground-muted">
        <span className="tabular-nums">
          {filteredCount} kayıt · sayfa {table.getState().pagination.pageIndex + 1} / {pageCount}
        </span>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2">
            <span>Sayfa başına</span>
            <select
              className="h-9 rounded-xl border border-border bg-surface-raised px-2 text-sm text-foreground"
              value={table.getState().pagination.pageSize}
              onChange={(event) => table.setPageSize(Number(event.target.value))}
              aria-label="Sayfa başına kayıt"
            >
              {[10, 20, 50].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            Önceki
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            Sonraki
          </Button>
        </div>
      </footer>
    </section>
  );
}
