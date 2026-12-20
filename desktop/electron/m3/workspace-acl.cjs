'use strict';

/**
 * Natero M3 — Cross-Workspace Capability ACLs & Handoff Contracts (#15)
 * Default-deny cross-workspace capability enforcement with idempotent,
 * prompt-injection-scanned HandoffContract envelopes and CEO/human approval gates.
 */

const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const {
  isPlainObject,
  requireNonEmptyString,
  IDEMPOTENCY_KEY_RE,
} = require('../core/validation.cjs');
const { wrapUntrustedEnvelope } = require('../security/prompt-injection.cjs');
const { createIdempotencyStore } = require('../security/idempotency.cjs');

const CAPABILITIES = Object.freeze([
  'memory:read',
  'memory:write',
  'tasks:read',
  'tasks:write',
  'agents:list',
  'agents:delegate',
  'mail:send',
  'handoff:request',
  'artifacts:read',
]);

const CAPABILITY_SET = new Set(CAPABILITIES);

const HANDOFF_STATUSES = Object.freeze([
  'pending_approval',
  'approved',
  'rejected',
  'dispatched',
  'completed',
  'quarantined',
  'expired',
]);

const DEFAULT_HANDOFF_TTL_MS = 24 * 60 * 60 * 1000;
const QUARANTINE_RISK_THRESHOLD = 50;

function createAclRule(input = {}) {
  if (!isPlainObject(input)) {
    return err('VALIDATION_ERROR', 'ACL rule must be an object');
  }
  const srcRes = requireNonEmptyString(input.sourceWorkspaceId, 'sourceWorkspaceId', 128);
  if (!srcRes.ok) return srcRes;
  const dstRes = requireNonEmptyString(input.targetWorkspaceId, 'targetWorkspaceId', 128);
  if (!dstRes.ok) return dstRes;

  if (!Array.isArray(input.capabilities) || input.capabilities.length === 0) {
    return err('VALIDATION_ERROR', 'ACL rule must list at least one capability');
  }

  const normalizedCaps = [];
  for (const rawCap of input.capabilities) {
    const cap = String(rawCap || '').trim();
    if (cap === '*' || !CAPABILITY_SET.has(cap)) {
      return err('INVALID_CAPABILITY', `Disallowed or unknown ACL capability: "${cap}"`);
    }
    if (!normalizedCaps.includes(cap)) normalizedCaps.push(cap);
  }

  let expiresAt = null;
  if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt !== '') {
    const parsedMs = Date.parse(input.expiresAt);
    if (!Number.isFinite(parsedMs)) {
      return err('VALIDATION_ERROR', 'expiresAt must be a valid ISO timestamp');
    }
    expiresAt = new Date(parsedMs).toISOString();
  }

  const id =
    typeof input.id === 'string' && input.id.trim()
      ? input.id.trim()
      : `acl-${crypto.randomUUID()}`;

  return ok({
    id,
    sourceWorkspaceId: srcRes.value,
    targetWorkspaceId: dstRes.value,
    capabilities: normalizedCaps,
    allowed: input.allowed !== false,
    requiresCeoApproval: input.requiresCeoApproval !== false,
    expiresAt,
  });
}

function evaluateAcl({
  rules = [],
  sourceWorkspaceId,
  targetWorkspaceId,
  capability,
  nowMs = Date.now(),
} = {}) {
  const src = typeof sourceWorkspaceId === 'string' ? sourceWorkspaceId.trim() : '';
  const dst = typeof targetWorkspaceId === 'string' ? targetWorkspaceId.trim() : '';
  const cap = typeof capability === 'string' ? capability.trim() : '';

  if (!src || !dst) {
    return { allowed: false, reason: 'Missing source or target workspaceId', requiresCeoApproval: true, matchedRuleId: null };
  }
  if (!CAPABILITY_SET.has(cap)) {
    return { allowed: false, reason: `Unknown capability "${cap}"`, requiresCeoApproval: true, matchedRuleId: null };
  }
  if (src === dst) {
    return { allowed: true, reason: 'Same-workspace capability', requiresCeoApproval: false, matchedRuleId: null };
  }

  const list = Array.isArray(rules) ? rules : [];
  let matchingAllow = null;

  for (const rule of list) {
    if (!isPlainObject(rule)) continue;
    if (rule.sourceWorkspaceId !== src || rule.targetWorkspaceId !== dst) continue;
    if (!Array.isArray(rule.capabilities) || !rule.capabilities.includes(cap)) continue;
    if (rule.expiresAt) {
      const expMs = Date.parse(rule.expiresAt);
      if (Number.isFinite(expMs) && nowMs > expMs) continue;
    }
    // Explicit deny always beats allow
    if (rule.allowed === false) {
      return {
        allowed: false,
        reason: `Explicitly denied by ACL rule ${rule.id || '(unnamed)'}`,
        requiresCeoApproval: true,
        matchedRuleId: rule.id || null,
      };
    }
    if (!matchingAllow) {
      matchingAllow = rule;
    }
  }

  if (matchingAllow) {
    return {
      allowed: true,
      reason: `Allowed by ACL rule ${matchingAllow.id || '(unnamed)'}`,
      requiresCeoApproval: matchingAllow.requiresCeoApproval !== false,
      matchedRuleId: matchingAllow.id || null,
    };
  }

  return {
    allowed: false,
    reason: `Denied by default: no ACL rule grants "${cap}" from "${src}" to "${dst}"`,
    requiresCeoApproval: true,
    matchedRuleId: null,
  };
}

