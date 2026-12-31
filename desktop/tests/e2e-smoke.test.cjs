'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { damageDatabase } = require('./fixtures/app-data.cjs');

function httpOverSocket(socketPath, method, apiPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        socketPath,
        path: apiPath,
        method,
        headers: {
          Host: 'localhost',
          ...(bodyStr
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(bodyStr),
              }
            : {}),
          ...headers,
        },
      },
      (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: out }));
      }
    );
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

test('E2E headless Electron 42: fresh init, UDS 0600, idempotency replay, auth/Host fail-closed & clean exit', async () => {
  const desktopDir = path.resolve(__dirname, '..');
  // The binary itself, not the npm wrapper: killing the wrapper would leave the app running.
  const electronBin = path.join(desktopDir, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
  if (!fs.existsSync(electronBin)) {
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-e2e-'));
  let child = null;
  const boot = () => {
    child = spawn(electronBin, [desktopDir, '--no-sandbox'], {
      env: { ...process.env, NATERO_DATA_DIR: tmpDir, NATERO_HEADLESS_CTL_TEST: '1', ELECTRON_DISABLE_SANDBOX: '1' },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('Electron headless boot timed out')), 12000);
      child.stdout.on('data', (d) => {
        buf += d.toString();
        const line = buf.split('\n').slice(0, -1).find((l) => l.trim().startsWith('{'));
        if (!line) return;
        clearTimeout(timer);
        resolve(JSON.parse(line));
      });
      child.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  };
  const quit = async () => {
    child.kill('SIGTERM');
    await new Promise((r) => child.once('exit', r));
  };

  try {
    const info = await boot();

    assert.ok(info.ctlSocket, 'Expected Unix Domain Socket path');
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(info.ctlSocket).mode & 0o777, 0o600, 'Socket must be mode 0600');
    }

    // Fail-closed checks
    assert.equal((await httpOverSocket(info.ctlSocket, 'GET', '/api/rooms/missing')).status, 401);
    assert.equal(
      (
        await httpOverSocket(info.ctlSocket, 'GET', '/api/rooms/missing', {
          Host: 'evil.example',
          Authorization: `Bearer ${info.ctlToken}`,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await httpOverSocket(info.ctlSocket, 'GET', '/api/rooms/missing', {
          Authorization: `Bearer ${info.ctlToken}`,
        })
      ).status,
      404
    );

    // Seed workspace room and verify idempotent write (exactly once)
    fs.writeFileSync(
      path.join(tmpDir, 'state.json'),
      JSON.stringify({
        version: 1,
        active_room_id: 'e2e-room',
        rooms: [
          {
            id: 'e2e-room',
            name: 'E2E',
            workspace_path: tmpDir,
            agents: [],
            shared_memory: [],
            tasks: [],
            mail: [],
          },
        ],
      }),
      { mode: 0o600 }
    );

    const idemKey = 'e2e-idem-key-0001';
    const r1 = await httpOverSocket(
      info.ctlSocket,
      'POST',
      '/api/rooms/e2e-room/mail',
      { Authorization: `Bearer ${info.ctlToken}`, 'Idempotency-Key': idemKey },
      { to: 'inbox', subject: 'E2E', body: 'Once' }
    );
    assert.equal(r1.status, 201);
    const r2 = await httpOverSocket(
      info.ctlSocket,
      'POST',
      '/api/rooms/e2e-room/mail',
      { Authorization: `Bearer ${info.ctlToken}`, 'Idempotency-Key': idemKey },
      { to: 'inbox', subject: 'E2E', body: 'Once' }
    );
    assert.equal(r2.status, 201);
    assert.equal(r2.headers['x-idempotent-replay'], 'true');

    const mailRes = await httpOverSocket(info.ctlSocket, 'GET', '/api/rooms/e2e-room/mail', {
      Authorization: `Bearer ${info.ctlToken}`,
    });
    const list = JSON.parse(mailRes.body);
    assert.equal(Array.isArray(list) ? list.length : (list.mail || []).length, 1);

    // Graceful shutdown removes UDS socket
    await quit();
    assert.equal(fs.existsSync(info.ctlSocket), false, 'Socket must be cleaned up on exit');

    // Damaged data -> server locks read-only and returns 503 (never wipes data)
    damageDatabase(path.join(tmpDir, 'state.json'), 'not a database');
    const again = await boot();
    const corruptRes = await httpOverSocket(again.ctlSocket, 'GET', '/api/rooms/e2e-room/mail', {
      Authorization: `Bearer ${again.ctlToken}`,
    });
    assert.equal(corruptRes.status, 503);
    assert.equal(fs.readFileSync(path.join(tmpDir, 'state.db'), 'utf8'), 'not a database');
    await quit();
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
