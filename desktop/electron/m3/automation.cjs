'use strict';

/**
 * Natero M3 — Automation, Event Triggers, Self-Learning Ledger & Intake Pipeline (#52)
 * Cron-free interval/UTC-window scheduler, structured event matcher, correction memory,
 * and prompt-injection-guarded idea/client feedback intake (quarantine >= 50).
 */

const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');
const { wrapUntrustedEnvelope } = require('../security/prompt-injection.cjs');

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MIN_INTERVAL_MINUTES = 5;
const MAX_LEDGER_ENTRIES = 200;
const QUARANTINE_THRESHOLD = 50;
const REVIEW_THRESHOLD = 30;

function parseUtcMinutes(hhmm) {
  const m = HHMM_RE.exec(String(hhmm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function createScheduleRule({
  id = null,
  name,
  intervalMinutes,
  windowStartUtc = null,
  windowEndUtc = null,
  targetWorkspaceId,
  prompt,
  enabled = true,
} = {}) {
  const nameRes = requireNonEmptyString(name, 'name', 120);
  if (!nameRes.ok) return nameRes;
  const wsRes = requireNonEmptyString(targetWorkspaceId, 'targetWorkspaceId', 128);
  if (!wsRes.ok) return wsRes;
  const promptRes = requireNonEmptyString(prompt, 'prompt', 16000);
  if (!promptRes.ok) return promptRes;

  const mins = Number(intervalMinutes);
  if (!Number.isFinite(mins) || mins < MIN_INTERVAL_MINUTES || mins > 10080) {
    return err('INVALID_INTERVAL', `intervalMinutes must be between ${MIN_INTERVAL_MINUTES} and 10080`);
  }

  let startUtc = null;
  let endUtc = null;
  if (windowStartUtc !== null || windowEndUtc !== null) {
    if (parseUtcMinutes(windowStartUtc) === null || parseUtcMinutes(windowEndUtc) === null) {
      return err('INVALID_WINDOW', 'windowStartUtc and windowEndUtc must both be valid HH:MM UTC strings');
    }
    startUtc = String(windowStartUtc).trim();
    endUtc = String(windowEndUtc).trim();
  }

  return ok({
    id: typeof id === 'string' && id.trim() ? id.trim() : `sched-${crypto.randomUUID()}`,
    name: nameRes.value,
    intervalMinutes: Math.floor(mins),
    windowStartUtc: startUtc,
    windowEndUtc: endUtc,
    targetWorkspaceId: wsRes.value,
    prompt: promptRes.value,
    enabled: enabled !== false,
  });
}

function isWithinUtcWindow(nowMs, startUtc, endUtc) {
  if (!startUtc || !endUtc) return true;
  const startMin = parseUtcMinutes(startUtc);
  const endMin = parseUtcMinutes(endUtc);
  if (startMin === null || endMin === null) return false;
  const dt = new Date(nowMs);
  const curMin = dt.getUTCHours() * 60 + dt.getUTCMinutes();
  if (startMin <= endMin) {
    return curMin >= startMin && curMin <= endMin;
  }
  // Overnight window (e.g. 22:00 - 06:00 UTC)
  return curMin >= startMin || curMin <= endMin;
}

function evaluateScheduleDue({ rule, lastRunMs = 0, nowMs = Date.now() } = {}) {
  if (!isPlainObject(rule)) {
    return err('VALIDATION_ERROR', 'Schedule rule must be an object');
  }
  if (!rule.enabled) {
    return ok({ due: false, reason: 'Rule is disabled', nextEligibleMs: null });
  }
  const intervalMs = Math.max(MIN_INTERVAL_MINUTES, Number(rule.intervalMinutes) || 0) * 60 * 1000;
  const last = Number.isFinite(Number(lastRunMs)) ? Number(lastRunMs) : 0;
  const nextEligibleMs = last === 0 ? nowMs : last + intervalMs;

  if (nowMs < nextEligibleMs) {
    return ok({ due: false, reason: 'Interval has not elapsed yet', nextEligibleMs });
  }
  if (!isWithinUtcWindow(nowMs, rule.windowStartUtc, rule.windowEndUtc)) {
    return ok({ due: false, reason: 'Outside configured UTC active window', nextEligibleMs: nowMs + 60_000 });
  }
  return ok({ due: true, reason: 'Interval elapsed within active window', nextEligibleMs: nowMs + intervalMs });
}

function matchEventRule({ rule, event } = {}) {
  if (!isPlainObject(rule) || !isPlainObject(event)) {
    return err('VALIDATION_ERROR', 'rule and event must be objects');
  }
  if (rule.enabled === false) {
    return ok({ matched: false, reason: 'Rule disabled' });
  }
  if (rule.eventType && rule.eventType !== event.type) {
    return ok({ matched: false, reason: 'Event type mismatch' });
  }
  if (rule.wing && rule.wing !== event.wing) {
    return ok({ matched: false, reason: 'Wing mismatch' });
  }
  if (rule.severity && rule.severity !== event.severity) {
    return ok({ matched: false, reason: 'Severity mismatch' });
  }
  if (rule.tag) {
    const tags = Array.isArray(event.tags) ? event.tags : [];
    if (!tags.includes(rule.tag)) {
      return ok({ matched: false, reason: 'Required tag missing' });
    }
  }
  return ok({ matched: true, reason: 'All rule predicates matched' });
}

function recordCorrectionMemory({
  ledger = [],
  key,
  mistake,
  correction,
  scope = 'project',
  agentId = null,
  nowIso = new Date().toISOString(),
} = {}) {
  const keyRes = requireNonEmptyString(key, 'key', 120);
  if (!keyRes.ok) return keyRes;
  const mistakeRes = requireNonEmptyString(mistake, 'mistake', 2000);
  if (!mistakeRes.ok) return mistakeRes;
  const corrRes = requireNonEmptyString(correction, 'correction', 2000);
  if (!corrRes.ok) return corrRes;

  const list = Array.isArray(ledger) ? [...ledger] : [];
  const idx = list.findIndex((item) => isPlainObject(item) && item.key === keyRes.value && item.scope === scope);
  if (idx !== -1) {
    const prev = list[idx];
    list[idx] = {
      ...prev,
      mistake: mistakeRes.value,
      correction: corrRes.value,
      occurrences: (Number(prev.occurrences) || 1) + 1,
      updatedAt: nowIso,
    };
  } else {
    list.push({
      id: `corr-${crypto.randomUUID()}`,
      key: keyRes.value,
      mistake: mistakeRes.value,
      correction: corrRes.value,
      scope: scope === 'agent' ? 'agent' : 'project',
      agentId: scope === 'agent' ? agentId : null,
      occurrences: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  while (list.length > MAX_LEDGER_ENTRIES) {
    list.shift();
  }
  return ok(list);
}

function ingestFeedbackItem({
  id = null,
  source,
  text,
  submitter = 'anonymous',
  nowMs = Date.now(),
} = {}) {
  const srcRes = requireNonEmptyString(source, 'source', 64);
  if (!srcRes.ok) return srcRes;
  const textRes = requireNonEmptyString(text, 'text', 16000);
  if (!textRes.ok) return textRes;

  const envelope = wrapUntrustedEnvelope(`feedback:${srcRes.value}`, textRes.value);
  const score = envelope.scan.riskScore;
  const status = score >= QUARANTINE_THRESHOLD
    ? 'quarantined'
    : score >= REVIEW_THRESHOLD
      ? 'review'
      : 'ready';

  return ok({
    id: typeof id === 'string' && id.trim() ? id.trim() : `fb-${crypto.randomUUID()}`,
    source: srcRes.value,
    submitter: String(submitter || 'anonymous').slice(0, 120),
    status,
    scan: envelope.scan,
    wrappedText: envelope.wrapped,
    createdAt: new Date(nowMs).toISOString(),
  });
}

module.exports = {
  MIN_INTERVAL_MINUTES,
  MAX_LEDGER_ENTRIES,
  QUARANTINE_THRESHOLD,
  REVIEW_THRESHOLD,
  createScheduleRule,
  evaluateScheduleDue,
  matchEventRule,
  recordCorrectionMemory,
  ingestFeedbackItem,
};
