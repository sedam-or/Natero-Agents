'use strict';

/**
 * Natero v1.0.7 — Git Worktree Per-Task Isolation & 24-Hour Branch TTL Reaper
 * Executes IC agents in isolated git worktrees (default `.worktrees/<ticket-id>`,
 * registered in `.git/info/exclude`, optional sibling `../wt-<agent>-<ticket>`)
 * with strict 24h branch TTL tracking and dirty-safe cleanup (never force-deletes
 * uncommitted work).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { ok, err } = require('../core/result.cjs');
const { buildSafeGitWorktreeCommand } = require('../m3/fleet-ops.cjs');

const TICKET_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,48}$/;
const AGENT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,48}$/;
const DEFAULT_TTL_HOURS = 24;
const LEASES_FILENAME = '.natero-leases.json';

function resolveGitExcludePath(repoPath) {
  try {
    const out = execFileSync('git', ['-C', repoPath, 'rev-parse', '--git-path', 'info/exclude'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
    if (!out) return null;
    return path.isAbsolute(out) ? out : path.resolve(repoPath, out);
  } catch {
    return null;
  }
}

/**
 * Race-free `.git/info/exclude` registration (direct openSync + fstatSync, zero TOCTOU).
 */
function ensureGitInfoExclude(repoPath, pattern) {
  let fd = null;
  try {
    const excludePath = resolveGitExcludePath(repoPath);
    if (!excludePath) return false;
    fs.mkdirSync(path.dirname(excludePath), { recursive: true, mode: 0o700 });
    const flags = fs.constants.O_RDWR | fs.constants.O_CREAT | (fs.constants.O_NOFOLLOW || 0);
    fd = fs.openSync(excludePath, flags, 0o600);
    const content = fs.readFileSync(fd, 'utf8');
    const normalized = String(pattern || '').trim();
    if (!normalized) return false;
    const lines = content.split(/\r?\n/).map((l) => l.trim());
    if (lines.includes(normalized)) return true;
    const prefix = content.length > 0 && !content.endsWith('\n') ? '\n' : '';
    fs.writeSync(fd, `${prefix}${normalized}\n`);
    return true;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function checkGitRepoReady(repoPath) {
  const resolved = path.resolve(String(repoPath || ''));
  try {
    const isInside = execFileSync('git', ['-C', resolved, 'rev-parse', '--is-inside-work-tree'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
    if (isInside !== 'true') {
      return err('NOT_A_GIT_REPO', 'Workspace is not a git repository. Run `git init` to enable worktree isolation.');
    }
  } catch {
    return err('NOT_A_GIT_REPO', 'Workspace is not a git repository. Run `git init` to enable worktree isolation.');
  }

  try {
    execFileSync('git', ['-C', resolved, 'rev-parse', '--verify', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    });
  } catch {
    return err('UNBORN_HEAD', 'Repository has no commits yet — create an initial commit before creating worktrees.');
  }
  return ok(resolved);
}

function leasesFilePath(repoPath) {
  return path.join(path.resolve(repoPath), '.worktrees', LEASES_FILENAME);
}

function loadLeases(repoPath) {
  try {
    const raw = fs.readFileSync(leasesFilePath(repoPath), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.leases) ? parsed.leases : [];
  } catch {
    return [];
  }
}

function saveLeases(repoPath, leases) {
  const file = leasesFilePath(repoPath);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ schemaVersion: 1, leases }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, file);
}

function inspectWorktreeGitState(repoPath, worktreePath, branchName) {
  let exists = false;
  let dirtyFiles = [];
  let merged = false;
  try {
    const st = fs.statSync(worktreePath);
    exists = st.isDirectory();
  } catch {
    exists = false;
  }

  if (exists) {
    try {
      const porcelain = execFileSync('git', ['-C', worktreePath, 'status', '--porcelain'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 3000,
      });
      dirtyFiles = porcelain
        .split(/\r?\n/)
        .map((l) => l.trimEnd())
        .filter((l) => l.length > 3)
        .map((l) => l.slice(3).trim());
    } catch {
      // Treat unreadable worktree status as dirty fail-closed so we never lose data
      dirtyFiles = ['(status-unreadable)'];
    }
  }

  if (branchName) {
    try {
      const mergedOut = execFileSync('git', ['-C', repoPath, 'branch', '--merged', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 3000,
      });
      const branches = mergedOut
        .split(/\r?\n/)
        .map((l) => l.replace(/^[*+\s]+/, '').trim())
        .filter(Boolean);
      merged = branches.includes(branchName);
    } catch {
      merged = false;
    }
  }

  return { exists, dirtyFiles, merged };
}

/**
 * Provision (or idempotently reuse) an isolated git worktree for a task + agent.
 */
function ensureWorktreeForTask({
  repoPath,
  ticketId,
  agentId = 'ic',
  baseRef = 'HEAD',
  mode = 'internal',
  ttlHours = DEFAULT_TTL_HOURS,
  nowMs = Date.now(),
} = {}) {
  const tid = String(ticketId || '').trim();
  if (!TICKET_ID_RE.test(tid)) {
    return err('INVALID_TICKET_ID', `Ticket ID "${tid}" must match ${TICKET_ID_RE.source}`);
  }
  const aid = String(agentId || 'ic')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[^a-z0-9]+|-+$/g, '')
    .slice(0, 32) || 'ic';
  if (!AGENT_ID_RE.test(aid)) {
    return err('INVALID_AGENT_ID', `Invalid agentId "${aid}"`);
  }

  const repoCheck = checkGitRepoReady(repoPath);
  if (!repoCheck.ok) return repoCheck;
  const resolvedRepo = repoCheck.value;

  const safeTtlHours = Math.max(1, Math.min(24, Number(ttlHours) || DEFAULT_TTL_HOURS));
  const worktreePath = mode === 'external'
    ? path.resolve(resolvedRepo, '..', `wt-${aid}-${tid}`)
    : path.join(resolvedRepo, '.worktrees', tid);
  const branchName = `natero/${tid}/${aid}`;

  // Always exclude .worktrees/ in .git/info/exclude so git status stays spotless
  ensureGitInfoExclude(resolvedRepo, '.worktrees/');

  // Idempotent reuse if worktree already exists on disk
  const leases = loadLeases(resolvedRepo);
  const existingLease = leases.find((l) => l.ticketId === tid && l.status !== 'removed');
  if (existingLease) {
    const state = inspectWorktreeGitState(resolvedRepo, existingLease.worktreePath, existingLease.branchName);
    if (state.exists) {
      return ok({
        reused: true,
        lease: { ...existingLease, dirtyFiles: state.dirtyFiles, merged: state.merged },
      });
    }
  }

  if (mode === 'internal') {
    fs.mkdirSync(path.join(resolvedRepo, '.worktrees'), { recursive: true, mode: 0o700 });
  }

  const cmdRes = buildSafeGitWorktreeCommand({
    repoPath: resolvedRepo,
    worktreePath,
    branchName,
    baseRef,
  });
  if (!cmdRes.ok) return cmdRes;

  try {
    // Check if branch already exists (e.g. after manual folder deletion)
    let branchExists = false;
    try {
      execFileSync('git', ['-C', resolvedRepo, 'rev-parse', '--verify', `refs/heads/${branchName}`], {
        stdio: 'ignore',
        timeout: 2000,
      });
      branchExists = true;
    } catch {
      branchExists = false;
    }

    const args = branchExists
      ? ['-C', resolvedRepo, 'worktree', 'add', worktreePath, branchName]
      : cmdRes.value.args;
    execFileSync(cmdRes.value.executable, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15_000,
    });
  } catch (e) {
    return err('WORKTREE_CREATE_FAILED', `git worktree add failed: ${e.stderr || e.message}`);
  }

  const lease = {
    ticketId: tid,
    agentId: aid,
    branchName,
    worktreePath,
    mode: mode === 'external' ? 'external' : 'internal',
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + safeTtlHours * 3600_000).toISOString(),
    ttlHours: safeTtlHours,
    status: 'active',
  };

  const nextLeases = [...leases.filter((l) => l.ticketId !== tid), lease];
  saveLeases(resolvedRepo, nextLeases);

  return ok({
    reused: false,
    lease: { ...lease, dirtyFiles: [], merged: false },
  });
}

