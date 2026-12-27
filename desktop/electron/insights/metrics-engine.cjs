'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MS_PER_DAY = 86400000;
const REQUIRED_STRING_FIELDS = ['id', 'source', 'division', 'entity', 'metric'];
const FUNNEL_STAGES = Object.freeze(['impressions', 'clicks', 'visits', 'signups', 'activated', 'paid']);

const PAID_METRICS = new Set([
  'spend',
  'ad_spend',
  'cost',
  'marketing_spend',
  'impressions',
  'clicks',
  'ctr',
  'cpm',
]);

function finiteOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function safeDivide(numerator, denominator, fallback = null) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return fallback;
  const out = numerator / denominator;
  return Number.isFinite(out) ? out : fallback;
}

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function roundTo(value, digits = 6) {
  if (!Number.isFinite(value)) return null;
  const factor = Math.pow(10, digits);
  const out = Math.round(value * factor) / factor;
  return Number.isFinite(out) ? out : null;
}

function normalizeName(value) {
  return String(value == null ? '' : value).trim().toLowerCase().replace(/\s+/g, '_');
}

function toMs(ts) {
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : null;
  if (typeof ts === 'string' && ts.trim()) {
    const n = Number(ts);
    if (Number.isFinite(n) && !/[a-zA-Z]/.test(ts)) return n;
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validateMetricEvent(ev) {
  if (!isPlainObject(ev)) return 'EVENT_NOT_OBJECT';
  for (const field of REQUIRED_STRING_FIELDS) {
    if (typeof ev[field] !== 'string' || !ev[field].trim()) return `INVALID_${field.toUpperCase()}`;
  }
  if (toMs(ev.ts) == null) return 'INVALID_TS';
  if (typeof ev.value !== 'number' || !Number.isFinite(ev.value)) return 'INVALID_VALUE';
  if (ev.currency != null && typeof ev.currency !== 'string') return 'INVALID_CURRENCY';
  if (ev.attrs != null && !isPlainObject(ev.attrs)) return 'INVALID_ATTRS';
  return null;
}

function normalizeMetricEvent(ev) {
  const tsMs = toMs(ev.ts);
  return {
    id: ev.id.trim(),
    ts: typeof ev.ts === 'number' ? ev.ts : ev.ts,
    source: ev.source.trim(),
    division: ev.division.trim(),
    entity: ev.entity.trim(),
    metric: ev.metric.trim(),
    value: ev.value,
    currency: ev.currency == null ? 'USD' : ev.currency.trim().toUpperCase(),
    attrs: ev.attrs == null ? {} : ev.attrs,
    _tsMs: tsMs,
  };
}

function eventsFilePath(workspaceRoot) {
  return path.join(path.resolve(String(workspaceRoot)), '.natero', 'metrics', 'events.ndjson');
}

function appendMetricEvents(workspaceRoot, events) {
  if (!workspaceRoot || typeof workspaceRoot !== 'string') {
    return { ok: false, code: 'INVALID_WORKSPACE_ROOT' };
  }
  const list = Array.isArray(events) ? events : (events && typeof events === 'object' ? [events] : null);
  if (!list || list.length === 0) {
    return { ok: false, code: 'NO_EVENTS' };
  }

  const errors = [];
  for (let i = 0; i < list.length; i += 1) {
    const err = validateMetricEvent(list[i]);
    if (err) errors.push({ index: i, code: err });
  }
  if (errors.length > 0) {
    return { ok: false, code: 'INVALID_METRIC_EVENT', errors };
  }

  const file = eventsFilePath(workspaceRoot);
  const dir = path.dirname(file);
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const lines = list.map((ev) => {
      const normalized = normalizeMetricEvent(ev);
      delete normalized._tsMs;
      return JSON.stringify(normalized);
    }).join('\n') + '\n';
    fs.appendFileSync(file, lines, { encoding: 'utf8', mode: 0o600 });
  } catch (e) {
    return { ok: false, code: 'APPEND_FAILED', error: e && e.message ? e.message : String(e) };
  }

  return { ok: true, appended: list.length, file };
}

function readMetricEvents(workspaceRoot, { rangeDays = 30 } = {}) {
  if (!workspaceRoot || typeof workspaceRoot !== 'string') return [];
  const file = eventsFilePath(workspaceRoot);
  let raw;
  try {
    if (!fs.existsSync(file)) return [];
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return [];
  }

  const range = Number(rangeDays);
  const applyRange = Number.isFinite(range) && range > 0;
  const cutoff = applyRange ? Date.now() - range * MS_PER_DAY : null;

  const events = [];
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!isPlainObject(parsed)) continue;
    if (validateMetricEvent(parsed)) continue;
    const tsMs = toMs(parsed.ts);
    if (applyRange && tsMs != null && tsMs < cutoff) continue;
    events.push(parsed);
  }
  // Reading the same day twice corrects the earlier number instead of adding to it.
  return [...new Map(events.map((ev) => [ev.id, ev])).values()];
}

