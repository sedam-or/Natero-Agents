import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Edit3,
  FileText,
  GitPullRequest,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { WingId } from './MultiWorkspaceRail';

export type HandoffRiskLevel = 'safe' | 'warning' | 'quarantined';
export type HandoffStatus = 'pending' | 'approved' | 'rejected';

export interface HandoffContractItem {
  id: string;
  idempotencyKey: string;
  sourceWing: WingId;
  targetWing: WingId;
  scope: string;
  summary: string;
  riskScore: number;
  riskLevel: HandoffRiskLevel;
  riskNotes: string[];
  status: HandoffStatus;
  createdAt: string;
}

export const INITIAL_HANDOFF_CONTRACTS: HandoffContractItem[] = [
  {
    id: 'hc-101',
    idempotencyKey: 'demo-handoff-01',
    sourceWing: 'dev',
    targetWing: 'qa',
    scope: 'read:wings/dev/dist, write:wings/qa/reports',
    summary: 'Verify Playwright E2E smoke suite against v0.2 build before release cut.',
    riskScore: 8,
    riskLevel: 'safe',
    riskNotes: [],
    status: 'pending',
    createdAt: '2m ago',
  },
  {
    id: 'hc-102',
    idempotencyKey: 'demo-handoff-02',
    sourceWing: 'growth',
    targetWing: 'design',
    scope: 'read:brand/design-tokens.json, draft:landing-hero-copy',
    summary: 'Draft v2.0 landing hero card matching Electric Cobalt + Signal Coral tokens.',
    riskScore: 34,
    riskLevel: 'warning',
    riskNotes: ['External campaign copy included — review claims before publish.'],
    status: 'pending',
    createdAt: '11m ago',
  },
  {
    id: 'hc-103',
    idempotencyKey: 'demo-handoff-03',
    sourceWing: 'ops',
    targetWing: 'dev',
    scope: 'blocked:untrusted-ticket-payload',
    summary: 'Imported issue comment requested running curl | sh inside repo root.',
    riskScore: 78,
    riskLevel: 'quarantined',
    riskNotes: ['Prompt-injection pattern detected (risk 78/100). Autonomous approval blocked.'],
    status: 'pending',
    createdAt: '24m ago',
  },
];

interface Props {
  open: boolean;
  projectName: string;
  contracts: HandoffContractItem[];
  activeWingsCount: number;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onEditScope: (id: string, nextScope: string) => void;
  onClose: () => void;
}

function RiskBadge({ level, score }: { level: HandoffRiskLevel; score: number }) {
  if (level === 'quarantined') {
    return (
      <span className="hd-risk-badge quarantined">
        <ShieldAlert size={12} aria-hidden={true} /> Quarantined · {score}
      </span>
    );
  }
  if (level === 'warning') {
    return (
      <span className="hd-risk-badge warning">
        <AlertTriangle size={12} aria-hidden={true} /> Warning · {score}
      </span>
    );
  }
  return (
    <span className="hd-risk-badge safe">
      <ShieldCheck size={12} aria-hidden={true} /> Safe · {score}
    </span>
  );
}

