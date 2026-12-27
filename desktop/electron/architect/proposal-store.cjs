'use strict';

const crypto = require('node:crypto');

// These sources read old text again and again, so they must not bring back a proposal
// the user already answered. A submit by the CLI or a paste by the user is always new.
const PASSIVE_SOURCES = new Set(['transcript', 'terminal']);
const MAX_HANDLED = 50;

const digest = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Only settings a proposal can change. Sessions, notes and timestamps move on their own. */
function teamFingerprint(room) {
  return digest(
    (room.agents || []).map((a) => [
      a.id, a.name, a.role, a.provider, a.model || null, a.reasoning_effort || null, Boolean(a.coordinator),
      a.memory_mode || null, a.custom_system_prompt || '', a.capacities?.capabilities || [], a.scope || null,
    ])
  );
}

/**
 * Holds at most one open setup proposal per project. An approval names the id and hash
 * the user saw, so an older, foreign or already used proposal can never be applied.
 */
function createProposalStore({ validate, isExample = () => false }) {
  const projects = new Map();

  const project = (roomId) => {
    if (!projects.has(roomId)) projects.set(roomId, { open: null, version: 0, handled: [] });
    return projects.get(roomId);
  };

  const close = (p) => {
    if (!p.open) return;
    p.handled = [...p.handled, p.open.rawHash].slice(-MAX_HANDLED);
    p.open = null;
  };

  function offer(room, candidate, source) {
    const p = project(room.id);
    const rawHash = digest(candidate);
    if (isExample(candidate)) return { ok: false, code: 'EXAMPLE', errors: ['This is the example from the instructions, not a proposal.'] };
    if (PASSIVE_SOURCES.has(source) && p.handled.includes(rawHash)) {
      return { ok: false, code: 'ALREADY_HANDLED', errors: ['This proposal was already answered.'] };
    }
    // Old text on a screen must not replace what the CLI submitted on purpose.
    if (PASSIVE_SOURCES.has(source) && p.open && p.open.source !== source) return { ...p.open, isNew: false };
    if (p.open?.rawHash === rawHash) return { ...p.open, isNew: false };
    const checked = validate(candidate, { existingAgents: room.agents || [] });
    if (!checked.ok) return { ok: false, code: 'INVALID', errors: checked.errors };
    if (p.open) close(p);
    p.version += 1;
    p.open = {
      ok: true,
      id: crypto.randomUUID(),
      version: p.version,
      roomId: room.id,
      source,
      raw: candidate,
      rawHash,
      blueprint: checked.value,
      hash: digest(checked.value),
      team: teamFingerprint(room),
      receivedAt: new Date().toISOString(),
    };
    return { ...p.open, isNew: true };
  }

  /** The user asked for a change, said no, or started over. */
  function supersede(roomId) {
    close(project(roomId));
  }

  function current(room) {
    return project(room.id).open;
  }

  /** Use an approval once. */
  function claim(room, { id, hash } = {}) {
    const p = project(room.id);
    if (!p.open || p.open.id !== id || p.open.hash !== hash) {
      return { ok: false, code: 'PROPOSAL_OUTDATED', error: 'This proposal is no longer open. Nothing was changed.' };
    }
    if (p.open.team !== teamFingerprint(room)) {
      const checked = validate(p.open.raw, { existingAgents: room.agents || [] });
      if (!checked.ok) {
        close(p);
        return { ok: false, code: 'PROPOSAL_OUTDATED', error: `The team changed and this proposal no longer fits: ${checked.errors.join(' ')}` };
      }
      p.version += 1;
      p.open = { ...p.open, id: crypto.randomUUID(), version: p.version, blueprint: checked.value, hash: digest(checked.value), team: teamFingerprint(room) };
      return { ok: false, code: 'TEAM_CHANGED', error: 'The team changed after this proposal was made. Check the updated version, then approve again.', proposal: p.open };
    }
    const { blueprint, raw } = p.open;
    close(p);
    return { ok: true, blueprint, raw };
  }

  return { offer, supersede, current, claim };
}

module.exports = { createProposalStore, teamFingerprint };
