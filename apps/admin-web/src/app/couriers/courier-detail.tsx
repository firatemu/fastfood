'use client';

import { useState } from 'react';

import { OpsIcon } from '../../components/ops/ops-icon';
import { ActionButton } from '../../components/ops/ops-ui';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Field } from '../../components/ui/field';
import { Input } from '../../components/ui/input';
import { cn } from '../../lib/cn';
import {
  courierInitials,
  courierLoad,
  toggleDraftBranch,
  type Courier,
  type CourierMetrics,
} from '../../lib/courier-admin';

import type { CourierBranchOption } from './courier-create-dialog';

export interface CourierDetailProps {
  courier: Courier;
  metrics: CourierMetrics | undefined;
  branchOptions: readonly CourierBranchOption[];
  canEditBranches: boolean;
  busyAction: string | null;
  deliveryBranchName: string;
  onToggleActive: (courier: Courier) => void;
  onSaveBranches: (courier: Courier, branchIds: string[]) => void;
  onResetPassword: (courier: Courier) => void;
  onRequestDelivery: (courier: Courier, orderId: string) => void;
}

function SectionTitle(props: { kicker: string; title: string; icon: string }) {
  return (
    <header className="flex items-start justify-between gap-2">
      <div>
        <p className="text-xs font-bold tracking-widest text-foreground-subtle uppercase">
          {props.kicker}
        </p>
        <h3 className="text-base font-semibold text-foreground">{props.title}</h3>
      </div>
      <OpsIcon name={props.icon} />
    </header>
  );
}

