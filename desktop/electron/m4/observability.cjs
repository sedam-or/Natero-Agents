'use strict';

/**
 * Natero M4 — Observability, Evidence Guard, Search & Windows Onboarding Diagnostics (#56, #101)
 * Terminal-to-conversation parser, live token/cost burn tracker, human-confirmed runaway
 * process detector, evidence-gap guard, unified project search, and Windows ConPTY diagnostic helper.
 */

const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');

const URL_RE = /https?:\/\/[^\s)>\]]+/gi;
const LOCAL_PATH_RE = /(?:^|\s)((?:\.{1,2}\/)?(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+\.[A-Za-z0-9]+)/g;

function parseTerminalTurns(rawText) {
  if (typeof rawText !== 'string') {
    return err('VALIDATION_ERROR', 'rawText must be a string');
  }
  const clean = rawText.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\r/g, '');
  const lines = clean.split('\n');
  const turns = [];
  let current = null;

  for (const line of lines) {
    const promptMatch = /^\s*(?:❯|›|>)\s+(.*)$/.exec(line);
    if (promptMatch) {
      if (current) turns.push(current);
      current = { role: 'user', text: promptMatch[1].trim(), lines: [] };
    } else if (line.trim()) {
      if (!current) {
        current = { role: 'assistant', text: line.trim(), lines: [line] };
      } else {
        current.lines.push(line);
        current.text = current.role === 'user' && current.lines.length === 1
          ? `${current.text}\n${line.trim()}`
          : [current.text, line.trim()].filter(Boolean).join('\n');
      }
    }
  }
  if (current) turns.push(current);

  return ok({
    turnCount: turns.length,
    turns: turns.map(({ role, text }) => ({ role, text })),
  });
}

function trackTokenCostBurn({
  usedTokens = 0,
  costUsd = 0,
  tokenCap = 1_000_000,
  costCapUsd = 10,
  warnRatio = 0.8,
} = {}) {
  const tokens = Number(usedTokens);
  const cost = Number(costUsd);
  const tCap = Number(tokenCap);
  const cCap = Number(costCapUsd);
  if (!Number.isFinite(tokens) || tokens < 0 || !Number.isFinite(cost) || cost < 0) {
    return err('VALIDATION_ERROR', 'usedTokens and costUsd must be non-negative numbers');
  }
  if (!Number.isFinite(tCap) || tCap <= 0 || !Number.isFinite(cCap) || cCap <= 0) {
    return err('VALIDATION_ERROR', 'tokenCap and costCapUsd must be positive numbers');
  }

  const tokenRatio = tokens / tCap;
  const costRatio = cost / cCap;
  const maxRatio = Math.max(tokenRatio, costRatio);
  const status = maxRatio >= 1 ? 'cap_reached' : maxRatio >= warnRatio ? 'warning' : 'healthy';

  return ok({
    status,
    shouldThrottle: status === 'cap_reached',
    tokenRatio: Number(tokenRatio.toFixed(4)),
    costRatio: Number(costRatio.toFixed(4)),
    warnings: [
      ...(tokenRatio >= warnRatio ? [`Token burn at ${(tokenRatio * 100).toFixed(1)}% of cap`] : []),
      ...(costRatio >= warnRatio ? [`Cost burn at $${cost.toFixed(2)} / $${cCap.toFixed(2)}`] : []),
    ],
  });
}

function evaluateRunawayProcesses({
  processes = [],
  cpuPercentThreshold = 90,
  runtimeSecondsThreshold = 1800,
} = {}) {
  if (!Array.isArray(processes)) {
    return err('VALIDATION_ERROR', 'processes must be an array');
  }
  const flagged = [];
  for (const proc of processes) {
    if (!isPlainObject(proc) || !Number.isInteger(proc.pid) || proc.pid <= 1) continue;
    const cpu = Number(proc.cpuPercent) || 0;
    const runtimeSec = Number(proc.runtimeSeconds) || 0;
    const reasons = [];
    if (cpu >= cpuPercentThreshold) reasons.push(`CPU ${cpu}% >= ${cpuPercentThreshold}%`);
    if (runtimeSec >= runtimeSecondsThreshold) reasons.push(`Runtime ${runtimeSec}s >= ${runtimeSecondsThreshold}s`);
    if (reasons.length > 0) {
      flagged.push({
        pid: proc.pid,
        name: String(proc.name || 'unknown'),
        cpuPercent: cpu,
        runtimeSeconds: runtimeSec,
        reasons,
        requiresHumanConfirmation: true,
        autoKillAllowed: false,
      });
    }
  }
  return ok({ flaggedCount: flagged.length, flagged });
}

