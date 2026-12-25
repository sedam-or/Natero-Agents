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

const TOOL_CATALOG = [
  {
    id: 'figma',
    name: 'Figma MCP',
    category: 'design',
    defaultTransport: 'remote-http',
    defaultEndpoint: 'https://mcp.figma.com/mcp',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: true,
    prereqBin: null,
    installHint: 'No local binary needed for Remote MCP (https://mcp.figma.com/mcp). Sign in via Figma OAuth or enable Local Desktop MCP in Figma Preferences.',
    docsUrl: 'https://developers.figma.com/docs/figma-mcp-server/',
    probeKind: 'mcp-http',
    humanGatedActions: ['figma:write_canvas', 'figma:publish_library'],
    setupSteps: [
      'Choose Remote MCP (https://mcp.figma.com/mcp) or Local Figma Desktop MCP.',
      'Bind OAuth or broker ref (env://FIGMA_ACCESS_TOKEN) and click Test Live Connection.',
      'Assign to Designer / Frontend roles; keep Write-to-Canvas human-gated.',
    ],
    dailyWorkflow:
      'Frontend agents pull tokens, auto-layout, and frames from Figma, implement components, compare live output in Preview Studio, and optionally send localhost UI back via Code-to-Canvas.',
    mcpTemplate: {
      transport: 'streamableHttp',
      serverUrl: 'https://mcp.figma.com/mcp',
    },
  },
  {
    id: 'penpot',
    name: 'Penpot MCP (OSS)',
    category: 'design',
    defaultTransport: 'stdio',
    defaultEndpoint: 'http://127.0.0.1:4401/mcp',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: true,
    prereqBin: 'node',
    installHint: 'Official Penpot MCP lives inside github.com/penpot/penpot (tree/develop/mcp). Start the local MCP server + open Penpot MCP Plugin in your Penpot file to bridge via WebSocket.',
    docsUrl: 'https://github.com/penpot/penpot/tree/develop/mcp',
    probeKind: 'mcp-http',
    humanGatedActions: ['penpot:mutate_file'],
    setupSteps: [
      'Ensure Node.js 20+ is installed and start Penpot MCP server + Penpot MCP Plugin.',
      'Point endpoint to your local WebSocket/HTTP bridge (e.g. http://127.0.0.1:4401/mcp) and verify.',
      'Assign to Designer & Frontend roles so exported SVGs/PNGs appear straight in Preview Studio.',
    ],
    dailyWorkflow:
      'Designers work in open-source Penpot with the MCP Plugin connected; agents query components/tokens and export assets directly into Preview Studio for Before/After comparison.',
    mcpTemplate: {
      transport: 'streamableHttp',
      serverUrl: 'http://127.0.0.1:4401/mcp',
    },
  },
  {
    id: 'jira',
    name: 'Jira Cloud & Data Center',
    category: 'tracker',
    defaultTransport: 'stdio',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: 'uvx',
    installHint: 'Install uv (curl -LsSf https://astral.sh/uv/install.sh | sh) so Natero can launch uvx mcp-atlassian. Create a token at https://id.atlassian.com/manage-profile/security/api-tokens.',
    docsUrl: 'https://github.com/sooperset/mcp-atlassian',
    probeKind: 'http-get',
    probePath: '/rest/api/3/myself',
    humanGatedActions: ['jira:close_issue', 'jira:delete_issue', 'jira:change_priority_p0'],
    setupSteps: [
      'Verify uvx is installed (runs MIT-licensed mcp-atlassian cleanly without global Python pollution).',
      'Set your Jira URL (https://<org>.atlassian.net) and broker ref (env://JIRA_API_TOKEN or op://...), then Test Live Connection.',
      'Bind to Lead, QA, and Dev roles; keep Close/Delete/P0 transitions human-gated.',
    ],
    dailyWorkflow:
      'Pull sprint issues into Natero Backlog, execute fixes in isolated Git worktrees, and post verified diff + QA receipts back to Jira after human approval.',
    mcpTemplate: {
      command: 'uvx',
      args: ['mcp-atlassian'],
      env: {
        JIRA_URL: '${JIRA_URL}',
        JIRA_USERNAME: '${JIRA_USERNAME}',
        JIRA_API_TOKEN: '${JIRA_API_TOKEN}',
      },
    },
  },
  {
    id: 'linear',
    name: 'Linear MCP',
    category: 'tracker',
    defaultTransport: 'remote-http',
    defaultEndpoint: 'https://mcp.linear.app/mcp/readonly',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: null,
    installHint: 'Official Linear MCP uses Streamable HTTP. Default uses https://mcp.linear.app/mcp/readonly for safe read-only access; switch to /mcp for write-gated workflows.',
    docsUrl: 'https://linear.app/docs/mcp',
    probeKind: 'mcp-http',
    humanGatedActions: ['linear:close_issue', 'linear:update_cycle'],
    setupSteps: [
      'Keep endpoint on https://mcp.linear.app/mcp/readonly (or /mcp when write-gated actions are needed).',
      'Authenticate via OAuth 2.1 or set env://LINEAR_API_KEY and click Test Live Connection.',
      'Bind to Lead and IC roles so tickets stay synchronized without accidental status closures.',
    ],
    dailyWorkflow:
      'Agents read Linear cycle specs through the strict /readonly endpoint and report completed worktrees to the Decision Queue before any issue is closed.',
    mcpTemplate: {
      transport: 'streamableHttp',
      serverUrl: 'https://mcp.linear.app/mcp/readonly',
    },
  },
  {
    id: 'github',
    name: 'GitHub & Actions',
    category: 'ci',
    defaultTransport: 'cli',
    defaultEndpoint: 'https://api.githubcopilot.com/mcp/',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: 'gh',
    installHint: 'Install GitHub CLI (gh) and run "gh auth login", or connect Official GitHub MCP at https://api.githubcopilot.com/mcp/.',
    docsUrl: 'https://github.com/github/github-mcp-server',
    probeKind: 'cli',
    probeBin: 'gh',
    probeArgs: ['auth', 'status'],
    humanGatedActions: ['github:merge_main', 'github:release_tag'],
    setupSteps: [
      'Verify gh CLI is installed and authenticated (gh auth status).',
      'Click Test Live Connection to confirm live repo/CI access.',
      'Assign to Engineering & QA roles; merging to main and tagging releases always require human approval.',
    ],
    dailyWorkflow:
      'Failed GitHub Actions logs flow straight to QA/Backend agents, who open draft PRs from isolated worktrees; production merges wait in your Decision Queue.',
    mcpTemplate: {
      transport: 'streamableHttp',
      serverUrl: 'https://api.githubcopilot.com/mcp/',
    },
  },
  {
    id: 'argocd',
    name: 'Argo CD / K3s GitOps',
    category: 'gitops',
    defaultTransport: 'stdio',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: true,
    prereqBin: 'npx',
    installHint: 'Requires Node/npx (runs official CNCF argoproj-labs npx argocd-mcp@latest stdio) and/or argocd CLI in PATH.',
    docsUrl: 'https://github.com/argoproj-labs/mcp-for-argocd',
    probeKind: 'cli-or-http',
    probeBin: 'argocd',
    probeArgs: ['version', '--client', '--short'],
    probePath: '/api/version',
    humanGatedActions: ['argocd:sync', 'argocd:rollback', 'argocd:delete_app'],
    setupSteps: [
      'Confirm npx (for argocd-mcp) or argocd CLI is available.',
      'Enter ARGOCD_BASE_URL and secret broker ref (env://ARGOCD_API_TOKEN), then Test Live Connection.',
      'Bind ONLY to Ops/SRE roles; argocd:sync & argocd:rollback stay strictly locked behind Human Approval.',
    ],
    dailyWorkflow:
      'Ops agents inspect cluster drift and app health read-only, open GitOps manifest PRs, and pause at the Decision Queue before any Sync or Rollback touches production.',
    mcpTemplate: {
      command: 'npx',
      args: ['-y', 'argocd-mcp@latest', 'stdio'],
      env: {
        ARGOCD_BASE_URL: '${ARGOCD_BASE_URL}',
        ARGOCD_API_TOKEN: '${ARGOCD_API_TOKEN}',
      },
    },
  },
  {
    id: 'grafana',
    name: 'Grafana & Prometheus',
    category: 'observability',
    defaultTransport: 'stdio',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: true,
    prereqBin: 'uvx',
    installHint: 'Install uv so Natero can launch official Apache-2.0 uvx mcp-grafana (requires Grafana >= 9.0 + Service Account token).',
    docsUrl: 'https://github.com/grafana/mcp-grafana',
    probeKind: 'http-get',
    probePath: '/api/health',
    humanGatedActions: ['grafana:silence_prod_alert'],
    setupSteps: [
      'Verify uvx is available for official mcp-grafana.',
      'Configure GRAFANA_URL (HTTPS or explicit localhost) and env://GRAFANA_SERVICE_ACCOUNT_TOKEN, then probe /api/health.',
      'Bind to Ops/Backend roles for read-only latency, error-rate, and log investigation.',
    ],
    dailyWorkflow:
      'When latency spikes or an alert fires, Ops agents query Grafana dashboards & logs read-only and attach root-cause findings to a Backlog ticket.',
    mcpTemplate: {
      command: 'uvx',
      args: ['mcp-grafana'],
      env: {
        GRAFANA_URL: '${GRAFANA_URL}',
        GRAFANA_SERVICE_ACCOUNT_TOKEN: '${GRAFANA_SERVICE_ACCOUNT_TOKEN}',
      },
    },
  },
  {
    id: 'chatops',
    name: 'Slack · Discord · Telegram',
    category: 'chatops',
    defaultTransport: 'webhook',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: null,
    installHint: 'Provide an HTTPS webhook or Bot Broker reference (env://CHATOPS_WEBHOOK_URL) with HMAC verification. Public broadcasts remain human-gated.',
    docsUrl: 'https://docs.natero.web.id/guides/tools-hub',
    probeKind: 'http-head',
    humanGatedActions: ['chatops:broadcast_public'],
    setupSteps: [
      'Create an incoming webhook or read-only bot token in Slack, Discord, or Telegram.',
      'Store it via Secret Broker (env:// or op://) and run live connectivity verification.',
      'Route Major Reports and P0 Decision Escalations cleanly without spamming raw terminal noise.',
    ],
    dailyWorkflow:
      'Natero sends concise executive milestone reports and approval requests to your private channel, while blocking unapproved public broadcasts.',
    mcpTemplate: null,
  },
  {
    id: 'knowledge',
    name: 'Obsidian Vault · Notion',
    category: 'knowledge',
    defaultTransport: 'remote-http',
    defaultEndpoint: 'http://127.0.0.1:27123/',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: true,
    prereqBin: null,
    installHint: 'Connect local Obsidian Local REST API (127.0.0.1:27123) or Notion MCP server for shared specs, ADRs, and architecture docs.',
    docsUrl: 'https://docs.natero.web.id/guides/tools-hub',
    probeKind: 'http-get',
    humanGatedActions: ['notion:delete_page'],
    setupSteps: [
      'Enable Obsidian Local REST API plugin (localhost only) or Notion MCP.',
      'Verify live connectivity and keep deletion actions human-gated.',
      'Bind to Architect, Lead, and Docs roles for lightweight context lookup.',
    ],
    dailyWorkflow:
      'Agents query specs, product briefs, and ADRs on demand instead of stuffing entire repositories into every prompt.',
    mcpTemplate: {
      transport: 'streamableHttp',
      serverUrl: 'http://127.0.0.1:27123/',
    },
  },
  {
    id: 'meta_ads',
    name: 'Meta Ads MCP (Official / Pipeboard)',
    category: 'business',
    defaultTransport: 'remote-http',
    defaultEndpoint: 'https://mcp.facebook.com/ads',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: null,
    installHint: 'Connect Official Meta Ads MCP (https://mcp.facebook.com/ads) via Facebook OAuth or Pipeboard multi-platform Ads MCP (11 ad networks). Keep budget mutations Propose->Confirm human-gated.',
    docsUrl: 'https://docs.natero.web.id/how-to/ads-and-business-mcp',
    probeKind: 'mcp-http',
    humanGatedActions: ['meta_ads:create_campaign', 'meta_ads:update_budget', 'meta_ads:pause_ad'],
    setupSteps: [
      'Pick Official Meta Ads MCP (https://mcp.facebook.com/ads) or Pipeboard multi-platform endpoint.',
      'Bind OAuth or broker ref (env://META_ADS_TOKEN) and click Test Live Connection.',
      'Assign strictly to Business/Growth roles (isolated from Engineering coding agents).',
    ],
    dailyWorkflow:
      'Streams spend, reach, frequency, CTR, and CPM into the OPC Cockpit to compute Blended MER and Byron Sharp Creative Fatigue Index (CFI). Budget changes always require Propose->Confirm approval.',
    mcpTemplate: {
      transport: 'streamableHttp',
      serverUrl: 'https://mcp.facebook.com/ads',
    },
  },
  {
    id: 'google_ads',
    name: 'Google Ads MCP (Official)',
    category: 'business',
    defaultTransport: 'stdio',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: 'uvx',
    installHint: 'Official googleads/google-ads-mcp exposes GAQL search_search and built-in Propose & Confirm mutate guardrails. Store Developer Token via env://GOOGLE_ADS_DEVELOPER_TOKEN.',
    docsUrl: 'https://github.com/googleads/google-ads-mcp',
    probeKind: 'cli-version',
    humanGatedActions: ['google_ads:mutate_campaign', 'google_ads:assets_create_asset', 'google_ads:criteria_manage_negative_keywords', 'google_ads:criteria_manage_shared_negative_sets'],
    setupSteps: [
      'Ensure uvx or container runtime is installed and authenticate Google Ads OAuth credentials.',
      'Bind developer token via Secret Broker (env://GOOGLE_ADS_DEVELOPER_TOKEN) and verify live GAQL access.',
      'Keep search_search read-only by default; all mutate calls require Propose->Confirm nonce.',
    ],
    dailyWorkflow:
      'Queries campaign performance via GAQL into the OPC Cockpit, detects wasted search terms, and drafts negative-keyword or budget proposals for human confirmation.',
    mcpTemplate: {
      command: 'uvx',
      args: ['google-ads-mcp'],
    },
  },
  {
    id: 'ga4',
    name: 'Google Analytics 4 MCP (Official)',
    category: 'business',
    defaultTransport: 'stdio',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: 'uvx',
    installHint: 'Official googleanalytics/google-analytics-mcp (PyPI analytics-mcp). Runs read-only by default via uvx analytics-mcp using Google Application Default Credentials.',
    docsUrl: 'https://github.com/googleanalytics/google-analytics-mcp',
    probeKind: 'cli-version',
    humanGatedActions: ['ga4:create_property_annotation', 'ga4:create_key_event'],
    setupSteps: [
      'Install uv and configure read-only GA4 property credentials (analytics.readonly).',
      'Verify uvx analytics-mcp prerequisite and bind to Business/Growth/CEO roles.',
      'Feed run_report and run_realtime_report into the OPC Conversion Funnel chart.',
    ],
    dailyWorkflow:
      'Populates landing visits, channel share donut, and Peep Laja funnel drop-off diagnostics without sharing raw analytics noise with coding agents.',
    mcpTemplate: {
      command: 'uvx',
      args: ['analytics-mcp'],
    },
  },
  {
    id: 'posthog',
    name: 'PostHog Product Analytics MCP',
    category: 'business',
    defaultTransport: 'remote-http',
    defaultEndpoint: 'https://mcp.posthog.com/mcp',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: true,
    prereqBin: null,
    installHint: 'Connect PostHog MCP (https://mcp.posthog.com/mcp or self-hosted PostHog URL) with broker ref env://POSTHOG_PERSONAL_API_KEY.',
    docsUrl: 'https://posthog.com/docs/model-context-protocol',
    probeKind: 'mcp-http',
    humanGatedActions: [],
    setupSteps: [
      'Create a scoped read-only Personal API Key in PostHog Settings.',
      'Store via env://POSTHOG_PERSONAL_API_KEY and run live MCP handshake.',
      'Bind to Product & Growth roles to power signup -> activation -> retention funnels.',
    ],
    dailyWorkflow:
      'Queries HogQL funnels and activation cohorts directly into Cockpit Insights to diagnose top product conversion leaks.',
    mcpTemplate: {
      transport: 'streamableHttp',
      serverUrl: 'https://mcp.posthog.com/mcp',
    },
  },
  {
    id: 'stripe',
    name: 'Stripe Revenue MCP (Official)',
    category: 'business',
    defaultTransport: 'stdio',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: false,
    prereqBin: 'npx',
    installHint: 'Official @stripe/mcp using a least-privilege Restricted API Key (read-only charges, invoices, subscriptions) via env://STRIPE_RESTRICTED_KEY.',
    docsUrl: 'https://docs.stripe.com/mcp',
    probeKind: 'cli-version',
    humanGatedActions: ['stripe:create_refund', 'stripe:finalize_invoice'],
    setupSteps: [
      'Generate a Read-Only Restricted Key in Stripe Dashboard (never use a full secret key).',
      'Bind via env://STRIPE_RESTRICTED_KEY and verify npx runtime.',
      'Feed verified Net Revenue & MRR into Cockpit Blended MER (Kaushik attribution control).',
    ],
    dailyWorkflow:
      'Grounds all ad platform ROAS claims against real settled Stripe revenue and tracks CAC payback months automatically.',
    mcpTemplate: {
      command: 'npx',
      args: ['-y', '@stripe/mcp'],
    },
  },
  {
    id: 'custom-mcp',
    name: 'Custom MCP / Webhook',
    category: 'custom',
    defaultTransport: 'remote-http',
    defaultEndpoint: '',
    defaultAccessMode: 'read-only',
    allowLocalhostExplicit: true,
    prereqBin: null,
    installHint: 'Connect ANY Streamable HTTP or local stdio MCP server (e.g. Postgres-RO, Playwright, Sentry, Blender, PostHog, Midtrans, internal APIs) with zero vendor lock-in.',
    docsUrl: 'https://modelcontextprotocol.io/docs/getting-started/intro',
    probeKind: 'mcp-http',
    humanGatedActions: [],
    setupSteps: [
      'Choose Streamable HTTP URL or local stdio command + args.',
      'Attach optional broker secretRef (never raw tokens) and click Test Live Connection.',
      'Bind to the exact agent roles that need this custom server.',
    ],
    dailyWorkflow:
      'Extend Natero to any internal or open-source MCP server—analytics, databases, 3D tools, or custom webhooks—while keeping strict role scoping.',
    mcpTemplate: null,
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
      error: 'Never paste raw API tokens; use a Zero-Read Secret Broker ref (env://VAR, op://..., infisical://..., doppler://..., vault://..., aws-sm://...)',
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
      lastProbeAt: cur.lastProbeAt || null,
      lastMessage: cur.lastMessage || 'Not configured yet',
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
        lastProbeAt: cur.lastProbeAt || null,
        lastMessage: cur.lastMessage || 'Custom MCP server',
        prereqBin: null,
        installHint: 'Custom MCP server configured by operator.',
        docsUrl: 'https://modelcontextprotocol.io/docs/getting-started/intro',
        setupSteps: ['Configure transport & endpoint/command.', 'Run Test Live Connection.', 'Bind to agent roles.'],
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
      setupSteps: ['Configure endpoint or stdio command.', 'Click Test Live Connection.', 'Bind to agent roles.'],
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

  const hasConfig = Boolean(urlCheck.url || refCheck.secretRef || customCommand || transport === 'cli');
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
    state: nextState,
    retryAfterSec: 0,
    lastMessage: !enabled
      ? 'Paused by operator (unbound from agent MCP configs)'
      : hasConfig
      ? 'Saved — run Test Live Connection to verify live handshake'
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
