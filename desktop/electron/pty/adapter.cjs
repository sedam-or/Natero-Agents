'use strict';

const { ok, err } = require('../core/result.cjs');

/**
 * Safe write helper for child stdin pipes — prevents uncaught ERR_STREAM_WRITE_AFTER_END crashes.
 */
function safeWriteChildStdin(proc, payload) {
  if (!proc || !proc.stdin) return false;
  if (
    proc.killed ||
    (proc.exitCode !== undefined && proc.exitCode !== null) ||
    proc.stdin.destroyed ||
    proc.stdin.writableEnded ||
    !proc.stdin.writable
  ) {
    return false;
  }
  try {
    proc.stdin.write(payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Attempt to load optional native node-pty binding cleanly without crashing if absent.
 */
function tryLoadNodePty(loader = require) {
  try {
    const mod = loader('node-pty');
    if (mod && typeof mod.spawn === 'function') {
      return ok(mod);
    }
    return err('NODE_PTY_INVALID', 'node-pty module loaded without spawn() function');
  } catch (e) {
    return err('NODE_PTY_UNAVAILABLE', e && e.message ? e.message : 'node-pty not installed');
  }
}

/**
 * Select best PTY backend for the active OS:
 *   - Windows: node-pty (ConPTY) required for full interactive PTY
 *   - POSIX:   node-pty (forkpty) if installed & preferred, else python3 pty-host.py bridge
 */
function selectPtyBackend({
  platform = process.platform,
  preferNodePty = false,
  nodePtyLoader = require,
} = {}) {
  const native = preferNodePty || platform === 'win32' ? tryLoadNodePty(nodePtyLoader) : null;
  if (native && native.ok) {
    return ok({ kind: 'node-pty', module: native.value, platform });
  }
  if (platform === 'win32') {
    return err(
      'CONPTY_BACKEND_MISSING',
      'Windows interactive PTY requires optional dependency node-pty (ConPTY). Install node-pty or run inside WSL.'
    );
  }
  return ok({ kind: 'python-pty-host', module: null, platform });
}

/**
 * Hexagonal PtyAdapter port factory wrapping either node-pty or python-pty-host transport.
 */
function createPtyAdapter({
  platform = process.platform,
  preferNodePty = false,
  nodePtyLoader = require,
  spawnPythonHost = null,
} = {}) {
  const backendRes = selectPtyBackend({ platform, preferNodePty, nodePtyLoader });
  const sessions = new Map();

  function spawnSession(sessionId, { file, args = [], cwd, env, cols = 120, rows = 34 } = {}) {
    if (!sessionId || typeof sessionId !== 'string') {
      return err('VALIDATION_ERROR', 'sessionId must be a non-empty string');
    }
    if (!file || typeof file !== 'string') {
      return err('VALIDATION_ERROR', 'file executable must be a non-empty string');
    }
    if (!backendRes.ok) return backendRes;

    const safeCols = Math.max(10, Math.min(500, Math.round(Number(cols) || 120)));
    const safeRows = Math.max(4, Math.min(500, Math.round(Number(rows) || 34)));

    const backend = backendRes.value;
    if (backend.kind === 'node-pty') {
      const term = backend.module.spawn(file, args, {
        name: 'xterm-256color',
        cols: safeCols,
        rows: safeRows,
        cwd,
        env,
        useConpty: platform === 'win32',
      });
      let exited = false;
      let killing = false;
      let disposed = false;
      const onExitDisposable =
        typeof term.onExit === 'function'
          ? term.onExit(() => {
              exited = true;
              sessions.delete(sessionId);
            })
          : null;
      const entry = {
        kind: 'node-pty',
        term,
        pid: term.pid,
        write: (data) => {
          if (exited || killing || disposed) return false;
          term.write(String(data));
          return true;
        },
        resize: (c, r) => {
          if (exited || killing || disposed) return false;
          term.resize(
            Math.max(10, Math.min(500, Math.round(Number(c) || 120))),
            Math.max(4, Math.min(500, Math.round(Number(r) || 34)))
          );
          return true;
        },
        // Idempotent single-shot kill guard: prevents Windows ConPTY double-free STATUS_HEAP_CORRUPTION (0xc0000374)
        kill: () => {
          if (exited || killing || disposed) return false;
          killing = true;
          disposed = true;
          sessions.delete(sessionId);
          try {
            if (onExitDisposable && typeof onExitDisposable.dispose === 'function') {
              onExitDisposable.dispose();
            }
          } catch (disposeErr) {
            console.warn(`[Natero] node-pty onExit dispose warning: ${disposeErr.message}`);
          }
          try {
            term.kill();
          } catch (killErr) {
            console.warn(`[Natero] node-pty kill warning: ${killErr.message}`);
            return false;
          }
          return true;
        },
        getState: () => ({ exited, killing, disposed }),
      };
      sessions.set(sessionId, entry);
      return ok(entry);
    }

    if (typeof spawnPythonHost !== 'function') {
      return err('ADAPTER_NOT_CONFIGURED', 'spawnPythonHost callback is required for python-pty-host backend');
    }
    const handle = spawnPythonHost({ file, args, cwd, env, cols: safeCols, rows: safeRows });
    const entry = {
      kind: 'python-pty-host',
      handle,
      pid: handle && handle.pid ? handle.pid : null,
      write: (data) => safeWriteChildStdin(handle, JSON.stringify({ type: 'input', data: String(data) }) + '\n'),
      resize: (c, r) =>
        safeWriteChildStdin(
          handle,
          JSON.stringify({
            type: 'resize',
            cols: Math.max(10, Math.min(500, Math.round(Number(c) || 120))),
            rows: Math.max(4, Math.min(500, Math.round(Number(r) || 34))),
          }) + '\n'
        ),
      kill: () => {
        const sent = safeWriteChildStdin(handle, JSON.stringify({ type: 'stop' }) + '\n');
        sessions.delete(sessionId);
        return sent;
      },
    };
    sessions.set(sessionId, entry);
    return ok(entry);
  }

  function getSession(sessionId) {
    return sessions.get(sessionId) || null;
  }

  function listSessionIds() {
    return Array.from(sessions.keys());
  }

  function backendKind() {
    return backendRes.ok ? backendRes.value.kind : 'unavailable';
  }

  function disposeAllSessions() {
    let stopped = 0;
    for (const id of Array.from(sessions.keys())) {
      const entry = sessions.get(id);
      if (entry && typeof entry.kill === 'function') {
        entry.kill();
        stopped += 1;
      }
    }
    sessions.clear();
    return stopped;
  }

  return {
    spawnSession,
    getSession,
    listSessionIds,
    disposeAllSessions,
    backendKind,
  };
}

module.exports = {
  safeWriteChildStdin,
  tryLoadNodePty,
  selectPtyBackend,
  createPtyAdapter,
};
