import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Circle, Paperclip } from 'lucide-react';
import type { DivisionInfo, TaskItem, TicketCheck } from '../types';
import { AttachmentList, useAttachments } from '../files/attachments';

export const CHECK_NAMES: Record<TicketCheck['id'], string> = { qa: 'QA test', claims: 'Claims and legal', brand: 'Brand', privacy: 'Personal data', security: 'Security' };
const STATUS = { open: 'Not checked yet', passed: 'Passed', failed: 'Did not pass' };

/** Checks by someone who did not make the work. The user may decide against them, with a reason. */
export function TicketChecks({ roomId, task, onNotify }: { roomId: string; task: TaskItem; onNotify?: (msg: string) => void }) {
  const [override, setOverride] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  if (!task.checks?.length) return null;
  const accept = async (check: string) => {
    const res = await window.nateroAPI.checkTicket({ roomId, taskId: task.id, check, verdict: 'pass', note: why.trim() });
    if (!res.ok) return onNotify?.(res.error || 'Not saved');
    setOverride(null);
    setWhy('');
  };
  return (
    <div className="ho-sub">
      <strong>Checks before release</strong>
      <ul className="ticket-checks">
        {task.checks.map((c) => (
          <li key={c.id} data-status={c.status}>
            {c.status === 'passed' ? <Check size={16} aria-hidden /> : c.status === 'failed' ? <AlertTriangle size={16} aria-hidden /> : <Circle size={16} aria-hidden />}
            <div>
              <span>
                <b>{CHECK_NAMES[c.id]}</b>: {STATUS[c.status]}
                {c.by ? `, by ${c.by}` : ''}
              </span>
              {c.note && <p>{c.note}</p>}
              {c.evidence.length > 0 && <p>Proof: {c.evidence.join('; ')}</p>}
              {override === c.id && (
                <form onSubmit={(e) => (e.preventDefault(), void accept(c.id))}>
                  <input className="input" autoFocus value={why} placeholder="Why may this go on without the check?" onChange={(e) => setWhy(e.target.value)} />
                  <button type="submit" className="btn btn-sm btn-primary" disabled={!why.trim()}>Accept</button>
                </form>
              )}
            </div>
            {c.status !== 'passed' && override !== c.id && (
              <button type="button" className="btn btn-sm" onClick={() => setOverride(c.id)}>Accept anyway</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TicketFiles({ roomId, workspaceRoot, task, onNotify }: { roomId: string; workspaceRoot: string; task: TaskItem; onNotify: (msg: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const { items, attach, remove, restore, ready } = useAttachments(roomId, workspaceRoot, onNotify);
  const [loaded, setLoaded] = useState(!task.file_ids?.length);
  const ids = ready.map((i) => i.file!.id).join(',');
  useEffect(() => {
    if (loaded) return;
    void window.nateroAPI.files.list({ roomId, ids: task.file_ids ?? [] }).then((res) => {
      restore(res.files);
      setLoaded(true);
    });
    // Once per ticket: the parent gives every ticket its own copy of this component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (loaded && ids !== (task.file_ids ?? []).join(',')) void window.nateroAPI.setTicketFiles({ roomId, taskId: task.id, fileIds: ids ? ids.split(',') : [] });
    // Runs when a file is ready; the ticket itself is updated by this call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, loaded]);
  return (
    <div
      className="ho-sub"
      onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        void attach([...e.dataTransfer.files]);
      }}
    >
      <strong>Files{ready.length > 0 ? ` (${ready.length})` : ''}</strong>
      <AttachmentList items={items} remove={remove} />
      <input ref={picker} type="file" multiple hidden onChange={(e) => (void attach([...(e.target.files ?? [])]), (e.target.value = ''))} />
      <button type="button" className="btn btn-sm" onClick={() => picker.current?.click()}>
        <Paperclip size={14} /> Attach files
      </button>
      <p>Every agent that works on this ticket receives them.</p>
    </div>
  );
}

export function DivisionGuide() {
  const [divisions, setDivisions] = useState<DivisionInfo[]>([]);
  useEffect(() => {
    void window.nateroAPI.divisions.list().then((r) => setDivisions(r.divisions));
  }, []);
  return (
    <section className="division-guide" aria-label="How each division works">
      <h3>How each division works</h3>
      <p>Small work stays with one agent. Checks are added when something goes public, is released, or touches logins, payments or personal data.</p>
      {divisions.map((d) => (
        <details key={d.id}>
          <summary>{d.name}</summary>
          <dl>
            <dt>Starts with</dt>
            <dd>{d.starts}</dd>
            <dt>Works like this</dt>
            <dd><ol>{d.steps.map((s) => <li key={s}>{s}</li>)}</ol></dd>
            <dt>Asks you about</dt>
            <dd>{d.asks}</dd>
            <dt>Delivers</dt>
            <dd>{d.delivers}</dd>
            <dt>Measured by</dt>
            <dd>{d.measures}</dd>
          </dl>
        </details>
      ))}
    </section>
  );
}
