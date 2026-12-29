'use strict';

/**
 * Natero v1.0.7 — Single-Source Role Manifest (.natero/agents.json) & Per-Agent Scoped MCP
 * Maps ANY number of user-defined agents (1..N unlimited) 1:1 to:
 *  - <workspace>/.natero/agents.json
 *  - <workspace>/.agents/agents/<agent-id>.md
 *  - <workspace>/.agents/skills/<agent-id>/SKILL.md
 *  - <workspace>/.agents/skills/<agent-id>/workflow.md
 * Ensures uniform discovery across Natero-Agents AND Antigravity CLI 2.0, plus strict
 * per-agent MCP server & Natero tool allowlists.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject } = require('../core/validation.cjs');
const { getCliSpec } = require('../cli/catalog.cjs');

const AGENT_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,48}$/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const GENERATED_SKILL_MARK = 'description: Canonical Natero + Antigravity 2.0 role profile';
const WINDOWS_ABS_RE = /^[a-zA-Z]:[\\/]/;

// Reading, plus outside connections: the gateway asks the user before anything is changed there.
const EVERYONE = Object.freeze(['tasks_check', 'tasks_return', 'page_render', 'connections_find', 'connections_call', 'tools_list', 'preview_list', 'milestones_list', 'reports_list', 'metrics_query', 'failover_status']);

const ALL_NATERO_TOOLS = Object.freeze([
  ...EVERYONE,
  'metrics_record',
  'milestones_create',
  'milestones_transition',
  'tools_authorize',
  'natero_doctor',
  'natero_setup_guide',
  'natero_fix_tool',
  'agents_list',
  'agents_create',
  'agents_update',
  'agents_delegate',
  'agents_send',
  'agents_output',
  'agents_stop',
  'context_get',
  'memory_list',
  'knowledge_read',
  'knowledge_search',
  'memory_save',
  'tasks_list',
  'tasks_add',
  'tasks_move',
  'tasks_update',
  'tasks_handoff',
  'worktree_status',
  'mail_send',
  'mail_list',
  'blueprint_preview',
  'blueprint_propose',
  'milestone_decompose',
  'report_publish',
  'qa_run',
  'ci_status',
  'ci_logs',
  'security_scan',
  'integration_status',
]);
const ALL_NATERO_TOOLS_SET = new Set(ALL_NATERO_TOOLS);

const TOOL_PRESETS = Object.freeze({
  'read-only-reviewer': [
    ...EVERYONE,
    'metrics_record',
    'agents_list',
    'context_get',
    'memory_list',
    'knowledge_read',
    'knowledge_search',
    'tasks_list',
    'tasks_update',
    'tasks_handoff',
    'worktree_status',
    'mail_send',
    'mail_list',
    'blueprint_preview',
    'ci_status',
    'ci_logs',
    'security_scan',
    'integration_status',
  ],
  'scoped-ic': [
    ...EVERYONE,
    'metrics_record',
    'tools_authorize',
    'agents_list',
    'context_get',
    'memory_list',
    'knowledge_read',
    'knowledge_search',
    'memory_save',
    'tasks_list',
    'tasks_move',
    'tasks_update',
    'tasks_handoff',
    'worktree_status',
    'mail_send',
    'mail_list',
    'qa_run',
    'ci_status',
    'integration_status',
  ],
  coordinator: [...ALL_NATERO_TOOLS],
  // Reads the project and submits a proposal. The user's approval does the writing.
  'setup-architect': ['agents_list', 'memory_list', 'knowledge_read', 'knowledge_search', 'tasks_list', 'mail_list', 'blueprint_preview', 'blueprint_propose'],
});

function toAgentSlug(raw, fallback = 'agent') {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[^a-z0-9]+|-+$/g, '')
    .slice(0, 48);
  return AGENT_SLUG_RE.test(s) ? s : fallback;
}

function isSafeRelGlob(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s || s.length > 260 || CONTROL_CHAR_RE.test(s)) return false;
  if (s.startsWith('/') || s.startsWith('\\') || s.startsWith('~') || WINDOWS_ABS_RE.test(s)) return false;
  return !s.split(/[\\/]+/).some((seg) => seg === '..');
}

function resolveAllowedToolsForAgent(agent) {
  if (!isPlainObject(agent)) return [...TOOL_PRESETS['read-only-reviewer']];
  if (Array.isArray(agent.allowed_natero_tools) && agent.allowed_natero_tools.length > 0) {
    return Array.from(
      new Set(agent.allowed_natero_tools.map((t) => String(t).trim()).filter((t) => ALL_NATERO_TOOLS_SET.has(t)))
    );
  }
  if (Array.isArray(agent.allowedNateroTools) && agent.allowedNateroTools.length > 0) {
    return Array.from(
      new Set(agent.allowedNateroTools.map((t) => String(t).trim()).filter((t) => ALL_NATERO_TOOLS_SET.has(t)))
    );
  }
  if (agent.coordinator) return [...TOOL_PRESETS.coordinator];
  if (agent.scope && (agent.scope.access === 'read-only' || agent.scope.noCodeEdit)) {
    return [...TOOL_PRESETS['read-only-reviewer']];
  }
  return [...TOOL_PRESETS['scoped-ic']];
}

function filterMcpServersForAgent(allServers, allowedMcpServers) {
  if (!isPlainObject(allServers)) return {};
  if (!Array.isArray(allowedMcpServers)) return { ...allServers };
  const allowSet = new Set(allowedMcpServers.map((s) => String(s || '').trim()).filter(Boolean));
  const out = {};
  for (const [key, cfg] of Object.entries(allServers)) {
    if (allowSet.has(key)) out[key] = cfg;
  }
  return out;
}

function validateManifest(manifest) {
  if (!isPlainObject(manifest)) {
    return err('VALIDATION_ERROR', 'Manifest must be a JSON object.');
  }
  if (manifest.schemaVersion !== 1) {
    return err('UNSUPPORTED_SCHEMA', `Unsupported manifest schemaVersion "${String(manifest.schemaVersion)}" (expected 1).`);
  }
  if (!Array.isArray(manifest.agents) || manifest.agents.length === 0) {
    return err('VALIDATION_ERROR', 'Manifest must define at least 1 agent.');
  }

  const seenIds = new Set();
  const normalized = [];

  for (let i = 0; i < manifest.agents.length; i += 1) {
    const a = manifest.agents[i];
    if (!isPlainObject(a)) {
      return err('VALIDATION_ERROR', `agents[${i}] must be an object.`);
    }
    const slug = typeof a.id === 'string' ? a.id.trim() : '';
    if (!AGENT_SLUG_RE.test(slug)) {
      return err('INVALID_AGENT_ID', `agents[${i}].id "${slug}" must match ${AGENT_SLUG_RE.source}`);
    }
    if (seenIds.has(slug)) {
      return err('DUPLICATE_AGENT_ID', `Duplicate agent id "${slug}" in manifest.`);
    }
    seenIds.add(slug);

    const name = typeof a.name === 'string' && a.name.trim() ? a.name.trim().slice(0, 64) : slug;
    if (CONTROL_CHAR_RE.test(name)) {
      return err('VALIDATION_ERROR', `agents[${i}].name contains control characters.`);
    }

    const provider = String(a.provider || 'antigravity').trim().toLowerCase();
    if (provider !== 'custom' && provider !== 'shell' && !getCliSpec(provider)) {
      return err('INVALID_PROVIDER', `agents[${i}].provider "${provider}" is unsupported.`);
    }

    const rawScope = isPlainObject(a.scope) ? a.scope : {};
    const allowedPaths = Array.isArray(rawScope.allowedPaths) ? rawScope.allowedPaths : [];
    const deniedPaths = Array.isArray(rawScope.deniedPaths) ? rawScope.deniedPaths : ['.env*', '**/*.key'];
    for (const p of [...allowedPaths, ...deniedPaths]) {
      if (!isSafeRelGlob(p)) {
        return err('UNSAFE_PATH', `agents[${i}] contains unsafe scope path "${String(p)}".`);
      }
    }

    const workflowPath = typeof a.workflowPath === 'string' && a.workflowPath.trim()
      ? a.workflowPath.trim()
      : `.agents/skills/${slug}/workflow.md`;
    if (!isSafeRelGlob(workflowPath)) {
      return err('UNSAFE_PATH', `agents[${i}].workflowPath "${workflowPath}" is unsafe.`);
    }

    const allowedMcpServers = Array.isArray(a.allowedMcpServers)
      ? Array.from(new Set(a.allowedMcpServers.map((s) => String(s || '').trim()).filter((s) => s && !CONTROL_CHAR_RE.test(s))))
      : ['natero'];

    const allowedNateroTools = resolveAllowedToolsForAgent({
      ...a,
      scope: {
        wing: String(rawScope.wing || 'development'),
        access: rawScope.access === 'read-only' ? 'read-only' : 'read-write',
        noCodeEdit: rawScope.noCodeEdit === true || rawScope.access === 'read-only',
      },
    });

    normalized.push({
      id: slug,
      name,
      role: String(a.role || 'custom').trim().slice(0, 64),
      color: typeof a.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.color.trim()) ? a.color.trim() : '#4f46e5',
      provider,
      model: a.model && typeof a.model === 'string' && a.model.trim() ? a.model.trim().slice(0, 120) : null,
      reasoningEffort: a.reasoningEffort && typeof a.reasoningEffort === 'string' ? a.reasoningEffort.trim().slice(0, 32) : null,
      coordinator: Boolean(a.coordinator),
      systemPrompt: typeof a.systemPrompt === 'string' ? a.systemPrompt : '',
      scope: {
        wing: String(rawScope.wing || (a.coordinator ? 'executive' : 'development')).trim(),
        access: rawScope.access === 'read-only' ? 'read-only' : 'read-write',
        allowedPaths: allowedPaths.map((p) => p.trim()),
        deniedPaths: deniedPaths.map((p) => p.trim()),
        rules: Array.isArray(rawScope.rules)
          ? rawScope.rules.map((r) => String(r || '').trim()).filter(Boolean)
          : [],
        noCodeEdit: rawScope.noCodeEdit === true || rawScope.access === 'read-only',
      },
      allowedMcpServers,
      allowedNateroTools,
      workflowPath,
      workflowContent: typeof a.workflowContent === 'string' && a.workflowContent.trim()
        ? a.workflowContent.trim()
        : buildDefaultWorkflowMd(name, String(a.role || 'custom'), rawScope.access === 'read-only'),
    });
  }

  return ok({
    schemaVersion: 1,
    project: typeof manifest.project === 'string' && manifest.project.trim() ? manifest.project.trim() : 'Workspace',
    updatedAt: new Date().toISOString(),
    agents: normalized,
  });
}

