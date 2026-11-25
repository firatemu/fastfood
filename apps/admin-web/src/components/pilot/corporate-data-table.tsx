'use client';

import { flexRender, type Table as TanStackTable } from '@tanstack/react-table';

import { cn } from '../../lib/cn';
import { Button } from '../ui/button';

export type CorporateDataTableProps<TData> = {
  table: TanStackTable<TData>;
  ariaLabel: string;
  emptyMessage?: string;
  className?: string;
  onRowClick?: (row: TData) => void;
  rowClassName?: (row: TData) => string | undefined;
};

export function CorporateDataTable<TData>({
  table,
  ariaLabel,
  emptyMessage = 'Kayıt bulunamadı.',
  className,
  onRowClick,
  rowClassName,
}: CorporateDataTableProps<TData>) {
  const rows = table.getRowModel().rows;
  const colSpan = table.getAllLeafColumns().length;

  return (
    <div className={cn('overflow-auto rounded-lg border border-border', className)}>
      <table className="min-w-full text-left text-sm" aria-label={ariaLabel}>
        <thead className="sticky top-0 z-10 bg-surface-sunken text-foreground-muted">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                  {header.isPlaceholder ? null : header.column.getCanSort() ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto gap-1 px-0 py-0 font-medium text-foreground-muted hover:bg-transparent"
                      onClick={header.column.getToggleSortingHandler()}
                      aria-label={`${String(header.column.columnDef.header)} sütununa göre sırala`}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      <span aria-hidden="true" className="text-foreground-subtle">
                        {header.column.getIsSorted() === 'asc'
                          ? '↑'
                          : header.column.getIsSorted() === 'desc'
                            ? '↓'
                            : '↕'}
                      </span>
                    </Button>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row) => (
              <tr
                key={row.id}
                className={cn(
                  'border-t border-border transition-colors',
                  onRowClick && 'cursor-pointer hover:bg-surface-sunken/80',
                  rowClassName?.(row.original),
                )}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={() => onRowClick?.(row.original)}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onRowClick(row.original);
                        }
                      }
                    : undefined
                }
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-3 py-2.5 align-middle text-foreground">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={colSpan} className="px-3 py-8 text-center text-foreground-muted">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}