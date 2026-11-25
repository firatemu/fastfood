'use client';

import { useMemo, useState, type FormEvent } from 'react';
import type { z } from 'zod';

import { errorMessage } from '../../../components/async-boundary';
import { useOpsToast } from '../../../components/ops/ops-toast';
import { Button } from '../../../components/ui/button';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog';
import { Dialog, DialogContent } from '../../../components/ui/dialog';
import { Field } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../components/ui/tabs';
import { createAdminClient } from '../../../lib/api';
import { cn } from '../../../lib/cn';
import type { adminAllergensSchema, adminProductsSchema } from '../../../lib/schemas';
import {
  allergenCreateSchema,
  allergenDeleteSchema,
  allergenProductLinkSchema,
} from '../../../lib/schemas';

type Allergen = z.infer<typeof adminAllergensSchema>['data'][number];
type Product = z.infer<typeof adminProductsSchema>['data'][number];

export type AllergenDialogState = { kind: 'create' } | { kind: 'edit'; id: string } | null;

export function AllergenEditorDialog({
  dialog,
  allergens,
  products,
  onClose,
  onReload,
  onOpenEdit,
}: {
  dialog: AllergenDialogState;
  allergens: Allergen[];
  products: Product[] | null;
  onClose: () => void;
  onReload: () => Promise<void>;
  onOpenEdit: (id: string) => void;
}) {
  const toast = useOpsToast();
  const selected =
    dialog?.kind === 'edit' ? allergens.find((item) => item.id === dialog.id) : null;

  const [tab, setTab] = useState<'details' | 'products'>(dialog?.kind === 'create' ? 'details' : 'details');
  const [name, setName] = useState(() => selected?.name ?? '');
  const [description, setDescription] = useState(() => selected?.description ?? '');
  const [productQuery, setProductQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const linkedProductIds = useMemo(
    () => new Set(selected?.products.map((product) => product.id) ?? []),
    [selected],
  );

  const visibleProducts = useMemo(() => {
    return (products ?? [])
      .filter((product) =>
        product.name
          .toLocaleLowerCase('tr-TR')
          .includes(productQuery.trim().toLocaleLowerCase('tr-TR')),
      )
      .sort(
        (a, b) =>
          Number(linkedProductIds.has(b.id)) - Number(linkedProductIds.has(a.id)) ||
          a.name.localeCompare(b.name, 'tr'),
      );
  }, [linkedProductIds, productQuery, products]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      toast.error('Alerjen adı zorunludur.');
      return;
    }
    setBusy(true);
    try {
      const client = createAdminClient();
      if (dialog?.kind === 'edit') {
        await client.request({
          method: 'PATCH',
          path: `admin/allergens/${dialog.id}`,
          body: { name: name.trim(), description: description.trim() || null },
          schema: allergenCreateSchema,
        });
        await onReload();
        toast.success('Alerjen bilgileri güncellendi.');
        onClose();
      } else if (dialog?.kind === 'create') {
        const result = await client.request({
          method: 'POST',
          path: 'admin/allergens',
          body: { name: name.trim(), description: description.trim() || undefined },
          schema: allergenCreateSchema,
        });
        await onReload();
        toast.success('Alerjen oluşturuldu. Şimdi ürün bağlantılarını düzenleyebilirsiniz.');
        onOpenEdit(result.data.id);
        setTab('products');
      }
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function toggleProduct(productId: string, linked: boolean) {
    if (!selected) return;
    setBusyProductId(productId);
    try {
      await createAdminClient().request({
        method: linked ? 'DELETE' : 'POST',
        path: `admin/allergens/${selected.id}/products/${productId}`,
        schema: allergenProductLinkSchema,
      });
      await onReload();
      toast.success(linked ? 'Ürün bağlantısı kaldırıldı.' : 'Alerjen ürüne bağlandı.');
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusyProductId(null);
    }
  }

  async function remove() {
    if (!selected || selected.products.length) return;
    setBusy(true);
    try {
      await createAdminClient().request({
        method: 'DELETE',
        path: `admin/allergens/${selected.id}`,
        schema: allergenDeleteSchema,
      });
      toast.success('Alerjen silindi.');
      await onReload();
      onClose();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  const title =
    dialog?.kind === 'create' ? 'Yeni alerjen' : (selected?.name ?? 'Alerjeni düzenle');

  return (
    <>
      <Dialog
        open={Boolean(dialog)}
        onOpenChange={(open) => {
          if (!open && !busy && !busyProductId) onClose();
        }}
      >
        <DialogContent
          size="sheet"
          title={title}
          description="Alerjen adı müşterilere gösterilir; ürün bağlantıları bu ekrandan yönetilir."
          className="gap-0 p-0"
          footer={
            dialog?.kind === 'create' || tab === 'details' ? (
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
                  Vazgeç
                </Button>
                <Button type="submit" form="allergen-details-form" disabled={busy || Boolean(busyProductId)}>
                  {busy
                    ? 'Kaydediliyor…'
                    : dialog?.kind === 'create'
                      ? 'Alerjen oluştur'
                      : 'Değişiklikleri kaydet'}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-foreground-muted">
                  {selected?.products.length ?? 0} ürüne bağlı
                </span>
                <Button type="button" variant="secondary" onClick={onClose} disabled={Boolean(busyProductId)}>
                  Kapat
                </Button>
              </div>
            )
          }
        >
          {dialog?.kind === 'edit' ? (
            <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)} className="px-6 pt-4">
              <TabsList>
                <TabsTrigger value="details">Bilgiler</TabsTrigger>
                <TabsTrigger value="products">Bağlı ürünler ({selected?.products.length ?? 0})</TabsTrigger>
              </TabsList>
              <TabsContent value="details" className="pt-4">
                <AllergenDetailsForm
                  name={name}
                  setName={setName}
                  description={description}
                  setDescription={setDescription}
                  busy={busy}
                  onSubmit={save}
                  canDelete={dialog.kind === 'edit'}
                  hasLinkedProducts={Boolean(selected?.products.length)}
                  onRequestDelete={() => setConfirmDelete(true)}
                />
              </TabsContent>
              <TabsContent value="products" className="space-y-4 pt-4">
                <ProductLinksPanel
                  products={products}
                  visibleProducts={visibleProducts}
                  productQuery={productQuery}
                  setProductQuery={setProductQuery}
                  linkedProductIds={linkedProductIds}
                  busyProductId={busyProductId}
                  busy={busy}
                  onToggle={toggleProduct}
                />
              </TabsContent>
            </Tabs>
          ) : dialog?.kind === 'create' ? (
            <div className="px-6 py-4">
              <AllergenDetailsForm
                name={name}
                setName={setName}
                description={description}
                setDescription={setDescription}
                busy={busy}
                onSubmit={save}
                canDelete={false}
                hasLinkedProducts={false}
                onRequestDelete={() => undefined}
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          if (!busy) setConfirmDelete(open);
        }}
        title="Bu alerjen silinsin mi?"
        description="Bu işlem geri alınamaz."
        confirmLabel={busy ? 'Siliniyor…' : 'Evet, sil'}
        onConfirm={() => void remove()}
      />
    </>
  );
}

function AllergenDetailsForm({
  name,
  setName,
  description,
  setDescription,
  busy,
  onSubmit,
  canDelete,
  hasLinkedProducts,
  onRequestDelete,
}: {
  name: string;
  setName: (value: string) => void;
  description: string;
  setDescription: (value: string) => void;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  canDelete: boolean;
  hasLinkedProducts: boolean;
  onRequestDelete: () => void;
}) {
  return (
    <form id="allergen-details-form" onSubmit={(event) => void onSubmit(event)} className="space-y-4">
      <p className="text-sm text-foreground-muted">
        Alerjen adı müşterilere gösterilir. Açıklama, ekip için içerik bilgisini netleştirir. Alerjen
        kodu sistem tarafından otomatik atanır.
      </p>
      <Field id="allergen-name" label="Alerjen adı">
        <Input
          id="allergen-name"
          value={name}
          maxLength={128}
          required
          autoFocus
          onChange={(event) => setName(event.target.value)}
          placeholder="Örneğin: Susam"
        />
      </Field>
      <Field id="allergen-description" label="Açıklama" hint="İsteğe bağlı">
        <textarea
          value={description}
          maxLength={512}
          rows={4}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ürün içeriğiyle ilgili kısa bilgi"
          className="min-h-[6rem] w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
        />
      </Field>
      {canDelete ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
          <div>
            <strong className="block text-sm">Alerjeni sil</strong>
            <span className="text-xs text-foreground-muted">
              {hasLinkedProducts ? 'Önce bağlı ürünleri kaldırın.' : 'Silme işlemi geri alınamaz.'}
            </span>
          </div>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={hasLinkedProducts || busy}
            onClick={onRequestDelete}
          >
            Sil
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function ProductLinksPanel({
  products,
  visibleProducts,
  productQuery,
  setProductQuery,
  linkedProductIds,
  busyProductId,
  busy,
  onToggle,
}: {
  products: Product[] | null;
  visibleProducts: Product[];
  productQuery: string;
  setProductQuery: (value: string) => void;
  linkedProductIds: Set<string>;
  busyProductId: string | null;
  busy: boolean;
  onToggle: (productId: string, linked: boolean) => void;
}) {
  if (products === null) {
    return (
      <p className="text-sm text-foreground-muted">
        Ürün listesi yüklenemedi. Sayfayı yenileyip tekrar deneyin.
      </p>
    );
  }

  return (
    <>
      <p className="text-sm text-foreground-muted">
        İşaretlediğiniz ürünlerde bu alerjen müşteriye gösterilir. Değişiklikler anında kaydedilir.
      </p>
      <Field id="allergen-product-search" label="Ürün ara">
        <Input
          id="allergen-product-search"
          value={productQuery}
          onChange={(event) => setProductQuery(event.target.value)}
          placeholder="Ürün adı"
        />
      </Field>
      <ul className="max-h-[min(50vh,480px)] space-y-2 overflow-auto">
        {visibleProducts.map((product) => {
          const linked = linkedProductIds.has(product.id);
          return (
            <li
              key={product.id}
              className={cn(
                'flex items-center gap-3 rounded-lg border border-border p-3',
                linked && 'border-primary/30 bg-primary/5',
              )}
            >
              <input
                type="checkbox"
                checked={linked}
                disabled={Boolean(busyProductId) || busy}
                onChange={() => void onToggle(product.id, linked)}
                aria-label={`${product.name} ürününe alerjen bağlantısı`}
              />
              <span className="min-w-0 flex-1">
                <strong className="block text-sm">{product.name}</strong>
                <small className="text-xs text-foreground-muted">
                  {product.isActive ? 'Katalogda aktif' : 'Katalogda pasif'}
                </small>
              </span>
              <em className="text-xs text-foreground-subtle not-italic">
                {busyProductId === product.id ? 'Kaydediliyor…' : linked ? 'Bağlı' : 'Bağla'}
              </em>
            </li>
          );
        })}
        {visibleProducts.length === 0 ? (
          <li className="py-4 text-center text-sm text-foreground-muted">
            Aramaya uygun ürün bulunamadı.
          </li>
        ) : null}
      </ul>
    </>
  );
}