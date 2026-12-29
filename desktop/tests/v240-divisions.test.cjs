'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../electron/orchestration/divisions.cjs');
const ctx = require('../electron/orchestration/shared-context.cjs');
const { validateAndRecordHandoff } = require('../electron/orchestration/handoff-engine.cjs');

const agents = [
  { id: 'lead', name: 'CEO Lead', role: 'ceo', coordinator: true },
  { id: 'mkt', name: 'Rani', role: 'growth' },
  { id: 'law', name: 'Sinta', role: 'legal' },
  { id: 'qa', name: 'Bima', role: 'qa' },
  { id: 'dev', name: 'Dewi', role: 'backend' },
];
const by = (id) => agents.find((a) => a.id === id);
const room = (task) => ({ agents, tasks: [task], milestones: [], shared_memory: [] });
const ticket = (over = {}) => ({ id: 't1', ticket_id: 'KOP-S1-01', title: 'x', status: 'in-progress', assigned_agent_id: 'mkt', maker_agent_id: 'mkt', checks: [], ...over });

test('only work that can do harm gets checks', () => {
  const ids = (title) => d.checksFor({ title }).map((c) => c.id).sort();
  assert.deepEqual(ids('Perbaiki typo di README'), []);
  assert.deepEqual(ids('Buat poster promo Januari'), ['brand', 'claims']);
  assert.deepEqual(ids('Deploy to production'), ['qa']);
  assert.deepEqual(ids('Ubah halaman login'), ['qa', 'security']);
  assert.deepEqual(ids('Ekspor data pelanggan'), ['privacy']);
  assert.deepEqual(d.checksFor({ title: 'a', checks: ['qa', 'nonsense', '__proto__'] }).map((c) => c.id), ['qa']);
});

test('every division says how it works', () => {
  assert.equal(d.view().length, 8);
  for (const x of d.view()) for (const key of ['starts', 'asks', 'delivers', 'measures']) assert.ok(x[key], `${x.id}.${key}`);
  assert.equal(d.divisionFor('backend').id, 'engineering');
  assert.equal(d.divisionFor('growth').id, 'gtm');
  assert.equal(d.divisionFor('Chief of nothing'), null);
});

test('a ticket reaches review only after someone else recorded the checks with proof', () => {
  const t = ticket({ checks: d.checksFor({ title: 'Terbitkan iklan' }) });
  const r = room(t);
  const early = ctx.moveTask(r, t, 'done', by('mkt'));
  assert.equal(early.code, 'CHECKS_OPEN');
  assert.match(early.error, /Sinta/);
  assert.equal(d.recordCheck(r, t, { check: 'claims', verdict: 'pass', evidence: ['x'] }, by('mkt')).code, 'MAKER_CANNOT_CHECK');
  assert.equal(d.recordCheck(r, t, { check: 'claims', verdict: 'pass', evidence: ['x'] }, by('dev')).code, 'NOT_ALLOWED');
  assert.equal(d.recordCheck(r, t, { check: 'claims', verdict: 'pass' }, by('law')).code, 'EVIDENCE_MISSING');
  assert.equal(d.recordCheck(r, t, { check: 'claims', verdict: 'pass', evidence: ['harga.csv'] }, by('law')).ok, true);
  // Nobody has a brand role, so the coordinator may do it.
  assert.equal(d.recordCheck(r, t, { check: 'brand', verdict: 'pass', evidence: ['logo'] }, by('lead')).ok, true);
  assert.equal(ctx.moveTask(r, t, 'done', by('mkt')).ok, true);
  assert.equal(t.status, 'review');
});

test('changing the owner does not let the maker check their own work', () => {
  const t = ticket({ checks: d.checksFor({ title: 'Deploy to production' }), maker_agent_id: 'qa', assigned_agent_id: 'dev' });
  assert.equal(d.recordCheck(room(t), t, { check: 'qa', verdict: 'pass', evidence: ['x'] }, by('qa')).code, 'MAKER_CANNOT_CHECK');
});

test('a failed check returns the ticket, and the user can decide otherwise', () => {
  const t = ticket({ checks: d.checksFor({ title: 'Rilis versi baru' }), status: 'review' });
  const r = room(t);
  assert.equal(d.recordCheck(r, t, { check: 'qa', verdict: 'fail', note: 'Checkout mati' }, by('qa')).ok, true);
  assert.equal(t.status, 'in-progress');
  assert.equal(ctx.moveTask(r, t, 'review', by('mkt')).code, 'CHECKS_OPEN');
  assert.equal(ctx.moveTask(r, t, 'review', null).ok, true);
});

