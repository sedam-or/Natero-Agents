'use strict';

/**
 * M6 (#58, #59, #60):
 * - Unified IssueTrackerPort (Linear, GitHub, GitLab, Azure DevOps, YouTrack, Forgejo/Gitea, Jira)
 * - ChatOps bots (Slack HMAC, Telegram token, Discord /agent), per-project dev inbox & cURL push
 * - Multi-device lock-screen digest, signed cross-computer handoff, smart host scheduler & live collab lease
 */

const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const { wrapUntrustedEnvelope, scanUntrustedText } = require('../security/prompt-injection.cjs');

// --- #58 Unified IssueTrackerPort ---
const ISSUE_TRACKER_ADAPTERS = Object.freeze([
  { id: 'linear', label: 'Linear', apiKind: 'graphql', docsHost: 'api.linear.app' },
  { id: 'github', label: 'GitHub Issues', apiKind: 'rest-v3', docsHost: 'api.github.com' },
  { id: 'gitlab', label: 'GitLab Issues', apiKind: 'rest-v4', docsHost: 'gitlab.com' },
  { id: 'azure-devops', label: 'Azure DevOps Work Items', apiKind: 'rest-7', docsHost: 'dev.azure.com' },
  { id: 'youtrack', label: 'JetBrains YouTrack', apiKind: 'rest', docsHost: 'youtrack.cloud' },
  { id: 'forgejo', label: 'Forgejo / Gitea', apiKind: 'rest-v1', docsHost: 'codeberg.org' },
  { id: 'jira', label: 'Jira Cloud', apiKind: 'rest-v3', docsHost: 'atlassian.net' },
]);

function normalizeTrackerIssue(provider, raw) {
  const adapter = ISSUE_TRACKER_ADAPTERS.find((a) => a.id === provider);
  if (!adapter) return err('UNKNOWN_TRACKER', `Unsupported issue tracker "${provider}".`);
  if (!raw || typeof raw !== 'object') return err('INVALID_ISSUE_PAYLOAD', 'Issue payload must be an object.');

  const externalId = String(raw.key || raw.identifier || raw.iid || raw.number || raw.id || 'UNKNOWN');
  const title = String(raw.title || raw.summary || raw?.fields?.['System.Title'] || raw?.fields?.summary || 'Untitled');
  const body = String(raw.body || raw.description || raw?.fields?.['System.Description'] || '');
  const state = String(raw.state || raw.status || raw?.fields?.['System.State'] || 'open').toLowerCase();
  const labels = Array.isArray(raw.labels)
    ? raw.labels.map((l) => (typeof l === 'string' ? l : String(l?.name || ''))).filter(Boolean)
    : [];

  const env = wrapUntrustedEnvelope(`${provider}:${externalId}`, `${title}\n${body}`);
  return ok({
    provider,
    externalId,
    title: title.slice(0, 200),
    state,
    labels,
    quarantined: !env.scan.safe,
    riskScore: env.scan.riskScore,
    safeEnvelope: env.wrapped,
  });
}

function importIssuesToBacklog(provider, rawList = []) {
  if (!Array.isArray(rawList)) return err('INVALID_LIST', 'Issue list must be an array.');
  const imported = [];
  const quarantined = [];
  for (const raw of rawList) {
    const res = normalizeTrackerIssue(provider, raw);
    if (!res.ok) return res;
    if (res.value.quarantined) quarantined.push(res.value);
    imported.push({
      id: `${provider}-${res.value.externalId}`,
      title: res.value.title,
      description: res.value.safeEnvelope,
      status: res.value.state === 'closed' || res.value.state === 'done' ? 'done' : 'todo',
      quarantined: res.value.quarantined,
    });
  }
  return ok({ provider, count: imported.length, quarantinedCount: quarantined.length, items: imported });
}

// --- #59 ChatOps (Slack, Telegram, Discord), Dev Email Inbox & cURL Push ---
function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function verifySlackSignature({ signingSecret, timestamp, rawBody, signature, nowSec = Math.floor(Date.now() / 1000) }) {
  if (!signingSecret || !timestamp || !signature) {
    return err('SLACK_SIG_MISSING', 'Missing Slack signing secret, timestamp, or signature.');
  }
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) {
    return err('SLACK_REPLAY_WINDOW', 'Slack webhook timestamp outside 5-minute replay window.');
  }
  const expected = 'v0=' + crypto.createHmac('sha256', String(signingSecret)).update(`v0:${ts}:${String(rawBody || '')}`).digest('hex');
  if (!timingSafeEqualStr(expected, String(signature))) {
    return err('SLACK_SIG_INVALID', 'Slack webhook HMAC signature mismatch.');
  }
  return ok({ verified: true, timestamp: ts });
}

