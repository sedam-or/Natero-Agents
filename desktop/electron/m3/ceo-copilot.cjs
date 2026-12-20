'use strict';

/**
 * Natero M3 — Single CEO Copilot Coordinator & ExecutiveDigest Aggregator (#16)
 * Aggregates live status, pending approvals, risk alerts, and delegation usage
 * across isolated wing workspaces without collapsing isolation boundaries.
 */

const { ok, err } = require('../core/result.cjs');
const { isPlainObject } = require('../core/validation.cjs');
const { validateProjectSchema, WINGS } = require('./workspace-schema.cjs');
const { evaluateAcl } = require('./workspace-acl.cjs');

const DELEGATION_ALERT_RATIO = 0.8;

function assignCeoCoordinator({ project, ceoWorkspaceId, ceoAgentId, nowIso = new Date().toISOString() } = {}) {
  const valid = validateProjectSchema(project);
  if (!valid.ok) return valid;

  const targetWs = project.workspaces.find((w) => w.id === ceoWorkspaceId);
  if (!targetWs) {
    return err('WORKSPACE_NOT_FOUND', `CEO workspace "${ceoWorkspaceId}" not found in project`);
  }
  const targetAg = targetWs.agents.find((a) => a.id === ceoAgentId);
  if (!targetAg) {
    return err('AGENT_NOT_FOUND', `CEO agent "${ceoAgentId}" not found in workspace "${ceoWorkspaceId}"`);
  }

  // Enforce a single canonical CEO coordinator designation across the project
  const workspaces = project.workspaces.map((ws) => ({
    ...ws,
    agents: ws.agents.map((ag) => ({
      ...ag,
      coordinator: ws.id === ceoWorkspaceId && ag.id === ceoAgentId,
    })),
    updatedAt: ws.id === ceoWorkspaceId ? nowIso : ws.updatedAt,
  }));

  return ok({
    ...project,
    ceoWorkspaceId,
    ceoAgentId,
    workspaces,
    updatedAt: nowIso,
  });
}

