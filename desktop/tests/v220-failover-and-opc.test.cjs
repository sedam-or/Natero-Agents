'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const catalog = require('../electron/cli/catalog.cjs');
const failover = require('../electron/cli/model-failover-router.cjs');
const metrics = require('../electron/insights/metrics-engine.cjs');
const toolHub = require('../electron/integrations/tool-hub.cjs');
const sdlc = require('../electron/engineering/sdlc-inspector.cjs');
const obsidian = require('../electron/knowledge/obsidian-sync.cjs');
const doctor = require('../electron/diagnostics/doctor-engine.cjs');

test('TC-V22-01..02: CommandCode CLI catalog support and compatible Node >= 22.22.2 resolver', () => {
  const spec = catalog.getCliSpec('commandcode');
  assert.ok(spec);
  assert.equal(spec.bin, 'cmd');
  assert.equal(catalog.getCliSpec('cmd').id, 'commandcode');
  assert.equal(spec.modelFlag, '-m');
  assert.equal(spec.effortFlag, '--effort');
  assert.equal(spec.supportsLocalOnly, true);

  const picked = catalog.pickQuotaFailoverCli('antigravity', ['antigravity', 'commandcode', 'opencode']);
  assert.equal(picked.ok, true);
  assert.equal(picked.value.id, 'commandcode');

  const nodeInfo = failover.resolveCompatibleNodeBin({ minMajor: 22, minMinor: 22, minPatch: 2 });
  assert.equal(typeof nodeInfo.ok, 'boolean');
  if (nodeInfo.ok) {
    assert.ok(nodeInfo.binPath);
    assert.match(nodeInfo.version, /^v\d+\.\d+\.\d+/);
  }
});

