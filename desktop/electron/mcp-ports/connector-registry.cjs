'use strict';

// SPDX-License-Identifier: Apache-2.0

const fs = require('node:fs');
const path = require('node:path');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject } = require('../core/validation.cjs');
const { SECRET_BROKERS, createSecretRedactor } = require('../security/secret-broker.cjs');

const SECRET_REF_RE = /^\$\{SECRET_REF:([a-z0-9-]+):([^}\s]+)\}$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const SHELL_WRAPPER_BINS = new Set(['sh', 'bash', 'zsh', 'dash', 'cmd', 'cmd.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe']);
const BROKER_IDS = new Set(SECRET_BROKERS.map((b) => b.id));

const LITERAL_SECRET_PATTERNS = Object.freeze([
  { id: 'PRIVATE_KEY', re: /-----BEGIN (?:RSA |OPENSSH |EC |DSA |ENCRYPTED )?PRIVATE KEY-----/ },
  { id: 'GITHUB_TOKEN', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { id: 'GITHUB_PAT', re: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { id: 'SLACK_TOKEN', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: 'ATLASSIAN_TOKEN', re: /\bATATT[A-Za-z0-9_\-=]{16,}\b/ },
  { id: 'OPENAI_OR_ANTHROPIC_KEY', re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/ },
  { id: 'AWS_ACCESS_KEY', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: 'RAW_BEARER_TOKEN', re: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}\b/i },
]);

const EXACT_SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256_DIGEST_RE = /@sha256:(?:[0-9a-f]{64}|<PIN_SHA256_DIGEST>)$/;
const PIN_PLACEHOLDER_RE = /<PIN_[A-Z0-9_]+>$/;

/**
 * Recursively scan a JSON value for embedded plaintext secret literals.
 */
function scanObjectForSecrets(value, jsonPath = '$') {
  const hits = [];
  if (typeof value === 'string') {
    if (SECRET_REF_RE.test(value)) return hits;
    for (const pattern of LITERAL_SECRET_PATTERNS) {
      if (pattern.re.test(value)) {
        hits.push({ path: jsonPath, rule: pattern.id });
      }
    }
    return hits;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      hits.push(...scanObjectForSecrets(value[i], `${jsonPath}[${i}]`));
    }
    return hits;
  }
  if (isPlainObject(value)) {
    for (const [k, v] of Object.entries(value)) {
      hits.push(...scanObjectForSecrets(v, `${jsonPath}.${k}`));
    }
  }
  return hits;
}

/**
 * Validate a ${SECRET_REF:<broker>:<path>} placeholder.
 */
function validateSecretRef(ref) {
  if (typeof ref !== 'string') {
    return err('INVALID_SECRET_REF', 'Secret reference must be a string');
  }
  const m = SECRET_REF_RE.exec(ref.trim());
  if (!m) {
    return err('INVALID_SECRET_REF', 'Credential must use ${SECRET_REF:<broker>:<path>} syntax');
  }
  const broker = m[1];
  if (!BROKER_IDS.has(broker)) {
    return err('UNKNOWN_BROKER', `Secret broker "${broker}" is not registered in Natero secret-broker.cjs`);
  }
  return ok({ broker, secretPath: m[2] });
}

/**
 * Validate remote connector URL: HTTPS required unless exact loopback host or ${SECRET_REF:...}.
 */
function validateUrlSecurity(rawUrl, fieldName = 'url') {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return err('INVALID_URL', `${fieldName} must be a non-empty string`);
  }
  const trimmed = rawUrl.trim();
  if (SECRET_REF_RE.test(trimmed)) {
    return validateSecretRef(trimmed);
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (e) {
    return err('INVALID_URL', `${fieldName} is not a valid URL: ${e && e.message ? e.message : 'parse error'}`);
  }
  if (parsed.username || parsed.password) {
    return err('URL_EMBEDDED_CREDENTIALS', `${fieldName} must not embed username/password credentials`);
  }
  if (parsed.protocol === 'https:') {
    return ok(parsed.toString());
  }
  if (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    return ok(parsed.toString());
  }
  return err('INSECURE_URL', `${fieldName} must use https:// (http:// is allowed only for loopback hosts)`);
}

