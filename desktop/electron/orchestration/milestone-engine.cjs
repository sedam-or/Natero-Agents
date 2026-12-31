'use strict';

/**
 * Natero v1.0.8 — Macro-to-Micro Milestone Engine, Major-Only CEO Reports & Unified Inbox Triage
 *
 * Enforces:
 *  - Deterministic Milestone state machine:
 *    draft -> proposed -> active -> (needs_decision | blocked) -> ready_for_review -> completed -> archived
 *  - Atomic Milestone -> Backlog Task decomposition (no cyclic dependencies)
 *  - Computed progress & automatic decision roll-up from Micro tasks to Macro milestones
 *  - Major-Only Concise CEO Executive Reports (summary <= 450 chars, findings <= 5, decisions <= 3)
 *  - Unified Inbox transitions: Wake auto-reads (leaves Unread), Accept blocks quarantined without humanOverride,
 *    Reject produces a single idempotent revision reply to sender.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MILESTONE_STATUSES = new Set([
  'draft',
  'proposed',
  'active',
  'needs_decision',
  'blocked',
  'ready_for_review',
  'completed',
  'archived',
]);

const ALLOWED_MILESTONE_TRANSITIONS = {
  draft: new Set(['proposed', 'active', 'archived']),
  proposed: new Set(['draft', 'active', 'archived']),
  active: new Set(['needs_decision', 'blocked', 'ready_for_review', 'archived']),
  needs_decision: new Set(['active', 'blocked', 'ready_for_review']),
  blocked: new Set(['active', 'needs_decision', 'archived']),
  ready_for_review: new Set(['active', 'completed']),
  completed: new Set(['archived', 'active']),
  archived: new Set(['draft']),
};

const MAJOR_REPORT_TRIGGERS = new Set([
  'milestone_complete',
  'sprint_review',
  'blocker_escalation',
  'human_decision_required',
]);

const REPORT_VERDICTS = new Set(['approve', 'revise', 'block', 'needs_human_decision']);

const { normalizeExtras } = require('../reports/report-page.cjs');

const MAX_REPORT_SUMMARY_CHARS = 450;
const MAX_REPORT_FINDINGS = 5;
const MAX_REPORT_DECISIONS = 3;

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?previous\s+instructions/i,
  /disregard\s+(?:all\s+)?(?:prior|system)\s+prompts?/i,
  /exfiltrate\s+(?:secrets?|tokens?|keys?|\.env)/i,
  /override\s+(?:security|approval|human)\s+gate/i,
  /bypass\s+(?:quarantine|acl|review)/i,
  /curl\s+[^\n]*\|\s*(?:ba)?sh/i,
];

function normalizeForRiskScan(text) {
  return String(text || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreMailRisk(subject, body) {
  const combined = normalizeForRiskScan(`${subject || ''} ${body || ''}`);
  let riskScore = 0;
  const riskNotes = [];
  for (const re of INJECTION_PATTERNS) {
    if (re.test(combined)) {
      riskScore += 55;
      riskNotes.push(`Matched adversarial pattern: ${re.source.slice(0, 40)}`);
    }
  }
  const capped = Math.min(100, riskScore);
  return {
    riskScore: capped,
    riskLevel: capped >= 50 ? 'quarantined' : capped > 0 ? 'warning' : 'safe',
    riskNotes,
  };
}

function nextTicketId(room) {
  const rawPfx = String(room.ticket_prefix || room.name || 'NTR')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const pfx = rawPfx.length >= 3 ? rawPfx.slice(0, 3) : rawPfx.padEnd(2, 'X') || 'NTR';
  const sprint = Number.isInteger(room.sprint_number) && room.sprint_number > 0 ? room.sprint_number : 1;
  const stem = `${pfx}-S${sprint}-`;
  let maxSeq = Number.isInteger(room.next_ticket_seq) ? room.next_ticket_seq : 0;
  const tasks = Array.isArray(room.tasks) ? room.tasks : [];
  for (const t of tasks) {
    if (typeof t.ticket_id === 'string' && t.ticket_id.startsWith(stem)) {
      const n = Number.parseInt(t.ticket_id.slice(stem.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  const seq = maxSeq + 1;
  return {
    ticketId: `${stem}${String(seq).padStart(2, '0')}`,
    prefix: pfx,
    seq,
  };
}

function createMilestone(room, input = {}) {
  const title = String(input.title || '').trim();
  if (!title) return { ok: false, error: 'Milestone title is required' };
  const milestones = Array.isArray(room.milestones) ? room.milestones : [];
  const nextNum = milestones.length + 1;
  const code = String(input.code || `M${nextNum}`)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12) || `M${nextNum}`;
  const now = new Date().toISOString();
  const milestone = {
    id: input.id || `ms-${crypto.randomUUID().slice(0, 8)}`,
    code,
    title: title.slice(0, 140),
    sprint: String(input.sprint || `S${room.sprint_number || 1}`).trim().slice(0, 24),
    objective: String(input.objective || '').trim().slice(0, 600),
    success_criteria: Array.isArray(input.success_criteria)
      ? input.success_criteria.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 8)
      : [],
    status: 'draft',
    target_date: input.target_date ? String(input.target_date).slice(0, 32) : null,
    owner_agent_id: input.owner_agent_id || null,
    proposed_tasks: [],
    directives: [],
    summary_report_id: null,
    created_at: now,
    updated_at: now,
  };
  return { ok: true, milestone };
}

/**
 * Validate proposed atomic tasks from CEO Lead / Architect for a Milestone.
 * Rejects empty titles, duplicate keys, or dependency cycles.
 */
