'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createStateStore } = require('../electron/state/store.cjs');
const { openDatabase } = require('../electron/state/db.cjs');
const { mergeState } = require('../electron/state/merge.cjs');
const { createRunLog, actionKey } = require('../electron/orchestration/run-log.cjs');
const { requestApproval, decideApproval, APPROVAL_TTL_MS } = require('../electron/security/approvals.cjs');
const { scanRoles, applyRoles, parseFrontMatter, resolveProvider, scopesOverlap } = require('../electron/orchestration/role-import.cjs');
const agentManifest = require('../electron/orchestration/agent-manifest.cjs');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-v230-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A run log on its own database file, as a fresh process would open it. */
function openRunLog(t, dir) {
  const db = openDatabase(path.join(dir, 'runs.db'));
  t.after(() => db.close());
  return createRunLog({ db: () => db });
}

function openStore(dir) {
  return createStateStore({ dataDir: dir, statePath: path.join(dir, 'state.json'), allowLegacyMigration: () => false });
}

const room = (extra = {}) => ({ id: 'r1', name: 'Demo', agents: [], tasks: [], mail: [], ...extra });

test('1,000 interleaved window and agent writes lose nothing', async (t) => {
  const { createStateSync } = await import('../src/state-sync.ts');
  const store = openStore(tempDir(t));
  store.saveState({ version: 1, active_room_id: 'r1', rooms: [room()] });

  let shown;
  const errors = [];
  const sync = createStateSync({
    save: async ({ state, base, view }) => {
      await new Promise((r) => setImmediate(r));
      try {
        return { ok: true, state: structuredClone(store.commitState(structuredClone(state), { base, view: `view:${view}` }).state) };
      } catch (err) {
        return { ok: false, code: err.code, error: err.message };
      }
    },
    reload: async () => store.loadState(),
    onState: (s) => (shown = s),
    onError: (m) => errors.push(m),
    delayMs: 1,
  });
  sync.receive(store.loadState());

  for (let i = 0; i < 500; i += 1) {
    const r = shown.rooms[0];
    sync.persist({ ...shown, rooms: [{ ...r, tasks: [...r.tasks, { id: `ui-${i}`, title: `UI ${i}` }] }] });
    const s = store.loadState();
    s.rooms[0].mail.push({ id: `agent-${i}`, body: `Agent ${i}` });
    store.saveState(s);
    sync.receive(structuredClone(s));
    if (i % 3 === 0) await new Promise((r2) => setTimeout(r2, 1));
  }
  await sync.flush();

  const final = store.loadState().rooms[0];
  assert.deepEqual(errors, []);
  assert.equal(new Set(final.tasks.map((x) => x.id)).size, 500);
  assert.equal(new Set(final.mail.map((x) => x.id)).size, 500);
  assert.equal(shown.rooms[0].mail.length, 500, 'the window ends up showing the agent writes too');
});

test('a handler holding an old copy does not undo what agents wrote meanwhile', async (t) => {
  const { createStateSync } = await import('../src/state-sync.ts');
  const store = openStore(tempDir(t));
  store.saveState({ version: 1, active_room_id: 'r1', rooms: [room()] });
  let shown;
  const sync = createStateSync({
    save: async ({ state, base, view }) => ({ ok: true, state: store.commitState(state, { base, view: `view:${view}` }).state }),
    reload: async () => store.loadState(),
    onState: (s) => (shown = s),
    onError: assert.fail,
  });
  sync.receive(store.loadState());
  const oldCopy = shown;
  const s = store.loadState();
  s.rooms[0].tasks.push({ id: 'a', title: 'from agent' });
  store.saveState(s);
  sync.receive(s);
  sync.persist({ ...oldCopy, rooms: [...oldCopy.rooms, room({ id: 'r2' })] });
  await sync.flush();
  const final = store.loadState();
  assert.equal(final.rooms.length, 2);
  assert.equal(final.rooms[0].tasks.length, 1);
});