/**
 * Reject mutable @latest or unpinned package/image references.
 */
function validatePackagePin(spec, fieldName = 'package_pin') {
  if (typeof spec !== 'string' || !spec.trim()) {
    return err('INVALID_PACKAGE_PIN', `${fieldName} must be a non-empty string`);
  }
  const trimmed = spec.trim();
  if (/@latest\b/i.test(trimmed) || /:latest\b/i.test(trimmed)) {
    return err('UNPINNED_LATEST', `${fieldName} must not use mutable @latest or :latest tag`);
  }
  if (SHA256_DIGEST_RE.test(trimmed) || PIN_PLACEHOLDER_RE.test(trimmed)) {
    return ok(trimmed);
  }
  // Support npm (@scope/pkg@1.2.3) and pip (pkg==1.2.3)
  const eqIdx = trimmed.indexOf('==');
  if (eqIdx > 0) {
    const ver = trimmed.slice(eqIdx + 2);
    if (EXACT_SEMVER_RE.test(ver)) return ok(trimmed);
    return err('UNPINNED_PACKAGE', `${fieldName} must pin an exact version (got "${ver}")`);
  }
  const lastAt = trimmed.lastIndexOf('@');
  if (lastAt > 0) {
    const ver = trimmed.slice(lastAt + 1);
    if (EXACT_SEMVER_RE.test(ver)) return ok(trimmed);
    return err('UNPINNED_PACKAGE', `${fieldName} must pin an exact semver version (got "${ver}")`);
  }
  return err('UNPINNED_PACKAGE', `${fieldName} lacks an exact version pin or sha256 digest`);
}

/**
 * Validate a single connector definition inside natero-connectors manifest.
 */
