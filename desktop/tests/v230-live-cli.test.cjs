'use strict';

// Faults found by running a real team with Antigravity and CommandCode.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const guard = require('../electron/security/agent-guard.cjs');
const commandCode = require('../electron/cli/commandcode.cjs');
const sharedContext = require('../electron/orchestration/shared-context.cjs');
const architect = require('../electron/architect/system-context.cjs');
const { activityOf, hasVisibleText, answersPrompt, PERMISSION_PROMPT_RE } = require('../electron/orchestration/agent-activity.cjs');

const env = { NATERO_AGENT_ID: 'a1', NATERO_WORKSPACE: '/work/app', NATERO_FIREWALL_MODE: 'advisory' };
const call = (name, args) => ({ toolCall: { name, args }, cwd: '/work/app' });

test('guard: secrets ask or block, ordinary files are left to the CLI', () => {
  assert.deepEqual(guard.decide(call('view_file', { AbsolutePath: '/work/app/src/main.js' }), env), {});
  assert.deepEqual(guard.decide(call('view_file', { AbsolutePath: '/work/app/.env.example' }), env), {});
  assert.equal(guard.decide(call('view_file', { AbsolutePath: '/work/app/.env' }), env).decision, 'ask');
  assert.equal(guard.decide(call('run_command', { CommandLine: 'cat config/server.pem' }), env).decision, 'ask');
  assert.equal(guard.decide(call('run_command', { CommandLine: 'cat ~/.ssh/id_rsa' }), { ...env, NATERO_FIREWALL_MODE: 'strict' }).decision, 'deny');
  assert.deepEqual(guard.decide(call('run_command', { CommandLine: 'grep -rn secret src/' }), env), {});
  assert.equal(guard.decide(call('view_file', { Path: 'infra/private/a.txt' }), { ...env, NATERO_DENIED_PATHS: '["infra/private/**"]' }).decision, 'ask');
});

test('guard: a read-only agent cannot write into the project, and other sessions are untouched', () => {
  const write = call('write_to_file', { TargetFile: '/work/app/docs/a.md' });
  assert.equal(guard.decide(write, { ...env, NATERO_READ_ONLY: '1' }).decision, 'deny');
  assert.deepEqual(guard.decide(write, env), {});
  assert.deepEqual(guard.decide(call('write_to_file', { TargetFile: '/tmp/proposal.json' }), { ...env, NATERO_READ_ONLY: '1' }), {});
  assert.deepEqual(guard.decide(call('view_file', { AbsolutePath: '/work/app/.env' }), {}), {});
});

test('guard: runs as a hook process and always answers with JSON', () => {
  const script = path.resolve(__dirname, '../electron/security/agent-guard.cjs');
  const run = (input, extra) => execFileSync(process.execPath, [script], { input, env: { ...process.env, ...extra } }).toString();
  assert.equal(JSON.parse(run(JSON.stringify(call('view_file', { Path: '.env' })), env)).decision, 'ask');
  assert.equal(run('not json', env), '{}');
});

test('hooks.json: the user keeps their own hooks, the unreadable old format is replaced', () => {
  const mine = { 'my-lint': { PostToolUse: [] } };
  const merged = JSON.parse(guard.mergeAgyHooks(JSON.stringify(mine), '"node" "guard.cjs"'));
  assert.deepEqual(merged['my-lint'], mine['my-lint']);
  assert.equal(merged['natero-guard'].PreToolUse[0].hooks[0].command, '"node" "guard.cjs"');
  const old = JSON.parse(guard.mergeAgyHooks('{"schemaVersion":"2.0.0","managedBy":"natero","hooks":{}}', 'x'));
  assert.deepEqual(Object.keys(old), ['natero-guard']);
  assert.throws(() => guard.mergeAgyHooks('{broken', 'x'));
});

