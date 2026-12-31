'use strict';

/**
 * Runs, kept in the database.
 *
 * A run is one agent working on one ticket. It has one status, a reason and a time, and the
 * database allows one open work run per ticket. A check by another agent is its own kind of run.
 *
 * It also answers two questions after the app or the computer dies in the middle of a ticket:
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
const { transaction } = require('../state/db.cjs');

const MAX_PROMPT_CHARS = 8000;
const MAX_RESULT_CHARS = 64 * 1024;
const DEFAULT_LIMITS = { perTicket: 10, perDay: 100 };
const WARN_AT = 0.8;

const OPEN = ['queued', 'starting', 'running', 'needs_user', 'waiting_quota', 'disconnected'];
const OPEN_SQL = OPEN.map((s) => `'${s}'`).join(',');
/** How long a run may stay in a status before it is shown as overdue. */
const TIME_LIMITS = {
  queued: 10 * 60_000,
  starting: 3 * 60_000,
  running: 4 * 3_600_000,
  needs_user: 24 * 3_600_000,
  waiting_quota: 24 * 3_600_000,
  disconnected: 7 * 24 * 3_600_000,
};
// Why a run was closed, and which of the closed statuses that is.
const ENDINGS = { finished: 'done', handed_off: 'done', stopped: 'cancelled', superseded: 'cancelled', dismissed: 'cancelled', failed: 'failed' };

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

