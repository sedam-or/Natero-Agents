'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildNateroSystemContext,
  extractBlueprintFromText,
  validateBlueprint,
  generateArchitectureMermaid,
  resolveSafeMermaid,
  buildExecutiveSummary,
  applyBlueprintToRoom,
  compileScopedAgentPrompt,
} = require('../electron/architect/system-context.cjs');

const BASE_ROOM = {
  id: 'room-1',
  name: 'Natero Demo',
  workspace_path: '/tmp/natero-demo',
  agents: [
    {
      id: 'ag-lead',
      name: 'Lead',
      role: 'coordinator',
      provider: 'antigravity',
      model: null,
      coordinator: true,
      memory_mode: 'read-write',
      memory_notes: [],
      custom_system_prompt: 'Coordinate the team.',
      capacities: { capabilities: ['spawn_agents', 'coordinator'], skills: [], toolkits: [], connections: [], unlimited: true },
      last_session_id: 'sess-keep-me-123',
      auto_resume: true,
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
    },
  ],
  shared_memory: [{ id: 'm1', key: 'stack', content: 'Electron + React', tags: [] }],
  tasks: [],
  mail: [],
};

const SAMPLE_BLUEPRINT = {
  schemaVersion: 1,
  summary: '3-agent diverse dev & QA squad',
  executive_summary: {
    goal: 'Build and verify desktop features with cross-model QA.',
    total_agents: 3,
    wings: ['executive', 'development', 'qa'],
    harnesses: ['antigravity', 'opencode', 'kilocode'],
    diversity_check: 'diverse',
    risks_and_guardrails: ['Lead is read-only', 'QA runs different CLI from Dev'],
    estimated_flow: 'Lead -> Frontend -> QA -> Lead',
  },
  relations: [
    { from: 'Lead', to: 'Frontend', kind: 'delegate', label: 'Build UI' },
    { from: 'Frontend', to: 'QA', kind: 'review', label: 'Verify tests' },
  ],
  agents: [
    {
      action: 'update',
      name: 'Lead',
      role: 'coordinator',
      provider: 'antigravity',
      model: 'gemini-3-pro',
      reasoning_effort: 'high',
      coordinator: true,
      memory_mode: 'read-write',
      system_prompt: 'Act as executive coordinator.',
      capabilities: ['spawn_agents', 'coordinator', 'fs_read', 'mcp'],
      scope: {
        wing: 'executive',
        access: 'read-only',
        allowedPaths: ['docs/**', 'README.md'],
        deniedPaths: ['.env*', '**/*.key'],
        rules: ['Never push directly to main'],
        noCodeEdit: true,
      },
      launch_immediately: true,
    },
    {
      action: 'create',
      name: 'Frontend',
      role: 'frontend',
      provider: 'opencode',
      model: 'deepseek-v4.1-flash-free',
      coordinator: false,
      memory_mode: 'read-write',
      system_prompt: 'Ship crisp React UI.',
      capabilities: ['fs_read', 'fs_write', 'shell', 'mcp'],
      scope: {
        wing: 'development',
        access: 'read-write',
        allowedPaths: ['desktop/src/**'],
        deniedPaths: ['.env*', 'infra/secrets/**'],
        rules: ['Run tsc before handoff'],
        noCodeEdit: false,
      },
      launch_immediately: false,
    },
    {
      action: 'create',
      name: 'QA',
      role: 'qa',
      provider: 'kilocode',
      model: 'flint-latest:free',
      coordinator: false,
      memory_mode: 'read-write',
      system_prompt: 'Audit diffs skeptically.',
      capabilities: ['fs_read', 'shell', 'mcp'],
      scope: {
        wing: 'qa',
        access: 'read-write',
        allowedPaths: ['desktop/tests/**'],
        deniedPaths: ['.env*'],
        rules: ['Report concrete regressions'],
        noCodeEdit: false,
      },
      launch_immediately: false,
    },
  ],
  shared_memory: [
    { key: 'conventions', content: 'Use TypeScript strict mode.', tags: ['ts'] },
  ],
  tasks: [
    { title: 'Review architecture proposal', description: 'Check wing boundaries.', assign_to: 'Lead' },
  ],
};

test('buildNateroSystemContext injects MCP rules, roster, diversity policy, and never leaks secrets', () => {
  process.env.FAKE_API_SECRET_TEST = 'TOP_SECRET_SHOULD_NOT_LEAK';
  const ctx = buildNateroSystemContext({
    room: BASE_ROOM,
    detectedClis: { antigravity: '/usr/bin/agy', kilocode: '/usr/bin/kilo', opencode: null },
    existingAgents: BASE_ROOM.agents,
    autoApply: false,
  });
  delete process.env.FAKE_API_SECRET_TEST;

  assert.match(ctx, /blueprint_preview/);
  assert.match(ctx, /agents_list/);
  assert.match(ctx, /MANDATORY Proposal-First/);
  assert.match(ctx, /Natero Demo/);
  assert.match(ctx, /\/tmp\/natero-demo/);
  assert.match(ctx, /antigravity \(agy\)/);
  assert.match(ctx, /kilocode \(kilo\)/);
  assert.match(ctx, /author\.provider !== reviewer\.provider/);
  assert.equal(ctx.includes('TOP_SECRET_SHOULD_NOT_LEAK'), false);
});

