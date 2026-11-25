/**
 * Turkish-aware uppercase transform.
 *
 * React Native's CSS `textTransform: 'uppercase'` uses the host English locale,
 * turning `i` into `I` instead of `İ` (e.g. `SİPARİŞ` → `SIPARIŞ`). Always apply
 * `trUpper(...)` in JS instead of `textTransform: 'uppercase'`.
 */
export function trUpper(value: string): string {
  return value.toLocaleUpperCase('tr-TR');
}

/**
 * Strips raw catalog brackets and normalizes separators from backend product
 * descriptions (e.g. `[40gr X 3 adet dana eti], [classic, cheese, lui]`).
 */
export function cleanDescription(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/\]\s*,\s*\[/g, ' · ')
    .replace(/,\s*\[/g, ' · ')
    .replace(/\]\s*,/g, ' · ')
    .replace(/[[\]]/g, '')
    .replace(/\s+[xX]\s+/g, ' × ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
}

/**
 * Formats remaining time until `endsAt` as `HH:MM:SS`, or returns null when
 * absent, unparseable, or already expired.
 */
export function formatCountdownHms(
  endsAt: string | null | undefined,
  nowMs: number = Date.now(),
): string | null {
  if (!endsAt) return null;
  const target = Date.parse(endsAt);
  if (!Number.isFinite(target)) return null;
  const diffMs = target - nowMs;
  if (diffMs <= 0) return null;
  const totalSec = Math.floor(diffMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
