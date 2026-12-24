'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROUTE_STATES = Object.freeze([
  'CLOSED',
  'DEGRADED',
  'OPEN_COOLDOWN',
  'HALF_OPEN_PROBE',
  'EXHAUSTED_ALL',
]);

const ANTI_ANSI_CSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const ANTI_ANSI_OSC = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
const ANTI_ANSI_OTHER = /\u001b[@-_]/g;
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

const PTY_FAILOVER_RULES = Object.freeze([
  Object.freeze({
    signal: 'AUTH',
    precedence: 0,
    retryable: false,
    patterns: Object.freeze([
      /\b401\b/,
      /invalid[_ -]?api[_ -]?key/i,
      /unauthori[sz]ed/i,
      /authentication (?:failed|required|error)/i,
      /not logged in/i,
      /api[_ -]?key (?:invalid|expired|missing|revoked)/i,
      /invalid x-api-key/i,
      /permission denied/i,
    ]),
  }),
  Object.freeze({
    signal: 'QUOTA',
    precedence: 1,
    retryable: true,
    patterns: Object.freeze([
      /quota/i,
      /insufficient[_ -]?(?:funds|quota|credits?)/i,
      /billing/i,
      /credit balance/i,
      /out of credits/i,
      /usage limit/i,
      /exceeded your current/i,
      /payment required/i,
      /\b402\b/,
    ]),
  }),
  Object.freeze({
    signal: 'OVERLOAD',
    precedence: 2,
    retryable: true,
    patterns: Object.freeze([
      /overloaded/i,
      /\b529\b/,
      /\b503\b/,
      /\b502\b/,
      /\b500\b/,
      /service unavailable/i,
      /temporarily unavailable/i,
      /high demand/i,
      /server (?:error|overloaded)/i,
    ]),
  }),
  Object.freeze({
    signal: 'RATE_LIMIT',
    precedence: 3,
    retryable: true,
    patterns: Object.freeze([
      /rate[_ -]?limit/i,
      /\b429\b/,
      /too many requests/i,
      /requests per (?:minute|second)/i,
      /throttl(?:ed|ing)/i,
    ]),
  }),
]);

const COOLDOWN_BASE_MS = 1000;
const COOLDOWN_CAP_SOFT_MS = 60000;
const COOLDOWN_CAP_QUOTA_MS = 1800000;
const COOLDOWN_CAP_AUTH_MS = 86400000;
const MAX_CONSECUTIVE_FAILURES = 5;
const CANARY_LEASE_TTL_MS = 30000;
const MAX_RETRY_AFTER_SEC = 86400;

const TIER_RANK = Object.freeze({ S: 0, A: 1, B: 2, C: 3 });

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeSignal(signal) {
  const s = typeof signal === 'string' ? signal.trim().toUpperCase() : '';
  if (s === 'AUTH' || s === 'QUOTA' || s === 'OVERLOAD' || s === 'RATE_LIMIT') return s;
  return 'UNKNOWN';
}

function normalizeState(state) {
  const s = typeof state === 'string' ? state.trim().toUpperCase() : '';
  return ROUTE_STATES.includes(s) ? s : 'CLOSED';
}

function routeKeyOf(route) {
  if (!route || typeof route !== 'object') return '';
  const raw = route.key != null ? route.key
    : route.routeKey != null ? route.routeKey
      : route.routeId != null ? route.routeId
        : route.id != null ? route.id : '';
  return String(raw || '');
}

function routeTierRank(tier) {
  if (tier == null || tier === '') return TIER_RANK.A;
  const s = String(tier).trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(TIER_RANK, s)) return TIER_RANK[s];
  return 99;
}

function agentTierRank(tier) {
  const s = typeof tier === 'string' ? tier.trim().toUpperCase() : '';
  if (Object.prototype.hasOwnProperty.call(TIER_RANK, s)) return TIER_RANK[s];
  return TIER_RANK.A;
}

/**
 * Michael Nygard decorrelated jitter backoff.
 * sleep = min(cap, random_between(base, prev * 3))
 */
