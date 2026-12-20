'use strict';

// SPDX-License-Identifier: Apache-2.0

const net = require('node:net');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject } = require('../core/validation.cjs');
const { wrapUntrustedEnvelope } = require('../security/prompt-injection.cjs');
const { createIdempotencyStore } = require('../security/idempotency.cjs');
const { createConnectorRedactor } = require('./connector-registry.cjs');

const SUPPORTED_TRACKERS = Object.freeze([
  'jira-cloud',
  'jira-data-center',
  'linear',
  'github',
  'gitlab',
  'azure-devops',
  'youtrack',
  'forgejo',
]);
const SUPPORTED_TEST_MANAGERS = Object.freeze(['xray', 'zephyr-scale', 'testrail', 'qase']);
const SUPPORTED_RUNNERS = Object.freeze(['playwright', 'cypress', 'allure']);
const HUMAN_ONLY_TICKET_ACTIONS = new Set(['close_issue', 'delete_issue', 'change_priority_p0']);
const METADATA_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal', 'fd00:ec2::254']);
const EMAIL_PII_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const SHELL_META_RE = /[;&|`$<>]/;

function computeRetryDelayMs({ attempt = 0, baseMs = 250, maxMs = 10000, retryAfterHeader = null, randomFn = Math.random } = {}) {
  if (retryAfterHeader !== null && retryAfterHeader !== undefined && String(retryAfterHeader).trim()) {
    const secs = Number(String(retryAfterHeader).trim());
    if (Number.isFinite(secs) && secs >= 0) {
      return Math.min(maxMs, Math.round(secs * 1000));
    }
    const parsedDate = Date.parse(String(retryAfterHeader));
    if (Number.isFinite(parsedDate)) {
      return Math.min(maxMs, Math.max(0, parsedDate - Date.now()));
    }
  }
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  const jitter = Math.round(exp * 0.25 * Math.max(0, Math.min(1, randomFn())));
  return Math.min(maxMs, exp + jitter);
}

async function executeWithRetry(fn, { maxRetries = 3, sleepFn = (ms) => new Promise((r) => setTimeout(r, ms)), baseMs = 10, maxMs = 5000 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return ok(await fn(attempt));
    } catch (e) {
      lastError = e;
      const status = e && typeof e.status === 'number' ? e.status : 0;
      const retryable = status === 429 || status === 502 || status === 503 || status === 504;
      if (!retryable || attempt === maxRetries) {
        return err(
          status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
          e && e.message ? e.message : 'Request failed',
          { status, attempts: attempt + 1 }
        );
      }
      const delayMs = computeRetryDelayMs({
        attempt,
        baseMs,
        maxMs,
        retryAfterHeader: e && e.retryAfter ? e.retryAfter : null,
      });
      await sleepFn(delayMs);
    }
  }
  return err('UPSTREAM_ERROR', lastError ? lastError.message : 'Retry exhausted');
}

/**
 * Wrap all untrusted external ticket fields and flag warning (>=30) or quarantine (>=50).
 */
function sanitizeUntrustedTicket(sourceLabel, rawTicket) {
  const t = isPlainObject(rawTicket) ? rawTicket : {};
  const titleEnv = wrapUntrustedEnvelope(`${sourceLabel}:title`, t.title || t.summary || '');
  const descEnv = wrapUntrustedEnvelope(`${sourceLabel}:description`, t.description || '');
  const commentEnvs = (Array.isArray(t.comments) ? t.comments : []).map((c, idx) =>
    wrapUntrustedEnvelope(`${sourceLabel}:comment:${idx}`, typeof c === 'string' ? c : (c && c.body) || '')
  );
  const attachmentEnvs = (Array.isArray(t.attachments) ? t.attachments : []).map((a, idx) =>
    wrapUntrustedEnvelope(`${sourceLabel}:attachment:${idx}`, typeof a === 'string' ? a : (a && a.filename) || '')
  );
  const allScans = [titleEnv.scan, descEnv.scan, ...commentEnvs.map((e) => e.scan), ...attachmentEnvs.map((e) => e.scan)];
  const maxRiskScore = allScans.reduce((m, s) => Math.max(m, s.riskScore), 0);
  const findings = allScans.flatMap((s) => s.findings);
  return {
    title: titleEnv.wrapped,
    description: descEnv.wrapped,
    comments: commentEnvs.map((e) => e.wrapped),
    attachments: attachmentEnvs.map((e) => e.wrapped),
    riskScore: maxRiskScore,
    warning: maxRiskScore >= 30,
    quarantined: maxRiskScore >= 50,
    findings,
  };
}

function normalizeIssueDto(provider, rawIssue) {
  if (!SUPPORTED_TRACKERS.includes(provider)) {
    return err('UNSUPPORTED_TRACKER', `Unsupported issue tracker provider: ${String(provider)}`);
  }
  if (!isPlainObject(rawIssue) || !rawIssue.key) {
    return err('INVALID_ISSUE', 'Issue payload must include string key');
  }
  const sanitized = sanitizeUntrustedTicket(`${provider}:${rawIssue.key}`, rawIssue);
  return ok({
    provider,
    key: String(rawIssue.key),
    status: rawIssue.status ? String(rawIssue.status) : 'unknown',
    priority: rawIssue.priority ? String(rawIssue.priority) : 'normal',
    acceptanceCriteria: Array.isArray(rawIssue.acceptanceCriteria) ? rawIssue.acceptanceCriteria.map(String) : [],
    ...sanitized,
  });
}

function verifyRequirementsAgainstCode(acceptanceCriteria, evidenceList = []) {
  if (!Array.isArray(acceptanceCriteria)) {
    return err('VALIDATION_ERROR', 'acceptanceCriteria must be an array');
  }
  const byIndex = new Map();
  for (const ev of Array.isArray(evidenceList) ? evidenceList : []) {
    if (isPlainObject(ev) && typeof ev.index === 'number') {
      byIndex.set(ev.index, ev);
    }
  }
  const checks = acceptanceCriteria.map((criterion, index) => {
    const ev = byIndex.get(index);
    if (!ev) {
      return { index, criterion: String(criterion), status: 'missing', file: null, line: null, note: 'No code evidence mapped' };
    }
    const allowed = new Set(['pass', 'partial', 'fail', 'missing']);
    const status = allowed.has(ev.status) ? ev.status : 'missing';
    return {
      index,
      criterion: String(criterion),
      status,
      file: ev.file ? String(ev.file) : null,
      line: typeof ev.line === 'number' ? ev.line : null,
      note: ev.note ? String(ev.note) : '',
    };
  });
  const passed = checks.filter((c) => c.status === 'pass').length;
  return ok({ total: checks.length, passed, allPassed: checks.length > 0 && passed === checks.length, checks });
}

function originMatchesGlob(origin, glob) {
  if (glob === origin) return true;
  if (glob.endsWith(':*')) {
    return origin.startsWith(glob.slice(0, -1));
  }
  return false;
}

function validatePlaywrightUrl(rawUrl, allowedOrigins = ['http://127.0.0.1:*', 'http://localhost:*']) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return err('INVALID_URL', 'Playwright target URL is required');
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (e) {
    return err('INVALID_URL', `Invalid URL: ${e && e.message ? e.message : 'parse error'}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return err('BLOCKED_SCHEME', `Scheme "${parsed.protocol}" is blocked in Playwright sandbox`);
  }
  const host = parsed.hostname.toLowerCase();
  if (METADATA_HOSTS.has(host) || (net.isIPv4(host) && host.startsWith('169.254.'))) {
    return err('METADATA_IP_BLOCKED', 'Access to link-local / cloud metadata endpoints is forbidden');
  }
  const origin = parsed.origin;
  const permitted = Array.isArray(allowedOrigins) && allowedOrigins.some((g) => originMatchesGlob(origin, g));
  if (!permitted) {
    return err('ORIGIN_NOT_ALLOWED', `Origin "${origin}" is not in the Playwright allowlist`);
  }
  return ok(parsed.toString());
}

