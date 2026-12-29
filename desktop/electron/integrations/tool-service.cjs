'use strict';

/** Connects the gateway to a project: its saved connections, accepted tools, secrets and log. */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const toolHub = require('./tool-hub.cjs');
const { createGateway, appendToolLog, unresolvedWrites, compareTools, searchTools } = require('./mcp-gateway.cjs');

const DIRECT_LIST_LIMIT = 40;

function createToolService({ connector, bridge, store, dataDir, readOp, log = () => {} }) {
  const open = (tool, cwd, options) => (tool.route === 'harness' ? bridge.open(tool, cwd, options) : connector.open(tool, cwd, options));
  const gateway = createGateway({ open, redact: toolHub.redactSecrets });

  const fileFor = (roomId, toolId) =>
    path.join(dataDir, 'tool-definitions', `${crypto.createHash('sha256').update(`${roomId}\0${toolId}`).digest('hex').slice(0, 32)}.json`);

  function saveDefinitions(roomId, toolId, definitions) {
    const file = fileFor(roomId, toolId);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(definitions), { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
  }

  function readDefinitions(roomId, toolId) {
    try {
      const list = JSON.parse(fs.readFileSync(fileFor(roomId, toolId), 'utf8'));
      return Array.isArray(list) ? list : null;
    } catch {
      return null;
    }
  }

  const connectionsOf = (room) =>
    toolHub.gatewayConnections(room.tools || []).map((c) => ({ ...c, definitions: readDefinitions(room.id, c.id) }));

  function replaceTool(room, tool) {
    room.tools = toolHub.buildDefaultTools(room.tools || []).map((t) => (t.id === tool.id ? tool : t));
    if (!room.tools.some((t) => t.id === tool.id)) room.tools.push(tool);
    return tool;
  }

  /** The test behind "Connected": start, sign in, list the tools. CLI and webhook entries keep their own check. */
  async function probe(room, id, cwd) {
    const list = toolHub.buildDefaultTools(room.tools || []);
    const item = list.find((t) => t.id === id);
    if (!item) return { ok: false, error: `Unknown tool '${id}'` };
    if (item.state === 'paused_disabled') return { ok: true, tool: item, tools: list };
    if (item.route !== 'harness' && item.transport !== 'stdio' && item.transport !== 'remote-http') return toolHub.probeToolLive(list, id, { cwd });
    const connection = toolHub.toConnection(item);
    const seen = await gateway.inspect(room.id, connection, cwd);
    const at = new Date().toISOString();
    if (!seen.ok) {
      const tool = { ...item, state: seen.code === 'SIGN_IN_NEEDED' ? 'auth_expired' : 'degraded_retry', lastProbeAt: at, lastMessage: seen.error };
      return { ok: true, tool, tools: list.map((t) => (t.id === id ? tool : t)), code: seen.code };
    }
    const diff = item.acceptedTools.length ? compareTools(item.acceptedTools, seen.tools) : null;
    const changed = Boolean(diff && (diff.added.length || diff.changed.length));
    const tool = {
      ...item,
      state: 'connected_healthy',
      retryAfterSec: 0,
      discoveredToolsCount: seen.tools.length,
      serverVersion: seen.serverVersion,
      lastProbeAt: at,
      acceptedTools: changed ? item.acceptedTools : seen.tools,
      pendingChange: changed ? { ...diff, tools: seen.tools } : null,
      lastMessage: `${seen.serverName}${seen.serverVersion ? ` ${seen.serverVersion}` : ''} · ${seen.tools.length} tools`,
    };
    if (!changed) saveDefinitions(room.id, id, seen.definitions);
    return { ok: true, tool, tools: list.map((t) => (t.id === id ? tool : t)) };
  }

  /** The user read the changes and agrees with the list as it is now. */
  async function accept(room, id, cwd) {
    const item = toolHub.buildDefaultTools(room.tools || []).find((t) => t.id === id);
    if (!item?.pendingChange) return { ok: false, error: 'There is nothing to accept.' };
    const seen = await gateway.inspect(room.id, toolHub.toConnection(item), cwd);
    if (!seen.ok) return seen;
    const again = compareTools(item.pendingChange.tools, seen.tools);
    if (again.added.length || again.changed.length) {
      return { ok: false, error: 'The provider changed the tools again. Test the connection and read the new list.' };
    }
    saveDefinitions(room.id, id, seen.definitions);
    const tool = replaceTool(room, { ...item, acceptedTools: seen.tools, pendingChange: null, discoveredToolsCount: seen.tools.length });
    return { ok: true, tool, tools: room.tools };
  }

  async function signIn(room, id, cwd) {
    const item = toolHub.buildDefaultTools(room.tools || []).find((t) => t.id === id);
    if (!item) return { ok: false, error: `Unknown tool '${id}'` };
    if (item.route === 'harness') return bridge.signIn(item, cwd);
    if (item.transport !== 'remote-http') return { ok: false, error: 'Only remote connections use a sign-in page.' };
    await gateway.drop(room.id, toolHub.toConnection(item));
    return connector.signIn(toolHub.toConnection(item), cwd);
  }

  async function signOut(room, id) {
    const item = toolHub.buildDefaultTools(room.tools || []).find((t) => t.id === id);
    if (!item) return { ok: false, error: `Unknown tool '${id}'` };
    await gateway.drop(room.id, toolHub.toConnection(item));
    connector.signOut(toolHub.toConnection(item));
    store.delete(`token:${room.id}:${id}`);
    replaceTool(room, { ...item, state: 'auth_expired', secretRef: item.secretRef.startsWith('keyring://') ? '' : item.secretRef, lastMessage: 'Signed out' });
    return { ok: true, tools: room.tools };
  }

  /** Typed into the app once, kept encrypted, never shown again. */
  function saveToken(room, id, token) {
    const value = String(token || '').trim();
    if (!value) return { ok: false, error: 'The token is empty.' };
    store.set(`token:${room.id}:${id}`, value);
    return { ok: true, secretRef: `keyring://${room.id}/${id}`, persistent: store.persistent() };
  }

  async function agentTools(room, agent, cwd) {
    const connections = connectionsOf(room);
    const { tools, problems } = await gateway.listFor(room.id, connections, agent, cwd);
    // A long list costs every message of the agent, so then it searches instead.
    const direct = tools.length <= DIRECT_LIST_LIMIT;
    return { ok: true, direct, total: tools.length, tools: direct ? tools : [], problems };
  }

  async function find(room, agent, query, cwd) {
    const { tools, problems } = await gateway.listFor(room.id, connectionsOf(room), agent, cwd);
    return { ok: true, total: tools.length, tools: searchTools(tools, query), problems };
  }

  async function call(room, agent, name, args, { ask, begin }, cwd) {
    const res = await gateway.call({
      scope: room.id,
      connections: connectionsOf(room),
      agent,
      cwd,
      name,
      args: args && typeof args === 'object' ? args : {},
      ask,
      begin,
      unresolved: unresolvedWrites(room),
    });
    appendToolLog(room, res.log);
    log(res.log);
    return res;
  }

  async function resolveSecret(ref) {
    return resolveSecretRef(ref, { store, readOp });
  }

  return { bridgeServers: (cli, cwd) => bridge.servers(cli, cwd), probe, accept, signIn, signOut, saveToken, agentTools, find, call, resolveSecret, closeAll: gateway.closeAll };
}

async function resolveSecretRef(ref, { store, readOp, env = process.env }) {
  const value = String(ref || '');
  let m = /^env:\/\/?([A-Za-z_][A-Za-z0-9_]*)$/.exec(value);
  if (m) return String(env[m[1]] || '').trim();
  m = /^keyring:\/\/([^/]+)\/(.+)$/.exec(value);
  if (m) return store.get(`token:${m[1]}:${m[2]}`) || '';
  if (/^op:\/\//.test(value) && readOp) return String((await readOp(value)) || '').trim();
  throw new Error(`Natero cannot read ${value.split(':')[0]}:// for a tool yet. Use env://, op:// or save the token in Natero.`);
}

module.exports = { createToolService, resolveSecretRef, DIRECT_LIST_LIMIT };
