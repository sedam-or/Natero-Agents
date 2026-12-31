'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { validateStateShape } = require('../core/validation.cjs');
const { mergeState } = require('./merge.cjs');
const { openDatabase, readDocument, writeDocument } = require('./db.cjs');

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
 * Durable StateStore on SQLite with:
 *   - async FIFO write mutex (runExclusive)
 *   - corruption lock (.corrupt.<timestamp>) preventing silent overwrite
 *   - rolling .bak.1..N snapshots, at most one per `backupEveryMs`
 *   - one transaction per save, so a killed process leaves the last saved version
 *   - the state.json of v2 is imported once and left untouched, so going back stays possible
 *   - revisions: a save based on an older version is merged, never written over newer data
 *   - recovery: list the backups and restore one the user picked
 */
function createStateStore({
  dataDir,
  statePath,
  legacyCandidates = [],
  backupCount = 3,
  backupEveryMs = 10 * 60 * 1000,
  allowLegacyMigration = () => !process.env.NATERO_DATA_DIR,
  // Called with the saved and the next version right before the write. May add to the next one.
  beforeWrite = null,
  afterWrite = null,
} = {}) {
  let stateCorruptedLocked = false;
  let lastCorruptBackupPath = null;
  let lastStateError = null;
  let writeChain = Promise.resolve();
  const dbPath = statePath.replace(/\.json$/, '') + '.db';
  let connection = null;
  let backedUpAt = null;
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

  /** Keeps a copy of the damaged file and stops all writing until the user decides. */
  function lockAsCorrupt(file, reason) {
    const corruptPath = `${file}.corrupt.${new Date().toISOString().replace(/[:.]/g, '-')}`;
    try {
      fs.copyFileSync(file, corruptPath);
      lastCorruptBackupPath = corruptPath;
    } catch (err) {
      console.error(`[Natero] Could not preserve corrupt state copy: ${err.message}`);
      lastCorruptBackupPath = file;
    }
    stateCorruptedLocked = true;
    lastStateError = `The project data is corrupted (${reason}). Saved copy to ${lastCorruptBackupPath}; automatic writes are blocked to prevent data loss.`;
    console.error(`[Natero] ${lastStateError}`);
    return new Error(lastStateError);
  }

  function close() {
    if (connection) connection.close();
    connection = null;
  }

  function removeDatabaseFiles() {
    close();
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${dbPath}${suffix}`, { force: true });
  }

  /** v2 kept everything in one JSON file. It is copied into the database and stays where it is. */
  function importJsonState() {
    const raw = fs.readFileSync(statePath, 'utf8');
    let state;
    try {
      state = parseAndValidateState(raw);
    } catch (err) {
      throw lockAsCorrupt(statePath, err.message);
    }
    atomicWriteFileSync(`${statePath}.v2-backup`, raw, 0o600);
    const staging = `${dbPath}.import`;
    fs.rmSync(staging, { force: true });
    const db = openDatabase(staging);
    try {
      writeDocument(db, state);
      const [want, got] = [describeState(state), describeState(readDocument(db))];
      if (JSON.stringify(want) !== JSON.stringify(got)) {
        throw new Error(`Moving the project data failed: ${JSON.stringify(want)} went in, ${JSON.stringify(got)} came out.`);
      }
    } finally {
      db.close();
    }
    fs.renameSync(staging, dbPath);
    fsyncDir(dataDir);
    console.log(`[Natero] Moved the project data from ${statePath} to ${dbPath}`);
  }

  /** The open database, or null while there is no data yet. */
  function database({ create = false } = {}) {
    if (stateCorruptedLocked) throw new Error(lastStateError);
    if (connection) return connection;
    ensureDir(dataDir, 0o700);
    if (!fs.existsSync(dbPath)) {
      migrateLegacyStateIfNeeded();
      if (fs.existsSync(statePath)) importJsonState();
      else if (!create) return null;
    }
    try {
      connection = openDatabase(dbPath);
    } catch (err) {
      if (/newer Natero/.test(err.message)) throw err;
      throw lockAsCorrupt(dbPath, err.message);
    }
    try {
      fs.chmodSync(dbPath, 0o600);
    } catch {
      // Windows has no such permissions.
    }
    return connection;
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

  function rotateBackups(db) {
    if (backedUpAt !== null && Date.now() - backedUpAt < backupEveryMs) return;
    for (let i = backupCount; i >= 2; i -= 1) {
      const src = `${dbPath}.bak.${i - 1}`;
      if (fs.existsSync(src)) fs.renameSync(src, `${dbPath}.bak.${i}`);
    }
    fs.rmSync(`${dbPath}.bak.1`, { force: true });
    db.prepare('VACUUM INTO ?').run(`${dbPath}.bak.1`);
    backedUpAt = Date.now();
  }

  function assertUnlocked() {
    if (stateCorruptedLocked) {
      throw new Error(
        lastStateError || `State writes blocked due to corruption (backup: ${lastCorruptBackupPath})`
      );
    }
  }

  function readCurrent() {
    const db = database();
    if (!db) return null;
    try {
      const doc = readDocument(db);
      return doc && parseAndValidateState(JSON.stringify(doc));
    } catch (err) {
      close();
      throw lockAsCorrupt(dbPath, err.message);
    }
  }

  /**
   * Save `state`, merging with anything written since the version it was based on.
   *  - base: token of that version (defaults to the revision inside `state`)
   *  - view: token under which this exact document is remembered, so the same writer can keep
   *    editing its own copy before it has seen the merged result
   */
  function commitState(state, { base = null, view = null, actor = null, keep = 'incoming' } = {}) {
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
        const res = mergeState(JSON.parse(baseRaw), current, incoming, { keep });
        next = res.value;
        conflicts = res.conflicts;
        merged = true;
      }
    }
    if (view) remember(view, incoming);
    next = { ...next, revision: revisionOf(current) + 1 };
    const noted = beforeWrite && current ? beforeWrite(current, next, actor) : null;
    const db = database({ create: true });
    if (current) rotateBackups(db);
    writeDocument(db, next);
    remember(`rev:${next.revision}`, next);
    if (conflicts.length > 0) {
      console.warn(`[Natero] Merged save, ${keep === 'current' ? 'first' : 'newest'} value kept for: ${conflicts.slice(0, 8).join('; ')}`);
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

  /** Database backups, or those of v2 when its file could not be moved. */
  function backupBase() {
    return fs.existsSync(dbPath) ? dbPath : statePath;
  }

  function readBackup(file) {
    if (!file.startsWith(dbPath)) return parseAndValidateState(fs.readFileSync(file, 'utf8'));
    // Opened as a copy, so that looking at a backup never changes it.
    const probe = `${file}.probe`;
    fs.copyFileSync(file, probe);
    try {
      const db = openDatabase(probe);
      try {
        return parseAndValidateState(JSON.stringify(readDocument(db)));
      } finally {
        db.close();
      }
    } finally {
      for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${probe}${suffix}`, { force: true });
    }
  }

  function listBackups() {
    const out = [];
    for (let i = 1; i <= backupCount; i += 1) {
      const file = `${backupBase()}.bak.${i}`;
      if (!fs.existsSync(file)) continue;
      const savedAt = fs.statSync(file).mtime.toISOString();
      try {
        out.push({ id: `bak.${i}`, savedAt, valid: true, ...describeState(readBackup(file)) });
      } catch {
        out.push({ id: `bak.${i}`, savedAt, valid: false });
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
    const file = `${backupBase()}.bak.${index}`;
    // A database backup is put back whole, so its runs and waiting messages come back too.
    return replaceDamagedState(readBackup(file), file.startsWith(dbPath) ? file : null);
  }

  /** Last resort when no backup is readable. */
  function startEmpty() {
    if (!stateCorruptedLocked) throw new Error('Nothing to replace: the project data is readable.');
    return replaceDamagedState({ version: 1, active_room_id: null, rooms: [] });
  }

  function replaceDamagedState(state, databaseBackup = null) {
    if (lastCorruptBackupPath === statePath || lastCorruptBackupPath === dbPath) {
      throw new Error('The damaged file could not be copied to a safe place, so it was not replaced.');
    }
    // Jump past every known revision so an old copy can never look current.
    const next = { ...state, revision: revisionOf(state) + 1000 };
    removeDatabaseFiles();
    if (databaseBackup) fs.copyFileSync(databaseBackup, dbPath);
    // Without the damaged v2 file in the way, the new database is not imported from it again.
    if (fs.existsSync(statePath)) fs.renameSync(statePath, `${statePath}.replaced`);
    stateCorruptedLocked = false;
    lastStateError = null;
    writeDocument(database({ create: true }), next);
    snapshots.clear();
    snapshotChars = 0;
    remember(`rev:${next.revision}`, next);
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
    if (!readCurrent()) {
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
    database: () => database({ create: true }),
    databasePath: dbPath,
    close,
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
