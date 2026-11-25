'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { isValidElement, useMemo, type ReactNode } from 'react';

import { DataGrid } from '../ui/data-grid';

export interface OperationalTableColumn<T> {
  key: string;
  header: string | ReactNode;
  numeric?: boolean;
  mono?: boolean;
  render: (row: T) => ReactNode;
}

export interface OperationalTableProps<T> {
  columns: OperationalTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  ariaLabel: string;
  onRowClick?: (row: T) => void;
  onRefresh?: () => void;
  storageKey?: string;
}

function plain(value: ReactNode): string {
  if (value == null || typeof value === 'boolean') return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(plain).join(' ');
  if (isValidElement(value)) {
    const props = value.props as { children?: ReactNode };
    return plain(props.children);
  }
  return '';
}

/** Legacy table API, rendered by the shared enterprise DataGrid. */
export function OperationalTable<T>(props: OperationalTableProps<T>) {
  const columns = useMemo(
    () =>
      props.columns.map((column) => ({
        id: column.key,
        accessorFn: (row: T) => plain(column.render(row)),
        header: () => column.header,
        cell: ({ row }: { row: { original: T } }) => (
          <span className={column.numeric || column.mono ? 'tabular-nums' : undefined}>
            {column.render(row.original)}
          </span>
        ),
      })) as ColumnDef<T, unknown>[],
    [props.columns],
  );

  return (
    <DataGrid
      data={props.rows}
      columns={columns}
      ariaLabel={props.ariaLabel}
      getRowId={(row) => props.rowKey(row)}
      onRowClick={props.onRowClick}
      onRefresh={props.onRefresh}
      storageKey={props.storageKey ?? props.ariaLabel}
      exportFileName={props.ariaLabel}
    />
  );
}