const RECORDABLE_METRICS = Object.freeze([
  'spend', 'revenue', 'new_customers', 'active_customers', 'attributed_revenue', 'churn_rate', 'cogs',
  'impressions', 'clicks', 'ctr', 'cpm', 'frequency', 'visits', 'signups', 'activated', 'paid',
]);

/** Saves readings an agent took from a connected source. One value per source, item, metric and day. */
function recordReadings(workspaceRoot, readings, recordedBy) {
  const list = Array.isArray(readings) ? readings.slice(0, 500) : [];
  if (!list.length) return { ok: false, error: 'Send at least one reading.' };
  const events = [];
  for (const [i, r] of list.entries()) {
    const day = String(r?.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return { ok: false, error: `readings[${i}].date must be YYYY-MM-DD.` };
    if (Date.parse(day) > Date.now() + MS_PER_DAY) return { ok: false, error: `readings[${i}].date is in the future.` };
    if (!RECORDABLE_METRICS.includes(r.metric)) return { ok: false, error: `readings[${i}].metric must be one of: ${RECORDABLE_METRICS.join(', ')}.` };
    if (typeof r.value !== 'number' || !Number.isFinite(r.value) || r.value < 0) return { ok: false, error: `readings[${i}].value must be a number of 0 or more.` };
    const source = String(r.source || '').trim().slice(0, 60);
    if (!source) return { ok: false, error: `readings[${i}].source must name where the number was read.` };
    const entity = String(r.entity || 'all').trim().slice(0, 160);
    events.push({
      id: [source, entity, r.metric, day].join('|').toLowerCase(),
      ts: `${day}T12:00:00.000Z`,
      source,
      division: 'business',
      entity,
      metric: r.metric,
      value: r.value,
      currency: r.currency ? String(r.currency).slice(0, 3) : null,
      attrs: { recorded_by: String(recordedBy || 'agent'), recorded_at: new Date().toISOString() },
    });
  }
  const saved = appendMetricEvents(workspaceRoot, events);
  return saved.ok ? { ok: true, recorded: events.length } : { ok: false, error: saved.error || saved.code };
}

/** Which source supplied numbers, who read them and when. */
function describeSources(events) {
  const bySource = new Map();
  for (const ev of events) {
    const at = ev.attrs?.recorded_at || ev.ts;
    const cur = bySource.get(ev.source);
    if (!cur || at > cur.at) bySource.set(ev.source, { source: ev.source, at, by: ev.attrs?.recorded_by || null });
  }
  return [...bySource.values()];
}

function metricValues(events, names) {
  const wanted = new Set(names);
  const out = [];
  for (const ev of events) {
    if (!isPlainObject(ev)) continue;
    if (!wanted.has(normalizeName(ev.metric))) continue;
    const value = finiteOrNull(ev.value);
    if (value == null) continue;
    out.push({ value, tsMs: toMs(ev.ts), event: ev });
  }
  return out;
}

function sumValues(list) {
  return list.reduce((sum, item) => sum + item.value, 0);
}

function averageValues(list) {
  if (list.length === 0) return null;
  const avg = sumValues(list) / list.length;
  return Number.isFinite(avg) ? avg : null;
}

function computeUnitEconomics(events) {
  const list = Array.isArray(events) ? events.filter(isPlainObject) : [];

  const spendEvents = metricValues(list, ['spend', 'ad_spend', 'cost', 'marketing_spend']);
  const revenueEvents = metricValues(list, ['revenue', 'sales', 'total_revenue']);
  const newCustomerEvents = metricValues(list, ['new_customers', 'new_customer', 'new_customers_acquired']);
  const activeCustomerEvents = metricValues(list, ['active_customers', 'customers']);
  const platformRoasEvents = metricValues(list, ['platform_roas', 'platform_reported_roas', 'reported_roas']);
  const platformAttrRevEvents = metricValues(list, ['platform_attributed_revenue', 'attributed_revenue']);
  const arpuEvents = metricValues(list, ['arpu_monthly', 'arpu']);
  const grossMarginEvents = metricValues(list, ['gross_margin_pct', 'gross_margin']);
  const cogsEvents = metricValues(list, ['cogs', 'cost_of_goods_sold']);
  const churnEvents = metricValues(list, ['monthly_churn_rate', 'churn_rate']);

  const totalSpend = sumValues(spendEvents);
  const totalRevenue = sumValues(revenueEvents);
  const newCustomers = sumValues(newCustomerEvents);

  const mer = spendEvents.length > 0 ? safeDivide(totalRevenue, totalSpend) : null;
  const blendedRoas = spendEvents.length > 0 ? safeDivide(totalRevenue, totalSpend) : null;
  let platformReportedRoas = averageValues(platformRoasEvents);
  if (platformReportedRoas == null && platformAttrRevEvents.length > 0 && totalSpend > 0) {
    platformReportedRoas = safeDivide(sumValues(platformAttrRevEvents), totalSpend);
  }

  const attributionDriftFlag = Boolean(
    platformReportedRoas != null && mer != null && mer > 0 && platformReportedRoas > 1.35 * mer
  );

  const cac = newCustomerEvents.length > 0 && totalSpend > 0
    ? safeDivide(totalSpend, newCustomers)
    : null;

  let arpuMonthly = averageValues(arpuEvents);
  if (arpuMonthly == null) {
    const activeCustomers = activeCustomerEvents.length > 0 ? sumValues(activeCustomerEvents) : 0;
    if (activeCustomers > 0 && totalRevenue > 0) {
      arpuMonthly = safeDivide(totalRevenue, activeCustomers);
    } else if (newCustomers > 0 && totalRevenue > 0) {
      arpuMonthly = safeDivide(totalRevenue, newCustomers);
    }
  }

  let grossMarginPct = null;
  if (grossMarginEvents.length > 0) {
    const avg = averageValues(grossMarginEvents);
    if (avg != null) {
      const isPctMetric = grossMarginEvents.some((item) => normalizeName(item.event.metric) === 'gross_margin_pct');
      grossMarginPct = isPctMetric ? avg : (avg > 0 && avg <= 1 ? avg * 100 : avg);
    }
  } else if (cogsEvents.length > 0 && revenueEvents.length > 0 && totalRevenue > 0) {
    const cogs = sumValues(cogsEvents);
    const gm = safeDivide(totalRevenue - cogs, totalRevenue);
    grossMarginPct = gm == null ? null : gm * 100;
  }

  let monthlyChurnRate = null;
  if (churnEvents.length > 0) {
    const avg = averageValues(churnEvents);
    if (avg != null) monthlyChurnRate = avg > 0 && avg <= 1 ? avg * 100 : avg;
  }

  let ltv = null;
  if (arpuMonthly != null && monthlyChurnRate != null && monthlyChurnRate > 0) {
    ltv = safeDivide(arpuMonthly, monthlyChurnRate / 100);
  }

  const ltvToCac = ltv != null && cac != null && cac > 0 ? safeDivide(ltv, cac) : null;

  let paybackMonths = null;
  if (cac != null && arpuMonthly != null && arpuMonthly > 0) {
    const marginFactor = grossMarginPct != null && grossMarginPct > 0 ? grossMarginPct / 100 : 1;
    paybackMonths = safeDivide(cac, arpuMonthly * marginFactor);
  }

  const hasPaidData = list.some((ev) => PAID_METRICS.has(normalizeName(ev.metric)));

  return {
    totalSpend: finiteOrNull(totalSpend),
    totalRevenue: finiteOrNull(totalRevenue),
    newCustomers: finiteOrNull(newCustomers),
    mer: finiteOrNull(mer),
    blendedRoas: finiteOrNull(blendedRoas),
    platformReportedRoas: finiteOrNull(platformReportedRoas),
    attributionDriftFlag,
    cac: finiteOrNull(cac),
    arpuMonthly: finiteOrNull(arpuMonthly),
    grossMarginPct: finiteOrNull(grossMarginPct),
    monthlyChurnRate: finiteOrNull(monthlyChurnRate),
    ltv: finiteOrNull(ltv),
    ltvToCac: finiteOrNull(ltvToCac),
    paybackMonths: finiteOrNull(paybackMonths),
    hasPaidData,
  };
}

function computeCreativeFatigue(events) {
  const list = Array.isArray(events) ? events.filter(isPlainObject) : [];
  const byEntity = new Map();

  const ensure = (entity) => {
    if (!byEntity.has(entity)) {
      byEntity.set(entity, { entity, ctr: [], frequency: [], cpm: [], clicks: [], impressions: [] });
    }
    return byEntity.get(entity);
  };

  for (const ev of list) {
    const entity = String(ev.entity == null ? '' : ev.entity).trim();
    if (!entity) continue;
    const metric = normalizeName(ev.metric);
    const creativeMetric = metric === 'ctr'
      || metric === 'frequency' || metric === 'ad_frequency'
      || metric === 'cpm' || metric === 'clicks' || metric === 'impressions';
    if (!creativeMetric) continue;
    const value = finiteOrNull(ev.value);
    if (value == null) continue;
    const group = ensure(entity);
    const entry = { tsMs: toMs(ev.ts) ?? 0, value };
    if (metric === 'ctr') group.ctr.push(entry);
    else if (metric === 'frequency' || metric === 'ad_frequency') group.frequency.push(entry);
    else if (metric === 'cpm') group.cpm.push(entry);
    else if (metric === 'clicks') group.clicks.push(entry);
    else if (metric === 'impressions') group.impressions.push(entry);
  }

  const byTime = (a, b) => a.tsMs - b.tsMs;
  const results = [];

  for (const group of byEntity.values()) {
    group.ctr.sort(byTime);
    group.frequency.sort(byTime);
    group.cpm.sort(byTime);
    group.clicks.sort(byTime);
    group.impressions.sort(byTime);

    let ctrSeries = group.ctr.map((item) => ({ tsMs: item.tsMs, value: item.value }));

    if (ctrSeries.length === 0 && group.clicks.length > 0 && group.impressions.length > 0) {
      const pairs = Math.min(group.clicks.length, group.impressions.length);
      for (let i = 0; i < pairs; i += 1) {
        const imp = group.impressions[i].value;
        const clk = group.clicks[i].value;
        if (imp > 0) {
          ctrSeries.push({ tsMs: group.clicks[i].tsMs, value: clk / imp });
        }
      }
    }

    let ctrPeak = 0;
    let ctrNow = 0;
    if (ctrSeries.length > 0) {
      ctrPeak = ctrSeries.reduce((max, item) => Math.max(max, item.value), 0);
      ctrNow = ctrSeries[ctrSeries.length - 1].value;
    }
    const ctrDecay = ctrPeak > 0 ? clamp01((ctrPeak - ctrNow) / ctrPeak) : 0;

    const frequency = group.frequency.length > 0
      ? group.frequency[group.frequency.length - 1].value
      : 0;
    const freqPressure = clamp01((frequency - 1) / 2.5);

    let cpmRatio = 1;
    if (group.cpm.length > 0) {
      const cpmFirst = group.cpm[0].value;
      const cpmNow = group.cpm[group.cpm.length - 1].value;
      cpmRatio = cpmFirst > 0 ? cpmNow / cpmFirst : 1;
      if (!Number.isFinite(cpmRatio) || cpmRatio < 0) cpmRatio = 1;
    }
    const cpmPressure = clamp01(cpmRatio - 1);

    const cfiRaw = 0.5 * ctrDecay + 0.25 * freqPressure + 0.25 * cpmPressure;
    const cfi = Math.round(clamp01(cfiRaw) * 10000) / 10000;

    results.push({
      entity: group.entity,
      ctrPeak: roundTo(ctrPeak),
      ctrNow: roundTo(ctrNow),
      ctrDecay: roundTo(ctrDecay),
      frequency: roundTo(frequency),
      freqPressure: roundTo(freqPressure),
      cpmRatio: roundTo(cpmRatio),
      cfi,
      needsRefresh: cfi > 0.60 || frequency > 3.5,
    });
  }

  results.sort((a, b) => {
    if (b.cfi !== a.cfi) return b.cfi - a.cfi;
    if (b.frequency !== a.frequency) return b.frequency - a.frequency;
    return a.entity.localeCompare(b.entity);
  });

  return results;
}

function computeFunnelLeaks(events) {
  const list = Array.isArray(events) ? events.filter(isPlainObject) : [];
  const counts = {};
  for (const stage of FUNNEL_STAGES) counts[stage] = 0;

  for (const ev of list) {
    const metric = normalizeName(ev.metric);
    if (!Object.prototype.hasOwnProperty.call(counts, metric)) continue;
    const value = finiteOrNull(ev.value);
    if (value != null && value >= 0) counts[metric] += value;
  }

  const rows = [];
  let prevCount = 0;
  let totalDrop = 0;
  const drops = [];

  for (let i = 0; i < FUNNEL_STAGES.length; i += 1) {
    const stage = FUNNEL_STAGES[i];
    const count = counts[stage];

    let conversionPct = 0;
    let dropoffPct = 0;
    let drop = 0;

    if (i === 0) {
      conversionPct = count > 0 ? 100 : 0;
      dropoffPct = 0;
      drop = 0;
    } else if (prevCount > 0) {
      const rawConversion = (count / prevCount) * 100;
      conversionPct = Math.min(100, Math.max(0, Number.isFinite(rawConversion) ? rawConversion : 0));
      dropoffPct = Math.min(100, Math.max(0, 100 - conversionPct));
      drop = Math.max(0, prevCount - count);
    } else {
      conversionPct = 0;
      dropoffPct = 0;
      drop = 0;
    }

    drops.push(drop);
    totalDrop += drop;

    rows.push({
      stage,
      count,
      conversionPct,
      dropoffPct,
      leakSharePct: 0,
    });

    prevCount = count;
  }

  let largestIdx = -1;
  let largestDrop = 0;
  let shareSum = 0;

  for (let i = 0; i < rows.length; i += 1) {
    rows[i].conversionPct = roundTo(rows[i].conversionPct, 2);
    rows[i].dropoffPct = roundTo(rows[i].dropoffPct, 2);
    if (totalDrop > 0) {
      rows[i].leakSharePct = roundTo((drops[i] / totalDrop) * 100, 2) || 0;
      shareSum += rows[i].leakSharePct;
      if (drops[i] > largestDrop) {
        largestDrop = drops[i];
        largestIdx = i;
      }
    } else {
      rows[i].leakSharePct = 0;
    }
  }

  if (totalDrop > 0 && largestIdx >= 0) {
    const residual = roundTo(100 - shareSum, 2);
    if (residual && residual !== 0) {
      rows[largestIdx].leakSharePct = roundTo(rows[largestIdx].leakSharePct + residual, 2);
    }
  }

  return rows;
}

function buildLocalFleetMetrics(room, failoverSnapshot) {
  const r = isPlainObject(room) ? room : {};
  const rawTasks = Array.isArray(r.tasks) ? r.tasks : (Array.isArray(r.taskList) ? r.taskList : []);

  const tasksByStatus = {};
  const tasksByRole = {};
  let completedCount = 0;
  let activeCount = 0;
  let blockedCount = 0;

  const completedStatuses = new Set(['done', 'completed', 'complete', 'closed', 'merged', 'finished']);
  const activeStatuses = new Set(['in_progress', 'in-progress', 'running', 'active', 'working', 'doing']);
  const blockedStatuses = new Set(['blocked', 'waiting', 'on_hold', 'paused']);

  for (const task of rawTasks) {
    if (!isPlainObject(task)) continue;
    const status = normalizeName(task.status || 'unknown') || 'unknown';
    const role = normalizeName(task.role || task.ownerRole || task.agentRole || 'unassigned') || 'unassigned';

    tasksByStatus[status] = (tasksByStatus[status] || 0) + 1;
    tasksByRole[role] = (tasksByRole[role] || 0) + 1;

    if (completedStatuses.has(status)) completedCount += 1;
    else if (activeStatuses.has(status)) activeCount += 1;
    if (blockedStatuses.has(status)) blockedCount += 1;
  }

  let routesSource = [];
  if (Array.isArray(failoverSnapshot)) routesSource = failoverSnapshot;
  else if (isPlainObject(failoverSnapshot) && Array.isArray(failoverSnapshot.routes)) routesSource = failoverSnapshot.routes;

  const routes = routesSource.filter(isPlainObject);
  let openCooldownCount = 0;
  let healthyCount = 0;

  for (const route of routes) {
    const state = String(route.state == null ? 'CLOSED' : route.state).trim().toUpperCase();
    if (state === 'OPEN_COOLDOWN') openCooldownCount += 1;
    if (state === 'CLOSED') healthyCount += 1;
  }

  return {
    tasksByStatus,
    tasksByRole,
    completedCount,
    activeCount,
    blockedCount,
    failoverRoutesCount: routes.length,
    openCooldownCount,
    healthyCount,
  };
}

function stableStringify(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
  }
  return 'null';
}

