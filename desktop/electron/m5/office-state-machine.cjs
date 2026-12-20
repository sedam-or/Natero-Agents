'use strict';

/**
 * M5 Real-Time 3D Virtual Office state machine, role identities, LOD scheduler,
 * sandboxed .glb binary validator, and WebGL-lost fallback watchdog.
 */

const { ok, err } = require('../core/result.cjs');

const MAX_STATIC_TRIS = 50000;
const MAX_ROLE_RIG_TRIS = 8000;
const MAX_ATLAS_PX = 2048;
const MAX_DRAW_CALLS = 150;
const MAX_GLB_BYTES = 12 * 1024 * 1024; // 12 MiB cap for sandboxed custom .glb import

const OFFICE_THEMES = Object.freeze([
  {
    id: 'coastal-glass',
    label: 'Coastal Glass',
    description: 'Bright sunlit glass studio with oak desks and sky atrium.',
    bgTop: '#eef6ff',
    bgBottom: '#dbeafe',
    floor: '#f8fafc',
    wall: '#cbd5e1',
    accent: '#1d4ed8',
    wings: ['CEO', 'Dev', 'Ads/Marketing', 'QA/Audit', 'Meeting'],
  },
  {
    id: 'industrial-loft',
    label: 'Industrial Loft',
    description: 'Warm timber, matte steel trusses, and tactical command bay.',
    bgTop: '#f5f0e8',
    bgBottom: '#e7e0d4',
    floor: '#e5ddd0',
    wall: '#a8a29e',
    accent: '#c23514',
    wings: ['CEO', 'Dev', 'Ads/Marketing', 'QA/Audit', 'Meeting'],
  },
  {
    id: 'midnight-studio',
    label: 'Midnight Studio',
    description: 'Low-glare obsidian focus lab with electric cobalt telemetry glow.',
    bgTop: '#070d1d',
    bgBottom: '#0f172a',
    floor: '#111b33',
    wall: '#1e293b',
    accent: '#60a5fa',
    wings: ['CEO', 'Dev', 'Ads/Marketing', 'QA/Audit', 'Meeting'],
  },
]);

const ROLE_IDENTITIES = Object.freeze({
  ceo: { label: 'CEO Copilot', wing: 'CEO', color: '#1d4ed8', prop: 'command-console', silhouette: 'crown-desk', posture: 'orchestrating', tris: 4200 },
  dev: { label: 'Dev Engineer', wing: 'Dev', color: '#0e7490', prop: 'dual-monitor', silhouette: 'hoodie-rig', posture: 'coding', tris: 3900 },
  cmo: { label: 'CMO', wing: 'Ads/Marketing', color: '#c23514', prop: 'campaign-board', silhouette: 'blazer-stand', posture: 'presenting', tris: 3600 },
  ads: { label: 'Ads Specialist', wing: 'Ads/Marketing', color: '#b45309', prop: 'funnel-screen', silhouette: 'headset-pod', posture: 'optimizing', tris: 3400 },
  cfo: { label: 'CFO', wing: 'CEO', color: '#047857', prop: 'ledger-tablet', silhouette: 'visor-desk', posture: 'auditing', tris: 3200 },
  legal: { label: 'Legal Counsel', wing: 'QA/Audit', color: '#6d28d9', prop: 'clause-binder', silhouette: 'pillar-booth', posture: 'reviewing', tris: 3300 },
  ops: { label: 'Ops / DevSecOps', wing: 'Dev', color: '#334155', prop: 'rack-terminal', silhouette: 'utility-rig', posture: 'monitoring', tris: 3800 },
  qa: { label: 'QA Engineer', wing: 'QA/Audit', color: '#0f766e', prop: 'test-matrix', silhouette: 'lens-station', posture: 'testing', tris: 3500 },
  loophole: { label: 'Loophole Auditor', wing: 'QA/Audit', color: '#be123c', prop: 'red-magnifier', silhouette: 'perch-tower', posture: 'stress-testing', tris: 3700 },
});

