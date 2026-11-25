'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { z } from 'zod';

import { errorMessage } from '../../components/async-boundary';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Dialog, DialogContent } from '../../components/ui/dialog';
import { ErrorState } from '../../components/ui/error-state';
import { StatusBadge } from '../../components/ui/status-badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { createAdminClient } from '../../lib/api';
import { cn } from '../../lib/cn';
import { accountStatusLabel } from '../../lib/finance-ops';
import {
  adminClubSnapshotSchema,
  adminCustomerSchema,
  type adminCustomersSchema,
} from '../../lib/schemas';
import { accountStatusTone } from '../../lib/status-tone-bridge';

type Customer = z.infer<typeof adminCustomersSchema>['data'][number];
type CustomerDetail = z.infer<typeof adminCustomerSchema>['data'];
type Club = z.infer<typeof adminClubSnapshotSchema>['data'];
type DetailTab = 'profile' | 'club';

function customerName(customer: Pick<Customer, 'displayName'>): string {
  return customer.displayName?.trim() || 'İsimsiz müşteri';
}

function initials(customer: Pick<Customer, 'displayName'>): string {
  const words = customer.displayName?.trim().split(/\s+/).filter(Boolean) ?? [];
  return words.length
    ? words
        .slice(0, 2)
        .map((word: string) => word[0]?.toLocaleUpperCase('tr-TR'))
        .join('')
    : 'M';
}

function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date);
}

function pointsLabel(value: string | undefined): string {
  if (!value) return '—';
  try {
    return BigInt(value).toLocaleString('tr-TR');
  } catch {
    return value;
  }
}

