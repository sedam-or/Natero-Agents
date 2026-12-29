'use strict';

/**
 * Natero v1.0.7 — Explicit Ticket IDs & Bounded Structured Handoff Engine
 * Pure, fail-closed orchestration logic:
 *  - Deterministic explicit ticket IDs (e.g. TRL-S1-01, never reusing deleted IDs)
 *  - Bounded max-cycles guard + circular delegation refusal (reuses m4/anti-rot)
 *  - Prompt-injection quarantine on untrusted handoff payloads (reuses security/prompt-injection)
 *  - Real git diff + touchedFiles collector (shell: false, 64 KiB cap)
 */

const { openChecks } = require('./divisions.cjs');
const { execFileSync } = require('child_process');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject } = require('../core/validation.cjs');
const { detectCircularDelegation } = require('../m4/anti-rot.cjs');
const { scanUntrustedText } = require('../security/prompt-injection.cjs');

const MAX_DIFF_BYTES = 64 * 1024;
const DIFF_TRUNC_SUFFIX = '\n\n[diff truncated at 64 KiB]';
const DIFF_TRUNC_SUFFIX_BYTES = Buffer.byteLength(DIFF_TRUNC_SUFFIX, 'utf8');
const DEFAULT_MAX_CYCLES = 3;
const HARD_MAX_CYCLES = 10;
const QUARANTINE_RISK_THRESHOLD = 50;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const WINDOWS_ABS_RE = /^[a-zA-Z]:[\\/]/;
const PREFIX_RE = /^[A-Z][A-Z0-9]{1,7}$/;

function deriveTicketPrefix(projectName) {
  const clean = String(projectName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
  if (!clean) return 'NTR';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const acronym = words.map((w) => w[0]).join('').slice(0, 4);
    if (acronym.length >= 2) return acronym;
  }
  const letters = clean.replace(/[^A-Z0-9]/g, '');
  if (letters.length <= 3) return letters.padEnd(2, 'X');
  // Prefer consonants like TARELIS -> TRL, NATERO -> NTR
  const consonants = letters[0] + letters.slice(1).replace(/[AEIOU]/g, '');
  if (consonants.length >= 3) return consonants.slice(0, 3);
  return letters.slice(0, 3);
}

function normalizeTicketPrefix(raw, fallbackProjectName = 'Natero') {
  const s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (PREFIX_RE.test(s)) return s;
  return deriveTicketPrefix(fallbackProjectName);
}

/**
 * Generate a monotonic explicit ticket ID (e.g. TRL-S1-01) that never collides with
 * existing tasks or previously issued sequence numbers.
 */
function generateTicketId({
  prefix,
  projectName = 'Natero',
  sprint = 1,
  existingTasks = [],
  lastSeq = 0,
} = {}) {
  // Without a chosen prefix, keep the one the project's tickets already have.
  const used = (Array.isArray(existingTasks) ? existingTasks : []).map((t) => /^([A-Z0-9]+)-S\d+-\d+$/i.exec(String(t?.ticket_id || '').trim())?.[1]).find(Boolean);
  const pfx = normalizeTicketPrefix(prefix || used, projectName);
  const sprintNum = Math.max(1, Math.min(999, Math.floor(Number(sprint) || 1)));
  const stem = `${pfx}-S${sprintNum}-`;

  let maxSeq = Math.max(0, Math.floor(Number(lastSeq) || 0));
  for (const t of Array.isArray(existingTasks) ? existingTasks : []) {
    const tid = typeof t?.ticket_id === 'string' ? t.ticket_id.trim().toUpperCase() : '';
    if (!tid.startsWith(stem)) continue;
    const suffix = Number.parseInt(tid.slice(stem.length), 10);
    if (Number.isFinite(suffix) && suffix > maxSeq) maxSeq = suffix;
  }

  const nextSeq = maxSeq + 1;
  return {
    ticketId: `${stem}${String(nextSeq).padStart(2, '0')}`,
    nextSeq,
    prefix: pfx,
    sprint: sprintNum,
  };
}

function isSafeRelativePath(p) {
  if (typeof p !== 'string') return false;
  const s = p.trim();
  if (!s || s.length > 300) return false;
  if (CONTROL_CHAR_RE.test(s)) return false;
  if (s.startsWith('/') || s.startsWith('\\') || s.startsWith('~')) return false;
  if (WINDOWS_ABS_RE.test(s)) return false;
  return !s.split(/[\\/]+/).some((seg) => seg === '..');
}

/**
 * Collect compact real git diff & touched file list from a task worktree (shell: false).
 */
