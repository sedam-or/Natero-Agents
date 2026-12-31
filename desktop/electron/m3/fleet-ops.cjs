'use strict';

/**
 * Natero M3 — Fleet Operations (#51)
 * Agent Teams DAG runner spec, role morphing, session-clean forking,
 * fresh-context handoff summaries, safe parameterized git worktree command builder,
 * and deterministic model/cost routing.
 */

const path = require('path');
const { ok, err } = require('../core/result.cjs');
const {requireNonEmptyString } = require('../core/validation.cjs');

const GIT_BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,120}$/;
const GIT_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._/^~-]{0,120}$/;
const SHELL_META_RE = /[;&|`$<>\\!\n\r\0]/;

function buildSafeGitWorktreeCommand({
  repoPath,
  worktreePath,
  branchName,
  baseRef = 'HEAD',
} = {}) {
  const repoRes = requireNonEmptyString(repoPath, 'repoPath', 4096);
  if (!repoRes.ok) return repoRes;
  const wtRes = requireNonEmptyString(worktreePath, 'worktreePath', 4096);
  if (!wtRes.ok) return wtRes;
  const branchRes = requireNonEmptyString(branchName, 'branchName', 120);
  if (!branchRes.ok) return branchRes;
  const baseRes = requireNonEmptyString(baseRef, 'baseRef', 120);
  if (!baseRes.ok) return baseRes;

  for (const [label, val] of [
    ['repoPath', repoRes.value],
    ['worktreePath', wtRes.value],
    ['branchName', branchRes.value],
    ['baseRef', baseRes.value],
  ]) {
    if (SHELL_META_RE.test(val)) {
      return err('UNSAFE_ARGUMENT', `${label} contains disallowed shell characters`);
    }
  }

  if (branchRes.value.startsWith('-') || branchRes.value.includes('..') || !GIT_BRANCH_RE.test(branchRes.value)) {
    return err('INVALID_BRANCH', `Invalid git branch name: "${branchRes.value}"`);
  }
  if (baseRes.value.startsWith('-') || baseRes.value.includes('..') || !GIT_REF_RE.test(baseRes.value)) {
    return err('INVALID_REF', `Invalid git base ref: "${baseRes.value}"`);
  }

  const resolvedRepo = path.resolve(repoRes.value);
  const resolvedWt = path.resolve(wtRes.value);
  if (resolvedRepo === resolvedWt) {
    return err('INVALID_WORKTREE_PATH', 'worktreePath must differ from repoPath');
  }

  return ok({
    executable: 'git',
    args: ['-C', resolvedRepo, 'worktree', 'add', '-b', branchRes.value, resolvedWt, baseRes.value],
    cwd: resolvedRepo,
    shell: false,
  });
}

module.exports = { buildSafeGitWorktreeCommand };
