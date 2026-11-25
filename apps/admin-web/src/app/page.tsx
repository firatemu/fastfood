'use client';

import { formatTryMinor } from '@fastfood/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { z } from 'zod';

import { type LoadState } from '../components/async-boundary';
import { useBranchContext } from '../components/ops/branch-context';
import { OpsBoundary } from '../components/ops/ops-boundary';
import { useOpsSync } from '../components/ops/ops-sync';
import { OperationalTable } from '../components/ops/ops-table';
import { OpsError, OpsLoading } from '../components/ops/ops-ui';
import { PilotPage } from '../components/pilot/list-page-chrome';
import { HorizontalBarChart } from '../components/ui/analytics-chart';
import { Button } from '../components/ui/button';
import { DataGrid } from '../components/ui/data-grid';
import { Input } from '../components/ui/input';
import { KpiCard } from '../components/ui/kpi-card';
import { PageHeader } from '../components/ui/page-header';
import { StatusBadge as UiStatusBadge } from '../components/ui/status-badge';
import { createAdminClient } from '../lib/api';
import { dashboardMetrics } from '../lib/dashboard-metrics';
import { formatOpsDateTime, shortId } from '../lib/ops-time';
import {
  fulfillmentLabel,
  orderStatusLabel,
  orderStatusTone,
  type StatusTone,
} from '../lib/order-status';
import {
  orderSummaryResponseSchema,
  ordersResponseSchema,
  reportBranchesSchema,
  type orderSchema,
} from '../lib/schemas';
import { opsToneToUi } from '../lib/status-tone-bridge';
import { useDeferredLoad } from '../lib/use-deferred-load';

type Order = z.infer<typeof orderSchema>;
type OrderSummary = z.infer<typeof orderSummaryResponseSchema>['data'];
type BranchReport = z.infer<typeof reportBranchesSchema>['data'][number];
type BranchTotal = {
  id: string;
  name: string;
  code?: string;
  orderCount: number;
  grossMinor: string;
};

