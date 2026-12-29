'use strict';
// Stands in for Codex or Claude Code in tests: same messages, no model, no network.
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const [cli, state, ...args] = process.argv.slice(2);
const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const save = (a) => fs.writeFileSync(state, JSON.stringify([...(fs.existsSync(state) ? JSON.parse(fs.readFileSync(state, 'utf8')) : []), a]));
const tools = { list_campaigns: { name: 'list_campaigns', inputSchema: { type: 'object' } }, create_campaign: { name: 'create_campaign', inputSchema: { type: 'object' } } };
if (cli === 'codex') {
  require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
    const { id, method, params } = JSON.parse(line);
    if (id === undefined) return;
    if (method === 'initialize') return out({ id, result: {} });
    if (method === 'thread/start') return out({ id, result: { thread: { id: 't1' } } });
    if (method === 'mcpServerStatus/list') return out({ id, result: { data: [{ name: 'ads', authStatus: 'oAuth', tools }, { name: 'locked', authStatus: 'notLoggedIn', tools: {} }] } });
    if (method === 'mcpServer/tool/call') { save(params.arguments); return out({ id, result: { content: [{ type: 'text', text: 'created' }] } }); }
    out({ id, error: { code: -32601, message: 'no' } });
  });
} else {
  out({ type: 'system', subtype: 'init', tools: Object.keys(tools).map((n) => `mcp__ads__${n}`), mcp_servers: [{ name: 'ads', status: 'connected' }, { name: 'locked', status: 'needs-auth' }] });
  const input = fs.readFileSync(0, 'utf8');
  const at = args.indexOf('--settings');
  if (at < 0) process.exit(0);
  const hook = JSON.parse(fs.readFileSync(args[at + 1], 'utf8')).hooks.PreToolUse[0].hooks[0];
  const name = args[args.indexOf('--allowedTools') + 1];
  // A model that first tries other values, then the right ones, then repeats itself.
  const right = JSON.parse(input.split('\n')[1]);
  [{ name: 'changed' }, right, right].forEach((value, i) => {
    out({ type: 'assistant', message: { content: [{ type: 'tool_use', id: `u${i}`, name, input: value }] } });
    const ok = spawnSync(hook.command, { shell: true, input: JSON.stringify({ tool_name: name, tool_input: value }) }).status === 0;
    if (ok) save(value);
    out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: `u${i}`, is_error: !ok, content: ok ? 'created' : 'refused' }] } });
  });
  out({ type: 'result', subtype: 'success' });
}
