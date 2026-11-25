'use client';

import { formatTryMinor } from '@fastfood/contracts';
import { adminPagePermission } from '@fastfood/domain-types';
import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import type { z } from 'zod';

import { errorMessage } from '../../../components/async-boundary';
import { OpsIcon } from '../../../components/ops/ops-icon';
import { useOpsSync } from '../../../components/ops/ops-sync';
import { useOpsToast } from '../../../components/ops/ops-toast';
import { hasStaffPermission, useStaffAccess } from '../../../components/ops/staff-access-context';
import { PilotListPageHeader, PilotPage } from '../../../components/pilot/list-page-chrome';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { IconButton } from '../../../components/ui/icon-button';
import { Input } from '../../../components/ui/input';
import { StatusBadge } from '../../../components/ui/status-badge';
import { createAdminClient } from '../../../lib/api';
import { cn } from '../../../lib/cn';
import { adminHomeSlidesSchema } from '../../../lib/schemas';
import { useDeferredLoad } from '../../../lib/use-deferred-load';

type Product = z.infer<typeof adminHomeSlidesSchema>['data']['products'][number];
type SlideSettings = z.infer<typeof adminHomeSlidesSchema>['data']['settings'];
type LoadStatus = 'loading' | 'ready' | 'error';

function selectedIds(rows: Product[]): string[] {
  return rows
    .filter((product) => product.isHero && product.isActive)
    .sort(
      (a, b) =>
        a.heroDisplayOrder - b.heroDisplayOrder ||
        a.displayOrder - b.displayOrder ||
        a.id.localeCompare(b.id),
    )
    .map((product) => product.id);
}

function productImage(product: Product): string | null {
  return product.heroImageUrl ?? product.imageUrl;
}

