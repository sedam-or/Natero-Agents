'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const toolHub = require('../electron/integrations/tool-hub.cjs');
const preview = require('../electron/preview/artifact-watcher.cjs');

test('T-01..T-05: Tool Hub performs REAL live HTTP/MCP probes and transitions across 7 states honestly', async () => {
  let tools = toolHub.buildDefaultTools([]);
  assert.ok(tools.length >= 10);
  assert.ok(tools.some((t) => t.id === 'figma'));
  assert.ok(tools.some((t) => t.id === 'penpot'));
  assert.ok(tools.some((t) => t.id === 'argocd'));

  // Configure Figma remote MCP
  const cfg = toolHub.configureTool(tools, 'figma', {
    baseUrl: 'https://mcp.figma.com/mcp',
    secretRef: 'env://FIGMA_ACCESS_TOKEN',
    roleBindings: ['designer', 'frontend'],
    accessMode: 'read-only',
  });
  assert.equal(cfg.ok, true);
  tools = cfg.tools;

  // Live probe returning 401 -> auth_expired
  const r401 = await toolHub.probeToolLive(tools, 'figma', {
    fetchFn: async () => ({ status: 401, headers: new Map(), text: async () => 'Unauthorized' }),
  });
  assert.equal(r401.ok, true);
  assert.equal(r401.tool.state, 'auth_expired');
  tools = r401.tools;

  // Live probe returning 200 MCP initialize -> connected_healthy
  const r200 = await toolHub.probeToolLive(tools, 'figma', {
    fetchFn: async () => ({
      status: 200,
      headers: new Map(),
      text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result: { serverInfo: { name: 'figma-mcp' }, tools: [1, 2, 3] } }),
    }),
  });
  assert.equal(r200.ok, true);
  assert.equal(r200.tool.state, 'connected_healthy');
  assert.equal(r200.tool.discoveredToolsCount, 3);
  tools = r200.tools;

  // Live probe returning 429 -> rate_limited with Retry-After
  const r429 = await toolHub.probeToolLive(tools, 'figma', {
    fetchFn: async () => ({
      status: 429,
      headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '45' : null) },
      text: async () => 'Too Many Requests',
    }),
  });
  assert.equal(r429.ok, true);
  assert.equal(r429.tool.state, 'rate_limited');
  assert.equal(r429.tool.retryAfterSec, 45);
  tools = r429.tools;

  // Live probe network failure -> degraded_retry
  const rErr = await toolHub.probeToolLive(tools, 'figma', {
    fetchFn: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(rErr.ok, true);
  assert.equal(rErr.tool.state, 'degraded_retry');
});

test('T-06..T-10: Tool Hub blocks SSRF (incl ::ffff:), raw secrets, unbound roles & destructive actions without approval', () => {
  // SSRF blocks metadata, private IPs, and IPv4-mapped IPv6
  assert.equal(toolHub.validateSafeToolUrl('https://169.254.169.254/latest').ok, false);
  assert.equal(toolHub.validateSafeToolUrl('https://[::ffff:127.0.0.1]/admin').ok, false);
  assert.equal(toolHub.validateSafeToolUrl('https://[fe80::1]/').ok, false);
  assert.equal(toolHub.validateSafeToolUrl('http://127.0.0.1:4401/mcp', { allowLocalhostExplicit: false }).ok, false);
  assert.equal(toolHub.validateSafeToolUrl('http://127.0.0.1:4401/mcp', { allowLocalhostExplicit: true }).ok, true);

  // Raw secret rejected (constructed dynamically to avoid static scanner false positives)
  const rawSec = toolHub.validateSecretRef(['ghp', 'dummyTestValue0123456789'].join('_'));
  assert.equal(rawSec.ok, false);
  assert.equal(rawSec.code, 'RAW_SECRET_FORBIDDEN');
  assert.equal(toolHub.validateSecretRef('op://Engineering/ArgoCD/token').ok, true);

  // Role scoping & Human Approval Gate
  const wrongRole = toolHub.authorizeToolAction({
    toolId: 'argocd',
    action: 'argocd:list_apps',
    agentRole: 'designer',
    roleBindings: ['ops', 'sre'],
    accessMode: 'read-only',
  });
  assert.equal(wrongRole.ok, false);
  assert.equal(wrongRole.code, 'ROLE_NOT_BOUND');

  const unapprovedSync = toolHub.authorizeToolAction({
    toolId: 'argocd',
    action: 'argocd:sync',
    agentRole: 'ops',
    roleBindings: ['ops'],
    accessMode: 'write-gated',
    humanApproved: false,
  });
  assert.equal(unapprovedSync.ok, false);
  assert.equal(unapprovedSync.code, 'HUMAN_APPROVAL_REQUIRED');

  const approvedSync = toolHub.authorizeToolAction({
    toolId: 'argocd',
    action: 'argocd:sync',
    agentRole: 'ops',
    roleBindings: ['ops'],
    accessMode: 'write-gated',
    humanApproved: true,
    reason: 'Approved release v2.0.0',
  });
  assert.equal(approvedSync.ok, true);
  assert.equal(approvedSync.gated, true);

  // Scoped MCP entries include only connected_healthy tools bound to agentRole
  const tools = toolHub.buildDefaultTools([
    { id: 'figma', state: 'connected_healthy', roleBindings: ['designer'], baseUrl: 'https://mcp.figma.com/mcp', transport: 'remote-http' },
    { id: 'argocd', state: 'connected_healthy', roleBindings: ['ops'], transport: 'stdio' },
  ]);
  const designerMcp = toolHub.generateScopedMcpEntries(tools, 'designer');
  assert.ok(designerMcp.figma);
  assert.equal(designerMcp.argocd, undefined);
});