function buildDefaultWorkflowMd(name, role, isReadOnly) {
  return [
    `# Workflow — ${name} (${role})`,
    '',
    '1. Inspect assigned ticket ID (`tasks_list`) and active worktree (`worktree_status`).',
    isReadOnly
      ? '2. Audit code, diffs, and specs strictly in read-only mode (zero source file mutations).'
      : '2. Implement scoped changes strictly inside your assigned worktree and `allowedPaths`.',
    '3. Verify build and unit tests relevant to touched files.',
    '4. Hand off via `tasks_handoff` with `featureSummary`, `touchedFiles`, `residualRisks`, and `testInstructions`.',
  ].join('\n');
}

function exportRoomToManifest(room) {
  const safeRoom = isPlainObject(room) ? room : {};
  const usedSlugs = new Set();
  const agents = (Array.isArray(safeRoom.agents) ? safeRoom.agents : []).map((a, idx) => {
    let slug = toAgentSlug(a.manifest_id || a.name || a.role, `agent-${idx + 1}`);
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${toAgentSlug(a.manifest_id || a.name, 'agent')}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(slug);
    const scope = isPlainObject(a.scope)
      ? a.scope
      : {
          wing: a.coordinator ? 'executive' : 'development',
          access: a.coordinator ? 'read-only' : 'read-write',
          allowedPaths: [],
          deniedPaths: ['.env*', '**/*.key'],
          rules: [],
          noCodeEdit: Boolean(a.coordinator),
        };
    return {
      id: slug,
      name: a.name || slug,
      role: a.role || 'custom',
      color: a.custom_color || '#4f46e5',
      provider: a.provider || 'antigravity',
      model: a.model || null,
      reasoningEffort: a.reasoning_effort || null,
      coordinator: Boolean(a.coordinator),
      systemPrompt: a.custom_system_prompt || '',
      scope,
      allowedMcpServers: Array.isArray(a.allowed_mcp_servers) && a.allowed_mcp_servers.length > 0
        ? a.allowed_mcp_servers
        : ['natero'],
      allowedNateroTools: resolveAllowedToolsForAgent(a),
      workflowPath: a.workflow_path || `.agents/skills/${slug}/workflow.md`,
      workflowContent: a.workflow_content || buildDefaultWorkflowMd(a.name || slug, a.role || 'custom', scope.access === 'read-only'),
    };
  });

  return {
    schemaVersion: 1,
    project: safeRoom.name || 'Workspace',
    updatedAt: new Date().toISOString(),
    agents,
  };
}

