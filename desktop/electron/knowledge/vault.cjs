'use strict';

/**
 * The project's knowledge graph, stored as an Obsidian vault in `.natero/vault/`.
 *
 *   memory/…      long-term memory. Editing a file here proposes a change that the user approves.
 *   tickets/, milestones/, agents/, Index.md   written by Natero from the project data.
 *
 * Agents query the same graph through `knowledge_read` and `knowledge_search`,
 * so they follow links instead of searching the project at random.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const ctx = require('../orchestration/shared-context.cjs');

const MAX_FILE_BYTES = 64 * 1024;
const MAX_FILES = 500;
const MAX_ANSWER_CHARS = 12000; // about 3,000 tokens
const LINK_RE = /\[\[([^\]|#\n]{1,120})(?:[#|][^\]\n]*)?\]\]/g;
const MANIFEST = '.manifest.json';

const list = (v) => (Array.isArray(v) ? v : []);
const oneLine = (v, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const hashOf = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const slug = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'note';
const linksIn = (text) => [...new Set([...String(text || '').matchAll(LINK_RE)].map((m) => m[1].trim()))];
const link = (name) => `[[${name}]]`;
const vaultDir = (workspace) => path.join(workspace, '.natero', 'vault');

/* ------------------------------------------------------------------- notes */

const SAFE_REL = /^memory\/(?:[^/\\.][^/\\]*\/){0,3}[^/\\.][^/\\]*\.md$/;

/** Every memory note with its stable file and link name. */
function memoryNotes(room) {
  const taken = new Set();
  const names = new Set();
  const all = [
    ...list(room.shared_memory).map((note) => ({ note, agent: null })),
    ...list(room.agents).flatMap((agent) => list(agent.memory_notes).map((note) => ({ note, agent }))),
  ];
  return all.map(({ note, agent }) => {
    const division = !agent && note.division ? String(note.division) : null;
    const dir = agent ? `memory/private/${slug(agent.name)}` : division ? `memory/division/${slug(division)}` : 'memory/project';
    let rel = SAFE_REL.test(note.vault_file || '') ? note.vault_file : `${dir}/${slug(note.key)}.md`;
    if (taken.has(rel)) rel = `${dir}/${slug(note.key)}-${slug(note.id).slice(0, 8)}.md`;
    taken.add(rel);
    let name = path.posix.basename(rel, '.md');
    if (names.has(name.toLowerCase())) name = `${name}-${slug(agent?.name || division || note.id).slice(0, 24)}`;
    names.add(name.toLowerCase());
    return { note, agent, division, rel, name };
  });
}

function canSee(agent, entry) {
  if (!agent) return true;
  if (!ctx.canReadMemory(agent)) return false;
  if (entry.agent) return agent.coordinator || entry.agent.id === agent.id;
  return agent.coordinator || !entry.division || entry.division === ctx.divisionOf(agent);
}

/** name -> { name, kind, summary, body, links, rel, visibility }. Without an agent: everything. */
function buildGraph(room, agent = null) {
  const nodes = new Map();
  const add = (node) => nodes.set(node.name.toLowerCase(), { ...node, links: linksIn(node.body) });
  const agentNames = new Map(list(room.agents).map((a) => [a.id, slug(a.name)]));
  const msCodes = new Map(list(room.milestones).map((m) => [m.id, String(m.code || m.id)]));
  const owner = (id) => (agentNames.has(id) ? link(agentNames.get(id)) : 'nobody');

  for (const a of list(room.agents)) {
    const open = list(room.tasks).filter((t) => t.assigned_agent_id === a.id && t.status !== 'done');
    add({
      name: agentNames.get(a.id), kind: 'agent', rel: `agents/${agentNames.get(a.id)}.md`,
      summary: oneLine(`${a.role || 'agent'}, division ${ctx.divisionOf(a)}`),
      body: [`Role: ${a.role || 'agent'}`, `Division: ${ctx.divisionOf(a)}`,
        open.length ? `Open tickets: ${open.map((t) => link(ctx.labelOf(t))).join(', ')}` : 'No open tickets.'].join('\n'),
    });
  }
  for (const m of list(room.milestones)) {
    const tickets = list(room.tasks).filter((t) => t.milestone_id === m.id);
    add({
      name: msCodes.get(m.id), kind: 'milestone', rel: `milestones/${slug(msCodes.get(m.id))}.md`,
      summary: oneLine(`[${m.status}] ${m.title}`),
      body: [`Status: ${m.status}`, m.title, m.objective || '',
        tickets.length ? `Tickets: ${tickets.map((t) => link(ctx.labelOf(t))).join(', ')}` : ''].filter(Boolean).join('\n'),
    });
  }
  for (const t of list(room.tasks)) {
    const deps = list(t.depends_on).map((id) => ctx.findTask(room, id)).filter(Boolean);
    add({
      name: ctx.labelOf(t), kind: 'ticket', rel: `tickets/${ctx.labelOf(t).replace(/[^\w-]+/g, '-')}.md`,
      summary: oneLine(`[${t.status}] ${t.title}`),
      body: [
        `Status: ${t.status}`,
        `Owner: ${owner(t.assigned_agent_id)}`,
        msCodes.has(t.milestone_id) ? `Milestone: ${link(msCodes.get(t.milestone_id))}` : '',
        deps.length ? `Builds on: ${deps.map((d) => link(ctx.labelOf(d))).join(', ')}` : '',
        t.description || '',
        list(t.notes).length ? `\n## Notes\n${list(t.notes).slice(-10).map((n) => `- ${n.author} (${n.kind}): ${oneLine(n.text, 600)}`).join('\n')}` : '',
      ].filter(Boolean).join('\n'),
    });
  }
  for (const entry of memoryNotes(room)) {
    if (!canSee(agent, entry)) continue;
    add({
      name: entry.name, kind: 'memory', rel: entry.rel, private: Boolean(entry.agent),
      key: entry.note.key, summary: oneLine(entry.note.content), body: String(entry.note.content || '').trim(),
    });
  }
  return nodes;
}

