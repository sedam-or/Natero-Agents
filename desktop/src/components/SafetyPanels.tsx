import React, { useCallback, useEffect, useState } from 'react';
import type { AppState, RoleScan, Room, StateRecoveryInfo } from '../types';

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
const when = (iso: string) => new Date(iso).toLocaleString();

/** Shown when the project data cannot be read. Nothing is replaced until the user picks a backup. */
export const RecoveryScreen: React.FC<{ onRestored: (state: AppState) => void }> = ({ onRestored }) => {
  const [info, setInfo] = useState<StateRecoveryInfo | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  useEffect(() => {
    window.nateroAPI.stateRecovery().then(setInfo).catch((err) => setError(String(err?.message || err)));
  }, []);

  const restore = async (id: string | null) => {
    setBusy(true);
    setError('');
    const res = await window.nateroAPI.restoreState(id).catch((err) => ({ ok: false, error: String(err?.message || err), state: undefined }));
    setBusy(false);
    if (res.ok && res.state) onRestored(res.state);
    else setError(res.error || 'The backup could not be restored.');
  };

  const usable = info?.backups.filter((b) => b.valid) ?? [];
  return (
    <main className="recovery-screen">
      <section className="panel-card recovery-card" aria-labelledby="recovery-title">
        <h1 id="recovery-title">Your project data could not be read</h1>
        <p>Nothing was overwritten. Pick a backup to continue. Your code and project folders are not affected.</p>
        {info?.lastCorruptBackupPath && (
          <p className="safety-note">
            The damaged file is kept at <code>{info.lastCorruptBackupPath}</code>
          </p>
        )}
        <ul className="safety-list">
          {info?.backups.map((b) => (
            <li key={b.id}>
              <div>
                <strong>{when(b.savedAt)}</strong>
                <span>{b.valid ? `${count(b.rooms ?? 0, 'project')} · ${count(b.agents ?? 0, 'agent')} · ${count(b.tasks ?? 0, 'ticket')}` : 'This backup is damaged too'}</span>
              </div>
              <button type="button" className="btn" disabled={!b.valid || busy} onClick={() => restore(b.id)}>
                Use this backup
              </button>
            </li>
          ))}
        </ul>
        {info && usable.length === 0 && (
          <div className="safety-actions">
            <span>No readable backup was found.</span>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => (confirmEmpty ? restore(null) : setConfirmEmpty(true))}>
              {confirmEmpty ? 'Yes, start with an empty list' : 'Start without projects'}
            </button>
          </div>
        )}
        {error && <p role="alert" className="safety-error">{error}</p>}
      </section>
    </main>
  );
};

/** Questions from agents and tickets that were cut off, above whatever tab is open. */

