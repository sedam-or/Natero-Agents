'use strict';

/**
 * M5 Unified QA RunnerAdapter & Safety Gates (#57):
 *  - Sandboxed Playwright browser testing
 *  - Opt-in Real Chrome CDP bridge (isolated one target per account + mandatory session banner)
 *  - Mobile emulator/simulator probe (Android adb / iOS simctl)
 *  - Desktop E2E runner
 *  - ADE bridge (extends Open IDE)
 *  - Preview-then-publish live site editor (strict stagingPreviewed + humanApproved gate)
 */

const { ok, err } = require('../core/result.cjs');

const RUNNER_KINDS = Object.freeze([
  'playwright-sandbox',
  'chrome-cdp-optin',
  'mobile-simulator',
  'desktop-e2e',
  'ade-bridge',
  'live-site-editor',
]);

function createRunnerCatalog({ resolveBinary = () => null } = {}) {
  return [
    {
      id: 'playwright-sandbox',
      label: 'Playwright Browser',
      available: Boolean(resolveBinary('playwright') || resolveBinary('npx')),
      optInRequired: false,
      banner: null,
      description: 'Sandboxed headless click/type/assert browser tests with trace & screenshots.',
    },
    {
      id: 'chrome-cdp-optin',
      label: 'Real Chrome (CDP)',
      available: Boolean(resolveBinary('google-chrome') || resolveBinary('chromium') || resolveBinary('chrome.exe')),
      optInRequired: true,
      banner: 'Active real Chrome CDP target — isolated per account. Review actions carefully.',
      description: 'Explicit opt-in bridge driving one isolated CDP target per account.',
    },
    {
      id: 'mobile-simulator',
      label: 'Mobile Simulator',
      available: Boolean(resolveBinary('adb') || resolveBinary('xcrun')),
      optInRequired: false,
      banner: null,
      description: 'Runs smoke checks against Android Emulator (adb) or iOS Simulator.',
    },
    {
      id: 'desktop-e2e',
      label: 'Desktop E2E',
      available: true,
      optInRequired: false,
      banner: null,
      description: 'Automated Electron / Win11 VMware smoke verification suite.',
    },
    {
      id: 'ade-bridge',
      label: 'ADE Bridge (IDE)',
      available: Boolean(resolveBinary('code') || resolveBinary('cursor') || resolveBinary('codium')),
      optInRequired: false,
      banner: null,
      description: 'Opens workspace in agent-piloted IDE bridge alongside live terminal.',
    },
    {
      id: 'live-site-editor',
      label: 'Live Site Editor',
      available: true,
      optInRequired: true,
      banner: 'Staging preview + explicit human approval required before any publish.',
      description: 'Preview-then-publish workflow preventing unapproved production pushes.',
    },
  ];
}

/**
 * Guard Chrome CDP bridge: strictly opt-in, isolated per account, requires active banner acknowledgment.
 */
function authorizeChromeCdpSession({ optIn = false, accountId = '', bannerAcknowledged = false } = {}) {
  if (!optIn) {
    return err('CDP_OPT_IN_REQUIRED', 'Real Chrome CDP is disabled by default; enable explicit opt-in first.');
  }
  const cleanAccount = String(accountId || '').trim();
  if (!cleanAccount || !/^[A-Za-z0-9._-]{1,64}$/.test(cleanAccount)) {
    return err('CDP_ACCOUNT_REQUIRED', 'Valid isolated accountId is required (one target per account).');
  }
  if (!bannerAcknowledged) {
    return err('CDP_BANNER_REQUIRED', 'User must acknowledge the active Chrome CDP session banner.');
  }
  return ok({
    targetScope: `cdp-isolated:${cleanAccount}`,
    bannerText: `REAL CHROME CDP ACTIVE — isolated account: ${cleanAccount}`,
  });
}

/**
 * Guard live website publish: strictly requires BOTH stagingPreviewed AND humanApproved.
 */
function authorizeLiveSitePublish({ stagingPreviewed = false, humanApproved = false, previewUrl = '' } = {}) {
  if (!stagingPreviewed) {
    return err('STAGING_PREVIEW_REQUIRED', 'Live site edits must pass staging preview before publishing.');
  }
  if (!humanApproved) {
    return err('HUMAN_APPROVAL_REQUIRED', 'Explicit human approval is required before publishing live.');
  }
  const url = String(previewUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    return err('PREVIEW_URL_INVALID', 'Valid staging preview URL (http/https) is required.');
  }
  return ok({ approvedAt: new Date().toISOString(), previewUrl: url });
}

/**
 * Normalize test runner outputs into a single TestRunSummaryCard schema.
 */
function normalizeTestRunSummary(input = {}) {
  const kind = RUNNER_KINDS.includes(input.runnerKind) ? input.runnerKind : 'desktop-e2e';
  const passed = Math.max(0, Math.round(Number(input.passed) || 0));
  const failed = Math.max(0, Math.round(Number(input.failed) || 0));
  const skipped = Math.max(0, Math.round(Number(input.skipped) || 0));
  const durationMs = Math.max(0, Math.round(Number(input.durationMs) || 0));
  return {
    id: String(input.id || `run-${Date.now()}`),
    runnerKind: kind,
    status: failed > 0 ? 'failed' : passed > 0 ? 'passed' : 'idle',
    passed,
    failed,
    skipped,
    durationMs,
    screenshots: Array.isArray(input.screenshots) ? input.screenshots.slice(0, 12).map(String) : [],
    traces: Array.isArray(input.traces) ? input.traces.slice(0, 6).map(String) : [],
    consoleLogs: Array.isArray(input.consoleLogs) ? input.consoleLogs.slice(-50).map(String) : [],
    finishedAt: input.finishedAt || new Date().toISOString(),
  };
}

module.exports = {
  RUNNER_KINDS,
  createRunnerCatalog,
  authorizeChromeCdpSession,
  authorizeLiveSitePublish,
  normalizeTestRunSummary,
};