function validateConnectorConfig(connectorId, cfg, { requireTemplateDefaults = true } = {}) {
  const issues = [];
  if (!isPlainObject(cfg)) {
    return err('INVALID_CONNECTOR', `Connector "${connectorId}" must be a JSON object`);
  }
  if (typeof cfg.enabled !== 'boolean') {
    issues.push('enabled must be a boolean');
  } else if (requireTemplateDefaults && cfg.enabled !== false) {
    issues.push('template connector must default to enabled: false');
  }
  if (!isPlainObject(cfg.capabilities) || cfg.capabilities.read_only_default !== true) {
    issues.push('capabilities.read_only_default must be true');
  }
  if (!isPlainObject(cfg.health_check) || cfg.health_check.read_only !== true) {
    issues.push('health_check.read_only must be true');
  }
  if (!Array.isArray(cfg.untrusted_fields) || cfg.untrusted_fields.length === 0 || cfg.untrusted_fields.some((f) => typeof f !== 'string' || !f.trim())) {
    issues.push('untrusted_fields must be a non-empty array of field names');
  }

  const secretHits = scanObjectForSecrets(cfg, `$.connectors.${connectorId}`);
  for (const hit of secretHits) {
    issues.push(`plaintext secret detected (${hit.rule}) at ${hit.path}`);
  }

  // Validate URLs wherever declared
  for (const urlKey of ['url', 'rest_base_url']) {
    if (cfg[urlKey] !== undefined) {
      const r = validateUrlSecurity(cfg[urlKey], `${connectorId}.${urlKey}`);
      if (!r.ok) issues.push(r.error.message);
    }
  }
  if (isPlainObject(cfg.profiles)) {
    for (const [profileName, profile] of Object.entries(cfg.profiles)) {
      if (!isPlainObject(profile)) continue;
      if (profile.url !== undefined) {
        const r = validateUrlSecurity(profile.url, `${connectorId}.profiles.${profileName}.url`);
        if (!r.ok) issues.push(r.error.message);
      }
      for (const pinKey of ['package_pin', 'package_ref', 'container_image']) {
        if (profile[pinKey] !== undefined) {
          const r = validatePackagePin(profile[pinKey], `${connectorId}.profiles.${profileName}.${pinKey}`);
          if (!r.ok) issues.push(r.error.message);
        }
      }
      if (isPlainObject(profile.auth) && isPlainObject(profile.auth.env)) {
        for (const [ek, ev] of Object.entries(profile.auth.env)) {
          if (/TOKEN|SECRET|KEY|PASSWORD|PAT/i.test(ek)) {
            const r = validateSecretRef(ev);
            if (!r.ok) issues.push(`${connectorId}.profiles.${profileName}.auth.env.${ek}: ${r.error.message}`);
          }
        }
      }
    }
  }

  if (isPlainObject(cfg.local_fallback)) {
    for (const pinKey of ['package_pin', 'container_image']) {
      if (cfg.local_fallback[pinKey] !== undefined) {
        const r = validatePackagePin(cfg.local_fallback[pinKey], `${connectorId}.local_fallback.${pinKey}`);
        if (!r.ok) issues.push(r.error.message);
      }
    }
  }

  for (const pinKey of ['package_pin', 'package_ref', 'container_image']) {
    if (cfg[pinKey] !== undefined) {
      const r = validatePackagePin(cfg[pinKey], `${connectorId}.${pinKey}`);
      if (!r.ok) issues.push(r.error.message);
    }
  }

  // Block shell-wrapper stdio commands
  if (typeof cfg.command === 'string') {
    const base = path.basename(cfg.command).toLowerCase();
    if (SHELL_WRAPPER_BINS.has(base)) {
      issues.push(`${connectorId}.command must not invoke shell wrapper "${base}"`);
    }
  }
  if (Array.isArray(cfg.args)) {
    for (const arg of cfg.args) {
      if (typeof arg === 'string' && /@latest\b/i.test(arg)) {
        issues.push(`${connectorId}.args must not reference @latest`);
      }
    }
  }

  // Validate auth secret references
  if (isPlainObject(cfg.auth)) {
    for (const refKey of ['token_ref', 'broker_ref']) {
      if (cfg.auth[refKey] !== undefined) {
        const r = validateSecretRef(cfg.auth[refKey]);
        if (!r.ok) issues.push(`${connectorId}.auth.${refKey}: ${r.error.message}`);
      }
    }
    if (isPlainObject(cfg.auth.env)) {
      for (const [ek, ev] of Object.entries(cfg.auth.env)) {
        if (/TOKEN|SECRET|KEY|PASSWORD|ID/i.test(ek)) {
          const r = validateSecretRef(ev);
          if (!r.ok) issues.push(`${connectorId}.auth.env.${ek}: ${r.error.message}`);
        }
      }
    }
  }

  if (issues.length > 0) {
    return err('INVALID_CONNECTOR', `Connector "${connectorId}" failed security validation`, issues);
  }
  return ok({ id: connectorId, ...cfg });
}

/**
 * Validate an entire Natero connector manifest document.
 */
function validateConnectorManifest(manifest, { requireTemplateDefaults = true } = {}) {
  if (!isPlainObject(manifest)) {
    return err('INVALID_MANIFEST', 'Connector manifest must be a JSON object');
  }
  if (!isPlainObject(manifest.connectors) || Object.keys(manifest.connectors).length === 0) {
    return err('INVALID_MANIFEST', 'Connector manifest must declare a non-empty connectors object');
  }
  const secretHits = scanObjectForSecrets(manifest);
  if (secretHits.length > 0) {
    return err('PLAINTEXT_SECRET_DETECTED', 'Connector manifest contains plaintext secret literal(s)', secretHits);
  }
  if (isPlainObject(manifest.gateway_defaults)) {
    if (manifest.gateway_defaults.never_write_secrets_to_workspace_mcp_config === false) {
      return err('INSECURE_GATEWAY_DEFAULT', 'never_write_secrets_to_workspace_mcp_config must not be disabled');
    }
    if (manifest.gateway_defaults.default_access_mode && manifest.gateway_defaults.default_access_mode !== 'read-only') {
      return err('INSECURE_GATEWAY_DEFAULT', 'default_access_mode must be "read-only"');
    }
  }

  const errors = {};
  const validated = {};
  for (const [id, cfg] of Object.entries(manifest.connectors)) {
    const r = validateConnectorConfig(id, cfg, { requireTemplateDefaults });
    if (!r.ok) {
      errors[id] = r.error.details || [r.error.message];
    } else {
      validated[id] = r.value;
    }
  }
  if (Object.keys(errors).length > 0) {
    return err('MANIFEST_VALIDATION_FAILED', 'One or more connectors failed validation', errors);
  }
  return ok({
    schema_version: manifest.schema_version || '1.0.0',
    license: manifest.license || 'Apache-2.0',
    gateway_defaults: manifest.gateway_defaults || {},
    supply_chain_policy: manifest.supply_chain_policy || {},
    connectors: validated,
  });
}

