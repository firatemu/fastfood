'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { type LoadState } from '../../components/async-boundary';
import { useBranchContext } from '../../components/ops/branch-context';
import { ConfirmDialog } from '../../components/ops/confirm-dialog';
import { OpsBoundary } from '../../components/ops/ops-boundary';
import { OpsIcon } from '../../components/ops/ops-icon';
import { useOpsSync } from '../../components/ops/ops-sync';
import { useOpsToast } from '../../components/ops/ops-toast';
import { useStaffAccess } from '../../components/ops/staff-access-context';
import { PilotListPageHeader, PilotPage } from '../../components/pilot/list-page-chrome';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent } from '../../components/ui/dialog';
import { Field } from '../../components/ui/field';
import { Input } from '../../components/ui/input';
import { KpiCard } from '../../components/ui/kpi-card';
import { createAdminClient } from '../../lib/api';
import {
  createRequestFromDraft,
  filterCouriers,
  passwordPolicyState,
  rosterSummary,
  type Courier,
  type CourierDraft,
  type CourierFilter,
  type CourierMetrics,
} from '../../lib/courier-admin';
import {
  courierResponseSchema,
  couriersResponseSchema,
  deliveriesCreateSchema,
  reportCouriersSchema,
  unknownDataSchema,
} from '../../lib/schemas';
import { useDeferredLoad } from '../../lib/use-deferred-load';

import { CourierCreateDialog } from './courier-create-dialog';
import { CourierDetail } from './courier-detail';
import { CourierRoster } from './courier-roster';

const EMPTY_METRICS: Record<string, CourierMetrics> = {};
const EMPTY_ROSTER: Courier[] = [];

function couriersActionError(toast: ReturnType<typeof useOpsToast>): void {
  toast.error('İşlem tamamlanamadı. Bağlantıyı kontrol edip tekrar deneyin.');
}

