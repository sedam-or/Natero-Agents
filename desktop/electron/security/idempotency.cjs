'use strict';

/**
 * Bounded TTL Idempotency-Key store for mutating orchestration/MCP routes.
 * Prevents duplicate execution on retries (e.g. mobile reconnects or CLI retries).
 */

function createIdempotencyStore({ ttlMs = 10 * 60 * 1000, maxEntries = 500, nowFn = () => Date.now() } = {}) {
  const entries = new Map();

  function prune(now) {
    for (const [k, v] of entries.entries()) {
      if (v.status === 'done' && now - v.completedAt > ttlMs) {
        entries.delete(k);
      }
    }
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = entries.get(oldestKey);
      if (oldest && oldest.status === 'in_flight') break;
      entries.delete(oldestKey);
    }
  }

  function begin(compositeKey) {
    const now = nowFn();
    prune(now);
    const existing = entries.get(compositeKey);
    if (existing) {
      if (existing.status === 'in_flight') {
        return { state: 'in_flight' };
      }
      if (existing.status === 'done' && now - existing.completedAt <= ttlMs) {
        return { state: 'replayed', statusCode: existing.statusCode, payload: existing.payload };
      }
      entries.delete(compositeKey);
    }
    entries.set(compositeKey, { status: 'in_flight', startedAt: now });
    return { state: 'new' };
  }

  function complete(compositeKey, statusCode, payload) {
    const now = nowFn();
    entries.set(compositeKey, {
      status: 'done',
      statusCode,
      payload,
      completedAt: now,
    });
    prune(now);
  }

  function abort(compositeKey) {
    const existing = entries.get(compositeKey);
    if (existing && existing.status === 'in_flight') {
      entries.delete(compositeKey);
    }
  }

  function size() {
    return entries.size;
  }

  return {
    begin,
    complete,
    abort,
    size,
  };
}

module.exports = {
  createIdempotencyStore,
};
