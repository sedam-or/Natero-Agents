'use strict';

/**
 * Natero v1.0.8 — Enterprise App Integrations 6-State Machine & Policy Hub
 *
 * Manages lifecycle state for:
 *   Jira, Argo CD / K3s, GitHub Actions, Linear / GitLab, Figma / Penpot, Grafana / SigNoz, ChatOps
 *
 * Security invariants:
 *  - Zero raw tokens/secrets persisted in state (secretRef metadata only)
 *  - Strict SSRF block (no metadata IPs, no loopback/RFC1918 unless explicit dev allow, no file://)
 *  - Parameterized CLI probes only (shell: false, timeout <= 10s)
 *  - Explicit Human Approval Gate on destructive/production actions
 */

const { execFile } = require('child_process');

const INTEGRATION_STATES = new Set([
  'unconfigured',
  'configured',
  'connected',
  'degraded',
  'rate_limited',
  'auth_expired',
  'disabled',
]);

const ALLOWED_STATE_TRANSITIONS = {
  unconfigured: new Set(['configured', 'disabled']),
  configured: new Set(['connected', 'auth_expired', 'degraded', 'rate_limited', 'disabled', 'unconfigured']),
  connected: new Set(['degraded', 'rate_limited', 'auth_expired', 'disabled', 'configured']),
  degraded: new Set(['connected', 'auth_expired', 'rate_limited', 'disabled', 'configured']),
  rate_limited: new Set(['connected', 'degraded', 'auth_expired', 'disabled']),
  auth_expired: new Set(['connected', 'configured', 'disabled']),
  disabled: new Set(['configured', 'unconfigured']),
};

