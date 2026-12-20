'use strict';

// SPDX-License-Identifier: Apache-2.0

const fs = require('node:fs');
const path = require('node:path');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject } = require('../core/validation.cjs');
const { wrapUntrustedEnvelope } = require('../security/prompt-injection.cjs');
const { createIdempotencyStore } = require('../security/idempotency.cjs');
const { createConnectorRedactor } = require('./connector-registry.cjs');

const SUPPORTED_DOCS_PROVIDERS = Object.freeze(['notion', 'confluence', 'obsidian']);
const SUPPORTED_COMMS_PROVIDERS = Object.freeze(['slack', 'discord', 'telegram', 'email']);
const OBSIDIAN_DENY_PARTS = new Set(['.obsidian', '.trash']);
const OBSIDIAN_EXPORT_PREFIX = 'Natero-Exports';
const MAX_OBSIDIAN_BYTES = 2 * 1024 * 1024;
const MAX_DOC_PAGE_BYTES = 64 * 1024;
const MASS_MENTION_RE = /@(?:everyone|here)\b/i;

/**
 * Validate an Obsidian vault path: blocks symlinks, traversal, .obsidian/**, .trash/**, *.js, .env*.
 */
function validateObsidianPath(vaultRoot, relativePath, { mode = 'read', fsImpl = fs } = {}) {
  if (typeof vaultRoot !== 'string' || !vaultRoot.trim()) {
    return err('INVALID_VAULT_ROOT', 'Obsidian vault root is required');
  }
  if (typeof relativePath !== 'string' || !relativePath.trim() || relativePath.includes('\0')) {
    return err('INVALID_PATH', 'Relative note path must be a non-empty string without null bytes');
  }
  if (path.isAbsolute(relativePath)) {
    return err('PATH_TRAVERSAL_BLOCKED', 'Obsidian relative path must not be absolute');
  }
  const normalizedParts = path.normalize(relativePath).split(path.sep).filter(Boolean);
  if (normalizedParts.some((p) => p === '..' || OBSIDIAN_DENY_PARTS.has(p))) {
    return err('PATH_DENIED', 'Access to traversal, .obsidian/, or .trash/ paths is forbidden');
  }
  const baseName = path.basename(relativePath);
  if (/\.js$/i.test(baseName) || /^\.env/i.test(baseName)) {
    return err('FILE_TYPE_DENIED', `Disallowed file in Obsidian vault: "${baseName}"`);
  }
  if (mode === 'write' && normalizedParts[0] !== OBSIDIAN_EXPORT_PREFIX) {
    return err('WRITE_SUBFOLDER_ONLY', `Obsidian writes are restricted to "${OBSIDIAN_EXPORT_PREFIX}/"`);
  }

  let realRoot;
  try {
    realRoot = fsImpl.realpathSync(vaultRoot);
  } catch (e) {
    return err('VAULT_UNAVAILABLE', `Obsidian vault root unavailable: ${e && e.message ? e.message : 'I/O error'}`);
  }
  const candidate = path.join(realRoot, ...normalizedParts);

  // Refuse symlinks on target and any existing ancestor inside vault
  let checkPath = realRoot;
  for (const part of normalizedParts) {
    checkPath = path.join(checkPath, part);
    if (fsImpl.existsSync(checkPath)) {
      const lst = fsImpl.lstatSync(checkPath);
      if (lst.isSymbolicLink()) {
        return err('SYMLINK_BLOCKED', `Symlinks are forbidden inside Obsidian vault: "${part}"`);
      }
    }
  }
  if (fsImpl.existsSync(candidate)) {
    const realTarget = fsImpl.realpathSync(candidate);
    const rel = path.relative(realRoot, realTarget);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      return err('SYMLINK_ESCAPE_BLOCKED', 'Resolved Obsidian path escapes vault root');
    }
  }
  return ok({ vaultRoot: realRoot, resolvedPath: candidate, relativePath: normalizedParts.join('/') });
}

/**
 * Strip scripts, styles, HTML comments, and tags from untrusted email HTML bodies
 * using an explicit linear-time scanner (avoids regex tag-filter bypasses).
 */
