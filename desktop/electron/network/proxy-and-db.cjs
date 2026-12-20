'use strict';

const { ok, err } = require('../core/result.cjs');

const WRITE_SQL_RE = /^\s*(?:INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|REPLACE|MERGE|CALL|EXEC|EXECUTE|VACUUM|ATTACH|DETACH)\b/i;
const MULTI_STMT_MUTATE_RE = /;\s*(?:INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE)\b/i;
const ALLOWED_PROXY_PROTOCOLS = new Set(['http:', 'https:', 'socks5:', 'socks5h:']);

/**
 * Validate and build isolated per-agent HTTP/SOCKS5 network proxy env vars.
 */
function buildAgentProxyEnv(proxyConfig) {
  if (!proxyConfig || !proxyConfig.enabled) return ok({});
  const raw = String(proxyConfig.url || '').trim();
  if (!raw || raw.includes('\0') || /[\r\n]/.test(raw)) {
    return err('INVALID_PROXY', 'Proxy URL must be a valid non-empty string without control characters.');
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return err('INVALID_PROXY', `Malformed proxy URL: ${raw}`);
  }
  if (!ALLOWED_PROXY_PROTOCOLS.has(parsed.protocol) || !parsed.hostname) {
    return err('INVALID_PROXY', `Unsupported proxy protocol "${parsed.protocol}" (allowed: http, https, socks5, socks5h).`);
  }
  const noProxy = Array.isArray(proxyConfig.noProxy)
    ? proxyConfig.noProxy.map((x) => String(x).trim()).filter(Boolean).join(',')
    : '127.0.0.1,localhost,::1';
  const urlStr = parsed.toString().replace(/\/$/, '');
  return ok({
    HTTP_PROXY: urlStr,
    HTTPS_PROXY: urlStr,
    ALL_PROXY: urlStr,
    NO_PROXY: noProxy,
    http_proxy: urlStr,
    https_proxy: urlStr,
    all_proxy: urlStr,
    no_proxy: noProxy,
  });
}

/**
 * Enforce read-only-by-default SQL guard before executing agent DB queries.
 * Blocks DDL/DML writes and stacked mutating statements unless explicitly approved.
 */
function validateReadOnlySql(sql, { allowWrite = false } = {}) {
  if (typeof sql !== 'string' || !sql.trim()) {
    return err('INVALID_SQL', 'SQL query must be a non-empty string.');
  }
  if (sql.includes('\0')) {
    return err('INVALID_SQL', 'SQL query contains disallowed null byte.');
  }
  const stripped = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
  if (!stripped) {
    return err('INVALID_SQL', 'SQL query contains only comments.');
  }
  if (!allowWrite) {
    if (WRITE_SQL_RE.test(stripped) || MULTI_STMT_MUTATE_RE.test(stripped)) {
      return err(
        'WRITE_SQL_BLOCKED',
        'Database queries run in read-only mode by default. Explicit human approval is required for write/DDL statements.'
      );
    }
  }
  return ok({ query: stripped, readOnly: !allowWrite });
}

/**
 * Validate opt-in localhost HTTPS preview tunnel request (OFF by default).
 */
function validatePreviewTunnelRequest({ enabled = false, localPort = 0, ttlMinutes = 30 } = {}) {
  if (!enabled) {
    return err('TUNNEL_DISABLED', 'Public localhost preview tunnel is disabled by default for security.');
  }
  const port = Number(localPort);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return err('INVALID_PORT', 'Preview tunnel requires an unprivileged local port (1024-65535).');
  }
  const ttl = Number(ttlMinutes);
  if (!Number.isInteger(ttl) || ttl < 5 || ttl > 240) {
    return err('INVALID_TTL', 'Preview tunnel TTL must be between 5 and 240 minutes.');
  }
  return ok({ target: `http://127.0.0.1:${port}`, ttlMinutes: ttl });
}

module.exports = {
  buildAgentProxyEnv,
  validateReadOnlySql,
  validatePreviewTunnelRequest,
};
