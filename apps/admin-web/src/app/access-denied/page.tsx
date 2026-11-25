'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { cn } from '../../lib/cn';

function subscribeToLocation(onStoreChange: () => void): () => void {
  window.addEventListener('popstate', onStoreChange);
  return () => window.removeEventListener('popstate', onStoreChange);
}

function getPermissionCode(): string | null {
  const value = new URLSearchParams(window.location.search).get('code');
  return value && value.trim() !== '' ? value : null;
}

function getServerPermissionCode(): string | null {
  return null;
}

export default function AccessDeniedPage() {
  const code = useSyncExternalStore(
    subscribeToLocation,
    getPermissionCode,
    getServerPermissionCode,
  );

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <Card className={cn('w-full max-w-md space-y-4 p-6')} aria-labelledby="access-denied-title">
        <span className="text-xs font-medium uppercase tracking-wide text-danger">Yetki gerekli</span>
        <h1 id="access-denied-title" className="text-2xl font-semibold text-foreground">
          Bu sayfaya erişim izniniz yok
        </h1>
        <p className="text-sm text-foreground-muted">
          Bu sayfayı görüntülemek için gereken yetkiye sahip değilsiniz. Farklı bir hesapla giriş
          yapabilir veya yetkiyi yöneticinizden talep edebilirsiniz.
        </p>

        {code ? (
          <div className="space-y-1 rounded-lg border border-border bg-surface-sunken px-4 py-3">
            <span className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
              Gerekli izin
            </span>
            <code className="block break-all text-sm font-medium text-foreground">{code}</code>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2 pt-2">
          <Button asChild>
            <Link href="/">Genel bakışa dön</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/login">Giriş sayfası</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}