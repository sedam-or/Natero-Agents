#!/usr/bin/env node
/**
 * Natero — Lockfile Install-Script & Registry Integrity Gate
 * Fails closed if any package introduces an unapproved install/postinstall script,
 * resolves outside https://registry.npmjs.org/, or lacks a sha512 integrity hash.
 */

import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_INSTALL_SCRIPTS = new Set([
  'node_modules/electron',
  'node_modules/electron-winstaller', // reviewed 23-line select-7z-arch.js (local vendor copy only)
  'node_modules/esbuild',
  'node_modules/fsevents',
  'node_modules/node-pty', // never run: installs use --ignore-scripts, and the shipped prebuilds are used
]);

const ALLOWED_REGISTRY_PREFIX = 'https://registry.npmjs.org/';

function parseArgs(argv) {
  const idx = argv.indexOf('--lockfile');
  if (idx !== -1 && argv[idx + 1]) {
    return path.resolve(argv[idx + 1]);
  }
  return path.resolve(process.cwd(), 'desktop/package-lock.json');
}

function main() {
  const lockPath = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(lockPath)) {
    console.error(`[verify-install-scripts] Lockfile not found: ${lockPath}`);
    process.exit(1);
  }

  let lock;
  try {
    lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  } catch (err) {
    console.error(`[verify-install-scripts] Failed to parse lockfile JSON: ${err.message}`);
    process.exit(1);
  }

  if (lock.lockfileVersion !== 3) {
    console.error(
      `[verify-install-scripts] Expected lockfileVersion 3, got ${String(lock.lockfileVersion)}`
    );
    process.exit(1);
  }

  const packages = lock.packages ?? {};
  const unapprovedScripts = [];
  const badResolved = [];
  const badIntegrity = [];
  const approvedFound = [];

  for (const [pkgKey, meta] of Object.entries(packages)) {
    if (!pkgKey || !meta || typeof meta !== 'object') continue;
    if (meta.link === true) continue;

    if (meta.hasInstallScript === true) {
      if (ALLOWED_INSTALL_SCRIPTS.has(pkgKey)) {
        approvedFound.push(`${pkgKey}@${meta.version ?? 'unknown'}`);
      } else {
        unapprovedScripts.push(`${pkgKey}@${meta.version ?? 'unknown'}`);
      }
    }

    if (typeof meta.resolved !== 'string' || !meta.resolved.startsWith(ALLOWED_REGISTRY_PREFIX)) {
      badResolved.push(`${pkgKey} => ${String(meta.resolved ?? 'MISSING')}`);
    }

    if (typeof meta.integrity !== 'string' || !meta.integrity.startsWith('sha512-')) {
      badIntegrity.push(`${pkgKey} => ${String(meta.integrity ?? 'MISSING')}`);
    }
  }

  console.log(
    `[verify-install-scripts] Checked ${Object.keys(packages).length} lockfile entries in ${path.relative(process.cwd(), lockPath) || lockPath}`
  );
  console.log(`[verify-install-scripts] Approved install scripts: ${approvedFound.join(', ') || '(none)'}`);

  let failed = false;
  if (unapprovedScripts.length > 0) {
    console.error('[verify-install-scripts] FAIL: Unapproved install scripts detected:');
    for (const s of unapprovedScripts) console.error(`  - ${s}`);
    failed = true;
  }
  if (badResolved.length > 0) {
    console.error('[verify-install-scripts] FAIL: Disallowed resolved registry URLs:');
    for (const r of badResolved) console.error(`  - ${r}`);
    failed = true;
  }
  if (badIntegrity.length > 0) {
    console.error('[verify-install-scripts] FAIL: Missing/weak integrity hashes (require sha512-):');
    for (const i of badIntegrity) console.error(`  - ${i}`);
    failed = true;
  }

  if (failed) {
    console.error(
      '[verify-install-scripts] Add reviewed packages to ALLOWED_INSTALL_SCRIPTS via CODEOWNERS PR.'
    );
    process.exit(1);
  }
  console.log('[verify-install-scripts] PASS');
}

main();
