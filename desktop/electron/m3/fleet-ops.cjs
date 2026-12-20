'use strict';

/**
 * Natero M3 — Fleet Operations (#51)
 * Agent Teams DAG runner spec, role morphing, session-clean forking,
 * fresh-context handoff summaries, safe parameterized git worktree command builder,
 * and deterministic model/cost routing.
 */

const path = require('path');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');

const GIT_BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,120}$/;
const GIT_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._/^~-]{0,120}$/;
const SHELL_META_RE = /[;&|`$<>\\!\n\r\0]/;

function buildAgentTeamRunPlan({ teamName, steps, maxParallel = 4 } = {}) {
  const nameRes = requireNonEmptyString(teamName, 'teamName', 128);
  if (!nameRes.ok) return nameRes;
  if (!Array.isArray(steps) || steps.length === 0) {
    return err('VALIDATION_ERROR', 'steps must be a non-empty array');
  }
  const limit = Math.max(1, Math.min(16, Math.floor(Number(maxParallel) || 4)));

  const byId = new Map();
  for (let i = 0; i < steps.length; i += 1) {
    const s = steps[i];
    if (!isPlainObject(s)) return err('VALIDATION_ERROR', `steps[${i}] must be an object`);
    const idRes = requireNonEmptyString(s.id, `steps[${i}].id`, 80);
    if (!idRes.ok) return idRes;
    if (byId.has(idRes.value)) {
      return err('DUPLICATE_STEP_ID', `Duplicate step id "${idRes.value}"`);
    }
    const agentRes = requireNonEmptyString(s.agent, `steps[${i}].agent`, 128);
    if (!agentRes.ok) return agentRes;
    const promptRes = requireNonEmptyString(s.prompt, `steps[${i}].prompt`, 32000);
    if (!promptRes.ok) return promptRes;
    const deps = Array.isArray(s.dependsOn) ? s.dependsOn.map((d) => String(d).trim()).filter(Boolean) : [];
    byId.set(idRes.value, { id: idRes.value, agent: agentRes.value, prompt: promptRes.value, dependsOn: deps });
  }

  for (const step of byId.values()) {
    for (const dep of step.dependsOn) {
      if (!byId.has(dep)) {
        return err('MISSING_DEPENDENCY', `Step "${step.id}" depends on unknown step "${dep}"`);
      }
      if (dep === step.id) {
        return err('CYCLE_DETECTED', `Step "${step.id}" cannot depend on itself`);
      }
    }
  }

  const remaining = new Set(byId.keys());
  const completed = new Set();
  const waves = [];

  while (remaining.size > 0) {
    const ready = [];
    for (const id of remaining) {
      const step = byId.get(id);
      if (step.dependsOn.every((d) => completed.has(d))) {
        ready.push(id);
      }
    }
    if (ready.length === 0) {
      return err('CYCLE_DETECTED', `Cycle detected among steps: ${Array.from(remaining).join(', ')}`);
    }
    for (let i = 0; i < ready.length; i += limit) {
      waves.push(ready.slice(i, i + limit));
    }
    for (const id of ready) {
      remaining.delete(id);
      completed.add(id);
    }
  }

  return ok({
    teamName: nameRes.value,
    maxParallel: limit,
    totalSteps: byId.size,
    waves,
  });
}

function morphAgentRole({
  agent,
  newRole,
  newPrompt = null,
  newCapabilities = null,
  preserveMemory = true,
  nowIso = new Date().toISOString(),
} = {}) {
  if (!isPlainObject(agent) || !agent.id) {
    return err('VALIDATION_ERROR', 'Valid agent object with id is required');
  }
  const roleRes = requireNonEmptyString(newRole, 'newRole', 64);
  if (!roleRes.ok) return roleRes;

  const history = Array.isArray(agent.morph_history) ? [...agent.morph_history] : [];
  history.push({
    fromRole: agent.role || 'custom',
    toRole: roleRes.value,
    at: nowIso,
    preservedMemory: !!preserveMemory,
  });

  const updated = {
    ...agent,
    role: roleRes.value,
    custom_system_prompt: newPrompt !== null ? String(newPrompt) : (agent.custom_system_prompt || ''),
    memory_notes: preserveMemory && Array.isArray(agent.memory_notes) ? [...agent.memory_notes] : [],
    capacities: {
      ...(isPlainObject(agent.capacities) ? agent.capacities : {}),
      capabilities: Array.isArray(newCapabilities)
        ? [...newCapabilities]
        : (isPlainObject(agent.capacities) && Array.isArray(agent.capacities.capabilities)
            ? [...agent.capacities.capabilities]
            : []),
    },
    morph_history: history,
    updated_at: nowIso,
  };

  return ok(updated);
}

function forkAgent({
  sourceAgent,
  newId,
  newName,
  branchReason = 'parallel-exploration',
  nowIso = new Date().toISOString(),
} = {}) {
  if (!isPlainObject(sourceAgent) || !sourceAgent.id) {
    return err('VALIDATION_ERROR', 'Valid sourceAgent with id is required');
  }
  const idRes = requireNonEmptyString(newId, 'newId', 128);
  if (!idRes.ok) return idRes;
  const nameRes = requireNonEmptyString(newName, 'newName', 128);
  if (!nameRes.ok) return nameRes;
  if (idRes.value === sourceAgent.id) {
    return err('VALIDATION_ERROR', 'Forked agent newId must differ from sourceAgent.id');
  }

  return ok({
    ...JSON.parse(JSON.stringify(sourceAgent)),
    id: idRes.value,
    name: nameRes.value,
    last_session_id: null,
    coordinator: false,
    forked_from: {
      agentId: sourceAgent.id,
      sessionId: sourceAgent.last_session_id || null,
      reason: String(branchReason || 'parallel-exploration').slice(0, 200),
      forkedAt: nowIso,
    },
    created_at: nowIso,
    updated_at: nowIso,
  });
}

function buildFreshContextHandoffSummary({
  fromAgent,
  tasks = [],
  recentNotes = [],
  maxChars = 4000,
} = {}) {
  if (!isPlainObject(fromAgent)) {
    return err('VALIDATION_ERROR', 'fromAgent must be an object');
  }
  const cap = Math.max(200, Math.min(32000, Number(maxChars) || 4000));
  const lines = [
    `# Fresh-Context Handoff from ${fromAgent.name || fromAgent.id || 'Agent'} (${fromAgent.role || 'custom'})`,
  ];

  const openTasks = Array.isArray(tasks) ? tasks.filter((t) => isPlainObject(t) && t.status !== 'done') : [];
  if (openTasks.length > 0) {
    lines.push('', '## Open Tasks');
    for (const t of openTasks.slice(0, 20)) {
      lines.push(`- [${t.status || 'todo'}] ${t.title || 'Untitled'}`);
    }
  }

  const notes = Array.isArray(recentNotes) ? recentNotes.filter(isPlainObject) : [];
  if (notes.length > 0) {
    lines.push('', '## Key Context Notes');
    for (const n of notes.slice(-15)) {
      lines.push(`- **${n.key || 'note'}**: ${String(n.content || '').replace(/\s+/g, ' ').slice(0, 300)}`);
    }
  }

  const text = lines.join('\n');
  return ok({
    summary: text.length > cap ? `${text.slice(0, cap - 24)}\n\n[truncated]` : text,
    truncated: text.length > cap,
    includedTasks: Math.min(20, openTasks.length),
    includedNotes: Math.min(15, notes.length),
  });
}

