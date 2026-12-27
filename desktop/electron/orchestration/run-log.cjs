'use strict';

/**
 * Run log: one append-only JSONL file per project, outside the workspace.
 *
 * It answers two questions after the app or the computer dies in the middle of a ticket:
 *  1. which runs never reached an end
 *  2. which actions (handoff, mail, new ticket, ...) those runs had already performed
 *
 * A resumed run that sends the same action again gets the recorded answer, so nothing is done
 * twice. An action that was started but has no recorded result is reported once as uncertain;
 * the agent has to check before sending it again.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MAX_PROMPT_CHARS = 8000;
const MAX_RESULT_CHARS = 64 * 1024;
const END_STATUSES = new Set(['finished', 'handed_off', 'stopped', 'failed', 'superseded', 'dismissed']);

function safeName(raw) {
  const s = String(raw || '');
  return /^[A-Za-z0-9_-]{1,80}$/.test(s) ? s : crypto.createHash('sha256').update(s).digest('hex').slice(0, 32);
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, stable(value[k])]));
  }
  return value;
}

function actionKey(method, route, body) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([method, route, stable(body ?? null)]))
    .digest('hex')
    .slice(0, 32);
}

function createRunLog({ dir, now = () => new Date().toISOString() } = {}) {
  const cache = new Map();

  function fileFor(roomId) {
    return path.join(dir, `${safeName(roomId)}.jsonl`);
  }

  function fold(runs, ev) {
    if (!ev || typeof ev.runId !== 'string') return;
    if (ev.type === 'run.started') {
      runs.set(ev.runId, {
        runId: ev.runId,
        roomId: ev.roomId,
        agentId: ev.agentId,
        agentName: ev.agentName || '',
        ticketId: ev.ticketId,
        prompt: ev.prompt || '',
        startedAt: ev.at,
        lastAt: ev.at,
        resumes: 0,
        status: 'open',
        actions: [],
      });
      return;
    }
    const run = runs.get(ev.runId);
    if (!run) return;
    run.lastAt = ev.at;
    if (ev.type === 'run.resumed') {
      run.resumes += 1;
      // Everything done so far may be asked for again, once each.
      for (const a of run.actions) a.replay = true;
    } else if (ev.type === 'run.ended') {
      run.status = ev.status;
    } else if (ev.type === 'action.started') {
      run.actions.push({ actionId: ev.actionId, key: ev.key, label: ev.label, done: false, replay: false });
    } else {
      const action = run.actions.find((a) => a.actionId === ev.actionId);
      if (!action) return;
      if (ev.type === 'action.done') Object.assign(action, { done: true, code: ev.code, result: ev.result });
      else if (ev.type === 'action.replayed') action.replay = false;
    }
  }

  function load(roomId) {
    const key = safeName(roomId);
    if (cache.has(key)) return cache.get(key);
    const runs = new Map();
    const file = fileFor(roomId);
    let raw = '';
    try {
      raw = fs.readFileSync(file, 'utf8');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    for (const line of raw.split('\n')) {
      if (!line) continue;
      try {
        fold(runs, JSON.parse(line));
      } catch {
        // A line cut short by a crash carries no completed fact. Skip it.
      }
    }
    if (raw && !raw.endsWith('\n')) fs.appendFileSync(file, '\n');
    cache.set(key, runs);
    return runs;
  }

  function append(roomId, event) {
    const runs = load(roomId);
    const ev = { v: 1, at: now(), ...event };
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const fd = fs.openSync(fileFor(roomId), 'a', 0o600);
    try {
      fs.writeFileSync(fd, `${JSON.stringify(ev)}\n`);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fold(runs, ev);
  }

  function openRuns(roomId) {
    return [...load(roomId).values()].filter((r) => r.status === 'open');
  }

  function start({ roomId, agentId, agentName, ticketId, prompt = '' }) {
    for (const run of openRuns(roomId)) {
      if (run.agentId === agentId) end(roomId, run.runId, 'superseded');
    }
    const runId = crypto.randomUUID();
    append(roomId, {
      type: 'run.started',
      runId,
      roomId,
      agentId,
      agentName,
      ticketId,
      prompt: String(prompt).slice(0, MAX_PROMPT_CHARS),
    });
    return runId;
  }

  function end(roomId, runId, status) {
    if (!END_STATUSES.has(status)) throw new Error(`Unknown run status '${status}'`);
    const run = load(roomId).get(runId);
    if (!run || run.status !== 'open') return false;
    append(roomId, { type: 'run.ended', runId, status });
    return true;
  }

  function resume(roomId, runId) {
    const run = load(roomId).get(runId);
    if (!run || run.status !== 'open') return null;
    append(roomId, { type: 'run.resumed', runId });
    return run;
  }

  /** Decide whether an action may run: { state: 'run', actionId } | 'replayed' | 'uncertain'. */
  function beginAction(roomId, runId, { key, label }) {
    const run = load(roomId).get(runId);
    if (!run || run.status !== 'open') return { state: 'untracked' };
    const earlier = run.actions.find((a) => a.key === key && a.replay);
    // A failed action changed nothing, so it may simply run again.
    if (earlier && !(earlier.done && earlier.code >= 400)) {
      append(roomId, { type: 'action.replayed', runId, actionId: earlier.actionId });
      return earlier.done
        ? { state: 'replayed', code: earlier.code, result: earlier.result }
        : { state: 'uncertain', label: earlier.label };
    }
    const actionId = crypto.randomUUID();
    append(roomId, { type: 'action.started', runId, actionId, key, label });
    return { state: 'run', actionId };
  }

  function finishAction(roomId, runId, actionId, code, result) {
    const text = JSON.stringify(result ?? null);
    append(roomId, {
      type: 'action.done',
      runId,
      actionId,
      code,
      result: text.length <= MAX_RESULT_CHARS ? result : { ok: code < 400, truncated: true },
    });
  }

  /** Text for the agent that picks the ticket up again. */
  function buildResumeBrief(run) {
    const done = run.actions.filter((a) => a.done && a.code < 400).map((a) => `- ${a.label}`);
    const unsure = run.actions.filter((a) => !a.done).map((a) => `- ${a.label}`);
    return [
      `Continue ticket ${run.ticketId}. Natero closed before this ticket was finished.`,
      done.length ? `Already done, do not repeat:\n${done.join('\n')}` : 'No Natero action was recorded before the interruption.',
      unsure.length ? `Started, result unknown. Check before you do these again:\n${unsure.join('\n')}` : '',
      'Look at the current files and git diff first, then continue with what is left.',
      run.prompt ? `Original request:\n${run.prompt}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  return { start, end, resume, openRuns, beginAction, finishAction, buildResumeBrief, get: (roomId, runId) => load(roomId).get(runId) || null };
}

module.exports = { createRunLog, actionKey };
