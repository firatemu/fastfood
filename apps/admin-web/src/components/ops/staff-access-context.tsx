'use client';

import { ApiClient } from '@fastfood/api-client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { API_BASE_URL, setStaffSession } from '../../lib/api';
import {
  resolveStaffAccessTokenForClient,
  resolveStaffUserIdForClient,
} from '../../lib/resolve-staff-access-token';
import { staffAccessSchema } from '../../lib/schemas';

export type StaffAccessSnapshot = {
  userId: string | null;
  permissions: ReadonlySet<string>;
  branchIds: readonly string[];
  isSuperAdmin: boolean;
  loading: boolean;
  error: unknown | null;
};

const emptyAccess: StaffAccessSnapshot = {
  userId: null,
  permissions: new Set(),
  branchIds: [],
  isSuperAdmin: false,
  loading: false,
  error: null,
};

const StaffAccessContext = createContext<StaffAccessSnapshot>(emptyAccess);

export function StaffAccessProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ token: string; value: StaffAccessSnapshot } | null>(null);
  const [boot, setBoot] = useState<'pending' | 'anonymous'>('pending');

  useEffect(() => {
    if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
      (window as { __ffStaffAccessProbe?: string }).__ffStaffAccessProbe = enabled
        ? 'enabled'
        : 'disabled';
    }
    if (!enabled) return;

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const adopt = (activeToken: string | null) => {
      if (cancelled) return;
      setToken(activeToken);
    };

    const beginLoad = (activeToken: string) => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
        (window as { __ffStaffAccessProbe?: string }).__ffStaffAccessProbe = 'loading';
      }
      const userId = resolveStaffUserIdForClient();
      if (userId) setStaffSession({ accessToken: activeToken, userId });
      adopt(activeToken);
      const baseUrl = API_BASE_URL.endsWith('/') ? API_BASE_URL : `${API_BASE_URL}/`;
      const client = new ApiClient({
        baseUrl,
        credentials: 'include',
        getAccessToken: () => activeToken,
      });
      void client
        .request({ method: 'GET', path: 'auth/staff/me', schema: staffAccessSchema })
        .then((result) => {
          if (cancelled) return;
          if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
            (window as { __ffStaffAccessProbe?: string }).__ffStaffAccessProbe = 'ready';
          }
          setLoaded({
            token: activeToken,
            value: {
              userId: result.data.userId,
              permissions: new Set(result.data.permissions),
              branchIds: result.data.branchIds,
              isSuperAdmin: result.data.isSuperAdmin,
              loading: false,
              error: null,
            },
          });
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setLoaded({ token: activeToken, value: { ...emptyAccess, loading: false, error } });
        });
    };

    const initial = resolveStaffAccessTokenForClient();
    if (initial) {
      beginLoad(initial);
    } else {
      let attempts = 0;
      timer = setInterval(() => {
        attempts += 1;
        const next = resolveStaffAccessTokenForClient();
        if (next) {
          clearInterval(timer);
          beginLoad(next);
        } else if (attempts > 200) {
          clearInterval(timer);
          setBoot('anonymous');
        }
      }, 50);
    }

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      setToken(null);
      setLoaded(null);
      setBoot('pending');
    };
  }, [enabled]);

  const value = useMemo(() => {
    if (!enabled) return emptyAccess;
    if (token && loaded?.token === token) return loaded.value;
    if (boot === 'anonymous') return emptyAccess;
    return { ...emptyAccess, loading: true };
  }, [boot, enabled, loaded, token]);
  return <StaffAccessContext.Provider value={value}>{children}</StaffAccessContext.Provider>;
}

export function useStaffAccess(): StaffAccessSnapshot {
  return useContext(StaffAccessContext);
}

export function hasStaffPermission(access: StaffAccessSnapshot, permission: string): boolean {
  return access.isSuperAdmin || access.permissions.has(permission);
}
