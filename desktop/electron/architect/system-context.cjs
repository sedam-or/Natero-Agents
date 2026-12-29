'use strict';

/**
 * Natero v1.0.5 — AI Setup Architect System Context & Blueprint Engine
 * Pure, fail-closed, unit-testable module for:
 *  - Generating the auto-injected Natero System Context Envelope
 *  - Safely extracting & validating `natero-blueprint` JSON proposals
 *  - Computing verified Executive Summaries & sanitized Mermaid diagrams
 *  - Atomically applying approved blueprints (preserving last_session_id)
 *  - Compiling scoped boot prompts for every Natero agent
 */

const crypto = require('crypto');
const { CLI_CATALOG, getCliSpec } = require('../cli/catalog.cjs');
const { sanitizeMermaidDiagram } = require('../m4/review-ops.cjs');
const sharedContext = require('../orchestration/shared-context.cjs');
const { nextTicketId } = require('../orchestration/milestone-engine.cjs');
const { resolveAllowedToolsForAgent } = require('../orchestration/agent-manifest.cjs');

const ALLOWED_WINGS = Object.freeze([
  'executive',
  'development',
  'growth',
  'qa',
  'security',
  'ops',
  'custom',
]);
const ALLOWED_WINGS_SET = new Set(ALLOWED_WINGS);
const ALLOWED_ACCESS_SET = new Set(['read-only', 'read-write']);
const ALLOWED_MEMORY_MODES = new Set(['off', 'read', 'write', 'read-write']);
const ALLOWED_RELATION_KINDS = new Set(['delegate', 'review', 'escalate']);
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const WINDOWS_ABS_RE = /^[a-zA-Z]:[\\/]/;
const MAX_AGENTS = 24;
const MAX_MEMORY = 40;
const MAX_TASKS = 40;
const MAX_RELATIONS = 64;
const MAX_PATHS = 24;
const MAX_RULES = 20;
const MAX_PROMPT_LEN = 32_000;
const MAX_TEXT_LEN = 4_000;

function makeId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return crypto.randomBytes(16).toString('hex');
}

function nowIso() {
  return new Date().toISOString();
}

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function isValidProvider(provider) {
  if (!provider || typeof provider !== 'string') return false;
  const p = provider.trim().toLowerCase();
  if (p === 'custom' || p === 'shell') return true;
  return Boolean(getCliSpec(p));
}

function normalizeProvider(provider) {
  const p = String(provider || '').trim().toLowerCase();
  if (p === 'agy') return 'antigravity';
  if (p === 'kilo') return 'kilocode';
  return p;
}

function isSafeRelativeGlob(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s || s.length > 260) return false;
  if (CONTROL_CHAR_RE.test(s)) return false;
  if (s.startsWith('/') || s.startsWith('\\') || s.startsWith('~')) return false;
  if (WINDOWS_ABS_RE.test(s)) return false;
  const segments = s.split(/[\\/]+/);
  if (segments.some((seg) => seg === '..')) return false;
  return true;
}

