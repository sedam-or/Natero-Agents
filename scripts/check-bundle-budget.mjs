#!/usr/bin/env node
/**
 * Natero — Renderer Bundle Size Budget Gate
 * Fails closed if built JS/CSS assets exceed enterprise performance budgets.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_MAIN_JS_BYTES = 940 * 1024; // 940 KiB uncompressed initial main chunk (fast startup)
const MAX_LAZY_3D_BYTES = 640 * 1024; // 640 KiB uncompressed lazy-loaded Three.js 3D Office chunk
const MAX_LAZY_PDF_BYTES = 540 * 1024; // 540 KiB uncompressed PDF reader, loaded when a PDF is opened or attached
const MAX_LAZY_OTHER_BYTES = 120 * 1024; // 120 KiB uncompressed screens that load when opened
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

const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
let mainJsBytes = 0;
let lazy3dBytes = 0;
let lazyPdfBytes = 0;
let lazyOtherBytes = 0;
let cssBytes = 0;
for (const file of collect(distDir)) {
  const size = fs.statSync(file).size;
  const base = path.basename(file);
  if (file.endsWith('.js')) {
    // Loaded at start is what index.html names; every other file waits until its screen is opened.
    if (html.includes(base)) mainJsBytes += size;
    else if (/ThreeOfficeScene/i.test(base)) lazy3dBytes += size;
    else if (/^(pdf|PdfReader)-/.test(base)) lazyPdfBytes += size;
    else lazyOtherBytes += size;
  } else if (file.endsWith('.css')) cssBytes += size;
}

console.log(
  `[bundle-budget] Main JS: ${(mainJsBytes / 1024).toFixed(1)} KiB / ${(MAX_MAIN_JS_BYTES / 1024).toFixed(1)} KiB | ` +
    `Lazy 3D: ${(lazy3dBytes / 1024).toFixed(1)} KiB / ${(MAX_LAZY_3D_BYTES / 1024).toFixed(1)} KiB | ` +
    `Lazy PDF: ${(lazyPdfBytes / 1024).toFixed(1)} KiB / ${(MAX_LAZY_PDF_BYTES / 1024).toFixed(1)} KiB | ` +
    `Lazy screens: ${(lazyOtherBytes / 1024).toFixed(1)} KiB / ${(MAX_LAZY_OTHER_BYTES / 1024).toFixed(1)} KiB | ` +
    `CSS: ${(cssBytes / 1024).toFixed(1)} KiB / ${(MAX_CSS_BYTES / 1024).toFixed(1)} KiB`
);

if (mainJsBytes > MAX_MAIN_JS_BYTES || lazy3dBytes > MAX_LAZY_3D_BYTES || lazyPdfBytes > MAX_LAZY_PDF_BYTES || lazyOtherBytes > MAX_LAZY_OTHER_BYTES || cssBytes > MAX_CSS_BYTES) {
  console.error('[bundle-budget] FAIL: Renderer asset budget exceeded.');
  process.exit(1);
}
console.log('[bundle-budget] PASS');
