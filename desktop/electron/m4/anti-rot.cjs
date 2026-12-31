'use strict';

/**
 * Natero M4 — Anti-Rot Context Budgets, Fresh-Context Reviewer Spec & Compaction Detector (#20)
 * Prevents context drift and confirmation bias via hard per-role token budgets (75% warn / 90% handoff),
 * bias-stripped reviewer spawn envelopes, and compaction-rot detection.
 */

const { ok, err } = require('../core/result.cjs');
const { isPlainObject,} = require('../core/validation.cjs');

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

module.exports = { detectCircularDelegation };
