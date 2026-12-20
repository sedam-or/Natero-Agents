'use strict';

/**
 * Natero M3 — Knowledge, Prompt Chaining, Safe Obsidian Sync & MCP Catalog Validator (#53)
 * Enforces cycle detection on prompt chains & dependency graphs, blocks `.obsidian/**`
 * and symlink traversal on vault sync, builds codebase index metadata, and validates
 * shared MCP catalogs fail-closed.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');

const SECRET_LITERAL_RE = /\b(?:ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|xoxb-[A-Za-z0-9-]{20,}|ATATT[A-Za-z0-9_-]{10,})\b/;
const SECRET_REF_RE = /^\$\{SECRET_REF:[A-Za-z0-9_.-]+\}$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function validatePromptChain({ nodes } = {}) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return err('VALIDATION_ERROR', 'Prompt chain must contain at least one node');
  }
  const byId = new Map();
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    if (!isPlainObject(n)) return err('VALIDATION_ERROR', `nodes[${i}] must be an object`);
    const idRes = requireNonEmptyString(n.id, `nodes[${i}].id`, 80);
    if (!idRes.ok) return idRes;
    if (byId.has(idRes.value)) {
      return err('DUPLICATE_NODE_ID', `Duplicate prompt node id "${idRes.value}"`);
    }
    const tplRes = requireNonEmptyString(n.template, `nodes[${i}].template`, 32000);
    if (!tplRes.ok) return tplRes;
    const nextIds = Array.isArray(n.nextIds) ? n.nextIds.map((x) => String(x).trim()).filter(Boolean) : [];
    byId.set(idRes.value, { id: idRes.value, template: tplRes.value, nextIds });
  }

  for (const node of byId.values()) {
    for (const nextId of node.nextIds) {
      if (!byId.has(nextId)) {
        return err('MISSING_NODE', `Prompt node "${node.id}" links to missing node "${nextId}"`);
      }
    }
  }

  // DFS cycle detection + reverse post-order topological sort
  const visiting = new Set();
  const visited = new Set();
  const order = [];

  function dfs(id) {
    if (visiting.has(id)) {
      return err('CYCLE_DETECTED', `Cycle detected in prompt chain at node "${id}"`);
    }
    if (visited.has(id)) return ok(null);
    visiting.add(id);
    const node = byId.get(id);
    for (const nextId of node.nextIds) {
      const r = dfs(nextId);
      if (!r.ok) return r;
    }
    visiting.delete(id);
    visited.add(id);
    order.push(id);
    return ok(null);
  }

  for (const id of byId.keys()) {
    const r = dfs(id);
    if (!r.ok) return r;
  }

  order.reverse();
  return ok({ nodeCount: byId.size, executionOrder: order });
}

function renderPromptTemplate(template, vars = {}, { strict = true, maxChars = 131072 } = {}) {
  if (typeof template !== 'string') {
    return err('VALIDATION_ERROR', 'template must be a string');
  }
  const missing = [];
  const rendered = template.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_match, key) => {
    if (isPlainObject(vars) && Object.prototype.hasOwnProperty.call(vars, key) && vars[key] !== undefined && vars[key] !== null) {
      return String(vars[key]);
    }
    missing.push(key);
    return '';
  });
  if (strict && missing.length > 0) {
    return err('MISSING_TEMPLATE_VAR', `Missing template variable(s): ${missing.join(', ')}`);
  }
  if (rendered.length > maxChars) {
    return err('TEMPLATE_TOO_LARGE', `Rendered prompt exceeds maxChars (${maxChars})`);
  }
  return ok({ rendered, missing });
}

function validateObsidianVaultPath({
  vaultRoot,
  relativePath,
  followSymlinks = false,
  lstatFn = (p) => fs.lstatSync(p),
} = {}) {
  if (followSymlinks !== false) {
    return err('SYMLINK_POLICY_VIOLATION', 'Obsidian vault sync must set followSymlinks=false');
  }
  const rootRes = requireNonEmptyString(vaultRoot, 'vaultRoot', 4096);
  if (!rootRes.ok) return rootRes;
  const relRes = requireNonEmptyString(relativePath, 'relativePath', 2048);
  if (!relRes.ok) return relRes;

  const rawRel = relRes.value.replace(/\\/g, '/');
  if (path.isAbsolute(rawRel) || /^[A-Za-z]:/.test(rawRel)) {
    return err('PATH_TRAVERSAL', 'Absolute paths are forbidden in Obsidian vault sync');
  }
  const segments = rawRel.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === '..' || s === '.')) {
    return err('PATH_TRAVERSAL', 'Relative traversal segments are forbidden in Obsidian vault sync');
  }
  if (segments[0].toLowerCase() === '.obsidian') {
    return err('OBSIDIAN_CONFIG_BLOCKED', 'Access to .obsidian/** is strictly blocked');
  }

  const resolvedRoot = path.resolve(rootRes.value);
  const resolvedTarget = path.resolve(resolvedRoot, ...segments);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    return err('PATH_TRAVERSAL', 'Resolved path escapes vault root');
  }

  // Inspect each existing path component to deny symlinks without dereferencing
  let cur = resolvedRoot;
  for (const seg of segments) {
    cur = path.join(cur, seg);
    let stat;
    try {
      stat = lstatFn(cur);
    } catch (e) {
      if (e && e.code === 'ENOENT') break;
      return err('STAT_ERROR', `Failed to inspect vault path "${cur}": ${e.message}`);
    }
    if (stat && typeof stat.isSymbolicLink === 'function' && stat.isSymbolicLink()) {
      return err('SYMLINK_BLOCKED', `Symlink component blocked in vault sync: "${seg}"`);
    }
  }

  return ok({ resolvedRoot, resolvedTarget, normalizedRelative: segments.join('/') });
}

function buildCodebaseBrainIndex({ files = [] } = {}) {
  if (!Array.isArray(files)) {
    return err('VALIDATION_ERROR', 'files must be an array');
  }
  const entries = [];
  const byExtension = {};
  let totalBytes = 0;

  for (const f of files) {
    if (!isPlainObject(f) || typeof f.path !== 'string' || !f.path.trim()) continue;
    const ext = path.extname(f.path).toLowerCase() || '(none)';
    const content = typeof f.content === 'string' ? f.content : '';
    const sizeBytes = Number.isFinite(Number(f.sizeBytes)) ? Number(f.sizeBytes) : Buffer.byteLength(content, 'utf8');
    const sha256 = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
    totalBytes += sizeBytes;
    byExtension[ext] = (byExtension[ext] || 0) + 1;
    entries.push({ path: f.path.trim(), ext, sizeBytes, sha256 });
  }

  return ok({
    fileCount: entries.length,
    totalBytes,
    byExtension,
    entries,
  });
}

function buildDependencyGraph({ edges = [] } = {}) {
  if (!Array.isArray(edges)) {
    return err('VALIDATION_ERROR', 'edges must be an array');
  }
  const forward = new Map();
  const reverse = new Map();

  for (const edge of edges) {
    if (!isPlainObject(edge)) continue;
    const from = String(edge.from || '').trim();
    const to = String(edge.to || '').trim();
    if (!from || !to) continue;
    if (!forward.has(from)) forward.set(from, []);
    if (!forward.has(to)) forward.set(to, []);
    if (!reverse.has(from)) reverse.set(from, []);
    if (!reverse.has(to)) reverse.set(to, []);
    forward.get(from).push(to);
    reverse.get(to).push(from);
  }

  const cycles = [];
  const visiting = new Set();
  const visited = new Set();
  function walk(node, trail) {
    if (visiting.has(node)) {
      cycles.push([...trail.slice(trail.indexOf(node)), node]);
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const nxt of forward.get(node) || []) {
      walk(nxt, [...trail, node]);
    }
    visiting.delete(node);
    visited.add(node);
  }
  for (const node of forward.keys()) walk(node, []);

  return ok({
    nodes: Array.from(forward.keys()),
    forward: Object.fromEntries(forward.entries()),
    reverse: Object.fromEntries(reverse.entries()),
    hasCycles: cycles.length > 0,
    cycles,
  });
}

function validateSharedMcpCatalog({ catalog } = {}) {
  if (!isPlainObject(catalog) || !Array.isArray(catalog.connectors)) {
    return err('INVALID_CATALOG', 'Catalog must be an object with a connectors array');
  }
  const issues = [];
  for (let i = 0; i < catalog.connectors.length; i += 1) {
    const c = catalog.connectors[i];
    const tag = isPlainObject(c) && c.id ? c.id : `connectors[${i}]`;
    if (!isPlainObject(c)) {
      issues.push(`${tag}: must be an object`);
      continue;
    }
    if (c.enabled !== false) {
      issues.push(`${tag}: must default to enabled=false`);
    }
    if (c.read_only_default !== true) {
      issues.push(`${tag}: must set read_only_default=true`);
    }
    const serialized = JSON.stringify(c);
    if (serialized.includes('@latest')) {
      issues.push(`${tag}: mutable @latest reference forbidden`);
    }
    if (SECRET_LITERAL_RE.test(serialized)) {
      issues.push(`${tag}: plaintext secret literal detected`);
    }
    if (isPlainObject(c.env)) {
      for (const [k, v] of Object.entries(c.env)) {
        if (typeof v === 'string' && !SECRET_REF_RE.test(v)) {
          issues.push(`${tag}: env.${k} must use \${SECRET_REF:...} placeholder`);
        }
      }
    }
    if (typeof c.url === 'string' && c.url.trim()) {
      try {
        const u = new URL(c.url.trim());
        if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOOPBACK_HOSTS.has(u.hostname.toLowerCase()))) {
          issues.push(`${tag}: remote URL must use HTTPS (${c.url})`);
        }
      } catch (e) {
        issues.push(`${tag}: invalid URL (${e.message})`);
      }
    }
  }
  if (issues.length > 0) {
    return err('CATALOG_POLICY_FAILED', `MCP catalog rejected (${issues.length} issue(s))`, { issues });
  }
  return ok({ connectorCount: catalog.connectors.length, valid: true });
}

module.exports = {
  validatePromptChain,
  renderPromptTemplate,
  validateObsidianVaultPath,
  buildCodebaseBrainIndex,
  buildDependencyGraph,
  validateSharedMcpCatalog,
};