export default function HomeSlidesPage(): ReactElement {
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const toast = useOpsToast();
  const access = useStaffAccess();
  const canManage =
    hasStaffPermission(access, adminPagePermission('products', 'update')) &&
    hasStaffPermission(access, 'catalog.products.write');
  const [products, setProducts] = useState<Product[]>([]);
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<SlideSettings>({
    transitionDurationSeconds: 5,
    loop: true,
  });
  const [draftSettings, setDraftSettings] = useState<SlideSettings>({
    transitionDurationSeconds: 5,
    loop: true,
  });
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus((current) => (current === 'ready' ? current : 'loading'));
    setLoadError(null);
    try {
      const response = await createAdminClient().request({
        path: 'admin/home-slides',
        schema: adminHomeSlidesSchema,
      });
      setProducts(response.data.products);
      setDraftIds(selectedIds(response.data.products));
      setSettings(response.data.settings);
      setDraftSettings(response.data.settings);
      setStatus('ready');
      setLoadError(null);
      markSynced();
    } catch (error) {
      setStatus('error');
      setLoadError(errorMessage(error));
      markStale();
    }
  }, [markStale, markSynced]);

  useEffect(() => {
    registerRefresh(() => void load());
    return () => registerRefresh(null);
  }, [load, registerRefresh]);

  useDeferredLoad(() => void load(), [load]);

  const savedIds = useMemo(() => selectedIds(products), [products]);
  const dirty =
    JSON.stringify(draftIds) !== JSON.stringify(savedIds) ||
    JSON.stringify(draftSettings) !== JSON.stringify(settings);
  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const selectedProducts = draftIds
    .map((productId) => productById.get(productId))
    .filter((product): product is Product => Boolean(product));
  const availableProducts = products.filter((product) => {
    if (draftIds.includes(product.id)) return false;
    const normalizedQuery = query.trim().toLocaleLowerCase('tr-TR');
    if (!normalizedQuery) return true;
    return `${product.name} ${product.categoryName} ${product.slug}`
      .toLocaleLowerCase('tr-TR')
      .includes(normalizedQuery);
  });
  const previewProduct =
    selectedProducts[0] ??
    products.find((product) => product.isActive && product.isFeatured) ??
    products.find((product) => product.isActive) ??
    null;
  const previewImage = previewProduct ? productImage(previewProduct) : null;

  function moveSlide(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= draftIds.length) return;
    setDraftIds((current) => {
      const next = [...current];
      const currentId = next[index];
      const targetId = next[target];
      if (!currentId || !targetId) return current;
      next[index] = targetId;
      next[target] = currentId;
      return next;
    });
  }

  async function save(): Promise<void> {
    if (!canManage || !dirty || saving) return;
    setSaving(true);
    try {
      const response = await createAdminClient().request({
        method: 'PUT',
        path: 'admin/home-slides',
        body: { productIds: draftIds, settings: draftSettings },
        schema: adminHomeSlidesSchema,
      });
      setProducts(response.data.products);
      setDraftIds(selectedIds(response.data.products));
      setSettings(response.data.settings);
      setDraftSettings(response.data.settings);
      toast.success('Vitrin ayarları kaydedildi.');
      markSynced();
    } catch (error) {
      toast.error(`Kaydedilemedi: ${errorMessage(error)}`);
      markStale();
    } finally {
      setSaving(false);
    }
  }

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Vitrin slaytları"
        description="Ana sayfada öne çıkacak ürünleri seçin ve gösterim sırasını belirleyin."
        meta={
          <StatusBadge tone={dirty ? 'warning' : 'success'}>
            {dirty ? 'Kaydedilmemiş değişiklik' : `${draftIds.length} slayt seçili`}
          </StatusBadge>
        }
        actions={
          <Button
            type="button"
            onClick={() => void save()}
            disabled={!canManage || !dirty || saving || status !== 'ready'}
          >
            <OpsIcon name={saving ? 'hourglass_top' : 'save'} />
            {saving ? 'Kaydediliyor…' : 'Değişiklikleri kaydet'}
          </Button>
        }
      />

      {status === 'loading' ? (
        <EmptyState title="Vitrin ürünleri yükleniyor" description="Ürün kataloğu ve slayt sırası alınıyor." />
      ) : status === 'error' ? (
        <ErrorState
          title="Vitrin ayarları alınamadı"
          message={loadError ?? 'Bağlantıyı kontrol edip yeniden deneyin.'}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <Card className="flex flex-wrap items-start gap-4 p-4">
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <OpsIcon name="tips_and_updates" />
            </span>
            <p className="min-w-0 flex-1 text-sm text-foreground-muted">
              {canManage
                ? 'Seçili slayt yoksa ana sayfada mevcut vitrin ürünü gösterilmeye devam eder. Ürünlerin katalog sırası bu ekrandaki sıralamadan bağımsızdır.'
                : 'Vitrin ayarlarını değiştirmek için ürün güncelleme yetkisi gerekir. Mevcut sıra salt okunur gösteriliyor.'}
            </p>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <Card className="space-y-4 p-4">
              <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                    Sıralama
                  </p>
                  <h2 className="text-lg font-semibold text-foreground">Yayındaki ürünler</h2>
                </div>
                <span className="font-mono text-sm text-foreground-muted">
                  {String(selectedProducts.length).padStart(2, '0')}
                </span>
              </div>

              {selectedProducts.length > 0 ? (
                <ol className="space-y-2">
                  {selectedProducts.map((product, index) => (
                    <li
                      key={product.id}
                      className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-sunken p-3"
                    >
                      <span className="font-mono text-sm font-semibold text-primary">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <ProductThumbnail product={product} />
                      <div className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{product.name}</strong>
                        <span className="text-xs text-foreground-muted">{product.categoryName}</span>
                      </div>
                      <span className="font-mono text-sm tabular-nums">
                        {formatTryMinor(product.basePriceMinor, product.currency)}
                      </span>
                      <div className="flex items-center gap-1">
                        <IconButton
                          label={`${product.name} slaydını yukarı taşı`}
                          className="h-8 w-8"
                          disabled={!canManage || index === 0}
                          onClick={() => moveSlide(index, -1)}
                        >
                          <OpsIcon name="arrow_upward" />
                        </IconButton>
                        <IconButton
                          label={`${product.name} slaydını aşağı taşı`}
                          className="h-8 w-8"
                          disabled={!canManage || index === selectedProducts.length - 1}
                          onClick={() => moveSlide(index, 1)}
                        >
                          <OpsIcon name="arrow_downward" />
                        </IconButton>
                        <IconButton
                          label={`${product.name} ürününü vitrinden kaldır`}
                          className="h-8 w-8 text-danger hover:bg-danger/10"
                          disabled={!canManage}
                          onClick={() => {
                            setDraftIds((current) => current.filter((id) => id !== product.id));
                          }}
                        >
                          <OpsIcon name="close" />
                        </IconButton>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState
                  title="Henüz özel slayt seçilmedi"
                  description="Sağdaki ürün listesinden ana sayfada göstermek istediklerinizi ekleyin."
                />
              )}
            </Card>

            <div className="space-y-4">
              <Card className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                      Ürün kataloğu
                    </p>
                    <h2 className="text-lg font-semibold text-foreground">Slayta ürün ekle</h2>
                  </div>
                  <span className="font-mono text-sm text-foreground-muted">
                    {String(availableProducts.length).padStart(2, '0')}
                  </span>
                </div>
                <div className="relative">
                  <span className="sr-only">Ürünlerde ara</span>
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Ürün veya kategori ara"
                    aria-label="Ürünlerde ara"
                    className="pl-9"
                  />
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-subtle">
                    <OpsIcon name="search" />
                  </span>
                </div>
                <ul className="max-h-[min(40vh,420px)] space-y-2 overflow-auto">
                  {availableProducts.map((product) => (
                    <li
                      key={product.id}
                      className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3"
                    >
                      <ProductThumbnail product={product} />
                      <div className="min-w-0 flex-1">
                        <strong className="block truncate text-sm">{product.name}</strong>
                        <span className="text-xs text-foreground-muted">{product.categoryName}</span>
                      </div>
                      {product.isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!canManage}
                          onClick={() => setDraftIds((current) => [...current, product.id])}
                        >
                          <OpsIcon name="add" /> Ekle
                        </Button>
                      ) : (
                        <StatusBadge tone="neutral">Ürün kapalı</StatusBadge>
                      )}
                    </li>
                  ))}
                  {availableProducts.length === 0 ? (
                    <li className="py-6 text-center text-sm text-foreground-muted">
                      {products.length === 0
                        ? 'Katalogda ürün bulunmuyor.'
                        : 'Aramanızla eşleşen ürün yok.'}
                    </li>
                  ) : null}
                </ul>
              </Card>

              <Card className="space-y-3 p-4">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground-muted">
                  <OpsIcon name="visibility" />
                  <h2 className="text-foreground">Vitrin önizlemesi</h2>
                  <span className="ml-auto text-xs uppercase tracking-wide">İlk slayt</span>
                </div>
                {previewProduct ? (
                  <div className="relative aspect-[16/9] overflow-hidden rounded-lg border border-border bg-surface-sunken">
                    {previewImage ? (
                      <Image alt="" fill sizes="(max-width: 980px) 100vw, 40vw" src={previewImage} unoptimized />
                    ) : null}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                    <div className="absolute right-0 bottom-0 left-0 p-4 text-white">
                      <span className="text-xs font-medium uppercase tracking-wide opacity-80">
                        {selectedProducts.length ? 'Slayt 01' : 'Mevcut vitrin ürünü'}
                      </span>
                      <strong className="mt-1 block text-lg">{previewProduct.name}</strong>
                      <p className="mt-1 text-sm opacity-90">
                        {previewProduct.heroDescription ?? 'Ürün açıklaması ana sayfada gösterilir.'}
                      </p>
                    </div>
                    {selectedProducts.length > 1 ? (
                      <div
                        className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5"
                        aria-label={`${selectedProducts.length} slayt`}
                      >
                        {selectedProducts.map((product, index) => (
                          <span
                            key={product.id}
                            className={cn(
                              'size-2 rounded-full bg-white/40',
                              index === 0 && 'bg-white',
                            )}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-foreground-muted">Önizleme için aktif bir ürün ekleyin.</p>
                )}
              </Card>

              <Card className="space-y-4 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                      Slayt davranışı
                    </p>
                    <h2 className="text-lg font-semibold text-foreground">Geçiş ayarları</h2>
                  </div>
                  <OpsIcon name="timer" />
                </div>
                <label className="block space-y-2 text-sm">
                  <span className="flex justify-between text-foreground-muted">
                    <span>Slayt geçiş süresi</span>
                    <strong className="text-foreground">{draftSettings.transitionDurationSeconds} saniye</strong>
                  </span>
                  <input
                    aria-label="Slayt geçiş süresi, saniye"
                    disabled={!canManage}
                    max={30}
                    min={2}
                    type="range"
                    value={draftSettings.transitionDurationSeconds}
                    onChange={(event) =>
                      setDraftSettings((current) => ({
                        ...current,
                        transitionDurationSeconds: Number(event.currentTarget.value),
                      }))
                    }
                    className="w-full"
                  />
                  <span className="flex justify-between text-xs text-foreground-subtle" aria-hidden="true">
                    <span>2 sn</span>
                    <span>30 sn</span>
                  </span>
                </label>
                <label className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                  <span>
                    <strong className="block text-sm">Başa dönerek devam et</strong>
                    <span className="text-xs text-foreground-muted">Son slayttan sonra ilk slayta geç.</span>
                  </span>
                  <input
                    aria-label={draftSettings.loop ? 'Slayt döngüsünü kapat' : 'Slayt döngüsünü aç'}
                    checked={draftSettings.loop}
                    disabled={!canManage}
                    onChange={(event) =>
                      setDraftSettings((current) => ({
                        ...current,
                        loop: event.currentTarget.checked,
                      }))
                    }
                    type="checkbox"
                    className="mt-1"
                  />
                </label>
                {!draftSettings.loop ? (
                  <p className="text-xs text-foreground-muted">Döngü kapalıyken son slaytta durulur.</p>
                ) : null}
              </Card>
            </div>
          </div>
        </>
      )}
    </PilotPage>
  );
}

function ProductThumbnail({ product }: { product: Product }): ReactElement {
  const image = productImage(product);
  return (
    <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-sunken">
      {image ? <Image alt="" fill sizes="48px" src={image} unoptimized className="object-cover" /> : null}
      {!image ? (
        <span className="text-foreground-subtle">
          <OpsIcon name="lunch_dining" />
        </span>
      ) : null}
    </span>
  );
}