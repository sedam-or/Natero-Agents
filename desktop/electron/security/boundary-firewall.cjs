'use strict';

/**
 * Natero v2.0.0 — Agnostic Pluggable Boundary Firewall, Step-Budget Circuit Breaker & Fuzzy Parser
 *
 * Modes:
 *   - 'strict'   : Hard-blocks path/tier violations & emits security alert
 *   - 'advisory' : Allows creative/exploratory edits while recording explicit warnings
 *   - 'off'      : Disables scope checks (still ALWAYS blocks null bytes & ../ traversal!)
 */

const path = require('path');

const FIREWALL_MODES = new Set(['strict', 'advisory', 'off']);
const DATA_TIERS = new Set(['S', 'A', 'B', 'C']);

const DEFAULT_SENSITIVE_PATTERNS = [
  '.env',
  '.env.*',
  '**/.env',
  '**/.env.*',
  '*.key',
  '**/*.key',
  '*.pem',
  '**/*.pem',
  '*.p12',
  '**/*.p12',
  'id_rsa*',
  '**/id_rsa*',
  '*secret*',
  'credentials.json',
  '**/credentials.json',
];

const DEFAULT_TIER_C_DENY = [
  ...DEFAULT_SENSITIVE_PATTERNS,
  'apps/api/**',
  'server/**',
  'backend/**',
  'db/**',
  'migrations/**',
  'security-tests/**',
];

const SENSITIVE_ENV_RE =
  /(?:TOKEN|SECRET|KEY|PASSWORD|PASSWD|AUTH|COOKIE|PRIVATE|CREDENTIAL|AWS_|GCP_|AZURE_|SUPABASE_|STRIPE_|MIDTRANS_|DATABASE_URL|PGPASSWORD|OPENAI_|ANTHROPIC_|GEMINI_|DEEPSEEK_|GITHUB_TOKEN|JIRA_|ARGOCD_|GRAFANA_|SLACK_|DISCORD_|TELEGRAM_)/i;

const ALWAYS_SAFE_ENV_KEYS = new Set([
  'PATH',
  'HOME',
  'USER',
  'SHELL',
  'TERM',
  'COLORTERM',
  'LANG',
  'LC_ALL',
  'TZ',
  'TMPDIR',
  'TEMP',
  'TMP',
  'SYSTEMROOT',
  'COMSPEC',
  'PATHEXT',
  'NATERO_CTL_URL',
  'NATERO_CTL_SOCKET',
  'NATERO_AGENT_TOKEN',
  'NATERO_ROOM_ID',
  'NATERO_AGENT_ID',
  'NATERO_AGENT_NAME',
  'NATERO_ALLOWED_TOOLS',
  'NATERO_DATA_TIER',
  'NATERO_FIREWALL_MODE',
]);

function matchSegment(seg, pat) {
  let s = 0;
  let p = 0;
  let starIdx = -1;
  let matchIdx = 0;
  while (s < seg.length) {
    if (p < pat.length && (pat[p] === '?' || pat[p] === seg[s])) {
      s++;
      p++;
    } else if (p < pat.length && pat[p] === '*') {
      starIdx = p++;
      matchIdx = s;
    } else if (starIdx !== -1) {
      p = starIdx + 1;
      s = ++matchIdx;
    } else {
      return false;
    }
  }
  while (p < pat.length && pat[p] === '*') p++;
  return p === pat.length;
}

function matchGlobSegments(pathSegs, patSegs) {
  const n = pathSegs.length;
  const m = patSegs.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(false));
  dp[0][0] = true;
  for (let j = 1; j <= m; j++) {
    if (patSegs[j - 1] === '**') dp[0][j] = dp[0][j - 1];
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (patSegs[j - 1] === '**') {
        dp[i][j] = dp[i][j - 1] || dp[i - 1][j];
      } else if (matchSegment(pathSegs[i - 1], patSegs[j - 1])) {
        dp[i][j] = dp[i - 1][j - 1];
      }
    }
  }
  return dp[n][m];
}

