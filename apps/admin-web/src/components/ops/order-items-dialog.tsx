'use client';

import { formatTryMinor } from '@fastfood/contracts';
import type { z } from 'zod';

import { shortId } from '../../lib/ops-time';
import { orderStatusLabel, orderStatusTone } from '../../lib/order-status';
import type { orderSchema } from '../../lib/schemas';
import { opsToneToUi } from '../../lib/status-tone-bridge';
import { Dialog, DialogContent } from '../ui/dialog';
import { IconButton } from '../ui/icon-button';
import { StatusBadge } from '../ui/status-badge';

import { OpsIcon } from './ops-icon';

type Order = z.infer<typeof orderSchema>;

export function OrderItemsDialog(props: { order: Order | null; onClose: () => void }) {
  const order = props.order;
  const items = order?.items ?? [];
  const currency = order?.currency ?? 'TRY';
  const totalQuantity = items.reduce((count, item) => count + (item.quantity ?? 1), 0);
  const orderNumber = order?.displayNumber || (order ? shortId(order.id) : '');

  return (
    <Dialog
      open={Boolean(order)}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      {order ? (
        <DialogContent
          title={orderNumber}
          description="Sipariş kalemleri ve tutar özeti"
          size="wide"
          className="gap-0 p-0"
          hideTitle
          footer={
            <footer className="flex items-center justify-between text-sm">
              <span className="text-foreground-muted">Sipariş toplamı</span>
              <strong className="font-mono text-foreground">
                {order.finalPayableMinor ? formatTryMinor(order.finalPayableMinor, currency) : '—'}
              </strong>
            </footer>
          }
        >
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
            <div>
              <span className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                Sipariş detayı
              </span>
              <h2 className="text-lg font-semibold text-foreground">{orderNumber}</h2>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge tone={opsToneToUi(orderStatusTone(order.status))}>
                {orderStatusLabel(order.status)}
              </StatusBadge>
              <IconButton type="button" label="Sipariş detayını kapat" onClick={props.onClose}>
                <OpsIcon name="close" />
              </IconButton>
            </div>
          </header>

          <section className="space-y-4 py-4" aria-label="Sipariş ürünleri">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <span className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                  İçerik
                </span>
                <h3 className="text-base font-semibold text-foreground">Sipariş kalemleri</h3>
              </div>
              <span className="text-sm text-foreground-muted">
                {items.length} kalem · {totalQuantity} adet
              </span>
            </div>

            {items.length > 0 ? (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {items.map((item, index) => {
                  const hasLineTotal = Boolean(item.lineGrossMinorSnapshot);
                  const amount = hasLineTotal
                    ? item.lineGrossMinorSnapshot
                    : item.unitPriceMinorSnapshot;
                  const notes = [
                    ...(item.modifiers ?? []).map((modifier) => modifier.nameSnapshot ?? 'Ek ürün'),
                    ...(item.removals ?? []).map(
                      (removal) => `Çıkarıldı: ${removal.nameSnapshot ?? 'Ürün'}`,
                    ),
                  ];

                  return (
                    <li
                      className="flex gap-3 px-3 py-3"
                      key={item.id ?? `${order.id}-${index}`}
                    >
                      <span className="font-mono text-xs text-foreground-subtle">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <strong className="text-sm text-foreground">
                          {item.productNameSnapshot ?? 'Kalem'}
                        </strong>
                        {notes.length > 0 ? (
                          <span className="block text-xs text-foreground-muted">{notes.join(' · ')}</span>
                        ) : null}
                        {amount ? (
                          <small className="text-xs text-foreground-subtle">
                            {hasLineTotal ? 'Satır tutarı' : 'Birim fiyat'}
                          </small>
                        ) : null}
                      </div>
                      <div className="text-right text-sm">
                        <span className="text-foreground-muted">× {item.quantity ?? 1}</span>
                        <strong className="ml-2 font-mono text-foreground">
                          {amount ? formatTryMinor(amount, currency) : '—'}
                        </strong>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-foreground-muted">Bu sipariş için ürün detayı bulunamadı.</p>
            )}
          </section>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}