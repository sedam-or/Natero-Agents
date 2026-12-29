'use strict';

/**
 * Human approvals.
 *
 * An agent can ask, only the app window can answer. Whatever an agent writes about approval in
 * its own request is ignored. A yes covers one action by one agent, once, for a limited time.
 */

const crypto = require('crypto');

const APPROVAL_TTL_MS = 15 * 60 * 1000;
const MAX_KEPT = 50;

function sameRequest(a, b) {
  return a.kind === b.kind && a.agentId === b.agentId && a.target === b.target && a.action === b.action;
}

/** Find a usable yes, or register the question. Mutates room.approvals. */
function requestApproval(room, request, now = Date.now()) {
  const wanted = {
    kind: String(request.kind || ''),
    agentId: request.agentId || null,
    target: String(request.target || '').slice(0, 200),
    action: String(request.action || '').slice(0, 200),
  };
  const list = Array.isArray(room.approvals) ? room.approvals : [];
  const granted = list.find(
    (a) => a.status === 'approved' && sameRequest(a, wanted) && now < Date.parse(a.expires_at)
  );
  if (granted) {
    room.approvals = list.map((a) => (a.id === granted.id ? { ...a, status: 'used' } : a));
    return { approved: true, approval: granted };
  }
  const pending = list.find((a) => a.status === 'pending' && sameRequest(a, wanted));
  if (pending) return { approved: false, created: false, approval: pending };
  const approval = {
    id: crypto.randomUUID(),
    ...wanted,
    agent_name: String(request.agentName || 'Agent').slice(0, 80),
    reason: String(request.reason || '').slice(0, 600),
    ...(request.details ? { details: request.details } : {}),
    status: 'pending',
    created_at: new Date(now).toISOString(),
    expires_at: null,
  };
  room.approvals = [...list, approval].slice(-MAX_KEPT);
  return { approved: false, created: true, approval };
}

function decideApproval(room, approvalId, approve, now = Date.now()) {
  const found = (room.approvals || []).find((a) => a.id === approvalId);
  if (!found) return { ok: false, error: 'Approval request not found.' };
  if (found.status !== 'pending') return { ok: false, error: 'This request was already answered.' };
  const approval = {
    ...found,
    status: approve ? 'approved' : 'rejected',
    decided_at: new Date(now).toISOString(),
    expires_at: approve ? new Date(now + APPROVAL_TTL_MS).toISOString() : null,
  };
  room.approvals = room.approvals.map((a) => (a.id === approvalId ? approval : a));
  return { ok: true, approval };
}

module.exports = { requestApproval, decideApproval, APPROVAL_TTL_MS };
