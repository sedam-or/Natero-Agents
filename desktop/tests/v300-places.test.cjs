'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const at = (day) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;
const agents = [{ id: 'lead', name: 'Lead' }, { id: 'be', name: 'Backend' }];
const task = (n, status, extra = {}) => ({ id: `t${n}`, ticket_id: `T-0${n}`, title: `Task ${n}`, status, updated_at: at(20), ...extra });
const room = (extra = {}) => ({ agents, tasks: [], ...extra });

test('one list holds every kind of decision, most urgent and longest waiting first', async () => {
  const { decisions } = await import('../src/utils/decisions.ts');
  const full = room({
    approvals: [
      { id: 'p1', status: 'pending', agent_name: 'Backend', action: 'deploy', target: 'site', reason: '', created_at: at(9) },
      { id: 'p2', status: 'approved', agent_name: 'Backend', action: 'x', target: 'y', created_at: at(1) },
      { id: 'p3', status: 'pending', agent_name: 'Lead', action: 'a', target: 'b', reason: 'why', created_at: at(2), details: { tool: 'send', connection: 'mail', args: '{"to":"a"}' } },
    ],
    tasks: [
      task(1, 'review'),
      task(2, 'done'),
      task(3, 'in-progress', { blocked_reason: 'Backend has been silent' }),
      task(4, 'review', { checks: [{ id: 'qa', status: 'failed', note: 'test fails', at: at(5) }] }),
      task(5, 'todo', { needs_decision: true, decision_prompt: 'Which price?' }),
    ],
    executive_reports: [{ id: 'r1', status: 'pending', verdict: 'needs_human_decision', title: 'Price', decisions_needed: ['Pick one'], executive_summary: '', created_at: at(6) }],
    milestones: [
      { id: 'm1', code: 'M1', title: 'Launch', objective: '', status: 'proposed', proposed_tasks: [{}], created_at: at(7) },
      { id: 'm2', code: 'M2', title: 'Fix', status: 'ready_for_review', updated_at: at(8) },
    ],
    memory_proposals: [{ created_at: at(12) }, { created_at: at(11) }],
  });
  const list = decisions(full, {
    activity: { lead: 'needs-you', be: 'quota' },
    unmerged: ['T-02'],
    interrupted: [{ runId: 'run1', ticketId: 'T-03', agentName: 'Backend', reason: 'Natero closed', lastAt: at(3), uncertain: [] }],
    failedMessages: [{ id: 'msg1', agentId: 'gone', text: 'x'.repeat(300), error: 'No answer.', createdAt: at(4) }],
  });

  assert.deepEqual(
    list.map((d) => d.kind).sort(),
    ['check', 'interrupted', 'memory', 'merge', 'message', 'milestone', 'permission', 'permission', 'plan', 'question', 'quota', 'report', 'review', 'stalled', 'terminal']
  );
  assert.deepEqual(list.map((d) => d.level), [...list.map((d) => d.level)].sort());
  assert.deepEqual(list.slice(0, 3).map((d) => d.id), ['permission:p3', 'interrupted:run1', 'permission:p1']);
  assert.equal(list[0].values, '{"to":"a"}', 'the exact values travel with the card');
  assert.match(list.find((d) => d.kind === 'message').title, /removed agent/);
  assert.ok(!list.some((d) => d.kind === 'review' && d.target === 't4'), 'a failed check is not offered for review');
});

test('the report never calls a ticket with a failed check done, and only shows what is new', async () => {
  const { visitReport } = await import('../src/utils/decisions.ts');
  const r = room({
    tasks: [
      task(1, 'done'),
      task(2, 'done', { checks: [{ id: 'qa', status: 'failed', at: at(21) }] }),
      task(3, 'in-progress', { blocked_reason: 'No answer' }),
      task(4, 'done', { updated_at: at(1) }),
    ],
    executive_reports: [{ id: 'r1', unknowns: ['Visitor number is a guess'], created_at: at(19) }],
  });
  const lines = visitReport(r, at(10), [{ runId: 'run1', ticketId: 'T-03', uncertain: ['publish: site'] }]);
  assert.deepEqual(lines.map((l) => [l.kind, l.evidence.id]), [['done', 't1'], ['problem', 't2'], ['problem', 't3'], ['unknown', 'run1'], ['unknown', 'r1']]);
  assert.equal(visitReport(r, at(30)).length, 0);
});

test('four empty states are told apart', async () => {
  const { emptyReason } = await import('../src/utils/decisions.ts');
  assert.equal(emptyReason(room(), 0, []), 'newProject');
  assert.equal(emptyReason(room({ tasks: [task(1, 'todo')] }), 1, []), 'noReport');
  assert.equal(emptyReason(room({ tasks: [task(1, 'done')] }), 0, []), 'idle');
  assert.equal(emptyReason(room({ tasks: [task(1, 'done')] }), 2, []), 'noDecisions');
});