export function CourierDetail({
  courier,
  metrics,
  branchOptions,
  canEditBranches,
  busyAction,
  deliveryBranchName,
  onToggleActive,
  onSaveBranches,
  onResetPassword,
  onRequestDelivery,
}: CourierDetailProps) {
  const [orderId, setOrderId] = useState('');
  const [branchDraft, setBranchDraft] = useState<string[] | null>(null);
  const load = courierLoad(courier, metrics);
  const selectedBranchIds = branchDraft ?? courier.branches.map((branch) => branch.branchId);
  const branchDirty =
    branchDraft !== null &&
    branchDraft.slice().sort().join('|') !==
      courier.branches
        .map((b) => b.branchId)
        .sort()
        .join('|');
  const isBusy = (action: string) => busyAction === action;

  return (
    <Card
      className="flex min-w-0 flex-col gap-0 p-0"
      aria-label="Seçili kurye ayrıntısı"
      data-ff-courier-detail
    >
      <header className="flex flex-wrap items-start gap-4 border-b border-border px-4 py-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-sunken text-lg font-semibold">
          {courierInitials(courier.displayName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-widest text-foreground-subtle uppercase">
            Seçili kurye
          </p>
          <h2 className="text-xl font-semibold text-foreground" data-ff-courier-name>
            {courier.displayName}
          </h2>
          <p className="mt-1 flex items-center gap-1 text-sm text-foreground-muted">
            <OpsIcon name="badge" />{' '}
            {courier.username.includes('@') ? courier.username : `@${courier.username}`}
          </p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
            courier.isActive ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning',
          )}
        >
          <i className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
          {courier.isActive ? 'Uygun' : 'Beklemede'}
        </span>
      </header>

      <div className="flex flex-col gap-4 p-4">
        <section className="space-y-3 rounded-lg border border-border bg-surface-sunken/40 p-4">
          <SectionTitle kicker="Hesap" title="Giriş bilgileri" icon="key" />
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-foreground-muted">Kullanıcı adı</dt>
              <dd className="font-mono font-medium text-foreground">
                {courier.username.includes('@') ? courier.username : `@${courier.username}`}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-foreground-muted">Şifre</dt>
              <dd className="tracking-widest text-foreground-muted">••••••••••</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-foreground-muted">Telefon</dt>
              <dd>{courier.phone || 'Kayıtlı değil'}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <ActionButton disabled={isBusy('password')} onClick={() => onResetPassword(courier)}>
              {isBusy('password') ? 'Sıfırlanıyor' : 'Şifre sıfırla'}
            </ActionButton>
            <ActionButton
              variant={courier.isActive ? 'ghost' : 'primary'}
              disabled={isBusy('active')}
              onClick={() => onToggleActive(courier)}
            >
              {isBusy('active') ? 'Güncelleniyor' : courier.isActive ? 'Beklemeye al' : 'Uygun yap'}
            </ActionButton>
          </div>
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-surface-sunken/40 p-4">
          <SectionTitle kicker="Şube ataması" title="Görev yerleri" icon="storefront" />
          {courier.branches.length === 0 && branchDraft === null ? (
            <p className="flex items-center gap-2 text-sm text-warning">
              <OpsIcon name="warning" /> Bu kurye henüz hiçbir şubeye atanmadı.
            </p>
          ) : null}
          <ul className="space-y-1 text-sm">
            {courier.branches.map((branch) => (
              <li key={branch.branchId} className="flex items-center gap-2 text-foreground-muted">
                <OpsIcon name="storefront" />
                <span>{branch.branchName}</span>
                {branch.isPrimary ? <em className="text-foreground-subtle">ana şube</em> : null}
              </li>
            ))}
          </ul>
          {canEditBranches ? (
            <div className="space-y-2 border-t border-border pt-3">
              <span className="text-xs font-medium text-foreground-muted">Şubeleri düzenle</span>
              <div className="flex flex-col gap-1" role="group" aria-label="Şube ataması">
                {branchOptions.map((branch) => {
                  const checked = selectedBranchIds.includes(branch.id);
                  return (
                    <label
                      key={branch.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm',
                        checked
                          ? 'border-primary bg-primary/5 text-foreground'
                          : 'border-border text-foreground-muted',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="accent-primary"
                        checked={checked}
                        disabled={isBusy('branches')}
                        onChange={() =>
                          setBranchDraft(toggleDraftBranch(selectedBranchIds, branch.id))
                        }
                      />
                      <span className="flex-1">{branch.name}</span>
                      {checked ? <OpsIcon name="check" /> : null}
                    </label>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                <ActionButton
                  variant="primary"
                  disabled={!branchDirty || isBusy('branches')}
                  onClick={() => onSaveBranches(courier, selectedBranchIds)}
                >
                  {isBusy('branches') ? 'Kaydediliyor' : 'Atamayı kaydet'}
                </ActionButton>
                {branchDirty ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setBranchDraft(null)}
                    disabled={isBusy('branches')}
                  >
                    Vazgeç
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-surface-sunken/40 p-4">
          <SectionTitle kicker="Operasyon" title="Yük durumu" icon="speed" />
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-foreground-muted">Aktif görev</dt>
              <dd className="font-mono text-lg font-semibold">{load.active}</dd>
            </div>
            <div>
              <dt className="text-foreground-muted">Kapasite</dt>
              <dd className="font-mono text-lg font-semibold">{load.capacity}</dd>
            </div>
            <div>
              <dt className="text-foreground-muted">Tamamlanan</dt>
              <dd className="font-mono text-lg font-semibold">{metrics?.deliveredCount ?? 0}</dd>
            </div>
          </dl>
          <span className="block h-2 w-full rounded-full bg-surface-sunken">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${load.percent}%` }}
            />
          </span>
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-surface-sunken/40 p-4">
          <SectionTitle kicker="Hızlı atama" title="Yeni teslimat görevi" icon="assignment_ind" />
          <Field id="courier-order-id" label="Sipariş numarası veya ID">
            <Input
              id="courier-order-id"
              className="font-mono"
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
              placeholder="Örn. SP00030 veya UUID"
            />
          </Field>
          <p className="flex flex-wrap items-center gap-3 text-xs text-foreground-muted">
            <span className="inline-flex items-center gap-1">
              <OpsIcon name="storefront" /> {deliveryBranchName}
            </span>
            <span className="inline-flex items-center gap-1">
              <OpsIcon name="speed" /> {load.label} görev
            </span>
          </p>
          <ActionButton
            variant="primary"
            disabled={isBusy('delivery') || !courier.isActive || orderId.trim().length === 0}
            onClick={() => onRequestDelivery(courier, orderId.trim())}
          >
            {isBusy('delivery') ? 'Atanıyor' : 'Teslimatı ata'}
          </ActionButton>
        </section>
      </div>
    </Card>
  );
}