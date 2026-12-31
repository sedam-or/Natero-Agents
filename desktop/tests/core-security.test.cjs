'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { ok, err, isOk, isErr, unwrapOr, mapResult, toIpcEnvelope } = require('../electron/core/result.cjs');
const {
  isPlainObject,
  requireNonEmptyString,
  validateRoomId,
  validateStateShape,
  parseIdempotencyKey,
  validateIdeId,
  validateControlBody,
} = require('../electron/core/validation.cjs');
const {
  stripAppImageMountPaths,
  isBlockedAgentEnvKey,
  sanitizeAgentEnvVars,
  timingSafeStringEqual,
  isAllowedHostHeader,
  isStrictHttpUrl,
  normalizeBrowserUrl,
  isSafeExternalUrl,
  isAllowedAppOrigin,
  resolveValidWorkspacePath,
} = require('../electron/security/guards.cjs');
const { createIdempotencyStore } = require('../electron/security/idempotency.cjs');
const { createStateStore, atomicWriteFileSync, parseAndValidateState } = require('../electron/state/store.cjs');
const {
  MAX_UNIX_SOCKET_PATH_BYTES,
  resolveControlEndpoint,
  ensureSecureSocketDir,
  cleanupControlSocket,
} = require('../electron/transport/endpoint.cjs');

test('result helpers preserve typed ok/err discriminated unions', () => {
  const good = ok(42);
  const bad = err('E_BAD', 'boom', { field: 'x' });
  assert.equal(isOk(good), true);
  assert.equal(isErr(good), false);
  assert.equal(isOk(bad), false);
  assert.equal(isErr(bad), true);
  assert.equal(unwrapOr(good, 0), 42);
  assert.equal(unwrapOr(bad, 7), 7);
  assert.deepEqual(mapResult(good, (v) => v * 2), { ok: true, value: 84 });
  assert.deepEqual(mapResult(bad, (v) => v * 2), bad);
  assert.deepEqual(toIpcEnvelope(good, 'count'), { ok: true, count: 42 });
  assert.deepEqual(toIpcEnvelope(bad), { ok: false, code: 'E_BAD', error: 'boom' });
  assert.equal(isErr(null), true);
});

test('validation rejects malformed IDs, null bytes, bad JSON, and bad idempotency keys', () => {
  assert.equal(isPlainObject({ a: 1 }), true);
  assert.equal(isPlainObject([]), false);
  assert.equal(isPlainObject(null), false);

  assert.equal(requireNonEmptyString('  hi ', 'msg').value, 'hi');
  assert.equal(requireNonEmptyString('', 'msg').ok, false);
  assert.equal(requireNonEmptyString(123, 'msg').ok, false);
  assert.equal(requireNonEmptyString('a\0b', 'msg').ok, false);
  assert.equal(requireNonEmptyString('x'.repeat(10), 'msg', 5).ok, false);

  assert.equal(validateRoomId('room_1-abc.2').ok, true);
  assert.equal(validateRoomId('../etc').ok, false);
  assert.equal(validateRoomId('room with space').ok, false);

  assert.equal(validateStateShape({ rooms: [{ id: 'r1' }] }).ok, true);
  assert.equal(validateStateShape({ rooms: [{}] }).ok, false);
  assert.equal(validateStateShape([]).ok, false);

  assert.equal(parseIdempotencyKey(undefined).value, null);
  assert.equal(parseIdempotencyKey('').value, null);
  assert.equal(parseIdempotencyKey('   ').value, null);
  assert.equal(parseIdempotencyKey(['abc-12345678']).value, 'abc-12345678');
  assert.equal(parseIdempotencyKey(123).ok, false);
  assert.equal(parseIdempotencyKey('short').ok, false);
  assert.equal(parseIdempotencyKey('bad key with spaces').ok, false);

  assert.equal(validateIdeId('VSCodium').ok, false);
  assert.equal(validateIdeId('Codium').value, 'codium');
  assert.equal(validateIdeId('rm -rf').ok, false);

  assert.deepEqual(validateControlBody('').value, {});
  assert.deepEqual(validateControlBody('{"x":1}').value, { x: 1 });
  assert.equal(validateControlBody(123).ok, false);
  assert.equal(validateControlBody('[1,2]').ok, false);
  assert.equal(validateControlBody('{broken').ok, false);
});

