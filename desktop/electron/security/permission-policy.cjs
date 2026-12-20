'use strict';

/**
 * Selective Turbo-Mode permission policy ("skip permission prompts, and what still asks").
 * Routine edits, reads, builds, and tests run unprompted in Turbo Mode; irreversible,
 * production-impacting, credential-reading, or outbound actions ALWAYS require step-up approval.
 */

const ALWAYS_ASK_RULES = Object.freeze([
  { id: 'DESTRUCTIVE_RM_ROOT', severity: 'critical', re: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f?\s+(?:\/|~|\$HOME|\*)(?=$|\s|[;&|])/, reason: 'Recursive deletion targeting root/home/wildcard' },
  { id: 'GIT_FORCE_PUSH', severity: 'high', re: /\bgit\s+push\b[^\n]*(?:--force|-f|--force-with-lease)\b/, reason: 'Force-push rewrites shared git history' },
  { id: 'GIT_HARD_RESET', severity: 'high', re: /\bgit\s+(?:reset\s+--hard|clean\s+-[a-zA-Z]*f[a-zA-Z]*d)\b/, reason: 'Discards uncommitted workspace changes permanently' },
  { id: 'DB_DESTRUCTIVE_SQL', severity: 'critical', re: /\b(?:DROP\s+(?:TABLE|DATABASE|SCHEMA)|TRUNCATE\s+TABLE)\b/i, reason: 'Destructive database DDL command' },
  { id: 'SECRET_FILE_READ', severity: 'high', re: /\b(?:cat|less|head|tail|cp|scp|tar)\b[^\n]*(?:~\/\.ssh|id_ed25519|id_rsa|\/etc\/shadow|\.env\.prod)/i, reason: 'Direct access to private keys or production secrets' },
  { id: 'CHMOD_WORLD_WRITABLE', severity: 'medium', re: /\bchmod\s+(?:-R\s+)?0?777\b/, reason: 'Grants world-writable permissions' },
  { id: 'CURL_PIPE_SHELL', severity: 'critical', re: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/i, reason: 'Executes unverified remote script directly' },
  { id: 'PROD_DEPLOY_KEYWORD', severity: 'high', re: /\b(?:kubectl\s+delete|terraform\s+destroy|docker\s+system\s+prune\s+-a)\b/i, reason: 'Destructive infrastructure operation' },
]);

function evaluateCommandPolicy(command, { turboEnabled = true } = {}) {
  if (typeof command !== 'string' || !command.trim()) {
    return { action: 'ask', ruleId: 'EMPTY_COMMAND', severity: 'low', reason: 'Empty or non-string command' };
  }
  for (const rule of ALWAYS_ASK_RULES) {
    if (rule.re.test(command)) {
      return {
        action: 'ask',
        ruleId: rule.id,
        severity: rule.severity,
        reason: rule.reason,
      };
    }
  }
  return turboEnabled
    ? { action: 'allow', ruleId: 'TURBO_DEFAULT_ALLOW', severity: 'none', reason: 'Allowed under Turbo Mode with git checkpoint containment' }
    : { action: 'ask', ruleId: 'SAFE_MODE_DEFAULT_ASK', severity: 'low', reason: 'Turbo Mode is disabled' };
}

function getPolicySummary() {
  return {
    turboSkips: ['file reads/edits in workspace', 'unit/E2E tests', 'linters & builds', 'safe git status/diff/add/commit'],
    alwaysAsks: ALWAYS_ASK_RULES.map((r) => ({ id: r.id, severity: r.severity, reason: r.reason })),
  };
}

module.exports = {
  ALWAYS_ASK_RULES,
  evaluateCommandPolicy,
  getPolicySummary,
};