function verifyTelegramToken(expectedToken, providedHeader) {
  if (!expectedToken || !providedHeader) return err('TELEGRAM_TOKEN_MISSING', 'Missing Telegram webhook secret token.');
  if (!timingSafeEqualStr(expectedToken, providedHeader)) {
    return err('TELEGRAM_TOKEN_INVALID', 'Invalid Telegram webhook secret token.');
  }
  return ok({ verified: true });
}

function parseAgentChatCommand(text) {
  const clean = String(text || '').trim();
  const m = /^(?:\/agent|@agent)\s+([a-zA-Z0-9_-]{1,32})\s+([\s\S]+)$/.exec(clean);
  if (!m) return err('CMD_SYNTAX', 'Expected syntax: /agent <agent-name> <prompt>');
  const prompt = m[2].trim();
  const scan = scanUntrustedText(prompt);
  return ok({
    targetAgent: m[1].toLowerCase(),
    prompt,
    quarantined: !scan.safe,
    riskScore: scan.riskScore,
  });
}

function createProjectDevInbox(projectSlug) {
  const slug = String(projectSlug || 'project').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 40);
  const address = `${slug}@inbox.natero.local`;
  const messages = [];
  return {
    address,
    receive({ from, subject, htmlOrText }) {
      const safePlain = String(htmlOrText || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\s+/g, ' ')
        .trim();
      const env = wrapUntrustedEnvelope(`email:${from || 'unknown'}`, `${subject || ''}\n${safePlain}`);
      const rec = { id: `mail-${messages.length + 1}`, from: String(from || 'unknown'), subject: String(subject || '(no subject)'), safeBody: env.wrapped, quarantined: !env.scan.safe, receivedAt: new Date().toISOString() };
      messages.push(rec);
      return ok(rec);
    },
    draftReply({ to, subject, body }) {
      return ok({ mode: 'draft-only', from: address, to: String(to || ''), subject: String(subject || ''), body: String(body || ''), requiresHumanSend: true });
    },
    list() {
      return [...messages];
    },
  };
}

function buildCurlPushNotification({ endpoint, title, body, tokenEnvVar = 'NATERO_PUSH_TOKEN' }) {
  let parsed;
  try {
    parsed = new URL(String(endpoint || ''));
  } catch (_e) {
    return err('PUSH_URL_INVALID', 'Invalid push webhook URL.');
  }
  if (parsed.protocol !== 'https:') return err('PUSH_HTTPS_ONLY', 'Push webhook must use https://.');
  if (!/^[A-Z_][A-Z0-9_]{2,40}$/.test(String(tokenEnvVar || ''))) {
    return err('PUSH_ENV_INVALID', 'Token must be referenced by a safe uppercase environment variable name.');
  }
  const payload = JSON.stringify({ title: String(title || 'Natero').slice(0, 120), body: String(body || '').slice(0, 500) });
  return ok({
    endpoint: parsed.toString(),
    envVar: tokenEnvVar,
    command: `curl -fsS -X POST "${parsed.toString()}" -H "Authorization: Bearer \${${tokenEnvVar}}" -H "Content-Type: application/json" -d '${payload.replace(/'/g, "'\\''")}'`,
  });
}

// --- #60 Multi-Device: Lock-Screen Digest, Cross-Computer Handoff, Smart Host Scheduler & Collab Lease ---
function buildLockScreenDigest({ projectName = 'workspace', agents = [], pendingApprovals = 0, burnUsd = 0 } = {}) {
  const running = agents.filter((a) => a.status === 'running').length;
  return {
    project: String(projectName).slice(0, 48),
    runningAgents: running,
    totalAgents: agents.length,
    pendingApprovals: Math.max(0, Number(pendingApprovals) || 0),
    burnUsd: Number(Number(burnUsd || 0).toFixed(2)),
    headline: `${running}/${agents.length} live · ${pendingApprovals} approvals · $${Number(burnUsd || 0).toFixed(2)}`,
    updatedAt: new Date().toISOString(),
  };
}

