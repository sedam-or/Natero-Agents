'use strict';

// SPDX-License-Identifier: Apache-2.0

const path = require('node:path');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject } = require('../core/validation.cjs');
const { wrapUntrustedEnvelope } = require('../security/prompt-injection.cjs');
const { validateUrlSecurity, LOOPBACK_HOSTS } = require('./connector-registry.cjs');

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const MERMAID_UNSAFE_RE = [
  /<script\b/i,
  /<iframe\b/i,
  /\bon(?:load|error|click|mouseover)\s*=/i,
  /\bjavascript\s*:/i,
  /\bclick\s+\S+\s+href\s+["']?(?:javascript|data):/i,
];
const SHELL_META_RE = /[;&|`$<>]/;

function validateHexColor(hex) {
  if (typeof hex !== 'string' || !HEX_COLOR_RE.test(hex.trim())) {
    return err('INVALID_COLOR', `Expected #RGB or #RRGGBB hex color, got "${String(hex)}"`);
  }
  const clean = hex.trim().toLowerCase();
  if (clean.length === 4) {
    return ok(`#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`);
  }
  return ok(clean);
}

function channelToLinear(byteVal) {
  const s = byteVal / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex) {
  const normalized = validateHexColor(hex);
  if (!normalized.ok) return normalized;
  const h = normalized.value.slice(1);
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return ok(0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b));
}

function wcagContrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  if (!l1.ok) return l1;
  const l2 = relativeLuminance(bgHex);
  if (!l2.ok) return l2;
  const lighter = Math.max(l1.value, l2.value);
  const darker = Math.min(l1.value, l2.value);
  return ok(Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2)));
}

function verifyTokenPairContrast(pairs, minRatio = 4.5) {
  if (!Array.isArray(pairs)) {
    return err('VALIDATION_ERROR', 'pairs must be an array of { name, fg, bg, minRatio? }');
  }
  const results = [];
  const failures = [];
  for (const pair of pairs) {
    const threshold = typeof pair.minRatio === 'number' ? pair.minRatio : minRatio;
    const ratio = wcagContrastRatio(pair.fg, pair.bg);
    if (!ratio.ok) {
      failures.push({ name: pair.name || 'unnamed', error: ratio.error.message });
      continue;
    }
    const passed = ratio.value >= threshold;
    const entry = { name: pair.name || 'unnamed', fg: pair.fg, bg: pair.bg, ratio: ratio.value, minRatio: threshold, passed };
    results.push(entry);
    if (!passed) failures.push(entry);
  }
  if (failures.length > 0) {
    return err('WCAG_CONTRAST_FAIL', `${failures.length} color pair(s) failed WCAG contrast check`, failures);
  }
  return ok({ passed: true, checked: results.length, results });
}

function rgbaObjectToHex(val) {
  if (typeof val === 'string') return validateHexColor(val);
  if (!isPlainObject(val) || typeof val.r !== 'number' || typeof val.g !== 'number' || typeof val.b !== 'number') {
    return err('INVALID_COLOR', 'Unsupported Figma color value');
  }
  const toByte = (c) => Math.max(0, Math.min(255, Math.round(c * 255))).toString(16).padStart(2, '0');
  return ok(`#${toByte(val.r)}${toByte(val.g)}${toByte(val.b)}`);
}

/**
 * Convert Figma Variables payload to W3C DTCG JSON tokens, wrapping untrusted metadata.
 */
function convertFigmaVariablesToDtcg(variables, { sourceLabel = 'figma:variables' } = {}) {
  if (!Array.isArray(variables)) {
    return err('VALIDATION_ERROR', 'Figma variables must be an array');
  }
  const tokens = {};
  const quarantined = [];
  for (const v of variables) {
    if (!isPlainObject(v) || typeof v.name !== 'string' || !v.name.trim()) continue;
    const nameEnv = wrapUntrustedEnvelope(`${sourceLabel}:name`, v.name);
    const descEnv = wrapUntrustedEnvelope(`${sourceLabel}:desc`, v.description || '');
    if (nameEnv.scan.riskScore >= 50 || descEnv.scan.riskScore >= 50) {
      quarantined.push(v.name.slice(0, 64));
      continue;
    }
    let dtcgType = 'string';
    let dtcgValue = v.value;
    if (String(v.resolvedType || '').toUpperCase() === 'COLOR') {
      const hex = rgbaObjectToHex(v.value);
      if (!hex.ok) return hex;
      dtcgType = 'color';
      dtcgValue = hex.value;
    } else if (String(v.resolvedType || '').toUpperCase() === 'FLOAT') {
      dtcgType = 'dimension';
      dtcgValue = `${v.value}px`;
    }
    const key = v.name.trim().replace(/[^a-zA-Z0-9._/-]/g, '-').replace(/\//g, '.');
    tokens[key] = {
      $type: dtcgType,
      $value: dtcgValue,
      $description: descEnv.wrapped,
    };
  }
  return ok({ format: 'w3c-dtcg', tokens, quarantined });
}

/**
 * Normalize and validate Penpot W3C DTCG token export.
 */
function convertPenpotTokensToDtcg(penpotExport, { sourceLabel = 'penpot:tokens' } = {}) {
  if (!isPlainObject(penpotExport)) {
    return err('VALIDATION_ERROR', 'Penpot token export must be a JSON object');
  }
  const flat = {};
  const quarantined = [];
  function walk(node, prefix) {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$')) continue;
      const fullKey = prefix ? `${prefix}.${k}` : k;
      if (isPlainObject(v) && Object.prototype.hasOwnProperty.call(v, '$value')) {
        const descEnv = wrapUntrustedEnvelope(`${sourceLabel}:desc`, v.$description || '');
        if (descEnv.scan.riskScore >= 50) {
          quarantined.push(fullKey);
          continue;
        }
        flat[fullKey] = {
          $type: v.$type || 'string',
          $value: v.$value,
          $description: descEnv.wrapped,
        };
      } else if (isPlainObject(v)) {
        walk(v, fullKey);
      }
    }
  }
  walk(penpotExport, '');
  return ok({ format: 'w3c-dtcg', tokens: flat, quarantined });
}

