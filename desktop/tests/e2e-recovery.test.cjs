'use strict';

// Drives the real app window over the DevTools protocol, with its own data folder.
// Needs a display. Run with: npm run test:e2e
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { readState, damageDatabase } = require('./fixtures/app-data.cjs');

const desktopDir = path.resolve(__dirname, '..');
const electronBin = path.join(desktopDir, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const appBin = process.env.NATERO_E2E_BIN || electronBin;
const isWindows = process.platform === 'win32';
const canRun = fs.existsSync(appBin) && (isWindows || Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(what, fn, timeoutMs = 20000) {
  const stop = Date.now() + timeoutMs;
  let last;
  while (Date.now() < stop) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (err) {
      last = err;
    }
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${what}${last ? `: ${last.message}` : ''}`);
}

async function launch(dir, extraEnv = {}) {
  const profile = path.join(dir, 'profile');
  fs.rmSync(path.join(profile, 'DevToolsActivePort'), { force: true });
  const args = [...(appBin === electronBin ? [desktopDir] : []), '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-sandbox'];
  const env = { ...process.env, NATERO_DATA_DIR: path.join(dir, 'data'), ...extraEnv };
  // Set when this file itself runs inside the packaged app, on a machine without Node.
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(appBin, args, { env, stdio: ['ignore', 'pipe', 'pipe'], detached: !isWindows });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const port = await until('DevTools', () => fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
  const page = await until('window', async () =>
    (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((p) => p.type === 'page' && p.url.startsWith('file:'))
  );
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const waiting = new Map();
  const pageErrors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') pageErrors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    const done = waiting.get(msg.id);
    if (typeof done === 'function') done(msg);
    waiting.delete(msg.id);
  };
  const call = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      waiting.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  await call('Runtime.enable');
  const run = async (expression) => {
    const { result } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  // Values travel as arguments, never as part of the code.
  const runWith = async (fn, ...args) => {
    const { result: page } = await call('Runtime.evaluate', { expression: 'globalThis' });
    const { result } = await call('Runtime.callFunctionOn', {
      functionDeclaration: fn, objectId: page.result.objectId, arguments: args.map((value) => ({ value })), awaitPromise: true, returnByValue: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  return {
    run,
    runWith,
    pageErrors,
    log: () => log,
    text: () => run('document.body.innerText'),
    click: (label) =>
      until(`button "${label}"`, () =>
        runWith(`(text) => { const b = [...document.querySelectorAll('button')].find((x) => !x.disabled && x.innerText.trim().startsWith(text)); if (b) b.click(); return Boolean(b); }`, label)
      ),
    shot: async (name) => {
      if (!process.env.NATERO_E2E_SHOTS) return;
      const { result } = await call('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(process.env.NATERO_E2E_SHOTS, `${name}.png`), Buffer.from(result.data, 'base64'));
    },
    // SIGKILL to the whole group: the closest thing to a power cut.
    kill: async () => {
      ws.close();
      const gone = child.exitCode !== null || child.signalCode !== null ? null : new Promise((r) => child.once('exit', r));
      try {
        if (isWindows) execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        else process.kill(-child.pid, 'SIGKILL');
      } catch (err) {
        if (gone && err.code !== 'ESRCH') throw err;
      }
      await gone;
    },
  };
}

function api(socketPath, token, route, body, method = body === undefined ? 'GET' : 'POST') {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? '' : JSON.stringify(body);
    const req = http.request(
      { socketPath, method, path: `/api/rooms/r1${route}`, headers: { Host: 'localhost', Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
      (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(out) }));
      }
    );
    req.on('error', reject);
    req.end(data);
  });
}

test('real window: approval, sudden death, resume, role import, all tabs, damaged data', { skip: !canRun, timeout: 180000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-live-'));
  const ws = path.join(dir, 'project');
  const dataFile = path.join(dir, 'data', 'state.json');
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(ws, '.agents', 'skills', 'boss'), { recursive: true });
  const roleFile = path.join(ws, '.agents', 'skills', 'boss', 'SKILL.md');
  fs.writeFileSync(roleFile, '---\nname: boss\ntier: Executive\ndivision: Exec\nprimary_harness: codex\nwrite_scope:\n  - /docs/**\n---\nLead.\n');
  const hasGit = spawnSync('git', ['--version']).status === 0;
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: ws, stdio: 'ignore' });
  if (hasGit) {
    git('init');
    git('add', '.');
    git('commit', '-m', 'feat: start');
  }
  const agent = {
    id: 'a1', name: 'Dev', role: 'dev', group: null, provider: 'shell', cli_command: null, model: null, reasoning_effort: null,
    custom_system_prompt: '', minimal_system_prompt: false, memory_mode: 'off', always_memorize: false, memory_notes: [],
    capacities: { unlimited: true, capabilities: [], skills: [], toolkits: [], connections: [] },
    cli_options: [], env_vars: {}, coordinator: false, is_throwaway: false, auto_resume: true,
  };
  const task = { id: 't1', ticket_id: 'DEM-S1-01', title: 'Demo ticket', description: '', status: 'in-progress', assigned_agent_id: 'a1' };
  // No revision: this is what a file written by an older version looks like.
  fs.writeFileSync(
    dataFile,
    JSON.stringify({ version: 1, active_room_id: 'r1', rooms: [{ id: 'r1', name: 'Demo', workspace_path: ws, agents: [agent], tasks: [task], mail: [], shared_memory: [], milestones: [{ id: 'm1', code: 'M1', title: 'One', status: 'proposed', proposed_tasks: [{ key: 'a', title: 'A' }] }] }] })
  );
  const disk = () => readState(dataFile).rooms[0];

  let app = await launch(dir);
  t.after(async () => {
    await app.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  const credentials = async (name) => {
    const out = path.join(dir, name);
    const cmd = isWindows
      ? `cmd /c "(echo %NATERO_AGENT_TOKEN%& echo %NATERO_CTL_SOCKET%)>${out}.tmp& move /y ${out}.tmp ${out}"\r`
      : `printf '%s\\n%s\\n' "$NATERO_AGENT_TOKEN" "$NATERO_CTL_SOCKET" > ${out}.tmp && mv ${out}.tmp ${out}\n`;
    return until('agent shell', async () => {
      if (!fs.existsSync(out)) {
        await app.runWith(`(data) => window.nateroAPI.ptyWrite({ agentId: 'a1', data })`, cmd);
        await sleep(400);
      }
      return fs.readFileSync(out, 'utf8').trim().split(/\s*\n/);
    }).catch(async (err) => {
      const { status, data } = await app.run(`window.nateroAPI.ptyBuffer('a1')`);
      throw new Error(`${err.message}\nTerminal (${status}):\n${data.slice(-1500)}`);
    });
  };

  await until('project list', async () => (await app.text()).includes('Demo'));
  const started = await app.run(`(async () => { const s = await window.nateroAPI.loadState(); const room = s.rooms[0]; return window.nateroAPI.ptyStart({ room, agent: room.agents[0], ticketId: 'DEM-S1-01', initialPrompt: 'Build it' }); })()`);
  assert.equal(started.ok, true, started.error);
  let [token, socket] = await credentials('one');

  // An agent cannot approve itself.
  const wish = { toolId: 'argocd', action: 'argocd:sync', humanApproved: true, human_approved: true, reason: 'Release' };
  const denied = await api(socket, token, '/tools/authorize', wish);
  assert.equal(denied.status, 403);
  assert.ok(denied.body.approvalId);
  assert.equal((await api(socket, token, '/milestones/approve', { milestoneId: 'm1', humanApproved: true })).status, 403);
  assert.equal(disk().tasks.length, 1);

  // Open the project and answer in the window.
  await app.run(`(() => { const el = [...document.querySelectorAll('button, [role=button], [class*=card]')].find((x) => x.innerText.includes('Demo')); el.click(); return true; })()`);
  await until('question', async () => (await app.text()).includes('wants to run'));
  await app.shot('1-approval');
  await app.click('Allow once');
  await until('answer saved', () => disk().approvals?.[0].status === 'approved');
  assert.equal((await api(socket, token, '/tools/authorize', wish)).status, 200);
  assert.equal((await api(socket, token, '/tools/authorize', wish)).status, 403, 'one yes, one use');

  const mail = { to: 'inbox', subject: 'Progress', body: 'Half done' };
  assert.equal((await api(socket, token, '/mail', mail)).status, 201);
  const mailCount = disk().mail.length;

  await app.kill();
  app = await launch(dir);
  await until('project list', async () => (await app.text()).includes('Demo'));
  await app.run(`(() => { const el = [...document.querySelectorAll('button, [role=button], [class*=card]')].find((x) => x.innerText.includes('Demo')); el.click(); return true; })()`);
  await until('interrupted ticket', async () => (await app.text()).includes('DEM-S1-01 was interrupted'));
  await app.shot('2-interrupted');
  await app.click('Continue');
  [token, socket] = await credentials('two');
  const again = await api(socket, token, '/mail', mail);
  assert.equal(again.body.replayed, true);
  assert.equal(disk().mail.length, mailCount, 'the mail was not sent twice');

  // Every place and each of its pages opens without an error.
  const go = (place) => app.runWith(`(name) => { const b = [...document.querySelectorAll('.place-link')].find((x) => x.innerText.trim().startsWith(name)); if (b) b.click(); return Boolean(b); }`, place);
  const tab = (name) => app.runWith(`(name) => { const b = [...document.querySelectorAll('[role=tab]')].find((x) => x.innerText.trim().startsWith(name)); if (b) b.click(); return Boolean(b); }`, name);
  for (const [place, pages] of [['CEO room', ['Summary', 'Chat']], ['Work', []], ['Agents', ['Terminals', 'Setup']], ['Results', ['Inbox', 'Preview']], ['Settings', ['General', 'Connections', 'Knowledge']]]) {
    assert.equal(await go(place), true, place);
    for (const page of pages.length ? pages : ['']) {
      if (page) await until(`page ${page}`, () => tab(page));
      await sleep(700);
      assert.ok((await app.text()).length > 50, `${place} ${page} is blank: ${app.pageErrors.join('\n')}`);
      await app.shot(`3-${place}-${page}`);
    }
  }
  assert.deepEqual(app.pageErrors, []);

  // Role import: shown first, applied only after the choice and the last button.
  await go('Agents');
  await until('setup page', () => tab('Setup'));
  await app.click('Import roles from this folder');
  await until('role list', async () => (await app.text()).includes('1 role found'));
  assert.equal(disk().agents.length, 1);
  await app.run(`document.querySelectorAll('input[name=others]')[1].click()`);
  await app.shot('4-roles');
  await app.click('Approve this team');
  await until('team saved', () => disk().agents.length === 2);

  assert.equal(fs.readFileSync(roleFile, 'utf8').endsWith('Lead.\n'), true, 'the role file is untouched');
  await until('new agent on screen', () =>
    app.run(`(() => { const c = [...document.querySelectorAll('.agent-card')].find((x) => x.innerText.includes('boss')); if (c) c.click(); return Boolean(c); })()`)
  );
  await sleep(700);
  await app.shot('4-imported-agent');
  assert.match(await app.text(), /boss/);
  assert.deepEqual(app.pageErrors, []);

  // Damaged data: nothing is replaced until a backup is picked.
  await app.kill();
  const damaged = damageDatabase(dataFile, 'not a database');
  app = await launch(dir);
  await until('recovery screen', async () => (await app.text()).includes('could not be read') && (await app.text()).includes('Use this backup'));
  await app.shot('5-recovery');
  assert.equal(fs.readFileSync(damaged, 'utf8'), 'not a database');
  await app.click('Use this backup');
  await until('project back', async () => (await app.text()).includes('Demo'));
  assert.equal(disk().name, 'Demo');
  assert.deepEqual(app.pageErrors, []);
});

test('real window: messages arrive or say why not, proposals stay put and stay in their project', { skip: !canRun || isWindows, timeout: 180000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-live-'));
  const dataFile = path.join(dir, 'data', 'state.json');
  const bin = path.join(dir, 'home', '.local', 'bin');
  const heard = path.join(dir, 'heard.log');
  for (const d of [path.join(dir, 'data'), bin, path.join(dir, 'p1'), path.join(dir, 'p2')]) fs.mkdirSync(d, { recursive: true });
  // Stands in for a real CLI: records what it was started with and what is typed into it.
  fs.writeFileSync(
    path.join(bin, 'claude'),
    `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 1.0.0; exit 0; fi\nprintf 'START %s\\n' "$*" >> '${heard}'\nprintf 'tools=%s\\n' "$NATERO_ALLOWED_TOOLS" >> '${heard}'\nprintf 'cred=%s %s\\n' "$NATERO_AGENT_TOKEN" "$NATERO_CTL_SOCKET" >> '${heard}'\necho '> ready'\nwhile IFS= read -r line; do printf 'TYPED %s\\n' "$line" >> '${heard}'; done\n`,
    { mode: 0o755 }
  );
  const base = {
    role: 'dev', group: null, model: null, reasoning_effort: null, custom_system_prompt: '', minimal_system_prompt: false, memory_mode: 'off',
    always_memorize: false, memory_notes: [], cli_options: [], env_vars: {}, coordinator: false, is_throwaway: false, auto_resume: true,
  };
  const agents = [
    { ...base, id: 'a1', name: 'Dev', provider: 'claude', cli_command: null },
    { ...base, id: 'a2', name: 'Broken', provider: 'claude', cli_command: '/nonexistent/cli' },
  ];
  const project = (id, name, list) => ({ id, name, workspace_path: path.join(dir, id === 'r1' ? 'p1' : 'p2'), agents: list, tasks: [], mail: [], shared_memory: [], milestones: [] });
  fs.writeFileSync(dataFile, JSON.stringify({ version: 1, active_room_id: 'r1', rooms: [project('r1', 'First', agents), project('r2', 'Second', [])] }));
  const rooms = () => readState(dataFile).rooms;
  const log = () => (fs.existsSync(heard) ? fs.readFileSync(heard, 'utf8') : '');

  const app = await launch(dir, { HOME: path.join(dir, 'home') });
  t.after(async () => {
    await app.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const send = (agentId, text) => app.runWith(`(m) => window.nateroAPI.sendAgentMessage(m)`, { roomId: 'r1', agentId, text });
  await until('project list', async () => (await app.text()).includes('First'));

  // Not running, running, and stopped: the message arrives each time.
  assert.equal((await send('a1', 'message one')).ok, true);
  await until('first message', () => log().includes('message one'));
  assert.equal((await send('a1', 'message two')).ok, true);
  await until('second message', () => /TYPED .*message two/.test(log()));
  await app.run(`window.nateroAPI.ptyStop('a1')`);
  await until('stopped', async () => (await app.run(`window.nateroAPI.ptyBuffer('a1')`)).status !== 'running');
  assert.equal((await send('a1', 'message three')).ok, true);
  await until('message after a stop', () => log().includes('message three'));
  const broken = await send('a2', 'message four');
  assert.equal(broken.ok, false);
  assert.ok(broken.error);

  // A revision of a finished file is work, so it starts an agent that is not running.
  const revise = (targetAgent) =>
    app.runWith(`(m) => window.nateroAPI.preview.sendRevision(m)`, { roomId: 'r1', targetAgent, note: 'make the price larger', deliverable: { relPath: 'poster.png', kind: 'photo', name: 'poster.png' } });
  await app.run(`window.nateroAPI.ptyStop('a1')`);
  await until('stopped again', async () => (await app.run(`window.nateroAPI.ptyBuffer('a1')`)).status !== 'running');
  assert.equal((await revise('Dev')).delivered, true);
  await until('revision received', () => log().includes('make the price larger'));
  assert.equal((await revise('Broken')).ok, false);

  // The setup agent can submit, and the same proposal is one proposal.
  const start = (roomId, initialPrompt) =>
    app.runWith(`async (id, initialPrompt) => { const s = await window.nateroAPI.loadState(); return window.nateroAPI.architect.startSession({ room: s.rooms.find((r) => r.id === id), provider: 'claude', initialPrompt }); }`, roomId, initialPrompt);
  fs.writeFileSync(heard, '');
  const opened = await start('r1', 'design a team');
  assert.equal(opened.ok, true, opened.error);
  await until('setup prompt', () => log().includes('design a team'));
  assert.match(log(), /tools=.*blueprint_propose/);
  const [, token, socket] = log().match(/cred=(\S+) (\S+)/);
  const plan = (name) => ({ blueprint: { schemaVersion: 1, summary: `Team with ${name}`, agents: [{ action: 'create', name, provider: 'claude', role: 'qa' }] } });
  assert.equal((await api(socket, token, '/blueprint/propose', plan('Tester'))).status, 200);
  const scan = (roomId) =>
    app.runWith(`async (id) => { const s = await window.nateroAPI.loadState(); return window.nateroAPI.architect.scanProposal({ room: s.rooms.find((r) => r.id === id), agentId: 'architect-' + id }); }`, roomId);
  const v1 = await scan('r1');
  assert.equal(v1.ok, true, JSON.stringify(v1.errors));
  assert.equal((await scan('r1')).proposalId, v1.proposalId);
  assert.equal((await scan('r2')).ok, false, 'the other project sees nothing');

  const approve = (roomId, p) =>
    app.runWith(`(m) => window.nateroAPI.architect.applyBlueprint(m)`, { roomId, proposalId: p.proposalId, proposalHash: p.proposalHash, approved: true });
  assert.equal((await approve('r2', v1)).ok, false);
  assert.equal(rooms()[1].agents.length, 0);

  // A revision reaches the running CLI and closes the version it replaces.
  assert.equal((await start('r1', 'please revise it')).ok, true);
  await until('revision typed', () => /TYPED .*please revise it/.test(log()));
  assert.equal((await approve('r1', v1)).code, 'PROPOSAL_OUTDATED');
  assert.equal(rooms()[0].agents.length, 2);
  assert.equal((await api(socket, token, '/blueprint/propose', plan('Reviewer'))).status, 200);
  const v2 = await scan('r1');
  assert.ok(v2.version > v1.version);
  assert.equal((await approve('r1', v2)).ok, true);
  assert.equal((await approve('r1', v2)).code, 'PROPOSAL_OUTDATED');
  assert.deepEqual(rooms()[0].agents.map((a) => a.name), ['Dev', 'Broken', 'Reviewer']);

  // The same rules on screen.
  const type = (selector, text) =>
    until(`field ${selector}`, () =>
      app.runWith(`(selector, text) => { const el = document.querySelector(selector); if (!el) return false; Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, text); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }`, selector, text)
    );
  const locked = () => app.run(`[...document.querySelectorAll('.arch-gate-actions button')].filter((b) => b.disabled).length`);
  await app.run(`(() => { [...document.querySelectorAll('button, [role=button], [class*=card]')].find((x) => x.innerText.includes('First')).click(); return true; })()`);
  const place = (name) =>
    until(`place ${name}`, () => app.runWith(`(name) => { window.confirm = () => true; const b = [...document.querySelectorAll('.place-link')].find((x) => x.innerText.trim().startsWith(name)); if (b) b.click(); return Boolean(b); }`, name));
  await place('Settings');
  await app.click('Change the team');
  const two = { blueprint: { schemaVersion: 1, summary: 'Two more', agents: ['Writer', 'Analyst'].map((name) => ({ action: 'create', name, provider: 'claude', role: 'qa' })) } };
  assert.equal((await api(socket, token, '/blueprint/propose', two)).status, 200);
  await until('review', async () => (await app.text()).includes('saves 2 new and 0 changed agents'));
  await app.shot('6-review');
  await app.run(`(() => { [...document.querySelectorAll('.architect-diff-row')][1].click(); return true; })()`);
  await app.click('Paste');
  await sleep(5000);
  assert.equal(await app.run(`document.querySelector('.architect-diff-row.active').innerText.includes('Analyst')`), true, 'the selection was reset');
  assert.equal(await app.run(`Boolean(document.querySelector('.arch-paste-textarea'))`), true, 'the paste box was closed');
  assert.equal(await locked(), 0);
  await type('.arch-revise-row input', 'rename the writer');
  await app.click('Revise in Chat');
  await until('locked review', async () => (await locked()) === 2);
  await until('revision typed from the screen', () => /TYPED .*rename the writer|rename the writer/.test(log()));
  await sleep(3000);
  assert.equal(await locked(), 2, 'the old version opened again');
  await app.shot('7-revising');
  two.blueprint.agents[0].name = 'Editor';
  assert.equal((await api(socket, token, '/blueprint/propose', two)).status, 200);
  await until('new version', async () => (await locked()) === 0);
  await app.click('Approve & Setup');
  await until('team saved', () => rooms()[0].agents.length === 5);

  // A message that cannot arrive is shown and kept.
  await place('Agents');
  await until('broken agent', () => app.run(`(() => { const c = [...document.querySelectorAll('.agent-card')].find((x) => x.innerText.includes('Broken')); if (c) c.click(); return Boolean(c); })()`));
  await app.click('Prompt');
  await type('.composer textarea', 'do not lose me');
  await sleep(200);
  await app.run(`document.querySelector('.composer .btn-primary').click()`);
  await until('undelivered message', async () => /Not delivered:[^]*do not lose me/.test(await app.text()));
  await app.shot('8-undelivered');
  assert.deepEqual(app.pageErrors, []);
});

test('real window: two divisions share tickets, notes and approved memory', { skip: !canRun || isWindows, timeout: 180000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-live-'));
  const dataFile = path.join(dir, 'data', 'state.json');
  const bin = path.join(dir, 'home', '.local', 'bin');
  for (const d of [path.join(dir, 'data'), bin, path.join(dir, 'p1')]) fs.mkdirSync(d, { recursive: true });
  const heard = (id) => path.join(dir, `heard-${id}.log`);
  fs.writeFileSync(
    path.join(bin, 'claude'),
    `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 1.0.0; exit 0; fi\nlog='${dir}/heard-'"$NATERO_AGENT_NAME"'.log'\nprintf 'cred=%s %s\\n' "$NATERO_AGENT_TOKEN" "$NATERO_CTL_SOCKET" >> "$log"\necho '> ready'\nwhile IFS= read -r line; do printf 'TYPED %s\\n' "$line" >> "$log"; done\n`,
    { mode: 0o755 }
  );
  const agent = (id, name, wing) => ({
    id, name, role: 'dev', group: null, provider: 'claude', cli_command: null, model: null, reasoning_effort: null, custom_system_prompt: '', minimal_system_prompt: false,
    memory_mode: 'read-write', always_memorize: false, memory_notes: [{ id: `n-${id}`, key: 'mine', content: `private ${name}`, tags: [], author_agent: name, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }],
    cli_options: [], env_vars: {}, coordinator: false, is_throwaway: false, auto_resume: true, scope: { wing, access: 'read-write', allowedPaths: [], deniedPaths: [], rules: [] },
  });
  const ticket = (n, owner, extra = {}) => ({ id: `t${n}`, ticket_id: `DEM-S1-0${n}`, title: `Ticket ${n}`, description: '', status: 'todo', assigned_agent_id: owner, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...extra });
  fs.writeFileSync(
    dataFile,
    JSON.stringify({ version: 1, active_room_id: 'r1', rooms: [{ id: 'r1', name: 'Demo', workspace_path: path.join(dir, 'p1'), agents: [agent('a1', 'Backend', 'engineering'), agent('a2', 'Ads', 'growth')], tasks: [ticket(1, 'a1'), ticket(2, 'a2', { depends_on: ['t1'] })], mail: [], shared_memory: [], milestones: [] }] })
  );
  const disk = () => readState(dataFile).rooms[0];

  let app = await launch(dir, { HOME: path.join(dir, 'home') });
  t.after(async () => {
    await app.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const open = async () => {
    await until('project list', async () => (await app.text()).includes('Demo'));
    await app.run(`(() => { const el = [...document.querySelectorAll('button, [role=button], [class*=card]')].find((x) => x.innerText.includes('Demo')); el.click(); return true; })()`);
  };
  const start = async (id, name) => {
    const res = await app.runWith(`(m) => window.nateroAPI.sendAgentMessage(m)`, { roomId: 'r1', agentId: id, text: 'hello' });
    assert.equal(res.ok, true, res.error);
    return until(`${name} terminal`, () => fs.readFileSync(heard(name), 'utf8').match(/cred=(\S+) (\S+)/).slice(1));
  };
  await open();
  const [beToken, socket] = await start('a1', 'Backend');
  const [adsToken] = await start('a2', 'Ads');

  // Private memory stays private, and nobody starts work that waits for another ticket.
  assert.equal((await api(socket, adsToken, '/memory?agent=Backend')).status, 403);
  assert.equal((await api(socket, adsToken, '/memory?agent=Ads')).body[0].content, 'private Ads');
  assert.equal((await api(socket, adsToken, '/tasks/move', { id: 'DEM-S1-02', status: 'in-progress' })).body.code, 'WAITING_FOR_TICKETS');

  // An agent cannot promote itself or hand out work, whichever way it asks.
  assert.equal((await api(socket, adsToken, '/agents/delegate', { agent: 'Backend', prompt: 'do it' })).body.code, 'TOOL_DENIED_BY_SCOPE');
  assert.equal((await api(socket, adsToken, '/agents/a2', { coordinator: true }, 'PATCH')).body.code, 'TOOL_DENIED_BY_SCOPE');

  // A proposed memory is shared only after the user approves it in the window.
  assert.equal((await api(socket, beToken, '/memory', { key: 'api-url', content: 'The API lives under /v1' })).status, 202);
  assert.deepEqual((await api(socket, adsToken, '/memory')).body, []);
  await until('memory decision', async () => (await app.text()).includes('1 proposed memory to review'));
  await app.click('Review');
  await until('proposal', async () => (await app.text()).includes('The API lives under /v1'));
  await app.shot('6-memory');
  await app.click('Approve');
  await until('memory saved', () => disk().shared_memory.length === 1);
  assert.equal((await api(socket, adsToken, '/memory')).body[0].content, 'The API lives under /v1');

  // The vault in the project folder holds the graph, and another agent reads it by name.
  const note = path.join(dir, 'p1', '.natero', 'vault', 'memory', 'project', 'api-url.md');
  await until('vault note', () => fs.existsSync(note));
  assert.match((await api(socket, adsToken, '/knowledge/read?name=DEM-S1-02')).body.body, /Builds on: \[\[DEM-S1-01\]\]/);
  assert.equal((await api(socket, adsToken, '/knowledge/read?name=mine')).body.body, 'private Ads');

  // An edit of the file is proposed, and applies only after approval.
  fs.writeFileSync(note, fs.readFileSync(note, 'utf8').replaceAll('/v1', '/v2 for [[DEM-S1-01]]'));
  assert.match((await api(socket, adsToken, '/knowledge/read?name=api-url')).body.body, /under \/v1$/);
  const place = (name) => app.runWith(`(name) => { const b = [...document.querySelectorAll('.place-link')].find((x) => x.innerText.trim().startsWith(name)); if (b) b.click(); return Boolean(b); }`, name);
  await place('CEO room');
  await until('edit decision', async () => (await app.text()).includes('1 proposed memory to review'));
  await app.click('Review');
  await until('edit proposal', async () => (await app.text()).includes('Edited in the vault'));
  await app.click('Approve');
  await until('edit saved', () => disk().shared_memory[0].content.includes('/v2'));
  assert.ok((await api(socket, adsToken, '/knowledge/read?name=DEM-S1-01')).body.backlinks.includes('api-url'));
  await until('knowledge page', () => app.run(`(() => { const b = [...document.querySelectorAll('[role=tab]')].find((x) => x.innerText.trim() === 'Knowledge'); if (b) b.click(); return Boolean(b); })()`));
  await until('vault panel', async () => (await app.text()).includes('Obsidian Vault'));
  await app.shot('6b-knowledge');

  // Backend finishes: Ads is told in its own terminal and reads the result.
  assert.equal((await api(socket, beToken, '/tasks/update', { ticket: 'DEM-S1-01', note: 'Signup endpoint is live', kind: 'result' })).status, 200);
  const finished = await api(socket, beToken, '/tasks/move', { id: 'DEM-S1-01', status: 'done' });
  assert.equal(finished.body.task.status, 'review', 'only the user can approve a ticket');
  assert.ok(!/DEM-S1-02 can start/.test(fs.readFileSync(heard('Ads'), 'utf8')));
  await place('CEO room');
  await until('review offered', async () => (await app.text()).includes('ready for your review'));
  await app.click('Review');
  await until('ticket open', async () => (await app.text()).includes('Send back'));
  await app.click('Approve');
  await until('Ads is told', () => /DEM-S1-02 can start/.test(fs.readFileSync(heard('Ads'), 'utf8')));

  // The news is still there after a sudden stop, once.
  await app.kill();
  fs.rmSync(heard('Ads'));
  app = await launch(dir, { HOME: path.join(dir, 'home') });
  await open();
  const [token2, socket2] = await start('a2', 'Ads');
  const brief = (await api(socket2, token2, '/context?ticket=DEM-S1-02')).body.brief;
  assert.match(brief, /Result: Signup endpoint is live/);
  assert.equal((await api(socket2, token2, '/tasks/move', { id: 'DEM-S1-02', status: 'in-progress' })).status, 200);
  await app.run(`(() => { [...document.querySelectorAll('.place-link')].find((x) => x.innerText.trim() === 'Work').click(); return true; })()`);
  await sleep(700);
  await app.shot('7-board');
  assert.deepEqual(app.pageErrors, []);
});

test('real window: delegated tickets are worked on in their own folder, never in the project folder', { skip: !canRun || isWindows, timeout: 90000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-folder-'));
  const project = path.join(dir, 'p1');
  const bin = path.join(dir, 'home', '.local', 'bin');
  const log = (name) => path.join(dir, `${name}.log`);
  for (const d of [project, bin, path.join(dir, 'data')]) fs.mkdirSync(d, { recursive: true });
  const git = (...args) => require('node:child_process').execFileSync('git', ['-C', project, '-c', 'user.name=T', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'start');
  fs.writeFileSync(
    path.join(bin, 'claude'),
    `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 1.0.0; exit 0; fi\nlog='${dir}/'"$NATERO_AGENT_NAME"'.log'\nprintf 'cred=%s %s\\ncwd=%s\\n' "$NATERO_AGENT_TOKEN" "$NATERO_CTL_SOCKET" "$PWD" >> "$log"\nprintf 'args=%s\\n' "$*" >> "$log"\necho '> ready'\nwhile IFS= read -r line; do printf 'TYPED %s\\n' "$line" >> "$log"; done\n`,
    { mode: 0o755 }
  );
  const agent = (id, name, coordinator) => ({
    id, name, role: coordinator ? 'coordinator' : 'dev', provider: 'claude', memory_mode: 'read-write', memory_notes: [], cli_options: [], env_vars: {}, coordinator, auto_resume: true,
    scope: { wing: coordinator ? 'executive' : 'engineering', access: coordinator ? 'read-only' : 'read-write', allowedPaths: [], deniedPaths: [], rules: [] },
  });
  const ticket = (n) => ({ id: `t${n}`, ticket_id: `DEM-S1-0${n}`, title: `Ticket ${n}`, description: '', status: 'todo', assigned_agent_id: 'a2', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' });
  fs.writeFileSync(
    path.join(dir, 'data', 'state.json'),
    JSON.stringify({ version: 1, active_room_id: 'r1', rooms: [{ id: 'r1', name: 'Demo', workspace_path: project, agents: [agent('a1', 'Lead', true), agent('a2', 'Dev', false)], tasks: [ticket(1), ticket(2)], mail: [], shared_memory: [], milestones: [] }] })
  );
  const app = await launch(dir, { HOME: path.join(dir, 'home') });
  t.after(async () => {
    await app.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  await until('project list', async () => (await app.text()).includes('Demo'));
  await app.run(`(() => { const el = [...document.querySelectorAll('button, [role=button], [class*=card]')].find((x) => x.innerText.includes('Demo')); el.click(); return true; })()`);
  await app.runWith(`(m) => window.nateroAPI.sendAgentMessage(m)`, { roomId: 'r1', agentId: 'a1', text: 'hello' });
  const [token, socket] = await until('Lead terminal', () => fs.readFileSync(log('Lead'), 'utf8').match(/cred=(\S+) (\S+)/).slice(1));
  assert.ok(fs.readFileSync(log('Lead'), 'utf8').includes(`cwd=${project}\n`), 'the lead reads the project itself');

  // Not running yet: started in the folder of the ticket.
  assert.equal((await api(socket, token, '/agents/delegate', { agent: 'Dev', prompt: 'Do DEM-S1-01', ticket: 'DEM-S1-01' })).status, 200);
  const one = path.join(project, '.worktrees', 'DEM-S1-01');
  await until('first folder', () => fs.readFileSync(log('Dev'), 'utf8').includes(`cwd=${one}\n`));

  // Already running: restarted in the next folder once it is quiet.
  const next = await api(socket, token, '/agents/delegate', { agent: 'Dev', prompt: 'Do DEM-S1-02', ticket: 'DEM-S1-02' });
  assert.equal(next.body.status, 'queued');
  await until('second folder', () => fs.readFileSync(log('Dev'), 'utf8').includes(`cwd=${path.join(project, '.worktrees', 'DEM-S1-02')}\n`));
  assert.ok(!fs.readFileSync(log('Dev'), 'utf8').includes(`cwd=${project}\n`));
  // Files from the user stay in the project folder, and the agent may open them from its own.
  assert.ok(fs.readFileSync(log('Dev'), 'utf8').includes(`--add-dir=${path.join(project, '.natero', 'files')} `));
  assert.ok(!fs.readFileSync(log('Lead'), 'utf8').includes('--add-dir'));
  assert.deepEqual(app.pageErrors, []);
});

test('real window: an agent whose quota runs out continues on its backup CLI', { skip: !canRun || isWindows, timeout: 90000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-quota-'));
  const ws = path.join(dir, 'project');
  const bin = path.join(dir, 'bin');
  const home = path.join(dir, 'home');
  for (const d of [ws, bin, home, path.join(dir, 'data')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(bin, 'cmd'), '#!/bin/sh\n[ "$1" = mcp ] && exit 0\necho "Halfway through LAST-LINE"\necho "You have reached your usage limit. Resets at 18:00."\nsleep 600\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'agy'), `#!/bin/sh\nfor a in "$@"; do printf '%s\\n' "$a"; done >> "${dir}/agy-args"\necho "? for shortcuts"\nsleep 600\n`, { mode: 0o755 });
  const agent = {
    id: 'a1', name: 'Worker', role: 'backend', provider: 'commandcode', model: 'deepseek/deepseek-v4.1-flash', memory_mode: 'read-write', memory_notes: [],
    capacities: { capabilities: ['shell', 'fs_read', 'mcp'], skills: [], toolkits: [], connections: [] }, cli_options: [], env_vars: {},
    auto_failover: true, failover_combo: ['commandcode', 'antigravity'],
  };
  const dataFile = path.join(dir, 'data', 'state.json');
  fs.writeFileSync(dataFile, JSON.stringify({ version: 1, active_room_id: 'r1', rooms: [{ id: 'r1', name: 'Quota', workspace_path: ws, agents: [agent], shared_memory: [], tasks: [], mail: [] }] }));
  const app = await launch(dir, { PATH: `${bin}:${process.env.PATH}`, HOME: home });
  t.after(async () => {
    await app.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await until('window ready', () => app.run('Boolean(window.nateroAPI)'));
  const started = await app.run(`(async () => { const s = await window.nateroAPI.loadState(); return window.nateroAPI.ptyStart({ room: s.rooms[0], agent: s.rooms[0].agents[0] }); })()`);
  assert.equal(started.ok, true, started.error);
  const moved = await until('switch', () => {
    const a = readState(dataFile).rooms[0].agents[0];
    return a.provider === 'antigravity' && a;
  }, 40000);
  assert.equal(moved.model, null, 'a model id of the first CLI is not passed on');
  const args = await until('backup CLI start', () => fs.readFileSync(path.join(dir, 'agy-args'), 'utf8').includes('LAST-LINE') && fs.readFileSync(path.join(dir, 'agy-args'), 'utf8'), 20000);
  assert.match(args, /ran out of quota/);
});

test('real window: a message never answers an open permission question', { skip: !canRun || isWindows, timeout: 90000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-ask-'));
  const ws = path.join(dir, 'project');
  const bin = path.join(dir, 'bin');
  for (const d of [ws, bin, path.join(dir, 'home'), path.join(dir, 'data')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(bin, 'cmd'), `#!/bin/sh\n[ "$1" = mcp ] && exit 0\necho "Do you want to proceed?"\nwhile IFS= read -r l; do printf '%s\\n' "$l" >> "${dir}/typed"; done\n`, { mode: 0o755 });
  const agent = {
    id: 'a1', name: 'Worker', role: 'backend', provider: 'commandcode', memory_mode: 'read-write', memory_notes: [],
    capacities: { capabilities: ['mcp'], skills: [], toolkits: [], connections: [] }, cli_options: [], env_vars: {},
  };
  fs.writeFileSync(path.join(dir, 'data', 'state.json'), JSON.stringify({ version: 1, active_room_id: 'r1', rooms: [{ id: 'r1', name: 'Ask', workspace_path: ws, agents: [agent], shared_memory: [], tasks: [], mail: [] }] }));
  const app = await launch(dir, { PATH: `${bin}:${process.env.PATH}`, HOME: path.join(dir, 'home') });
  t.after(async () => {
    await app.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await until('window ready', () => app.run('Boolean(window.nateroAPI)'));
  await app.run(`(async () => { const s = await window.nateroAPI.loadState(); return window.nateroAPI.ptyStart({ room: s.rooms[0], agent: s.rooms[0].agents[0] }); })()`);
  await until('question', async () => (await app.run('window.nateroAPI.ptyActivity()')).a1 === 'needs-you');
  void app.run(`window.nateroAPI.sendAgentMessage({ roomId: 'r1', agentId: 'a1', text: 'HELLO' }).then(() => 1)`);
  await sleep(4000);
  assert.equal(fs.existsSync(path.join(dir, 'typed')), false, 'nothing was typed while the question was open');
  await app.run(`window.nateroAPI.ptyWrite({ agentId: 'a1', data: 'y\\r' })`);
  await until('message after the answer', () => fs.readFileSync(path.join(dir, 'typed'), 'utf8').includes('HELLO'));
});