function sanitizeEmailHtmlToText(html) {
  if (typeof html !== 'string' || !html) return '';
  const lower = html.toLowerCase();
  const out = [];
  let i = 0;
  const len = html.length;

  function findClosingTag(tagName, fromIdx) {
    const marker = `</${tagName}`;
    let pos = fromIdx;
    while (pos < len) {
      const idx = lower.indexOf(marker, pos);
      if (idx === -1) return len;
      const after = idx + marker.length;
      const nextCh = lower[after] || '';
      if (nextCh === '>' || /\s/.test(nextCh) || nextCh === '/') {
        const gt = html.indexOf('>', after);
        return gt === -1 ? len : gt + 1;
      }
      pos = after;
    }
    return len;
  }

  while (i < len) {
    if (html[i] === '<') {
      if (html.startsWith('<!--', i)) {
        const end = html.indexOf('-->', i + 4);
        out.push(' ');
        i = end === -1 ? len : end + 3;
        continue;
      }
      if (lower.startsWith('<script', i) && (html[i + 7] === '>' || /\s/.test(html[i + 7] || '') || html[i + 7] === '/')) {
        const openEnd = html.indexOf('>', i + 7);
        out.push(' ');
        i = openEnd === -1 ? len : findClosingTag('script', openEnd + 1);
        continue;
      }
      if (lower.startsWith('<style', i) && (html[i + 6] === '>' || /\s/.test(html[i + 6] || '') || html[i + 6] === '/')) {
        const openEnd = html.indexOf('>', i + 6);
        out.push(' ');
        i = openEnd === -1 ? len : findClosingTag('style', openEnd + 1);
        continue;
      }
      const tagEnd = html.indexOf('>', i + 1);
      out.push(' ');
      i = tagEnd === -1 ? len : tagEnd + 1;
      continue;
    }
    out.push(html[i]);
    i += 1;
  }
  return out.join('').replace(/\s+/g, ' ').trim();
}

function createDocsKnowledgePort({ provider = 'notion', allowedIds = [], maxPageBytes = MAX_DOC_PAGE_BYTES, fsImpl = fs } = {}) {
  if (!SUPPORTED_DOCS_PROVIDERS.includes(provider)) {
    throw new Error(`Unsupported docs provider: ${provider}`);
  }
  const allowSet = new Set(Array.isArray(allowedIds) ? allowedIds : []);
  return {
    readObsidianNote({ vaultRoot, relativePath }) {
      const checked = validateObsidianPath(vaultRoot, relativePath, { mode: 'read', fsImpl });
      if (!checked.ok) return checked;
      let fd = null;
      let raw = '';
      try {
        const noFollow = fs.constants.O_NOFOLLOW || 0;
        fd = fsImpl.openSync(checked.value.resolvedPath, fs.constants.O_RDONLY | noFollow);
        const stat = fsImpl.fstatSync(fd);
        if (!stat.isFile()) {
          return err('NOT_A_FILE', 'Obsidian target is not a regular file');
        }
        if (stat.size > MAX_OBSIDIAN_BYTES) {
          return err('NOTE_TOO_LARGE', `Obsidian note exceeds ${MAX_OBSIDIAN_BYTES} byte limit`);
        }
        raw = fsImpl.readFileSync(fd, 'utf8');
      } catch (e) {
        return err('NOTE_NOT_FOUND', `Obsidian note not found: ${e && e.message ? e.message : 'I/O error'}`);
      } finally {
        if (fd !== null) {
          try {
            fsImpl.closeSync(fd);
          } catch (closeErr) {
            void closeErr;
          }
        }
      }
      const env = wrapUntrustedEnvelope(`obsidian:${checked.value.relativePath}`, raw);
      return ok({
        provider: 'obsidian',
        path: checked.value.relativePath,
        content: env.wrapped,
        riskScore: env.scan.riskScore,
        quarantined: env.scan.riskScore >= 50,
      });
    },
    readExternalPage({ pageId, title = '', body = '' }) {
      if (allowSet.size > 0 && !allowSet.has(pageId)) {
        return err('RESOURCE_NOT_ALLOWLISTED', `${provider} page/database "${pageId}" is not allowlisted`);
      }
      const rawBody = String(body || '');
      const truncated = rawBody.length > maxPageBytes;
      const sliced = truncated ? rawBody.slice(0, maxPageBytes) : rawBody;
      const titleEnv = wrapUntrustedEnvelope(`${provider}:title:${pageId}`, String(title || ''));
      const bodyEnv = wrapUntrustedEnvelope(`${provider}:body:${pageId}`, sliced);
      const maxRisk = Math.max(titleEnv.scan.riskScore, bodyEnv.scan.riskScore);
      return ok({
        provider,
        pageId,
        truncated,
        title: titleEnv.wrapped,
        body: bodyEnv.wrapped,
        riskScore: maxRisk,
        quarantined: maxRisk >= 50,
      });
    },
  };
}

