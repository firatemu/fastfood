import { resolveMapStyleUrl } from '../openfreemap.js';

/** Resolve tile style URL from process env when available (MAP_STYLE_URL / NEXT_PUBLIC_MAP_STYLE_URL). */
export function resolveMapStyleUrlFromEnv(): string {
  if (typeof process === 'undefined' || !process.env) {
    return resolveMapStyleUrl();
  }
  const override =
    process.env.MAP_STYLE_URL ??
    process.env.NEXT_PUBLIC_MAP_STYLE_URL ??
    process.env.EXPO_PUBLIC_MAP_STYLE_URL;
  return resolveMapStyleUrl(override);
}