/**
 * Import a validated manifest into room.agents while preserving every matching agent's last_session_id!
 */
function importManifestIntoRoom(room, rawManifest) {
  const validated = validateManifest(rawManifest);
  if (!validated.ok) return validated;
  const manifest = validated.value;
  const now = new Date().toISOString();
  const existingList = Array.isArray(room?.agents) ? room.agents : [];
  const nextAgents = existingList.map((a) => ({ ...a }));
  const created = [];
  const updated = [];

  for (const entry of manifest.agents) {
    const idx = nextAgents.findIndex(
      (a) =>
        (a.manifest_id && a.manifest_id === entry.id) ||
        String(a.name || '').trim().toLowerCase() === entry.name.toLowerCase()
    );
    if (idx >= 0) {
      const ex = nextAgents[idx];
      nextAgents[idx] = {
        ...ex,
        manifest_id: entry.id,
        name: entry.name,
        role: entry.role,
        group: entry.scope.wing,
        custom_color: entry.color,
        provider: entry.provider,
        model: entry.model,
        reasoning_effort: entry.reasoningEffort,
        coordinator: entry.coordinator,
        custom_system_prompt: entry.systemPrompt || ex.custom_system_prompt,
        scope: entry.scope,
        allowed_mcp_servers: entry.allowedMcpServers,
        allowed_natero_tools: entry.allowedNateroTools,
        workflow_path: entry.workflowPath,
        workflow_content: entry.workflowContent,
        // Preserve session history!
        last_session_id: ex.last_session_id ?? null,
        updated_at: now,
      };
      updated.push(entry.name);
    } else {
      nextAgents.push({
        id: crypto.randomUUID(),
        manifest_id: entry.id,
        name: entry.name,
        role: entry.role,
        group: entry.scope.wing,
        custom_color: entry.color,
        custom_system_prompt: entry.systemPrompt,
        minimal_system_prompt: false,
        memory_mode: 'read-write',
        always_memorize: entry.coordinator,
        memory_notes: [],
        capacities: {
          capabilities: entry.coordinator
            ? ['spawn_agents', 'coordinator', 'fs_read', 'mcp']
            : entry.scope.access === 'read-only'
              ? ['fs_read', 'mcp']
              : ['shell', 'fs_read', 'fs_write', 'git', 'mcp'],
          skills: [entry.id],
          toolkits: [],
          connections: [],
          max_concurrent_tasks: null,
          max_memory_notes: null,
          max_context_tokens: null,
          terminal_scrollback_lines: null,
          auto_pause_minutes: null,
          unlimited: false,
        },
        provider: entry.provider,
        cli_command: null,
        model: entry.model,
        reasoning_effort: entry.reasoningEffort,
        cli_options: [],
        env_vars: {},
        coordinator: entry.coordinator,
        is_throwaway: false,
        scope: entry.scope,
        allowed_mcp_servers: entry.allowedMcpServers,
        allowed_natero_tools: entry.allowedNateroTools,
        workflow_path: entry.workflowPath,
        workflow_content: entry.workflowContent,
        last_session_id: null,
        auto_resume: true,
        created_at: now,
        updated_at: now,
      });
      created.push(entry.name);
    }
  }

  return ok({
    room: { ...room, agents: nextAgents, updated_at: now },
    manifest,
    created,
    updated,
  });
}

