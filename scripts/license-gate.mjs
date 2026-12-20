#!/usr/bin/env node
/**
 * Natero — Apache-2.0 Compatible Dependency License Gate
 * Reads desktop/package-lock.json with zero external dependencies.
 * Blocks GPL/AGPL/LGPL/SSPL/BSL/BUSL/EUPL/CC-BY-NC/UNKNOWN.
 */

import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_LICENSES = new Set([
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'Zlib',
  // Reviewed permissive transitive exceptions (attributed in NOTICE / THIRD_PARTY_NOTICES):
  'BlueOak-1.0.0',
  'Python-2.0',
]);

const DEV_ONLY_ALLOWED = new Set([
  'CC-BY-4.0', // caniuse-lite: build-time browserslist DB only, never shipped in runtime bundle
]);

const WARN_LICENSES = new Set([
  'WTFPL', // tracked legal review item (truncate-utf8-bytes); fails with --strict-wtfpl
]);

const BLOCKED_PREFIXES = [
  'GPL',
  'AGPL',
  'LGPL',
  'SSPL',
  'BSL',
  'BUSL',
  'EUPL',
  'CC-BY-NC',
  'CC-BY-ND',
];

function evaluateExpression(expr, isDev, strictWtfpl) {
  if (!expr || typeof expr !== 'string') {
    return { status: 'fail', reason: 'MISSING_LICENSE' };
  }
  const clean = expr.trim().replace(/^\((.*)\)$/, '$1').trim();

  // Handle simple disjunctive SPDX expressions ("A OR B"): pass if any branch is allowed.
  if (/\s+OR\s+/.test(clean) && !/\s+AND\s+/.test(clean)) {
    const branches = clean.split(/\s+OR\s+/).map((b) => b.trim().replace(/^\((.*)\)$/, '$1'));
    const results = branches.map((b) => evaluateSingle(b, isDev, strictWtfpl));
    if (results.some((r) => r.status === 'pass')) return { status: 'pass', reason: `OR:${clean}` };
    if (results.some((r) => r.status === 'warn')) return { status: 'warn', reason: `OR:${clean}` };
    return { status: 'fail', reason: `OR_NONE_ALLOWED:${clean}` };
  }

  // Handle simple conjunctive expressions ("A AND B"): every branch must pass.
  if (/\s+AND\s+/.test(clean)) {
    const branches = clean.split(/\s+AND\s+/).map((b) => b.trim().replace(/^\((.*)\)$/, '$1'));
    const results = branches.map((b) => evaluateSingle(b, isDev, strictWtfpl));
    const fail = results.find((r) => r.status === 'fail');
    if (fail) return fail;
    const warn = results.find((r) => r.status === 'warn');
    if (warn) return warn;
    return { status: 'pass', reason: `AND:${clean}` };
  }

  return evaluateSingle(clean, isDev, strictWtfpl);
}

function evaluateSingle(lic, isDev, strictWtfpl) {
  if (ALLOWED_LICENSES.has(lic)) return { status: 'pass', reason: lic };
  if (DEV_ONLY_ALLOWED.has(lic)) {
    return isDev
      ? { status: 'pass', reason: `${lic} (dev-only)` }
      : { status: 'fail', reason: `${lic}_IN_RUNTIME_DEP` };
  }
  if (WARN_LICENSES.has(lic)) {
    return strictWtfpl
      ? { status: 'fail', reason: `${lic}_STRICT_BLOCKED` }
      : { status: 'warn', reason: `${lic} (tracked exception)` };
  }
  if (BLOCKED_PREFIXES.some((p) => lic.toUpperCase().startsWith(p))) {
    return { status: 'fail', reason: `COPYLEFT_BLOCKED:${lic}` };
  }
  return { status: 'fail', reason: `UNAPPROVED:${lic}` };
}

function main() {
  const args = process.argv.slice(2);
  const strictWtfpl = args.includes('--strict-wtfpl');
  const lockIdx = args.indexOf('--lockfile');
  const lockPath =
    lockIdx !== -1 && args[lockIdx + 1]
      ? path.resolve(args[lockIdx + 1])
      : path.resolve(process.cwd(), 'desktop/package-lock.json');

  if (!fs.existsSync(lockPath)) {
    console.error(`[license-gate] Lockfile not found: ${lockPath}`);
    process.exit(1);
  }

  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const packages = lock.packages ?? {};
  const failures = [];
  const warnings = [];
  let checked = 0;

  for (const [pkgKey, meta] of Object.entries(packages)) {
    if (!meta || typeof meta !== 'object' || meta.link === true) continue;
    // Root package validated separately against Apache-2.0.
    if (!pkgKey) {
      if (meta.license !== 'Apache-2.0') {
        warnings.push(`root package license is "${String(meta.license ?? 'MISSING')}" (target: Apache-2.0)`);
      }
      continue;
    }
    checked++;
    const res = evaluateExpression(meta.license, meta.dev === true, strictWtfpl);
    if (res.status === 'fail') {
      failures.push(`${pkgKey}@${meta.version ?? '?'} => ${res.reason}`);
    } else if (res.status === 'warn') {
      warnings.push(`${pkgKey}@${meta.version ?? '?'} => ${res.reason}`);
    }
  }

  console.log(`[license-gate] Evaluated ${checked} dependencies (Apache-2.0 compatibility policy).`);
  for (const w of warnings) console.warn(`[license-gate] WARN: ${w}`);
  if (failures.length > 0) {
    console.error(`[license-gate] FAIL: ${failures.length} incompatible/unapproved license(s):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log('[license-gate] PASS');
}

main();
