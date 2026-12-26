import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Crown,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AgentRunStatus,
  PROVIDER_PRESETS,
  Room,
  formatRelativeTime,
  projectAccentColor,
  shortenPath,
} from '../types';
import { NateroMascot } from './NateroMascot';
import { WindowsOnboardingBanner } from './WindowsOnboardingBanner';

interface Props {
  rooms: Room[];
  detectedClis: Record<string, string | null>;
  statusByAgent: Record<string, AgentRunStatus>;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenNewProject: () => Promise<void>;
  onOpenSetup?: (journeyId?: string) => void;
  onSelectProject: (roomId: string, openWizard?: boolean) => void;
  onDeleteProject: (roomId: string) => void;
  onChangeProjectLogo?: (roomId: string) => Promise<void>;
  onResetProjectLogo?: (roomId: string) => void;
}

export const ProjectMenu: React.FC<Props> = ({
  rooms,
  detectedClis,
  statusByAgent,
  theme,
  onToggleTheme,
  onOpenNewProject,
  onOpenSetup,
  onSelectProject,
  onDeleteProject,
  onChangeProjectLogo,
  onResetProjectLogo,
}) => {
  const [branches, setBranches] = useState<Record<string, string | null>>({});
  const [query, setQuery] = useState('');
  const [showAllClis, setShowAllClis] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all(
      rooms.map(
        async (r) => [r.id, await window.nateroAPI.getGitBranch(r.workspace_path)] as const
      )
    ).then((entries) => {
      if (!active) return;
      const map: Record<string, string | null> = {};
      for (const [id, br] of entries) map[id] = br;
      setBranches(map);
    });
    return () => {
      active = false;
    };
  }, [rooms]);

  const installedProviders = useMemo(
    () => PROVIDER_PRESETS.filter((p) => p.id !== 'custom' && detectedClis[p.id]),
    [detectedClis]
  );

  const missingProviders = useMemo(
    () => PROVIDER_PRESETS.filter((p) => p.id !== 'custom' && !detectedClis[p.id]),
    [detectedClis]
  );

  const totalLiveClis = useMemo(
    () => Object.values(statusByAgent).filter((s) => s === 'running').length,
    [statusByAgent]
  );

  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rooms.filter((r) => {
      if (!q) return true;
      const branch = (branches[r.id] || '').toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.workspace_path.toLowerCase().includes(q) ||
        branch.includes(q) ||
        r.agents.some(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.role.toLowerCase().includes(q) ||
            a.provider.toLowerCase().includes(q)
        )
      );
    });

    // Sort: live running projects first, then most recently updated
    return [...list].sort((a, b) => {
      const liveA = a.agents.filter((ag) => statusByAgent[ag.id] === 'running').length;
      const liveB = b.agents.filter((ag) => statusByAgent[ag.id] === 'running').length;
      if (liveA !== liveB) return liveB - liveA;
      return Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at);
    });
  }, [rooms, query, branches, statusByAgent]);

  return (
    <div className="project-menu-shell">
      <header className="project-menu-topbar">
        <div className="brand-left">
          <img src="./natero-logo.png" alt="Natero" className="brand-logo-img" style={{ width: 38, height: 38 }} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  fontWeight: 700,
                  fontSize: 18,
                  letterSpacing: '-0.02em',
                  color: 'var(--wordmark)',
                }}
              >
                Natero
              </span>
              <span className="unlimited-pill">v{__APP_VERSION__}</span>
              <span className="unlimited-pill">Apache-2.0</span>
              {totalLiveClis > 0 && (
                <span className="mini-chip live tabular">● {totalLiveClis} live CLI</span>
              )}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 1 }}>
              Less Building, More Shipping · Local-first multi-agent studio with native MCP &amp; auto-resume
            </div>
          </div>
        </div>

        <div className="project-menu-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={onToggleTheme}
            title="Toggle Light Glass / Obsidian Dark theme"
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button type="button" className="btn btn-primary project-menu-cta" onClick={onOpenNewProject}>
            <FolderPlus size={15} /> <span>Open Project Folder</span>
            <span className="kbd project-menu-kbd" style={{ background: 'rgba(0,0,0,0.22)', color: '#fff', borderColor: 'rgba(255,255,255,0.22)' }}>
              Ctrl+O
            </span>
          </button>
        </div>
      </header>

      <main className="project-menu-body">
        {/* Clean v2.0 Natero Bot Mascot Hero (single mascot) */}
        <NateroMascot variant="hero" liveCount={totalLiveClis} />

        {!onboardingDismissed && installedProviders.length === 0 && (
          <WindowsOnboardingBanner
            detectedCliCount={installedProviders.length}
            onOpenSetup={(journeyId) => onOpenSetup?.(journeyId)}
            onDismiss={() => setOnboardingDismissed(true)}
          />
        )}

        {/* Detected Local CLIs Strip (hidden when compact 0-ready banner already communicates status) */}
        {(installedProviders.length > 0 || onboardingDismissed) && (
        <section className="detected-cli-strip">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600 }}>
            <Terminal size={14} color="var(--accent)" />
            <span>Local Agent CLIs</span>
            <span className="mini-chip live tabular">{installedProviders.length} ready</span>
          </div>

          <div className="chip-wrap" style={{ flex: 1, justifyContent: 'flex-end' }}>
            {installedProviders.map((p) => (
              <span key={p.id} className="cli-detected-chip" title={detectedClis[p.id] || ''}>
                <span className="cli-dot" />
                <strong>{p.label}</strong>
                <span className="mono" style={{ opacity: 0.65, fontSize: 10.5 }}>
                  {p.binary}
                </span>
              </span>
            ))}
            {showAllClis &&
              missingProviders.map((p) => (
                <span
                  key={p.id}
                  className="cli-detected-chip missing"
                  title={`${p.binary} not found in PATH`}
                >
                  <span className="cli-dot off" />
                  <span>{p.label}</span>
                  <span className="mono" style={{ opacity: 0.65, fontSize: 10.5 }}>
                    {p.binary}
                  </span>
                </span>
              ))}
            {missingProviders.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 11, padding: '3px 8px' }}
                onClick={() => setShowAllClis((s) => !s)}
              >
                {showAllClis ? 'Hide uninstalled' : `+${missingProviders.length} more`}
              </button>
            )}
          </div>
        </section>
        )}

        {/* Projects Header + Search */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="project-controls-bar">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h1 style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Projects
                </h1>
                <span className="count-badge tabular">{rooms.length}</span>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                Open a project to resume live CLI sessions or assemble an unlimited multi-agent team.
              </p>
            </div>

            {rooms.length > 0 && (
              <div className="search-wrap" style={{ width: 300, maxWidth: '100%' }}>
                <Search size={13} className="search-icon" />
                <input
                  className="search-input"
                  placeholder="Search projects, branches, agents, CLIs..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}
          </div>

          {rooms.length === 0 ? (
            <div className="project-empty-hero">
              <div className="brand-logo" style={{ width: 54, height: 54, borderRadius: 14 }}>
                <FolderOpen size={26} />
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.015em' }}>
                Open your first project folder
              </h2>
              <p style={{ color: 'var(--text-secondary)', maxWidth: 500, lineHeight: 1.55 }}>
                Pick any local repository, assemble unlimited agents with custom roles, prompts, memory &amp;
                capacities, assign any detected CLI (Antigravity CLI, Claude Code, Codex, OpenCode, Gemini,
                Kiro, Aider, or Shell), and work inside real interactive PTY terminals.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '10px 18px', fontSize: 13 }}
                onClick={onOpenNewProject}
              >
                <FolderPlus size={16} /> Open Project Folder
              </button>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="empty-state" style={{ padding: '44px 16px' }}>
              <div>No projects match &ldquo;{query}&rdquo;.</div>
              <button type="button" className="btn btn-sm" onClick={() => setQuery('')}>
                Clear Filter
              </button>
            </div>
          ) : (
            <div className="project-grid">
              {filteredRooms.map((room) => {
                const liveCount = room.agents.filter((a) => statusByAgent[a.id] === 'running').length;
                const branch = branches[room.id];
                const accent = projectAccentColor(room.id + room.name);
                const confirmingDelete = confirmDeleteId === room.id;

                return (
                  <div
                    key={room.id}
                    className="project-card"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onSelectProject(room.id, room.agents.length === 0);
                    }}
                  >
                    <div className="project-card-top">
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                        <div className="ws-logo-wrap" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="room-monogram ws-logo-btn"
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: 10,
                              background: room.logo_data_url ? 'transparent' : accent,
                            }}
                            onClick={() => onChangeProjectLogo?.(room.id)}
                            data-tip="Update Workspace Logo|Upload PNG, JPG, or WebP logo for this project"
                          >
                            {room.logo_data_url ? (
                              <img src={room.logo_data_url} alt={`${room.name} logo`} className="ws-logo-img" />
                            ) : (
                              room.name.slice(0, 2).toUpperCase()
                            )}
                            <span className="ws-logo-cam" aria-hidden="true">
                              <Camera size={10} />
                            </span>
                            {liveCount > 0 && <span className="status-dot running" />}
                          </button>
                          {room.logo_data_url && onResetProjectLogo && (
                            <button
                              type="button"
                              className="icon-btn ws-logo-reset"
                              onClick={() => onResetProjectLogo(room.id)}
                              data-tip="Reset Workspace Logo|Restore default monogram"
                            >
                              <RotateCcw size={10} />
                            </button>
                          )}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span className="project-card-name">{room.name}</span>
                            {branch && (
                              <span className="mini-chip">
                                <GitBranch size={10} /> {branch}
                              </span>
                            )}
                          </div>
                          <div className="project-card-path mono" title={room.workspace_path}>
                            {shortenPath(room.workspace_path)}
                          </div>
                        </div>
                      </div>

                      {confirmingDelete ? (
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            style={{ padding: '3px 7px', fontSize: 10.5 }}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteProject(room.id);
                            }}
                          >
                            <Check size={11} /> Remove
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Remove project from list"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(room.id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>

                    <div className="project-card-agents">
                      {room.agents.length === 0 ? (
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          No agents configured yet — click to pick roles &amp; CLIs
                        </span>
                      ) : (
                        room.agents.slice(0, 5).map((a) => (
                          <span key={a.id} className="project-agent-pill">
                            <span
                              className="mini-dot"
                              style={{
                                background:
                                  statusByAgent[a.id] === 'running'
                                    ? 'var(--success)'
                                    : a.custom_color || 'var(--accent)',
                              }}
                            />
                            {a.coordinator && <Crown size={10} color="var(--accent)" />}
                            <strong>{a.name}</strong>
                            <span className="mono" style={{ opacity: 0.65, fontSize: 10 }}>
                              {a.provider}
                            </span>
                          </span>
                        ))
                      )}
                      {room.agents.length > 5 && (
                        <span className="mini-chip tabular">+{room.agents.length - 5} more</span>
                      )}
                    </div>

                    <div className="project-card-foot">
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 9,
                          fontSize: 11,
                          color: 'var(--text-muted)',
                        }}
                      >
                        <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Users size={12} /> {room.agents.length}
                        </span>
                        {liveCount > 0 ? (
                          <span className="mini-chip live tabular">● {liveCount} live</span>
                        ) : (
                          <span className="tabular">{formatRelativeTime(room.updated_at)}</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectProject(room.id, true);
                          }}
                        >
                          <Sparkles size={12} /> + Agents
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectProject(room.id, room.agents.length === 0);
                          }}
                        >
                          Open <ArrowRight size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Add Project Tile */}
              <button
                type="button"
                className="project-card project-card-add"
                onClick={onOpenNewProject}
              >
                <FolderPlus size={22} color="var(--accent)" />
                <strong style={{ fontSize: 13.5 }}>Open Another Project Folder</strong>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Choose folder, assemble roles &amp; launch CLIs
                </span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