/**
 * Load and validate a connector manifest JSON file from disk.
 */
function loadConnectorManifest(filePath, options = {}) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return err('INVALID_PATH', 'Manifest path must be a non-empty string');
  }
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    return err('MANIFEST_READ_ERROR', `Failed to read manifest "${filePath}": ${e && e.message ? e.message : 'I/O error'}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return err('INVALID_JSON', `Failed to parse manifest JSON: ${e && e.message ? e.message : 'parse error'}`);
  }
  return validateConnectorManifest(parsed, options);
}

/**
 * Return connector IDs belonging to a category.
 */
function listConnectorsByCategory(validatedManifest, category) {
  if (!isPlainObject(validatedManifest) || !isPlainObject(validatedManifest.connectors)) {
    return [];
  }
  return Object.entries(validatedManifest.connectors)
    .filter(([, cfg]) => !category || cfg.category === category)
    .map(([id, cfg]) => ({ id, category: cfg.category, enabled: !!cfg.enabled, transport: cfg.transport }));
}

/**
 * Gate mutating actions behind explicit Turbo Mode + approval token (read-only by default).
 */
function isWriteActionAllowed(connectorCfg, actionName, { turboEnabled = false, approvalToken = null, humanApproved = false } = {}) {
  if (!isPlainObject(connectorCfg)) {
    return err('UNKNOWN_CONNECTOR', 'Connector configuration is required');
  }
  if (!turboEnabled) {
    return err('READ_ONLY_DEFAULT', `Write action "${actionName}" blocked: connector defaults to read-only`);
  }
  const humanOnly = Array.isArray(connectorCfg.capabilities?.require_human_approval_for)
    ? connectorCfg.capabilities.require_human_approval_for
    : [];
  if (humanOnly.includes(actionName) && !humanApproved) {
    return err('HUMAN_APPROVAL_REQUIRED', `Action "${actionName}" requires explicit human approval`);
  }
  if (!approvalToken || typeof approvalToken !== 'string' || !approvalToken.trim()) {
    return err('APPROVAL_TOKEN_REQUIRED', `Write action "${actionName}" requires a non-empty approvalToken`);
  }
  return ok({ allowed: true, action: actionName, humanApproved: !!humanApproved });
}

/**
 * Compose Natero's secret-broker redactor with connector-specific token patterns
 * (Slack xox*- and Atlassian ATATT tokens) so outbound/telemetry streams stay scrubbed.
 */
function createConnectorRedactor(secretValues = [], replacement = '[REDACTED]') {
  const baseRedact = createSecretRedactor(secretValues, replacement);
  return function redactConnectorText(input) {
    let out = baseRedact(input);
    for (const pattern of LITERAL_SECRET_PATTERNS) {
      const globalRe = new RegExp(pattern.re.source, pattern.re.flags.includes('g') ? pattern.re.flags : `${pattern.re.flags}g`);
      out = out.replace(globalRe, replacement);
    }
    return out;
  };
}

module.exports = {
  SECRET_REF_RE,
  LOOPBACK_HOSTS,
  SHELL_WRAPPER_BINS,
  scanObjectForSecrets,
  validateSecretRef,
  validateUrlSecurity,
  validatePackagePin,
  validateConnectorConfig,
  validateConnectorManifest,
  loadConnectorManifest,
  listConnectorsByCategory,
  isWriteActionAllowed,
  createConnectorRedactor,
};
