'use strict';

/**
 * Natero M3 — General-Purpose & Board of Directors Template Packs (#17)
 * Strictly domain-agnostic multi-workspace executive/delivery team packs with
 * least-privilege cross-workspace ACLs and draft-only/approval-gated defaults.
 */

const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const { requireNonEmptyString } = require('../core/validation.cjs');
const { createProject, createWorkspace, validateProjectSchema } = require('./workspace-schema.cjs');
const { createAclRule } = require('./workspace-acl.cjs');

const TEMPLATE_PACKS = Object.freeze([
  {
    id: 'board-of-directors',
    name: 'Board of Directors',
    description:
      'Executive C-suite governance (CEO, CFO, COO, CMO, CLO) paired with isolated Ads, Ops, Dev, and QA wings.',
    workspaces: [
      {
        wing: 'ceo',
        name: 'CEO Copilot',
        agents: [
          {
            name: 'CEO',
            role: 'ceo',
            coordinator: true,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp', 'spawn_agents', 'coordinator'],
            approvalGate: 'executive',
            systemPrompt:
              'You are the CEO Copilot coordinating isolated wing workspaces. Synthesize cross-wing digests, enforce clear acceptance criteria, challenge weak assumptions, and require human approval on high-impact decisions.',
          },
        ],
      },
      {
        wing: 'finance',
        name: 'Finance & CFO',
        agents: [
          {
            name: 'CFO',
            role: 'cfo',
            coordinator: false,
            provider: 'claude',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp'],
            approvalGate: 'draft-only',
            systemPrompt:
              'You are the CFO advisor. Model budgets, unit economics, burn rate, and variance analysis. Output structured financial proposals only; never execute payments or mutate external billing systems.',
          },
        ],
      },
      {
        wing: 'ops',
        name: 'Operations & COO',
        agents: [
          {
            name: 'COO',
            role: 'coo',
            coordinator: false,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp'],
            approvalGate: 'supervised',
            systemPrompt:
              'You are the COO managing operational workflows, runbooks, SLA targets, and cross-team handoffs.',
          },
          {
            name: 'Ops',
            role: 'ops',
            coordinator: false,
            provider: 'codex',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'git', 'mcp'],
            approvalGate: 'supervised',
            systemPrompt:
              'You are the Operations Specialist handling incident checklists, observability summaries, and process automation proposals.',
          },
        ],
      },
      {
        wing: 'growth',
        name: 'Growth, CMO & Ads',
        agents: [
          {
            name: 'CMO',
            role: 'cmo',
            coordinator: false,
            provider: 'claude',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp'],
            approvalGate: 'draft-only',
            systemPrompt:
              'You are the CMO leading positioning, messaging, launch strategy, and campaign experiments. Draft external copy for human review before publishing.',
          },
          {
            name: 'Ads',
            role: 'ads',
            coordinator: false,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp'],
            approvalGate: 'draft-only',
            systemPrompt:
              'You are the Paid Acquisition Specialist. Analyze campaign hypotheses, creative variations, and ROAS scenarios in draft-only mode without launching live ad spend.',
          },
        ],
      },
      {
        wing: 'legal',
        name: 'Legal & CLO',
        agents: [
          {
            name: 'CLO',
            role: 'clo',
            coordinator: false,
            provider: 'claude',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp'],
            approvalGate: 'draft-only',
            systemPrompt:
              'You are the Chief Legal Officer advisor flagging license, privacy, compliance, and contract risks for qualified human legal review.',
          },
        ],
      },
      {
        wing: 'dev',
        name: 'Engineering (Dev)',
        agents: [
          {
            name: 'Dev',
            role: 'fullstack',
            coordinator: false,
            provider: 'codex',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'fs_write', 'git', 'mcp'],
            approvalGate: 'checkpointed',
            systemPrompt:
              'You are the Engineering Lead implementing modular, typed, well-tested software changes strictly within your assigned workspace scope.',
          },
        ],
      },
      {
        wing: 'qa',
        name: 'Quality Assurance (QA)',
        agents: [
          {
            name: 'QA',
            role: 'qa',
            coordinator: false,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'git', 'mcp'],
            approvalGate: 'read-only-default',
            systemPrompt:
              'You are the QA Lead verifying acceptance criteria, edge cases, adversarial failure modes, security hygiene, and reproducible test coverage.',
          },
        ],
      },
    ],
  },
  {
    id: 'general-startup',
    name: 'General-Purpose Startup',
    description:
      'Lean domain-agnostic crew spanning CEO Copilot, Dev, QA, Design, Growth, and Ops.',
    workspaces: [
      {
        wing: 'ceo',
        name: 'CEO Copilot',
        agents: [
          {
            name: 'CEO',
            role: 'ceo',
            coordinator: true,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp', 'spawn_agents', 'coordinator'],
            approvalGate: 'executive',
            systemPrompt:
              'You are the CEO Copilot directing product scope, priorities, and quality gates across isolated workspaces.',
          },
        ],
      },
      {
        wing: 'dev',
        name: 'Product Engineering',
        agents: [
          {
            name: 'Builder',
            role: 'fullstack',
            coordinator: false,
            provider: 'claude',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'fs_write', 'git', 'mcp'],
            approvalGate: 'checkpointed',
            systemPrompt:
              'You implement end-to-end features cleanly with typed contracts and automated tests.',
          },
        ],
      },
      {
        wing: 'design',
        name: 'Design & UX',
        agents: [
          {
            name: 'Designer',
            role: 'design',
            coordinator: false,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp'],
            approvalGate: 'draft-only',
            systemPrompt:
              'You define accessible WCAG 2.1 AA interface tokens, flows, and concise microcopy.',
          },
        ],
      },
      {
        wing: 'qa',
        name: 'QA & Verification',
        agents: [
          {
            name: 'QA',
            role: 'qa',
            coordinator: false,
            provider: 'codex',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'git', 'mcp'],
            approvalGate: 'read-only-default',
            systemPrompt:
              'You audit implementations for defects, regressions, and edge-case gaps.',
          },
        ],
      },
      {
        wing: 'growth',
        name: 'Growth',
        agents: [
          {
            name: 'Growth',
            role: 'growth',
            coordinator: false,
            provider: 'claude',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp'],
            approvalGate: 'draft-only',
            systemPrompt:
              'You draft acquisition experiments, documentation clarity improvements, and positioning tests.',
          },
        ],
      },
      {
        wing: 'ops',
        name: 'Operations',
        agents: [
          {
            name: 'Ops',
            role: 'ops',
            coordinator: false,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'mcp'],
            approvalGate: 'supervised',
            systemPrompt:
              'You maintain runbooks, reliability checks, and release checklists.',
          },
        ],
      },
    ],
  },
  {
    id: 'engineering-pod',
    name: 'Engineering Pod',
    description:
      'Focused delivery pod with Tech Lead, Architect, Dev, Security, and QA.',
    workspaces: [
      {
        wing: 'ceo',
        name: 'Lead',
        agents: [
          {
            name: 'Lead',
            role: 'coordinator',
            coordinator: true,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'mcp', 'spawn_agents', 'coordinator'],
            approvalGate: 'executive',
            systemPrompt:
              'You coordinate specifications, parallel engineering slices, and verification gates.',
          },
        ],
      },
      {
        wing: 'dev',
        name: 'Engineering',
        agents: [
          {
            name: 'Architect',
            role: 'architect',
            coordinator: false,
            provider: 'claude',
            memoryMode: 'read-write',
            capabilities: ['fs_read', 'git', 'mcp'],
            approvalGate: 'draft-only',
            systemPrompt:
              'You design modular boundaries, API contracts, and ADRs.',
          },
          {
            name: 'Dev',
            role: 'fullstack',
            coordinator: false,
            provider: 'codex',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'fs_write', 'git', 'mcp'],
            approvalGate: 'checkpointed',
            systemPrompt:
              'You write minimal, clean, well-tested code inside your assigned scope.',
          },
        ],
      },
      {
        wing: 'qa',
        name: 'Security & QA',
        agents: [
          {
            name: 'QA',
            role: 'qa',
            coordinator: false,
            provider: 'antigravity',
            memoryMode: 'read-write',
            capabilities: ['shell', 'fs_read', 'git', 'mcp'],
            approvalGate: 'read-only-default',
            systemPrompt:
              'You verify correctness, test coverage, and security invariants.',
          },
        ],
      },
    ],
  },
]);

