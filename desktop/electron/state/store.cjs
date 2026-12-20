'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { validateStateShape } = require('../core/validation.cjs');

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
 */
function createStateStore({
  dataDir,
  statePath,
  legacyCandidates = [],
  backupCount = 3,
  allowLegacyMigration = () => !process.env.NATERO_DATA_DIR,
} = {}) {
  let stateCorruptedLocked = false;
  let lastCorruptBackupPath = null;
  let lastStateError = null;
  let writeChain = Promise.resolve();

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

  function saveState(state) {
    if (stateCorruptedLocked) {
      throw new Error(
        lastStateError || `State writes blocked due to corruption (backup: ${lastCorruptBackupPath})`
      );
    }
    const check = validateStateShape(state);
    if (!check.ok) {
      throw new Error(check.error.message);
    }
    ensureDir(dataDir, 0o700);
    rotateStateBackups();
    const serialized = JSON.stringify(check.value, null, 2);
    atomicWriteFileSync(statePath, serialized, 0o600);
    return true;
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
    const raw = fs.readFileSync(statePath, 'utf8');
    try {
      return parseAndValidateState(raw);
    } catch (err) {
      throw preserveCorruptStateFile(raw, err.message);
    }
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
