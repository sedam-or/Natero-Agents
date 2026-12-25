'use strict';

const crypto = require('crypto');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const OBSIDIAN_STATES = Object.freeze([
  'UNLINKED',
  'LINKING',
  'PATH_REJECTED',
  'VERIFYING_BRIDGE',
  'CONNECTED_FILESYSTEM',
  'CONNECTED_MCP_HYBRID',
  'SYNCING',
  'CONFLICT_REVIEW',
]);

const MAX_NOTE_BYTES = 2 * 1024 * 1024;
const MAX_RETRIEVAL_TOKENS = 3000;

function estimateTokens(text) {
  const s = String(text || '');
  return Math.ceil(s.length / 4);
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str || ''), 'utf8').digest('hex');
}

function hasForbiddenSegment(relPosix) {
  const segs = String(relPosix || '').split('/').filter(Boolean);
  for (const s of segs) {
    if (s === '.' || s === '..' || s === '.obsidian' || s === '.trash' || s.startsWith('.')) {
      return true;
    }
  }
  return false;
}

function validateVaultPath(vaultPath) {
  const raw = String(vaultPath || '').trim();
  if (!raw || raw.includes('\0')) {
    return { ok: false, state: 'PATH_REJECTED', code: 'INVALID_PATH', error: 'Vault path is empty or invalid.' };
  }
  const baseName = path.basename(raw).toLowerCase();
  if (baseName === '.obsidian' || baseName === '.trash' || raw.includes(`${path.sep}.obsidian`) || raw.includes('/.obsidian')) {
    return { ok: false, state: 'PATH_REJECTED', code: 'FORBIDDEN_OBSIDIAN_CONFIG', error: 'Direct access to .obsidian/ or .trash/ is strictly forbidden.' };
  }
  let real;
  try {
    real = fs.realpathSync(path.resolve(raw));
    const st = fs.statSync(real);
    if (!st.isDirectory()) {
      return { ok: false, state: 'PATH_REJECTED', code: 'NOT_A_DIRECTORY', error: 'Vault path must be an existing directory.' };
    }
  } catch {
    return { ok: false, state: 'PATH_REJECTED', code: 'VAULT_NOT_FOUND', error: 'Vault directory does not exist.' };
  }
  return { ok: true, vaultRealPath: real };
}

function resolveVaultSafeFile(vaultRoot, relPath) {
  const check = validateVaultPath(vaultRoot);
  if (!check.ok) return check;
  const relRaw = String(relPath || '').trim().replace(/\\/g, '/');
  if (!relRaw || relRaw.includes('\0') || path.isAbsolute(relRaw) || hasForbiddenSegment(relRaw)) {
    return { ok: false, code: 'FORBIDDEN_OBSIDIAN_CONFIG', error: `Disallowed vault relative path: ${relRaw}` };
  }
  const target = path.resolve(check.vaultRealPath, relRaw);
  const relCheck = path.relative(check.vaultRealPath, target);
  if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
    return { ok: false, code: 'PATH_ESCAPES_VAULT', error: 'Target path escapes Obsidian vault root.' };
  }
  if (fs.existsSync(target)) {
    try {
      const realTarget = fs.realpathSync(target);
      const realRel = path.relative(check.vaultRealPath, realTarget);
      if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
        return { ok: false, code: 'PATH_ESCAPES_VAULT', error: 'Symlink target escapes Obsidian vault root.' };
      }
      return { ok: true, absPath: realTarget, relPath: realRel.split(path.sep).join('/') };
    } catch {
      return { ok: false, code: 'PATH_ESCAPES_VAULT', error: 'Failed to resolve target file safely.' };
    }
  }
  return { ok: true, absPath: target, relPath: relCheck.split(path.sep).join('/') };
}