export function CustomerDetailDialog({
  customer,
  onClose,
  onRestoreFocus,
}: {
  customer: Customer | null;
  onClose: () => void;
  onRestoreFocus: () => void;
}) {
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [club, setClub] = useState<Club | null>(null);
  const [clubError, setClubError] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>('profile');
  const detailRequest = useRef(0);

  const loadDetail = useCallback(async (selected: Customer) => {
    const request = ++detailRequest.current;
    setDetail(null);
    setClub(null);
    setDetailError(null);
    setClubError(null);
    setTab('profile');
    const client = createAdminClient();
    const [profile, snapshot] = await Promise.allSettled([
      client.request({ path: `admin/customers/${selected.userId}`, schema: adminCustomerSchema }),
      client.request({
        path: `admin/customers/${selected.userId}/club`,
        schema: adminClubSnapshotSchema,
      }),
    ]);
    if (request !== detailRequest.current) return;
    if (profile.status === 'fulfilled') setDetail(profile.value.data);
    else setDetailError(errorMessage(profile.reason));
    if (snapshot.status === 'fulfilled') setClub(snapshot.value.data);
    else setClubError(errorMessage(snapshot.reason));
  }, []);

  useEffect(() => {
    if (!customer) return;
    const timer = window.setTimeout(() => {
      void loadDetail(customer);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [customer, loadDetail]);

  const retryClub = useCallback(async () => {
    if (!customer) return;
    const request = detailRequest.current;
    setClubError(null);
    try {
      const result = await createAdminClient().request({
        path: `admin/customers/${customer.userId}/club`,
        schema: adminClubSnapshotSchema,
      });
      if (request === detailRequest.current) setClub(result.data);
    } catch (error) {
      if (request === detailRequest.current) setClubError(errorMessage(error));
    }
  }, [customer]);

  const open = Boolean(customer);
  const progress = Math.max(0, Math.min(100, (club?.progressBps ?? 0) / 100));

  return (
    <Dialog
      open={open}
      onOpenChange={(next: boolean) => {
        if (!next) {
          detailRequest.current += 1;
          onClose();
          onRestoreFocus();
        }
      }}
    >
      {customer ? (
        <DialogContent
          size="wide"
          title={customerName(customer)}
          description={`Hesap ve Club bilgilerini görüntüleyin · ${customer.userId.slice(0, 8)}`}
          className="p-0"
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-foreground-subtle">{customer.userId.slice(0, 8)}</span>
              <Button type="button" variant="secondary" onClick={() => { detailRequest.current += 1; onClose(); onRestoreFocus(); }}>
                Kapat
              </Button>
            </div>
          }
        >
          <PromptMark initials={initials(customer)} />
          <Tabs value={tab} onValueChange={(value: string) => setTab(value as DetailTab)}>
            <TabsList className="mb-4">
              <TabsTrigger value="profile">Profil</TabsTrigger>
              <TabsTrigger value="club">Burger Home Club</TabsTrigger>
            </TabsList>
            <TabsContent value="profile" className="space-y-4">
              <SectionHeading
                eyebrow="HESAP KAYDI"
                title="Kimlik ve iletişim"
                description="Müşterinin kayıtlı profil ve doğrulama durumu."
              />
              {detailError ? (
                <ErrorState title="Profil alınamadı" message={detailError} onRetry={() => void loadDetail(customer)} />
              ) : detail ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoTile label="Hesap durumu" value={<StatusBadge tone={accountStatusTone(detail.status)}>{accountStatusLabel(detail.status)}</StatusBadge>} />
                    <InfoTile label="Kayıt tarihi · İstanbul saati" value={formatDate(detail.createdAt, true)} />
                    <InfoTile label="Telefon" value={detail.phone || 'Kayıtlı değil'} hint={verificationHint(detail.phone, detail.phoneVerified)} positive={detail.phoneVerified === true} />
                    <InfoTile label="E-posta" value={detail.email || 'Kayıtlı değil'} hint={verificationHint(detail.email, detail.emailVerified)} positive={detail.emailVerified === true} />
                    <InfoTile label="Görünen ad" value={customerName(detail)} />
                    <InfoTile label="Harcanabilir puan" value={pointsLabel(detail.pointsBalance)} hint="Club bakiyesinden alınır" />
                    <InfoTile className="sm:col-span-2" label="Müşteri kimliği" value={<span className="font-mono text-sm">{detail.userId}</span>} />
                  </div>
                  <p className="text-xs text-foreground-subtle">
                    Bu görünüm müşteri kaydını değiştirmez. Puan hareketleri Club sekmesinde gösterilir.
                  </p>
                </>
              ) : (
                <LoadingBlock title="Profil yükleniyor" description="Müşteri kaydı getiriliyor." />
              )}
            </TabsContent>
            <TabsContent value="club" className="space-y-4">
              <SectionHeading
                eyebrow="BURGER HOME CLUB"
                title="Puan ve kademe"
                description="Harcanabilir bakiye, kademe ilerlemesi ve son 20 puan hareketi."
              />
              {clubError ? (
                <ErrorState title="Club bilgileri alınamadı" message={clubError} onRetry={() => void retryClub()} />
              ) : club ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <InfoTile label="Harcanabilir puan" value={pointsLabel(club.points)} />
                    <InfoTile label="Ömür boyu kazanım" value={pointsLabel(club.lifetimeEarnedPoints)} />
                    <InfoTile label="Geçerli kademe" value={club.currentTier.displayName} />
                  </div>
                  <Card className="space-y-2 bg-surface">
                    <div className="flex items-center justify-between text-sm">
                      <strong>{club.currentTier.displayName}</strong>
                      <span className="text-foreground-muted">
                        {club.nextTier ? `Sonraki: ${club.nextTier.displayName}` : 'En üst kademe'}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                    </div>
                    <small className="text-xs text-foreground-muted">
                      {club.nextTier && club.pointsToNextTier
                        ? `Sonraki kademeye ${pointsLabel(club.pointsToNextTier)} puan`
                        : 'Kademe ilerlemesi tamamlandı'}
                    </small>
                  </Card>
                  <ActivityHeading title="Puan hareketleri" hint={`Son ${club.activity?.length ?? 0} kayıt`} />
                  {club.activity?.length ? (
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {club.activity.map((entry: NonNullable<Club['activity']>[number]) => (
                        <li key={entry.id} className="grid gap-2 px-3 py-2 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-center">
                          <div>
                            <strong>{entry.entryType || 'Puan hareketi'}</strong>
                            <p className="text-xs text-foreground-muted">{entry.reason || 'Açıklama yok'}</p>
                          </div>
                          <time className="text-xs text-foreground-muted" dateTime={entry.createdAt}>
                            {formatDate(entry.createdAt)}
                          </time>
                          <span
                            className={cn(
                              'font-mono text-sm tabular-nums',
                              entry.pointsDelta?.startsWith('-') ? 'text-danger' : 'text-success',
                            )}
                          >
                            {entry.pointsDelta?.startsWith('-') ? '' : '+'}
                            {pointsLabel(entry.pointsDelta)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <LoadingBlock title="Henüz puan hareketi yok" description="Yeni hareketler burada görünecek." />
                  )}
                </>
              ) : (
                <LoadingBlock title="Club bilgileri yükleniyor" description="Puan kaydı getiriliyor." />
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function verificationHint(value: string | null | undefined, verified: boolean | undefined): string {
  if (!value) return '—';
  return verified ? 'Doğrulandı' : 'Doğrulanmadı';
}

function PromptMark({ initials: mark }: { initials: string }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className="flex size-10 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
        {mark}
      </span>
      <p className="text-xs uppercase tracking-wide text-foreground-subtle">Müşteri profili</p>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <SectionMeta>
      <span className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">{eyebrow}</span>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="text-sm text-foreground-muted">{description}</p>
    </SectionMeta>
  );
}

function ActivityHeading({ title, hint }: { title: string; hint: string }) {
  return (
    <SectionMeta>
      <h4 className="text-sm font-semibold">{title}</h4>
      <span className="text-xs text-foreground-muted">{hint}</span>
    </SectionMeta>
  );
}

function SectionMeta({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1">{children}</div>;
}

function InfoTile({
  label,
  value,
  hint,
  positive,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  positive?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn('space-y-1 p-3', className)}>
      <span className="text-xs text-foreground-muted">{label}</span>
      <InfoValue>{value}</InfoValue>
      {hint ? (
        <small className={cn('text-xs', positive ? 'text-success' : 'text-foreground-subtle')}>{hint}</small>
      ) : null}
    </Card>
  );
}

function InfoValue({ children }: { children: React.ReactNode }) {
  return <strong className="text-sm text-foreground">{children}</strong>;
}

function LoadingBlock({ title, description }: { title: string; description: string }) {
  return (
    <Card className="space-y-1 p-4 text-center">
      <strong className="text-sm">{title}</strong>
      <p className="text-sm text-foreground-muted">{description}</p>
    </Card>
  );
}