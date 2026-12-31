'use strict';

/**
 * The SQLite file behind Natero's data.
 *
 * Every project and every item in one of its lists is its own row with its own version, so a
 * save writes only what changed, inside one transaction. A process that dies in the middle
 * leaves the previous version, never a half written one.
 */

// node:sqlite works without a flag from Node 22.13 but still announces itself as experimental.
const emitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...rest) => {
  if (String(warning).includes('SQLite is an experimental')) return;
  emitWarning(warning, ...rest);
};
const { DatabaseSync } = require('node:sqlite');
process.emitWarning = emitWarning;

const MIGRATIONS = [
  `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE rooms (id TEXT PRIMARY KEY, pos INTEGER NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL);
   CREATE TABLE items (
     room_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,
     pos INTEGER NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL,
     PRIMARY KEY (room_id, kind, id)
   );
   CREATE TABLE runs (
     id TEXT PRIMARY KEY, room_id TEXT NOT NULL, ticket_id TEXT NOT NULL,
     agent_id TEXT NOT NULL, agent_name TEXT NOT NULL, prompt TEXT NOT NULL,
     status TEXT NOT NULL, reason TEXT NOT NULL, status_since TEXT NOT NULL,
     started_at TEXT NOT NULL, last_at TEXT NOT NULL, resumes INTEGER NOT NULL DEFAULT 0,
     kind TEXT NOT NULL DEFAULT 'work'
   );
   CREATE UNIQUE INDEX one_run_per_ticket ON runs (room_id, ticket_id)
     WHERE kind = 'work' AND status IN ('queued','starting','running','needs_user','waiting_quota','disconnected');
   CREATE INDEX runs_by_room ON runs (room_id, started_at);
   CREATE TABLE run_actions (
     id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
     key TEXT NOT NULL, label TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0,
     replay INTEGER NOT NULL DEFAULT 0, code INTEGER, result TEXT
   );
   CREATE INDEX actions_by_run ON run_actions (run_id);
   CREATE TABLE messages (
     id TEXT PRIMARY KEY, room_id TEXT NOT NULL, agent_id TEXT NOT NULL, body TEXT NOT NULL,
     status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, error TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL
   );
   CREATE INDEX messages_waiting ON messages (status, agent_id, created_at);`,
];

function migrate(db) {
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > MIGRATIONS.length) {
    throw new Error('This data was written by a newer Natero. Update Natero to open it.');
  }
  for (let i = version; i < MIGRATIONS.length; i += 1) {
    transaction(db, () => {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }
}

const open = new WeakMap();

/** Runs `fn` as one write. Nested calls join the outer transaction. */
function transaction(db, fn) {
  if (open.get(db)) return fn();
  db.exec('BEGIN IMMEDIATE');
  open.set(db, true);
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    open.set(db, false);
  }
}

function openDatabase(file) {
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;');
    const check = db.prepare('PRAGMA quick_check').get().quick_check;
    if (check !== 'ok') throw new Error(`The database is damaged: ${check}`);
    migrate(db);
  } catch (err) {
    db.close();
    throw err;
  }
  return db;
}

/** A list whose entries can be told apart is stored one row per entry. */
function isItemList(value) {
  if (!Array.isArray(value)) return false;
  const seen = new Set();
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string' || seen.has(item.id)) return false;
    seen.add(item.id);
  }
  return true;
}

function splitRoom(room) {
  const head = {};
  const lists = {};
  for (const [key, value] of Object.entries(room)) {
    if (value === undefined) continue;
    if (isItemList(value)) {
      // The key keeps its place, so the project reads back in the order it was written.
      head[key] = null;
      lists[key] = value;
    } else {
      head[key] = value;
    }
  }
  return { head: JSON.stringify({ room: head, lists: Object.keys(lists) }), lists };
}

function readDocument(db) {
  const meta = db.prepare("SELECT value FROM meta WHERE key = 'document'").get();
  if (!meta) return null;
  const doc = JSON.parse(meta.value);
  const items = db.prepare('SELECT data FROM items WHERE room_id = ? AND kind = ? ORDER BY pos');
  doc.rooms = db
    .prepare('SELECT id, data FROM rooms ORDER BY pos')
    .all()
    .map((row) => {
      const { room, lists } = JSON.parse(row.data);
      for (const kind of lists) room[kind] = items.all(row.id, kind).map((r) => JSON.parse(r.data));
      return room;
    });
  return doc;
}

/** Writes the document, touching only the rows whose content or place changed. */
function writeDocument(db, state) {
  transaction(db, () => {
    const { rooms, ...rest } = state;
    db.prepare("INSERT INTO meta (key, value) VALUES ('document', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(JSON.stringify({ ...rest, rooms: null }));

    const oldRooms = new Map(db.prepare('SELECT id, pos, data FROM rooms').all().map((r) => [r.id, r]));
    const oldItems = new Map(db.prepare('SELECT room_id, kind, id, pos, data FROM items').all().map((r) => [JSON.stringify([r.room_id, r.kind, r.id]), r]));
    const putRoom = db.prepare(
      'INSERT INTO rooms (id, pos, version, data) VALUES (?, ?, 1, ?) ' +
        'ON CONFLICT(id) DO UPDATE SET pos = excluded.pos, data = excluded.data, version = version + (data <> excluded.data)'
    );
    const putItem = db.prepare(
      'INSERT INTO items (room_id, kind, id, pos, version, data) VALUES (?, ?, ?, ?, 1, ?) ' +
        'ON CONFLICT(room_id, kind, id) DO UPDATE SET pos = excluded.pos, data = excluded.data, version = version + (data <> excluded.data)'
    );
    rooms.forEach((room, pos) => {
      const { head, lists } = splitRoom(room);
      const before = oldRooms.get(room.id);
      oldRooms.delete(room.id);
      if (!before || before.pos !== pos || before.data !== head) putRoom.run(room.id, pos, head);
      for (const [kind, list] of Object.entries(lists)) {
        list.forEach((item, at) => {
          const key = JSON.stringify([room.id, kind, item.id]);
          const data = JSON.stringify(item);
          const was = oldItems.get(key);
          oldItems.delete(key);
          if (!was || was.pos !== at || was.data !== data) putItem.run(room.id, kind, item.id, at, data);
        });
      }
    });
    const dropRoom = db.prepare('DELETE FROM rooms WHERE id = ?');
    for (const id of oldRooms.keys()) dropRoom.run(id);
    const dropItem = db.prepare('DELETE FROM items WHERE room_id = ? AND kind = ? AND id = ?');
    for (const row of oldItems.values()) dropItem.run(row.room_id, row.kind, row.id);
  });
}

module.exports = { openDatabase, transaction, readDocument, writeDocument };
