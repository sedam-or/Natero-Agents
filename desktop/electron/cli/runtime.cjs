'use strict';

const fs = require('fs');
const { ok, err } = require('../core/result.cjs');
const { resolveAccountProfileEnv } = require('./catalog.cjs');

const SSH_HOST_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,252}$/;
const SSH_USER_RE = /^[A-Za-z_][A-Za-z0-9._-]{0,63}$/;

/**
 * Create an isolated 0700 multi-account profile directory and return protected env overrides.
 * Refuses path traversal, symlinks, and unknown providers.
 */
function buildMultiAccountSpawnEnv(providerId, profileId, dataDir, { fsImpl = fs } = {}) {
  const envRes = resolveAccountProfileEnv(providerId, profileId, dataDir);
  if (!envRes.ok) return envRes;
  if (!profileId || profileId === 'default') return envRes;

  const entries = Object.entries(envRes.value);
  const dirEntry = entries.find(([k]) => k !== 'NATERO_CLI_PROFILE');
  if (dirEntry) {
    const profileDir = dirEntry[1];
    try {
      fsImpl.mkdirSync(profileDir, { recursive: true, mode: 0o700 });
      const stat = fsImpl.lstatSync(profileDir);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        return err('INSECURE_PROFILE_DIR', `Profile path is not a regular directory: ${profileDir}`);
      }
      if (typeof fsImpl.chmodSync === 'function') {
        fsImpl.chmodSync(profileDir, 0o700);
      }
    } catch (e) {
      return err('PROFILE_DIR_ERROR', `Failed preparing profile dir: ${e && e.message ? e.message : String(e)}`);
    }
  }
  return envRes;
}

/**
 * Build a parameterized, zero-lag SSH command (shell: false).
 * Uses ControlMaster multiplexing + compression + keepalives + strict BatchMode.
 */
function buildSshCommand({
  host,
  user = '',
  port = 22,
  remoteCwd = '',
  remoteArgs = [],
  identityFile = '',
  platform = process.platform,
} = {}) {
  const h = String(host || '').trim();
  if (!h || !SSH_HOST_RE.test(h)) {
    return err('INVALID_SSH_HOST', 'SSH host must be a valid hostname or IPv4 address.');
  }
  const u = String(user || '').trim();
  if (u && !SSH_USER_RE.test(u)) {
    return err('INVALID_SSH_USER', 'SSH username contains disallowed characters.');
  }
  const p = Number(port);
  if (!Number.isInteger(p) || p < 1 || p > 65535) {
    return err('INVALID_SSH_PORT', 'SSH port must be an integer between 1 and 65535.');
  }
  const isWin32 = platform === 'win32';
  const args = [
    '-t',
    '-o', 'BatchMode=yes',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ServerAliveInterval=15',
    '-o', 'ServerAliveCountMax=4',
  ];
  // Native Windows OpenSSH does not support ControlMaster/ControlPersist multiplexing.
  if (!isWin32) {
    args.push('-o', 'ControlMaster=auto', '-o', 'ControlPersist=10m');
  }
  args.push('-o', 'Compression=yes', '-p', String(p));
  const idFile = String(identityFile || '').trim();
  if (idFile) {
    if (idFile.includes('\0') || idFile.startsWith('-')) {
      return err('INVALID_SSH_KEY', 'Invalid SSH identity file path.');
    }
    args.push('-i', idFile);
  }
  args.push(u ? `${u}@${h}` : h);

  const safeCwd = String(remoteCwd || '').trim();
  const cmdParts = Array.isArray(remoteArgs) ? remoteArgs.map(String) : [];
  for (const part of cmdParts) {
    if (part.includes('\0')) return err('VALIDATION_ERROR', 'Remote argument contains null byte.');
  }
  if (safeCwd) {
    if (safeCwd.includes('\0') || /[\r\n]/.test(safeCwd)) {
      return err('INVALID_REMOTE_CWD', 'Remote working directory contains disallowed characters.');
    }
    if (isWin32) {
      const winCmd = cmdParts.length > 0 ? cmdParts.join(' ') : '';
      args.push(winCmd ? `cd /d "${safeCwd.replace(/"/g, '')}" && ${winCmd}` : `cd /d "${safeCwd.replace(/"/g, '')}"`);
    } else {
      const quotedCwd = `'${safeCwd.replace(/'/g, `'\\''`)}'`;
      const quotedCmd = cmdParts.map((a) => `'${a.replace(/'/g, `'\\''`)}'`).join(' ');
      args.push(`cd ${quotedCwd} && exec ${quotedCmd || '${SHELL:-/bin/bash} -l'}`);
    }
  } else if (cmdParts.length > 0) {
    args.push(...cmdParts);
  }
  return ok({ file: 'ssh', args });
}

/**
 * Safe controller wrapping Electron's powerSaveBlocker so the host stays awake
 * strictly while >= 1 live agent session is running.
 */
function createPowerSaveController(blocker) {
  let activeId = null;
  let activeCount = 0;

  function sync(runningCount) {
    activeCount = Math.max(0, Number(runningCount) || 0);
    if (!blocker || typeof blocker.start !== 'function' || typeof blocker.stop !== 'function') {
      return { active: false, blockerId: null, runningCount: activeCount };
    }
    if (activeCount > 0 && activeId === null) {
      activeId = blocker.start('prevent-app-suspension');
    } else if (activeCount === 0 && activeId !== null) {
      try {
        if (typeof blocker.isStarted !== 'function' || blocker.isStarted(activeId)) {
          blocker.stop(activeId);
        }
      } finally {
        activeId = null;
      }
    }
    return { active: activeId !== null, blockerId: activeId, runningCount: activeCount };
  }

  function releaseAll() {
    return sync(0);
  }

  function isActive() {
    return activeId !== null;
  }

  return { sync, releaseAll, isActive };
}

module.exports = {
  buildMultiAccountSpawnEnv,
  buildSshCommand,
  createPowerSaveController,
};