function listWorktrees(repoPath, { nowMs = Date.now() } = {}) {
  const repoCheck = checkGitRepoReady(repoPath);
  if (!repoCheck.ok) return repoCheck;
  const resolvedRepo = repoCheck.value;
  const leases = loadLeases(resolvedRepo);

  const enriched = leases.map((l) => {
    if (l.status === 'removed') return { ...l, dirtyFiles: [], merged: true, ttlRemainingMs: 0 };
    const state = inspectWorktreeGitState(resolvedRepo, l.worktreePath, l.branchName);
    if (!state.exists) {
      return { ...l, status: 'removed', dirtyFiles: [], merged: state.merged, ttlRemainingMs: 0 };
    }
    const expMs = Date.parse(l.expiresAt);
    const remaining = Number.isFinite(expMs) ? Math.max(0, expMs - nowMs) : 0;
    const expired = Number.isFinite(expMs) && nowMs > expMs;
    let status = 'active';
    if (expired) {
      status = state.dirtyFiles.length > 0 ? 'expired-dirty' : 'expired-clean';
    }
    return {
      ...l,
      status,
      dirtyFiles: state.dirtyFiles,
      merged: state.merged,
      ttlRemainingMs: remaining,
    };
  });

  return ok(enriched);
}

/**
 * Reap expired (>24h) worktrees SAFELY:
 *  - NEVER deletes dirty worktrees (marks `expired-dirty`)
 *  - NEVER force-deletes unmerged branches (marks `expired-clean`)
 *  - Removes clean + merged expired worktrees via `git worktree remove` + `git branch -d`
 */
