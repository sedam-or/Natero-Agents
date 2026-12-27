import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  Compass,
  Crown,
  FileText,
  GitBranch,
  Kanban,
  Network,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import {
  Agent,
  AgentDelegationEvent,
  AgentRunStatus,
  EnterpriseIntegrationConfig,
  ExecutiveReport,
  MilestoneItem,
  Room,
  TaskItem,
  formatRelativeTime,
  projectAccentColor,
} from '../types';
import { getRoleAvatarUrl } from '../utils/roleAvatar';
import { VirtualOfficePane } from './VirtualOfficePane';
import { OpcInsightsDashboard } from './OpcInsightsDashboard';

type CommandSubTab = 'overview' | 'kanban' | 'collaboration' | 'office';

interface Props {
  room: Room;
  theme?: 'light' | 'dark';
  activeBranch: string | null;
  statusByAgent: Record<string, AgentRunStatus>;
  delegationByAgent: Record<string, AgentDelegationEvent>;
  /** A ticket that the board should show, set by the status line. */
  openBoardFor?: string | null;
  selectedMilestoneFilter?: string | null;
  onSelectMilestoneFilter?: (milestoneId: string | null) => void;
  renderKanban?: () => React.ReactNode;
  onOpenToolsHub?: (toolId?: string) => void;
  onCreateRefreshTicket?: (entity: string, cfi: number) => void;
  onSelectAgentConsole: (agentId: string) => void;
  onOpenBacklogForMilestone: (milestoneId: string | null) => void;
  onOpenInbox: (focus?: 'all' | 'unread' | 'reports') => void;
  onOpenQaHub: () => void;
  onChangeWorkspaceLogo: () => Promise<void>;
  onResetWorkspaceLogo: () => void;
  onAskCeoDecompose: (milestone: MilestoneItem) => void;
  onSteerDecision: (payload: {
    kind: 'milestone' | 'task' | 'report';
    id: string;
    verdict: 'approve' | 'revise' | 'block';
    note: string;
  }) => Promise<void>;
  onNotify: (msg: string) => void;
}

function computeRollup(ms: MilestoneItem, tasks: TaskItem[]) {
  const children = tasks.filter((t) => t.milestone_id === ms.id);
  const total = children.length;
  let done = 0;
  let active = 0;
  let review = 0;
  let blocked = 0;
  let needsDecision = 0;
  for (const t of children) {
    if (t.status === 'done') done += 1;
    else if (t.status === 'in-progress') active += 1;
    else if (t.status === 'review') review += 1;
    if (t.blocked_reason) blocked += 1;
    if (
      t.needs_decision ||
      (typeof t.cycle_count === 'number' &&
        typeof t.max_cycles === 'number' &&
        t.cycle_count >= t.max_cycles &&
        t.status !== 'done')
    ) {
      needsDecision += 1;
    }
  }
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  let derivedStatus = ms.status;
  if (
    derivedStatus === 'active' ||
    derivedStatus === 'needs_decision' ||
    derivedStatus === 'blocked' ||
    derivedStatus === 'ready_for_review'
  ) {
    if (needsDecision > 0) derivedStatus = 'needs_decision';
    else if (blocked > 0) derivedStatus = 'blocked';
    else if (total > 0 && done === total) derivedStatus = 'ready_for_review';
    else derivedStatus = 'active';
  }
  return { total, done, active, review, blocked, needsDecision, percent, derivedStatus };
}

