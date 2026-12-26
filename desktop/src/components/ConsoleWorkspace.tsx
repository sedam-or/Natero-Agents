import { getRoleAvatarUrl } from '../utils/roleAvatar';
import React, { useEffect, useRef, useState } from 'react';
import {
  MoreHorizontal,
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  Copy,
  Crown,
  ExternalLink,
  History,
  LayoutGrid,
  MessageSquare,
  MessageSquarePlus,
  Play,
  Plug,
  RotateCw,
  Send,
  Sliders,
  Sparkles,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import {
  Agent,
  AgentDelegationEvent,
  AgentRunStatus,
  PROVIDER_PRESETS,
  Room,
  bestDetectedAiProvider,
} from '../types';
import { RealTerminalPane } from './RealTerminalPane';

export interface AgentSessionMeta {
  resumed?: boolean;
  sessionId?: string | null;
  mcpConnected?: boolean;
  error?: string;
}

interface Props {
  room: Room;
  selectedAgent: Agent | null;
  theme: 'dark' | 'light';
  detectedClis: Record<string, string | null>;
  statusByAgent: Record<string, AgentRunStatus>;
  sessionMetaByAgent: Record<string, AgentSessionMeta>;
  delegationByAgent: Record<string, AgentDelegationEvent>;
  undelivered: Record<string, { text: string; error: string }>;
  onSendMessage: (agent: Agent, text: string) => Promise<boolean>;
  onSelectAgent: (id: string) => void;
  onOpenWizard: () => void;
  onOpenStudio: () => void;
  onSwitchAgentProvider: (agent: Agent, providerId: string) => Promise<void>;
  onSessionResult: (
    agentId: string,
    result: { ok: boolean; resumed?: boolean; sessionId?: string | null; mcpConnected?: boolean; error?: string }
  ) => void;
  onSaveOutputToMemory: (agent: Agent, output: string) => void;
  onNotify: (msg: string) => void;
}

export const ConsoleWorkspace: React.FC<Props> = ({
  room,
  selectedAgent,
  theme,
  detectedClis,
  statusByAgent,
  sessionMetaByAgent,
  delegationByAgent,
  undelivered,
  onSendMessage,
  onSelectAgent,
  onOpenWizard,
  onOpenStudio,
  onSwitchAgentProvider,
  onSessionResult,
  onSaveOutputToMemory,
  onNotify,
}) => {
  const [gridMode, setGridMode] = useState(false);
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
    };
  }, [menuOpen]);
  const [quickInput, setQuickInput] = useState('');
  const [dismissedShellBanner, setDismissedShellBanner] = useState<Record<string, boolean>>({});
  const [alacrittyAvailable, setAlacrittyAvailable] = useState(false);

  useEffect(() => {
    window.nateroAPI.detectAlacritty?.().then((res) => {
      if (res?.available) setAlacrittyAvailable(true);
    }).catch(() => {});
  }, []);

  if (!selectedAgent) {
    return (
      <div className="empty-state" style={{ flex: 1 }}>
        <div className="brand-logo" style={{ width: 46, height: 46, borderRadius: 12 }}>
          <Terminal size={22} />
        </div>
        <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>
          No agents in {room.name} yet
        </div>
        <div style={{ maxWidth: 380 }}>
          Use “Set up team” above to have it proposed for you, or choose the roles and CLIs yourself.
        </div>
        <button type="button" className="btn" onClick={onOpenWizard}>
          Pick roles manually
        </button>
      </div>
    );
  }

  const activeStatus = statusByAgent[selectedAgent.id] || 'idle';
  const activeMeta = sessionMetaByAgent[selectedAgent.id] || {};
  const activeDelegation = delegationByAgent[selectedAgent.id];
  const providerMeta = PROVIDER_PRESETS.find((p) => p.id === selectedAgent.provider);
  const bestAiCli = bestDetectedAiProvider(detectedClis);
  const showShellUpgrade =
    selectedAgent.provider === 'shell' &&
    !!bestAiCli &&
    !dismissedShellBanner[selectedAgent.id];

  const agentsToShow = gridMode ? room.agents : [selectedAgent];

  const handleStartOrRestart = async (
    agent: Agent,
    forceRestart: boolean,
    forceFreshSession = false
  ) => {
    const meta = PROVIDER_PRESETS.find((p) => p.id === agent.provider);
    const res = await window.nateroAPI.ptyStart({
      room,
      agent,
      forceRestart,
      forceFreshSession,
    });
    if (res) {
      onSessionResult(agent.id, res);
    }
    if (res && !res.ok && res.error) {
      onNotify(`Failed to launch ${agent.name}: ${res.error}`);
      return;
    }
    if (forceFreshSession) {
      onNotify(`Started new chat for ${agent.name} (${meta?.label || agent.provider})`);
    } else {
      onNotify(
        `${forceRestart ? 'Restarted' : 'Started'} ${agent.name} (${meta?.label || agent.provider})`
      );
    }
  };

  const handleStop = async (agent: Agent) => {
    await window.nateroAPI.ptyStop(agent.id);
    onNotify(`Stopped ${agent.name}`);
  };

  const handleQuickSend = async () => {
    const text = quickInput.trim();
    if (!text) return;
    setQuickInput('');
    await onSendMessage(selectedAgent, text);
  };

  const handleCopyBuffer = async () => {
    const buf = await window.nateroAPI.ptyBuffer(selectedAgent.id);
    navigator.clipboard?.writeText(buf.plain || '');
    onNotify('Copied terminal output');
  };

  const handleMemorize = async () => {
    const buf = await window.nateroAPI.ptyBuffer(selectedAgent.id);
    const tail = (buf.plain || '').trim().slice(-4000);
    if (!tail) {
      onNotify('Terminal buffer is empty');
      return;
    }
    onSaveOutputToMemory(selectedAgent, tail);
  };

  const handleOpenAlacritty = async () => {
    if (!window.nateroAPI.openAlacritty) return;
    const res = await window.nateroAPI.openAlacritty({
      room,
      agent: selectedAgent,
      theme,
    });
    if (res?.ok) {
      onNotify(`Launched ${selectedAgent.name} in transparent Alacritty 0.17 (${theme})`);
    } else {
      onNotify(res?.error || 'Failed to launch Alacritty 0.17');
    }
  };

  return (
    <div className="console-layout">
      {/* Slim Single-Row Terminal Control Bar — Maximizes vertical PTY height */}
      <div className="console-toolbar">
        <div className="console-toolbar-left">
          <div
            className="agent-avatar agent-avatar-photo"
            style={{
              width: 28,
              height: 28,
              borderRadius: 7,
              background: selectedAgent.custom_color || '#fb923c',
            }}
          >
            <img
              src={getRoleAvatarUrl(selectedAgent)}
              alt={`${selectedAgent.name} (${selectedAgent.role})`}
              className="agent-avatar-img"
            />
            <span className={`status-dot ${activeStatus}`} />
          </div>

          <div className="console-identity-row">
            <span
              style={{
                fontWeight: 700,
                fontSize: 13,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: 150,
              }}
              title={selectedAgent.name}
            >
              {selectedAgent.name}
            </span>
            {selectedAgent.coordinator && (
              <Crown size={12} color="var(--accent)" style={{ flexShrink: 0 }} />
            )}
            <span className="mini-chip">{selectedAgent.role}</span>
            <span className="mini-chip accent" title={providerMeta?.label || selectedAgent.provider}>
              {providerMeta?.binary || selectedAgent.provider}
            </span>
            <span
              className={`mini-chip ${
                activeStatus === 'running'
                  ? 'live'
                  : activeStatus === 'failed'
                  ? 'danger'
                  : ''
              }`}
            >
              ● {activeStatus}
            </span>
            {activeMeta.mcpConnected && (
              <span
                className="mini-chip mcp"
                title="Natero native MCP server connected — all orchestration tools available"
              >
                <Plug size={9} /> MCP Ready
              </span>
            )}
            {activeMeta.resumed && (
              <span
                className="mini-chip resumed"
                title={
                  activeMeta.sessionId
                    ? `Auto-resumed conversation ${activeMeta.sessionId}`
                    : 'Auto-resumed previous conversation'
                }
              >
                <History size={9} /> Resumed
              </span>
            )}
          </div>
        </div>

        <div className="console-toolbar-actions">
          {activeStatus === 'running' ? (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => handleStop(selectedAgent)}
              title="Stop CLI process"
            >
              <Square size={11} /> Stop
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => handleStartOrRestart(selectedAgent, true, false)}
              title={selectedAgent.last_session_id ? 'Continue the last conversation' : 'Start this agent'}
            >
              <Play size={12} /> Start CLI
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${showQuickBar ? 'btn-primary' : ''}`}
            onClick={() => setShowQuickBar((v) => !v)}
            title="Toggle optional quick-send prompt bar"
          >
            <MessageSquare size={12} /> Prompt
          </button>

          {gridMode && (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setGridMode(false)}>
              <LayoutGrid size={12} /> Single view
            </button>
          )}

          <div className="topbar-more-wrap" ref={menuRef}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label="More terminal actions"
              title="More terminal actions"
            >
              <MoreHorizontal size={14} />
            </button>
            {menuOpen && (
              <div className="topbar-more-menu" role="menu" onClick={() => setMenuOpen(false)}>
                {activeStatus === 'running' && (
                  <button type="button" role="menuitem" className="topbar-more-item" onClick={() => handleStartOrRestart(selectedAgent, true, false)}>
                    <RotateCw size={13} /> Restart CLI
                  </button>
                )}
                {(activeStatus === 'running' || selectedAgent.last_session_id) && (
                  <button type="button" role="menuitem" className="topbar-more-item" onClick={() => handleStartOrRestart(selectedAgent, true, true)}>
                    <MessageSquarePlus size={13} /> New chat
                  </button>
                )}
                {room.agents.length > 1 && !gridMode && (
                  <button type="button" role="menuitem" className="topbar-more-item" onClick={() => setGridMode(true)}>
                    <LayoutGrid size={13} /> Show all {room.agents.length} terminals
                  </button>
                )}
                <button type="button" role="menuitem" className="topbar-more-item" onClick={onOpenStudio}>
                  <Sliders size={13} /> Agent settings
                </button>
                <button type="button" role="menuitem" className="topbar-more-item" onClick={handleCopyBuffer}>
                  <Copy size={13} /> Copy output
                </button>
                <button type="button" role="menuitem" className="topbar-more-item" onClick={handleMemorize}>
                  <BookmarkPlus size={13} /> Save output to memory
                </button>
                {alacrittyAvailable && (
                  <button type="button" role="menuitem" className="topbar-more-item" onClick={handleOpenAlacritty}>
                    <ExternalLink size={13} /> Open in Alacritty
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 1-Click Legacy Bash Upgrade Banner (when an AI CLI is detected) */}
      {showShellUpgrade && bestAiCli && (
        <div className="shell-upgrade-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Sparkles size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
            <span style={{ color: 'var(--text-primary)' }}>
              <strong>{selectedAgent.name}</strong> is using plain <code className="mono">bash</code> shell.
              Switch to <strong>{bestAiCli.label}</strong> for native AI &amp; MCP orchestration.
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onSwitchAgentProvider(selectedAgent, bestAiCli.id)}
            >
              Switch to {bestAiCli.label} <ArrowRight size={12} />
            </button>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              title="Dismiss"
              onClick={() =>
                setDismissedShellBanner((prev) => ({ ...prev, [selectedAgent.id]: true }))
              }
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Clean Error Banner when CLI fails to spawn (e.g. missing binary) */}
      {activeStatus === 'failed' && activeMeta.error && (
        <div className="terminal-error-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <AlertTriangle size={14} style={{ flexShrink: 0 }} />
            <span style={{ wordBreak: 'break-word' }}>{activeMeta.error}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onOpenStudio}
            >
              Configure CLI
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => handleStartOrRestart(selectedAgent, true, false)}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {undelivered[selectedAgent.id] && (
        <div className="terminal-error-banner" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <AlertTriangle size={14} style={{ flexShrink: 0 }} />
            <span style={{ wordBreak: 'break-word' }}>
              <strong>Not delivered:</strong> “{undelivered[selectedAgent.id].text.slice(0, 160)}” ({undelivered[selectedAgent.id].error})
            </span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            style={{ flexShrink: 0 }}
            onClick={() => void onSendMessage(selectedAgent, undelivered[selectedAgent.id].text)}
          >
            Send again
          </button>
        </div>
      )}

      {/* Active Delegation Indicator Strip when watching a delegated agent */}
      {activeDelegation && (activeStatus === 'running' || activeDelegation.status === 'queued') && (
        <div className="delegation-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
            <span className="delegation-dot" />
            <span style={{ fontWeight: 700, color: 'var(--accent-hi)', whiteSpace: 'nowrap' }}>
              {activeDelegation.fromAgentName} → {selectedAgent.name}
            </span>
            <span
              style={{
                color: 'var(--text-secondary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={activeDelegation.prompt}
            >
              {activeDelegation.summary || activeDelegation.prompt}
            </span>
          </div>
          <span className="mini-chip delegated">
            {activeDelegation.status === 'queued' ? 'Waking…' : 'Delegated · Working'}
          </span>
        </div>
      )}

      {/* Maximized Real xterm PTY Stage */}
      <div className={`console-grid ${gridMode ? 'multi' : ''}`}>
        {agentsToShow.map((ag) => {
          const st = statusByAgent[ag.id] || 'idle';
          const agMeta = sessionMetaByAgent[ag.id] || {};
          const agDel = delegationByAgent[ag.id];
          const isFocused = ag.id === selectedAgent.id;
          const pMeta = PROVIDER_PRESETS.find((p) => p.id === ag.provider);
          return (
            <div
              key={ag.id}
              className={`terminal-card ${gridMode && isFocused ? 'focused' : ''}`}
              onClick={() => onSelectAgent(ag.id)}
            >
              {gridMode && (
                <div className="terminal-head">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      minWidth: 0,
                      overflow: 'hidden',
                    }}
                  >
                    <span
                      className="mini-dot"
                      style={{
                        background:
                          st === 'running' ? 'var(--success)' : ag.custom_color || 'var(--accent)',
                      }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ag.name}
                    </span>
                    <span className="mini-chip">{pMeta?.binary || ag.provider}</span>
                    <span className={`mini-chip ${st === 'running' ? 'live' : ''}`}>{st}</span>
                    {agMeta.mcpConnected && <span className="mini-chip mcp">MCP</span>}
                    {agDel && st === 'running' && (
                      <span className="mini-chip delegated">Delegated</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                    {st === 'running' ? (
                      <button
                        type="button"
                        className="icon-btn danger"
                        style={{ width: 24, height: 24 }}
                        title={`Stop ${ag.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStop(ag);
                        }}
                      >
                        <Square size={11} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 24, height: 24 }}
                        title={`Start ${ag.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartOrRestart(ag, true, false);
                        }}
                      >
                        <Play size={11} color="var(--success)" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <RealTerminalPane
                room={room}
                agent={ag}
                status={st}
                theme={theme}
                autoStart={isFocused || st === 'running'}
              />
            </div>
          );
        })}
      </div>

      {/* Optional Collapsible Quick-Send Bar (hidden by default so xterm gets full height) */}
      {showQuickBar && (
        <div className="composer">
          <textarea
            rows={2}
            autoFocus
            placeholder={`Compose multi-line prompt to send to ${selectedAgent.name} (Enter to send, Shift+Enter for newline)...`}
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleQuickSend();
              } else if (e.key === 'Escape') {
                setShowQuickBar(false);
              }
            }}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={handleQuickSend}>
            <Send size={12} /> Send
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowQuickBar(false)}
            title="Hide prompt bar"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
};
