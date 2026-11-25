import { describe, expect, it } from 'vitest';

import {
  DEFAULT_OPENFREEMAP_STYLE_URL,
  buildMapStyleConfig,
  openFreeMapAttribution,
  resolveMapStyleUrl,
} from './openfreemap.js';

describe('openFreeMap config', () => {
  it('uses default style when no override', () => {
    expect(resolveMapStyleUrl()).toBe(DEFAULT_OPENFREEMAP_STYLE_URL);
    expect(resolveMapStyleUrl('  ')).toBe(DEFAULT_OPENFREEMAP_STYLE_URL);
  });

  it('trims override style url', () => {
    expect(resolveMapStyleUrl(' https://example.com/style.json ')).toBe(
      'https://example.com/style.json',
    );
  });

  it('exposes non-empty attribution', () => {
    const { html, text } = openFreeMapAttribution();
    expect(html).toContain('OpenFreeMap');
    expect(html).toContain('OpenStreetMap');
    expect(text.length).toBeGreaterThan(10);
  });

  it('buildMapStyleConfig composes style + attribution', () => {
    const cfg = buildMapStyleConfig();
    expect(cfg.styleUrl).toBe(DEFAULT_OPENFREEMAP_STYLE_URL);
    expect(cfg.attributionHtml).toContain('openfreemap.org');
    expect(cfg.attributionText).toMatch(/OpenStreetMap/);
  });
});