function buildCypressRunArgs({ specGlob, baseUrl, allowedOrigins = ['http://127.0.0.1:*', 'http://localhost:*'] } = {}) {
  const checkedUrl = validatePlaywrightUrl(baseUrl, allowedOrigins);
  if (!checkedUrl.ok) return checkedUrl;
  if (typeof specGlob !== 'string' || !specGlob.trim()) {
    return err('INVALID_SPEC', 'specGlob must be a non-empty string');
  }
  if (specGlob.split(/[/\\]/).includes('..') || SHELL_META_RE.test(specGlob)) {
    return err('UNSAFE_SPEC_PATH', 'specGlob contains traversal or shell metacharacters');
  }
  return ok({
    cmd: 'npx',
    args: ['cypress', 'run', '--spec', specGlob.trim(), '--config', `baseUrl=${checkedUrl.value}`],
    shell: false,
  });
}

function createLoopholeAuditReport(findings = []) {
  const rank = { blocker: 0, high: 1, medium: 2, low: 3 };
  const normalized = (Array.isArray(findings) ? findings : []).map((f, i) => {
    const severity = Object.prototype.hasOwnProperty.call(rank, f.severity) ? f.severity : 'medium';
    return {
      id: f.id || `LOOP-${i + 1}`,
      severity,
      title: String(f.title || 'Untitled loophole'),
      evidenceRef: f.evidenceRef ? String(f.evidenceRef) : null,
      recommendation: f.recommendation ? String(f.recommendation) : '',
      draftTicket: {
        draftOnly: true,
        summary: `[Loophole][${severity.toUpperCase()}] ${String(f.title || 'Untitled loophole')}`,
      },
    };
  });
  normalized.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return ok({
    total: normalized.length,
    blockers: normalized.filter((f) => f.severity === 'blocker').length,
    findings: normalized,
  });
}

