'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { openDatabase } = require('../electron/state/db.cjs');
const { createOutbox } = require('../electron/orchestration/outbox.cjs');
const { createStateStore } = require('../electron/state/store.cjs');
const { tempDir, closes } = require('./fixtures/temp-dir.cjs');

test('500 messages to slow, busy and dead agents: each one arrives once or is reported', (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, 'm.db');
  let db = openDatabase(file);
  let outbox = createOutbox({ db: () => db });
  const typed = new Map();
  const type = (m) => typed.set(m, (typed.get(m) || 0) + 1);
  const ids = [];
  let seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const queue = [];

  const work = (count) => {
    for (const { id, text } of queue.splice(0, count)) {
      if (!outbox.sending(id)) continue;
      type(text);
      const what = random(10);
      if (what < 7) outbox.delivered(id);
      else if (what < 9) outbox.failed(id, 'The agent did not take the message.');
      else queue.push({ id: 'stuck', text: '' }); // still being typed when the app dies
    }
  };

  for (let i = 0; i < 500; i += 1) {
    const text = `message ${i}`;
    const id = outbox.add('r1', `a${i % 5}`, text);
    ids.push(id);
    queue.push({ id, text });
    work(random(3));
    if (i % 90 === 89) {
      // The app is killed with messages still waiting, and started again.
      db.close();
      db = openDatabase(file);
      outbox = createOutbox({ db: () => db });
      queue.length = 0;
      outbox.recover();
      for (let a = 0; a < 5; a += 1) queue.push(...outbox.held(`a${a}`));
      work(random(5));
    }
  }
  work(Infinity);
  db.close();
  db = closes(dir, openDatabase(file));
  outbox = createOutbox({ db: () => db });
  outbox.recover();
  for (let a = 0; a < 5; a += 1) queue.push(...outbox.held(`a${a}`));
  work(Infinity);
  outbox.recover();

  const states = ids.map((id) => outbox.get(id).status);
  assert.equal(states.length, 500);
  assert.deepEqual([...new Set(states)].sort(), ['delivered', 'failed']);
  assert.deepEqual([...typed.values()].filter((n) => n > 1), [], 'nothing is typed twice');
  assert.equal(outbox.problems('r1').length, states.filter((s) => s === 'failed').length);
  for (const m of outbox.problems('r1')) assert.ok(m.error && m.text);
});

test('a message that was removed or already sent is not typed, and old ones expire', (t) => {
  let clock = Date.parse('2026-12-01T00:00:00Z');
  const dir = tempDir(t);
  const db = closes(dir, openDatabase(path.join(dir, 'm.db')));
  const outbox = createOutbox({ db: () => db, now: () => new Date(clock).toISOString() });
  const sent = outbox.add('r1', 'a1', 'one');
  outbox.sending(sent);
  outbox.delivered(sent);
  assert.equal(outbox.sending(sent), false);
  assert.equal(outbox.remove(sent), false, 'history is not removed by hand');
  const waiting = outbox.add('r1', 'a1', 'two');
  clock += 25 * 3_600_000;
  outbox.recover();
  assert.match(outbox.get(waiting).error, /more than a day/);
  assert.equal(outbox.remove(waiting), true);
  assert.equal(outbox.get(waiting), null);
  clock += 8 * 24 * 3_600_000;
  outbox.recover();
  assert.equal(outbox.get(sent), null);
});

test('50 times killed in the middle of saving: every confirmed ticket and decision is still there', async (t) => {
  const dir = tempDir(t);
  // Saves one ticket and one decision after the other and says so only after the save returned.
  const writer = path.join(dir, 'writer.cjs');
  fs.writeFileSync(writer, `
    const { createStateStore } = require(${JSON.stringify(require.resolve('../electron/state/store.cjs'))});
    const store = createStateStore({ dataDir: ${JSON.stringify(dir)}, statePath: ${JSON.stringify(path.join(dir, 'state.json'))}, allowLegacyMigration: () => false, backupEveryMs: 50 });
    for (;;) {
      const state = store.loadState();
      if (!state.rooms.length) state.rooms.push({ id: 'r1', name: 'Kill', tasks: [], approvals: [] });
      const n = state.rooms[0].tasks.length;
      state.rooms[0].tasks.push({ id: 't' + n, title: 'x'.repeat(200) });
      state.rooms[0].approvals.push({ id: 'd' + n, status: 'pending' });
      store.saveState(state);
      process.stdout.write(n + '\\n');
    }
  `);
  let confirmed = -1;
  for (let round = 0; round < 50; round += 1) {
    const child = spawn(process.execPath, [writer], { stdio: ['ignore', 'pipe', 'inherit'] });
    let seen = '';
    await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
      child.stdout.on('data', (chunk) => {
        const first = !seen;
        seen += chunk;
        if (first) setTimeout(() => child.kill('SIGKILL'), 1 + (round % 9) * 3);
      });
    });
    for (const line of seen.split('\n').slice(0, -1)) confirmed = Math.max(confirmed, Number(line));

    const store = createStateStore({ dataDir: dir, statePath: path.join(dir, 'state.json'), allowLegacyMigration: () => false });
    const { tasks, approvals } = store.loadState().rooms[0];
    store.close();
    assert.ok(tasks.length > confirmed, `round ${round}: ticket ${confirmed} was confirmed, ${tasks.length} are there`);
    assert.equal(approvals.length, tasks.length, `round ${round}: a save is whole or not there at all`);
  }
  assert.ok(confirmed >= 49);
});

test('stop all ends the agent and every program below it, and counts them', async () => {
  const { treeOf, endTree, stillRunning } = require('../electron/platform/process-tree.cjs');
  // An "agent" that starts a program, which starts another one.
  const sleeper = 'setInterval(() => {}, 1000)';
  const middle = `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(sleeper)}], { stdio: 'ignore' }); process.stdout.write('up'); ${sleeper}`;
  const agent = `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(middle)}], { stdio: ['ignore', 'inherit', 'ignore'] }); ${sleeper}`;
  const root = spawn(process.execPath, ['-e', agent], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve) => root.stdout.once('data', resolve));
  await new Promise((resolve) => setTimeout(resolve, 300));
  const tree = treeOf([root.pid]);
  assert.equal(tree.length, 3);
  assert.deepEqual(await endTree(tree), { processes: 3, left: 0 });
  assert.deepEqual(stillRunning(tree), []);
});

test('R-70: two changes to one field do not overwrite each other, and the second writer is told', () => {
  const { mergeState } = require('../electron/state/merge.cjs');
  const doc = (title, note, at) => ({ rooms: [{ id: 'r', tasks: [{ id: 't', title, note, updated_at: at }] }] });
  const base = doc('Old', '', '2026-01-01');
  const first = doc('By the agent', '', '2026-01-02');
  const same = mergeState(base, first, doc('By the user', '', '2026-01-03'), { keep: 'current' });
  assert.equal(same.value.rooms[0].tasks[0].title, 'By the agent');
  assert.equal(same.conflicts.length, 1);
  const other = mergeState(base, first, doc('Old', 'user note', '2026-01-03'), { keep: 'current' });
  assert.deepEqual(other.value.rooms[0].tasks[0], { id: 't', title: 'By the agent', note: 'user note', updated_at: '2026-01-03' });
  assert.deepEqual(other.conflicts, [], 'different fields are no disagreement');
});
