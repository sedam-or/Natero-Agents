'use strict';

/**
 * Natero M3 — Non-Interrupting Input Queues, i18n (EN/ID), Media & Voice Contracts (#54)
 * Ask queue, strict FIFO message queue, bilingual en/id strings, magic-byte-checked
 * screenshot/sketch upload validator, STT/TTS contract, and Figma asset metadata validator.
 */

const crypto = require('crypto');
const { ok, err } = require('../core/result.cjs');
const { isPlainObject, requireNonEmptyString } = require('../core/validation.cjs');

const DEFAULT_MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MiB

const I18N_MESSAGES = Object.freeze({
  en: Object.freeze({
    'setup.step1': 'Pick Preset',
    'setup.step2': 'Connect Auth',
    'setup.step3': 'Verify & Launch',
    'handoff.approve': 'Approve Handoff',
    'handoff.reject': 'Reject Handoff',
    'handoff.quarantined': 'Quarantined — potential prompt injection ({{risk}}/100)',
    'recovery.retry': 'Retry Check',
    'recovery.restoreBackup': 'Restore Backup',
  }),
  id: Object.freeze({
    'setup.step1': 'Pilih Preset',
    'setup.step2': 'Hubungkan Autentikasi',
    'setup.step3': 'Verifikasi & Jalankan',
    'handoff.approve': 'Setujui Handoff',
    'handoff.reject': 'Tolak Handoff',
    'handoff.quarantined': 'Dikarantina — potensi injeksi prompt ({{risk}}/100)',
    'recovery.retry': 'Coba Lagi',
    'recovery.restoreBackup': 'Pulihkan Cadangan',
  }),
});

function t(key, locale = 'en', vars = {}) {
  const lang = locale === 'id' ? 'id' : 'en';
  const table = I18N_MESSAGES[lang];
  const fallback = I18N_MESSAGES.en;
  const raw = table[key] || fallback[key] || String(key || '');
  return raw.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_m, k) =>
    isPlainObject(vars) && vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''
  );
}

function createAskQueue({ maxItems = 100 } = {}) {
  const cap = Math.max(1, Math.min(1000, Number(maxItems) || 100));
  const items = [];

  return {
    enqueue({ agentId, question, options = [] }) {
      if (items.length >= cap) {
        return err('QUEUE_FULL', `Ask queue reached max capacity (${cap})`);
      }
      const agRes = requireNonEmptyString(agentId, 'agentId', 128);
      if (!agRes.ok) return agRes;
      const qRes = requireNonEmptyString(question, 'question', 4000);
      if (!qRes.ok) return qRes;
      const entry = {
        id: `ask-${crypto.randomUUID()}`,
        agentId: agRes.value,
        question: qRes.value,
        options: Array.isArray(options) ? options.map((o) => String(o)).slice(0, 12) : [],
        status: 'pending',
        answer: null,
        createdAt: new Date().toISOString(),
      };
      items.push(entry);
      return ok(entry);
    },
    next() {
      return items.find((i) => i.status === 'pending') || null;
    },
    answer(id, responseText) {
      const entry = items.find((i) => i.id === id);
      if (!entry) return err('NOT_FOUND', `Ask item "${id}" not found`);
      if (entry.status !== 'pending') return err('ALREADY_ANSWERED', `Ask item "${id}" already answered`);
      const ansRes = requireNonEmptyString(responseText, 'answer', 8000);
      if (!ansRes.ok) return ansRes;
      entry.status = 'answered';
      entry.answer = ansRes.value;
      entry.answeredAt = new Date().toISOString();
      return ok(entry);
    },
    list(statusFilter = null) {
      return statusFilter ? items.filter((i) => i.status === statusFilter) : [...items];
    },
    size() {
      return items.length;
    },
  };
}

function createFifoMessageQueue({ maxItems = 200 } = {}) {
  const cap = Math.max(1, Math.min(2000, Number(maxItems) || 200));
  const queue = [];

  return {
    push(message) {
      if (queue.length >= cap) {
        return err('QUEUE_FULL', `FIFO message queue reached max capacity (${cap})`);
      }
      const msgRes = requireNonEmptyString(message, 'message', 32000);
      if (!msgRes.ok) return msgRes;
      const item = {
        id: `msg-${crypto.randomUUID()}`,
        message: msgRes.value,
        enqueuedAt: new Date().toISOString(),
      };
      queue.push(item);
      return ok(item);
    },
    peek() {
      return queue.length > 0 ? queue[0] : null;
    },
    shift() {
      return queue.length > 0 ? queue.shift() : null;
    },
    drain() {
      const out = [...queue];
      queue.length = 0;
      return out;
    },
    size() {
      return queue.length;
    },
  };
}

