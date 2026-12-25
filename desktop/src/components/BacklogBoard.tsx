import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Copy,
  Edit3,
  GitBranch,
  GitPullRequest,
  Play,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { Agent, Room, StructuredHandoffPayload, TaskItem, TaskStatus } from '../types';
import { WorktreePanel } from './WorktreePanel';

interface Props {
  room: Room;
  milestoneFilterId?: string | null;
  onSelectMilestoneFilter?: (milestoneId: string | null) => void;
  onJumpToCommandCenter?: () => void;
  onUpdateRoomSettings?: (patch: { ticket_prefix?: string; sprint_number?: number; worktree_mode?: 'internal' | 'external' }) => void;
  onAddTask: (
    title: string,
    description: string,
    assignedAgentId: string | null,
    maxCycles?: number,
    milestoneId?: string | null
  ) => void;
  onUpdateTask: (
    taskId: string,
    title: string,
    description: string,
    assignedAgentId: string | null
  ) => void;
  onMoveTask: (taskId: string, status: TaskStatus) => void;
  onEscalateTaskDecision?: (taskId: string, prompt: string) => void;
  onDeleteTask: (taskId: string) => void;
  onDispatchTask: (task: TaskItem, agent: Agent, useWorktree: boolean) => void;
  onNotify?: (msg: string) => void;
}

const COLUMNS: { status: TaskStatus; label: string; dot: string }[] = [
  { status: 'todo', label: 'Todo', dot: '#8d8574' },
  { status: 'in-progress', label: 'In Progress', dot: '#fb923c' },
  { status: 'review', label: 'Review', dot: '#a78bfa' },
  { status: 'done', label: 'Done', dot: '#5bb797' },
];

const PREV_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  'in-progress': 'todo',
  review: 'in-progress',
  done: 'review',
};

const NEXT_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  todo: 'in-progress',
  'in-progress': 'review',
  review: 'done',
};

function formatTtlShort(iso?: string | null): string {
  if (!iso) return '';
  const diff = Date.parse(iso) - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return 'TTL >24h';
  const hrs = Math.ceil(diff / 3600_000);
  return `${hrs}h left`;
}

