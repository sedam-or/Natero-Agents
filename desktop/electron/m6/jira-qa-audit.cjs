'use strict';

/**
 * M6 (#30, #31, #32):
 * - Jira REST v3 Client (zero raw secrets, strict HTTPS host guard, untrusted prompt sandbox)
 * - Jira Requirement -> Code Verifier (file/symbol/test evidence) + Test Case Tracker
 * - Business Process & Loophole Auditor role + severity-ranked Backlog/Jira findings
 */

const fs = require('fs');
const path = require('path');
const { ok, err } = require('../core/result.cjs');
const { wrapUntrustedEnvelope } = require('../security/prompt-injection.cjs');

const PRIVATE_HOST_RE = /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|\[::1\])/i;

function validateJiraBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return err('JIRA_URL_EMPTY', 'Jira base URL is required.');
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (urlErr) {
    return err('JIRA_URL_INVALID', `Malformed Jira URL: ${urlErr.message}`);
  }
  if (parsed.protocol !== 'https:') {
    return err('JIRA_HTTPS_REQUIRED', 'Jira REST v3 client requires https:// URLs.');
  }
  if (parsed.username || parsed.password) {
    return err('JIRA_URL_CREDS_FORBIDDEN', 'Credentials must never be embedded in Jira URLs.');
  }
  if (PRIVATE_HOST_RE.test(parsed.hostname)) {
    return err('JIRA_SSRF_BLOCKED', `Refusing private/loopback Jira host "${parsed.hostname}".`);
  }
  return ok(parsed.origin);
}

function sanitizeJiraIssue(issue) {
  const key = String(issue?.key || 'UNKNOWN');
  const summary = String(issue?.fields?.summary || '');
  const description = typeof issue?.fields?.description === 'string'
    ? issue.fields.description
    : JSON.stringify(issue?.fields?.description || '');
  const status = String(issue?.fields?.status?.name || 'Unknown');
  const priority = String(issue?.fields?.priority?.name || 'Medium');
  const wrappedSummary = wrapUntrustedEnvelope(`jira:${key}:summary`, summary);
  const wrappedDesc = wrapUntrustedEnvelope(`jira:${key}:description`, description);
  const quarantined = !wrappedSummary.scan.safe || !wrappedDesc.scan.safe;
  return {
    key,
    status,
    priority,
    quarantined,
    riskScore: Math.max(wrappedSummary.scan.riskScore, wrappedDesc.scan.riskScore),
    findings: [...wrappedSummary.scan.findings, ...wrappedDesc.scan.findings],
    safeEnvelope: `${wrappedSummary.wrapped}\n${wrappedDesc.wrapped}`,
  };
}

function createJiraClient({ baseUrl, email, secretHandle, resolveSecret, fetchImpl = global.fetch } = {}) {
  const urlRes = validateJiraBaseUrl(baseUrl);
  if (!urlRes.ok) return urlRes;
  if (!email || !String(email).includes('@')) {
    return err('JIRA_EMAIL_INVALID', 'Valid Jira account email is required.');
  }
  if (!secretHandle || typeof resolveSecret !== 'function') {
    return err('JIRA_SECRET_HANDLE_REQUIRED', 'Jira token must be resolved via safeStorage/broker handle.');
  }
  const origin = urlRes.value;

  async function request(endpoint, { method = 'GET', body } = {}) {
    const tokenRes = await resolveSecret(secretHandle);
    if (!tokenRes || !tokenRes.ok || !tokenRes.value) {
      return err('JIRA_SECRET_UNAVAILABLE', 'Failed to resolve Jira API token from secure vault.');
    }
    const auth = Buffer.from(`${email}:${tokenRes.value}`, 'utf8').toString('base64');
    const resp = await fetchImpl(`${origin}${endpoint}`, {
      method,
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!resp.ok) {
      return err('JIRA_HTTP_ERROR', `Jira API returned HTTP ${resp.status}`);
    }
    const data = await resp.json();
    return ok(data);
  }

  return ok({
    origin,
    async searchJql(jql, maxResults = 20) {
      const safeMax = Math.max(1, Math.min(50, Number(maxResults) || 20));
      const q = encodeURIComponent(String(jql || 'ORDER BY updated DESC'));
      const res = await request(`/rest/api/3/search/jql?jql=${q}&maxResults=${safeMax}`);
      if (!res.ok) return res;
      const issues = Array.isArray(res.value?.issues) ? res.value.issues.map(sanitizeJiraIssue) : [];
      return ok({ total: issues.length, issues });
    },
    async getIssue(issueKey) {
      if (!/^[A-Z][A-Z0-9_]{1,15}-\d{1,8}$/.test(String(issueKey || ''))) {
        return err('JIRA_KEY_INVALID', 'Invalid Jira issue key format (expected e.g. NAT-42).');
      }
      const res = await request(`/rest/api/3/issue/${issueKey}`);
      if (!res.ok) return res;
      return ok(sanitizeJiraIssue(res.value));
    },
    async createIssue({ projectKey, summary, description, issueType = 'Task', priority = 'High' }) {
      if (!/^[A-Z][A-Z0-9_]{1,15}$/.test(String(projectKey || ''))) {
        return err('JIRA_PROJECT_INVALID', 'Invalid Jira project key.');
      }
      return request('/rest/api/3/issue', {
        method: 'POST',
        body: {
          fields: {
            project: { key: projectKey },
            summary: String(summary || '').slice(0, 240),
            description: {
              type: 'doc',
              version: 1,
              content: [{ type: 'paragraph', content: [{ type: 'text', text: String(description || '') }] }],
            },
            issuetype: { name: issueType },
            priority: { name: priority },
          },
        },
      });
    },
  });
}

function walkWorkspaceFiles(rootDir, maxFiles = 300) {
  const root = path.resolve(rootDir);
  const out = [];
  const skip = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next']);
  function visit(dir) {
    if (out.length >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_readErr) {
      return;
    }
    for (const ent of entries) {
      if (out.length >= maxFiles) break;
      if (skip.has(ent.name)) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) visit(full);
      else if (ent.isFile() && /\.(?:cjs|mjs|js|ts|tsx|py|go|rs|java|kt)$/i.test(ent.name)) {
        out.push(full);
      }
    }
  }
  visit(root);
  return out;
}

