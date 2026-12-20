#!/usr/bin/env node
/**
 * Natero — Rebrand Leak Audit
 * Flags legacy "agentsroom" / "melviro" identifiers in runtime code and public config,
 * while explicitly permitting documented one-time migration and legacy-compat checks.
 */

import fs from 'node:fs';
import path from 'node:path';

const LEGACY_RE = /\b(agentsroom|melviro)\b/i;

const SCAN_ROOTS = [
  'desktop/src',
  'desktop/electron',
  'desktop/index.html',
  'desktop/package.json',
  'desktop/build',
  'website',
];

const IGNORE_DIRS = new Set([
  'node_modules',
  'dist',
  'dist-release',
  '__pycache__',
  '.git',
]);

const TEXT_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.cjs',
  '.mjs',
  '.json',
  '.css',
  '.html',
  '.py',
  '.sh',
  '.md',
  '.yml',
  '.yaml',
  '.toml',
  '.txt',
  '.svg',
]);

// Lines documenting explicit 1-time migration / audit guards are allowed.
const ALLOW_LINE_PATTERNS = [
  /rebrand-audit-allow/i,
  /LEGACY_DATA_DIR/,
  /legacy.*(migration|import|fallback|alias)/i,
  /migrat(e|ed|ing|ion).*?(melviro|agentsroom)/i,
  /agentsroom-rs/,
  /\.local', 'share', 'melviro', 'state\.json/,
  /melviro-theme/,
  /delete\s+prevServers\.(agentsroom|melviro)/,
  /\.agentsroom\//,
  /\.melviro\//,
  /AGENTSROOM_/,
  /MELVIRO_/,
];

function isAllowedLine(relPath, line) {
  // Explicit denylist entries in electron/main.cjs blocking legacy env vars are valid security controls.
  if (relPath.startsWith('desktop/electron/') && /deny|block|strip|MIGRAT|LEGACY/i.test(line)) {
    return true;
  }
  return ALLOW_LINE_PATTERNS.some((re) => re.test(line));
}

function collectFiles(target, out) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    const ext = path.extname(target).toLowerCase();
    const base = path.basename(target);
    if (TEXT_EXTS.has(ext) || base === 'natero-ctl') {
      out.push(target);
    }
    return;
  }
  if (!stat.isDirectory()) return;
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    collectFiles(path.join(target, entry.name), out);
  }
}

function main() {
  const root = process.cwd();
  const files = [];
  for (const rel of SCAN_ROOTS) {
    collectFiles(path.join(root, rel), files);
  }

  const leaks = [];
  for (const file of files) {
    const relPath = path.relative(root, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (LEGACY_RE.test(line) && !isAllowedLine(relPath, line)) {
        leaks.push({ file: relPath, line: i + 1, text: line.trim().slice(0, 140) });
      }
    }
  }

  console.log(`[rebrand-audit] Scanned ${files.length} files.`);
  if (leaks.length > 0) {
    console.error(`[rebrand-audit] FAIL: Found ${leaks.length} legacy reference(s):`);
    for (const leak of leaks.slice(0, 100)) {
      console.error(`  ${leak.file}:${leak.line}: ${leak.text}`);
    }
    if (leaks.length > 100) {
      console.error(`  ... and ${leaks.length - 100} more.`);
    }
    process.exit(1);
  }
  console.log('[rebrand-audit] PASS: Zero unapproved legacy references found.');
}

main();
