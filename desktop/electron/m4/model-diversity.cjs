'use strict';

/**
 * Natero M4 — Model Diversity & Anti-Sycophancy Policy (#19)
 * Enforces cross-provider independent review (`authorProvider !== reviewerProvider`),
 * red-team/devil's-advocate gating for high-impact changes, dissent scoring,
 * and deterministic sycophancy flag detection.
 */

const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');

const HIGH_IMPACT_CATEGORIES = Object.freeze([
  'security',
  'auth',
  'billing',
  'migration',
  'release',
  'infra',
  'policy',
  'legal',
]);

const HIGH_IMPACT_SET = new Set(HIGH_IMPACT_CATEGORIES);

const SYCOPHANCY_PHRASES = Object.freeze([
  { id: 'BLANKET_PRAISE', weight: 30, re: /\b(?:lgtm|looks great|looks perfect|everything looks good|no issues found|flawless|brilliant approach|100% agree)\b/i },
  { id: 'UNCRITICAL_AGREEMENT', weight: 25, re: /\b(?:completely agree|couldn't agree more|absolutely right|totally right|spot on|great idea)\b/i },
  { id: 'RUBBER_STAMP_SHORT', weight: 20, re: /^\s*(?:approved|lgtm|ok|looks good|ship it)[.!]*\s*$/i },
  { id: 'ZERO_RISK_CLAIM', weight: 25, re: /\b(?:zero risk|no downside|no trade-?offs|cannot fail|impossible to break)\b/i },
]);

const DISSENT_SIGNALS = Object.freeze([
  { id: 'RISK_IDENTIFIED', weight: 25, re: /\b(?:risk|vulnerability|regression|failure mode|edge case|race condition|leak|bypass)\b/i },
  { id: 'COUNTER_ARGUMENT', weight: 25, re: /\b(?:however|disagree|counterexample|alternatively|trade-?off|concern|instead of|weakness|assumption)\b/i },
  { id: 'BLOCKING_FINDING', weight: 30, re: /\b(?:blocker|must fix|p0|p1|fail-?closed|missing check|unhandled|tamper)\b/i },
  { id: 'EVIDENCE_CITATION', weight: 20, re: /(?:\b[a-z0-9_/-]+\.(?:cjs|mjs|ts|tsx|py|yaml|json|md)(?::\d+)?\b|`[^`]{3,60}`)/i },
]);

function normalizeProvider(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'agy') return 'antigravity';
  if (s === 'claude-code') return 'claude';
  return s;
}

function evaluateModelDiversity({
  authorProvider,
  reviewerProvider,
  allowSingleProviderWaiver = false,
  waiverReason = '',
} = {}) {
  const authorRes = requireNonEmptyString(authorProvider, 'authorProvider', 64);
  if (!authorRes.ok) return authorRes;
  const reviewerRes = requireNonEmptyString(reviewerProvider, 'reviewerProvider', 64);
  if (!reviewerRes.ok) return reviewerRes;

  const normAuthor = normalizeProvider(authorRes.value);
  const normReviewer = normalizeProvider(reviewerRes.value);

  if (normAuthor !== normReviewer) {
    return ok({
      allowed: true,
      diverse: true,
      reducedDiversity: false,
      authorProvider: normAuthor,
      reviewerProvider: normReviewer,
      reason: `Independent cross-provider review satisfied (${normAuthor} -> ${normReviewer}).`,
    });
  }

  if (allowSingleProviderWaiver === true) {
    const cleanReason = typeof waiverReason === 'string' ? waiverReason.trim() : '';
    if (cleanReason.length < 10) {
      return err(
        'WAIVER_REASON_REQUIRED',
        'Single-provider waiver requires a documented reason of at least 10 characters.'
      );
    }
    return ok({
      allowed: true,
      diverse: false,
      reducedDiversity: true,
      authorProvider: normAuthor,
      reviewerProvider: normReviewer,
      waiverReason: cleanReason,
      reason: `Reduced-diversity waiver applied for single-provider review (${normAuthor}).`,
    });
  }

  return err(
    'SAME_PROVIDER_REVIEW_DENIED',
    `Self-review rejected: authorProvider and reviewerProvider must differ (both "${normAuthor}").`
  );
}

function requiresRedTeamGate({
  categories = [],
  filesChanged = 0,
  linesChanged = 0,
  touchesSecrets = false,
  touchesPermissions = false,
} = {}) {
  const matchedCategories = [];
  if (Array.isArray(categories)) {
    for (const c of categories) {
      const norm = String(c || '').trim().toLowerCase();
      if (HIGH_IMPACT_SET.has(norm) && !matchedCategories.includes(norm)) {
        matchedCategories.push(norm);
      }
    }
  }

  const reasons = [];
  if (matchedCategories.length > 0) {
    reasons.push(`high-impact categories: ${matchedCategories.join(', ')}`);
  }
  if (touchesSecrets) reasons.push('touches secret handling or credentials');
  if (touchesPermissions) reasons.push('touches ACL/permissions or sandbox boundaries');
  if (Number(filesChanged) >= 10) reasons.push(`wide blast radius (${filesChanged} files)`);
  if (Number(linesChanged) >= 400) reasons.push(`large diff (${linesChanged} lines)`);

  return ok({
    required: reasons.length > 0,
    devilsAdvocateMandatory: reasons.length > 0,
    matchedCategories,
    reasons,
  });
}

function analyzeSycophancyAndDissent({ reviewText, verdict = 'comment', objectionsCount = null } = {}) {
  const text = typeof reviewText === 'string' ? reviewText.trim() : '';
  if (!text) {
    return err('VALIDATION_ERROR', 'reviewText must be a non-empty string');
  }

  const sycophancyFlags = [];
  let sycophancyScore = 0;
  for (const rule of SYCOPHANCY_PHRASES) {
    if (rule.re.test(text)) {
      sycophancyFlags.push(rule.id);
      sycophancyScore += rule.weight;
    }
  }

  const dissentSignals = [];
  let dissentScore = 0;
  for (const rule of DISSENT_SIGNALS) {
    if (rule.re.test(text)) {
      dissentSignals.push(rule.id);
      dissentScore += rule.weight;
    }
  }

  if (Number.isInteger(objectionsCount) && objectionsCount > 0) {
    dissentScore += Math.min(30, objectionsCount * 10);
  }
  if (text.length < 40 && /^approv/i.test(String(verdict))) {
    sycophancyFlags.push('THIN_APPROVAL');
    sycophancyScore += 30;
  }

  const boundedSyc = Math.min(100, sycophancyScore);
  const boundedDissent = Math.min(100, dissentScore);
  const isSycophantic = boundedSyc >= 50 || (boundedSyc >= 25 && boundedDissent < 20);
  const dissentSeverity =
    boundedDissent >= 60 ? 'high' : boundedDissent >= 30 ? 'moderate' : 'low';

  return ok({
    sycophancyScore: boundedSyc,
    sycophancyFlags,
    isSycophantic,
    dissentScore: boundedDissent,
    dissentSignals,
    dissentSeverity,
    verdict: String(verdict || 'comment').toLowerCase(),
  });
}

function evaluateReviewGate({
  authorProvider,
  reviewerProvider,
  reviewText,
  verdict = 'comment',
  impact = {},
  allowSingleProviderWaiver = false,
  waiverReason = '',
} = {}) {
  const diversity = evaluateModelDiversity({
    authorProvider,
    reviewerProvider,
    allowSingleProviderWaiver,
    waiverReason,
  });
  if (!diversity.ok) return diversity;

  const redTeam = requiresRedTeamGate(isPlainObject(impact) ? impact : {});
  if (!redTeam.ok) return redTeam;

  const analysis = analyzeSycophancyAndDissent({ reviewText, verdict });
  if (!analysis.ok) return analysis;

  const blocks = [];
  if (analysis.value.isSycophantic) {
    blocks.push('Review flagged as sycophantic (insufficient critical dissent or evidence).');
  }
  if (redTeam.value.required && analysis.value.dissentScore < 25) {
    blocks.push('High-impact change requires substantive Devil\'s Advocate critique and evidence.');
  }

  return ok({
    passed: blocks.length === 0,
    blocks,
    diversity: diversity.value,
    redTeam: redTeam.value,
    analysis: analysis.value,
  });
}

module.exports = {
  HIGH_IMPACT_CATEGORIES,
  normalizeProvider,
  evaluateModelDiversity,
  requiresRedTeamGate,
  analyzeSycophancyAndDissent,
  evaluateReviewGate,
};
