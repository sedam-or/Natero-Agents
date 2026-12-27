'use strict';

const path = require('path');
const { ok, err } = require('../core/result.cjs');
const { resolveBinaryCrossPlatform } = require('../platform/paths.cjs');

/**
 * Authoritative Natero Agent CLI Catalog (26 CLIs).
 * Supports multi-account profile env isolation, reasoning effort flags,
 * resume metadata, WSL wrapping, and startup preflight diagnostics.
 */
const CLI_CATALOG = Object.freeze([
  { id: 'antigravity', label: 'Antigravity CLI', bin: 'agy', turboFlags: ['--dangerously-skip-permissions'], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: '--effort' },
  { id: 'commandcode', label: 'CommandCode CLI', bin: 'cmd', aliases: ['cmd'], turboFlags: ['--yolo', '--tools-all', '--skip-onboarding'], readOnlyFlags: ['--permission-mode', 'plan', '--skip-onboarding'], scopedFlags: ['--permission-mode', 'accept-edits', '-t', '--skip-onboarding'], supportsResume: true, supportsMcp: true, supportsWorktree: true, supportsLocalOnly: true, profileEnv: 'XDG_CONFIG_HOME', modelFlag: '-m', effortFlag: '--effort', defaultModel: 'deepseek/deepseek-v4.1-flash' },
  { id: 'claude', label: 'Claude Code', bin: 'claude', turboFlags: ['--dangerously-skip-permissions'], supportsResume: true, supportsMcp: true, profileEnv: 'CLAUDE_CONFIG_DIR', effortFlag: '--effort' },
  { id: 'codex', label: 'OpenAI Codex CLI', bin: 'codex', turboFlags: ['--dangerously-bypass-approvals-and-sandbox'], supportsResume: true, supportsMcp: true, profileEnv: 'CODEX_HOME', effortFlag: '-c' },
  { id: 'copilot', label: 'GitHub Copilot CLI', bin: 'copilot', turboFlags: ['--allow-all-tools'], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'cursor', label: 'Cursor CLI', bin: 'cursor-agent', turboFlags: ['--force'], supportsResume: true, supportsMcp: true, profileEnv: 'CURSOR_CONFIG_DIR', effortFlag: null },
  { id: 'opencode', label: 'OpenCode', bin: 'opencode', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', turboFlags: ['--yolo'], supportsResume: true, supportsMcp: true, profileEnv: 'GEMINI_CLI_HOME', effortFlag: null },
  { id: 'kiro', label: 'Kiro CLI', bin: 'kiro-cli', turboFlags: ['--trust-all-tools'], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'aider', label: 'Aider', bin: 'aider', turboFlags: ['--yes-always'], supportsResume: true, supportsMcp: false, profileEnv: 'HOME', effortFlag: '--reasoning-effort' },
  { id: 'goose', label: 'Goose', bin: 'goose', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'qwen', label: 'Qwen Code', bin: 'qwen', turboFlags: ['--yolo'], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'deepseek', label: 'DeepSeek Harness', bin: 'deepseek', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'DEEPSEEK_HOME', effortFlag: null },
  { id: 'kilocode', label: 'Kilo Code', bin: 'kilo', turboFlags: ['--auto'], supportsResume: true, supportsMcp: true, profileEnv: 'KILO_CONFIG_DIR', effortFlag: '--variant' },
  { id: 'freebuff', label: 'Freebuff', bin: 'freebuff', turboFlags: ['--trust-agents'], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'grok', label: 'Grok CLI', bin: 'grok', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'GROK_CONFIG_DIR', effortFlag: null },
  { id: 'amp', label: 'Amp CLI', bin: 'amp', turboFlags: ['--dangerously-allow-all'], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'augment', label: 'Augment CLI', bin: 'auggie', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'AUGMENT_HOME', effortFlag: null },
  { id: 'cody', label: 'Sourcegraph Cody', bin: 'cody', turboFlags: [], supportsResume: false, supportsMcp: false, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'crush', label: 'Crush CLI', bin: 'crush', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'devin', label: 'Devin CLI', bin: 'devin', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'droid', label: 'Factory Droid', bin: 'droid', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'mistral', label: 'Mistral Vibe', bin: 'vibe', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'plandex', label: 'Plandex', bin: 'plandex', turboFlags: [], supportsResume: true, supportsMcp: false, profileEnv: 'PLANDEX_HOME', effortFlag: null },
  { id: 'qodo', label: 'Qodo Command', bin: 'qodo', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'roo', label: 'Roo Code CLI', bin: 'roo', turboFlags: [], supportsResume: true, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'trae', label: 'Trae CLI', bin: 'trae', turboFlags: [], supportsResume: false, supportsMcp: true, profileEnv: 'XDG_CONFIG_HOME', effortFlag: null },
  { id: 'shell', label: 'Interactive Shell', bin: 'bash', turboFlags: [], supportsResume: false, supportsMcp: false, profileEnv: null, effortFlag: null },
]);

const CATALOG_BY_ID = new Map(CLI_CATALOG.map((c) => [c.id, c]));

function getCliSpec(providerId) {
  if (!providerId || typeof providerId !== 'string') return null;
  const key = providerId.trim().toLowerCase();
  if (key === 'agy') return CATALOG_BY_ID.get('antigravity') || null;
  if (key === 'cmd') return CATALOG_BY_ID.get('commandcode') || null;
  return CATALOG_BY_ID.get(key) || null;
}

/**
 * Resolve isolated multi-account profile directory without cross-account leakage.
 */
function resolveAccountProfileEnv(providerId, profileId, dataDir) {
  const spec = getCliSpec(providerId);
  if (!spec) return err('UNKNOWN_CLI', `Unknown CLI provider: ${providerId}`);
  if (!profileId || profileId === 'default') return ok({});
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(profileId)) {
    return err('INVALID_PROFILE_ID', 'profileId must match [a-zA-Z0-9._-]{1,64}');
  }
  if (!spec.profileEnv) return ok({});
  const profileDir = path.join(dataDir, 'profiles', spec.id, profileId);
  return ok({ [spec.profileEnv]: profileDir, NATERO_CLI_PROFILE: profileId });
}