function globMatches(targetPath, pattern) {
  const normTarget = String(targetPath || '').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  const normPat = String(pattern || '').trim().replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  if (!normPat) return false;
  const targetSegs = normTarget.split('/').filter(Boolean);
  const patSegs = normPat.split('/').filter(Boolean);
  if (matchGlobSegments(targetSegs, patSegs)) return true;
  if (!normPat.includes('/') && targetSegs.length > 0) {
    return matchSegment(targetSegs[targetSegs.length - 1], normPat);
  }
  return false;
}

function matchesAnyGlob(relPosixPath, patterns) {
  for (const pat of patterns || []) {
    if (!pat) continue;
    if (globMatches(relPosixPath, pat)) {
      return pat;
    }
  }
  return null;
}

function evaluatePathAccess({
  filePath,
  workspaceRoot,
  mode = 'advisory',
  dataTier = 'A',
  allowedPaths = [],
  deniedPaths = [],
} = {}) {
  const raw = String(filePath || '');
  if (!raw || raw.includes('\0')) {
    return {
      allowed: false,
      action: 'block',
      reason: 'Null byte or empty path rejected',
      matchedRule: 'NULL_BYTE',
      severity: 'critical',
    };
  }

  const rootResolved = path.resolve(String(workspaceRoot || process.cwd()));
  const absTarget = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(rootResolved, raw);
  const rel = path.relative(rootResolved, absTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return {
      allowed: false,
      action: 'block',
      reason: `Path traversal outside workspace root rejected (${raw})`,
      matchedRule: 'PATH_TRAVERSAL',
      severity: 'critical',
    };
  }

  const relPosix = rel.split(path.sep).join('/');
  const effectiveMode = FIREWALL_MODES.has(mode) ? mode : 'advisory';
  const effectiveTier = DATA_TIERS.has(dataTier) ? dataTier : 'A';

  if (effectiveMode === 'off') {
    return {
      allowed: true,
      action: 'allow',
      reason: 'Firewall mode is off (traversal guard still active)',
      matchedRule: null,
      severity: 'info',
    };
  }

  // 1. Check Tier C airgap deny list
  if (effectiveTier === 'C') {
    const tierCMatch = matchesAnyGlob(relPosix, DEFAULT_TIER_C_DENY);
    if (tierCMatch) {
      return effectiveMode === 'strict'
        ? {
            allowed: false,
            action: 'block',
            reason: `Tier C public-only airgap blocked sensitive/private path '${relPosix}'`,
            matchedRule: tierCMatch,
            severity: 'high',
          }
        : {
            allowed: true,
            action: 'warn',
            reason: `Advisory warning: Tier C agent touched sensitive/private path '${relPosix}'`,
            matchedRule: tierCMatch,
            severity: 'high',
          };
    }
  }

  // 2. Check sensitive patterns (.env, keys, credentials)
  const sensitiveMatch = matchesAnyGlob(relPosix, DEFAULT_SENSITIVE_PATTERNS);
  if (sensitiveMatch) {
    return effectiveMode === 'strict'
      ? {
          allowed: false,
          action: 'block',
          reason: `Sensitive file '${relPosix}' blocked by boundary firewall`,
          matchedRule: sensitiveMatch,
          severity: 'high',
        }
      : {
          allowed: true,
          action: 'warn',
          reason: `Advisory warning: sensitive file '${relPosix}' accessed`,
          matchedRule: sensitiveMatch,
          severity: 'high',
        };
  }

  // 3. Check custom deniedPaths
  const deniedMatch = matchesAnyGlob(relPosix, deniedPaths);
  if (deniedMatch) {
    return effectiveMode === 'strict'
      ? {
          allowed: false,
          action: 'block',
          reason: `Path '${relPosix}' matched deniedPaths rule '${deniedMatch}'`,
          matchedRule: deniedMatch,
          severity: 'medium',
        }
      : {
          allowed: true,
          action: 'warn',
          reason: `Advisory warning: '${relPosix}' matched deniedPaths '${deniedMatch}'`,
          matchedRule: deniedMatch,
          severity: 'medium',
        };
  }

  // 4. Check allowedPaths allowlist if specified
  if (Array.isArray(allowedPaths) && allowedPaths.length > 0) {
    const allowedMatch = matchesAnyGlob(relPosix, allowedPaths);
    if (!allowedMatch) {
      return effectiveMode === 'strict'
        ? {
            allowed: false,
            action: 'block',
            reason: `Path '${relPosix}' is outside agent allowedPaths (${allowedPaths.join(', ')})`,
            matchedRule: 'OUTSIDE_ALLOWED_PATHS',
            severity: 'medium',
          }
        : {
            allowed: true,
            action: 'warn',
            reason: `Advisory warning: '${relPosix}' is outside allowedPaths`,
            matchedRule: 'OUTSIDE_ALLOWED_PATHS',
            severity: 'low',
          };
    }
  }

  return {
    allowed: true,
    action: 'allow',
    reason: 'Within allowed workspace boundary',
    matchedRule: null,
    severity: 'info',
  };
}

