'use client';

import type { FormEvent } from 'react';

import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent } from '../../../components/ui/dialog';
import { Field } from '../../../components/ui/field';
import { cn } from '../../../lib/cn';

export type AvailabilityEditorState = {
  row: { name: string; isActive?: boolean; reason?: string | null; productId: string };
  branchId: string;
  branchName: string;
};

export function AvailabilityEditorDialog({
  editor,
  draftAvailable,
  draftReason,
  busy,
  hasChanges,
  onDraftAvailable,
  onDraftReason,
  onClose,
  onSubmit,
}: {
  editor: AvailabilityEditorState | null;
  draftAvailable: boolean;
  draftReason: string;
  busy: boolean;
  hasChanges: boolean;
  onDraftAvailable: (value: boolean) => void;
  onDraftReason: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  if (!editor) return null;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title={editor.row.name}
        description={`${editor.branchName} · şube ürün ayarı`}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Vazgeç
            </Button>
            <Button type="submit" form="availability-editor-form" disabled={busy || !hasChanges}>
              {busy ? 'Kaydediliyor…' : 'Değişikliği kaydet'}
            </Button>
          </div>
        }
      >
        <form id="availability-editor-form" className="space-y-4" onSubmit={onSubmit}>
          {editor.row.isActive === false ? (
            <p className="rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
              Bu ürün genel katalogda pasif. Şube ayarını açsanız bile müşterilere sunulmaz.
            </p>
          ) : null}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Bu şubedeki durum</legend>
            {(
              [
                [true, 'Müsait', 'Ürün bu şubede satışa açık.'],
                [false, 'Durduruldu', 'Ürün bu şubede müşteriye sunulmaz.'],
              ] as const
            ).map(([value, title, hint]) => (
              <label
                key={String(value)}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface-sunken p-3',
                  draftAvailable === value && 'border-primary bg-primary/10',
                )}
              >
                <input
                  type="radio"
                  name="availability"
                  className="mt-1 accent-primary"
                  checked={draftAvailable === value}
                  onChange={() => onDraftAvailable(value)}
                />
                <span>
                  <strong className="block text-sm">{title}</strong>
                  <small className="text-xs text-foreground-muted">{hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {!draftAvailable ? (
            <Field id="availability-reason" label="Gerekçe" hint="İsteğe bağlı · en fazla 255 karakter">
              <textarea
                id="availability-reason"
                className="min-h-[72px] w-full rounded-lg border border-border bg-surface-sunken p-3 text-sm"
                value={draftReason}
                onChange={(event) => onDraftReason(event.target.value)}
                maxLength={255}
                rows={3}
                placeholder="Örn. Malzeme geçici olarak tükendi"
              />
              <p className="text-right text-xs text-foreground-muted">{draftReason.length} / 255</p>
            </Field>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}