'use client';

import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { isCorporateShellPath } from '../lib/admin-routes';
import { getStaffAccessToken, restoreStaffSession } from '../lib/api';

import { BranchProvider } from './ops/branch-context';
import { CorporateShell } from './ops/corporate-shell';
import { OpsSyncProvider } from './ops/ops-sync';
import { OpsToastProvider } from './ops/ops-toast';
import { StaffAccessProvider } from './ops/staff-access-context';

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === '/login' || pathname.startsWith('/invite/');

  useEffect(() => {
    try {
      const mode = window.localStorage.getItem('fastfood-admin-color-mode');
      if (mode === 'light' || mode === 'dark') {
        document.documentElement.dataset.colorMode = mode;
        document.documentElement.style.colorScheme = mode;
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (isLogin) return;
    if (getStaffAccessToken()) return;
    if (typeof window !== 'undefined' && window.localStorage.getItem('ff_staff_access_token')) return;
    void restoreStaffSession();
  }, [isLogin]);

  if (isLogin) {
    return (
      <OpsToastProvider>
        <div className="ff-admin-login" data-admin-theme="fastfood-navy">
          {children}
        </div>
      </OpsToastProvider>
    );
  }

  if (pathname === '/access-denied') {
    return (
      <OpsToastProvider>
        <div className="ff-admin-standalone" data-admin-theme="fastfood-navy">
          {children}
        </div>
      </OpsToastProvider>
    );
  }

  if (!isCorporateShellPath(pathname)) {
    return <OpsToastProvider>{children}</OpsToastProvider>;
  }

  return (
    <OpsToastProvider>
      <StaffAccessProvider enabled={!isLogin}>
        <BranchProvider>
          <OpsSyncProvider>
            <CorporateShell>{children}</CorporateShell>
          </OpsSyncProvider>
        </BranchProvider>
      </StaffAccessProvider>
    </OpsToastProvider>
  );
}