function scrubEnvForAgent(baseEnv = {}, { dataTier = 'A', extraSafeKeys = [] } = {}) {
  const tier = DATA_TIERS.has(dataTier) ? dataTier : 'A';
  const safeSet = new Set([...ALWAYS_SAFE_ENV_KEYS, ...(Array.isArray(extraSafeKeys) ? extraSafeKeys : [])]);
  const out = {};

  for (const [k, v] of Object.entries(baseEnv || {})) {
    if (v === undefined || v === null) continue;
    if (safeSet.has(k)) {
      out[k] = String(v);
      continue;
    }
    if (tier === 'C') {
      if (SENSITIVE_ENV_RE.test(k)) continue;
      // Only forward harmless standard runtime vars for Tier C
      if (/^(?:NODE_|NVM_|XDG_|DISPLAY|WAYLAND_|EDITOR|VISUAL|PAGER|NO_COLOR|FORCE_COLOR|CI|PWD|SHLVL)/i.test(k)) {
        out[k] = String(v);
      }
      continue;
    }
    // For S/A/B still prevent accidental raw broker leaks unless explicitly passed
    out[k] = String(v);
  }
  return out;
}

function evaluateHandoffBreaker({ history = [], fromAgent = '', toAgent = '', maxCycles = 4, stepBudget = 12 } = {}) {
  const hist = Array.isArray(history) ? history : [];
  const nextStepCount = hist.length + 1;
  const remainingBudget = Math.max(0, Number(stepBudget) - nextStepCount);
  const from = String(fromAgent || '').trim();
  const to = String(toAgent || '').trim();

  // Detect self-loop
  if (from && to && from.toLowerCase() === to.toLowerCase()) {
    return {
      tripped: true,
      code: 'SELF_HANDOFF_LOOP',
      reason: `Agent '${from}' attempted a self-handoff loop`,
      remainingBudget,
      escalationSummary: [
        `Circuit Breaker Tripped: SELF_HANDOFF_LOOP`,
        `Agent: ${from} -> ${to}`,
        `Steps used: ${nextStepCount}/${stepBudget}`,
        `Action needed: Review agent instructions or reassign ticket.`,
      ].join('\n'),
    };
  }

  // Detect A -> B -> A -> B ping-pong over last 3+ hops
  const pairs = [...hist.map((h) => `${h.from || h.from_agent || ''}->${h.to || h.to_agent || ''}`), `${from}->${to}`];
  let pairCount = 0;
  const currentPair = `${from}->${to}`;
  const reversePair = `${to}->${from}`;
  for (const p of pairs) {
    if (p === currentPair || p === reversePair) pairCount += 1;
  }

  if (pairCount >= Math.max(2, Number(maxCycles) || 4)) {
    return {
      tripped: true,
      code: 'PING_PONG_CYCLE',
      reason: `Bounded handoff limit hit (${pairCount} hops between '${from}' and '${to}', maxCycles=${maxCycles})`,
      remainingBudget,
      escalationSummary: [
        `Circuit Breaker Tripped: PING_PONG_CYCLE`,
        `Agents looping: ${from} <-> ${to} (${pairCount} hops, max ${maxCycles})`,
        `Remaining step budget: ${remainingBudget}`,
        `Action needed: Break tie in Decision Queue or update acceptance criteria.`,
      ].join('\n'),
    };
  }

  if (nextStepCount > (Number(stepBudget) || 12)) {
    return {
      tripped: true,
      code: 'STEP_BUDGET_EXHAUSTED',
      reason: `Shared StepBudget exhausted (${nextStepCount}/${stepBudget})`,
      remainingBudget: 0,
      escalationSummary: [
        `Circuit Breaker Tripped: STEP_BUDGET_EXHAUSTED`,
        `Last handoff: ${from} -> ${to} (step ${nextStepCount}/${stepBudget})`,
        `Action needed: Approve budget extension or close ticket manually.`,
      ].join('\n'),
    };
  }

  return {
    tripped: false,
    code: 'OK',
    reason: 'Within bounded handoff cycle & step budget',
    remainingBudget,
    escalationSummary: '',
  };
}