/**
 * Compute deterministic diff between current tokens and incoming DTCG token map.
 */
function diffDesignTokens(currentMap, nextMap) {
  const cur = isPlainObject(currentMap) ? currentMap : {};
  const nxt = isPlainObject(nextMap) ? nextMap : {};
  const added = [];
  const removed = [];
  const changed = [];
  for (const k of Object.keys(nxt)) {
    if (!Object.prototype.hasOwnProperty.call(cur, k)) {
      added.push({ key: k, value: nxt[k].$value });
    } else if (JSON.stringify(cur[k].$value) !== JSON.stringify(nxt[k].$value)) {
      changed.push({ key: k, from: cur[k].$value, to: nxt[k].$value });
    }
  }
  for (const k of Object.keys(cur)) {
    if (!Object.prototype.hasOwnProperty.call(nxt, k)) {
      removed.push({ key: k, value: cur[k].$value });
    }
  }
  return ok({ added, removed, changed, hasChanges: added.length + removed.length + changed.length > 0 });
}

function validateCodeConnectSnippet(snippet) {
  if (typeof snippet !== 'string' || !snippet.trim()) {
    return err('INVALID_SNIPPET', 'Code Connect snippet must be a non-empty string');
  }
  if (/<script\b|javascript:|eval\s*\(|new\s+Function/i.test(snippet)) {
    return err('UNSAFE_SNIPPET', 'Code Connect snippet contains disallowed script/eval pattern');
  }
  const env = wrapUntrustedEnvelope('figma:code-connect', snippet);
  return ok({ safe: env.scan.riskScore < 50, riskScore: env.scan.riskScore, wrapped: env.wrapped });
}

function validatePenpotEndpoint(urlStr, { rejectUnauthorized = true } = {}) {
  if (rejectUnauthorized === false) {
    return err('TLS_VERIFICATION_DISABLED', 'Penpot connections must not disable TLS certificate verification');
  }
  return validateUrlSecurity(urlStr, 'penpot.url');
}

function validateMermaidSource(source) {
  if (typeof source !== 'string' || !source.trim()) {
    return err('INVALID_MERMAID', 'Mermaid source must be non-empty');
  }
  for (const re of MERMAID_UNSAFE_RE) {
    if (re.test(source)) {
      return err('UNSAFE_MERMAID', 'Mermaid source contains unsafe HTML or javascript handler');
    }
  }
  return ok({ securityLevel: 'strict', source });
}

function validateExcalidrawDocument(doc) {
  if (!isPlainObject(doc) || doc.type !== 'excalidraw' || !Array.isArray(doc.elements)) {
    return err('INVALID_EXCALIDRAW', 'Expected Excalidraw JSON object with type="excalidraw" and elements[]');
  }
  const wrappedLabels = [];
  for (const el of doc.elements) {
    if (isPlainObject(el) && typeof el.text === 'string' && el.text.trim()) {
      const env = wrapUntrustedEnvelope('excalidraw:label', el.text);
      wrappedLabels.push({ id: el.id || null, riskScore: env.scan.riskScore, wrapped: env.wrapped });
    }
  }
  return ok({ elementCount: doc.elements.length, labels: wrappedLabels });
}

function validateStorybookUrl(rawUrl) {
  const checked = validateUrlSecurity(rawUrl, 'storybook.url');
  if (!checked.ok) return checked;
  const parsed = new URL(checked.value);
  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    return err('STORYBOOK_NON_LOOPBACK', 'Storybook inspection is restricted to loopback hosts (127.0.0.1/localhost/::1)');
  }
  return ok(parsed.toString());
}

/**
 * Chromatic / Percy baseline approval gate: autonomous agent approval is ALWAYS forbidden.
 */
