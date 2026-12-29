'use strict';

/**
 * Windows PTY bridge exposing the same JSON-line stdio contract as `pty-host.py`:
 *   - Preferred: native `node-pty` (ConPTY, Windows 10 1809+) with idempotent single-kill guard (0xc0000374).
 *   - Fallback: direct piped process spawn (shell: false, windowsHide: true) so interactive PowerShell /
 *     CLI sessions launch reliably even when native node-pty binaries are absent (e.g. cross-built .exe).
 */

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { PassThrough } = require('stream');

function emitJsonLine(stream, obj) {
  if (!stream || stream.destroyed) return;
  try {
    stream.write(`${JSON.stringify(obj)}\n`);
  } catch (err) {
    console.warn(`[Natero] win32-bridge emit warning: ${err.message}`);
  }
}

function createWin32PtyBridge({
  cmd,
  cwd,
  env,
  cols = 120,
  rows = 34,
  nodePtyModule = null,
  requirePty = false,
  spawnImpl = spawn,
} = {}) {
  const proc = new EventEmitter();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const stdin = new PassThrough();
  let exited = false;
  let killing = false;
  let disposed = false;
  let activeTerm = null;
  let activeChild = null;
  let mode = 'pipe';

  const safeCmd = Array.isArray(cmd) && cmd.length > 0 ? cmd.map(String) : ['powershell.exe', '-NoLogo', '-NoProfile'];
  const file = safeCmd[0];
  const args = safeCmd.slice(1);
  const safeCols = Math.max(20, Math.min(500, Math.round(Number(cols) || 120)));
  const safeRows = Math.max(6, Math.min(500, Math.round(Number(rows) || 34)));

  function finishExit(code, signal = null) {
    if (exited) return;
    exited = true;
    disposed = true;
    emitJsonLine(stdout, { type: 'exit', code: code === null || code === undefined ? 0 : code, signal });
    stdout.end();
    stderr.end();
    proc.emit('exit', code === null || code === undefined ? 0 : code, signal);
    proc.emit('close', code === null || code === undefined ? 0 : code, signal);
  }

  function killBridge() {
    if (exited || killing || disposed) return false;
    killing = true;
    disposed = true;
    // Programs the agent started must not live on after it. Windows only ends the whole tree when asked.
    const pid = activeTerm?.pid || activeChild?.pid;
    if (pid) {
      try {
        spawnImpl('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => {});
      } catch {
        // The plain kill below still ends the program itself.
      }
    }
    try {
      if (mode === 'conpty' && activeTerm) {
        activeTerm.kill();
      } else if (activeChild && !activeChild.killed) {
        activeChild.kill();
      }
    } catch (err) {
      console.warn(`[Natero] win32-bridge kill warning: ${err.message}`);
    }
    return true;
  }

  if (nodePtyModule && typeof nodePtyModule.spawn === 'function') {
    try {
      mode = 'conpty';
      activeTerm = nodePtyModule.spawn(file, args, {
        name: 'xterm-256color',
        cols: safeCols,
        rows: safeRows,
        cwd,
        env,
        useConpty: true,
      });
      proc.pid = activeTerm.pid;
      activeTerm.onData((data) => {
        emitJsonLine(stdout, { type: 'data', b64: Buffer.from(String(data), 'utf8').toString('base64') });
      });
      activeTerm.onExit(({ exitCode, signal }) => {
        finishExit(exitCode, signal);
      });
    } catch (err) {
      emitJsonLine(
        stdout,
        {
          type: 'data',
          b64: Buffer.from(`\x1b[33m[Natero] ConPTY unavailable (${err.message}); falling back to piped shell.\x1b[0m\r\n`, 'utf8').toString('base64'),
        }
      );
      mode = 'pipe';
      activeTerm = null;
    }
  }

  if (mode === 'pipe' && requirePty) {
    // An AI CLI draws its own screen. Without a real terminal it looks started but cannot be used.
    const msg = `\x1b[31m[Natero] ${file} needs a real terminal, and this Windows did not provide one. Windows 10 version 1809 or newer is required.\x1b[0m\r\n`;
    emitJsonLine(stdout, { type: 'data', b64: Buffer.from(msg, 'utf8').toString('base64') });
    setImmediate(() => finishExit(126, null));
  } else if (mode === 'pipe') {
    try {
      activeChild = spawnImpl(file, args, {
        cwd,
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: false,
        windowsHide: true,
      });
      proc.pid = activeChild.pid || null;
      const banner = `\x1b[36m[Natero] Windows interactive shell (${file}) active in pipe mode.\x1b[0m\r\n`;
      emitJsonLine(stdout, { type: 'data', b64: Buffer.from(banner, 'utf8').toString('base64') });

      if (activeChild.stdout) {
        activeChild.stdout.on('data', (chunk) => {
          const text = chunk.toString('utf8').replace(/\r?\n/g, '\r\n');
          emitJsonLine(stdout, { type: 'data', b64: Buffer.from(text, 'utf8').toString('base64') });
        });
      }
      if (activeChild.stderr) {
        activeChild.stderr.on('data', (chunk) => {
          const text = chunk.toString('utf8').replace(/\r?\n/g, '\r\n');
          emitJsonLine(stdout, { type: 'data', b64: Buffer.from(text, 'utf8').toString('base64') });
        });
      }
      activeChild.on('error', (err) => {
        const msg = `\x1b[31m[Natero] Failed to start ${file}: ${err.message}\x1b[0m\r\n`;
        emitJsonLine(stdout, { type: 'data', b64: Buffer.from(msg, 'utf8').toString('base64') });
        finishExit(127, null);
      });
      activeChild.on('close', (code, signal) => finishExit(code, signal));
    } catch (err) {
      const msg = `\x1b[31m[Natero] Failed to spawn ${file}: ${err.message}\x1b[0m\r\n`;
      emitJsonLine(stdout, { type: 'data', b64: Buffer.from(msg, 'utf8').toString('base64') });
      setImmediate(() => finishExit(127, null));
    }
  }

  let inputBuf = '';
  let pipeLineEcho = '';
  stdin.on('data', (chunk) => {
    inputBuf += chunk.toString('utf8');
    let idx = inputBuf.indexOf('\n');
    while (idx !== -1) {
      const line = inputBuf.slice(0, idx).trim();
      inputBuf = inputBuf.slice(idx + 1);
      idx = inputBuf.indexOf('\n');
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch (parseErr) {
        console.warn(`[Natero] win32-bridge ignored malformed JSON control line: ${parseErr.message}`);
        continue;
      }
      if (msg.type === 'init') {
        continue;
      }
      if (msg.type === 'input' && typeof msg.b64 === 'string') {
        const decoded = Buffer.from(msg.b64, 'base64').toString('utf8');
        if (mode === 'conpty' && activeTerm && !exited && !killing) {
          activeTerm.write(decoded);
        } else if (activeChild && activeChild.stdin && !activeChild.stdin.destroyed && activeChild.stdin.writable) {
          // Local echo + CR->LF normalization for non-ConPTY pipe shells
          if (decoded === '\r' || decoded === '\n') {
            emitJsonLine(stdout, { type: 'data', b64: Buffer.from('\r\n', 'utf8').toString('base64') });
            activeChild.stdin.write(`${pipeLineEcho}\n`);
            pipeLineEcho = '';
          } else if (decoded === '\x7f' || decoded === '\b') {
            if (pipeLineEcho.length > 0) {
              pipeLineEcho = pipeLineEcho.slice(0, -1);
              emitJsonLine(stdout, { type: 'data', b64: Buffer.from('\b \b', 'utf8').toString('base64') });
            }
          } else if (decoded === '\x03') {
            pipeLineEcho = '';
            emitJsonLine(stdout, { type: 'data', b64: Buffer.from('^C\r\n', 'utf8').toString('base64') });
          } else {
            const norm = decoded.replace(/\r/g, '\n');
            if (norm.includes('\n')) {
              const parts = norm.split('\n');
              for (let i = 0; i < parts.length - 1; i += 1) {
                const full = pipeLineEcho + parts[i];
                emitJsonLine(stdout, { type: 'data', b64: Buffer.from(`${parts[i]}\r\n`, 'utf8').toString('base64') });
                activeChild.stdin.write(`${full}\n`);
                pipeLineEcho = '';
              }
              const tail = parts[parts.length - 1];
              pipeLineEcho += tail;
              if (tail) emitJsonLine(stdout, { type: 'data', b64: Buffer.from(tail, 'utf8').toString('base64') });
            } else {
              pipeLineEcho += norm;
              emitJsonLine(stdout, { type: 'data', b64: Buffer.from(norm, 'utf8').toString('base64') });
            }
          }
        }
      } else if (msg.type === 'resize' && mode === 'conpty' && activeTerm && !exited && !killing) {
        activeTerm.resize(
          Math.max(20, Math.min(500, Math.round(Number(msg.cols) || safeCols))),
          Math.max(6, Math.min(500, Math.round(Number(msg.rows) || safeRows)))
        );
      } else if (msg.type === 'stop' || msg.type === 'signal') {
        killBridge();
      }
    }
  });

  proc.stdin = stdin;
  proc.stdout = stdout;
  proc.stderr = stderr;
  proc.killed = false;
  proc.exitCode = null;
  proc.mode = mode;
  proc.kill = () => {
    proc.killed = true;
    return killBridge();
  };
  return proc;
}

module.exports = {
  createWin32PtyBridge,
};
