'use client';

import { OpsIcon } from '../../components/ops/ops-icon';
import { ListSearchField, SegmentedFilter } from '../../components/pilot/list-page-chrome';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { cn } from '../../lib/cn';
import {
  COURIER_FILTERS,
  courierBranchLabel,
  courierInitials,
  courierLoad,
  type Courier,
  type CourierFilter,
  type CourierMetrics,
} from '../../lib/courier-admin';

export interface CourierRosterProps {
  couriers: readonly Courier[];
  metrics: Readonly<Record<string, CourierMetrics>>;
  selectedId: string;
  query: string;
  filter: CourierFilter;
  branchOptions: ReadonlyArray<{ id: string; name: string }>;
  branchScope: string | null;
  canPickBranch: boolean;
  onQueryChange: (query: string) => void;
  onFilterChange: (filter: CourierFilter) => void;
  onBranchScopeChange: (branchId: string | null) => void;
  onSelect: (courierId: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
}

export function CourierRoster({
  couriers,
  metrics,
  selectedId,
  query,
  filter,
  branchOptions,
  branchScope,
  canPickBranch,
  onQueryChange,
  onFilterChange,
  onBranchScopeChange,
  onSelect,
  onRefresh,
  refreshing,
}: CourierRosterProps) {
  return (
    <Card className="flex min-w-0 flex-col gap-4 p-0" aria-label="Kurye filosu">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-4">
        <div>
          <p className="text-xs font-bold tracking-widest text-warning uppercase">Filo görünümü</p>
          <h2 className="text-lg font-semibold text-foreground">Kurye filosu</h2>
          <p className="text-sm text-foreground-muted">{couriers.length} kayıt listeleniyor</p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={onRefresh} disabled={refreshing}>
          <OpsIcon name="refresh" /> Yenile
        </Button>
      </header>

      <div className="flex flex-col gap-3 px-4">
        <ListSearchField
          value={query}
          onChange={onQueryChange}
          placeholder="Ad, kullanıcı adı, telefon veya şube ara"
          ariaLabel="Kurye ara"
          onClear={() => onQueryChange('')}
        />

        {canPickBranch ? (
          <label className="flex items-center gap-2 text-sm text-foreground-muted">
            <OpsIcon name="storefront" />
            <select
              className="min-h-9 flex-1 rounded-md border border-border bg-surface px-2 py-1 text-sm text-foreground"
              value={branchScope ?? ''}
              onChange={(event) => onBranchScopeChange(event.target.value || null)}
              aria-label="Şubeye göre filtrele"
            >
              <option value="">Tüm şubeler</option>
              {branchOptions.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <SegmentedFilter
          value={filter}
          options={COURIER_FILTERS.map((option) => ({ value: option.value, label: option.label }))}
          onChange={onFilterChange}
          ariaLabel="Kurye durumu filtresi"
        />
      </div>

      <div className="max-h-[min(70vh,640px)] overflow-auto px-2 pb-2">
        {couriers.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-foreground-muted">
            <OpsIcon name="manage_search" />
            <strong className="text-foreground">Sonuç bulunamadı</strong>
            <span className="text-sm">Arama, şube veya durum filtresini değiştirin.</span>
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {couriers.map((courier) => {
              const load = courierLoad(courier, metrics[courier.id]);
              const isSelected = courier.id === selectedId;
              return (
                <li key={courier.id}>
                  <button
                    type="button"
                    data-ff-courier-row={courier.id}
                    aria-current={isSelected}
                    className={cn(
                      'grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors',
                      isSelected
                        ? 'border-primary bg-primary/5 shadow-sm'
                        : 'border-transparent hover:border-border hover:bg-surface-sunken/60',
                    )}
                    onClick={() => onSelect(courier.id)}
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-sunken font-semibold text-foreground">
                      {courierInitials(courier.displayName)}
                    </span>
                    <span className="min-w-0">
                      <strong className="block truncate text-foreground">{courier.displayName}</strong>
                      <small className="block font-mono text-xs text-foreground-subtle">
                        {courier.username.includes('@') ? courier.username : `@${courier.username}`}
                      </small>
                      <small className="block text-xs text-foreground-muted">
                        {courier.phone || 'Telefon yok'}
                      </small>
                      <span
                        className={cn(
                          'mt-1 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold uppercase',
                          courier.branches.length
                            ? 'bg-surface-sunken text-foreground-muted'
                            : 'bg-warning/15 text-warning',
                        )}
                      >
                        <OpsIcon name={courier.branches.length ? 'storefront' : 'warning'} />
                        {courierBranchLabel(courier)}
                      </span>
                      <span className="mt-2 block text-xs text-foreground-muted">
                        <b className="font-mono text-foreground">{load.label}</b> görev
                        <span className="mx-2 inline-block h-1.5 w-24 max-w-full align-middle rounded-full bg-surface-sunken">
                          <span
                            className="block h-full rounded-full bg-primary"
                            style={{ width: `${load.percent}%` }}
                          />
                        </span>
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
                          courier.isActive
                            ? 'bg-success/15 text-success'
                            : 'bg-warning/15 text-warning',
                        )}
                      >
                        <i className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                        {courier.isActive ? 'Uygun' : 'Beklemede'}
                      </span>
                      <OpsIcon name="chevron_right" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}