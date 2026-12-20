'use strict';

/**
 * Natero M4 — Anti-Rot Context Budgets, Fresh-Context Reviewer Spec & Compaction Detector (#20)
 * Prevents context drift and confirmation bias via hard per-role token budgets (75% warn / 90% handoff),
 * bias-stripped reviewer spawn envelopes, and compaction-rot detection.
 */

const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');
const { normalizeProvider } = require('./model-diversity.cjs');

const DEFAULT_WARN_RATIO = 0.75;
const DEFAULT_HANDOFF_RATIO = 0.9;

const ROLE_TOKEN_BUDGETS = Object.freeze({
  ceo: 120_000,
  coordinator: 120_000,
  architect: 140_000,
  fullstack: 160_000,
  frontend: 140_000,
  backend: 160_000,
  qa: 120_000,
  security: 140_000,
  auditor: 120_000,
  design: 100_000,
  growth: 100_000,
  finance: 100_000,
  legal: 120_000,
  ops: 120_000,
  default: 128_000,
});

function getRoleTokenBudget(role) {
  const key = String(role || 'default').trim().toLowerCase();
  return ROLE_TOKEN_BUDGETS[key] || ROLE_TOKEN_BUDGETS.default;
}

function evaluateContextBudget({
  role = 'default',
  usedTokens,
  customBudget = null,
  warnRatio = DEFAULT_WARN_RATIO,
  handoffRatio = DEFAULT_HANDOFF_RATIO,
} = {}) {
  const used = Number(usedTokens);
  if (!Number.isFinite(used) || used < 0) {
    return err('VALIDATION_ERROR', 'usedTokens must be a non-negative finite number');
  }
  const budget =
    customBudget !== null && customBudget !== undefined
      ? Number(customBudget)
      : getRoleTokenBudget(role);
  if (!Number.isFinite(budget) || budget <= 0) {
    return err('VALIDATION_ERROR', 'token budget must be a positive finite number');
  }

  const ratio = used / budget;
  let state = 'healthy';
  let recommendedAction = 'continue';
  if (ratio >= handoffRatio) {
    state = 'handoff_required';
    recommendedAction = 'compact_and_spawn_fresh_context';
  } else if (ratio >= warnRatio) {
    state = 'warning';
    recommendedAction = 'prepare_handoff_summary';
  }

  return ok({
    role: String(role || 'default').toLowerCase(),
    usedTokens: Math.round(used),
    budgetTokens: Math.round(budget),
    ratio: Number(ratio.toFixed(4)),
    percentUsed: Number((ratio * 100).toFixed(1)),
    state,
    recommendedAction,
  });
}

function buildFreshReviewerSpec({
  authorProvider,
  reviewerProvider,
  taskGoal,
  diffText = '',
  artifactPaths = [],
  acceptanceCriteria = [],
  authorTranscript = null, // deliberately excluded to prevent reasoning bias
  authorConfidenceNote = null, // deliberately excluded
} = {}) {
  const aRes = requireNonEmptyString(authorProvider, 'authorProvider', 64);
  if (!aRes.ok) return aRes;
  const rRes = requireNonEmptyString(reviewerProvider, 'reviewerProvider', 64);
  if (!rRes.ok) return rRes;
  const gRes = requireNonEmptyString(taskGoal, 'taskGoal', 8000);
  if (!gRes.ok) return gRes;

  const normAuthor = normalizeProvider(aRes.value);
  const normReviewer = normalizeProvider(rRes.value);
  if (normAuthor === normReviewer) {
    return err(
      'SAME_PROVIDER_REVIEW_DENIED',
      `Fresh-context reviewer must use a different provider than author ("${normAuthor}").`
    );
  }

  const cleanArtifacts = Array.isArray(artifactPaths)
    ? artifactPaths.map((p) => String(p || '').trim()).filter((p) => p && !p.includes('\0'))
    : [];
  const cleanCriteria = Array.isArray(acceptanceCriteria)
    ? acceptanceCriteria.map((c) => String(c || '').trim()).filter(Boolean)
    : [];
  const strippedFields = [];
  if (authorTranscript !== null && authorTranscript !== undefined) strippedFields.push('authorTranscript');
  if (authorConfidenceNote !== null && authorConfidenceNote !== undefined) strippedFields.push('authorConfidenceNote');

  const safeDiff = typeof diffText === 'string' ? diffText.slice(0, 64_000) : '';
  return ok({
    mode: 'fresh-context-reviewer',
    resumeSessionId: null,
    authorProvider: normAuthor,
    reviewerProvider: normReviewer,
    strippedBiasFields: strippedFields,
    taskGoal: gRes.value,
    artifactPaths: cleanArtifacts,
    acceptanceCriteria: cleanCriteria,
    diffText: safeDiff,
    diffTruncated: typeof diffText === 'string' && diffText.length > 64_000,
    reviewerDirective:
      'Evaluate ONLY the concrete goal, acceptance criteria, artifact paths, and diff below. Look actively for regressions, missing edge cases, security gaps, and unverified assumptions.',
  });
}