function collectWorktreeDiff(worktreePath, { maxBytes = MAX_DIFF_BYTES } = {}) {
  if (!worktreePath || typeof worktreePath !== 'string') {
    return ok({ gitDiff: '', touchedFiles: [], diffTruncated: false });
  }
  const cap = Math.max(1024, Math.min(MAX_DIFF_BYTES, Number(maxBytes) || MAX_DIFF_BYTES));
  try {
    const statusOut = execFileSync('git', ['-C', worktreePath, 'status', '--porcelain'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 4000,
    });
    const touchedFiles = statusOut
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 3)
      .map((l) => l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop().trim())
      .filter(isSafeRelativePath);

    let rawDiff = '';
    try {
      rawDiff = execFileSync('git', ['-C', worktreePath, 'diff', '--unified=3', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 4000,
        maxBuffer: 2 * 1024 * 1024,
      });
    } catch {
      rawDiff = execFileSync('git', ['-C', worktreePath, 'diff', '--unified=3'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 4000,
        maxBuffer: 2 * 1024 * 1024,
      });
    }

    const buf = Buffer.from(rawDiff || '', 'utf8');
    const diffTruncated = buf.length > cap;
    const gitDiff = diffTruncated
      ? `${buf.subarray(0, cap - DIFF_TRUNC_SUFFIX_BYTES).toString('utf8')}${DIFF_TRUNC_SUFFIX}`
      : rawDiff || '';

    return ok({
      gitDiff,
      touchedFiles: Array.from(new Set(touchedFiles)).slice(0, 120),
      diffTruncated,
    });
  } catch (e) {
    return err('GIT_DIFF_FAILED', `Could not collect git diff: ${e.message}`);
  }
}

/**
 * Validate & record a structured bounded handoff payload on a task.
 * Enforces:
 *  - maxCycles ceiling (default 3, hard cap 10; explicit humanOverride allows +1 cycle)
 *  - anti-circular delegation via m4/anti-rot.cjs detectCircularDelegation
 *  - safe relative paths in touchedFiles (no .. / absolute / NUL)
 *  - required featureSummary + testInstructions
 *  - prompt-injection scanning (quarantines riskScore >= 50 fail-closed)
 */
function validateAndRecordHandoff({
  task,
  fromAgent,
  toAgent,
  featureSummary,
  gitDiff = '',
  touchedFiles = [],
  residualRisks = [],
  testInstructions = [],
  sources = [],
  openQuestions = [],
  maxCycles = null,
  humanOverride = false,
  branchName = null,
  worktreePath = null,
  nowIso = new Date().toISOString(),
} = {}) {
  if (!isPlainObject(task)) {
    return err('VALIDATION_ERROR', 'Valid task object is required.');
  }
  const from = typeof fromAgent === 'string' ? fromAgent.trim() : '';
  const to = typeof toAgent === 'string' ? toAgent.trim() : '';
  if (!from || !to) {
    return err('VALIDATION_ERROR', 'Both fromAgent and toAgent are required.');
  }
  if (from.toLowerCase() === to.toLowerCase()) {
    return err('SELF_HANDOFF_DENIED', `Agent "${from}" cannot hand off to itself.`);
  }

  const summary = typeof featureSummary === 'string' ? featureSummary.trim() : '';
  if (!summary || summary.length > 2000) {
    return err('VALIDATION_ERROR', 'featureSummary is required (1-2000 chars).');
  }

  const tests = Array.isArray(testInstructions)
    ? testInstructions.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 30)
    : (typeof testInstructions === 'string' && testInstructions.trim() ? [testInstructions.trim()] : []);
  if (tests.length === 0) {
    return err('VALIDATION_ERROR', 'At least one testInstruction is required for structured handoff.');
  }

  const risks = Array.isArray(residualRisks)
    ? residualRisks.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 30)
    : [];

  const short = (v) => (Array.isArray(v) ? v : []).map((x) => String(x || '').trim().slice(0, 400)).filter(Boolean).slice(0, 20);
  const usedSources = short(sources);
  const questions = short(openQuestions);

  const cleanFiles = [];
  for (const f of Array.isArray(touchedFiles) ? touchedFiles : []) {
    if (!isSafeRelativePath(f)) {
      return err('UNSAFE_PATH', `Disallowed touchedFiles path "${String(f)}".`);
    }
    if (!cleanFiles.includes(f.trim())) cleanFiles.push(f.trim());
  }

  const history = Array.isArray(task.handoff_history) ? [...task.handoff_history] : [];
  const effectiveMax = Math.max(
    1,
    Math.min(
      HARD_MAX_CYCLES,
      Math.floor(Number(maxCycles ?? task.max_cycles ?? DEFAULT_MAX_CYCLES) || DEFAULT_MAX_CYCLES)
    )
  );
  const nextCycle = (Number(task.cycle_count) || history.length) + 1;

  if (nextCycle > effectiveMax && !humanOverride) {
    return err(
      'MAX_CYCLES_EXCEEDED',
      `Ticket ${task.ticket_id || task.id} exceeded max handoff cycles (${nextCycle}/${effectiveMax}). Escalating to Coordinator / Human review.`,
      { cycle: nextCycle, maxCycles: effectiveMax, escalated: true }
    );
  }

  // Anti-circular check across active edges (skip only if human explicitly granted override)
  if (!humanOverride) {
    const edges = history
      .filter((h) => h && h.fromAgent && h.toAgent && h.status !== 'quarantined')
      .map((h) => ({ from: h.fromAgent, to: h.toAgent }));
    edges.push({ from, to });
    const cycleCheck = detectCircularDelegation({ edges });
    if (!cycleCheck.ok) {
      return cycleCheck;
    }
  }

  // Cap gitDiff at 64 KiB
  const rawDiff = typeof gitDiff === 'string' ? gitDiff : '';
  const diffBuf = Buffer.from(rawDiff, 'utf8');
  const diffTruncated = diffBuf.length > MAX_DIFF_BYTES;
  const safeDiff = diffTruncated
    ? `${diffBuf.subarray(0, MAX_DIFF_BYTES - DIFF_TRUNC_SUFFIX_BYTES).toString('utf8')}${DIFF_TRUNC_SUFFIX}`
    : rawDiff;

  // Fail-closed prompt-injection scan on all untrusted handoff text
  const scanTarget = [summary, safeDiff.slice(0, 8000), ...risks, ...tests, ...usedSources, ...questions].join('\n');
  const scan = scanUntrustedText(scanTarget);
  const quarantined = scan.riskScore >= QUARANTINE_RISK_THRESHOLD && !humanOverride;

  const entry = {
    id: `ho-${Date.now().toString(36)}-${history.length + 1}`,
    ticketId: task.ticket_id || task.id,
    fromAgent: from,
    toAgent: to,
    cycle: nextCycle,
    maxCycles: humanOverride ? Math.max(effectiveMax, nextCycle) : effectiveMax,
    featureSummary: summary,
    gitDiff: safeDiff,
    diffTruncated,
    touchedFiles: cleanFiles,
    residualRisks: risks,
    testInstructions: tests,
    sources: usedSources,
    openQuestions: questions,
    branchName: branchName || task.branch_name || null,
    worktreePath: worktreePath || task.worktree_path || null,
    riskScore: scan.riskScore,
    riskNotes: (scan.findings || []).map((f) => f.message),
    status: quarantined ? 'quarantined' : 'delivered',
    timestamp: nowIso,
  };

  const nextTask = {
    ...task,
    cycle_count: nextCycle,
    max_cycles: entry.maxCycles,
    // Work that still has to be checked is not ready for the user yet.
    status: quarantined ? task.status : openChecks(task).length > 0 ? 'in-progress' : 'review',
    handoff_history: [...history, entry],
    ...(task.stalled_at && !quarantined ? { stalled_at: null, blocked_reason: null } : {}),
    updated_at: nowIso,
  };

  return ok({
    entry,
    task: nextTask,
    quarantined,
    dispatchAllowed: !quarantined,
  });
}

