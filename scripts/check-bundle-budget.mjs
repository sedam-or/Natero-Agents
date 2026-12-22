#!/usr/bin/env node
/**
 * Natero — Renderer Bundle Size Budget Gate
 * Fails closed if built JS/CSS assets exceed enterprise performance budgets.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_MAIN_JS_BYTES = 940 * 1024; // 940 KiB uncompressed initial main chunk (fast startup)
const MAX_LAZY_3D_BYTES = 640 * 1024; // 640 KiB uncompressed lazy-loaded Three.js 3D Office chunk
const MAX_CSS_BYTES = 125 * 1024; // 125 KiB uncompressed (Precision Instrumentalist + Tools Hub + Preview Studio + 3D Office)

function collect(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else out.push(full);
  }
  return out;
}

const distDir = path.resolve(process.cwd(), 'desktop/dist');
if (!fs.existsSync(distDir)) {
  console.error(`[bundle-budget] Missing build output: ${distDir}`);
  process.exit(1);
}

let mainJsBytes = 0;
let lazy3dBytes = 0;
let cssBytes = 0;
for (const file of collect(distDir)) {
  const size = fs.statSync(file).size;
  const base = path.basename(file);
  if (file.endsWith('.js')) {
    if (/ThreeOfficeScene/i.test(base)) lazy3dBytes += size;
    else mainJsBytes += size;
  } else if (file.endsWith('.css')) cssBytes += size;
}

console.log(
  `[bundle-budget] Main JS: ${(mainJsBytes / 1024).toFixed(1)} KiB / ${(MAX_MAIN_JS_BYTES / 1024).toFixed(1)} KiB | ` +
    `Lazy 3D: ${(lazy3dBytes / 1024).toFixed(1)} KiB / ${(MAX_LAZY_3D_BYTES / 1024).toFixed(1)} KiB | ` +
    `CSS: ${(cssBytes / 1024).toFixed(1)} KiB / ${(MAX_CSS_BYTES / 1024).toFixed(1)} KiB`
);

if (mainJsBytes > MAX_MAIN_JS_BYTES || lazy3dBytes > MAX_LAZY_3D_BYTES || cssBytes > MAX_CSS_BYTES) {
  console.error('[bundle-budget] FAIL: Renderer asset budget exceeded.');
  process.exit(1);
}
console.log('[bundle-budget] PASS');