function sanitizeMermaidLabel(text, maxLen = 48) {
  return String(text || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/["'`<>{}\[\]|;()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMermaidNodeId(name, fallbackIdx) {
  const cleaned = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  return cleaned ? `ag_${cleaned}_${fallbackIdx}` : `ag_${fallbackIdx}`;
}

function formatScopeBlock(scope) {
  if (!scope || !isPlainObject(scope)) return '';
  const wing = ALLOWED_WINGS_SET.has(scope.wing) ? scope.wing : 'custom';
  const access = ALLOWED_ACCESS_SET.has(scope.access) ? scope.access : 'read-write';
  const allowed = Array.isArray(scope.allowedPaths) && scope.allowedPaths.length > 0
    ? scope.allowedPaths.join(', ')
    : '(workspace default)';
  const denied = Array.isArray(scope.deniedPaths) && scope.deniedPaths.length > 0
    ? scope.deniedPaths.join(', ')
    : '(none specified)';
  const lines = [
    '## Scope & Guardrails (Auto-Enforced by Natero)',
    `- Wing: ${wing}`,
    `- Access: ${access}${scope.noCodeEdit ? ' (no code edits allowed)' : ''}`,
    `- Allowed Paths: ${allowed}`,
    `- Denied Paths: ${denied}`,
  ];
  if (Array.isArray(scope.rules) && scope.rules.length > 0) {
    lines.push('- Rules:');
    for (const r of scope.rules) {
      lines.push(`  - ${String(r)}`);
    }
  }
  return lines.join('\n');
}

/**
 * Generate the authoritative Natero System Context Envelope injected into every Architect session.
 * Never reads or leaks secret env vars.
 */
function buildNateroSystemContext({
  room,
  detectedClis = {},
  existingAgents,
  scopePolicy = null,
  autoApply = false,
  proposalFilePath = null,
} = {}) {
  const safeRoom = isPlainObject(room) ? room : {};
  const projectName = String(safeRoom.name || 'Workspace').slice(0, 120);
  const workspacePath = String(safeRoom.workspace_path || '.').slice(0, 500);
  const roster = Array.isArray(existingAgents)
    ? existingAgents
    : Array.isArray(safeRoom.agents)
      ? safeRoom.agents
      : [];

  const installedIds = Object.entries(detectedClis || {})
    .filter(([, p]) => Boolean(p))
    .map(([id]) => id);
  const installedList = installedIds.length > 0
    ? installedIds.map((id) => {
      const spec = getCliSpec(id);
      return spec ? `${spec.id} (${spec.bin})` : id;
    }).join(', ')
    : 'none detected (use antigravity/claude/codex/kilocode/opencode/freebuff/shell)';

  const rosterLines = roster.length > 0
    ? roster.map((a) => {
      const scopeHint = a.scope
        ? `, wing: ${a.scope.wing}, access: ${a.scope.access}`
        : '';
      return `  - ${a.name} (role: ${a.role}, provider: ${a.provider}${a.model ? `, model: ${a.model}` : ''}${scopeHint}${a.coordinator ? ', Coordinator' : ''})`;
    }).join('\n')
    : '  - (no agents configured yet)';

  const policyLines = [];
  if (scopePolicy && isPlainObject(scopePolicy)) {
    if (Array.isArray(scopePolicy.deniedPaths) && scopePolicy.deniedPaths.length > 0) {
      policyLines.push(`- Default denied paths for all agents: ${scopePolicy.deniedPaths.join(', ')}`);
    }
    if (Array.isArray(scopePolicy.rules) && scopePolicy.rules.length > 0) {
      policyLines.push(...scopePolicy.rules.map((r) => `- Org rule: ${r}`));
    }
  }

  // Some CLIs (Antigravity) do not list MCP tools by name; without this line they report the tool as missing.
  const viaMcp = '- No tool called `blueprint_propose` in your tool list? It is still attached: use `call_mcp_tool` with ServerName `natero`, ToolName `blueprint_propose` and Arguments `{ "blueprint": ... }`.';

  const modeRules = autoApply
    ? [
      '## Execution Mode: Auto-Apply Opt-In Enabled',
      '- **FIRST** call `blueprint_propose(blueprint)` so the user can review your architecture diagram & summary in Natero.',
      viaMcp,
      '- Only invoke mutating MCP tools (`agents_create`, `agents_update`) when the user explicitly confirms.',
    ]
    : [
      '## Execution Mode: MANDATORY Proposal-First (Read-Only Until User Approves)',
      '- Give each task `depends_on` with the titles of earlier tasks it needs. A task without it starts at once, next to the others: testing and review depend on what they check.',
      '- Do **NOT** call `agents_create`, `agents_update`, `memory_save`, `tasks_add`, or modify workspace source files during this Architect session.',
      '- Read-only inspection tools (`agents_list`, `memory_list`, `tasks_list`, `blueprint_preview`, **`blueprint_propose`**) are allowed.',
      '- After understanding the user request, **IMMEDIATELY submit your proposal to Natero\'s UI using this exact priority order**:',
      '  1. **PREFERRED (Instant UI Trigger):** Call the native MCP tool **`blueprint_propose({ blueprint: { ...schemaVersion: 1... } })`**. This does NOT write any agents — it pops open Natero\'s **Proposal Review Gate** (Executive Summary + interactive Architecture Diagram) instantaneously.',
      viaMcp,
      ...(proposalFilePath
        ? [`  2. **FALLBACK (File Drop):** If \`blueprint_propose\` is unavailable, write the pure JSON blueprint to \`${proposalFilePath}\`.`]
        : ['  2. **FALLBACK:** Emit exactly one fenced ```` ```natero-blueprint ```` JSON block.']),
      '  3. In your chat response, show a concise **Executive Summary** explaining goal, wings, agent roles, harnesses/CLIs, models, scope boundaries, diversity check, risks/guardrails, and execution flow.',
      '- Natero blocks ALL state writes until the user explicitly clicks **Approve & Setup**.',
    ];

  return [
    '# Natero Setup Architect — Auto-Injected System Context',
    `Project: ${projectName}`,
    `Workspace Path: ${workspacePath}`,
    `Detected Local AI CLIs: ${installedList}`,
    `Supported Providers: ${CLI_CATALOG.map((c) => c.id).join(', ')}, custom`,
    '',
    '## Native Natero MCP Server (Already Attached)',
    '- Call Natero MCP tools directly — NEVER waste turns scanning `~/.gemini/config/skills/` or local skill directories.',
    '- Read-only tools: `agents_list`, `memory_list`, `tasks_list`, `mail_list`, `blueprint_preview(blueprint)`, **`blueprint_propose(blueprint)`** (pushes proposal directly to UI Approval Gate without writing state).',
    '- Write tools (blocked until approved in Proposal-First mode): `agents_create`, `agents_update`, `memory_save`, `tasks_add`, `tasks_move`, `mail_send`.',
    '- Shell fallback (in PATH): `natero-ctl`.',
    '',
    '## Current Project Roster',
    rosterLines,
    '',
    '## Mandatory Security, Scope & Anti-Yes-Man Rules',
    '- **Never** place API keys, passwords, tokens, or `.env*` contents into system prompts, memory notes, or tasks.',
    '- Enforce **least-privilege scope** on every agent: advisory/research/architect/reviewer agents default to `access: "read-only"` and `noCodeEdit: true`.',
    '- Always deny sensitive paths (e.g. `.env*`, `**/*.pem`, `infra/secrets/**`) in `deniedPaths`.',
    '- All `allowedPaths` and `deniedPaths` must be **workspace-relative globs** (no `..`, no absolute paths).',
    '- **Anti-Yes-Man Diversity:** When 2+ CLIs are detected, assign review/QA/security agents a **different `provider`** than the implementation author (`author.provider !== reviewer.provider`).',
    ...policyLines,
    '',
    ...modeRules,
    '',
    '## Changing an existing agent',
    '- Use `"action": "update"` with the exact current name, and include ONLY the fields that should change. Everything you leave out stays as it is.',
    '',
    '## Required `natero-blueprint` JSON Schema (schemaVersion: 1)',
    '```natero-blueprint',
    '{',
    '  "schemaVersion": 1,',
    '  "summary": "Short 1-sentence summary of the proposed setup",',
    '  "executive_summary": {',
    '    "goal": "Clear objective this squad accomplishes",',
    '    "total_agents": 3,',
    '    "wings": ["executive", "development", "qa"],',
    '    "harnesses": ["antigravity", "opencode", "kilocode"],',
    '    "diversity_check": "diverse",',
    '    "risks_and_guardrails": ["Read-only Architect cannot modify source files", "Cross-model QA reviews dev output"],',
    '    "estimated_flow": "Lead delegates -> Dev builds -> QA verifies -> Lead summarizes"',
    '  },',
    '  "relations": [',
    '    { "from": "Lead", "to": "Frontend", "kind": "delegate", "label": "Build UI" },',
    '    { "from": "Frontend", "to": "QA", "kind": "review", "label": "Cross-model review" }',
    '  ],',
    '  "agents": [',
    '    {',
    '      "action": "create",',
    '      "name": "Lead",',
    '      "role": "coordinator",',
    '      "provider": "antigravity",',
    '      "model": null,',
    '      "reasoning_effort": "high",',
    '      "coordinator": true,',
    '      "memory_mode": "read-write",',
    '      "system_prompt": "' + EXAMPLE_PROMPT + '",',
    '      "capabilities": ["spawn_agents", "coordinator", "fs_read", "mcp"],',
    '      "scope": {',
    '        "wing": "executive",',
    '        "access": "read-only",',
    '        "allowedPaths": ["docs/**", "README.md"],',
    '        "deniedPaths": [".env*", "**/*.key"],',
    '        "rules": ["Delegate code edits to specialists", "Require approval before destructive actions"],',
    '        "noCodeEdit": true',
    '      },',
    '      "launch_immediately": true',
    '    }',
    '  ],',
    '  "shared_memory": [{ "key": "architecture", "content": "Key conventions & boundaries", "tags": ["setup"] }],',
    '  "tasks": [',
    '    { "title": "Build the page", "description": "First concrete deliverable", "assign_to": "Frontend" },',
    '    { "title": "Test the page", "description": "What must be true when it is done", "assign_to": "QA", "depends_on": ["Build the page"] }',
    '  ]',
    '}',
    '```',
  ].join('\n');
}

/**
 * Attempt to parse JSON even when copied from a wrapped/styled TUI terminal:
 * 1) Strict JSON.parse
 * 2) Normalize smart quotes & strip trailing commas before } or ]
 * 3) Join PTY hard-wrapped lines (preserving JSON structure)
 */
function tryParseLooseJson(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Non-string JSON candidate.' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'Empty JSON candidate.' };
  let lastErr = null;

  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    // Try normalized quotes / stripped trailing commas
  }

  const normalizedQuotes = trimmed
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,\s*([}\]])/g, '$1');
  try {
    return { ok: true, value: JSON.parse(normalizedQuotes) };
  } catch {
    // Try joining PTY hard-wrapped lines
  }

  // Repair PTY hard-wraps that split strings/tokens across lines
  const unwrapped = normalizedQuotes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .join('');
  try {
    return { ok: true, value: JSON.parse(unwrapped) };
  } catch (e) {
    lastErr = e;
  }

  return { ok: false, error: lastErr ? lastErr.message : 'Invalid JSON syntax.' };
}

