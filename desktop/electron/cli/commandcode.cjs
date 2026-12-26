'use strict';

/**
 * CommandCode keeps sessions and per-project MCP servers under ~/.commandcode/projects.
 * Every Natero agent gets its own named session, so agents of one project never share a chat.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const sessionName = (agentId) => `natero-${String(agentId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40)}`;

/** Newest session this agent owns in this folder, or null. */
function findSession(home, cwd, agentId) {
  const root = path.join(home, '.commandcode', 'projects');
  const wanted = sessionName(agentId);
  const here = path.resolve(cwd);
  let best = null;
  let dirs = [];
  try {
    dirs = fs.readdirSync(root);
  } catch {
    return null;
  }
  for (const dir of dirs) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(root, dir));
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith('.meta.json')) continue;
      const id = name.slice(0, -'.meta.json'.length);
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(root, dir, name), 'utf8'));
        if (meta.title !== wanted) continue;
        const transcript = path.join(root, dir, `${id}.jsonl`);
        const fd = fs.openSync(transcript, 'r');
        const buf = Buffer.alloc(2048);
        let head = '';
        try {
          head = buf.toString('utf8', 0, fs.readSync(fd, buf, 0, buf.length, 0));
        } finally {
          fs.closeSync(fd);
        }
        // The same folder name can belong to two projects, the recorded cwd cannot.
        if (path.resolve(JSON.parse(head.split('\n')[0]).cwd || '') !== here) continue;
        const at = fs.statSync(transcript).mtimeMs;
        if (!best || at > best.at) best = { id, at };
      } catch {
        // A half-written session is not ours to resume.
      }
    }
  }
  return best ? best.id : null;
}

/** Arguments of `commandcode mcp add` for one server, in the user's private per-project scope. */
function mcpAddArgs(name, spec) {
  const base = ['mcp', 'add', '-s', 'local'];
  if (spec.serverUrl || spec.url) return [...base, '-t', 'http', name, spec.serverUrl || spec.url];
  const env = Object.entries(spec.env || {}).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
  return [...base, ...env, name, '--', spec.command, ...(spec.args || [])];
}

const registered = new Map();

/**
 * Register MCP servers for a project through CommandCode's own command, which is the only place
 * it reads them from without asking the user to trust a project file.
 */
function registerMcpServers(bin, cwd, servers, { run = execFileSync } = {}) {
  const failed = [];
  for (const [name, spec] of Object.entries(servers)) {
    const args = mcpAddArgs(name, spec);
    const key = `${path.resolve(cwd)}\0${name}`;
    const signature = JSON.stringify(args);
    if (registered.get(key) === signature) continue;
    try {
      // .cmd shims on Windows only start through a shell.
      const shell = process.platform === 'win32';
      const quoted = shell ? args.map((a) => `"${String(a).replace(/"/g, '""')}"`) : args;
      run(shell ? `"${bin}"` : bin, quoted, { cwd, stdio: 'ignore', timeout: 8000, shell });
      registered.set(key, signature);
    } catch (err) {
      failed.push(`${name}: ${err.message}`);
    }
  }
  return failed;
}

/**
 * Let CommandCode use Natero's own tools without asking; Natero checks each call itself.
 * `.commandcode/settings.local.json` is its personal layer. Other rules are left as they are.
 */
function allowNateroTools(cwd) {
  const file = path.join(cwd, '.commandcode', 'settings.local.json');
  let settings = {};
  try {
    settings = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    // A file we cannot read is the user's to fix, not ours to replace.
    if (err.code !== 'ENOENT') throw err;
  }
  const permissions = (settings.permissions ||= {});
  const allow = (permissions.allow ||= []);
  if (allow.includes('mcp__natero__*')) return false;
  allow.push('mcp__natero__*');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n');
  return true;
}

module.exports = { sessionName, findSession, mcpAddArgs, registerMcpServers, allowNateroTools };