function detectCompactionRot({
  compactionCount = 0,
  constraintsBefore = [],
  constraintsAfter = [],
  repeatedQuestionsCount = 0,
  maxSafeCompactions = 2,
} = {}) {
  const count = Math.max(0, Math.floor(Number(compactionCount) || 0));
  const repeated = Math.max(0, Math.floor(Number(repeatedQuestionsCount) || 0));
  const before = Array.isArray(constraintsBefore)
    ? constraintsBefore.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
    : [];
  const afterSet = new Set(
    Array.isArray(constraintsAfter)
      ? constraintsAfter.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
      : []
  );

  const droppedConstraints = before.filter((c) => !afterSet.has(c));
  const reasons = [];
  if (droppedConstraints.length > 0) {
    reasons.push(`Dropped ${droppedConstraints.length} invariant constraint(s) across compaction`);
  }
  if (count > maxSafeCompactions) {
    reasons.push(`Compaction count (${count}) exceeds safe threshold (${maxSafeCompactions})`);
  }
  if (repeated >= 2) {
    reasons.push(`Agent repeated ${repeated} already-resolved question(s)`);
  }

  return ok({
    rotDetected: reasons.length > 0,
    severity: droppedConstraints.length > 0 ? 'high' : reasons.length > 0 ? 'moderate' : 'none',
    compactionCount: count,
    droppedConstraints,
    repeatedQuestionsCount: repeated,
    reasons,
    recommendedAction: reasons.length > 0 ? 'spawn_fresh_context_with_handoff' : 'continue',
  });
}

function detectCircularDelegation({ edges = [] } = {}) {
  if (!Array.isArray(edges)) {
    return err('VALIDATION_ERROR', 'edges must be an array');
  }
  const adj = new Map();
  for (const e of edges) {
    if (!isPlainObject(e)) continue;
    const from = String(e.from || '').trim();
    const to = String(e.to || '').trim();
    if (!from || !to) continue;
    if (!adj.has(from)) adj.set(from, []);
    adj.get(from).push(to);
  }

  const visiting = new Set();
  const visited = new Set();
  const cycles = [];

  function dfs(node, trail) {
    if (visiting.has(node)) {
      const start = trail.indexOf(node);
      cycles.push([...trail.slice(start), node]);
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const nxt of adj.get(node) || []) {
      dfs(nxt, [...trail, node]);
    }
    visiting.delete(node);
    visited.add(node);
  }

  for (const node of adj.keys()) {
    dfs(node, []);
  }

  if (cycles.length > 0) {
    return err(
      'CIRCULAR_DELEGATION_REFUSED',
      `Circular delegation detected: ${cycles[0].join(' -> ')}`,
      { cycles }
    );
  }
  return ok({ cyclic: false, cycles: [] });
}

module.exports = {
  DEFAULT_WARN_RATIO,
  DEFAULT_HANDOFF_RATIO,
  ROLE_TOKEN_BUDGETS,
  getRoleTokenBudget,
  evaluateContextBudget,
  buildFreshReviewerSpec,
  detectCompactionRot,
  detectCircularDelegation,
};
