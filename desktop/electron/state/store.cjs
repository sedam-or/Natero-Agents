'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { validateStateShape } = require('../core/validation.cjs');
const { mergeState } = require('./merge.cjs');

const SNAPSHOT_LIMIT = 256;
const SNAPSHOT_MAX_CHARS = 48 * 1024 * 1024;

function ensureDir(dir, mode = 0o755) {
  fs.mkdirSync(dir, { recursive: true, mode });
}

function fsyncDir(dirPath) {
  let fd = null;
  try {
    fd = fs.openSync(dirPath, 'r');
    fs.fsyncSync(fd);
  } catch (err) {
    // Some platforms/virtual filesystems reject directory fsync; log only unexpected failures.
    if (err && err.code && !['EINVAL', 'EPERM', 'EBADF', 'EISDIR', 'ENOSYS'].includes(err.code)) {
      console.warn(`[Natero] fsyncDir warning on ${dirPath}: ${err.message}`);
    }
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (closeErr) {
        console.warn(`[Natero] closeSync warning on ${dirPath}: ${closeErr.message}`);
      }
    }
  }
}

function writeAllSync(fd, buf) {
  let offset = 0;
  while (offset < buf.length) {
    const written = fs.writeSync(fd, buf, offset, buf.length - offset);
    if (written <= 0) {
      throw new Error('Short write while persisting file');
    }
    offset += written;
  }
}