test('an item added and removed in the window stays removed', async (t) => {
  const { createStateSync } = await import('../src/state-sync.ts');
  const store = openStore(tempDir(t));
  store.saveState({ version: 1, active_room_id: 'r1', rooms: [room()] });
  let shown;
  let release;
  const gate = new Promise((r) => (release = r));
  const sync = createStateSync({
    save: async ({ state, base, view }) => {
      const res = { ok: true, state: store.commitState(state, { base, view: `view:${view}` }).state };
      await gate;
      return res;
    },
    reload: async () => store.loadState(),
    onState: (s) => (shown = s),
    onError: assert.fail,
  });
  sync.receive(store.loadState());
  sync.persist({ ...shown, rooms: [{ ...shown.rooms[0], tasks: [{ id: 'x', title: 'x' }] }] });
  const first = sync.flush();
  sync.persist({ ...shown, rooms: [{ ...shown.rooms[0], tasks: [] }] });
  release();
  await first;
  await sync.flush();
  assert.deepEqual(store.loadState().rooms[0].tasks, []);
});

test('merge: field edits combine, deletion wins, equal ticket numbers are split', () => {
  const base = { rooms: [room({ next_ticket_seq: 1, tasks: [{ id: 'a', ticket_id: 'DEM-S1-01', title: 'A', status: 'todo' }, { id: 'b', title: 'B' }] })] };
  const current = structuredClone(base);
  current.rooms[0].tasks[0].status = 'done';
  current.rooms[0].tasks[1].title = 'B edited';
  current.rooms[0].tasks.push({ id: 'c', ticket_id: 'DEM-S1-02', title: 'agent' });
  current.rooms[0].next_ticket_seq = 2;
  const incoming = structuredClone(base);
  incoming.rooms[0].tasks = [{ ...base.rooms[0].tasks[0], title: 'A renamed' }, { id: 'd', ticket_id: 'DEM-S1-02', title: 'window' }];
  incoming.rooms[0].next_ticket_seq = 2;
  const { value, conflicts } = mergeState(base, current, incoming);
  const tasks = Object.fromEntries(value.rooms[0].tasks.map((x) => [x.id, x]));
  assert.equal(tasks.a.status, 'done');
  assert.equal(tasks.a.title, 'A renamed');
  assert.equal(tasks.b, undefined);
  assert.equal(tasks.c.ticket_id, 'DEM-S1-02');
  assert.equal(tasks.d.ticket_id, 'DEM-S1-03');
  assert.equal(value.rooms[0].next_ticket_seq, 3);
  assert.equal(conflicts.length, 2);
});

test('a save based on an unknown version is refused instead of overwriting', (t) => {
  const store = openStore(tempDir(t));
  store.saveState({ version: 1, active_room_id: 'r1', rooms: [room()] });
  assert.throws(() => store.commitState({ version: 1, rooms: [] }, { base: 'rev:999', view: 'view:x' }), { code: 'STALE_STATE' });
  assert.equal(store.loadState().rooms.length, 1);
});

const DAMAGED = '{"rooms": [';
const files = (dir, part) => fs.readdirSync(dir).filter((f) => f.includes(part));

test('the data of v2 is moved into the database once and the old file stays as it was', (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, 'state.json');
  const v2 = JSON.stringify({ version: 1, active_room_id: 'r1', revision: 7, rooms: [room({ agents: [{ id: 'a1', name: 'Dev' }], tasks: [{ id: 't1' }, { id: 't2' }], notes: ['x'] })] });
  fs.writeFileSync(file, v2);
  const store = openStore(dir);
  t.after(() => store.close());
  const state = store.loadState();
  assert.deepEqual([state.revision, state.rooms[0].tasks.map((x) => x.id), state.rooms[0].notes], [7, ['t1', 't2'], ['x']]);
  assert.equal(fs.readFileSync(file, 'utf8'), v2, 'v2.3.0 can still open it');
  assert.equal(fs.readFileSync(`${file}.v2-backup`, 'utf8'), v2);
  store.saveState({ ...state, rooms: [room({ tasks: [{ id: 't2' }, { id: 't1' }] })] });
  store.close();
  assert.deepEqual(openStore(dir).loadState().rooms[0].tasks.map((x) => x.id), ['t2', 't1'], 'the v2 file is not imported again');
});

