'use strict';

/**
 * Three-way merge for Natero state.
 *
 * Two writers (the window and the agents) edit the same JSON document. Each save says which
 * version it started from, so only the fields that writer really changed are applied.
 *
 * Rules:
 *  - objects merge per key; lists of `{ id }` items merge per item
 *  - a deletion wins over an edit of the same item
 *  - when both sides changed the same field, the path is reported and the incoming value wins,
 *    unless the caller asks to keep what was saved first (R-70)
 *  - counters in MAX_KEYS never go backwards
 */

const MAX_KEYS = new Set(['next_ticket_seq', 'next_activity_seq', 'revision']);
const MISSING = Symbol('missing');

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

function idsOf(list) {
  if (!Array.isArray(list)) return null;
  const ids = [];
  const seen = new Set();
  for (const item of list) {
    if (!isObj(item) || typeof item.id !== 'string' || seen.has(item.id)) return null;
    seen.add(item.id);
    ids.push(item.id);
  }
  return ids;
}

function startsWithAll(list, prefix) {
  return list.length >= prefix.length && prefix.every((v, i) => deepEqual(v, list[i]));
}

function mergeKeyedList(base, current, incoming, path, conflicts, keep) {
  const toMap = (list) => new Map(list.map((x) => [x.id, x]));
  const b = toMap(base);
  const c = toMap(current);
  const n = toMap(incoming);

  const currentKept = current.map((x) => x.id).filter((id) => b.has(id));
  const baseKept = base.map((x) => x.id).filter((id) => c.has(id));
  const currentReordered = !deepEqual(currentKept, baseKept);
  // The incoming order is used unless the other writer reordered the list first.
  const [first, second] = currentReordered ? [current, incoming] : [incoming, current];
  const order = [];
  const seen = new Set();
  for (const item of [...first, ...second]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      order.push(item.id);
    }
  }

  const out = [];
  for (const id of order) {
    const inBase = b.has(id);
    if (inBase && (!c.has(id) || !n.has(id))) {
      const survivor = c.get(id) || n.get(id);
      if (survivor && !deepEqual(survivor, b.get(id))) conflicts.push(`${path}[${id}] deleted while edited`);
      continue;
    }
    if (!c.has(id)) out.push(n.get(id));
    else if (!n.has(id)) out.push(c.get(id));
    else out.push(mergeValue(inBase ? b.get(id) : {}, c.get(id), n.get(id), `${path}[${id}]`, conflicts, keep));
  }
  return out;
}

function mergeValue(base, current, incoming, path, conflicts, keep) {
  if (deepEqual(current, incoming)) return current;
  if (deepEqual(base, incoming)) return current;
  if (deepEqual(base, current)) return incoming;

  if (isObj(current) && isObj(incoming)) {
    const from = isObj(base) ? base : {};
    const out = {};
    for (const key of new Set([...Object.keys(current), ...Object.keys(incoming)])) {
      if (key === '__proto__') continue;
      const pick = (o) => (Object.hasOwn(o, key) && o[key] !== undefined ? o[key] : MISSING);
      const [vb, vc, vn] = [pick(from), pick(current), pick(incoming)];
      const here = path ? `${path}.${key}` : key;
      let merged;
      if (MAX_KEYS.has(key) && Number.isFinite(vc) && Number.isFinite(vn)) merged = Math.max(vc, vn);
      // Both writers touch this on every change, so it is not a disagreement: the later time counts.
      else if (key === 'updated_at' && typeof vc === 'string' && typeof vn === 'string') merged = vc > vn ? vc : vn;
      else merged = mergeValue(vb, vc, vn, here, conflicts, keep);
      if (merged !== MISSING) out[key] = merged;
    }
    return out;
  }

  if (Array.isArray(current) && Array.isArray(incoming)) {
    const from = Array.isArray(base) ? base : [];
    if (idsOf(from) && idsOf(current) && idsOf(incoming)) {
      return mergeKeyedList(from, current, incoming, path, conflicts, keep);
    }
    if (startsWithAll(current, from) && startsWithAll(incoming, from)) {
      return [...current, ...incoming.slice(from.length)];
    }
  }

  conflicts.push(path);
  return keep === 'current' ? current : incoming;
}

/** Both writers may hand out the same ticket number. The one saved first keeps it. */
function renumberDuplicateTickets(merged, current, conflicts) {
  for (const room of merged.rooms || []) {
    if (!Array.isArray(room.tasks)) continue;
    const before = (current.rooms || []).find((r) => r.id === room.id);
    const known = new Set((before?.tasks || []).map((t) => t.id));
    const taken = new Set(room.tasks.filter((t) => known.has(t.id) && t.ticket_id).map((t) => t.ticket_id));
    room.tasks = room.tasks.map((t) => {
      if (known.has(t.id) || !t.ticket_id) return t;
      if (!taken.has(t.ticket_id)) {
        taken.add(t.ticket_id);
        return t;
      }
      const m = String(t.ticket_id).match(/^(.*?)(\d+)$/);
      if (!m) return t;
      let seq = Math.max(Number(m[2]), Number(room.next_ticket_seq) || 0);
      let next;
      do {
        seq += 1;
        next = `${m[1]}${String(seq).padStart(m[2].length, '0')}`;
      } while (taken.has(next));
      taken.add(next);
      room.next_ticket_seq = seq;
      conflicts.push(`ticket ${t.ticket_id} renumbered to ${next}`);
      return { ...t, ticket_id: next };
    });
  }
  return merged;
}

function mergeState(base, current, incoming, { keep = 'incoming' } = {}) {
  const conflicts = [];
  // Copy first: the result must not share objects with the caller's snapshots.
  const value = structuredClone(mergeValue(base, current, incoming, '', conflicts, keep));
  return { value: renumberDuplicateTickets(value, current, conflicts), conflicts };
}

module.exports = { mergeState, deepEqual };
