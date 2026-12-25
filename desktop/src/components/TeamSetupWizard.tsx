import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Crown,
  Infinity as InfinityIcon,
  Play,
  Plus,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  AGENT_COLOR_SWATCHES,
  Agent,
  BUILTIN_CAPABILITIES,
  MemoryMode,
  PROVIDER_PRESETS,
  ROLE_PRESETS,
  RolePreset,
  Room,
} from '../types';

interface DraftAgent {
  tempId: string;
  name: string;
  role: string;
  provider: string;
  model: string;
  color: string;
  coordinator: boolean;
  memoryMode: MemoryMode;
  systemPrompt: string;
  capabilities: string[];
  launchImmediately: boolean;
}

type ConfigSubTab = 'cli' | 'prompt' | 'capacities';

interface Props {
  room: Room;
  detectedClis: Record<string, string | null>;
  isInitialSetup: boolean;
  onCancel: () => void;
  onOpenArchitect?: () => void;
  onCommitAndLaunch: (
    agents: Agent[],
    primaryToFocusId: string,
    launchIds: string[],
    initialTask: string
  ) => void;
}

function defaultBestProvider(detected: Record<string, string | null>): string {
  const priority = ['antigravity', 'claude', 'codex', 'opencode', 'gemini', 'kiro', 'aider', 'shell'];
  for (const id of priority) {
    if (detected[id]) return id;
  }
  return 'shell';
}

function makeDraftFromRole(
  role: RolePreset,
  provider: string,
  index: number,
  makeCoordinator: boolean
): DraftAgent {
  const isCoord = makeCoordinator || !!role.coordinator;
  return {
    tempId: crypto.randomUUID(),
    name: index === 0 ? role.shortName : `${role.shortName} ${index + 1}`,
    role: role.id,
    provider,
    model: '',
    color: role.color,
    coordinator: isCoord,
    memoryMode: 'read-write',
    systemPrompt: role.defaultPrompt,
    capabilities: isCoord
      ? Array.from(new Set([...role.defaultCaps, 'spawn_agents', 'coordinator']))
      : [...role.defaultCaps],
    launchImmediately: isCoord,
  };
}

