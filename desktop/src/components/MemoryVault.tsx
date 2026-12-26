import React, { useMemo, useState } from 'react';
import { useGuide } from '../utils/useGuide';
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
import { Agent, MemoryNote, Room, divisionOf, formatRelativeTime } from '../types';
import { MemoryProposals } from './SafetyPanels';

interface Props {
  room: Room;
  selectedAgent: Agent | null;
  onAddNote: (scope: 'shared' | 'agent', key: string, content: string, tags: string[], division?: string | null) => void;
  onUpdateNote: (
    scope: 'shared' | 'agent',
    noteId: string,
    key: string,
    content: string,
    tags: string[]
  ) => void;
  onDeleteNote: (scope: 'shared' | 'agent', noteId: string) => void;
  onNotify: (msg: string) => void;
}

export const MemoryVault: React.FC<Props> = ({
  room,
  selectedAgent,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [sharedKey, setSharedKey] = useState('');
  const [sharedContent, setSharedContent] = useState('');
  const [sharedTags, setSharedTags] = useState('');
  const [sharedDivision, setSharedDivision] = useState('');
  const divisions = [...new Set(room.agents.filter((a) => !a.coordinator).map(divisionOf))].sort();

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

  const [showMemGuide, closeShowMemGuide] = useGuide('knowledge');
  const [vault, setVault] = useState<{ vaultPath: string | null; noteCount: number; linkCount: number } | null>(null);
  const [graphQuery, setGraphQuery] = useState('');
  const [hits, setHits] = useState<Array<{ name: string; kind: string; summary: string; links: string[] }> | null>(null);

  React.useEffect(() => {
    const api = (window.nateroAPI as any)?.knowledge;
    api?.getVaultStatus?.(room.id).then((res: any) => {
      if (res?.ok) setVault(res);
    }).catch(() => {});
    setHits(null);
  }, [room.id, room.shared_memory, selectedAgent?.memory_notes, room.tasks]);

  const searchGraph = async () => {
    if (!graphQuery.trim()) return;
    const res = await (window.nateroAPI as any)?.knowledge?.search?.({ roomId: room.id, query: graphQuery.trim() });
    if (res?.ok) setHits(res.results || []);
    else onNotify(res?.error || 'Search failed');
  };

  const sharedTokensEst = useMemo(
    () => room.shared_memory.reduce((acc, n) => acc + Math.ceil((`${n.key}\n${n.content}`).length / 4), 0),
    [room.shared_memory]
  );
  const agentTokensEst = useMemo(
    () => (selectedAgent?.memory_notes || []).reduce((acc, n) => acc + Math.ceil((`${n.key}\n${n.content}`).length / 4), 0),
    [selectedAgent?.memory_notes]
  );
  const sharedPct = Math.min(100, Math.round((sharedTokensEst / 8000) * 100));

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
            {n.division && <span className="mini-chip">{n.division}</span>}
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
      {showMemGuide && (
        <div className="natero-orient-strip">
          <div className="natero-orient-left">
            <Brain size={14} />
            <span>
              <strong>Karpathy Context-as-RAM (3-Tier Knowledge):</strong> <b>Tier 1 (Shared)</b> &amp; <b>Tier 2 (Private)</b> auto-inject into agent boot prompts (keep concise!). Everything is also linked in the project's Obsidian vault, so agents open only the note they need.
            </span>
          </div>
          <button type="button" className="natero-orient-close" onClick={closeShowMemGuide}>
            Got it
          </button>
        </div>
      )}

      {/* 3-Tier Live Token Budget & Obsidian Vault */}
      <div className="memory-tier-grid">
        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title">
              <Brain size={15} color="var(--accent)" /> Context-as-RAM Token Budget
            </div>
            <span className={`opc-badge-${sharedPct >= 75 ? 'warn' : 'ok'}`}>
              {sharedPct >= 75 ? 'Shorten long notes' : 'Healthy RAM'}
            </span>
          </div>
          <div className="token-meter-row">
            <span>Tier 1 Shared RAM: <strong>{sharedTokensEst.toLocaleString()} / 8,000 tok</strong> ({sharedPct}%)</span>
            <span>Tier 2 Private ({selectedAgent?.name || 'None'}): <strong>{agentTokensEst.toLocaleString()} / 4,000 tok</strong></span>
          </div>
          <div className="token-bar-track">
            <div className={`token-bar-fill ${sharedPct >= 75 ? 'warn' : ''}`} style={{ width: `${sharedPct}%` }} />
          </div>
          <p className="opc-chart-sub" style={{ marginTop: 6 }}>
            Agents look up the rest on demand with <code>knowledge_read</code> and <code>knowledge_search</code>.
          </p>
        </div>

        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title">
              <FolderSync size={15} color="var(--accent)" /> Obsidian Vault
            </div>
            <span className="mini-chip mono">{vault ? `${vault.noteCount} notes · ${vault.linkCount} links` : '…'}</span>
          </div>
          <p className="opc-chart-sub mono" style={{ wordBreak: 'break-all', marginBottom: 8 }}>
            {vault?.vaultPath || 'Choose a project folder to create the vault.'}
          </p>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={!vault?.vaultPath}
              onClick={async () => {
                const res = await (window.nateroAPI as any)?.knowledge?.openVault?.(room.id);
                if (!res?.ok) onNotify(res?.error || 'Could not open the vault folder');
              }}
            >
              Open folder
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!vault?.vaultPath}
              onClick={async () => {
                const res = await (window.nateroAPI as any)?.knowledge?.exportCanvas?.(room.id);
                if (res?.ok) onNotify(`Saved a map with ${res.nodeCount} notes to ${res.canvasPath}`);
                else onNotify(res?.error || 'Canvas export failed');
              }}
            >
              Export .canvas map
            </button>
          </div>
          <p className="opc-chart-sub" style={{ marginTop: 6 }}>
            Edits you or an agent make to files in <code>memory/</code> appear below for your approval.
          </p>
        </div>
      </div>

      <div className="panel-card" style={{ padding: '10px 14px' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Search size={14} color="var(--accent)" />
          <input
            className="input"
            placeholder="Search the knowledge graph: memory, tickets, milestones, agents"
            value={graphQuery}
            onChange={(e) => setGraphQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void searchGraph();
            }}
          />
          <button type="button" className="btn btn-sm btn-primary" onClick={() => void searchGraph()}>
            Search
          </button>
        </div>
        {hits && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {hits.length === 0 && <div className="opc-chart-sub">Nothing found.</div>}
            {hits.map((hit) => (
              <div key={hit.name} className="eng-mail-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <strong className="mono">{hit.name}</strong>
                  <span className="opc-chart-sub">{hit.kind}</span>
                </div>
                <div className="opc-chart-sub" style={{ marginTop: 3 }}>{hit.summary}</div>
                {hit.links.length > 0 && <div className="opc-chart-sub">Links: {hit.links.join(', ')}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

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
      </div>

      <MemoryProposals room={room} onNotify={onNotify} />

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
            {divisions.length > 1 && (
              <select className="select" aria-label="Who can read it" value={sharedDivision} onChange={(e) => setSharedDivision(e.target.value)}>
                <option value="">Whole project</option>
                {divisions.map((d) => (
                  <option key={d} value={d}>Only division {d}</option>
                ))}
              </select>
            )}
            <div className="inline-add">
              <input
                className="input"
                placeholder="Tags (comma separated)"
                value={sharedTags}
                onChange={(e) => setSharedTags(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && sharedKey.trim() && sharedContent.trim()) {
                    onAddNote('shared', sharedKey.trim(), sharedContent.trim(), parseTags(sharedTags), sharedDivision || null);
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
                  onAddNote('shared', sharedKey.trim(), sharedContent.trim(), parseTags(sharedTags), sharedDivision || null);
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