function createRunLog({ db: database, now = () => new Date().toISOString() }) {
  const one = (sql, ...args) => database().prepare(sql).get(...args);
  const all = (sql, ...args) => database().prepare(sql).all(...args);
  const exec = (sql, ...args) => database().prepare(sql).run(...args);
  const write = (fn) => transaction(database(), fn);

  function shape(row) {
    if (!row) return null;
    const limit = TIME_LIMITS[row.status];
    return {
      runId: row.id,
      roomId: row.room_id,
      agentId: row.agent_id,
      agentName: row.agent_name,
      ticketId: row.ticket_id,
      kind: row.kind,
      prompt: row.prompt,
      status: row.status,
      open: OPEN.includes(row.status),
      reason: row.reason,
      statusSince: row.status_since,
      overdue: limit !== undefined && Date.parse(now()) - Date.parse(row.status_since) > limit,
      startedAt: row.started_at,
      lastAt: row.last_at,
      resumes: row.resumes,
      actions: all('SELECT * FROM run_actions WHERE run_id = ? ORDER BY rowid', row.id).map((a) => ({
        actionId: a.id,
        key: a.key,
        label: a.label,
        done: a.done === 1,
        replay: a.replay === 1,
        code: a.code,
        result: a.result === null ? undefined : JSON.parse(a.result),
      })),
    };
  }

  const get = (roomId, runId) => shape(one('SELECT * FROM runs WHERE id = ? AND room_id = ?', runId, roomId));

  const openRuns = (roomId) => all(`SELECT * FROM runs WHERE room_id = ? AND status IN (${OPEN_SQL}) ORDER BY started_at, rowid`, roomId).map(shape);

  function setStatus(roomId, runId, status, reason = '') {
    if (!OPEN.includes(status)) throw new Error(`'${status}' is not the status of an open run`);
    const at = now();
    return exec(
      `UPDATE runs SET status = ?, reason = ?, status_since = CASE WHEN status = ? THEN status_since ELSE ? END, last_at = ?
       WHERE id = ? AND room_id = ? AND status IN (${OPEN_SQL}) AND (status <> ? OR reason <> ?)`,
      status, reason, status, at, at, runId, roomId, status, reason
    ).changes > 0;
  }

  function end(roomId, runId, why) {
    const status = ENDINGS[why];
    if (!status) throw new Error(`Unknown run status '${why}'`);
    const at = now();
    return exec(
      `UPDATE runs SET status = ?, reason = ?, status_since = ?, last_at = ? WHERE id = ? AND room_id = ? AND status IN (${OPEN_SQL})`,
      status, why, at, at, runId, roomId
    ).changes > 0;
  }

  /** How close a ticket and the project are to their run limits. */
  function usage(roomId, ticketId, limits = {}) {
    const { perTicket, perDay } = { ...DEFAULT_LIMITS, ...limits };
    const since = new Date(Date.parse(now()) - 24 * 3_600_000).toISOString();
    const counts = [
      { what: `ticket ${ticketId}`, used: one("SELECT COUNT(*) AS n FROM runs WHERE room_id = ? AND ticket_id = ? AND kind = 'work'", roomId, ticketId).n, max: perTicket },
      { what: 'this project in 24 hours', used: one('SELECT COUNT(*) AS n FROM runs WHERE room_id = ? AND started_at >= ?', roomId, since).n, max: perDay },
    ];
    const full = counts.find((c) => c.used >= c.max);
    const near = counts.find((c) => c.used >= c.max * WARN_AT);
    return {
      blocked: full ? `The run limit for ${full.what} is reached (${full.used} of ${full.max}). Raise the limit to continue.` : null,
      warning: !full && near ? `${near.used} of ${near.max} runs used for ${near.what}.` : null,
    };
  }

  /** The open run of this agent on this ticket, if there is one. */
  const openRunOf = (roomId, agentId, ticketId) =>
    one(`SELECT id FROM runs WHERE room_id = ? AND agent_id = ? AND ticket_id = ? AND status IN (${OPEN_SQL})`, roomId, agentId, ticketId)?.id || null;

  /** Asking twice for the same work gives the same run. */
  function start({ roomId, agentId, agentName, ticketId, prompt = '', kind = 'work' }) {
    return write(() => {
      const same = openRunOf(roomId, agentId, ticketId);
      if (same) {
        setStatus(roomId, same, 'starting');
        return same;
      }
      // An agent works on one thing, and a ticket has one worker.
      const replaced = all(
        `SELECT id FROM runs WHERE room_id = ? AND status IN (${OPEN_SQL}) AND (agent_id = ? OR (ticket_id = ? AND kind = 'work' AND ? = 'work'))`,
        roomId, agentId, ticketId, kind
      );
      for (const run of replaced) end(roomId, run.id, 'superseded');
      const runId = crypto.randomUUID();
      const at = now();
      exec(
        `INSERT INTO runs (id, room_id, ticket_id, agent_id, agent_name, prompt, status, reason, status_since, started_at, last_at, kind)
         VALUES (?, ?, ?, ?, ?, ?, 'starting', '', ?, ?, ?, ?)`,
        runId, roomId, ticketId, agentId, agentName || '', String(prompt).slice(0, MAX_PROMPT_CHARS), at, at, at, kind
      );
      return runId;
    });
  }

  function resume(roomId, runId) {
    return write(() => {
      const run = get(roomId, runId);
      if (!run || !run.open) return null;
      // Everything done so far may be asked for again, once each.
      exec('UPDATE run_actions SET replay = 1 WHERE run_id = ?', runId);
      exec("UPDATE runs SET resumes = resumes + 1, status = 'starting', reason = '', status_since = ?, last_at = ? WHERE id = ?", now(), now(), runId);
      return get(roomId, runId);
    });
  }

  /** At startup no process is left, so every run that looked alive is cut off. Nothing is repeated by itself. */
  function disconnectAll(reason = 'Natero closed before this run was finished.') {
    const at = now();
    return exec(
      `UPDATE runs SET status = 'disconnected', reason = ?, status_since = ?, last_at = ? WHERE status IN (${OPEN_SQL}) AND status <> 'disconnected'`,
      reason, at, at
    ).changes;
  }

  /** Decide whether an action may run: { state: 'run', actionId } | 'replayed' | 'uncertain'. */
  function beginAction(roomId, runId, { key, label }) {
    return write(() => {
      const run = get(roomId, runId);
      if (!run || !run.open) return { state: 'untracked' };
      const earlier = run.actions.find((a) => a.key === key && a.replay);
      // A failed action changed nothing, so it may simply run again.
      if (earlier && !(earlier.done && earlier.code >= 400)) {
        exec('UPDATE run_actions SET replay = 0 WHERE id = ?', earlier.actionId);
        return earlier.done
          ? { state: 'replayed', code: earlier.code, result: earlier.result }
          : { state: 'uncertain', label: earlier.label };
      }
      const actionId = crypto.randomUUID();
      exec('INSERT INTO run_actions (id, run_id, key, label) VALUES (?, ?, ?, ?)', actionId, runId, key, label);
      return { state: 'run', actionId };
    });
  }

  function finishAction(roomId, runId, actionId, code, result) {
    const text = JSON.stringify(result ?? null);
    const kept = text.length <= MAX_RESULT_CHARS ? text : JSON.stringify({ ok: code < 400, truncated: true });
    exec('UPDATE run_actions SET done = 1, code = ?, result = ? WHERE id = ? AND run_id = ?', code, kept, actionId, runId);
  }

  /** v2.3.0 kept one JSONL file per project. Its open runs are taken over, then the file is renamed. */
  function importLegacy(dir) {
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
    } catch {
      return 0;
    }
    let taken = 0;
    for (const file of files) {
      const runs = new Map();
      for (const line of fs.readFileSync(path.join(dir, file), 'utf8').split('\n')) {
        let ev;
        try {
          ev = JSON.parse(line);
        } catch {
          continue; // A line cut short by a crash carries no completed fact.
        }
        if (ev.type === 'run.started') runs.set(ev.runId, { ...ev, actions: new Map(), ended: false });
        const run = runs.get(ev.runId);
        if (!run) continue;
        if (ev.type === 'run.ended') run.ended = true;
        else if (ev.type === 'action.started') run.actions.set(ev.actionId, { ...ev });
        else if (ev.type === 'action.done') Object.assign(run.actions.get(ev.actionId) || {}, { done: true, code: ev.code, result: ev.result });
      }
      write(() => {
        for (const run of runs.values()) {
          if (run.ended || !run.ticketId || one('SELECT 1 AS x FROM runs WHERE id = ?', run.runId)) continue;
          const id = start(run);
          exec('UPDATE runs SET id = ?, started_at = ? WHERE id = ?', run.runId, run.at, id);
          for (const a of run.actions.values()) {
            exec('INSERT INTO run_actions (id, run_id, key, label) VALUES (?, ?, ?, ?)', a.actionId, run.runId, a.key, a.label);
            if (a.done) finishAction(run.roomId, run.runId, a.actionId, a.code, a.result);
          }
          setStatus(run.roomId, run.runId, 'disconnected', 'Natero closed before this run was finished.');
          taken += 1;
        }
      });
      fs.renameSync(path.join(dir, file), path.join(dir, `${file}.imported`));
    }
    return taken;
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

  return { start, end, resume, setStatus, openRuns, openRunOf, usage, disconnectAll, importLegacy, beginAction, finishAction, buildResumeBrief, get };
}

module.exports = { createRunLog, actionKey, TIME_LIMITS, DEFAULT_LIMITS };
