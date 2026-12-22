#!/usr/bin/env node
/**
 * Natero — Renderer Bundle Size Budget Gate
 * Fails closed if built JS/CSS assets exceed enterprise performance budgets.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_JS_BYTES = 920 * 1024; // 920 KiB uncompressed (React 19 + xterm + Command Center + Embedded 3D Office + Enterprise Hub v1.0.8)
const MAX_CSS_BYTES = 104 * 1024; // 104 KiB uncompressed (incl. Command Center, 500ms TooltipProvider & Workspace Logo styles)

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

let jsBytes = 0;
let cssBytes = 0;
for (const file of collect(distDir)) {
  const size = fs.statSync(file).size;
  if (file.endsWith('.js')) jsBytes += size;
  else if (file.endsWith('.css')) cssBytes += size;
}

console.log(
  `[bundle-budget] JS: ${(jsBytes / 1024).toFixed(1)} KiB / ${(MAX_JS_BYTES / 1024).toFixed(1)} KiB | ` +
    `CSS: ${(cssBytes / 1024).toFixed(1)} KiB / ${(MAX_CSS_BYTES / 1024).toFixed(1)} KiB`
);

if (jsBytes > MAX_JS_BYTES || cssBytes > MAX_CSS_BYTES) {
  console.error('[bundle-budget] FAIL: Renderer asset budget exceeded.');
  process.exit(1);
}
console.log('[bundle-budget] PASS');
