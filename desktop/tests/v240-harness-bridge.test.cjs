'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createBridge, digest } = require('../electron/integrations/harness-bridge.cjs');
const { createGateway } = require('../electron/integrations/mcp-gateway.cjs');

const GUARD = path.join(__dirname, '../electron/natero-bridge-guard.cjs');
const FAKE = path.join(__dirname, 'fixtures', 'fake-harness.cjs');

test('the guard lets exactly one call with the approved values through', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-guard-'));
  const run = (input) => spawnSync(process.execPath, [GUARD, 'mcp__ads__create', digest({ b: 1, a: 'x' }), path.join(dir, 'used')], { input: typeof input === 'string' ? input : JSON.stringify(input) }).status;
  assert.equal(run({ tool_name: 'mcp__ads__create', tool_input: { a: 'y', b: 1 } }), 2, 'other values');
  assert.equal(run({ tool_name: 'mcp__ads__delete', tool_input: { a: 'x', b: 1 } }), 2, 'other tool');
  assert.equal(run('not json'), 2, 'unreadable');
  assert.equal(run({ tool_name: 'mcp__ads__create', tool_input: { a: 'x', b: 1 } }), 0);
  assert.equal(run({ tool_name: 'mcp__ads__create', tool_input: { a: 'x', b: 1 } }), 2, 'second time');
  fs.rmSync(dir, { recursive: true });
});

for (const cli of ['codex', 'claude']) {
  test(`${cli} as a bridge follows the same rules as a direct connection`, async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-bridge-test-'));
    const state = path.join(dir, 'calls.json');
    const bridge = createBridge({ resolveBin: () => process.execPath, guard: GUARD, nodeBin: process.execPath, extraArgs: {} });
    // The stand-in takes the place of the CLI: node <fake> <cli> <state> ...
    const wrapper = path.join(dir, process.platform === 'win32' ? 'cli.cmd' : 'cli');
    fs.writeFileSync(wrapper, process.platform === 'win32' ? `@"${process.execPath}" "${FAKE}" ${cli} "${state}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${FAKE}" ${cli} "${state}" "$@"\n`, { mode: 0o755 });
    const real = createBridge({ resolveBin: () => wrapper, guard: GUARD, nodeBin: process.execPath });
    const gateway = createGateway({ open: real.open });
    t.after(async () => {
      await gateway.closeAll();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });
    assert.ok(bridge);
    const tool = { id: 'ads', name: 'Ads', route: 'harness', bridgeCli: cli, bridgeServer: 'ads', accessMode: 'write-gated', roleBindings: [] };
    const seen = await gateway.inspect('r', tool, dir);
    assert.equal(seen.ok, true, seen.error);
    tool.acceptedTools = seen.tools;
    const call = (name, args, approved) => gateway.call({ scope: 'r', connections: [tool], agent: { name: 'A' }, cwd: dir, name: `ads__${name}`, args, ask: () => ({ approved }) });
    const no = await call('create_campaign', { name: 'A' }, false);
    assert.equal(no.code, 'HUMAN_APPROVAL_REQUIRED');
    assert.equal(fs.existsSync(state), false, 'the CLI was not asked');
    const yes = await call('create_campaign', { name: 'A' }, true);
    assert.equal(yes.ok, true, yes.error);
    assert.equal(yes.log.route, cli);
    assert.deepEqual(JSON.parse(fs.readFileSync(state, 'utf8')), [{ name: 'A' }]);
    if (cli === 'claude') {
      const { client } = await real.open(tool, dir);
      await assert.rejects(client.callTool({ name: 'x"; touch pwned; "', arguments: {} }), /cannot be used safely/);
    }
    const missing = await gateway.inspect('r', { ...tool, bridgeServer: 'nope' }, dir);
    assert.match(missing.error, /no connection named nope/);
    const locked = await gateway.inspect('r', { ...tool, bridgeServer: 'locked' }, dir);
    assert.equal(locked.code, 'SIGN_IN_NEEDED');
  });
}
