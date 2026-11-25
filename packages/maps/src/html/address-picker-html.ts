import {
  DEFAULT_MAPLIBRE_EMBED_ASSETS,
  type MapLibreEmbedAssets,
  maplibreEmbedAssetsForPublicHost,
} from '../embed/maplibre-assets.js';
import { resolveMapStyleUrlFromEnv } from '../env/map-style.js';
import { buildMapStyleConfig } from '../openfreemap.js';
import type { AddressMapPoint } from '../post-message/address-picker.js';

const INITIAL_MAP_CENTER: AddressMapPoint = { latitude: 37.0, longitude: 35.3213 };

export type AddressPickerHtmlChannel = 'parent-iframe' | 'react-native-webview';

export type AddressPickerHtmlOptions = {
  initialPoint?: AddressMapPoint | null;
  center?: AddressMapPoint | null;
  interactive?: boolean;
  styleUrl?: string | null;
  assets?: MapLibreEmbedAssets;
  /** When set, MapLibre module/css load from this public origin (mobile WebView). */
  vendorPublicOrigin?: string | null;
  channel?: AddressPickerHtmlChannel;
  markerColor?: string;
  backgroundColor?: string;
};

function jsonLiteral(value: unknown): string {
  return JSON.stringify(value);
}

/**
 * Inline HTML for address coordinate selection (storefront-style controls).
 * Host serves MapLibre from `/vendor/maplibre-gl` (see scripts/copy-maplibre-vendor.mjs).
 */
export function generateAddressPickerHtml(options: AddressPickerHtmlOptions = {}): string {
  const initialPoint = options.initialPoint ?? null;
  const center = initialPoint ?? options.center ?? INITIAL_MAP_CENTER;
  const interactive = options.interactive !== false;
  const channel = options.channel ?? 'react-native-webview';
  const markerColor = options.markerColor ?? (channel === 'parent-iframe' ? '#d97706' : '#feb300');
  const backgroundColor = options.backgroundColor ?? (channel === 'parent-iframe' ? '#1b1b1f' : '#0d0e11');

  const styleUrl = resolveMapStyleUrlFromEnv();
  const resolvedStyle = options.styleUrl?.trim()
    ? options.styleUrl.trim()
    : styleUrl;
  const { attributionText } = buildMapStyleConfig(resolvedStyle);

  const assets =
    options.assets ??
    (options.vendorPublicOrigin
      ? maplibreEmbedAssetsForPublicHost(options.vendorPublicOrigin)
      : DEFAULT_MAPLIBRE_EMBED_ASSETS);

  const centerJson = jsonLiteral([center.longitude, center.latitude]);
  const initialPointJson = jsonLiteral(initialPoint);
  const interactiveJson = String(interactive);
  const attributionJson = jsonLiteral(attributionText);

  const postFn =
    channel === 'react-native-webview'
      ? `const post = (message) => window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(message));`
      : `const parentOrigin = (() => {
        try {
          return document.referrer ? new URL(document.referrer).origin : '*';
        } catch {
          return '*';
        }
      })();
      const post = (message) => window.parent.postMessage(JSON.stringify(message), parentOrigin);`;

  const parentMessageHandler =
    channel === 'parent-iframe'
      ? `
    window.addEventListener('message', (event) => {
      if (parentOrigin !== '*' && event.origin !== parentOrigin) return;
      if (event.source !== window.parent) return;
      let message;
      try {
        message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (message?.type !== 'focus-location') return;
      const latitude = Number(message.latitude);
      const longitude = Number(message.longitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return;
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return;
      setMarker({ latitude, longitude });
      map.flyTo({ center: [longitude, latitude], zoom: 16 });
    });`
      : '';

  const scrollZoom = channel === 'parent-iframe' ? 'true' : 'false';
  const extraControls =
    channel === 'parent-iframe'
      ? `
      map.addControl(
        new maplibregl.NavigationControl({
          showCompass: true,
          showZoom: true,
          visualizePitch: true,
        }),
        'top-right',
      );
      map.addControl(new maplibregl.FullscreenControl(), 'top-right');
      const geolocate = new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: false,
      });
      map.addControl(geolocate, 'top-right');
      geolocate.on('geolocate', (event) => {
        if (!interactive) return;
        const point = { latitude: event.coords.latitude, longitude: event.coords.longitude };
        setMarker(point);
        post({ type: 'location-selected', ...point });
      });
      map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');`
      : '';

  const draggableMarker = channel === 'parent-iframe' && interactive;

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <link href="${assets.cssHref}" rel="stylesheet" />
  <style>
    html, body, #map { width: 100%; height: 100%; margin: 0; background: ${backgroundColor}; }
    .maplibregl-ctrl-attrib { font-size: 10px; max-width: min(100%, 280px); }
    .maplibregl-ctrl-group button { color: #222; }
  </style>
</head>
<body>
  <div id="map" aria-label="Teslimat konumu haritası"></div>
  <script type="module">
    import * as maplibregl from '${assets.moduleHref}';

    const initialPoint = ${initialPointJson};
    const interactive = ${interactiveJson};
    ${postFn}
    let readySent = false;
    const map = new maplibregl.Map({
      container: 'map',
      style: ${jsonLiteral(resolvedStyle)},
      center: ${centerJson},
      zoom: initialPoint ? 16 : 12,
      scrollZoom: ${scrollZoom},
      attributionControl: { compact: true, customAttribution: ${attributionJson} },
    });
    ${extraControls}

    const setMarker = (point) => {
      if (marker) {
        marker.setLngLat([point.longitude, point.latitude]);
      } else {
        marker = new maplibregl.Marker({ color: '${markerColor}', draggable: ${draggableMarker ? 'interactive' : 'false'} })
          .setLngLat([point.longitude, point.latitude])
          .addTo(map);
        ${
          draggableMarker
            ? `if (interactive) {
          marker.on('dragend', () => {
            const lngLat = marker.getLngLat();
            const p = { latitude: lngLat.lat, longitude: lngLat.lng };
            post({ type: 'location-selected', ...p });
          });
        }`
            : ''
        }
      }
    };

    let marker = initialPoint
      ? new maplibregl.Marker({ color: '${markerColor}', draggable: ${draggableMarker ? 'interactive' : 'false'} })
          .setLngLat([initialPoint.longitude, initialPoint.latitude])
          .addTo(map)
      : null;

    map.once('load', () => {
      readySent = true;
      post({ type: 'map-ready' });
    });
    map.on('error', (event) => {
      if (!readySent && event.error) post({ type: 'map-error' });
    });
    if (interactive) {
      map.on('click', (event) => {
        const point = { latitude: event.lngLat.lat, longitude: event.lngLat.lng };
        setMarker(point);
        post({ type: 'location-selected', ...point });
      });
    }
    window.ffFocusLocation = (latitude, longitude) => {
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return;
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return;
      setMarker({ latitude, longitude });
      map.flyTo({ center: [longitude, latitude], zoom: 16 });
    };
    ${parentMessageHandler}
    setTimeout(() => {
      if (!readySent) post({ type: 'map-error' });
    }, 25_000);
  </script>
</body>
</html>`;
}

export { INITIAL_MAP_CENTER };