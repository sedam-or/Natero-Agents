'use strict';

/**
 * Natero v2.0.0 — Adaptive Setup & Honest Risk / Consequence Analyzer
 *
 * Agnostically analyzes any user setup prompt or manifest against real local machine
 * capabilities (installed CLIs, RAM, .env / sensitive dirs, firewall strictness, overlapping scopes)
 * and surfaces concrete Risks, Consequences, and 1-Click Mitigations BEFORE writing files.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const NON_ZDR_PROVIDERS = new Set(['freebuff']);
const PRIVATE_DIR_HINTS = ['apps/api', 'server', 'backend', 'db', 'migrations', 'infra', 'security-tests'];

function computeRecommendedPoolCap(totalMemoryBytes) {
  const gb = (Number(totalMemoryBytes) || os.totalmem()) / (1024 ** 3);
  if (gb <= 8.5) return 3;
  if (gb <= 16.5) return 6;
  if (gb <= 32.5) return 8;
  return 10;
}

function inspectWorkspaceSignals(workspacePath) {
  const result = {
    exists: false,
    hasDotEnv: false,
    hasPrivateDirs: [],
    hasGit: false,
    hasExistingAgentsJson: false,
  };
  if (!workspacePath) return result;
  try {
    const entries = fs.readdirSync(workspacePath, { withFileTypes: true });
    result.exists = true;
    const names = new Set(entries.map((e) => e.name));
    result.hasGit = names.has('.git');
    result.hasDotEnv = [...names].some((n) => n === '.env' || n.startsWith('.env.'));
    for (const hint of PRIVATE_DIR_HINTS) {
      const top = hint.split('/')[0];
      if (names.has(top)) {
        const sub = path.join(workspacePath, hint);
        try {
          if (fs.statSync(sub).isDirectory()) result.hasPrivateDirs.push(hint);
        } catch {
          // ignore
        }
      }
    }
    try {
      result.hasExistingAgentsJson = fs.statSync(path.join(workspacePath, '.natero', 'agents.json')).isFile();
    } catch {
      result.hasExistingAgentsJson = false;
    }
  } catch {
    // Workspace might not exist yet or be unreadable
  }
  return result;
}

function analyzeSetupRisks({
  workspacePath = '',
  agents = [],
  detectedClis = [],
  totalMemoryBytes = os.totalmem(),
  firewallMode = 'advisory',
  useWorktrees = true,
} = {}) {
  const agentList = Array.isArray(agents) ? agents : [];
  const totalRamGb = Math.round(((Number(totalMemoryBytes) || os.totalmem()) / (1024 ** 3)) * 10) / 10;
  const recommendedActivePool = computeRecommendedPoolCap(totalMemoryBytes);
  const signals = inspectWorkspaceSignals(workspacePath);

  const installedSet = new Set(
    (Array.isArray(detectedClis) ? detectedClis : [])
      .filter((c) => c && (c.installed || c.available || typeof c === 'string'))
      .map((c) => String(typeof c === 'string' ? c : c.id || c.provider || c.bin || '').toLowerCase())
  );

  const referencedClis = [...new Set(agentList.map((a) => String(a.provider || 'antigravity').toLowerCase()).filter(Boolean))];
  const missingClis = referencedClis.filter((cli) => cli !== 'shell' && cli !== 'custom' && installedSet.size > 0 && !installedSet.has(cli));

  const risks = [];

  // 1. Non-ZDR CLI on repo with .env or private directories
  const nonZdrAgents = agentList.filter((a) => NON_ZDR_PROVIDERS.has(String(a.provider || '').toLowerCase()));
  if (nonZdrAgents.length > 0 && (signals.hasDotEnv || signals.hasPrivateDirs.length > 0 || firewallMode !== 'strict')) {
    const names = nonZdrAgents.map((a) => a.name || a.id).join(', ');
    risks.push({
      id: 'risk-non-zdr-exposure',
      severity: 'high',
      category: 'security',
      title: `Non-ZDR provider (${nonZdrAgents.map((a) => a.provider).join(', ')}) assigned to ${nonZdrAgents.length} agent(s)`,
      risk: `Agents (${names}) use a free/non-ZDR CLI that may retain or train on prompt/file context, while this workspace ${
        signals.hasDotEnv ? 'contains .env files' : 'contains private source directories'
      }.`,
      consequence:
        'Without Strict Tier-C Path Airgap + Env Scrubbing, credentials or private backend code could be read and transmitted externally.',
      mitigations: [
        { id: 'enable_strict_airgap', label: 'Enable Strict Tier-C Airgap & Env Scrub (Recommended)' },
        { id: 'swap_cli_zdr', label: 'Switch these roles to a local/ZDR CLI (e.g. opencode / agy)' },
        { id: 'accept_risk', label: 'Accept Risk (record in Decision Ledger)' },
      ],
    });
  }

  // 2. Active PTY Concurrency Pool vs System RAM
  if (agentList.length > recommendedActivePool) {
    risks.push({
      id: 'risk-ram-concurrency',
      severity: 'medium',
      category: 'resource',
      title: `${agentList.length} agents exceed safe simultaneous PTY limit (${recommendedActivePool}) for ${totalRamGb} GB RAM`,
      risk: `Spawning all ${agentList.length} interactive CLI processes concurrently can exhaust host memory or trigger OS swap thrashing.`,
      consequence: `Natero will cap active PTYs at ${recommendedActivePool} and auto-sleep idle agents; waking a sleeping agent adds ~2s cold-resume latency.`,
      mitigations: [
        { id: 'enable_auto_pool', label: `Use Adaptive Concurrency Pool (${recommendedActivePool} active, auto-sleep idle)` },
        { id: 'accept_risk', label: 'Keep manual pool cap' },
      ],
    });
  }

  // 3. Missing local CLIs (honest UNVERIFIED/MISSING disclosure)
  if (missingClis.length > 0) {
    risks.push({
      id: 'risk-missing-clis',
      severity: 'high',
      category: 'toolchain',
      title: `Missing local CLI binaries: ${missingClis.join(', ')}`,
      risk: `One or more roles reference CLIs not detected in local PATH (${missingClis.join(', ')}).`,
      consequence:
        'Those roles will remain UNVERIFIED/MISSING and cannot start interactive PTYs until installed or reassigned to an available CLI.',
      mitigations: [
        { id: 'copy_install_hints', label: 'Show Install Commands' },
        { id: 'reassign_available_cli', label: 'Reassign missing roles to an installed CLI' },
        { id: 'accept_risk', label: 'Continue in degraded mode (mark roles optional)' },
      ],
    });
  }

  // 4. Firewall Mode Trade-off Transparency
  if (firewallMode === 'off') {
    risks.push({
      id: 'risk-firewall-off',
      severity: 'medium',
      category: 'governance',
      title: 'Boundary Firewall is OFF',
      risk: 'Agents can read/write any file inside the workspace including .env or sibling role paths.',
      consequence:
        'Maximum flexibility for solo prototyping, but zero automated guard against accidental secret reads or cross-role file edits (path traversal outside workspace remains blocked).',
      mitigations: [
        { id: 'set_advisory', label: 'Switch to Advisory Mode (warn without blocking)' },
        { id: 'set_strict', label: 'Switch to Strict Mode (enforce path & secret blocks)' },
        { id: 'accept_risk', label: 'Keep OFF (Accept Risk)' },
      ],
    });
  }

  // 5. Overlapping write scopes without Git worktrees
  const writers = agentList.filter((a) => !(a.scope && a.scope.access === 'read-only') && !(a.scope && a.scope.noCodeEdit));
  if (writers.length > 1 && !useWorktrees) {
    risks.push({
      id: 'risk-overlapping-writes',
      severity: 'medium',
      category: 'collaboration',
      title: `${writers.length} parallel writing agents without Git Worktree isolation`,
      risk: 'Multiple agents editing the same working tree simultaneously can overwrite each other or corrupt uncommitted diffs.',
      consequence: 'Higher chance of broken builds and lost edits during parallel runs.',
      mitigations: [
        { id: 'enable_worktrees', label: 'Enable Per-Task Git Worktrees (Recommended)' },
        { id: 'accept_risk', label: 'Run in shared directory (Accept Risk)' },
      ],
    });
  }

  const high = risks.filter((r) => r.severity === 'high').length;
  const medium = risks.filter((r) => r.severity === 'medium').length;
  const low = risks.filter((r) => r.severity === 'low').length;

  return {
    ok: true,
    summary: {
      high,
      medium,
      low,
      totalAgents: agentList.length,
      recommendedActivePool,
      requiresExplicitAcknowledgement: high > 0,
    },
    risks,
    capabilities: {
      installedClis: [...installedSet],
      missingClis,
      hasDotEnv: signals.hasDotEnv,
      hasPrivateDirs: signals.hasPrivateDirs,
      hasGit: signals.hasGit,
      hasExistingAgentsJson: signals.hasExistingAgentsJson,
      totalRamGb,
    },
  };
}

module.exports = {
  NON_ZDR_PROVIDERS,
  computeRecommendedPoolCap,
  inspectWorkspaceSignals,
  analyzeSetupRisks,
};