function todayInIstanbul(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const FLOW_ITEMS: Array<{
  status: string;
  label: string;
  icon: string;
  tone: StatusTone;
}> = [
  { status: 'BRANCH_ASSIGNED', label: 'Şubeye atandı', icon: 'assignment_ind', tone: 'warn' },
  { status: 'PREPARING', label: 'Hazırlanıyor', icon: 'skillet', tone: 'amber' },
  { status: 'READY_FOR_COURIER', label: 'Paketlendi', icon: 'inventory_2', tone: 'ready' },
  { status: 'ON_THE_WAY', label: 'Yolda', icon: 'local_shipping', tone: 'logistics' },
  { status: 'DELIVERED', label: 'Teslim edildi', icon: 'check_circle', tone: 'ready' },
];

function netRevenueLabel(summary: OrderSummary | null, fallback: string): string {
  if (!summary) return fallback;
  const gross = BigInt(summary.kpis.grossTodayMinor);
  const refunds = BigInt(summary.kpis.refundsTodayMinor);
  return formatTryMinor((gross > refunds ? gross - refunds : 0n).toString(), 'TRY');
}

function orderCountForStatus(
  status: string,
  summary: OrderSummary | null,
  orders: Order[],
): number {
  if (summary) return Number(summary.counts[status] ?? 0);
  return orders.filter((order) => normalizeOrderStatus(order.status) === status).length;
}

function normalizeOrderStatus(status: string): string {
  return status === 'BRANCH_ACCEPTED' ? 'BRANCH_ASSIGNED' : status;
}

export default function AdminHomePage() {
  const router = useRouter();
  const { branchId, selected, branches, loading: branchesLoading } = useBranchContext();
  const [ordersState, setOrdersState] = useState<LoadState<Order[]>>({ status: 'loading' });
  const [branchReportState, setBranchReportState] = useState<LoadState<BranchTotal[]>>({
    status: 'loading',
  });
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [kitchenCount, setKitchenCount] = useState(0);
  const [reportDate, setReportDate] = useState(todayInIstanbul());
  const { markStale, markSynced, registerRefresh } = useOpsSync();

  const load = useCallback(async () => {
    setOrdersState({ status: 'loading' });
    try {
      const client = createAdminClient();
      const [orders, kitchen, summaryResponse] = await Promise.all([
        client.request({
          path: 'admin/orders',
          query: { branchId },
          schema: ordersResponseSchema,
        }),
        client
          .request({
            path: 'admin/kitchen',
            query: { branchId },
            schema: ordersResponseSchema,
          })
          .catch(() => ({ data: [] as Order[] })),
        client
          .request({
            path: 'admin/orders/summary',
            query: { branchId },
            schema: orderSummaryResponseSchema,
          })
          .catch(() => null),
      ]);

      setKitchenCount(kitchen.data.length);
      setSummary(summaryResponse?.data ?? null);
      if (orders.data.length === 0) setOrdersState({ status: 'empty' });
      else setOrdersState({ status: 'ready', data: orders.data });
      markSynced();
    } catch (error) {
      setOrdersState({ status: 'error', error });
      setSummary(null);
      markStale();
    }
  }, [branchId, markStale, markSynced]);

  const loadBranchTotals = useCallback(async () => {
    if (branchesLoading) return;
    setBranchReportState({ status: 'loading' });
    try {
      const response = await createAdminClient().request({
        path: 'admin/reports/branches',
        query: { date: reportDate },
        schema: reportBranchesSchema,
      });
      const reports = new Map<string, BranchReport>(
        response.data.map((row) => [row.branchId, row]),
      );
      const rows = branches.map((branch) => {
        const report = reports.get(branch.id);
        return {
          id: branch.id,
          name: branch.name,
          code: branch.code,
          orderCount: Number(report?.orderCount ?? 0),
          grossMinor: report?.grossMinor ?? '0',
        } satisfies BranchTotal;
      });
      setBranchReportState(rows.length ? { status: 'ready', data: rows } : { status: 'empty' });
      markSynced();
    } catch (error) {
      setBranchReportState({ status: 'error', error });
      markStale();
    }
  }, [branches, branchesLoading, markStale, markSynced, reportDate]);

  const refreshDashboard = useCallback(
    async () => Promise.all([load(), loadBranchTotals()]).then(() => undefined),
    [load, loadBranchTotals],
  );

  useEffect(() => {
    registerRefresh(() => refreshDashboard());
    return () => registerRefresh(null);
  }, [refreshDashboard, registerRefresh]);

  useDeferredLoad(() => void load(), [load]);
  useDeferredLoad(() => void loadBranchTotals(), [loadBranchTotals]);

  const orders = useMemo(
    () => (ordersState.status === 'ready' ? ordersState.data : []),
    [ordersState],
  );
  const metrics =
    ordersState.status === 'ready' ? dashboardMetrics({ orders, kitchenCount }) : null;
  const activeCount = summary?.kpis.activeCount ?? metrics?.activeCount ?? 0;
  const prepCount = summary?.kpis.prepCount ?? metrics?.kitchenCount ?? kitchenCount;
  const deliveredToday = summary?.kpis.deliveredToday ?? 0;
  const averageTicket = summary ? formatTryMinor(summary.kpis.avgTicketMinor, 'TRY') : '—';
  const cancellationRate = summary
    ? `${(Number(summary.kpis.cancellationRateBps) / 100).toFixed(1)}%`
    : metrics
      ? `${metrics.cancelledToday} kayıt`
      : '—';
  const statusRows = useMemo(
    () =>
      FLOW_ITEMS.map((item) => ({
        ...item,
        count: orderCountForStatus(item.status, summary, orders),
      })),
    [orders, summary],
  );
  const maxFlowCount = Math.max(1, ...statusRows.map((item) => item.count));
  const fallbackNetLabel = metrics?.todayNetLabel ?? '—';
  const branchLabel = selected?.name ?? 'Şube kapsamı yükleniyor';
  const dateLabel = formatOpsDateTime(new Date().toISOString());
  const branchRows = useMemo(
    () => (branchReportState.status === 'ready' ? branchReportState.data : []),
    [branchReportState],
  );
  const branchReportTotals = useMemo(
    () =>
      branchRows.reduce(
        (totals, row) => ({
          count: totals.count + row.orderCount,
          amount: totals.amount + BigInt(row.grossMinor),
        }),
        { count: 0, amount: 0n },
      ),
    [branchRows],
  );
  const grandTotalMinor = branchReportTotals.amount.toString();
  const branchColumns = useMemo<ColumnDef<BranchTotal, unknown>[]>(
    () => [
      {
        id: 'branch',
        accessorFn: (row) => `${row.name} ${row.code ?? ''}`,
        header: 'Şube',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span
              className="flex size-8 items-center justify-center rounded-xl bg-primary/15 text-sm font-semibold text-primary"
              aria-hidden="true"
            >
              {row.original.name.slice(0, 1).toLocaleUpperCase('tr-TR')}
            </span>
            <span className="flex min-w-0 flex-col">
              <strong className="truncate font-semibold text-foreground">
                {row.original.name}
              </strong>
              <small className="font-mono text-xs text-foreground-muted">
                {row.original.code || 'Şube kodu yok'}
              </small>
            </span>
          </div>
        ),
      },
      {
        id: 'orders',
        accessorKey: 'orderCount',
        header: 'Sipariş adedi',
        cell: ({ getValue }) => (
          <span className="tabular-nums">{getValue<number>()}</span>
        ),
      },
      {
        id: 'gross',
        accessorFn: (row) => row.grossMinor,
        header: 'Toplam sipariş tutarı',
        sortingFn: (rowA, rowB) => {
          const amountA = BigInt(rowA.original.grossMinor);
          const amountB = BigInt(rowB.original.grossMinor);
          return amountA === amountB ? 0 : amountA > amountB ? 1 : -1;
        },
        cell: ({ row }) => {
          const amount = BigInt(row.original.grossMinor);
          const total = BigInt(grandTotalMinor);
          const share = total > 0n ? Number((amount * 1000n) / total) / 10 : 0;
          return (
            <div className="flex flex-col items-end gap-1.5">
              <strong className="tabular-nums text-success">
                {formatTryMinor(row.original.grossMinor, 'TRY')}
              </strong>
              <span
                className="block h-1.5 w-36 max-w-full overflow-hidden rounded-full bg-surface-sunken"
                aria-label={`Toplamın yüzde ${share.toFixed(1)}’i`}
              >
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${share}%` }}
                />
              </span>
            </div>
          );
        },
      },
    ],
    [grandTotalMinor],
  );

  const panelClass = 'rounded-2xl border border-border bg-surface-raised p-4 shadow-sm';
  const headingClass = 'text-lg font-semibold text-foreground';
  const pulseTextClass = 'flex min-w-0 flex-1 flex-col';

  return (
    <PilotPage>
      <PageHeader
        title="Bugünün operasyonu"
        description={`${branchLabel} için sipariş akışı, mutfak yükü ve ticari özeti tek bakışta yönetin.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => router.push('/orders')}>
              Siparişleri aç
            </Button>
            <Button variant="primary" onClick={() => router.push('/kitchen')}>
              Mutfak kuyruğu
            </Button>
          </>
        }
      />
      <p className="flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
        <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
        {branchLabel}
        <span className="h-3 w-px bg-border" aria-hidden="true" />
        {dateLabel}
      </p>

      <section
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-5"
        aria-label="Günün temel göstergeleri"
      >
        <KpiCard
          label="Aktif sipariş"
          value={ordersState.status === 'loading' ? '—' : String(activeCount)}
          detail="Terminale ulaşmamış işler"
        />
        <KpiCard
          label="Hazırlık kuyruğu"
          value={ordersState.status === 'loading' ? '—' : String(prepCount)}
          detail="Şube ataması ve mutfak"
        />
        <KpiCard
          label="Teslim edilen"
          value={summary ? String(deliveredToday) : '—'}
          detail="Bugün tamamlanan sipariş"
        />
        <KpiCard
          label="Net ciro"
          value={
            ordersState.status === 'loading' ? '—' : netRevenueLabel(summary, fallbackNetLabel)
          }
          detail="İadeler düşüldükten sonra"
        />
        <KpiCard
          label="Ortalama sepet"
          value={ordersState.status === 'loading' ? '—' : averageTicket}
          detail="Bugünün tamamlanan sepetleri"
        />
      </section>

      <section className={`${panelClass} ${'mt-2'}`} aria-labelledby="branch-report-title">
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground-muted">Şube karşılaştırması</p>
            <h2 id="branch-report-title" className={headingClass}>
              Şube sipariş toplamları
            </h2>
            <p className={'text-sm text-foreground-muted'}>
              Sipariş oluşturulma gününe göre · tüm sipariş durumları · final sipariş tutarı
            </p>
          </div>
          <label className={'flex flex-col gap-1 text-xs font-medium text-foreground-muted'}>
            <span>Tarih</span>
            <Input
              className="h-9 w-auto"
              type="date"
              value={reportDate}
              max={todayInIstanbul()}
              onChange={(event) => {
                setReportDate(event.target.value || reportDate);
              }}
              aria-label="Şube sipariş raporu tarihi"
            />
          </label>
        </header>
        <div className="mb-4 grid gap-3 md:grid-cols-3">
          <KpiCard
            label="Görünen şubeler"
            value={branchReportState.status === 'ready' ? String(branchRows.length) : '—'}
          />
          <KpiCard
            label="Sipariş adedi"
            value={branchReportState.status === 'ready' ? String(branchReportTotals.count) : '—'}
          />
          <KpiCard
            label="Toplam sipariş tutarı"
            value={
              branchReportState.status === 'ready' ? formatTryMinor(grandTotalMinor, 'TRY') : '—'
            }
            detail="İptal ve iade ayrılmadan, sipariş kayıtlarının toplamı"
          />
        </div>
        {branchReportState.status === 'loading' ? (
          <OpsLoading
            title="Şube toplamları yükleniyor"
            description="Seçilen tarihin siparişleri hesaplanıyor…"
          />
        ) : branchReportState.status === 'error' ? (
          <OpsError
            title="Şube raporu alınamadı"
            description="Seçilen tarih için şube toplamları getirilemedi. Rapor iznini ve bağlantıyı kontrol edip yeniden deneyin."
            onRetry={() => void loadBranchTotals()}
          />
        ) : branchReportState.status === 'empty' ? (
          <div className={'py-8 text-center text-foreground-muted'}>Şube listesi boş.</div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-surface-sunken/40 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold tracking-wider text-foreground-subtle uppercase">
                  Şube performans dağılımı ({reportDate})
                </p>
                <span className="font-mono text-xs text-foreground-muted">
                  İlk {Math.min(branchRows.length, 6)} şube
                </span>
              </div>
              <HorizontalBarChart
                data={[...branchRows]
                  .sort((a, b) => Number(BigInt(b.grossMinor) - BigInt(a.grossMinor)))
                  .slice(0, 6)
                  .map((row) => ({
                    id: row.id,
                    label: row.name,
                    sublabel: `${row.orderCount} sipariş`,
                    value: Number(row.grossMinor),
                    displayValue: formatTryMinor(row.grossMinor, 'TRY'),
                  }))}
              />
            </div>
            <DataGrid
              data={branchRows}
              columns={branchColumns}
              storageKey="home-branch-totals"
              exportFileName="sube-siparis-toplamlari"
              searchPlaceholder="Şube adı veya koduyla ara"
              ariaLabel="Tarihe göre şube sipariş toplamları"
              initialSorting={[{ id: 'gross', desc: true }]}
              onRefresh={() => void loadBranchTotals()}
              getRowId={(row) => row.id}
            />
          </div>
        )}
      </section>

      <div className={'grid gap-4 xl:grid-cols-[2fr_1fr]'}>
        <section className={panelClass} aria-labelledby="flow-title">
          <header className={'mb-4 flex flex-wrap items-start justify-between gap-3'}>
            <div>
              <p className={'text-sm font-medium text-foreground-muted'}>
                Akış görünümü
              </p>
              <h2 id="flow-title" className={headingClass}>
                Sipariş hattı
              </h2>
            </div>
            <span className={'text-xs text-foreground-muted'}>Şube bazlı</span>
          </header>
          <div className={'space-y-3'}>
            {statusRows.map((item) => (
              <div className={'flex gap-3 items-center'} key={item.status}>
                <div
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-sunken text-foreground-muted"
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined">{item.icon}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className={'flex w-full items-center justify-between text-sm'}>
                    <span>{item.label}</span>
                    <strong className="tabular-nums">{item.count}</strong>
                  </div>
                  <div
                    className={'mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken'}
                    aria-hidden="true"
                  >
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${Math.round((item.count / maxFlowCount) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <footer
            className={
              'mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-foreground-muted'
            }
          >
            <span>Akış verisi sipariş özetinden hesaplanır.</span>
            <button
              type="button"
              className={'text-sm font-medium text-primary'}
              onClick={() => router.push('/orders')}
            >
              Tüm siparişler <span aria-hidden="true">↗</span>
            </button>
          </footer>
        </section>

        <aside className={'space-y-4'} aria-label="Operasyon uyarıları ve hızlı erişim">
          <section className={panelClass} aria-labelledby="pulse-title">
            <header className={'mb-4 flex flex-wrap items-start justify-between gap-3'}>
              <div>
                <p className={'text-sm font-medium text-foreground-muted'}>
                  Operasyon pulsu
                </p>
                <h2 id="pulse-title" className={headingClass}>
                  Dikkat gerektirenler
                </h2>
              </div>
              <span className={'size-2 rounded-full bg-danger'} aria-hidden="true" />
            </header>
            <div className={'space-y-3'}>
              <div className={'flex items-center gap-3 text-sm'}>
                <span
                  className={`${'size-2 shrink-0 rounded-full'} ${'bg-warning'}`}
                  aria-hidden="true"
                />
                <div className={pulseTextClass}>
                  <strong>{prepCount} sipariş</strong>
                  <span className="text-xs text-foreground-muted">mutfak akışında bekliyor</span>
                </div>
                <button
                  type="button"
                  className={'rounded-xl border border-border px-2 py-1'}
                  onClick={() => router.push('/kitchen')}
                  aria-label="Mutfak kuyruğunu aç"
                >
                  <span className="material-symbols-outlined" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
              <div className={'flex items-center gap-3 text-sm'}>
                <span
                  className={`${'size-2 shrink-0 rounded-full'} ${'bg-danger'}`}
                  aria-hidden="true"
                />
                <div className={pulseTextClass}>
                  <strong>{cancellationRate}</strong>
                  <span className="text-xs text-foreground-muted">bugünün iptal oranı</span>
                </div>
                <button
                  type="button"
                  className={'rounded-xl border border-border px-2 py-1'}
                  onClick={() => router.push('/orders')}
                  aria-label="Siparişleri aç"
                >
                  <span className="material-symbols-outlined" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            </div>
          </section>
          <section className={panelClass} aria-labelledby="shortcuts-title">
            <header className={'mb-4 flex flex-wrap items-start justify-between gap-3'}>
              <div>
                <p className={'text-sm font-medium text-foreground-muted'}>
                  Hızlı erişim
                </p>
                <h2 id="shortcuts-title" className={headingClass}>
                  Operasyon araçları
                </h2>
              </div>
            </header>
            <div className={'grid gap-2'}>
              <button
                type="button"
                onClick={() => router.push('/orders')}
                className={
                  'flex items-center gap-2 rounded-xl border border-border p-3 text-left text-sm hover:bg-surface-sunken'
                }
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  receipt_long
                </span>
                <span>Sipariş merkezi</span>
                <span className={'ml-auto text-foreground-subtle'} aria-hidden="true">
                  ↗
                </span>
              </button>
              <button
                type="button"
                onClick={() => router.push('/kitchen')}
                className={
                  'flex items-center gap-2 rounded-xl border border-border p-3 text-left text-sm hover:bg-surface-sunken'
                }
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  soup_kitchen
                </span>
                <span>Mutfak KDS</span>
                <span className={'ml-auto text-foreground-subtle'} aria-hidden="true">
                  ↗
                </span>
              </button>
            </div>
          </section>
        </aside>
      </div>

      <section className={`${panelClass} ${'mt-2'}`} aria-labelledby="orders-title">
        <header className={'mb-4 flex flex-wrap items-start justify-between gap-3'}>
          <div>
            <p className={'text-sm font-medium text-foreground-muted'}>
              Son hareketler
            </p>
            <h2 id="orders-title" className={headingClass}>
              Son siparişler
            </h2>
          </div>
          <button
            type="button"
            className={'text-sm font-medium text-primary'}
            onClick={() => router.push('/orders')}
          >
            Sipariş merkezine git <span aria-hidden="true">↗</span>
          </button>
        </header>
        <OpsBoundary
          state={ordersState}
          emptyTitle="Henüz sipariş yok"
          emptyDescription="Bu şubede listelenecek bir sipariş bulunmuyor."
          onRetry={() => void load()}
        >
          {(rows) => (
            <div className={'overflow-auto'}>
              <OperationalTable<Order>
                ariaLabel="Son siparişler"
                rowKey={(row) => row.id}
                onRowClick={(row) => router.push(`/orders/${row.id}`)}
                columns={[
                  {
                    key: 'order',
                    header: 'Sipariş',
                    mono: true,
                    render: (row) => (
                      <span className={'flex flex-col'}>
                        <strong>{row.displayNumber ?? shortId(row.id)}</strong>
                        <small>{shortId(row.id)}</small>
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Durum',
                    render: (row) => (
                      <UiStatusBadge
                        tone={opsToneToUi(orderStatusTone(normalizeOrderStatus(row.status)))}
                      >
                        {orderStatusLabel(normalizeOrderStatus(row.status))}
                      </UiStatusBadge>
                    ),
                  },
                  {
                    key: 'mode',
                    header: 'Kanal',
                    render: (row) => fulfillmentLabel(row.fulfillmentMode),
                  },
                  {
                    key: 'amount',
                    header: 'Tutar',
                    numeric: true,
                    render: (row) =>
                      row.finalPayableMinor
                        ? formatTryMinor(row.finalPayableMinor, row.currency ?? 'TRY')
                        : '—',
                  },
                  {
                    key: 'created',
                    header: 'Son güncelleme',
                    render: (row) => formatOpsDateTime(row.createdAt),
                  },
                ]}
                rows={rows.slice(0, 8)}
              />
            </div>
          )}
        </OpsBoundary>
      </section>

      <div className={'flex items-center gap-2 text-xs text-foreground-subtle'}>
        <span className="material-symbols-outlined" aria-hidden="true">
          info
        </span>
        <span>
          Veriler son başarılı senkronizasyonda güncellendi. Güncel veriler için üst çubuktan yenileyebilirsiniz.
        </span>
      </div>
    </PilotPage>
  );
}