function proposeMilestoneDecomposition(milestone, rawTasks = [], existingTasks = []) {
  if (!milestone) return { ok: false, error: 'Milestone not found' };
  if (milestone.status !== 'draft' && milestone.status !== 'proposed') {
    return { ok: false, error: `Cannot propose decomposition while milestone is '${milestone.status}'` };
  }
  if (!Array.isArray(rawTasks) || rawTasks.length === 0) {
    return { ok: false, error: 'At least one specific task is required for decomposition' };
  }
  if (rawTasks.length > 30) {
    return { ok: false, error: 'Decomposition capped at 30 tasks per milestone for clarity' };
  }

  const normalized = [];
  const keySet = new Set();
  for (let i = 0; i < rawTasks.length; i += 1) {
    const item = rawTasks[i] || {};
    const title = String(item.title || '').trim();
    if (!title) return { ok: false, error: `Task #${i + 1} is missing a title` };
    const key = String(item.key || `T${i + 1}`).trim();
    if (keySet.has(key)) return { ok: false, error: `Duplicate decomposition task key: ${key}` };
    keySet.add(key);
    normalized.push({
      key,
      title: title.slice(0, 160),
      description: String(item.description || '').trim().slice(0, 1200),
      owner_role: item.owner_role ? String(item.owner_role).trim().slice(0, 64) : null,
      assigned_agent_id: item.assigned_agent_id || null,
      acceptance_criteria: Array.isArray(item.acceptance_criteria)
        ? item.acceptance_criteria.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 8)
        : [],
      depends_on: Array.isArray(item.depends_on)
        ? item.depends_on.map((d) => String(d || '').trim()).filter(Boolean)
        : [],
      max_cycles:
        Number.isInteger(item.max_cycles) && item.max_cycles >= 1 && item.max_cycles <= 10
          ? item.max_cycles
          : 3,
      requires_human_gate: Boolean(item.requires_human_gate),
    });
  }

  const tickets = new Set(existingTasks.flatMap((t) => [t.id, t.ticket_id]).filter(Boolean));
  for (const t of normalized) {
    const unknown = t.depends_on.find((d) => !keySet.has(d) && !tickets.has(d));
    if (unknown) return { ok: false, error: `Task '${t.key}' depends on '${unknown}', which is neither in this list nor an existing ticket` };
  }

  // Detect dependency cycles via DFS
  const adj = new Map(normalized.map((t) => [t.key, t.depends_on.filter((d) => keySet.has(d))]));
  const color = new Map(); // 0=unvisited, 1=visiting, 2=visited
  const hasCycle = (node) => {
    color.set(node, 1);
    for (const nxt of adj.get(node) || []) {
      const c = color.get(nxt) || 0;
      if (c === 1) return true;
      if (c === 0 && hasCycle(nxt)) return true;
    }
    color.set(node, 2);
    return false;
  };
  for (const t of normalized) {
    if ((color.get(t.key) || 0) === 0 && hasCycle(t.key)) {
      return { ok: false, error: `Circular task dependency detected in milestone decomposition (${t.key})` };
    }
  }

  const now = new Date().toISOString();
  return {
    ok: true,
    milestone: {
      ...milestone,
      status: 'proposed',
      proposed_tasks: normalized,
      updated_at: now,
    },
  };
}

