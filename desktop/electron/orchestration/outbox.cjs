'use strict';

/**
 * Messages on their way to an agent, kept in the database.
 *
 *   queued    waiting for its turn in this process
 *   sending   being typed into the terminal
 *   delivered the terminal showed it
 *   held      was still queued when Natero closed; goes out when the agent runs again
 *   failed    did not arrive, or nobody knows; the user decides
 *
 * A message is typed at most once by Natero itself: one that was being typed when the app died
 * is reported instead of sent again.
 */

const crypto = require('crypto');
const { transaction } = require('../state/db.cjs');

const KEEP_DELIVERED_MS = 7 * 24 * 3_600_000;
const HELD_MAX_MS = 24 * 3_600_000;

function createOutbox({ db: database, now = () => new Date().toISOString() }) {
  const exec = (sql, ...args) => database().prepare(sql).run(...args);
  const all = (sql, ...args) => database().prepare(sql).all(...args);
  const shape = (r) => ({ id: r.id, roomId: r.room_id, agentId: r.agent_id, text: r.body, status: r.status, error: r.error, attempts: r.attempts, createdAt: r.created_at });

  function add(roomId, agentId, text) {
    const id = crypto.randomUUID();
    const at = now();
    exec(
      "INSERT INTO messages (id, room_id, agent_id, body, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'queued', ?, ?)",
      id, roomId, agentId, String(text), at, at
    );
    return id;
  }

  const move = (id, from, status, error = '') =>
    exec(
      `UPDATE messages SET status = ?, error = ?, updated_at = ?, attempts = attempts + (? = 'sending')
       WHERE id = ? AND status IN (${from.map((s) => `'${s}'`).join(',')})`,
      status, error, now(), status, id
    ).changes === 1;

  /** False when the message is no longer waiting, so it must not be typed. */
  const sending = (id) => move(id, ['queued', 'held'], 'sending');
  const delivered = (id) => move(id, ['queued', 'held', 'sending'], 'delivered');
  const failed = (id, error) => move(id, ['queued', 'held', 'sending'], 'failed', String(error || 'It did not arrive.'));

  const problems = (roomId) => all("SELECT * FROM messages WHERE room_id = ? AND status = 'failed' ORDER BY created_at, rowid", roomId).map(shape);
  const held = (agentId) => all("SELECT * FROM messages WHERE agent_id = ? AND status = 'held' ORDER BY created_at, rowid", agentId).map(shape);
  const recent = (roomId, limit = 30) =>
    all('SELECT * FROM messages WHERE room_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?', roomId, limit).reverse().map(shape);
  const get = (id) => all('SELECT * FROM messages WHERE id = ?', id).map(shape)[0] || null;
  const remove = (id) => exec("DELETE FROM messages WHERE id = ? AND status IN ('failed', 'held')", id).changes === 1;

  /** Called once at startup, before anything is sent. */
  function recover() {
    const at = now();
    const before = (ms) => new Date(Date.parse(at) - ms).toISOString();
    transaction(database(), () => {
      exec("UPDATE messages SET status = 'failed', error = 'Natero closed while sending it. Check the terminal before you send it again.', updated_at = ? WHERE status = 'sending'", at);
      exec("UPDATE messages SET status = 'held', updated_at = ? WHERE status = 'queued'", at);
      exec("UPDATE messages SET status = 'failed', error = 'It waited more than a day for its agent.', updated_at = ? WHERE status = 'held' AND created_at < ?", at, before(HELD_MAX_MS));
      exec("DELETE FROM messages WHERE status = 'delivered' AND updated_at < ?", before(KEEP_DELIVERED_MS));
    });
  }

  return { add, sending, delivered, failed, problems, recent, held, get, remove, recover };
}

module.exports = { createOutbox };
