import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  FileText,
  Mail,
  MailOpen,
  Play,
  Reply,
  Send,
  ShieldAlert,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { Agent, ExecutiveReport, MailMessage, Room, formatRelativeTime } from '../types';

export type InboxTab = 'all' | 'unread' | 'approvals' | 'reports';

interface Props {
  room: Room;
  selectedAgent: Agent | null;
  initialFilter?: InboxTab;
  onSendMail: (from: string, to: string, subject: string, body: string) => void;
  onToggleRead: (mailId: string) => void;
  onMarkAllRead: () => void;
  onDeleteMail: (mailId: string) => void;
  onWakeAgentWithMail: (mail: MailMessage, agent: Agent) => Promise<void>;
  onDecideMail: (
    mail: MailMessage,
    action: 'accept' | 'reject',
    reason?: string,
    humanOverride?: boolean
  ) => Promise<void>;
  onCaptureCeoReport: () => Promise<void>;
  onOpenConsoleForAgent?: (agentId: string) => void;
}

function isUnreadPending(m: MailMessage): boolean {
  return (
    !m.read &&
    m.status !== 'waked' &&
    m.status !== 'accepted' &&
    m.status !== 'rejected' &&
    m.status !== 'revision_sent'
  );
}

export const MailInbox: React.FC<Props> = ({
  room,
  selectedAgent,
  initialFilter = 'all',
  onSendMail,
  onToggleRead,
  onMarkAllRead,
  onDeleteMail,
  onWakeAgentWithMail,
  onDecideMail,
  onCaptureCeoReport,
  onOpenConsoleForAgent,
}) => {
  const [from, setFrom] = useState('Boss');
  const [to, setTo] = useState('inbox');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [filter, setFilter] = useState<InboxTab>(initialFilter);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedReport, setSelectedReport] = useState<ExecutiveReport | null>(null);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (initialFilter) setFilter(initialFilter);
  }, [initialFilter]);

  const unreadList = useMemo(() => room.mail.filter(isUnreadPending), [room.mail]);
  const approvalsList = useMemo(
    () =>
      room.mail.filter(
        (m) =>
          m.status === 'accepted' ||
          m.status === 'rejected' ||
          (m.risk_score || 0) >= 50 ||
          Boolean(m.ticket_id)
      ),
    [room.mail]
  );
  const reports = useMemo(
    () => [...(room.executive_reports || [])].reverse(),
    [room.executive_reports]
  );

  const filteredMail = useMemo(() => {
    const rev = [...room.mail].reverse();
    if (filter === 'unread') return rev.filter(isUnreadPending);
    if (filter === 'approvals') {
      return rev.filter(
        (m) =>
          m.status === 'accepted' ||
          m.status === 'rejected' ||
          (m.risk_score || 0) >= 50 ||
          Boolean(m.ticket_id)
      );
    }
    return rev;
  }, [room.mail, filter]);

  const handleSend = () => {
    if (!subject.trim() || !body.trim()) return;
    onSendMail(from || 'Boss', to || 'inbox', subject.trim(), body.trim());
    setSubject('');
    setBody('');
  };

  const handleReply = (senderName: string, origSubject: string) => {
    setTo(senderName === 'Boss' || senderName === 'user' ? 'inbox' : senderName);
    setSubject(origSubject.startsWith('Re: ') ? origSubject : `Re: ${origSubject}`);
  };

  const ceoAgent = useMemo(
    () => room.agents.find((a) => a.coordinator) || room.agents[0] || null,
    [room.agents]
  );

  return (
    <div className="memory-grid" style={{ maxWidth: 1280, margin: '0 auto' }}>
      {/* Left: Compose & CEO Report Capture */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="panel-card">
          <div className="panel-title">
            <Send size={15} color="var(--tool-notes)" />
            Compose Agent Mail
          </div>

          <div className="form-grid">
            <div className="field">
              <label>From</label>
              <select className="select" value={from} onChange={(e) => setFrom(e.target.value)}>
                <option value="Boss">Boss (Human)</option>
                {room.agents.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>To (Agent or Inbox)</label>
              <select className="select" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="inbox">inbox (Broadcast / Coordinator)</option>
                {room.agents.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label>Subject</label>
              <input
                className="input"
                placeholder="Directive / handoff / review decision..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="field full">
              <label>Message Body</label>
              <textarea
                className="textarea"
                style={{ minHeight: 120 }}
                placeholder="Write concise instructions, context, or acceptance feedback..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!subject.trim() || !body.trim()}
              onClick={handleSend}
              data-tip="Send Mail|An agent gets it now and is started if it is not running, which uses your CLI quota. Mail to inbox is only saved here."
            >
              <Send size={13} /> Send Mail
            </button>
          </div>
        </div>

        {/* CEO Report Capture Card */}
        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title">
              <FileText size={15} color="var(--accent)" />
              CEO Lead Executive Reports
            </div>
            <span className="mini-chip">Major Only</span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
            CEO Lead publishes concise reports via MCP <code className="mono">report_publish</code> only on milestone completions, sprint reviews, or critical escalations (mirrored to <code className="mono">.natero/reports/</code>).
          </p>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={capturing || !ceoAgent}
              onClick={async () => {
                setCapturing(true);
                try {
                  await onCaptureCeoReport();
                  setFilter('reports');
                } finally {
                  setCapturing(false);
                }
              }}
              data-tip="Capture Terminal Reply|Snapshot CEO Lead's latest terminal answer into a structured Executive Report"
            >
              <Terminal size={12} /> {capturing ? 'Capturing...' : 'Capture CEO Terminal Reply'}
            </button>
            {ceoAgent && onOpenConsoleForAgent && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onOpenConsoleForAgent(ceoAgent.id)}
                data-tip="Open CEO Console|Jump directly to CEO Lead's live interactive terminal"
              >
                Open {ceoAgent.name} CLI
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right: Unified Inbox Feed + Executive Reports */}
      <div className="panel-card">
        <div className="panel-title-row">
          <div className="panel-title">
            <Mail size={15} color="var(--tool-notes)" />
            Unified Inbox &amp; Approvals
            <span className="count-badge tabular">{room.mail.length}</span>
          </div>
          {unreadList.length > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onMarkAllRead}
              data-tip="Mark All Read|Clear unread counter on non-quarantined items"
            >
              <CheckCheck size={12} /> Mark all read ({unreadList.length})
            </button>
          )}
        </div>

        <div className="filter-pills">
          <button
            type="button"
            className={`filter-pill ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
            data-tip="All Messages|Includes waked, read, accepted, rejected, and pending mail"
          >
            All ({room.mail.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === 'unread' ? 'active' : ''}`}
            onClick={() => setFilter('unread')}
            data-tip="Unread (Action Needed)|Incoming agent messages awaiting your Accept, Reject, or Wake decision"
          >
            Unread ({unreadList.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === 'approvals' ? 'active' : ''}`}
            onClick={() => setFilter('approvals')}
            data-tip="Approvals & Quarantine|Handoff decisions and high-risk quarantined items"
          >
            Approvals ({approvalsList.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === 'reports' ? 'active' : ''}`}
            onClick={() => setFilter('reports')}
            data-tip="Major CEO Reports|Concise executive summaries from CEO Lead"
          >
            CEO Reports ({reports.length})
          </button>
        </div>

        {filter === 'reports' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {reports.length === 0 ? (
              <div className="empty-state">
                No major CEO reports published yet. Click <strong>Capture CEO Terminal Reply</strong> or let CEO Lead call <code className="mono">report_publish</code>.
              </div>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="note-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="mini-chip">{rep.trigger.replace(/_/g, ' ')}</span>
                      <span className={`mini-chip ${rep.verdict === 'approve' ? 'live' : 'warn'}`}>
                        {rep.verdict}
                      </span>
                      <strong style={{ fontSize: 13 }}>{rep.title}</strong>
                    </div>
                    <span className="tabular" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {formatRelativeTime(rep.created_at)}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--accent-hi)' }}>
                    By {rep.author_agent}
                    {rep.ticket_id ? ` · ${rep.ticket_id}` : ''}
                  </div>
                  <p style={{ margin: '4px 0', fontSize: 12.5, lineHeight: 1.5 }}>{rep.executive_summary}</p>
                  {rep.findings.length > 0 && (
                    <ul style={{ margin: '4px 0 4px 18px', fontSize: 12 }}>
                      {rep.findings.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {rep.disk_path ? rep.disk_path : `id:${rep.id}`}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setSelectedReport(rep)}
                    >
                      <FileText size={11} /> View CEO Report
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredMail.length === 0 ? (
              <div className="empty-state">
                {filter === 'unread'
                  ? 'Inbox zero! All pending agent messages have been reviewed or sent to CEO Lead.'
                  : 'No messages in this view yet.'}
              </div>
            ) : (
              filteredMail.map((m) => {
                const targetAgent = room.agents.find(
                  (a) => a.name.toLowerCase() === m.to.toLowerCase()
                );
                const isQuarantined = (m.risk_score || 0) >= 50 || m.status === 'quarantined';
                const pending = isUnreadPending(m);

                return (
                  <div key={m.id} className={`note-item ${pending ? 'unread' : ''}`}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 12.8 }}>{m.subject}</strong>
                        {m.status === 'waked' && <span className="mini-chip live">Waked · Read</span>}
                        {m.status === 'accepted' && <span className="mini-chip live">Accepted</span>}
                        {m.status === 'rejected' && <span className="mini-chip warn">Rejected · Revision Sent</span>}
                        {m.status === 'revision_sent' && <span className="mini-chip">Auto-Revision</span>}
                        {isQuarantined && (
                          <span className="mini-chip warn">
                            <ShieldAlert size={10} /> Quarantined ({m.risk_score})
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span className="tabular" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {formatRelativeTime(m.created_at)}
                        </span>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          data-tip={m.read ? 'Mark Unread|Return message to Unread queue' : 'Mark Read|Archive message to All'}
                          onClick={() => onToggleRead(m.id)}
                        >
                          {m.read ? <Mail size={12} /> : <MailOpen size={12} color="var(--accent)" />}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          data-tip="Reply|Pre-fill compose form replying to sender"
                          onClick={() => handleReply(m.from, m.subject)}
                        >
                          <Reply size={12} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          style={{ width: 24, height: 24 }}
                          data-tip="Delete Mail|Permanently remove this message"
                          onClick={() => onDeleteMail(m.id)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--accent-hi)' }}>
                      {m.from} → {m.to}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', fontSize: 12.4 }}>{m.body}</div>
                    {m.decision_note && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        Decision note: {m.decision_note}
                      </div>
                    )}

                    {/* Action Bar: Accept / Reject / Wake (auto-reads & leaves Unread) */}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      {pending && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={isQuarantined}
                            onClick={() => onDecideMail(m, 'accept')}
                            data-tip={
                              isQuarantined
                                ? 'Blocked by Quarantine|Risk score >= 50 — inspect carefully or use Override'
                                : 'Accept Message|Approve & mark read (moves out of Unread into All)'
                            }
                          >
                            <Check size={11} /> Accept
                          </button>
                          {isQuarantined && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onDecideMail(m, 'accept', 'Explicit human override', true)}
                              data-tip="Human Override Accept|Explicitly override quarantine warning and accept"
                            >
                              <AlertTriangle size={11} /> Override Accept
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setRejectingId(rejectingId === m.id ? null : m.id);
                              setRejectReason('');
                            }}
                            data-tip="Reject & Request Revision|Optional 1-line reason + automatic revision reply to sender"
                          >
                            <X size={11} /> Reject
                          </button>
                        </>
                      )}
                      {targetAgent && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onWakeAgentWithMail(m, targetAgent)}
                          data-tip={`Wake ${targetAgent.name} with Mail|Dispatches mail to ${targetAgent.name} and automatically marks it read (moves from Unread to All)`}
                        >
                          <Play size={11} /> Wake {targetAgent.name} with Mail
                        </button>
                      )}
                    </div>

                    {rejectingId === m.id && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <input
                          className="input"
                          style={{ flex: 1 }}
                          placeholder="Optional 1-line reason / revision directive for sender..."
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          autoFocus
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={async () => {
                            await onDecideMail(m, 'reject', rejectReason.trim());
                            setRejectingId(null);
                            setRejectReason('');
                          }}
                        >
                          Confirm Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Executive Report Reader Modal */}
      {selectedReport && (
        <div className="m3-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedReport(null)}>
          <div className="m5-modal-card" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="m5-modal-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="mini-chip">{selectedReport.trigger.replace(/_/g, ' ')}</span>
                  <span className={`mini-chip ${selectedReport.verdict === 'approve' ? 'live' : 'warn'}`}>
                    {selectedReport.verdict}
                  </span>
                </div>
                <h2 style={{ margin: '6px 0 0', fontSize: 16 }}>{selectedReport.title}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedReport(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ceo-report-body">
              <p className="ceo-report-lead">{selectedReport.executive_summary}</p>
              {selectedReport.findings.length > 0 && (
                <div>
                  <h4>Key Findings</h4>
                  <ul>
                    {selectedReport.findings.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedReport.decisions_needed.length > 0 && (
                <div>
                  <h4>Decisions Needed</h4>
                  <ul>
                    {selectedReport.decisions_needed.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedReport.evidence_refs.length > 0 && (
                <div className="chip-wrap">
                  {selectedReport.evidence_refs.map((e, i) => (
                    <span key={i} className="mini-chip mono">
                      {e}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
