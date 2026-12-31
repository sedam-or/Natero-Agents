import { en } from '../text/en.ts';
import type { ExecutiveReport, FailedMessage, InterruptedRun, Room, TaskItem } from '../types';
import type { AgentActivity } from './next-step.ts';

export type DecisionKind =
  | 'permission' | 'terminal' | 'quota' | 'interrupted' | 'message'
  | 'stalled' | 'check' | 'question' | 'report' | 'plan' | 'milestone'
  | 'review' | 'merge' | 'memory' | 'budget';

export interface Decision {
  /** Stable while the same thing is waiting. */
  id: string;
  kind: DecisionKind;
  /** 1: work is stopped. 2: something went wrong or needs an answer. 3: ready when you are. */
  level: 1 | 2 | 3;
  title: string;
  detail: string;
  /** When it started waiting; empty when nothing records it. */
  since: string;
  /** The approval, run, message, ticket, report, milestone or agent it is about. */
  target: string;
  /** Exact values that a yes would run. */
  values?: string;
}

export interface DecisionInput {
  activity?: Record<string, AgentActivity>;
  unmerged?: string[];
  interrupted?: InterruptedRun[];
  failedMessages?: FailedMessage[];
  limited?: Array<{ ticketId: string; reason: string }>;
}

export const ticketRef = (task: TaskItem) => task.ticket_id || task.id.slice(0, 8);

const clip = (text: string, max = 200) => (text.length > max ? `${text.slice(0, max)}…` : text);

/** Everything that waits for the user, in one list: most urgent first, then longest waiting. */
export function decisions(room: Room, input: DecisionInput = {}): Decision[] {
  const t = en.decision;
  const list: Decision[] = [];
  const add = (kind: DecisionKind, level: Decision['level'], target: string, title: string, detail: string, since = '', values?: string) =>
    list.push({ id: `${kind}:${target}`, kind, level, target, title, detail, since, ...(values ? { values } : {}) });
  const agentName = (id: string | null | undefined) => room.agents.find((a) => a.id === id)?.name || 'A removed agent';

  for (const a of room.approvals ?? []) {
    if (a.status !== 'pending') continue;
    const what = `run “${a.details?.tool ?? a.action}” on ${a.details?.connection ?? a.target}`;
    const route = a.details ? t.route(a.details.route, a.details.cost) : '';
    add('permission', 1, a.id, t.permission(a.agent_name, what), `${t.permissionDetail(a.reason)}${route}`, a.created_at, a.details?.args);
  }
  for (const agent of room.agents) {
    const state = input.activity?.[agent.id];
    if (state === 'needs-you') add('terminal', 1, agent.id, t.terminal(agent.name), t.terminalDetail);
    if (state === 'quota') add('quota', 1, agent.id, t.quota(agent.name), t.quotaDetail);
  }
  for (const run of input.interrupted ?? []) {
    add('interrupted', 1, run.runId, t.interrupted(run.ticketId), t.interruptedDetail(run.agentName, run.reason), run.lastAt);
  }
  for (const m of input.failedMessages ?? []) {
    add('message', 2, m.id, t.message(agentName(m.agentId)), `${m.error} “${clip(m.text, 160)}”`, m.createdAt);
  }
  for (const task of room.tasks) {
    const ref = ticketRef(task);
    const failed = (task.checks ?? []).find((c) => c.status === 'failed');
    if (task.status !== 'done') {
      if (task.needs_decision) add('question', 2, task.id, t.question(ref), clip(task.decision_prompt || task.title), task.updated_at);
      else if (task.blocked_reason) add('stalled', 2, task.id, t.stalled(ref), clip(task.blocked_reason), task.updated_at);
      if (failed) add('check', 2, task.id, t.failedCheck(ref, failed.id), clip(failed.note || task.title), failed.at || task.updated_at);
    }
    if (task.status === 'review' && !failed) add('review', 3, task.id, t.review(ref), task.title, task.updated_at);
    if (task.status === 'done' && !failed && input.unmerged?.includes(ref)) add('merge', 3, task.id, t.merge(ref), t.mergeDetail, task.updated_at);
  }
  for (const limit of input.limited ?? []) {
    const task = room.tasks.find((x) => ticketRef(x) === limit.ticketId);
    if (task) add('budget', 2, task.id, t.budget(limit.ticketId), limit.reason, task.updated_at);
  }
  for (const report of room.executive_reports ?? []) {
    if (report.status !== 'pending' || report.verdict !== 'needs_human_decision') continue;
    add('report', 2, report.id, t.report(report.title), clip(report.decisions_needed[0] || report.executive_summary), report.created_at);
  }
  for (const ms of room.milestones ?? []) {
    if (ms.status === 'proposed') {
      const plan = ms.proposed_tasks ?? [];
      const order = plan.map((p, i) => `${i + 1}. ${p.title}${p.owner_role ? ` (${p.owner_role})` : ''}`).join('  ');
      add('plan', 2, ms.id, t.plan(ms.code, plan.length), `${clip(ms.objective || ms.title, 120)} ${t.planSteps(clip(order, 400), plan.length)}`, ms.created_at);
    }
    else if (ms.status === 'needs_decision' || ms.status === 'blocked') add('milestone', 2, ms.id, t.milestoneStuck(ms.code), ms.title, ms.updated_at);
    else if (ms.status === 'ready_for_review') add('milestone', 3, ms.id, t.milestone(ms.code), ms.title, ms.updated_at);
  }
  const memories = room.memory_proposals ?? [];
  if (memories.length) {
    const oldest = memories.map((m) => m.created_at).sort()[0];
    add('memory', 3, 'memory', t.memory(memories.length), t.memoryDetail, oldest);
  }

  // Unknown start times are live states that are happening now, so they sort after dated ones.
  const order = (d: Decision) => d.since || '9999';
  return list.sort((a, b) => a.level - b.level || order(a).localeCompare(order(b)));
}

