'use strict';

// Each test here reproduces one way the v2.2.0 team setup lost or replaced the user's work.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createStateStore } = require('../electron/state/store.cjs');
const architect = require('../electron/architect/system-context.cjs');
const manifest = require('../electron/orchestration/agent-manifest.cjs');
const { createProposalStore } = require('../electron/architect/proposal-store.cjs');

const DEV = {
  id: 'dev-1',
  name: 'Dev',
  role: 'backend',
  provider: 'codex',
  model: 'big-model',
  reasoning_effort: 'high',
  coordinator: true,
  memory_mode: 'read',
  custom_system_prompt: 'Mine.',
  capacities: { capabilities: ['git'], unlimited: false },
  scope: { wing: 'qa', access: 'read-write', allowedPaths: ['api/**'], deniedPaths: ['.env*'], rules: ['Ask first'], noCodeEdit: false },
};
const room = (agents = [DEV], id = 'r1') => ({ id, name: 'Demo', agents, tasks: [], shared_memory: [] });
const plan = (...agents) => ({ schemaVersion: 1, summary: 'Plan', agents });
const newAgent = (name, extra = {}) => ({ action: 'create', name, provider: 'claude', role: 'qa', ...extra });
const store = () => createProposalStore({ validate: architect.validateBlueprint, isExample: architect.isSchemaExample });

test('an update changes only the parts the proposal names', () => {
  const res = architect.applyBlueprintToRoom(room(), plan({ action: 'update', name: 'dev', system_prompt: 'New.' }), { approved: true });
  assert.equal(res.ok, true, res.error);
  const [after] = res.room.agents;
  assert.equal(after.custom_system_prompt, 'New.');
  for (const key of ['name', 'role', 'provider', 'model', 'reasoning_effort', 'coordinator', 'memory_mode', 'capacities', 'scope']) {
    assert.deepEqual(after[key], DEV[key], key);
  }
});

test('one named scope field does not reset the others', () => {
  const res = architect.applyBlueprintToRoom(room(), plan({ action: 'update', name: 'Dev', scope: { access: 'read-only' } }), { approved: true });
  assert.deepEqual(res.room.agents[0].scope, { ...DEV.scope, access: 'read-only', noCodeEdit: true });
});

test('an agent without limits does not silently get some', () => {
  const { scope, ...free } = DEV;
  const res = architect.applyBlueprintToRoom(room([free]), plan({ action: 'update', name: 'Dev', system_prompt: 'New.' }), { approved: true });
  assert.equal(res.room.agents[0].scope, undefined);
});

test('a new agent still needs a CLI and starts read-only', () => {
  assert.equal(architect.validateBlueprint(plan({ action: 'create', name: 'New' }), { existingAgents: [DEV] }).ok, false);
  assert.equal(architect.validateBlueprint(plan(newAgent('New'))).value.agents[0].scope.access, 'read-only');
});

test('the setup agent may submit its proposal and nothing that writes', () => {
  const tools = manifest.resolveAllowedToolsForAgent({ allowed_natero_tools: manifest.TOOL_PRESETS['setup-architect'], scope: { access: 'read-only' } });
  assert.ok(tools.includes('blueprint_propose'));
  for (const t of ['agents_create', 'agents_update', 'agents_delegate', 'agents_send', 'memory_save', 'tasks_add']) assert.ok(!tools.includes(t), t);
});

test('the same proposal seen again keeps its id, a new one gets the next version', () => {
  const s = store();
  const first = s.offer(room(), plan(newAgent('A')), 'terminal');
  const same = s.offer(room(), plan(newAgent('A')), 'file');
  assert.equal(same.id, first.id);
  assert.equal(same.isNew, false);
  const next = s.offer(room(), plan(newAgent('B')), 'terminal');
  assert.notEqual(next.id, first.id);
  assert.equal(next.version, first.version + 1);
});

test('a revision hides the old proposal, even while it is still on the terminal', () => {
  const s = store();
  const old = s.offer(room(), plan(newAgent('A')), 'terminal');
  s.supersede('r1');
  assert.equal(s.current(room()), null);
  assert.equal(s.offer(room(), plan(newAgent('A')), 'terminal').code, 'ALREADY_HANDLED');
  assert.equal(s.claim(room(), old).code, 'PROPOSAL_OUTDATED');
  assert.equal(s.offer(room(), plan(newAgent('B')), 'terminal').ok, true);
});

test('a rejected proposal can come back only when the CLI submits it again', () => {
  const s = store();
  s.offer(room(), plan(newAgent('A')), 'transcript');
  s.supersede('r1');
  assert.equal(s.offer(room(), plan(newAgent('A')), 'transcript').ok, false);
  assert.equal(s.offer(room(), plan(newAgent('A')), 'mcp').ok, true);
});

test('a proposal belongs to one project', () => {
  const s = store();
  const p = s.offer(room(), plan(newAgent('A')), 'mcp');
  assert.equal(s.claim(room([], 'r2'), p).code, 'PROPOSAL_OUTDATED');
  assert.equal(s.claim(room(), p).ok, true);
});

test('approving twice applies once', () => {
  const s = store();
  const p = s.offer(room(), plan(newAgent('A')), 'mcp');
  assert.equal(s.claim(room(), p).ok, true);
  assert.equal(s.claim(room(), p).code, 'PROPOSAL_OUTDATED');
});

test('a team that changed after the proposal asks for a second look', () => {
  const s = store();
  const p = s.offer(room(), plan({ action: 'update', name: 'Dev', system_prompt: 'New.' }), 'mcp');
  const changed = room([{ ...DEV, model: 'other-model' }]);
  const res = s.claim(changed, p);
  assert.equal(res.code, 'TEAM_CHANGED');
  assert.equal(res.proposal.blueprint.agents[0].model, 'other-model');
  assert.equal(s.claim(changed, res.proposal).ok, true);
});

test('running agents and their sessions do not count as a team change', () => {
  const s = store();
  const p = s.offer(room(), plan(newAgent('A')), 'mcp');
  assert.equal(s.claim(room([{ ...DEV, last_session_id: 'x', updated_at: 'later', memory_notes: [{ key: 'k' }] }]), p).ok, true);
});

test('the example in the instructions is not a proposal', () => {
  const example = architect.extractBlueprintFromText(architect.buildNateroSystemContext({ room: room() }));
  assert.equal(example.ok, true);
  assert.equal(store().offer(room(), example.value, 'transcript').ok, false);
});

test('approve and launch falls back to the lead, never to nobody', () => {
  const res = architect.applyBlueprintToRoom(room([]), plan(newAgent('A'), newAgent('Boss', { coordinator: true })), { approved: true });
  assert.deepEqual(res.launchAgentNames, ['Boss']);
  const none = architect.applyBlueprintToRoom(room([]), plan(newAgent('A'), newAgent('B')), { approved: true });
  assert.deepEqual(none.launchAgentNames, ['A']);
});

test('an agent saved without its lists is completed on load', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-setup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const statePath = path.join(dir, 'state.json');
  fs.writeFileSync(statePath, JSON.stringify({ version: 1, active_room_id: 'r1', rooms: [room([{ id: 'x', name: 'Old' }, DEV])] }));
  const { agents } = createStateStore({ dataDir: dir, statePath, allowLegacyMigration: () => false }).loadState().rooms[0];
  assert.deepEqual(agents[0].capacities, { unlimited: true, capabilities: [], skills: [], toolkits: [], connections: [] });
  assert.deepEqual(agents[1].capacities.capabilities, ['git']);
  assert.equal(agents[1].capacities.unlimited, false);
});
