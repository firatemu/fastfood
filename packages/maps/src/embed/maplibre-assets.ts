import { MAPLIBRE_GL_VERSION } from '../version.js';

export type MapLibreEmbedAssets = {
  cssHref: string;
  moduleHref: string;
};

/** Same-origin static vendor paths (ADR-026: no third-party CDN for map library). */
export const DEFAULT_MAPLIBRE_EMBED_ASSETS: MapLibreEmbedAssets = {
  cssHref: '/vendor/maplibre-gl/maplibre-gl.css',
  moduleHref: '/vendor/maplibre-gl/maplibre-gl.mjs',
};

export function maplibreEmbedAssetsForPublicHost(publicOrigin: string): MapLibreEmbedAssets {
  const base = publicOrigin.trim().replace(/\/$/, '');
  if (!base) return DEFAULT_MAPLIBRE_EMBED_ASSETS;
  return {
    cssHref: `${base}/vendor/maplibre-gl/maplibre-gl.css`,
    moduleHref: `${base}/vendor/maplibre-gl/maplibre-gl.mjs`,
  };
}

export function mapLibreVersionLabel(): string {
  return MAPLIBRE_GL_VERSION;
}