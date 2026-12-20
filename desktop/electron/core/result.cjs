'use strict';

/**
 * Result<T, E> discriminated union helpers for domain and boundary logic.
 * Avoids silent catch blocks and unstructured error returns.
 */

function ok(value) {
  return { ok: true, value };
}

function err(code, message, details = undefined) {
  const error = {
    code: String(code || 'INTERNAL_ERROR'),
    message: String(message || 'Unexpected error'),
  };
  if (details !== undefined) {
    error.details = details;
  }
  return { ok: false, error };
}

function isOk(result) {
  return !!result && typeof result === 'object' && result.ok === true;
}

function isErr(result) {
  return !isOk(result);
}

function unwrapOr(result, fallback) {
  return isOk(result) ? result.value : fallback;
}

function mapResult(result, fn) {
  if (isErr(result)) return result;
  return ok(fn(result.value));
}

function toIpcEnvelope(result, key = 'value') {
  if (isOk(result)) {
    return { ok: true, [key]: result.value };
  }
  return {
    ok: false,
    code: result.error.code,
    error: result.error.message,
  };
}

module.exports = {
  ok,
  err,
  isOk,
  isErr,
  unwrapOr,
  mapResult,
  toIpcEnvelope,
};