async function probeObsidianRestApi(baseUrl = 'http://127.0.0.1:27123/', { fetchFn = global.fetch, timeoutMs = 1800 } = {}) {
  let parsed;
  try {
    parsed = new URL(String(baseUrl || '').trim());
  } catch {
    return { ok: false, alive: false, status: 0, error: 'Invalid Obsidian Local REST API URL.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    return { ok: false, alive: false, status: 0, error: 'Obsidian Local REST API must bind strictly to loopback (127.0.0.1 / localhost).' };
  }
  if (typeof fetchFn !== 'function') {
    return { ok: false, alive: false, status: 0, error: 'fetch unavailable' };
  }
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), timeoutMs) : null;
  try {
    const res = await fetchFn(parsed.toString(), { method: 'GET', signal: ac ? ac.signal : undefined });
    return { ok: true, alive: res.status >= 200 && res.status < 500, status: res.status };
  } catch (e) {
    return { ok: true, alive: false, status: 0, error: e && e.message ? e.message : 'Connection refused' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function computeMemoryTokenBudget({ sharedNotes = [], agentNotes = [], sharedCap = 8000, agentCap = 4000 } = {}) {
  const sharedTokens = (sharedNotes || []).reduce((acc, n) => acc + estimateTokens(`${n.key || ''}\n${n.content || ''}`), 0);
  const agentTokens = (agentNotes || []).reduce((acc, n) => acc + estimateTokens(`${n.key || ''}\n${n.content || ''}`), 0);
  const sharedPct = sharedCap > 0 ? Math.min(200, Math.round((sharedTokens / sharedCap) * 1000) / 10) : 0;
  const agentPct = agentCap > 0 ? Math.min(200, Math.round((agentTokens / agentCap) * 1000) / 10) : 0;
  return {
    sharedTokens,
    sharedCap,
    sharedPct,
    sharedWarn: sharedPct >= 75,
    agentTokens,
    agentCap,
    agentPct,
    agentWarn: agentPct >= 75,
    totalRamTokens: sharedTokens + agentTokens,
    overCap: sharedTokens > sharedCap || agentTokens > agentCap,
  };
}

function formatNoteMarkdown(note, { scope, division = 'shared', roomName = 'Workspace' }) {
  const tags = Array.isArray(note.tags) ? note.tags : [];
  const fm = [
    '---',
    `id: "${String(note.id || '').replace(/"/g, '')}"`,
    `key: "${String(note.key || '').replace(/"/g, '')}"`,
    `scope: "${scope}"`,
    `division: "${division}"`,
    `tags: [${tags.map((t) => `"${String(t).replace(/"/g, '')}"`).join(', ')}]`,
    `updated_at: "${note.updated_at || new Date().toISOString()}"`,
    'source: "natero"',
    '---',
    '',
    `# ${note.key || 'Untitled Note'}`,
    '',
    String(note.content || '').trim(),
    '',
    `> Synced by Natero Knowledge Vault · Workspace: [[${roomName}]]`,
    '',
  ];
  return fm.join('\n');
}

function sanitizeSlug(s) {
  return String(s || 'note').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'note';
}

function syncMemoryToVault({ workspaceRoot, vaultPath, room }) {
  const check = validateVaultPath(vaultPath);
  if (!check.ok) return { ok: false, state: 'PATH_REJECTED', code: check.code, error: check.error, syncedCount: 0, conflicts: [] };

  const targetDir = path.join(check.vaultRealPath, 'Natero', sanitizeSlug(room?.name || 'workspace'));
  fs.mkdirSync(targetDir, { recursive: true });
  const manifestDir = path.join(String(workspaceRoot || check.vaultRealPath), '.natero');
  fs.mkdirSync(manifestDir, { recursive: true });
  const manifestFile = path.join(manifestDir, 'obsidian-sync-manifest.json');

  let manifest = {};
  try {
    manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')) || {};
  } catch {
    manifest = {};
  }

  const conflicts = [];
  let syncedCount = 0;

  const writeOne = (relFile, content, noteKey) => {
    const safe = resolveVaultSafeFile(check.vaultRealPath, relFile);
    if (!safe.ok) return;
    fs.mkdirSync(path.dirname(safe.absPath), { recursive: true });
    const nextHash = sha256(content);
    const prevHash = manifest[safe.relPath];
    let diskContent = null;
    try {
      diskContent = fs.readFileSync(safe.absPath, 'utf8');
    } catch (err) {
      if (!err || err.code !== 'ENOENT') throw err;
    }
    if (diskContent !== null) {
      const diskHash = sha256(diskContent);
      if (prevHash && diskHash !== prevHash && diskHash !== nextHash) {
        conflicts.push({
          relPath: safe.relPath,
          noteKey,
          reason: 'Concurrent edit detected in Obsidian Vault — human copy preserved',
        });
        return;
      }
    }
    const tmpTarget = `${safe.absPath}.natero-tmp.${process.pid}`;
    fs.writeFileSync(tmpTarget, content, 'utf8');
    fs.renameSync(tmpTarget, safe.absPath);
    manifest[safe.relPath] = nextHash;
    syncedCount += 1;
  };

  for (const note of room?.shared_memory || []) {
    const rel = `Natero/${sanitizeSlug(room?.name || 'workspace')}/shared/${sanitizeSlug(note.key)}.md`;
    writeOne(rel, formatNoteMarkdown(note, { scope: 'shared', division: 'shared', roomName: room?.name || 'Workspace' }), note.key);
  }
  for (const ag of room?.agents || []) {
    for (const note of ag.memory_notes || []) {
      const rel = `Natero/${sanitizeSlug(room?.name || 'workspace')}/agents/${sanitizeSlug(ag.name)}/${sanitizeSlug(note.key)}.md`;
      writeOne(rel, formatNoteMarkdown(note, { scope: 'agent', division: ag.division || 'engineering', roomName: room?.name || 'Workspace' }), note.key);
    }
  }

  const tmpManifest = `${manifestFile}.tmp.${process.pid}`;
  fs.writeFileSync(tmpManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpManifest, manifestFile);
  return {
    ok: true,
    state: conflicts.length > 0 ? 'CONFLICT_REVIEW' : 'CONNECTED_FILESYSTEM',
    syncedCount,
    conflicts,
  };
}

