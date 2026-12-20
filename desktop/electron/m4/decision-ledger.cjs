'use strict';

/**
 * Natero M4 — Append-Only SHA-256 Hash-Chained Decision Ledger (#20)
 * Every decision entry commits to the previous entry's SHA-256 hash so any
 * mutation, reordering, or deletion is immediately detected by verifyLedgerIntegrity().
 */

const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');

const GENESIS_HASH = '0'.repeat(64);
const VALID_VERDICTS = new Set(['approved', 'rejected', 'deferred', 'waived', 'escalated']);

function canonicalizeEntryBody(entry) {
  return JSON.stringify({
    seq: entry.seq,
    id: entry.id,
    prevHash: entry.prevHash,
    timestamp: entry.timestamp,
    wing: entry.wing,
    title: entry.title,
    summary: entry.summary,
    verdict: entry.verdict,
    authorProvider: entry.authorProvider,
    reviewerProvider: entry.reviewerProvider,
    dissentSeverity: entry.dissentSeverity,
    tags: entry.tags,
    evidenceRefs: entry.evidenceRefs,
  });
}

function computeEntryHash(entry) {
  return crypto.createHash('sha256').update(canonicalizeEntryBody(entry), 'utf8').digest('hex');
}

function appendDecisionEntry({
  ledger = [],
  id = null,
  wing = 'general',
  title,
  summary,
  verdict,
  authorProvider = '',
  reviewerProvider = '',
  dissentSeverity = 'low',
  tags = [],
  evidenceRefs = [],
  timestamp = new Date().toISOString(),
} = {}) {
  if (!Array.isArray(ledger)) {
    return err('VALIDATION_ERROR', 'ledger must be an array');
  }
  const integrity = verifyLedgerIntegrity(ledger);
  if (!integrity.ok) {
    return err(
      'LEDGER_TAMPERED',
      `Refusing to append to tampered ledger: ${integrity.error.message}`,
      integrity.error.details
    );
  }

  const titleRes = requireNonEmptyString(title, 'title', 240);
  if (!titleRes.ok) return titleRes;
  const summaryRes = requireNonEmptyString(summary, 'summary', 8000);
  if (!summaryRes.ok) return summaryRes;

  const normVerdict = String(verdict || '').trim().toLowerCase();
  if (!VALID_VERDICTS.has(normVerdict)) {
    return err('INVALID_VERDICT', `Unsupported decision verdict: "${verdict}"`);
  }

  const prev = ledger.length > 0 ? ledger[ledger.length - 1] : null;
  const entry = {
    seq: ledger.length + 1,
    id: typeof id === 'string' && id.trim() ? id.trim() : `dec-${crypto.randomUUID()}`,
    prevHash: prev ? prev.entryHash : GENESIS_HASH,
    timestamp: String(timestamp),
    wing: String(wing || 'general').trim().toLowerCase(),
    title: titleRes.value,
    summary: summaryRes.value,
    verdict: normVerdict,
    authorProvider: String(authorProvider || '').trim().toLowerCase(),
    reviewerProvider: String(reviewerProvider || '').trim().toLowerCase(),
    dissentSeverity: ['low', 'moderate', 'high'].includes(dissentSeverity) ? dissentSeverity : 'low',
    tags: Array.isArray(tags) ? [...new Set(tags.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean))] : [],
    evidenceRefs: Array.isArray(evidenceRefs) ? evidenceRefs.map((r) => String(r || '').trim()).filter(Boolean) : [],
  };
  entry.entryHash = computeEntryHash(entry);

  return ok({
    ledger: [...ledger, entry],
    entry,
  });
}

function verifyLedgerIntegrity(ledger) {
  if (!Array.isArray(ledger)) {
    return err('VALIDATION_ERROR', 'ledger must be an array');
  }
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < ledger.length; i += 1) {
    const item = ledger[i];
    if (!isPlainObject(item)) {
      return err('CORRUPT_ENTRY', `Ledger entry at index ${i} is not an object`, { index: i });
    }
    if (item.seq !== i + 1) {
      return err('SEQUENCE_BROKEN', `Expected seq=${i + 1} at index ${i}, got ${item.seq}`, { index: i });
    }
    if (item.prevHash !== expectedPrev) {
      return err('CHAIN_BROKEN', `prevHash mismatch at seq=${item.seq}`, { index: i, seq: item.seq });
    }
    const expectedHash = computeEntryHash(item);
    if (item.entryHash !== expectedHash) {
      return err('HASH_MISMATCH', `entryHash tamper detected at seq=${item.seq}`, { index: i, seq: item.seq });
    }
    expectedPrev = item.entryHash;
  }
  return ok({
    valid: true,
    length: ledger.length,
    headHash: expectedPrev,
  });
}

function queryDecisionLedger(ledger = [], filters = {}) {
  if (!Array.isArray(ledger)) {
    return err('VALIDATION_ERROR', 'ledger must be an array');
  }
  const f = isPlainObject(filters) ? filters : {};
  const wing = f.wing ? String(f.wing).trim().toLowerCase() : null;
  const verdict = f.verdict ? String(f.verdict).trim().toLowerCase() : null;
  const provider = f.provider ? String(f.provider).trim().toLowerCase() : null;
  const tag = f.tag ? String(f.tag).trim().toLowerCase() : null;
  const query = f.query ? String(f.query).trim().toLowerCase() : null;
  const sinceMs = f.sinceIso ? Date.parse(f.sinceIso) : null;
  const untilMs = f.untilIso ? Date.parse(f.untilIso) : null;

  const matches = ledger.filter((entry) => {
    if (!isPlainObject(entry)) return false;
    if (wing && entry.wing !== wing) return false;
    if (verdict && entry.verdict !== verdict) return false;
    if (provider && entry.authorProvider !== provider && entry.reviewerProvider !== provider) return false;
    if (tag && !(Array.isArray(entry.tags) && entry.tags.includes(tag))) return false;
    if (Number.isFinite(sinceMs) && Date.parse(entry.timestamp) < sinceMs) return false;
    if (Number.isFinite(untilMs) && Date.parse(entry.timestamp) > untilMs) return false;
    if (query) {
      const hay = `${entry.title || ''} ${entry.summary || ''} ${(entry.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  return ok(matches);
}

module.exports = {
  GENESIS_HASH,
  VALID_VERDICTS,
  computeEntryHash,
  appendDecisionEntry,
  verifyLedgerIntegrity,
  queryDecisionLedger,
};
