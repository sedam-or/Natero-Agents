'use strict';

/** Reads the model list from the CLI itself, so the choices match the account that is signed in. */

const { execFile } = require('child_process');

const SOURCES = {
  antigravity: { args: ['models'], line: /^([a-z0-9][\w.:/-]*)\t+(.+)$/i },
  commandcode: { args: ['--list-models'], line: /^([a-z0-9][\w.:/-]*)\s{2,}(.+)$/i },
  opencode: { args: ['models'], line: /^([a-z0-9][\w.-]*\/[\w.:/-]+)$/i },
};
const TTL_MS = 10 * 60 * 1000;
const cache = new Map();

function parseModels(provider, text) {
  const source = SOURCES[provider];
  if (!source) return [];
  const seen = new Set();
  const out = [];
  for (const raw of String(text || '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').split(/\r?\n/)) {
    const m = source.line.exec(raw.trimEnd());
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ id: m[1], label: (m[2] || m[1]).trim().slice(0, 120) });
  }
  return out;
}

const nameKey = (text) => String(text).toLowerCase().replace(/\(latest\)|\blatest\b/g, '').replace(/[^a-z0-9.]/g, '');

/**
 * Turns the name people and agents use ("Gemini Neon (Medium)", "DeepSeek V4.1 Flash (latest)")
 * into the id the CLI accepts. Null when the CLI does not list it.
 */
function modelIdFor(models, wanted) {
  const text = String(wanted || '').trim();
  if (!text) return null;
  if (models.some((m) => m.id === text)) return text;
  const key = nameKey(text);
  const hits = models.filter((m) => [m.id, m.id.split('/').pop(), m.label].some((name) => nameKey(name) === key));
  return hits.length === 1 ? hits[0].id : null;
}

const known = new Map();

/** The id for a model name, using the list read last; the name itself when there is no list or no match. */
function resolveModel(provider, wanted) {
  return modelIdFor(known.get(provider) || [], wanted) || wanted || null;
}

/** Models in a blueprint that their CLI does not list. Call listModels for the providers first. */
function unknownModels(agents) {
  return (Array.isArray(agents) ? agents : [])
    .filter((a) => a && a.model && known.get(a.provider)?.length && !modelIdFor(known.get(a.provider), a.model))
    .map((a) => ({ agent: a.name, provider: a.provider, model: a.model, available: known.get(a.provider).slice(0, 12).map((m) => m.id) }));
}

function listModels(provider, bin) {
  const source = SOURCES[provider];
  if (!source || !bin) return Promise.resolve({ supported: Boolean(source), models: [], error: null });
  const hit = cache.get(provider);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.result;
  const result = new Promise((resolve) => {
    const child = execFile(
      bin,
      source.args,
      { timeout: 30_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin) },
      (err, stdout) => {
        const models = parseModels(provider, stdout);
        // A failed read is not kept, so the next try asks the CLI again.
        if (models.length) known.set(provider, models);
        else cache.delete(provider);
        resolve({ supported: true, models, error: models.length ? null : err ? 'The CLI did not return its model list.' : 'The CLI returned no models.' });
      }
    );
    child.stdin?.end();
  });
  cache.set(provider, { at: Date.now(), result });
  return result;
}

module.exports = { listModels, parseModels, modelIdFor, resolveModel, unknownModels };
