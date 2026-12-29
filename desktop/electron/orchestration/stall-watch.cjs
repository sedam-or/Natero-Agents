'use strict';

/**
 * No ticket may go quiet without anybody knowing. When the agent that has the ticket stopped
 * without recording a result, it is reminded once. If nothing happens then, the user is told who
 * stopped and since when. Natero never starts new work here, so it cannot create a loop.
 */

const { openChecks, checkersFor, CHECKS } = require('./divisions.cjs');

const REMIND_AFTER_MS = 90_000;
const REPORT_AFTER_MS = 180_000;

/** The agent whose turn it is: the receiver of the last handoff while checks are open, else the owner. */
function holderOf(room, task) {
  const byName = (n) => (room.agents || []).find((a) => a.name.toLowerCase() === String(n || '').toLowerCase());
  const last = (task.handoff_history || []).filter((h) => h.status !== 'quarantined').at(-1);
  const failedAfter = last && (task.checks || []).some((c) => c.status === 'failed' && c.at > last.timestamp);
  const open = openChecks(task);
  if (last && !failedAfter && open.length) {
    const receiver = byName(last.toAgent);
    const didTheirs = receiver && (task.checks || []).some((c) => c.status === 'passed' && c.by_id === receiver.id && c.at > last.timestamp);
    const next = checkersFor(room, task, open[0].id);
    return didTheirs && !next.some((a) => a.id === receiver.id) ? next[0] || null : receiver || null;
  }
  return (room.agents || []).find((a) => a.id === task.assigned_agent_id) || null;
}

function reminder(room, task, agent) {
  const mine = openChecks(task).filter((c) => checkersFor(room, task, c.id).some((a) => a.id === agent.id));
  const label = task.ticket_id || task.id;
  if (mine.length) {
    return `[Natero] ${label} still waits for you. Record the result now with the Natero tool tasks_check: ticket "${label}", check "${mine[0].id}" (${CHECKS[mine[0].id].label}), verdict "pass" with evidence, or "fail" with a note. A note on the ticket does not count.`;
  }
  const open = openChecks(task);
  return open.length
    ? `[Natero] ${label} is still open. If your part is finished, hand it over with tasks_handoff to ${checkersFor(room, task, open[0].id).map((a) => a.name).join(' or ') || 'the user'} for the ${CHECKS[open[0].id].label} check. If not, continue, or say with tasks_update what blocks you.`
    : `[Natero] ${label} is still in progress and you stopped. Continue, move it to review with tasks_move, or say with tasks_update what blocks you.`;
}

/**
 * @param quietSince (agentId) => ms since the agent last did something, or null when it is not waiting
 * @param memory Map kept by the caller between rounds
 */
function check(room, { quietSince, memory, now = Date.now() }) {
  const out = [];
  const asked = new Set((room.approvals || []).filter((a) => a.status === 'pending').map((a) => a.agentId));
  for (const task of room.tasks || []) {
    if (task.status !== 'in-progress' || task.blocked_reason || task.needs_decision) continue;
    const agent = holderOf(room, task);
    if (!agent || asked.has(agent.id)) continue;
    const quiet = quietSince(agent.id);
    if (quiet === null || quiet < REMIND_AFTER_MS || now - Date.parse(task.updated_at || 0) < REMIND_AFTER_MS) continue;
    // An agent works on one thing at a time; another ticket of its own may be the active one.
    const newer = room.tasks.some((t) => t !== task && t.status === 'in-progress' && holderOf(room, t)?.id === agent.id && t.updated_at > task.updated_at);
    if (newer) continue;
    const key = `${task.id}\0${agent.id}\0${task.updated_at}`;
    const reminded = memory.get(key);
    if (!reminded) {
      memory.set(key, now);
      out.push({ kind: 'remind', task, agent, text: reminder(room, task, agent) });
    } else if (now - reminded >= REPORT_AFTER_MS) {
      memory.delete(key);
      out.push({ kind: 'report', task, agent, text: `${agent.name} stopped without recording a result. Read its terminal, or give the ticket to someone else.` });
    }
  }
  if (memory.size > 500) for (const k of [...memory.keys()].slice(0, 250)) memory.delete(k);
  return out;
}

module.exports = { check, holderOf, REMIND_AFTER_MS, REPORT_AFTER_MS };
