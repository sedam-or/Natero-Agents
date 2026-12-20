'use strict';

/**
 * Natero M4 — Review Ops, Commit Trailers, Undo Checkpoints & Strict Artifacts (#55)
 * Conversation-linked commit trailer formatter, Conventional Commit validator,
 * git-ref turn undo checkpoint spec, CI failure-to-fix routing envelope,
 * Mermaid securityLevel:'strict' sanitizer, and Artifacts registry validator.
 */

const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');
const { wrapUntrustedEnvelope } = require('../security/prompt-injection.cjs');

const CC_HEADER_RE = /^(feat|fix|security|refactor|docs|test|ci|chore|perf|build|style)(\([a-z0-9._/-]+\))?!?: .{3,100}$/;
const SESSION_ID_RE = /^[A-Za-z0-9._:-]{6,128}$/;
const GIT_REF_RE = /^refs\/natero\/[A-Za-z0-9._/-]{4,180}$/;
const MERMAID_ALLOWED_HEADERS = /^(?:flowchart|graph|sequenceDiagram|stateDiagram-v2|stateDiagram|classDiagram|erDiagram|xychart-beta)\b/;
const MERMAID_DANGEROUS_RE = /(?:<script|<\/script|javascript:|onerror\s*=|onload\s*=|click\s+\S+\s+(?:href\s+|call\s+)?["']?javascript:|click\s+\S+\s+href|%%\{[\s\S]*?['"]?securityLevel['"]?\s*:\s*['"]?loose)/i;

function formatCommitWithTrailer({ message, sessionId, agentName = null, reviewerProvider = null } = {}) {
  const msgRes = requireNonEmptyString(message, 'message', 16_000);
  if (!msgRes.ok) return msgRes;
  const sessRes = requireNonEmptyString(sessionId, 'sessionId', 128);
  if (!sessRes.ok) return sessRes;
  if (!SESSION_ID_RE.test(sessRes.value)) {
    return err('INVALID_SESSION_ID', 'sessionId must be 6-128 chars matching [A-Za-z0-9._:-]');
  }

  const lines = [msgRes.value.trim(), '', `Natero-Session: ${sessRes.value}`];
  if (agentName && typeof agentName === 'string' && agentName.trim()) {
    lines.push(`Natero-Agent: ${agentName.trim().replace(/[\r\n]/g, ' ').slice(0, 80)}`);
  }
  if (reviewerProvider && typeof reviewerProvider === 'string' && reviewerProvider.trim()) {
    lines.push(`Natero-Reviewer: ${reviewerProvider.trim().replace(/[\r\n]/g, ' ').slice(0, 64)}`);
  }
  return ok(lines.join('\n'));
}

function validateConventionalCommit({ header, changedFiles = [] } = {}) {
  const hdrRes = requireNonEmptyString(header, 'header', 200);
  if (!hdrRes.ok) return hdrRes;
  if (hdrRes.value.includes('\n') || hdrRes.value.includes('\r')) {
    return err('INVALID_COMMIT_HEADER', 'Commit header must be a single line');
  }
  if (!CC_HEADER_RE.test(hdrRes.value)) {
    return err(
      'INVALID_COMMIT_HEADER',
      'Header must follow Conventional Commits: <type>(<scope>)?: <description>'
    );
  }
  const type = hdrRes.value.split(/[:(]/)[0];
  return ok({
    valid: true,
    type,
    header: hdrRes.value,
    fileCount: Array.isArray(changedFiles) ? changedFiles.length : 0,
  });
}

function createTurnUndoCheckpointSpec({ agentId, turnIndex, gitRef, commitSha = null, nowIso = new Date().toISOString() } = {}) {
  const agRes = requireNonEmptyString(agentId, 'agentId', 128);
  if (!agRes.ok) return agRes;
  const idx = Number(turnIndex);
  if (!Number.isInteger(idx) || idx < 0) {
    return err('VALIDATION_ERROR', 'turnIndex must be a non-negative integer');
  }
  const refRes = requireNonEmptyString(gitRef, 'gitRef', 200);
  if (!refRes.ok) return refRes;
  if (!GIT_REF_RE.test(refRes.value) || refRes.value.includes('..')) {
    return err('INVALID_GIT_REF', `Undo checkpoint ref must start with refs/natero/: "${refRes.value}"`);
  }
  if (commitSha !== null && !/^[0-9a-f]{40,64}$/i.test(String(commitSha))) {
    return err('INVALID_COMMIT_SHA', 'commitSha must be a 40-64 char hex SHA');
  }

  return ok({
    agentId: agRes.value,
    turnIndex: idx,
    gitRef: refRes.value,
    commitSha: commitSha ? String(commitSha).toLowerCase() : null,
    restoreArgs: ['git', 'checkout', refRes.value, '--', '.'],
    shell: false,
    createdAt: nowIso,
  });
}

function buildCiFailureRouteEnvelope({
  workflow,
  job,
  logExcerpt,
  branch = 'dev',
  targetWing = 'dev',
} = {}) {
  const wfRes = requireNonEmptyString(workflow, 'workflow', 128);
  if (!wfRes.ok) return wfRes;
  const jobRes = requireNonEmptyString(job, 'job', 128);
  if (!jobRes.ok) return jobRes;
  const logRes = requireNonEmptyString(logExcerpt, 'logExcerpt', 16_000);
  if (!logRes.ok) return logRes;

  const envelope = wrapUntrustedEnvelope(`ci:${wfRes.value}:${jobRes.value}`, logRes.value);
  return ok({
    workflow: wfRes.value,
    job: jobRes.value,
    branch: String(branch || 'dev').slice(0, 120),
    targetWing: String(targetWing || 'dev').toLowerCase(),
    quarantined: envelope.scan.riskScore >= 50,
    scan: envelope.scan,
    wrappedLog: envelope.wrapped,
  });
}

function sanitizeMermaidDiagram(source) {
  const srcRes = requireNonEmptyString(source, 'source', 32_000);
  if (!srcRes.ok) return srcRes;
  if (MERMAID_DANGEROUS_RE.test(srcRes.value)) {
    return err('UNSAFE_MERMAID', 'Mermaid source contains disallowed script, click handler, or loose security directive');
  }
  const firstNonComment = srcRes.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('%%'));
  if (!firstNonComment || !MERMAID_ALLOWED_HEADERS.test(firstNonComment)) {
    return err('UNSUPPORTED_MERMAID_TYPE', 'Unsupported or missing Mermaid diagram type header');
  }
  return ok({
    securityLevel: 'strict',
    source: srcRes.value,
    diagramType: firstNonComment.split(/\s+/)[0],
  });
}

function validateArtifactEntry(entry) {
  if (!isPlainObject(entry)) {
    return err('VALIDATION_ERROR', 'Artifact entry must be an object');
  }
  const idRes = requireNonEmptyString(entry.id, 'id', 128);
  if (!idRes.ok) return idRes;
  const pathRes = requireNonEmptyString(entry.path, 'path', 2048);
  if (!pathRes.ok) return pathRes;
  if (pathRes.value.includes('..') || pathRes.value.startsWith('/')) {
    return err('UNSAFE_ARTIFACT_PATH', 'Artifact path must be workspace-relative without traversal');
  }
  const sha = String(entry.sha256 || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha)) {
    return err('INVALID_SHA256', 'Artifact sha256 must be a 64-char hex digest');
  }
  const sizeBytes = Number(entry.sizeBytes);
  if (!Number.isInteger(sizeBytes) || sizeBytes < 0) {
    return err('VALIDATION_ERROR', 'sizeBytes must be a non-negative integer');
  }
  return ok({
    id: idRes.value,
    path: pathRes.value,
    sha256: sha,
    sizeBytes,
    mimeType: typeof entry.mimeType === 'string' ? entry.mimeType.trim() : 'application/octet-stream',
    sessionId: typeof entry.sessionId === 'string' ? entry.sessionId.trim() : null,
  });
}

module.exports = {
  formatCommitWithTrailer,
  validateConventionalCommit,
  createTurnUndoCheckpointSpec,
  buildCiFailureRouteEnvelope,
  sanitizeMermaidDiagram,
  validateArtifactEntry,
};