function atomicWriteFileSync(targetPath, content, mode = 0o600) {
  const dir = path.dirname(targetPath);
  ensureDir(dir, 0o700);
  const tmp = `${targetPath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
  let fd = null;
  try {
    fd = fs.openSync(tmp, 'w', mode);
    writeAllSync(fd, buf);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmp, targetPath);
    fsyncDir(dir);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (closeErr) {
        console.warn(`[Natero] Failed closing temp fd: ${closeErr.message}`);
      }
    }
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch (unlinkErr) {
      console.warn(`[Natero] Failed removing temp file ${tmp}: ${unlinkErr.message}`);
    }
    throw err;
  }
}

function parseAndValidateState(raw) {
  const parsed = JSON.parse(raw);
  const check = validateStateShape(parsed);
  if (!check.ok) {
    throw new Error(check.error.message);
  }
  return check.value;
}

/**
 * Durable StateStore with:
 *   - async FIFO write mutex (runExclusive)
 *   - corruption lock (.corrupt.<timestamp>) preventing silent overwrite
 *   - rolling .bak.1..N snapshots
 *   - atomic temp + fsync + rename + dir fsync
 *   - revisions: a save based on an older version is merged, never written over newer data
 *   - recovery: list the backups and restore one the user picked
 */
function createStateStore({
  dataDir,
  statePath,
  legacyCandidates = [],
  backupCount = 3,
  allowLegacyMigration = () => !process.env.NATERO_DATA_DIR,
  // Called with the saved and the next version right before the write. May add to the next one.
  beforeWrite = null,
  afterWrite = null,
} = {}) {
  let stateCorruptedLocked = false;
  let lastCorruptBackupPath = null;
  let lastStateError = null;
  let writeChain = Promise.resolve();
  // What each writer last saw, so a late save can be reduced to what it really changed.
  const snapshots = new Map();
  let snapshotChars = 0;

  function remember(token, state) {
    const drop = (key) => {
      snapshotChars -= snapshots.get(key)?.length || 0;
      snapshots.delete(key);
    };
    drop(token);
    const raw = JSON.stringify(state);
    snapshots.set(token, raw);
    snapshotChars += raw.length;
    while (snapshots.size > 2 && (snapshots.size > SNAPSHOT_LIMIT || snapshotChars > SNAPSHOT_MAX_CHARS)) {
      drop(snapshots.keys().next().value);
    }
  }

  function revisionOf(state) {
    return Number.isSafeInteger(state?.revision) && state.revision >= 0 ? state.revision : 0;
  }

  function preserveCorruptStateFile(rawContent, reason) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const corruptPath = `${statePath}.corrupt.${stamp}`;
    try {
      atomicWriteFileSync(corruptPath, rawContent, 0o600);
      lastCorruptBackupPath = corruptPath;
    } catch (err) {
      console.error(`[Natero] Could not preserve corrupt state copy: ${err.message}`);
      lastCorruptBackupPath = statePath;
    }
    stateCorruptedLocked = true;
    lastStateError = `State file is corrupted (${reason}). Saved copy to ${lastCorruptBackupPath}; automatic writes are blocked to prevent data loss.`;
    console.error(`[Natero] ${lastStateError}`);
    return new Error(lastStateError);
  }

  function migrateLegacyStateIfNeeded() {
    if (!allowLegacyMigration() || fs.existsSync(statePath)) return false;
    for (const candidate of legacyCandidates) {
      try {
        if (!fs.existsSync(candidate)) continue;
        const raw = fs.readFileSync(candidate, 'utf8');
        parseAndValidateState(raw);
        atomicWriteFileSync(statePath, raw, 0o600);
        console.log(`[Natero] Migrated state (non-destructive copy) from ${candidate} to ${statePath}`);
        return true;
      } catch (err) {
        console.warn(`[Natero] Skipping legacy state migration from ${candidate}: ${err.message}`);
      }
    }
    return false;
  }

  function rotateStateBackups() {
    if (!fs.existsSync(statePath)) return;
    const raw = fs.readFileSync(statePath, 'utf8');
    try {
      parseAndValidateState(raw);
    } catch (err) {
      throw preserveCorruptStateFile(raw, err.message);
    }

    for (let i = backupCount; i >= 2; i -= 1) {
      const src = `${statePath}.bak.${i - 1}`;
      const dst = `${statePath}.bak.${i}`;
      try {
        if (fs.existsSync(src)) {
          fs.renameSync(src, dst);
        }
      } catch (err) {
        console.warn(`[Natero] Backup rotation warning (${src} -> ${dst}): ${err.message}`);
      }
    }
    atomicWriteFileSync(`${statePath}.bak.1`, raw, 0o600);
  }

  function assertUnlocked() {
    if (stateCorruptedLocked) {
      throw new Error(
        lastStateError || `State writes blocked due to corruption (backup: ${lastCorruptBackupPath})`
      );
    }
  }

  function readCurrent() {
    if (!fs.existsSync(statePath)) return null;
    const raw = fs.readFileSync(statePath, 'utf8');
    try {
      return parseAndValidateState(raw);
    } catch (err) {
      throw preserveCorruptStateFile(raw, err.message);
    }
  }

  /**
   * Save `state`, merging with anything written since the version it was based on.
   *  - base: token of that version (defaults to the revision inside `state`)
   *  - view: token under which this exact document is remembered, so the same writer can keep
   *    editing its own copy before it has seen the merged result
   */
  function commitState(state, { base = null, view = null, actor = null } = {}) {
    assertUnlocked();
    const check = validateStateShape(state);
    if (!check.ok) throw new Error(check.error.message);
    ensureDir(dataDir, 0o700);

    const current = readCurrent();
    const incoming = check.value;
    let next = incoming;
    let conflicts = [];
    let merged = false;
    // A document without a revision was built from scratch by the main process: it replaces the
    // file as a whole. The window always sends `base`, so it can never take this path.
    if (current && (base || Number.isSafeInteger(incoming.revision))) {
      const baseToken = base || `rev:${incoming.revision}`;
      if (baseToken !== `rev:${revisionOf(current)}`) {
        const baseRaw = snapshots.get(baseToken);
        if (!baseRaw) {
          const err = new Error('This copy of the project data is too old to save safely. Reload and try again.');
          err.code = 'STALE_STATE';
          throw err;
        }
        const res = mergeState(JSON.parse(baseRaw), current, incoming);
        next = res.value;
        conflicts = res.conflicts;
        merged = true;
      }
    }
    if (view) remember(view, incoming);
    next = { ...next, revision: revisionOf(current) + 1 };
    const noted = beforeWrite && current ? beforeWrite(current, next, actor) : null;
    rotateStateBackups();
    atomicWriteFileSync(statePath, JSON.stringify(next, null, 2), 0o600);
    remember(`rev:${next.revision}`, next);
    if (conflicts.length > 0) {
      console.warn(`[Natero] Merged save, newest value kept for: ${conflicts.slice(0, 8).join('; ')}`);
    }
    if (noted && afterWrite) afterWrite(noted);
    return { state: next, merged, conflicts };
  }

  /** Same as commitState, but brings the caller's object up to date in place. */
  function saveState(state, options = {}) {
    const res = commitState(state, { actor: options.actor || null });
    if (res.merged) {
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, res.state);
    } else {
      state.revision = res.state.revision;
    }
    return true;
  }

  function describeState(state) {
    return {
      rooms: state.rooms.length,
      agents: state.rooms.reduce((n, r) => n + (r.agents || []).length, 0),
      tasks: state.rooms.reduce((n, r) => n + (r.tasks || []).length, 0),
    };
  }

  function listBackups() {
    const out = [];
    for (let i = 1; i <= backupCount; i += 1) {
      const file = `${statePath}.bak.${i}`;
      let fd = null;
      try {
        fd = fs.openSync(file, 'r');
        const savedAt = fs.fstatSync(fd).mtime.toISOString();
        const raw = fs.readFileSync(fd, 'utf8');
        try {
          out.push({ id: `bak.${i}`, savedAt, valid: true, ...describeState(parseAndValidateState(raw)) });
        } catch {
          out.push({ id: `bak.${i}`, savedAt, valid: false });
        }
      } catch (err) {
        if (err.code !== 'ENOENT') console.warn(`[Natero] Could not read backup ${file}: ${err.message}`);
      } finally {
        if (fd !== null) fs.closeSync(fd);
      }
    }
    return out;
  }

  /** Put a backup the user picked back in place. The damaged file stays next to it as .corrupt.* */
  function restoreBackup(id) {
    const match = /^bak\.(\d+)$/.exec(String(id || ''));
    const index = match ? Number(match[1]) : 0;
    if (!stateCorruptedLocked) throw new Error('Nothing to restore: the project data is readable.');
    if (index < 1 || index > backupCount) throw new Error('Unknown backup.');
    const restored = parseAndValidateState(fs.readFileSync(`${statePath}.bak.${index}`, 'utf8'));
    return replaceDamagedState(restored);
  }

  /** Last resort when no backup is readable. */
  function startEmpty() {
    if (!stateCorruptedLocked) throw new Error('Nothing to replace: the project data is readable.');
    return replaceDamagedState({ version: 1, active_room_id: null, rooms: [] });
  }

  function replaceDamagedState(state) {
    if (lastCorruptBackupPath === statePath) {
      throw new Error('The damaged file could not be copied to a safe place, so it was not replaced.');
    }
    // Jump past every known revision so an old copy can never look current.
    const next = { ...state, revision: revisionOf(state) + 1000 };
    atomicWriteFileSync(statePath, JSON.stringify(next, null, 2), 0o600);
    snapshots.clear();
    snapshotChars = 0;
    remember(`rev:${next.revision}`, next);
    stateCorruptedLocked = false;
    lastStateError = null;
    return next;
  }

  /** The window reads these lists directly, so one incomplete agent would blank it. */
  function fillCapacities(agent) {
    const c = agent.capacities || { unlimited: true };
    for (const key of ['capabilities', 'skills', 'toolkits', 'connections']) if (!Array.isArray(c[key])) c[key] = [];
    agent.capacities = c;
  }

  function loadState() {
    if (stateCorruptedLocked) {
      throw new Error(
        lastStateError || `State file is corrupted and locked (backup: ${lastCorruptBackupPath})`
      );
    }
    ensureDir(dataDir, 0o700);
    if (!fs.existsSync(statePath)) {
      migrateLegacyStateIfNeeded();
    }
    if (!fs.existsSync(statePath)) {
      const empty = { version: 1, active_room_id: null, rooms: [] };
      saveState(empty);
      return empty;
    }
    const state = readCurrent();
    state.revision = revisionOf(state);
    for (const room of state.rooms) for (const agent of room.agents || []) fillCapacities(agent);
    const token = `rev:${state.revision}`;
    if (!snapshots.has(token)) remember(token, state);
    return state;
  }

  function runExclusive(fn) {
    const task = writeChain.then(fn, fn);
    writeChain = task.catch((err) => {
      console.warn(`[Natero] State mutex task failed: ${err && err.message ? err.message : String(err)}`);
    });
    return task;
  }

  function getStatus() {
    return {
      corruptedLocked: stateCorruptedLocked,
      lastCorruptBackupPath,
      lastStateError,
    };
  }

  return {
    loadState,
    saveState,
    commitState,
    listBackups,
    restoreBackup,
    startEmpty,
    runExclusive,
    getStatus,
    atomicWriteFileSync,
    parseAndValidateState,
  };
}

module.exports = {
  ensureDir,
  fsyncDir,
  writeAllSync,
  atomicWriteFileSync,
  parseAndValidateState,
  createStateStore,
};