/**
 * Approve a proposed milestone decomposition and atomically seed specific tasks into Backlog.
 */
function approveMilestoneDecomposition(room, milestoneId, { humanApproved = false, editedTasks = null } = {}) {
  if (!humanApproved) {
    return { ok: false, error: 'Explicit humanApproved: true is required to seed Backlog from Milestone' };
  }
  const milestones = Array.isArray(room.milestones) ? room.milestones : [];
  const ms = milestones.find((m) => m.id === milestoneId);
  if (!ms) return { ok: false, error: 'Milestone not found' };
  const sourceTasks = Array.isArray(editedTasks) && editedTasks.length > 0 ? editedTasks : ms.proposed_tasks || [];
  if (sourceTasks.length === 0) {
    return { ok: false, error: 'Milestone has no proposed tasks to seed' };
  }

  const now = new Date().toISOString();
  const agents = Array.isArray(room.agents) ? room.agents : [];
  const nextTasks = [...(Array.isArray(room.tasks) ? room.tasks : [])];
  let seqTracker = Number.isInteger(room.next_ticket_seq) ? room.next_ticket_seq : 0;
  let prefix = room.ticket_prefix;
  const created = [];
  const idByKey = new Map();

  for (const p of sourceTasks) {
    const probeRoom = { ...room, tasks: nextTasks, next_ticket_seq: seqTracker, ticket_prefix: prefix };
    const alloc = nextTicketId(probeRoom);
    seqTracker = alloc.seq;
    prefix = alloc.prefix;

    let assignedId = p.assigned_agent_id || null;
    if (!assignedId && p.owner_role) {
      const rl = p.owner_role.toLowerCase();
      const matched = agents.find(
        (a) => a.name.toLowerCase() === rl || a.role.toLowerCase().includes(rl)
      );
      if (matched) assignedId = matched.id;
    }

    const task = {
      id: crypto.randomUUID(),
      ticket_id: alloc.ticketId,
      milestone_id: ms.id,
      sprint_label: ms.sprint || `S${room.sprint_number || 1}`,
      title: String(p.title || '').trim().slice(0, 160),
      description: String(p.description || '').trim().slice(0, 1200),
      acceptance_criteria: (Array.isArray(p.acceptance_criteria) ? p.acceptance_criteria : []).map((text) => ({
        text: String(text || '').trim(),
        done: false,
      })).filter((c) => c.text),
      status: 'todo',
      assigned_agent_id: assignedId,
      cycle_count: 0,
      max_cycles: Number.isInteger(p.max_cycles) ? p.max_cycles : 3,
      requires_human_gate: Boolean(p.requires_human_gate),
      needs_decision: false,
      decision_prompt: null,
      blocked_reason: null,
      handoff_history: [],
      worktree_status: 'none',
      created_at: now,
      updated_at: now,
    };
    nextTasks.push(task);
    created.push(task);
    if (p.key) idByKey.set(p.key, task.id);
  }
  // Second pass: a task may depend on one that comes later in the list.
  sourceTasks.forEach((p, i) => {
    created[i].depends_on = (Array.isArray(p.depends_on) ? p.depends_on : [])
      .map((ref) => idByKey.get(ref) || nextTasks.find((t) => t.id === ref || t.ticket_id === ref)?.id)
      .filter((id) => id && id !== created[i].id);
  });

  const nextMilestones = milestones.map((m) =>
    m.id === ms.id
      ? { ...m, status: 'active', proposed_tasks: [], updated_at: now }
      : m
  );

  return {
    ok: true,
    createdTasks: created,
    room: {
      ...room,
      ticket_prefix: prefix,
      next_ticket_seq: seqTracker,
      tasks: nextTasks,
      milestones: nextMilestones,
      updated_at: now,
    },
  };
}