function createIssueTrackerPort({ provider = 'jira-cloud', adapter = {}, idempotencyStore = createIdempotencyStore(), redactor = createConnectorRedactor() } = {}) {
  return {
    async fetchIssue(issueKey) {
      if (typeof adapter.fetchIssue !== 'function') {
        return err('ADAPTER_NOT_CONFIGURED', `IssueTrackerPort adapter missing fetchIssue for ${provider}`);
      }
      const res = await executeWithRetry(() => adapter.fetchIssue(issueKey));
      if (!res.ok) return res;
      return normalizeIssueDto(provider, res.value);
    },
    async postComment({ issueKey, body, idempotencyKey, turboEnabled = false, approvalToken = null, sourceRiskScore = 0 }) {
      if (sourceRiskScore >= 50) {
        return err('PROMPT_INJECTION_QUARANTINE', 'Comment derived from quarantined input (riskScore >= 50) is blocked');
      }
      if (!turboEnabled || !approvalToken) {
        return ok({ draftOnly: true, posted: false, issueKey, preview: redactor(String(body || '')) });
      }
      if (!idempotencyKey || typeof idempotencyKey !== 'string') {
        return err('IDEMPOTENCY_KEY_REQUIRED', 'idempotencyKey is required for mutating tracker calls');
      }
      const compositeKey = `${provider}:comment:${issueKey}:${idempotencyKey}`;
      const slot = idempotencyStore.begin(compositeKey);
      if (slot.state === 'replayed') return ok({ ...slot.payload, replayed: true });
      if (slot.state === 'in_flight') return err('CONFLICT_IN_FLIGHT', 'Matching comment request is already in flight');
      if (typeof adapter.postComment !== 'function') {
        idempotencyStore.abort(compositeKey);
        return err('ADAPTER_NOT_CONFIGURED', `IssueTrackerPort adapter missing postComment for ${provider}`);
      }
      const redactedBody = redactor(String(body || ''));
      const res = await executeWithRetry(() => adapter.postComment({ issueKey, body: redactedBody, idempotencyKey }));
      if (!res.ok) {
        idempotencyStore.abort(compositeKey);
        return res;
      }
      const payload = { draftOnly: false, posted: true, issueKey, result: res.value };
      idempotencyStore.complete(compositeKey, 200, payload);
      return ok(payload);
    },
    async transitionIssue({ issueKey, targetStatus, action = 'transition_issue', turboEnabled = false, approvalToken = null, humanApproved = false, sourceRiskScore = 0 }) {
      if (sourceRiskScore >= 50) {
        return err('PROMPT_INJECTION_QUARANTINE', 'Transition derived from quarantined input is blocked');
      }
      if (!turboEnabled || !approvalToken) {
        return err('READ_ONLY_DEFAULT', 'Issue transitions require Turbo Mode and approvalToken');
      }
      if (HUMAN_ONLY_TICKET_ACTIONS.has(action) && !humanApproved) {
        return err('HUMAN_APPROVAL_REQUIRED', `Action "${action}" requires explicit human sign-off`);
      }
      if (typeof adapter.transitionIssue !== 'function') {
        return err('ADAPTER_NOT_CONFIGURED', `IssueTrackerPort adapter missing transitionIssue for ${provider}`);
      }
      return executeWithRetry(() => adapter.transitionIssue({ issueKey, targetStatus }));
    },
  };
}

