'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vault = require('../electron/knowledge/vault.cjs');
const ctx = require('../electron/orchestration/shared-context.cjs');

const agent = (id, name, wing, extra = {}) => ({ id, name, role: 'IC', scope: { wing }, memory_mode: 'read-write', memory_notes: [], ...extra });
const note = (id, key, content, extra = {}) => ({ id, key, content, tags: [], ...extra });

function project() {
  return {
    name: 'Demo',
    agents: [
      agent('ceo', 'CEO', 'executive', { coordinator: true }),
      agent('be', 'Backend', 'engineering', { memory_notes: [note('p1', 'my scratch', 'private to backend')] }),
      agent('ads', 'Ads', 'growth'),
    ],
    tasks: [
      { id: 't1', ticket_id: 'DEM-01', title: 'Signup API', status: 'todo', assigned_agent_id: 'be', milestone_id: 'm1' },
      { id: 't2', ticket_id: 'DEM-02', title: 'Launch ads', status: 'todo', assigned_agent_id: 'ads', depends_on: ['t1'] },
    ],
    milestones: [{ id: 'm1', code: 'M1', title: 'Launch', status: 'active' }],
    shared_memory: [
      note('n1', 'API contract', 'Errors follow RFC 9457. Used by [[DEM-01]].'),
      note('n2', 'ad budget', 'Cap is 100 a day.', { division: 'growth' }),
    ],
    memory_proposals: [],
  };
}

function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-vault-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const by = (room, id) => room.agents.find((a) => a.id === id);
const file = (ws, rel) => path.join(vault.vaultDir(ws), rel);
const read = (ws, rel) => fs.readFileSync(file(ws, rel), 'utf8');

test('the vault holds a linked graph, and private notes stay out of the index', (t) => {
  const ws = workspace(t);
  const room = project();
  vault.writeVault(room, ws);
  assert.match(read(ws, 'memory/project/api-contract.md'), /RFC 9457/);
  assert.match(read(ws, 'tickets/DEM-02.md'), /Builds on: \[\[DEM-01\]\]/);
  assert.match(read(ws, 'Index.md'), /\[\[api-contract\]\]/);
  assert.doesNotMatch(read(ws, 'Index.md'), /my-scratch/);
  assert.equal(vault.writeVault(room, ws).written, 0, 'unchanged files are not rewritten');
});

test('agents follow links and only see what they may read', () => {
  const room = project();
  const ticket = vault.readNote(room, by(room, 'ads'), '[[DEM-01]]');
  assert.ok(ticket.backlinks.includes('api-contract') && ticket.backlinks.includes('DEM-02'));
  assert.equal(vault.readNote(room, by(room, 'ads'), 'my-scratch').ok, false);
  assert.equal(vault.readNote(room, by(room, 'be'), 'ad-budget').ok, false);
  assert.equal(vault.readNote(room, by(room, 'ceo'), 'my-scratch').ok, true);
  assert.equal(vault.searchNotes(room, by(room, 'be'), 'RFC errors').results[0].name, 'api-contract');
  assert.match(vault.searchNotes(room, by(room, 'be'), 'kubernetes').hint, /Do not guess/);
  assert.match(vault.relatedNotes(room, by(room, 'be'), room.tasks[0]).join(), /api-contract/);
});

test('an edit in the vault waits for approval, then applies; a declined one is undone', (t) => {
  const ws = workspace(t);
  const room = project();
  const rel = 'memory/project/api-contract.md';
  vault.writeVault(room, ws);

  fs.writeFileSync(file(ws, rel), read(ws, rel).replaceAll('RFC 9457', 'RFC 7807'));
  vault.writeVault(room, ws);
  assert.match(read(ws, rel), /RFC 7807/, 'an unread edit is never overwritten');
  assert.equal(vault.importEdits(room, ws), 1);
  assert.equal(vault.importEdits(room, ws), 0, 'the same edit is proposed once');
  assert.match(room.shared_memory[0].content, /RFC 9457/, 'nothing changes before approval');
  vault.writeVault(room, ws);
  assert.match(read(ws, rel), /RFC 7807/, 'the pending edit stays on disk');
  assert.ok(ctx.decideMemory(room, room.memory_proposals[0].id, true).ok);
  assert.match(room.shared_memory[0].content, /RFC 7807/);
  assert.equal(room.shared_memory.length, 2);

  vault.writeVault(room, ws);
  fs.writeFileSync(file(ws, rel), read(ws, rel).replaceAll('RFC 7807', 'no errors at all'));
  assert.equal(vault.importEdits(room, ws), 1);
  ctx.decideMemory(room, room.memory_proposals[0].id, false);
  vault.writeVault(room, ws);
  assert.match(read(ws, rel), /RFC 7807/);
});

test('a new file becomes one note after approval, and deleting a note removes its file', (t) => {
  const ws = workspace(t);
  const room = project();
  vault.writeVault(room, ws);
  fs.mkdirSync(file(ws, 'memory/division/growth'), { recursive: true });
  fs.writeFileSync(file(ws, 'memory/division/growth/Tone.md'), '# Tone\n\nPlain language. See [[ad-budget]].\n');
  assert.equal(vault.importEdits(room, ws), 1);
  ctx.decideMemory(room, room.memory_proposals[0].id, true);
  vault.writeVault(room, ws);
  assert.equal(room.shared_memory.at(-1).division, 'growth');
  assert.match(read(ws, 'memory/division/growth/Tone.md'), /Plain language/);
  room.shared_memory.pop();
  vault.writeVault(room, ws);
  assert.equal(fs.existsSync(file(ws, 'memory/division/growth/Tone.md')), false);
});

test('symlinks cannot pull outside files in or push writes out', (t) => {
  const ws = workspace(t);
  const outside = workspace(t);
  const room = project();
  vault.writeVault(room, ws);
  fs.writeFileSync(path.join(outside, 'secret.md'), 'do not import');
  fs.symlinkSync(path.join(outside, 'secret.md'), file(ws, 'memory/project/leak.md'));
  assert.equal(vault.importEdits(room, ws), 0);
  fs.rmSync(file(ws, 'tickets'), { recursive: true });
  fs.symlinkSync(outside, file(ws, 'tickets'));
  assert.throws(() => vault.writeVault(room, ws), /outside the vault/);
});

test('a formatting-only edit is not proposed and does not freeze the file', (t) => {
  const ws = workspace(t);
  const room = project();
  const rel = 'memory/project/api-contract.md';
  vault.writeVault(room, ws);
  fs.writeFileSync(file(ws, rel), read(ws, rel).replaceAll('\n', '\r\n'));
  assert.equal(vault.importEdits(room, ws), 0);
  room.shared_memory[0].content = 'Errors follow RFC 7807.';
  vault.writeVault(room, ws);
  assert.match(read(ws, rel), /RFC 7807/);
  assert.equal(vault.importEdits(room, ws), 0);
});