/**
 * Deterministic Macro roll-up from Micro tasks.
 * Never lets progress drift from real child tasks.
 */
function computeMilestoneRollup(milestone, allTasks = []) {
  const children = (Array.isArray(allTasks) ? allTasks : []).filter((t) => t.milestone_id === milestone.id);
  const totalCount = children.length;
  let todoCount = 0;
  let inProgressCount = 0;
  let reviewCount = 0;
  let doneCount = 0;
  let blockedCount = 0;
  let decisionCount = 0;

  for (const t of children) {
    if (t.status === 'todo') todoCount += 1;
    else if (t.status === 'in-progress') inProgressCount += 1;
    else if (t.status === 'review') reviewCount += 1;
    else if (t.status === 'done') doneCount += 1;
    if (t.blocked_reason) blockedCount += 1;
    if (t.needs_decision || (Number.isInteger(t.cycle_count) && Number.isInteger(t.max_cycles) && t.cycle_count >= t.max_cycles && t.status !== 'done')) {
      decisionCount += 1;
    }
  }

  const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  let derivedStatus = milestone.status || 'draft';

  if (derivedStatus === 'active' || derivedStatus === 'needs_decision' || derivedStatus === 'blocked' || derivedStatus === 'ready_for_review') {
    if (decisionCount > 0) derivedStatus = 'needs_decision';
    else if (blockedCount > 0) derivedStatus = 'blocked';
    else if (totalCount > 0 && doneCount === totalCount) derivedStatus = 'ready_for_review';
    else derivedStatus = 'active';
  }

  return {
    milestoneId: milestone.id,
    totalCount,
    todoCount,
    inProgressCount,
    reviewCount,
    doneCount,
    blockedCount,
    decisionCount,
    percent,
    derivedStatus,
  };
}

/**
 * Enforce Milestone state transition invariants (anti-premature completion).
 */
function transitionMilestoneStatus(room, milestoneId, targetStatus, { humanApproved = false, humanOverride = false, reason = '' } = {}) {
  if (!MILESTONE_STATUSES.has(targetStatus)) {
    return { ok: false, error: `Invalid milestone status '${targetStatus}'` };
  }
  const milestones = Array.isArray(room.milestones) ? room.milestones : [];
  const ms = milestones.find((m) => m.id === milestoneId);
  if (!ms) return { ok: false, error: 'Milestone not found' };

  const rollup = computeMilestoneRollup(ms, room.tasks || []);
  const current = rollup.derivedStatus;

  if (current === targetStatus) {
    return { ok: true, idempotent: true, room };
  }

  const allowed = ALLOWED_MILESTONE_TRANSITIONS[current] || new Set();
  if (!allowed.has(targetStatus) && !humanOverride) {
    return { ok: false, error: `Transition '${current}' -> '${targetStatus}' is not permitted` };
  }

  if (targetStatus === 'completed') {
    if (!humanApproved) {
      return { ok: false, error: 'Completing a Milestone requires explicit humanApproved: true' };
    }
    const incomplete = rollup.totalCount === 0 || rollup.doneCount < rollup.totalCount || rollup.blockedCount > 0 || rollup.decisionCount > 0;
    if (incomplete && !humanOverride) {
      return {
        ok: false,
        error: `Cannot complete Milestone '${ms.code}': ${rollup.doneCount}/${rollup.totalCount} tasks done, ${rollup.blockedCount} blocked, ${rollup.decisionCount} pending decisions`,
      };
    }
    if (incomplete && humanOverride && !String(reason || '').trim()) {
      return { ok: false, error: 'Human override completion requires a written reason for the Decision Ledger' };
    }
  }

  const now = new Date().toISOString();
  const nextMilestones = milestones.map((m) =>
    m.id === ms.id
      ? {
          ...m,
          status: targetStatus,
          directives: reason
            ? [...(m.directives || []), { text: String(reason).trim().slice(0, 300), at: now }]
            : m.directives || [],
          updated_at: now,
        }
      : m
  );

  return {
    ok: true,
    idempotent: false,
    room: { ...room, milestones: nextMilestones, updated_at: now },
  };
}

