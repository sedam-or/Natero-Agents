'use strict';

const { ok, err } = require('../core/result.cjs');

/**
 * Zero-read secret broker provider registry (8 enterprise secret managers).
 * Secrets are fetched ephemerally at launch into a sanitized child env and
 * scrubbed from all stdout/stderr/MCP/log streams — NEVER written to disk.
 */
const SECRET_BROKERS = Object.freeze([
  { id: 'infisical', label: 'Infisical', cli: 'infisical', mode: 'exec-wrapper' },
  { id: 'doppler', label: 'Doppler', cli: 'doppler', mode: 'exec-wrapper' },
  { id: '1password', label: '1Password CLI', cli: 'op', mode: 'exec-wrapper' },
  { id: 'aws-secrets-manager', label: 'AWS Secrets Manager', cli: 'aws', mode: 'ephemeral-fetch' },
  { id: 'hashicorp-vault', label: 'HashiCorp Vault', cli: 'vault', mode: 'ephemeral-fetch' },
  { id: 'bitwarden-secrets', label: 'Bitwarden Secrets Manager', cli: 'bws', mode: 'exec-wrapper' },
  { id: 'openbao', label: 'OpenBao', cli: 'bao', mode: 'ephemeral-fetch' },
  { id: 'akeyless', label: 'Akeyless', cli: 'akeyless', mode: 'ephemeral-fetch' },
]);

const BROKER_BY_ID = new Map(SECRET_BROKERS.map((b) => [b.id, b]));

const GENERIC_SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |OPENSSH |EC |DSA |ENCRYPTED )?PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+PRIVATE KEY-----/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}\b/gi,
];

function getSecretBrokerSpec(brokerId) {
  if (!brokerId || typeof brokerId !== 'string') return null;
  return BROKER_BY_ID.get(brokerId.trim().toLowerCase()) || null;
}

/**
 * Create a high-assurance output redactor that masks exact secret values
 * (raw, URL-encoded, Base64) and common token/key formats.
 */
function createSecretRedactor(secretValues = [], replacement = '[REDACTED]') {
  const literals = new Set();
  for (const raw of secretValues) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (trimmed.length < 6) continue;
    literals.add(trimmed);
    const enc = encodeURIComponent(trimmed);
    if (enc !== trimmed) literals.add(enc);
    const b64 = Buffer.from(trimmed, 'utf8').toString('base64');
    if (b64.length >= 8) literals.add(b64);
  }
  // Longest first prevents partial leakage when one secret is a substring of another
  const sortedLiterals = Array.from(literals).sort((a, b) => b.length - a.length);

  return function redact(input) {
    if (typeof input !== 'string' || !input) return '';
    let out = input;
    for (const secret of sortedLiterals) {
      if (out.includes(secret)) {
        out = out.split(secret).join(replacement);
      }
    }
    for (const pattern of GENERIC_SECRET_PATTERNS) {
      pattern.lastIndex = 0;
      out = out.replace(pattern, replacement);
    }
    return out;
  };
}

/**
 * Resolve secrets through a registered broker adapter (fail-closed if unavailable).
 */
async function resolveSecretsWithBroker(brokerId, request, adapters = {}) {
  const spec = getSecretBrokerSpec(brokerId);
  if (!spec) {
    return err('UNKNOWN_BROKER', `Unsupported secret broker: ${String(brokerId)}`);
  }
  const adapter = adapters[spec.id];
  if (!adapter || typeof adapter.fetch !== 'function') {
    return err(
      'BROKER_NOT_CONFIGURED',
      `Secret broker "${spec.label}" is not configured. Fail-closed: refusing to launch without required secrets.`
    );
  }
  try {
    const fetched = await adapter.fetch(request || {});
    if (!fetched || typeof fetched !== 'object' || Array.isArray(fetched)) {
      return err('BROKER_INVALID_RESPONSE', `Secret broker "${spec.label}" returned an invalid secret map.`);
    }
    const clean = {};
    for (const [k, v] of Object.entries(fetched)) {
      if (typeof v === 'string' && !v.includes('\0') && /^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) {
        clean[k] = v;
      }
    }
    return ok({ broker: spec.id, env: clean, redactor: createSecretRedactor(Object.values(clean)) });
  } catch (e) {
    return err(
      'BROKER_FETCH_FAILED',
      `Failed fetching secrets from ${spec.label}: ${e && e.message ? e.message : 'unknown error'}`
    );
  }
}

module.exports = {
  SECRET_BROKERS,
  getSecretBrokerSpec,
  createSecretRedactor,
  resolveSecretsWithBroker,
};
