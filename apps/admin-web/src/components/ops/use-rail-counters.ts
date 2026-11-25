'use client';

import { useEffect, useState } from 'react';

import { createAdminClient } from '../../lib/api';
import { orderSummaryResponseSchema } from '../../lib/schemas';

export type RailCounters = Partial<Record<'orders' | 'kitchen', number>>;

const POLL_MS = 60_000;

/** Live queue sizes shown beside the Siparişler and Mutfak entries. */
export function useRailCounters(branchId: string, enabled: boolean, refreshKey: unknown) {
  const [counters, setCounters] = useState<{ key: string; value: RailCounters } | null>(null);
  const key = enabled && branchId ? branchId : '';

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const load = () => {
      if (document.visibilityState === 'hidden') return;
      void createAdminClient()
        .request({
          path: 'admin/orders/summary',
          query: { branchId: key },
          schema: orderSummaryResponseSchema,
        })
        .then((response) => {
          if (cancelled) return;
          setCounters({
            key,
            value: {
              orders: response.data.kpis.activeCount,
              kitchen: response.data.kpis.prepCount,
            },
          });
        })
        .catch(() => {
          if (!cancelled) setCounters({ key, value: {} });
        });
    };
    load();
    const timer = window.setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [key, refreshKey]);

  return counters && counters.key === key ? counters.value : {};
}