test('a save writes only the rows that changed and counts their versions', (t) => {
  const store = openStore(tempDir(t));
  t.after(() => store.close());
  store.saveState({ version: 1, active_room_id: 'r1', rooms: [room({ tasks: [{ id: 't1', title: 'a' }, { id: 't2', title: 'b' }] })] });
  const state = store.loadState();
  state.rooms[0].tasks[1].title = 'c';
  store.saveState(state);
  const versions = store.database().prepare("SELECT id, version FROM items WHERE kind = 'tasks' ORDER BY pos").all();
  assert.deepEqual(versions.map((v) => [v.id, v.version]), [['t1', 1], ['t2', 2]]);
  const empty = store.loadState();
  empty.rooms = [];
  store.saveState(empty);
  assert.equal(store.database().prepare('SELECT COUNT(*) AS n FROM items').get().n, 0);
});

test('damaged data offers backups, keeps the damaged file and restores the chosen one', (t) => {
  const dir = tempDir(t);
  const open = () => createStateStore({ dataDir: dir, statePath: path.join(dir, 'state.json'), allowLegacyMigration: () => false, backupEveryMs: 0 });
  const first = open();
  first.saveState({ version: 1, active_room_id: 'r1', rooms: [room({ name: 'One' })] });
  first.saveState({ version: 1, active_room_id: 'r1', rooms: [room({ name: 'Two' })] });
  assert.throws(() => first.restoreBackup('bak.1'), /Nothing to restore/);
  first.close();
  for (const suffix of ['-wal', '-shm']) fs.rmSync(`${first.databasePath}${suffix}`, { force: true });
  fs.writeFileSync(first.databasePath, DAMAGED);

  const store = open();
  t.after(() => store.close());
  assert.throws(() => store.loadState(), /corrupted/);
  assert.equal(fs.readFileSync(store.databasePath, 'utf8'), DAMAGED, 'nothing is replaced before the user chooses');
  assert.deepEqual(store.listBackups().map((b) => [b.id, b.valid, b.rooms]), [['bak.1', true, 1]]);
  assert.throws(() => store.restoreBackup('../../etc/passwd'), /Unknown backup/);
  store.restoreBackup('bak.1');
  assert.equal(store.loadState().rooms[0].name, 'One');
  assert.equal(files(dir, '.corrupt.').length, 1);
  store.saveState({ ...store.loadState(), active_room_id: null });
});

test('a damaged v2 file is kept and the app can start empty', (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'state.json'), DAMAGED);
  const store = openStore(dir);
  t.after(() => store.close());
  assert.throws(() => store.loadState(), /corrupted/);
  assert.deepEqual(store.listBackups(), []);
  store.startEmpty();
  assert.deepEqual(store.loadState().rooms, []);
  assert.equal(fs.readFileSync(path.join(dir, 'state.json.replaced'), 'utf8'), DAMAGED);
  assert.equal(files(dir, '.corrupt.').length, 1);
});

test('a ticket survives sudden death and finished actions are answered, not repeated', (t) => {
  const dir = tempDir(t);
  const key = actionKey('POST', '/tasks', { title: 'New', a: 1 });
  assert.equal(key, actionKey('POST', '/tasks', { a: 1, title: 'New' }));

  const before = openRunLog(t, dir);
  const runId = before.start({ roomId: 'r1', agentId: 'a1', agentName: 'Dev', ticketId: 'DEM-S1-01', prompt: 'Build it' });
  const done = before.beginAction('r1', runId, { key, label: 'Added a ticket: New' });
  before.finishAction('r1', runId, done.actionId, 201, { ok: true, task: { id: 't9' } });
  const failed = before.beginAction('r1', runId, { key: 'k-failed', label: 'Sent mail: x' });
  before.finishAction('r1', runId, failed.actionId, 400, { ok: false });
  before.beginAction('r1', runId, { key: 'k-open', label: 'Handed over a ticket: DEM-S1-01' });
  // The process dies here.
  const after = openRunLog(t, dir);
  assert.equal(after.disconnectAll(), 1);
  const [run] = after.openRuns('r1');
  assert.equal(run.runId, runId);
  const brief = after.buildResumeBrief(run);
  assert.match(brief, /do not repeat:\n- Added a ticket: New/);
  assert.match(brief, /Check before you do these again:\n- Handed over/);
  after.resume('r1', runId);

  assert.deepEqual(after.beginAction('r1', runId, { key, label: '' }), { state: 'replayed', code: 201, result: { ok: true, task: { id: 't9' } } });
  assert.equal(after.beginAction('r1', runId, { key, label: 'again' }).state, 'run', 'a second, deliberate one goes through');
  assert.equal(after.beginAction('r1', runId, { key: 'k-open', label: '' }).state, 'uncertain');
  assert.equal(after.beginAction('r1', runId, { key: 'k-open', label: 'x' }).state, 'run');
  assert.equal(after.beginAction('r1', runId, { key: 'k-failed', label: 'x' }).state, 'run');

  after.end('r1', runId, 'handed_off');
  assert.equal(openRunLog(t, dir).openRuns('r1').length, 0);
});

