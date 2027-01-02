# Database schema

Project data is in `state.db`, a SQLite database. Its schema version is 1.

Generated from the source at tag `v3.0.0-beta.1`.

## Version 1

```sql
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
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
CREATE INDEX messages_waiting ON messages (status, agent_id, created_at);
```
