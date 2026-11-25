import type { StatusTone as UiTone } from '../components/ui/status-badge';

import type { StatusTone as OpsTone } from './order-status';

export function opsToneToUi(tone: OpsTone): UiTone {
  switch (tone) {
    case 'ready':
      return 'success';
    case 'warn':
    case 'amber':
      return 'warning';
    case 'critical':
      return 'danger';
    case 'logistics':
      return 'primary';
  }
  return 'neutral';
}

export function accountStatusTone(status: string | undefined): UiTone {
  if (status === 'ACTIVE') return 'success';
  if (status === 'PENDING_VERIFICATION') return 'warning';
  if (status === 'DISABLED' || status === 'SUSPENDED') return 'danger';
  return 'neutral';
}