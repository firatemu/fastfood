import { getStaffAccessToken, readStaffAccessTokenFromStorage } from './api';

const ACCESS_TOKEN_KEY = 'ff_staff_access_token';
const ACCESS_TOKEN_EXPIRY_KEY = 'ff_staff_access_token_exp';
const REFRESH_SKEW_MS = 60_000;

export function resolveStaffAccessTokenForClient(): string | null {
  if (typeof window === 'undefined') return null;
  const fromModule = getStaffAccessToken() ?? readStaffAccessTokenFromStorage();
  if (fromModule) return fromModule;
  const raw = window.localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!raw) return null;
  const exp = Number(window.localStorage.getItem(ACCESS_TOKEN_EXPIRY_KEY) || '0');
  if (exp && Date.now() >= exp - REFRESH_SKEW_MS) return null;
  return raw;
}

export function resolveStaffUserIdForClient(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('ff_staff_user_id');
}