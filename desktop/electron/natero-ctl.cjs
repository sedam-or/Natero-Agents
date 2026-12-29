#!/usr/bin/env node
'use strict';

/**
 * Zero-Python cross-platform natero-ctl CLI client.
 * Connects over Windows Named Pipes (\\.\pipe\natero-*), Unix Domain Sockets, or loopback HTTP,
 * with bounded Content-Length framing and ERROR_PIPE_BUSY (EBUSY/EAGAIN) exponential backoff.
 */

const crypto = require('crypto');
const http = require('http');
const net = require('net');

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const MAX_PIPE_RETRIES = 6;
const BASE_RETRY_MS = 40;
const REQUEST_TIMEOUT_MS = 30000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryablePipeError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return (
    code === 'EBUSY' ||
    code === 'EAGAIN' ||
    code === 'ENOENT' && msg.includes('pipe') ||
    msg.includes('ERROR_PIPE_BUSY') ||
    msg.includes('231')
  );
}

function parseHttpResponse(rawBuf) {
  const buf = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf || '');
  const sepIdx = buf.indexOf('\r\n\r\n');
  if (sepIdx === -1) {
    return { statusCode: 500, body: buf.toString('utf8'), complete: false };
  }
  const headText = buf.subarray(0, sepIdx).toString('utf8');
  const lines = headText.split('\r\n');
  const statusMatch = /^HTTP\/\d+\.\d+\s+(\d{3})/.exec(lines[0] || '');
  const statusCode = statusMatch ? Number(statusMatch[1]) : 500;
  let contentLength = null;
  for (let i = 1; i < lines.length; i += 1) {
    const m = /^content-length:\s*(\d+)/i.exec(lines[i]);
    if (m) contentLength = Number(m[1]);
  }
  const bodyBuf = buf.subarray(sepIdx + 4);
  const complete = contentLength === null ? false : bodyBuf.length >= contentLength;
  const trimmedBody = contentLength !== null ? bodyBuf.subarray(0, contentLength) : bodyBuf;
  return { statusCode, body: trimmedBody.toString('utf8'), complete };
}

function pipeRequestOnce(pipePath, method, reqPath, headers, bodyBuf, timeoutMs = REQUEST_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(pipePath);
    const chunks = [];
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.destroy(); } catch (err) {
        if (err) console.warn(`[natero-ctl] socket destroy: ${err.message}`);
      }
      fn(val);
    };

    const timer = setTimeout(() => finish(reject, new Error(`Pipe request timed out after ${timeoutMs}ms`)), timeoutMs);
    socket.on('error', (err) => finish(reject, err));
    socket.on('connect', () => {
      const headerLines = [
        `${method} ${reqPath} HTTP/1.1`,
        'Host: localhost',
        `Content-Length: ${bodyBuf.length}`,
        'Connection: close',
      ];
      for (const [k, v] of Object.entries(headers)) {
        headerLines.push(`${k}: ${v}`);
      }
      socket.write(Buffer.from(`${headerLines.join('\r\n')}\r\n\r\n`, 'utf8'));
      if (bodyBuf.length > 0) socket.write(bodyBuf);
    });
    socket.on('data', (chunk) => {
      chunks.push(chunk);
      const parsed = parseHttpResponse(Buffer.concat(chunks));
      if (parsed.complete) {
        finish(resolve, parsed);
      }
    });
    socket.on('end', () => {
      finish(resolve, parseHttpResponse(Buffer.concat(chunks)));
    });
  });
}