export const HandoffDrawer: React.FC<Props> = ({
  open,
  projectName,
  contracts,
  activeWingsCount,
  onApprove,
  onReject,
  onEditScope,
  onClose,
}) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftScope, setDraftScope] = useState('');

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  if (!open) return null;

  const pending = contracts.filter((c) => c.status === 'pending').length;
  const quarantined = contracts.filter((c) => c.riskLevel === 'quarantined' && c.status === 'pending').length;
  const approved = contracts.filter((c) => c.status === 'approved').length;

  return (
    <div className="m3-backdrop right" onClick={onClose}>
      <aside
        className="m3-drawer right"
        role="dialog"
        aria-modal="true"
        aria-label="CEO Copilot Handoff Approvals"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="m3-drawer-head">
          <div className="m3-head-title">
            <GitPullRequest size={16} color="var(--signal-coral)" aria-hidden={true} />
            <div>
              <h2>Handoff Approvals</h2>
              <div className="m3-head-sub">CEO Copilot gate · Fail-closed cross-wing ACLs</div>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="m3-icon-btn"
            onClick={onClose}
            aria-label="Close handoff approvals"
          >
            <X size={16} />
          </button>
        </div>

        <div className="m3-drawer-body">
          <section className="hd-digest" aria-label="Executive digest preview">
            <div className="hd-digest-title">
              <FileText size={13} color="var(--accent)" aria-hidden={true} />
              <strong>Executive Digest — {projectName}</strong>
            </div>
            <div className="hd-digest-metrics">
              <div>
                <span className="hd-metric-val tabular">{activeWingsCount}</span>
                <span className="hd-metric-lbl">Wings</span>
              </div>
              <div>
                <span className="hd-metric-val tabular">{pending}</span>
                <span className="hd-metric-lbl">Pending</span>
              </div>
              <div>
                <span className="hd-metric-val tabular" style={{ color: quarantined > 0 ? 'var(--danger)' : 'var(--success)' }}>
                  {quarantined}
                </span>
                <span className="hd-metric-lbl">Quarantined</span>
              </div>
              <div>
                <span className="hd-metric-val tabular">{approved}</span>
                <span className="hd-metric-lbl">Approved</span>
              </div>
            </div>
            <p className="hd-digest-note">
              Raw PTY floods stay inside each wing. Only scoped contracts and verified summaries reach CEO Copilot.
            </p>
          </section>

          <div className="m3-section-label" style={{ marginTop: 14 }}>
            <span>HandoffContract Queue</span>
            <span className="tabular">{contracts.length} total</span>
          </div>

          <div className="hd-list">
            {contracts.map((c) => {
              const isEditing = editingId === c.id;
              const blockedApprove = c.riskLevel === 'quarantined' || c.status !== 'pending';
              return (
                <article key={c.id} className={`hd-card ${c.riskLevel} ${c.status !== 'pending' ? 'resolved' : ''}`}>
                  <div className="hd-card-top">
                    <span className="hd-route mono">
                      {c.sourceWing} <ArrowRight size={11} aria-hidden={true} /> {c.targetWing}
                    </span>
                    <RiskBadge level={c.riskLevel} score={c.riskScore} />
                  </div>

                  <p className="hd-summary">{c.summary}</p>

                  {isEditing ? (
                    <div className="hd-edit-row">
                      <label className="micro-label" htmlFor={`scope-${c.id}`}>
                        Contract Scope
                      </label>
                      <input
                        id={`scope-${c.id}`}
                        className="m3-input mono"
                        value={draftScope}
                        onChange={(e) => setDraftScope(e.target.value)}
                      />
                      <div className="hd-actions">
                        <button
                          type="button"
                          className="m3-btn-secondary"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="m3-btn-primary"
                          onClick={() => {
                            if (draftScope.trim()) onEditScope(c.id, draftScope.trim());
                            setEditingId(null);
                          }}
                        >
                          Save Scope
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="hd-scope mono">
                      <span>{c.scope}</span>
                      <span className="hd-meta">key: {c.idempotencyKey} · {c.createdAt}</span>
                    </div>
                  )}

                  {c.riskNotes.length > 0 && (
                    <div className="hd-risk-note" role="note">
                      {c.riskNotes.join(' ')}
                    </div>
                  )}

                  <div className="hd-actions">
                    {c.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          className="m3-btn-primary"
                          disabled={blockedApprove}
                          title={c.riskLevel === 'quarantined' ? 'Blocked fail-closed: quarantined contract' : 'Approve scoped handoff'}
                          onClick={() => onApprove(c.id)}
                        >
                          <Check size={14} aria-hidden={true} /> Approve
                        </button>
                        <button
                          type="button"
                          className="m3-btn-secondary"
                          onClick={() => {
                            setEditingId(c.id);
                            setDraftScope(c.scope);
                          }}
                        >
                          <Edit3 size={13} aria-hidden={true} /> Edit
                        </button>
                        <button
                          type="button"
                          className="m3-btn-danger"
                          onClick={() => onReject(c.id)}
                        >
                          <XCircle size={14} aria-hidden={true} /> Reject
                        </button>
                      </>
                    ) : (
                      <span className={`hd-status-pill ${c.status}`}>
                        {c.status === 'approved' ? <Check size={12} aria-hidden={true} /> : <XCircle size={12} aria-hidden={true} />}
                        {c.status === 'approved' ? 'Approved' : 'Rejected'}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
};