function buildSafeGitWorktreeCommand({
  repoPath,
  worktreePath,
  branchName,
  baseRef = 'HEAD',
} = {}) {
  const repoRes = requireNonEmptyString(repoPath, 'repoPath', 4096);
  if (!repoRes.ok) return repoRes;
  const wtRes = requireNonEmptyString(worktreePath, 'worktreePath', 4096);
  if (!wtRes.ok) return wtRes;
  const branchRes = requireNonEmptyString(branchName, 'branchName', 120);
  if (!branchRes.ok) return branchRes;
  const baseRes = requireNonEmptyString(baseRef, 'baseRef', 120);
  if (!baseRes.ok) return baseRes;

  for (const [label, val] of [
    ['repoPath', repoRes.value],
    ['worktreePath', wtRes.value],
    ['branchName', branchRes.value],
    ['baseRef', baseRes.value],
  ]) {
    if (SHELL_META_RE.test(val)) {
      return err('UNSAFE_ARGUMENT', `${label} contains disallowed shell characters`);
    }
  }

  if (branchRes.value.startsWith('-') || branchRes.value.includes('..') || !GIT_BRANCH_RE.test(branchRes.value)) {
    return err('INVALID_BRANCH', `Invalid git branch name: "${branchRes.value}"`);
  }
  if (baseRes.value.startsWith('-') || baseRes.value.includes('..') || !GIT_REF_RE.test(baseRes.value)) {
    return err('INVALID_REF', `Invalid git base ref: "${baseRes.value}"`);
  }

  const resolvedRepo = path.resolve(repoRes.value);
  const resolvedWt = path.resolve(wtRes.value);
  if (resolvedRepo === resolvedWt) {
    return err('INVALID_WORKTREE_PATH', 'worktreePath must differ from repoPath');
  }

  return ok({
    executable: 'git',
    args: ['-C', resolvedRepo, 'worktree', 'add', '-b', branchRes.value, resolvedWt, baseRes.value],
    cwd: resolvedRepo,
    shell: false,
  });
}

function selectModelTier({
  taskType = 'general',
  complexity = 'medium',
  budgetMode = 'balanced',
  availableProviders = [],
} = {}) {
  const comp = String(complexity || 'medium').toLowerCase();
  const budget = String(budgetMode || 'balanced').toLowerCase();
  const type = String(taskType || 'general').toLowerCase();

  let tier = 'balanced';
  if (budget === 'strict-economy' || (comp === 'low' && type !== 'security' && type !== 'architecture')) {
    tier = 'economy';
  } else if (type === 'security' || type === 'architecture' || comp === 'high') {
    tier = budget === 'economy' ? 'balanced' : 'frontier';
  }

  const preferences = {
    economy: ['gemini', 'opencode', 'qwen', 'antigravity', 'codex', 'claude'],
    balanced: ['antigravity', 'codex', 'claude', 'opencode', 'gemini'],
    frontier: ['claude', 'antigravity', 'codex', 'gemini', 'opencode'],
  };

  const avail = Array.isArray(availableProviders) ? availableProviders.filter(Boolean) : [];
  const chosenProvider =
    avail.length === 0
      ? null
      : (preferences[tier].find((p) => avail.includes(p)) || avail[0]);

  return ok({
    tier,
    provider: chosenProvider,
    reason: `Selected tier "${tier}" for taskType="${type}", complexity="${comp}", budgetMode="${budget}"`,
  });
}

module.exports = {
  buildAgentTeamRunPlan,
  morphAgentRole,
  forkAgent,
  buildFreshContextHandoffSummary,
  buildSafeGitWorktreeCommand,
  selectModelTier,
};