function computeCooldownMs({ signal = 'UNKNOWN', prevMs = 0, retryAfterSec = 0, attempt = 1 } = {}) {
  const sig = normalizeSignal(signal);
  let signalCap = COOLDOWN_CAP_SOFT_MS;
  if (sig === 'AUTH') signalCap = COOLDOWN_CAP_AUTH_MS;
  else if (sig === 'QUOTA') signalCap = COOLDOWN_CAP_QUOTA_MS;

  const prevRaw = Number(prevMs);
  const prev = Number.isFinite(prevRaw) && prevRaw > 0
    ? Math.min(prevRaw, signalCap)
    : COOLDOWN_BASE_MS;

  const att = clampInt(attempt, 1, 64, 1);
  let cap = signalCap;
  if (sig !== 'AUTH' && sig !== 'QUOTA') {
    cap = Math.min(signalCap, COOLDOWN_BASE_MS * Math.pow(2, Math.min(att, 16)));
  }
  cap = Math.max(COOLDOWN_BASE_MS, cap);

  const upper = Math.max(COOLDOWN_BASE_MS, Math.min(cap, prev * 3));
  let ms;
  if (upper <= COOLDOWN_BASE_MS) {
    ms = COOLDOWN_BASE_MS;
  } else {
    ms = COOLDOWN_BASE_MS + Math.random() * (upper - COOLDOWN_BASE_MS);
  }
  ms = Math.min(cap, Math.max(COOLDOWN_BASE_MS, ms));

  const retryRaw = Number(retryAfterSec);
  if (Number.isFinite(retryRaw) && retryRaw > 0) {
    const retryMs = Math.min(retryRaw * 1000, COOLDOWN_CAP_AUTH_MS);
    if (retryMs > ms) ms = retryMs;
  }

  ms = Math.round(ms);
  if (!Number.isFinite(ms) || ms < 0) ms = COOLDOWN_BASE_MS;
  return ms;
}

function stripAnsi(text) {
  return String(text)
    .replace(ANTI_ANSI_OSC, '')
    .replace(ANTI_ANSI_CSI, '')
    .replace(ANTI_ANSI_OTHER, '')
    .replace(CONTROL_CHARS, '');
}

function extractRetryAfterSec(text) {
  const patterns = [
    /retry[-_\s]?after[\s:=]+(\d+(?:\.\d+)?)/i,
    /try again in\s+(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/i,
    /retry in\s+(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/i,
    /resets? in\s+(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1] != null) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 0) {
        return Math.min(MAX_RETRY_AFTER_SEC, Math.ceil(n));
      }
    }
  }
  return 0;
}

function classifyPtyFailureChunk(rawChunk) {
  if (rawChunk == null) return null;
  const text = stripAnsi(rawChunk).slice(0, 50000);
  if (!text.trim()) return null;

  for (const rule of PTY_FAILOVER_RULES) {
    for (const re of rule.patterns) {
      const m = re.exec(text);
      if (m) {
        const matchedText = String(m[0] || '').slice(0, 200);
        return {
          signal: rule.signal,
          retryable: rule.retryable,
          retryAfterSec: extractRetryAfterSec(text),
          matchedText,
        };
      }
    }
  }
  return null;
}

function safeReadDir(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => d && d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
}

function parseNodeVersionOutput(out) {
  const m = String(out || '').match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), raw: String(out || '').trim() };
}

function versionAtLeast(parsed, minMajor, minMinor, minPatch) {
  if (parsed.major !== minMajor) return parsed.major > minMajor;
  if (parsed.minor !== minMinor) return parsed.minor > minMinor;
  return parsed.patch >= minPatch;
}