/**
 * Extract balanced top-level JSON objects containing `"schemaVersion"` using a linear string-aware scanner.
 */
function extractBalancedJsonObjects(text) {
  const results = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '{') {
      i += 1;
      continue;
    }
    const start = i;
    let depth = 0;
    let inStr = false;
    let esc = false;
    let j = i;
    for (; j < text.length; j += 1) {
      const ch = text[j];
      if (inStr) {
        if (esc) {
          esc = false;
        } else if (ch === '\\') {
          esc = true;
        } else if (ch === '"') {
          inStr = false;
        }
      } else {
        if (ch === '"') {
          inStr = true;
        } else if (ch === '{') {
          depth += 1;
        } else if (ch === '}') {
          depth -= 1;
          if (depth === 0) {
            const slice = text.slice(start, j + 1);
            if (slice.includes('schemaVersion') && slice.includes('agents')) {
              results.push(slice);
            }
            i = j;
            break;
          }
        }
      }
    }
    if (depth !== 0) {
      // Unclosed object — break to avoid O(n^2) rescanning
      break;
    }
    i += 1;
  }
  return results;
}

/**
 * Extract the latest valid natero-blueprint v1 object from noisy CLI output, TUI redraws,
 * transcripts, fenced markdown, unterminated fences, or raw pasted JSON.
 * Pure linear scan — zero catastrophic backtracking regexes.
 */
function extractBlueprintFromText(rawOutput) {
  if (typeof rawOutput !== 'string' || !rawOutput.trim()) {
    return { ok: false, error: 'Empty input — no natero-blueprint block found.' };
  }

  // Strip ANSI CSI/OSC sequences and common TUI left-border box-drawing glyphs
  const noAnsi = rawOutput
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, '')
    .replace(/\r/g, '\n');

  const lines = noAnsi.split('\n').map((l) => l.replace(/^\s*[│┃▏▎▌║]\s?/, ''));
  const clean = lines.join('\n');

  const candidates = [];
  let inFence = false;
  let fenceTag = '';
  let buf = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inFence) {
      if (trimmed.startsWith('```')) {
        const tag = trimmed.slice(3).trim().toLowerCase();
        if (tag === 'natero-blueprint' || tag === 'json' || tag === 'blueprint' || tag === '') {
          inFence = true;
          fenceTag = tag || 'fence';
          buf = [];
        }
      }
    } else if (trimmed.startsWith('```')) {
      candidates.push({ tag: fenceTag, body: buf.join('\n').trim() });
      inFence = false;
      fenceTag = '';
      buf = [];
    } else {
      buf.push(line);
    }
  }
  // Support unterminated fences clipped by TUI viewport
  if (inFence && buf.length > 0) {
    candidates.push({ tag: fenceTag, body: buf.join('\n').trim() });
  }

  const ordered = [
    ...candidates.filter((c) => c.tag === 'natero-blueprint' || c.tag === 'blueprint').reverse(),
    ...candidates.filter((c) => c.tag === 'json').reverse(),
    ...candidates.filter((c) => c.tag === 'fence').reverse(),
  ];

  // Also allow raw JSON pasted directly without fences
  const rawTrimmed = clean.trim();
  if (rawTrimmed.startsWith('{')) {
    ordered.push({ tag: 'raw', body: rawTrimmed });
  }

  // Fallback: balanced top-level { ... } objects (handles Ink/Glamour TUIs that strip ``` fences!)
  const balanced = extractBalancedJsonObjects(clean).reverse();
  for (const b of balanced) {
    ordered.push({ tag: 'unfenced', body: b });
  }

  let firstParseError = null;
  for (const cand of ordered) {
    const attempt = tryParseLooseJson(cand.body);
    if (!attempt.ok) {
      if (!firstParseError && cand.body.includes('schemaVersion')) {
        firstParseError = attempt.error;
      }
      continue;
    }
    const parsed = attempt.value;
    if (isPlainObject(parsed) && parsed.schemaVersion === 1 && Array.isArray(parsed.agents)) {
      return { ok: true, value: parsed, sourceTag: cand.tag };
    }
    if (isPlainObject(parsed) && isPlainObject(parsed.blueprint) && parsed.blueprint.schemaVersion === 1) {
      return { ok: true, value: parsed.blueprint, sourceTag: cand.tag };
    }
  }

  if (firstParseError) {
    return {
      ok: false,
      error: `Found blueprint JSON candidate but syntax failed: ${firstParseError}`,
    };
  }
  return {
    ok: false,
    error: 'No valid natero-blueprint JSON (schemaVersion: 1) found yet. Ask the CLI to call `blueprint_propose` or paste the JSON manually.',
  };
}

/**
 * A proposal changes only what it names: anything it leaves out, or sets to null, keeps
 * the value the agent already has.
 */
