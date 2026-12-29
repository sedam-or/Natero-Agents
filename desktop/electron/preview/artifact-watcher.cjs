'use strict';

/**
 * Natero v2.0.0 — Preview Studio Artifact Watcher & Safe Media Inspector
 *
 * Discovers Photo, Video, and Website deliverables created by ANY agent role across
 * the workspace and isolated Git worktrees, parses image dimensions without native deps,
 * sandboxes unsafe SVG content, detects live localhost dev servers from agent PTYs,
 * and reads Git HEAD versions for Before/After split comparison.
 *
 * Security invariants:
 *   - Strict workspaceRoot path confinement (canonical realpath + null-byte rejection)
 *   - TOCTOU-safe file reads via fs.openSync + fs.fstatSync + fs.readFileSync(fd)
 *   - Parameterized git calls only (execFile with shell: false, timeout <= 6000ms)
 */

const fs = require('fs');
const path = require('path');
const net = require('net');
const { execFile } = require('child_process');

const PHOTO_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.avif']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const WEB_EXTS = new Set(['.html', '.htm']);

const IGNORED_DIRS = new Set([
  '.worktrees',
  'node_modules',
  '.git',
  'dist-release',
  '.natero',
  '.commandcode',
  'build',
  'target',
  '.next',
  '.nuxt',
  '__pycache__',
  '.venv',
]);

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.html': 'text/html',
  '.htm': 'text/html',
};

function classifyExtension(ext) {
  const e = String(ext || '').toLowerCase();
  if (PHOTO_EXTS.has(e)) return 'photo';
  if (VIDEO_EXTS.has(e)) return 'video';
  if (WEB_EXTS.has(e)) return 'web';
  if (e === '.pdf') return 'pdf';
  return null;
}

function resolveConfinedPath(workspaceRoot, relOrAbsPath) {
  const raw = String(relOrAbsPath || '');
  if (!raw || raw.includes('\0')) {
    return { ok: false, error: 'Invalid or empty path' };
  }
  const rootResolved = path.resolve(String(workspaceRoot || ''));
  let rootReal;
  try {
    rootReal = fs.realpathSync(rootResolved);
  } catch {
    return { ok: false, error: 'Workspace root does not exist' };
  }
  const target = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(rootReal, raw);
  let targetReal = target;
  try {
    targetReal = fs.realpathSync(target);
  } catch {
    // Allow checking confinement before openSync reports ENOENT
  }
  const rel = path.relative(rootReal, targetReal);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, error: 'Path escapes workspace root' };
  }
  return { ok: true, absPath: targetReal, relPath: rel.split(path.sep).join('/') };
}

const BLOCKED_SVG_TAGS = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed']);