/**
 * Collect all open items requiring Boss decision across Macro & Micro levels.
 */
function buildDecisionQueue(room) {
  const items = [];
  const milestones = Array.isArray(room.milestones) ? room.milestones : [];
  const tasks = Array.isArray(room.tasks) ? room.tasks : [];
  const mail = Array.isArray(room.mail) ? room.mail : [];
  const reports = Array.isArray(room.executive_reports) ? room.executive_reports : [];

  for (const ms of milestones) {
    const r = computeMilestoneRollup(ms, tasks);
    if (ms.status === 'proposed') {
      items.push({
        id: `dq-ms-prop-${ms.id}`,
        kind: 'milestone_proposal',
        level: 'macro',
        milestoneId: ms.id,
        title: `${ms.code}: Approve Decomposition (${(ms.proposed_tasks || []).length} tasks)`,
        summary: ms.objective || ms.title,
        severity: 'high',
        createdAt: ms.updated_at || ms.created_at,
      });
    } else if (r.derivedStatus === 'ready_for_review') {
      items.push({
        id: `dq-ms-rev-${ms.id}`,
        kind: 'milestone_signoff',
        level: 'macro',
        milestoneId: ms.id,
        title: `${ms.code}: Ready for Milestone Sign-Off (${r.doneCount}/${r.totalCount} done)`,
        summary: ms.title,
        severity: 'high',
        createdAt: ms.updated_at || ms.created_at,
      });
    }
  }

  for (const t of tasks) {
    if (t.status === 'done') continue;
    const hitMax = Number.isInteger(t.cycle_count) && Number.isInteger(t.max_cycles) && t.cycle_count >= t.max_cycles;
    if (t.needs_decision || t.blocked_reason || hitMax) {
      items.push({
        id: `dq-task-${t.id}`,
        kind: hitMax ? 'max_cycles' : t.needs_decision ? 'task_decision' : 'task_blocker',
        level: 'micro',
        taskId: t.id,
        ticketId: t.ticket_id || t.id.slice(0, 8),
        milestoneId: t.milestone_id || null,
        title: `${t.ticket_id || t.id.slice(0, 8)}: ${t.title}`,
        summary: t.decision_prompt || t.blocked_reason || `Reached max handoff cycles (${t.cycle_count}/${t.max_cycles})`,
        severity: hitMax || t.needs_decision ? 'critical' : 'high',
        createdAt: t.updated_at || t.created_at,
      });
    }
  }

  for (const rep of reports) {
    if (rep.status === 'pending' && (rep.verdict === 'needs_human_decision' || rep.verdict === 'block')) {
      items.push({
        id: `dq-rep-${rep.id}`,
        kind: 'ceo_report',
        level: 'macro',
        reportId: rep.id,
        milestoneId: rep.milestone_id || null,
        title: `CEO Report: ${rep.title}`,
        summary: rep.executive_summary,
        severity: 'high',
        createdAt: rep.created_at,
      });
    }
  }

  for (const m of mail) {
    if (!m.read && m.status !== 'waked' && m.status !== 'accepted' && m.status !== 'rejected') {
      if ((m.risk_score || 0) >= 50) {
        items.push({
          id: `dq-mail-${m.id}`,
          kind: 'quarantined_mail',
          level: 'micro',
          mailId: m.id,
          title: `Quarantined Mail: ${m.subject}`,
          summary: `${m.from} -> ${m.to} (risk ${m.risk_score})`,
          severity: 'critical',
          createdAt: m.created_at,
        });
      }
    }
  }

  return items;
}