test('TC-V22-03..08: Failover circuit breaker statechart, Nygard jitter, Tier firewall, canary mutex & warm handoff', () => {
  // Precedence: AUTH > QUOTA > OVERLOAD > RATE_LIMIT
  const authMatch = failover.classifyPtyFailureChunk('\x1b[31mError 429 then 401 Unauthorized invalid_api_key\x1b[0m');
  assert.equal(authMatch.signal, 'AUTH');
  assert.equal(authMatch.retryable, false);

  const quotaMatch = failover.classifyPtyFailureChunk('Usage limit reached: insufficient_quota on account');
  assert.equal(quotaMatch.signal, 'QUOTA');

  const rlMatch = failover.classifyPtyFailureChunk('HTTP 429 Too Many Requests retry-after: 18');
  assert.equal(rlMatch.signal, 'RATE_LIMIT');
  assert.equal(rlMatch.retryAfterSec, 18);

  // Nygard decorrelated jitter bounds across 200 samples
  for (let i = 0; i < 200; i++) {
    const ms = failover.computeCooldownMs({ signal: 'RATE_LIMIT', prevMs: 2000, retryAfterSec: 0, attempt: i % 5 });
    assert.ok(Number.isFinite(ms) && ms >= 1000 && ms <= 60_000, `out of bounds: ${ms}`);
  }
  const hinted = failover.computeCooldownMs({ signal: 'RATE_LIMIT', prevMs: 1000, retryAfterSec: 45 });
  assert.ok(hinted >= 45_000);

  // Data-Tier Firewall: Tier-A agent MUST NEVER downgrade to Tier-C Freebuff!
  const tierTest = failover.selectNextSafeFailoverRoute(
    [
      { routeKey: 'cmd:a:ds', provider: 'commandcode', dataTier: 'A', state: 'OPEN_COOLDOWN' },
      { routeKey: 'freebuff:pub:ds', provider: 'freebuff', dataTier: 'C', state: 'CLOSED' },
    ],
    { agentDataTier: 'A', currentRouteKey: 'cmd:a:ds' }
  );
  assert.equal(tierTest.ok, false);
  assert.equal(tierTest.exhaustedAll, true);

  // Stateful circuit breaker + single-flight canary mutex
  let fakeNow = 1_000_000;
  const router = failover.createFailoverRouter({
    nowFn: () => fakeNow,
    initialRoutes: [
      { routeKey: 'cmd:1:ds', provider: 'commandcode', dataTier: 'A' },
      { routeKey: 'opencode:1:ds', provider: 'opencode', dataTier: 'A' },
    ],
  });

  // Single 429 -> DEGRADED -> 3 OK -> CLOSED
  router.recordFailure('cmd:1:ds', { signal: 'RATE_LIMIT' });
  let snap = router.getSnapshot().routes;
  assert.equal(snap.find((r) => r.key === 'cmd:1:ds').state, 'DEGRADED');
  router.recordSuccess('cmd:1:ds', 200);
  router.recordSuccess('cmd:1:ds', 220);
  router.recordSuccess('cmd:1:ds', 210);
  snap = router.getSnapshot().routes;
  assert.equal(snap.find((r) => r.key === 'cmd:1:ds').state, 'CLOSED');

  // Hard QUOTA -> OPEN_COOLDOWN; selectRoute fails over cleanly to opencode
  router.recordFailure('cmd:1:ds', { signal: 'QUOTA', retryAfterSec: 120 });
  const nextRoute = router.selectRoute({ agentDataTier: 'A' });
  assert.equal(nextRoute.ok, true);
  assert.equal(nextRoute.routeKey, 'opencode:1:ds');

  // Advance past cooldown -> HALF_OPEN_PROBE single-flight mutex allows EXACTLY 1 lease
  fakeNow += 200_000;
  assert.equal(router.tryAcquireCanaryLease('cmd:1:ds').ok, true);
  assert.equal(router.tryAcquireCanaryLease('cmd:1:ds').ok, false);
  router.releaseCanary('cmd:1:ds', true);
  assert.equal(router.getSnapshot().routes.find((r) => r.key === 'cmd:1:ds').state, 'CLOSED');

  // Warm handoff envelope caps turns & enforces maxHandoffs
  const envOk = failover.buildWarmHandoffEnvelope({
    sessionId: 'ses-1',
    fromProvider: 'commandcode',
    toProvider: 'opencode',
    reason: 'quota_exhausted',
    cwd: '/tmp/repo',
    recentTurns: Array.from({ length: 12 }, (_, i) => `turn-${i}`),
    maxTurns: 6,
    maxHandoffs: 3,
    priorHandoffs: 1,
  });
  assert.equal(envOk.ok, true);
  assert.equal(envOk.envelope.schema, 'natero.handoff/v2');
  assert.equal(envOk.envelope.recentTurns.length, 6);

  const envBlocked = failover.buildWarmHandoffEnvelope({
    sessionId: 'ses-1',
    fromProvider: 'commandcode',
    toProvider: 'opencode',
    reason: 'quota_exhausted',
    cwd: '/tmp/repo',
    maxHandoffs: 3,
    priorHandoffs: 3,
  });
  assert.equal(envBlocked.ok, false);
  assert.equal(envBlocked.code, 'MAX_HANDOFFS_EXCEEDED');
});