function createHandoffContract({
  id = null,
  idempotencyKey,
  sourceWorkspaceId,
  targetWorkspaceId,
  requestedBy,
  summary,
  payloadText = '',
  requestedCapabilities = ['handoff:request'],
  aclRules = null,
  riskThresholdQuarantine = QUARANTINE_RISK_THRESHOLD,
  idempotencyStore = null,
  ttlMs = DEFAULT_HANDOFF_TTL_MS,
  nowMs = Date.now(),
} = {}) {
  const srcRes = requireNonEmptyString(sourceWorkspaceId, 'sourceWorkspaceId', 128);
  if (!srcRes.ok) return srcRes;
  const dstRes = requireNonEmptyString(targetWorkspaceId, 'targetWorkspaceId', 128);
  if (!dstRes.ok) return dstRes;
  const actorRes = requireNonEmptyString(requestedBy, 'requestedBy', 128);
  if (!actorRes.ok) return actorRes;
  const summaryRes = requireNonEmptyString(summary, 'summary', 280);
  if (!summaryRes.ok) return summaryRes;

  const keyStr = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : '';
  if (!IDEMPOTENCY_KEY_RE.test(keyStr)) {
    return err(
      'INVALID_IDEMPOTENCY_KEY',
      'idempotencyKey must be 8-128 chars matching [A-Za-z0-9._:-]'
    );
  }

  if (!Array.isArray(requestedCapabilities) || requestedCapabilities.length === 0) {
    return err('VALIDATION_ERROR', 'requestedCapabilities must be a non-empty array');
  }
  for (const rawCap of requestedCapabilities) {
    if (!CAPABILITY_SET.has(rawCap)) {
      return err('INVALID_CAPABILITY', `Unknown capability in handoff: "${rawCap}"`);
    }
  }

  if (Array.isArray(aclRules)) {
    for (const cap of requestedCapabilities) {
      const decision = evaluateAcl({
        rules: aclRules,
        sourceWorkspaceId: srcRes.value,
        targetWorkspaceId: dstRes.value,
        capability: cap,
        nowMs,
      });
      if (!decision.allowed) {
        return err('ACL_DENIED', decision.reason, { capability: cap });
      }
    }
  }

  const compositeKey = `${srcRes.value}::${dstRes.value}::${keyStr}`;
  if (idempotencyStore) {
    const slot = idempotencyStore.begin(compositeKey);
    if (slot.state === 'replayed') {
      return ok({ contract: slot.payload, replayed: true });
    }
    if (slot.state === 'in_flight') {
      return err('HANDOFF_IN_FLIGHT', 'A handoff with this idempotencyKey is currently being processed');
    }
  }

  const envelope = wrapUntrustedEnvelope(`handoff:${srcRes.value}`, String(payloadText || ''));
  const quarantined = envelope.scan.riskScore >= riskThresholdQuarantine;
  const status = quarantined ? 'quarantined' : 'pending_approval';
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + Math.max(60_000, Number(ttlMs) || DEFAULT_HANDOFF_TTL_MS)).toISOString();

  const contract = {
    id: typeof id === 'string' && id.trim() ? id.trim() : `ho-${crypto.randomUUID()}`,
    idempotencyKey: keyStr,
    sourceWorkspaceId: srcRes.value,
    targetWorkspaceId: dstRes.value,
    requestedBy: actorRes.value,
    summary: summaryRes.value,
    requestedCapabilities: [...new Set(requestedCapabilities)],
    wrappedPayload: envelope.wrapped,
    scan: envelope.scan,
    status,
    requiresCeoApproval: true,
    approvals: [],
    createdAt,
    updatedAt: createdAt,
    expiresAt,
  };

  if (idempotencyStore) {
    idempotencyStore.complete(compositeKey, 201, contract);
  }

  return ok({ contract, replayed: false });
}