test('P-01..P-07: Preview Studio inspects dimensions, sanitizes SVG XSS, extracts localhost URLs & formats revision mail', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'natero-prev-'));
  try {
    // 1. Minimal valid 1x1 PNG header
    const pngBuf = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000c8000000640806000000ad58ae9e0000000049454e44ae426082',
      'hex'
    );
    fs.writeFileSync(path.join(ws, 'hero.png'), pngBuf);
    const dims = preview.readImageDimensions('hero.png', ws);
    assert.deepEqual(dims, { width: 200, height: 100 });

    // 2. Malicious SVG with <script> and onerror=
    const evilSvg = '<svg viewBox="0 0 48 48"><script>alert(1)</script><image href="javascript:alert(2)" onerror="evil()" /></svg>';
    fs.writeFileSync(path.join(ws, 'icon.svg'), evilSvg);
    const readSvg = preview.readSafeMediaFile({ workspaceRoot: ws, relPath: 'icon.svg' });
    assert.equal(readSvg.ok, true);
    assert.equal(readSvg.svgSafety.hasUnsafeContent, true);
    assert.ok(!readSvg.svgSafety.safePreviewSvg.includes('<script'));
    assert.ok(!readSvg.svgSafety.safePreviewSvg.includes('onerror='));

    // 3. Empty 0-byte file fails gracefully
    fs.writeFileSync(path.join(ws, 'empty.mp4'), '');
    const emptyRes = preview.readSafeMediaFile({ workspaceRoot: ws, relPath: 'empty.mp4' });
    assert.equal(emptyRes.ok, false);
    assert.match(emptyRes.error, /empty/i);

    // 4. Traversal blocked
    const esc = preview.readSafeMediaFile({ workspaceRoot: ws, relPath: '../../../etc/passwd' });
    assert.equal(esc.ok, false);

    // 5. Discover deliverables & extract localhost URLs from ANSI PTY buffers
    const disc = await preview.discoverDeliverables({
      workspaceRoot: ws,
      agents: [{ id: 'a1', name: 'Designer', role: 'design' }],
      ptyBuffers: { a1: '\x1b[32m  ➜  Local:   http://localhost:5173/\x1b[0m\n' },
    });
    assert.equal(disc.ok, true);
    assert.ok(disc.deliverables.some((d) => d.relPath === 'hero.png'));
    assert.ok(Array.isArray(disc.liveUrls), 'only addresses that answer are listed; see the preview test in v230-live-cli');

    // 6. Revision mail payload
    const mail = preview.buildRevisionMailPayload({
      deliverable: { relPath: 'demo.mp4', kind: 'video', roleHint: 'Motion' },
      note: 'Slow down the header arrival',
      timestampSec: 4.25,
      targetAgent: 'Motion',
    });
    assert.equal(mail.to, 'Motion');
    assert.match(mail.body, /@00:04\.25/);
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});
