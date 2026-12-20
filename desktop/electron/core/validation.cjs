'use strict';

const { ok, err } = require('./result.cjs');

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;
const ROOM_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const SAFE_IDE_IDS = new Set(['code', 'cursor', 'codium', 'windsurf', 'zed', 'antigravity']);
const MAX_STRING_FIELD = 256 * 1024; // 256 KiB guard per string field

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireNonEmptyString(value, fieldName, maxLen = MAX_STRING_FIELD) {
  if (typeof value !== 'string') {
    return err('VALIDATION_ERROR', `${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return err('VALIDATION_ERROR', `${fieldName} must not be empty`);
  }
  if (trimmed.length > maxLen) {
    return err('VALIDATION_ERROR', `${fieldName} exceeds maximum length (${maxLen})`);
  }
  if (trimmed.includes('\0')) {
    return err('VALIDATION_ERROR', `${fieldName} contains disallowed null byte`);
  }
  return ok(trimmed);
}

function validateRoomId(raw) {
  const s = requireNonEmptyString(raw, 'roomId', 128);
  if (!s.ok) return s;
  if (!ROOM_ID_RE.test(s.value)) {
    return err('VALIDATION_ERROR', 'roomId contains disallowed characters');
  }
  return s;
}

function validateStateShape(parsed) {
  if (!isPlainObject(parsed) || !Array.isArray(parsed.rooms)) {
    return err('INVALID_STATE_SCHEMA', 'Invalid state schema: expected object with rooms array');
  }
  for (let i = 0; i < parsed.rooms.length; i += 1) {
    const r = parsed.rooms[i];
    if (!isPlainObject(r) || typeof r.id !== 'string' || !r.id.trim()) {
      return err('INVALID_STATE_SCHEMA', `Invalid state schema: room[${i}] missing string id`);
    }
  }
  return ok(parsed);
}

function parseIdempotencyKey(rawHeader) {
  if (rawHeader === undefined || rawHeader === null || rawHeader === '') {
    return ok(null);
  }
  const raw = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (typeof raw !== 'string') {
    return err('INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key header must be a string');
  }
  const trimmed = raw.trim();
  if (!trimmed) return ok(null);
  if (!IDEMPOTENCY_KEY_RE.test(trimmed)) {
    return err(
      'INVALID_IDEMPOTENCY_KEY',
      'Idempotency-Key must be 8-128 characters matching [A-Za-z0-9._:-]'
    );
  }
  return ok(trimmed);
}

function validateIdeId(raw) {
  const s = requireNonEmptyString(raw, 'ideId', 32);
  if (!s.ok) return s;
  const normalized = s.value.toLowerCase();
  if (!SAFE_IDE_IDS.has(normalized)) {
    return err('INVALID_IDE', `Unsupported IDE identifier: ${s.value}`);
  }
  return ok(normalized);
}

function validateControlBody(rawBody) {
  if (typeof rawBody !== 'string') {
    return err('VALIDATION_ERROR', 'Request body must be UTF-8 text');
  }
  if (!rawBody.trim()) {
    return ok({});
  }
  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch (e) {
    return err('INVALID_JSON', `Invalid JSON body: ${e && e.message ? e.message : 'parse error'}`);
  }
  if (!isPlainObject(parsed)) {
    return err('INVALID_JSON', 'Request JSON body must be an object');
  }
  return ok(parsed);
}

module.exports = {
  IDEMPOTENCY_KEY_RE,
  ROOM_ID_RE,
  SAFE_IDE_IDS,
  isPlainObject,
  requireNonEmptyString,
  validateRoomId,
  validateStateShape,
  parseIdempotencyKey,
  validateIdeId,
  validateControlBody,
};