function reapExpiredWorktrees(repoPath, { nowMs = Date.now(), dryRun = false, inUse = [] } = {}) {
  const busy = new Set(inUse.filter(Boolean).map((p) => path.resolve(p)));
  const listRes = listWorktrees(repoPath, { nowMs });
  if (!listRes.ok) return listRes;
  const resolvedRepo = path.resolve(repoPath);
  const items = listRes.value;

  const removed = [];
  const protectedDirty = [];
  const awaitingMerge = [];
  const nextLeases = [];

  for (const item of items) {
    // A folder with a running agent in it is never cleaned up, however old it is.
    if (item.status === 'removed' || item.status === 'active' || busy.has(path.resolve(item.worktreePath))) {
      nextLeases.push({
        ticketId: item.ticketId,
        agentId: item.agentId,
        branchName: item.branchName,
        worktreePath: item.worktreePath,
        mode: item.mode,
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
        ttlHours: item.ttlHours,
        status: item.status,
      });
      continue;
    }

    if (item.status === 'expired-dirty') {
      protectedDirty.push({ ticketId: item.ticketId, dirtyFiles: item.dirtyFiles });
      nextLeases.push({
        ticketId: item.ticketId,
        agentId: item.agentId,
        branchName: item.branchName,
        worktreePath: item.worktreePath,
        mode: item.mode,
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
        ttlHours: item.ttlHours,
        status: 'expired-dirty',
      });
      continue;
    }

    // expired-clean: only auto-remove if branch is already merged into HEAD
    if (!item.merged) {
      awaitingMerge.push({ ticketId: item.ticketId, branchName: item.branchName });
      nextLeases.push({
        ticketId: item.ticketId,
        agentId: item.agentId,
        branchName: item.branchName,
        worktreePath: item.worktreePath,
        mode: item.mode,
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
        ttlHours: item.ttlHours,
        status: 'expired-clean',
      });
      continue;
    }

    if (!dryRun) {
      try {
        execFileSync('git', ['-C', resolvedRepo, 'worktree', 'remove', item.worktreePath], {
          stdio: 'ignore',
          timeout: 10_000,
        });
        execFileSync('git', ['-C', resolvedRepo, 'branch', '-d', item.branchName], {
          stdio: 'ignore',
          timeout: 5000,
        });
      } catch {
        // Leave intact if git refuses removal
        awaitingMerge.push({ ticketId: item.ticketId, branchName: item.branchName });
        nextLeases.push({
          ticketId: item.ticketId,
          agentId: item.agentId,
          branchName: item.branchName,
          worktreePath: item.worktreePath,
          mode: item.mode,
          createdAt: item.createdAt,
          expiresAt: item.expiresAt,
          ttlHours: item.ttlHours,
          status: 'expired-clean',
        });
        continue;
      }
    }
    removed.push({ ticketId: item.ticketId, branchName: item.branchName });
    nextLeases.push({
      ticketId: item.ticketId,
      agentId: item.agentId,
      branchName: item.branchName,
      worktreePath: item.worktreePath,
      mode: item.mode,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt,
      ttlHours: item.ttlHours,
      status: 'removed',
    });
  }

  if (!dryRun) saveLeases(resolvedRepo, nextLeases);
  return ok({ removed, protectedDirty, awaitingMerge, dryRun: Boolean(dryRun) });
}

const git = (cwd, args, timeout = 20_000) =>
  execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout });
const gitProblem = (e) => String(e.stderr || e.message || e).trim().split(/\r?\n/).slice(0, 4).join(' ');

