'use client';

import { formatTryMinor } from '@fastfood/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { z } from 'zod';

import { isForbidden, isUnauthorized, type LoadState } from '../../components/async-boundary';
import { useBranchContext } from '../../components/ops/branch-context';
import { useOpsSync } from '../../components/ops/ops-sync';
import { useOpsToast } from '../../components/ops/ops-toast';
import { OrderReceiptModal } from '../../components/ops/order-detail-v2/order-receipt-modal';
import {
  ListSearchField,
  PilotListPageHeader,
  PilotPage,
} from '../../components/pilot/list-page-chrome';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { createAdminClient } from '../../lib/api';
import { cn } from '../../lib/cn';
import { KITCHEN_POLL_MS, shouldRunKitchenPoll } from '../../lib/kitchen-poll';
import { formatElapsed, formatOpsDateTime, shortId } from '../../lib/ops-time';
import {
  fulfillmentLabel,
  kdsLane,
  kitchenPrimaryAction,
  orderStatusLabel,
  type KdsLaneId,
} from '../../lib/order-status';
import { orderResponseSchema, ordersResponseSchema, type orderSchema } from '../../lib/schemas';
import { useDeferredLoad } from '../../lib/use-deferred-load';

import { LANE_ACCENT } from './kitchen-ui';

type Order = z.infer<typeof orderSchema>;
type OrderItem = NonNullable<Order['items']>[number];
type Selection = { kind: 'added' | 'removed'; label: string; count: number };

const EMPTY_ORDERS: Order[] = [];

const LANES: { id: KdsLaneId; number: string; title: string; description: string }[] = [
  { id: 'new', number: '01', title: 'Yeni siparişler', description: 'Hazırlığa alınmayı bekliyor' },
  { id: 'prep', number: '02', title: 'Hazırlanıyor', description: 'Mutfakta işlemde' },
  { id: 'ready', number: '03', title: 'Paketlendi', description: 'Teslim için hazır' },
];

function orderNumber(order: Order): string {
  return order.displayNumber || shortId(order.id);
}

function orderTimestamp(order: Order): number {
  const time = Date.parse(order.createdAt ?? '');
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}

function itemQuantity(order: Order): number {
  return (order.items ?? []).reduce((total, item) => total + (item.quantity ?? 1), 0);
}

function matchesSearch(order: Order, search: string): boolean {
  const query = search.trim().toLocaleLowerCase('tr-TR');
  if (!query) return true;
  return [
    orderNumber(order),
    ...(order.items ?? []).flatMap((item) => [
      item.productNameSnapshot ?? '',
      ...(item.modifiers ?? []).map((modifier) => modifier.nameSnapshot ?? ''),
      ...(item.removals ?? []).map((removal) => removal.nameSnapshot ?? ''),
    ]),
  ].some((value) => value.toLocaleLowerCase('tr-TR').includes(query));
}

function selectionSummary(item: OrderItem): Selection[] {
  const summary = new Map<string, Selection>();
  const add = (kind: Selection['kind'], label: string) => {
    const key = `${kind}:${label}`;
    const current = summary.get(key);
    if (current) current.count += 1;
    else summary.set(key, { kind, label, count: 1 });
  };

  for (const modifier of item.modifiers ?? []) {
    const name = modifier.nameSnapshot?.trim();
    add('added', name && name !== 'Modifiye' ? `Ek: ${name}` : 'Ek seçim (ad bilgisi yok)');
  }
  for (const removal of item.removals ?? []) {
    const name = removal.nameSnapshot?.trim();
    add('removed', name ? `Çıkar: ${name}` : 'Çıkarılan malzeme (ad bilgisi yok)');
  }
  return [...summary.values()];
}