function resolveRoleIdentity(role = '') {
  const r = String(role || '').toLowerCase();
  if (r.includes('ceo') || r.includes('coordinator') || r.includes('lead')) return ROLE_IDENTITIES.ceo;
  if (r.includes('loophole') || r.includes('redteam') || r.includes('security')) return ROLE_IDENTITIES.loophole;
  if (r.includes('qa') || r.includes('test')) return ROLE_IDENTITIES.qa;
  if (r.includes('cmo') || r.includes('marketing')) return ROLE_IDENTITIES.cmo;
  if (r.includes('ads') || r.includes('growth')) return ROLE_IDENTITIES.ads;
  if (r.includes('cfo') || r.includes('finance')) return ROLE_IDENTITIES.cfo;
  if (r.includes('legal') || r.includes('compliance')) return ROLE_IDENTITIES.legal;
  if (r.includes('ops') || r.includes('devops') || r.includes('infra')) return ROLE_IDENTITIES.ops;
  return ROLE_IDENTITIES.dev;
}

/**
 * Determine rendering LOD tier to sustain 60fps at 15 agents and degrade gracefully at 50+.
 */
function selectLodTier(agentCount) {
  const count = Math.max(0, Number(agentCount) || 0);
  if (count <= 15) return { tier: 'high', targetFps: 60, shadows: true, instanced: false };
  if (count <= 35) return { tier: 'medium', targetFps: 45, shadows: false, instanced: true };
  return { tier: 'low', targetFps: 30, shadows: false, instanced: true };
}

/**
 * Pure event-driven state machine powering both WebGL2 and 2D Isometric SVG fallback.
 */
function createOfficeStateMachine({ themeId = 'coastal-glass' } = {}) {
  let activeTheme = OFFICE_THEMES.find((t) => t.id === themeId) || OFFICE_THEMES[0];
  let fallbackActive = false;
  let webglLostCount = 0;
  const agents = new Map();
  const packets = [];

  function ensureAgent(agentId, role = 'dev') {
    if (!agents.has(agentId)) {
      const id = resolveRoleIdentity(role);
      agents.set(agentId, {
        agentId,
        role,
        wing: id.wing,
        state: 'idle',
        bytesPerSec: 0,
        lastEventAt: 0,
        compactCount: 0,
        debateWith: null,
        findingCount: 0,
      });
    }
    return agents.get(agentId);
  }

  function applyEvent(event) {
    if (!event || typeof event !== 'object') return err('INVALID_EVENT', 'Event must be an object');
    const ts = Number(event.ts) || Date.now();
    switch (event.type) {
      case 'pty:state': {
        const a = ensureAgent(event.agentId, event.role);
        a.state = event.status === 'running' ? 'typing' : event.status === 'failed' ? 'alert' : 'idle';
        a.lastEventAt = ts;
        return ok(a);
      }
      case 'pty:data': {
        const a = ensureAgent(event.agentId, event.role);
        const rate = Math.max(0, Number(event.bytesPerSec) || 0);
        a.bytesPerSec = rate;
        if (rate > 0 && a.state !== 'debate') a.state = rate > 4096 ? 'compact' : 'typing';
        a.lastEventAt = ts;
        return ok(a);
      }
      case 'agent:delegation': {
        const src = ensureAgent(event.fromAgentId, event.fromRole);
        const dst = ensureAgent(event.toAgentId, event.toRole);
        src.state = 'packet_walk';
        dst.state = 'packet_walk';
        src.lastEventAt = ts;
        dst.lastEventAt = ts;
        packets.push({ from: src.agentId, to: dst.agentId, fromWing: src.wing, toWing: dst.wing, ts });
        if (packets.length > 24) packets.shift();
        return ok({ from: src.agentId, to: dst.agentId, packetCount: packets.length });
      }
      case 'review:disagreement': {
        const a = ensureAgent(event.authorAgentId, event.authorRole);
        const b = ensureAgent(event.reviewerAgentId, event.reviewerRole);
        a.state = 'debate';
        b.state = 'debate';
        a.debateWith = b.agentId;
        b.debateWith = a.agentId;
        a.lastEventAt = ts;
        b.lastEventAt = ts;
        return ok({ participants: [a.agentId, b.agentId] });
      }
      case 'audit:finding': {
        const a = ensureAgent(event.agentId, event.role || 'loophole');
        a.state = 'alert';
        a.findingCount += 1;
        a.lastEventAt = ts;
        return ok(a);
      }
      case 'session:resumed': {
        const a = ensureAgent(event.agentId, event.role);
        a.state = 'typing';
        a.compactCount += 1;
        a.lastEventAt = ts;
        return ok(a);
      }
      case 'webgl:lost': {
        webglLostCount += 1;
        fallbackActive = true;
        return ok({ fallbackActive, webglLostCount });
      }
      case 'webgl:restored': {
        fallbackActive = false;
        return ok({ fallbackActive, webglLostCount });
      }
      default:
        return err('UNKNOWN_EVENT', `Unhandled office event type: ${String(event.type)}`);
    }
  }

  function setTheme(nextThemeId) {
    const found = OFFICE_THEMES.find((t) => t.id === nextThemeId);
    if (!found) return err('UNKNOWN_THEME', `Unknown office theme: ${String(nextThemeId)}`);
    activeTheme = found;
    return ok(activeTheme);
  }

  function snapshot() {
    const list = Array.from(agents.values());
    return {
      theme: activeTheme,
      fallbackActive,
      webglLostCount,
      lod: selectLodTier(list.length),
      agents: list,
      packets: packets.slice(),
    };
  }

  return { applyEvent, setTheme, snapshot };
}

