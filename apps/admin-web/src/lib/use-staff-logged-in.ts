'use client';

import { useSyncExternalStore } from 'react';

import { hasStaffSession, isStaffSessionRestoring, subscribeStaffSession } from './api';

/** Client-accurate staff session flag (avoids SSR/hydration staying logged-out). */
export function useStaffLoggedIn(): boolean {
  return useSyncExternalStore(
    subscribeStaffSession,
    () => (typeof window !== 'undefined' ? hasStaffSession() : false),
    () => false,
  );
}

export function useStaffSessionRestoring(): boolean {
  return useSyncExternalStore(
    subscribeStaffSession,
    () => (typeof window !== 'undefined' ? isStaffSessionRestoring() : false),
    () => false,
  );
}