function evaluateVisualBaselineApproval({ approverType, approverId, buildId } = {}) {
  if (!buildId || typeof buildId !== 'string') {
    return err('VALIDATION_ERROR', 'buildId is required for visual baseline approval');
  }
  if (approverType !== 'human') {
    return err('AUTONOMOUS_BASELINE_FORBIDDEN', 'Visual regression baselines cannot be auto-approved by an agent');
  }
  if (!approverId || typeof approverId !== 'string' || !approverId.trim()) {
    return err('APPROVER_REQUIRED', 'Human approverId is required');
  }
  return ok({ approved: true, buildId, approverId: approverId.trim() });
}

/**
 * Build safe headless Blender CLI arguments with --disable-autoexec and shell: false.
 */
function buildBlenderRenderArgs({ blenderBin = 'blender', scriptPath, maxTriangles = 150000, maxDrawCalls = 80, maxVramMb = 512, extraArgs = [] } = {}) {
  if (typeof blenderBin !== 'string' || !blenderBin.trim() || SHELL_META_RE.test(blenderBin)) {
    return err('INVALID_BLENDER_BIN', 'blenderBin contains invalid characters');
  }
  if (typeof scriptPath !== 'string' || !scriptPath.trim() || !scriptPath.endsWith('.py')) {
    return err('INVALID_SCRIPT_PATH', 'scriptPath must be a .py file path');
  }
  if (scriptPath.split(/[/\\]/).includes('..') || SHELL_META_RE.test(scriptPath)) {
    return err('PATH_TRAVERSAL_BLOCKED', 'scriptPath must not contain traversal segments or shell metacharacters');
  }
  const safeExtra = [];
  for (const arg of Array.isArray(extraArgs) ? extraArgs : []) {
    if (typeof arg !== 'string' || SHELL_META_RE.test(arg)) {
      return err('INVALID_ARG', 'Blender extraArgs contain disallowed characters');
    }
    if (arg === '--enable-autoexec' || arg === '-y') {
      return err('AUTOEXEC_FORBIDDEN', 'Blender --enable-autoexec / -y is forbidden by security policy');
    }
    safeExtra.push(arg);
  }
  return ok({
    cmd: path.normalize(blenderBin.trim()),
    args: ['--background', '--disable-autoexec', '--python', scriptPath.trim(), '--', ...safeExtra],
    shell: false,
    budgets: { maxTriangles, maxDrawCalls, maxVramMb },
  });
}

function createDesignSystemPort({ adapters = {} } = {}) {
  return {
    async syncFigmaTokens({ variables, currentTokens = {}, contrastPairs = [] }) {
      const converted = convertFigmaVariablesToDtcg(variables);
      if (!converted.ok) return converted;
      if (contrastPairs.length > 0) {
        const aa = verifyTokenPairContrast(contrastPairs, 4.5);
        if (!aa.ok) return aa;
      }
      const diff = diffDesignTokens(currentTokens, converted.value.tokens);
      return ok({ ...converted.value, diff: diff.value });
    },
    async applyFigmaWrite({ action = 'use_figma', payload, turboEnabled = false, approvalToken = null }) {
      if (!turboEnabled || !approvalToken) {
        return err('FIGMA_WRITE_GATED', `Figma write "${action}" requires Turbo Mode and explicit approvalToken`);
      }
      if (typeof adapters.figmaWrite !== 'function') {
        return err('ADAPTER_NOT_CONFIGURED', 'Figma write adapter is not configured');
      }
      const res = await adapters.figmaWrite(action, payload);
      return ok(res);
    },
    async syncPenpotTokens({ url, rejectUnauthorized = true, exportData, currentTokens = {}, contrastPairs = [] }) {
      const endpoint = validatePenpotEndpoint(url, { rejectUnauthorized });
      if (!endpoint.ok) return endpoint;
      const converted = convertPenpotTokensToDtcg(exportData);
      if (!converted.ok) return converted;
      if (contrastPairs.length > 0) {
        const aa = verifyTokenPairContrast(contrastPairs, 4.5);
        if (!aa.ok) return aa;
      }
      const diff = diffDesignTokens(currentTokens, converted.value.tokens);
      return ok({ endpoint: endpoint.value, ...converted.value, diff: diff.value });
    },
    validateCodeConnectSnippet,
    validateMermaidSource,
    validateExcalidrawDocument,
    validateStorybookUrl,
    evaluateVisualBaselineApproval,
    buildBlenderRenderArgs,
  };
}

module.exports = {
  wcagContrastRatio,
  relativeLuminance,
  validateHexColor,
  verifyTokenPairContrast,
  convertFigmaVariablesToDtcg,
  convertPenpotTokensToDtcg,
  diffDesignTokens,
  validateCodeConnectSnippet,
  validatePenpotEndpoint,
  validateMermaidSource,
  validateExcalidrawDocument,
  validateStorybookUrl,
  evaluateVisualBaselineApproval,
  buildBlenderRenderArgs,
  createDesignSystemPort,
};
