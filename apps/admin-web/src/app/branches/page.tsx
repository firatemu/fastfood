'use client';

import { formatTryMinor } from '@fastfood/contracts';
import { adminPagePermission } from '@fastfood/domain-types';
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { z } from 'zod';

import { errorMessage, type LoadState } from '../../components/async-boundary';
import { BranchLocationPickerMap } from '../../components/maps/branch-location-picker-dynamic';
import { useBranchContext } from '../../components/ops/branch-context';
import { OpsIcon } from '../../components/ops/ops-icon';
import { useOpsSync } from '../../components/ops/ops-sync';
import { useOpsToast } from '../../components/ops/ops-toast';
import { hasStaffPermission, useStaffAccess } from '../../components/ops/staff-access-context';
import { CorporateDataTable } from '../../components/pilot/corporate-data-table';
import { sheet as styles } from '../../components/pilot/corporate-sheet-layout';
import {
  ColumnVisibilityMenu,
  ListPaginationFooter,
  ListSearchField,
  PilotListCard,
  PilotListPageHeader,
  PilotPage,
  SegmentedFilter,
} from '../../components/pilot/list-page-chrome';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent } from '../../components/ui/dialog';
import { EmptyState } from '../../components/ui/empty-state';
import { ErrorState } from '../../components/ui/error-state';
import { StatusBadge as UiStatusBadge } from '../../components/ui/status-badge';
import { createAdminClient } from '../../lib/api';
import { cn } from '../../lib/cn';
import {
  PROFILE_FIELDS,
  PROFILE_LIMITS,
  checkProfile,
  coordinateReadout,
  isHhMm,
  majorToMinor,
  parsePolygonGeoJson,
  weekdayLabel,
  type BranchDraft,
  type ProfileErrors,
  type ProfileField,
} from '../../lib/fulfillment-ops';
import {
  adminBranchSchema,
  adminBranchesSchema,
  branchCreateSchema,
  operatingHoursSchema,
  serviceAreasSchema,
  unknownDataSchema,
} from '../../lib/schemas';
import { useDeferredLoad } from '../../lib/use-deferred-load';

type Branch = z.infer<typeof adminBranchesSchema>['data'][number];
type Hour = z.infer<typeof operatingHoursSchema>['data'][number];
type Area = z.infer<typeof serviceAreasSchema>['data'][number];
type Dialog = { kind: 'create' } | { kind: 'edit'; branch: Branch } | null;
type Tab = 'profile' | 'hours' | 'coverage';
const PAGE_SIZES = [10, 20, 50];
const EMPTY_BRANCHES: Branch[] = [];

function compareMinor(left: string | undefined, right: string | undefined): number {
  const a = BigInt(left ?? '0');
  const b = BigInt(right ?? '0');
  return a < b ? -1 : a > b ? 1 : 0;
}

function acceptsOrders(branch: { isActive?: boolean; isAcceptingOrders?: boolean }): boolean {
  return branch.isActive !== false && branch.isAcceptingOrders !== false;
}

function minorToMajor(value: string | undefined): string {
  try {
    const minor = BigInt(value ?? '0');
    return `${minor / 100n},${(minor % 100n).toString().padStart(2, '0')}`;
  } catch {
    return '0,00';
  }
}

function freshDraft(): BranchDraft {
  return {
    code: '',
    name: '',
    address: '',
    latitude: '',
    longitude: '',
    phone: '',
    minOrder: '0,00',
    deliveryFee: '0,00',
    accepting: true,
  };
}
function draftOf(branch: Branch): BranchDraft {
  return {
    code: branch.code ?? '',
    name: branch.name,
    address: branch.addressLine ?? '',
    latitude: String(branch.latitude ?? ''),
    longitude: String(branch.longitude ?? ''),
    phone: branch.phone ?? '',
    minOrder: minorToMajor(branch.minOrderMinor),
    deliveryFee: minorToMajor(branch.deliveryFeeMinor),
    accepting: branch.isAcceptingOrders !== false,
  };
}
function completeHours(rows: Hour[]): Hour[] {
  const byDay = new Map(rows.map((row) => [row.dayOfWeek, row]));
  return Array.from(
    { length: 7 },
    (_, dayOfWeek) =>
      byDay.get(dayOfWeek) ?? { dayOfWeek, opensAt: '09:00', closesAt: '23:00', isClosed: false },
  );
}