function detectImageMagic(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function validateMediaUpload({
  fileName,
  mimeType,
  buffer,
  maxBytes = DEFAULT_MAX_MEDIA_BYTES,
} = {}) {
  const nameRes = requireNonEmptyString(fileName, 'fileName', 255);
  if (!nameRes.ok) return nameRes;
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return err('INVALID_MEDIA', 'buffer must be a non-empty Buffer');
  }
  if (buffer.length > maxBytes) {
    return err('MEDIA_TOO_LARGE', `File exceeds max media size (${maxBytes} bytes)`);
  }
  const claimed = String(mimeType || '').trim().toLowerCase();
  const detected = detectImageMagic(buffer);
  if (!detected) {
    return err('UNSUPPORTED_MEDIA', 'File magic bytes do not match PNG, JPEG, or WebP');
  }
  if (claimed && claimed !== detected) {
    return err('MIME_MISMATCH', `Claimed MIME "${claimed}" does not match detected "${detected}"`);
  }
  return ok({
    fileName: nameRes.value.replace(/[^A-Za-z0-9._-]/g, '_'),
    mimeType: detected,
    sizeBytes: buffer.length,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
  });
}

function createVoiceAdapterContract({
  provider = 'local-whisper',
  sampleRateHz = 16000,
  maxDurationSec = 120,
  allowedAudioMimeTypes = ['audio/wav', 'audio/webm', 'audio/ogg'],
} = {}) {
  const provRes = requireNonEmptyString(provider, 'provider', 64);
  if (!provRes.ok) return provRes;
  const rate = Number(sampleRateHz);
  if (!Number.isInteger(rate) || rate < 8000 || rate > 48000) {
    return err('INVALID_SAMPLE_RATE', 'sampleRateHz must be an integer between 8000 and 48000');
  }
  const maxDur = Number(maxDurationSec);
  if (!Number.isFinite(maxDur) || maxDur <= 0 || maxDur > 600) {
    return err('INVALID_DURATION', 'maxDurationSec must be between 1 and 600');
  }
  return ok({
    mode: 'stt-tts-contract',
    provider: provRes.value,
    sampleRateHz: rate,
    maxDurationSec: maxDur,
    allowedAudioMimeTypes: [...allowedAudioMimeTypes],
    maxPayloadBytes: Math.min(25 * 1024 * 1024, Math.ceil(rate * 2 * maxDur)),
  });
}

function validateFigmaAssetMeta(meta) {
  if (!isPlainObject(meta)) {
    return err('VALIDATION_ERROR', 'Figma asset metadata must be an object');
  }
  for (const key of Object.keys(meta)) {
    if (/token|secret|password/i.test(key)) {
      return err('SECRET_FIELD_FORBIDDEN', `Sensitive field "${key}" forbidden in Figma asset metadata`);
    }
  }
  const fileKeyRes = requireNonEmptyString(meta.fileKey, 'fileKey', 128);
  if (!fileKeyRes.ok) return fileKeyRes;
  const nodeIdRes = requireNonEmptyString(meta.nodeId, 'nodeId', 64);
  if (!nodeIdRes.ok) return nodeIdRes;
  const nameRes = requireNonEmptyString(meta.name, 'name', 160);
  if (!nameRes.ok) return nameRes;
  const exportFormat = String(meta.exportFormat || 'png').toLowerCase();
  if (!['png', 'svg', 'webp', 'pdf'].includes(exportFormat)) {
    return err('INVALID_FORMAT', `Unsupported Figma export format: "${exportFormat}"`);
  }
  const width = Number(meta.width);
  const height = Number(meta.height);
  if (!Number.isFinite(width) || width <= 0 || width > 8192 || !Number.isFinite(height) || height <= 0 || height > 8192) {
    return err('INVALID_DIMENSIONS', 'width and height must be positive numbers <= 8192');
  }
  return ok({
    fileKey: fileKeyRes.value,
    nodeId: nodeIdRes.value,
    name: nameRes.value,
    exportFormat,
    width: Math.round(width),
    height: Math.round(height),
  });
}

module.exports = {
  DEFAULT_MAX_MEDIA_BYTES,
  I18N_MESSAGES,
  t,
  createAskQueue,
  createFifoMessageQueue,
  detectImageMagic,
  validateMediaUpload,
  createVoiceAdapterContract,
  validateFigmaAssetMeta,
};
