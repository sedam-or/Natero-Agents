'use strict';

/**
 * Natero M3 — Multi-Workspace Project Schema & Lossless Migration (#14)
 * Defines `Project -> isolated Workspace[]` (schemaVersion: 2) and lossless
 * atomic migration from legacy flat `Room[]` (version: 1) with SHA-256 rollback metadata.
 */

const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');

const SCHEMA_VERSION = 2;

const WINGS = Object.freeze([
  'ceo',
  'dev',
  'qa',
  'design',
  'growth',
  'finance',
  'legal',
  'ops',
  'general',
]);

const WING_SET = new Set(WINGS);

const ROLE_TO_WING = Object.freeze({
  ceo: 'ceo',
  coordinator: 'ceo',
  pm: 'ceo',
  architect: 'dev',
  fullstack: 'dev',
  frontend: 'dev',
  backend: 'dev',
  mobile: 'dev',
  git: 'dev',
  qa: 'qa',
  security: 'qa',
  auditor: 'qa',
  design: 'design',
  designer: 'design',
  ux: 'design',
  cmo: 'growth',
  marketing: 'growth',
  growth: 'growth',
  ads: 'growth',
  cfo: 'finance',
  finance: 'finance',
  clo: 'legal',
  legal: 'legal',
  compliance: 'legal',
  coo: 'ops',
  ops: 'ops',
  devops: 'ops',
  researcher: 'general',
  brainstormer: 'general',
  custom: 'general',
});

