import React, { useCallback, useEffect, useState } from 'react';
import type { AppState, ApprovalRequest, FailedMessage, InterruptedRun, RoleScan, Room, StateRecoveryInfo } from '../types';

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
function prettyValues(args: string): string {
  try {
    const parsed = JSON.parse(args);
    return Object.keys(parsed).length === 0 ? 'No values' : JSON.stringify(parsed, null, 2);
  } catch {
    return args;
  }
}

export const SafetyBanners: React.FC<{ room: Room; onNotify: (msg: string) => void; onOpenAgent: (id: string) => void; onOpenMemory: () => void }> = ({
  room,
  onNotify,
  onOpenAgent,
  onOpenMemory,
}) => {
  const [runs, setRuns] = useState<InterruptedRun[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(() => {
    window.nateroAPI.runs.interrupted(room.id).then(setRuns).catch((err) => onNotify(`Could not read interrupted tickets: ${err.message}`));
    // onNotify is recreated on every render of App and does not change what is loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id]);
  useEffect(refresh, [refresh, room.tasks]);

  const [lost, setLost] = useState<FailedMessage[]>([]);
  useEffect(() => {
    const read = () => window.nateroAPI.messages.problems(room.id).then(setLost).catch(() => setLost([]));
    read();
    return window.nateroAPI.messages.onChanged(read);
  }, [room.id]);
  const settle = async (m: FailedMessage, kind: 'retry' | 'dismiss') => {
    setBusy(m.id);
    const res = await window.nateroAPI.messages[kind](m.id);
    setBusy(null);
    setLost(await window.nateroAPI.messages.problems(room.id));
    if (!res.ok) onNotify(res.error || 'That did not work');
  };

  const pending = (room.approvals ?? []).filter((a) => a.status === 'pending');
  const memories = room.memory_proposals ?? [];
  if (pending.length === 0 && runs.length === 0 && memories.length === 0 && lost.length === 0) return null;

  const decide = async (a: ApprovalRequest, approve: boolean) => {
    setBusy(a.id);
    const res = await window.nateroAPI.approvals.decide({ roomId: room.id, approvalId: a.id, approve });
    setBusy(null);
    if (!res.ok) onNotify(res.error || 'Could not save your answer');
    else onNotify(res.delivered ? `Answer sent to ${a.agent_name}` : `Saved. ${a.agent_name} is not running and sees it at the next request`);
  };
  const act = async (run: InterruptedRun, kind: 'resume' | 'dismiss') => {
    setBusy(run.runId);
    const res = await window.nateroAPI.runs[kind]({ roomId: room.id, runId: run.runId });
    setBusy(null);
    refresh();
    if (!res.ok) onNotify(res.error || 'That did not work');
    else if (kind === 'resume') onOpenAgent(run.agentId);
  };

  return (
    <section className="safety-banners" aria-label="Needs your answer">
      {pending.map((a) => (
        <div key={a.id} className="safety-banner">
          <div>
            <strong>
              {a.agent_name} wants to run “{a.details?.tool ?? a.action}” on {a.details?.connection ?? a.target}
            </strong>
            {a.details ? (
              <>
                <span>{a.reason ? `${a.reason} ` : ''}A yes counts once, for 15 minutes, and only for these values:</span>
                <pre className="approval-values">{prettyValues(a.details.args)}</pre>
              </>
            ) : (
              <span>{a.reason || 'No reason given'} · A yes counts once, for 15 minutes.</span>
            )}
          </div>
          <button type="button" className="btn btn-sm" disabled={busy === a.id} onClick={() => decide(a, false)}>Reject</button>
          <button type="button" className="btn btn-sm btn-primary" disabled={busy === a.id} onClick={() => decide(a, true)}>Allow once</button>
        </div>
      ))}
      {lost.map((m) => (
        <div key={m.id} className="safety-banner">
          <div>
            <strong>A message to {(room.agents.find((a) => a.id === m.agentId) || { name: 'a removed agent' }).name} did not arrive</strong>
            <span>{m.error} “{m.text.length > 160 ? `${m.text.slice(0, 160)}…` : m.text}”</span>
          </div>
          <button type="button" className="btn btn-sm" disabled={busy === m.id} onClick={() => settle(m, 'dismiss')}>Discard</button>
          <button type="button" className="btn btn-sm btn-primary" disabled={busy === m.id} onClick={() => settle(m, 'retry')}>Send again</button>
        </div>
      ))}
      {memories.length > 0 && (
        <div className="safety-banner">
          <div>
            <strong>{memories.length === 1 ? '1 proposed memory is' : `${memories.length} proposed memories are`} waiting for your review</strong>
            <span>From {[...new Set(memories.map((m) => m.author))].slice(0, 3).join(', ')} · Agents read a memory only after you approve it.</span>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={onOpenMemory}>Review</button>
        </div>
      )}
      {runs.map((r) => (
        <div key={r.runId} className="safety-banner">
          <div>
            <strong>{r.ticketId} was interrupted{r.title ? `: ${r.title}` : ''}</strong>
            <span>
              {r.reason ? `${r.reason} ` : ''}{r.agentName} · last activity {when(r.lastAt)} · {count(r.done.length, 'finished action')} will not be repeated
              {r.uncertain.length > 0 ? ` · ${r.uncertain.length} to check first` : ''}
            </span>
          </div>
          <button type="button" className="btn btn-sm" disabled={busy === r.runId} onClick={() => act(r, 'dismiss')}>Leave it</button>
          <button type="button" className="btn btn-sm btn-primary" disabled={busy === r.runId} onClick={() => act(r, 'resume')}>Continue</button>
        </div>
      ))}
    </section>
  );
};

/** Memories agents proposed. Nothing is shared before the user approves it. */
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
