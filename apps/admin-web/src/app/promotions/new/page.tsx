'use client';

import { formatTryMinor } from '@fastfood/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { z } from 'zod';

import { errorMessage } from '../../../components/async-boundary';
import { OpsIcon } from '../../../components/ops/ops-icon';
import { useOpsToast } from '../../../components/ops/ops-toast';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Switch } from '../../../components/ui/switch';
import { createAdminClient } from '../../../lib/api';
import { cn } from '../../../lib/cn';
import { PROMOTION_KINDS, percentToBps, promotionKindLabel } from '../../../lib/finance-ops';
import { adminBranchesSchema, adminPromotionSchema } from '../../../lib/schemas';

type Branch = z.infer<typeof adminBranchesSchema>['data'][number];
type Kind = (typeof PROMOTION_KINDS)[number]['value'];

function toMinor(value: string): string | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return (BigInt(whole ?? '0') * 100n + BigInt(fraction.padEnd(2, '0'))).toString();
}

function positiveInteger(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export default function NewPromotionStudioPage() {
  const router = useRouter();
  const toast = useOpsToast();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(true);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<Kind>('FIXED_CART_MINOR');
  const [amount, setAmount] = useState('');
  const [percent, setPercent] = useState('');
  const [minimum, setMinimum] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [total, setTotal] = useState('');
  const [perCustomer, setPerCustomer] = useState('');
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [combinable, setCombinable] = useState(false);
  const [branchIds, setBranchIds] = useState<string[]>([]);
  const [branchQuery, setBranchQuery] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void createAdminClient()
      .request({ path: 'admin/branches', schema: adminBranchesSchema })
      .then((res) => {
        if (active) setBranches(res.data);
      })
      .catch(() => {
        if (active) setBranches([]);
      })
      .finally(() => {
        if (active) setLoadingBranches(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredBranches = useMemo(() => {
    const q = branchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return branches;
    return branches.filter(
      (b) =>
        b.name.toLocaleLowerCase('tr-TR').includes(q) ||
        (b.code ?? '').toLocaleLowerCase('tr-TR').includes(q),
    );
  }, [branches, branchQuery]);

  function toggleBranch(id: string) {
    setBranchIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function buildPayload(): Record<string, unknown> | string {
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 128) return 'Promosyon adı 1–128 karakter olmalı.';
    const trimmedCode = code.trim().toUpperCase();
    if (trimmedCode.length > 64) return 'Kod en fazla 64 karakter olabilir.';

    const body: Record<string, unknown> = {
      name: trimmedName,
      kind,
      firstOrderOnly,
      combinable,
    };
    if (trimmedCode) body.code = trimmedCode;
    if (kind === 'FIXED_CART_MINOR') {
      const minor = toMinor(amount);
      if (!minor || BigInt(minor) <= 0n) return 'Pozitif bir indirim tutarı girin.';
      body.discountMinor = minor;
    }
    if (kind === 'PERCENT_CART') {
      const bps = percentToBps(percent);
      if (bps === null || bps <= 0) return 'İndirim yüzdesi 0 ile 100 arasında olmalı.';
      body.discountPercentBps = bps;
    }
    if (minimum.trim()) {
      const minMinor = toMinor(minimum);
      if (minMinor === null) return 'Asgari sepet tutarını ₺ biçiminde girin.';
      body.minMerchandiseMinor = minMinor;
    }
    if (from && to && to <= from) return 'Bitiş tarihi başlangıçtan sonra olmalı.';
    if (from) body.validFrom = new Date(from).toISOString();
    if (to) body.validTo = new Date(to).toISOString();
    if (total.trim()) {
      const limit = positiveInteger(total);
      if (limit === null) return 'Toplam kullanım sınırı pozitif tam sayı olmalı.';
      body.usageLimitTotal = limit;
    }
    if (perCustomer.trim()) {
      const limit = positiveInteger(perCustomer);
      if (limit === null) return 'Müşteri başına sınır pozitif tam sayı olmalı.';
      body.usageLimitPerCustomer = limit;
    }
    if (branchIds.length) body.branchIds = branchIds;
    return body;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = buildPayload();
    if (typeof payload === 'string') {
      toast.error(payload);
      return;
    }
    setBusy(true);
    try {
      const result = await createAdminClient().request({
        method: 'POST',
        path: 'admin/promotions',
        body: payload,
        schema: adminPromotionSchema,
      });
      toast.success(`“${result.data.name ?? name.trim()}” promosyonu oluşturuldu.`);
      router.push('/promotions');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const previewDiscount = useMemo(() => {
    if (kind === 'DELIVERY_FEE_WAIVER') return 'Ücretsiz teslimat';
    if (kind === 'FIXED_CART_MINOR') {
      const minor = toMinor(amount);
      return minor ? formatTryMinor(BigInt(minor)) : '0,00 ₺';
    }
    const bps = percentToBps(percent);
    return bps ? `%${(bps / 100).toLocaleString('tr-TR')}` : '%0';
  }, [kind, amount, percent]);

  const previewMinCart = useMemo(() => {
    const minor = toMinor(minimum);
    return minor ? formatTryMinor(BigInt(minor)) : 'Alt limit yok';
  }, [minimum]);

  return (
    <form onSubmit={handleSubmit} className="space-y-6 font-sans" noValidate>
      {/* Top Studio Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2 text-xs text-foreground-muted">
            <Link
              href="/promotions"
              className="inline-flex items-center gap-1 font-medium text-foreground-muted transition-colors hover:text-foreground"
            >
              <OpsIcon name="arrow_back" />
              Promosyonlar
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-mono font-semibold tracking-wider text-primary uppercase">
              Kampanya Stüdyosu
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Yeni promosyon oluştur
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            İndirim yapısını, kullanım kurallarını ve geçerli şube kapsamını tek sayfada yapılandırın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="secondary" size="md">
            <Link href="/promotions">Vazgeç</Link>
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={busy}>
            <OpsIcon name="local_offer" />
            {busy ? 'Oluşturuluyor…' : 'Promosyonu oluştur'}
          </Button>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        {/* Left Column — Full-flow sections (zero nested scrolls) */}
        <div className="space-y-5">
          {/* 01 Basic Info */}
          <Card className="p-5">
            <div className="mb-4 border-b border-border/70 pb-3">
              <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
                01 · Temel bilgiler
              </p>
              <h2 className="mt-0.5 text-base font-semibold text-foreground">
                Kampanya kimliği ve indirim türü
              </h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">Promosyon adı *</span>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Örn. Hafta Sonu 50 TL İndirim"
                  maxLength={128}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">
                  Kupon kodu (isteğe bağlı)
                </span>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="Örn. HAFTASONU50"
                  maxLength={64}
                  className="font-mono uppercase"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">İndirim türü *</span>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as Kind)}
                  className="h-10 w-full rounded-md border border-border bg-surface-raised px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {PROMOTION_KINDS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              {kind === 'FIXED_CART_MINOR' ? (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-foreground-muted">
                    İndirim tutarı (₺) *
                  </span>
                  <Input
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="50,00"
                    inputMode="decimal"
                    className="font-mono tabular-nums"
                  />
                </label>
              ) : kind === 'PERCENT_CART' ? (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-foreground-muted">
                    İndirim oranı (%) *
                  </span>
                  <Input
                    value={percent}
                    onChange={(e) => setPercent(e.target.value)}
                    placeholder="15"
                    inputMode="decimal"
                    className="font-mono tabular-nums"
                  />
                </label>
              ) : (
                <div className="flex items-end">
                  <div className="flex h-10 w-full items-center gap-2 rounded-md border border-border bg-surface-sunken/60 px-3 text-xs text-foreground-muted">
                    <OpsIcon name="local_shipping" />
                    Teslimat ücreti sepette otomatik sıfırlanır.
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* 02 Conditions */}
          <Card className="p-5">
            <div className="mb-4 border-b border-border/70 pb-3">
              <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
                02 · Uygulama koşulları
              </p>
              <h2 className="mt-0.5 text-base font-semibold text-foreground">
                Sepet, tarih ve kullanım limitleri
              </h2>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">Asgari sepet (₺)</span>
                <Input
                  value={minimum}
                  onChange={(e) => setMinimum(e.target.value)}
                  placeholder="250,00"
                  inputMode="decimal"
                  className="font-mono tabular-nums"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">
                  Toplam kullanım sınırı
                </span>
                <Input
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  placeholder="Sınırsız"
                  inputMode="numeric"
                  className="font-mono tabular-nums"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">
                  Müşteri başına sınır
                </span>
                <Input
                  value={perCustomer}
                  onChange={(e) => setPerCustomer(e.target.value)}
                  placeholder="Sınırsız"
                  inputMode="numeric"
                  className="font-mono tabular-nums"
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">
                  Başlangıç tarihi ve saati
                </span>
                <Input
                  type="datetime-local"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground-muted">
                  Bitiş tarihi ve saati
                </span>
                <Input
                  type="datetime-local"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-sunken/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Yalnızca ilk sipariş</p>
                  <p className="text-xs text-foreground-subtle">
                    Sadece ilk kez sipariş veren müşterilerde geçerlidir.
                  </p>
                </div>
                <Switch checked={firstOrderOnly} onCheckedChange={setFirstOrderOnly} />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-sunken/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Birleştirilebilir</p>
                  <p className="text-xs text-foreground-subtle">
                    Başka aktif kampanyalarla aynı sepette kullanılabilir.
                  </p>
                </div>
                <Switch checked={combinable} onCheckedChange={setCombinable} />
              </div>
            </div>
          </Card>

          {/* 03 Branch Scope — Spacious, zero inner scrollbar */}
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
                  03 · Şube kapsamı
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-foreground">
                  {branchIds.length === 0
                    ? 'Tüm şubelerde geçerli'
                    : `${branchIds.length} seçili şubede geçerli`}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="search"
                  value={branchQuery}
                  onChange={(e) => setBranchQuery(e.target.value)}
                  placeholder="Şube ara…"
                  className="h-8 w-44 text-xs"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setBranchIds(branches.map((b) => b.id))}
                  disabled={branches.length === 0}
                >
                  Tümünü seç
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setBranchIds([])}
                  disabled={branchIds.length === 0}
                >
                  Temizle
                </Button>
              </div>
            </div>

            {loadingBranches ? (
              <p className="text-sm text-foreground-muted">Şubeler yükleniyor…</p>
            ) : filteredBranches.length === 0 ? (
              <p className="text-sm text-foreground-muted">Eşleşen şube bulunamadı.</p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredBranches.map((branch) => {
                  const selected = branchIds.includes(branch.id);
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      onClick={() => toggleBranch(branch.id)}
                      aria-pressed={selected}
                      className={cn(
                        'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                        selected
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-surface-sunken/40 text-foreground-muted hover:border-border-strong hover:text-foreground',
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {branch.name}
                        </span>
                        {branch.code ? (
                          <span className="block font-mono text-xs text-foreground-subtle">
                            {branch.code}
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs',
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border-strong bg-surface-raised',
                        )}
                      >
                        {selected ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right Sticky Summary */}
        <aside className="space-y-4 xl:sticky xl:top-6">
          <Card className="p-5">
            <p className="font-mono text-xs font-semibold tracking-wider text-foreground-subtle uppercase">
              Kampanya özeti
            </p>
            <h3 className="mt-2 text-lg font-semibold text-foreground">
              {name.trim() || 'Yeni promosyon'}
            </h3>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-primary/40 bg-primary/12 px-2.5 py-1 font-mono text-sm font-semibold text-primary tabular-nums">
                {previewDiscount}
              </span>
              {code.trim() ? (
                <span className="rounded-lg border border-border bg-surface-sunken px-2.5 py-1 font-mono text-xs font-semibold text-foreground">
                  {code.trim().toUpperCase()}
                </span>
              ) : (
                <span className="rounded-lg border border-border bg-surface-sunken px-2.5 py-1 text-xs text-foreground-muted">
                  Otomatik / Kodsuz
                </span>
              )}
            </div>

            <dl className="mt-4 space-y-2.5 border-t border-border pt-4 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-foreground-muted">Tür</dt>
                <dd className="font-medium text-foreground">{promotionKindLabel(kind)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-foreground-muted">Asgari sepet</dt>
                <dd className="font-mono font-medium text-foreground tabular-nums">
                  {previewMinCart}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-foreground-muted">Şube kapsamı</dt>
                <dd className="font-medium text-foreground">
                  {branchIds.length === 0 ? 'Tüm şubeler' : `${branchIds.length} şube`}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-foreground-muted">İlk sipariş kısıtı</dt>
                <dd className="font-medium text-foreground">{firstOrderOnly ? 'Evet' : 'Hayır'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-foreground-muted">Birleştirme</dt>
                <dd className="font-medium text-foreground">{combinable ? 'Açık' : 'Kapalı'}</dd>
              </div>
            </dl>
          </Card>

          <div className="rounded-2xl border border-border bg-surface-sunken/50 p-4 text-xs leading-relaxed text-foreground-muted">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              <OpsIcon name="info" /> Önemli not
            </p>
            <p className="mt-1.5">
              Oluşturulan promosyonun indirim koşulları sonradan düzenlenemez; yalnızca aktif / pasif
              durumu değiştirilebilir.
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}