function backlinksOf(graph, name) {
  const needle = name.toLowerCase();
  return [...graph.values()].filter((n) => n.links.some((l) => l.toLowerCase() === needle)).map((n) => n.name);
}

/** Index of memory notes, tickets and milestones. Private notes are left out. */
function indexText(room) {
  const graph = [...buildGraph(room).values()];
  const section = (title, kind) => {
    const items = graph.filter((n) => n.kind === kind && !n.private);
    return items.length ? `## ${title}\n${items.map((n) => `- ${link(n.name)}: ${n.summary}`).join('\n')}` : '';
  };
  return [
    `# ${room.name || 'Project'}: knowledge map`,
    'Written by Natero. Follow the links you need. Changes to files under `memory/` wait for your approval in Natero.',
    section('Memory', 'memory'), section('Milestones', 'milestone'), section('Tickets', 'ticket'), section('Agents', 'agent'),
  ].filter(Boolean).join('\n\n') + '\n';
}

/* ------------------------------------------------------------------- files */

/** A folder inside the vault that is really inside it, so a planted symlink cannot redirect a write. */
function safeParent(root, rel) {
  const target = path.join(root, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const inside = path.relative(fs.realpathSync(root), fs.realpathSync(path.dirname(target)));
  if (inside.startsWith('..') || path.isAbsolute(inside)) throw new Error(`Refused to write outside the vault: ${rel}`);
  return target;
}

function openVault(workspace) {
  const root = vaultDir(workspace);
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  if (path.relative(fs.realpathSync(workspace), fs.realpathSync(root)).startsWith('..')) {
    throw new Error('.natero/vault points outside the project folder.');
  }
  return root;
}

/** Contents of a regular, reasonably small file. Symlinks and everything else count as absent. */
function readPlain(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    const stat = fs.fstatSync(fd);
    return stat.isFile() && stat.size <= MAX_FILE_BYTES ? fs.readFileSync(fd, 'utf8') : null;
  } catch {
    return null;
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

function writeAtomic(target, content) {
  const tmp = `${target}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, content, { mode: 0o600, flag: 'wx' });
  fs.renameSync(tmp, target);
}

function readManifest(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, MANIFEST), 'utf8')) || {};
  } catch {
    return {};
  }
}

function renderNode(node) {
  const head = node.kind === 'memory'
    ? ['---', `key: ${JSON.stringify(node.key || node.name)}`, `summary: ${JSON.stringify(node.summary)}`, '---', '']
    : ['---', 'generated_by: natero', '---', ''];
  return [...head, `# ${node.name}`, '', node.body, ''].join('\n');
}

/** Body of an edited note: everything after the front matter and the first heading. */
function parseNote(text, fallbackKey) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  let body = (front ? text.slice(front[0].length) : text).replace(/\r\n/g, '\n');
  let key = null;
  const keyLine = front && /^key:\s*(.+)$/m.exec(front[1]);
  if (keyLine) {
    try {
      key = String(JSON.parse(keyLine[1]));
    } catch {
      key = keyLine[1].trim();
    }
  }
  body = body.replace(/^\s*# [^\n]*\n?/, '');
  return { key: key || fallbackKey, content: body.trim() };
}

function memoryFiles(dir, rel, out) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith('.') || out.length >= MAX_FILES) continue;
    const next = `${rel}/${e.name}`;
    if (e.isDirectory()) memoryFiles(path.join(dir, e.name), next, out);
    else if (e.isFile() && e.name.endsWith('.md')) out.push(next);
  }
  return out;
}

