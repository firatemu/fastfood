import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { fetchCart } from '../lib/cart';
import { cartItemCount, getCartSnapshot, subscribeCart } from '../lib/cart-events';
import { cartLineUnitMinor } from '../lib/cart-present';
import { multiplyMinor } from '../lib/money';
import type { Cart } from '../lib/schemas';

export interface CartSummary {
  count: number;
  subtotalMinor: string;
  currency: string;
}

function summarizeCart(cart: Cart | null): CartSummary {
  const lines = cart?.lineItems ?? [];
  const count = cartItemCount(cart);
  const subtotalMinor = lines
    .reduce(
      (acc, line) => acc + BigInt(multiplyMinor(cartLineUnitMinor(line), line.quantity)),
      0n,
    )
    .toString();
  const currency = lines[0]?.currencySnapshot ?? 'TRY';
  return { count, subtotalMinor, currency };
}

export function useCartSummary(): CartSummary {
  const [summary, setSummary] = useState<CartSummary>(() => summarizeCart(getCartSnapshot()));

  const sync = useCallback(async () => {
    try {
      await fetchCart();
    } catch {
      // Cart unreachable (offline / unauthenticated); keep the last known snapshot.
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeCart(() => setSummary(summarizeCart(getCartSnapshot())));
    void sync();
    return unsub;
  }, [sync]);

  useFocusEffect(
    useCallback(() => {
      void sync();
    }, [sync]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void sync();
    });
    return () => sub.remove();
  }, [sync]);

  return summary;
}

export function useCartCount(): number {
  return useCartSummary().count;
}
