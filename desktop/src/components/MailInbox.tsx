import React, { useMemo, useState } from 'react';
import {
  CheckCheck,
  Mail,
  MailOpen,
  Play,
  Reply,
  Send,
  Trash2,
} from 'lucide-react';
import { Agent, Room, formatRelativeTime } from '../types';

interface Props {
  room: Room;
  selectedAgent: Agent | null;
  onSendMail: (from: string, to: string, subject: string, body: string) => void;
  onToggleRead: (mailId: string) => void;
  onMarkAllRead: () => void;
  onDeleteMail: (mailId: string) => void;
  onRunAgentWithMail: (agent: Agent, subject: string, body: string) => void;
}

export const MailInbox: React.FC<Props> = ({
  room,
  selectedAgent,
  onSendMail,
  onToggleRead,
  onMarkAllRead,
  onDeleteMail,
  onRunAgentWithMail,
}) => {
  const [from, setFrom] = useState(selectedAgent?.name || 'user');
  const [to, setTo] = useState('inbox');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'selected'>('all');

  const unreadCount = useMemo(() => room.mail.filter((m) => !m.read).length, [room.mail]);

  const filteredMail = useMemo(() => {
    const rev = [...room.mail].reverse();
    if (filter === 'unread') return rev.filter((m) => !m.read);
    if (filter === 'selected' && selectedAgent) {
      const target = selectedAgent.name.toLowerCase();
      return rev.filter(
        (m) => m.to.toLowerCase() === target || m.from.toLowerCase() === target
      );
    }
    return rev;
  }, [room.mail, filter, selectedAgent]);

  const handleSend = () => {
    if (!subject.trim() || !body.trim()) return;
    onSendMail(from || 'user', to || 'inbox', subject.trim(), body.trim());
    setSubject('');
    setBody('');
  };

  const handleReply = (senderName: string, origSubject: string) => {
    setTo(senderName === 'user' ? 'inbox' : senderName);
    setSubject(origSubject.startsWith('Re: ') ? origSubject : `Re: ${origSubject}`);
  };

  return (
    <div className="memory-grid" style={{ maxWidth: 1240, margin: '0 auto' }}>
      {/* Compose */}
      <div className="panel-card">
        <div className="panel-title">
          <Send size={15} color="var(--tool-notes)" />
          Compose Agent Mail
        </div>

        <div className="form-grid">
          <div className="field">
            <label>From</label>
            <select className="select" value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="user">User</option>
              {room.agents.map((a) => (
                <option key={a.id} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>To (Agent or Room Inbox)</label>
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
              placeholder="Handoff / review request / checkpoint..."
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="field full">
            <label>Message Body</label>
            <textarea
              className="textarea"
              style={{ minHeight: 140 }}
              placeholder="Write instructions, handoff summary, or context for the recipient agent..."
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
          >
            <Send size={13} /> Send Agent Mail
          </button>
        </div>
      </div>

      {/* Feed */}
      <div className="panel-card">
        <div className="panel-title-row">
          <div className="panel-title">
            <Mail size={15} color="var(--tool-notes)" />
            Room Mail Feed
            <span className="count-badge tabular">{room.mail.length}</span>
          </div>
          {unreadCount > 0 && (
            <button type="button" className="btn btn-sm" onClick={onMarkAllRead}>
              <CheckCheck size={12} /> Mark all read ({unreadCount})
            </button>
          )}
        </div>

        <div className="filter-pills">
          <button
            type="button"
            className={`filter-pill ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({room.mail.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === 'unread' ? 'active' : ''}`}
            onClick={() => setFilter('unread')}
          >
            Unread ({unreadCount})
          </button>
          {selectedAgent && (
            <button
              type="button"
              className={`filter-pill ${filter === 'selected' ? 'active' : ''}`}
              onClick={() => setFilter('selected')}
            >
              {selectedAgent.name}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filteredMail.length === 0 ? (
            <div className="empty-state">
              {room.mail.length === 0
                ? 'No inter-agent messages yet.'
                : 'No messages match this filter.'}
            </div>
          ) : (
            filteredMail.map((m) => {
              const targetAgent = room.agents.find(
                (a) => a.name.toLowerCase() === m.to.toLowerCase()
              );
              return (
                <div key={m.id} className={`note-item ${!m.read ? 'unread' : ''}`}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 12.8 }}>{m.subject}</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span className="tabular" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {formatRelativeTime(m.created_at)}
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        title={m.read ? 'Mark unread' : 'Mark read'}
                        onClick={() => onToggleRead(m.id)}
                      >
                        {m.read ? <Mail size={12} /> : <MailOpen size={12} color="var(--accent)" />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        title="Reply"
                        onClick={() => handleReply(m.from, m.subject)}
                      >
                        <Reply size={12} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        style={{ width: 24, height: 24 }}
                        title="Delete mail"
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
                  {targetAgent && (
                    <div style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          if (!m.read) onToggleRead(m.id);
                          onRunAgentWithMail(targetAgent, m.subject, m.body);
                        }}
                      >
                        <Play size={11} /> Wake {targetAgent.name} with Mail
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
