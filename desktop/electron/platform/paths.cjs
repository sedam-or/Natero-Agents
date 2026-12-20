'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { stripAppImageMountPaths } = require('../security/guards.cjs');

/**
 * Cross-platform data directory resolution:
 *   - Explicit NATERO_DATA_DIR override (trimmed, resolved)
 *   - Linux:   $XDG_DATA_HOME/natero (fallback ~/.local/share/natero)
 *   - macOS:   ~/Library/Application Support/Natero (or electronUserData)
 *   - Windows: electronUserData (fallback %APPDATA%\Natero)
 */
function resolveDataDir({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
  electronUserData = null,
} = {}) {
  if (env.NATERO_DATA_DIR && env.NATERO_DATA_DIR.trim()) {
    return path.resolve(env.NATERO_DATA_DIR.trim());
  }
  if (platform === 'linux') {
    const xdgDataHome =
      env.XDG_DATA_HOME && path.isAbsolute(env.XDG_DATA_HOME)
        ? env.XDG_DATA_HOME
        : path.join(homedir, '.local', 'share');
    return path.join(xdgDataHome, 'natero');
  }
  if (electronUserData && typeof electronUserData === 'string' && electronUserData.trim()) {
    return path.resolve(electronUserData.trim());
  }
  if (platform === 'darwin') {
    return path.join(homedir, 'Library', 'Application Support', 'Natero');
  }
  if (platform === 'win32') {
    const appData = env.APPDATA && env.APPDATA.trim()
      ? env.APPDATA.trim()
      : path.join(homedir, 'AppData', 'Roaming');
    return path.win32.join(appData, 'Natero');
  }
  return path.join(homedir, '.local', 'share', 'natero');
}

/**
 * Cross-platform enriched PATH supporting:
 *   - Linux/macOS: Homebrew (/opt/homebrew/bin, /usr/local/bin), ~/.local/bin, ~/.cargo/bin, ~/.bun/bin, ~/.nvm
 *   - Windows:     %LOCALAPPDATA%\Programs, Scoop, Chocolatey, npm global, Cargo, Bun
 *   - AppImage:    strips ephemeral /tmp/.mount_* entries except keepDir
 */
function buildPlatformPath({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
  electronDir = '',
  existsSync = fs.existsSync,
  readdirSync = fs.readdirSync,
} = {}) {
  const pathMod = platform === 'win32' ? path.win32 : path.posix;
  const delim = platform === 'win32' ? ';' : ':';
  const extras = [];

  if (electronDir) extras.push(electronDir);

  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || pathMod.join(homedir, 'AppData', 'Local');
    const appData = env.APPDATA || pathMod.join(homedir, 'AppData', 'Roaming');
    extras.push(
      pathMod.join(appData, 'npm'),
      pathMod.join(localAppData, 'Programs', 'node'),
      pathMod.join(localAppData, 'Microsoft', 'WinGet', 'Links'),
      pathMod.join(homedir, 'scoop', 'shims'),
      pathMod.join(homedir, '.cargo', 'bin'),
      pathMod.join(homedir, '.bun', 'bin'),
      pathMod.join(homedir, '.local', 'bin'),
      'C:\\ProgramData\\chocolatey\\bin'
    );
  } else {
    extras.push(
      pathMod.join(homedir, '.local', 'bin'),
      pathMod.join(homedir, '.cargo', 'bin'),
      pathMod.join(homedir, '.bun', 'bin'),
      pathMod.join(homedir, '.npm-global', 'bin')
    );
    if (platform === 'darwin') {
      extras.push('/opt/homebrew/bin', '/opt/homebrew/sbin');
    }
    extras.push('/usr/local/bin', '/usr/bin', '/bin');

    const nvmDir = pathMod.join(homedir, '.nvm', 'versions', 'node');
    try {
      if (existsSync(nvmDir)) {
        const versions = readdirSync(nvmDir).sort().reverse();
        for (const v of versions) {
          extras.push(pathMod.join(nvmDir, v, 'bin'));
        }
      }
    } catch (err) {
      console.warn(`[Natero] Could not inspect nvm versions directory: ${err.message}`);
    }
  }

  const rawExisting = platform === 'win32'
    ? (env.PATH || env.Path || '')
    : stripAppImageMountPaths(env.PATH || '', electronDir);
  const existing = rawExisting.split(delim).filter(Boolean);

  const merged = [];
  for (const entry of [...extras, ...existing]) {
    if (entry && !merged.includes(entry)) {
      merged.push(entry);
    }
  }
  return merged.join(delim);
}

/**
 * Resolve executable path across POSIX and Windows (honoring PATHEXT).
 */
function resolveBinaryCrossPlatform(
  bin,
  pathStr,
  {
    platform = process.platform,
    env = process.env,
    existsSync = fs.existsSync,
    accessSync = fs.accessSync,
  } = {}
) {
  if (!bin || typeof bin !== 'string' || bin.includes('\0')) return null;
  const pathMod = platform === 'win32' ? path.win32 : path.posix;
  const delim = platform === 'win32' ? ';' : ':';
  const exts =
    platform === 'win32'
      ? (env.PATHEXT || '.COM;.EXE;.BAT;.CMD;.PS1')
          .split(';')
          .map((e) => e.trim())
          .filter(Boolean)
      : [''];

  const hasSep = bin.includes('/') || (platform === 'win32' && bin.includes('\\'));
  const checkCandidate = (candidate) => {
    try {
      if (!existsSync(candidate)) return false;
      if (platform !== 'win32') {
        accessSync(candidate, fs.constants.X_OK);
      }
      return true;
    } catch {
      return false;
    }
  };

  if (hasSep) {
    if (checkCandidate(bin)) return bin;
    if (platform === 'win32' && !pathMod.extname(bin)) {
      for (const ext of exts) {
        const cand = bin + ext;
        if (checkCandidate(cand)) return cand;
      }
    }
    return null;
  }

  const dirs = String(pathStr || '').split(delim).filter(Boolean);
  for (const dir of dirs) {
    if (platform === 'win32') {
      if (pathMod.extname(bin)) {
        const cand = pathMod.join(dir, bin);
        if (checkCandidate(cand)) return cand;
      } else {
        for (const ext of exts) {
          const cand = pathMod.join(dir, `${bin}${ext}`);
          if (checkCandidate(cand)) return cand;
        }
      }
    } else {
      const cand = pathMod.join(dir, bin);
      if (checkCandidate(cand)) return cand;
    }
  }
  return null;
}

/**
 * Deterministic cross-platform shell fallback.
 */
function resolveShellFallback({
  platform = process.platform,
  env = process.env,
  pathStr = '',
  existsSync = fs.existsSync,
  accessSync = fs.accessSync,
} = {}) {
  if (platform === 'win32') {
    for (const sh of ['pwsh.exe', 'powershell.exe', 'cmd.exe']) {
      const found = resolveBinaryCrossPlatform(sh, pathStr, { platform, env, existsSync, accessSync });
      if (found) return found;
    }
    return env.COMSPEC || 'C:\\Windows\\System32\\cmd.exe';
  }
  const candidates = [env.SHELL, '/bin/bash', '/bin/zsh', '/bin/sh'].filter(Boolean);
  for (const sh of candidates) {
    if (existsSync(sh)) return sh;
  }
  return '/bin/sh';
}

module.exports = {
  resolveDataDir,
  buildPlatformPath,
  resolveBinaryCrossPlatform,
  resolveShellFallback,
};