export const MemoryProposals: React.FC<{ room: Room; onNotify: (msg: string) => void }> = ({ room, onNotify }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const proposals = room.memory_proposals ?? [];
  if (proposals.length === 0) return null;

  const decide = async (id: string, key: string, approve: boolean) => {
    setBusy(id);
    const res = await window.nateroAPI.memory.decide({ roomId: room.id, proposalId: id, approve });
    setBusy(null);
    if (!res.ok) onNotify(res.error || 'Your answer could not be saved');
    else if (res.filesError) onNotify(`Saved, but the vault files were not updated: ${res.filesError}`);
    else onNotify(approve ? `Memory '${key}' saved` : `Memory '${key}' declined`);
  };

  return (
    <section className="panel-card" aria-labelledby="proposals-title">
      <div className="panel-title-row">
        <h3 id="proposals-title" className="panel-title">Proposed memories</h3>
        <span className="count-badge tabular">{proposals.length}</span>
      </div>
      <ul className="safety-list memory-proposals">
        {proposals.map((p) => {
          const owner = room.agents.find((a) => a.id === p.agent_id);
          const notes = p.scope === 'agent' ? owner?.memory_notes : room.shared_memory;
          const old = notes?.find((n) => n.key.toLowerCase() === p.key.toLowerCase() && (n.division || null) === p.division);
          const reader = p.scope === 'agent' ? `Only ${owner?.name ?? 'a removed agent'}` : p.scope === 'division' ? `Division ${p.division}` : 'Whole project';
          return (
            <li key={p.id} data-level={p.risk_notes.length > 0 ? 'block' : undefined}>
              <div>
                <strong>{p.key}</strong>
                <span className="memory-proposal-text">{p.content}</span>
                {old && <span className="memory-proposal-text">Replaces: {old.content}</span>}
                <span>Proposed by {p.author} · Readers: {reader}</span>
                {p.risk_notes.length > 0 && <span className="safety-error">Check the text: {p.risk_notes.join('; ')}</span>}
              </div>
              <button type="button" className="btn btn-sm" disabled={busy === p.id} onClick={() => decide(p.id, p.key, false)}>Decline</button>
              <button type="button" className="btn btn-sm btn-primary" disabled={busy === p.id} onClick={() => decide(p.id, p.key, true)}>Approve</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

/** Review of the roles found in .agents/skills. Nothing changes before the last button. */
export const RoleImportDialog: React.FC<{ room: Room; onClose: () => void; onNotify: (msg: string) => void }> = ({ room, onClose, onNotify }) => {
  const [scan, setScan] = useState<RoleScan | null>(null);
  const [error, setError] = useState('');
  const [archive, setArchive] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const res = await window.nateroAPI.roles.scan(room.id);
    if (res.ok) setScan(res);
    else setError(res.error || 'The folder could not be read.');
  }, [room.id]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const needsChoice = Boolean(scan && scan.otherAgents.length > 0);
  const ready = Boolean(scan?.canApply && (!needsChoice || archive !== null) && !busy);
  const apply = async () => {
    if (!scan) return;
    setBusy(true);
    const res = await window.nateroAPI.roles.apply({ roomId: room.id, planHash: scan.planHash, archiveOthers: archive === true });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'The team was not changed.');
      if (res.code === 'PLAN_CHANGED') void load();
      return;
    }
    onNotify(`Team ready: ${res.created?.length ?? 0} added, ${res.updated?.length ?? 0} updated, ${res.archived?.length ?? 0} archived`);
    onClose();
  };

  const divisions = [...new Set(scan?.roles.map((r) => r.division) ?? [])];
  return (
    <div className="safety-overlay" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel-card role-dialog" role="dialog" aria-modal="true" aria-labelledby="roles-title">
        <h2 id="roles-title">{scan ? `${count(scan.roles.length, 'role')} found in this folder` : 'Reading the folder…'}</h2>
        <p>Read from <code>.agents/skills</code>. Your role files are never changed.</p>
        {scan && scan.roles.length === 0 && <p>No role file with a “tier” was found.</p>}
        <div className="role-scroll">
          {divisions.map((d) => (
            <div key={d} className="role-division">
              <strong>{d}</strong>
              {scan!.roles.filter((r) => r.division === d).map((r) => (
                <div key={r.id} className="role-row">
                  <span>{r.id}</span>
                  <span>{r.tier}</span>
                  <span>{r.provider ? [r.provider, ...r.fallbacks].join(' → ') : 'pick a CLI later'}</span>
                </div>
              ))}
            </div>
          ))}
          {scan && scan.issues.length > 0 && (
            <ul className="safety-list">
              {[...scan.issues].sort((a, b) => Number(b.level === 'block') - Number(a.level === 'block')).map((i, n) => (
                <li key={n} data-level={i.level}>
                  <div>
                    <strong>{i.level === 'block' ? 'Fix first' : i.level === 'choice' ? 'Your choice' : 'Good to know'}</strong>
                    <span>{i.message}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {needsChoice && scan!.canApply && (
          <fieldset className="role-choice">
            <legend>Already in this project: {count(scan!.otherAgents.length, 'agent')}</legend>
            <label><input type="radio" name="others" checked={archive === true} onChange={() => setArchive(true)} /> Archive them. Their data is kept.</label>
            <label><input type="radio" name="others" checked={archive === false} onChange={() => setArchive(false)} /> Keep them, but only the new coordinator hands out work.</label>
          </fieldset>
        )}
        {error && <p role="alert" className="safety-error">{error}</p>}
        <div className="safety-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={apply}>Approve this team</button>
        </div>
      </section>
    </div>
  );
};
