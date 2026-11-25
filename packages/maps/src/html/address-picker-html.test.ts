import { describe, expect, it } from 'vitest';

import { DEFAULT_OPENFREEMAP_STYLE_URL } from '../openfreemap.js';

import { generateAddressPickerHtml } from './address-picker-html.js';

describe('generateAddressPickerHtml', () => {
  it('uses vendor maplibre paths and default style', () => {
    const html = generateAddressPickerHtml();
    expect(html).toContain('/vendor/maplibre-gl/maplibre-gl.css');
    expect(html).toContain('/vendor/maplibre-gl/maplibre-gl.mjs');
    expect(html).toContain(DEFAULT_OPENFREEMAP_STYLE_URL);
    expect(html).toContain('ReactNativeWebView');
    expect(html).toContain('OpenStreetMap');
    expect(html).toContain('attributionControl');
  });

  it('supports parent iframe channel with focus-location handler', () => {
    const html = generateAddressPickerHtml({ channel: 'parent-iframe' });
    expect(html).toContain("message?.type !== 'focus-location'");
    expect(html).toContain('window.parent.postMessage');
  });

  it('honours vendor public origin for mobile', () => {
    const html = generateAddressPickerHtml({
      vendorPublicOrigin: 'http://map.localhost:3110',
    });
    expect(html).toContain('http://map.localhost:3110/vendor/maplibre-gl/maplibre-gl.mjs');
  });
});