function formatHandoffBrief(entry) {
  const lines = [
    `# Structured Handoff — ${entry.ticketId} (Cycle ${entry.cycle}/${entry.maxCycles})`,
    `From: ${entry.fromAgent} -> To: ${entry.toAgent}`,
    ...(entry.branchName ? [`Branch: ${entry.branchName}`] : []),
    ...(entry.worktreePath ? [`Worktree: ${entry.worktreePath}`] : []),
    '',
    '## Feature Summary',
    entry.featureSummary,
    '',
    '## Touched Files',
    ...(entry.touchedFiles.length > 0 ? entry.touchedFiles.map((f) => `- \`${f}\``) : ['- (none listed)']),
    '',
    '## Residual Risks',
    ...(entry.residualRisks.length > 0 ? entry.residualRisks.map((r) => `- ${r}`) : ['- None reported']),
    '',
    '## Test Instructions',
    ...entry.testInstructions.map((t, i) => `${i + 1}. ${t}`),
    ...(entry.sources?.length ? ['', '## Sources', ...entry.sources.map((x) => `- ${x}`)] : []),
    ...(entry.openQuestions?.length ? ['', '## Open Questions', ...entry.openQuestions.map((x) => `- ${x}`)] : []),
    '',
    'If something you need is missing, send it back with tasks_return instead of guessing.',
  ];
  if (entry.gitDiff && entry.gitDiff.trim()) {
    lines.push('', '## Git Diff', '```diff', entry.gitDiff.slice(0, 12_000), '```');
  }
  return lines.join('\n');
}

module.exports = {
  MAX_DIFF_BYTES,
  DEFAULT_MAX_CYCLES,
  HARD_MAX_CYCLES,
  deriveTicketPrefix,
  normalizeTicketPrefix,
  generateTicketId,
  isSafeRelativePath,
  collectWorktreeDiff,
  validateAndRecordHandoff,
  formatHandoffBrief,
};