function createCommsAdapterPort({
  provider = 'slack',
  allowedTargets = [],
  adapter = {},
  idempotencyStore = createIdempotencyStore(),
  redactor = createConnectorRedactor(),
} = {}) {
  if (!SUPPORTED_COMMS_PROVIDERS.includes(provider)) {
    throw new Error(`Unsupported comms provider: ${provider}`);
  }
  const allowSet = new Set(Array.isArray(allowedTargets) ? allowedTargets : []);

  return {
    ingestMessage(rawMessage) {
      if (!isPlainObject(rawMessage)) {
        return err('VALIDATION_ERROR', 'Inbound message must be an object');
      }
      const text = provider === 'email'
        ? sanitizeEmailHtmlToText(rawMessage.html || rawMessage.text || '')
        : String(rawMessage.text || '');
      const env = wrapUntrustedEnvelope(`${provider}:msg`, text);
      return ok({
        provider,
        targetId: String(rawMessage.channelId || rawMessage.chatId || rawMessage.from || 'unknown'),
        text: env.wrapped,
        riskScore: env.scan.riskScore,
        quarantined: env.scan.riskScore >= 50,
        findings: env.scan.findings,
      });
    },
    async sendMessage({ targetId, text, idempotencyKey, turboEnabled = false, approvalToken = null, humanConfirmed = false, isDm = false }) {
      const scrubbedText = redactor(String(text || ''));
      if (allowSet.size > 0 && !allowSet.has(targetId)) {
        return err('TARGET_NOT_ALLOWLISTED', `${provider} target "${targetId}" is not in the allowlist`);
      }
      if (provider === 'discord' && MASS_MENTION_RE.test(scrubbedText)) {
        return err('MASS_MENTION_BLOCKED', 'Autonomous @everyone / @here mentions are blocked');
      }
      // Draft-only default: never dispatch outbound messages without explicit approval.
      if (!turboEnabled || !approvalToken) {
        return ok({ draftOnly: true, sent: false, provider, targetId, preview: scrubbedText });
      }
      // External email & DMs strictly require explicit human confirmation per message.
      if ((provider === 'email' || isDm) && !humanConfirmed) {
        return err('HUMAN_CONFIRMATION_REQUIRED', `Outbound ${provider === 'email' ? 'email' : 'DM'} requires explicit human confirmation`);
      }
      if (!idempotencyKey || typeof idempotencyKey !== 'string') {
        return err('IDEMPOTENCY_KEY_REQUIRED', 'idempotencyKey is required for outbound sends');
      }
      const compositeKey = `${provider}:send:${targetId}:${idempotencyKey}`;
      const slot = idempotencyStore.begin(compositeKey);
      if (slot.state === 'replayed') return ok({ ...slot.payload, replayed: true });
      if (slot.state === 'in_flight') return err('CONFLICT_IN_FLIGHT', 'Duplicate send already in flight');
      if (typeof adapter.send !== 'function') {
        idempotencyStore.abort(compositeKey);
        return err('ADAPTER_NOT_CONFIGURED', `CommsAdapterPort adapter missing send() for ${provider}`);
      }
      try {
        const result = await adapter.send({ targetId, text: scrubbedText, idempotencyKey });
        const payload = { draftOnly: false, sent: true, provider, targetId, result };
        idempotencyStore.complete(compositeKey, 200, payload);
        return ok(payload);
      } catch (e) {
        idempotencyStore.abort(compositeKey);
        return err('COMMS_SEND_FAILED', `Failed sending ${provider} message: ${e && e.message ? e.message : 'unknown error'}`);
      }
    },
  };
}

module.exports = {
  SUPPORTED_DOCS_PROVIDERS,
  SUPPORTED_COMMS_PROVIDERS,
  OBSIDIAN_EXPORT_PREFIX,
  MAX_OBSIDIAN_BYTES,
  MAX_DOC_PAGE_BYTES,
  validateObsidianPath,
  sanitizeEmailHtmlToText,
  createDocsKnowledgePort,
  createCommsAdapterPort,
};