function KitchenTicket(props: {
  order: Order;
  lane: KdsLaneId;
  busy: boolean;
  onTransition: (order: Order, status: string) => void;
  onPrint: (order: Order) => void;
}) {
  const { order, lane, busy, onTransition, onPrint } = props;
  const primary = kitchenPrimaryAction(order.status);
  const quantity = itemQuantity(order);
  const accent = LANE_ACCENT[lane];

  return (
    <Card className="gap-0 overflow-hidden p-0 shadow-sm">
      <header className={cn('flex items-start justify-between gap-2 px-4 py-3', accent.wash)}>
        <div className="min-w-0">
          <span className="font-mono text-lg font-bold text-foreground">{orderNumber(order)}</span>
          <span className="mt-1 block text-xs font-semibold uppercase text-foreground-muted">
            {fulfillmentLabel(order.fulfillmentMode)}
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded-md bg-surface-raised/80 px-2 py-1 font-mono text-xs text-foreground-muted"
          title="Sipariş oluşturulmasından geçen süre"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            schedule
          </span>
          {order.createdAt ? formatElapsed(order.createdAt) : '—'}
        </span>
      </header>

      <div className="flex flex-wrap gap-2 px-4 py-2 text-xs font-medium uppercase tracking-wide text-foreground-muted">
        <span className={accent.text}>{orderStatusLabel(order.status)}</span>
        <span>{quantity} adet</span>
        <time className="ml-auto font-mono" dateTime={order.createdAt}>
          {formatOpsDateTime(order.createdAt)}
        </time>
      </div>

      <ul className="divide-y divide-border border-y border-border px-4" aria-label={`${orderNumber(order)} ürünleri`}>
        {(order.items ?? []).map((item, index) => {
          const selections = selectionSummary(item);
          return (
            <li className="grid grid-cols-[2.25rem_1fr] gap-2 py-2" key={item.id ?? `${order.id}-${index}`}>
              <span className="flex min-h-7 items-center justify-center rounded-md bg-warning/15 font-mono text-xs font-bold text-warning">
                {item.quantity ?? 1}×
              </span>
              <div className="min-w-0">
                <strong className="text-sm text-foreground">{item.productNameSnapshot ?? 'Ürün adı yok'}</strong>
                {selections.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {selections.map((selection) => (
                      <span
                        key={`${selection.kind}:${selection.label}`}
                        className={cn(
                          'rounded px-1.5 py-0.5 text-xs font-semibold',
                          selection.kind === 'added'
                            ? 'bg-success/15 text-success'
                            : 'bg-danger/15 text-danger',
                        )}
                      >
                        {selection.label}
                        {selection.count > 1 ? ` ×${selection.count}` : ''}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {order.deliveryNote ? (
        <div className="mx-4 mt-2 flex gap-2 rounded-md bg-warning/10 px-2 py-1.5 text-xs text-foreground-muted">
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            sticky_note_2
          </span>
          <span>{order.deliveryNote}</span>
        </div>
      ) : null}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
        <span className="font-mono text-xs font-semibold text-foreground">
          {order.finalPayableMinor != null
            ? formatTryMinor(order.finalPayableMinor, order.currency ?? 'TRY')
            : '—'}
        </span>
        {lane !== 'ready' ? (
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => onPrint(order)}
              aria-label={`${orderNumber(order)} fişini yazdır`}
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                print
              </span>
              Fiş yazdır
            </Button>
            {primary ? (
              <Button type="button" size="sm" disabled={busy} onClick={() => onTransition(order, primary.toStatus)}>
                {busy ? 'İşleniyor…' : primary.label}
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </Button>
            ) : null}
          </div>
        ) : null}
      </footer>
    </Card>
  );
}

function kitchenTransitionError(toast: ReturnType<typeof useOpsToast>): void {
  toast.error('Durum güncellenemedi. Tekrar deneyin.');
}

export default function KitchenPage() {
  const { branchId, selected } = useBranchContext();
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const toast = useOpsToast();
  const [state, setState] = useState<LoadState<Order[]>>({ status: 'loading' });
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [pollWarning, setPollWarning] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastLoaded, setLastLoaded] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(
    async (options?: { silent?: boolean; manual?: boolean }) => {
      const request = ++requestRef.current;
      if (!options?.silent) setState({ status: 'loading' });
      if (options?.manual) setRefreshing(true);
      try {
        const response = await createAdminClient().request({
          path: 'admin/kitchen',
          query: { branchId },
          schema: ordersResponseSchema,
        });
        if (request !== requestRef.current) return;
        setState(
          response.data.length > 0 ? { status: 'ready', data: response.data } : { status: 'empty' },
        );
        setLastLoaded(new Date().toISOString());
        setPollWarning(false);
        markSynced();
      } catch (error) {
        if (request !== requestRef.current) return;
        if (options?.silent) setPollWarning(true);
        else setState({ status: 'error', error });
        markStale();
      } finally {
        if (request === requestRef.current) setRefreshing(false);
      }
    },
    [branchId, markStale, markSynced],
  );

  useEffect(() => {
    registerRefresh(() => load({ silent: true, manual: true }));
    return () => registerRefresh(null);
  }, [load, registerRefresh]);

  useDeferredLoad(() => void load(), [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (shouldRunKitchenPoll(document.hidden)) void load({ silent: true });
    }, KITCHEN_POLL_MS);
    const onVisibility = () => {
      if (shouldRunKitchenPoll(document.hidden)) void load({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load]);

  async function transition(order: Order, toStatus: string) {
    setBusyId(order.id);
    try {
      await createAdminClient().request({
        method: 'POST',
        path: `admin/orders/${order.id}/transitions`,
        body: { toStatus },
        schema: orderResponseSchema,
      });
      toast.success(
        `${orderNumber(order)}: ${orderStatusLabel(toStatus).toLocaleLowerCase('tr-TR')}.`,
      );
      await load({ silent: true });
    } catch {
      kitchenTransitionError(toast);
      await load({ silent: true });
    } finally {
      setBusyId(null);
    }
  }

  const orders = state.status === 'ready' ? state.data : EMPTY_ORDERS;
  const visibleOrders = useMemo(
    () => orders.filter((order) => matchesSearch(order, search)),
    [orders, search],
  );
  const laneOrders = useMemo(() => {
    const grouped: Record<KdsLaneId, Order[]> = { new: [], prep: [], ready: [] };
    for (const order of visibleOrders) {
      const lane = kdsLane(order.status);
      if (lane) grouped[lane].push(order);
    }
    for (const lane of LANES) {
      grouped[lane.id].sort((a, b) => orderTimestamp(a) - orderTimestamp(b));
    }
    return grouped;
  }, [visibleOrders]);
  const laneCounts = useMemo(() => {
    const counts: Record<KdsLaneId, number> = { new: 0, prep: 0, ready: 0 };
    for (const order of orders) {
      const lane = kdsLane(order.status);
      if (lane) counts[lane] += 1;
    }
    return counts;
  }, [orders]);
  const total = state.status === 'loading' || state.status === 'error' ? '—' : orders.length;

  const syncLabel = lastLoaded
    ? `Son kontrol ${new Intl.DateTimeFormat('tr-TR', {
        timeZone: 'Europe/Istanbul',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(lastLoaded))}`
    : 'Veri bekleniyor';

  return (
    <PilotPage className="dark" data-color-mode="dark">
      <PilotListPageHeader
        title="Mutfak akışı"
        description={`${selected?.name ?? 'Seçili şube'} mutfağı — siparişleri hazırlık sırasına göre takip edin.`}
        meta={
          <div className="text-right">
            <span className="font-mono text-3xl font-bold tabular-nums text-primary">{total}</span>
            <span className="block text-xs font-bold uppercase tracking-wide text-foreground-muted">
              Açık fiş
            </span>
          </div>
        }
        actions={
          <Button
            type="button"
            variant="secondary"
            disabled={refreshing}
            onClick={() => void load({ silent: true, manual: true })}
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              refresh
            </span>
            {refreshing ? 'Yenileniyor' : 'Yenile'}
          </Button>
        }
      />

      <div className="grid gap-2 md:grid-cols-3" aria-label="Mutfak aşamaları">
        {LANES.map((lane) => {
          const accent = LANE_ACCENT[lane.id];
          return (
            <div key={lane.id} className={cn('rounded-lg px-4 py-3', accent.wash)}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-foreground-muted">{lane.number}</span>
                <span className={cn('font-mono text-2xl font-bold tabular-nums', accent.text)}>
                  {laneCounts[lane.id]}
                </span>
              </div>
              <strong className="mt-1 block text-sm text-foreground">{lane.title}</strong>
              <span className="text-xs text-foreground-muted">{lane.description}</span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ListSearchField
          value={search}
          onChange={setSearch}
          placeholder="Sipariş no veya ürün ara"
          ariaLabel="Mutfak siparişlerinde ara"
          onClear={() => setSearch('')}
        />
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-foreground-muted">
          {search.trim() ? <span>{visibleOrders.length} sonuç</span> : null}
          <span
            className={cn('h-2 w-2 rounded-full', pollWarning ? 'bg-warning' : 'bg-success')}
            aria-hidden
          />
          <span>{syncLabel}</span>
          <span className="border-l border-border pl-2">8 sn aralıklarla yenilenir</span>
        </div>
      </div>

      {pollWarning ? (
        <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning" role="status">
          Yeni veriler alınamadı. Son yüklenen siparişler gösteriliyor.
        </p>
      ) : null}

      {state.status === 'loading' ? (
        <EmptyState
          title="Mutfak kuyruğu yükleniyor"
          description="Şubedeki açık siparişler getiriliyor."
        />
      ) : state.status === 'error' ? (
        <ErrorState
          title={
            isUnauthorized(state.error)
              ? 'Oturum gerekli'
              : isForbidden(state.error)
                ? 'Bu şubenin mutfak kuyruğunu görme yetkiniz yok'
                : 'Mutfak kuyruğu yüklenemedi'
          }
          message={
            isUnauthorized(state.error) || isForbidden(state.error)
              ? 'Yetkinizi kontrol edin.'
              : 'Bağlantınızı kontrol edip tekrar deneyin.'
          }
          onRetry={() => void load()}
        />
      ) : state.status === 'empty' ? (
        <EmptyState
          title="Mutfak kuyruğu boş"
          description="Bu şubede hazırlık bekleyen sipariş yok."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3 xl:min-h-[calc(100dvh-20rem)]">
          {LANES.map((lane) => {
            const accent = LANE_ACCENT[lane.id];
            return (
              <section
                key={lane.id}
                className="flex min-h-[320px] flex-col rounded-lg border border-border bg-surface-raised"
                aria-labelledby={`lane-${lane.id}`}
              >
                <header className={cn('flex items-center justify-between gap-2 px-4 py-3', accent.wash)}>
                  <div>
                    <span className="font-mono text-xs font-bold text-foreground-muted">
                      {lane.number} / 03
                    </span>
                    <h2 id={`lane-${lane.id}`} className="text-lg font-semibold text-foreground">
                      {lane.title}
                    </h2>
                    <p className="text-xs text-foreground-muted">{lane.description}</p>
                  </div>
                  <span className={cn('rounded-full px-2 py-1 font-mono text-sm font-bold', accent.chip)}>
                    {laneOrders[lane.id].length}
                  </span>
                </header>
                <div className="flex flex-1 flex-col gap-2 overflow-auto bg-surface-sunken/20 p-3">
                  {laneOrders[lane.id].length > 0 ? (
                    laneOrders[lane.id].map((order) => (
                      <KitchenTicket
                        key={order.id}
                        order={order}
                        lane={lane.id}
                        busy={busyId === order.id}
                        onTransition={(row, status) => void transition(row, status)}
                        onPrint={setReceiptOrder}
                      />
                    ))
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-sm text-foreground-muted">
                      <span className={cn('material-symbols-outlined text-3xl', accent.text)} aria-hidden>
                        check_circle
                      </span>
                      <p>
                        {search.trim() ? 'Bu aramada eşleşen sipariş yok.' : 'Bu aşamada sipariş yok.'}
                      </p>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {receiptOrder ? (
        <OrderReceiptModal
          order={receiptOrder}
          variant="kitchen"
          receiptToken={null}
          printing={false}
          open
          onClose={() => setReceiptOrder(null)}
          onPrint={() => window.print()}
        />
      ) : null}
    </PilotPage>
  );
}