function exportJsonCanvas10({ workspaceRoot, vaultPath, room }) {
  const nodes = [];
  const edges = [];

  const rootId = 'natero-root';
  nodes.push({
    id: rootId,
    type: 'text',
    x: 0,
    y: 0,
    width: 280,
    height: 110,
    color: '1',
    text: `# ${room?.name || 'Natero Workspace'}\nOPC Multi-Agent Architecture Map`,
  });

  (room?.milestones || []).forEach((ms, i) => {
    const id = `ms-${i + 1}`;
    nodes.push({
      id,
      type: 'text',
      x: -360,
      y: i * 150,
      width: 260,
      height: 110,
      color: '4',
      text: `## ${ms.code || `M${i + 1}`}: ${ms.title}\nStatus: ${ms.status}`,
    });
    edges.push({ id: `e-root-${id}`, fromNode: rootId, toNode: id, label: 'milestone' });
  });

  (room?.agents || []).forEach((ag, i) => {
    const id = `ag-${i + 1}`;
    nodes.push({
      id,
      type: 'text',
      x: 360,
      y: i * 140,
      width: 260,
      height: 105,
      color: ag.division === 'business' ? '2' : '5',
      text: `### ${ag.name} (${ag.role})\nCLI: ${ag.provider} · Division: ${ag.division || 'engineering'}`,
    });
    edges.push({ id: `e-root-${id}`, fromNode: rootId, toNode: id, label: ag.division || 'agent' });
  });

  (room?.shared_memory || []).slice(0, 12).forEach((note, i) => {
    const id = `mem-${i + 1}`;
    nodes.push({
      id,
      type: 'text',
      x: 0,
      y: 180 + i * 125,
      width: 260,
      height: 95,
      color: '6',
      text: `**${note.key}**\n${String(note.content || '').slice(0, 120)}`,
    });
    edges.push({ id: `e-root-${id}`, fromNode: rootId, toNode: id, label: 'memory' });
  });

  const canvasObj = { nodes, edges };
  const jsonText = JSON.stringify(canvasObj, null, 2) + '\n';

  let outPath;
  if (vaultPath) {
    const safe = resolveVaultSafeFile(vaultPath, `Natero/${sanitizeSlug(room?.name || 'workspace')}/workspace-map.canvas`);
    if (!safe.ok) return safe;
    fs.mkdirSync(path.dirname(safe.absPath), { recursive: true });
    outPath = safe.absPath;
  } else {
    const dir = path.join(String(workspaceRoot || process.cwd()), '.natero');
    fs.mkdirSync(dir, { recursive: true });
    outPath = path.join(dir, 'vault-map.canvas');
  }

  fs.writeFileSync(outPath, jsonText, 'utf8');
  return { ok: true, canvasPath: outPath, nodeCount: nodes.length, edgeCount: edges.length, canvas: canvasObj };
}

