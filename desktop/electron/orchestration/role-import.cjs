'use strict';

/**
 * Read a team that the user already described in <workspace>/.agents/skills/<id>/SKILL.md.
 *
 * scanRoles only reads. It returns the roles plus everything a person should look at first.
 * applyRoles changes a copy of the room and needs the hash of the scan the user approved.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { ok, err } = require('../core/result.cjs');
const { CLI_CATALOG } = require('../cli/catalog.cjs');
const agentManifest = require('./agent-manifest.cjs');

const ROLE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,48}$/;
const MAX_ROLE_BYTES = 256 * 1024;
const MAX_ROLES = 200;
const LIST_KEYS = new Set(['supervises', 'write_scope', 'read_only_scope', 'fallback_chain']);
const PRIVATE_PROVIDERS_BLOCKED = new Set(['freebuff']);
const DEFAULT_DENIED = ['.env*', '**/*.key'];

function unquote(raw) {
  const s = raw.trim();
  const m = s.match(/^(["'])(.*)\1$/);
  return m ? m[2] : s;
}

/** The small part of YAML these files use: `key: value`, `key: [a, b]`, and `- item` lists. */
function parseFrontMatter(text) {
  const src = String(text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!m) return null;
  const data = Object.create(null);
  let listKey = null;
  for (const line of m[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const item = line.match(/^\s*-\s+(.*)$/);
    if (item && listKey) {
      data[listKey].push(unquote(item[1]));
      continue;
    }
    const pair = line.match(/^([A-Za-z_][A-Za-z0-9_]*):(.*)$/);
    if (!pair) continue;
    const [, key, rest] = pair;
    const value = rest.trim();
    listKey = null;
    if (value === '') {
      data[key] = [];
      listKey = key;
    } else if (value.startsWith('[') && value.endsWith(']')) {
      data[key] = value.slice(1, -1).split(',').map(unquote).filter(Boolean);
    } else {
      data[key] = unquote(value);
    }
  }
  return { data, body: src.slice(m[0].length).trim() };
}

/** "vendor-tool-pro" -> the CLI it runs in. The last CLI named wins, e.g. "claude-x-opencode". */
function resolveProvider(raw) {
  const words = String(raw || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const known = new Map();
  for (const spec of CLI_CATALOG) {
    known.set(spec.id.replace(/[^a-z0-9]/g, ''), spec.id);
    known.set(spec.label.toLowerCase().replace(/ cli$/, '').replace(/[^a-z0-9]/g, ''), spec.id);
  }
  for (let end = words.length; end > 0; end -= 1) {
    for (let start = 0; start < end; start += 1) {
      const part = words.slice(start, end);
      // Join only real words: "command-code" is CommandCode, but "code-x" is not Codex.
      if (part.length > 1 && part.some((w) => w.length < 3)) continue;
      const id = known.get(part.join(''));
      if (id) return id;
    }
  }
  return null;
}

function dataTier(raw) {
  const m = String(raw || '').match(/([A-Z])\s*$/i);
  return m ? m[1].toUpperCase() : null;
}

function toRelativeGlob(raw) {
  const s = String(raw).trim().replace(/^\/+/, '');
  if (!s || s.split(/[\\/]+/).includes('..') || /[\x00-\x1f\x7f]/.test(s)) return null;
  return s;
}

function literalPrefix(glob) {
  return glob.split('/').reduce(
    (acc, seg) => (acc.done || /[*?[{]/.test(seg) ? { ...acc, done: true } : { parts: [...acc.parts, seg], done: false }),
    { parts: [], done: false }
  );
}

/** True when two write scopes can touch the same file. Unsure counts as yes. */
function scopesOverlap(a, b) {
  const [pa, pb] = [literalPrefix(a), literalPrefix(b)];
  const [short, long] = pa.parts.length <= pb.parts.length ? [pa, pb] : [pb, pa];
  if (!short.parts.every((seg, i) => seg === long.parts[i])) return false;
  return short.done || short.parts.length === long.parts.length;
}

function readRoleFiles(workspace) {
  const root = path.join(path.resolve(workspace), '.agents', 'skills');
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  const files = [];
  // Links are skipped: a role file must live inside the project folder.
  for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_ROLES)) {
    const file = path.join(root, entry.name, 'SKILL.md');
    let fd = null;
    try {
      // Check and read the same open file, so it cannot be swapped in between.
      // Windows has no O_NOFOLLOW, so links are recognised by their resolved path as well.
      fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
      const st = fs.fstatSync(fd);
      if (!st.isFile() || fs.realpathSync(file) !== path.join(fs.realpathSync(root), entry.name, 'SKILL.md')) continue;
      files.push({ dir: entry.name, text: st.size <= MAX_ROLE_BYTES ? fs.readFileSync(fd, 'utf8') : null });
    } catch (e) {
      if (!['ENOENT', 'ELOOP'].includes(e.code)) throw e;
    } finally {
      if (fd !== null) fs.closeSync(fd);
    }
  }
  return files;
}

function scanRoles(room) {
  const workspace = room?.workspace_path;
  if (!workspace || !fs.existsSync(workspace)) return err('VALIDATION_ERROR', 'Project folder not found.');
  let files;
  try {
    files = readRoleFiles(workspace);
  } catch (e) {
    return err('READ_FAILED', `Could not read the role files: ${e.message}`);
  }

  const roles = [];
  const issues = [];
  const add = (level, code, message, extra = {}) => issues.push({ level, code, message, ...extra });

  for (const { dir, text } of files) {
    if (text === null) {
      add('warn', 'FILE_TOO_LARGE', `${dir}/SKILL.md is larger than 256 KB and was skipped.`);
      continue;
    }
    const parsed = parseFrontMatter(text);
    // Plain skills and files Natero wrote itself carry no tier. They are not role definitions.
    if (!parsed || !parsed.data.tier) continue;
    const d = parsed.data;
    const id = String(d.name || dir).trim();
    if (!ROLE_ID_RE.test(id) || roles.some((r) => r.id === id)) {
      add('block', 'BAD_ROLE_ID', `${dir}/SKILL.md has a missing, invalid or duplicate name.`);
      continue;
    }
    const list = (key) => (LIST_KEYS.has(key) && Array.isArray(d[key]) ? d[key] : []);
    const scope = (key) =>
      list(key).flatMap((raw) => {
        const rel = toRelativeGlob(raw);
        if (!rel) add('block', 'UNSAFE_PATH', `${id}: folder "${raw}" points outside the project.`, { roleId: id });
        return rel ? [rel] : [];
      });
    const provider = resolveProvider(d.primary_harness);
    const fallbacks = [];
    for (const raw of list('fallback_chain')) {
      const p = resolveProvider(raw);
      if (!p) add('warn', 'UNKNOWN_FALLBACK', `${id}: backup CLI "${raw}" is not known to Natero and is left out.`, { roleId: id });
      else if (p !== provider && !fallbacks.includes(p)) fallbacks.push(p);
    }
    roles.push({
      id,
      description: typeof d.description === 'string' ? d.description.slice(0, 400) : '',
      division: String(d.division || 'Team').slice(0, 64),
      tier: String(d.tier).slice(0, 32),
      reportsTo: typeof d.reports_to === 'string' ? d.reports_to : null,
      supervises: list('supervises'),
      writeScope: scope('write_scope'),
      readScope: scope('read_only_scope'),
      harness: String(d.primary_harness || ''),
      provider,
      requestedModel: typeof d.primary_model === 'string' ? d.primary_model.slice(0, 120) : null,
      fallbacks,
      effort: ['low', 'medium', 'high'].includes(d.default_effort) ? d.default_effort : null,
      dataTier: dataTier(d.data_class_limit),
      instructions: parsed.body,
    });
  }

  const byId = new Map(roles.map((r) => [r.id, r]));
  for (const r of roles) {
    if (!r.provider) {
      add('warn', 'UNKNOWN_CLI', `${r.id}: CLI "${r.harness}" is not known to Natero. Pick one after the import.`, { roleId: r.id });
    }
    if (r.dataTier !== 'C') {
      for (const p of [r.provider, ...r.fallbacks].filter((x) => PRIVATE_PROVIDERS_BLOCKED.has(x))) {
        add('block', 'PRIVATE_DATA', `${r.id} handles private data (tier ${r.dataTier || 'unknown'}) but lists ${p}, which may train on it.`, { roleId: r.id });
      }
    }
    if (r.reportsTo && !byId.has(r.reportsTo) && r.tier.toLowerCase() !== 'executive') {
      add('warn', 'UNKNOWN_LEAD', `${r.id} reports to "${r.reportsTo}", which is not in this folder.`, { roleId: r.id });
    }
    for (const child of r.supervises) {
      if (!byId.has(child)) add('warn', 'UNKNOWN_MEMBER', `${r.id} leads "${child}", which is not in this folder.`, { roleId: r.id });
      else if (byId.get(child).reportsTo !== r.id) {
        add('warn', 'LEAD_MISMATCH', `${r.id} leads ${child}, but ${child} reports to ${byId.get(child).reportsTo || 'nobody'}.`, { roleId: child });
      }
    }
  }
  for (let i = 0; i < roles.length; i += 1) {
    for (let j = i + 1; j < roles.length; j += 1) {
      const hit = roles[i].writeScope.find((a) => roles[j].writeScope.some((b) => scopesOverlap(a, b)));
      if (hit) {
        add('warn', 'SHARED_FOLDER', `${roles[i].id} and ${roles[j].id} can both write in "${hit}".`, { roleId: roles[i].id, otherRoleId: roles[j].id });
      }
    }
  }

  const coordinators = roles.filter((r) => r.tier.toLowerCase() === 'executive').map((r) => r.id);
  if (roles.length > 0 && coordinators.length !== 1) {
    add('block', 'COORDINATOR', coordinators.length === 0
      ? 'No role has tier "Executive", so nobody would hand out the work.'
      : `More than one coordinator: ${coordinators.join(', ')}.`);
  }

  const matches = (agent) => roles.find((r) => r.id === agent.manifest_id || r.id === String(agent.name || '').toLowerCase());
  const otherAgents = (room.agents || [])
    .filter((a) => !matches(a))
    .map((a) => ({ id: a.id, name: a.name, role: a.role, coordinator: Boolean(a.coordinator) }));
  if (roles.length > 0 && otherAgents.some((a) => a.coordinator)) {
    add('choice', 'EXISTING_COORDINATOR', `${otherAgents.filter((a) => a.coordinator).map((a) => a.name).join(', ')} already hands out work in this project. Archive the old agents, or keep them without that right.`);
  }

  const planHash = crypto.createHash('sha256').update(JSON.stringify([roles, issues, otherAgents])).digest('hex');
  return ok({ roles, issues, otherAgents, planHash, canApply: roles.length > 0 && !issues.some((i) => i.level === 'block') });
}

function applyRoles(room, { planHash, archiveOthers = false } = {}) {
  const scanned = scanRoles(room);
  if (!scanned.ok) return scanned;
  const plan = scanned.value;
  if (!planHash || planHash !== plan.planHash) {
    return err('PLAN_CHANGED', 'The role files changed after you looked at them. Check the list again.');
  }
  if (!plan.canApply) return err('BLOCKED', 'Fix the blocking items first.');

  const colors = ['#0ea5e9', '#16a34a', '#d97706', '#e11d48', '#0f766e', '#ea580c', '#4f46e5'];
  const divisions = [...new Set(plan.roles.map((r) => r.division))];
  const manifest = {
    schemaVersion: 1,
    project: room.name,
    agents: plan.roles.map((r) => ({
      id: r.id,
      name: r.id,
      role: r.tier,
      color: colors[divisions.indexOf(r.division) % colors.length],
      provider: r.provider || 'antigravity',
      // Model names in role files are often nicknames. A wrong one stops the CLI from starting.
      model: null,
      reasoningEffort: r.effort,
      coordinator: r.tier.toLowerCase() === 'executive',
      systemPrompt: r.instructions,
      scope: {
        wing: r.division,
        access: r.writeScope.length > 0 ? 'read-write' : 'read-only',
        allowedPaths: r.writeScope,
        deniedPaths: DEFAULT_DENIED,
        rules: r.readScope.length > 0 ? [`Read only, never edit: ${r.readScope.join(', ')}`] : [],
      },
    })),
  };
  const imported = agentManifest.importManifestIntoRoom(room, manifest);
  if (!imported.ok) return imported;

  const roleById = new Map(plan.roles.map((r) => [r.id, r]));
  const otherIds = new Set(plan.otherAgents.map((a) => a.id));
  const now = new Date().toISOString();
  const kept = [];
  const archived = [];
  for (const agent of imported.value.room.agents) {
    if (otherIds.has(agent.id)) {
      if (archiveOthers) archived.push({ ...agent, archived_at: now });
      else kept.push(agent.coordinator ? { ...agent, coordinator: false, updated_at: now } : agent);
      continue;
    }
    const r = roleById.get(agent.manifest_id);
    kept.push({
      ...agent,
      tier: r.tier,
      reports_to: r.reportsTo,
      data_tier: r.dataTier,
      requested_model: r.requestedModel,
      failover_combo: r.fallbacks,
    });
  }
  return ok({
    room: {
      ...imported.value.room,
      agents: kept,
      archived_agents: [...(room.archived_agents || []), ...archived],
    },
    created: imported.value.created,
    updated: imported.value.updated,
    archived: archived.map((a) => a.name),
  });
}

module.exports = { scanRoles, applyRoles, parseFrontMatter, resolveProvider, scopesOverlap };
