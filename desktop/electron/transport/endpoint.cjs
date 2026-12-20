'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_UNIX_SOCKET_PATH_BYTES = 100; // Portable limit (macOS sun_path is 104 bytes incl. NUL)

/**
 * Resolve a private, current-user-only IPC endpoint for the local orchestration server:
 *   - Windows: Named Pipe (\\.\pipe\natero-<hash>-<pid>)
 *   - POSIX:   Unix Domain Socket (0600) inside a 0700 directory
 */
function resolveControlEndpoint({
  platform = process.platform,
  runtimeDir,
  pid = process.pid,
  env = process.env,
  uid = typeof process.getuid === 'function' ? process.getuid() : 0,
} = {}) {
  const userHash = crypto
    .createHash('sha256')
    .update(`${platform}:${uid}:${os.homedir()}`)
    .digest('hex')
    .slice(0, 12);

  if (platform === 'win32') {
    const pipePath = `\\\\.\\pipe\\natero-${userHash}-${pid}`;
    return { kind: 'pipe', socketPath: pipePath, dir: null };
  }

  const candidates = [];
  if (env.XDG_RUNTIME_DIR && path.isAbsolute(env.XDG_RUNTIME_DIR)) {
    candidates.push(path.join(env.XDG_RUNTIME_DIR, 'natero'));
  }
  if (runtimeDir) {
    candidates.push(runtimeDir);
  }
  candidates.push(path.join(os.tmpdir(), `natero-${userHash}`));

  for (const dir of candidates) {
    const socketPath = path.join(dir, `ctl-${pid}.sock`);
    if (Buffer.byteLength(socketPath, 'utf8') <= MAX_UNIX_SOCKET_PATH_BYTES) {
      return { kind: 'unix', socketPath, dir };
    }
  }

  const fallbackDir = path.join('/tmp', `nt-${userHash}`);
  return { kind: 'unix', socketPath: path.join(fallbackDir, `c-${pid}.sock`), dir: fallbackDir };
}

function ensureSecureSocketDir(endpoint) {
  if (!endpoint || endpoint.kind !== 'unix' || !endpoint.dir) return;
  fs.mkdirSync(endpoint.dir, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(endpoint.dir);
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error(`Refusing insecure socket directory (not a real directory): ${endpoint.dir}`);
  }
  if (typeof process.getuid === 'function' && stat.uid !== process.getuid()) {
    throw new Error(`Refusing socket directory owned by another uid: ${endpoint.dir}`);
  }
  fs.chmodSync(endpoint.dir, 0o700);
}

function cleanupControlSocket(endpoint) {
  if (!endpoint || endpoint.kind !== 'unix' || !endpoint.socketPath) return;
  try {
    if (fs.existsSync(endpoint.socketPath)) {
      fs.unlinkSync(endpoint.socketPath);
    }
  } catch (err) {
    console.warn(`[Natero] Failed to remove control socket ${endpoint.socketPath}: ${err.message}`);
  }
}

module.exports = {
  MAX_UNIX_SOCKET_PATH_BYTES,
  resolveControlEndpoint,
  ensureSecureSocketDir,
  cleanupControlSocket,
};