function collectMarkdownFiles(dir, rootReal, out = []) {
  if (!dir || !fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
    const full = path.join(dir, ent.name);
    if (ent.isSymbolicLink()) continue;
    if (ent.isDirectory()) {
      collectMarkdownFiles(full, rootReal, out);
    } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
      try {
        const st = fs.statSync(full);
        if (st.size <= MAX_NOTE_BYTES) {
          out.push({ absPath: full, relPath: path.relative(rootReal, full).split(path.sep).join('/') });
        }
      } catch {}
    }
    if (out.length >= 250) break;
  }
  return out;
}

function tokenize(s) {
  return String(s || '')
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2);
}

function searchKnowledgeHybrid({ workspaceRoot, vaultPath = null, query = '', limit = 8 } = {}) {
  const q = String(query || '').trim();
  if (!q) return { ok: true, engine: 'local-bm25', results: [], totalTokens: 0 };

  // Try native QMD hybrid search first if installed
  try {
    const raw = execFileSync('qmd', ['search', q, '--json'], {
      encoding: 'utf8',
      shell: false,
      timeout: 3500,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      let tokSum = 0;
      const results = [];
      for (const hit of parsed.slice(0, limit)) {
        const excerpt = String(hit.snippet || hit.content || '').slice(0, 600);
        const tk = estimateTokens(excerpt);
        if (tokSum + tk > MAX_RETRIEVAL_TOKENS) break;
        tokSum += tk;
        results.push({ path: hit.path || hit.file || 'qmd', score: Number(hit.score) || 1, excerpt, tokens: tk });
      }
      return { ok: true, engine: 'qmd', results, totalTokens: tokSum };
    }
  } catch {
    // Graceful pure-JS BM25 fallback
  }

  const files = [];
  if (workspaceRoot) {
    const memDir = path.join(workspaceRoot, '.natero', 'memory');
    if (fs.existsSync(memDir)) collectMarkdownFiles(memDir, workspaceRoot, files);
  }
  if (vaultPath) {
    const vCheck = validateVaultPath(vaultPath);
    if (vCheck.ok) collectMarkdownFiles(vCheck.vaultRealPath, vCheck.vaultRealPath, files);
  }

  const qTerms = tokenize(q);
  if (qTerms.length === 0 || files.length === 0) {
    return { ok: true, engine: 'local-bm25', results: [], totalTokens: 0 };
  }

  const docs = files.map((f) => {
    const text = fs.readFileSync(f.absPath, 'utf8');
    const tokens = tokenize(text);
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    return { ...f, text, len: tokens.length || 1, tf };
  });

  const avgdl = docs.reduce((a, d) => a + d.len, 0) / Math.max(docs.length, 1);
  const k1 = 1.2;
  const b = 0.75;
  const N = docs.length;

  const df = new Map();
  for (const term of qTerms) {
    let cnt = 0;
    for (const d of docs) if (d.tf.has(term)) cnt += 1;
    df.set(term, cnt);
  }

  const scored = docs
    .map((d) => {
      let score = 0;
      for (const term of qTerms) {
        const f = d.tf.get(term) || 0;
        if (f === 0) continue;
        const nq = df.get(term) || 0;
        const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (d.len / avgdl))));
      }
      return { ...d, score };
    })
    .filter((d) => d.score > 0)
    .sort((a, b2) => b2.score - a.score);

  let tokSum = 0;
  const results = [];
  for (const d of scored.slice(0, limit)) {
    const excerpt = d.text.replace(/\s+/g, ' ').trim().slice(0, 520);
    const tk = estimateTokens(excerpt);
    if (tokSum + tk > MAX_RETRIEVAL_TOKENS) break;
    tokSum += tk;
    results.push({ path: d.relPath, score: Number(d.score.toFixed(3)), excerpt, tokens: tk });
  }

  return { ok: true, engine: 'local-bm25', results, totalTokens: tokSum };
}

module.exports = {
  OBSIDIAN_STATES,
  validateVaultPath,
  resolveVaultSafeFile,
  probeObsidianRestApi,
  estimateTokens,
  computeMemoryTokenBudget,
  syncMemoryToVault,
  exportJsonCanvas10,
  searchKnowledgeHybrid,
};
