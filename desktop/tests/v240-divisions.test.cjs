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
