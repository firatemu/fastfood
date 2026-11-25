'use client';

import { adminPagePermission } from '@fastfood/domain-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';

import { errorMessage } from '../../../../components/async-boundary';
import { OpsIcon } from '../../../../components/ops/ops-icon';
import { useOpsToast } from '../../../../components/ops/ops-toast';
import { hasStaffPermission, useStaffAccess } from '../../../../components/ops/staff-access-context';
import { Button } from '../../../../components/ui/button';
import { Card } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { Switch } from '../../../../components/ui/switch';
import { createAdminClient } from '../../../../lib/api';
import { parseTryMajorToMinor } from '../../../../lib/catalog-ops';
import { cn } from '../../../../lib/cn';
import {
  validateProductCreate,
  type ProductCreateField,
} from '../../../../lib/product-form-validation';
import { uploadProductImage } from '../../../../lib/product-media-upload';
import {
  adminAllergensSchema,
  adminCategoriesSchema,
  adminMediaSchema,
  adminModifierGroupsSchema,
  allergenProductLinkSchema,
  modifierGroupLinkSchema,
} from '../../../../lib/schemas';

const productCreateResponseSchema = z.object({
  data: z
    .object({
      id: z.string(),
      name: z.string().optional(),
    })
    .passthrough(),
});

const productPatchResponseSchema = z.object({
  data: z.object({ id: z.string() }).passthrough(),
});

type Category = z.infer<typeof adminCategoriesSchema>['data'][number];
type ModifierGroup = z.infer<typeof adminModifierGroupsSchema>['data'][number];
type Allergen = z.infer<typeof adminAllergensSchema>['data'][number];