test('the eight divisions show their open work and what needs attention', async () => {
  const { divisionStates } = await import('../src/utils/decisions.ts');
  const { view } = require('../electron/orchestration/divisions.cjs');
  const team = [{ id: 'lead', name: 'Lead', role: 'CEO', coordinator: true }, { id: 'be', name: 'Dewi', role: 'Backend Engineer' }, { id: 'mk', name: 'Rani', role: 'Growth Marketer' }];
  const states = divisionStates(
    { agents: team, tasks: [task(1, 'in-progress', { assigned_agent_id: 'be' }), task(2, 'review', { division: 'gtm' }), task(3, 'done', { assigned_agent_id: 'be' }), task(4, 'todo', { title: 'Privacy notice' })] },
    view(),
    { be: 'working', mk: 'quota' }
  );
  assert.equal(states.length, 8);
  const by = Object.fromEntries(states.map((d) => [d.id, [d.state, d.open, d.group]]));
  assert.deepEqual(by.engineering, ['working', 1, 'technical']);
  assert.deepEqual(by.gtm, ['attention', 1, 'business']);
  assert.deepEqual(by.legal, ['open', 1, 'business']);
  assert.deepEqual(by.support, ['quiet', 0, 'business']);
});

test('a ticket is merged only after approval, and never with a failed check', () => {
  const { mergeRefusal } = require('../electron/orchestration/divisions.cjs');
  assert.match(mergeRefusal(undefined), /no longer/);
  assert.match(mergeRefusal(task(1, 'review')), /Approve/);
  assert.match(mergeRefusal(task(1, 'done', { checks: [{ id: 'qa', status: 'failed' }] })), /QA test/);
  assert.equal(mergeRefusal(task(1, 'done', { checks: [{ id: 'qa', status: 'passed' }] })), null);
});

test('divisions have limits that code enforces, and actions call for checks', () => {
  const d = require('../electron/orchestration/divisions.cjs');
  const rani = { name: 'Rani', role: 'growth marketing' };
  const dewi = { name: 'Dewi', role: 'fullstack developer' };
  const payments = { name: 'Eka', role: 'payment engineer' };
  assert.match(d.codeRefusal(rani, ['materi/a.md', 'src/app.js']), /src\/app\.js/);
  assert.equal(d.codeRefusal(rani, ['materi/a.md', 'poster/januari.html', 'data/x.csv']), null);
  assert.equal(d.codeRefusal(dewi, ['src/app.js']), null);
  assert.equal(d.codeRefusal(payments, ['src/pay.ts']), null, 'a role that builds software may write it');
  assert.equal(d.codeRefusal({ ...rani, coordinator: true }, ['src/app.js']), null);
  assert.match(d.toolRefusal(dewi, 'meta_ads__list_campaigns'), /advertising/);
  assert.match(d.toolRefusal(dewi, 'custom-iklan__create'), /advertising/);
  assert.equal(d.toolRefusal(dewi, 'github__list_reads'), null);
  assert.equal(d.toolRefusal(rani, 'meta_ads__create_campaign'), null);
  const ticket = { checks: [{ id: 'brand', status: 'passed' }] };
  assert.deepEqual(d.addChecksForAction(ticket, 'custom-iklan__create_campaign'), ['claims']);
  assert.deepEqual(d.addChecksForAction(ticket, 'mail__send_newsletter'), ['privacy']);
  assert.deepEqual(d.addChecksForAction(ticket, 'mail__send_newsletter'), []);
  assert.deepEqual(d.addChecksForAction({}, 'stripe__refund_payment'), ['qa', 'security']);
  assert.deepEqual(d.addChecksForAction({}, 'repo__list_files'), []);
});

test('a ticket folder is recognized as one', () => {
  const path = require('node:path');
  const { ticketOfFolder } = require('../electron/orchestration/worktree-manager.cjs');
  const repo = path.resolve('project');
  assert.equal(ticketOfFolder(repo, path.join(repo, '.worktrees', 'KS-S1-01')), 'KS-S1-01');
  assert.equal(ticketOfFolder(repo, path.join(repo, '.worktrees', 'KS-S1-01', 'src')), 'KS-S1-01');
  assert.equal(ticketOfFolder(repo, repo), null);
  assert.equal(ticketOfFolder(repo, path.join(repo, '.worktrees')), null);
  assert.equal(ticketOfFolder(repo, path.resolve('other')), null);
});