export const CommandCenterPane: React.FC<Props> = ({
  room,
  theme = 'dark',
  activeBranch,
  statusByAgent,
  delegationByAgent,
  openBoardFor = null,
  selectedMilestoneFilter = null,
  onSelectMilestoneFilter,
  renderKanban,
  onOpenToolsHub,
  onCreateRefreshTicket,
  onSelectAgentConsole,
  onOpenBacklogForMilestone,
  onOpenInbox,
  onOpenQaHub,
  onChangeWorkspaceLogo,
  onResetWorkspaceLogo,
  onAskCeoDecompose,
  onSteerDecision,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<CommandSubTab>('overview');
  useEffect(() => {
    if (openBoardFor) setSubTab('kanban');
  }, [openBoardFor]);
  const [createOpen, setCreateOpen] = useState(false);
  const [msCode, setMsCode] = useState('');
  const [msTitle, setMsTitle] = useState('');
  const [msSprint, setMsSprint] = useState(`S${room.sprint_number || 1}`);
  const [msObjective, setMsObjective] = useState('');
  const [msCriteria, setMsCriteria] = useState('');
  const [steerTarget, setSteerTarget] = useState<{
    kind: 'milestone' | 'task' | 'report';
    id: string;
    label: string;
  } | null>(null);
  const [steerNote, setSteerNote] = useState('');
  const [activeReport, setActiveReport] = useState<ExecutiveReport | null>(null);
  const [integrations, setIntegrations] = useState<EnterpriseIntegrationConfig[]>(
    room.enterprise_integrations || []
  );
  const [collabGroup, setCollabGroup] = useState<string>('all');

  useEffect(() => {
    window.nateroAPI?.integrations
      ?.list?.(room.id)
      .then((res) => {
        if (res?.ok && Array.isArray(res.integrations)) setIntegrations(res.integrations);
      })
      .catch(() => {});
  }, [room.id, room.enterprise_integrations]);

  const milestones = room.milestones || [];
  const reports = useMemo(
    () => [...(room.executive_reports || [])].reverse(),
    [room.executive_reports]
  );

  // Dynamic role groups strictly from actual agents in the workspace (replaces fake static Wings)
  const dynamicGroups = useMemo(() => {
    const map = new Map<string, Agent[]>();
    for (const ag of room.agents) {
      const grp = (ag.scope?.wing || (ag.coordinator ? 'executive' : 'development')).toLowerCase();
      const arr = map.get(grp) || [];
      arr.push(ag);
      map.set(grp, arr);
    }
    return Array.from(map.entries());
  }, [room.agents]);

  const visibleCollabAgents = useMemo(() => {
    if (collabGroup === 'all') return room.agents;
    return room.agents.filter(
      (ag) => (ag.scope?.wing || (ag.coordinator ? 'executive' : 'development')).toLowerCase() === collabGroup
    );
  }, [room.agents, collabGroup]);

  // Central Decision Input Queue rolled up from Macro Milestones + Micro Tasks + Major CEO Reports
  const decisionQueue = useMemo(() => {
    const list: Array<{
      id: string;
      kind: 'milestone' | 'task' | 'report';
      targetId: string;
      level: 'MACRO' | 'MICRO';
      badge: string;
      title: string;
      detail: string;
      milestone?: MilestoneItem;
    }> = [];

    for (const ms of milestones) {
      const r = computeRollup(ms, room.tasks);
      if (ms.status === 'proposed') {
        list.push({
          id: `ms-prop-${ms.id}`,
          kind: 'milestone',
          targetId: ms.id,
          level: 'MACRO',
          badge: 'Approve Breakdown',
          title: `${ms.code}: ${ms.title} (${ms.proposed_tasks?.length || 0} proposed tasks)`,
          detail: ms.objective || 'Review proposed atomic tasks before seeding Backlog.',
          milestone: ms,
        });
      } else if (r.derivedStatus === 'ready_for_review') {
        list.push({
          id: `ms-done-${ms.id}`,
          kind: 'milestone',
          targetId: ms.id,
          level: 'MACRO',
          badge: 'Milestone Sign-Off',
          title: `${ms.code}: All ${r.total}/${r.total} tasks completed`,
          detail: 'Review final CEO report & approve Milestone completion into SHA-256 Ledger.',
          milestone: ms,
        });
      }
    }

    for (const t of room.tasks) {
      if (t.status === 'done') continue;
      const hitMax =
        typeof t.cycle_count === 'number' &&
        typeof t.max_cycles === 'number' &&
        t.cycle_count >= t.max_cycles;
      if (t.needs_decision || t.blocked_reason || hitMax) {
        list.push({
          id: `tk-${t.id}`,
          kind: 'task',
          targetId: t.id,
          level: 'MICRO',
          badge: hitMax ? `Max Cycles ${t.cycle_count}/${t.max_cycles}` : t.needs_decision ? 'Needs Boss Decision' : 'Blocked',
          title: `${t.ticket_id || t.id.slice(0, 8)}: ${t.title}`,
          detail: t.decision_prompt || t.blocked_reason || 'Escalated from Backlog Kanban for human directive.',
        });
      }
    }

    for (const rep of reports) {
      if (rep.status === 'pending') {
        list.push({
          id: `rep-${rep.id}`,
          kind: 'report',
          targetId: rep.id,
          level: 'MACRO',
          badge: `CEO Report · ${rep.trigger}`,
          title: rep.title,
          detail: rep.executive_summary,
        });
      }
    }
    return list;
  }, [milestones, room.tasks, reports]);

  const handleCreateMilestone = async () => {
    if (!msTitle.trim()) return;
    const criteria = msCriteria
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await window.nateroAPI?.milestones?.create?.({
      roomId: room.id,
      code: msCode.trim() || undefined,
      title: msTitle.trim(),
      sprint: msSprint.trim() || `S${room.sprint_number || 1}`,
      objective: msObjective.trim(),
      success_criteria: criteria,
    });
    if (!res?.ok) {
      onNotify(res?.error || 'Failed to create Milestone');
      return;
    }
    setMsCode('');
    setMsTitle('');
    setMsObjective('');
    setMsCriteria('');
    setCreateOpen(false);
    onNotify(`Created Milestone ${res.milestone?.code}: ${res.milestone?.title}`);
  };

  const handleApproveProposed = async (ms: MilestoneItem) => {
    const res = await window.nateroAPI?.milestones?.approve?.({
      roomId: room.id,
      milestoneId: ms.id,
      humanApproved: true,
    });
    if (!res?.ok) {
      onNotify(res?.error || 'Could not seed Backlog tasks');
      return;
    }
    onNotify(`Approved ${ms.code} — seeded ${res.createdTasks?.length || 0} specific tasks into Backlog`);
  };

  const handleCompleteMilestone = async (ms: MilestoneItem) => {
    const res = await window.nateroAPI?.milestones?.transition?.({
      roomId: room.id,
      milestoneId: ms.id,
      targetStatus: 'completed',
      humanApproved: true,
    });
    if (!res?.ok) {
      onNotify(res?.error || 'Milestone cannot be completed yet');
      return;
    }
    onNotify(`Milestone ${ms.code} signed off & marked completed`);
  };

  const accent = projectAccentColor(room.id + room.name);
  const liveCount = room.agents.filter((a) => statusByAgent[a.id] === 'running').length;

  return (
    <div className="cmd-center-shell">
      {/* Header with Workspace Logo Picker + 3 Sub-Tabs */}
      <header className="cmd-center-head">
        <div className="cmd-center-brand">
          <div className="ws-logo-wrap">
            <button
              type="button"
              className="ws-logo-btn"
              style={{ background: room.logo_data_url ? 'transparent' : accent }}
              onClick={onChangeWorkspaceLogo}
              data-tip="Change Workspace Logo|Upload PNG, JPG, or WebP (auto-sanitized 128x128 PNG)"
            >
              {room.logo_data_url ? (
                <img src={room.logo_data_url} alt={`${room.name} logo`} className="ws-logo-img" />
              ) : (
                <span>{room.name.slice(0, 2).toUpperCase()}</span>
              )}
              <span className="ws-logo-cam" aria-hidden="true">
                <Camera size={11} />
              </span>
            </button>
            {room.logo_data_url && (
              <button
                type="button"
                className="icon-btn ws-logo-reset"
                onClick={onResetWorkspaceLogo}
                data-tip="Reset Workspace Logo|Restore default 2-letter monogram"
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 className="cmd-center-title">{room.name} Command Center</h2>
              {activeBranch && (
                <span className="mini-chip">
                  <GitBranch size={10} /> {activeBranch}
                </span>
              )}
              <span className="mini-chip live tabular">● {liveCount}/{room.agents.length} live</span>
              {decisionQueue.length > 0 && (
                <span className="mini-chip warn tabular">
                  <AlertTriangle size={10} /> {decisionQueue.length} decision{decisionQueue.length > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="cmd-center-sub">
              Progress, plans and business numbers of this project
            </div>
          </div>
        </div>

        <div className="cmd-subtabs" role="tablist" aria-label="Cockpit Views">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'overview'}
            className={`cmd-subtab ${subTab === 'overview' ? 'active' : ''}`}
            onClick={() => setSubTab('overview')}
            data-tip="Overview & Insights|OPC KPI charts, Meta/Google Ads & Stripe MCP telemetry, Decision Queue & CEO Reports"
          >
            <Compass size={13} /> Overview &amp; Insights
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'kanban'}
            className={`cmd-subtab ${subTab === 'kanban' ? 'active' : ''}`}
            onClick={() => setSubTab('kanban')}
            data-tip="Milestones & Kanban|Unified Macro Milestones linked directly to the 4-column drag-and-drop Kanban board"
          >
            <Kanban size={13} /> Milestones &amp; Kanban
            <span className="tab-count tabular">{room.tasks.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'collaboration'}
            className={`cmd-subtab ${subTab === 'collaboration' ? 'active' : ''}`}
            onClick={() => setSubTab('collaboration')}
            data-tip="Live Collaboration|See every real agent, active ticket, worktree branch, and delegation flow"
          >
            <Network size={13} /> Fleet ({room.agents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'office'}
            className={`cmd-subtab ${subTab === 'office' ? 'active' : ''}`}
            onClick={() => setSubTab('office')}
            data-tip="3D Virtual Office|Interactive 2-floor virtual office synced to live workspace agents"
          >
            <Box size={13} /> 3D Office
          </button>
        </div>
      </header>

      {/* SUB-TAB 1: OVERVIEW & OPC INSIGHTS */}
      {subTab === 'overview' && (
        <div className="cmd-center-body">
          <OpcInsightsDashboard
            room={room}
            onOpenToolsHub={(toolId) => onOpenToolsHub?.(toolId)}
            onCreateRefreshTicket={onCreateRefreshTicket}
            onNotify={onNotify}
          />
          {/* Central Decision Input Queue */}
          {decisionQueue.length > 0 && (
            <section className="decision-queue-box" aria-label="Central Decision Input Queue">
              <div className="decision-queue-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13 }}>
                  <ShieldAlert size={15} color="var(--signal-coral)" />
                  <span>Decision Input Required ({decisionQueue.length})</span>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  Macro &amp; Micro escalations rolled up here — every verdict is logged to the SHA-256 Ledger.
                </span>
              </div>
              <div className="decision-queue-list">
                {decisionQueue.map((item) => (
                  <div key={item.id} className="decision-card">
                    <div className="decision-card-meta">
                      <span className={`mini-chip ${item.level === 'MACRO' ? 'live' : 'warn'}`}>
                        {item.level} · {item.badge}
                      </span>
                      <strong>{item.title}</strong>
                      <p>{item.detail}</p>
                    </div>
                    <div className="decision-card-actions">
                      {item.milestone && item.milestone.status === 'proposed' ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleApproveProposed(item.milestone!)}
                          data-tip="Approve & Seed Backlog|Create all proposed specific tasks in Backlog and start Milestone"
                        >
                          <CheckCircle2 size={12} /> Approve &amp; Seed
                        </button>
                      ) : item.milestone ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleCompleteMilestone(item.milestone!)}
                          data-tip="Sign Off Milestone|Lock completed milestone into Decision Ledger"
                        >
                          <CheckCircle2 size={12} /> Approve Sign-Off
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            onSteerDecision({
                              kind: item.kind,
                              id: item.targetId,
                              verdict: 'approve',
                              note: 'Approved from Command Center Decision Queue',
                            })
                          }
                          data-tip="Approve Decision|Approve item and unblock downstream workflow"
                        >
                          <CheckCircle2 size={12} /> Approve
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          setSteerTarget({ kind: item.kind, id: item.targetId, label: item.title })
                        }
                        data-tip="Direct / Request Revision|Send a 1-line steering directive to the responsible agent"
                      >
                        <Send size={12} /> Direct / Revise
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Inline 1-line Steering Directive Bar */}
          {steerTarget && (
            <div className="panel-card" style={{ borderColor: 'var(--accent)', gap: 10 }}>
              <div className="panel-title-row">
                <strong style={{ fontSize: 12.5 }}>Decision Directive for: {steerTarget.label}</strong>
                <button type="button" className="icon-btn" onClick={() => setSteerTarget(null)}>
                  <X size={13} />
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="Write 1-line steering decision or constraint (e.g. 'Use IPv4 session pooler fallback & re-run QA')..."
                  value={steerNote}
                  onChange={(e) => setSteerNote(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={!steerNote.trim()}
                  onClick={async () => {
                    await onSteerDecision({
                      kind: steerTarget.kind,
                      id: steerTarget.id,
                      verdict: 'revise',
                      note: steerNote.trim(),
                    });
                    setSteerNote('');
                    setSteerTarget(null);
                  }}
                >
                  <Send size={12} /> Send Directive
                </button>
              </div>
            </div>
          )}

          {/* Milestones & Sprints Section */}
          <section className="panel-card">
            <div className="panel-title-row">
              <div className="panel-title">
                <Compass size={15} color="var(--accent)" />
                <span>Milestones &amp; Sprints (Macro → Backlog Breakdown)</span>
                <span className="count-badge tabular">{milestones.length}</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onOpenBacklogForMilestone(null)}
                  data-tip="Open Tactical Backlog|Jump to atomic Kanban tasks"
                >
                  <Kanban size={12} /> All Backlog ({room.tasks.length})
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setCreateOpen((v) => !v)}
                  data-tip="New Milestone|Define a high-level milestone or sprint to decompose into Backlog tasks"
                >
                  <Plus size={12} /> New Milestone
                </button>
              </div>
            </div>

            {createOpen && (
              <div className="cmd-create-box">
                <div className="form-grid">
                  <div className="field">
                    <label>Code</label>
                    <input
                      className="input"
                      placeholder={`M${milestones.length + 1}`}
                      value={msCode}
                      onChange={(e) => setMsCode(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Sprint</label>
                    <input
                      className="input"
                      placeholder={`S${room.sprint_number || 1}`}
                      value={msSprint}
                      onChange={(e) => setMsSprint(e.target.value)}
                    />
                  </div>
                  <div className="field full">
                    <label>Milestone Title</label>
                    <input
                      className="input"
                      placeholder="e.g. Auth & Payment Failover Hardening"
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                    />
                  </div>
                  <div className="field full">
                    <label>Objective (1-2 sentences)</label>
                    <input
                      className="input"
                      placeholder="What business & technical outcome defines success?"
                      value={msObjective}
                      onChange={(e) => setMsObjective(e.target.value)}
                    />
                  </div>
                  <div className="field full">
                    <label>Success Criteria (1 per line)</label>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 68 }}
                      placeholder={"All negative tests pass\nZero high/critical security findings\nCanary verified on staging"}
                      value={msCriteria}
                      onChange={(e) => setMsCriteria(e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
                  <button type="button" className="btn btn-sm" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={!msTitle.trim()}
                    onClick={handleCreateMilestone}
                  >
                    Create Milestone
                  </button>
                </div>
              </div>
            )}

            {milestones.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 12px' }}>
                <div>No Macro Milestones yet. Create a Milestone and let CEO Lead decompose it into specific Backlog tasks.</div>
              </div>
            ) : (
              <div className="cmd-ms-grid">
                {milestones.map((ms) => {
                  const r = computeRollup(ms, room.tasks);
                  return (
                    <div key={ms.id} className="cmd-ms-card">
                      <div className="cmd-ms-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="mini-chip">{ms.code}</span>
                          <span className="mini-chip">{ms.sprint}</span>
                          <span
                            className={`mini-chip ${
                              r.derivedStatus === 'completed' || r.derivedStatus === 'ready_for_review'
                                ? 'live'
                                : r.derivedStatus === 'needs_decision' || r.derivedStatus === 'blocked'
                                ? 'warn'
                                : ''
                            }`}
                          >
                            {r.derivedStatus.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <span className="tabular" style={{ fontSize: 12, fontWeight: 700 }}>
                          {r.done}/{r.total} ({r.percent}%)
                        </span>
                      </div>

                      <strong className="cmd-ms-title">{ms.title}</strong>
                      {ms.objective && <p className="cmd-ms-obj">{ms.objective}</p>}

                      <div className="cmd-progress-track" aria-label={`Progress ${r.percent}%`}>
                        <div className="cmd-progress-fill" style={{ width: `${r.percent}%` }} />
                      </div>

                      <div className="cmd-ms-stats tabular">
                        <span>Active: {r.active}</span>
                        <span>Review: {r.review}</span>
                        {r.blocked > 0 && <span style={{ color: 'var(--signal-coral)' }}>Blocked: {r.blocked}</span>}
                        {r.needsDecision > 0 && (
                          <span style={{ color: 'var(--warning)' }}>Decisions: {r.needsDecision}</span>
                        )}
                      </div>

                      {ms.status === 'proposed' && (ms.proposed_tasks || []).length > 0 && (
                        <div className="cmd-proposed-preview">
                          <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
                            Proposed Atomic Breakdown ({ms.proposed_tasks!.length} tasks):
                          </div>
                          {ms.proposed_tasks!.slice(0, 4).map((pt) => (
                            <div key={pt.key} className="cmd-proposed-row">
                              <span className="mono">{pt.key}</span> {pt.title}
                              {pt.owner_role && <span className="mini-chip">{pt.owner_role}</span>}
                            </div>
                          ))}
                          {ms.proposed_tasks!.length > 4 && (
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              +{ms.proposed_tasks!.length - 4} more tasks
                            </div>
                          )}
                        </div>
                      )}

                      <div className="cmd-ms-actions">
                        {(ms.status === 'draft' || ms.status === 'proposed') && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onAskCeoDecompose(ms)}
                            data-tip="Ask CEO Lead to Decompose|Have CEO Lead propose specific atomic tasks via MCP milestone_decompose"
                          >
                            <Sparkles size={11} /> Decompose
                          </button>
                        )}
                        {ms.status === 'proposed' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleApproveProposed(ms)}
                          >
                            <CheckCircle2 size={11} /> Approve &amp; Seed
                          </button>
                        )}
                        {r.derivedStatus === 'ready_for_review' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleCompleteMilestone(ms)}
                          >
                            <CheckCircle2 size={11} /> Sign Off
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            setSteerTarget({ kind: 'milestone', id: ms.id, label: `${ms.code}: ${ms.title}` })
                          }
                          data-tip="Steer Milestone|Inject a Boss directive or constraint into this milestone"
                        >
                          <Send size={11} /> Steer
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onOpenBacklogForMilestone(ms.id)}
                          data-tip="Zoom into Backlog|Filter Backlog Kanban to only this milestone's specific tasks"
                        >
                          Backlog ({r.total}) <ArrowRight size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Bottom 2-Column Strip: Major CEO Reports + Enterprise Integrations Health */}
          <div className="cmd-bottom-grid">
            <section className="panel-card">
              <div className="panel-title-row">
                <div className="panel-title">
                  <FileText size={15} color="var(--accent)" />
                  <span>Major CEO Reports</span>
                  <span className="count-badge tabular">{reports.length}</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => onOpenInbox('reports')}>
                  Open Inbox <ArrowRight size={11} />
                </button>
              </div>
              {reports.length === 0 ? (
                <div className="empty-state" style={{ padding: '18px 8px' }}>
                  No major executive reports yet. CEO Lead publishes concise reports only on milestone completions, sprint reviews, or critical escalations.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {reports.slice(0, 4).map((rep) => (
                    <div key={rep.id} className="cmd-report-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="mini-chip">{rep.trigger.replace(/_/g, ' ')}</span>
                          <span className={`mini-chip ${rep.verdict === 'approve' ? 'live' : 'warn'}`}>
                            {rep.verdict}
                          </span>
                          <span className="tabular" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {formatRelativeTime(rep.created_at)}
                          </span>
                        </div>
                        <strong style={{ fontSize: 12.5, display: 'block', marginTop: 4 }}>{rep.title}</strong>
                        <p className="cmd-report-summary">{rep.executive_summary}</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setActiveReport(rep)}
                        data-tip="Read Full CEO Report|Inspect structured findings, decisions needed, and evidence refs"
                      >
                        Read
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel-card">
              <div className="panel-title-row">
                <div className="panel-title">
                  <Activity size={15} color="var(--brand-cyan)" />
                  <span>Enterprise Integrations Health</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={onOpenQaHub}>
                  Configure <ArrowRight size={11} />
                </button>
              </div>
              <div className="ent-health-strip">
                {integrations.map((intg) => (
                  <button
                    key={intg.id}
                    type="button"
                    className="ent-health-pill"
                    onClick={onOpenQaHub}
                    data-tip={`${intg.name}|State: ${intg.state} — ${intg.lastMessage || 'Click to configure or probe'}`}
                  >
                    <span className={`ent-dot st-${intg.state}`} />
                    <span className="ent-name">{intg.name}</span>
                    <span className="ent-state mono">{intg.state}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SUB-TAB 1B: UNIFIED MILESTONES <-> KANBAN */}
      {subTab === 'kanban' && (
        <div className="cmd-center-body">
          <div className="natero-orient-strip">
            <div className="natero-orient-left">
              <Kanban size={14} />
              <span>
                Choose a milestone to see only its tickets. Its progress follows the tickets that are done.
              </span>
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={12} /> New Milestone
            </button>
          </div>

          {milestones.length > 0 && (
          <div className="milestone-ribbon" role="list" aria-label="Milestones">
            <button
              type="button"
              className={`ms-ribbon-card ${!selectedMilestoneFilter ? 'active' : ''}`}
              onClick={() => onSelectMilestoneFilter?.(null)}
            >
              <span className="mono" style={{ fontSize: 11, fontWeight: 700 }}>ALL</span>
              <strong>All Milestones</strong>
              <span className="opc-chart-sub">{room.tasks.length} tickets</span>
            </button>
            {milestones.map((ms) => {
              const r = computeRollup(ms, room.tasks);
              const isSelected = selectedMilestoneFilter === ms.id;
              return (
                <button
                  key={ms.id}
                  type="button"
                  className={`ms-ribbon-card ${isSelected ? 'active' : ''}`}
                  onClick={() => onSelectMilestoneFilter?.(isSelected ? null : ms.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                    <span className="mono" style={{ fontSize: 11, fontWeight: 700 }}>{ms.code}</span>
                    <span className="mini-chip tabular">{r.percent}%</span>
                  </div>
                  <strong>{ms.title}</strong>
                  <div className="cmd-progress-track" style={{ height: 4, width: '100%' }}>
                    <div className="cmd-progress-fill" style={{ width: `${r.percent}%` }} />
                  </div>
                  <span className="opc-chart-sub">{r.done}/{r.total} done · {r.derivedStatus}</span>
                </button>
              );
            })}
          </div>
          )}

          {selectedMilestoneFilter && (() => {
            const activeMs = milestones.find((m) => m.id === selectedMilestoneFilter);
            if (!activeMs) return null;
            const r = computeRollup(activeMs, room.tasks);
            return (
              <div className="lineage-link-bar">
                <span>
                  <strong>{activeMs.code}: {activeMs.title}</strong> ──► {r.total} linked Kanban ticket(s) ({r.done} Done · {r.active} Active · {r.review} Review) ──► Auto Roll-up to Executive Report
                </span>
                <button type="button" className="btn btn-sm" onClick={() => onSelectMilestoneFilter?.(null)}>
                  Clear Filter
                </button>
              </div>
            );
          })()}

          {renderKanban ? (
            renderKanban()
          ) : (
            <div className="empty-state">Kanban board slot unavailable.</div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: LIVE COLLABORATION (Dynamic Real-Agent Grouping) */}
      {subTab === 'collaboration' && (
        <div className="cmd-center-body">
          <div className="filter-pills" style={{ marginBottom: 4 }}>
            <button
              type="button"
              className={`filter-pill ${collabGroup === 'all' ? 'active' : ''}`}
              onClick={() => setCollabGroup('all')}
            >
              All Crew ({room.agents.length})
            </button>
            {dynamicGroups.map(([grp, list]) => (
              <button
                key={grp}
                type="button"
                className={`filter-pill ${collabGroup === grp ? 'active' : ''}`}
                onClick={() => setCollabGroup(grp)}
              >
                {grp} ({list.length})
              </button>
            ))}
          </div>

          <div className="cmd-collab-grid">
            {visibleCollabAgents.map((ag) => {
              const st = statusByAgent[ag.id] || 'idle';
              const del = delegationByAgent[ag.id];
              const ownedTasks = room.tasks.filter(
                (t) => t.assigned_agent_id === ag.id && t.status !== 'done'
              );
              const activeWorktreeTask = ownedTasks.find((t) => t.branch_name);
              return (
                <div key={ag.id} className="cmd-collab-card">
                  <div className="cmd-collab-top">
                    <img src={getRoleAvatarUrl(ag)} alt={ag.name} className="office-roster-avatar" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <strong style={{ fontSize: 13 }}>{ag.name}</strong>
                        {ag.coordinator && <Crown size={11} color="var(--accent)" />}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {ag.role} · <span className="mono">{ag.provider}</span> ·{' '}
                        <span>{ag.scope?.wing || (ag.coordinator ? 'executive' : 'development')}</span>
                      </div>
                    </div>
                    <span className={`mini-chip ${st === 'running' ? 'live' : st === 'failed' ? 'warn' : ''}`}>
                      {st}
                    </span>
                  </div>

                  {del && (
                    <div className="cmd-collab-del">
                      <RefreshCw size={11} /> Delegated by <strong>{del.fromAgentName}</strong>:{' '}
                      {del.summary || del.prompt.slice(0, 80)}
                    </div>
                  )}

                  <div className="cmd-collab-tasks">
                    {ownedTasks.length === 0 ? (
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        No open tickets assigned
                      </span>
                    ) : (
                      ownedTasks.slice(0, 3).map((t) => (
                        <div key={t.id} className="cmd-collab-task-row">
                          <span className="mono">{t.ticket_id || t.id.slice(0, 6)}</span>
                          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {t.title}
                          </span>
                          <span className="mini-chip">{t.status}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="cmd-collab-foot">
                    {activeWorktreeTask?.branch_name ? (
                      <span className="mini-chip mono">
                        <GitBranch size={10} /> {activeWorktreeTask.branch_name}
                      </span>
                    ) : (
                      <span className="mini-chip">{ag.scope?.access || 'read-write'}</span>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => onSelectAgentConsole(ag.id)}
                    >
                      <Terminal size={11} /> Console
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: EMBEDDED 3D VIRTUAL OFFICE */}
      {subTab === 'office' && (
        <div className="cmd-office-host">
          <VirtualOfficePane
            open={true}
            embedded={true}
            roomName={room.name}
            workspacePath={room.workspace_path}
            theme={theme}
            agents={room.agents}
            statusByAgent={statusByAgent}
            milestonesCount={(room.milestones || []).length}
            backlogCount={(room.tasks || []).length}
            connectedToolsCount={
              Array.isArray(room.tools)
                ? (room.tools as Array<{ state?: string }>).filter((t) => t.state === 'connected_healthy').length
                : 0
            }
            onSelectAgent={onSelectAgentConsole}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* Executive Report Reader Modal */}
      {activeReport && (
        <div className="m3-backdrop" role="dialog" aria-modal="true" onClick={() => setActiveReport(null)}>
          <div className="m5-modal-card" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="m5-modal-header">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="mini-chip">{activeReport.trigger.replace(/_/g, ' ')}</span>
                  <span className={`mini-chip ${activeReport.verdict === 'approve' ? 'live' : 'warn'}`}>
                    {activeReport.verdict}
                  </span>
                </div>
                <h2 style={{ margin: '6px 0 0', fontSize: 16 }}>{activeReport.title}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setActiveReport(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="ceo-report-body">
              <p className="ceo-report-lead">{activeReport.executive_summary}</p>
              {activeReport.findings.length > 0 && (
                <div>
                  <h4>Key Findings</h4>
                  <ul>
                    {activeReport.findings.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}
              {activeReport.decisions_needed.length > 0 && (
                <div>
                  <h4>Decisions Needed</h4>
                  <ul>
                    {activeReport.decisions_needed.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {activeReport.evidence_refs.length > 0 && (
                <div className="chip-wrap">
                  {activeReport.evidence_refs.map((e, i) => (
                    <span key={i} className="mini-chip mono">
                      {e}
                    </span>
                  ))}
                </div>
              )}
              {activeReport.disk_path && (
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Mirrored to: {activeReport.disk_path}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
