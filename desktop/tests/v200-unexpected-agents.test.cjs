'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const fw = require('../electron/security/boundary-firewall.cjs');
const risk = require('../electron/orchestration/risk-analyzer.cjs');

test('U-01: parseFuzzyAgentOutput recovers fenced/prose JSON & handles pure prose gracefully', () => {
  const proseWithFence = 'Sure! Here is your plan:\n```json\n{"agents":[{"name":"Dev","role":"backend"}]}\n```\nHope this helps!';
  const r1 = fw.parseFuzzyAgentOutput(proseWithFence);
  assert.equal(r1.ok, true);
  assert.equal(r1.mode, 'fenced-json');
  assert.equal(r1.data.agents[0].name, 'Dev');

  const inlineProse = 'Thinking... done. {"summary":"ok","count":2} That is all.';
  const r2 = fw.parseFuzzyAgentOutput(inlineProse);
  assert.equal(r2.ok, true);
  assert.equal(r2.mode, 'prose-extracted-json');
  assert.equal(r2.data.count, 2);

  const pureProse = 'I decided not to return JSON because I felt creative today.';
  const r3 = fw.parseFuzzyAgentOutput(pureProse);
  assert.equal(r3.ok, false);
  assert.match(r3.fallbackReason, /unstructured prose/i);
});

test('U-04: evaluateHandoffBreaker stops self-loops, A<->B ping-pong, and exhausted stepBudget', () => {
  const selfLoop = fw.evaluateHandoffBreaker({ history: [], fromAgent: 'Dev', toAgent: 'dev' });
  assert.equal(selfLoop.tripped, true);
  assert.equal(selfLoop.code, 'SELF_HANDOFF_LOOP');

  const pingPong = fw.evaluateHandoffBreaker({
    history: [
      { from: 'Writer', to: 'Critic' },
      { from: 'Critic', to: 'Writer' },
      { from: 'Writer', to: 'Critic' },
    ],
    fromAgent: 'Critic',
    toAgent: 'Writer',
    maxCycles: 4,
    stepBudget: 12,
  });
  assert.equal(pingPong.tripped, true);
  assert.equal(pingPong.code, 'PING_PONG_CYCLE');
  assert.ok(pingPong.escalationSummary.split('\n').length <= 10);

  const budgetOut = fw.evaluateHandoffBreaker({
    history: Array.from({ length: 5 }, (_, i) => ({ from: `A${i}`, to: `B${i}` })),
    fromAgent: 'A5',
    toAgent: 'B5',
    maxCycles: 10,
    stepBudget: 5,
  });
  assert.equal(budgetOut.tripped, true);
  assert.equal(budgetOut.code, 'STEP_BUDGET_EXHAUSTED');
});

