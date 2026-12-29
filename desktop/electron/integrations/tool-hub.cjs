'use strict';

/**
 * Natero v2.0.0 — Flexible Tool Ecosystem & Deterministic 7+ State Integration Hub
 *
 * Supports:
 *   Figma, Penpot (OSS), Jira (Cloud & DC), Linear, GitHub, Argo CD / K3s,
 *   Grafana, ChatOps (Slack/Discord/Telegram), Obsidian / Notion, and Custom MCP.
 *
 * Security invariants:
 *   - Zero raw API tokens persisted in state or injected into agent prompts (secretRef only)
 *   - Real live probing (CLI / HTTP / JSON-RPC MCP initialize) — NEVER fakes connected on regex
 *   - Strict SSRF protection (blocks IPv4/IPv6-mapped ::ffff:, fe80:, fc/fd, metadata IPs)
 *   - Explicit allowLocalhostExplicit opt-in for local tools (Penpot plugin, local Grafana, Custom MCP)
 *   - Per-role tool scoping (roleBindings) & explicit Human Approval Gate on destructive/prod actions
 */

const { execFile } = require('child_process');

const TOOL_STATES = new Set([
  'not_configured',
  'setup_required',
  'configuring',
  'verifying',
  'connected_healthy',
  'degraded_retry',
  'rate_limited',
  'auth_expired',
  'paused_disabled',
]);

const ALLOWED_TRANSITIONS = {
  not_configured: new Set(['setup_required', 'configuring', 'verifying', 'paused_disabled']),
  setup_required: new Set(['configuring', 'verifying', 'not_configured', 'paused_disabled']),
  configuring: new Set([
    'verifying',
    'setup_required',
    'connected_healthy',
    'degraded_retry',
    'auth_expired',
    'rate_limited',
    'paused_disabled',
    'not_configured',
  ]),
  verifying: new Set(['connected_healthy', 'degraded_retry', 'rate_limited', 'auth_expired', 'setup_required', 'paused_disabled']),
  connected_healthy: new Set(['verifying', 'degraded_retry', 'rate_limited', 'auth_expired', 'configuring', 'paused_disabled']),
  degraded_retry: new Set(['verifying', 'connected_healthy', 'auth_expired', 'rate_limited', 'configuring', 'paused_disabled']),
  rate_limited: new Set(['verifying', 'connected_healthy', 'degraded_retry', 'auth_expired', 'paused_disabled']),
  auth_expired: new Set(['verifying', 'configuring', 'connected_healthy', 'paused_disabled']),
  paused_disabled: new Set(['configuring', 'verifying', 'not_configured']),
};

