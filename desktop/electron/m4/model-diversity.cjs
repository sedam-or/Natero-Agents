'use strict';

function normalizeProvider(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'agy') return 'antigravity';
  if (s === 'claude-code') return 'claude';
  return s;
}

module.exports = { normalizeProvider };