/**
 * M6 (#31): Jira Requirement -> Code Verifier with file/symbol/test evidence.
 */
function verifyJiraRequirementToCode({ workspacePath, issueKey, criteria = [] }) {
  if (!workspacePath || !fs.existsSync(workspacePath)) {
    return err('WORKSPACE_MISSING', 'Workspace directory does not exist.');
  }
  if (!Array.isArray(criteria) || criteria.length === 0) {
    return err('CRITERIA_EMPTY', 'At least one acceptance criterion is required.');
  }
  const root = path.resolve(workspacePath);
  const files = walkWorkspaceFiles(root);
  const fileContents = files.map((f) => {
    let text = '';
    try {
      text = fs.readFileSync(f, 'utf8');
    } catch (_err) {
      text = '';
    }
    return { rel: path.relative(root, f), isTest: /(?:test|spec)\./i.test(f), text };
  });

  const evidence = criteria.map((item, idx) => {
    const id = String(item.id || `AC-${idx + 1}`);
    const symbol = String(item.symbol || '').trim();
    const keywords = Array.isArray(item.keywords) && item.keywords.length > 0
      ? item.keywords.map((k) => String(k).toLowerCase())
      : symbol
        ? [symbol.toLowerCase()]
        : String(item.text || '').toLowerCase().split(/\W+/).filter((w) => w.length >= 4).slice(0, 4);

    let codeMatch = null;
    let testMatch = null;
    for (const fc of fileContents) {
      const lower = fc.text.toLowerCase();
      const hit = symbol ? fc.text.includes(symbol) : keywords.every((kw) => lower.includes(kw));
      if (!hit) continue;
      const lines = fc.text.split('\n');
      const lineIdx = lines.findIndex((ln) => (symbol ? ln.includes(symbol) : ln.toLowerCase().includes(keywords[0])));
      const match = { file: fc.rel, line: lineIdx >= 0 ? lineIdx + 1 : 1, symbol: symbol || keywords[0] };
      if (fc.isTest && !testMatch) testMatch = match;
      else if (!fc.isTest && !codeMatch) codeMatch = match;
    }

    const status = codeMatch && testMatch ? 'verified' : codeMatch ? 'partial' : 'missing';
    return { id, text: String(item.text || symbol), status, codeEvidence: codeMatch, testEvidence: testMatch };
  });

  const verifiedCount = evidence.filter((e) => e.status === 'verified').length;
  const partialCount = evidence.filter((e) => e.status === 'partial').length;
  return ok({
    issueKey: String(issueKey || 'UNLINKED'),
    totalCriteria: evidence.length,
    verifiedCount,
    partialCount,
    missingCount: evidence.length - verifiedCount - partialCount,
    coveragePct: Math.round((verifiedCount / evidence.length) * 100),
    evidence,
  });
}

function createTestCaseTracker() {
  const cases = new Map();
  return {
    upsert({ id, jiraKey = null, title, status = 'pending', evidence = '', durationMs = 0 }) {
      const safeId = String(id || `TC-${cases.size + 1}`);
      const allowed = new Set(['pending', 'pass', 'fail', 'blocked', 'skipped']);
      const normStatus = allowed.has(status) ? status : 'pending';
      const rec = { id: safeId, jiraKey, title: String(title || safeId), status: normStatus, evidence: String(evidence || ''), durationMs: Math.max(0, Number(durationMs) || 0), updatedAt: new Date().toISOString() };
      cases.set(safeId, rec);
      return ok(rec);
    },
    summary() {
      const list = Array.from(cases.values());
      const counts = { total: list.length, pass: 0, fail: 0, blocked: 0, skipped: 0, pending: 0 };
      for (const c of list) counts[c.status] = (counts[c.status] || 0) + 1;
      const executed = counts.pass + counts.fail;
      return { ...counts, passRatePct: executed > 0 ? Math.round((counts.pass / executed) * 100) : 0, cases: list };
    },
  };
}

