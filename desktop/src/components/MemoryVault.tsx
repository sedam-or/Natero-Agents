import React, { useMemo, useState } from 'react';
import {
  Brain,
  Check,
  Copy,
  Edit3,
  FolderSync,
  Infinity as InfinityIcon,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Agent, MemoryNote, Room, formatRelativeTime } from '../types';

interface Props {
  room: Room;
  selectedAgent: Agent | null;
  onAddNote: (scope: 'shared' | 'agent', key: string, content: string, tags: string[]) => void;
  onUpdateNote: (
    scope: 'shared' | 'agent',
    noteId: string,
    key: string,
    content: string,
    tags: string[]
  ) => void;
  onDeleteNote: (scope: 'shared' | 'agent', noteId: string) => void;
  onSyncFiles: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const MemoryVault: React.FC<Props> = ({
  room,
  selectedAgent,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onSyncFiles,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [sharedKey, setSharedKey] = useState('');
  const [sharedContent, setSharedContent] = useState('');
  const [sharedTags, setSharedTags] = useState('');

  const [agentKey, setAgentKey] = useState('');
  const [agentContent, setAgentContent] = useState('');
  const [agentTags, setAgentTags] = useState('');

  const [editing, setEditing] = useState<{
    scope: 'shared' | 'agent';
    id: string;
    key: string;
    content: string;
    tags: string;
  } | null>(null);

  const filterNotes = (notes: MemoryNote[]) => {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.key.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
    );
  };

  const filteredShared = useMemo(() => filterNotes(room.shared_memory), [room.shared_memory, query]);
  const filteredAgent = useMemo(
    () => filterNotes(selectedAgent?.memory_notes || []),
    [selectedAgent?.memory_notes, query]
  );

  const parseTags = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const startEdit = (scope: 'shared' | 'agent', note: MemoryNote) => {
    setEditing({
      scope,
      id: note.id,
      key: note.key,
      content: note.content,
      tags: note.tags.join(', '),
    });
  };

  const commitEdit = () => {
    if (!editing || !editing.key.trim() || !editing.content.trim()) return;
    onUpdateNote(
      editing.scope,
      editing.id,
      editing.key.trim(),
      editing.content.trim(),
      parseTags(editing.tags)
    );
    setEditing(null);
  };

  const renderNoteCard = (scope: 'shared' | 'agent', n: MemoryNote) => {
    const isEditing = editing?.scope === scope && editing.id === n.id;

    if (isEditing && editing) {
      return (
        <div key={n.id} className="note-item" style={{ borderColor: 'var(--accent-border)' }}>
          <input
            className="input"
            value={editing.key}
            onChange={(e) => setEditing({ ...editing, key: e.target.value })}
            placeholder="Key"
          />
          <textarea
            className="textarea"
            style={{ minHeight: 80 }}
            value={editing.content}
            onChange={(e) => setEditing({ ...editing, content: e.target.value })}
          />
          <input
            className="input"
            value={editing.tags}
            onChange={(e) => setEditing({ ...editing, tags: e.target.value })}
            placeholder="Tags (comma separated)"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
            <button type="button" className="btn btn-sm" onClick={() => setEditing(null)}>
              <X size={12} /> Cancel
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={commitEdit}>
              <Check size={12} /> Save Changes
            </button>
          </div>
        </div>
      );
    }

    return (
      <div key={n.id} className="note-item">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <strong
              style={{
                color: scope === 'shared' ? 'var(--accent-hi)' : 'var(--success)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {n.key}
            </strong>
            <span className="tabular" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {formatRelativeTime(n.updated_at)}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 25, height: 25 }}
              onClick={() => {
                navigator.clipboard?.writeText(n.content);
                onNotify(`Copied '${n.key}'`);
              }}
              title="Copy content"
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 25, height: 25 }}
              onClick={() => startEdit(scope, n)}
              title="Edit note"
            >
              <Edit3 size={12} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              style={{ width: 25, height: 25 }}
              onClick={() => onDeleteNote(scope, n.id)}
              title="Delete note"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
        <div style={{ whiteSpace: 'pre-wrap', color: 'var(--text-primary)', fontSize: 12.4 }}>
          {n.content}
        </div>
        {n.tags.length > 0 && (
          <div className="chip-wrap">
            {n.tags.map((t) => (
              <span key={t} className="mini-chip">
                #{t}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 1240, margin: '0 auto' }}>
      <div className="console-toolbar" style={{ padding: '10px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
          <div className="search-wrap" style={{ maxWidth: 360, width: '100%' }}>
            <Search size={13} className="search-icon" />
            <input
              className="search-input"
              placeholder="Search memory keys, content, or tags..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')}>
                <X size={12} />
              </button>
            )}
          </div>
          <span className="unlimited-pill">
            <InfinityIcon size={11} /> Unlimited Notes
          </span>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onSyncFiles}>
          <FolderSync size={13} /> Sync to .natero/memory/*.md
        </button>
      </div>

      <div className="memory-grid">
        {/* Shared Room Memory */}
        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title">
              <Users size={15} color="var(--tool-memory)" />
              Shared Project Memory
            </div>
            <span className="count-badge tabular">{room.shared_memory.length}</span>
          </div>

          <div className="field">
            <input
              className="input"
              placeholder="Memory key (e.g. api-conventions, architecture)"
              value={sharedKey}
              onChange={(e) => setSharedKey(e.target.value)}
            />
            <textarea
              className="textarea"
              style={{ minHeight: 70 }}
              placeholder="Shared knowledge injected into all agents with memory read access..."
              value={sharedContent}
              onChange={(e) => setSharedContent(e.target.value)}
            />
            <div className="inline-add">
              <input
                className="input"
                placeholder="Tags (comma separated)"
                value={sharedTags}
                onChange={(e) => setSharedTags(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && sharedKey.trim() && sharedContent.trim()) {
                    onAddNote('shared', sharedKey.trim(), sharedContent.trim(), parseTags(sharedTags));
                    setSharedKey('');
                    setSharedContent('');
                    setSharedTags('');
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!sharedKey.trim() || !sharedContent.trim()}
                onClick={() => {
                  if (!sharedKey.trim() || !sharedContent.trim()) return;
                  onAddNote('shared', sharedKey.trim(), sharedContent.trim(), parseTags(sharedTags));
                  setSharedKey('');
                  setSharedContent('');
                  setSharedTags('');
                }}
              >
                <Plus size={13} /> Save
              </button>
            </div>
          </div>

          <div className="divider" />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredShared.length === 0 ? (
              <div className="empty-state">
                {query ? 'No shared memory notes match your search.' : 'No shared memory notes yet.'}
              </div>
            ) : (
              filteredShared.map((n) => renderNoteCard('shared', n))
            )}
          </div>
        </div>

        {/* Selected Agent Private Memory */}
        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title">
              <Brain size={15} color="var(--success)" />
              {selectedAgent ? `Private Memory — ${selectedAgent.name}` : 'Agent Private Memory'}
            </div>
            {selectedAgent && (
              <span className="count-badge tabular">
                {selectedAgent.memory_notes.length} · {selectedAgent.memory_mode}
              </span>
            )}
          </div>

          {!selectedAgent ? (
            <div className="empty-state">Select an agent from the sidebar to manage its private memory.</div>
          ) : (
            <>
              <div className="field">
                <input
                  className="input"
                  placeholder={`Private note key for ${selectedAgent.name}...`}
                  value={agentKey}
                  onChange={(e) => setAgentKey(e.target.value)}
                />
                <textarea
                  className="textarea"
                  style={{ minHeight: 70 }}
                  placeholder="Agent-specific memory injected into its boot prompt..."
                  value={agentContent}
                  onChange={(e) => setAgentContent(e.target.value)}
                />
                <div className="inline-add">
                  <input
                    className="input"
                    placeholder="Tags (comma separated)"
                    value={agentTags}
                    onChange={(e) => setAgentTags(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && agentKey.trim() && agentContent.trim()) {
                        onAddNote('agent', agentKey.trim(), agentContent.trim(), parseTags(agentTags));
                        setAgentKey('');
                        setAgentContent('');
                        setAgentTags('');
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!agentKey.trim() || !agentContent.trim()}
                    onClick={() => {
                      if (!agentKey.trim() || !agentContent.trim()) return;
                      onAddNote('agent', agentKey.trim(), agentContent.trim(), parseTags(agentTags));
                      setAgentKey('');
                      setAgentContent('');
                      setAgentTags('');
                    }}
                  >
                    <Plus size={13} /> Save
                  </button>
                </div>
              </div>

              <div className="divider" />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredAgent.length === 0 ? (
                  <div className="empty-state">
                    {query
                      ? `No notes for ${selectedAgent.name} match your search.`
                      : `No private memory notes for ${selectedAgent.name} yet.`}
                  </div>
                ) : (
                  filteredAgent.map((n) => renderNoteCard('agent', n))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