function slugifyTurkish(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/[ıİ]/g, 'i')
    .replace(/[şŞ]/g, 's')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[üÜ]/g, 'u')
    .replace(/[öÖ]/g, 'o')
    .replace(/[çÇ]/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatEditorTry(minor: string): string {
  return `${new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(minor) / 100)} ₺`;
}

export default function NewProductStudioPage() {
  const router = useRouter();
  const toast = useOpsToast();
  const access = useStaffAccess();
  const canCreate = hasStaffPermission(access, adminPagePermission('products', 'create'));

  const [categories, setCategories] = useState<Category[]>([]);
  const [modifierGroups, setModifierGroups] = useState<ModifierGroup[]>([]);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugLocked, setSlugLocked] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [priceMajor, setPriceMajor] = useState('');
  const [displayOrder, setDisplayOrder] = useState('0');
  const [description, setDescription] = useState('');
  const [publishNow, setPublishNow] = useState(true);

  const [mediaMode, setMediaMode] = useState<'file' | 'url'>('file');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaAlt, setMediaAlt] = useState('');

  const filePreviewUrl = useMemo(
    () => (mediaFile ? URL.createObjectURL(mediaFile) : null),
    [mediaFile],
  );

  useEffect(() => {
    if (!filePreviewUrl) return;
    return () => URL.revokeObjectURL(filePreviewUrl);
  }, [filePreviewUrl]);

  const [selectedModifierIds, setSelectedModifierIds] = useState<string[]>([]);
  const [modifierQuery, setModifierQuery] = useState('');
  const [selectedAllergenIds, setSelectedAllergenIds] = useState<string[]>([]);

  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const fieldRefs = useRef<
    Partial<
      Record<
        ProductCreateField,
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null
      >
    >
  >({});

  useEffect(() => {
    let active = true;
    const client = createAdminClient();
    void Promise.all([
      client.request({ path: 'admin/categories', schema: adminCategoriesSchema }),
      client
        .request({ path: 'admin/modifier-groups', schema: adminModifierGroupsSchema })
        .catch(() => ({ data: [] as ModifierGroup[] })),
      client
        .request({ path: 'admin/allergens', schema: adminAllergensSchema })
        .catch(() => ({ data: [] as Allergen[] })),
    ])
      .then(([catRes, modRes, algRes]) => {
        if (!active) return;
        setCategories(catRes.data);
        setModifierGroups(modRes.data);
        setAllergens(algRes.data);
      })
      .catch((error) => {
        if (!active) return;
        toast.error(errorMessage(error));
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const validationErrors = useMemo(
    () =>
      validateProductCreate({
        name,
        slug,
        description,
        categoryId,
        basePriceMajor: priceMajor,
        displayOrder,
      }),
    [name, slug, description, categoryId, priceMajor, displayOrder],
  );

  const visibleErrors = submitted ? validationErrors : {};
  const previewMinor = parseTryMajorToMinor(priceMajor);
  const previewCategory = categories.find((c) => c.id === categoryId)?.name ?? 'Kategori seçilmedi';
  const activePreviewImage = mediaMode === 'file' ? filePreviewUrl : mediaUrl.trim() || null;

  const filteredModifiers = useMemo(() => {
    const q = modifierQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return modifierGroups;
    return modifierGroups.filter((g) => g.name.toLocaleLowerCase('tr-TR').includes(q));
  }, [modifierGroups, modifierQuery]);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugLocked) setSlug(slugifyTurkish(value));
  }

  function handleSlugChange(value: string) {
    setSlugLocked(true);
    setSlug(value);
  }

  function toggleModifier(id: string) {
    setSelectedModifierIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleAllergen(id: string) {
    setSelectedAllergenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    const minor = parseTryMajorToMinor(priceMajor);
    const firstInvalid = (
      ['name', 'slug', 'categoryId', 'basePriceMajor', 'displayOrder', 'description'] as const
    ).find((field) => validationErrors[field]);
    if (firstInvalid || !minor) {
      if (firstInvalid) fieldRefs.current[firstInvalid]?.focus();
      return;
    }

    setBusy(true);
    try {
      const client = createAdminClient();
      const created = await client.request({
        method: 'POST',
        path: 'admin/products',
        body: {
          categoryId,
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim() || undefined,
          basePriceMinor: minor,
          currency: 'TRY',
          displayOrder: Number(displayOrder),
        },
        schema: productCreateResponseSchema,
      });

      const productId = created.data.id;
      const warnings: string[] = [];

      if (!publishNow) {
        await client
          .request({
            method: 'PATCH',
            path: `admin/products/${productId}`,
            body: { isActive: false },
            schema: productPatchResponseSchema,
          })
          .catch(() => warnings.push('Taslak durumu güncellenemedi'));
      }

      if (mediaMode === 'file' && mediaFile) {
        await uploadProductImage({
          productId,
          file: mediaFile,
          altText: mediaAlt.trim() || name.trim(),
        }).catch(() => warnings.push('Ürün görseli yüklenemedi'));
      } else if (mediaMode === 'url' && mediaUrl.trim()) {
        await client
          .request({
            method: 'POST',
            path: `admin/products/${productId}/media`,
            body: {
              url: mediaUrl.trim(),
              altText: mediaAlt.trim() || name.trim(),
              displayOrder: 0,
            },
            schema: adminMediaSchema,
          })
          .catch(() => warnings.push('Medya URL eklenemedi'));
      }

      for (let i = 0; i < selectedModifierIds.length; i += 1) {
        const groupId = selectedModifierIds[i];
        await client
          .request({
            method: 'POST',
            path: `admin/modifier-groups/${groupId}/products/${productId}`,
            body: { displayOrder: i },
            schema: modifierGroupLinkSchema,
          })
          .catch(() => warnings.push('Bazı modifiye grupları bağlanamadı'));
      }

      for (const allergenId of selectedAllergenIds) {
        await client
          .request({
            method: 'POST',
            path: `admin/allergens/${allergenId}/products/${productId}`,
            schema: allergenProductLinkSchema,
          })
          .catch(() => warnings.push('Bazı alerjenler bağlanamadı'));
      }

      if (warnings.length > 0) {
        toast.info(`Ürün oluşturuldu (${warnings[0]}).`);
      } else {
        toast.success(
          publishNow
            ? `Ürün yayına alındı: ${created.data.name ?? name.trim()}`
            : `Ürün taslak olarak kaydedildi: ${created.data.name ?? name.trim()}`,
        );
      }
      router.push(`/catalog/products?focus=${productId}`);
    } catch (error) {
      const msg = errorMessage(error);
      toast.error(
        msg.includes('Slug already exists') ? 'Bu slug kullanılıyor. Başka bir adres seçin.' : msg,
      );
    } finally {
      setBusy(false);
    }
  }

  const coreReady = Object.keys(validationErrors).length === 0;
  const mediaReady = Boolean(activePreviewImage);

  return (
    <form onSubmit={handleSubmit} className="space-y-6 font-sans" noValidate>
      {/* Top Studio Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2 text-xs text-foreground-muted">
            <Link
              href="/catalog/products"
              className="inline-flex items-center gap-1 font-medium text-foreground-muted transition-colors hover:text-foreground"
            >
              <OpsIcon name="arrow_back" />
              Ürün kataloğu
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-mono font-semibold tracking-wider text-primary uppercase">
              Product Studio
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Yeni katalog ürünü
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Temel bilgileri, görseli, modifiye gruplarını ve alerjenleri tek akışta tanımlayın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
              publishNow
                ? 'border-success/30 bg-success/10 text-success'
                : 'border-border bg-surface-sunken text-foreground-muted',
            )}
          >
            <span
              className={cn('h-1.5 w-1.5 rounded-full', publishNow ? 'bg-success' : 'bg-foreground-subtle')}
            />
            {publishNow ? 'Kayıt sonrası vitrinde' : 'Taslak olarak kaydedilecek'}
          </span>
          <Button asChild variant="secondary" size="md">
            <Link href="/catalog/products">Vazgeç</Link>
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={busy || !canCreate}>
            <OpsIcon name={publishNow ? 'publish' : 'save'} />
            {busy ? 'Kaydediliyor…' : publishNow ? 'Ürünü yayınla' : 'Taslak kaydet'}
          </Button>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        {/* Left Studio Column */}
        <div className="space-y-5">
          {/* Section 01: Core Identity & Pricing */}
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-border/70 pb-3">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
                  01 · Kimlik ve fiyatlandırma
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-foreground">
                  Temel katalog bilgileri
                </h2>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface-sunken/60 px-3 py-1.5">
                <span className="text-xs font-medium text-foreground-muted">Hemen yayınla</span>
                <Switch checked={publishNow} onCheckedChange={setPublishNow} />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">Ürün adı *</span>
                <Input
                  ref={(el) => {
                    fieldRefs.current.name = el;
                  }}
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Örn. Double Truffle Burger"
                  aria-invalid={Boolean(visibleErrors.name)}
                />
                {visibleErrors.name ? (
                  <p className="text-xs text-danger">{visibleErrors.name}</p>
                ) : null}
              </label>

              <label className="block space-y-1.5">
                <span className="flex items-center justify-between text-xs font-medium text-foreground-muted">
                  <span>URL Slug *</span>
                  {slugLocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSlugLocked(false);
                        setSlug(slugifyTurkish(name));
                      }}
                      className="text-primary hover:underline"
                    >
                      Adla senkronla
                    </button>
                  ) : null}
                </span>
                <Input
                  ref={(el) => {
                    fieldRefs.current.slug = el;
                  }}
                  value={slug}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  placeholder="double-truffle-burger"
                  className="font-mono text-sm"
                  aria-invalid={Boolean(visibleErrors.slug)}
                />
                {visibleErrors.slug ? (
                  <p className="text-xs text-danger">{visibleErrors.slug}</p>
                ) : null}
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">Kategori *</span>
                <select
                  ref={(el) => {
                    fieldRefs.current.categoryId = el;
                  }}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  disabled={loadingCatalog}
                  aria-invalid={Boolean(visibleErrors.categoryId)}
                  className="h-10 w-full rounded-md border border-border bg-surface-raised px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <option value="">
                    {loadingCatalog ? 'Kategoriler yükleniyor…' : 'Bir kategori seçin'}
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {visibleErrors.categoryId ? (
                  <p className="text-xs text-danger">{visibleErrors.categoryId}</p>
                ) : null}
              </label>

              <div className="grid grid-cols-[1fr_7rem] gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-foreground-muted">Baz fiyat (₺) *</span>
                  <Input
                    ref={(el) => {
                      fieldRefs.current.basePriceMajor = el;
                    }}
                    value={priceMajor}
                    onChange={(e) => setPriceMajor(e.target.value)}
                    placeholder="349,90"
                    inputMode="decimal"
                    className="font-mono tabular-nums"
                    aria-invalid={Boolean(visibleErrors.basePriceMajor)}
                  />
                  {visibleErrors.basePriceMajor ? (
                    <p className="text-xs text-danger">{visibleErrors.basePriceMajor}</p>
                  ) : null}
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-foreground-muted">Sıra</span>
                  <Input
                    ref={(el) => {
                      fieldRefs.current.displayOrder = el;
                    }}
                    type="number"
                    min={0}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                    className="font-mono tabular-nums"
                    aria-invalid={Boolean(visibleErrors.displayOrder)}
                  />
                </label>
              </div>
            </div>

            <label className="mt-4 block space-y-1.5">
              <span className="text-xs font-medium text-foreground-muted">
                Vitrin açıklaması (isteğe bağlı)
              </span>
              <textarea
                ref={(el) => {
                  fieldRefs.current.description = el;
                }}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="180g dana köfte, karamelize soğan, trüflü mayonez ve brioche ekmek…"
                className="w-full rounded-md border border-border bg-surface-raised px-3 py-2.5 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </label>
          </Card>

          {/* Section 02: Media Upload */}
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
                  02 · Ürün medyası
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-foreground">Kapak görseli</h2>
              </div>
              <div className="inline-flex rounded-xl border border-border bg-surface-sunken p-0.5">
                <button
                  type="button"
                  onClick={() => setMediaMode('file')}
                  className={cn(
                    'rounded-lg px-3 py-1 text-xs font-medium transition-colors',
                    mediaMode === 'file'
                      ? 'bg-surface-raised text-foreground shadow-sm'
                      : 'text-foreground-muted hover:text-foreground',
                  )}
                >
                  Dosya yükle
                </button>
                <button
                  type="button"
                  onClick={() => setMediaMode('url')}
                  className={cn(
                    'rounded-lg px-3 py-1 text-xs font-medium transition-colors',
                    mediaMode === 'url'
                      ? 'bg-surface-raised text-foreground shadow-sm'
                      : 'text-foreground-muted hover:text-foreground',
                  )}
                >
                  Görsel URL
                </button>
              </div>
            </div>

            {mediaMode === 'file' ? (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface-sunken/50 px-6 py-8 text-center transition-colors hover:border-primary/60 hover:bg-surface-sunken">
                <span className="mb-2 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-raised text-primary">
                  <OpsIcon name="add_photo_alternate" />
                </span>
                <span className="text-sm font-medium text-foreground">
                  {mediaFile ? mediaFile.name : 'Görsel seçin veya buraya bırakın'}
                </span>
                <span className="mt-1 text-xs text-foreground-subtle">
                  JPEG, PNG, WebP veya GIF · En fazla 10 MB · Önerilen 4:3 oran
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
                />
              </label>
            ) : (
              <div className="space-y-3">
                <Input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="https://cdn.example.com/products/truffle-burger.webp"
                />
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Input
                value={mediaAlt}
                onChange={(e) => setMediaAlt(e.target.value)}
                placeholder="Alternatif metin (erişilebilirlik açıklaması, isteğe bağlı)"
                className="flex-1"
              />
              {activePreviewImage ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMediaFile(null);
                    setMediaUrl('');
                  }}
                >
                  Görseli kaldır
                </Button>
              ) : null}
            </div>
          </Card>

          {/* Section 03: Modifier Groups */}
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
                  03 · Özelleştirme seçenekleri
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-foreground">
                  Modifiye grupları ({selectedModifierIds.length} seçili)
                </h2>
              </div>
              <Input
                type="search"
                value={modifierQuery}
                onChange={(e) => setModifierQuery(e.target.value)}
                placeholder="Grup ara…"
                className="h-8 w-48 text-xs"
              />
            </div>

            {filteredModifiers.length === 0 ? (
              <p className="text-sm text-foreground-muted">
                {loadingCatalog ? 'Modifiye grupları yükleniyor…' : 'Eşleşen modifiye grubu yok.'}
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {filteredModifiers.map((group) => {
                  const active = selectedModifierIds.includes(group.id);
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => toggleModifier(group.id)}
                      aria-pressed={active}
                      className={cn(
                        'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                        active
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-surface-sunken/40 text-foreground-muted hover:border-border-strong hover:text-foreground',
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {group.name}
                        </span>
                        <span className="block text-xs text-foreground-subtle">
                          {group.isRequired ? 'Zorunlu' : 'İsteğe bağlı'} ·{' '}
                          {String(group.minSelect ?? 0)}–{String(group.maxSelect ?? 1)} seçim
                        </span>
                      </span>
                      <span
                        className={cn(
                          'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border-strong bg-surface-raised',
                        )}
                      >
                        {active ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Section 04: Allergens */}
          <Card className="p-5">
            <div className="mb-4 border-b border-border/70 pb-3">
              <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
                04 · Gıda güvenliği
              </p>
              <h2 className="mt-0.5 text-base font-semibold text-foreground">
                Alerjen bildirimleri ({selectedAllergenIds.length} seçili)
              </h2>
            </div>

            {allergens.length === 0 ? (
              <p className="text-sm text-foreground-muted">
                {loadingCatalog ? 'Alerjenler yükleniyor…' : 'Tanımlı alerjen bulunamadı.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {allergens.map((allergen) => {
                  const active = selectedAllergenIds.includes(allergen.id);
                  return (
                    <button
                      key={allergen.id}
                      type="button"
                      onClick={() => toggleAllergen(allergen.id)}
                      aria-pressed={active}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                        active
                          ? 'border-warning/60 bg-warning/15 text-foreground'
                          : 'border-border bg-surface-sunken/50 text-foreground-muted hover:border-border-strong hover:text-foreground',
                      )}
                    >
                      <OpsIcon name={active ? 'check_circle' : 'warning'} />
                      {allergen.name}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right Sticky Storefront Preview + Readiness */}
        <aside className="space-y-4 xl:sticky xl:top-6">
          <Card className="overflow-hidden p-0">
            <div className="border-b border-border px-4 py-3">
              <p className="font-mono text-xs font-semibold tracking-wider text-foreground-subtle uppercase">
                Canlı vitrin önizlemesi
              </p>
            </div>
            <div className="p-4">
              <div className="overflow-hidden rounded-xl border border-border bg-surface-sunken">
                {activePreviewImage ? (
                  <img
                    src={activePreviewImage}
                    alt={mediaAlt || name || 'Ürün önizlemesi'}
                    className="h-44 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-1.5 text-foreground-subtle">
                    <OpsIcon name="fastfood" />
                    <span className="text-xs">Henüz kapak görseli eklenmedi</span>
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-surface-sunken px-2 py-0.5 text-xs font-medium text-foreground-muted">
                    {previewCategory}
                  </span>
                  <span className="font-mono text-base font-semibold text-primary tabular-nums">
                    {previewMinor ? formatEditorTry(previewMinor) : '0,00 ₺'}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  {name.trim() || 'Yeni ürün başlığı'}
                </h3>
                <p className="line-clamp-3 text-xs leading-relaxed text-foreground-muted">
                  {description.trim() ||
                    'Müşterilerin web ve mobil vitrinde göreceği kısa ürün açıklaması burada görünür.'}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2 text-xs text-foreground-subtle">
                  <span className="rounded-md border border-border px-2 py-0.5">
                    {selectedModifierIds.length} modifiye grubu
                  </span>
                  <span className="rounded-md border border-border px-2 py-0.5">
                    {selectedAllergenIds.length} alerjen
                  </span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <p className="font-mono text-xs font-semibold tracking-wider text-foreground-subtle uppercase">
              Yayın kontrol listesi
            </p>
            <ul className="mt-3 space-y-2 text-xs">
              <li className="flex items-center justify-between">
                <span className="text-foreground-muted">Ad, slug, kategori & fiyat</span>
                <span className={coreReady ? 'font-semibold text-success' : 'text-foreground-subtle'}>
                  {coreReady ? 'Hazır ✓' : 'Eksik'}
                </span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-foreground-muted">Kapak görseli</span>
                <span className={mediaReady ? 'font-semibold text-success' : 'text-warning'}>
                  {mediaReady ? 'Eklendi ✓' : 'Önerilir'}
                </span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-foreground-muted">Modifiye grupları</span>
                <span className="font-mono text-foreground-muted">{selectedModifierIds.length}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-foreground-muted">Alerjen bildirimleri</span>
                <span className="font-mono text-foreground-muted">{selectedAllergenIds.length}</span>
              </li>
            </ul>
          </Card>
        </aside>
      </div>
    </form>
  );
}