test('U-09 & U-10 & X-01: boundary firewall blocks traversal in ALL modes, enforces Tier C strict vs advisory', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-fw-'));
  try {
    // Traversal blocked even when firewall mode is 'off'
    const trav = fw.evaluatePathAccess({ filePath: '../../etc/passwd', workspaceRoot: ws, mode: 'off' });
    assert.equal(trav.allowed, false);
    assert.equal(trav.matchedRule, 'PATH_TRAVERSAL');

    // Null byte blocked
    const nb = fw.evaluatePathAccess({ filePath: 'src/index.ts\0.png', workspaceRoot: ws, mode: 'advisory' });
    assert.equal(nb.allowed, false);
    assert.equal(nb.matchedRule, 'NULL_BYTE');

    // Tier C strict blocks .env and apps/api/**
    const envBlock = fw.evaluatePathAccess({ filePath: '.env.local', workspaceRoot: ws, mode: 'strict', dataTier: 'C' });
    assert.equal(envBlock.allowed, false);
    assert.equal(envBlock.action, 'block');

    const apiBlock = fw.evaluatePathAccess({ filePath: 'apps/api/billing.ts', workspaceRoot: ws, mode: 'strict', dataTier: 'C' });
    assert.equal(apiBlock.allowed, false);

    // Tier C allowed on public landing path
    const pubOk = fw.evaluatePathAccess({
      filePath: 'apps/landing/hero.tsx',
      workspaceRoot: ws,
      mode: 'strict',
      dataTier: 'C',
      allowedPaths: ['apps/landing/**'],
    });
    assert.equal(pubOk.allowed, true);
    assert.equal(pubOk.action, 'allow');

    // Advisory mode warns without blocking creative edits
    const advWarn = fw.evaluatePathAccess({
      filePath: 'docs/notes.md',
      workspaceRoot: ws,
      mode: 'advisory',
      dataTier: 'A',
      allowedPaths: ['src/**'],
    });
    assert.equal(advWarn.allowed, true);
    assert.equal(advWarn.action, 'warn');
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('X-02: scrubEnvForAgent strips secrets for Tier C while keeping Natero control vars & hooks.json valid', () => {
  const scrubbed = fw.scrubEnvForAgent(
    {
      PATH: '/usr/bin',
      HOME: '/home/dev',
      NATERO_AGENT_TOKEN: 'session-tok',
      NATERO_ROOM_ID: 'room-1',
      OPENAI_API_KEY: 'dummy-test-key',
      DATABASE_URL: 'postgres://localhost/testdb',
      JIRA_API_TOKEN: 'dummy-test-token',
      SUPABASE_SECRET: 'dummy-test-secret',
    },
    { dataTier: 'C' }
  );
  assert.equal(scrubbed.PATH, '/usr/bin');
  assert.equal(scrubbed.NATERO_ROOM_ID, 'room-1');
  assert.equal(scrubbed.OPENAI_API_KEY, undefined);
  assert.equal(scrubbed.DATABASE_URL, undefined);
  assert.equal(scrubbed.JIRA_API_TOKEN, undefined);
  assert.equal(scrubbed.SUPABASE_SECRET, undefined);

  const hooks = fw.buildPreToolUseHooks({
    agents: [{ id: 'landing-ic', provider: 'freebuff', dataTier: 'C' }],
    firewallMode: 'strict',
  });
  assert.equal(hooks.firewallMode, 'strict');
  assert.equal(hooks.hooks.PreToolUse.length, 2);
});

test('S-01..S-06: Honest Risk Analyzer detects non-ZDR exposure, RAM concurrency cap, missing CLIs, and firewall off', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-risk-'));
  fs.writeFileSync(path.join(ws, '.env'), 'SECRET=demo\n');
  fs.mkdirSync(path.join(ws, 'backend'), { recursive: true });
  try {
    const manyAgents = Array.from({ length: 12 }, (_, i) => ({
      id: `ag-${i}`,
      name: `Agent-${i}`,
      role: i === 0 ? 'lead' : 'dev',
      provider: i === 1 ? 'freebuff' : i === 2 ? 'cline' : 'opencode',
    }));
    const report = risk.analyzeSetupRisks({
      workspacePath: ws,
      agents: manyAgents,
      detectedClis: [{ id: 'opencode', installed: true }, { id: 'freebuff', installed: true }],
      totalMemoryBytes: 16 * 1024 ** 3,
      firewallMode: 'off',
      useWorktrees: false,
    });
    assert.equal(report.ok, true);
    assert.equal(report.capabilities.hasDotEnv, true);
    assert.equal(report.summary.recommendedActivePool, 6);
    assert.ok(report.risks.some((r) => r.id === 'risk-non-zdr-exposure' && r.severity === 'high'));
    assert.ok(report.risks.some((r) => r.id === 'risk-ram-concurrency'));
    assert.ok(report.risks.some((r) => r.id === 'risk-missing-clis'));
    assert.ok(report.risks.some((r) => r.id === 'risk-firewall-off'));
    assert.ok(report.risks.some((r) => r.id === 'risk-overlapping-writes'));
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});