/**
 * Turn files changed outside Natero (in Obsidian, or by an agent with file access)
 * into proposals. Mutates `room`; returns how many the caller has to save.
 */
function importEdits(room, workspace) {
  const root = openVault(workspace);
  const manifest = readManifest(root);
  const known = new Map(memoryNotes(room).map((e) => [e.rel, e]));
  let imported = 0;
  let seen = 0;
  for (const rel of memoryFiles(path.join(root, 'memory'), 'memory', [])) {
    const text = readPlain(path.join(root, rel));
    if (text === null || manifest[rel]?.hash === hashOf(text)) continue;
    const current = known.get(rel);
    const { key, content } = parseNote(text, path.posix.basename(rel, '.md'));
    if (current && (!content || content === String(current.note.content || '').trim())) {
      manifest[rel] = { hash: hashOf(text) }; // only the formatting changed, so Natero may write the file again
      seen += 1;
      continue;
    }
    if (!content) continue;
    const [, area, owner] = rel.split('/');
    const agent = current?.agent || (area === 'private' ? list(room.agents).find((a) => slug(a.name) === owner) : null);
    if (area === 'private' && !agent) continue;
    const res = ctx.proposeMemory(room, null, {
      key: current?.note.key || key,
      content,
      tags: current?.note.tags,
      agent: agent || null,
      scope: area === 'division' ? 'division' : 'project',
      division: current?.division || (area === 'division' ? owner : undefined),
    });
    if (!res.ok) continue;
    res.proposal.author = 'Edited in the vault';
    res.proposal.vault_file = rel;
    manifest[rel] = { hash: hashOf(text), external: true };
    imported += 1;
  }
  if (imported || seen) writeAtomic(path.join(root, MANIFEST), JSON.stringify(manifest, null, 2));
  return imported;
}

/** Bring the files up to date. A file edited outside Natero is never overwritten before it was read. */
function writeVault(room, workspace) {
  const root = openVault(workspace);
  const manifest = readManifest(root);
  const next = {};
  const pending = new Set(list(room.memory_proposals).map((p) => p.vault_file).filter(Boolean));
  const wanted = [...buildGraph(room).values()].map((n) => [n.rel, renderNode(n)]);
  wanted.push(['Index.md', indexText(room)]);
  let written = 0;

  for (const [rel, content] of wanted) {
    const target = safeParent(root, rel);
    const onDisk = readPlain(target);
    const hash = hashOf(content);
    const mine = !rel.startsWith('memory/') || onDisk === null || onDisk === content || manifest[rel]?.hash === hashOf(onDisk);
    if (!mine || pending.has(rel)) {
      if (manifest[rel]) next[rel] = manifest[rel];
      continue;
    }
    if (onDisk !== content) {
      writeAtomic(target, content);
      written += 1;
    }
    next[rel] = { hash };
  }

  for (const [rel, entry] of Object.entries(manifest)) {
    if (next[rel] || !/^(memory|tickets|milestones|agents)\/[^\0]+\.md$/.test(rel) || rel.split('/').includes('..')) continue;
    if (pending.has(rel)) {
      next[rel] = entry;
      continue;
    }
    const target = path.join(root, rel);
    const onDisk = readPlain(target);
    if (onDisk === null || hashOf(onDisk) !== entry.hash) continue;
    // A declined file is kept aside; a note deleted in Natero goes away.
    if (entry.external) fs.renameSync(target, safeParent(root, `rejected/${rel.replace(/\//g, '-')}`));
    else fs.unlinkSync(target);
  }
  writeAtomic(path.join(root, MANIFEST), JSON.stringify(next, null, 2));
  return { dir: root, written, notes: wanted.length };
}

/* ----------------------------------------------------------------- queries */

function findNode(graph, ref) {
  const needle = String(ref || '').trim().replace(/^\[\[|\]\]$/g, '').toLowerCase();
  if (!needle) return null;
  return graph.get(needle) || graph.get(slug(needle)) || [...graph.values()].find((n) => n.key?.toLowerCase() === needle) || null;
}