test('TC-V22-09..14: OPC Unit Economics, Creative Fatigue, Funnel Leaks, Ads MCP & Propose->Confirm Gate', () => {
  // Zero-denominator safety (no NaN/Infinity)
  const emptyUe = metrics.computeUnitEconomics([]);
  assert.equal(emptyUe.hasPaidData, false);
  assert.equal(emptyUe.mer, null);
  assert.equal(emptyUe.cac, null);
  assert.equal(emptyUe.ltv, null);

  // Full economics + Kaushik attribution drift flag (platform ROAS 5.0 > 1.35 * MER 3.0)
  const t0 = new Date(Date.now() - 86400_000 * 5).toISOString();
  const nowIso = new Date().toISOString();
  const sampleEvents = [
    { id: '1', ts: nowIso, source: 'meta_ads', division: 'business', entity: 'adset-1', metric: 'ad_spend', value: 1000 },
    { id: '2', ts: nowIso, source: 'stripe', division: 'business', entity: 'store', metric: 'revenue', value: 3000 },
    { id: '3', ts: nowIso, source: 'meta_ads', division: 'business', entity: 'adset-1', metric: 'platform_attributed_revenue', value: 5000 },
    { id: '4', ts: nowIso, source: 'stripe', division: 'business', entity: 'store', metric: 'new_customers', value: 25 },
    { id: '5', ts: t0, source: 'meta_ads', division: 'business', entity: 'ugc-hook-03', metric: 'ctr', value: 0.04 },
    { id: '6', ts: nowIso, source: 'meta_ads', division: 'business', entity: 'ugc-hook-03', metric: 'ctr', value: 0.015 },
    { id: '7', ts: nowIso, source: 'meta_ads', division: 'business', entity: 'ugc-hook-03', metric: 'frequency', value: 4.1 },
    { id: '8', ts: t0, source: 'meta_ads', division: 'business', entity: 'ugc-hook-03', metric: 'cpm', value: 12 },
    { id: '9', ts: nowIso, source: 'meta_ads', division: 'business', entity: 'ugc-hook-03', metric: 'cpm', value: 18 },
    { id: '10', ts: nowIso, source: 'ga4', division: 'business', entity: 'site', metric: 'impressions', value: 10000 },
    { id: '11', ts: nowIso, source: 'ga4', division: 'business', entity: 'site', metric: 'clicks', value: 500 },
    { id: '12', ts: nowIso, source: 'ga4', division: 'business', entity: 'site', metric: 'visits', value: 400 },
    { id: '13', ts: nowIso, source: 'posthog', division: 'business', entity: 'app', metric: 'signups', value: 80 },
    { id: '14', ts: nowIso, source: 'posthog', division: 'business', entity: 'app', metric: 'activated', value: 40 },
    { id: '15', ts: nowIso, source: 'stripe', division: 'business', entity: 'app', metric: 'paid', value: 20 },
  ];

  const ue = metrics.computeUnitEconomics(sampleEvents);
  assert.equal(ue.hasPaidData, true);
  assert.equal(ue.mer, 3);
  assert.equal(ue.cac, 40);
  assert.equal(ue.attributionDriftFlag, true);

  const cfiList = metrics.computeCreativeFatigue(sampleEvents);
  const ugc = cfiList.find((c) => c.entity === 'ugc-hook-03');
  assert.ok(ugc, 'Expected ugc-hook-03 creative fatigue entry');
  assert.equal(ugc.needsRefresh, true);
  assert.ok(ugc.cfi > 0.6);

  const funnel = metrics.computeFunnelLeaks(sampleEvents);
  assert.equal(funnel.length, 6);
  const leakSum = funnel.reduce((a, f) => a + f.leakSharePct, 0);
  assert.ok(Math.abs(leakSum - 100) <= 1, `Expected leakSum ~100, got ${leakSum}`);

  // Business MCP connectors exist & reject raw Stripe/Meta secrets
  const defaults = toolHub.buildDefaultTools([]);
  for (const id of ['meta_ads', 'google_ads', 'ga4', 'posthog', 'stripe']) {
    assert.ok(defaults.some((t) => t.id === id), `Missing connector ${id}`);
  }
  assert.equal(toolHub.validateSecretRef(['rk', 'live', 'dummyTestValue12345678'].join('_')).ok, false);
  assert.equal(toolHub.validateSecretRef(['EAAG', 'dummyMetaTokenValue12345678'].join('')).ok, false);

  // Propose -> Confirm gate enforces single-use replay prevention
  const gate = metrics.createMutationGate();
  const prop = gate.propose({
    roomId: 'room-1',
    toolId: 'google_ads',
    action: 'google_ads:mutate_campaign',
    payload: { budgetDelta: 20 },
    estimatedDailyDelta: 20,
    rationale: 'Scale winning search ad group',
  });
  assert.equal(prop.ok, true);
  assert.equal(gate.confirm({ planHash: prop.planHash, confirmToken: 'wrong-tok' }).ok, false);
  const ok1 = gate.confirm({ planHash: prop.planHash, confirmToken: prop.confirmToken });
  assert.equal(ok1.ok, true);
  const replay = gate.confirm({ planHash: prop.planHash, confirmToken: prop.confirmToken });
  assert.equal(replay.ok, false);
  assert.equal(replay.code, 'TOKEN_ALREADY_CONSUMED');
});

