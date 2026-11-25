'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** True after the browser has committed the client tree (avoids SSR/localStorage hydration skew). */
export function useClientMounted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