function readNote(room, agent, name) {
  const graph = buildGraph(room, agent);
  const node = findNode(graph, name);
  if (!node) {
    return { ok: false, code: 'NOT_FOUND', error: `No note '${oneLine(name, 80)}'. Do not guess names. Use knowledge_search once.` };
  }
  const known = node.links.filter((l) => findNode(graph, l));
  return {
    ok: true, name: node.name, kind: node.kind, body: node.body.slice(0, MAX_ANSWER_CHARS),
    links: known, backlinks: backlinksOf(graph, node.name).slice(0, 30),
  };
}

const words = (s) => String(s || '').toLowerCase().split(/[^\p{L}\p{N}_-]+/u).filter((w) => w.length > 1);

function searchNotes(room, agent, query, limit = 8) {
  const terms = [...new Set(words(query))];
  const graph = buildGraph(room, agent);
  const results = [...graph.values()]
    .map((n) => {
      const title = `${n.name} ${n.key || ''} ${n.summary}`.toLowerCase();
      const body = n.body.toLowerCase();
      const score = terms.reduce((sum, t) => sum + (title.includes(t) ? 3 : 0) + (body.includes(t) ? 1 : 0), 0);
      return { name: n.name, kind: n.kind, summary: n.summary, links: n.links.slice(0, 8), score };
    })
    .filter((n) => n.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(20, limit)));
  return {
    ok: true,
    results,
    hint: results.length
      ? 'Open only the notes you need with knowledge_read.'
      : 'The knowledge graph has nothing about this. Do not guess. Ask with tasks_update, or check the code once for a specific name.',
  };
}

/** Memory notes that point at this ticket or its milestone, or that the ticket points at. */
function relatedNotes(room, agent, task) {
  const graph = buildGraph(room, agent);
  const self = findNode(graph, ctx.labelOf(task));
  if (!self) return [];
  const targets = new Set([self.name, ...self.links.filter((l) => findNode(graph, l)?.kind === 'milestone')].map((n) => n.toLowerCase()));
  return [...graph.values()]
    .filter((n) => n.kind === 'memory')
    .filter((n) => n.links.some((l) => targets.has(l.toLowerCase())) || self.links.some((l) => findNode(graph, l) === n))
    .slice(0, 8)
    .map((n) => `- ${link(n.name)}: ${n.summary}`);
}

/* ------------------------------------------------------------------ extras */

const estimateTokens = (text) => Math.ceil(String(text || '').length / 4);

function computeMemoryTokenBudget({ sharedNotes = [], agentNotes = [], sharedCap = 8000, agentCap = 4000 } = {}) {
  const sum = (notes) => list(notes).reduce((acc, n) => acc + estimateTokens(`${n.key || ''}\n${n.content || ''}`), 0);
  const sharedTokens = sum(sharedNotes);
  const agentTokens = sum(agentNotes);
  const pct = (v, cap) => (cap > 0 ? Math.min(200, Math.round((v / cap) * 1000) / 10) : 0);
  const sharedPct = pct(sharedTokens, sharedCap);
  const agentPct = pct(agentTokens, agentCap);
  return {
    sharedTokens, sharedCap, sharedPct, sharedWarn: sharedPct >= 75,
    agentTokens, agentCap, agentPct, agentWarn: agentPct >= 75,
    totalRamTokens: sharedTokens + agentTokens,
    overCap: sharedTokens > sharedCap || agentTokens > agentCap,
  };
}

/** The graph as a JSON Canvas 1.0 file, readable by Obsidian. */
function exportCanvas(room, workspace) {
  const root = openVault(workspace);
  const graph = [...buildGraph(room).values()].filter((n) => !n.private);
  const columns = { milestone: -360, ticket: 0, memory: 360, agent: 720 };
  const rows = {};
  const nodes = graph.map((n) => {
    rows[n.kind] = (rows[n.kind] || 0) + 1;
    return { id: n.name, type: 'file', file: n.rel, x: columns[n.kind], y: (rows[n.kind] - 1) * 160, width: 300, height: 120 };
  });
  const ids = new Map(graph.map((n) => [n.name.toLowerCase(), n.name]));
  const edges = graph.flatMap((n) => n.links
    .filter((l) => ids.has(l.toLowerCase()))
    .map((l) => ({ id: `${n.name}->${ids.get(l.toLowerCase())}`, fromNode: n.name, toNode: ids.get(l.toLowerCase()) })));
  const canvasPath = safeParent(root, 'Map.canvas');
  writeAtomic(canvasPath, `${JSON.stringify({ nodes, edges }, null, 2)}\n`);
  return { ok: true, canvasPath, nodeCount: nodes.length, edgeCount: edges.length };
}

module.exports = {
  vaultDir,
  memoryNotes,
  buildGraph,
  readNote,
  searchNotes,
  relatedNotes,
  importEdits,
  writeVault,
  exportCanvas,
  computeMemoryTokenBudget,
};