export const BacklogBoard: React.FC<Props> = ({
  room,
  milestoneFilterId = null,
  onSelectMilestoneFilter,
  onJumpToCommandCenter,
  onUpdateRoomSettings,
  onAddTask,
  onUpdateTask,
  onMoveTask,
  onEscalateTaskDecision,
  onDeleteTask,
  onDispatchTask,
  onNotify,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedId, setAssignedId] = useState('');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState(milestoneFilterId || '');
  const [maxCycles, setMaxCycles] = useState(3);
  const [filterAgentId, setFilterAgentId] = useState('all');
  const [onlyNeedsDecision, setOnlyNeedsDecision] = useState(false);
  const [worktreePanelOpen, setWorktreePanelOpen] = useState(false);
  const [boardSettingsOpen, setBoardSettingsOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [inspectTaskId, setInspectTaskId] = useState<string | null>(null);

  // Manual Handoff composer inside slide-over
  const [hoToAgent, setHoToAgent] = useState('');
  const [hoSummary, setHoSummary] = useState('');
  const [hoRisks, setHoRisks] = useState('');
  const [hoTests, setHoTests] = useState('');
  const [hoSubmitting, setHoSubmitting] = useState(false);
  const [hoError, setHoError] = useState<string | null>(null);

  const [editingTask, setEditingTask] = useState<{
    id: string;
    title: string;
    description: string;
    assignedAgentId: string;
  } | null>(null);

  const activeWorktreesCount = useMemo(
    () => room.tasks.filter((t) => t.worktree_path && t.worktree_status !== 'removed').length,
    [room.tasks]
  );

  const milestones = room.milestones || [];

  const visibleTasks = useMemo(() => {
    return room.tasks.filter((t) => {
      if (milestoneFilterId && t.milestone_id !== milestoneFilterId) return false;
      if (onlyNeedsDecision && !t.needs_decision && !t.blocked_reason) return false;
      if (filterAgentId === 'all') return true;
      if (filterAgentId === 'unassigned') return !t.assigned_agent_id;
      return t.assigned_agent_id === filterAgentId;
    });
  }, [room.tasks, filterAgentId, milestoneFilterId, onlyNeedsDecision]);

  const openDependencies = (t: TaskItem) =>
    (t.depends_on || []).map((id) => room.tasks.find((x) => x.id === id)).filter((x): x is TaskItem => Boolean(x && x.status !== 'done'));
  const labelOf = (t: TaskItem) => t.ticket_id || t.id.slice(0, 8);

  const [noteText, setNoteText] = useState('');
  const updateTicket = async (taskId: string, patch: { note?: string; dependsOn?: string[] }) => {
    const res = await window.nateroAPI.tasks.update({ roomId: room.id, taskId, ...patch });
    if (!res.ok) onNotify?.(res.error || 'The ticket could not be updated');
    return res.ok;
  };

  const inspectedTask = useMemo(
    () => room.tasks.find((t) => t.id === inspectTaskId) || null,
    [room.tasks, inspectTaskId]
  );

  const handleCreate = () => {
    if (!title.trim()) return;
    onAddTask(
      title.trim(),
      description.trim(),
      assignedId || null,
      maxCycles,
      selectedMilestoneId || milestoneFilterId || null
    );
    setTitle('');
    setDescription('');
  };

  const commitEdit = () => {
    if (!editingTask || !editingTask.title.trim()) return;
    onUpdateTask(
      editingTask.id,
      editingTask.title.trim(),
      editingTask.description.trim(),
      editingTask.assignedAgentId || null
    );
    setEditingTask(null);
  };

  const handleSubmitHandoff = async (humanOverride = false) => {
    if (!inspectedTask || !window.nateroAPI.orchestration?.handoff) return;
    const fromAg = room.agents.find((a) => a.id === inspectedTask.assigned_agent_id)?.name || 'Lead';
    if (!hoToAgent || !hoSummary.trim() || !hoTests.trim()) {
      setHoError('Recipient agent, Feature Summary, and at least one Test Instruction are required.');
      return;
    }
    setHoSubmitting(true);
    setHoError(null);
    try {
      const res = await window.nateroAPI.orchestration.handoff({
        roomId: room.id,
        taskId: inspectedTask.id,
        fromAgent: fromAg,
        toAgent: hoToAgent,
        featureSummary: hoSummary.trim(),
        residualRisks: hoRisks.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        testInstructions: hoTests.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        humanOverride,
      });
      if (!res.ok) {
        setHoError(res.error || 'Handoff rejected.');
      } else {
        setHoSummary('');
        setHoRisks('');
        setHoTests('');
        onNotify?.(
          res.quarantined
            ? `Handoff quarantined (prompt-injection risk) — auto-dispatch blocked.`
            : `Recorded structured handoff ${res.entry?.ticketId} (Cycle ${res.entry?.cycle}/${res.entry?.maxCycles})`
        );
      }
    } finally {
      setHoSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Clean Linear-style Kanban Toolbar (Settings & Composer tucked neatly so board stays scannable!) */}
      <div className="panel-card kanban-clean-bar">
        <div className="kanban-clean-left">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setComposerOpen((v) => !v)}
          >
            <Plus size={13} /> {composerOpen ? 'Close Composer' : 'New Ticket'}
          </button>
          {milestones.length > 0 && (
            <select
              className="select"
              style={{ width: 190, padding: '5px 8px', fontSize: 12 }}
              value={milestoneFilterId || ''}
              onChange={(e) => onSelectMilestoneFilter?.(e.target.value || null)}
              aria-label="Filter by Milestone"
            >
              <option value="">All Milestones ({room.tasks.length})</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} · {m.title}
                </option>
              ))}
            </select>
          )}
          <select
            className="select"
            style={{ width: 155, padding: '5px 8px', fontSize: 12 }}
            value={filterAgentId}
            onChange={(e) => setFilterAgentId(e.target.value)}
            aria-label="Filter by Assignee"
          >
            <option value="all">All Roles ({room.tasks.length})</option>
            <option value="unassigned">Unassigned</option>
            {room.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.role})
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`btn btn-sm ${onlyNeedsDecision ? 'btn-primary' : ''}`}
            onClick={() => setOnlyNeedsDecision((v) => !v)}
          >
            <AlertTriangle size={11} /> Decisions
          </button>
        </div>

        <div className="kanban-clean-right">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setWorktreePanelOpen(true)}
          >
            <GitBranch size={12} color="var(--accent)" />
            Worktrees ({activeWorktreesCount})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${boardSettingsOpen ? 'btn-primary' : ''}`}
            onClick={() => setBoardSettingsOpen((v) => !v)}
          >
            ⚙ Board Settings
          </button>
        </div>
      </div>

      {boardSettingsOpen && (
        <div className="panel-card backlog-meta-strip">
          <div className="backlog-meta-left">
            <label className="backlog-inline-field">
              <span>Ticket Prefix</span>
              <input
                className="input mono"
                style={{ width: 74, padding: '4px 7px', fontSize: 11.5 }}
                value={room.ticket_prefix || ''}
                placeholder="AUTO"
                maxLength={8}
                onChange={(e) =>
                  onUpdateRoomSettings?.({
                    ticket_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                  })
                }
              />
            </label>
            <label className="backlog-inline-field">
              <span>Sprint #</span>
              <input
                type="number"
                min={1}
                max={999}
                className="input mono"
                style={{ width: 58, padding: '4px 7px', fontSize: 11.5 }}
                value={room.sprint_number || 1}
                onChange={(e) =>
                  onUpdateRoomSettings?.({ sprint_number: Math.max(1, Number(e.target.value) || 1) })
                }
              />
            </label>
            <label className="backlog-inline-field">
              <span>Max Handoff Cycles</span>
              <select
                className="select"
                style={{ width: 64, padding: '4px 6px', fontSize: 11.5 }}
                value={maxCycles}
                onChange={(e) => setMaxCycles(Number(e.target.value) || 3)}
              >
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={5}>5</option>
              </select>
            </label>
            <label className="backlog-inline-field">
              <span>Worktree Path</span>
              <select
                className="select"
                style={{ width: 148, padding: '4px 6px', fontSize: 11.5 }}
                value={room.worktree_mode || 'internal'}
                onChange={(e) =>
                  onUpdateRoomSettings?.({ worktree_mode: e.target.value === 'external' ? 'external' : 'internal' })
                }
              >
                <option value="internal">.worktrees/&lt;id&gt;</option>
                <option value="external">../wt-&lt;agent&gt;-&lt;id&gt;</option>
              </select>
            </label>
          </div>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Drag any card across columns to transition status cleanly.</span>
        </div>
      )}

      {composerOpen && (
        <div className="panel-card" style={{ padding: '13px 16px' }}>
          <div className="backlog-composer-grid">
            <div className="field">
              <label>Ticket Title</label>
              <input
                className="input"
                placeholder="e.g. Implement OmniRoute failover retry"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              />
            </div>
            <div className="field">
              <label>Acceptance Criteria / Instructions</label>
              <input
                className="input"
                placeholder="Dispatched directly to agent CLI..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              />
            </div>
            <div className="field">
              <label>Assign Role</label>
              <select className="select" value={assignedId} onChange={(e) => setAssignedId(e.target.value)}>
                <option value="">Unassigned</option>
                {room.agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
            </div>
            {milestones.length > 0 && (
              <div className="field">
                <label>Linked Milestone</label>
                <select
                  className="select"
                  value={selectedMilestoneId}
                  onChange={(e) => setSelectedMilestoneId(e.target.value)}
                >
                  <option value="">No milestone link</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={handleCreate} disabled={!title.trim()}>
                <Plus size={14} /> Create Ticket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Classic 4-Column Drag-and-Drop Kanban Grid */}
      <div className="kanban-grid">
        {COLUMNS.map((col) => {
          const items = visibleTasks.filter((t) => t.status === col.status);
          return (
            <div
              key={col.status}
              className={`kanban-col ${dragOverCol === col.status ? 'kanban-col-drop' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== col.status) setDragOverCol(col.status);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.status) setDragOverCol(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = e.dataTransfer.getData('text/plain') || draggedTaskId;
                setDragOverCol(null);
                setDraggedTaskId(null);
                if (droppedId) {
                  const found = room.tasks.find((t) => t.id === droppedId);
                  if (found && found.status !== col.status) {
                    onMoveTask(droppedId, col.status);
                    onNotify?.(`Moved ${found.ticket_id || found.title} → ${col.label}`);
                  }
                }
              }}
            >
              <div className="kanban-col-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: col.dot }} />
                  {col.label}
                </span>
                <span className="mini-chip tabular">{items.length}</span>
              </div>

              <div className="kanban-list">
                {items.map((task) => {
                  const assigned = room.agents.find((a) => a.id === task.assigned_agent_id) || null;
                  const isEditing = editingTask?.id === task.id;
                  const cycles = task.cycle_count || task.handoff_history?.length || 0;
                  const maxC = task.max_cycles || 3;
                  const maxed = cycles >= maxC;
                  const isIcWrite = Boolean(assigned && !assigned.coordinator && assigned.scope?.access !== 'read-only');

                  return (
                    <div
                      key={task.id}
                      className={`task-card ${draggedTaskId === task.id ? 'dragging' : ''}`}
                      draggable={!isEditing}
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverCol(null);
                      }}
                    >
                      {isEditing ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <input
                            className="input"
                            value={editingTask.title}
                            onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                          />
                          <textarea
                            className="textarea"
                            rows={2}
                            value={editingTask.description}
                            onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                          />
                          <select
                            className="select"
                            value={editingTask.assignedAgentId}
                            onChange={(e) => setEditingTask({ ...editingTask, assignedAgentId: e.target.value })}
                          >
                            <option value="">Unassigned</option>
                            {room.agents.map((a) => (
                              <option key={a.id} value={a.id}>{a.name}</option>
                            ))}
                          </select>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            <button type="button" className="btn btn-sm" onClick={() => setEditingTask(null)}>
                              <X size={12} />
                            </button>
                            <button type="button" className="btn btn-sm btn-primary" onClick={commitEdit}>
                              <Check size={12} /> Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="ticket-top-badges">
                            <button
                              type="button"
                              className="ticket-id-pill"
                              title="Copy Ticket ID"
                              onClick={() => {
                                const idText = task.ticket_id || task.id.slice(0, 8);
                                void navigator.clipboard.writeText(idText).catch(() => {});
                                onNotify?.(`Copied ${idText}`);
                              }}
                            >
                              {task.ticket_id || task.id.slice(0, 8)}
                              <Copy size={9} />
                            </button>
                            <span className={`cycle-pill ${maxed ? 'maxed' : cycles >= maxC - 1 ? 'warn' : ''}`}>
                              {cycles}/{maxC} cycles
                            </span>
                            {task.milestone_id && (() => {
                              const parentMs = milestones.find((m) => m.id === task.milestone_id);
                              if (!parentMs) return null;
                              return (
                                <button
                                  type="button"
                                  className="mini-chip"
                                  style={{ cursor: 'pointer' }}
                                  onClick={() => onJumpToCommandCenter?.()}
                                  data-tip={`Parent Milestone: ${parentMs.code}|Click to zoom out to Macro Milestone in Command Center`}
                                >
                                  <Compass size={9} /> {parentMs.code}
                                </button>
                              );
                            })()}
                            {task.status !== 'done' && openDependencies(task).length > 0 && (
                              <span className="mini-chip" data-tip="Dependencies|These tickets must be done first">
                                Waits for {openDependencies(task).map(labelOf).join(', ')}
                              </span>
                            )}
                            {(task.needs_decision || task.blocked_reason) && (
                              <span className="mini-chip warn">
                                <AlertTriangle size={9} /> {task.needs_decision ? 'Decision' : 'Blocked'}
                              </span>
                            )}
                          </div>

                          <div className="task-card-title">{task.title}</div>
                          {task.description && <div className="task-card-desc">{task.description}</div>}
                          {onEscalateTaskDecision && task.status !== 'done' && !task.needs_decision && (
                            <div style={{ marginTop: 4 }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ fontSize: 10.5, padding: '2px 7px' }}
                                onClick={() =>
                                  onEscalateTaskDecision(
                                    task.id,
                                    `Decision requested for ${task.ticket_id || task.title}`
                                  )
                                }
                                data-tip="Escalate to Command Center|Roll this task up into the Boss Decision Input Queue"
                              >
                                <ShieldAlert size={10} /> Escalate Decision
                              </button>
                            </div>
                          )}

                          {task.worktree_path && task.worktree_status !== 'removed' && (
                            <div className={`ticket-wt-strip ${task.worktree_status === 'expired-dirty' ? 'dirty' : ''}`}>
                              <GitBranch size={11} />
                              <span className="mono">{task.branch_name || '.worktrees'}</span>
                              <span>· {formatTtlShort(task.worktree_expires_at)}</span>
                            </div>
                          )}

                          <div className="task-card-meta">
                            {assigned ? (
                              <span className="mini-chip">{assigned.name}</span>
                            ) : (
                              <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Unassigned</span>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setInspectTaskId(task.id);
                                setHoError(null);
                                const other = room.agents.find((a) => a.id !== task.assigned_agent_id);
                                setHoToAgent(other?.name || room.agents[0]?.name || '');
                              }}
                            >
                              <GitPullRequest size={11} /> Details ({(task.notes?.length || 0) + (task.handoff_history?.length || 0)})
                            </button>
                          </div>

                          <div className="task-card-actions">
                            <div style={{ display: 'flex', gap: 4 }}>
                              {PREV_STATUS[col.status] && (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title={`Move to ${PREV_STATUS[col.status]}`}
                                  onClick={() => onMoveTask(task.id, PREV_STATUS[col.status]!)}
                                >
                                  <ArrowLeft size={12} />
                                </button>
                              )}
                              {NEXT_STATUS[col.status] && (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title={`Move to ${NEXT_STATUS[col.status]}`}
                                  onClick={() => onMoveTask(task.id, NEXT_STATUS[col.status]!)}
                                >
                                  <ArrowRight size={12} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="icon-btn"
                                title="Edit"
                                onClick={() =>
                                  setEditingTask({
                                    id: task.id,
                                    title: task.title,
                                    description: task.description,
                                    assignedAgentId: task.assigned_agent_id || '',
                                  })
                                }
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Delete"
                                onClick={() => onDeleteTask(task.id)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>

                            {assigned && (
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => onDispatchTask(task, assigned, isIcWrite)}
                                title={
                                  isIcWrite
                                    ? 'Provision isolated .worktrees/<ticket-id> (TTL 24h) and launch agent CLI'
                                    : 'Dispatch read-only task to agent CLI'
                                }
                              >
                                <Play size={11} /> {isIcWrite ? 'Worktree' : 'Dispatch'}
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Structured Handoff Inspector Slide-Over */}
      {inspectedTask && (
        <div className="wizard-backdrop" onClick={() => setInspectTaskId(null)}>
          <div className="ho-inspector" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Structured Handoff Inspector">
            <header className="wt-head">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <code className="ticket-id-pill">{inspectedTask.ticket_id || inspectedTask.id.slice(0, 8)}</code>
                  <h3>{inspectedTask.title}</h3>
                  <span className="cycle-pill">
                    {inspectedTask.cycle_count || inspectedTask.handoff_history?.length || 0}/{inspectedTask.max_cycles || 3} cycles
                  </span>
                </div>
                <p>Bounded structured handoff history (auto-captures worktree git diff &amp; blocks circular/unsafe edges).</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setInspectTaskId(null)}>
                <X size={15} />
              </button>
            </header>

            <div className="ho-inspector-body">
              <div className="ho-sub">
                <strong>Depends on</strong>
                <div className="ticket-deps">
                  {(inspectedTask.depends_on || []).map((id) => {
                    const dep = room.tasks.find((t) => t.id === id);
                    if (!dep) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        className="mini-chip"
                        aria-label={`Remove dependency ${labelOf(dep)}`}
                        onClick={() => void updateTicket(inspectedTask.id, { dependsOn: (inspectedTask.depends_on || []).filter((x) => x !== id) })}
                      >
                        {labelOf(dep)} · {dep.status} <X size={10} />
                      </button>
                    );
                  })}
                  <select
                    className="select"
                    aria-label="Add a dependency"
                    value=""
                    onChange={(e) => void updateTicket(inspectedTask.id, { dependsOn: [...(inspectedTask.depends_on || []), e.target.value] })}
                  >
                    <option value="">Add a ticket…</option>
                    {room.tasks
                      .filter((t) => t.id !== inspectedTask.id && !(inspectedTask.depends_on || []).includes(t.id))
                      .map((t) => (
                        <option key={t.id} value={t.id}>{labelOf(t)} · {t.title}</option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="ho-sub">
                <strong>Notes for the team</strong>
                {(inspectedTask.notes || []).length === 0 && <p>No notes yet. Agents that work on this ticket or wait for it read what is written here.</p>}
                <ul>
                  {(inspectedTask.notes || []).map((n) => (
                    <li key={n.id}><strong>{n.author}</strong> ({n.kind}): {n.text}</li>
                  ))}
                </ul>
                <form
                  className="inline-add"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (noteText.trim() && (await updateTicket(inspectedTask.id, { note: noteText.trim() }))) setNoteText('');
                  }}
                >
                  <input className="input" aria-label="Note" placeholder="Write a note" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
                  <button type="submit" className="btn btn-sm" disabled={!noteText.trim()}>Add note</button>
                </form>
              </div>
              {(inspectedTask.handoff_history || []).length === 0 ? (
                <div className="wt-empty" style={{ padding: 20 }}>
                  <GitPullRequest size={22} color="var(--accent)" />
                  <strong>No handoffs recorded yet</strong>
                  <span>Agents can call MCP <code>tasks_handoff</code> or submit a structured handoff below.</span>
                </div>
              ) : (
                (inspectedTask.handoff_history || []).map((ho: StructuredHandoffPayload) => (
                  <div key={ho.id} className={`ho-entry-card ${ho.status === 'quarantined' ? 'quarantined' : ''}`}>
                    <div className="ho-entry-head">
                      <strong>Cycle {ho.cycle}/{ho.maxCycles}: {ho.fromAgent} → {ho.toAgent}</strong>
                      <span className={`wt-status-pill ${ho.status === 'quarantined' ? 'expired-dirty' : 'active'}`}>
                        {ho.status === 'quarantined' && <ShieldAlert size={11} />}
                        {ho.status}
                      </span>
                    </div>
                    <p className="ho-summary">{ho.featureSummary}</p>
                    {ho.touchedFiles.length > 0 && (
                      <div className="ho-files">
                        {ho.touchedFiles.map((f) => (
                          <code key={f} className="arch-mini-tag">{f}</code>
                        ))}
                      </div>
                    )}
                    {ho.residualRisks.length > 0 && (
                      <div className="ho-sub">
                        <strong>Residual Risks:</strong>
                        <ul>{ho.residualRisks.map((r, i) => <li key={i}>{r}</li>)}</ul>
                      </div>
                    )}
                    <div className="ho-sub">
                      <strong>Test Instructions:</strong>
                      <ol>{ho.testInstructions.map((t, i) => <li key={i}>{t}</li>)}</ol>
                    </div>
                    {ho.gitDiff && (
                      <pre className="ho-diff mono">{ho.gitDiff}</pre>
                    )}
                  </div>
                ))
              )}

              {/* Record Structured Handoff Form */}
              <div className="ho-compose">
                <strong>Record Structured Handoff</strong>
                {hoError && (
                  <div className="architect-error-box">
                    <AlertTriangle size={14} />
                    <div>
                      <span>{hoError}</span>
                      {hoError.includes('exceeded max') && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          style={{ marginTop: 6 }}
                          onClick={() => void handleSubmitHandoff(true)}
                        >
                          Approve Human Override (+1 Cycle)
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <div className="form-grid">
                  <div className="field">
                    <label>To Agent</label>
                    <select className="select" value={hoToAgent} onChange={(e) => setHoToAgent(e.target.value)}>
                      {room.agents.map((a) => (
                        <option key={a.id} value={a.name}>{a.name} ({a.role})</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Feature Summary</label>
                    <input
                      className="input"
                      placeholder="Concise summary of implemented work..."
                      value={hoSummary}
                      onChange={(e) => setHoSummary(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label>Residual Risks (one per line)</label>
                    <textarea className="textarea" rows={2} value={hoRisks} onChange={(e) => setHoRisks(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Test Instructions (one per line, required)</label>
                    <textarea
                      className="textarea"
                      rows={2}
                      placeholder="cd desktop && npm test"
                      value={hoTests}
                      onChange={(e) => setHoTests(e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={hoSubmitting}
                    onClick={() => void handleSubmitHandoff(false)}
                  >
                    <Send size={12} /> Dispatch Structured Handoff
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <WorktreePanel
        open={worktreePanelOpen}
        workspacePath={room.workspace_path}
        onNotify={(m) => onNotify?.(m)}
        onClose={() => setWorktreePanelOpen(false)}
      />
    </div>
  );
};