function keepUnnamedSettings(proposed, existing) {
  if (!existing) return proposed;
  const current = {
    role: existing.role,
    provider: existing.provider,
    model: existing.model,
    reasoning_effort: existing.reasoning_effort,
    coordinator: existing.coordinator,
    memory_mode: existing.memory_mode,
    capabilities: existing.capacities?.capabilities,
  };
  const out = { ...proposed, name: existing.name };
  for (const [key, value] of Object.entries(current)) {
    if (out[key] === undefined || out[key] === null) out[key] = value;
  }
  const named = isPlainObject(proposed.scope) ? proposed.scope : {};
  const scope = { ...(existing.scope || UNLIMITED_SCOPE), ...named };
  // Opening up access must not be blocked by the flag that came with the old read-only setting.
  if (named.access === 'read-write' && named.noCodeEdit === undefined) scope.noCodeEdit = false;
  out.scope = scope;
  return out;
}

/** Architects often leave the wing out. The role says where the agent belongs. */
function wingFor(agent) {
  if (agent?.coordinator) return 'executive';
  const text = `${agent?.role || ''} ${agent?.name || ''}`.toLowerCase();
  if (/\b(ceo|cto|cfo|coo|chief|founder|product|strategy)\b/.test(text)) return 'executive';
  if (/\b(security|appsec|pentest\w*)\b/.test(text)) return 'security';
  if (/\b(qa|test\w*|quality|verif\w*|review\w*)\b/.test(text)) return 'qa';
  if (/\b(growth|marketing|sales|seo|gtm|content|brand)\b/.test(text)) return 'growth';
  if (/\b(ops|devops|sre|infra\w*|release|platform)\b/.test(text)) return 'ops';
  return 'development';
}

const UNLIMITED_SCOPE = Object.freeze({
  access: 'read-write',
  allowedPaths: [],
  deniedPaths: [],
  rules: [],
  noCodeEdit: false,
});

/** The schema example shown to the CLI can be read back from its own transcript. */
function isSchemaExample(blueprint) {
  return Array.isArray(blueprint?.agents) && blueprint.agents.some((a) => a?.system_prompt === EXAMPLE_PROMPT);
}

const EXAMPLE_PROMPT = 'Focused persona & responsibilities...';

/**
 * Fail-closed validator for ArchitectBlueprint v1.
 */