export interface ReportLine {
  kind: 'done' | 'problem' | 'unknown';
  text: string;
  /** What to open to see the proof. */
  evidence: { kind: 'ticket' | 'run' | 'report'; id: string };
}

const after = (at: string | null | undefined, since: string) => !since || (!!at && at > since);

/**
 * What changed since the last visit. A ticket with a failed check is a problem, whatever its
 * status says; "done" is only written for finished tickets without one.
 */
export function visitReport(room: Room, since: string, interrupted: InterruptedRun[] = []): ReportLine[] {
  const lines: ReportLine[] = [];
  for (const task of room.tasks) {
    const ref = ticketRef(task);
    const evidence = { kind: 'ticket' as const, id: task.id };
    const failed = (task.checks ?? []).find((c) => c.status === 'failed');
    if (failed && after(failed.at || task.updated_at, since)) {
      lines.push({ kind: 'problem', text: `${ref} ${task.title}: ${en.report.checkFailed(failed.id)}`, evidence });
    } else if (task.status !== 'done' && task.blocked_reason && after(task.updated_at, since)) {
      lines.push({ kind: 'problem', text: `${ref} ${task.title}: ${clip(task.blocked_reason, 120)}`, evidence });
    } else if (!failed && task.status === 'done' && after(task.updated_at, since)) {
      lines.push({ kind: 'done', text: `${ref} ${task.title}`, evidence });
    }
  }
  for (const run of interrupted) {
    for (const step of run.uncertain) {
      lines.push({ kind: 'unknown', text: `${run.ticketId}: ${step}`, evidence: { kind: 'run', id: run.runId } });
    }
  }
  const latest: ExecutiveReport | undefined = [...(room.executive_reports ?? [])].reverse().find((r) => after(r.created_at, since));
  for (const unknown of latest?.unknowns ?? []) {
    lines.push({ kind: 'unknown', text: unknown, evidence: { kind: 'report', id: latest!.id } });
  }
  return lines;
}

/** The four reasons a room can look empty, told apart (R-08). */
export function emptyReason(room: Room, running: number, lines: ReportLine[]): keyof typeof en.empty {
  if (room.tasks.length === 0 && (room.executive_reports ?? []).length === 0) return 'newProject';
  if (lines.length === 0 && !room.tasks.some((t) => t.status === 'done')) return 'noReport';
  if (running === 0) return 'idle';
  return 'noDecisions';
}

export interface DivisionState {
  id: string;
  name: string;
  group: 'technical' | 'business';
  open: number;
  agentIds: string[];
  ticketIds: string[];
  /** The most urgent thing about it, or nothing. */
  state: 'attention' | 'working' | 'open' | 'quiet';
}

const TECHNICAL = ['engineering', 'qa', 'product', 'data'];
/** The more specific divisions are tried first; Engineering matches many words. Same order as divisions.cjs. */
const ORDER = ['qa', 'legal', 'finance', 'support', 'product', 'gtm', 'data', 'engineering'];

/** The eight divisions with what is going on in each (R-05). */
export function divisionStates(
  room: Room,
  divisions: Array<{ id: string; name: string; match: string }>,
  activity: Record<string, AgentActivity> = {}
): DivisionState[] {
  const tests = ORDER.map((id) => divisions.find((d) => d.id === id)).filter((d) => !!d).map((d) => ({ id: d!.id, re: new RegExp(d!.match, 'i') }));
  const of = (text: string) => tests.find((t) => t.re.test(text))?.id;
  const agentDivision = new Map(room.agents.filter((a) => !a.coordinator).map((a) => [a.id, of(`${a.role || ''} ${a.name || ''}`)]));
  return divisions.map((d) => {
    const members = room.agents.filter((a) => agentDivision.get(a.id) === d.id);
    const tasks = room.tasks.filter(
      (t) => t.status !== 'done' && (t.division || agentDivision.get(t.assigned_agent_id || '') || of(t.title)) === d.id
    );
    const states = members.map((a) => activity[a.id]);
    const stuck = states.some((s) => s === 'needs-you' || s === 'quota') || tasks.some((t) => t.blocked_reason || t.needs_decision || t.status === 'review');
    const working = states.some((s) => s === 'working' || s === 'starting');
    return {
      id: d.id,
      name: d.name,
      group: TECHNICAL.includes(d.id) ? 'technical' : 'business',
      open: tasks.length,
      agentIds: members.map((a) => a.id),
      ticketIds: tasks.map((t) => t.id),
      state: stuck ? 'attention' : working ? 'working' : tasks.length ? 'open' : 'quiet',
    };
  });
}