test('extractBlueprintFromText extracts fenced natero-blueprint from noisy ANSI output', () => {
  const noisy = [
    '\x1b[32mThinking...\x1b[0m',
    'Here is my executive summary for your squad.',
    '```natero-blueprint',
    JSON.stringify(SAMPLE_BLUEPRINT, null, 2),
    '```',
    '\x1b[34mDone!\x1b[0m',
  ].join('\n');

  const res = extractBlueprintFromText(noisy);
  assert.equal(res.ok, true);
  assert.equal(res.sourceTag, 'natero-blueprint');
  assert.equal(res.value.agents.length, 3);
});

test('validateBlueprint fails closed on path traversal, invalid provider, duplicates, and dangling edges', () => {
  const badPath = structuredClone(SAMPLE_BLUEPRINT);
  badPath.agents[1].scope.allowedPaths = ['../outside/**'];
  assert.equal(validateBlueprint(badPath).ok, false);

  const absPath = structuredClone(SAMPLE_BLUEPRINT);
  absPath.agents[1].scope.deniedPaths = ['/etc/passwd'];
  assert.equal(validateBlueprint(absPath).ok, false);

  const winAbs = structuredClone(SAMPLE_BLUEPRINT);
  winAbs.agents[1].scope.allowedPaths = ['C:\\Windows\\System32'];
  assert.equal(validateBlueprint(winAbs).ok, false);

  const badProvider = structuredClone(SAMPLE_BLUEPRINT);
  badProvider.agents[1].provider = 'unknown-cli-xyz';
  assert.equal(validateBlueprint(badProvider).ok, false);

  const dupName = structuredClone(SAMPLE_BLUEPRINT);
  dupName.agents[2].name = 'frontend';
  assert.equal(validateBlueprint(dupName).ok, false);

  const badRel = structuredClone(SAMPLE_BLUEPRINT);
  badRel.relations.push({ from: 'Lead', to: 'Ghost', kind: 'delegate' });
  assert.equal(validateBlueprint(badRel).ok, false);
});

test('buildExecutiveSummary and generateArchitectureMermaid compute accurate stats & reject unsafe Mermaid', () => {
  const v = validateBlueprint(SAMPLE_BLUEPRINT, { existingAgents: BASE_ROOM.agents });
  assert.equal(v.ok, true);

  const summary = buildExecutiveSummary(v.value, BASE_ROOM.agents);
  assert.equal(summary.totalAgents, 3);
  assert.equal(summary.createCount, 2);
  assert.equal(summary.updateCount, 1);
  assert.equal(summary.readOnlyCount, 1);
  assert.equal(summary.readWriteCount, 2);
  assert.equal(summary.diversityCheck, 'diverse');
  assert.deepEqual(summary.wings.sort(), ['development', 'executive', 'qa']);

  const mermaid = generateArchitectureMermaid(v.value);
  assert.match(mermaid, /^flowchart LR/);
  assert.match(mermaid, /antigravity/);
  assert.match(mermaid, /opencode/);
  assert.match(mermaid, /kilocode/);

  // Unsafe Mermaid in blueprint must be discarded in favor of sanitized generated fallback
  const unsafeBp = structuredClone(v.value);
  unsafeBp.architecture_mermaid = 'flowchart LR\n  A-->B\n  click A href "javascript:alert(1)"';
  const resolved = resolveSafeMermaid(unsafeBp);
  assert.equal(resolved.sourceType, 'generated');
  assert.equal(resolved.mermaidSafe.includes('javascript:'), false);

  // Single-provider warning triggers when all agents share same harness
  const singleProv = structuredClone(SAMPLE_BLUEPRINT);
  singleProv.agents.forEach((a) => { a.provider = 'antigravity'; });
  const sv = validateBlueprint(singleProv, { existingAgents: BASE_ROOM.agents });
  const sSummary = buildExecutiveSummary(sv.value, BASE_ROOM.agents);
  assert.equal(sSummary.diversityCheck, 'single-provider-warning');
  assert.ok(sSummary.risksAndGuardrails.some((r) => /Single-provider/i.test(r)));
});