function listTemplatePacks() {
  return TEMPLATE_PACKS.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    workspaceCount: p.workspaces.length,
    agentCount: p.workspaces.reduce((sum, w) => sum + w.agents.length, 0),
    wings: p.workspaces.map((w) => w.wing),
  }));
}

function getTemplatePack(packId) {
  const id = typeof packId === 'string' ? packId.trim() : '';
  const pack = TEMPLATE_PACKS.find((p) => p.id === id);
  if (!pack) {
    return err('TEMPLATE_NOT_FOUND', `Unknown template pack: "${id}"`);
  }
  return ok(JSON.parse(JSON.stringify(pack)));
}

function instantiateTemplatePack({
  packId,
  projectName,
  rootPath = null,
  idGenerator = () => crypto.randomUUID(),
  nowIso = new Date().toISOString(),
} = {}) {
  const packRes = getTemplatePack(packId);
  if (!packRes.ok) return packRes;
  const nameRes = requireNonEmptyString(projectName, 'projectName', 160);
  if (!nameRes.ok) return nameRes;

  const projectId = `proj-${idGenerator()}`;
  const workspaces = [];
  let ceoWorkspaceId = null;
  let ceoAgentId = null;

  for (const wsSpec of packRes.value.workspaces) {
    const wsId = `ws-${idGenerator()}`;
    const agents = wsSpec.agents.map((agSpec) => {
      const agId = `ag-${idGenerator()}`;
      if (agSpec.coordinator && !ceoAgentId) {
        ceoAgentId = agId;
        ceoWorkspaceId = wsId;
      }
      return {
        id: agId,
        name: agSpec.name,
        role: agSpec.role,
        custom_system_prompt: agSpec.systemPrompt,
        minimal_system_prompt: false,
        memory_mode: agSpec.memoryMode,
        always_memorize: false,
        memory_notes: [],
        approval_gate: agSpec.approvalGate,
        capacities: {
          capabilities: [...agSpec.capabilities],
          skills: [],
          toolkits: [],
          connections: [],
          unlimited: false,
        },
        provider: agSpec.provider,
        cli_command: null,
        model: null,
        reasoning_effort: null,
        cli_options: [],
        env_vars: {},
        coordinator: !!agSpec.coordinator,
        is_throwaway: false,
        last_session_id: null,
        auto_resume: true,
        created_at: nowIso,
        updated_at: nowIso,
      };
    });

    const wsRes = createWorkspace({
      id: wsId,
      projectId,
      name: wsSpec.name,
      wing: wsSpec.wing,
      workspacePath: rootPath,
      isolated: true,
      agents,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    if (!wsRes.ok) return wsRes;
    workspaces.push(wsRes.value);
  }

  // Least-privilege default ACLs: CEO may request/read across wings with approval gate;
  // QA/Design may read Dev artifacts; Finance/Legal/Growth cannot directly delegate into Dev.
  const aclRules = [];
  const ceoWs = workspaces.find((w) => w.id === ceoWorkspaceId);
  const devWs = workspaces.find((w) => w.wing === 'dev');
  const qaWs = workspaces.find((w) => w.wing === 'qa');
  const designWs = workspaces.find((w) => w.wing === 'design');

  if (ceoWs) {
    for (const target of workspaces) {
      if (target.id === ceoWs.id) continue;
      const ruleRes = createAclRule({
        id: `acl-${idGenerator()}`,
        sourceWorkspaceId: ceoWs.id,
        targetWorkspaceId: target.id,
        capabilities: ['agents:list', 'memory:read', 'tasks:read', 'handoff:request', 'artifacts:read'],
        allowed: true,
        requiresCeoApproval: true,
      });
      if (!ruleRes.ok) return ruleRes;
      aclRules.push(ruleRes.value);
    }
  }

  if (qaWs && devWs) {
    const r = createAclRule({
      id: `acl-${idGenerator()}`,
      sourceWorkspaceId: qaWs.id,
      targetWorkspaceId: devWs.id,
      capabilities: ['artifacts:read', 'tasks:read', 'handoff:request'],
      allowed: true,
      requiresCeoApproval: true,
    });
    if (!r.ok) return r;
    aclRules.push(r.value);
  }

  if (designWs && devWs) {
    const r = createAclRule({
      id: `acl-${idGenerator()}`,
      sourceWorkspaceId: designWs.id,
      targetWorkspaceId: devWs.id,
      capabilities: ['artifacts:read', 'handoff:request'],
      allowed: true,
      requiresCeoApproval: true,
    });
    if (!r.ok) return r;
    aclRules.push(r.value);
  }

  const projRes = createProject({
    id: projectId,
    name: nameRes.value,
    description: packRes.value.description,
    rootPath,
    ceoWorkspaceId,
    ceoAgentId,
    workspaces,
    aclRules,
    handoffs: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  if (!projRes.ok) return projRes;

  return validateProjectSchema(projRes.value);
}

module.exports = {
  TEMPLATE_PACKS,
  listTemplatePacks,
  getTemplatePack,
  instantiateTemplatePack,
};
