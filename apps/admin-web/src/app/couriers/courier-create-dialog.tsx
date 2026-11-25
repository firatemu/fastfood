'use client';

import { useState } from 'react';

import { OpsIcon } from '../../components/ops/ops-icon';
import { useOpsToast } from '../../components/ops/ops-toast';
import { Button } from '../../components/ui/button';
import { Drawer } from '../../components/ui/drawer';
import { Field } from '../../components/ui/field';
import { Input } from '../../components/ui/input';
import { cn } from '../../lib/cn';
import {
  EMPTY_COURIER_DRAFT,
  MAX_COURIER_CAPACITY,
  passwordPolicyState,
  toggleDraftBranch,
  usernameHint,
  validateCourierDraft,
  type CourierDraft,
} from '../../lib/courier-admin';

export interface CourierBranchOption {
  id: string;
  name: string;
}

export interface CourierCreateDialogProps {
  branches: readonly CourierBranchOption[];
  lockedBranchId: string | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (draft: CourierDraft) => void;
}

export function CourierCreateDialog({
  branches,
  lockedBranchId,
  busy,
  onClose,
  onSubmit,
}: CourierCreateDialogProps) {
  const [draft, setDraft] = useState<CourierDraft>(EMPTY_COURIER_DRAFT);
  const toast = useOpsToast();

  const lockedBranch = lockedBranchId
    ? branches.find((branch) => branch.id === lockedBranchId)
    : undefined;
  const selectableBranches = lockedBranchId
    ? branches.filter((branch) => branch.id === lockedBranchId)
    : branches;
  const effectiveBranchIds = lockedBranchId ? [lockedBranchId] : draft.branchIds;
  const passwordState = passwordPolicyState(draft.password);
  const loginHint = usernameHint(draft.username);
  const passwordsDiffer =
    draft.passwordConfirmation.length > 0 && draft.password !== draft.passwordConfirmation;

  function update<K extends keyof CourierDraft>(key: K, value: CourierDraft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function submit(): void {
    const complete = lockedBranchId ? { ...draft, branchIds: [lockedBranchId] } : draft;
    const message = validateCourierDraft(complete);
    if (message) {
      toast.error(message);
      return;
    }
    onSubmit(complete);
  }

  return (
    <Drawer
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title="Yeni kurye hesabı"
      description="Profil, giriş bilgileri ve şube ataması tek işlemde kaydedilir."
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Vazgeç
          </Button>
          <Button type="button" disabled={busy} onClick={submit}>
            {busy ? 'Kaydediliyor' : 'Kuryeyi oluştur'}
          </Button>
        </div>
      }
    >
        <fieldset className="space-y-4" disabled={busy}>
          <legend className="text-sm font-semibold text-foreground">Kurye bilgileri</legend>
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="courier-display-name" label="Ad soyad">
              <Input
                id="courier-display-name"
                value={draft.displayName}
                onChange={(event) => update('displayName', event.target.value)}
                placeholder="Örn. Deniz Yılmaz"
                autoComplete="off"
              />
            </Field>
            <Field id="courier-phone" label="Telefon">
              <Input
                id="courier-phone"
                value={draft.phone}
                onChange={(event) => update('phone', event.target.value)}
                placeholder="05xx xxx xx xx"
                inputMode="tel"
                autoComplete="off"
              />
            </Field>
            <Field
              id="courier-capacity"
              label="Azami aktif görev"
              hint={`1–${MAX_COURIER_CAPACITY} teslimat`}
            >
              <Input
                id="courier-capacity"
                value={draft.maxActiveDeliveries}
                onChange={(event) => update('maxActiveDeliveries', event.target.value)}
                inputMode="numeric"
              />
            </Field>
          </div>
        </fieldset>

        <fieldset className="mt-6 space-y-4" disabled={busy}>
          <legend className="text-sm font-semibold text-foreground">Giriş bilgileri</legend>
          <p className="text-sm text-foreground-muted">
            Kurye bu kullanıcı adı ve şifreyle kurye uygulamasına giriş yapar.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="courier-username" label="Kullanıcı adı" hint={loginHint || undefined}>
              <Input
                id="courier-username"
                className="font-mono"
                value={draft.username}
                onChange={(event) => update('username', event.target.value)}
                placeholder="deniz.y"
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            <Field
              id="courier-password"
              label="Şifre"
              hint={
                passwordState.met
                  ? 'Uzunluk kuralı karşılandı.'
                  : `En az 12 karakter · ${passwordState.remaining} karakter eksik`
              }
            >
              <Input
                id="courier-password"
                type="password"
                value={draft.password}
                onChange={(event) => update('password', event.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Field
              id="courier-password-confirm"
              label="Şifre tekrar"
              error={passwordsDiffer ? 'Şifreler aynı değil.' : undefined}
            >
              <Input
                id="courier-password-confirm"
                type="password"
                value={draft.passwordConfirmation}
                onChange={(event) => update('passwordConfirmation', event.target.value)}
                autoComplete="new-password"
              />
            </Field>
          </div>
        </fieldset>

        <fieldset className="mt-6 space-y-3" disabled={busy}>
          <legend className="text-sm font-semibold text-foreground">Şube ataması</legend>
          <p className="text-sm text-foreground-muted">
            {lockedBranchId
              ? 'Kurye, şubeye bağlı personelin kendi şubesine atanır.'
              : 'Kurye hangi şubelerde görev alacak? Birden fazla şube seçilebilir.'}
          </p>
          <div className="flex flex-col gap-1" role="group" aria-label="Şube seçimi">
            {selectableBranches.length === 0 ? (
              <p className="text-sm text-foreground-muted">Atanabilir şube bulunamadı.</p>
            ) : (
              selectableBranches.map((branch) => {
                const checked = effectiveBranchIds.includes(branch.id);
                return (
                  <label
                    key={branch.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm',
                      checked
                        ? 'border-primary bg-primary/5'
                        : 'border-border text-foreground-muted',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={Boolean(lockedBranchId)}
                      onChange={() =>
                        update('branchIds', toggleDraftBranch(draft.branchIds, branch.id))
                      }
                    />
                    <span className="flex-1">{branch.name}</span>
                    {checked ? <OpsIcon name="check" /> : null}
                  </label>
                );
              })
            )}
          </div>
          {lockedBranch ? (
            <p className="flex items-center gap-2 text-xs text-foreground-muted">
              <OpsIcon name="lock" /> {lockedBranch.name} şubesi atandı.
            </p>
          ) : (
            <p className="flex items-center gap-2 text-xs text-foreground-muted">
              <OpsIcon name="info" /> Seçilen şube sayısı: {effectiveBranchIds.length}
            </p>
          )}
        </fieldset>
      </Drawer>
  );
}