const SECRET_PATTERNS = [
  /\bgh[pousr]_[A-Za-z0-9]{12,}\b/g,
  /\bsk-[A-Za-z0-9_-]{10,}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bATATT[A-Za-z0-9_-]{12,}\b/g,
  /\bfigd_[A-Za-z0-9_-]{12,}\b/g,
  /\blin_api_[A-Za-z0-9_-]{12,}\b/g,
  /\bglsa_[A-Za-z0-9_-]{12,}\b/g,
  /\b(?:rk|sk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
  /\bEAA[A-Za-z0-9]{18,}\b/g,
  /\bya29\.[A-Za-z0-9._-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi,
  /\b(?:eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g,
];

const DESTRUCTIVE_ACTIONS = new Set([
  'figma:write_canvas',
  'figma:publish_library',
  'penpot:mutate_file',
  'jira:close_issue',
  'jira:delete_issue',
  'jira:change_priority_p0',
  'linear:close_issue',
  'linear:update_cycle',
  'github:merge_main',
  'github:release_tag',
  'gitlab:merge_mr',
  'argocd:sync',
  'argocd:rollback',
  'argocd:delete_app',
  'grafana:silence_prod_alert',
  'chatops:broadcast_public',
  'notion:delete_page',
  'site:publish_live',
  'meta_ads:create_campaign',
  'meta_ads:update_budget',
  'meta_ads:pause_ad',
  'google_ads:mutate_campaign',
  'google_ads:assets_create_asset',
  'google_ads:criteria_manage_negative_keywords',
  'google_ads:criteria_manage_shared_negative_sets',
  'ga4:create_property_annotation',
  'ga4:create_key_event',
  'stripe:create_refund',
  'stripe:finalize_invoice',
]);

const { TOOL_CATALOG } = require('./tool-catalog.cjs');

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

function validateSafeToolUrl(rawUrl, { allowLocalhostExplicit = false } = {}) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: true, url: '' };
  if (containsRawSecret(trimmed)) {
    return { ok: false, code: 'SECRET_IN_URL', error: 'Raw secret/token detected inside URL' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, code: 'INVALID_URL', error: 'Invalid tool endpoint URL' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, code: 'CREDENTIALS_IN_URL', error: 'Embedded credentials in URL are forbidden' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';

  if (isLoopback) {
    if (!allowLocalhostExplicit) {
      return { ok: false, code: 'SSRF_BLOCKED', error: `Loopback host '${host}' blocked unless allowLocalhostExplicit is enabled` };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, code: 'INVALID_PROTOCOL', error: `Protocol '${parsed.protocol}' rejected` };
    }
    const port = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { ok: false, code: 'INVALID_PORT', error: 'Invalid localhost port' };
    }
    return { ok: true, url: parsed.toString() };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, code: 'HTTPS_REQUIRED', error: `Protocol '${parsed.protocol}' rejected; HTTPS is mandatory for non-localhost endpoints` };
  }

  if (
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
      error: 'Do not paste the token itself. Put it in an environment variable and enter its name, for example env://JIRA_API_TOKEN',
    };
  }
  if (!/^(?:infisical|doppler|op|aws-sm|vault|bws|openbao|akeyless|env|keyring):\/\/?[A-Za-z0-9._:/-]+$/i.test(ref)) {
    return {
      ok: false,
      code: 'INVALID_SECRET_REF',
      error: 'secretRef must start with env://, keyring://, op://, infisical://, doppler://, vault://, aws-sm://, bws://, openbao://, or akeyless://',
    };
  }
  return { ok: true, secretRef: ref };
}

function normalizeLegacyState(st) {
  const map = {
    unconfigured: 'not_configured',
    configured: 'configuring',
    connected: 'connected_healthy',
    degraded: 'degraded_retry',
    disabled: 'paused_disabled',
  };
  if (TOOL_STATES.has(st)) return st;
  return map[st] || 'not_configured';
}

const ROUTES = ['gateway', 'harness', 'cli', 'manual'];

/** What the gateway needs to know about a connection, kept with the project. */
function connectionFields(cur) {
  return {
    route: ROUTES.includes(cur.route) ? cur.route : '',
    bridgeCli: ['codex', 'claude'].includes(cur.bridgeCli) ? cur.bridgeCli : '',
    bridgeServer: String(cur.bridgeServer || '').slice(0, 100),
    acceptedTools: Array.isArray(cur.acceptedTools) ? cur.acceptedTools : [],
    pendingChange: cur.pendingChange || null,
    toolPolicy: cur.toolPolicy && typeof cur.toolPolicy === 'object' ? cur.toolPolicy : {},
    settings: cur.settings && typeof cur.settings === 'object' ? cur.settings : {},
    trustReads: cur.trustReads === true,
    serverVersion: String(cur.serverVersion || ''),
    oauthClientId: String(cur.oauthClientId || ''),
  };
}