test('applyBlueprintToRoom refuses without approved=true and preserves last_session_id on update', () => {
  const denied = applyBlueprintToRoom(BASE_ROOM, SAMPLE_BLUEPRINT, {});
  assert.equal(denied.ok, false);
  assert.match(denied.error, /Approval gate/i);

  const applied = applyBlueprintToRoom(BASE_ROOM, SAMPLE_BLUEPRINT, { approved: true });
  assert.equal(applied.ok, true);
  assert.deepEqual(applied.diffSummary.created.sort(), ['Frontend', 'QA']);
  assert.deepEqual(applied.diffSummary.updated, ['Lead']);
  assert.equal(applied.diffSummary.memoryAdded, 1);
  assert.equal(applied.diffSummary.tasksAdded, 1);

  const lead = applied.room.agents.find((a) => a.name === 'Lead');
  assert.equal(lead.last_session_id, 'sess-keep-me-123');
  assert.equal(lead.scope.access, 'read-only');
  assert.deepEqual(lead.scope.deniedPaths, ['.env*', '**/*.key']);

  // Idempotent second apply should not duplicate memory or tasks
  const again = applyBlueprintToRoom(applied.room, SAMPLE_BLUEPRINT, { approved: true });
  assert.equal(again.ok, true);
  assert.equal(again.diffSummary.memoryAdded, 0);
  assert.equal(again.diffSummary.tasksAdded, 0);
});

test('compileScopedAgentPrompt wraps minimal prompt with scope guardrails and MCP tools', () => {
  const applied = applyBlueprintToRoom(BASE_ROOM, SAMPLE_BLUEPRINT, { approved: true });
  const lead = applied.room.agents.find((a) => a.name === 'Lead');
  const prompt = compileScopedAgentPrompt(applied.room, lead);

  assert.match(prompt, /Act as executive coordinator/);
  assert.match(prompt, /Scope & Guardrails/);
  assert.match(prompt, /Access: read-only \(no code edits allowed\)/);
  assert.match(prompt, /Allowed Paths: docs\/\*\*, README\.md/);
  assert.match(prompt, /Denied Paths: \.env\*, \*\*\/\*\.key/);
  assert.match(prompt, /blueprint_preview/);
});

test('extractBlueprintFromText handles TUI box borders, unfenced JSON, smart quotes, trailing commas & wrapped lines', () => {
  const tuiScraped = [
    '│ Ringkasan Eksekutif',
    '│ Here is your blueprint (fences stripped by Ink TUI):',
    '│ {',
    '│   “schemaVersion”: 1,',
    '│   "summary": "Boxed squad",',
    '│   "agents": [',
    '│     { "action": "create", "name": "Dev", "role": "frontend", "provider": "opencode", "system_prompt": "Ship UI", "capabilities": ["mcp"], "scope": { "wing": "development", "access": "read-write", "allowedPaths": ["desktop/src/**"], "deniedPaths": [".env*"], "rules": [], }, },',
    '│   ],',
    '│ }',
  ].join('\n');

  const res = extractBlueprintFromText(tuiScraped);
  assert.equal(res.ok, true);
  assert.equal(res.value.agents[0].name, 'Dev');

  // Unterminated fence clipped by viewport
  const unterminated = '```natero-blueprint\n' + JSON.stringify(SAMPLE_BLUEPRINT);
  const res2 = extractBlueprintFromText(unterminated);
  assert.equal(res2.ok, true);
  assert.equal(res2.value.agents.length, 3);

  // Proposal context prefers blueprint_propose tool
  const ctx = buildNateroSystemContext({
    room: BASE_ROOM,
    detectedClis: { antigravity: '/usr/bin/agy' },
    proposalFilePath: '/tmp/prop.json',
  });
  assert.match(ctx, /blueprint_propose/);
  assert.match(ctx, /\/tmp\/prop\.json/);
});

test('an agent without a wing is placed by its role', () => {
  const agent = (name, role, extra = {}) => ({ action: 'create', name, role, provider: 'antigravity', system_prompt: 'x', ...extra });
  const res = validateBlueprint({
    schemaVersion: 1,
    summary: 'T',
    agents: [
      agent('Lead', 'orchestrator', { coordinator: true }),
      agent('Backend Engineer', 'backend'),
      agent('QA Engineer', 'qa'),
      agent('Ops', 'devops', { scope: { wing: 'custom' } }),
    ],
    relations: [],
  });
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.deepEqual(res.value.agents.map((a) => a.scope.wing), ['executive', 'development', 'qa', 'custom']);
});

test('proposed tasks can wait for earlier ones, and nothing else', () => {
  const agents = [{ action: 'create', name: 'Dev', role: 'backend', provider: 'antigravity', system_prompt: 'x' }];
  const plan = (tasks) => ({ schemaVersion: 1, summary: 'T', agents, tasks });
  const good = plan([{ title: 'Build' }, { title: 'Test', depends_on: ['build'] }]);
  const applied = applyBlueprintToRoom({ ...BASE_ROOM, agents: [] }, good, { approved: true });
  assert.equal(applied.ok, true, applied.error);
  const [build, check] = applied.room.tasks;
  assert.deepEqual(check.depends_on, [build.id]);
  assert.equal(validateBlueprint(plan([{ title: 'Test', depends_on: ['Build'] }, { title: 'Build' }])).ok, false);
  assert.equal(validateBlueprint(plan([{ title: 'Test', depends_on: ['Test'] }])).ok, false);
});
