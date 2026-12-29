'use strict';

const assert = require('node:assert/strict');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  resolveDefaultShell,
  clampWindowBounds,
  buildPlatformWindowOptions,
  buildTitleBarOverlay,
  formatBackendBadge,
  buildExternalTerminalPopout,
  parseWslDistros,
  getWindowsInstallQuickstarts,
  WIN32_JOB_OBJECT_SPEC,
} = require('../electron/platform/win32-shell.cjs');

const { createPtyAdapter } = require('../electron/pty/adapter.cjs');
const { createWin32PtyBridge } = require('../electron/pty/win32-bridge.cjs');
const { parseHttpResponse, isRetryablePipeError, socketApiCall } = require('../electron/natero-ctl.cjs');
const { buildSshCommand } = require('../electron/cli/runtime.cjs');
const {
  OFFICE_THEMES,
  ROLE_IDENTITIES,
  resolveRoleIdentity,
  selectLodTier,
  createOfficeStateMachine,
  validateCustomGlb,
} = require('../electron/m5/office-state-machine.cjs');
const {
  createRunnerCatalog,
  authorizeChromeCdpSession,
  authorizeLiveSitePublish,
  normalizeTestRunSummary,
} = require('../electron/m5/qa-runners.cjs');

function makeGlbBuffer(jsonObj) {
  const jsonBytes = Buffer.from(JSON.stringify(jsonObj), 'utf8');
  const paddedLen = Math.ceil(jsonBytes.length / 4) * 4;
  const padded = Buffer.alloc(paddedLen, 0x20);
  jsonBytes.copy(padded);
  const totalLen = 20 + paddedLen;
  const buf = Buffer.alloc(totalLen);
  buf.writeUInt32LE(0x46546c67, 0); // 'glTF'
  buf.writeUInt32LE(2, 4);
  buf.writeUInt32LE(totalLen, 8);
  buf.writeUInt32LE(paddedLen, 12);
  buf.writeUInt32LE(0x4e4f534a, 16); // 'JSON'
  padded.copy(buf, 20);
  return buf;
}