function resolveCompatibleNodeBin({ minMajor = 22, minMinor = 22, minPatch = 2, env = process.env } = {}) {
  const safeEnv = env && typeof env === 'object' ? env : process.env;
  const home = safeEnv.HOME || safeEnv.USERPROFILE || require('os').homedir();
  const exe = process.platform === 'win32' ? 'node.exe' : 'node';
  const candidates = [];
  const seen = new Set();
  const add = (p) => {
    if (!p) return;
    const resolved = path.resolve(p);
    if (seen.has(resolved)) return;
    seen.add(resolved);
    candidates.push(resolved);
  };

  const nvmRoot = path.join(home, '.nvm', 'versions', 'node');
  for (const v of safeReadDir(nvmRoot)) add(path.join(nvmRoot, v, 'bin', exe));

  const fnmRoots = [
    path.join(home, '.local', 'share', 'fnm', 'node-versions'),
    path.join(home, '.fnm', 'node-versions'),
    path.join(home, 'Library', 'Application Support', 'fnm', 'node-versions'),
  ];
  for (const root of fnmRoots) {
    for (const v of safeReadDir(root)) {
      add(path.join(root, v, 'installation', 'bin', exe));
    }
  }

  const voltaRoot = path.join(home, '.volta', 'tools', 'image', 'node');
  for (const v of safeReadDir(voltaRoot)) add(path.join(voltaRoot, v, 'bin', exe));

  const pathVar = safeEnv.PATH || safeEnv.Path || '';
  for (const dir of String(pathVar).split(path.delimiter)) {
    const trimmed = dir.trim();
    if (!trimmed) continue;
    add(path.join(trimmed, exe));
  }

  const compatible = [];
  const incompatible = [];
  let foundAny = false;

  for (const binPath of candidates) {
    try {
      if (!fs.existsSync(binPath)) continue;
    } catch {
      continue;
    }
    let out = '';
    try {
      out = execFileSync(binPath, ['-v'], {
        shell: false,
        encoding: 'utf8',
        timeout: 4000,
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
      });
    } catch {
      continue;
    }
    const parsed = parseNodeVersionOutput(out);
    if (!parsed) continue;
    foundAny = true;
    const record = { binPath, version: parsed.raw, parsed };
    if (versionAtLeast(parsed, minMajor, minMinor, minPatch)) compatible.push(record);
    else incompatible.push(record);
  }

  if (compatible.length === 0) {
    return {
      ok: false,
      binPath: null,
      version: null,
      reason: foundAny ? 'NO_COMPATIBLE_NODE' : 'NO_NODE_FOUND',
    };
  }

  compatible.sort((a, b) => {
    if (b.parsed.major !== a.parsed.major) return b.parsed.major - a.parsed.major;
    if (b.parsed.minor !== a.parsed.minor) return b.parsed.minor - a.parsed.minor;
    if (b.parsed.patch !== a.parsed.patch) return b.parsed.patch - a.parsed.patch;
    return 0;
  });

  return {
    ok: true,
    binPath: compatible[0].binPath,
    version: compatible[0].version,
    reason: 'COMPATIBLE',
  };
}

const PRIVATE_IPV4_RE = /^(?:10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'ip6-localhost']);

function isLoopbackHost(host) {
  const h = String(host || '').toLowerCase();
  if (LOOPBACK_HOSTS.has(h)) return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (h === '::ffff:127.0.0.1') return true;
  return false;
}