function hmacHex(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest('hex');
}

function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  if (a.length !== b.length || a.length % 2 !== 0) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createMutationGate({ ttlMs = 120000, secret = null, nowFn = Date.now } = {}) {
  const hmacKey = secret != null
    ? Buffer.from(String(secret), 'utf8')
    : crypto.randomBytes(32);
  const ttl = Number.isFinite(Number(ttlMs)) && Number(ttlMs) > 0 ? Number(ttlMs) : 120000;
  const proposals = new Map();

  const now = () => {
    try {
      const v = Number(nowFn());
      return Number.isFinite(v) ? v : Date.now();
    } catch {
      return Date.now();
    }
  };

  function propose({ roomId, toolId, action, payload = {}, estimatedDailyDelta = 0, rationale = '' } = {}) {
    if (typeof roomId !== 'string' || !roomId.trim()) return { ok: false, code: 'INVALID_ROOM_ID' };
    if (typeof toolId !== 'string' || !toolId.trim()) return { ok: false, code: 'INVALID_TOOL_ID' };
    if (typeof action !== 'string' || !action.trim()) return { ok: false, code: 'INVALID_ACTION' };

    const delta = finiteOrNull(estimatedDailyDelta);
    if (delta == null) return { ok: false, code: 'INVALID_ESTIMATED_DAILY_DELTA' };

    const nonce = crypto.randomBytes(12).toString('hex');
    const planBody = {
      roomId: roomId.trim(),
      toolId: toolId.trim(),
      action: action.trim(),
      payload: payload == null ? null : payload,
      estimatedDailyDelta: delta,
      rationale: String(rationale == null ? '' : rationale),
      nonce,
    };

    const planHash = crypto.createHash('sha256').update(stableStringify(planBody)).digest('hex');
    const confirmToken = hmacHex(hmacKey, planHash);
    const createdAt = now();
    const expiresAt = createdAt + ttl;

    proposals.set(planHash, {
      planHash,
      confirmToken,
      roomId: planBody.roomId,
      toolId: planBody.toolId,
      action: planBody.action,
      payload: planBody.payload,
      estimatedDailyDelta: delta,
      rationale: planBody.rationale,
      createdAt,
      expiresAt,
      used: false,
      confirmedAt: null,
    });

    return { ok: true, planHash, confirmToken, expiresAt };
  }

  function confirm({ planHash, confirmToken } = {}) {
    if (typeof planHash !== 'string' || !planHash.trim()) return { ok: false, code: 'INVALID_PLAN_HASH' };
    if (typeof confirmToken !== 'string' || !confirmToken.trim()) return { ok: false, code: 'INVALID_CONFIRM_TOKEN' };

    const entry = proposals.get(planHash.trim());
    if (!entry) return { ok: false, code: 'UNKNOWN_PLAN' };
    if (entry.used) return { ok: false, code: 'TOKEN_ALREADY_CONSUMED' };

    const t = now();
    if (t > entry.expiresAt) return { ok: false, code: 'TOKEN_EXPIRED' };

    const expected = hmacHex(hmacKey, entry.planHash);
    if (!timingSafeEqualHex(confirmToken.trim(), expected) || !timingSafeEqualHex(confirmToken.trim(), entry.confirmToken)) {
      return { ok: false, code: 'INVALID_CONFIRM_TOKEN' };
    }

    entry.used = true;
    entry.confirmedAt = t;

    return {
      ok: true,
      planHash: entry.planHash,
      roomId: entry.roomId,
      toolId: entry.toolId,
      action: entry.action,
      payload: entry.payload,
      estimatedDailyDelta: entry.estimatedDailyDelta,
      rationale: entry.rationale,
      confirmedAt: t,
    };
  }

  return { propose, confirm };
}

module.exports = {
  recordReadings,
  describeSources,
  RECORDABLE_METRICS,
  appendMetricEvents,
  readMetricEvents,
  computeUnitEconomics,
  computeCreativeFatigue,
  computeFunnelLeaks,
  buildLocalFleetMetrics,
  createMutationGate,
};