function sanitizeSvgMarkup(raw) {
  const input = String(raw || '');
  const out = [];
  let i = 0;
  let skippingTag = null;

  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      if (!skippingTag) out.push(input.slice(i));
      break;
    }
    if (!skippingTag && lt > i) {
      out.push(input.slice(i, lt));
    }
    const gt = input.indexOf('>', lt + 1);
    if (gt === -1) break;

    const inner = input.slice(lt + 1, gt).trim();
    const isClosing = inner.startsWith('/');
    const isSelfClosing = inner.endsWith('/');
    const nameMatch = inner.replace(/^\/+/, '').match(/^([a-zA-Z0-9:_-]+)/);
    const tagName = nameMatch ? nameMatch[1].toLowerCase() : '';

    if (skippingTag) {
      if (isClosing && tagName === skippingTag) {
        skippingTag = null;
      }
      i = gt + 1;
      continue;
    }

    if (BLOCKED_SVG_TAGS.has(tagName)) {
      if (!isClosing && !isSelfClosing) {
        skippingTag = tagName;
      }
      i = gt + 1;
      continue;
    }

    if (isClosing || inner.startsWith('!') || inner.startsWith('?')) {
      out.push(input.slice(lt, gt + 1));
      i = gt + 1;
      continue;
    }

    // Parse attributes safely without regex tag filtering
    const rest = inner.slice(tagName.length, isSelfClosing ? inner.length - 1 : inner.length);
    const safeAttrs = [];
    let p = 0;
    while (p < rest.length) {
      while (p < rest.length && /\s/.test(rest[p])) p++;
      if (p >= rest.length) break;
      const startName = p;
      while (p < rest.length && !/[\s=/>]/.test(rest[p])) p++;
      const attrName = rest.slice(startName, p);
      if (!attrName) {
        p++;
        continue;
      }
      while (p < rest.length && /\s/.test(rest[p])) p++;
      let attrVal = '';
      let hasVal = false;
      if (rest[p] === '=') {
        hasVal = true;
        p++;
        while (p < rest.length && /\s/.test(rest[p])) p++;
        const q = rest[p];
        if (q === '"' || q === "'") {
          p++;
          const startVal = p;
          while (p < rest.length && rest[p] !== q) p++;
          attrVal = rest.slice(startVal, p);
          if (rest[p] === q) p++;
        } else {
          const startVal = p;
          while (p < rest.length && !/\s/.test(rest[p])) p++;
          attrVal = rest.slice(startVal, p);
        }
      }
      const attrLower = attrName.toLowerCase();
      const valCompact = attrVal.replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
      if (attrLower.startsWith('on')) continue;
      if (valCompact.startsWith('javascript:') || valCompact.startsWith('vbscript:') || valCompact.startsWith('data:')) {
        continue;
      }
      safeAttrs.push(hasVal ? `${attrName}="${attrVal.replace(/"/g, '&quot;')}"` : attrName);
    }

    const attrStr = safeAttrs.length ? ' ' + safeAttrs.join(' ') : '';
    out.push(`<${tagName}${attrStr}${isSelfClosing ? ' /' : ''}>`);
    i = gt + 1;
  }

  return out.join('');
}

function inspectSvgSafety(svgText) {
  const raw = String(svgText || '');
  const lower = raw.toLowerCase();
  const warnings = [];
  if (lower.includes('<script')) warnings.push('Contains <script> tag');
  if (/\bon[a-z]+\s*=/i.test(raw)) warnings.push('Contains inline event handler (on*=)');
  if (/(?:javascript|vbscript|data)\s*:/i.test(raw)) warnings.push('Contains unsafe URI scheme');
  if (lower.includes('<foreignobject')) warnings.push('Contains <foreignObject>');
  if (lower.includes('<iframe')) warnings.push('Contains <iframe>');

  const safePreviewSvg = sanitizeSvgMarkup(raw);

  return {
    hasUnsafeContent: warnings.length > 0,
    warnings,
    safePreviewSvg,
  };
}

function readDimensionsFromBuffer(buf, ext) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  const e = String(ext || '').toLowerCase();

  // PNG: 8-byte signature + IHDR width/height at offsets 16..23
  if (e === '.png' && buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  // WebP: RIFF....WEBP
  if (e === '.webp' && buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { width: w, height: h };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return { width: w, height: h };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const w = 1 + (((b1 & 0x3f) << 8) | b0);
      const h = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { width: w, height: h };
    }
  }

  // GIF
  if (e === '.gif' && buf.length >= 10 && buf.toString('ascii', 0, 3) === 'GIF') {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }

  // JPEG: scan SOF0/SOF1/SOF2 markers
  if ((e === '.jpg' || e === '.jpeg') && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      const len = buf.readUInt16BE(offset + 2);
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      }
      if (len < 2) break;
      offset += 2 + len;
    }
  }

  // SVG viewBox or width/height
  if (e === '.svg') {
    const text = buf.toString('utf8', 0, Math.min(buf.length, 4096));
    const vb = /viewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i.exec(text);
    if (vb) return { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) };
    const wm = /\bwidth\s*=\s*["']([\d.]+)/i.exec(text);
    const hm = /\bheight\s*=\s*["']([\d.]+)/i.exec(text);
    if (wm && hm) return { width: Math.round(Number(wm[1])), height: Math.round(Number(hm[2])) };
  }

  return null;
}