function transitionHandoff({
  contract,
  action,
  actorRole,
  actorId,
  note = '',
  nowMs = Date.now(),
} = {}) {
  if (!isPlainObject(contract)) {
    return err('VALIDATION_ERROR', 'Handoff contract must be an object');
  }
  const actorRes = requireNonEmptyString(actorId, 'actorId', 128);
  if (!actorRes.ok) return actorRes;
  const role = String(actorRole || '').trim().toLowerCase();
  const cleanNote = typeof note === 'string' ? note.trim() : '';

  const expMs = Date.parse(contract.expiresAt || '');
  if (Number.isFinite(expMs) && nowMs > expMs && contract.status !== 'completed' && contract.status !== 'rejected') {
    const expired = {
      ...contract,
      status: 'expired',
      updatedAt: new Date(nowMs).toISOString(),
    };
    return err('HANDOFF_EXPIRED', 'Handoff contract has expired', { contract: expired });
  }

  if (action === 'approve') {
    if (role !== 'ceo' && role !== 'human') {
      return err('FORBIDDEN', 'Only CEO or human reviewer may approve cross-workspace handoffs');
    }
    if (contract.status === 'quarantined') {
      if (role !== 'human' || !cleanNote) {
        return err(
          'QUARANTINE_LOCKED',
          'Quarantined handoff requires explicit human override with a documented reason'
        );
      }
    } else if (contract.status !== 'pending_approval') {
      return err('INVALID_TRANSITION', `Cannot approve handoff from status "${contract.status}"`);
    }
    const nowIso = new Date(nowMs).toISOString();
    return ok({
      ...contract,
      status: 'approved',
      approvals: [
        ...(Array.isArray(contract.approvals) ? contract.approvals : []),
        { action: 'approve', actorRole: role, actorId: actorRes.value, note: cleanNote, at: nowIso },
      ],
      updatedAt: nowIso,
    });
  }

  if (action === 'reject') {
    if (role !== 'ceo' && role !== 'human') {
      return err('FORBIDDEN', 'Only CEO or human reviewer may reject cross-workspace handoffs');
    }
    if (contract.status !== 'pending_approval' && contract.status !== 'quarantined' && contract.status !== 'approved') {
      return err('INVALID_TRANSITION', `Cannot reject handoff from status "${contract.status}"`);
    }
    const nowIso = new Date(nowMs).toISOString();
    return ok({
      ...contract,
      status: 'rejected',
      approvals: [
        ...(Array.isArray(contract.approvals) ? contract.approvals : []),
        { action: 'reject', actorRole: role, actorId: actorRes.value, note: cleanNote, at: nowIso },
      ],
      updatedAt: nowIso,
    });
  }

  if (action === 'dispatch') {
    if (contract.status !== 'approved') {
      return err('INVALID_TRANSITION', `Handoff must be approved before dispatch (current: "${contract.status}")`);
    }
    const nowIso = new Date(nowMs).toISOString();
    return ok({ ...contract, status: 'dispatched', updatedAt: nowIso });
  }

  if (action === 'complete') {
    if (contract.status !== 'dispatched') {
      return err('INVALID_TRANSITION', `Handoff must be dispatched before completion (current: "${contract.status}")`);
    }
    const nowIso = new Date(nowMs).toISOString();
    return ok({ ...contract, status: 'completed', updatedAt: nowIso });
  }

  return err('INVALID_ACTION', `Unsupported handoff action: "${action}"`);
}

module.exports = {
  CAPABILITIES,
  HANDOFF_STATUSES,
  QUARANTINE_RISK_THRESHOLD,
  createAclRule,
  evaluateAcl,
  createHandoffContract,
  transitionHandoff,
  createIdempotencyStore,
};