function createSignedHandoffEnvelope({ sessionId, fromHost, toHost, summary, secret, ttlMs = 10 * 60 * 1000, nowMs = Date.now() }) {
  if (!sessionId || !secret) return err('HANDOFF_ARGS', 'sessionId and signing secret are required.');
  const payload = {
    sessionId: String(sessionId),
    fromHost: String(fromHost || 'host-a'),
    toHost: String(toHost || 'host-b'),
    summary: String(summary || '').slice(0, 2000),
    iat: nowMs,
    exp: nowMs + ttlMs,
  };
  const serialized = JSON.stringify(payload);
  const sha256 = crypto.createHash('sha256').update(serialized).digest('hex');
  const sig = crypto.createHmac('sha256', String(secret)).update(`${serialized}.${sha256}`).digest('hex');
  return ok({ payload, sha256, sig });
}

function verifySignedHandoffEnvelope(envelope, secret, nowMs = Date.now()) {
  if (!envelope?.payload || !envelope?.sha256 || !envelope?.sig || !secret) {
    return err('HANDOFF_MALFORMED', 'Incomplete signed handoff envelope.');
  }
  const serialized = JSON.stringify(envelope.payload);
  const expectedSha = crypto.createHash('sha256').update(serialized).digest('hex');
  if (!timingSafeEqualStr(expectedSha, envelope.sha256)) {
    return err('HANDOFF_TAMPERED', 'Handoff payload SHA-256 checksum mismatch.');
  }
  const expectedSig = crypto.createHmac('sha256', String(secret)).update(`${serialized}.${expectedSha}`).digest('hex');
  if (!timingSafeEqualStr(expectedSig, envelope.sig)) {
    return err('HANDOFF_BAD_SIG', 'Handoff HMAC signature verification failed.');
  }
  if (nowMs > Number(envelope.payload.exp || 0)) {
    return err('HANDOFF_EXPIRED', 'Handoff envelope has expired.');
  }
  return ok(envelope.payload);
}

function selectOptimalHost(hosts = [], { minFreeRamMb = 1024 } = {}) {
  const eligible = hosts.filter(
    (h) => h && h.online !== false && Number(h.freeRamMb || 0) >= minFreeRamMb && Number(h.cpuIdlePct || 0) >= 15
  );
  if (eligible.length === 0) {
    return err('NO_ELIGIBLE_HOST', `No online host meets >= ${minFreeRamMb} MiB free RAM and >= 15% CPU headroom.`);
  }
  const scored = eligible
    .map((h) => ({
      host: h,
      score: Number(h.freeRamMb || 0) * 0.4 + Number(h.cpuIdlePct || 0) * 35 - Number(h.activeAgents || 0) * 400,
    }))
    .sort((a, b) => b.score - a.score);
  return ok({ selected: scored[0].host, score: Math.round(scored[0].score), candidates: scored.length });
}

function createCollabLeaseManager({ leaseTtlMs = 30_000 } = {}) {
  const leases = new Map();
  return {
    acquire({ agentId, operatorId, nowMs = Date.now() }) {
      const cur = leases.get(agentId);
      if (cur && cur.exp > nowMs && cur.operatorId !== operatorId) {
        return err('LEASE_HELD', `Agent "${agentId}" is actively controlled by ${cur.operatorId} until ${cur.exp}.`);
      }
      const next = { agentId, operatorId, exp: nowMs + leaseTtlMs };
      leases.set(agentId, next);
      return ok(next);
    },
    release({ agentId, operatorId }) {
      const cur = leases.get(agentId);
      if (cur && cur.operatorId === operatorId) leases.delete(agentId);
      return ok({ released: true });
    },
    active(nowMs = Date.now()) {
      return Array.from(leases.values()).filter((l) => l.exp > nowMs);
    },
  };
}

module.exports = {
  ISSUE_TRACKER_ADAPTERS,
  normalizeTrackerIssue,
  importIssuesToBacklog,
  verifySlackSignature,
  verifyTelegramToken,
  parseAgentChatCommand,
  createProjectDevInbox,
  buildCurlPushNotification,
  buildLockScreenDigest,
  createSignedHandoffEnvelope,
  verifySignedHandoffEnvelope,
  selectOptimalHost,
  createCollabLeaseManager,
};