/** Natero's and the CLIs' own files, and anything that may hold a secret, never go into a ticket's commit. */
const NOT_WORK = ['.natero', '.agents', '.commandcode', '.env', '.env.*', '*.pem', '*.key'];
const WORK_ONLY = ['--', '.', ...NOT_WORK.flatMap((p) => [`:(exclude,glob)${p}`, `:(exclude,glob)${p}/**`, `:(exclude,glob)**/${p}`])];

/** Changed files of a ticket that are not committed yet. */
function pendingWork(worktreePath) {
  return git(worktreePath, ['status', '--porcelain', '--untracked-files=all', ...WORK_ONLY])
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.slice(3));
}

function findLease(repoPath, ticketId) {
  return loadLeases(repoPath).find((l) => l.ticketId === ticketId && l.status !== 'removed' && fs.existsSync(l.worktreePath)) || null;
}

/** Commits what an agent left uncommitted, on the ticket's own branch, so others can build on it. */
function commitTicketWork(repoPath, { ticketId, title = '' }) {
  const lease = findLease(repoPath, ticketId);
  if (!lease) return ok({ committed: false });
  try {
    if (!pendingWork(lease.worktreePath).length) return ok({ committed: false });
    git(lease.worktreePath, ['add', '-A', ...WORK_ONLY]);
    git(lease.worktreePath, ['commit', '-m', `${ticketId}: ${String(title).replace(/\s+/g, ' ').trim().slice(0, 100) || 'work of this ticket'}`], 60_000);
    return ok({ committed: true });
  } catch (e) {
    return err('COMMIT_FAILED', gitProblem(e));
  }
}

const isAncestor = (cwd, branch) => {
  try {
    git(cwd, ['merge-base', '--is-ancestor', branch, 'HEAD']);
    return true;
  } catch {
    return false;
  }
};

function mergeInto(cwd, branch, message) {
  if (isAncestor(cwd, branch)) return ok({ merged: false });
  try {
    git(cwd, ['merge', '--no-ff', '-m', message, branch], 60_000);
    return ok({ merged: true });
  } catch (e) {
    let files = [];
    try {
      files = git(cwd, ['diff', '--name-only', '--diff-filter=U']).split(/\r?\n/).filter(Boolean);
      if (files.length) git(cwd, ['merge', '--abort']);
    } catch {
      // Git refused before it changed anything, so there is nothing to undo.
    }
    return err(files.length ? 'MERGE_CONFLICT' : 'MERGE_REFUSED', files.length ? `Both sides changed ${files.join(', ')}.` : gitProblem(e), { files });
  }
}

/** Brings the results of the tickets this one builds on into its worktree. */
function pullDependencies(repoPath, { ticketId, dependsOn = [] }) {
  const lease = findLease(repoPath, ticketId);
  const result = { added: [], failed: [] };
  if (!lease) return result;
  for (const dep of dependsOn) {
    const from = findLease(repoPath, dep);
    if (!from) continue;
    // The user may have moved it to done by hand, before anything was committed.
    commitTicketWork(repoPath, { ticketId: dep });
    const res = mergeInto(lease.worktreePath, from.branchName, `Bring in ${dep} for ${ticketId}`);
    if (!res.ok) result.failed.push({ ticketId: dep, branch: from.branchName, error: res.error.message });
    else if (res.value.merged) result.added.push(dep);
  }
  return result;
}

/** Puts a finished ticket into the branch that is checked out in the project folder. The worktree stays. */
function mergeTicketIntoProject(repoPath, { ticketId, title = '' }) {
  const repoCheck = checkGitRepoReady(repoPath);
  if (!repoCheck.ok) return repoCheck;
  const lease = findLease(repoCheck.value, ticketId);
  if (!lease) return err('WORKTREE_NOT_FOUND', `${ticketId} has no separate copy of the project.`);
  const committed = commitTicketWork(repoCheck.value, { ticketId, title });
  if (!committed.ok) return committed;
  const files = git(repoCheck.value, ['diff', '--name-only', `HEAD...${lease.branchName}`]).split(/\r?\n/).filter(Boolean);
  const res = mergeInto(repoCheck.value, lease.branchName, `${ticketId}: ${title || 'merge ticket'}`);
  return res.ok ? ok({ ticketId, merged: res.value.merged, files }) : res;
}