test('security guards block dangerous env overrides, hosts, URLs, and missing workspaces', () => {
  assert.equal(stripAppImageMountPaths('/tmp/.mount_Foo/bin:/usr/bin:/tmp/.mount_Foo/keep', '/tmp/.mount_Foo/keep'), '/usr/bin:/tmp/.mount_Foo/keep');
  assert.equal(stripAppImageMountPaths(''), '');

  assert.equal(isBlockedAgentEnvKey('LD_PRELOAD'), true);
  assert.equal(isBlockedAgentEnvKey('DYLD_INSERT_LIBRARIES'), true);
  assert.equal(isBlockedAgentEnvKey('NODE_OPTIONS'), true);
  assert.equal(isBlockedAgentEnvKey('PYTHONHOME'), true);
  assert.equal(isBlockedAgentEnvKey('ELECTRON_RUN_AS_NODE'), true);
  assert.equal(isBlockedAgentEnvKey('NATERO_AGENT_TOKEN'), true);
  assert.equal(isBlockedAgentEnvKey('PATH'), true);
  assert.equal(isBlockedAgentEnvKey('HOME'), true);
  assert.equal(isBlockedAgentEnvKey('123BAD'), true);
  assert.equal(isBlockedAgentEnvKey(''), true);
  assert.equal(isBlockedAgentEnvKey('APP_FEATURE_FLAG'), false);

  const sanitized = sanitizeAgentEnvVars({
    LD_PRELOAD: '/tmp/evil.so',
    NATERO_CTL_SOCKET: '/evil',
    NULL_VAL: null,
    WITH_NUL: 'a\0b',
    SAFE_KEY: 'ok',
    SAFE_NUM: 7,
  });
  assert.deepEqual(sanitized, { SAFE_KEY: 'ok', SAFE_NUM: '7' });
  assert.deepEqual(sanitizeAgentEnvVars(['not-obj']), {});

  assert.equal(timingSafeStringEqual('secret123', 'secret123'), true);
  assert.equal(timingSafeStringEqual('secret123', 'secret124'), false);
  assert.equal(timingSafeStringEqual('short', 'muchlonger'), false);
  assert.equal(timingSafeStringEqual(null, 'x'), false);

  assert.equal(isAllowedHostHeader('localhost', { isSocket: true }), true);
  assert.equal(isAllowedHostHeader('evil.com', { isSocket: true }), false);
  assert.equal(isAllowedHostHeader('127.0.0.1:4321', { port: 4321 }), true);
  assert.equal(isAllowedHostHeader('localhost:9999', { port: 4321 }), false);
  assert.equal(isAllowedHostHeader('localhost:4321', { port: 0 }), false);
  assert.equal(isAllowedHostHeader('', { isSocket: true }), false);

  assert.equal(isStrictHttpUrl('https://natero.web.id'), true);
  assert.equal(isStrictHttpUrl('http://127.0.0.1:3000'), true);
  assert.equal(isStrictHttpUrl('javascript:alert(1)'), false);
  assert.equal(isStrictHttpUrl('file:///etc/passwd'), false);
  assert.equal(isStrictHttpUrl(''), false);

  assert.deepEqual(normalizeBrowserUrl('localhost:5173'), { ok: true, url: 'http://localhost:5173/' });
  assert.deepEqual(normalizeBrowserUrl('natero.web.id'), { ok: true, url: 'https://natero.web.id/' });
  assert.equal(normalizeBrowserUrl('javascript:alert(1)').ok, false);
  assert.equal(normalizeBrowserUrl('data:text/html,<script>').ok, false);
  assert.equal(normalizeBrowserUrl('http://ok\nheader').ok, false);
  assert.equal(normalizeBrowserUrl('').ok, false);
  assert.equal(normalizeBrowserUrl(42).ok, false);

  assert.equal(isSafeExternalUrl('https://natero.web.id'), true);
  assert.equal(isSafeExternalUrl('http://natero.web.id'), false);
  assert.equal(isSafeExternalUrl('not-a-url'), false);

  const distDir = path.join(os.tmpdir(), 'natero-dist-test');
  const distIndex = path.join(distDir, 'index.html');
  assert.equal(isAllowedAppOrigin(`file://${distIndex}`, distDir, distIndex, ''), true);
  assert.equal(isAllowedAppOrigin('file:///etc/passwd', distDir, distIndex, ''), false);
  assert.equal(isAllowedAppOrigin('http://localhost:5173/app', distDir, distIndex, 'http://localhost:5173'), true);
  assert.equal(isAllowedAppOrigin('https://evil.example', distDir, distIndex, 'http://localhost:5173'), false);
  assert.equal(isAllowedAppOrigin('', distDir, distIndex, ''), false);

  // Fail-closed workspace validation (never falls back to $HOME)
  assert.equal(resolveValidWorkspacePath(null), null);
  assert.equal(resolveValidWorkspacePath({ workspace_path: '' }), null);
  assert.equal(resolveValidWorkspacePath({ workspace_path: '/definitely-does-not-exist-xyz-123' }), null);
  assert.equal(resolveValidWorkspacePath({ workspace_path: os.tmpdir() }), path.resolve(os.tmpdir()));
});