/**
 * M6 (#32): Business Process & Loophole Auditor role + severity-ranked findings.
 */
const LOOPHOLE_CHECKS = Object.freeze([
  {
    id: 'DOUBLE_SPEND_RACE',
    severity: 'P0',
    title: 'Missing idempotency / atomic lock on state-changing transaction',
    matchNeed: /\b(?:payment|refund|wallet|balance|credit|coupon|redeem|checkout|withdraw|transfer)\b/i,
    mitigationPresent: /\b(?:idempoten|atomic|mutex|lock|serializable|for update|unique constraint)\b/i,
    recommendation: 'Enforce an Idempotency-Key with unique DB constraint and atomic transaction guard.',
  },
  {
    id: 'PRIVILEGE_ESCALATION_IDOR',
    severity: 'P0',
    title: 'Object access without explicit tenant/ownership authorization check',
    matchNeed: /\b(?:invoice|order|account|profile|workspace|ticket|document|org)\b/i,
    mitigationPresent: /\b(?:rbac|acl|abac|owner check|tenant_id|row-level|rls|authorize)\b/i,
    recommendation: 'Bind every read/write query to verified caller tenant/subject ACL (deny-by-default).',
  },
  {
    id: 'BYPASSABLE_APPROVAL',
    severity: 'P1',
    title: 'Sensitive action lacks mandatory human-in-the-loop approval gate',
    matchNeed: /\b(?:publish|deploy|delete|refund|payout|wire|export|production)\b/i,
    mitigationPresent: /\b(?:approval|two-person|four-eyes|human confirm|step-up|biometric|sign-off)\b/i,
    recommendation: 'Require explicit step-up approval with immutable approver identity before execution.',
  },
  {
    id: 'UNBOUNDED_RETRY_COST',
    severity: 'P1',
    title: 'Automated loop/retry workflow lacks circuit breaker or cost cap',
    matchNeed: /\b(?:retry|loop|webhook|cron|agent|batch|queue|worker)\b/i,
    mitigationPresent: /\b(?:max retries|backoff|circuit breaker|rate limit|budget cap|dead-letter|dlq)\b/i,
    recommendation: 'Add bounded exponential backoff, dead-letter queue, and hard spend/rate ceiling.',
  },
  {
    id: 'MISSING_AUDIT_TRAIL',
    severity: 'P2',
    title: 'Business state transition has no tamper-evident audit log',
    matchNeed: /\b(?:approve|reject|override|waiver|role change|permission|billing)\b/i,
    mitigationPresent: /\b(?:audit log|append-only|ledger|hash chain|immutable log|siem)\b/i,
    recommendation: 'Record actor, timestamp, before/after state, and hash chain in an append-only ledger.',
  },
]);

const AUDITOR_ROLE_DEFINITION = Object.freeze({
  id: 'business-loophole-auditor',
  label: 'Business Process & Loophole Auditor',
  shortName: 'Auditor',
  focus: ['race-conditions', 'idempotency', 'idor-acl', 'approval-bypass', 'cost-loops', 'audit-trail'],
});

function auditBusinessProcessLoopholes(specText, { domain = 'general' } = {}) {
  const text = String(specText || '').trim();
  if (!text) return err('SPEC_EMPTY', 'Workflow specification text is required for loophole audit.');
  const findings = [];
  for (const chk of LOOPHOLE_CHECKS) {
    if (chk.matchNeed.test(text) && !chk.mitigationPresent.test(text)) {
      findings.push({
        id: chk.id,
        severity: chk.severity,
        domain,
        title: chk.title,
        recommendation: chk.recommendation,
        backlogPayload: {
          title: `[${chk.severity}][Loophole] ${chk.title}`,
          description: `Domain: ${domain}\nRule: ${chk.id}\nMitigation: ${chk.recommendation}`,
          priority: chk.severity === 'P0' ? 'Highest' : chk.severity === 'P1' ? 'High' : 'Medium',
        },
      });
    }
  }
  const rank = { P0: 0, P1: 1, P2: 2, P3: 3 };
  findings.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9));
  return ok({
    role: AUDITOR_ROLE_DEFINITION,
    domain,
    totalFindings: findings.length,
    criticalCount: findings.filter((f) => f.severity === 'P0').length,
    findings,
  });
}

module.exports = {
  validateJiraBaseUrl,
  sanitizeJiraIssue,
  createJiraClient,
  verifyJiraRequirementToCode,
  createTestCaseTracker,
  AUDITOR_ROLE_DEFINITION,
  auditBusinessProcessLoopholes,
};