async function socketApiCall(socketPath, method, reqPath, headers, bodyBuf, { retries = MAX_PIPE_RETRIES } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const parsed = await pipeRequestOnce(socketPath, method, reqPath, headers, bodyBuf);
      if (parsed.statusCode >= 400) {
        throw Object.assign(new Error(`HTTP ${parsed.statusCode}: ${parsed.body}`), { statusCode: parsed.statusCode });
      }
      return parsed.body.trim() ? JSON.parse(parsed.body) : {};
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isRetryablePipeError(err)) {
        await sleep(BASE_RETRY_MS * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function loopbackHttpCall(baseUrl, method, reqPath, headers, bodyBuf, timeoutMs = REQUEST_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const target = new URL(reqPath, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
    if (!['http:', 'https:'].includes(target.protocol) || !LOOPBACK_HOSTS.has(target.hostname.toLowerCase())) {
      reject(new Error('Refusing to send Natero agent token to non-loopback endpoint.'));
      return;
    }
    const req = http.request(
      target,
      { method, headers: { ...headers, 'Content-Length': bodyBuf.length }, timeout: timeoutMs },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if ((res.statusCode || 500) >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${text}`));
            return;
          }
          try {
            resolve(text.trim() ? JSON.parse(text) : {});
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error(`Request timed out after ${timeoutMs}ms`)));
    req.on('error', reject);
    if (bodyBuf.length > 0) req.write(bodyBuf);
    req.end();
  });
}

async function apiCall(method, reqPath, payload = null, env = process.env) {
  const sockPath = String(env.NATERO_CTL_SOCKET || '').trim();
  const baseUrl = String(env.NATERO_CTL_URL || '').trim();
  const token = String(env.NATERO_AGENT_TOKEN || '').trim();
  if ((!sockPath && !baseUrl) || !token) {
    throw new Error('NATERO_CTL_SOCKET/NATERO_CTL_URL or NATERO_AGENT_TOKEN not set (run inside Natero terminal).');
  }
  const bodyBuf = payload !== null ? Buffer.from(JSON.stringify(payload), 'utf8') : Buffer.alloc(0);
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    headers['Idempotency-Key'] = crypto.randomUUID();
  }
  if (sockPath) {
    return socketApiCall(sockPath, method, reqPath, headers, bodyBuf);
  }
  return loopbackHttpCall(baseUrl, method, reqPath, headers, bodyBuf);
}

function parseFlag(args, flag, fallback = '') {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

/** Every Natero tool by its own name, through the same server the CLIs use, so nothing can be missing here. */
function callTool(name, json, env) {
  const { spawn } = require('child_process');
  const list = !name || name === 'list';
  let args = {};
  if (!list && json) {
    try {
      args = JSON.parse(json);
    } catch {
      throw new Error(`The input must be JSON, for example: natero-ctl tool ${name} '{"ticket":"ABC-S1-01"}'`);
    }
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [require('path').join(__dirname, 'natero-mcp.cjs')], { env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
    let out = '';
    child.on('error', reject);
    child.stdout.on('data', (d) => {
      out += d;
      for (const line of out.split('\n').slice(0, -1)) {
        const msg = JSON.parse(line);
        if (msg.id !== 1) continue;
        child.kill();
        if (msg.error) return reject(new Error(msg.error.message));
        if (list) return resolve(msg.result.tools.map((t) => ({ name: t.name, description: t.description, input: t.inputSchema?.properties ? Object.keys(t.inputSchema.properties) : [] })));
        const text = (msg.result.content || []).map((c) => c.text || '').join('\n');
        return msg.result.isError ? reject(new Error(text)) : resolve(text);
      }
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: list ? 'tools/list' : 'tools/call', params: list ? {} : { name, arguments: args } })}\n`);
  });
}

async function runCli(argv = process.argv.slice(2), env = process.env) {
  const [group, action, ...rest] = argv;
  if (!group) {
    throw new Error('Usage: natero-ctl tool list, natero-ctl tool <name> '<json>', or natero-ctl <agents|context|memory|tasks|mail|milestones|reports|tools|preview|doctor|guide|fix|failover|insights|sdlc|knowledge> [action] [args]');
  }
  const roomId = String(env.NATERO_ROOM_ID || '').trim();
  const prefix = roomId ? `/api/rooms/${encodeURIComponent(roomId)}` : '';

  if (group === 'tool') return callTool(action, rest.join(' '), env);
  if (group === 'doctor') {
    return apiCall('GET', `${prefix}/doctor`, null, env);
  }
  if (group === 'guide') {
    const topic = action || 'overview';
    return apiCall('GET', `${prefix}/guide?topic=${encodeURIComponent(topic)}`, null, env);
  }
  if (group === 'fix') {
    const fixId = action || parseFlag(rest, '--id', '');
    if (!fixId) throw new Error('Usage: natero-ctl fix <REM-ID> [--dry-run]');
    return apiCall('POST', `${prefix}/fix`, { fixId, apply: false }, env);
  }
  if (group === 'failover' && (action === 'status' || !action)) {
    return apiCall('GET', `${prefix}/failover/status`, null, env);
  }
  if (group === 'insights' && (action === 'summary' || action === 'query' || !action)) {
    const rangeDays = Number(parseFlag(rest, '--days', '30')) || 30;
    return apiCall('GET', `${prefix}/insights?rangeDays=${rangeDays}`, null, env);
  }
  if (group === 'sdlc' && (action === 'status' || !action)) {
    return apiCall('GET', `${prefix}/sdlc`, null, env);
  }
  if (group === 'knowledge' && action === 'read') {
    return apiCall('GET', `${prefix}/knowledge/read?name=${encodeURIComponent(rest[0] || '')}`, null, env);
  }
  if (group === 'knowledge' && action === 'search') {
    const q = rest[0] || parseFlag(rest, '--q', '');
    return apiCall('POST', `${prefix}/knowledge/search`, { query: q, limit: Number(parseFlag(rest, '--limit', '8')) || 8 }, env);
  }
  if (!action && group !== 'context') {
    throw new Error('Usage: natero-ctl tool list, natero-ctl tool <name> '<json>', or natero-ctl <agents|context|memory|tasks|mail|milestones|reports|tools|preview|doctor|guide|fix|failover|insights|sdlc|knowledge> <action> [args]');
  }

  if (group === 'agents') {
    if (action === 'list') return apiCall('GET', `${prefix}/agents`, null, env);
    if (action === 'launch') {
      const target = rest[0];
      if (!target) throw new Error('Usage: natero-ctl agents launch <agent> [--prompt ...] [--restart] [--fresh]');
      return apiCall('POST', roomId ? `${prefix}/agents/launch` : `/agents/${encodeURIComponent(target)}/launch`, {
        agent: target,
        initialPrompt: parseFlag(rest, '--prompt', ''),
        prompt: parseFlag(rest, '--prompt', ''),
        forceRestart: rest.includes('--restart'),
        restart: rest.includes('--restart'),
        forceFreshSession: rest.includes('--fresh'),
        fresh: rest.includes('--fresh'),
      }, env);
    }
    if (action === 'delegate') {
      const [target, prompt] = rest;
      if (!target || !prompt) throw new Error('Usage: natero-ctl agents delegate <agent> <prompt>');
      return apiCall('POST', roomId ? `${prefix}/agents/delegate` : `/agents/${encodeURIComponent(target)}/delegate`, {
        agent: target,
        prompt,
        subject: parseFlag(rest, '--subject', ''),
      }, env);
    }
    if (action === 'send') {
      const [target, message] = rest;
      if (!target || !message) throw new Error('Usage: natero-ctl agents send <agent> <message>');
      return apiCall('POST', roomId ? `${prefix}/agents/send` : `/agents/${encodeURIComponent(target)}/send`, {
        agent: target,
        message,
      }, env);
    }
    if (action === 'output') {
      const target = rest[0];
      const lines = Number(parseFlag(rest, '--lines', '80')) || 80;
      if (!target) throw new Error('Usage: natero-ctl agents output <agent> [--lines N]');
      return roomId
        ? apiCall('POST', `${prefix}/agents/output`, { agent: target, lines }, env)
        : apiCall('GET', `/agents/${encodeURIComponent(target)}/output?lines=${lines}`, null, env);
    }
    if (action === 'stop') {
      const target = rest[0];
      if (!target) throw new Error('Usage: natero-ctl agents stop <agent>');
      return apiCall('POST', roomId ? `${prefix}/agents/stop` : `/agents/${encodeURIComponent(target)}/stop`, { agent: target }, env);
    }
  }
  if (group === 'context') {
    const ticket = parseFlag(rest, '--ticket', action && !action.startsWith('--') && action !== 'get' ? action : rest[0] || '');
    return apiCall('GET', `${prefix}/context${ticket ? `?ticket=${encodeURIComponent(ticket)}` : ''}`, null, env);
  }
  if (group === 'memory') {
    if (action === 'list') return apiCall('GET', `${prefix}/memory`, null, env);
    if (action === 'save' || action === 'add') {
      return apiCall('POST', `${prefix}/memory`, {
        key: parseFlag(rest, '--key', rest[0] || ''),
        content: parseFlag(rest, '--content', rest[1] || ''),
        scope: parseFlag(rest, '--scope', '') || undefined,
      }, env);
    }
  }
  if (group === 'tasks') {
    if (action === 'list') return apiCall('GET', `${prefix}/tasks`, null, env);
    if (action === 'add') {
      return apiCall('POST', `${prefix}/tasks`, {
        title: parseFlag(rest, '--title', rest[0] || ''),
        description: parseFlag(rest, '--description', ''),
        assign: parseFlag(rest, '--assign', '') || null,
      }, env);
    }
    if (action === 'note') {
      return apiCall('POST', `${prefix}/tasks/update`, {
        ticket: rest[0] || '',
        note: parseFlag(rest, '--note', rest[1] || ''),
        kind: parseFlag(rest, '--kind', '') || undefined,
      }, env);
    }
    if (action === 'move') {
      return apiCall('POST', `${prefix}/tasks/move`, {
        id: rest[0] || parseFlag(rest, '--id', ''),
        status: rest[1] || parseFlag(rest, '--status', ''),
      }, env);
    }
  }
  if (group === 'mail') {
    if (action === 'list') return apiCall('GET', `${prefix}/mail`, null, env);
    if (action === 'send') {
      return apiCall('POST', `${prefix}/mail`, {
        to: parseFlag(rest, '--to', rest[0] || ''),
        subject: parseFlag(rest, '--subject', ''),
        body: parseFlag(rest, '--body', rest[1] || ''),
      }, env);
    }
  }
  if (group === 'milestones') {
    if (action === 'list') return apiCall('GET', `${prefix}/milestones`, null, env);
    if (action === 'create') {
      return apiCall('POST', `${prefix}/milestones`, {
        code: parseFlag(rest, '--code', '') || undefined,
        title: parseFlag(rest, '--title', rest[0] || ''),
        goal: parseFlag(rest, '--goal', ''),
        owner_agent: parseFlag(rest, '--owner', env.NATERO_AGENT_NAME || 'Lead'),
      }, env);
    }
    if (action === 'approve') {
      return apiCall('POST', `${prefix}/milestones/approve`, { milestoneId: rest[0] || parseFlag(rest, '--id', '') }, env);
    }
    if (action === 'transition') {
      return apiCall('POST', `${prefix}/milestones/transition`, {
        milestoneId: rest[0] || parseFlag(rest, '--id', ''),
        status: rest[1] || parseFlag(rest, '--status', ''),
      }, env);
    }
  }
  if (group === 'reports') {
    if (action === 'list') return apiCall('GET', `${prefix}/reports`, null, env);
    if (action === 'publish') {
      return apiCall('POST', `${prefix}/reports`, {
        title: parseFlag(rest, '--title', rest[0] || ''),
        summary: parseFlag(rest, '--summary', rest[1] || ''),
        trigger: parseFlag(rest, '--trigger', 'milestone_completed'),
        author_agent: env.NATERO_AGENT_NAME || 'Lead',
      }, env);
    }
  }
  if (group === 'tools') {
    if (action === 'list') return apiCall('GET', `${prefix}/tools`, null, env);
    if (action === 'probe') return apiCall('POST', `${prefix}/tools/probe`, { toolId: rest[0] || '' }, env);
  }
  if (group === 'preview') {
    if (action === 'list') return apiCall('GET', `${prefix}/preview`, null, env);
  }
  throw new Error(`Unsupported command: ${group} ${action}. Every tool also works as: natero-ctl tool ${group}_${action} '<json>'. See them all with: natero-ctl tool list`);
}

if (require.main === module) {
  runCli()
    .then((result) => {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    })
    .catch((err) => {
      process.stderr.write(`Error: ${err && err.message ? err.message : String(err)}\n`);
      process.exit(1);
    });
}

module.exports = {
  parseHttpResponse,
  isRetryablePipeError,
  socketApiCall,
  apiCall,
  runCli,
};
