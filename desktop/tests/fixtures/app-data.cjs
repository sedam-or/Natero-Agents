'use strict';

// Reads and damages the data of a running or stopped app, given the path of its (v2) state.json.
const fs = require('fs');
const path = require('path');
const { openDatabase, readDocument, writeDocument } = require('../../electron/state/db.cjs');

const databaseOf = (stateFile) => path.join(path.dirname(stateFile), 'state.db');

/** What the app has saved. Before its first save that is the file the test seeded. */
function readState(stateFile) {
  if (!fs.existsSync(databaseOf(stateFile))) return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const db = openDatabase(databaseOf(stateFile));
  try {
    return readDocument(db);
  } finally {
    db.close();
  }
}

/** Puts data under a running app, as another writer would. */
function writeState(stateFile, state) {
  const db = openDatabase(databaseOf(stateFile));
  try {
    writeDocument(db, state);
  } finally {
    db.close();
  }
}

/** Only while the app is not running. */
function damageDatabase(stateFile, content) {
  const file = databaseOf(stateFile);
  for (const suffix of ['-wal', '-shm']) fs.rmSync(`${file}${suffix}`, { force: true });
  fs.writeFileSync(file, content);
  return file;
}

module.exports = { readState, writeState, damageDatabase, databaseOf };