function validateBlueprint(blueprint, { existingAgents = [] } = {}) {
  const existingByName = new Map(
    (existingAgents || []).filter((a) => a && typeof a.name === 'string').map((a) => [a.name.trim().toLowerCase(), a])
  );
  const errors = [];
  if (!isPlainObject(blueprint)) {
    return { ok: false, errors: ['Blueprint must be a JSON object.'] };
  }
  if (blueprint.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion "${String(blueprint.schemaVersion)}" (expected 1).`);
  }
  if (!Array.isArray(blueprint.agents) || blueprint.agents.length === 0) {
    errors.push('Blueprint must define at least 1 agent.');
    return { ok: false, errors };
  }
  if (blueprint.agents.length > MAX_AGENTS) {
    errors.push(`Too many agents (${blueprint.agents.length} > max ${MAX_AGENTS}).`);
  }

  const seenNames = new Set();
  const normalizedAgents = [];

  for (let i = 0; i < blueprint.agents.length; i += 1) {
    const label = `agents[${i}]`;
    if (!isPlainObject(blueprint.agents[i])) {
      errors.push(`${label} must be an object.`);
      continue;
    }
    const a = keepUnnamedSettings(
      blueprint.agents[i],
      existingByName.get(String(blueprint.agents[i].name || '').trim().toLowerCase())
    );

    const name = typeof a.name === 'string' ? a.name.trim() : '';
    if (!name || name.length > 32 || CONTROL_CHAR_RE.test(name)) {
      errors.push(`${label}.name must be 1-32 chars with no control characters.`);
    } else if (seenNames.has(name.toLowerCase())) {
      errors.push(`${label}.name "${name}" is duplicated in blueprint.`);
    } else {
      seenNames.add(name.toLowerCase());
    }

    const action = a.action === 'update' ? 'update' : a.action === 'create' ? 'create' : null;
    if (!action) {
      errors.push(`${label}.action must be "create" or "update".`);
    }

    const role = typeof a.role === 'string' && a.role.trim()
      ? a.role.trim().slice(0, 64)
      : 'custom';
    if (CONTROL_CHAR_RE.test(role)) {
      errors.push(`${label}.role contains invalid control characters.`);
    }

    const provider = normalizeProvider(a.provider);
    if (!isValidProvider(provider)) {
      errors.push(`${label}.provider "${String(a.provider)}" is not a supported CLI provider.`);
    }

    const memoryMode = a.memory_mode ? String(a.memory_mode).trim() : 'read-write';
    if (!ALLOWED_MEMORY_MODES.has(memoryMode)) {
      errors.push(`${label}.memory_mode "${memoryMode}" is invalid.`);
    }

    const systemPrompt = typeof a.system_prompt === 'string' ? a.system_prompt : '';
    if (systemPrompt.length > MAX_PROMPT_LEN) {
      errors.push(`${label}.system_prompt exceeds ${MAX_PROMPT_LEN} chars.`);
    }

    const capabilities = Array.isArray(a.capabilities)
      ? a.capabilities.map((c) => String(c || '').trim()).filter((c) => c && c.length <= 64).slice(0, 32)
      : ['fs_read', 'mcp'];

    // Validate scope strictly (fail-closed against path traversal)
    const rawScope = isPlainObject(a.scope) ? a.scope : {};
    const wing = typeof rawScope.wing === 'string' && ALLOWED_WINGS_SET.has(rawScope.wing.trim())
      ? rawScope.wing.trim()
      : wingFor(a);
    const access = typeof rawScope.access === 'string' && ALLOWED_ACCESS_SET.has(rawScope.access.trim())
      ? rawScope.access.trim()
      : 'read-only';

    const allowedPaths = [];
    if (Array.isArray(rawScope.allowedPaths)) {
      if (rawScope.allowedPaths.length > MAX_PATHS) {
        errors.push(`${label}.scope.allowedPaths exceeds max ${MAX_PATHS} entries.`);
      }
      for (const p of rawScope.allowedPaths.slice(0, MAX_PATHS)) {
        if (!isSafeRelativeGlob(p)) {
          errors.push(`${label}.scope.allowedPaths contains unsafe path "${String(p)}".`);
        } else {
          allowedPaths.push(String(p).trim());
        }
      }
    }

    const deniedPaths = [];
    if (Array.isArray(rawScope.deniedPaths)) {
      if (rawScope.deniedPaths.length > MAX_PATHS) {
        errors.push(`${label}.scope.deniedPaths exceeds max ${MAX_PATHS} entries.`);
      }
      for (const p of rawScope.deniedPaths.slice(0, MAX_PATHS)) {
        if (!isSafeRelativeGlob(p)) {
          errors.push(`${label}.scope.deniedPaths contains unsafe path "${String(p)}".`);
        } else {
          deniedPaths.push(String(p).trim());
        }
      }
    }

    const rules = Array.isArray(rawScope.rules)
      ? rawScope.rules
        .map((r) => String(r || '').trim())
        .filter((r) => r && !CONTROL_CHAR_RE.test(r))
        .slice(0, MAX_RULES)
        .map((r) => r.slice(0, 300))
      : [];

    normalizedAgents.push({
      action: action || 'create',
      name,
      role,
      provider,
      model: a.model && typeof a.model === 'string' && a.model.trim() ? a.model.trim().slice(0, 120) : null,
      reasoning_effort: a.reasoning_effort && typeof a.reasoning_effort === 'string' && a.reasoning_effort.trim()
        ? a.reasoning_effort.trim().slice(0, 32)
        : null,
      coordinator: Boolean(a.coordinator),
      memory_mode: memoryMode,
      system_prompt: systemPrompt,
      capabilities,
      scope: {
        wing,
        access,
        allowedPaths,
        deniedPaths,
        rules,
        noCodeEdit: rawScope.noCodeEdit === true || access === 'read-only',
      },
      launch_immediately: Boolean(a.launch_immediately),
    });
  }

  // Known agent names (proposed + existing) for relation validation
  const knownNames = new Set(seenNames);
  for (const ea of existingAgents || []) {
    if (ea && typeof ea.name === 'string') knownNames.add(ea.name.trim().toLowerCase());
  }

  const normalizedRelations = [];
  if (Array.isArray(blueprint.relations)) {
    if (blueprint.relations.length > MAX_RELATIONS) {
      errors.push(`Too many relations (${blueprint.relations.length} > max ${MAX_RELATIONS}).`);
    }
    for (let i = 0; i < Math.min(blueprint.relations.length, MAX_RELATIONS); i += 1) {
      const rel = blueprint.relations[i];
      if (!isPlainObject(rel)) {
        errors.push(`relations[${i}] must be an object.`);
        continue;
      }
      const from = typeof rel.from === 'string' ? rel.from.trim() : '';
      const to = typeof rel.to === 'string' ? rel.to.trim() : '';
      const kind = typeof rel.kind === 'string' && ALLOWED_RELATION_KINDS.has(rel.kind.trim())
        ? rel.kind.trim()
        : 'delegate';
      if (!from || !knownNames.has(from.toLowerCase())) {
        errors.push(`relations[${i}].from "${from}" does not match any proposed or existing agent.`);
      }
      if (!to || !knownNames.has(to.toLowerCase())) {
        errors.push(`relations[${i}].to "${to}" does not match any proposed or existing agent.`);
      }
      normalizedRelations.push({
        from,
        to,
        kind,
        label: typeof rel.label === 'string' ? rel.label.trim().slice(0, 64) : undefined,
      });
    }
  }

  const sharedMemory = [];
  if (Array.isArray(blueprint.shared_memory)) {
    if (blueprint.shared_memory.length > MAX_MEMORY) {
      errors.push(`Too many shared_memory entries (${blueprint.shared_memory.length} > max ${MAX_MEMORY}).`);
    }
    for (const m of blueprint.shared_memory.slice(0, MAX_MEMORY)) {
      if (!isPlainObject(m)) continue;
      const key = typeof m.key === 'string' ? m.key.trim().slice(0, 120) : '';
      const content = typeof m.content === 'string' ? m.content.trim().slice(0, MAX_TEXT_LEN) : '';
      if (!key || !content) continue;
      sharedMemory.push({
        key,
        content,
        tags: Array.isArray(m.tags) ? m.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12) : [],
      });
    }
  }

  const tasks = [];
  if (Array.isArray(blueprint.tasks)) {
    if (blueprint.tasks.length > MAX_TASKS) {
      errors.push(`Too many tasks (${blueprint.tasks.length} > max ${MAX_TASKS}).`);
    }
    for (const t of blueprint.tasks.slice(0, MAX_TASKS)) {
      if (!isPlainObject(t)) continue;
      const title = typeof t.title === 'string' ? t.title.trim().slice(0, 160) : '';
      if (!title) continue;
      tasks.push({
        title,
        description: typeof t.description === 'string' ? t.description.trim().slice(0, MAX_TEXT_LEN) : '',
        assign_to: typeof t.assign_to === 'string' && t.assign_to.trim() ? t.assign_to.trim().slice(0, 64) : undefined,
        depends_on: Array.isArray(t.depends_on) ? t.depends_on.map((d) => String(d).trim().slice(0, 160)).filter(Boolean).slice(0, MAX_TASKS) : [],
      });
    }
    // Only an earlier task can be waited for, which also rules out circles.
    const earlier = new Set();
    for (const t of tasks) {
      const unknown = t.depends_on.filter((d) => !earlier.has(d.toLowerCase()));
      if (unknown.length) errors.push(`Task "${t.title}" depends on "${unknown[0]}", which is not the title of a task listed before it.`);
      earlier.add(t.title.toLowerCase());
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const rawExec = isPlainObject(blueprint.executive_summary) ? blueprint.executive_summary : {};
  const wings = Array.from(new Set(normalizedAgents.map((a) => a.scope.wing)));
  const harnesses = Array.from(new Set(normalizedAgents.map((a) => a.provider)));
  const normalizedBlueprint = {
    schemaVersion: 1,
    summary: typeof blueprint.summary === 'string' && blueprint.summary.trim()
      ? blueprint.summary.trim().slice(0, 400)
      : `Setup ${normalizedAgents.length} scoped agent(s) across ${wings.join(', ')}`,
    executive_summary: {
      goal: typeof rawExec.goal === 'string' && rawExec.goal.trim()
        ? rawExec.goal.trim().slice(0, 600)
        : (typeof blueprint.summary === 'string' ? blueprint.summary.trim().slice(0, 600) : 'Configure multi-agent team'),
      total_agents: normalizedAgents.length,
      wings,
      harnesses,
      diversity_check: harnesses.length >= 2 ? 'diverse' : 'single-provider-warning',
      risks_and_guardrails: Array.isArray(rawExec.risks_and_guardrails)
        ? rawExec.risks_and_guardrails.map((r) => String(r).trim()).filter(Boolean).slice(0, 12)
        : [],
      estimated_flow: typeof rawExec.estimated_flow === 'string' && rawExec.estimated_flow.trim()
        ? rawExec.estimated_flow.trim().slice(0, 400)
        : normalizedAgents.map((a) => a.name).join(' -> '),
    },
    architecture_mermaid: typeof blueprint.architecture_mermaid === 'string'
      ? blueprint.architecture_mermaid.trim().slice(0, 16_000)
      : undefined,
    relations: normalizedRelations,
    agents: normalizedAgents,
    shared_memory: sharedMemory,
    tasks,
  };

  return { ok: true, value: normalizedBlueprint, errors: [] };
}

/**
 * Deterministic Mermaid flowchart generator (always sanitized through m4.sanitizeMermaidDiagram).
 */
function generateArchitectureMermaid(blueprint) {
  const agents = Array.isArray(blueprint?.agents) ? blueprint.agents : [];
  const relations = Array.isArray(blueprint?.relations) ? blueprint.relations : [];
  const lines = ['flowchart LR'];

  const byWing = new Map();
  const nodeIdByName = new Map();
  agents.forEach((a, idx) => {
    const id = sanitizeMermaidNodeId(a.name, idx);
    nodeIdByName.set(String(a.name || '').toLowerCase(), id);
    const wing = (a.scope && a.scope.wing) || 'development';
    if (!byWing.has(wing)) byWing.set(wing, []);
    byWing.get(wing).push({ a, id });
  });

  for (const [wing, items] of byWing.entries()) {
    const safeWing = sanitizeMermaidLabel(wing, 24).toUpperCase();
    lines.push(`  subgraph wing_${sanitizeMermaidNodeId(wing, 0)}["${safeWing} WING"]`);
    for (const { a, id } of items) {
      const name = sanitizeMermaidLabel(a.name, 28);
      const role = sanitizeMermaidLabel(a.role, 24);
      const harness = sanitizeMermaidLabel(a.provider, 20);
      const model = a.model ? sanitizeMermaidLabel(a.model, 28) : 'default';
      const access = a.scope?.access === 'read-only' ? 'RO' : 'RW';
      lines.push(`    ${id}["${name} - ${role} / ${harness} / ${model} / ${access}"]`);
    }
    lines.push('  end');
  }

  for (const rel of relations) {
    const fromId = nodeIdByName.get(String(rel.from || '').toLowerCase());
    const toId = nodeIdByName.get(String(rel.to || '').toLowerCase());
    if (!fromId || !toId) continue;
    const lbl = rel.label ? sanitizeMermaidLabel(rel.label, 28) : rel.kind;
    if (rel.kind === 'review') {
      lines.push(`  ${fromId} -. "${lbl}" .-> ${toId}`);
    } else if (rel.kind === 'escalate') {
      lines.push(`  ${fromId} ==> "${lbl}" ==> ${toId}`);
    } else {
      lines.push(`  ${fromId} -- "${lbl}" --> ${toId}`);
    }
  }

  const raw = lines.join('\n');
  const sanitized = sanitizeMermaidDiagram(raw);
  return sanitized.ok ? sanitized.value.source : 'flowchart LR\n  N["Natero Setup Proposal"]';
}

/**
 * Compute real, verified Executive Summary metrics from a validated blueprint.
 */
function buildExecutiveSummary(blueprint, existingAgents = []) {
  const existingSet = new Set(
    (existingAgents || []).map((a) => String(a?.name || '').trim().toLowerCase())
  );
  const agents = Array.isArray(blueprint?.agents) ? blueprint.agents : [];
  let createCount = 0;
  let updateCount = 0;
  let readOnlyCount = 0;
  let readWriteCount = 0;
  const wingsSet = new Set();
  const harnessesSet = new Set();
  const modelsSet = new Set();
  const risks = [...(blueprint?.executive_summary?.risks_and_guardrails || [])];

  for (const a of agents) {
    if (a.action === 'update' || existingSet.has(a.name.toLowerCase())) {
      updateCount += 1;
    } else {
      createCount += 1;
    }
    wingsSet.add(a.scope?.wing || 'development');
    harnessesSet.add(a.provider);
    if (a.model) modelsSet.add(a.model);
    if (a.scope?.access === 'read-only') {
      readOnlyCount += 1;
    } else {
      readWriteCount += 1;
    }
    if (a.scope?.access === 'read-write' && (a.scope?.allowedPaths || []).some((p) => p === '**' || p === '*')) {
      risks.push(`${a.name} has broad write glob (**/*) — consider narrowing allowedPaths.`);
    }
  }

  const diversityCheck = harnessesSet.size >= 2 ? 'diverse' : 'single-provider-warning';
  if (diversityCheck === 'single-provider-warning' && agents.length >= 2) {
    risks.push('Single-provider squad detected: assign a different CLI to QA/Review for anti-yes-man diversity.');
  }

  // Verify cross-model review edges
  const providerByName = new Map(agents.map((a) => [a.name.toLowerCase(), a.provider]));
  for (const rel of blueprint?.relations || []) {
    if (rel.kind === 'review') {
      const fromP = providerByName.get(String(rel.from).toLowerCase());
      const toP = providerByName.get(String(rel.to).toLowerCase());
      if (fromP && toP && fromP === toP) {
        risks.push(`Review edge ${rel.from} -> ${rel.to} uses same provider (${fromP}).`);
      }
    }
  }

  return {
    goal: blueprint?.executive_summary?.goal || blueprint?.summary || 'Configure Natero squad',
    totalAgents: agents.length,
    createCount,
    updateCount,
    wings: Array.from(wingsSet),
    harnesses: Array.from(harnessesSet),
    models: Array.from(modelsSet),
    readOnlyCount,
    readWriteCount,
    diversityCheck,
    risksAndGuardrails: Array.from(new Set(risks)).slice(0, 12),
    estimatedFlow: blueprint?.executive_summary?.estimated_flow || agents.map((a) => a.name).join(' -> '),
  };
}

/**
 * Resolve & sanitize the proposal Mermaid diagram (prefers blueprint's diagram if safe, else deterministic fallback).
 */
function resolveSafeMermaid(blueprint) {
  if (blueprint?.architecture_mermaid) {
    const check = sanitizeMermaidDiagram(blueprint.architecture_mermaid);
    if (check.ok) {
      return { mermaidSafe: check.value.source, sourceType: 'blueprint' };
    }
  }
  return { mermaidSafe: generateArchitectureMermaid(blueprint), sourceType: 'generated' };
}

/**
 * Apply an APPROVED blueprint to a room cleanly & idempotently.
 * REFUSES to execute unless `options.approved === true`.
 * Preserves `last_session_id` on updated agents.
 */
function applyBlueprintToRoom(room, blueprint, options = {}) {
  if (!options || options.approved !== true) {
    return {
      ok: false,
      error: 'Approval gate blocked write: user must explicitly approve the Executive Summary & Architecture Diagram first (approved: true).',
    };
  }
  if (!isPlainObject(room)) {
    return { ok: false, error: 'Invalid room object.' };
  }

  const validation = validateBlueprint(blueprint, { existingAgents: room.agents || [] });
  if (!validation.ok) {
    return { ok: false, error: `Invalid blueprint: ${validation.errors.join(' ')}` };
  }
  const bp = validation.value;
  const now = nowIso();
  const nextAgents = Array.isArray(room.agents) ? room.agents.map((a) => ({ ...a })) : [];
  const created = [];
  const updated = [];
  const launchAgentIds = [];
  const launchAgentNames = [];

  for (const spec of bp.agents) {
    const idx = nextAgents.findIndex(
      (a) => String(a.name || '').trim().toLowerCase() === spec.name.toLowerCase()
    );
    if (idx >= 0) {
      const existing = nextAgents[idx];
      const merged = {
        ...existing,
        role: spec.role,
        provider: spec.provider,
        model: spec.model !== undefined ? spec.model : existing.model,
        reasoning_effort: spec.reasoning_effort !== undefined ? spec.reasoning_effort : existing.reasoning_effort,
        coordinator: spec.coordinator,
        memory_mode: spec.memory_mode,
        custom_system_prompt: spec.system_prompt || existing.custom_system_prompt,
        capacities: {
          ...(existing.capacities || {
            skills: [],
            toolkits: [],
            connections: [],
            max_concurrent_tasks: null,
            max_memory_notes: null,
            max_context_tokens: null,
            terminal_scrollback_lines: null,
            auto_pause_minutes: null,
            unlimited: false,
          }),
          capabilities: spec.capabilities,
        },
        scope: !existing.scope && JSON.stringify({ ...spec.scope, wing: undefined }) === JSON.stringify(UNLIMITED_SCOPE) ? existing.scope : spec.scope,
        // Preserve existing chat session ID so context is never wiped on updates!
        last_session_id: existing.last_session_id ?? null,
        updated_at: now,
      };
      nextAgents[idx] = merged;
      updated.push(merged.name);
      if (spec.launch_immediately) {
        launchAgentIds.push(merged.id);
        launchAgentNames.push(merged.name);
      }
    } else {
      const newAgent = {
        id: makeId(),
        name: spec.name,
        role: spec.role,
        group: spec.scope.wing,
        custom_color: spec.coordinator ? '#4f46e5' : '#38bdf8',
        custom_system_prompt: spec.system_prompt,
        minimal_system_prompt: false,
        memory_mode: spec.memory_mode,
        always_memorize: spec.coordinator,
        memory_notes: [],
        capacities: {
          capabilities: spec.capabilities,
          skills: [],
          toolkits: [],
          connections: [],
          max_concurrent_tasks: null,
          max_memory_notes: null,
          max_context_tokens: null,
          terminal_scrollback_lines: null,
          auto_pause_minutes: null,
          unlimited: false,
        },
        provider: spec.provider,
        cli_command: null,
        model: spec.model || null,
        reasoning_effort: spec.reasoning_effort || null,
        cli_options: [],
        env_vars: {},
        coordinator: spec.coordinator,
        is_throwaway: false,
        scope: spec.scope,
        last_session_id: null,
        auto_resume: true,
        created_at: now,
        updated_at: now,
      };
      nextAgents.push(newAgent);
      created.push(newAgent.name);
      if (spec.launch_immediately) {
        launchAgentIds.push(newAgent.id);
        launchAgentNames.push(newAgent.name);
      }
    }
  }

  // "Approve & launch" always starts someone: the lead when the proposal names nobody.
  if (launchAgentIds.length === 0) {
    const names = new Set([...created, ...updated]);
    const team = nextAgents.filter((a) => names.has(a.name));
    const lead = team.find((a) => a.coordinator) || team[0];
    launchAgentIds.push(lead.id);
    launchAgentNames.push(lead.name);
  }

  // Idempotent shared memory upsert by key
  const nextMemory = Array.isArray(room.shared_memory) ? room.shared_memory.map((m) => ({ ...m })) : [];
  let memoryAdded = 0;
  for (const m of bp.shared_memory) {
    const existingIdx = nextMemory.findIndex((x) => x.key === m.key);
    if (existingIdx >= 0) {
      nextMemory[existingIdx] = {
        ...nextMemory[existingIdx],
        content: m.content,
        tags: m.tags || nextMemory[existingIdx].tags || [],
        updated_at: now,
      };
    } else {
      nextMemory.push({
        id: makeId(),
        key: m.key,
        content: m.content,
        tags: m.tags || [],
        author_agent: 'Setup Architect',
        created_at: now,
        updated_at: now,
      });
      memoryAdded += 1;
    }
  }

  // Idempotent starter tasks by exact title
  const nextTasks = Array.isArray(room.tasks) ? room.tasks.map((t) => ({ ...t })) : [];
  let tasksAdded = 0;
  for (const t of bp.tasks) {
    if (nextTasks.some((x) => x.title.toLowerCase() === t.title.toLowerCase())) continue;
    const assigned = t.assign_to
      ? nextAgents.find((a) => a.name.toLowerCase() === t.assign_to.toLowerCase())
      : null;
    nextTasks.push({
      id: makeId(),
      ticket_id: nextTicketId({ ...room, tasks: nextTasks }).ticketId,
      title: t.title,
      description: t.description || '',
      status: 'todo',
      assigned_agent_id: assigned ? assigned.id : null,
      depends_on: (t.depends_on || [])
        .map((d) => nextTasks.find((x) => x.title.toLowerCase() === d.toLowerCase())?.id)
        .filter(Boolean),
      created_at: now,
      updated_at: now,
    });
    tasksAdded += 1;
  }

  const nextRoom = {
    ...room,
    agents: nextAgents,
    shared_memory: nextMemory,
    tasks: nextTasks,
    updated_at: now,
  };

  return {
    ok: true,
    room: nextRoom,
    diffSummary: {
      created,
      updated,
      memoryAdded,
      tasksAdded,
    },
    launchAgentIds,
    launchAgentNames,
  };
}

/**
 * Compile the complete effective boot prompt for any Natero agent,
 * automatically injecting Scope & Guardrails + capacities + memory + native MCP tools.
 */
function compileScopedAgentPrompt(room, agent, { ticket = null, brief = false } = {}) {
  if (!agent || !isPlainObject(agent)) return '';
  if (agent.minimal_system_prompt) {
    return agent.custom_system_prompt || '';
  }

  const safeRoom = isPlainObject(room) ? room : {};
  const parts = [];
  parts.push(
    `# Natero Agent Session\nAgent: ${agent.name}\nRole: ${agent.role}${
      agent.coordinator ? ' (Coordinator / Team Lead)' : ''
    }\nProject: ${safeRoom.name || 'Workspace'} (${safeRoom.workspace_path || '.'})`
  );

  if (agent.custom_system_prompt && agent.custom_system_prompt.trim()) {
    parts.push(`## Persona & System Instructions\n${agent.custom_system_prompt.trim()}`);
  }

  const scopeBlock = formatScopeBlock(agent.scope);
  if (scopeBlock) {
    parts.push(scopeBlock);
  }

  const caps = agent.capacities || {};
  parts.push(
    `## Capacities (Unlimited Mode)\n- Capabilities: ${(caps.capabilities || []).join(', ') || 'all'}\n- Skills: ${
      (caps.skills || []).join(', ') || 'none'
    }\n- Toolkits: ${(caps.toolkits || []).join(', ') || 'none'}\n- Limits: ${
      caps.unlimited !== false ? 'UNLIMITED (no agent cap, no prompt cap, no memory cap)' : 'custom'
    }`
  );

  if (agent.memory_mode === 'read' || agent.memory_mode === 'read-write') {
    if (Array.isArray(agent.memory_notes) && agent.memory_notes.length > 0) {
      parts.push(`## Agent Memory\n${sharedContext.formatMemory(agent.memory_notes)}`);
    }
    const shared = sharedContext.visibleSharedMemory(safeRoom, agent);
    if (shared.length > 0) {
      parts.push(`## Shared Project Memory\n${sharedContext.formatMemory(shared)}`);
    }
  }

  const tools = new Set(resolveAllowedToolsForAgent(agent));
  const teamwork = [
    ['context_get', 'Call `context_get` (with `ticket` when you have one) before you start and whenever you return to work. It shows the goal, what the ticket builds on, notes and news from other divisions.'],
    ['tasks_update', 'Record progress, questions, decisions and results with `tasks_update`. Agents whose tickets wait for yours read them.'],
    ['tasks_update', 'When you finish, leave a note of kind "result" that says what the next agent can use and where it is.'],
    ['tasks_update', 'If only the user can decide, set `decision_prompt` with `tasks_update` and continue with work that does not depend on it.'],
    ['memory_list', 'Project knowledge is a linked graph. Look it up with `knowledge_read(name)`, which also lists the links, or `knowledge_search(query)`. Do not search project files to guess what the team already decided.'],
    ['memory_save', 'Link a memory to what it is about with [[ticket]], [[milestone]] or [[note]] names, so others find it.'],
    ['memory_save', '`memory_save` proposes a long-term memory. The user approves it before anyone sees it.'],
  ].filter(([tool]) => tools.has(tool));
  if (teamwork.length > 0) {
    parts.push(['## Working with the other agents', ...teamwork.map(([, line]) => `- ${line}`)].join('\n'));
  }

  if (agent.provider === 'commandcode') {
    parts.push(
      '## Commands\nPlain read commands, tests and local commits run without a question. Redirects such as `2>&1` or `2>/dev/null`, and scripts that chain many commands, stop your work until the user answers. Use your file tools to read and search, and run one simple command at a time.'
    );
  }

  const canOrchestrate =
    agent.coordinator || (caps.capabilities || []).some((c) => c === 'spawn_agents' || c === 'coordinator');
  if (canOrchestrate) {
    const roster = (safeRoom.agents || [])
      .map((a) => `  - ${a.name} (role: ${a.role}, cli: ${a.provider}${a.scope ? `, wing: ${a.scope.wing}, access: ${a.scope.access}` : ''}${a.id === agent.id ? ', YOU' : ''})`)
      .join('\n');
    parts.push(
      `## Native Multi-Agent Orchestration (Natero MCP Server)\nYou are connected to the native **\`natero\` MCP server** with direct tools — use these FIRST (NEVER search local \`~/.gemini/config/skills\`):\n- \`agents_list\` — inspect all sibling agents, roles, providers, and live statuses\n- \`agents_delegate(agent, prompt, subject?)\` — wake/launch any sibling agent and immediately execute your composed prompt (works for both idle and running agents)\n- \`agents_send(agent, message)\` — send a follow-up prompt to an agent\n- \`agents_output(agent, lines?)\` — read recent terminal output from a sibling agent\n- \`agents_create(name, role, provider, custom_system_prompt, capabilities, scope?)\` — create unlimited custom agents\n- \`agents_update(agent, ...)\` / \`agents_stop(agent)\` — update or stop sibling agents\n- \`blueprint_preview(blueprint)\` — validate a proposed \`natero-blueprint\` JSON before asking for approval\n- \`memory_list(agent?)\` / \`memory_save(key, content, agent?, tags?)\` — read memory, or propose one for the user to approve\n- \`knowledge_read(name)\` / \`knowledge_search(query)\` — follow the linked project knowledge graph instead of guessing\n- \`tasks_list\` / \`tasks_add(title, description, assign?, milestone?, depends_on?)\` / \`tasks_move(id, status)\` — manage Kanban backlog\n- \`mail_send(to, subject, body)\` / \`mail_list\` — send/read Agent Mail\n\nShell fallback (already in PATH): \`natero-ctl agents list|create|delegate|launch|send|output|stop\`, \`memory\`, \`tasks\`, \`mail\`.\n\nCurrent Project Roster (${(safeRoom.agents || []).length} agents):\n${roster}`
    );
  }

  if (brief) parts.push(sharedContext.buildAgentBrief(safeRoom, agent, { ticket }));
  return parts.join('\n\n');
}

module.exports = {
  ALLOWED_WINGS,
  buildNateroSystemContext,
  extractBlueprintFromText,
  isSchemaExample,
  validateBlueprint,
  generateArchitectureMermaid,
  resolveSafeMermaid,
  buildExecutiveSummary,
  applyBlueprintToRoom,
  compileScopedAgentPrompt,
  formatScopeBlock,
};