function PasswordDialog(props: {
  courier: Courier;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (password: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const state = passwordPolicyState(password);
  const mismatch = confirmation.length > 0 && password !== confirmation;
  const ready = state.met && !mismatch && password === confirmation;

  return (
    <Dialog open onOpenChange={(open) => !open && !props.busy && props.onCancel()}>
      <DialogContent
        title="Şifre sıfırla"
        description={`${props.courier.displayName} · ${props.courier.username.includes('@') ? props.courier.username : `@${props.courier.username}`}`}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={props.onCancel} disabled={props.busy}>
              Vazgeç
            </Button>
            <Button
              type="button"
              disabled={props.busy || !ready}
              onClick={() => props.onSubmit(password)}
            >
              {props.busy ? 'Sıfırlanıyor' : 'Şifreyi kaydet'}
            </Button>
          </div>
        }
      >
        <Field
          id="courier-new-password"
          label="Yeni şifre"
          hint={
            state.met
              ? 'Uzunluk kuralı karşılandı.'
              : `En az 12 karakter · ${state.remaining} eksik`
          }
        >
          <Input
            id="courier-new-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
          />
        </Field>
        <Field
          id="courier-new-password-confirm"
          label="Yeni şifre tekrar"
          error={mismatch ? 'Şifreler aynı değil.' : undefined}
          className="mt-4"
        >
          <Input
            id="courier-new-password-confirm"
            type="password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="new-password"
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

export default function CouriersPage() {
  const branch = useBranchContext();
  const access = useStaffAccess();
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const toast = useOpsToast();

  const [state, setState] = useState<LoadState<Courier[]>>({ status: 'loading' });
  const [metrics, setMetrics] = useState<Record<string, CourierMetrics>>(EMPTY_METRICS);
  const [selectedId, setSelectedId] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CourierFilter>('all');
  const [branchScope, setBranchScope] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [passwordFor, setPasswordFor] = useState<Courier | null>(null);
  const [deliveryFor, setDeliveryFor] = useState<{ courier: Courier; orderId: string } | null>(
    null,
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const client = createAdminClient();
      const roster = await client.request({
        path: 'admin/couriers',
        schema: couriersResponseSchema,
      });
      let reportMetrics: Record<string, CourierMetrics> = {};
      try {
        const report = await client.request({
          path: 'admin/reports/couriers',
          schema: reportCouriersSchema,
        });
        reportMetrics = Object.fromEntries(
          report.data.map((row) => [
            row.courierId,
            { activeCount: row.activeCount ?? 0, deliveredCount: row.deliveredCount ?? 0 },
          ]),
        );
      } catch {
        // Reporting needs a separate permission; the roster works without it.
      }
      setMetrics(reportMetrics);
      setSelectedId((previous) => previous || roster.data[0]?.id || '');
      setState(roster.data.length ? { status: 'ready', data: roster.data } : { status: 'empty' });
      markSynced();
    } catch {
      setState({ status: 'error', error: new Error('load_failed') });
      markStale();
    }
  }, [markStale, markSynced]);

  useEffect(() => {
    registerRefresh(() => load());
    return () => registerRefresh(null);
  }, [load, registerRefresh]);

  useDeferredLoad(() => void load(), [load]);

  const rows = useMemo(() => (state.status === 'ready' ? state.data : EMPTY_ROSTER), [state]);
  const summary = useMemo(() => rosterSummary(rows, metrics), [rows, metrics]);
  const visible = useMemo(
    () => filterCouriers(rows, { query, filter, branchId: branchScope }),
    [branchScope, filter, query, rows],
  );
  const selected = useMemo(() => {
    const stillVisible = visible.find((courier) => courier.id === selectedId);
    return stillVisible ?? visible[0] ?? rows[0];
  }, [rows, selectedId, visible]);

  const lockedBranchId = access.isSuperAdmin ? null : (access.branchIds[0] ?? null);
  const branchOptions = useMemo(
    () => branch.branches.map((option) => ({ id: option.id, name: option.name })),
    [branch.branches],
  );

  async function run(action: string, task: () => Promise<string>): Promise<void> {
    setBusyAction(action);
    try {
      toast.success(await task());
      await load();
    } catch {
      couriersActionError(toast);
    } finally {
      setBusyAction(null);
    }
  }

  function createCourier(draft: CourierDraft): void {
    void run('create', async () => {
      await createAdminClient().request({
        method: 'POST',
        path: 'admin/couriers',
        body: createRequestFromDraft(draft),
        schema: courierResponseSchema,
      });
      setCreateOpen(false);
      return `${draft.displayName.trim()} kurye olarak eklendi.`;
    });
  }

  function toggleActive(courier: Courier): void {
    void run('active', async () => {
      const next = await createAdminClient().request({
        method: 'PATCH',
        path: `admin/couriers/${courier.id}`,
        body: { isActive: !courier.isActive },
        schema: courierResponseSchema,
      });
      return `${next.data.displayName} ${next.data.isActive ? 'uygun' : 'beklemeye'} alındı.`;
    });
  }

  function saveBranches(courier: Courier, branchIds: string[]): void {
    void run('branches', async () => {
      const next = await createAdminClient().request({
        method: 'PUT',
        path: `admin/couriers/${courier.id}/branches`,
        body: { branchIds },
        schema: courierResponseSchema,
      });
      return `${next.data.displayName} için ${next.data.branches.length} şube atandı.`;
    });
  }

  function resetPassword(password: string): void {
    const courier = passwordFor;
    if (!courier) return;
    void run('password', async () => {
      await createAdminClient().request({
        method: 'POST',
        path: `admin/couriers/${courier.id}/password`,
        body: { password },
        schema: courierResponseSchema,
      });
      setPasswordFor(null);
      return `${courier.displayName} için yeni şifre tanımlandı.`;
    });
  }

  function assignDelivery(): void {
    const target = deliveryFor;
    if (!target) return;
    void run('delivery', async () => {
      const client = createAdminClient();
      const created = await client.request({
        method: 'POST',
        path: 'admin/deliveries',
        body: { orderId: target.orderId, branchId: branch.branchId },
        schema: deliveriesCreateSchema,
      });
      await client.request({
        method: 'POST',
        path: `admin/deliveries/${created.data.id}/assign`,
        body: { courierId: target.courier.id },
        schema: unknownDataSchema,
      });
      setDeliveryFor(null);
      return `${target.courier.displayName} için teslimat görevi oluşturuldu.`;
    });
  }

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Kurye filosu"
        description="Her kurye bir hesaptır: giriş bilgileri, şube ataması ve anlık yükü tek ekrandan yönetin."
        meta={
          <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-foreground-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden /> Canlı filo görünümü
          </span>
        }
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <OpsIcon name="two_wheeler" /> Yeni kurye
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Kurye özet metrikleri">
        <KpiCard label="Toplam kurye" value={String(summary.total)} detail="kayıtlı hesap" />
        <KpiCard label="Uygun" value={String(summary.ready)} detail="girişe hazır" />
        <KpiCard label="Beklemede" value={String(summary.paused)} detail="duraklatılmış" />
        <KpiCard label="Şubesiz" value={String(summary.unassigned)} detail="atanması gerekiyor" />
        <KpiCard
          label="Aktif görev"
          value={String(summary.activeDeliveries)}
          detail={`${summary.capacity} toplam kapasite`}
        />
      </div>

      <OpsBoundary
        state={state}
        emptyTitle="Filoda kayıt yok"
        emptyDescription="İlk kuryeyi ekleyerek teslimat operasyonunu başlatın."
        onRetry={() => void load()}
      >
        {() => (
          <div className="grid items-start gap-4 lg:grid-cols-[1.55fr_0.95fr]">
            <CourierRoster
              couriers={visible}
              metrics={metrics}
              selectedId={selected?.id ?? ''}
              query={query}
              filter={filter}
              branchOptions={branchOptions}
              branchScope={branchScope}
              canPickBranch={access.isSuperAdmin}
              onQueryChange={setQuery}
              onFilterChange={setFilter}
              onBranchScopeChange={setBranchScope}
              onSelect={setSelectedId}
              onRefresh={() => void load()}
              refreshing={state.status === 'loading'}
            />
            {selected ? (
              <CourierDetail
                key={selected.id}
                courier={selected}
                metrics={metrics[selected.id]}
                branchOptions={branchOptions}
                canEditBranches={access.isSuperAdmin}
                busyAction={busyAction}
                deliveryBranchName={branch.selected?.name ?? 'Seçili şube'}
                onToggleActive={toggleActive}
                onSaveBranches={saveBranches}
                onResetPassword={setPasswordFor}
                onRequestDelivery={(courier, orderId) => setDeliveryFor({ courier, orderId })}
              />
            ) : null}
          </div>
        )}
      </OpsBoundary>

      {createOpen ? (
        <CourierCreateDialog
          branches={branchOptions}
          lockedBranchId={lockedBranchId}
          busy={busyAction === 'create'}
          onClose={() => setCreateOpen(false)}
          onSubmit={createCourier}
        />
      ) : null}

      {passwordFor ? (
        <PasswordDialog
          courier={passwordFor}
          busy={busyAction === 'password'}
          onCancel={() => setPasswordFor(null)}
          onSubmit={resetPassword}
        />
      ) : null}

      <ConfirmDialog
        open={deliveryFor !== null}
        title="Teslimat görevi oluştur"
        body={
          deliveryFor
            ? `${deliveryFor.orderId} siparişi ${deliveryFor.courier.displayName} için teslimat kuyruğuna alınacak.`
            : ''
        }
        confirmLabel="Görevi oluştur"
        busy={busyAction === 'delivery'}
        onCancel={() => setDeliveryFor(null)}
        onConfirm={assignDelivery}
      />
    </PilotPage>
  );
}