function atomicWrite(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, content, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

function renderAgentMarkdown(entry) {
  return [
    '---',
    `id: ${entry.id}`,
    `name: ${JSON.stringify(entry.name)}`,
    `role: ${entry.role}`,
    `wing: ${entry.scope.wing}`,
    `color: "${entry.color}"`,
    `provider: ${entry.provider}`,
    `model: ${entry.model || 'default'}`,
    `access: ${entry.scope.access}`,
    `allowed_mcp_servers: [${entry.allowedMcpServers.join(', ')}]`,
    `workflow: ${entry.workflowPath}`,
    '---',
    '',
    `# ${entry.name} (${entry.role})`,
    '',
    entry.systemPrompt || `Specialized ${entry.role} agent.`,
    '',
    '## Write Scope & Guardrails',
    `- Access: \`${entry.scope.access}\`${entry.scope.noCodeEdit ? ' (no code edits allowed)' : ''}`,
    `- Allowed Paths: ${entry.scope.allowedPaths.length > 0 ? entry.scope.allowedPaths.map((p) => `\`${p}\``).join(', ') : '(workspace default)'}`,
    `- Denied Paths: ${entry.scope.deniedPaths.length > 0 ? entry.scope.deniedPaths.map((p) => `\`${p}\``).join(', ') : '(none)'}`,
    `- Allowed MCP Servers: ${entry.allowedMcpServers.map((s) => `\`${s}\``).join(', ') || '(none)'}`,
    `- Allowed Natero Tools: ${entry.allowedNateroTools.map((t) => `\`${t}\``).join(', ')}`,
    ...(entry.scope.rules.length > 0 ? ['', '### Rules', ...entry.scope.rules.map((r) => `- ${r}`)] : []),
    '',
  ].join('\n');
}

function renderSkillMarkdown(entry) {
  return [
    '---',
    `name: ${entry.id}`,
    `${GENERATED_SKILL_MARK} for ${entry.name} (${entry.role}, ${entry.scope.access}).`,
    '---',
    '',
    `# Role Skill — ${entry.name}`,
    '',
    `- **Canonical Agent Profile:** \`.agents/agents/${entry.id}.md\``,
    `- **Workflow SOP:** \`${entry.workflowPath}\``,
    `- **Provider / Model:** \`${entry.provider}\` / \`${entry.model || 'default'}\``,
    `- **Allowed MCP Servers:** ${entry.allowedMcpServers.join(', ') || 'none'}`,
    '',
    entry.systemPrompt || `Operate strictly within ${entry.role} scope.`,
    '',
  ].join('\n');
}

