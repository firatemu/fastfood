import type { KdsLaneId } from '../../lib/order-status';

export const LANE_ACCENT: Record<KdsLaneId, { wash: string; text: string; chip: string }> = {
  new: {
    wash: 'bg-primary/8',
    text: 'text-primary',
    chip: 'bg-primary/15 text-primary',
  },
  prep: {
    wash: 'bg-warning/10',
    text: 'text-warning',
    chip: 'bg-warning/15 text-warning',
  },
  ready: {
    wash: 'bg-success/10',
    text: 'text-success',
    chip: 'bg-success/15 text-success',
  },
};