function buildExecutiveDigest({
  project,
  handoffs = [],
  delegationUsageByWorkspace = {},
  nowIso = new Date().toISOString(),
} = {}) {
  const valid = validateProjectSchema(project);
  if (!valid.ok) return valid;

  const allHandoffs = Array.isArray(handoffs) && handoffs.length > 0
    ? handoffs
    : (Array.isArray(project.handoffs) ? project.handoffs : []);
  const today = String(nowIso).slice(0, 10);

  const summaryCounts = {
    workspaces: project.workspaces.length,
    agents: 0,
    tasksTodo: 0,
    tasksInProgress: 0,
    tasksReview: 0,
    tasksDone: 0,
    pendingHandoffs: 0,
    quarantinedHandoffs: 0,
    unreadMail: 0,
    totalDelegationsToday: 0,
  };

  const wingBuckets = new Map();
  for (const w of WINGS) {
    wingBuckets.set(w, {
      wing: w,
      workspaces: 0,
      agents: 0,
      openTasks: 0,
      reviewTasks: 0,
      quarantined: 0,
      health: 'healthy',
    });
  }

  const alerts = [];
  const pendingDecisions = [];

  for (const ws of project.workspaces) {
    const bucket = wingBuckets.get(ws.wing) || wingBuckets.get('general');
    bucket.workspaces += 1;
    const agents = Array.isArray(ws.agents) ? ws.agents : [];
    const tasks = Array.isArray(ws.tasks) ? ws.tasks : [];
    const mail = Array.isArray(ws.mail) ? ws.mail : [];

    summaryCounts.agents += agents.length;
    bucket.agents += agents.length;

    if (agents.length === 0) {
      alerts.push({
        severity: 'warning',
        wing: ws.wing,
        workspaceId: ws.id,
        code: 'EMPTY_WORKSPACE',
        message: `Workspace "${ws.name}" has zero assigned agents.`,
      });
      if (bucket.health === 'healthy') bucket.health = 'attention';
    }

    if (!ws.workspacePath) {
      alerts.push({
        severity: 'warning',
        wing: ws.wing,
        workspaceId: ws.id,
        code: 'MISSING_WORKSPACE_PATH',
        message: `Workspace "${ws.name}" has no workspacePath configured.`,
      });
      if (bucket.health === 'healthy') bucket.health = 'attention';
    }

    for (const t of tasks) {
      if (!isPlainObject(t)) continue;
      if (t.status === 'done') {
        summaryCounts.tasksDone += 1;
      } else if (t.status === 'in-progress') {
        summaryCounts.tasksInProgress += 1;
        bucket.openTasks += 1;
      } else if (t.status === 'review') {
        summaryCounts.tasksReview += 1;
        bucket.openTasks += 1;
        bucket.reviewTasks += 1;
        pendingDecisions.push({
          priority: 3,
          kind: 'task_review',
          id: t.id || '',
          workspaceId: ws.id,
          wing: ws.wing,
          title: t.title || 'Untitled task',
        });
      } else {
        summaryCounts.tasksTodo += 1;
        bucket.openTasks += 1;
      }
    }

    for (const m of mail) {
      if (isPlainObject(m) && !m.read) {
        summaryCounts.unreadMail += 1;
      }
    }

    const usageEntry = delegationUsageByWorkspace[ws.id] || ws.delegationUsage;
    const cap = Number.isInteger(ws.dailyDelegationCap) && ws.dailyDelegationCap > 0
      ? ws.dailyDelegationCap
      : 500;
    const countToday =
      isPlainObject(usageEntry) && usageEntry.date === today
        ? Number(usageEntry.count) || 0
        : 0;
    summaryCounts.totalDelegationsToday += countToday;

    if (countToday >= cap) {
      alerts.push({
        severity: 'critical',
        wing: ws.wing,
        workspaceId: ws.id,
        code: 'DELEGATION_CAP_REACHED',
        message: `Workspace "${ws.name}" reached daily delegation cap (${countToday}/${cap}).`,
      });
      bucket.health = 'critical';
    } else if (countToday >= Math.floor(cap * DELEGATION_ALERT_RATIO)) {
      alerts.push({
        severity: 'warning',
        wing: ws.wing,
        workspaceId: ws.id,
        code: 'DELEGATION_CAP_HIGH',
        message: `Workspace "${ws.name}" is at ${countToday}/${cap} daily delegations (${Math.round((countToday / cap) * 100)}%).`,
      });
      if (bucket.health === 'healthy') bucket.health = 'attention';
    }
  }

  for (const h of allHandoffs) {
    if (!isPlainObject(h)) continue;
    if (h.status === 'quarantined') {
      summaryCounts.quarantinedHandoffs += 1;
      const dstWs = project.workspaces.find((w) => w.id === h.targetWorkspaceId);
      const wing = dstWs ? dstWs.wing : 'general';
      const bucket = wingBuckets.get(wing);
      if (bucket) {
        bucket.quarantined += 1;
        bucket.health = 'critical';
      }
      alerts.push({
        severity: 'critical',
        wing,
        workspaceId: h.targetWorkspaceId,
        code: 'HANDOFF_QUARANTINED',
        message: `Quarantined handoff "${h.summary}" (risk=${h.scan ? h.scan.riskScore : '?'}/100).`,
      });
      pendingDecisions.push({
        priority: 1,
        kind: 'handoff_quarantined',
        id: h.id,
        workspaceId: h.targetWorkspaceId,
        wing,
        title: h.summary,
      });
    } else if (h.status === 'pending_approval') {
      summaryCounts.pendingHandoffs += 1;
      const dstWs = project.workspaces.find((w) => w.id === h.targetWorkspaceId);
      const wing = dstWs ? dstWs.wing : 'general';
      pendingDecisions.push({
        priority: 2,
        kind: 'handoff_approval',
        id: h.id,
        workspaceId: h.targetWorkspaceId,
        wing,
        title: h.summary,
      });
    }
  }

  pendingDecisions.sort((a, b) => a.priority - b.priority);
  const byWing = Array.from(wingBuckets.values()).filter((b) => b.workspaces > 0);

  const mdLines = [
    `# Executive Digest — ${project.name}`,
    `- Generated: ${nowIso}`,
    `- Workspaces: ${summaryCounts.workspaces} | Agents: ${summaryCounts.agents} | Delegations Today: ${summaryCounts.totalDelegationsToday}`,
    `- Tasks: todo=${summaryCounts.tasksTodo}, in-progress=${summaryCounts.tasksInProgress}, review=${summaryCounts.tasksReview}, done=${summaryCounts.tasksDone}`,
    `- Handoffs: pending=${summaryCounts.pendingHandoffs}, quarantined=${summaryCounts.quarantinedHandoffs}`,
    `- Alerts: ${alerts.length}`,
  ];
  if (alerts.length > 0) {
    mdLines.push('', '## Active Alerts');
    for (const a of alerts) {
      mdLines.push(`- [${a.severity.toUpperCase()}] ${a.message}`);
    }
  }

  return ok({
    projectId: project.id,
    projectName: project.name,
    generatedAt: nowIso,
    ceoWorkspaceId: project.ceoWorkspaceId,
    ceoAgentId: project.ceoAgentId,
    summaryCounts,
    byWing,
    pendingDecisions,
    alerts,
    renderedMarkdown: mdLines.join('\n'),
  });
}

function planCeoRouting({
  project,
  sourceWorkspaceId,
  targetWing,
  capability = 'handoff:request',
  nowMs = Date.now(),
} = {}) {
  const valid = validateProjectSchema(project);
  if (!valid.ok) return valid;

  const wing = String(targetWing || '').trim().toLowerCase();
  const candidates = project.workspaces.filter((w) => w.wing === wing);
  if (candidates.length === 0) {
    return err('NO_TARGET_WORKSPACE', `No workspace configured for wing "${wing}"`);
  }

  for (const ws of candidates) {
    const decision = evaluateAcl({
      rules: project.aclRules || [],
      sourceWorkspaceId,
      targetWorkspaceId: ws.id,
      capability,
      nowMs,
    });
    if (decision.allowed) {
      return ok({
        targetWorkspaceId: ws.id,
        targetWing: ws.wing,
        decision,
      });
    }
  }

  return err('ACL_DENIED', `ACL denied "${capability}" from "${sourceWorkspaceId}" to wing "${wing}"`);
}

module.exports = {
  DELEGATION_ALERT_RATIO,
  assignCeoCoordinator,
  buildExecutiveDigest,
  planCeoRouting,
};
