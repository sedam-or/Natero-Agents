import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { WorktreeLeaseInfo } from '../types';

interface Props {
  open: boolean;
  workspacePath: string;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

function formatTtl(ms?: number): string {
  if (!ms || ms <= 0) return 'Expired';
  const hrs = Math.floor(ms / 3600_000);
  const mins = Math.floor((ms % 3600_000) / 60_000);
  return hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
}

export const WorktreePanel: React.FC<Props> = ({ open, workspacePath, onNotify, onClose }) => {
  const [leases, setLeases] = useState<WorktreeLeaseInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmForceId, setConfirmForceId] = useState<string | null>(null);

  const refresh = async () => {
    if (!window.nateroAPI.orchestration?.worktreeList) return;
    setLoading(true);
    setError(null);
    try {
      const res = await window.nateroAPI.orchestration.worktreeList({ workspacePath });
      if (!res.ok) {
        setError(res.error || 'Could not inspect git worktrees.');
        setLeases([]);
      } else {
        setLeases((res.leases || []).filter((l) => l.status !== 'removed'));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void refresh();
  }, [open, workspacePath]);

  if (!open) return null;

  const handleReap = async () => {
    if (!window.nateroAPI.orchestration?.worktreeReap) return;
    const res = await window.nateroAPI.orchestration.worktreeReap({ workspacePath });
    if (!res.ok) {
      onNotify(res.error || 'Reap failed.');
      return;
    }
    const r = res.removed?.length || 0;
    const d = res.protectedDirty?.length || 0;
    const m = res.awaitingMerge?.length || 0;
    onNotify(`Reap complete: ${r} removed, ${d} dirty protected, ${m} awaiting merge.`);
    await refresh();
  };

  const handleRemove = async (ticketId: string, force: boolean) => {
    if (!window.nateroAPI.orchestration?.worktreeRemove) return;
    const res = await window.nateroAPI.orchestration.worktreeRemove({ workspacePath, ticketId, force });
    if (!res.ok) {
      if (res.code === 'WORKTREE_DIRTY_REFUSED') {
        setConfirmForceId(ticketId);
      }
      onNotify(res.error || 'Could not remove worktree.');
      return;
    }
    setConfirmForceId(null);
    onNotify(`Removed worktree ${ticketId}`);
    await refresh();
  };

  const cleanExpiredCount = leases.filter((l) => l.status === 'expired-clean' && l.merged).length;

  return (
    <div className="wizard-backdrop" onClick={onClose}>
      <div className="wt-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Git Worktree Isolation">
        <header className="wt-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <GitBranch size={16} color="var(--accent)" />
              <h3>Per-Task Git Worktrees (Max 24h TTL)</h3>
            </div>
            <p>Isolated IC branches registered in <code>.git/info/exclude</code>. Dirty worktrees are never auto-deleted.</p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-sm" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw size={12} className={loading ? 'spin' : ''} /> Refresh
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => void handleReap()}
              disabled={cleanExpiredCount === 0}
              title="Safely removes expired (>24h) worktrees that are clean & merged"
            >
              Reap Clean Expired ({cleanExpiredCount})
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </header>

        <div className="wt-body">
          {error && (
            <div className="architect-error-box">
              <AlertTriangle size={14} />
              <span>{error}</span>
            </div>
          )}

          {!error && leases.length === 0 ? (
            <div className="wt-empty">
              <GitBranch size={26} color="var(--accent)" />
              <strong>No active task worktrees</strong>
              <span>Click <em>Dispatch in Worktree</em> on any Backlog ticket to isolate an IC agent.</span>
            </div>
          ) : (
            <div className="wt-list">
              {leases.map((l) => {
                const dirtyCount = l.dirtyFiles?.length || 0;
                const isDirtyExpired = l.status === 'expired-dirty';
                return (
                  <div key={l.ticketId} className={`wt-row ${isDirtyExpired ? 'dirty-expired' : ''}`}>
                    <div className="wt-row-main">
                      <div className="wt-row-top">
                        <code className="ticket-id-pill">{l.ticketId}</code>
                        <strong className="mono">{l.branchName}</strong>
                        <span className={`wt-status-pill ${l.status}`}>
                          {isDirtyExpired && <ShieldAlert size={11} />}
                          {l.status} · {formatTtl(l.ttlRemainingMs)}
                        </span>
                        {dirtyCount > 0 ? (
                          <span className="wt-dirty-pill">{dirtyCount} uncommitted file(s)</span>
                        ) : (
                          <span className="wt-clean-pill">{l.merged ? 'clean · merged' : 'clean · unmerged'}</span>
                        )}
                      </div>
                      <div className="wt-row-path mono">{l.worktreePath}</div>
                      {confirmForceId === l.ticketId && (
                        <div className="wt-force-confirm">
                          <span>Uncommitted changes detected ({l.dirtyFiles?.slice(0, 4).join(', ')}). Permanently discard?</span>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => void handleRemove(l.ticketId, true)}>
                            Confirm Force Remove
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => setConfirmForceId(null)}>
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => void handleRemove(l.ticketId, false)}
                      title="Remove worktree (prompts if dirty)"
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
