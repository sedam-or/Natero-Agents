#!/usr/bin/env node
/**
 * Natero — Public-Repository Boundary Audit (#97 / M4-PRIV-04)
 *
 * Fails closed (exit 1) when private-repo assets, real public IPv4 literals,
 * hardcoded developer home directories, or personal Gmail addresses appear in
 * tracked files of the public Apache-2.0 repository.
 *
 * Usage:
 *   node scripts/public-boundary-audit.mjs [--root <repo-dir>]
 *
 * Escape hatch (single line only, with justification):
 *   Add `boundary-ignore` in a comment on that line.
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_PATH_PATTERNS = [
  { id: 'FORBIDDEN_WEBSITE', re: /^website\//i },
  { id: 'FORBIDDEN_BRAND', re: /^brand\//i },
  { id: 'FORBIDDEN_INFRA', re: /^infra\//i },
  { id: 'FORBIDDEN_ADRS', re: /^docs\/adrs\//i },
  { id: 'FORBIDDEN_RFCS', re: /^docs\/rfcs\//i },
  { id: 'FORBIDDEN_SECURITY_INTERNAL', re: /^docs\/security\//i },
  { id: 'FORBIDDEN_EXPLANATION_INTERNAL', re: /^docs\/explanation\//i },
  { id: 'FORBIDDEN_HOWTO_INTERNAL', re: /^docs\/how-to\//i },
  { id: 'FORBIDDEN_INTERNAL_REFERENCE', re: /^docs\/reference\/(?!env-and-mcp\.md$).+\.md$/i },
  { id: 'FORBIDDEN_QA_INTERNAL', re: /^scripts\/qa\//i },
  { id: 'FORBIDDEN_BLENDER_INTERNAL', re: /^scripts\/blender\//i },
  { id: 'FORBIDDEN_AGENTS_MD', re: /^AGENTS\.md$/i },
  { id: 'FORBIDDEN_BLENDER_SOURCE', re: /(^|\/)render_natero\.py$/i },
];

// SHA-256 (first 16 hex chars, lowercased) of disallowed personal identifier tokens
// so no plaintext personal identifiers are stored inside this audit script.
const FORBIDDEN_TOKEN_HASHES = new Set([
  'ed08c290d7e22f7b',
  '78acce80f15d95d0',
  '73d9b8694ea22640',
  '153df5160fada7f1',
  'b3cb7d030fce5d18',
]);

const BINARY_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.ico',
  '.icns',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.glb',
  '.gltf',
  '.pdf',
  '.zip',
  '.gz',
  '.tar',
  '.appimage',
  '.exe',
  '.dmg',
  '.deb',
  '.iso',
  '.vmdk',
]);

const SKIP_CONTENT_FILES = new Set([
  'scripts/public-boundary-audit.mjs',
  'desktop/package-lock.json',
]);

const ALLOWED_HOME_USERS = new Set([
  'natero',
  'agent',
  'user',
  'username',
  'runner',
  'ubuntu',
  'dev',
  'app',
  'node',
  'builder',
  'example',
  'your-user',
]);

const GMAIL_RE = /[A-Za-z0-9._%+-]+@gmail\.com\b/i;
const HOME_PATH_RE = /(?:^|[\s"'`=(:])\/home\/([A-Za-z0-9._-]+)\//g;
const IPV4_RE = /\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g;
const ALLOW_DNS_IPS = new Set(['1.1.1.1', '8.8.8.8', '8.8.4.4', '9.9.9.9']);

function parseArgs(argv) {
  let root = process.cwd();
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root' && argv[i + 1]) {
      root = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return { root };
}

function shortHash(value) {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 8);
}

function isAllowedIpv4(a, b, c, d) {
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const ip = `${a}.${b}.${c}.${d}`;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (ip === '169.254.169.254') return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (ALLOW_DNS_IPS.has(ip)) return true;
  return false;
}

function listTrackedFiles(root) {
  const out = execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 16 * 1024 * 1024,
  });
  return out
    .split('\0')
    .map((entry) => entry.replace(/\\/g, '/'))
    .filter(Boolean);
}

function scanFileContent(relPath, content, findings) {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes('boundary-ignore')) continue;

    const tokens = line.toLowerCase().match(/[a-z0-9]{4,}/g) || [];
    for (const tok of tokens) {
      const h = crypto.createHash('sha256').update(tok).digest('hex').slice(0, 16);
      if (FORBIDDEN_TOKEN_HASHES.has(h)) {
        findings.push({
          rule: 'PERSONAL_OR_INTERNAL_TOKEN',
          file: relPath,
          line: i + 1,
          detail: `redacted token hash:${h.slice(0, 8)}`,
        });
      }
    }

    if (GMAIL_RE.test(line)) {
      findings.push({
        rule: 'PERSONAL_GMAIL',
        file: relPath,
        line: i + 1,
        detail: `redacted sha256:${shortHash(line.trim())}`,
      });
    }

    HOME_PATH_RE.lastIndex = 0;
    let homeMatch;
    while ((homeMatch = HOME_PATH_RE.exec(line)) !== null) {
      const user = homeMatch[1].toLowerCase();
      if (!ALLOWED_HOME_USERS.has(user) && !user.startsWith('$')) {
        findings.push({
          rule: 'HARDCODED_HOME_PATH',
          file: relPath,
          line: i + 1,
          detail: `user-token sha256:${shortHash(user)}`,
        });
      }
    }

    IPV4_RE.lastIndex = 0;
    let ipMatch;
    while ((ipMatch = IPV4_RE.exec(line)) !== null) {
      const a = Number(ipMatch[1]);
      const b = Number(ipMatch[2]);
      const c = Number(ipMatch[3]);
      const d = Number(ipMatch[4]);
      if (!isAllowedIpv4(a, b, c, d)) {
        findings.push({
          rule: 'NON_DOC_PUBLIC_IPV4',
          file: relPath,
          line: i + 1,
          detail: `${a}.${b}.x.x (sha256:${shortHash(ipMatch[0])})`,
        });
      }
    }
  }
}

function main() {
  const { root } = parseArgs(process.argv.slice(2));
  let files;
  try {
    files = listTrackedFiles(root);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[public-boundary-audit] ERROR: Unable to list tracked files: ${msg}`);
    process.exit(2);
  }

  const findings = [];
  let scanned = 0;

  for (const relPath of files) {
    for (const rule of FORBIDDEN_PATH_PATTERNS) {
      if (rule.re.test(relPath)) {
        findings.push({
          rule: rule.id,
          file: relPath,
          line: 0,
          detail: 'forbidden private-repo path tracked in public repo',
        });
      }
    }

    if (SKIP_CONTENT_FILES.has(relPath)) continue;
    const ext = path.extname(relPath).toLowerCase();
    if (BINARY_EXTS.has(ext) || relPath.endsWith('.lock')) continue;

    const absPath = path.join(root, relPath);
    if (!fs.existsSync(absPath)) continue;
    let stat;
    try {
      stat = fs.statSync(absPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[public-boundary-audit] ERROR: stat failed for ${relPath}: ${msg}`);
      process.exit(2);
    }
    if (!stat.isFile() || stat.size > 4 * 1024 * 1024) continue;

    const content = fs.readFileSync(absPath, 'utf8');
    scanned += 1;
    scanFileContent(relPath, content, findings);
  }

  console.log(`[public-boundary-audit] Checked ${files.length} tracked paths (${scanned} text files scanned).`);
  if (findings.length > 0) {
    console.error(`[public-boundary-audit] FAIL: ${findings.length} boundary violation(s) found:`);
    for (const f of findings.slice(0, 100)) {
      const loc = f.line > 0 ? `${f.file}:${f.line}` : f.file;
      console.error(`  [${f.rule}] ${loc} — ${f.detail}`);
    }
    process.exit(1);
  }
  console.log('[public-boundary-audit] PASS: Zero private-repo boundary violations found.');
}

main();