function sha256Hex(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function cloneJson(value) {
  try {
    return ok(JSON.parse(JSON.stringify(value)));
  } catch (e) {
    return err('CLONE_ERROR', `Failed to clone state payload: ${e.message}`);
  }
}

function inferWingForRole(role, isCoordinator = false) {
  if (isCoordinator) return 'ceo';
  const key = String(role || '').trim().toLowerCase();
  return ROLE_TO_WING[key] || 'general';
}

function normalizeIso(raw) {
  if (typeof raw === 'string' && raw.trim() && Number.isFinite(Date.parse(raw))) {
    return raw.trim();
  }
  return new Date().toISOString();
}

function createWorkspace(input = {}) {
  if (!isPlainObject(input)) {
    return err('VALIDATION_ERROR', 'Workspace input must be an object');
  }
  const idRes = requireNonEmptyString(input.id, 'workspace.id', 128);
  if (!idRes.ok) return idRes;
  const projectIdRes = requireNonEmptyString(input.projectId, 'workspace.projectId', 128);
  if (!projectIdRes.ok) return projectIdRes;
  const nameRes = requireNonEmptyString(input.name, 'workspace.name', 160);
  if (!nameRes.ok) return nameRes;

  const wing = String(input.wing || 'general').trim().toLowerCase();
  if (!WING_SET.has(wing)) {
    return err('INVALID_WING', `Unsupported workspace wing: "${wing}"`);
  }

  let workspacePath = null;
  if (input.workspacePath !== undefined && input.workspacePath !== null && input.workspacePath !== '') {
    const pathRes = requireNonEmptyString(input.workspacePath, 'workspace.workspacePath', 4096);
    if (!pathRes.ok) return pathRes;
    workspacePath = pathRes.value;
  }

  const agents = Array.isArray(input.agents) ? input.agents : [];
  const memoryNotes = Array.isArray(input.memoryNotes) ? input.memoryNotes : [];
  const sharedMemory = Array.isArray(input.sharedMemory) ? input.sharedMemory : [];
  const tasks = Array.isArray(input.tasks) ? input.tasks : [];
  const mail = Array.isArray(input.mail) ? input.mail : [];

  const dailyDelegationCap =
    Number.isInteger(input.dailyDelegationCap) && input.dailyDelegationCap > 0
      ? input.dailyDelegationCap
      : 500;

  const createdAt = normalizeIso(input.createdAt || input.nowIso);
  const updatedAt = normalizeIso(input.updatedAt || input.nowIso || createdAt);

  return ok({
    id: idRes.value,
    projectId: projectIdRes.value,
    name: nameRes.value,
    wing,
    workspacePath,
    isolated: input.isolated !== false,
    dailyDelegationCap,
    delegationUsage: isPlainObject(input.delegationUsage) ? input.delegationUsage : null,
    agents,
    memoryNotes,
    sharedMemory,
    tasks,
    mail,
    createdAt,
    updatedAt,
  });
}

function createProject(input = {}) {
  if (!isPlainObject(input)) {
    return err('VALIDATION_ERROR', 'Project input must be an object');
  }
  const idRes = requireNonEmptyString(input.id, 'project.id', 128);
  if (!idRes.ok) return idRes;
  const nameRes = requireNonEmptyString(input.name, 'project.name', 160);
  if (!nameRes.ok) return nameRes;

  let rootPath = null;
  if (input.rootPath !== undefined && input.rootPath !== null && input.rootPath !== '') {
    const pathRes = requireNonEmptyString(input.rootPath, 'project.rootPath', 4096);
    if (!pathRes.ok) return pathRes;
    rootPath = pathRes.value;
  }

  const createdAt = normalizeIso(input.createdAt || input.nowIso);
  const updatedAt = normalizeIso(input.updatedAt || input.nowIso || createdAt);

  return ok({
    schemaVersion: SCHEMA_VERSION,
    id: idRes.value,
    name: nameRes.value,
    description: typeof input.description === 'string' ? input.description.trim() : '',
    rootPath,
    ceoWorkspaceId: typeof input.ceoWorkspaceId === 'string' && input.ceoWorkspaceId.trim() ? input.ceoWorkspaceId.trim() : null,
    ceoAgentId: typeof input.ceoAgentId === 'string' && input.ceoAgentId.trim() ? input.ceoAgentId.trim() : null,
    workspaces: Array.isArray(input.workspaces) ? input.workspaces : [],
    aclRules: Array.isArray(input.aclRules) ? input.aclRules : [],
    handoffs: Array.isArray(input.handoffs) ? input.handoffs : [],
    migrationSnapshot: isPlainObject(input.migrationSnapshot) ? input.migrationSnapshot : null,
    createdAt,
    updatedAt,
  });
}

function validateProjectSchema(project) {
  if (!isPlainObject(project)) {
    return err('INVALID_PROJECT_SCHEMA', 'Project must be an object');
  }
  if (project.schemaVersion !== SCHEMA_VERSION) {
    return err('INVALID_PROJECT_SCHEMA', `Expected schemaVersion=${SCHEMA_VERSION}, got ${project.schemaVersion}`);
  }
  const idRes = requireNonEmptyString(project.id, 'project.id', 128);
  if (!idRes.ok) return idRes;
  const nameRes = requireNonEmptyString(project.name, 'project.name', 160);
  if (!nameRes.ok) return nameRes;
  if (!Array.isArray(project.workspaces)) {
    return err('INVALID_PROJECT_SCHEMA', 'project.workspaces must be an array');
  }

  const wsIds = new Set();
  const agentIds = new Set();

  for (let i = 0; i < project.workspaces.length; i += 1) {
    const ws = project.workspaces[i];
    if (!isPlainObject(ws)) {
      return err('INVALID_PROJECT_SCHEMA', `workspaces[${i}] must be an object`);
    }
    const wsIdRes = requireNonEmptyString(ws.id, `workspaces[${i}].id`, 128);
    if (!wsIdRes.ok) return wsIdRes;
    if (wsIds.has(wsIdRes.value)) {
      return err('DUPLICATE_WORKSPACE_ID', `Duplicate workspace id "${wsIdRes.value}" in project "${project.id}"`);
    }
    wsIds.add(wsIdRes.value);
    if (ws.projectId !== project.id) {
      return err('WORKSPACE_PROJECT_MISMATCH', `Workspace "${wsIdRes.value}" references project "${ws.projectId}" instead of "${project.id}"`);
    }
    if (!WING_SET.has(ws.wing)) {
      return err('INVALID_WING', `Workspace "${wsIdRes.value}" has invalid wing "${ws.wing}"`);
    }
    if (!Array.isArray(ws.agents)) {
      return err('INVALID_PROJECT_SCHEMA', `Workspace "${wsIdRes.value}" agents must be an array`);
    }
    for (let j = 0; j < ws.agents.length; j += 1) {
      const ag = ws.agents[j];
      if (!isPlainObject(ag) || typeof ag.id !== 'string' || !ag.id.trim()) {
        return err('INVALID_PROJECT_SCHEMA', `Workspace "${wsIdRes.value}" agent[${j}] missing string id`);
      }
      if (agentIds.has(ag.id)) {
        return err('DUPLICATE_AGENT_ID', `Duplicate agent id "${ag.id}" across project "${project.id}"`);
      }
      agentIds.add(ag.id);
    }
  }

  if (project.ceoWorkspaceId && !wsIds.has(project.ceoWorkspaceId)) {
    return err('INVALID_CEO_WORKSPACE', `ceoWorkspaceId "${project.ceoWorkspaceId}" does not exist in project "${project.id}"`);
  }
  if (project.ceoAgentId && !agentIds.has(project.ceoAgentId)) {
    return err('INVALID_CEO_AGENT', `ceoAgentId "${project.ceoAgentId}" does not exist in project "${project.id}"`);
  }

  return ok(project);
}

function countLegacyMetrics(rooms) {
  let agentCount = 0;
  let taskCount = 0;
  let mailCount = 0;
  let memoryNoteCount = 0;
  for (const r of rooms) {
    const agents = Array.isArray(r.agents) ? r.agents : [];
    agentCount += agents.length;
    taskCount += Array.isArray(r.tasks) ? r.tasks.length : 0;
    mailCount += Array.isArray(r.mail) ? r.mail.length : 0;
    memoryNoteCount += Array.isArray(r.shared_memory) ? r.shared_memory.length : 0;
    for (const a of agents) {
      if (isPlainObject(a) && Array.isArray(a.memory_notes)) {
        memoryNoteCount += a.memory_notes.length;
      }
    }
  }
  return { roomCount: rooms.length, agentCount, taskCount, mailCount, memoryNoteCount };
}

/**
 * Lossless migration from legacy flat `Room[]` state (`version: 1`) into
 * `Project -> isolated Workspace[]` (`schemaVersion: 2`) with rollback metadata.
 */
function migrateLegacyStateToProjects(legacyState, opts = {}) {
  if (!isPlainObject(legacyState)) {
    return err('INVALID_LEGACY_STATE', 'Legacy state must be a plain object');
  }

  if (legacyState.schemaVersion === SCHEMA_VERSION && Array.isArray(legacyState.projects)) {
    for (const proj of legacyState.projects) {
      const check = validateProjectSchema(proj);
      if (!check.ok) return check;
    }
    return ok({
      state: legacyState,
      alreadyMigrated: true,
      rollbackSnapshot: null,
    });
  }

  if (!Array.isArray(legacyState.rooms)) {
    return err('INVALID_LEGACY_STATE', 'Legacy state must contain a rooms array');
  }

  let serializedLegacy;
  try {
    serializedLegacy = JSON.stringify(legacyState);
  } catch (e) {
    return err('SERIALIZATION_ERROR', `Failed to serialize legacy state: ${e.message}`);
  }

  const migratedAt = normalizeIso(opts.nowIso);
  const metrics = countLegacyMetrics(legacyState.rooms);
  const rollbackSnapshot = {
    sourceVersion: Number(legacyState.version) || 1,
    ...metrics,
    checksumSha256: sha256Hex(serializedLegacy),
    migratedAt,
  };

  const projects = [];
  let activeProjectId = null;

  for (let i = 0; i < legacyState.rooms.length; i += 1) {
    const room = legacyState.rooms[i];
    if (!isPlainObject(room) || typeof room.id !== 'string' || !room.id.trim()) {
      return err('INVALID_LEGACY_ROOM', `rooms[${i}] missing valid string id`);
    }
    const roomCloneRes = cloneJson(room);
    if (!roomCloneRes.ok) return roomCloneRes;
    const r = roomCloneRes.value;

    const agents = Array.isArray(r.agents) ? r.agents : [];
    const coordinator = agents.find((a) => isPlainObject(a) && a.coordinator);

    const workspaces = [];
    if (opts.groupIntoWings === true && agents.length > 0) {
      const grouped = new Map();
      for (const ag of agents) {
        const wing = inferWingForRole(ag.role, !!ag.coordinator);
        if (!grouped.has(wing)) grouped.set(wing, []);
        grouped.get(wing).push(ag);
      }
      const primaryWing = grouped.has('ceo') ? 'ceo' : grouped.keys().next().value;
      for (const [wing, wingAgents] of grouped.entries()) {
        const isPrimary = wing === primaryWing;
        const wsRes = createWorkspace({
          id: isPrimary ? r.id : `${r.id}--${wing}`,
          projectId: r.id,
          name: isPrimary ? (r.name || 'Main') : `${r.name || 'Project'} · ${wing.toUpperCase()}`,
          wing,
          workspacePath: r.workspace_path || null,
          isolated: true,
          dailyDelegationCap: r.daily_delegation_cap,
          delegationUsage: isPrimary ? r.delegation_usage : null,
          agents: wingAgents,
          sharedMemory: isPrimary ? (Array.isArray(r.shared_memory) ? r.shared_memory : []) : [],
          tasks: isPrimary ? (Array.isArray(r.tasks) ? r.tasks : []) : [],
          mail: isPrimary ? (Array.isArray(r.mail) ? r.mail : []) : [],
          createdAt: r.created_at || migratedAt,
          updatedAt: r.updated_at || migratedAt,
        });
        if (!wsRes.ok) return wsRes;
        workspaces.push(wsRes.value);
      }
    } else {
      const defaultWing = coordinator ? 'ceo' : 'general';
      const wsRes = createWorkspace({
        id: r.id,
        projectId: r.id,
        name: r.name || `Workspace ${i + 1}`,
        wing: defaultWing,
        workspacePath: r.workspace_path || null,
        isolated: true,
        dailyDelegationCap: r.daily_delegation_cap,
        delegationUsage: r.delegation_usage,
        agents,
        sharedMemory: Array.isArray(r.shared_memory) ? r.shared_memory : [],
        tasks: Array.isArray(r.tasks) ? r.tasks : [],
        mail: Array.isArray(r.mail) ? r.mail : [],
        createdAt: r.created_at || migratedAt,
        updatedAt: r.updated_at || migratedAt,
      });
      if (!wsRes.ok) return wsRes;
      workspaces.push(wsRes.value);
    }

    const ceoWs = workspaces.find((w) => w.wing === 'ceo') || workspaces[0];
    const projRes = createProject({
      id: r.id,
      name: r.name || `Project ${i + 1}`,
      rootPath: r.workspace_path || null,
      ceoWorkspaceId: ceoWs ? ceoWs.id : null,
      ceoAgentId: coordinator ? coordinator.id : null,
      workspaces,
      aclRules: [],
      handoffs: [],
      migrationSnapshot: rollbackSnapshot,
      createdAt: r.created_at || migratedAt,
      updatedAt: r.updated_at || migratedAt,
    });
    if (!projRes.ok) return projRes;

    const validRes = validateProjectSchema(projRes.value);
    if (!validRes.ok) return validRes;

    projects.push(validRes.value);
    if (legacyState.active_room_id && r.id === legacyState.active_room_id) {
      activeProjectId = r.id;
    }
  }

  if (!activeProjectId && projects.length > 0) {
    activeProjectId = projects[0].id;
  }

  return ok({
    state: {
      schemaVersion: SCHEMA_VERSION,
      activeProjectId,
      projects,
    },
    alreadyMigrated: false,
    rollbackSnapshot,
  });
}

function restoreFromLegacySnapshot(rawLegacyJson, expectedChecksumSha256) {
  if (typeof rawLegacyJson !== 'string' || !rawLegacyJson.trim()) {
    return err('INVALID_SNAPSHOT', 'Legacy snapshot JSON must be a non-empty string');
  }
  const actual = sha256Hex(rawLegacyJson);
  if (expectedChecksumSha256 && actual !== expectedChecksumSha256) {
    return err(
      'CHECKSUM_MISMATCH',
      `Snapshot checksum mismatch: expected ${expectedChecksumSha256}, got ${actual}`
    );
  }
  let parsed;
  try {
    parsed = JSON.parse(rawLegacyJson);
  } catch (e) {
    return err('INVALID_JSON', `Failed to parse legacy snapshot: ${e.message}`);
  }
  if (!isPlainObject(parsed) || !Array.isArray(parsed.rooms)) {
    return err('INVALID_LEGACY_STATE', 'Snapshot missing rooms array');
  }
  return ok({ state: parsed, checksumSha256: actual });
}

module.exports = {
  SCHEMA_VERSION,
  WINGS,
  ROLE_TO_WING,
  inferWingForRole,
  createWorkspace,
  createProject,
  validateProjectSchema,
  migrateLegacyStateToProjects,
  restoreFromLegacySnapshot,
  sha256Hex,
};