function buildDefaultTools(existing = []) {
  const byId = new Map((Array.isArray(existing) ? existing : []).map((t) => [t.id, t]));
  const built = TOOL_CATALOG.map((spec) => {
    const cur = byId.get(spec.id) || {};
    return {
      id: spec.id,
      name: cur.name || spec.name,
      category: spec.category,
      transport: cur.transport || spec.defaultTransport,
      baseUrl: cur.baseUrl !== undefined ? cur.baseUrl : spec.defaultEndpoint,
      secretRef: cur.secretRef || '',
      accessMode: cur.accessMode === 'write-gated' ? 'write-gated' : spec.defaultAccessMode,
      roleBindings: Array.isArray(cur.roleBindings) ? cur.roleBindings.filter(Boolean) : [],
      customCommand: cur.customCommand || '',
      customArgs: Array.isArray(cur.customArgs) ? cur.customArgs : [],
      allowLocalhostExplicit:
        cur.allowLocalhostExplicit !== undefined ? Boolean(cur.allowLocalhostExplicit) : Boolean(spec.allowLocalhostExplicit),
      state: normalizeLegacyState(cur.state),
      retryAfterSec: Number(cur.retryAfterSec) || 0,
      discoveredToolsCount: Number(cur.discoveredToolsCount) || 0,
      ...connectionFields({ route: spec.defaultRoute, bridgeServer: spec.defaultBridgeServer, ...cur }),
      lastProbeAt: cur.lastProbeAt || null,
      lastMessage: cur.lastMessage || 'Not set up yet',
      templateCommand: spec.mcpTemplate?.command ? [spec.mcpTemplate.command, ...(spec.mcpTemplate.args || [])].join(' ') : '',
      settingNames: Object.keys(spec.mcpTemplate?.env || {}).filter((n) => n !== spec.secretEnv),
      needs: spec.needs || '',
      supportedClients: spec.supportedClients || '',
      prereqBin: spec.prereqBin,
      installHint: spec.installHint,
      docsUrl: spec.docsUrl,
      setupSteps: spec.setupSteps,
      dailyWorkflow: spec.dailyWorkflow,
      humanGatedActions: spec.humanGatedActions,
    };
  });

  // Preserve additional user-added custom MCP entries (id starting with custom-mcp-)
  for (const cur of Array.isArray(existing) ? existing : []) {
    if (cur && cur.id && !TOOL_CATALOG.some((s) => s.id === cur.id) && /^custom-[a-z0-9-]+$/i.test(cur.id)) {
      built.push({
        id: cur.id,
        name: String(cur.name || cur.id).slice(0, 64),
        category: 'custom',
        transport: cur.transport || 'remote-http',
        baseUrl: cur.baseUrl || '',
        secretRef: cur.secretRef || '',
        accessMode: cur.accessMode === 'write-gated' ? 'write-gated' : 'read-only',
        roleBindings: Array.isArray(cur.roleBindings) ? cur.roleBindings.filter(Boolean) : [],
        customCommand: cur.customCommand || '',
        customArgs: Array.isArray(cur.customArgs) ? cur.customArgs : [],
        allowLocalhostExplicit: Boolean(cur.allowLocalhostExplicit),
        state: normalizeLegacyState(cur.state),
        retryAfterSec: Number(cur.retryAfterSec) || 0,
        discoveredToolsCount: Number(cur.discoveredToolsCount) || 0,
        ...connectionFields(cur),
        lastProbeAt: cur.lastProbeAt || null,
        lastMessage: cur.lastMessage || 'Custom MCP server',
        prereqBin: null,
        installHint: 'Custom MCP server configured by operator.',
        docsUrl: 'https://modelcontextprotocol.io/docs/getting-started/intro',
        setupSteps: ['Configure transport & endpoint/command.', 'Test the connection.', 'Bind to agent roles.'],
        dailyWorkflow: 'Scoped MCP server injected only into bound agent roles.',
        humanGatedActions: Array.isArray(cur.humanGatedActions) ? cur.humanGatedActions : [],
      });
    }
  }
  return built;
}

function transitionToolState(currentList, id, nextState, { message = '', retryAfterSec = 0, discoveredToolsCount } = {}) {
  if (!TOOL_STATES.has(nextState)) {
    return { ok: false, error: `Invalid tool state '${nextState}'` };
  }
  const list = buildDefaultTools(currentList);
  const item = list.find((x) => x.id === id);
  if (!item) return { ok: false, error: `Unknown tool '${id}'` };

  if (item.state !== nextState) {
    const allowed = ALLOWED_TRANSITIONS[item.state] || new Set();
    if (!allowed.has(nextState)) {
      return {
        ok: false,
        code: 'INVALID_TRANSITION',
        error: `Tool '${id}' cannot transition '${item.state}' -> '${nextState}'`,
      };
    }
  }

  const updated = {
    ...item,
    state: nextState,
    retryAfterSec: nextState === 'rate_limited' ? Math.max(1, Number(retryAfterSec) || 60) : 0,
    discoveredToolsCount:
      discoveredToolsCount !== undefined ? Math.max(0, Number(discoveredToolsCount) || 0) : item.discoveredToolsCount,
    lastProbeAt: new Date().toISOString(),
    lastMessage: redactSecrets(String(message || `State updated to ${nextState}`).slice(0, 280)),
  };

  return {
    ok: true,
    tool: updated,
    tools: list.map((x) => (x.id === id ? updated : x)),
  };
}

