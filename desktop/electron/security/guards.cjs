'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { URL, fileURLToPath } = require('url');

const PARENT_STRIP_ENV_KEYS = new Set([
  'APPDIR',
  'APPIMAGE',
  'ARGV0',
  'OWD',
  'REDIRECT_APPIMAGE',
  'TARGET_APPIMAGE',
  'APPIMAGE_SILENT_INSTALL',
  'ELECTRON_RUN_AS_NODE',
  'NODE_OPTIONS',
  'NODE_PATH',
  'PYTHONHOME',
  'PYTHONPATH',
  'LD_PRELOAD',
  'LD_AUDIT',
  'CHROME_DESKTOP',
  'ORIGINAL_XDG_CURRENT_DESKTOP',
]);

const PARENT_STRIP_ENV_PREFIXES = [
  'DYLD_',
  'PYTHON',
  'ELECTRON_',
  'NATERO_',
  'MELVIRO_',
  'AGENTSROOM_',
];

const BLOCKED_AGENT_ENV_EXACT = new Set([
  'PATH',
  'HOME',
  'SHELL',
  'USER',
  'LOGNAME',
  'NODE_OPTIONS',
  'NODE_PATH',
  'TERM',
  'COLORTERM',
  'OPENCODE_CONFIG',
  'GEMINI_SYSTEM_MD',
  'CODEX_HOME',
  'XDG_DATA_HOME',
  'XDG_CONFIG_HOME',
]);

const BLOCKED_AGENT_ENV_PREFIXES = [
  'LD_',
  'DYLD_',
  'PYTHON',
  'ELECTRON_',
  'NATERO_',
  'MELVIRO_',
  'AGENTSROOM_',
  'APPIMAGE',
  'APPDIR',
];

function stripAppImageMountPaths(pathStr, keepDir) {
  if (!pathStr) return '';
  return pathStr
    .split(':')
    .filter((entry) => {
      if (!entry) return false;
      if (keepDir && entry === keepDir) return true;
      return !entry.startsWith('/tmp/.mount_');
    })
    .join(':');
}

function isBlockedAgentEnvKey(key) {
  if (!key || typeof key !== 'string') return true;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return true;
  const upper = key.toUpperCase();
  if (BLOCKED_AGENT_ENV_EXACT.has(upper)) return true;
  return BLOCKED_AGENT_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix));
}

function sanitizeAgentEnvVars(rawEnv) {
  const safe = {};
  if (!rawEnv || typeof rawEnv !== 'object' || Array.isArray(rawEnv)) return safe;
  for (const [k, v] of Object.entries(rawEnv)) {
    if (isBlockedAgentEnvKey(k)) continue;
    if (v === undefined || v === null) continue;
    const str = String(v);
    if (str.includes('\0')) continue;
    safe[k] = str;
  }
  return safe;
}

/**
 * Constant-time string comparison (prevents timing side channels, CWE-208).
 */
function timingSafeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Strict Host header validation for loopback TCP or Unix Domain Socket HTTP requests.
 */
function isAllowedHostHeader(hostHeader, { isSocket = false, port = 0 } = {}) {
  const host = String(hostHeader || '').trim().toLowerCase();
  if (!host) return false;
  if (isSocket) {
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'natero.local' ||
      host === 'unix'
    );
  }
  if (!port || port <= 0) return false;
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

function isStrictHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !!parsed.hostname;
  } catch {
    return false;
  }
}

function normalizeBrowserUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { ok: false, error: 'URL must be a string' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL is empty' };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return { ok: false, error: 'URL contains disallowed control characters' };
  }

  let candidate = trimmed;
  const isBareLocalHostPort = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/i.test(candidate);
  if (isBareLocalHostPort) {
    candidate = `http://${candidate}`;
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    const scheme = candidate.slice(0, candidate.indexOf(':')).toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return { ok: false, error: `Blocked URL scheme "${scheme}:" (only http/https allowed)` };
    }
  } else {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Invalid URL format' };
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed' };
  }
  return { ok: true, url: parsed.toString() };
}

function isSafeExternalUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'https:' && !!parsed.hostname;
  } catch {
    return false;
  }
}

function isAllowedAppOrigin(urlStr, distDir, distIndex, devUrl = process.env.VITE_DEV_SERVER_URL) {
  if (!urlStr || typeof urlStr !== 'string') return false;
  if (devUrl) {
    try {
      if (new URL(urlStr).origin === new URL(devUrl).origin) return true;
    } catch {
      // Ignore malformed dev URL and fall through to packaged file check.
    }
  }
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol === 'file:') {
      const filePath = path.resolve(fileURLToPath(parsed));
      return filePath === distIndex || filePath.startsWith(distDir + path.sep);
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Fail-closed workspace validation — NEVER falls back to $HOME or DATA_DIR.
 */
function resolveValidWorkspacePath(room) {
  if (!room || typeof room.workspace_path !== 'string' || !room.workspace_path.trim()) {
    return null;
  }
  const resolved = path.resolve(room.workspace_path.trim());
  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      return null;
    }
    return resolved;
  } catch {
    return null;
  }
}

module.exports = {
  PARENT_STRIP_ENV_KEYS,
  PARENT_STRIP_ENV_PREFIXES,
  BLOCKED_AGENT_ENV_EXACT,
  BLOCKED_AGENT_ENV_PREFIXES,
  stripAppImageMountPaths,
  isBlockedAgentEnvKey,
  sanitizeAgentEnvVars,
  timingSafeStringEqual,
  isAllowedHostHeader,
  isStrictHttpUrl,
  normalizeBrowserUrl,
  isSafeExternalUrl,
  isAllowedAppOrigin,
  resolveValidWorkspacePath,
};