function readImageDimensions(filePath, workspaceRoot) {
  const confined = resolveConfinedPath(workspaceRoot, filePath);
  if (!confined.ok) return null;
  let fd;
  try {
    fd = fs.openSync(confined.absPath, 'r');
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size === 0) return null;
    const readLen = Math.min(st.size, 65536);
    const buf = Buffer.alloc(readLen);
    fs.readSync(fd, buf, 0, readLen, 0);
    return readDimensionsFromBuffer(buf, path.extname(confined.absPath));
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

function stripAnsi(s) {
  // eslint-disable-next-line no-control-regex
  return String(s || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
}

function extractLiveDevUrls(ptyBuffersByAgent = {}) {
  const seen = new Map();
  const re = /\bhttps?:\/\/(?:127\.0\.0\.1|localhost):(\d{2,5})(?:\/[^\s"'<>)]*)?/gi;
  for (const [agentId, rawBuf] of Object.entries(ptyBuffersByAgent || {})) {
    const clean = stripAnsi(rawBuf);
    let m;
    while ((m = re.exec(clean)) !== null) {
      const url = m[0].replace(/[.,;]+$/, '');
      const port = Number(m[1]);
      if (port >= 1024 && port <= 65535 && !seen.has(url)) {
        seen.set(url, { url, agentId, port });
      }
    }
  }
  return [...seen.values()];
}

/** An address on screen is only a mention. It is live when something answers on its port. */
function answers(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port, timeout: 500 });
    const done = (up) => {
      socket.destroy();
      resolve(up);
    };
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function findLiveDevUrls(ptyBuffers) {
  const urls = extractLiveDevUrls(ptyBuffers);
  const up = await Promise.all(urls.map((u) => answers(u.port)));
  return urls.filter((_, i) => up[i]);
}

/** Files a ticket folder adds or changes compared with the project, committed or not. */
function changedInWorktree(workspaceRoot, worktreePath) {
  const git = (cwd, args) =>
    new Promise((resolve) =>
      execFile('git', args, { cwd, timeout: 5000, maxBuffer: 512 * 1024, windowsHide: true }, (err, out) => resolve(err ? '' : String(out).trim()))
    );
  return Promise.all([runGitStatus(worktreePath), git(workspaceRoot, ['rev-parse', 'HEAD'])]).then(async ([pending, head]) => {
    const committed = head ? await git(worktreePath, ['diff', '--name-only', '--diff-filter=AM', `${head}...HEAD`]) : '';
    for (const rel of committed.split(/\r?\n/).filter(Boolean)) if (!pending.has(rel)) pending.set(rel, 'committed');
    return pending;
  });
}

function runGitStatus(cwd) {
  return new Promise((resolve) => {
    execFile('git', ['status', '--porcelain', '--untracked-files=all'], { cwd, timeout: 5000, maxBuffer: 512 * 1024, shell: false, windowsHide: true }, (err, stdout) => {
      if (err) {
        resolve(new Map());
        return;
      }
      const map = new Map();
      for (const line of String(stdout || '').split(/\r?\n/)) {
        if (line.length < 4) continue;
        const code = line.slice(0, 2).trim() || 'M';
        const rel = line.slice(3).trim().replace(/^"|"$/g, '');
        if (rel) map.set(rel, code);
      }
      resolve(map);
    });
  });
}

function scanMediaFiles(rootDir, maxItems = 120) {
  const found = [];
  const stack = [{ dir: rootDir, depth: 0 }];
  while (stack.length > 0 && found.length < maxItems * 2) {
    const { dir, depth } = stack.pop();
    if (depth > 5) continue;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push({ dir: full, depth: depth + 1 });
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        const kind = classifyExtension(ext);
        if (!kind) continue;
        try {
          const st = fs.statSync(full);
          found.push({
            absPath: full,
            relPath: path.relative(rootDir, full).split(path.sep).join('/'),
            name: entry.name,
            ext,
            kind,
            sizeBytes: st.size,
            mtimeMs: st.mtimeMs,
          });
        } catch {
          // skip unreadable
        }
      }
    }
  }
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return found.slice(0, maxItems);
}

function inferRoleHint(relPath, agents = []) {
  const lower = String(relPath || '').toLowerCase();
  if (lower.includes('design') || lower.includes('logo') || lower.includes('brand') || lower.includes('asset')) {
    const match = agents.find((a) => /design|brand|ui|3d/i.test(`${a.role} ${a.name}`));
    if (match) return match.name;
  }
  if (lower.includes('video') || lower.includes('motion') || lower.includes('demo')) {
    const match = agents.find((a) => /video|motion|media|content|growth/i.test(`${a.role} ${a.name}`));
    if (match) return match.name;
  }
  if (lower.endsWith('.html') || lower.includes('landing') || lower.includes('web')) {
    const match = agents.find((a) => /front|web|fe|ui/i.test(`${a.role} ${a.name}`));
    if (match) return match.name;
  }
  return agents[0] ? agents[0].name : 'Workspace';
}

async function discoverDeliverables({ workspaceRoot, worktrees = [], agents = [], ptyBuffers = {}, maxItems = 120 } = {}) {
  if (!workspaceRoot) {
    return { ok: true, deliverables: [], liveUrls: await findLiveDevUrls(ptyBuffers) };
  }
  const gitMap = await runGitStatus(workspaceRoot);
  const files = scanMediaFiles(workspaceRoot, maxItems);

  const deliverables = files.map((f) => {
    const gitStatus = gitMap.get(f.relPath) || 'committed';
    const dimensions = f.kind === 'photo' ? readImageDimensions(f.absPath, workspaceRoot) : null;
    let svgSafety = null;
    if (f.ext === '.svg' && f.sizeBytes < 512 * 1024) {
      const readRes = readSafeMediaFile({ workspaceRoot, relPath: f.relPath, maxBytes: 512 * 1024 });
      if (readRes.ok && readRes.svgSafety) svgSafety = readRes.svgSafety;
    }
    return {
      id: `deliv-${Buffer.from(f.relPath).toString('base64url').slice(0, 20)}`,
      kind: f.kind,
      relPath: f.relPath,
      absPath: f.absPath,
      name: f.name,
      ext: f.ext,
      mimeType: MIME_MAP[f.ext] || 'application/octet-stream',
      sizeBytes: f.sizeBytes,
      mtimeMs: f.mtimeMs,
      gitStatus,
      worktreePath: null,
      roleHint: inferRoleHint(f.relPath, agents),
      dimensions,
      svgSafety: svgSafety ? { hasUnsafeContent: svgSafety.hasUnsafeContent, warnings: svgSafety.warnings } : null,
    };
  });

  // Also scan any active worktrees safely
  for (const wt of Array.isArray(worktrees) ? worktrees : []) {
    if (!wt || !wt.path || wt.path === workspaceRoot) continue;
    const wtGit = await changedInWorktree(workspaceRoot, wt.path);
    for (const [rel, code] of wtGit.entries()) {
      const ext = path.extname(rel).toLowerCase();
      const kind = classifyExtension(ext);
      if (!kind) continue;
      const abs = path.join(wt.path, rel);
      try {
        const st = fs.statSync(abs);
        deliverables.unshift({
          id: `wt-${Buffer.from(`${wt.branch || ''}:${rel}`).toString('base64url').slice(0, 20)}`,
          kind,
          relPath: rel,
          absPath: abs,
          name: path.basename(rel),
          ext,
          mimeType: MIME_MAP[ext] || 'application/octet-stream',
          sizeBytes: st.size,
          mtimeMs: st.mtimeMs,
          gitStatus: code,
          worktreePath: wt.path,
          roleHint: wt.agentName || wt.branch || 'Worktree',
          dimensions: kind === 'photo' ? readImageDimensions(abs, wt.path) : null,
          svgSafety: null,
        });
      } catch {
        // skip deleted
      }
    }
  }

  return {
    ok: true,
    deliverables: deliverables.slice(0, maxItems),
    liveUrls: await findLiveDevUrls(ptyBuffers),
  };
}

function readSafeMediaFile({ workspaceRoot, relPath, maxBytes = 25 * 1024 * 1024 } = {}) {
  const confined = resolveConfinedPath(workspaceRoot, relPath);
  if (!confined.ok) return { ok: false, error: confined.error };

  let fd;
  try {
    fd = fs.openSync(confined.absPath, 'r');
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return { ok: false, error: 'Target is not a regular file' };
    if (st.size === 0) return { ok: false, error: 'Media file is empty (0 bytes)' };
    if (st.size > maxBytes) {
      return { ok: false, error: `File exceeds preview limit (${Math.round(maxBytes / (1024 * 1024))} MB)` };
    }
    const buf = fs.readFileSync(fd);
    const ext = path.extname(confined.absPath).toLowerCase();
    const mimeType = MIME_MAP[ext] || 'application/octet-stream';
    let text = null;
    let svgSafety = null;
    if (ext === '.svg') {
      text = buf.toString('utf8');
      svgSafety = inspectSvgSafety(text);
    } else if (ext === '.html' || ext === '.htm') {
      text = buf.toString('utf8');
    }
    return {
      ok: true,
      relPath: confined.relPath,
      mimeType,
      sizeBytes: st.size,
      base64: buf.toString('base64'),
      dataUrl: `data:${mimeType};base64,${buf.toString('base64')}`,
      text,
      svgSafety,
    };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'Unable to read media file' };
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

function getGitHeadFileBase64({ workspaceRoot, relPath } = {}) {
  const confined = resolveConfinedPath(workspaceRoot, relPath);
  if (!confined.ok) return Promise.resolve({ ok: false, error: confined.error });
  const ext = path.extname(confined.relPath).toLowerCase();
  const mimeType = MIME_MAP[ext] || 'application/octet-stream';
  return new Promise((resolve) => {
    execFile(
      'git',
      ['show', `HEAD:${confined.relPath}`],
      { cwd: workspaceRoot, encoding: 'buffer', maxBuffer: 12 * 1024 * 1024, timeout: 6000, shell: false, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout || stdout.length === 0) {
          resolve({ ok: false, error: 'No previous committed version in HEAD' });
          return;
        }
        const b64 = Buffer.from(stdout).toString('base64');
        resolve({
          ok: true,
          mimeType,
          sizeBytes: stdout.length,
          dataUrl: `data:${mimeType};base64,${b64}`,
        });
      }
    );
  });
}

function buildRevisionMailPayload({ deliverable = {}, note = '', approved = false, timestampSec = null, page = null, viewport = '', targetAgent = '', from = 'Founder' } = {}) {
  const rel = deliverable.relPath || deliverable.name || 'deliverable';
  const kind = deliverable.kind || 'artifact';
  const meta = [];
  if (timestampSec !== null && Number.isFinite(Number(timestampSec))) {
    const total = Math.max(0, Number(timestampSec));
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = (total % 60).toFixed(2).padStart(5, '0');
    meta.push(`Timestamp: @${mm}:${ss}`);
  }
  if (Number.isInteger(page) && page > 0) meta.push(`Page: ${page}`);
  if (viewport) meta.push(`Viewport: ${viewport}`);
  if (deliverable.dimensions) meta.push(`Dimensions: ${deliverable.dimensions.width}x${deliverable.dimensions.height}`);

  return {
    from,
    to: targetAgent || deliverable.roleHint || 'Lead',
    subject: approved ? `Approved: ${path.basename(rel)}` : `Revision requested (${kind}): ${path.basename(rel)}`,
    body: [
      `Deliverable: ${rel}`,
      meta.length > 0 ? meta.join(' · ') : null,
      '',
      approved ? 'The user approved this file as it is.' : 'Requested changes:',
      String(note || (approved ? '' : 'Please review and refine this deliverable.')).trim(),
    ]
      .filter((line) => line !== null)
      .join('\n'),
  };
}

module.exports = {
  PHOTO_EXTS,
  VIDEO_EXTS,
  WEB_EXTS,
  classifyExtension,
  resolveConfinedPath,
  inspectSvgSafety,
  readImageDimensions,
  extractLiveDevUrls,
  discoverDeliverables,
  readSafeMediaFile,
  getGitHeadFileBase64,
  buildRevisionMailPayload,
};