test('TC-V22-15..23: Division bulkhead, Obsidian confinement, JSON Canvas 1.0, SDLC git inspector & Doctor self-heal', () => {
  // Division bulkhead isolation
  const filtered = sdlc.filterEngineeringItems({
    agents: [
      { id: 'eng1', name: 'Backend', role: 'backend', division: 'engineering' },
      { id: 'biz1', name: 'Growth', role: 'growth', division: 'business' },
    ],
    tasks: [
      { id: 't1', assigned_agent_id: 'eng1', title: 'Fix API' },
      { id: 't2', assigned_agent_id: 'biz1', title: 'Launch Meta Ads' },
    ],
    mail: [
      { from: 'Backend', to: 'QA', subject: 'PR ready' },
      { from: 'Growth', to: 'CEO', subject: 'CPM spike' },
    ],
  });
  assert.equal(filtered.agents.length, 1);
  assert.equal(filtered.tasks.length, 1);
  assert.equal(filtered.mail.length, 1);

  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-v22-ws-'));
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-v22-vault-'));
  try {
    // Obsidian security confinement
    assert.equal(obsidian.validateVaultPath(path.join(vault, '.obsidian')).ok, false);
    assert.equal(obsidian.resolveVaultSafeFile(vault, '.obsidian/plugins/x.json').ok, false);
    assert.equal(obsidian.resolveVaultSafeFile(vault, '../escape.md').ok, false);

    // Sync + conflict detection + JSON Canvas 1.0 + BM25 fallback search
    const room = {
      name: 'DemoOPC',
      milestones: [{ id: 'm1', code: 'M1', title: 'Launch', status: 'active' }],
      agents: [{ id: 'a1', name: 'Backend', role: 'backend', provider: 'commandcode', division: 'engineering', memory_notes: [] }],
      shared_memory: [{ id: 'n1', key: 'api-contract', content: 'Always use RFC 9457 error responses for fail-closed APIs.', tags: ['api'], updated_at: new Date().toISOString() }],
    };
    const sync1 = obsidian.syncMemoryToVault({ workspaceRoot: ws, vaultPath: vault, room });
    assert.equal(sync1.ok, true);
    assert.equal(sync1.syncedCount, 1);

    // Simulate external human edit in Obsidian -> triggers CONFLICT_REVIEW instead of clobbering!
    const noteFile = path.join(vault, 'Natero', 'demoopc', 'shared', 'api-contract.md');
    fs.appendFileSync(noteFile, '\nHuman manual edit inside Obsidian\n');
    const sync2 = obsidian.syncMemoryToVault({ workspaceRoot: ws, vaultPath: vault, room });
    assert.equal(sync2.state, 'CONFLICT_REVIEW');
    assert.equal(sync2.conflicts.length, 1);

    const canvas = obsidian.exportJsonCanvas10({ workspaceRoot: ws, vaultPath: vault, room });
    assert.equal(canvas.ok, true);
    assert.ok(canvas.nodeCount >= 3);
    assert.ok(Array.isArray(canvas.canvas.nodes) && Array.isArray(canvas.canvas.edges));

    const search = obsidian.searchKnowledgeHybrid({ workspaceRoot: ws, vaultPath: vault, query: 'RFC 9457 fail-closed' });
    assert.equal(search.ok, true);
    assert.ok(search.results.length >= 1);

    // Real temp Git repo SDLC snapshot
    execFileSync('git', ['init'], { cwd: ws, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'qa@natero.local'], { cwd: ws, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.name', 'Natero QA'], { cwd: ws, stdio: 'ignore' });
    fs.writeFileSync(path.join(ws, 'index.js'), 'console.log(1);\n');
    execFileSync('git', ['add', '.'], { cwd: ws, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'feat: add failover router [OPC-S1-01]'], { cwd: ws, stdio: 'ignore' });
    const snap = sdlc.getSdlcSnapshot(ws);
    assert.equal(snap.isGitRepo, true);
    assert.equal(snap.commits.length, 1);
    assert.equal(snap.commits[0].ticketId, 'OPC-S1-01');
    assert.match(snap.draftChangelogMd, /### Features/);

    // Doctor read-only & confirm-gated fix tool
    const docRep = doctor.runDoctor({ workspaceRoot: ws, room, detectedClis: { commandcode: '/bin/cmd' } });
    assert.ok(docRep.checks.length >= 4);
    const guide = doctor.generateSetupGuide({ harness: 'commandcode', topic: 'omniroute_failover' });
    assert.equal(guide.ok, true);
    assert.ok(guide.exact_snippets.length >= 1);

    const dryFix = doctor.proposeOrApplyFix({ workspaceRoot: ws, remediationId: 'REM-ROUTER-COMBO-INIT', dryRun: true });
    assert.equal(dryFix.proposed, true);
    const blockedFix = doctor.proposeOrApplyFix({ workspaceRoot: ws, remediationId: 'REM-ROUTER-COMBO-INIT', dryRun: false });
    assert.equal(blockedFix.ok, false);
    assert.equal(blockedFix.code, 'CONFIRM_REQUIRED');
    const appliedFix = doctor.proposeOrApplyFix({
      workspaceRoot: ws,
      remediationId: 'REM-ROUTER-COMBO-INIT',
      dryRun: false,
      confirmToken: 'tok-ok',
      expectedToken: 'tok-ok',
    });
    assert.equal(appliedFix.ok, true);
    assert.equal(fs.existsSync(path.join(ws, '.natero', 'router-combos.json')), true);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
    fs.rmSync(vault, { recursive: true, force: true });
  }
});

test('TC-V22-25..26: 300-op deterministic monkey chaos stress & 3D staircase zero-overlap AABB invariant', () => {
  // 300 deterministic randomized failover operations
  let seed = 20261224;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  let fakeNow = 10_000_000;
  const keys = ['cmd:1:ds', 'opencode:1:ds', 'claude:1:sonnet', 'freebuff:1:pub'];
  const router = failover.createFailoverRouter({
    nowFn: () => fakeNow,
    initialRoutes: [
      { routeKey: 'cmd:1:ds', provider: 'commandcode', dataTier: 'A' },
      { routeKey: 'opencode:1:ds', provider: 'opencode', dataTier: 'A' },
      { routeKey: 'claude:1:sonnet', provider: 'claude', dataTier: 'A' },
      { routeKey: 'freebuff:1:pub', provider: 'freebuff', dataTier: 'C' },
    ],
  });

  for (let i = 0; i < 300; i++) {
    fakeNow += Math.floor(rand() * 25_000);
    const k = keys[Math.floor(rand() * keys.length)];
    const op = rand();
    if (op < 0.35) router.recordSuccess(k, 150 + Math.floor(rand() * 500));
    else if (op < 0.6) router.recordFailure(k, { signal: 'RATE_LIMIT', retryAfterSec: Math.floor(rand() * 15) });
    else if (op < 0.75) router.recordFailure(k, { signal: 'QUOTA' });
    else if (op < 0.85) {
      if (router.tryAcquireCanaryLease(k)) router.releaseCanary(k, rand() > 0.5);
    } else {
      const sel = router.selectRoute({ agentDataTier: 'A' });
      if (sel.ok && sel.route) {
        assert.notEqual(sel.route.dataTier, 'C', 'Tier-A agent MUST NEVER route to Tier-C freebuff under monkey chaos!');
      }
    }
  }

  // Verify 3D Office staircase geometry has ZERO X-overlap with floor2 main slab
  const sceneSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'office', 'ThreeOfficeScene.ts'), 'utf8');
  assert.match(sceneSrc, /floor2Bounds:\s*\{\s*minX:\s*-11\.8,\s*maxX:\s*6\.6/);
  assert.match(sceneSrc, /stairBounds:\s*\{\s*minX:\s*7\.8,\s*maxX:\s*10\.0/);
  assert.ok(7.8 > 6.6, 'Staircase must sit strictly inside open stairwell cutout (x > 6.6) with zero slab collision');
});