function checkEvidenceGaps({ claimText, verifiedUrls = [], verifiedFiles = [] } = {}) {
  const txtRes = requireNonEmptyString(claimText, 'claimText', 32_000);
  if (!txtRes.ok) return txtRes;

  const urlSet = new Set(Array.isArray(verifiedUrls) ? verifiedUrls.map((u) => String(u || '').trim()) : []);
  const fileSet = new Set(Array.isArray(verifiedFiles) ? verifiedFiles.map((f) => String(f || '').trim()) : []);

  const unverifiedUrls = [];
  let m;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(txtRes.value)) !== null) {
    const u = m[0].replace(/[.,;:]+$/, '');
    if (!urlSet.has(u) && !unverifiedUrls.includes(u)) {
      unverifiedUrls.push(u);
    }
  }

  const unverifiedFiles = [];
  LOCAL_PATH_RE.lastIndex = 0;
  while ((m = LOCAL_PATH_RE.exec(txtRes.value)) !== null) {
    const p = m[1].trim();
    if (/^https?:/i.test(p)) continue;
    if (!fileSet.has(p) && !unverifiedFiles.includes(p)) {
      unverifiedFiles.push(p);
    }
  }

  return ok({
    grounded: unverifiedUrls.length === 0 && unverifiedFiles.length === 0,
    unverifiedUrls,
    unverifiedFiles,
  });
}

function searchProjectRecords({ query, agents = [], tasks = [], memory = [], decisions = [] } = {}) {
  const qRes = requireNonEmptyString(query, 'query', 200);
  if (!qRes.ok) return qRes;
  const q = qRes.value.toLowerCase();
  const hits = [];

  const scan = (kind, list, getFields) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!isPlainObject(item)) continue;
      const fields = getFields(item);
      const hay = fields.filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(q)) {
        hits.push({ kind, id: item.id || null, label: fields[0] || kind });
      }
    }
  };

  scan('agent', agents, (a) => [a.name, a.role, a.provider]);
  scan('task', tasks, (t) => [t.title, t.description, t.status]);
  scan('memory', memory, (n) => [n.key, n.content]);
  scan('decision', decisions, (d) => [d.title, d.summary, d.verdict]);

  return ok({ query: qRes.value, count: hits.length, hits });
}

/**
 * Windows onboarding & ConPTY diagnostic helper (#101).
 * Never runs shells or mutates state; evaluates supplied environment facts cleanly.
 */
function diagnoseWindowsOnboarding({
  platform = process.platform,
  osRelease = '',
  detectedClis = {},
  conPtyAvailable = null,
  nodePtyLoaded = false,
  wslAvailable = false,
} = {}) {
  const cliMap = isPlainObject(detectedClis) ? detectedClis : {};
  const readyClis = Object.entries(cliMap)
    .filter(([, bin]) => typeof bin === 'string' && bin.trim().length > 0)
    .map(([id]) => id);
  const aiReadyClis = readyClis.filter((id) => id !== 'shell');

  const isWindows = String(platform || '').toLowerCase() === 'win32';
  const buildMatch = /\.(\d{5})/.exec(String(osRelease || ''));
  const windowsBuild = buildMatch ? Number(buildMatch[1]) : null;
  const conPtySupported = isWindows
    ? (conPtyAvailable !== null ? !!conPtyAvailable : (windowsBuild === null || windowsBuild >= 17763))
    : true;

  const issues = [];
  if (aiReadyClis.length === 0) {
    issues.push({
      code: 'NO_AI_CLI_DETECTED',
      severity: 'warning',
      message: 'No AI agent CLI was found on PATH (0 ready).',
      fixStep: 'Install at least one supported CLI (e.g. claude, codex, agy, or opencode) and click Rescan CLIs.',
    });
  }
  if (isWindows && !conPtySupported) {
    issues.push({
      code: 'CONPTY_UNAVAILABLE',
      severity: 'critical',
      message: 'Windows ConPTY requires Windows 10 1809+ (build 17763) or Windows 11.',
      fixStep: 'Upgrade Windows or enable WSL2 mode to host PTY terminals safely.',
    });
  }
  if (isWindows && conPtySupported && !nodePtyLoaded) {
    issues.push({
      code: 'NODE_PTY_MISSING',
      severity: 'warning',
      message: 'Native node-pty ConPTY addon is not loaded in this build.',
      fixStep: wslAvailable
        ? 'Switch agent runtime to WSL2 terminal mode or install the ConPTY-enabled release build.'
        : 'Enable WSL2 (`wsl --install`) or use the native desktop installer with bundled ConPTY.',
    });
  }

  return ok({
    platform: String(platform || ''),
    isWindows,
    readyCliCount: aiReadyClis.length,
    readyClis: aiReadyClis,
    conPtySupported,
    nodePtyLoaded: !!nodePtyLoaded,
    wslAvailable: !!wslAvailable,
    showOnboardingBanner: aiReadyClis.length === 0 || (isWindows && (!conPtySupported || !nodePtyLoaded)),
    issues,
  });
}

module.exports = {
  parseTerminalTurns,
  trackTokenCostBurn,
  evaluateRunawayProcesses,
  checkEvidenceGaps,
  searchProjectRecords,
  diagnoseWindowsOnboarding,
};
