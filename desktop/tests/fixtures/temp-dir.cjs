'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * A folder for one test, removed after it. Windows cannot delete an open database, so whatever
 * was opened in the folder is handed to `closes` and closed first.
 */
function tempDir(t, prefix = 'natero-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const open = [];
  t.after(() => {
    for (const handle of open.splice(0).reverse()) {
      try {
        handle.close();
      } catch {
        // The test closed it itself.
      }
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  closers.set(dir, open);
  return dir;
}

const closers = new Map();
const closes = (dir, handle) => {
  closers.get(dir).push(handle);
  return handle;
};

module.exports = { tempDir, closes };