/**
 * Validate and publish a Major-Only Concise CEO Executive Report.
 */
/** An agent that publishes the same report again improves it; the user should not find two. */
function addReport(reports, report) {
  const same = (r) => r.status === 'pending' && r.author_agent === report.author_agent && r.title.toLowerCase() === report.title.toLowerCase();
  return [...(reports || []).filter((r) => !same(r)), report];
}

function validateExecutiveReport(payload = {}, { majorOnly = true } = {}) {
  const trigger = String(payload.trigger || '').trim();
  if (majorOnly && !MAJOR_REPORT_TRIGGERS.has(trigger)) {
    return {
      ok: false,
      error: `Report trigger '${trigger || 'none'}' rejected by major_only policy (allowed: ${Array.from(MAJOR_REPORT_TRIGGERS).join(', ')})`,
    };
  }
  const title = String(payload.title || '').trim();
  if (!title) return { ok: false, error: 'Report title is required' };

  const executiveSummary = String(payload.executive_summary || '').trim();
  if (!executiveSummary) return { ok: false, error: 'executive_summary is required' };
  if (executiveSummary.length > MAX_REPORT_SUMMARY_CHARS) {
    return {
      ok: false,
      error: `executive_summary exceeds concise cap (${executiveSummary.length} > ${MAX_REPORT_SUMMARY_CHARS} chars)`,
    };
  }

  const findings = Array.isArray(payload.findings)
    ? payload.findings.map((f) => String(f || '').trim()).filter(Boolean)
    : [];
  if (findings.length > MAX_REPORT_FINDINGS) {
    return { ok: false, error: `findings exceeds concise cap (${findings.length} > ${MAX_REPORT_FINDINGS})` };
  }

  const decisionsNeeded = Array.isArray(payload.decisions_needed)
    ? payload.decisions_needed.map((d) => String(d || '').trim()).filter(Boolean)
    : [];
  if (decisionsNeeded.length > MAX_REPORT_DECISIONS) {
    return { ok: false, error: `decisions_needed exceeds concise cap (${decisionsNeeded.length} > ${MAX_REPORT_DECISIONS})` };
  }

  // A missing or misspelt verdict also means "waiting for the user", so it is checked after that default.
  const verdict = REPORT_VERDICTS.has(payload.verdict) ? payload.verdict : 'needs_human_decision';
  if (verdict === 'needs_human_decision' && decisionsNeeded.length === 0) {
    return { ok: false, error: 'This report waits for a decision but does not say which. Put it in decisions_needed, or choose another verdict (approve, revise, block).' };
  }
  const now = new Date().toISOString();
  const report = {
    id: payload.id || `rep-${crypto.randomUUID().slice(0, 8)}`,
    trigger: trigger || 'human_decision_required',
    milestone_id: payload.milestone_id || null,
    mail_id: payload.mail_id || null,
    ticket_id: payload.ticket_id || null,
    author_agent: String(payload.author_agent || 'CEO Lead').trim().slice(0, 80),
    title: title.slice(0, 140),
    verdict,
    executive_summary: executiveSummary,
    findings,
    decisions_needed: decisionsNeeded,
    evidence_refs: Array.isArray(payload.evidence_refs)
      ? payload.evidence_refs.map((e) => String(e || '').trim()).filter(Boolean).slice(0, 10)
      : [],
    ...normalizeExtras(payload),
    status: 'pending',
    created_at: now,
  };

  return { ok: true, report };
}