export default function BranchesPage() {
  const branchContext = useBranchContext();
  const access = useStaffAccess();
  const canCreateBranch = hasStaffPermission(access, adminPagePermission('branch-list', 'create'));
  const canUpdateBranch = hasStaffPermission(access, adminPagePermission('branch-list', 'update'));
  const canCreateServiceArea = hasStaffPermission(
    access,
    adminPagePermission('service-areas', 'create'),
  );
  const { markStale, markSynced, registerRefresh } = useOpsSync();
  const toast = useOpsToast();
  const [state, setState] = useState<LoadState<Branch[]>>({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'paused'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'delivery' | 'pickup'>('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [tab, setTab] = useState<Tab>('profile');
  const [draft, setDraft] = useState<BranchDraft>(freshDraft);
  const [detail, setDetail] = useState<Branch | null>(null);
  const [hours, setHours] = useState<Hour[] | null>(null);
  const [areas, setAreas] = useState<Area[] | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [areasError, setAreasError] = useState<string | null>(null);
  const [areaFormOpen, setAreaFormOpen] = useState(false);
  const [areaName, setAreaName] = useState('');
  const [areaPriority, setAreaPriority] = useState('0');
  const [areaPolygon, setAreaPolygon] = useState('');
  const [confirmPause, setConfirmPause] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ProfileErrors>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const requestId = useRef(0);
  const [createMapFocus, setCreateMapFocus] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  function syncMapToDraft(latStr: string, lngStr: string) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      Number.isFinite(lat) &&
      lat >= -90 &&
      lat <= 90 &&
      Number.isFinite(lng) &&
      lng >= -180 &&
      lng <= 180
    ) {
      setCreateMapFocus({ latitude: lat, longitude: lng });
    }
  }

  const load = useCallback(async () => {
    setState((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    try {
      const response = await createAdminClient().request({
        path: 'admin/branches',
        schema: adminBranchesSchema,
      });
      setState(
        response.data.length ? { status: 'ready', data: response.data } : { status: 'empty' },
      );
      markSynced();
    } catch (error) {
      setState({ status: 'error', error });
      markStale();
    }
  }, [markStale, markSynced]);
  useEffect(() => {
    registerRefresh(() => void load());
    return () => registerRefresh(null);
  }, [load, registerRefresh]);
  useDeferredLoad(() => void load(), [load]);

  useEffect(() => {
    if (!columnMenuOpen) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target))
        setColumnMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setColumnMenuOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [columnMenuOpen]);
  useEffect(() => {
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        requestId.current += 1;
        setDialog(null);
        setConfirmPause(false);
        window.requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    document.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', escape);
    };
  }, [dialog, busy]);

  const branches = state.status === 'ready' ? state.data : EMPTY_BRANCHES;
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr-TR');
    return branches.filter((branch) => {
      if (statusFilter === 'open' && !acceptsOrders(branch)) return false;
      if (statusFilter === 'paused' && acceptsOrders(branch)) return false;
      if (modeFilter === 'delivery' && branch.deliveryEnabled === false) return false;
      if (modeFilter === 'pickup' && branch.pickupEnabled === false) return false;
      return (
        !needle ||
        [branch.name, branch.code ?? '', branch.addressLine ?? '', branch.phone ?? ''].some(
          (value) => value.toLocaleLowerCase('tr-TR').includes(needle),
        )
      );
    });
  }, [branches, query, statusFilter, modeFilter]);

  const openCreate = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) triggerRef.current = document.activeElement;
    setDraft(freshDraft());
    setTab('profile');
    setConfirmPause(false);
    setFieldErrors({});
    setSubmitAttempted(false);
    setDialog({ kind: 'create' });
  }, []);
  const openEdit = useCallback(async (branch: Branch) => {
    if (document.activeElement instanceof HTMLElement) triggerRef.current = document.activeElement;
    const currentRequest = ++requestId.current;
    setDraft(draftOf(branch));
    setDetail(null);
    setHours(null);
    setAreas(null);
    setDetailError(null);
    setHoursError(null);
    setAreasError(null);
    setConfirmPause(false);
    setAreaFormOpen(false);
    setTab('profile');
    setFieldErrors({});
    setSubmitAttempted(false);
    setDialog({ kind: 'edit', branch });
    const client = createAdminClient();
    const [profile, schedule, coverage] = await Promise.allSettled([
      client.request({ path: `admin/branches/${branch.id}`, schema: adminBranchSchema }),
      client.request({
        path: `admin/branches/${branch.id}/operating-hours`,
        schema: operatingHoursSchema,
      }),
      client.request({
        path: `admin/branches/${branch.id}/service-areas`,
        schema: serviceAreasSchema,
      }),
    ]);
    if (currentRequest !== requestId.current) return;
    if (profile.status === 'fulfilled') {
      setDetail(profile.value.data);
      setDraft(draftOf(profile.value.data));
    } else setDetailError(errorMessage(profile.reason));
    if (schedule.status === 'fulfilled') setHours(completeHours(schedule.value.data));
    else setHoursError(errorMessage(schedule.reason));
    if (coverage.status === 'fulfilled') setAreas(coverage.value.data);
    else setAreasError(errorMessage(coverage.reason));
  }, []);
  function closeDialog() {
    if (busy) return;
    requestId.current += 1;
    setDialog(null);
    setConfirmPause(false);
    setFieldErrors({});
    setSubmitAttempted(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }

  const profileMode: 'create' | 'edit' = dialog?.kind === 'edit' ? 'edit' : 'create';
  const minOrderMinor = majorToMinor(draft.minOrder);
  const deliveryFeeMinor = majorToMinor(draft.deliveryFee);
  const profileSummary = useMemo(() => {
    const result = checkProfile(draft, profileMode);
    return {
      result,
      coordinate: coordinateReadout(draft, profileMode),
      missing: PROFILE_FIELDS.filter((field) => result.errors[field]).length,
    };
  }, [draft, profileMode]);
  const coordinateErrorId = fieldErrors.latitude
    ? 'branch-error-latitude'
    : fieldErrors.longitude
      ? 'branch-error-longitude'
      : undefined;

  function updateField(field: ProfileField, value: string) {
    const next = { ...draft, [field]: value };
    setDraft(next);
    if (!submitAttempted) return;
    const { errors } = checkProfile(next, profileMode);
    setFieldErrors((current) => ({ ...current, [field]: errors[field] }));
  }

  async function saveProfile(confirmed = false) {
    if (!dialog) return;
    const creating = dialog.kind === 'create';
    if (creating ? !canCreateBranch : !canUpdateBranch) return;
    setSubmitAttempted(true);
    const result = checkProfile(draft, creating ? 'create' : 'edit');
    setFieldErrors(result.errors);
    if (!result.ok) {
      const firstMessage = result.errors[result.firstInvalid];
      if (firstMessage) toast.error(firstMessage);
      document.getElementById('branch-field-' + result.firstInvalid)?.focus();
      return;
    }
    if (!creating && detail?.isAcceptingOrders !== false && !draft.accepting && !confirmed) {
      setConfirmPause(true);
      return;
    }
    const { values } = result;
    setBusy(true);
    try {
      await createAdminClient().request({
        method: creating ? 'POST' : 'PATCH',
        path: creating ? 'admin/branches' : 'admin/branches/' + dialog.branch.id,
        body: creating
          ? {
              code: values.code,
              name: values.name,
              addressLine: values.addressLine,
              latitude: values.latitude,
              longitude: values.longitude,
              ...(values.phone ? { phone: values.phone } : {}),
              minOrderMinor: values.minOrderMinor,
              deliveryFeeMinor: values.deliveryFeeMinor,
            }
          : {
              name: values.name,
              addressLine: values.addressLine,
              latitude: values.latitude,
              longitude: values.longitude,
              phone: values.phone || null,
              isAcceptingOrders: draft.accepting,
              minOrderMinor: values.minOrderMinor,
              deliveryFeeMinor: values.deliveryFeeMinor,
            },
        schema: creating ? branchCreateSchema : adminBranchSchema,
      });
      await load();
      toast.success(creating ? 'Yeni şube oluşturuldu.' : 'Şube bilgileri güncellendi.');
      requestId.current += 1;
      setDialog(null);
      setConfirmPause(false);
      setSubmitAttempted(false);
      setFieldErrors({});
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void saveProfile();
  }
  async function saveHours() {
    if (dialog?.kind !== 'edit' || !hours) return;
    if (!canUpdateBranch) return;
    if (hours.some((hour) => !isHhMm(hour.opensAt) || !isHhMm(hour.closesAt))) {
      toast.error('Geçerli başlangıç ve bitiş saatleri girin.');
      return;
    }
    setBusy(true);
    try {
      await createAdminClient().request({
        method: 'PUT',
        path: `admin/branches/${dialog.branch.id}/operating-hours`,
        body: {
          hours: hours.map(({ dayOfWeek, opensAt, closesAt, isClosed }) => ({
            dayOfWeek,
            opensAt,
            closesAt,
            isClosed,
          })),
        },
        schema: operatingHoursSchema,
      });
      toast.success(`${dialog.branch.name} çalışma saatleri kaydedildi.`);
      requestId.current += 1;
      setDialog(null);
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function addArea(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialog?.kind !== 'edit') return;
    if (!canCreateServiceArea) return;
    const polygon = parsePolygonGeoJson(areaPolygon),
      priority = Number(areaPriority);
    if (!areaName.trim() || areaName.trim().length > 128 || !polygon) {
      toast.error('Alan adı ve Polygon/MultiPolygon biçiminde GeoJSON gerekli.');
      return;
    }
    if (!Number.isInteger(priority) || priority < 0) {
      toast.error('Öncelik sıfır veya daha büyük tam sayı olmalı.');
      return;
    }
    setBusy(true);
    try {
      const client = createAdminClient();
      await client.request({
        method: 'POST',
        path: `admin/branches/${dialog.branch.id}/service-areas`,
        body: { name: areaName.trim(), polygonGeoJson: polygon, priority },
        schema: unknownDataSchema,
      });
      const result = await client.request({
        path: `admin/branches/${dialog.branch.id}/service-areas`,
        schema: serviceAreasSchema,
      });
      setAreas(result.data);
      setAreaName('');
      setAreaFormOpen(false);
      toast.success('Hizmet bölgesi eklendi.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  function changeHour(dayOfWeek: number, patch: Partial<Hour>) {
    setHours(
      (current) =>
        current?.map((hour) => (hour.dayOfWeek === dayOfWeek ? { ...hour, ...patch } : hour)) ??
        null,
    );
  }

  const columns = useMemo<ColumnDef<Branch>[]>(
    () => [
      {
        id: 'name',
        accessorFn: (row) => row.name,
        header: 'Şube',
        enableHiding: false,
        sortingFn: (a, b) => a.original.name.localeCompare(b.original.name, 'tr'),
        cell: ({ row }) => (
          <button
            className="flex w-full items-center gap-3 text-left"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              void openEdit(row.original);
            }}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <OpsIcon name="storefront" />
            </span>
            <span className="min-w-0">
              <strong className="block truncate">{row.original.name}</strong>
              <small className="text-xs text-foreground-muted">
                {row.original.code ?? 'Kod yok'}
                {row.original.isActive === false ? ' · PASİF KAYIT' : ''}
              </small>
            </span>
          </button>
        ),
      },
      {
        id: 'address',
        accessorFn: (row) => row.addressLine ?? '',
        header: 'Konum',
        cell: ({ row }) => (
          <span className="block max-w-[12rem] truncate text-sm" title={row.original.addressLine}>
            {row.original.addressLine || '—'}
          </span>
        ),
      },
      {
        id: 'status',
        accessorFn: (row) => (acceptsOrders(row) ? 1 : 0),
        header: 'Sipariş alımı',
        cell: ({ row }) => (
          <UiStatusBadge
            tone={
              row.original.isActive === false
                ? 'neutral'
                : acceptsOrders(row.original)
                  ? 'success'
                  : 'warning'
            }
          >
            {row.original.isActive === false
              ? 'Kayıt pasif'
              : acceptsOrders(row.original)
                ? 'Açık'
                : 'Duraklatıldı'}
          </UiStatusBadge>
        ),
      },
      {
        id: 'administrator',
        accessorFn: (row) => row.administrator?.displayName ?? row.administrator?.status ?? '',
        header: 'Şube yöneticisi',
        cell: ({ row }) => {
          const administrator = row.original.administrator;
          const active = administrator?.status === 'ACTIVE';
          return (
            <span className={cn('flex items-center gap-2 text-sm', !active && 'text-foreground-muted')}>
              <span className={cn('size-2 rounded-full', active ? 'bg-success' : 'bg-warning')} />
              <span>
                {administrator
                  ? `${administrator.displayName || 'Ad belirtilmemiş'}${active ? '' : ' · Davet bekliyor'}`
                  : 'Atanmadı · Kullanıcılardan davet edin'}
              </span>
            </span>
          );
        },
      },
      {
        id: 'channels',
        accessorFn: (row) =>
          `${row.deliveryEnabled !== false ? 1 : 0}${row.pickupEnabled !== false ? 1 : 0}`,
        header: 'Kanallar',
        cell: ({ row }) => (
          <span className="flex flex-wrap gap-2 text-xs font-medium">
            <span className={row.original.deliveryEnabled === false ? 'text-foreground-subtle line-through' : undefined}>
              Teslimat
            </span>
            <span className={row.original.pickupEnabled === false ? 'text-foreground-subtle line-through' : undefined}>
              Gel-al
            </span>
          </span>
        ),
      },
      {
        id: 'minOrder',
        accessorFn: (row) => row.minOrderMinor ?? '0',
        header: 'Min. sipariş',
        sortingFn: (a, b) => compareMinor(a.original.minOrderMinor, b.original.minOrderMinor),
        cell: ({ row }) => (
          <span className="font-mono text-sm tabular-nums">{formatTryMinor(row.original.minOrderMinor ?? '0')}</span>
        ),
      },
      {
        id: 'deliveryFee',
        accessorFn: (row) => row.deliveryFeeMinor ?? '0',
        header: 'Teslimat ücreti',
        sortingFn: (a, b) => compareMinor(a.original.deliveryFeeMinor, b.original.deliveryFeeMinor),
        cell: ({ row }) => (
          <span className="font-mono text-sm tabular-nums">
            {formatTryMinor(row.original.deliveryFeeMinor ?? '0')}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'İşlem',
        enableHiding: false,
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              void openEdit(row.original);
            }}
          >
            Düzenle <OpsIcon name="arrow_outward" />
          </Button>
        ),
      },
    ],
    [openEdit],
  );
  // TanStack returns a stateful table instance that React Compiler intentionally skips memoizing.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, pagination, columnVisibility },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const columnItems = table
    .getAllLeafColumns()
    .filter((column) => column.getCanHide())
    .map((column) => ({
      id: column.id,
      label: String(column.columnDef.header),
      visible: column.getIsVisible(),
      onChange: column.getToggleVisibilityHandler(),
    }));

  const selected = dialog?.kind === 'edit' ? (detail ?? dialog.branch) : null;

  const drawerTitle =
    dialog?.kind === 'create' ? 'Yeni şube oluştur' : (selected?.name ?? 'Şube düzenle');
  const drawerDescription =
    dialog?.kind === 'create'
      ? 'Şubenin kimliğini, konumunu ve ücretlerini tanımlayın.'
      : 'Şube ayarları, çalışma saatleri ve hizmet bölgesi.';

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Şubeler"
        description="Konum, sipariş alımı ve hizmet kapsamını tek yerden yönetin."
        actions={
          canCreateBranch ? (
            <Button type="button" onClick={openCreate}>
              <OpsIcon name="add" /> Yeni şube
            </Button>
          ) : undefined
        }
      />
      <PilotListCard
        title="Şube portföyü"
        description={`${branches.length} şube kayıtlı`}
        toolbar={
          <>
            <ListSearchField
              value={query}
              onChange={(value) => {
                setQuery(value);
                table.setPageIndex(0);
              }}
              placeholder="Şube, kod veya adres ara"
              ariaLabel="Şubelerde ara"
              onClear={() => {
                setQuery('');
                table.setPageIndex(0);
              }}
            />
            <ColumnVisibilityMenu
              open={columnMenuOpen}
              onToggle={() => setColumnMenuOpen((open) => !open)}
              menuRef={menuRef}
              items={columnItems}
            />
            <Button type="button" variant="secondary" size="sm" onClick={() => void load()} aria-label="Şubeleri yenile">
              <OpsIcon name="refresh" />
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedFilter
            value={statusFilter}
            ariaLabel="Sipariş alımı filtresi"
            onChange={(value) => {
              setStatusFilter(value);
              table.setPageIndex(0);
            }}
            options={[
              { value: 'all', label: 'Tümü', hint: String(branches.length) },
              {
                value: 'open',
                label: 'Sipariş alıyor',
                hint: String(branches.filter(acceptsOrders).length),
              },
              {
                value: 'paused',
                label: 'Sipariş almıyor',
                hint: String(branches.filter((branch) => !acceptsOrders(branch)).length),
              },
            ]}
          />
          <label className="flex items-center gap-2 text-sm text-foreground-muted">
            Kanal
            <select
              className="rounded-md border border-border bg-surface px-2 py-1"
              value={modeFilter}
              onChange={(event) => {
                setModeFilter(event.target.value as typeof modeFilter);
                table.setPageIndex(0);
              }}
            >
              <option value="all">Tüm kanallar</option>
              <option value="delivery">Teslimat</option>
              <option value="pickup">Gel-al</option>
            </select>
          </label>
        </div>

        {state.status === 'loading' ? (
          <EmptyState title="Şubeler yükleniyor" description="Güncel kayıtlar getiriliyor." />
        ) : state.status === 'error' ? (
          <ErrorState title="Şubeler alınamadı" message={errorMessage(state.error)} onRetry={() => void load()} />
        ) : state.status === 'empty' ? (
          <EmptyState
            title="Henüz şube yok"
            description="İlk şubeyi oluşturarak operasyonu başlatın."
            action={
              canCreateBranch ? (
                <Button type="button" onClick={openCreate}>
                  Şube oluştur
                </Button>
              ) : undefined
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Sonuç bulunamadı"
            description="Aramayı veya filtreleri değiştirin."
            action={
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                  setModeFilter('all');
                  table.setPageIndex(0);
                }}
              >
                Filtreleri temizle
              </Button>
            }
          />
        ) : (
          <CorporateDataTable
            table={table}
            ariaLabel="Şubeler veri tablosu"
            onRowClick={(branch) => void openEdit(branch)}
            rowClassName={(branch) => (branch.isActive === false ? 'opacity-60' : undefined)}
          />
        )}

        {state.status === 'ready' && filtered.length > 0 ? (
          <ListPaginationFooter
            summary={`${pagination.pageIndex * pagination.pageSize + 1}–${Math.min(
              (pagination.pageIndex + 1) * pagination.pageSize,
              filtered.length,
            )} / ${filtered.length} şube`}
            pageSize={pagination.pageSize}
            pageSizes={PAGE_SIZES}
            onPageSizeChange={(size) => table.setPageSize(size)}
            pageIndex={pagination.pageIndex}
            pageCount={table.getPageCount()}
            onPrevious={() => table.previousPage()}
            onNext={() => table.nextPage()}
            canPrevious={table.getCanPreviousPage()}
            canNext={table.getCanNextPage()}
          />
        ) : null}
      </PilotListCard>
      <Dialog
        open={Boolean(dialog)}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        {dialog ? (
          <DialogContent
            size="sheet"
            hideTitle
            title={drawerTitle}
            description={drawerDescription}
            className="gap-0 p-0"
            footer={
              <footer className="flex flex-wrap items-center justify-between gap-3 text-xs font-medium uppercase tracking-wide text-foreground-subtle">
                <span>{dialog.kind === 'create' ? 'YENİ ŞUBE' : (selected?.code ?? 'ŞUBE')}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="secondary" onClick={closeDialog} disabled={busy}>
                    Kapat
                  </Button>
                  {(
                    dialog.kind === 'create' ? canCreateBranch : tab === 'profile' && canUpdateBranch
                  ) ? (
                    <Button
                      type="submit"
                      form="branch-profile-form"
                      disabled={busy || Boolean(detailError) || (dialog.kind === 'edit' && !detail)}
                    >
                      {busy
                        ? 'Kaydediliyor…'
                        : dialog.kind === 'create'
                          ? 'Şubeyi oluştur'
                          : 'Değişiklikleri kaydet'}
                    </Button>
                  ) : tab === 'hours' && canUpdateBranch ? (
                    <Button type="button" onClick={() => void saveHours()} disabled={busy || !hours}>
                      {busy ? 'Kaydediliyor…' : 'Saatleri kaydet'}
                    </Button>
                  ) : null}
                </div>
              </footer>
            }
          >
          <section
            className={styles.dialog}
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="branch-dialog-title"
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return;
              const focusable = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>(
                  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]',
                ),
              ).filter((element) => element.tabIndex >= 0);
              const first = focusable[0],
                last = focusable[focusable.length - 1];
              if (
                event.shiftKey &&
                (document.activeElement === first || document.activeElement === event.currentTarget)
              ) {
                event.preventDefault();
                last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
              }
            }}
          >
            <header className={styles.dialogHeader}>
              <span className={styles.dialogGlyph}>
                <OpsIcon name={dialog.kind === 'create' ? 'add_business' : 'storefront'} />
              </span>
              <div>
                <span className={styles.eyebrow}>
                  {dialog.kind === 'create'
                    ? 'YENİ OPERASYON NOKTASI'
                    : `ŞUBE / ${selected?.code ?? ''}`}
                </span>
                <h2 id="branch-dialog-title">
                  {dialog.kind === 'create' ? 'Yeni şube oluştur' : selected?.name}
                </h2>
                <p>
                  {dialog.kind === 'create'
                    ? 'Şubenin kimliğini, konumunu ve ücretlerini tanımlayın.'
                    : 'Şube ayarları, çalışma saatleri ve hizmet bölgesi.'}
                </p>
              </div>
              <button
                className={styles.closeButton}
                type="button"
                onClick={closeDialog}
                disabled={busy}
                aria-label="Pencereyi kapat"
              >
                ×
              </button>
            </header>
            {dialog.kind === 'edit' ? (
              <div
                className={styles.dialogTabs}
                role="tablist"
                aria-label="Şube bölümleri"
                onKeyDown={(event) => {
                  const tabs: Tab[] = ['profile', 'hours', 'coverage'];
                  const index = tabs.indexOf(tab);
                  const next =
                    event.key === 'ArrowRight'
                      ? tabs[(index + 1) % tabs.length]
                      : event.key === 'ArrowLeft'
                        ? tabs[(index + tabs.length - 1) % tabs.length]
                        : event.key === 'Home'
                          ? tabs[0]
                          : event.key === 'End'
                            ? tabs[2]
                            : null;
                  if (!next) return;
                  event.preventDefault();
                  setTab(next);
                  window.requestAnimationFrame(() =>
                    document.getElementById(`branch-tab-${next}`)?.focus(),
                  );
                }}
              >
                {(
                  [
                    ['profile', 'edit_note', 'Bilgiler'],
                    ['hours', 'schedule', 'Çalışma saatleri'],
                    ['coverage', 'near_me', 'Hizmet kapsamı'],
                  ] as const
                ).map(([value, icon, label]) => (
                  <button
                    id={`branch-tab-${value}`}
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={tab === value}
                    aria-controls="branch-dialog-panel"
                    tabIndex={tab === value ? 0 : -1}
                    className={tab === value ? styles.dialogTabActive : styles.dialogTab}
                    onClick={() => {
                      setTab(value);
                    }}
                  >
                    <OpsIcon name={icon} /> {label}
                  </button>
                ))}
              </div>
            ) : null}
            <div
              className={styles.dialogBody}
              id="branch-dialog-panel"
              role={dialog.kind === 'edit' ? 'tabpanel' : undefined}
              aria-labelledby={dialog.kind === 'edit' ? `branch-tab-${tab}` : undefined}
            >
              {dialog.kind === 'edit' && tab === 'profile' && !detail && !detailError ? (
                <div className={styles.relationEmpty} role="status">
                  Güncel şube bilgileri yükleniyor…
                </div>
              ) : dialog.kind === 'create' || tab === 'profile' ? (
                <form id="branch-profile-form" onSubmit={submitProfile} noValidate>
                  {detailError ? (
                    <p className={styles.inlineWarning}>
                      Güncel şube bilgileri alınamadı: {detailError}. Kaydetmeden önce yeniden açın.
                    </p>
                  ) : null}
                  <div className={styles.profileLayout}>
                    <div className={styles.profileSections}>
                      <section className={styles.formSection}>
                        <header className={styles.formSectionHead}>
                          <span className={styles.formSectionIcon}>
                            <OpsIcon name="badge" />
                          </span>
                          <span>
                            <span className={styles.eyebrow}>KİMLİK</span>
                            <strong>Ad ve sistem kodu</strong>
                          </span>
                        </header>
                        <div className={styles.formGrid}>
                          <label className={styles.field}>
                            <span>
                              Şube adı <b>*</b>
                              <small className={styles.fieldCounter}>
                                {draft.name.length}/{PROFILE_LIMITS.name}
                              </small>
                            </span>
                            <input
                              id="branch-field-name"
                              value={draft.name}
                              onChange={(event) => updateField('name', event.target.value)}
                              maxLength={PROFILE_LIMITS.name}
                              required
                              placeholder="Örn. Kadıköy Merkez"
                              aria-invalid={Boolean(fieldErrors.name)}
                              aria-describedby={fieldErrors.name ? 'branch-error-name' : undefined}
                            />
                            {fieldErrors.name ? (
                              <small className={styles.fieldError} id="branch-error-name">
                                <OpsIcon name="error" />
                                {fieldErrors.name}
                              </small>
                            ) : null}
                          </label>
                          <label className={styles.field}>
                            <span>
                              Şube kodu <b>*</b>
                              {profileMode === 'edit' ? (
                                <small>Değiştirilemez</small>
                              ) : (
                                <small className={styles.fieldCounter}>
                                  {draft.code.length}/{PROFILE_LIMITS.code}
                                </small>
                              )}
                            </span>
                            <input
                              id="branch-field-code"
                              value={draft.code}
                              onChange={(event) => updateField('code', event.target.value)}
                              maxLength={PROFILE_LIMITS.code}
                              readOnly={profileMode === 'edit'}
                              required
                              placeholder="KADIKOY-01"
                              aria-invalid={Boolean(fieldErrors.code)}
                              aria-describedby={fieldErrors.code ? 'branch-error-code' : undefined}
                            />
                            {fieldErrors.code ? (
                              <small className={styles.fieldError} id="branch-error-code">
                                <OpsIcon name="error" />
                                {fieldErrors.code}
                              </small>
                            ) : null}
                          </label>
                        </div>
                      </section>

                      <section className={styles.formSection}>
                        <header className={styles.formSectionHead}>
                          <span className={styles.formSectionIcon}>
                            <OpsIcon name="my_location" />
                          </span>
                          <span>
                            <span className={styles.eyebrow}>KONUM VE İLETİŞİM</span>
                            <strong>Adres, koordinat ve telefon</strong>
                          </span>
                        </header>
                        <div className={styles.formGrid}>
                          <label className={`${styles.field} ${styles.fieldWide}`}>
                            <span>
                              Adres <b>*</b>
                              <small className={styles.fieldCounter}>
                                {draft.address.trim().length}/{PROFILE_LIMITS.address}
                              </small>
                            </span>
                            <textarea
                              id="branch-field-address"
                              value={draft.address}
                              onChange={(event) => updateField('address', event.target.value)}
                              maxLength={PROFILE_LIMITS.address}
                              rows={2}
                              required
                              placeholder="Açık adres"
                              aria-invalid={Boolean(fieldErrors.address)}
                              aria-describedby={
                                fieldErrors.address ? 'branch-error-address' : undefined
                              }
                            />
                            {fieldErrors.address ? (
                              <small className={styles.fieldError} id="branch-error-address">
                                <OpsIcon name="error" />
                                {fieldErrors.address}
                              </small>
                            ) : null}
                          </label>
                          <div className={`${styles.field} ${styles.fieldWide}`}>
                            <span>
                              Koordinat <b>*</b>
                              <small>WGS84 derece (Haritadan Seçilebilir)</small>
                            </span>
                            <div className={styles.coordinatePair}>
                              <label className={styles.coordinateSlot}>
                                Enlem
                                <input
                                  id="branch-field-latitude"
                                  value={draft.latitude}
                                  onChange={(event) => updateField('latitude', event.target.value)}
                                  inputMode="decimal"
                                  required
                                  placeholder="41.0082"
                                  aria-invalid={Boolean(fieldErrors.latitude)}
                                  aria-describedby={coordinateErrorId}
                                />
                              </label>
                              <label className={styles.coordinateSlot}>
                                Boylam
                                <input
                                  id="branch-field-longitude"
                                  value={draft.longitude}
                                  onChange={(event) => updateField('longitude', event.target.value)}
                                  inputMode="decimal"
                                  required
                                  placeholder="28.9784"
                                  aria-invalid={Boolean(fieldErrors.longitude)}
                                  aria-describedby={coordinateErrorId}
                                />
                              </label>
                            </div>
                            <small
                              className={
                                profileSummary.coordinate.ok
                                  ? styles.coordinateOk
                                  : styles.fieldError
                              }
                              id={coordinateErrorId}
                            >
                              {profileSummary.coordinate.ok ? (
                                <OpsIcon name="check_circle" />
                              ) : (
                                <OpsIcon name="error" />
                              )}
                              {profileSummary.coordinate.text}
                            </small>

                            {/* Interactive Map Location Picker Embed */}
                            <div
                              style={{
                                marginTop: '10px',
                                position: 'relative',
                                width: '100%',
                                height: '260px',
                                borderRadius: '8px',
                                overflow: 'hidden',
                                border: '1px solid var(--ff-keyline, #30363d)',
                                background: '#0d1117',
                              }}
                            >
                              <BranchLocationPickerMap
                                latitude={Number(draft.latitude) || 39}
                                longitude={Number(draft.longitude) || 35}
                                focus={createMapFocus}
                                onLocationSelected={(lat, lng) => {
                                  setDraft((current) => ({
                                    ...current,
                                    latitude: lat.toFixed(6),
                                    longitude: lng.toFixed(6),
                                  }));
                                  setFieldErrors((current) => ({
                                    ...current,
                                    latitude: undefined,
                                    longitude: undefined,
                                  }));
                                }}
                              />
                            </div>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginTop: '6px',
                                flexWrap: 'wrap',
                                gap: '6px',
                              }}
                            >
                              <small
                                style={{ color: 'var(--ff-on-surface-variant)', fontSize: '11px' }}
                              >
                                📍 Haritada bir noktaya tıklayarak veya pini sürükleyerek şube
                                konumunu güncelleyebilirsiniz.
                              </small>
                              <button
                                type="button"
                                className={styles.toolButton}
                                style={{ fontSize: '11px', padding: '3px 10px', height: 'auto' }}
                                onClick={() => syncMapToDraft(draft.latitude, draft.longitude)}
                              >
                                <OpsIcon name="my_location" /> Haritada Odakla
                              </button>
                            </div>
                          </div>
                          <label className={styles.field}>
                            <span>
                              Telefon <small>İsteğe bağlı</small>
                            </span>
                            <input
                              id="branch-field-phone"
                              value={draft.phone}
                              onChange={(event) => updateField('phone', event.target.value)}
                              type="tel"
                              placeholder="+905551112233"
                              aria-invalid={Boolean(fieldErrors.phone)}
                              aria-describedby={
                                fieldErrors.phone ? 'branch-error-phone' : undefined
                              }
                            />
                            {fieldErrors.phone ? (
                              <small className={styles.fieldError} id="branch-error-phone">
                                <OpsIcon name="error" />
                                {fieldErrors.phone}
                              </small>
                            ) : (
                              <small>Ülke koduyla, örnek: +905551112233</small>
                            )}
                          </label>
                        </div>
                      </section>

                      <section className={styles.formSection}>
                        <header className={styles.formSectionHead}>
                          <span className={styles.formSectionIcon}>
                            <OpsIcon name="payments" />
                          </span>
                          <span>
                            <span className={styles.eyebrow}>SİPARİŞ ÜCRETLERİ</span>
                            <strong>Min. sipariş ve teslimat bedeli</strong>
                          </span>
                        </header>
                        <div className={styles.formGrid}>
                          <label className={styles.field}>
                            <span>
                              Min. sipariş <b>*</b> <small>₺</small>
                            </span>
                            <input
                              id="branch-field-minOrder"
                              value={draft.minOrder}
                              onChange={(event) => updateField('minOrder', event.target.value)}
                              inputMode="decimal"
                              placeholder="0,00"
                              required
                              aria-invalid={Boolean(fieldErrors.minOrder)}
                              aria-describedby={
                                fieldErrors.minOrder ? 'branch-error-minOrder' : undefined
                              }
                            />
                            {fieldErrors.minOrder ? (
                              <small className={styles.fieldError} id="branch-error-minOrder">
                                <OpsIcon name="error" />
                                {fieldErrors.minOrder}
                              </small>
                            ) : (
                              <small>{minOrderMinor} kuruş olarak gönderilir</small>
                            )}
                          </label>
                          <label className={styles.field}>
                            <span>
                              Teslimat ücreti <b>*</b> <small>₺</small>
                            </span>
                            <input
                              id="branch-field-deliveryFee"
                              value={draft.deliveryFee}
                              onChange={(event) => updateField('deliveryFee', event.target.value)}
                              inputMode="decimal"
                              placeholder="0,00"
                              required
                              aria-invalid={Boolean(fieldErrors.deliveryFee)}
                              aria-describedby={
                                fieldErrors.deliveryFee ? 'branch-error-deliveryFee' : undefined
                              }
                            />
                            {fieldErrors.deliveryFee ? (
                              <small className={styles.fieldError} id="branch-error-deliveryFee">
                                <OpsIcon name="error" />
                                {fieldErrors.deliveryFee}
                              </small>
                            ) : (
                              <small>{deliveryFeeMinor} kuruş olarak gönderilir</small>
                            )}
                          </label>
                        </div>
                      </section>

                      {profileMode === 'edit' ? (
                        <section className={styles.formSection}>
                          <header className={styles.formSectionHead}>
                            <span className={styles.formSectionIcon}>
                              <OpsIcon name="toggle_on" />
                            </span>
                            <span>
                              <span className={styles.eyebrow}>SİPARİŞ ALIMI</span>
                              <strong>Şubenin sipariş kabul durumu</strong>
                            </span>
                          </header>
                          <label className={styles.statusControl}>
                            <span className={styles.statusControlIcon}>
                              <OpsIcon name="receipt_long" />
                            </span>
                            <span>
                              <strong>Sipariş alımı</strong>
                              <small>
                                {selected?.isActive === false
                                  ? 'Kayıt pasif; sipariş alımı kullanılamıyor'
                                  : draft.accepting
                                    ? 'Şube sipariş kabul ediyor'
                                    : 'Şube sipariş kabul etmiyor'}
                              </small>
                            </span>
                            <input
                              type="checkbox"
                              checked={draft.accepting}
                              onChange={(event) => {
                                setDraft((current) => ({
                                  ...current,
                                  accepting: event.target.checked,
                                }));
                                setConfirmPause(false);
                              }}
                            />
                          </label>
                        </section>
                      ) : null}
                    </div>

                    <aside className={styles.summaryRail} aria-label="Şube özeti">
                      <span className={styles.summaryTitle}>ÖZET</span>
                      <dl className={styles.summaryList}>
                        <div className={styles.summaryRow}>
                          <dt>Ad</dt>
                          <dd className={draft.name.trim() ? undefined : styles.summaryMissing}>
                            {draft.name.trim() || '—'}
                          </dd>
                        </div>
                        <div className={styles.summaryRow}>
                          <dt>Kod</dt>
                          <dd
                            className={
                              draft.code.trim() ? styles.summaryCode : styles.summaryMissing
                            }
                          >
                            {draft.code.trim() || '—'}
                          </dd>
                        </div>
                        <div className={styles.summaryRow}>
                          <dt>Min. sipariş</dt>
                          <dd
                            className={minOrderMinor === null ? styles.summaryMissing : undefined}
                          >
                            {minOrderMinor === null ? '—' : formatTryMinor(minOrderMinor)}
                          </dd>
                        </div>
                        <div className={styles.summaryRow}>
                          <dt>Teslimat</dt>
                          <dd
                            className={
                              deliveryFeeMinor === null ? styles.summaryMissing : undefined
                            }
                          >
                            {deliveryFeeMinor === null ? '—' : formatTryMinor(deliveryFeeMinor)}
                          </dd>
                        </div>
                      </dl>
                      <p
                        className={
                          profileSummary.missing === 0 ? styles.summaryReady : styles.summaryBlocked
                        }
                        role="status"
                      >
                        <OpsIcon name={profileSummary.missing === 0 ? 'check_circle' : 'error'} />
                        {profileSummary.missing === 0
                          ? 'Zorunlu alanlar tamam.'
                          : profileSummary.missing + ' alan eksik'}
                      </p>
                      {profileMode === 'create' ? (
                        <p className={styles.summaryNote}>
                          Şube oluşturulduktan sonra çalışma saatleri ve hizmet bölgeleri şube
                          kaydından tanımlanır.
                        </p>
                      ) : null}
                    </aside>
                  </div>
                  {confirmPause && canUpdateBranch ? (
                    <div className={styles.confirmBox}>
                      <OpsIcon name="warning" />
                      <div>
                        <strong>Sipariş alımını durdur</strong>
                        <p>Bu şube yeni sipariş kabul etmeyecek. Mevcut siparişler etkilenmez.</p>
                      </div>
                      <button type="button" onClick={() => void saveProfile(true)} disabled={busy}>
                        Evet, kaydet
                      </button>
                    </div>
                  ) : null}
                </form>
              ) : tab === 'hours' ? (
                <div>
                  <div className={styles.sectionHeading}>
                    <span>OPERASYON TAKVİMİ</span>
                    <h3>Haftalık çalışma saatleri</h3>
                    <p>Kapalı günleri işaretleyin; açık günlerde saat aralığını belirleyin.</p>
                  </div>
                  {hours ? (
                    <div className={styles.hoursList}>
                      {hours.map((hour) => (
                        <div className={styles.hourRow} key={hour.dayOfWeek}>
                          <strong>{weekdayLabel(hour.dayOfWeek)}</strong>
                          <label className={styles.closedSwitch}>
                            <input
                              type="checkbox"
                              checked={hour.isClosed}
                              onChange={(event) =>
                                changeHour(hour.dayOfWeek, { isClosed: event.target.checked })
                              }
                            />{' '}
                            Kapalı
                          </label>
                          <label>
                            Açılış{' '}
                            <input
                              type="time"
                              value={hour.opensAt}
                              disabled={hour.isClosed}
                              onChange={(event) =>
                                changeHour(hour.dayOfWeek, { opensAt: event.target.value })
                              }
                            />
                          </label>
                          <label>
                            Kapanış{' '}
                            <input
                              type="time"
                              value={hour.closesAt}
                              disabled={hour.isClosed}
                              onChange={(event) =>
                                changeHour(hour.dayOfWeek, { closesAt: event.target.value })
                              }
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.relationEmpty}>
                      {hoursError
                        ? `Saatler alınamadı: ${hoursError}. Pencereyi kapatıp yeniden deneyin.`
                        : 'Çalışma saatleri yükleniyor…'}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className={styles.sectionHeading}>
                    <span>HİZMET KAPSAMI</span>
                    <h3>Şube bağlantıları</h3>
                    <p>Hizmet bölgeleri ve sipariş kanalları bu şubeye bağlıdır.</p>
                  </div>
                  <div className={styles.readonlyGrid}>
                    <div>
                      <span>Aktiflik</span>
                      <strong>{selected?.isActive === false ? 'Pasif' : 'Aktif'}</strong>
                    </div>
                    <div>
                      <span>Şube yöneticisi</span>
                      <strong>
                        {selected?.administrator
                          ? `${selected.administrator.displayName || 'Ad belirtilmemiş'} · ${selected.administrator.status === 'ACTIVE' ? 'Aktif' : 'Davet bekliyor'}`
                          : 'Atanmadı · Kullanıcılardan davet edin'}
                      </strong>
                    </div>
                    <div>
                      <span>Teslimat</span>
                      <strong>{selected?.deliveryEnabled === false ? 'Kapalı' : 'Açık'}</strong>
                    </div>
                    <div>
                      <span>Gel-al</span>
                      <strong>{selected?.pickupEnabled === false ? 'Kapalı' : 'Açık'}</strong>
                    </div>
                    <div>
                      <span>Tahmini teslimat</span>
                      <strong>
                        {selected?.estimatedDeliveryMinutesMin !== undefined &&
                        selected?.estimatedDeliveryMinutesMax !== undefined &&
                        selected.estimatedDeliveryMinutesMax > 0
                          ? `${selected.estimatedDeliveryMinutesMin}–${selected.estimatedDeliveryMinutesMax} dk`
                          : 'Tanımlı değil'}
                      </strong>
                    </div>
                  </div>
                  <div className={styles.relationHeader}>
                    <div>
                      <h4>Hizmet bölgeleri</h4>
                      <p>Seçili şubeye tanımlı aktif alanlar</p>
                    </div>
                    {canCreateServiceArea ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAreaFormOpen((open) => !open);
                        }}
                      >
                        <OpsIcon name={areaFormOpen ? 'close' : 'add'} />
                        {areaFormOpen ? 'Vazgeç' : 'Alan ekle'}
                      </button>
                    ) : null}
                  </div>
                  {areaFormOpen && canCreateServiceArea ? (
                    <form className={styles.areaForm} onSubmit={(event) => void addArea(event)}>
                      <label className={styles.field}>
                        Alan adı
                        <input
                          value={areaName}
                          onChange={(event) => setAreaName(event.target.value)}
                          maxLength={128}
                          required
                        />
                      </label>
                      <label className={styles.field}>
                        Öncelik
                        <input
                          value={areaPriority}
                          onChange={(event) => setAreaPriority(event.target.value)}
                          inputMode="numeric"
                          required
                        />
                      </label>
                      <label className={`${styles.field} ${styles.fieldWide}`}>
                        Polygon / MultiPolygon GeoJSON
                        <textarea
                          value={areaPolygon}
                          onChange={(event) => setAreaPolygon(event.target.value)}
                          rows={5}
                          required
                          placeholder='{"type":"Polygon","coordinates":[[[28.96,41],[28.98,41],[28.98,41.02],[28.96,41]]]} '
                        />
                      </label>
                      <button className={styles.primaryButton} type="submit" disabled={busy}>
                        Hizmet bölgesini ekle
                      </button>
                    </form>
                  ) : null}
                  {areas ? (
                    <div className={styles.areaList}>
                      {areas.length ? (
                        areas.map((area) => (
                          <div key={area.id}>
                            <span className={styles.areaMark}>
                              <OpsIcon name="near_me" />
                            </span>
                            <strong>{area.name || 'Adsız alan'}</strong>
                            <small>Öncelik {area.priority ?? 0}</small>
                          </div>
                        ))
                      ) : (
                        <div className={styles.relationEmpty}>
                          Bu şubede hizmet bölgesi tanımlı değil.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className={styles.relationEmpty}>
                      {areasError
                        ? `Bölgeler alınamadı: ${areasError}. Pencereyi kapatıp yeniden deneyin.`
                        : 'Hizmet bölgeleri yükleniyor…'}
                    </div>
                  )}
                  {dialog.kind === 'edit' ? (
                    <div className={styles.relationLinks}>
                      <Link href={`/branches/${dialog.branch.id}`}>
                        <OpsIcon name="open_in_new" /> Ayrıntılı şube görünümü
                      </Link>
                      <Link
                        href="/branches/availability"
                        onClick={() => branchContext.setBranchId(dialog.branch.id)}
                      >
                        <OpsIcon name="toggle_on" /> Ürün müsaitliği
                      </Link>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </section>
          </DialogContent>
        ) : null}
      </Dialog>
    </PilotPage>
  );
}
