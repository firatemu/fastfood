import { useSyncExternalStore } from 'react';

import type { KvStore } from './kv';

const BRANCH_KEY = 'ff_preferred_branch_id';

let memoryBranchId: string | null = null;
let store: KvStore | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function configureBranchPreferenceStore(kv: KvStore | null): void {
  store = kv;
}

export function getPreferredBranchId(): string | null {
  return memoryBranchId;
}

export async function restorePreferredBranchId(): Promise<string | null> {
  if (!store) return memoryBranchId;
  try {
    const raw = await store.getItem(BRANCH_KEY);
    memoryBranchId = raw && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    memoryBranchId = null;
  }
  notify();
  return memoryBranchId;
}

export async function setPreferredBranchId(branchId: string | null): Promise<void> {
  const next = branchId && branchId.trim().length > 0 ? branchId.trim() : null;
  memoryBranchId = next;
  notify();
  if (!store) return;
  if (next) {
    await store.setItem(BRANCH_KEY, next);
  } else {
    await store.removeItem(BRANCH_KEY);
  }
}

export function subscribePreferredBranch(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePreferredBranchId(): string | null {
  return useSyncExternalStore(
    subscribePreferredBranch,
    getPreferredBranchId,
    getPreferredBranchId,
  );
}