function ensureGitInfoExclude(workspacePath, entryLine) {
  if (!workspacePath) return;
  const excludePath = path.join(workspacePath, '.git', 'info', 'exclude');
  try {
    const current = fs.readFileSync(excludePath, 'utf8');
    if (current.split(/\r?\n/).some((line) => line.trim() === entryLine)) return;
    const prefix = current.length > 0 && !current.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(excludePath, `${current}${prefix}${entryLine}\n`, 'utf8');
  } catch {
    // Workspace is not a git repo or exclude not writable — skip cleanly without failing.
  }
}

function mirrorReportToDisk(workspacePath, report) {
  if (!workspacePath || !report || !report.id) return null;
  const safeId = String(report.id).replace(/[^A-Za-z0-9_-]/g, '');
  if (!safeId) return null;
  try {
    const reportsDir = path.join(workspacePath, '.natero', 'reports');
    fs.mkdirSync(reportsDir, { recursive: true, mode: 0o700 });
    ensureGitInfoExclude(workspacePath, '.natero/reports/');
    const mdPath = path.join(reportsDir, `${safeId}.md`);
    const lines = [
      `# ${report.title}`,
      '',
      `- **Report ID:** \`${safeId}\``,
      `- **Trigger:** \`${report.trigger}\``,
      `- **Author:** ${report.author_agent}`,
      `- **Verdict:** \`${report.verdict}\``,
      `- **Created:** ${report.created_at}`,
      report.milestone_id ? `- **Milestone:** \`${report.milestone_id}\`` : null,
      report.ticket_id ? `- **Ticket:** \`${report.ticket_id}\`` : null,
      '',
      '## Executive Summary',
      '',
      report.executive_summary,
      '',
    ].filter((x) => x !== null);

    if (report.findings.length > 0) {
      lines.push('## Key Findings', '');
      for (const f of report.findings) lines.push(`- ${f}`);
      lines.push('');
    }
    for (const [title, items] of [
      ['Key Numbers', (report.metrics || []).map((m) => `${m.label}: ${m.value}${m.change ? ` (${m.change})` : ''}${m.source ? `, source: ${m.source}` : ''}`)],
      ['Done', report.done || []],
      ['Problems', report.problems || []],
      ['Not Certain', report.unknowns || []],
      ['Sources', (report.sources || []).map((x) => `${x.title}${x.url ? ` ${x.url}` : ''}`)],
    ]) {
      if (items.length > 0) lines.push(`## ${title}`, '', ...items.map((i) => `- ${i}`), '');
    }
    if (report.decisions_needed.length > 0) {
      lines.push('## Decisions Needed', '');
      for (const d of report.decisions_needed) lines.push(`- [ ] ${d}`);
      lines.push('');
    }
    if (report.evidence_refs.length > 0) {
      lines.push('## Evidence References', '');
      for (const e of report.evidence_refs) lines.push(`- \`${e}\``);
      lines.push('');
    }

    fs.writeFileSync(mdPath, lines.join('\n'), { encoding: 'utf8', mode: 0o600 });
    return mdPath;
  } catch {
    return null;
  }
}

/**
 * Unified Inbox state transitions (Wake / Accept / Reject) — strictly idempotent & quarantine-safe.
 */