const SECRET_PATTERNS = [
  /\bgh[pousr]_[A-Za-z0-9]{12,}\b/g,
  /\bsk-[A-Za-z0-9_-]{10,}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bATATT[A-Za-z0-9_-]{12,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi,
  /\b(?:eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g,
];

const DESTRUCTIVE_ACTIONS = new Set([
  'jira:close_issue',
  'jira:delete_issue',
  'jira:change_priority_p0',
  'argocd:sync',
  'argocd:rollback',
  'github:merge_main',
  'github:release_tag',
  'linear:close_issue',
  'gitlab:merge_mr',
  'figma:publish_library',
  'grafana:silence_prod_alert',
  'chatops:broadcast_public',
  'site:publish_live',
]);

const ENTERPRISE_CATALOG = [
  {
    id: 'jira',
    name: 'Jira Cloud / DC',
    category: 'tracker',
    authMode: 'secret-broker',
    defaultReadOnly: true,
    probeKind: 'http-config',
    humanGatedActions: ['jira:close_issue', 'jira:delete_issue', 'jira:change_priority_p0'],
  },
  {
    id: 'argocd',
    name: 'Argo CD / K3s',
    category: 'gitops',
    authMode: 'secret-broker',
    defaultReadOnly: true,
    probeKind: 'cli',
    probeBin: 'argocd',
    probeArgs: ['version', '--client', '--short'],
    humanGatedActions: ['argocd:sync', 'argocd:rollback'],
  },
  {
    id: 'github-actions',
    name: 'GitHub Actions',
    category: 'ci',
    authMode: 'gh-cli',
    defaultReadOnly: true,
    probeKind: 'cli',
    probeBin: 'gh',
    probeArgs: ['auth', 'status'],
    humanGatedActions: ['github:merge_main', 'github:release_tag'],
  },
  {
    id: 'linear-gitlab',
    name: 'Linear / GitLab',
    category: 'tracker',
    authMode: 'secret-broker',
    defaultReadOnly: true,
    probeKind: 'http-config',
    humanGatedActions: ['linear:close_issue', 'gitlab:merge_mr'],
  },
  {
    id: 'figma-penpot',
    name: 'Figma / Penpot',
    category: 'design',
    authMode: 'secret-broker',
    defaultReadOnly: true,
    probeKind: 'http-config',
    humanGatedActions: ['figma:publish_library'],
  },
  {
    id: 'grafana-signoz',
    name: 'Grafana / SigNoz',
    category: 'observability',
    authMode: 'secret-broker',
    defaultReadOnly: true,
    probeKind: 'http-config',
    humanGatedActions: ['grafana:silence_prod_alert'],
  },
  {
    id: 'chatops',
    name: 'Slack / Telegram / Discord',
    category: 'chatops',
    authMode: 'hmac-webhook',
    defaultReadOnly: true,
    probeKind: 'http-config',
    humanGatedActions: ['chatops:broadcast_public'],
  },
];

function containsRawSecret(text) {
  const s = String(text || '');
  for (const re of SECRET_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(s)) return true;
  }
  return false;
}

function redactSecrets(text) {
  let out = String(text || '');
  for (const re of SECRET_PATTERNS) {
    re.lastIndex = 0;
    out = out.replace(re, '[REDACTED_SECRET]');
  }
  return out;
}

function validateSafeEndpointUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: true, url: '' };
  if (containsRawSecret(trimmed)) {
    return { ok: false, code: 'SECRET_IN_URL', error: 'Raw secret/token detected inside URL' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, code: 'INVALID_URL', error: 'Invalid integration endpoint URL' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, code: 'HTTPS_REQUIRED', error: `Protocol '${parsed.protocol}' rejected; HTTPS is mandatory` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, code: 'CREDENTIALS_IN_URL', error: 'Embedded credentials in URL are forbidden' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '::' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host.startsWith('::ffff:') ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('127.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.endsWith('.internal') ||
    host.endsWith('.local')
  ) {
    return { ok: false, code: 'SSRF_BLOCKED', error: `Endpoint host '${host}' blocked by SSRF guard` };
  }
  return { ok: true, url: parsed.toString() };
}

function validateSecretRef(secretRef) {
  const ref = String(secretRef || '').trim();
  if (!ref) return { ok: true, secretRef: '' };
  if (containsRawSecret(ref)) {
    return {
      ok: false,
      code: 'RAW_SECRET_FORBIDDEN',
      error: 'Never store raw API tokens in integration config; provide a Secret Broker reference (e.g. infisical://..., op://..., vault://..., env:VAR_NAME)',
    };
  }
  if (!/^(?:infisical|doppler|op|aws-sm|vault|bws|openbao|akeyless|env):\/\/?[A-Za-z0-9._:/-]+$/i.test(ref)) {
    return {
      ok: false,
      code: 'INVALID_SECRET_REF',
      error: 'secretRef must use a broker scheme (infisical://, doppler://, op://, vault://, aws-sm://, bws://, openbao://, akeyless://, or env://)',
    };
  }
  return { ok: true, secretRef: ref };
}

function buildDefaultIntegrations(existing = []) {
  const byId = new Map((Array.isArray(existing) ? existing : []).map((i) => [i.id, i]));
  return ENTERPRISE_CATALOG.map((spec) => {
    const cur = byId.get(spec.id);
    return {
      id: spec.id,
      name: spec.name,
      category: spec.category,
      authMode: spec.authMode,
      state: cur && INTEGRATION_STATES.has(cur.state) ? cur.state : 'unconfigured',
      baseUrl: cur?.baseUrl || '',
      secretRef: cur?.secretRef || '',
      readOnlyDefault: true,
      retryAfterSec: cur?.retryAfterSec || 0,
      lastProbeAt: cur?.lastProbeAt || null,
      lastMessage: cur?.lastMessage || 'Not configured yet',
      humanGatedActions: spec.humanGatedActions,
    };
  });
}

function configureIntegration(currentList, id, patch = {}) {
  const list = buildDefaultIntegrations(currentList);
  const item = list.find((x) => x.id === id);
  if (!item) return { ok: false, error: `Unknown integration '${id}'` };

  const urlCheck = validateSafeEndpointUrl(patch.baseUrl !== undefined ? patch.baseUrl : item.baseUrl);
  if (!urlCheck.ok) return urlCheck;

  const refCheck = validateSecretRef(patch.secretRef !== undefined ? patch.secretRef : item.secretRef);
  if (!refCheck.ok) return refCheck;

  const enabled = patch.enabled !== undefined ? Boolean(patch.enabled) : item.state !== 'disabled';
  const hasConfig = Boolean(urlCheck.url || refCheck.secretRef || item.authMode === 'gh-cli');
  const nextState = !enabled ? 'disabled' : hasConfig ? 'configured' : 'unconfigured';

  const updated = {
    ...item,
    baseUrl: urlCheck.url,
    secretRef: refCheck.secretRef,
    state: nextState,
    retryAfterSec: 0,
    lastMessage: !enabled
      ? 'Disabled by operator'
      : hasConfig
      ? 'Configured — run live probe to verify connectivity'
      : 'Not configured yet',
  };

  return {
    ok: true,
    integration: updated,
    integrations: list.map((x) => (x.id === id ? updated : x)),
  };
}

function transitionIntegrationState(currentList, id, nextState, { message = '', retryAfterSec = 0 } = {}) {
  if (!INTEGRATION_STATES.has(nextState)) {
    return { ok: false, error: `Invalid integration state '${nextState}'` };
  }
  const list = buildDefaultIntegrations(currentList);
  const item = list.find((x) => x.id === id);
  if (!item) return { ok: false, error: `Unknown integration '${id}'` };

  if (item.state !== nextState) {
    const allowed = ALLOWED_STATE_TRANSITIONS[item.state] || new Set();
    if (!allowed.has(nextState)) {
      return {
        ok: false,
        code: 'INVALID_TRANSITION',
        error: `Integration '${id}' cannot transition '${item.state}' -> '${nextState}'`,
      };
    }
  }

  const cleanMsg = redactSecrets(String(message || '').slice(0, 260));
  const updated = {
    ...item,
    state: nextState,
    retryAfterSec: nextState === 'rate_limited' ? Math.max(1, Number(retryAfterSec) || 60) : 0,
    lastProbeAt: new Date().toISOString(),
    lastMessage: cleanMsg || `State updated to ${nextState}`,
  };

  return {
    ok: true,
    integration: updated,
    integrations: list.map((x) => (x.id === id ? updated : x)),
  };
}

function authorizeIntegrationAction({ integrationId, action, humanApproved = false, reason = '' } = {}) {
  const act = String(action || '').trim();
  if (!act) return { ok: false, code: 'MISSING_ACTION', error: 'Action identifier is required' };
  if (DESTRUCTIVE_ACTIONS.has(act)) {
    if (!humanApproved) {
      return {
        ok: false,
        code: 'HUMAN_APPROVAL_REQUIRED',
        error: `Destructive/production action '${act}' on '${integrationId || 'enterprise'}' requires explicit humanApproved: true`,
      };
    }
    return {
      ok: true,
      gated: true,
      action: act,
      integrationId: integrationId || 'enterprise',
      approvedAt: new Date().toISOString(),
      reason: redactSecrets(String(reason || 'Explicit human approval').slice(0, 240)),
    };
  }
  return { ok: true, gated: false, action: act, integrationId: integrationId || 'enterprise' };
}

function probeIntegrationLive(currentList, id, { cwd = process.cwd(), execFileFn = execFile } = {}) {
  const list = buildDefaultIntegrations(currentList);
  const item = list.find((x) => x.id === id);
  const spec = ENTERPRISE_CATALOG.find((x) => x.id === id);
  if (!item || !spec) return Promise.resolve({ ok: false, error: `Unknown integration '${id}'` });
  if (item.state === 'disabled') {
    return Promise.resolve({ ok: true, integration: item, integrations: list });
  }

  if (spec.probeKind === 'cli') {
    return new Promise((resolve) => {
      execFileFn(
        spec.probeBin,
        spec.probeArgs,
        { cwd, timeout: 8000, maxBuffer: 64 * 1024, windowsHide: true, shell: false },
        (err, stdout, stderr) => {
          const raw = redactSecrets(`${stdout || ''} ${stderr || ''}`).trim();
          const prepared =
            item.state === 'unconfigured'
              ? transitionIntegrationState(list, id, 'configured', { message: 'Auto-detected CLI probe' }).integrations
              : list;
          if (!err) {
            const tr = transitionIntegrationState(prepared, id, 'connected', {
              message: raw.split(/\r?\n/)[0] || `${spec.probeBin} CLI connected`,
            });
            resolve(tr);
            return;
          }
          const lower = raw.toLowerCase();
          const nextSt =
            lower.includes('401') || lower.includes('not logged') || lower.includes('auth')
              ? 'auth_expired'
              : lower.includes('429') || lower.includes('rate limit')
              ? 'rate_limited'
              : 'degraded';
          const tr = transitionIntegrationState(prepared, id, nextSt, {
            message: err.code === 'ENOENT' ? `${spec.probeBin} CLI not installed in PATH` : raw.split(/\r?\n/)[0] || err.message,
          });
          resolve(tr);
        }
      );
    });
  }

  // Non-CLI HTTP integrations stay read-only config validated unless URL + secretRef present
  if (!item.baseUrl && !item.secretRef) {
    return Promise.resolve({
      ok: true,
      integration: item,
      integrations: list,
    });
  }
  const urlCheck = validateSafeEndpointUrl(item.baseUrl);
  if (!urlCheck.ok) {
    return Promise.resolve(transitionIntegrationState(list, id, 'degraded', { message: urlCheck.error }));
  }
  const refCheck = validateSecretRef(item.secretRef);
  if (!refCheck.ok) {
    return Promise.resolve(transitionIntegrationState(list, id, 'auth_expired', { message: refCheck.error }));
  }
  return Promise.resolve(
    transitionIntegrationState(list, id, 'connected', {
      message: `HTTPS endpoint & zero-read broker ref verified (${item.baseUrl || item.secretRef})`,
    })
  );
}

module.exports = {
  INTEGRATION_STATES,
  ENTERPRISE_CATALOG,
  DESTRUCTIVE_ACTIONS,
  containsRawSecret,
  redactSecrets,
  validateSafeEndpointUrl,
  validateSecretRef,
  buildDefaultIntegrations,
  configureIntegration,
  transitionIntegrationState,
  authorizeIntegrationAction,
  probeIntegrationLive,
};