test('idempotency store prevents double execution, replays cached results, aborts & prunes', () => {
  let fakeNow = 1000;
  const store = createIdempotencyStore({ ttlMs: 500, maxEntries: 2, nowFn: () => fakeNow });
  assert.deepEqual(store.begin('k1'), { state: 'new' });
  assert.deepEqual(store.begin('k1'), { state: 'in_flight' });
  store.complete('k1', 201, { ok: true, id: 1 });
  assert.deepEqual(store.begin('k1'), { state: 'replayed', statusCode: 201, payload: { ok: true, id: 1 } });

  store.begin('k2');
  store.abort('k2');
  assert.deepEqual(store.begin('k2'), { state: 'new' });
  store.complete('k2', 200, { ok: true, id: 2 });

  store.begin('k3');
  store.complete('k3', 200, { ok: true, id: 3 });
  assert.equal(store.size(), 2); // bounded eviction dropped oldest done key

  fakeNow += 1000;
  assert.deepEqual(store.begin('k3'), { state: 'new' }); // expired TTL
});

test('StateStore enforces atomic writes, backups, FIFO mutex, and corruption lockout', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-state-test-'));
  try {
    const statePath = path.join(tmpDir, 'state.json');
    const store = createStateStore({
      dataDir: tmpDir,
      statePath,
      legacyCandidates: [],
      backupCount: 2,
      backupEveryMs: 0,
      allowLegacyMigration: () => false,
    });

    const initial = store.loadState();
    assert.deepEqual(initial.rooms, []);
    assert.equal(fs.existsSync(store.databasePath), true);

    store.saveState({ version: 1, active_room_id: 'r1', rooms: [{ id: 'r1', name: 'One' }] });
    store.saveState({ version: 1, active_room_id: 'r2', rooms: [{ id: 'r2', name: 'Two' }] });
    store.saveState({ version: 1, active_room_id: 'r3', rooms: [{ id: 'r3', name: 'Three' }] });
    assert.equal(fs.existsSync(`${store.databasePath}.bak.1`), true);
    assert.equal(fs.existsSync(`${store.databasePath}.bak.2`), true);
    assert.equal(store.loadState().active_room_id, 'r3');

    const order = [];
    await Promise.all([
      store.runExclusive(async () => {
        await new Promise((r) => setTimeout(r, 15));
        order.push(1);
      }),
      store.runExclusive(async () => {
        order.push(2);
      }),
    ]);
    assert.deepEqual(order, [1, 2]);

    // A damaged database -> must lock and preserve a .corrupt.* copy
    store.close();
    for (const suffix of ['-wal', '-shm']) fs.rmSync(`${store.databasePath}${suffix}`, { force: true });
    atomicWriteFileSync(store.databasePath, 'not a database', 0o600);
    assert.throws(() => store.loadState(), /corrupted/i);
    assert.equal(store.getStatus().corruptedLocked, true);
    assert.equal(fs.existsSync(store.getStatus().lastCorruptBackupPath), true);
    assert.throws(() => store.saveState({ version: 1, active_room_id: null, rooms: [] }), /blocked/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('transport endpoint resolves safe UDS paths & Windows named pipes', () => {
  const winEp = resolveControlEndpoint({ platform: 'win32', pid: 1234, uid: 1000 });
  assert.equal(winEp.kind, 'pipe');
  assert.match(winEp.socketPath, /^\\\\\.\\pipe\\natero-[a-f0-9]{12}-1234$/);

  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'nt-sock-'));
  try {
    const posixEp = resolveControlEndpoint({
      platform: 'linux',
      runtimeDir: tmpBase,
      pid: 4242,
      env: {},
      uid: typeof process.getuid === 'function' ? process.getuid() : 0,
    });
    assert.equal(posixEp.kind, 'unix');
    assert.equal(Buffer.byteLength(posixEp.socketPath, 'utf8') <= MAX_UNIX_SOCKET_PATH_BYTES, true);
    ensureSecureSocketDir(posixEp);
    fs.writeFileSync(posixEp.socketPath, '', { flag: 'wx', mode: 0o600 });
    cleanupControlSocket(posixEp);
    assert.equal(fs.existsSync(posixEp.socketPath), false);

    // Symlink dir must be rejected
    const symTarget = path.join(tmpBase, 'target');
    fs.mkdirSync(symTarget, { mode: 0o700 });
    const symDir = path.join(tmpBase, 'sym');
    fs.symlinkSync(symTarget, symDir);
    assert.throws(
      () => ensureSecureSocketDir({ kind: 'unix', dir: symDir, socketPath: path.join(symDir, 'a.sock') }),
      /insecure socket directory/i
    );
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});