/**
 * Build parameterized WSL command wrapper (shell: false).
 */
function buildWslCommand(distro, bin, args = []) {
  if (!bin || typeof bin !== 'string' || bin.includes('\0')) {
    return err('VALIDATION_ERROR', 'WSL executable must be a non-empty string');
  }
  const argv = [];
  if (distro && typeof distro === 'string' && distro.trim()) {
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(distro.trim())) {
      return err('VALIDATION_ERROR', 'Invalid WSL distro name');
    }
    argv.push('-d', distro.trim());
  }
  argv.push('--', bin, ...args.map(String));
  return ok({ file: 'wsl.exe', args: argv });
}

/**
 * The `--effort` value to pass next to `--model`. Antigravity model ids such as
 * `gemini-4-neon-medium` already carry their effort, and agy refuses to start
 * when a different `--effort` is added, so the model id wins.
 */
function effortFlagValue(provider, model, effort) {
  if (!effort) return null;
  const agy = provider === 'antigravity' || provider === 'agy';
  return agy && /(-|\()(low|medium|high|xhigh|max)\)?$/i.test(String(model || '')) ? null : effort;
}

/**
 * Select failover CLI when primary provider hits a usage/quota limit.
 */
function pickQuotaFailoverCli(primaryId, installedIds = [], preferredOrder = ['commandcode', 'opencode', 'antigravity', 'claude', 'codex', 'kilocode', 'freebuff', 'gemini']) {
  const installedSet = new Set(installedIds.map((x) => String(x).toLowerCase()));
  const primary = String(primaryId || '').toLowerCase();
  for (const candidate of preferredOrder) {
    if (candidate !== primary && installedSet.has(candidate) && CATALOG_BY_ID.has(candidate)) {
      return ok(CATALOG_BY_ID.get(candidate));
    }
  }
  for (const spec of CLI_CATALOG) {
    if (spec.id !== primary && spec.id !== 'shell' && installedSet.has(spec.id)) {
      return ok(spec);
    }
  }
  return err('NO_FAILOVER_CLI', 'No alternate AI CLI is installed for quota failover.');
}

/**
 * Startup preflight diagnostics ("know why your agent CLI would not start").
 */
function diagnoseCliStart(providerId, pathStr, resolverOpts = {}) {
  const spec = getCliSpec(providerId);
  if (!spec) {
    return {
      ok: false,
      code: 'UNKNOWN_PROVIDER',
      message: `Unknown CLI provider "${providerId}".`,
      remediation: 'Choose a supported provider from the Natero CLI catalog.',
    };
  }
  const binPath = resolveBinaryCrossPlatform(spec.bin, pathStr, resolverOpts);
  if (!binPath) {
    return {
      ok: false,
      code: 'BINARY_NOT_FOUND',
      provider: spec.id,
      binary: spec.bin,
      message: `${spec.label} binary "${spec.bin}" was not found on PATH.`,
      remediation: `Install ${spec.label} or verify its bin directory is accessible.`,
    };
  }
  return {
    ok: true,
    provider: spec.id,
    label: spec.label,
    binaryPath: binPath,
    supportsResume: spec.supportsResume,
    supportsMcp: spec.supportsMcp,
  };
}

module.exports = {
  CLI_CATALOG,
  getCliSpec,
  resolveAccountProfileEnv,
  buildWslCommand,
  pickQuotaFailoverCli,
  effortFlagValue,
  diagnoseCliStart,
};
