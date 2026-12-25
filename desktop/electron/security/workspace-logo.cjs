'use strict';

/**
 * Natero v1.0.8 — Workspace Logo Security Validator
 *
 * Strictly enforces raster-only image uploads (PNG, JPEG, WebP) by magic bytes,
 * caps input payload size (<= 2 MiB), and explicitly rejects SVG/XML/HTML/script
 * payloads to eliminate stored XSS and polyglot attacks.
 */

const path = require('path');

const MAX_LOGO_INPUT_BYTES = 2 * 1024 * 1024; // 2 MiB raw input limit
const MAX_LOGO_DATA_URL_BYTES = 256 * 1024; // 256 KiB encoded PNG limit after 128x128 resize
const ALLOWED_LOGO_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function detectRasterFormat(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;

  // Reject any text/SVG/HTML header immediately
  const headText = buf.subarray(0, Math.min(256, buf.length)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script')
  ) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
}

function validateLogoBuffer(filePath, buf) {
  if (!filePath || typeof filePath !== 'string' || filePath.includes('\0')) {
    return { ok: false, code: 'INVALID_PATH', error: 'Invalid logo file path' };
  }
  const ext = path.extname(filePath).toLowerCase();
  if (!ALLOWED_LOGO_EXTS.has(ext)) {
    return {
      ok: false,
      code: 'DISALLOWED_EXTENSION',
      error: `Unsupported logo extension '${ext || 'none'}'. Only PNG, JPG, JPEG, and WebP are allowed (raw SVG is blocked for XSS safety).`,
    };
  }
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { ok: false, code: 'EMPTY_FILE', error: 'Logo file is empty' };
  }
  if (buf.length > MAX_LOGO_INPUT_BYTES) {
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      error: `Logo exceeds maximum size of ${Math.round(MAX_LOGO_INPUT_BYTES / (1024 * 1024))} MiB`,
    };
  }
  const detected = detectRasterFormat(buf);
  if (!detected) {
    return {
      ok: false,
      code: 'INVALID_MAGIC_BYTES',
      error: 'File content failed strict PNG/JPEG/WebP magic-byte verification',
    };
  }
  return { ok: true, format: detected, bytes: buf.length };
}

function validateLogoDataUrl(dataUrl) {
  if (dataUrl === null || dataUrl === undefined || dataUrl === '') {
    return { ok: true, value: null };
  }
  if (typeof dataUrl !== 'string') {
    return { ok: false, code: 'INVALID_TYPE', error: 'logo_data_url must be a string or null' };
  }
  if (dataUrl.length > MAX_LOGO_DATA_URL_BYTES) {
    return { ok: false, code: 'DATA_URL_TOO_LARGE', error: 'Encoded workspace logo exceeds 256 KiB cap' };
  }
  const m = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) {
    return {
      ok: false,
      code: 'INVALID_DATA_URL',
      error: 'Only base64 PNG/JPEG/WebP data URLs are permitted for workspace logos',
    };
  }
  const decoded = Buffer.from(m[2], 'base64');
  const format = detectRasterFormat(decoded);
  if (!format) {
    return {
      ok: false,
      code: 'INVALID_DECODED_BYTES',
      error: 'Decoded workspace logo failed raster magic-byte verification',
    };
  }
  return { ok: true, value: dataUrl, format };
}

module.exports = {
  MAX_LOGO_INPUT_BYTES,
  MAX_LOGO_DATA_URL_BYTES,
  ALLOWED_LOGO_EXTS,
  detectRasterFormat,
  validateLogoBuffer,
  validateLogoDataUrl,
};
