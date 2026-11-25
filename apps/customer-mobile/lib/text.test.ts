import { describe, expect, it } from 'vitest';

import { cleanDescription, formatCountdownHms, trUpper } from './text';

describe('trUpper', () => {
  it('preserves dotted Turkish I for lowercase i', () => {
    expect(trUpper('Menü Kategorileri')).toBe('MENÜ KATEGORİLERİ');
    expect(trUpper('Siparişlerim')).toBe('SİPARİŞLERİM');
    expect(trUpper('İndirim ve Fırsatlar')).toBe('İNDİRİM VE FIRSATLAR');
  });

  it('keeps dotless Turkish ı as I', () => {
    expect(trUpper('Fırsatlar')).toBe('FIRSATLAR');
    expect(trUpper('Izgara')).toBe('IZGARA');
  });
});

describe('cleanDescription', () => {
  it('normalizes bracketed spec lists into readable middle-dot copy', () => {
    expect(cleanDescription('[40gr X 3 adet dana eti], [classic, cheese, lui]')).toBe(
      '40gr × 3 adet dana eti · classic, cheese, lui',
    );
  });

  it('handles nullish or empty values cleanly', () => {
    expect(cleanDescription(null)).toBe('');
    expect(cleanDescription(undefined)).toBe('');
    expect(cleanDescription('  Sade   smash lezzet  ')).toBe('Sade smash lezzet');
  });
});

describe('formatCountdownHms', () => {
  it('formats remaining positive time as HH:MM:SS', () => {
    const base = Date.UTC(2026, 10, 25, 12, 0, 0);
    const endsAt = new Date(base + 3665_000).toISOString();
    expect(formatCountdownHms(endsAt, base)).toBe('01:01:05');
  });

  it('returns null for expired, missing, or invalid dates', () => {
    const base = Date.UTC(2026, 10, 25, 12, 0, 0);
    expect(formatCountdownHms(null, base)).toBeNull();
    expect(formatCountdownHms('not-a-date', base)).toBeNull();
    expect(formatCountdownHms(new Date(base - 1000).toISOString(), base)).toBeNull();
  });
});