test('a new run of the same agent replaces its older open run', (t) => {
  const log = openRunLog(t, tempDir(t));
  const a = log.start({ roomId: 'r1', agentId: 'a1', ticketId: 'T-1' });
  const b = log.start({ roomId: 'r1', agentId: 'a1', ticketId: 'T-2' });
  assert.deepEqual(log.openRuns('r1').map((r) => r.runId), [b]);
  assert.deepEqual([log.get('r1', a).status, log.get('r1', a).reason], ['cancelled', 'superseded']);
});

test('asking twice gives one run, a ticket has one worker, and a check does not replace it', (t) => {
  const log = openRunLog(t, tempDir(t));
  const ask = () => log.start({ roomId: 'r1', agentId: 'a1', ticketId: 'T-1' });
  assert.equal(new Set(Array.from({ length: 20 }, ask)).size, 1);
  const check = log.start({ roomId: 'r1', agentId: 'qa', ticketId: 'T-1', kind: 'check' });
  assert.equal(log.openRuns('r1').length, 2);
  const next = log.start({ roomId: 'r1', agentId: 'a2', ticketId: 'T-1' });
  assert.deepEqual(log.openRuns('r1').map((r) => r.runId).sort(), [check, next].sort());
});

test('each status carries its reason and its time, and overdue runs are marked', (t) => {
  let clock = Date.parse('2026-12-31T00:00:00Z');
  const db = openDatabase(path.join(tempDir(t), 'runs.db'));
  t.after(() => db.close());
  const log = createRunLog({ db: () => db, now: () => new Date(clock).toISOString() });
  const id = log.start({ roomId: 'r1', agentId: 'a1', ticketId: 'T-1' });
  clock += 4 * 60_000;
  assert.equal(log.get('r1', id).overdue, true, 'it never started');
  for (const [status, reason] of [['running', ''], ['needs_user', 'asks'], ['waiting_quota', 'no quota'], ['disconnected', 'gone']]) {
    assert.equal(log.setStatus('r1', id, status, reason), true);
    const run = log.get('r1', id);
    assert.deepEqual([run.status, run.reason, run.overdue, run.open], [status, reason, false, true]);
  }
  assert.throws(() => log.setStatus('r1', id, 'done'), /not the status of an open run/);
  assert.equal(log.end('r1', id, 'failed'), true);
  assert.equal(log.setStatus('r1', id, 'running'), false, 'a closed run stays closed');
});

test('the run limit warns at 80 percent and stops only the ticket that reached it', (t) => {
  const log = openRunLog(t, tempDir(t));
  const limits = { perTicket: 5, perDay: 100 };
  for (let i = 0; i < 4; i += 1) log.end('r1', log.start({ roomId: 'r1', agentId: `a${i}`, ticketId: 'T-1' }), 'finished');
  assert.match(log.usage('r1', 'T-1', limits).warning, /4 of 5/);
  log.start({ roomId: 'r1', agentId: 'a9', ticketId: 'T-1' });
  assert.match(log.usage('r1', 'T-1', limits).blocked, /ticket T-1 is reached/);
  assert.equal(log.usage('r1', 'T-2', limits).blocked, null);
  assert.match(log.usage('r1', 'T-2', { perDay: 5 }).blocked, /24 hours/);
});

