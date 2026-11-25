/**
 * Default OpenFreeMap vector style (public demo). Override via env for self-hosted tiles.
 * ADR-026: tile URLs are configuration, not hard-coded provider secrets.
 */
export const DEFAULT_OPENFREEMAP_STYLE_URL =
  'https://tiles.openfreemap.org/styles/liberty';

export type MapStyleConfig = {
  styleUrl: string;
  attributionHtml: string;
  attributionText: string;
};

const OPENFREEMAP_ATTRIBUTION_HTML =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

const OPENFREEMAP_ATTRIBUTION_TEXT =
  '© OpenFreeMap © OpenMapTiles Data from OpenStreetMap';

/** Resolve style URL from optional override (e.g. MAP_STYLE_URL env). */
export function resolveMapStyleUrl(override?: string | null): string {
  const trimmed = override?.trim();
  if (trimmed) return trimmed;
  return DEFAULT_OPENFREEMAP_STYLE_URL;
}

/** Visible attribution required on every in-app map surface (ADR-026). */
export function openFreeMapAttribution(): { html: string; text: string } {
  return { html: OPENFREEMAP_ATTRIBUTION_HTML, text: OPENFREEMAP_ATTRIBUTION_TEXT };
}

export function buildMapStyleConfig(styleUrlOverride?: string | null): MapStyleConfig {
  const styleUrl = resolveMapStyleUrl(styleUrlOverride);
  const { html, text } = openFreeMapAttribution();
  return {
    styleUrl,
    attributionHtml: html,
    attributionText: text,
  };
}