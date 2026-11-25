import { describe, expect, it } from 'vitest';

import {
  extractBranchCity,
  formatTrCityLabel,
  haversineKm,
  isBranchOpenNow,
} from './branch-locator';

describe('branch-locator', () => {
  it('extracts and formats Turkish city names with dotted I preserved', () => {
    expect(extractBranchCity('Moda Cad. No: 12 Kadıköy/İstanbul')).toBe('İSTANBUL');
    expect(formatTrCityLabel('İSTANBUL')).toBe('İstanbul');
    expect(formatTrCityLabel('OSMANİYE')).toBe('Osmaniye');
  });

  it('computes approximate great-circle distance in km', () => {
    const d = haversineKm(41.0082, 28.9784, 41.0369, 28.985);
    expect(d).toBeGreaterThan(2.5);
    expect(d).toBeLessThan(4.5);
  });

  it('evaluates open/closed hours including overnight windows in Europe/Istanbul', () => {
    const sampleHours = [
      { dayOfWeek: 3, opensAt: '11:30', closesAt: '23:00', isClosed: false },
      { dayOfWeek: 4, opensAt: '11:30', closesAt: '01:00', isClosed: false },
    ];
    // 2026-11-25 is Wednesday (dayOfWeek=3). 12:00 UTC = 15:00 Istanbul (open)
    expect(
      isBranchOpenNow(
        { isAcceptingOrders: true, hours: sampleHours },
        new Date('2026-11-25T12:00:00Z'),
      ),
    ).toEqual({ open: true, label: '23:00’e kadar açık' });

    // 21:30 UTC = 00:30 Thursday Istanbul -> still Wednesday? Wait: 21:30 UTC + 3h = 00:30 Thu (day 4),
    // and Friday 00:30 Istanbul (2026-11-26T21:30Z -> day 5 00:30) inherits Thursday's 01:00 close.
    expect(
      isBranchOpenNow(
        { isAcceptingOrders: true, hours: sampleHours },
        new Date('2026-11-26T21:30:00Z'),
      ),
    ).toEqual({ open: true, label: '01:00’e kadar açık' });

    expect(
      isBranchOpenNow(
        { isAcceptingOrders: false, hours: sampleHours },
        new Date('2026-11-25T12:00:00Z'),
      ),
    ).toEqual({ open: false, label: 'Siparişe kapalı' });
  });
});