test('CommandCode: every agent resumes only its own session in this folder', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-cc-'));
  const dir = path.join(home, '.commandcode', 'projects', 'work-app');
  fs.mkdirSync(dir, { recursive: true });
  const add = (id, agentId, cwd, age) => {
    fs.writeFileSync(path.join(dir, `${id}.meta.json`), JSON.stringify({ title: commandCode.sessionName(agentId) }));
    fs.writeFileSync(path.join(dir, `${id}.jsonl`), `${JSON.stringify({ type: 'session', id, cwd })}\n`);
    const at = new Date(Date.now() - age);
    fs.utimesSync(path.join(dir, `${id}.jsonl`), at, at);
  };
  try {
    add('old', 'backend', '/work/app', 60000);
    add('new', 'backend', '/work/app', 1000);
    add('front', 'frontend', '/work/app', 0);
    add('other', 'backend', '/work/elsewhere', 0);
    assert.equal(commandCode.findSession(home, '/work/app', 'backend'), 'new');
    assert.equal(commandCode.findSession(home, '/work/app', 'frontend'), 'front');
    assert.equal(commandCode.findSession(home, '/work/app', 'qa'), null);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('CommandCode: MCP servers are registered through its own command, once', () => {
  const calls = [];
  const run = (bin, args, opts) => calls.push({ bin, args, cwd: opts.cwd });
  const servers = { natero: { command: '/usr/bin/node', args: ['mcp.cjs'], env: { A: '1' } } };
  assert.deepEqual(commandCode.registerMcpServers('cmd', '/work/app', servers, { run }), []);
  commandCode.registerMcpServers('cmd', '/work/app', servers, { run });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args, ['mcp', 'add', '-s', 'local', '-e', 'A=1', 'natero', '--', '/usr/bin/node', 'mcp.cjs']);
});

test('tickets: an approved team gets numbered tickets, and common status spellings are accepted', () => {
  const room = { id: 'r1', name: 'Tarelis', agents: [], tasks: [] };
  const blueprint = {
    schemaVersion: 1,
    summary: 'Two tickets',
    agents: [{ action: 'create', name: 'Lead', role: 'coordinator', provider: 'antigravity', coordinator: true }],
    tasks: [{ title: 'Write the brief', assign_to: 'Lead' }, { title: 'Write the plan' }],
  };
  const applied = architect.applyBlueprintToRoom(room, blueprint, { approved: true });
  assert.equal(applied.ok, true, applied.error);
  assert.deepEqual(applied.room.tasks.map((t) => t.ticket_id), ['TAR-S1-01', 'TAR-S1-02']);

  const task = applied.room.tasks[0];
  assert.equal(sharedContext.moveTask(applied.room, task, 'in_progress', null).ok, true);
  assert.equal(task.status, 'in-progress');
  assert.equal(sharedContext.moveTask(applied.room, task, 'nonsense', null).ok, false);
});

test('activity: starting, working, waiting and a permission question are told apart', () => {
  const at = (now, extra) => activityOf({ startedAt: 0, firstByteAt: 1, lastByteAt: 1000, ...extra }, now);
  assert.equal(activityOf({ startedAt: 0 }, 10), 'starting');
  assert.equal(at(2000), 'working');
  assert.equal(at(60000), 'waiting');
  assert.equal(at(1500, { asking: true }), 'needs-you');
  // As printed by CommandCode 1.100.3 and Antigravity 1.6.4.
  assert.match("Tool Permission\nCommand Code needs to run x.\n2. Yes, don't ask again for x", PERMISSION_PROMPT_RE);
  assert.match('Requesting permission for: rm a.txt', PERMISSION_PROMPT_RE);
  assert.match('Do you want to make this edit to src/keranjang.js?\n\n❯ 1. Yes\n  2. Yes, allow all edits this session [shift+tab]', PERMISSION_PROMPT_RE);
  assert.match('natero/context_get\n\nAllow calling this tool?\n> 1. Yes, allow tool call', PERMISSION_PROMPT_RE);
  assert.doesNotMatch('I will ask the founder for permission before publishing.', PERMISSION_PROMPT_RE);
  assert.equal(answersPrompt('\r'), true);
  assert.equal(answersPrompt('2'), true);
  assert.equal(answersPrompt('\x1b'), true);
  assert.equal(answersPrompt('\x1b[B'), false, 'arrow keys only move');
  assert.equal(answersPrompt('\x1b[?1;2c'), false, 'terminal replies are not the user');
});

test('delivery: a message counts as typed only when the CLI shows it', async () => {
  const { showsTyped } = require('../electron/orchestration/agent-activity.cjs');
  const text = 'Buat satu tiket untuk Dewi: di src/keranjang.js, pesanan mulai Rp100.000 gratis ongkir.';
  assert.equal(showsTyped('> Buat satu tiket un\n│ tuk Dewi: di src', text), true);
  assert.equal(showsTyped('... Rp100.000\n gratis ongkir.', text), true);
  assert.equal(showsTyped('[Pasted text #1 +12 lines]', text), true);
  assert.equal(showsTyped('? for shortcuts  auto · Gemini Neon', text), false);
});

test('next step: one thing at a time, the blocked one first', async () => {
  const { nextStep } = await import('../src/utils/next-step.ts');
  const agents = [{ id: 'lead', name: 'Lead', coordinator: true }, { id: 'be', name: 'Backend' }];
  const task = (n, status, extra = {}) => ({ id: `t${n}`, ticket_id: `T-S1-0${n}`, title: `Task ${n}`, status, ...extra });
  const room = (tasks, extra = {}) => ({ agents, tasks, ...extra });

  assert.equal(nextStep({ agents: [], tasks: [] }, {}).action.kind, 'setup');
  const idle = nextStep(room([task(1, 'todo', { depends_on: ['t2'] }), task(2, 'todo', { assigned_agent_id: 'be' })]), {});
  assert.deepEqual(idle.action, { kind: 'start-ticket', label: 'Start Backend', agentId: 'be', ticketId: 'T-S1-02' });
  assert.match(nextStep(room([task(1, 'in-progress', { assigned_agent_id: 'be' })]), { be: 'working' }).headline, /Backend is working/);
  assert.equal(nextStep(room([]), { lead: 'working', be: 'needs-you' }).action.agentId, 'be');
  assert.equal(nextStep(room([], { approvals: [{ status: 'pending' }] }), { lead: 'working' }).action, undefined);
  assert.equal(nextStep(room([task(1, 'review')]), { lead: 'waiting' }).action.kind, 'open-board');
  assert.equal(nextStep(room([task(1, 'todo')]), { lead: 'waiting' }).action.label, 'Reply');
  assert.equal(nextStep(room([task(1, 'done')]), {}).tone, 'done');
  assert.equal(nextStep(room([task(1, 'done')]), { lead: 'waiting' }).tone, 'done');
});

test('role files: what an approval replaces is kept in a backup', () => {
  const manifest = require('../electron/orchestration/agent-manifest.cjs');
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-roles-'));
  try {
    const room = { id: 'r', name: 'X', agents: [{ id: 'a', name: 'Lead', role: 'coordinator', provider: 'antigravity', coordinator: true }] };
    const sync = () => manifest.syncManifestToCanonicalDirs(ws, manifest.exportRoomToManifest(room));
    const first = sync();
    assert.equal(first.ok, true, first.error);
    const rel = first.value.writtenFiles.find((f) => f.startsWith('.agents/agents/'));
    fs.appendFileSync(path.join(ws, rel), 'my own rule\n');
    const second = sync();
    assert.deepEqual(second.value.replacedFiles, [rel]);
    assert.match(fs.readFileSync(path.join(ws, second.value.backupDir, rel), 'utf8'), /my own rule/);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('guard: a read-only agent may read and delegate, not change files from the shell', () => {
  const ro = { ...env, NATERO_READ_ONLY: '1' };
  const run = (CommandLine) => guard.decide(call('run_command', { CommandLine }), ro).decision;
  for (const ok of [
    'ls -la docs && git status', 'grep -rn "a > b" src/ 2>/dev/null', 'cat README.md | head -5 2>&1',
    'natero-ctl agents delegate "Backend" "ABC-S1-02 write; then rm the draft"', 'echo hi > /tmp/note.txt',
    JSON.stringify('git log --oneline'),
  ]) assert.equal(run(ok), undefined, ok);
  for (const no of [
    'echo TES > docs/a.md', 'cat a >> b', 'rm -rf docs', 'ls && touch x', 'git commit -m x', 'sed -i s/a/b/ f',
    'find . -delete', 'echo "$(rm x)"', 'python3 -c "open(\'x\',\'w\')"', 'natero-ctl tasks list; mv a b',
  ]) assert.equal(run(no), 'deny', no);
  assert.equal(guard.decide(call('run_command', { CommandLine: 'rm a' }), env).decision, undefined);
});

test('CommandCode: Natero tools are allowed once, other rules stay', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-allow-'));
  const file = path.join(cwd, '.commandcode', 'settings.local.json');
  try {
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, JSON.stringify({ permissions: { allow: ['Shell(git status)'], deny: ['Read(.env)'] } }));
    assert.equal(commandCode.allowNateroTools(cwd), true);
    assert.equal(commandCode.allowNateroTools(cwd), false);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')).permissions;
    assert.equal(saved.allow[0], 'Shell(git status)');
    assert.ok(saved.allow.includes('mcp__natero__*') && saved.allow.includes('Shell(npm test:*)'));
    assert.ok(!saved.allow.some((r) => /push|rm|curl/.test(r)));
    assert.equal(saved.deny[0], 'Read(.env)');
    assert.ok(saved.deny.includes('Read(**/.env)'));
    fs.writeFileSync(file, '{broken');
    assert.throws(() => commandCode.allowNateroTools(cwd));
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('activity: a title update is not work', () => {
  assert.equal(hasVisibleText('\x1b]0;natero-x · model\x07\x1b]2;natero-x · model\x07'), false);
  assert.equal(hasVisibleText('\x1b[?2026h\x1b[15A\r\x1b[2K'), false);
  assert.equal(hasVisibleText('\x1b[38;2;1;2;3mWorking\x1b[39m'), true);
});

test('an Antigravity model id that carries its effort is not given a second one', () => {
  const { effortFlagValue } = require('../electron/cli/catalog.cjs');
  assert.equal(effortFlagValue('antigravity', 'gemini-4-neon-medium', 'high'), null);
  assert.equal(effortFlagValue('agy', 'claude-opus-5-5-low', 'high'), null);
  assert.equal(effortFlagValue('antigravity', 'gemini-pro-orchestrator', 'high'), 'high');
  assert.equal(effortFlagValue('antigravity', null, 'high'), 'high');
  assert.equal(effortFlagValue('commandcode', 'deepseek/deepseek-v4.1-flash', 'high'), 'high');
  assert.equal(effortFlagValue('commandcode', 'x-low', ''), null);
});

test('model names written by an agent become the ids the CLI accepts', () => {
  const { parseModels, modelIdFor } = require('../electron/cli/models.cjs');
  const agy = parseModels('antigravity', 'Fetching available models...\ngemini-4-neon-high\tGemini Neon (High)\ngemini-4-neon-medium\tGemini Neon (Medium)\n');
  const cc = parseModels('commandcode', 'Available models  ·  2 models\n\nOpen Source\n\ndeepseek/deepseek-v4.1-flash       V4.1 reasoning (default)\ndeepseek/deepseek-v4.1-flash-fast  High throughput V4.1 Flash\n');
  assert.equal(agy.length, 2);
  assert.deepEqual(cc.map((m) => m.id), ['deepseek/deepseek-v4.1-flash', 'deepseek/deepseek-v4.1-flash-fast']);
  assert.equal(modelIdFor(agy, 'Gemini Neon (Medium)'), 'gemini-4-neon-medium');
  assert.equal(modelIdFor(cc, 'DeepSeek V4.1 Flash (latest)'), 'deepseek/deepseek-v4.1-flash');
  assert.equal(modelIdFor(cc, 'deepseek-v4.1-flash-fast'), 'deepseek/deepseek-v4.1-flash-fast');
  assert.equal(modelIdFor(cc, 'Made Up 9'), null);
});

test('only a CLI saying that the account ran out counts as quota', () => {
  const { quotaMessageIn, quotaExit, activityOf } = require('../electron/orchestration/agent-activity.cjs');
  for (const line of [
    "You've hit your usage limit. Upgrade or try again later.",
    'You have reached your usage limit. Resets at 18:00.',
    'Individual quota reached. Resets in 2h',
    'You exceeded your current quota, please check your plan',
    'Insufficient credits to run this model',
    'Your credit balance is too low',
  ]) assert.ok(quotaMessageIn(line), line);
  for (const line of ['return res.status(429)', 'Add a rate limit of 100 requests', 'quota: number', 'test the usage limit banner', 'billing module done']) {
    assert.equal(quotaMessageIn(line), null, line);
  }
  assert.equal(quotaExit('commandcode', 10), true);
  assert.equal(quotaExit('antigravity', 10), false);
  const at = { startedAt: 0, firstByteAt: 1, lastByteAt: 100000, quota: 'x' };
  assert.equal(activityOf(at, 101000), 'working');
  assert.equal(activityOf(at, 120000), 'quota');
});

test('business numbers are only what an agent recorded, and a second reading corrects the first', () => {
  const metrics = require('../electron/insights/metrics-engine.cjs');
  const dir = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'natero-metrics-'));
  const date = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  assert.equal(metrics.recordReadings(dir, [{ source: 'stripe', date, metric: 'revenue', value: 100 }, { source: 'meta_ads', date, metric: 'spend', value: 50 }], 'Growth').ok, true);
  assert.equal(metrics.recordReadings(dir, [{ source: 'stripe', date, metric: 'revenue', value: 150 }], 'Growth').ok, true);
  assert.equal(metrics.recordReadings(dir, [{ source: 'stripe', date, metric: 'made_up', value: 1 }]).ok, false);
  assert.equal(metrics.recordReadings(dir, [{ source: 'stripe', date: 'yesterday', metric: 'revenue', value: 1 }]).ok, false);
  const events = metrics.readMetricEvents(dir, { rangeDays: 7 });
  assert.equal(metrics.computeUnitEconomics(events).totalRevenue, 150);
  assert.equal(metrics.computeUnitEconomics(events).mer, 3);
  assert.deepEqual(metrics.describeSources(events).map((s) => [s.source, s.by]).sort(), [['meta_ads', 'Growth'], ['stripe', 'Growth']]);
});

test('a ticket gets the files of the tickets it builds on, and its result can be merged into the project', () => {
  const { execFileSync } = require('node:child_process');
  const wt = require('../electron/orchestration/worktree-manager.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-merge-'));
  const g = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  try {
    g(dir, 'init', '-q');
    g(dir, 'config', 'user.name', 'T');
    g(dir, 'config', 'user.email', 't@example.invalid');
    fs.writeFileSync(path.join(dir, 'README.md'), 'x\n');
    g(dir, 'add', '-A');
    g(dir, 'commit', '-qm', 'start');
    const at = (id) => wt.ensureWorktreeForTask({ repoPath: dir, ticketId: id, agentId: 'a' }).value.lease.worktreePath;
    const one = at('T-1');
    const two = at('T-2');
    fs.writeFileSync(path.join(one, 'spec.md'), 'spec\n');
    fs.writeFileSync(path.join(one, '.env'), 'SECRET=1\n');
    fs.mkdirSync(path.join(one, '.natero'));
    fs.writeFileSync(path.join(one, '.natero', 'x'), 'x');
    assert.equal(wt.commitTicketWork(dir, { ticketId: 'T-1', title: 'Spec' }).value.committed, true);
    assert.deepEqual(g(one, 'show', '--name-only', '--format=').trim().split('\n'), ['spec.md'], 'no secrets, none of Natero\'s files');
    assert.deepEqual(wt.pullDependencies(dir, { ticketId: 'T-2', dependsOn: ['T-1'] }), { added: ['T-1'], failed: [] });
    assert.equal(fs.readFileSync(path.join(two, 'spec.md'), 'utf8'), 'spec\n');
    fs.writeFileSync(path.join(two, 'app.js'), 'app\n');
    assert.deepEqual(wt.unmergedTickets(dir), ['T-1', 'T-2']);
    const review = wt.ticketChanges(dir, { ticketId: 'T-2', title: 'App' }).value;
    assert.deepEqual(review.files, ['app.js'], 'a review shows the ticket\'s own files, not what it was given');
    assert.match(review.diff, /^\+app$/m);
    assert.deepEqual(wt.mergeTicketIntoProject(dir, { ticketId: 'T-1', title: 'Spec' }).value.files, ['spec.md']);
    assert.equal(wt.mergeTicketIntoProject(dir, { ticketId: 'T-2', title: 'App' }).ok, true);
    assert.deepEqual(wt.unmergedTickets(dir), []);
    assert.equal(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'), 'app\n');

    const three = at('T-3');
    fs.writeFileSync(path.join(three, 'app.js'), 'theirs\n');
    fs.writeFileSync(path.join(dir, 'app.js'), 'mine\n');
    g(dir, 'commit', '-qam', 'mine');
    const clash = wt.mergeTicketIntoProject(dir, { ticketId: 'T-3', title: 'Clash' });
    assert.equal(clash.ok, false);
    assert.match(clash.error.message, /app\.js/);
    assert.equal(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'), 'mine\n', 'the project is left as it was');
    assert.equal(g(dir, 'status', '--porcelain', '--untracked-files=no').trim(), '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('delegated work belongs to the receiver\'s ticket, not to one it only mentions', () => {
  const { mentionedTicket } = require('../electron/orchestration/shared-context.cjs');
  const room = {
    tasks: [
      { id: 'aaaaaaa1', ticket_id: 'T-02', status: 'done', assigned_agent_id: 'p' },
      { id: 'aaaaaaa2', ticket_id: 'T-03', status: 'todo', assigned_agent_id: 'b' },
      { id: 'aaaaaaa3', ticket_id: 'T-04', status: 'todo', assigned_agent_id: 'f' },
    ],
  };
  const of = (text, agentId, ticket) => mentionedTicket(room, { text, agentId, ticket });
  assert.equal(of('T-04: build the page from the spec of T-02, API by T-03', 'f'), 'T-04');
  assert.equal(of('Spec T-02 is ready. Do T-04 after T-03.', 'f'), 'T-04');
  assert.equal(of('Spec T-02 is ready. Do T-04 after T-03.', 'x'), 'T-04');
  assert.equal(of('about T-02 only', 'f'), 'T-02');
  assert.equal(of('T-04', 'f', 'T-03'), 'T-03');
  assert.equal(of('nothing named', 'f'), null);
});

test('preview: a page is shown with its own files, and nothing else is reachable', async () => {
  const http = require('node:http');
  const { openPreview, closePreview } = require('../electron/preview/static-server.cjs');
  const { discoverDeliverables } = require('../electron/preview/artifact-watcher.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-preview-'));
  const get = (url, headers = {}) =>
    new Promise((resolve, reject) => http.get(url, { headers }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve([res.statusCode, b])); }).on('error', reject));
  try {
    fs.mkdirSync(path.join(dir, 'app'));
    fs.writeFileSync(path.join(dir, 'secret.json'), '{}');
    fs.writeFileSync(path.join(dir, 'app', '.env.json'), '{}');
    fs.writeFileSync(path.join(dir, 'app', 'key.pem'), 'x');
    fs.writeFileSync(path.join(dir, 'app', 'index.html'), '<h1>Hi</h1>');
    fs.writeFileSync(path.join(dir, 'app', 'a.css'), 'h1{}');
    fs.symlinkSync(path.join(dir, 'secret.json'), path.join(dir, 'app', 'link.json'));
    const page = await openPreview({ workspaceRoot: dir, relPath: 'app/index.html' });
    assert.deepEqual(await get(page.url), [200, '<h1>Hi</h1>']);
    const base = new URL('/', page.url).href;
    assert.deepEqual(await get(`${base}a.css`), [200, 'h1{}']);
    for (const bad of ['..%2fsecret.json', '.env.json', 'key.pem', 'link.json', 'none.css']) assert.equal((await get(base + bad))[0], 404, bad);
    assert.equal((await get(page.url, { host: 'evil.example' }))[0], 403);
    assert.equal((await openPreview({ workspaceRoot: dir, relPath: '../x.html' })).ok, false);
    const port = new URL(page.url).port;
    const found = async () => (await discoverDeliverables({ workspaceRoot: dir, ptyBuffers: { a: `on http://127.0.0.1:${port}/ now` } })).liveUrls.length;
    assert.equal(await found(), 1);
    closePreview();
    assert.equal(await found(), 0, 'an address that does not answer is not live');
  } finally {
    closePreview();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the last error a CLI printed is found, and ordinary text about errors is not', () => {
  const { lastErrorIn } = require('../electron/orchestration/agent-activity.cjs');
  assert.equal(lastErrorIn('working\n ⚠ Error: Connection error.\n Type "continue" to try again.\n❯ Ask your question...'), 'Error: Connection error.');
  assert.equal(lastErrorIn('I fixed the Error: handling in cart.js\nAll tests pass'), null);
});

test('text that CommandCode folds into its first words counts as typed, another text does not', () => {
  const { showsTyped } = require('../electron/orchestration/agent-activity.cjs');
  const text = 'Insiden: situs tidak bisa dibuka\nCari sebabnya.';
  assert.equal(showsTyped('❯ [Insiden: s… +1L] ', text), true);
  assert.equal(showsTyped('❯ [Laporan: x… +1L] ', text), false);
});

test('CommandCode asking to work outside its folder is a question for the user', () => {
  const { PERMISSION_PROMPT_RE } = require('../electron/orchestration/agent-activity.cjs');
  const asked = 'Execute Shell Command\nCommand Code needs to execute cd /p && git log.\n\n⚠ Outside the workspace: /p\n\n❯ 1. Yes\n  2. No, or tell Command Code what to do instead…';
  assert.match(asked, PERMISSION_PROMPT_RE);
  assert.match('❯ 1. Yes\n  2. No, or tell Command Code what to do instead…', PERMISSION_PROMPT_RE);
  assert.doesNotMatch('Command Code ran git log. No changes are needed.', PERMISSION_PROMPT_RE);
});