export const TeamSetupWizard: React.FC<Props> = ({
  room,
  detectedClis,
  isInitialSetup,
  onCancel,
  onOpenArchitect,
  onCommitAndLaunch,
}) => {
  const bestCli = useMemo(() => defaultBestProvider(detectedClis), [detectedClis]);

  const [drafts, setDrafts] = useState<DraftAgent[]>(() => {
    if (isInitialSetup) {
      return [makeDraftFromRole(ROLE_PRESETS[0], bestCli, 0, true)];
    }
    return [makeDraftFromRole(ROLE_PRESETS[2], bestCli, 0, false)];
  });

  const [selectedDraftId, setSelectedDraftId] = useState<string>(() => drafts[0]?.tempId || '');
  const [configTab, setConfigTab] = useState<ConfigSubTab>('cli');
  const [roleSearch, setRoleSearch] = useState('');
  const [initialTask, setInitialTask] = useState('');
  const [customCap, setCustomCap] = useState('');
  const [userPickedProvider, setUserPickedProvider] = useState(false);

  // If detectedClis resolves after wizard opens, auto-upgrade default 'shell' drafts to best detected AI CLI
  useEffect(() => {
    if (userPickedProvider || bestCli === 'shell') return;
    setDrafts((prev) =>
      prev.some((d) => d.provider === 'shell')
        ? prev.map((d) => (d.provider === 'shell' ? { ...d, provider: bestCli } : d))
        : prev
    );
  }, [bestCli, userPickedProvider]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const selectedDraft = drafts.find((d) => d.tempId === selectedDraftId) || drafts[0] || null;

  const sortedProviders = useMemo(() => {
    return [...PROVIDER_PRESETS].sort((a, b) => {
      const aReady = a.id !== 'custom' && !!detectedClis[a.id];
      const bReady = b.id !== 'custom' && !!detectedClis[b.id];
      if (aReady !== bReady) return aReady ? -1 : 1;
      return 0;
    });
  }, [detectedClis]);

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return ROLE_PRESETS;
    return ROLE_PRESETS.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [roleSearch]);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of drafts) {
      counts[d.role] = (counts[d.role] || 0) + 1;
    }
    return counts;
  }, [drafts]);

  const updateSelected = (updater: (d: DraftAgent) => DraftAgent) => {
    if (!selectedDraft) return;
    setDrafts((prev) => prev.map((d) => (d.tempId === selectedDraft.tempId ? updater(d) : d)));
  };

  const addRoleDraft = (role: RolePreset) => {
    const sameCount = drafts.filter((d) => d.role === role.id).length;
    const hasCoord = drafts.some((d) => d.coordinator);
    const created = makeDraftFromRole(
      role,
      selectedDraft?.provider || bestCli,
      sameCount,
      !hasCoord && role.id === 'coordinator'
    );
    setDrafts((prev) => [...prev, created]);
    setSelectedDraftId(created.tempId);
  };

  const duplicateDraft = (draft: DraftAgent, e: React.MouseEvent) => {
    e.stopPropagation();
    const copy: DraftAgent = {
      ...draft,
      tempId: crypto.randomUUID(),
      name: `${draft.name} Copy`,
      capabilities: [...draft.capabilities],
      coordinator: false,
    };
    setDrafts((prev) => [...prev, copy]);
    setSelectedDraftId(copy.tempId);
  };

  const applyProviderToAll = (providerId: string) => {
    setDrafts((prev) => prev.map((d) => ({ ...d, provider: providerId })));
  };

  const applyStarterPreset = (preset: 'solo-lead' | 'lead-team' | 'full-squad') => {
    const byId = (id: string) => ROLE_PRESETS.find((r) => r.id === id) || ROLE_PRESETS[0];
    const nextCli2 = detectedClis['claude'] ? 'claude' : detectedClis['codex'] ? 'codex' : bestCli;
    const nextCli3 = detectedClis['codex'] ? 'codex' : detectedClis['opencode'] ? 'opencode' : bestCli;

    let list: DraftAgent[];
    if (preset === 'solo-lead') {
      list = [makeDraftFromRole(byId('coordinator'), bestCli, 0, true)];
    } else if (preset === 'lead-team') {
      list = [
        makeDraftFromRole(byId('coordinator'), bestCli, 0, true),
        makeDraftFromRole(byId('fullstack'), nextCli2, 0, false),
        makeDraftFromRole(byId('qa'), nextCli3, 0, false),
      ];
    } else {
      list = [
        makeDraftFromRole(byId('coordinator'), bestCli, 0, true),
        makeDraftFromRole(byId('architect'), bestCli, 0, false),
        makeDraftFromRole(byId('frontend'), nextCli2, 0, false),
        makeDraftFromRole(byId('backend'), nextCli2, 0, false),
        makeDraftFromRole(byId('security'), nextCli3, 0, false),
        makeDraftFromRole(byId('qa'), nextCli3, 0, false),
      ];
    }
    setDrafts(list);
    setSelectedDraftId(list[0].tempId);
  };

  const handleLaunch = () => {
    if (drafts.length === 0) return;
    const now = new Date().toISOString();
    const createdAgents: Agent[] = drafts.map((d) => ({
      id: crypto.randomUUID(),
      name: d.name.trim() || d.role,
      role: d.role.trim() || 'custom',
      group: d.coordinator ? 'Lead' : null,
      custom_color: d.color,
      custom_system_prompt: d.systemPrompt,
      minimal_system_prompt: false,
      memory_mode: d.memoryMode,
      always_memorize: d.coordinator,
      memory_notes: [],
      capacities: {
        capabilities: d.capabilities,
        skills: [],
        toolkits: [],
        connections: [],
        max_concurrent_tasks: null,
        max_memory_notes: null,
        max_context_tokens: null,
        terminal_scrollback_lines: null,
        auto_pause_minutes: null,
        unlimited: true,
      },
      provider: d.provider,
      cli_command: null,
      model: d.model.trim() || null,
      reasoning_effort: null,
      cli_options: [],
      env_vars: {},
      coordinator: d.coordinator,
      is_throwaway: false,
      last_session_id: null,
      auto_resume: true,
      created_at: now,
      updated_at: now,
    }));

    const launchIds = createdAgents
      .filter((_, idx) => drafts[idx].launchImmediately)
      .map((a) => a.id);

    const primary =
      createdAgents.find((a) => a.coordinator) ||
      createdAgents.find((a) => launchIds.includes(a.id)) ||
      createdAgents[0];

    if (!launchIds.includes(primary.id)) {
      launchIds.unshift(primary.id);
    }

    onCommitAndLaunch(createdAgents, primary.id, launchIds, initialTask.trim());
  };

  const autoLaunchCount = Math.max(1, drafts.filter((d) => d.launchImmediately).length);

  return (
    <div className="wizard-backdrop" onClick={onCancel}>
      <div className="wizard-shell" onClick={(e) => e.stopPropagation()}>
        <header className="wizard-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={16} color="var(--accent)" />
              <h2 style={{ fontSize: 15.5, fontWeight: 700, letterSpacing: '-0.015em' }}>
                {isInitialSetup ? `Assemble Team — ${room.name}` : `Add Agents — ${room.name}`}
              </h2>
              <span className="unlimited-pill">
                <InfinityIcon size={11} /> Unlimited
              </span>
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
              Pick roles, assign any detected CLI per agent, customize prompts &amp; capacities, and boot live PTYs.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {onOpenArchitect && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  onCancel();
                  onOpenArchitect();
                }}
              >
                <Wand2 size={12} /> Chat with AI Architect
              </button>
            )}
            <span className="micro-label" style={{ marginRight: 2 }}>Presets:</span>
            <button type="button" className="btn btn-sm" onClick={() => applyStarterPreset('solo-lead')}>
              Solo Lead
            </button>
            <button type="button" className="btn btn-sm" onClick={() => applyStarterPreset('lead-team')}>
              Lead + 2
            </button>
            <button type="button" className="btn btn-sm" onClick={() => applyStarterPreset('full-squad')}>
              6-Agent Squad
            </button>
            <button type="button" className="icon-btn" onClick={onCancel} title="Close (Esc)">
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="wizard-body">
          {/* Pane 1: Role Catalog */}
          <aside className="wizard-roles">
            <div className="wizard-col-title">
              <span>1. Roles Catalog</span>
              <span>∞</span>
            </div>
            <div className="search-wrap">
              <Search size={12} className="search-icon" />
              <input
                className="search-input"
                placeholder="Search roles..."
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
              />
              {roleSearch && (
                <button type="button" className="search-clear" onClick={() => setRoleSearch('')}>
                  <X size={11} />
                </button>
              )}
            </div>
            <div className="role-grid">
              {filteredRoles.map((role) => {
                const count = roleCounts[role.id] || 0;
                return (
                  <button
                    key={role.id}
                    type="button"
                    className="role-tile"
                    onClick={() => addRoleDraft(role)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '100%',
                        gap: 6,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          fontWeight: 600,
                          fontSize: 12.2,
                        }}
                      >
                        <span className="mini-dot" style={{ background: role.color }} />
                        {role.label}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {count > 0 && <span className="mini-chip accent tabular">×{count}</span>}
                        <Plus size={13} color="var(--accent)" />
                      </span>
                    </div>
                    <span className="role-tile-desc">{role.description}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Pane 2: Selected Roster */}
          <section className="wizard-queue">
            <div className="wizard-col-title">
              <span>2. New Roster</span>
              <span className="tabular">{drafts.length} / ∞</span>
            </div>
            <div className="wizard-queue-list">
              {drafts.map((d) => {
                const active = selectedDraft?.tempId === d.tempId;
                const prov = PROVIDER_PRESETS.find((p) => p.id === d.provider);
                return (
                  <div
                    key={d.tempId}
                    className={`agent-card ${active ? 'selected' : ''}`}
                    onClick={() => setSelectedDraftId(d.tempId)}
                  >
                    <div className="agent-card-top">
                      <div className="agent-avatar" style={{ background: d.color }}>
                        {d.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="agent-meta">
                        <div className="agent-name-row">
                          <span className="agent-name">{d.name}</span>
                          {d.coordinator && <Crown size={11} color="var(--accent)" />}
                        </div>
                        <div className="agent-sub">
                          <span>{d.role}</span>
                          <span>·</span>
                          <span style={{ color: 'var(--accent-hi)' }}>{prov?.binary || d.provider}</span>
                        </div>
                      </div>
                      <div className="agent-card-actions" style={{ opacity: active ? 1 : undefined }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          title="Duplicate agent"
                          onClick={(e) => duplicateDraft(d, e)}
                        >
                          <Copy size={11} />
                        </button>
                        {drafts.length > 1 && (
                          <button
                            type="button"
                            className="icon-btn danger"
                            style={{ width: 24, height: 24 }}
                            title="Remove"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrafts((prev) => prev.filter((x) => x.tempId !== d.tempId));
                            }}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="agent-card-chips">
                      {d.launchImmediately && <span className="mini-chip live">Auto-open</span>}
                      {d.coordinator && <span className="mini-chip accent">Lead</span>}
                      <span className="mini-chip tabular">{d.capabilities.length} caps</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Pane 3: Focused Configuration with Clean Sub-tabs */}
          <section className="wizard-config">
            {!selectedDraft ? (
              <div className="empty-state">Select an agent from the roster to configure it.</div>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <div className="agent-avatar" style={{ background: selectedDraft.color }}>
                      {selectedDraft.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{selectedDraft.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        3. Configure CLI engine, prompt, memory &amp; capacities
                      </div>
                    </div>
                  </div>

                  <div className="tabs">
                    <button
                      type="button"
                      className={`tab-btn ${configTab === 'cli' ? 'active' : ''}`}
                      onClick={() => setConfigTab('cli')}
                    >
                      <Cpu size={12} /> CLI &amp; Identity
                    </button>
                    <button
                      type="button"
                      className={`tab-btn ${configTab === 'prompt' ? 'active' : ''}`}
                      onClick={() => setConfigTab('prompt')}
                    >
                      <Sparkles size={12} /> System Prompt (∞)
                    </button>
                    <button
                      type="button"
                      className={`tab-btn ${configTab === 'capacities' ? 'active' : ''}`}
                      onClick={() => setConfigTab('capacities')}
                    >
                      <InfinityIcon size={12} /> Capacities ({selectedDraft.capabilities.length})
                    </button>
                  </div>
                </div>

                {configTab === 'cli' && (
                  <>
                    {/* CLI Provider Grid */}
                    <div className="field">
                      <label>
                        <span>CLI Engine</span>
                        {drafts.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => applyProviderToAll(selectedDraft.provider)}
                          >
                            <Wand2 size={11} /> Apply &ldquo;{selectedDraft.provider}&rdquo; to all {drafts.length} agents
                          </button>
                        )}
                      </label>
                      <div className="provider-grid">
                        {sortedProviders.map((p) => {
                          const active = selectedDraft.provider === p.id;
                          const installed = p.id === 'custom' || !!detectedClis[p.id];
                          return (
                            <button
                              key={p.id}
                              type="button"
                              className={`provider-card ${active ? 'active' : ''} ${
                                !installed ? 'unavailable' : ''
                              }`}
                              onClick={() => {
                                setUserPickedProvider(true);
                                updateSelected((d) => ({ ...d, provider: p.id }));
                              }}
                              title={detectedClis[p.id] || p.hint}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  width: '100%',
                                  gap: 4,
                                }}
                              >
                                <strong style={{ fontSize: 12 }}>{p.label}</strong>
                                {installed ? (
                                  <span className="cli-ready-tag">
                                    <span className="cli-dot" style={{ width: 6, height: 6 }} />
                                    Ready
                                  </span>
                                ) : (
                                  <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                                    missing
                                  </span>
                                )}
                              </div>
                              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                {p.binary}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Identity & Memory */}
                    <div className="form-grid">
                      <div className="field">
                        <label>Agent Name</label>
                        <input
                          className="input"
                          value={selectedDraft.name}
                          onChange={(e) => updateSelected((d) => ({ ...d, name: e.target.value }))}
                        />
                      </div>
                      <div className="field">
                        <label>Role (preset or custom)</label>
                        <input
                          className="input"
                          value={selectedDraft.role}
                          onChange={(e) => updateSelected((d) => ({ ...d, role: e.target.value }))}
                        />
                      </div>
                      <div className="field">
                        <label>Model Override (optional)</label>
                        <input
                          className="input"
                          placeholder="Leave blank for CLI default"
                          value={selectedDraft.model}
                          onChange={(e) => updateSelected((d) => ({ ...d, model: e.target.value }))}
                        />
                      </div>
                      <div className="field">
                        <label>Memory Mode</label>
                        <select
                          className="select"
                          value={selectedDraft.memoryMode}
                          onChange={(e) =>
                            updateSelected((d) => ({ ...d, memoryMode: e.target.value as MemoryMode }))
                          }
                        >
                          <option value="read-write">Read &amp; Write (Full)</option>
                          <option value="read">Read Only</option>
                          <option value="write">Write Only</option>
                          <option value="off">Off</option>
                        </select>
                      </div>
                    </div>

                    <div className="field">
                      <label>Accent Color</label>
                      <div className="swatch-row">
                        {AGENT_COLOR_SWATCHES.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`swatch-dot ${selectedDraft.color === c ? 'active' : ''}`}
                            style={{ background: c }}
                            onClick={() => updateSelected((d) => ({ ...d, color: c }))}
                            title={c}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="form-grid">
                      <div
                        className="toggle-row"
                        onClick={() =>
                          updateSelected((d) => {
                            const next = !d.coordinator;
                            return {
                              ...d,
                              coordinator: next,
                              capabilities: next
                                ? Array.from(new Set([...d.capabilities, 'spawn_agents', 'coordinator']))
                                : d.capabilities,
                            };
                          })
                        }
                      >
                        <div>
                          <div className="toggle-row-title">Orchestrator / Lead CLI</div>
                          <div className="toggle-sub">Injects native `natero` MCP tools &amp; `natero-ctl` to control sibling agents</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={selectedDraft.coordinator}
                          className={`switch-btn ${selectedDraft.coordinator ? 'on' : ''}`}
                        >
                          <span className="switch-thumb" />
                        </button>
                      </div>

                      <div
                        className="toggle-row"
                        onClick={() =>
                          updateSelected((d) => ({ ...d, launchImmediately: !d.launchImmediately }))
                        }
                      >
                        <div>
                          <div className="toggle-row-title">Open CLI Immediately</div>
                          <div className="toggle-sub">Auto-start live PTY when opening workspace</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={selectedDraft.launchImmediately}
                          className={`switch-btn ${selectedDraft.launchImmediately ? 'on' : ''}`}
                        >
                          <span className="switch-thumb" />
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {configTab === 'prompt' && (
                  <div className="field" style={{ flex: 1 }}>
                    <label>
                      <span>Custom System Prompt (∞ No Character Limit)</span>
                      <span className="mono tabular" style={{ fontSize: 11 }}>
                        {selectedDraft.systemPrompt.length.toLocaleString()} chars
                      </span>
                    </label>
                    <textarea
                      className="textarea mono"
                      style={{ flex: 1, minHeight: 320 }}
                      placeholder="Write any custom instructions, coding conventions, playbooks, or orchestration rules for this agent..."
                      value={selectedDraft.systemPrompt}
                      onChange={(e) =>
                        updateSelected((d) => ({ ...d, systemPrompt: e.target.value }))
                      }
                    />
                  </div>
                )}

                {configTab === 'capacities' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="panel-card" style={{ padding: 13 }}>
                      <div className="panel-title-row">
                        <span className="panel-title" style={{ fontSize: 12.5 }}>
                          <InfinityIcon size={14} color="var(--accent)" />
                          Active Capabilities ({selectedDraft.capabilities.length})
                        </span>
                        <span className="unlimited-pill">Unlimited Caps</span>
                      </div>
                      <div className="chip-wrap">
                        {BUILTIN_CAPABILITIES.map((c) => {
                          const on = selectedDraft.capabilities.includes(c);
                          return (
                            <button
                              key={c}
                              type="button"
                              className={`cap-chip ${on ? 'active' : ''}`}
                              onClick={() =>
                                updateSelected((d) => ({
                                  ...d,
                                  capabilities: on
                                    ? d.capabilities.filter((x) => x !== c)
                                    : [...d.capabilities, c],
                                }))
                              }
                            >
                              {on && <Check size={11} />}
                              {c}
                            </button>
                          );
                        })}
                        {selectedDraft.capabilities
                          .filter((c) => !BUILTIN_CAPABILITIES.includes(c))
                          .map((c) => (
                            <button
                              key={c}
                              type="button"
                              className="cap-chip active"
                              onClick={() =>
                                updateSelected((d) => ({
                                  ...d,
                                  capabilities: d.capabilities.filter((x) => x !== c),
                                }))
                              }
                            >
                              {c} <X size={11} />
                            </button>
                          ))}
                      </div>
                      <div className="inline-add">
                        <input
                          className="input"
                          placeholder="Add custom capacity (e.g. docker, k8s, postgres)..."
                          value={customCap}
                          onChange={(e) => setCustomCap(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const t = customCap.trim();
                              if (t && !selectedDraft.capabilities.includes(t)) {
                                updateSelected((d) => ({
                                  ...d,
                                  capabilities: [...d.capabilities, t],
                                }));
                              }
                              setCustomCap('');
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            const t = customCap.trim();
                            if (t && !selectedDraft.capabilities.includes(t)) {
                              updateSelected((d) => ({
                                ...d,
                                capabilities: [...d.capabilities, t],
                              }));
                            }
                            setCustomCap('');
                          }}
                        >
                          <Plus size={12} /> Add
                        </button>
                      </div>
                    </div>
                    <p style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      You can further fine-tune Skills, Toolkits, Connections, Environment Variables, and custom CLI flags any time inside <strong>Agent Studio</strong>.
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <footer className="wizard-footer">
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Terminal size={14} color="var(--accent)" />
            <input
              className="input"
              placeholder="Optional first message for Lead CLI on launch (leave blank to open interactive prompt immediately)..."
              value={initialTask}
              onChange={(e) => setInitialTask(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="mini-chip tabular">
              {drafts.length} {drafts.length === 1 ? 'agent' : 'agents'} · {autoLaunchCount} auto-launch
            </span>
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={drafts.length === 0}
              onClick={handleLaunch}
            >
              <Play size={13} /> Launch Live CLI
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