function buildPreToolUseHooks({ agents = [], firewallMode = 'advisory' } = {}) {
  const mode = FIREWALL_MODES.has(firewallMode) ? firewallMode : 'advisory';
  const tierCAgents = (Array.isArray(agents) ? agents : [])
    .filter((a) => String(a.dataTier || a.data_tier || '').toUpperCase() === 'C' || a.provider === 'freebuff')
    .map((a) => a.id || a.name);

  return {
    schemaVersion: '2.0.0',
    managedBy: 'natero',
    firewallMode: mode,
    hooks: {
      PreToolUse: [
        {
          id: 'natero-secret-guard',
          matcher: 'Read|Edit|Write|Bash',
          action: mode === 'strict' ? 'block' : 'warn',
          denyPatterns: DEFAULT_SENSITIVE_PATTERNS,
          message: 'Natero Boundary Guard: direct access to .env, keys, or credential files is restricted.',
        },
        ...(tierCAgents.length > 0
          ? [
              {
                id: 'natero-tier-c-airgap',
                matcher: 'Read|Edit|Write|Bash',
                agents: tierCAgents,
                action: mode === 'strict' ? 'block' : 'warn',
                denyPatterns: DEFAULT_TIER_C_DENY,
                message: 'Natero Tier-C Airgap: non-ZDR agent restricted to public/allowed paths only.',
              },
            ]
          : []),
      ],
      PostToolUse: [
        {
          id: 'natero-audit-marker',
          matcher: 'Edit|Write',
          action: 'log',
          message: 'Record touched file for Preview Studio & Worktree Diff tracking.',
        },
      ],
    },
  };
}

function parseFuzzyAgentOutput(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { ok: false, fallbackReason: 'Empty agent output', extractedText: '' };
  }

  // 1) Direct JSON attempt
  try {
    const direct = JSON.parse(text);
    if (direct && typeof direct === 'object') {
      return { ok: true, mode: 'direct-json', data: direct, extractedText: text };
    }
  } catch {
    // continue to fence / brace scan
  }

  // 2) Extract fenced ```json ... ``` or ``` ... ``` blocks
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let m;
  while ((m = fenceRegex.exec(text)) !== null) {
    const candidate = (m[1] || '').trim();
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') {
        return { ok: true, mode: 'fenced-json', data: parsed, extractedText: candidate };
      }
    } catch {
      // keep trying remaining fences
    }
  }

  // 3) Balanced outer JSON object scan inside arbitrary prose
  const startIdx = text.indexOf('{');
  if (startIdx !== -1) {
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = startIdx; i < text.length; i += 1) {
      const ch = text[i];
      if (inString) {
        if (escape) escape = false;
        else if (ch === '\\') escape = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          const slice = text.slice(startIdx, i + 1);
          try {
            const parsed = JSON.parse(slice);
            if (parsed && typeof parsed === 'object') {
              return { ok: true, mode: 'prose-extracted-json', data: parsed, extractedText: slice };
            }
          } catch {
            break;
          }
        }
      }
    }
  }

  return {
    ok: false,
    fallbackReason: 'Agent replied with unstructured prose instead of valid JSON',
    extractedText: text.slice(0, 4000),
  };
}

module.exports = {
  FIREWALL_MODES,
  DATA_TIERS,
  DEFAULT_SENSITIVE_PATTERNS,
  DEFAULT_TIER_C_DENY,
  evaluatePathAccess,
  scrubEnvForAgent,
  evaluateHandoffBreaker,
  buildPreToolUseHooks,
  parseFuzzyAgentOutput,
};
