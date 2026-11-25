'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { z } from 'zod';

import { errorMessage } from '../../../components/async-boundary';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { createAdminClient } from '../../../lib/api';
import { cn } from '../../../lib/cn';

const emailConfirmationSchema = z.object({ data: z.object({ userId: z.string() }) }).passthrough();

function friendlyInviteError(error: unknown): string {
  const raw = errorMessage(error);
  if (raw.includes('expired') || raw.includes('EXPIRED')) {
    return 'Doğrulama bağlantısının süresi dolmuş. Yöneticinizden yeni davet isteyin.';
  }
  if (raw.includes('invalid') || raw.includes('INVALID')) {
    return 'Doğrulama bağlantısı geçersiz. Bağlantıyı kopyalarken eksik kalmış olabilir.';
  }
  return 'E-posta doğrulanamadı. Bağlantıyı yeniden deneyin veya yöneticinize başvurun.';
}

function ConfirmEmail() {
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const [state, setState] = useState<{
    kind: 'idle' | 'busy' | 'success' | 'error';
    message: string;
  }>({
    kind: 'idle',
    message: 'Yeni giriş adresinizi onaylayın.',
  });
  const visibleState = token
    ? state
    : { kind: 'error' as const, message: 'Doğrulama bağlantısında anahtar bulunamadı.' };

  async function confirm() {
    if (!token || state.kind === 'busy' || state.kind === 'success') return;
    setState({ kind: 'busy', message: 'E-posta adresiniz doğrulanıyor…' });
    try {
      await createAdminClient().request({
        method: 'POST',
        path: 'auth/staff/email/confirm',
        body: { token },
        schema: emailConfirmationSchema,
      });
      setState({ kind: 'success', message: 'Yeni e-posta adresi doğrulandı.' });
    } catch (error) {
      setState({ kind: 'error', message: friendlyInviteError(error) });
    }
  }

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <Card className="w-full max-w-md space-y-4 p-6">
        <span className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
          FASTFOOD · E-posta güvenliği
        </span>
        <h1 className="text-xl font-semibold text-foreground">Adres doğrulama</h1>
        <p
          className={cn(
            'text-sm text-foreground-muted',
            visibleState.kind === 'error' && 'text-danger',
          )}
          role={visibleState.kind === 'error' ? 'alert' : 'status'}
        >
          {visibleState.message}
        </p>
        {token && visibleState.kind !== 'success' ? (
          <Button type="button" onClick={() => void confirm()} disabled={visibleState.kind === 'busy'}>
            {visibleState.kind === 'busy' ? 'Doğrulanıyor…' : 'Yeni e-postayı doğrula'}
          </Button>
        ) : null}
        {visibleState.kind === 'success' ? (
          <Button type="button" onClick={() => router.replace('/users')}>
            Kullanıcı yönetimine dön
          </Button>
        ) : null}
        <Link className="text-sm text-foreground-muted underline-offset-2 hover:underline" href="/login">
          Giriş ekranına dön
        </Link>
      </Card>
    </main>
  );
}

export default function ConfirmEmailPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center p-6">
          <Card className="w-full max-w-md p-6 text-sm text-foreground-muted">Doğrulama açılıyor…</Card>
        </main>
      }
    >
      <ConfirmEmail />
    </Suspense>
  );
}