function isPrivateHost(host) {
  const h = String(host || '').toLowerCase();
  if (!h) return true;
  if (isLoopbackHost(h)) return true;
  if (PRIVATE_IPV4_RE.test(h)) return true;
  if (h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) return true;
  if (h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return true;
  return false;
}

async function probeOmniRouteProxy(baseUrl = 'http://127.0.0.1:20128/v1', { fetchFn = global.fetch, timeoutMs = 2500 } = {}) {
  const started = Date.now();
  const elapsed = () => Math.max(0, Date.now() - started);
  const fail = (error, status = 0) => ({ ok: false, models: [], latencyMs: elapsed(), status, error });

  let url;
  try {
    url = new URL(String(baseUrl));
  } catch {
    return fail('INVALID_URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return fail('UNSUPPORTED_PROTOCOL');
  if (url.username || url.password) return fail('URL_CREDENTIALS_NOT_ALLOWED');

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!isLoopbackHost(host)) {
    if (url.protocol !== 'https:') return fail('SSRF_BLOCKED_NON_LOCAL_HTTP');
    if (isPrivateHost(host)) return fail('SSRF_BLOCKED_PRIVATE_HOST');
  }

  if (typeof fetchFn !== 'function') return fail('FETCH_UNAVAILABLE');

  const endpoint = url.toString().replace(/\/+$/, '') + '/models';
  const ttl = clampInt(timeoutMs, 1, 60000, 2500);
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ttl) : null;

  try {
    const res = await fetchFn(endpoint, {
      method: 'GET',
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: controller ? controller.signal : undefined,
    });
    const status = Number(res && res.status) || 0;
    if (!res || !res.ok) return fail(`HTTP_${status}`, status);

    let data;
    try {
      data = await res.json();
    } catch {
      return fail('INVALID_JSON', status);
    }

    const normalizeList = (arr) => arr
      .map((m) => (typeof m === 'string' ? m : (m && (m.id || m.name)) ? String(m.id || m.name) : null))
      .filter(Boolean);

    let models = [];
    if (data && Array.isArray(data.data)) models = normalizeList(data.data);
    else if (data && Array.isArray(data.models)) models = normalizeList(data.models);
    else if (Array.isArray(data)) models = normalizeList(data);

    return { ok: true, models, latencyMs: elapsed(), status, error: null };
  } catch (e) {
    const isAbort = e && (e.name === 'AbortError' || e.code === 'ABORT_ERR');
    return fail(isAbort ? 'TIMEOUT' : (e && e.message ? String(e.message) : 'PROBE_FAILED'));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function selectNextSafeFailoverRoute(routes, { agentDataTier = 'A', currentRouteKey = null, now = Date.now() } = {}) {
  const list = Array.isArray(routes) ? routes.filter((r) => r && typeof r === 'object') : [];
  const nowMs = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const agentRank = agentTierRank(agentDataTier);
  const eligible = [];
  let nextLeaseAt = null;

  const trackLease = (t) => {
    const n = Number(t);
    if (Number.isFinite(n) && n > nowMs) {
      if (nextLeaseAt === null || n < nextLeaseAt) nextLeaseAt = n;
    }
  };

  for (const route of list) {
    if (route.enabled === false || route.disabled === true) continue;
    if (routeTierRank(route.dataTier) > agentRank) continue;

    const state = normalizeState(route.state || 'CLOSED');
    if (state === 'EXHAUSTED_ALL' || state === 'HALF_OPEN_PROBE') {
      trackLease(route.nextLeaseAt);
      continue;
    }
    if (state === 'OPEN_COOLDOWN') {
      const nla = Number(route.nextLeaseAt);
      if (!Number.isFinite(nla) || nla <= 0 || nla > nowMs) {
        if (Number.isFinite(nla) && nla > nowMs) trackLease(nla);
        continue;
      }
      eligible.push({ route, weight: 0.5 });
      continue;
    }
    if (state === 'CLOSED') eligible.push({ route, weight: 1.0 });
    else if (state === 'DEGRADED') eligible.push({ route, weight: 0.5 });
  }

  if (eligible.length === 0) {
    return { ok: false, route: null, routeKey: null, exhaustedAll: true, nextLeaseAt };
  }

  const currentKey = currentRouteKey == null ? null : String(currentRouteKey);
  let pool = eligible.filter((e) => routeKeyOf(e.route) !== currentKey);
  if (pool.length === 0) pool = eligible;

  const totalWeight = pool.reduce((sum, e) => sum + e.weight, 0);
  let pick = pool[pool.length - 1];
  if (totalWeight > 0) {
    let r = Math.random() * totalWeight;
    for (const e of pool) {
      r -= e.weight;
      if (r <= 0) { pick = e; break; }
    }
  }

  return {
    ok: true,
    route: pick.route,
    routeKey: routeKeyOf(pick.route),
    exhaustedAll: false,
    nextLeaseAt: null,
  };
}

function createFailoverRouter({ initialRoutes = [], nowFn = Date.now } = {}) {
  const routes = new Map();
  const now = () => {
    try {
      const v = Number(nowFn());
      return Number.isFinite(v) ? v : Date.now();
    } catch {
      return Date.now();
    }
  };

  const normalizeIncoming = (r) => {
    if (!r || typeof r !== 'object') return null;
    const key = routeKeyOf(r);
    if (!key) return null;
    return {
      key,
      provider: r.provider || r.providerId || null,
      dataTier: routeTierRank(r.dataTier) === TIER_RANK.A && r.dataTier == null ? 'A' : String(r.dataTier || 'A').toUpperCase(),
      enabled: r.enabled !== false && r.disabled !== true,
      state: 'CLOSED',
      consecutiveFailures: 0,
      totalFailures: 0,
      totalSuccesses: 0,
      cooldownMs: 0,
      nextLeaseAt: null,
      canaryLease: null,
      lastSignal: null,
      lastLatencyMs: null,
      lastErrorAt: null,
      meta: { ...r },
    };
  };

  for (const r of Array.isArray(initialRoutes) ? initialRoutes : []) {
    const entry = normalizeIncoming(r);
    if (entry) routes.set(entry.key, entry);
  }

  let lastSelectedKey = null;

  function getSnapshot() {
    const ts = now();
    const list = [];
    const counts = { total: routes.size, closed: 0, degraded: 0, openCooldown: 0, halfOpenProbe: 0, exhaustedAll: 0 };
    for (const e of routes.values()) {
      if (e.state === 'CLOSED') counts.closed += 1;
      else if (e.state === 'DEGRADED') counts.degraded += 1;
      else if (e.state === 'OPEN_COOLDOWN') counts.openCooldown += 1;
      else if (e.state === 'HALF_OPEN_PROBE') counts.halfOpenProbe += 1;
      else if (e.state === 'EXHAUSTED_ALL') counts.exhaustedAll += 1;
      list.push({
        key: e.key,
        provider: e.provider,
        dataTier: e.dataTier,
        state: e.state,
        failures: e.consecutiveFailures,
        totalFailures: e.totalFailures,
        totalSuccesses: e.totalSuccesses,
        cooldownMs: e.cooldownMs,
        nextLeaseAt: e.nextLeaseAt,
        canaryLeaseHeld: Boolean(e.canaryLease),
        lastLatencyMs: e.lastLatencyMs,
        lastSignal: e.lastSignal,
      });
    }
    return { generatedAt: ts, routes: list, counts };
  }

  function recordSuccess(routeKey, latencyMs = null) {
    const e = routes.get(String(routeKey));
    if (!e) return { ok: false, code: 'UNKNOWN_ROUTE' };
    e.state = 'CLOSED';
    e.consecutiveFailures = 0;
    e.cooldownMs = 0;
    e.nextLeaseAt = null;
    e.canaryLease = null;
    e.lastSignal = null;
    e.totalSuccesses += 1;
    const lat = Number(latencyMs);
    if (latencyMs != null && Number.isFinite(lat)) e.lastLatencyMs = Math.max(0, lat);
    return { ok: true, routeKey: e.key, state: e.state, latencyMs: e.lastLatencyMs };
  }

  function recordFailure(routeKey, { signal = 'UNKNOWN', retryAfterSec = 0 } = {}) {
    const e = routes.get(String(routeKey));
    if (!e) return { ok: false, code: 'UNKNOWN_ROUTE' };
    const t = now();
    const sig = normalizeSignal(signal);
    e.totalFailures += 1;
    e.consecutiveFailures += 1;
    e.lastSignal = sig;
    e.lastErrorAt = t;
    e.canaryLease = null;

    const attempt = e.consecutiveFailures;
    const cd = computeCooldownMs({ signal: sig, prevMs: e.cooldownMs, retryAfterSec, attempt });
    e.cooldownMs = cd;

    if (attempt >= MAX_CONSECUTIVE_FAILURES || (sig === 'AUTH' && attempt >= 2)) {
      e.state = 'EXHAUSTED_ALL';
      e.nextLeaseAt = t + cd;
    } else if (attempt === 1 && sig !== 'AUTH' && sig !== 'QUOTA') {
      e.state = 'DEGRADED';
      e.nextLeaseAt = null;
    } else {
      e.state = 'OPEN_COOLDOWN';
      e.nextLeaseAt = t + cd;
    }

    return {
      ok: true,
      routeKey: e.key,
      state: e.state,
      cooldownMs: e.cooldownMs,
      nextLeaseAt: e.nextLeaseAt,
    };
  }

  function tryAcquireCanaryLease(routeKey) {
    const e = routes.get(String(routeKey));
    if (!e) return { ok: false, code: 'UNKNOWN_ROUTE' };
    const t = now();

    if (e.canaryLease) {
      if (t < e.canaryLease.expiresAt) {
        return { ok: false, code: 'CANARY_LEASE_HELD', expiresAt: e.canaryLease.expiresAt };
      }
      e.canaryLease = null;
    }

    if (e.state === 'EXHAUSTED_ALL') {
      return { ok: false, code: 'ROUTE_EXHAUSTED', nextLeaseAt: e.nextLeaseAt };
    }
    if (e.state === 'OPEN_COOLDOWN' && e.nextLeaseAt != null && t < e.nextLeaseAt) {
      return { ok: false, code: 'COOLDOWN_ACTIVE', nextLeaseAt: e.nextLeaseAt };
    }

    e.state = 'HALF_OPEN_PROBE';
    const token = crypto.randomBytes(12).toString('hex');
    e.canaryLease = { token, acquiredAt: t, expiresAt: t + CANARY_LEASE_TTL_MS };
    return { ok: true, routeKey: e.key, state: e.state, token, expiresAt: e.canaryLease.expiresAt };
  }

  function releaseCanary(routeKey, succeeded) {
    const e = routes.get(String(routeKey));
    if (!e) return { ok: false, code: 'UNKNOWN_ROUTE' };
    if (!e.canaryLease) return { ok: false, code: 'NO_ACTIVE_LEASE' };
    const prevSignal = e.lastSignal;
    e.canaryLease = null;

    if (succeeded) {
      recordSuccess(routeKey, null);
      return { ok: true, routeKey: e.key, state: e.state, succeeded: true };
    }
    recordFailure(routeKey, { signal: prevSignal || 'OVERLOAD', retryAfterSec: 0 });
    return { ok: true, routeKey: e.key, state: e.state, succeeded: false, nextLeaseAt: e.nextLeaseAt };
  }

  function resetCooldown(routeKey) {
    const e = routes.get(String(routeKey));
    if (!e) return { ok: false, code: 'UNKNOWN_ROUTE' };
    e.state = 'CLOSED';
    e.consecutiveFailures = 0;
    e.cooldownMs = 0;
    e.nextLeaseAt = null;
    e.canaryLease = null;
    e.lastSignal = null;
    return { ok: true, routeKey: e.key, state: e.state };
  }

  function selectRoute({ agentDataTier = 'A', preferredKeys = [] } = {}) {
    const t = now();
    const snapshotRoutes = [];
    for (const e of routes.values()) {
      if (!e.enabled) continue;
      snapshotRoutes.push({
        key: e.key,
        dataTier: e.dataTier,
        state: e.state,
        nextLeaseAt: e.nextLeaseAt,
      });
    }

    const preferredSet = new Set(Array.isArray(preferredKeys) ? preferredKeys.map(String) : []);
    let result = null;

    if (preferredSet.size > 0) {
      const preferredRoutes = snapshotRoutes.filter((r) => preferredSet.has(r.key));
      if (preferredRoutes.length > 0) {
        result = selectNextSafeFailoverRoute(preferredRoutes, {
          agentDataTier,
          currentRouteKey: lastSelectedKey,
          now: t,
        });
        if (!result.ok) result = null;
      }
    }

    if (!result) {
      result = selectNextSafeFailoverRoute(snapshotRoutes, {
        agentDataTier,
        currentRouteKey: lastSelectedKey,
        now: t,
      });
    }

    if (result.ok && result.route) {
      lastSelectedKey = result.routeKey;
      return {
        ok: true,
        routeKey: result.routeKey,
        route: result.route,
        exhaustedAll: false,
        nextLeaseAt: null,
      };
    }

    return {
      ok: false,
      routeKey: null,
      route: null,
      exhaustedAll: true,
      nextLeaseAt: result.nextLeaseAt == null ? null : result.nextLeaseAt,
    };
  }

  return {
    getSnapshot,
    recordSuccess,
    recordFailure,
    tryAcquireCanaryLease,
    releaseCanary,
    resetCooldown,
    selectRoute,
  };
}

function buildWarmHandoffEnvelope({
  sessionId,
  fromProvider,
  toProvider,
  reason = 'failover',
  cwd = '',
  branch = '',
  worktreePath = '',
  recentTurns = [],
  pinnedFiles = ['AGENTS.md'],
  gitDiffSummary = '',
  maxTurns = 6,
  maxHandoffs = 3,
  priorHandoffs = 0,
} = {}) {
  const prior = Number.isFinite(Number(priorHandoffs)) ? Math.max(0, Math.floor(Number(priorHandoffs))) : 0;
  const maxH = Number.isFinite(Number(maxHandoffs)) ? Math.max(0, Math.floor(Number(maxHandoffs))) : 3;

  if (prior >= maxH) {
    return { ok: false, code: 'MAX_HANDOFFS_EXCEEDED', priorHandoffs: prior, maxHandoffs: maxH };
  }

  const maxT = Number.isFinite(Number(maxTurns)) ? Math.max(0, Math.floor(Number(maxTurns))) : 6;
  const rawTurns = Array.isArray(recentTurns) ? recentTurns : [];
  const turns = rawTurns
    .filter((t) => (typeof t === 'string' && t.trim().length > 0) || (t && typeof t === 'object'))
    .slice(-Math.max(0, maxT));

  const pinnedSet = [];
  const pinnedSource = Array.isArray(pinnedFiles) ? pinnedFiles : ['AGENTS.md'];
  for (const f of pinnedSource) {
    const s = String(f == null ? '' : f).trim();
    if (!s) continue;
    if (!pinnedSet.includes(s)) pinnedSet.push(s);
  }
  if (!pinnedSet.includes('AGENTS.md')) pinnedSet.unshift('AGENTS.md');

  const identity = {
    schema: 'natero.handoff/v2',
    sessionId: String(sessionId == null ? '' : sessionId),
    fromProvider: String(fromProvider == null ? '' : fromProvider),
    toProvider: String(toProvider == null ? '' : toProvider),
    reason: String(reason == null ? '' : reason),
    cwd: String(cwd == null ? '' : cwd),
    branch: String(branch == null ? '' : branch),
    worktreePath: String(worktreePath == null ? '' : worktreePath),
    priorHandoffs: prior,
  };

  const idempotency_key = 'ho2_' + crypto.createHash('sha256').update(JSON.stringify(identity)).digest('hex');

  const envelope = {
    schema: 'natero.handoff/v2',
    idempotency_key,
    handedAt: new Date().toISOString(),
    handoffIndex: prior + 1,
    maxHandoffs: maxH,
    maxTurns: maxT,
    sessionId: identity.sessionId,
    fromProvider: identity.fromProvider,
    toProvider: identity.toProvider,
    reason: identity.reason,
    cwd: identity.cwd,
    branch: identity.branch,
    worktreePath: identity.worktreePath,
    recentTurns: turns,
    pinnedFiles: pinnedSet,
    gitDiffSummary: String(gitDiffSummary == null ? '' : gitDiffSummary),
  };

  return { ok: true, envelope };
}

function sanitizePublicBaseUrl(raw, fallback) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return fallback;
    u.username = '';
    u.password = '';
    return u.toString().replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

function buildOpenCodeRouterConfig({
  baseUrl = 'http://127.0.0.1:20128/v1',
  rtkEnabled = true,
  models = ['deepseek/deepseek-v4.1-flash', 'opencode/deepseek-v4.1-flash-free'],
} = {}) {
  const cleanModels = Array.isArray(models)
    ? models.map((m) => String(m == null ? '' : m).trim()).filter(Boolean)
    : [];
  const cleanBaseUrl = sanitizePublicBaseUrl(baseUrl, 'http://127.0.0.1:20128/v1');
  return {
    $schema: 'natero.opencode-router/v1',
    provider: 'omniroute',
    baseUrl: cleanBaseUrl,
    apiKey: '{env:OMNIROUTE_API_KEY}',
    rtkEnabled: Boolean(rtkEnabled),
    models: cleanModels,
    defaultModel: cleanModels[0] || null,
  };
}

module.exports = {
  ROUTE_STATES,
  PTY_FAILOVER_RULES,
  computeCooldownMs,
  classifyPtyFailureChunk,
  resolveCompatibleNodeBin,
  probeOmniRouteProxy,
  selectNextSafeFailoverRoute,
  createFailoverRouter,
  buildWarmHandoffEnvelope,
  buildOpenCodeRouterConfig,
};