function pickConnectionPatch(patch, item) {
  const out = {};
  if (patch.route !== undefined) out.route = patch.route;
  if (patch.bridgeCli !== undefined) out.bridgeCli = patch.bridgeCli;
  if (patch.bridgeServer !== undefined) out.bridgeServer = String(patch.bridgeServer).trim();
  // Another way to connect shows another list of tools, so the old agreement no longer counts.
  if (['route', 'bridgeCli', 'bridgeServer'].some((k) => out[k] !== undefined && out[k] !== (item[k] || ''))) out.acceptedTools = [];
  if (patch.trustReads !== undefined) out.trustReads = patch.trustReads === true;
  if (patch.oauthClientId !== undefined) out.oauthClientId = String(patch.oauthClientId).trim().slice(0, 200);
  if (patch.settings && typeof patch.settings === 'object') {
    out.settings = { ...item.settings };
    for (const [k, v] of Object.entries(patch.settings)) {
      if (/^[A-Z][A-Z0-9_]{1,60}$/.test(k) && !containsRawSecret(v)) out.settings[k] = String(v).trim().slice(0, 500);
    }
  }
  if (patch.toolPolicy && typeof patch.toolPolicy === 'object') {
    out.toolPolicy = Object.fromEntries(Object.entries({ ...item.toolPolicy, ...patch.toolPolicy }).filter(([, v]) => ['read', 'ask', 'block'].includes(v)));
  }
  return out;
}

/** Everything needed to open the connection, with the catalogue's own command unless the user set one. */
function toConnection(tool) {
  const spec = TOOL_CATALOG.find((s) => s.id === tool.id);
  const template = (spec && spec.mcpTemplate) || {};
  const own = Boolean(tool.customCommand);
  return {
    ...tool,
    command: own ? tool.customCommand : template.command || '',
    args: own || (tool.customArgs || []).length > 0 ? tool.customArgs || [] : template.args || [],
    env: template.env || {},
    secretEnv: (spec && spec.secretEnv) || '',
    trusted: Boolean(spec && spec.id !== 'custom-mcp') || tool.trustReads === true,
  };
}

/** Connections an agent reaches through Natero. */
function gatewayConnections(list) {
  return buildDefaultTools(list)
    .filter((t) => t.state === 'connected_healthy' && (t.route === 'harness' || ((t.transport === 'stdio' || t.transport === 'remote-http') && (t.route || 'gateway') === 'gateway')))
    .map(toConnection);
}

