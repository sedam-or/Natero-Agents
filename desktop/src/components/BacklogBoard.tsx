import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Agent, Room, TaskItem, TaskStatus } from '../types';

interface Props {
  room: Room;
  onAddTask: (title: string, description: string, assignedAgentId: string | null) => void;
  onUpdateTask: (
    taskId: string,
    title: string,
    description: string,
    assignedAgentId: string | null
  ) => void;
  onMoveTask: (taskId: string, status: TaskStatus) => void;
  onDeleteTask: (taskId: string) => void;
  onDispatchTask: (task: TaskItem, agent: Agent) => void;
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

export const BacklogBoard: React.FC<Props> = ({
  room,
  onAddTask,
  onUpdateTask,
  onMoveTask,
  onDeleteTask,
  onDispatchTask,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedId, setAssignedId] = useState('');
  const [filterAgentId, setFilterAgentId] = useState('all');

  const [editingTask, setEditingTask] = useState<{
    id: string;
    title: string;
    description: string;
    assignedAgentId: string;
  } | null>(null);

  const visibleTasks = useMemo(() => {
    if (filterAgentId === 'all') return room.tasks;
    if (filterAgentId === 'unassigned') return room.tasks.filter((t) => !t.assigned_agent_id);
    return room.tasks.filter((t) => t.assigned_agent_id === filterAgentId);
  }, [room.tasks, filterAgentId]);

  const handleCreate = () => {
    if (!title.trim()) return;
    onAddTask(title.trim(), description.trim(), assignedId || null);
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Ticket Composer + Filter */}
      <div className="panel-card" style={{ padding: '13px 16px' }}>
        <div className="backlog-composer-grid">
          <div className="field">
            <label>New Ticket Title</label>
            <input
              className="input"
              placeholder="e.g. Implement OAuth refresh flow"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
          </div>
          <div className="field">
            <label>Instructions / Acceptance Criteria</label>
            <input
              className="input"
              placeholder="Context dispatched directly to agent CLI..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
          </div>
          <div className="field">
            <label>Assign Agent</label>
            <select
              className="select"
              value={assignedId}
              onChange={(e) => setAssignedId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {room.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.role})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!title.trim()}
            onClick={handleCreate}
          >
            <Plus size={14} /> Add Ticket
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid var(--border)',
            paddingTop: 10,
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span className="micro-label tabular">
            {visibleTasks.length} of {room.tasks.length} tickets shown
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="micro-label">Filter:</span>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 160, padding: '4px 8px', fontSize: 11.5 }}
              value={filterAgentId}
              onChange={(e) => setFilterAgentId(e.target.value)}
            >
              <option value="all">All Assignees</option>
              <option value="unassigned">Unassigned Only</option>
              {room.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4-Column Kanban Board */}
      <div className="kanban">
        {COLUMNS.map((col) => {
          const items = visibleTasks.filter((t) => t.status === col.status);
          return (
            <div key={col.status} className="kanban-col">
              <div className="kanban-col-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span className="mini-dot" style={{ background: col.dot }} />
                  {col.label}
                </span>
                <span className="count-badge tabular">{items.length}</span>
              </div>

              {items.length === 0 ? (
                <div className="empty-state" style={{ padding: '24px 8px' }}>
                  No tickets
                </div>
              ) : (
                items.map((task) => {
                  const assignee = room.agents.find((a) => a.id === task.assigned_agent_id);
                  const isEditing = editingTask?.id === task.id;
                  const prevSt = PREV_STATUS[task.status];
                  const nextSt = NEXT_STATUS[task.status];

                  if (isEditing && editingTask) {
                    return (
                      <div key={task.id} className="task-card" style={{ borderColor: 'var(--accent-border)' }}>
                        <input
                          className="input"
                          value={editingTask.title}
                          onChange={(e) =>
                            setEditingTask({ ...editingTask, title: e.target.value })
                          }
                        />
                        <textarea
                          className="textarea"
                          style={{ minHeight: 60 }}
                          value={editingTask.description}
                          onChange={(e) =>
                            setEditingTask({ ...editingTask, description: e.target.value })
                          }
                        />
                        <select
                          className="select"
                          value={editingTask.assignedAgentId}
                          onChange={(e) =>
                            setEditingTask({ ...editingTask, assignedAgentId: e.target.value })
                          }
                        >
                          <option value="">Unassigned</option>
                          {room.agents.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.role})
                            </option>
                          ))}
                        </select>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 5 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setEditingTask(null)}
                          >
                            <X size={11} /> Cancel
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={commitEdit}
                          >
                            <Check size={11} /> Save
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={task.id} className="task-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5, lineHeight: 1.35 }}>
                          {task.title}
                        </div>
                        <div style={{ display: 'flex', gap: 2 }}>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 22, height: 22 }}
                            title="Edit ticket"
                            onClick={() =>
                              setEditingTask({
                                id: task.id,
                                title: task.title,
                                description: task.description,
                                assignedAgentId: task.assigned_agent_id || '',
                              })
                            }
                          >
                            <Edit3 size={11} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            style={{ width: 22, height: 22 }}
                            onClick={() => onDeleteTask(task.id)}
                            title="Delete ticket"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>

                      {task.description && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          {task.description}
                        </div>
                      )}

                      {assignee && (
                        <div>
                          <span className="mini-chip">
                            <span
                              className="mini-dot"
                              style={{ background: assignee.custom_color || 'var(--accent)' }}
                            />
                            {assignee.name}
                          </span>
                        </div>
                      )}

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 5,
                          marginTop: 4,
                          paddingTop: 6,
                          borderTop: '1px solid var(--border)',
                        }}
                      >
                        <div style={{ display: 'flex', gap: 4 }}>
                          {prevSt && (
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ width: 24, height: 24 }}
                              onClick={() => onMoveTask(task.id, prevSt)}
                              title={`Move back to ${prevSt}`}
                            >
                              <ArrowLeft size={12} />
                            </button>
                          )}
                          {nextSt && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: '3px 7px', fontSize: 11 }}
                              onClick={() => onMoveTask(task.id, nextSt)}
                              title={`Move to ${nextSt}`}
                            >
                              <ArrowRight size={11} /> {nextSt}
                            </button>
                          )}
                        </div>

                        {assignee && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            style={{ padding: '3px 8px', fontSize: 11 }}
                            onClick={() => onDispatchTask(task, assignee)}
                            title={`Send ticket to ${assignee.name}'s Live CLI`}
                          >
                            <Play size={10} /> Dispatch
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