function createTestManagementPort({ provider = 'xray', adapter = {}, idempotencyStore = createIdempotencyStore(), redactor = createConnectorRedactor() } = {}) {
  if (!SUPPORTED_TEST_MANAGERS.includes(provider)) {
    throw new Error(`Unsupported test management provider: ${provider}`);
  }
  return {
    async fetchTestCases(planKey) {
      if (typeof adapter.fetchTestCases !== 'function') {
        return err('ADAPTER_NOT_CONFIGURED', `TestManagementPort adapter missing fetchTestCases for ${provider}`);
      }
      const res = await executeWithRetry(() => adapter.fetchTestCases(planKey));
      if (!res.ok) return res;
      const cases = (Array.isArray(res.value) ? res.value : []).map((tc, i) => ({
        id: String(tc.id || `TC-${i + 1}`),
        ...sanitizeUntrustedTicket(`${provider}:${tc.id || i}`, {
          title: tc.title || '',
          description: tc.steps || tc.expected || '',
        }),
      }));
      return ok(cases);
    },
    async publishExecutionResults({ runId, commitSha, results, turboEnabled = false, approvalToken = null }) {
      if (!runId || !commitSha) {
        return err('VALIDATION_ERROR', 'runId and commitSha are required (must target an existing run)');
      }
      if (!turboEnabled || !approvalToken) {
        return err('READ_ONLY_DEFAULT', 'Publishing test execution results requires Turbo Mode and approvalToken');
      }
      const compositeKey = `${provider}:run:${runId}:${commitSha}`;
      const slot = idempotencyStore.begin(compositeKey);
      if (slot.state === 'replayed') return ok({ ...slot.payload, replayed: true });
      if (typeof adapter.publishExecutionResults !== 'function') {
        idempotencyStore.abort(compositeKey);
        return err('ADAPTER_NOT_CONFIGURED', `TestManagementPort adapter missing publishExecutionResults for ${provider}`);
      }
      const scrubbed = JSON.parse(redactor(JSON.stringify(results || [])));
      const res = await executeWithRetry(() => adapter.publishExecutionResults({ runId, commitSha, results: scrubbed }));
      if (!res.ok) {
        idempotencyStore.abort(compositeKey);
        return res;
      }
      const payload = { published: true, runId, commitSha, result: res.value };
      idempotencyStore.complete(compositeKey, 200, payload);
      return ok(payload);
    },
  };
}

function createTelemetryTriagePort({ provider = 'sentry', maxStacktraceBytes = 16384, redactor = createConnectorRedactor() } = {}) {
  return {
    triageEvent(rawEvent) {
      if (!isPlainObject(rawEvent)) {
        return err('VALIDATION_ERROR', 'Telemetry event must be an object');
      }
      const rawStack = typeof rawEvent.stacktrace === 'string' ? rawEvent.stacktrace : '';
      const truncated = rawStack.length > maxStacktraceBytes ? rawStack.slice(0, maxStacktraceBytes) : rawStack;
      const scrubbedStack = redactor(truncated).replace(EMAIL_PII_RE, '[REDACTED_EMAIL]');
      const wrappedMsg = wrapUntrustedEnvelope(`${provider}:event`, redactor(String(rawEvent.message || '')).replace(EMAIL_PII_RE, '[REDACTED_EMAIL]'));
      return ok({
        provider,
        eventId: String(rawEvent.id || 'unknown'),
        readOnly: true,
        truncated: rawStack.length > maxStacktraceBytes,
        stacktrace: scrubbedStack,
        message: wrappedMsg.wrapped,
        riskScore: wrappedMsg.scan.riskScore,
        quarantined: wrappedMsg.scan.riskScore >= 50,
        draftIssue: {
          draftOnly: true,
          title: `[${provider}] ${String(rawEvent.id || 'event')} triage`,
        },
      });
    },
  };
}

module.exports = {
  SUPPORTED_TRACKERS,
  SUPPORTED_TEST_MANAGERS,
  SUPPORTED_RUNNERS,
  computeRetryDelayMs,
  executeWithRetry,
  sanitizeUntrustedTicket,
  normalizeIssueDto,
  verifyRequirementsAgainstCode,
  validatePlaywrightUrl,
  buildCypressRunArgs,
  createLoopholeAuditReport,
  createIssueTrackerPort,
  createTestManagementPort,
  createTelemetryTriagePort,
};
