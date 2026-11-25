'use client';

import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { z } from 'zod';

import { type LoadState } from '../../components/async-boundary';
import { OpsBoundary } from '../../components/ops/ops-boundary';
import { useOpsSync } from '../../components/ops/ops-sync';
import { CorporateDataTable } from '../../components/pilot/corporate-data-table';
import { PilotListPageHeader, PilotPage } from '../../components/pilot/list-page-chrome';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { auditActorId, filterAuditLogs, type AuditRow } from '../../lib/access-ops';
import { createAdminClient } from '../../lib/api';
import { formatOpsDateTime, shortId } from '../../lib/ops-time';
import { adminAuditSchema } from '../../lib/schemas';
import { useDeferredLoad } from '../../lib/use-deferred-load';

type Row = z.infer<typeof adminAuditSchema>['data'][number];

export default function AuditPage() {
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const [state, setState] = useState<LoadState<Row[]>>({ status: 'loading' });
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [actor, setActor] = useState('');
  const [resource, setResource] = useState('');

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await createAdminClient().request({
        path: 'admin/audit',
        schema: adminAuditSchema,
      });
      if (res.data.length === 0) setState({ status: 'empty' });
      else setState({ status: 'ready', data: res.data });
      markSynced();
    } catch (error) {
      setState({ status: 'error', error });
      markStale();
    }
  }, [markStale, markSynced]);

  useEffect(() => {
    registerRefresh(() => load());
    return () => registerRefresh(null);
  }, [load, registerRefresh]);

  useDeferredLoad(() => void load(), [load]);

  const actions = useMemo(() => {
    if (state.status !== 'ready') return [];
    return [
      ...new Set(state.data.map((r) => r.action).filter((v): v is string => Boolean(v))),
    ].sort();
  }, [state]);

  const rows = useMemo(() => {
    if (state.status !== 'ready') return [];
    return filterAuditLogs(state.data, { q, action, actor, resource });
  }, [action, actor, q, resource, state]);

  const columns = useMemo<ColumnDef<AuditRow>[]>(
    () => [
      {
        id: 'when',
        header: 'Zaman',
        accessorFn: (r) => r.createdAt,
        cell: ({ row }) => (
          <span className="font-mono text-xs">{formatOpsDateTime(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'actor',
        header: 'Aktör',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.actorType ?? '—'} {shortId(auditActorId(row.original))}
          </span>
        ),
      },
      { id: 'action', header: 'Aksiyon', accessorFn: (r) => r.action ?? '—' },
      {
        id: 'resource',
        header: 'Kaynak',
        cell: ({ row }) =>
          row.original.resourceType
            ? `${row.original.resourceType}:${shortId(row.original.resourceId ?? '')}`
            : '—',
      },
      {
        id: 'branch',
        header: 'Şube',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.branchId ? shortId(row.original.branchId) : '—'}
          </span>
        ),
      },
      {
        id: 'req',
        header: 'Request',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.requestId ? shortId(row.original.requestId) : '—'}
          </span>
        ),
      },
      { id: 'reason', header: 'Gerekçe', accessorFn: (r) => r.reason ?? '—' },
    ],
    [],
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Denetim kaydı"
        description="Kritik işlemleri kim, ne zaman ve hangi kaynak üzerinde yaptı. Sunucu en fazla 50 kayıt döndürür."
      />
      <Card className="grid gap-3 p-4 md:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-sm text-foreground-muted">
          Arama
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="aksiyon / aktör / kaynak" aria-label="Denetim ara" />
        </label>
        <label className="space-y-1 text-sm text-foreground-muted">
          Aksiyon
          <select className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Aksiyon filtresi">
            <option value="">Tümü</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm text-foreground-muted">
          Aktör
          <Input value={actor} onChange={(e) => setActor(e.target.value)} placeholder="user id" aria-label="Aktör filtresi" />
        </label>
        <label className="space-y-1 text-sm text-foreground-muted">
          Kaynak
          <Input value={resource} onChange={(e) => setResource(e.target.value)} placeholder="type / id" aria-label="Kaynak filtresi" />
        </label>
      </Card>
      <OpsBoundary state={state} emptyTitle="Kayıt yok" emptyDescription="Denetim satırı dönmedi." onRetry={() => void load()}>
        {() =>
          rows.length === 0 ? (
            <p className="text-sm text-foreground-muted">Arama sonucu yok.</p>
          ) : (
            <CorporateDataTable table={table} ariaLabel="Denetim kaydı" />
          )
        }
      </OpsBoundary>
    </PilotPage>
  );
}