/**
 * Fail-closed binary validator for custom user-supplied .glb (glTF 2.0) files.
 * Rejects invalid magic/version, oversized payloads, malformed JSON chunks, and external/script URIs.
 */
function validateCustomGlb(buffer, { maxBytes = MAX_GLB_BYTES } = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) {
    return err('GLB_INVALID_HEADER', 'GLB file is missing or smaller than 20-byte header.');
  }
  if (buffer.length > maxBytes) {
    return err('GLB_TOO_LARGE', `GLB exceeds ${Math.round(maxBytes / (1024 * 1024))} MiB sandbox limit.`);
  }
  const magic = buffer.readUInt32LE(0);
  const version = buffer.readUInt32LE(4);
  const declaredLen = buffer.readUInt32LE(8);
  if (magic !== 0x46546c67) { // 'glTF'
    return err('GLB_BAD_MAGIC', 'File does not start with glTF binary magic bytes.');
  }
  if (version !== 2) {
    return err('GLB_BAD_VERSION', `Only glTF version 2 is allowed (got ${version}).`);
  }
  if (declaredLen !== buffer.length) {
    return err('GLB_LENGTH_MISMATCH', 'GLB header length does not match actual byte size.');
  }
  const chunkLen = buffer.readUInt32LE(12);
  const chunkType = buffer.readUInt32LE(16);
  if (chunkType !== 0x4e4f534a || 20 + chunkLen > buffer.length) { // 'JSON'
    return err('GLB_MISSING_JSON_CHUNK', 'GLB must begin with a bounded JSON chunk.');
  }
  let gltf;
  try {
    gltf = JSON.parse(buffer.subarray(20, 20 + chunkLen).toString('utf8'));
  } catch (e) {
    return err('GLB_BAD_JSON', `Failed parsing glTF JSON chunk: ${e.message}`);
  }
  const allUris = [
    ...(Array.isArray(gltf.buffers) ? gltf.buffers : []),
    ...(Array.isArray(gltf.images) ? gltf.images : []),
  ]
    .map((item) => (item && typeof item.uri === 'string' ? item.uri : ''))
    .filter(Boolean);
  for (const uri of allUris) {
    if (/^(https?:|file:|javascript:|data:text\/html)/i.test(uri) || uri.includes('..')) {
      return err('GLB_FORBIDDEN_URI', `Custom GLB contains disallowed external or traversal URI: ${uri}`);
    }
  }
  const meshCount = Array.isArray(gltf.meshes) ? gltf.meshes.length : 0;
  if (meshCount > MAX_DRAW_CALLS) {
    return err('GLB_DRAW_CALL_BUDGET', `GLB mesh count ${meshCount} exceeds budget (${MAX_DRAW_CALLS}).`);
  }
  return ok({ version: 2, bytes: buffer.length, meshes: meshCount, urisChecked: allUris.length });
}

module.exports = {
  MAX_STATIC_TRIS,
  MAX_ROLE_RIG_TRIS,
  MAX_ATLAS_PX,
  MAX_DRAW_CALLS,
  MAX_GLB_BYTES,
  OFFICE_THEMES,
  ROLE_IDENTITIES,
  resolveRoleIdentity,
  selectLodTier,
  createOfficeStateMachine,
  validateCustomGlb,
};