test('open runs of v2.3.0 are taken over once', (t) => {
  const dir = tempDir(t);
  const runs = path.join(dir, 'runs');
  fs.mkdirSync(runs);
  const line = (ev) => `${JSON.stringify(ev)}\n`;
  fs.writeFileSync(path.join(runs, 'r1.jsonl'),
    line({ type: 'run.started', at: '2026-12-30T00:00:00.000Z', runId: 'old-1', roomId: 'r1', agentId: 'a1', ticketId: 'T-1', prompt: 'x' }) +
    line({ type: 'action.started', runId: 'old-1', actionId: 'ac1', key: 'k', label: 'Added a ticket' }) +
    line({ type: 'action.done', runId: 'old-1', actionId: 'ac1', code: 201, result: { ok: true } }) +
    line({ type: 'run.started', runId: 'old-2', roomId: 'r1', agentId: 'a2', ticketId: 'T-2' }) +
    line({ type: 'run.ended', runId: 'old-2', status: 'finished' }) + '{"type":"act');
  const log = openRunLog(t, dir);
  assert.equal(log.importLegacy(runs), 1);
  const [run] = log.openRuns('r1');
  assert.deepEqual([run.runId, run.status, run.actions.length, run.actions[0].done], ['old-1', 'disconnected', 1, true]);
  assert.equal(log.importLegacy(runs), 0);
  assert.equal(log.importLegacy(path.join(dir, 'none')), 0);
});

test('an approval covers one action, one agent, once, for a limited time', () => {
  const r = room();
  const ask = { kind: 'tool', agentId: 'a1', agentName: 'Ops', target: 'argocd', action: 'argocd:sync' };
  const first = requestApproval(r, ask, 0);
  assert.equal(first.approved, false);
  assert.equal(requestApproval(r, ask, 1).created, false, 'asking twice does not add a second question');
  assert.equal(decideApproval(r, first.approval.id, true, 1000).ok, true);
  assert.equal(decideApproval(r, first.approval.id, true, 1000).ok, false);
  assert.equal(requestApproval(r, { ...ask, agentId: 'a2' }, 2000).approved, false);
  assert.equal(requestApproval(r, { ...ask, action: 'argocd:rollback' }, 2000).approved, false);
  assert.equal(requestApproval(r, ask, 2000).approved, true);
  assert.equal(requestApproval(r, ask, 2001).approved, false, 'used up');
  const late = r.approvals.at(-1);
  decideApproval(r, late.id, true, 3000);
  assert.equal(requestApproval(r, ask, 3000 + APPROVAL_TTL_MS).approved, false, 'expired');
});

function writeRole(ws, id, fields, body = 'Do the work.') {
  const dir = path.join(ws, '.agents', 'skills', id);
  fs.mkdirSync(dir, { recursive: true });
  const lines = Object.entries({ name: id, ...fields }).map(([k, v]) =>
    Array.isArray(v) ? (v.length ? `${k}:\n${v.map((x) => `  - ${x}`).join('\n')}` : `${k}: []`) : `${k}: ${v}`
  );
  fs.writeFileSync(path.join(dir, 'SKILL.md'), `---\n${lines.join('\n')}\n---\n\n${body}\n`);
}

function writeTeam(ws) {
  writeRole(ws, 'boss', { tier: 'Executive', division: 'Exec', reports_to: 'founder', supervises: ['web-lead'], write_scope: ['/docs/**'], primary_harness: 'antigravity-pro', data_class_limit: 'Tier-A' });
  writeRole(ws, 'web-lead', { tier: 'Lead', division: 'Web', reports_to: 'boss', supervises: ['web-dev'], write_scope: ['/apps/web/index.md'], primary_harness: 'claude-opus-antigravity', primary_model: 'nickname', data_class_limit: 'Tier-B' });
  writeRole(ws, 'web-dev', { tier: 'IC', division: 'Web', reports_to: 'web-lead', supervises: [], write_scope: ['/apps/web/**'], primary_harness: 'command-code-x', fallback_chain: ['9router-opencode'], data_class_limit: 'Tier-B' }, 'My own words.');
}

