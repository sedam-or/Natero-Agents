'use strict';

/**
 * The programs an agent started, and their programs, so that "stop" can mean all of them
 * and Natero can say how many are really gone.
 */

const fs = require('fs');
const { execFileSync } = require('child_process');

/** Every process as { pid, ppid, born }. `born` tells a process from a later one with the same number. */
function listProcesses(platform = process.platform) {
  if (platform === 'win32') {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.CreationDate.Ticks)" }'],
      { encoding: 'utf8', windowsHide: true, timeout: 20_000 }
    );
    return out.split(/\r?\n/).filter(Boolean).map((line) => {
      const [pid, ppid, born] = line.trim().split(' ');
      return { pid: Number(pid), ppid: Number(ppid), born: born || '' };
    });
  }
  if (platform === 'linux') {
    const found = [];
    for (const name of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(name)) continue;
      try {
        const stat = fs.readFileSync(`/proc/${name}/stat`, 'utf8');
        // The program name may contain spaces and brackets, so read after the last one.
        const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
        if (fields[0] !== 'Z') found.push({ pid: Number(name), ppid: Number(fields[1]), born: fields[19] });
      } catch {
        // It ended while we were looking.
      }
    }
    return found;
  }
  const out = execFileSync('ps', ['-axo', 'pid=,ppid=,lstart='], { encoding: 'utf8' });
  return out.split('\n').filter(Boolean).map((line) => {
    const [pid, ppid, ...born] = line.trim().split(/\s+/);
    return { pid: Number(pid), ppid: Number(ppid), born: born.join(' ') };
  });
}

/** The given processes and everything below them. */
function treeOf(rootPids, processes = listProcesses()) {
  const children = new Map();
  for (const p of processes) children.set(p.ppid, [...(children.get(p.ppid) || []), p]);
  const byPid = new Map(processes.map((p) => [p.pid, p]));
  const seen = new Map();
  const queue = rootPids.map((pid) => byPid.get(pid)).filter(Boolean);
  while (queue.length) {
    const next = queue.pop();
    if (seen.has(next.pid) || next.pid === process.pid) continue;
    seen.set(next.pid, next);
    queue.push(...(children.get(next.pid) || []));
  }
  return [...seen.values()];
}

function stillRunning(tree, processes = listProcesses()) {
  const now = new Map(processes.map((p) => [p.pid, p.born]));
  return tree.filter((p) => now.get(p.pid) === p.born);
}

/** Force the survivors to stop. Returns { processes, left }: how many there were and how many remain. */
async function endTree(tree, { waitMs = 3000 } = {}) {
  const pause = () => new Promise((r) => setTimeout(r, 150));
  let left = stillRunning(tree);
  const until = Date.now() + waitMs;
  while (left.length && Date.now() < until) {
    for (const p of left) {
      try {
        process.kill(p.pid, 'SIGKILL');
      } catch {
        // Already gone, or not ours to stop; the count below tells which.
      }
    }
    await pause();
    left = stillRunning(tree);
  }
  return { processes: tree.length, left: left.length };
}

module.exports = { listProcesses, treeOf, stillRunning, endTree };
