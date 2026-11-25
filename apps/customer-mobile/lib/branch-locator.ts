import type { CustomerBranch } from './schemas';

const CITY_SUFFIX_RE = /\/([A-Za-zÇĞİÖŞÜçğıöşü]+)\s*$/;

export function extractBranchCity(addressLine: string): string {
  const m = addressLine.match(CITY_SUFFIX_RE);
  if (!m?.[1]) return '';
  return m[1].toLocaleUpperCase('tr-TR');
}

export function formatTrCityLabel(cityUpper: string): string {
  const trimmed = cityUpper.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toLocaleUpperCase('tr-TR') + trimmed.slice(1).toLocaleLowerCase('tr-TR');
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinDLng * sinDLng;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

function parseMinutes(hhmm: string): number | null {
  const parts = hhmm.trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function istanbulClock(now: Date): { dayOfWeek: number; minutes: number } {
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const hour = hourRaw === 24 ? 0 : hourRaw;
  return {
    dayOfWeek: weekdayMap[wd] ?? 1,
    minutes: hour * 60 + minute,
  };
}

export function isBranchOpenNow(
  branch: Pick<CustomerBranch, 'isAcceptingOrders' | 'hours'>,
  now: Date = new Date(),
): { open: boolean; label: string } {
  if (!branch.isAcceptingOrders) {
    return { open: false, label: 'Siparişe kapalı' };
  }
  const hours = branch.hours ?? [];
  if (hours.length === 0) {
    return { open: true, label: 'Açık' };
  }
  const { dayOfWeek, minutes } = istanbulClock(now);
  const today = hours.find((h) => h.dayOfWeek === dayOfWeek);
  const prevDay = hours.find((h) => h.dayOfWeek === (dayOfWeek + 6) % 7);

  // Handle overnight shifts carried over from yesterday (e.g. 11:30–01:00).
  if (prevDay && !prevDay.isClosed) {
    const prevOpen = parseMinutes(prevDay.opensAt);
    const prevClose = parseMinutes(prevDay.closesAt);
    if (prevOpen !== null && prevClose !== null && prevClose <= prevOpen && minutes < prevClose) {
      return { open: true, label: `${prevDay.closesAt}’e kadar açık` };
    }
  }

  if (!today || today.isClosed) {
    return { open: false, label: 'Bugün kapalı' };
  }

  const openMin = parseMinutes(today.opensAt);
  const closeMin = parseMinutes(today.closesAt);
  if (openMin === null || closeMin === null) {
    return { open: true, label: 'Açık' };
  }

  const inWindow =
    closeMin > openMin
      ? minutes >= openMin && minutes < closeMin
      : minutes >= openMin || minutes < closeMin;

  return inWindow
    ? { open: true, label: `${today.closesAt}’e kadar açık` }
    : { open: false, label: `${today.opensAt}’de açılır` };
}
