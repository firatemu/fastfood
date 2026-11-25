#!/usr/bin/env node
/**
 * Regenerates apps/admin-web/src/styles/corporate-legacy/*.css from canonical
 * *.module.css sources by prefixing every selector with [data-corporate-legacy="SCOPE"].
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import prefixer from 'postcss-prefix-selector';

const ROOT = join(import.meta.dirname, '..');

const SOURCES = [
  { scope: 'login', src: 'apps/admin-web/src/app/login/login.module.css' },
  {
    scope: 'product-workspace',
    src: 'apps/admin-web/src/app/catalog/products/products.module.css',
    out: 'product-workspace.css',
  },
  { scope: 'categories', src: 'apps/admin-web/src/app/catalog/categories/categories.module.css' },
  { scope: 'modifiers', src: 'apps/admin-web/src/app/catalog/modifiers/modifiers.module.css' },
  { scope: 'roles', src: 'apps/admin-web/src/app/roles/roles.module.css' },
  { scope: 'users', src: 'apps/admin-web/src/app/users/users.module.css' },
  { scope: 'loyalty', src: 'apps/admin-web/src/app/loyalty/loyalty.module.css' },
  { scope: 'support', src: 'apps/admin-web/src/app/support/support.module.css' },
  { scope: 'promotions', src: 'apps/admin-web/src/app/promotions/promotions.module.css' },
  {
    scope: 'customer-detail',
    src: 'apps/admin-web/src/app/customers/[userId]/customer-detail.module.css',
  },
  {
    scope: 'map-chrome',
    src: 'apps/admin-web/src/app/branches/map/map.module.css',
    out: 'map-chrome.css',
  },
  {
    scope: 'service-areas',
    src: 'apps/admin-web/src/app/branches/service-areas/service-areas.module.css',
  },
];

async function buildScoped(sourcePath, scope) {
  const css = readFileSync(join(ROOT, sourcePath), 'utf8');
  const prefix = `[data-corporate-legacy="${scope}"]`;
  const result = await postcss([
    prefixer({
      prefix,
      transform(prefix, selector, prefixed) {
        const themed = selector.match(/^:global\(([^)]*)\)\s+(.+)$/);
        if (themed) {
          const [, context, rest] = themed;
          return `${context} ${prefix}${rest}, ${context} ${prefix} ${rest}`;
        }
        if (selector.startsWith(':global') || selector.startsWith('@')) return selector;
        if (selector.startsWith('html') || selector.startsWith('body') || selector === ':root') {
          return selector;
        }
        const trimmed = selector.trim();
        // The scope attribute sits on the page root, which also carries a class
        // (`.page`, `.catalog`). Each rule must match the root itself *and* any
        // descendant, so both forms are emitted.
        if (trimmed.startsWith('.') || trimmed.startsWith('#')) {
          return `${prefix}${trimmed}, ${prefixed}`;
        }
        return prefixed;
      },
    }),
  ]).process(css, { from: undefined });
  const header = `/* Auto-generated from ${sourcePath} — do not edit by hand */\n`;
  // These files are imported as global CSS. CSS-module `:global()` is invalid there
  // and makes PostCSS drop the rest of the sheet.
  const unwrapped = result.css.replace(/:global\(([^)]*)\)/g, '$1');
  return header + unwrapped;
}

for (const entry of SOURCES) {
  const { scope, src, out } = entry;
  const fileScope = scope;
  const outFile = out ?? `${fileScope}.css`;
  const actualOut = join(ROOT, `apps/admin-web/src/styles/corporate-legacy/${outFile}`);
  try {
    const scoped = await buildScoped(src, fileScope);
    writeFileSync(actualOut, scoped);
    console.log('OK', actualOut);
  } catch (err) {
    console.error('FAIL', src, err);
    process.exitCode = 1;
  }
}