test('a handoff to a checker does not count as ready, and carries sources and questions', () => {
  const t = ticket({ checks: d.checksFor({ title: 'Kampanye' }) });
  const res = validateAndRecordHandoff({ task: t, fromAgent: 'Rani', toAgent: 'Sinta', featureSummary: 'Poster siap', testInstructions: ['Cek harga'], sources: ['harga.csv'], openQuestions: ['Tanggal akhir promo?'] });
  assert.equal(res.ok, true);
  assert.equal(res.value.task.status, 'in-progress');
  assert.deepEqual(res.value.entry.openQuestions, ['Tanggal akhir promo?']);
  assert.match(ctx.buildAgentBrief(room(t), by('law'), { ticket: t }), /Legal and GRC works[\s\S]*Before review this ticket needs/);
});

test('stall watch: one reminder, then the user is told, and never a loop', () => {
  const { check, REMIND_AFTER_MS, REPORT_AFTER_MS } = require('../electron/orchestration/stall-watch.cjs');
  const start = Date.parse('2026-12-29T00:00:00Z');
  const t = ticket({ checks: d.checksFor({ title: 'Deploy to production' }), updated_at: new Date(start).toISOString(), handoff_history: [{ fromAgent: 'Rani', toAgent: 'Bima', timestamp: new Date(start).toISOString(), status: 'delivered' }] });
  const r = room(t);
  const memory = new Map();
  const at = (ms, quiet = ms) => check(r, { quietSince: () => quiet, memory, now: start + ms });
  assert.equal(at(10_000).length, 0);
  assert.equal(at(REMIND_AFTER_MS, null).length, 0, 'still working');
  const first = at(REMIND_AFTER_MS);
  assert.equal(first[0].kind, 'remind');
  assert.equal(first[0].agent.name, 'Bima');
  assert.match(first[0].text, /tasks_check: ticket "KOP-S1-01", check "qa"/);
  assert.equal(at(REMIND_AFTER_MS + 1000).length, 0, 'not twice');
  assert.equal(at(REMIND_AFTER_MS + REPORT_AFTER_MS)[0].kind, 'report');
  t.blocked_reason = 'x';
  assert.equal(at(10 * REPORT_AFTER_MS).length, 0);
  t.blocked_reason = null;
  r.approvals = [{ status: 'pending', agentId: 'qa' }];
  memory.clear();
  assert.equal(at(REMIND_AFTER_MS).length, 0, 'waits for the user, not stalled');
});

test('a ticket that had gone quiet is watched again once an agent writes about it', () => {
  const { updateTask } = require('../electron/orchestration/shared-context.cjs');
  const dev = { id: 'd', name: 'Dewi', role: 'developer' };
  const quiet = () => ({ id: 't', ticket_id: 'KS-1', status: 'in-progress', assigned_agent_id: 'd', notes: [], stalled_at: 'x', blocked_reason: 'Dewi stopped.' });
  const told = updateTask({ agents: [dev], tasks: [] }, quiet(), { note: 'Fixed and tested.' }, dev);
  assert.equal(told.ok, true, told.error);
  assert.equal(told.task.stalled_at, null);
  assert.equal(told.task.blocked_reason, null);
  const stuck = updateTask({ agents: [dev], tasks: [] }, quiet(), { blocked_reason: 'Needs a login.' }, dev);
  assert.equal(stuck.task.stalled_at, null);
  assert.equal(stuck.task.blocked_reason, 'Needs a login.');
});

test('a ticket with two checks goes on to the second checker, then back to its maker', () => {
  const { holderOf } = require('../electron/orchestration/stall-watch.cjs');
  const agents = [
    { id: 'm', name: 'Rani', role: 'growth marketing' },
    { id: 'l', name: 'Sinta', role: 'legal' },
    { id: 'b', name: 'Tari', role: 'brand design' },
  ];
  const t = { id: 't', ticket_id: 'KS-1', status: 'in-progress', assigned_agent_id: 'm', maker_agent_id: 'm', checks: d.checksFor({ title: 'Kampanye iklan' }), handoff_history: [{ fromAgent: 'Rani', toAgent: 'Sinta', timestamp: '2026-12-29T00:00:00Z', status: 'delivered' }] };
  const r = { agents, tasks: [t] };
  assert.equal(holderOf(r, t).name, 'Sinta');
  assert.equal(d.recordCheck(r, t, { check: 'claims', verdict: 'pass', evidence: ['harga.csv'] }, agents[1], '2026-12-29T00:01:00Z').ok, true);
  const next = d.afterPass(r, t, agents[1]);
  assert.equal(next.agent.name, 'Tari');
  assert.match(next.text, /check "brand"/);
  assert.equal(holderOf(r, t).name, 'Tari', 'the watch follows the ticket');
  d.recordCheck(r, t, { check: 'brand', verdict: 'pass', evidence: ['panduan.md'] }, agents[2], '2026-12-29T00:02:00Z');
  const done = d.afterPass(r, t, agents[2]);
  assert.equal(done.agent.name, 'Rani');
  assert.equal(done.onlyIfRunning, true);
  const alone = { ...t, checks: d.checksFor({ title: 'Kampanye iklan' }) };
  assert.match(d.afterPass({ agents: agents.slice(0, 1) }, alone, null).user, /Nobody on the team/);
});
