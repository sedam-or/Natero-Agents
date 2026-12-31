'use strict';

/** The screen may only point at folders inside a project the user opened (R-91). */

const fs = require('fs');
const path = require('path');

const KEYS = ['workspaceRoot', 'workspacePath', 'cwdOverride'];

function real(p) {
  const full = path.resolve(p);
  try {
    return fs.realpathSync(full);
  } catch {
    return full;
  }
}

/** The first folder in a request that lies outside every project, or null. */
function outsideProjects(payload, rooms) {
  if (!payload || typeof payload !== 'object') return null;
  const asked = KEYS.map((k) => payload[k]).filter((v) => typeof v === 'string' && v);
  if (!asked.length) return null;
  const roots = (rooms() || []).map((r) => r.workspace_path).filter(Boolean).map(real);
  const inside = (p) => roots.some((root) => {
    const rel = path.relative(root, real(p));
    return !rel.startsWith('..') && !path.isAbsolute(rel);
  });
  return asked.find((p) => !inside(p)) || null;
}

module.exports = { outsideProjects };