function configureTool(currentList, id, patch = {}) {
  const list = buildDefaultTools(currentList);
  let item = list.find((x) => x.id === id);

  // Allow adding a new custom-<slug> tool dynamically
  if (!item && /^custom-[a-z0-9-]+$/i.test(String(id || ''))) {
    item = {
      id,
      name: String(patch.name || id).slice(0, 64),
      category: 'custom',
      transport: patch.transport || 'remote-http',
      baseUrl: '',
      secretRef: '',
      accessMode: 'read-only',
      roleBindings: [],
      customCommand: '',
      customArgs: [],
      allowLocalhostExplicit: Boolean(patch.allowLocalhostExplicit),
      state: 'not_configured',
      retryAfterSec: 0,
      discoveredToolsCount: 0,
      lastProbeAt: null,
      lastMessage: 'Configuring custom MCP',
      prereqBin: null,
      installHint: 'Custom MCP server configured by operator.',
      docsUrl: 'https://modelcontextprotocol.io/docs/getting-started/intro',
      setupSteps: ['Configure endpoint or stdio command.', 'Test the connection.', 'Bind to agent roles.'],
      dailyWorkflow: 'Scoped MCP server injected only into bound roles.',
      humanGatedActions: [],
    };
    list.push(item);
  }
  if (!item) return { ok: false, error: `Unknown tool '${id}'` };

  const allowLocalhostExplicit =
    patch.allowLocalhostExplicit !== undefined ? Boolean(patch.allowLocalhostExplicit) : Boolean(item.allowLocalhostExplicit);

  const rawUrl = patch.baseUrl !== undefined ? patch.baseUrl : item.baseUrl;
  const urlCheck = validateSafeToolUrl(rawUrl, { allowLocalhostExplicit });
  if (!urlCheck.ok) return urlCheck;

  const rawRef = patch.secretRef !== undefined ? patch.secretRef : item.secretRef;
  const refCheck = validateSecretRef(rawRef);
  if (!refCheck.ok) return refCheck;

  const customCommand = patch.customCommand !== undefined ? String(patch.customCommand || '').trim() : item.customCommand;
  if (customCommand && /[;&|`$<>]/.test(customCommand)) {
    return { ok: false, code: 'UNSAFE_COMMAND', error: 'Shell metacharacters are forbidden in customCommand' };
  }
  const customArgs = Array.isArray(patch.customArgs)
    ? patch.customArgs.map((a) => String(a)).filter((a) => !containsRawSecret(a))
    : item.customArgs;

  const enabled = patch.enabled !== undefined ? Boolean(patch.enabled) : item.state !== 'paused_disabled';
  const transport = ['remote-http', 'stdio', 'cli', 'webhook'].includes(patch.transport) ? patch.transport : item.transport;
  const accessMode = patch.accessMode === 'write-gated' ? 'write-gated' : patch.accessMode === 'read-only' ? 'read-only' : item.accessMode;
  const roleBindings = Array.isArray(patch.roleBindings)
    ? [...new Set(patch.roleBindings.map((r) => String(r).trim()).filter(Boolean))]
    : item.roleBindings;

  const hasConfig = Boolean(urlCheck.url || refCheck.secretRef || customCommand || transport === 'cli' || (patch.route ?? item.route) === 'harness');
  const nextState = !enabled ? 'paused_disabled' : hasConfig ? 'configuring' : 'not_configured';

  const updated = {
    ...item,
    name: patch.name ? String(patch.name).trim().slice(0, 64) : item.name,
    transport,
    baseUrl: urlCheck.url,
    secretRef: refCheck.secretRef,
    accessMode,
    roleBindings,
    customCommand,
    customArgs,
    allowLocalhostExplicit,
    ...connectionFields({ ...item, ...pickConnectionPatch(patch, item) }),
    state: nextState,
    retryAfterSec: 0,
    lastMessage: !enabled
      ? 'Paused. Agents cannot use it.'
      : hasConfig
      ? 'Saved. Test the connection to be sure it works.'
      : 'Not configured yet',
  };

  return {
    ok: true,
    tool: updated,
    tools: list.map((x) => (x.id === id ? updated : x)),
  };
}

function checkToolPrerequisites(id, { execFileFn = execFile } = {}) {
  const spec = TOOL_CATALOG.find((s) => s.id === id);
  if (!spec) {
    return Promise.resolve({ ok: true, available: true, bin: null, message: 'No external binary prerequisite required' });
  }
  if (!spec.prereqBin) {
    return Promise.resolve({ ok: true, available: true, bin: null, message: 'Ready — remote HTTP / zero local binary required' });
  }
  const checker = process.platform === 'win32' ? 'where' : 'which';
  return new Promise((resolve) => {
    execFileFn(checker, [spec.prereqBin], { timeout: 5000, windowsHide: true, shell: false }, (err, stdout) => {
      if (!err && String(stdout || '').trim()) {
        resolve({
          ok: true,
          available: true,
          bin: spec.prereqBin,
          resolvedPath: String(stdout).trim().split(/\r?\n/)[0],
          message: `Found '${spec.prereqBin}' in PATH`,
        });
      } else {
        resolve({
          ok: true,
          available: false,
          bin: spec.prereqBin,
          installHint: spec.installHint,
          message: `Prerequisite '${spec.prereqBin}' not found in PATH`,
        });
      }
    });
  });
}

function resolveEnvFromBrokerRef(secretRef) {
  const ref = String(secretRef || '').trim();
  const m = /^env:\/\/?([A-Za-z_][A-Za-z0-9_]*)$/.exec(ref);
  if (!m) return '';
  return String(process.env[m[1]] || '').trim();
}

async function probeToolLive(currentList, id, { cwd = process.cwd(), execFileFn = execFile, fetchFn = globalThis.fetch } = {}) {
  const list = buildDefaultTools(currentList);
  const item = list.find((x) => x.id === id);
  const spec = TOOL_CATALOG.find((s) => s.id === id);
  if (!item) return { ok: false, error: `Unknown tool '${id}'` };
  if (item.state === 'paused_disabled') {
    return { ok: true, tool: item, tools: list };
  }

  // Move to verifying first
  const verifyingRes = transitionToolState(list, id, 'verifying', { message: 'Running live handshake probe...' });
  const workingList = verifyingRes.ok ? verifyingRes.tools : list;

  // 1) Check binary prerequisites for CLI/stdio tools
  if (spec && spec.prereqBin && (item.transport === 'cli' || item.transport === 'stdio')) {
    const prereq = await checkToolPrerequisites(id, { execFileFn });
    if (!prereq.available) {
      return transitionToolState(workingList, id, 'setup_required', {
        message: `${prereq.message}. ${spec.installHint}`,
      });
    }
  }

  // 2) CLI probe path (e.g. gh auth status, argocd version)
  if ((spec && spec.probeKind === 'cli') || (spec && spec.probeKind === 'cli-or-http' && !item.baseUrl)) {
    return new Promise((resolve) => {
      execFileFn(
        spec.probeBin,
        spec.probeArgs || ['--version'],
        { cwd, timeout: 8000, maxBuffer: 64 * 1024, windowsHide: true, shell: false },
        (err, stdout, stderr) => {
          const raw = redactSecrets(`${stdout || ''} ${stderr || ''}`).trim();
          if (!err) {
            resolve(
              transitionToolState(workingList, id, 'connected_healthy', {
                message: raw.split(/\r?\n/)[0] || `${spec.probeBin} CLI connected`,
              })
            );
            return;
          }
          if (err.code === 'ENOENT') {
            resolve(
              transitionToolState(workingList, id, 'setup_required', {
                message: `'${spec.probeBin}' CLI not installed in PATH. ${spec.installHint}`,
              })
            );
            return;
          }
          const lower = raw.toLowerCase();
          const nextSt =
            lower.includes('401') || lower.includes('403') || lower.includes('not logged') || lower.includes('auth')
              ? 'auth_expired'
              : lower.includes('429') || lower.includes('rate limit')
              ? 'rate_limited'
              : 'degraded_retry';
          resolve(
            transitionToolState(workingList, id, nextSt, {
              message: raw.split(/\r?\n/)[0] || redactSecrets(err.message),
            })
          );
        }
      );
    });
  }

  // 3) Stdio custom MCP command probe (verify binary exists when no HTTP endpoint)
  if (item.transport === 'stdio' && !item.baseUrl) {
    const bin = item.customCommand || (spec && spec.mcpTemplate && spec.mcpTemplate.command) || '';
    if (!bin) {
      return transitionToolState(workingList, id, 'setup_required', {
        message: 'Set a stdio command or Streamable HTTP URL before testing.',
      });
    }
    const checker = process.platform === 'win32' ? 'where' : 'which';
    return new Promise((resolve) => {
      execFileFn(checker, [bin], { timeout: 5000, windowsHide: true, shell: false }, (err) => {
        if (err) {
          resolve(
            transitionToolState(workingList, id, 'setup_required', {
              message: `Binary '${bin}' not found in PATH`,
            })
          );
          return;
        }
        resolve(
          transitionToolState(workingList, id, 'connected_healthy', {
            message: `Local stdio MCP runtime '${bin}' verified in PATH (broker ref: ${item.secretRef || 'none'})`,
          })
        );
      });
    });
  }

  // 4) Real live HTTP / Streamable HTTP MCP probe (NEVER fakes connected on regex!)
  if (!item.baseUrl) {
    return transitionToolState(workingList, id, 'configuring', {
      message: 'Endpoint URL is required to run a live HTTP/MCP handshake.',
    });
  }
  const urlCheck = validateSafeToolUrl(item.baseUrl, { allowLocalhostExplicit: item.allowLocalhostExplicit });
  if (!urlCheck.ok) {
    return transitionToolState(workingList, id, 'degraded_retry', { message: urlCheck.error });
  }
  if (item.secretRef) {
    const refCheck = validateSecretRef(item.secretRef);
    if (!refCheck.ok) {
      return transitionToolState(workingList, id, 'auth_expired', { message: refCheck.error });
    }
  }
  if (typeof fetchFn !== 'function') {
    return transitionToolState(workingList, id, 'degraded_retry', { message: 'HTTP fetch runtime unavailable' });
  }

  const probeUrl =
    spec && spec.probePath && !urlCheck.url.includes(spec.probePath)
      ? `${urlCheck.url.replace(/\/+$/, '')}${spec.probePath}`
      : urlCheck.url;

  const isMcpHttp = (spec && spec.probeKind === 'mcp-http') || item.transport === 'remote-http';
  const headers = {
    Accept: 'application/json, text/event-stream',
    'User-Agent': 'Natero-ToolHub/2.0.0',
  };
  const resolvedToken = resolveEnvFromBrokerRef(item.secretRef);
  if (resolvedToken) {
    headers.Authorization = `Bearer ${resolvedToken}`;
  }

  const reqOpts = isMcpHttp
    ? {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'natero', version: '2.0.0' },
          },
        }),
      }
    : {
        method: spec && spec.probeKind === 'http-head' ? 'HEAD' : 'GET',
        headers,
      };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetchFn(probeUrl, { ...reqOpts, signal: controller.signal, redirect: 'manual' });
    clearTimeout(timer);
    const status = Number(resp && resp.status) || 0;

    if (status === 401 || status === 403) {
      return transitionToolState(workingList, id, 'auth_expired', {
        message: `HTTP ${status} — authentication required or token expired (${probeUrl})`,
      });
    }
    if (status === 429) {
      const ra = resp.headers && typeof resp.headers.get === 'function' ? Number(resp.headers.get('retry-after')) : 60;
      return transitionToolState(workingList, id, 'rate_limited', {
        retryAfterSec: Number.isFinite(ra) && ra > 0 ? ra : 60,
        message: `HTTP 429 — rate limited by upstream provider (retry after ${Number.isFinite(ra) && ra > 0 ? ra : 60}s)`,
      });
    }
    if (status >= 200 && status < 300) {
      let toolCount = item.discoveredToolsCount || 0;
      let detail = `Live probe HTTP ${status} OK (${probeUrl})`;
      if (isMcpHttp && typeof resp.text === 'function') {
        try {
          const body = await resp.text();
          const parsed = JSON.parse(body);
          if (parsed && parsed.result && parsed.result.serverInfo && parsed.result.serverInfo.name) {
            detail = `MCP handshake OK · ${parsed.result.serverInfo.name}`;
          }
          if (parsed && parsed.result && Array.isArray(parsed.result.tools)) {
            toolCount = parsed.result.tools.length;
          }
        } catch {
          // Non-JSON 2xx (e.g. SSE stream) is still healthy
        }
      }
      return transitionToolState(workingList, id, 'connected_healthy', {
        discoveredToolsCount: toolCount,
        message: detail,
      });
    }
    return transitionToolState(workingList, id, 'degraded_retry', {
      message: `Live probe returned HTTP ${status} from ${probeUrl}`,
    });
  } catch (err) {
    clearTimeout(timer);
    const msg = err && err.name === 'AbortError' ? `Live probe timed out after 6s (${probeUrl})` : redactSecrets(err && err.message ? err.message : String(err));
    return transitionToolState(workingList, id, 'degraded_retry', { message: msg });
  }
}

function authorizeToolAction({
  toolId,
  action,
  agentRole = '',
  roleBindings = [],
  accessMode = 'read-only',
  humanApproved = false,
  reason = '',
} = {}) {
  const act = String(action || '').trim();
  if (!act) return { ok: false, code: 'MISSING_ACTION', error: 'Action identifier is required' };

  // Role scoping enforcement
  if (Array.isArray(roleBindings) && roleBindings.length > 0 && agentRole) {
    const normalizedRole = String(agentRole).trim().toLowerCase();
    const allowedRoles = roleBindings.map((r) => String(r).trim().toLowerCase());
    if (!allowedRoles.includes('*') && !allowedRoles.includes(normalizedRole)) {
      return {
        ok: false,
        code: 'ROLE_NOT_BOUND',
        error: `Agent role '${agentRole}' is not bound to tool '${toolId}' (allowed: ${roleBindings.join(', ')})`,
      };
    }
  }

  const isDestructive = DESTRUCTIVE_ACTIONS.has(act);
  if (isDestructive && accessMode === 'read-only' && !humanApproved) {
    return {
      ok: false,
      code: 'READ_ONLY_TOOL',
      error: `Tool '${toolId}' is in read-only mode; action '${act}' requires write-gated mode + explicit human approval`,
    };
  }

  if (isDestructive) {
    if (!humanApproved) {
      return {
        ok: false,
        code: 'HUMAN_APPROVAL_REQUIRED',
        error: `Destructive/production action '${act}' on '${toolId || 'tool'}' requires explicit humanApproved: true`,
      };
    }
    return {
      ok: true,
      gated: true,
      action: act,
      toolId: toolId || 'tool',
      approvedAt: new Date().toISOString(),
      reason: redactSecrets(String(reason || 'Explicit human approval').slice(0, 240)),
    };
  }

  return { ok: true, gated: false, action: act, toolId: toolId || 'tool' };
}

function generateScopedMcpEntries(toolsList, agentRole = '') {
  const list = buildDefaultTools(toolsList);
  const roleKey = String(agentRole || '').trim().toLowerCase();
  const entries = {};

  for (const tool of list) {
    if (tool.state !== 'connected_healthy') continue;
    const bindings = Array.isArray(tool.roleBindings) ? tool.roleBindings.map((r) => r.toLowerCase()) : [];
    if (bindings.length > 0 && roleKey && !bindings.includes('*') && !bindings.includes(roleKey)) {
      continue;
    }

    const spec = TOOL_CATALOG.find((s) => s.id === tool.id);
    if (tool.transport === 'remote-http' && tool.baseUrl) {
      entries[tool.id] = {
        serverUrl: tool.baseUrl,
        accessMode: tool.accessMode,
      };
    } else if (tool.transport === 'stdio') {
      const cmd = tool.customCommand || (spec && spec.mcpTemplate && spec.mcpTemplate.command) || '';
      const args =
        tool.customArgs && tool.customArgs.length > 0
          ? tool.customArgs
          : (spec && spec.mcpTemplate && spec.mcpTemplate.args) || [];
      if (cmd) {
        entries[tool.id] = {
          command: cmd,
          args,
          env: (spec && spec.mcpTemplate && spec.mcpTemplate.env) || {},
          accessMode: tool.accessMode,
        };
      }
    }
  }
  return entries;
}

module.exports = {
  TOOL_STATES,
  toConnection,
  gatewayConnections,
  ALLOWED_TRANSITIONS,
  TOOL_CATALOG,
  DESTRUCTIVE_ACTIONS,
  containsRawSecret,
  redactSecrets,
  validateSafeToolUrl,
  validateSecretRef,
  buildDefaultTools,
  configureTool,
  transitionToolState,
  checkToolPrerequisites,
  probeToolLive,
  authorizeToolAction,
  generateScopedMcpEntries,
};
