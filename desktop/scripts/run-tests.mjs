// Runs every tests/*.test.cjs file, so a new test file can never be forgotten.
// The end-to-end files start a real Electron window and have their own command.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = readdirSync(path.join(root, 'tests'))
  .filter((f) => f.endsWith('.test.cjs') && !f.startsWith('e2e-'))
  .sort()
  .map((f) => path.join('tests', f));
const res = spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...files], { cwd: root, stdio: 'inherit' });
process.exit(res.status ?? 1);