/** A SKILL.md without Natero's own description line was written by the user. Never replace it. */
function isUserOwnedSkill(filePath) {
  try {
    return !fs.readFileSync(filePath, 'utf8').includes(GENERATED_SKILL_MARK);
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
}

/**
 * Sync manifest 1:1 to:
 *  - <workspace>/.natero/agents.json
 *  - <workspace>/.agents/agents/<id>.md
 *  - <workspace>/.agents/skills/<id>/SKILL.md
 *  - <workspace>/.agents/skills/<id>/workflow.md
 */
function syncManifestToCanonicalDirs(workspaceDir, rawManifest, { excludeAgentsDir = true, ensureExcludeFn = null } = {}) {
  if (!workspaceDir || typeof workspaceDir !== 'string') {
    return err('VALIDATION_ERROR', 'Valid workspaceDir is required.');
  }
  const validated = validateManifest(rawManifest);
  if (!validated.ok) return validated;
  const manifest = validated.value;

  const resolvedWs = path.resolve(workspaceDir);
  const manifestPath = path.join(resolvedWs, '.natero', 'agents.json');
  atomicWrite(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  const writtenFiles = ['.natero/agents.json'];
  const keptFiles = [];
  // A profile edited by hand carries the same marker as a generated one, so keep what is replaced.
  const replacedFiles = [];
  const backupDir = path.join(resolvedWs, '.natero', 'backup', new Date().toISOString().replace(/[:.]/g, '-'));
  for (const entry of manifest.agents) {
    const agentMdRel = path.posix.join('.agents', 'agents', `${entry.id}.md`);
    const skillMdRel = path.posix.join('.agents', 'skills', entry.id, 'SKILL.md');
    const workflowRel = entry.workflowPath;

    const agentMdFull = path.resolve(resolvedWs, agentMdRel);
    const skillMdFull = path.resolve(resolvedWs, skillMdRel);
    const workflowFull = path.resolve(resolvedWs, workflowRel);

    for (const target of [agentMdFull, skillMdFull, workflowFull]) {
      if (!target.startsWith(resolvedWs + path.sep)) {
        return err('UNSAFE_PATH', `Refusing write outside workspace: ${target}`);
      }
    }

    const userOwned = isUserOwnedSkill(skillMdFull);
    for (const [rel, full, content] of [
      [agentMdRel, agentMdFull, renderAgentMarkdown(entry)],
      [skillMdRel, skillMdFull, renderSkillMarkdown(entry)],
      [workflowRel, workflowFull, `${entry.workflowContent.trim()}\n`],
    ]) {
      if (userOwned && fs.existsSync(full)) {
        keptFiles.push(rel);
        continue;
      }
      if (fs.existsSync(full) && fs.readFileSync(full, 'utf8') !== content) {
        atomicWrite(path.join(backupDir, rel), fs.readFileSync(full, 'utf8'));
        replacedFiles.push(rel);
      }
      atomicWrite(full, content);
      writtenFiles.push(rel);
    }
  }

  if (typeof ensureExcludeFn === 'function') {
    ensureExcludeFn(resolvedWs, '.natero/');
    if (excludeAgentsDir) {
      ensureExcludeFn(resolvedWs, '.agents/agents/');
      ensureExcludeFn(resolvedWs, '.agents/skills/');
    }
  }

  return ok({
    manifestPath,
    agentCount: manifest.agents.length,
    writtenFiles,
    keptFiles,
    replacedFiles,
    backupDir: replacedFiles.length ? path.relative(resolvedWs, backupDir) : null,
    excludedAgentsDir: Boolean(excludeAgentsDir),
  });
}

function readWorkspaceManifest(workspaceDir) {
  if (!workspaceDir || typeof workspaceDir !== 'string') {
    return err('VALIDATION_ERROR', 'Valid workspaceDir is required.');
  }
  const manifestPath = path.join(path.resolve(workspaceDir), '.natero', 'agents.json');
  try {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(raw);
    return validateManifest(parsed);
  } catch (e) {
    return err('MANIFEST_READ_ERROR', `Could not read .natero/agents.json: ${e.message}`);
  }
}

module.exports = {
  ALL_NATERO_TOOLS,
  TOOL_PRESETS,
  toAgentSlug,
  resolveAllowedToolsForAgent,
  filterMcpServersForAgent,
  validateManifest,
  exportRoomToManifest,
  importManifestIntoRoom,
  syncManifestToCanonicalDirs,
  readWorkspaceManifest,
};
