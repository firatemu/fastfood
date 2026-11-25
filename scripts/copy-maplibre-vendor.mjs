#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['maplibre-gl.css', 'maplibre-gl.mjs', 'maplibre-gl-worker.mjs'];

const candidateSrcDirs = [
  join(root, 'node_modules/maplibre-gl/dist'),
  join(root, 'apps/admin-web/node_modules/maplibre-gl/dist'),
  join(root, 'packages/maps/node_modules/maplibre-gl/dist'),
];
const srcDir = candidateSrcDirs.find((dir) => existsSync(dir));

const candidateTargets = [
  { appDir: join(root, 'apps/admin-web'), dest: join(root, 'apps/admin-web/public/vendor/maplibre-gl') },
  { appDir: join(root, 'apps/storefront-web'), dest: join(root, 'apps/storefront-web/public/vendor/maplibre-gl') },
];
const targets = candidateTargets.filter((item) => existsSync(item.appDir));

if (!srcDir) {
  const alreadyVendored =
    targets.length > 0 &&
    targets.every(({ dest }) => files.every((file) => existsSync(join(dest, file))));
  if (alreadyVendored) {
    console.log('maplibre-gl dist omitted in pruned workspace; pre-vendored assets are present.');
    process.exit(0);
  }
  console.error('maplibre-gl dist not found; run pnpm install first.');
  process.exit(1);
}

for (const { dest } of targets) {
  mkdirSync(dest, { recursive: true });
  for (const file of files) {
    const from = join(srcDir, file);
    if (!existsSync(from)) {
      console.error(`maplibre-gl dist is missing ${file}; update the vendor file list.`);
      process.exit(1);
    }
    cpSync(from, join(dest, file));
  }
}

console.log(`Copied MapLibre vendor assets to ${targets.length} apps.`);