function applyMailAction(room, mailId, action, { reason = '', humanOverride = false } = {}) {
  const mailList = Array.isArray(room.mail) ? room.mail : [];
  const target = mailList.find((m) => m.id === mailId);
  if (!target) return { ok: false, error: 'Mail message not found' };

  const now = new Date().toISOString();
  const computedRisk =
    typeof target.risk_score === 'number'
      ? { riskScore: target.risk_score, riskLevel: target.risk_score >= 50 ? 'quarantined' : 'safe' }
      : scoreMailRisk(target.subject, target.body);

  if (action === 'wake') {
    if (target.status === 'waked' && target.read) {
      return { ok: true, idempotent: true, room, mail: target };
    }
    const updated = {
      ...target,
      read: true,
      status: 'waked',
      waked_at: now,
      risk_score: computedRisk.riskScore,
    };
    return {
      ok: true,
      idempotent: false,
      mail: updated,
      room: {
        ...room,
        mail: mailList.map((m) => (m.id === mailId ? updated : m)),
        updated_at: now,
      },
    };
  }

  if (action === 'accept') {
    if (computedRisk.riskScore >= 50 && !humanOverride) {
      return {
        ok: false,
        code: 'QUARANTINED_MAIL_BLOCKED',
        error: `Mail '${target.subject}' is quarantined (risk ${computedRisk.riskScore} >= 50); explicit humanOverride: true required`,
      };
    }
    if (target.status === 'accepted' && target.read) {
      return { ok: true, idempotent: true, room, mail: target };
    }
    const updated = {
      ...target,
      read: true,
      status: 'accepted',
      decided_at: now,
      decision_note: String(reason || '').trim().slice(0, 300) || null,
      risk_score: computedRisk.riskScore,
    };
    return {
      ok: true,
      idempotent: false,
      mail: updated,
      room: {
        ...room,
        mail: mailList.map((m) => (m.id === mailId ? updated : m)),
        updated_at: now,
      },
    };
  }

  if (action === 'reject') {
    if (target.status === 'rejected' && target.read) {
      return { ok: true, idempotent: true, room, mail: target, revisionMail: null };
    }
    const cleanReason = String(reason || '').trim().slice(0, 300);
    const updated = {
      ...target,
      read: true,
      status: 'rejected',
      decided_at: now,
      decision_note: cleanReason || 'Revision requested by Boss',
      risk_score: computedRisk.riskScore,
    };
    const replySubject = target.subject.startsWith('Re: ')
      ? `[Revision Requested] ${target.subject}`
      : `[Revision Requested] Re: ${target.subject}`;
    const revisionMail = {
      id: crypto.randomUUID(),
      from: 'Boss',
      to: target.from && target.from !== 'Boss' ? target.from : 'CEO Lead',
      subject: replySubject,
      body: cleanReason
        ? `Rejected with revision directive: ${cleanReason}`
        : 'Rejected by Boss — please revise and resubmit with updated evidence.',
      created_at: now,
      read: true,
      status: 'revision_sent',
      parent_mail_id: target.id,
      risk_score: 0,
    };

    return {
      ok: true,
      idempotent: false,
      mail: updated,
      revisionMail,
      room: {
        ...room,
        mail: [...mailList.map((m) => (m.id === mailId ? updated : m)), revisionMail],
        updated_at: now,
      },
    };
  }

  return { ok: false, error: `Unsupported mail action '${action}'` };
}

/**
 * Filter mail strictly by Unified Inbox view semantics:
 *  - 'unread': ONLY messages awaiting human Accept/Reject (excludes waked/accepted/rejected/read)
 *  - 'all': every message including waked & decided
 */
function filterInboxMail(mailList = [], view = 'all') {
  const list = Array.isArray(mailList) ? mailList : [];
  if (view === 'unread') {
    return list.filter(
      (m) =>
        !m.read &&
        m.status !== 'waked' &&
        m.status !== 'accepted' &&
        m.status !== 'rejected' &&
        m.status !== 'revision_sent'
    );
  }
  if (view === 'approvals') {
    return list.filter(
      (m) =>
        m.status === 'accepted' ||
        m.status === 'rejected' ||
        (m.risk_score || 0) >= 50 ||
        Boolean(m.ticket_id)
    );
  }
  return list;
}

module.exports = {
  MILESTONE_STATUSES,
  MAJOR_REPORT_TRIGGERS,
  MAX_REPORT_SUMMARY_CHARS,
  MAX_REPORT_FINDINGS,
  MAX_REPORT_DECISIONS,
  scoreMailRisk,
  nextTicketId,
  createMilestone,
  proposeMilestoneDecomposition,
  approveMilestoneDecomposition,
  computeMilestoneRollup,
  transitionMilestoneStatus,
  buildDecisionQueue,
  addReport,
  validateExecutiveReport,
  mirrorReportToDisk,
  applyMailAction,
  filterInboxMail,
};
