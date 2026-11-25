'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { notifyCartChanged } from '../../lib/cart-events';
import { formatTryMinor } from '../../lib/money';
import { merchandiseSubtotalMinor } from '../../lib/pricing-preview';
import {
  fetchCart,
  removeCartLine,
  updateCartLineQuantity,
  type Cart,
} from '../../lib/storefront/cart';
import { useDeferredLoad } from '../../lib/use-deferred-load';

import { CartLineCard } from './cart-line-card';
import { MaterialIcon } from './material-icon';

export function CartDrawer({
  open,
  onClose,
  authed,
}: {
  open: boolean;
  onClose: () => void;
  authed: boolean;
}) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await fetchCart();
      setCart(next);
    } catch {
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useDeferredLoad(() => {
    if (open) void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const lines = cart?.lineItems ?? [];
  const subtotal = merchandiseSubtotalMinor(lines);
  const currency = lines[0]?.currencySnapshot ?? 'TRY';
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);

  async function changeQty(lineId: string, quantity: number) {
    setBusyId(lineId);
    try {
      const updated =
        quantity <= 0 ? await removeCartLine(lineId) : await updateCartLineQuantity(lineId, quantity);
      setCart(updated);
      notifyCartChanged();
    } finally {
      setBusyId(null);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Sepetim">
      <button
        type="button"
        aria-label="Sepeti kapat"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0d1018] text-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <MaterialIcon name="shopping_bag" className="text-amber-400 text-xl" />
            <h2 className="font-anton text-xl uppercase tracking-wide">
              Sepetim <span className="text-amber-400">({itemCount})</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sepeti kapat"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-neutral-300 hover:bg-white/[0.08] hover:text-white"
          >
            <MaterialIcon name="close" className="text-lg" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {loading ? (
            <div className="py-12 text-center text-sm text-neutral-400">Sepet yükleniyor…</div>
          ) : lines.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-amber-400">
                <MaterialIcon name="lunch_dining" className="text-3xl" />
              </div>
              <p className="font-anton text-lg uppercase text-white">Sepetiniz henüz boş</p>
              <p className="mt-1 max-w-xs text-xs text-neutral-400">
                Alevli döküm burgerlerimizi ve çıtır yan lezzetlerimizi keşfetmek için menüye göz atın.
              </p>
              <Link
                href="/menu"
                onClick={onClose}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 font-anton text-xs uppercase tracking-wider text-neutral-950 font-bold"
              >
                <MaterialIcon name="restaurant_menu" className="text-base" />
                Menüyü Keşfet
              </Link>
            </div>
          ) : (
            lines.map((line) => (
              <CartLineCard
                key={line.id}
                line={line}
                compact
                busy={busyId === line.id}
                onQuantity={(qty) => void changeQty(line.id, qty)}
                onRemove={() => void changeQty(line.id, 0)}
              />
            ))
          )}
        </div>

        {lines.length > 0 ? (
          <footer className="border-t border-white/10 bg-[#12151f] px-5 py-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-400">Ara Toplam</span>
              <span className="font-anton text-xl text-amber-400 whitespace-nowrap tabular-nums">
                {formatTryMinor(subtotal, currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href={authed ? '/cart' : '/auth?next=/cart'}
                onClick={onClose}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/[0.1]"
              >
                Sepet Detayı
              </Link>
              <Link
                href="/checkout"
                onClick={onClose}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 py-3 font-anton text-sm uppercase tracking-wider text-neutral-950 font-bold shadow-lg hover:brightness-110"
              >
                Ödemeye Geç
                <MaterialIcon name="arrow_forward" className="text-base" />
              </Link>
            </div>
          </footer>
        ) : null}
      </aside>
    </div>,
    document.body,
  );
}