test('win32-shell never returns /bin/bash on win32 and prefers pwsh -> powershell -> wsl -> cmd', () => {
  const pwsh = resolveDefaultShell({
    platform: 'win32',
    resolveBinary: (b) => (b === 'pwsh.exe' ? 'C:\\Program Files\\PowerShell\\7\\pwsh.exe' : null),
  });
  assert.equal(pwsh.id, 'pwsh');
  assert.ok(!pwsh.bin.includes('/bin/bash'));

  const ps = resolveDefaultShell({
    platform: 'win32',
    resolveBinary: (b) => (b === 'powershell.exe' ? 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe' : null),
  });
  assert.equal(ps.id, 'powershell');

  const fallback = resolveDefaultShell({ platform: 'win32', env: {}, resolveBinary: () => null });
  assert.equal(fallback.id, 'powershell');
  assert.equal(fallback.fallback, true);

  const linux = resolveDefaultShell({ platform: 'linux', env: { SHELL: '/usr/bin/zsh' } });
  assert.equal(linux.id, 'zsh');
});

test('buildPlatformWindowOptions enables Mica + transparent titleBarOverlay + icon.ico on win32 and clamps bounds', () => {
  const opts = buildPlatformWindowOptions({
    platform: 'win32',
    isDark: true,
    workArea: { x: 0, y: 0, width: 1024, height: 720 },
    savedBounds: { width: 1460, height: 920, x: 500, y: 500, isMaximized: false },
    iconPngPath: '/x/icon.png',
    iconIcoPath: 'C:\\x\\icon.ico',
  });
  assert.equal(opts.titleBarStyle, 'hidden');
  assert.equal(opts.backgroundMaterial, 'mica');
  assert.equal(opts.backgroundColor, '#070d1d');
  assert.equal(opts.icon, 'C:\\x\\icon.ico');
  assert.equal(opts.titleBarOverlay.color, '#00000000');
  assert.equal(opts.titleBarOverlay.symbolColor, '#f8fafc');
  assert.equal(opts.width, 1024);
  assert.equal(opts.height, 720);
  assert.deepEqual(buildTitleBarOverlay(false), { color: '#00000000', symbolColor: '#0f172a', height: 36 });

  const clamped = clampWindowBounds({ workArea: { x: 10, y: 20, width: 1280, height: 720 } });
  assert.equal(clamped.x >= 10, true);
  assert.equal(clamped.y >= 20, true);
});

test('formatBackendBadge, external popout, WSL parser, and quickstarts adapt cleanly', () => {
  assert.equal(formatBackendBadge({ platform: 'win32', provider: 'shell', cmdBin: 'pwsh.exe' }), 'pwsh');
  assert.equal(formatBackendBadge({ platform: 'win32', provider: 'shell', cmdBin: '' }), 'powershell');
  assert.equal(formatBackendBadge({ platform: 'linux', provider: 'shell', cmdBin: '/bin/bash' }), 'bash');
  assert.equal(formatBackendBadge({ platform: 'win32', provider: 'claude', cmdBin: 'claude.exe' }), 'claude');

  const wtPop = buildExternalTerminalPopout({
    platform: 'win32',
    cwd: 'C:\\proj',
    title: 'Lead',
    resolveBinary: (b) => (b === 'wt.exe' ? 'C:\\wt.exe' : null),
  });
  assert.equal(wtPop.kind, 'windows-terminal');
  assert.deepEqual(wtPop.args, ['new-tab', '--title', 'Lead', '-d', 'C:\\proj']);

  const linuxPop = buildExternalTerminalPopout({
    platform: 'linux',
    cwd: '/tmp/p',
    resolveBinary: (b) => (b === 'alacritty' ? '/usr/bin/alacritty' : null),
  });
  assert.equal(linuxPop.kind, 'alacritty');

  const utf16 = Buffer.from('\uFEFFUbuntu\r\nDebian\r\n', 'utf16le');
  assert.deepEqual(parseWslDistros(utf16), ['Ubuntu', 'Debian']);
  assert.ok(getWindowsInstallQuickstarts().length >= 5);
  assert.equal(WIN32_JOB_OBJECT_SPEC.limitFlag, 'JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE');
});

test('pty adapter guards node-pty against double-kill (0xc0000374) and disposes all sessions', () => {
  let kills = 0;
  let exitCb = null;
  const fakeNodePty = {
    spawn: () => ({
      pid: 4242,
      write: () => {},
      resize: () => {},
      kill: () => { kills += 1; },
      onExit: (cb) => {
        exitCb = cb;
        return { dispose: () => {} };
      },
    }),
  };
  const adapter = createPtyAdapter({ platform: 'win32', nodePtyLoader: () => fakeNodePty });
  const spawned = adapter.spawnSession('s1', { file: 'pwsh.exe' });
  assert.equal(spawned.ok, true);
  assert.equal(spawned.value.kill(), true);
  assert.equal(spawned.value.kill(), false); // idempotent single-shot
  assert.equal(spawned.value.write('hi'), false);
  assert.equal(spawned.value.resize(80, 24), false);
  assert.equal(kills, 1);

  const s2 = adapter.spawnSession('s2', { file: 'pwsh.exe' });
  assert.equal(s2.ok, true);
  exitCb({ exitCode: 0 });
  assert.equal(adapter.disposeAllSessions(), 0);
});

test('win32-bridge handles ConPTY and pipe fallback cleanly without double-kill', async () => {
  let conptyKills = 0;
  let dataCb = null;
  let exitCb = null;
  const bridge = createWin32PtyBridge({
    cmd: ['pwsh.exe'],
    cwd: process.cwd(),
    env: {},
    nodePtyModule: {
      spawn: () => ({
        pid: 101,
        write: () => {},
        resize: () => {},
        kill: () => { conptyKills += 1; },
        onData: (cb) => { dataCb = cb; },
        onExit: (cb) => { exitCb = cb; },
      }),
    },
  });
  const chunks = [];
  bridge.stdout.on('data', (c) => chunks.push(c.toString('utf8')));
  dataCb('hello conpty');
  assert.equal(bridge.kill(), true);
  assert.equal(bridge.kill(), false);
  assert.equal(conptyKills, 1);
  exitCb({ exitCode: 0, signal: null });
  await new Promise((r) => setImmediate(r));
  assert.ok(chunks.join('').includes('"type":"data"'));
});

test('natero-ctl.cjs parses Content-Length HTTP responses and communicates over socket', async () => {
  const raw = Buffer.from('HTTP/1.1 200 OK\r\nContent-Length: 11\r\n\r\n{"ok":true}');
  const parsed = parseHttpResponse(raw);
  assert.equal(parsed.statusCode, 200);
  assert.equal(parsed.complete, true);
  assert.equal(parsed.body, '{"ok":true}');
  assert.equal(isRetryablePipeError({ code: 'EBUSY', message: '' }), true);
  assert.equal(isRetryablePipeError({ code: 'EACCES', message: 'denied' }), false);

  const sockPath = process.platform === 'win32'
    ? `\\\\.\\pipe\\natero-m5-test-${process.pid}-${Date.now()}`
    : path.join(os.tmpdir(), `natero-m5-test-${process.pid}.sock`);
  const server = net.createServer((sock) => {
    sock.on('data', () => {
      const body = JSON.stringify({ agents: ['lead'] });
      sock.end(`HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
    });
  });
  await new Promise((resolve) => server.listen(sockPath, resolve));
  try {
    const res = await socketApiCall(sockPath, 'GET', '/agents', { Authorization: 'Bearer test' }, Buffer.alloc(0));
    assert.deepEqual(res, { agents: ['lead'] });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (process.platform !== 'win32') try { require('node:fs').unlinkSync(sockPath); } catch (err) {
      if (err && err.code !== 'ENOENT') console.warn(err.message);
    }
  }
});

test('buildSshCommand omits Unix ControlMaster on win32 and retains it on Linux', () => {
  const winCmd = buildSshCommand({ host: 'example.internal', user: 'dev', remoteCwd: 'C:\\repo', platform: 'win32' });
  assert.equal(winCmd.ok, true);
  assert.ok(!winCmd.value.args.includes('ControlMaster=auto'));
  assert.ok(!winCmd.value.args.join(' ').includes('/bin/bash'));

  const linCmd = buildSshCommand({ host: 'example.internal', user: 'dev', remoteCwd: '/srv/app', platform: 'linux' });
  assert.equal(linCmd.ok, true);
  assert.ok(linCmd.value.args.includes('ControlMaster=auto'));
});

test('office state machine covers themes, roles, LOD, live events, and WebGL-lost fallback', () => {
  assert.equal(OFFICE_THEMES.length, 3);
  assert.ok(Object.keys(ROLE_IDENTITIES).length >= 9);
  assert.equal(resolveRoleIdentity('Loophole Auditor').wing, 'QA/Audit');
  assert.equal(selectLodTier(10).targetFps, 60);
  assert.equal(selectLodTier(25).instanced, true);
  assert.equal(selectLodTier(55).tier, 'low');

  const sm = createOfficeStateMachine({ themeId: 'coastal-glass' });
  assert.equal(sm.setTheme('midnight-studio').ok, true);
  assert.equal(sm.setTheme('unknown').ok, false);
  assert.equal(sm.applyEvent({ type: 'pty:state', agentId: 'a1', role: 'ceo', status: 'running' }).ok, true);
  assert.equal(sm.applyEvent({ type: 'pty:data', agentId: 'a1', role: 'ceo', bytesPerSec: 8192 }).ok, true);
  assert.equal(sm.applyEvent({ type: 'agent:delegation', fromAgentId: 'a1', fromRole: 'ceo', toAgentId: 'a2', toRole: 'qa' }).ok, true);
  assert.equal(sm.applyEvent({ type: 'review:disagreement', authorAgentId: 'a2', authorRole: 'qa', reviewerAgentId: 'a3', reviewerRole: 'loophole' }).ok, true);
  assert.equal(sm.applyEvent({ type: 'audit:finding', agentId: 'a3', role: 'loophole' }).ok, true);
  assert.equal(sm.applyEvent({ type: 'session:resumed', agentId: 'a1', role: 'ceo' }).ok, true);
  assert.equal(sm.applyEvent({ type: 'webgl:lost' }).ok, true);
  let snap = sm.snapshot();
  assert.equal(snap.fallbackActive, true);
  assert.equal(snap.webglLostCount, 1);
  assert.equal(snap.packets.length, 1);
  sm.applyEvent({ type: 'webgl:restored' });
  snap = sm.snapshot();
  assert.equal(snap.fallbackActive, false);
});

test('validateCustomGlb accepts valid glTF 2.0 and rejects bad magic, traversal, and remote URIs', () => {
  const valid = makeGlbBuffer({ asset: { version: '2.0' }, meshes: [{ name: 'Desk' }] });
  assert.equal(validateCustomGlb(valid).ok, true);
  assert.equal(validateCustomGlb(Buffer.from('not-a-glb-file-at-all')).ok, false);

  const remote = makeGlbBuffer({ asset: { version: '2.0' }, images: [{ uri: 'https://evil.example/a.png' }] });
  assert.equal(validateCustomGlb(remote).error.code, 'GLB_FORBIDDEN_URI');

  const traversal = makeGlbBuffer({ asset: { version: '2.0' }, buffers: [{ uri: '../secret.bin' }] });
  assert.equal(validateCustomGlb(traversal).error.code, 'GLB_FORBIDDEN_URI');
});

test('qa-runners enforce opt-in Chrome CDP banner and staging-preview + human approval publish gate', () => {
  const catalog = createRunnerCatalog({ resolveBinary: (b) => (b === 'npx' ? '/usr/bin/npx' : null) });
  assert.equal(catalog.length, 6);
  assert.equal(authorizeChromeCdpSession({ optIn: false }).error.code, 'CDP_OPT_IN_REQUIRED');
  assert.equal(authorizeChromeCdpSession({ optIn: true, accountId: 'acct-1', bannerAcknowledged: false }).error.code, 'CDP_BANNER_REQUIRED');
  assert.equal(authorizeChromeCdpSession({ optIn: true, accountId: 'acct-1', bannerAcknowledged: true }).ok, true);

  assert.equal(authorizeLiveSitePublish({ stagingPreviewed: false, humanApproved: true }).error.code, 'STAGING_PREVIEW_REQUIRED');
  assert.equal(authorizeLiveSitePublish({ stagingPreviewed: true, humanApproved: false }).error.code, 'HUMAN_APPROVAL_REQUIRED');
  assert.equal(authorizeLiveSitePublish({ stagingPreviewed: true, humanApproved: true, previewUrl: 'https://staging.natero.web.id' }).ok, true);

  const summary = normalizeTestRunSummary({ runnerKind: 'playwright-sandbox', passed: 12, failed: 1, durationMs: 4200 });
  assert.equal(summary.status, 'failed');
  assert.equal(summary.passed, 12);
});

test('Windows terminal: an AI CLI is never started without a real terminal, and stopping ends its whole tree', async () => {
  const { createWin32PtyBridge } = require('../electron/pty/win32-bridge.cjs');
  const { EventEmitter } = require('node:events');
  const spawned = [];
  const spawnImpl = (file, args) => {
    spawned.push([file, ...args]);
    return Object.assign(new EventEmitter(), { pid: 77, kill() {} });
  };
  const bare = createWin32PtyBridge({ cmd: ['agy.cmd'], cwd: '.', env: {}, requirePty: true, spawnImpl });
  let out = '';
  bare.stdout.on('data', (d) => (out += d));
  const code = await new Promise((r) => bare.on('exit', r));
  assert.equal(code, 126);
  assert.equal(spawned.length, 0);
  assert.match(Buffer.from(JSON.parse(out.split('\n')[0]).b64, 'base64').toString(), /needs a real terminal/);

  let killed = false;
  const nodePtyModule = { spawn: () => ({ pid: 42, onData() {}, onExit() {}, kill: () => (killed = true), write() {}, resize() {} }) };
  const real = createWin32PtyBridge({ cmd: ['agy.cmd'], cwd: '.', env: {}, requirePty: true, nodePtyModule, spawnImpl });
  real.stdin.write(`${JSON.stringify({ type: 'signal', sig: 'SIGTERM' })}\n`);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(killed, true);
  assert.deepEqual(spawned.at(-1), ['taskkill', '/pid', '42', '/T', '/F']);
});