/** What a ticket itself changed, for the user's review. Files it only received from earlier tickets are left out. */
function ticketChanges(repoPath, { ticketId, title = '', maxChars = 60_000 }) {
  const repoCheck = checkGitRepoReady(repoPath);
  if (!repoCheck.ok) return repoCheck;
  const lease = findLease(repoCheck.value, ticketId);
  if (!lease) return ok({ files: [], diff: '', truncated: false, folder: null });
  const committed = commitTicketWork(repoCheck.value, { ticketId, title });
  if (!committed.ok) return committed;
  try {
    const own = ['log', '--first-parent', '--no-merges', '--reverse', '--format='];
    const range = `HEAD..${lease.branchName}`;
    const files = [...new Set(git(repoCheck.value, [...own, '--name-only', range]).split(/\r?\n/).filter(Boolean))];
    const diff = files.length ? git(repoCheck.value, [...own, '-p', '--unified=3', range]).trim() : '';
    return ok({ files, diff: diff.slice(0, maxChars), truncated: diff.length > maxChars, folder: lease.worktreePath });
  } catch (e) {
    return err('CHANGES_UNREADABLE', gitProblem(e));
  }
}

/** The ticket whose own folder this is, or null for any other folder. */
function ticketOfFolder(repoPath, folder) {
  if (!repoPath || !folder) return null;
  const rel = path.relative(path.join(path.resolve(repoPath), '.worktrees'), path.resolve(folder));
  return !rel || rel.startsWith('..') || path.isAbsolute(rel) ? null : rel.split(path.sep)[0];
}

/** Tickets whose work is not in the project folder yet. */
function unmergedTickets(repoPath) {
  const repoCheck = checkGitRepoReady(repoPath);
  if (!repoCheck.ok) return [];
  return loadLeases(repoCheck.value)
    .filter((l) => l.status !== 'removed' && fs.existsSync(l.worktreePath))
    .filter((l) => {
      try {
        return !isAncestor(repoCheck.value, l.branchName) || pendingWork(l.worktreePath).length > 0;
      } catch {
        return false;
      }
    })
    .map((l) => l.ticketId);
}

function removeWorktreeForTask(repoPath, { ticketId, force = false } = {}) {
  const tid = String(ticketId || '').trim();
  if (!TICKET_ID_RE.test(tid)) {
    return err('INVALID_TICKET_ID', `Invalid ticketId "${tid}".`);
  }
  const repoCheck = checkGitRepoReady(repoPath);
  if (!repoCheck.ok) return repoCheck;
  const resolvedRepo = repoCheck.value;
  const leases = loadLeases(resolvedRepo);
  const lease = leases.find((l) => l.ticketId === tid);
  if (!lease) {
    return err('WORKTREE_NOT_FOUND', `No worktree lease found for "${tid}".`);
  }

  const state = inspectWorktreeGitState(resolvedRepo, lease.worktreePath, lease.branchName);
  if (state.exists && state.dirtyFiles.length > 0 && !force) {
    return err(
      'WORKTREE_DIRTY_REFUSED',
      `Worktree "${tid}" has ${state.dirtyFiles.length} uncommitted file(s). Confirm force removal explicitly.`,
      { dirtyFiles: state.dirtyFiles }
    );
  }

  try {
    if (state.exists) {
      const rmArgs = force
        ? ['-C', resolvedRepo, 'worktree', 'remove', '--force', lease.worktreePath]
        : ['-C', resolvedRepo, 'worktree', 'remove', lease.worktreePath];
      execFileSync('git', rmArgs, { stdio: 'ignore', timeout: 10_000 });
    }
    if (lease.branchName) {
      const brFlag = force ? '-D' : '-d';
      try {
        execFileSync('git', ['-C', resolvedRepo, 'branch', brFlag, lease.branchName], {
          stdio: 'ignore',
          timeout: 5000,
        });
      } catch {
        // Ignore if branch already deleted or unmerged without force
      }
    }
  } catch (e) {
    return err('WORKTREE_REMOVE_FAILED', `Failed to remove worktree: ${e.message}`);
  }

  const nextLeases = leases.map((l) => (l.ticketId === tid ? { ...l, status: 'removed' } : l));
  saveLeases(resolvedRepo, nextLeases);
  return ok({ ticketId: tid, removed: true, forced: Boolean(force) });
}

module.exports = {
  ticketOfFolder,
  DEFAULT_TTL_HOURS,
  commitTicketWork,
  pullDependencies,
  mergeTicketIntoProject,
  ticketChanges,
  unmergedTickets,
  ensureGitInfoExclude,
  checkGitRepoReady,
  ensureWorktreeForTask,
  listWorktrees,
  reapExpiredWorktrees,
  removeWorktreeForTask,
};