test('roles are read, conflicts shown, and nothing changes before approval', (t) => {
  const ws = tempDir(t);
  writeTeam(ws);
  writeRole(ws, 'plain-skill', { description: 'not a role' });
  const r = room({ workspace_path: ws, agents: [{ id: 'old', name: 'Old Lead', role: 'lead', coordinator: true }] });
  const snapshot = structuredClone(r);
  const scan = scanRoles(r).value;
  assert.deepEqual(scan.roles.map((x) => [x.id, x.provider]), [['boss', 'antigravity'], ['web-dev', 'commandcode'], ['web-lead', 'antigravity']]);
  assert.deepEqual(new Set(scan.issues.map((i) => i.code)), new Set(['SHARED_FOLDER', 'EXISTING_COORDINATOR']));
  assert.equal(scan.canApply, true);
  assert.equal(applyRoles(r, {}).ok, false);
  assert.deepEqual(r, snapshot);

  const applied = applyRoles(r, { planHash: scan.planHash, archiveOthers: false }).value.room;
  assert.equal(applied.agents.filter((a) => a.coordinator).length, 1);
  const dev = applied.agents.find((a) => a.manifest_id === 'web-dev');
  assert.deepEqual([dev.scope.allowedPaths, dev.failover_combo, dev.data_tier, dev.model], [['apps/web/**'], ['opencode'], 'B', null]);
  const archived = applyRoles(r, { planHash: scan.planHash, archiveOthers: true }).value.room;
  assert.deepEqual(archived.archived_agents.map((a) => a.id), ['old']);

  writeRole(ws, 'extra', { tier: 'IC', division: 'Web', reports_to: 'web-lead', primary_harness: 'codex' });
  assert.equal(applyRoles(r, { planHash: scan.planHash }).error.code, 'PLAN_CHANGED');
});

test('role import blocks unsafe folders, two coordinators and private data on a training CLI', (t) => {
  const ws = tempDir(t);
  writeTeam(ws);
  writeRole(ws, 'boss2', { tier: 'Executive', write_scope: ['/../outside/**'], primary_harness: 'freebuff', data_class_limit: 'Tier-A' });
  const scan = scanRoles(room({ workspace_path: ws })).value;
  const blocked = scan.issues.filter((i) => i.level === 'block').map((i) => i.code).sort();
  assert.deepEqual(blocked, ['COORDINATOR', 'PRIVATE_DATA', 'UNSAFE_PATH']);
  assert.equal(scan.canApply, false);
});

test('syncing the manifest keeps role files the user wrote', (t) => {
  const ws = tempDir(t);
  writeTeam(ws);
  const file = path.join(ws, '.agents', 'skills', 'web-dev', 'SKILL.md');
  const original = fs.readFileSync(file, 'utf8');
  const r = room({ workspace_path: ws });
  const applied = applyRoles(r, { planHash: scanRoles(r).value.planHash }).value.room;
  applied.agents.push({ id: 'n', name: 'newbie', role: 'dev', provider: 'codex' });
  for (let i = 0; i < 2; i += 1) {
    const res = agentManifest.syncManifestToCanonicalDirs(ws, agentManifest.exportRoomToManifest(applied));
    assert.equal(res.ok, true);
    assert.ok(res.value.keptFiles.includes('.agents/skills/web-dev/SKILL.md'));
    assert.ok(res.value.writtenFiles.includes('.agents/skills/newbie/SKILL.md'));
  }
  assert.equal(fs.readFileSync(file, 'utf8'), original);
});

test('role helpers', () => {
  assert.equal(parseFrontMatter('no header'), null);
  assert.deepEqual({ ...parseFrontMatter('---\r\na: "x: y"\r\nb: [1, 2]\r\n---\r\nBody').data }, { a: 'x: y', b: ['1', '2'] });
  assert.equal(resolveProvider('something-else'), null);
  assert.equal(scopesOverlap('apps/web/**', 'apps/webby/**'), false);
  assert.equal(scopesOverlap('apps/**', 'apps/web/a.ts'), true);
  assert.equal(scopesOverlap('a/b.md', 'a/b.md'), true);
});
