import { getRoleAvatarUrl } from '../utils/roleAvatar';
import React, { useMemo, useState } from 'react';
import { ModelInput } from './ModelInput';
import { useGuide } from '../utils/useGuide';
import {
  ArrowRight,
  Brain,
  Check,
  Cpu,
  Crown,
  Download,
  Eye,
  History,
  Infinity as InfinityIcon,
  Plus,
  RotateCcw,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AGENT_COLOR_SWATCHES,
  Agent,
  AgentScopeAccess,
  AgentScopeWing,
  BUILTIN_CAPABILITIES,
  MemoryMode,
  MemoryNote,
  PROVIDER_PRESETS,
  ROLE_PRESETS,
  bestDetectedAiProvider,
  buildEffectivePromptPreview,
} from '../types';

type StudioTab = 'general' | 'prompt' | 'memory' | 'capacities';

interface Props {
  agent: Agent;
  sharedMemory: MemoryNote[];
  detectedClis: Record<string, string | null>;
  excludeAgentsDir?: boolean;
  onToggleExcludeAgentsDir?: (next: boolean) => void;
  onSyncManifest?: () => void;
  onImportManifest?: () => void;
  onImportRoles?: () => void;
  onUpdate: (updater: (a: Agent) => Agent) => void;
  onOpenConsole: () => void;
  onOpenMemoryVault: () => void;
  onNotify: (msg: string) => void;
}

const NATERO_TOOL_PRESETS: Record<string, string[]> = {
  'read-only': ['agents_list', 'context_get', 'memory_list', 'tasks_list', 'tasks_update', 'tasks_handoff', 'worktree_status', 'mail_send', 'mail_list', 'blueprint_preview'],
  'scoped-ic': ['agents_list', 'context_get', 'memory_list', 'memory_save', 'tasks_list', 'tasks_move', 'tasks_update', 'tasks_handoff', 'worktree_status', 'mail_send', 'mail_list'],
  coordinator: [
    'agents_list', 'agents_create', 'agents_update', 'agents_delegate', 'agents_send', 'agents_output', 'agents_stop',
    'context_get', 'memory_list', 'memory_save', 'tasks_list', 'tasks_add', 'tasks_move', 'tasks_update', 'tasks_handoff', 'worktree_status',
    'mail_send', 'mail_list', 'blueprint_preview', 'blueprint_propose',
  ],
};

const MEMORY_MODES: { id: MemoryMode; title: string; desc: string }[] = [
  { id: 'read-write', title: 'Read & Write', desc: 'Inject memory + save learnings' },
  { id: 'read', title: 'Read Only', desc: 'Inject memory, no writes' },
  { id: 'write', title: 'Write Only', desc: 'Save learnings without preload' },
  { id: 'off', title: 'Off', desc: 'Stateless session' },
];

export const AgentStudio: React.FC<Props> = ({
  agent,
  sharedMemory,
  detectedClis,
  excludeAgentsDir = true,
  onToggleExcludeAgentsDir,
  onSyncManifest,
  onImportManifest,
  onImportRoles,
  onUpdate,
  onOpenConsole,
  onOpenMemoryVault,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<StudioTab>('general');
  const [customCap, setCustomCap] = useState('');
  const [customSkill, setCustomSkill] = useState('');
  const [customToolkit, setCustomToolkit] = useState('');
  const [customConn, setCustomConn] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const [quickNoteKey, setQuickNoteKey] = useState('');
  const [quickNoteContent, setQuickNoteContent] = useState('');

  const [envText, setEnvText] = useState(() =>
    Object.entries(agent.env_vars || {})
      .map(([k, v]) => `${k}=${v}`)
      .join('\n')
  );
  const [cliOptsText, setCliOptsText] = useState(() => (agent.cli_options || []).join(' '));

  React.useEffect(() => {
    setEnvText(
      Object.entries(agent.env_vars || {})
        .map(([k, v]) => `${k}=${v}`)
        .join('\n')
    );
    setCliOptsText((agent.cli_options || []).join(' '));
    setShowPreview(false);
  }, [agent.id]);

  const effectivePreview = useMemo(
    () => buildEffectivePromptPreview(agent, sharedMemory),
    [agent, sharedMemory]
  );

  const sortedProviders = useMemo(() => {
    return [...PROVIDER_PRESETS].sort((a, b) => {
      const aReady = a.id !== 'custom' && !!detectedClis[a.id];
      const bReady = b.id !== 'custom' && !!detectedClis[b.id];
      if (aReady !== bReady) return aReady ? -1 : 1;
      return 0;
    });
  }, [detectedClis]);

  const toggleCapability = (cap: string) => {
    onUpdate((a) => {
      const exists = a.capacities.capabilities.includes(cap);
      return {
        ...a,
        capacities: {
          ...a.capacities,
          capabilities: exists
            ? a.capacities.capabilities.filter((c) => c !== cap)
            : [...a.capacities.capabilities, cap],
        },
        updated_at: new Date().toISOString(),
      };
    });
  };

  const addTag = (
    field: 'capabilities' | 'skills' | 'toolkits' | 'connections',
    value: string,
    clear: () => void
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onUpdate((a) => {
      const list = a.capacities[field];
      if (list.includes(trimmed)) return a;
      return {
        ...a,
        capacities: {
          ...a.capacities,
          [field]: [...list, trimmed],
        },
        updated_at: new Date().toISOString(),
      };
    });
    clear();
  };

  const removeTag = (
    field: 'capabilities' | 'skills' | 'toolkits' | 'connections',
    value: string
  ) => {
    onUpdate((a) => ({
      ...a,
      capacities: {
        ...a.capacities,
        [field]: a.capacities[field].filter((x) => x !== value),
      },
      updated_at: new Date().toISOString(),
    }));
  };

  const handleImportPrompt = async () => {
    const res = await window.nateroAPI.importTextFile();
    if (!res) return;
    onUpdate((a) => ({
      ...a,
      custom_system_prompt: res.content,
      updated_at: new Date().toISOString(),
    }));
    onNotify(`Imported prompt (${res.content.length.toLocaleString()} chars)`);
  };

  const handleExportPrompt = async () => {
    const saved = await window.nateroAPI.exportTextFile(
      `${agent.name.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}-prompt.md`,
      agent.custom_system_prompt
    );
    if (saved) onNotify(`Exported prompt to ${saved}`);
  };

  const handleLoadRoleDefaultPrompt = () => {
    const preset = ROLE_PRESETS.find((r) => r.id === agent.role);
    if (!preset || !preset.defaultPrompt) {
      onNotify('No default template for this custom role');
      return;
    }
    onUpdate((a) => ({
      ...a,
      custom_system_prompt: preset.defaultPrompt,
      updated_at: new Date().toISOString(),
    }));
    onNotify(`Loaded default prompt for ${preset.label}`);
  };

  const handleAddPrivateNote = () => {
    if (!quickNoteKey.trim() || !quickNoteContent.trim()) return;
    const now = new Date().toISOString();
    onUpdate((a) => ({
      ...a,
      memory_notes: [
        ...a.memory_notes,
        {
          id: crypto.randomUUID(),
          key: quickNoteKey.trim(),
          content: quickNoteContent.trim(),
          tags: [],
          author_agent: a.name,
          created_at: now,
          updated_at: now,
        },
      ],
      updated_at: now,
    }));
    setQuickNoteKey('');
    setQuickNoteContent('');
    onNotify(`Added private memory note to ${agent.name}`);
  };

  const handleDeletePrivateNote = (noteId: string) => {
    onUpdate((a) => ({
      ...a,
      memory_notes: a.memory_notes.filter((n) => n.id !== noteId),
      updated_at: new Date().toISOString(),
    }));
  };

  const parseNumOrNull = (val: string): number | null => {
    const t = val.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };

  const wordCount = agent.custom_system_prompt.trim()
    ? agent.custom_system_prompt.trim().split(/\s+/).length
    : 0;
  const approxTokens = Math.ceil(agent.custom_system_prompt.length / 4);
  const providerMeta = PROVIDER_PRESETS.find((p) => p.id === agent.provider);
  const bestAiCli = bestDetectedAiProvider(detectedClis);
  const autoResumeOn = agent.auto_resume !== false;
  const [showStudioGuide, closeShowStudioGuide] = useGuide('studio');
  const [proxyProbeMsg, setProxyProbeMsg] = useState<string | null>(null);

  const bootTokens = Math.ceil(effectivePreview.length / 4);
  const liveWarnings = useMemo(() => {
    const warns: Array<{ tone: 'err' | 'warn'; text: string }> = [];
    const envJoined = Object.entries(agent.env_vars || {})
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    if (/\b(sk-|ghp_|rk_live_|EAAG|ya29\.|AIza)[A-Za-z0-9._-]{10,}/.test(`${envJoined}\n${agent.custom_system_prompt}`)) {
      warns.push({
        tone: 'err',
        text: 'Raw API key/token detected in prompt or env vars! Remove it and use env:// or keychain:// Secret Broker refs in Hub → Tools.',
      });
    }
    if (agent.provider === 'freebuff' && agent.scope?.access !== 'read-only' && !agent.scope?.noCodeEdit) {
      warns.push({
        tone: 'warn',
        text: 'Tier-C non-ZDR provider (Freebuff) has write access. Restrict allowedPaths to public/landing assets or switch to CommandCode/OpenCode.',
      });
    }
    if (bootTokens > 6000) {
      warns.push({
        tone: 'warn',
        text: `Boot prompt is ${bootTokens.toLocaleString()} tokens. Offload long SOPs to Knowledge → Obsidian Vault (Tier 3 Disk) to avoid context rot.`,
      });
    }
    return warns;
  }, [agent, bootTokens]);

  return (
    <div className="studio-shell">
      {showStudioGuide && (
        <div className="natero-orient-strip">
          <div className="natero-orient-left">
            <Sparkles size={14} />
            <span>
              Set what this agent does, which CLI and model it runs on, and what it may touch. Changes are saved as you type. A running agent picks them up after a restart.
            </span>
          </div>
          <button type="button" className="natero-orient-close" onClick={closeShowStudioGuide}>
            Hide Guide
          </button>
        </div>
      )}

      {liveWarnings.length > 0 && (
        <div className="studio-guardrail-stack">
          {liveWarnings.map((w, idx) => (
            <div key={idx} className={`studio-guardrail-alert ${w.tone}`}>
              <strong>{w.tone === 'err' ? 'Misconfiguration Blocked:' : 'Honest Risk Warning:'}</strong> {w.text}
            </div>
          ))}
        </div>
      )}

      {/* Studio Agent Header */}
      <div className="studio-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <div
            className="agent-avatar agent-avatar-photo"
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: agent.custom_color || '#fb923c',
            }}
          >
            <img
              src={getRoleAvatarUrl(agent)}
              alt={`${agent.name} (${agent.role})`}
              className="agent-avatar-img"
            />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: 15.5, letterSpacing: '-0.015em' }}>
                {agent.name}
              </span>
              {agent.coordinator && (
                <span className="unlimited-pill">
                  <Crown size={10} /> Orchestrator
                </span>
              )}
              <span className="mini-chip">{agent.role}</span>
              <span className="mini-chip accent">{providerMeta?.label || agent.provider}</span>
              <span className="unlimited-pill">
                <InfinityIcon size={10} /> {agent.capacities.unlimited ? 'Unlimited' : 'Custom Limits'}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
              Changes auto-save immediately. Restart the agent&apos;s CLI session to apply updated boot prompts or flags.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {onImportRoles && (
            <button type="button" className="btn btn-sm" onClick={onImportRoles}>
              <Upload size={13} /> Import roles from this folder
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onOpenConsole}>
            <Terminal size={13} /> Open Live CLI
          </button>
        </div>
      </div>

      {/* Organized Sub-tabs */}
      <div className="subtabs-bar">
        <button
          type="button"
          className={`subtab-btn ${subTab === 'general' ? 'active' : ''}`}
          onClick={() => setSubTab('general')}
        >
          <Cpu size={13} color={subTab === 'general' ? 'var(--accent)' : undefined} />
          General &amp; CLI
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === 'prompt' ? 'active' : ''}`}
          onClick={() => setSubTab('prompt')}
        >
          <Sparkles size={13} color={subTab === 'prompt' ? 'var(--tool-prompts)' : undefined} />
          Prompt (∞)
          <span className="mini-chip tabular">{agent.custom_system_prompt.length.toLocaleString()}c</span>
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === 'memory' ? 'active' : ''}`}
          onClick={() => setSubTab('memory')}
        >
          <Brain size={13} color={subTab === 'memory' ? 'var(--tool-memory)' : undefined} />
          Memory (∞)
          <span className="mini-chip tabular">{agent.memory_notes.length}</span>
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === 'capacities' ? 'active' : ''}`}
          onClick={() => setSubTab('capacities')}
        >
          <InfinityIcon size={13} color={subTab === 'capacities' ? 'var(--success)' : undefined} />
          Capacities (∞)
          <span className="mini-chip tabular">{agent.capacities.capabilities.length}</span>
        </button>
      </div>

      {/* TAB 1: GENERAL & CLI */}
      {subTab === 'general' && (
        <div className="studio-grid">
          <div className="panel-card full-span">
            <div className="panel-title-row">
              <div className="panel-title">
                <Cpu size={15} color="var(--accent)" />
                Division, working style and backup CLIs
              </div>
              <span className="mini-chip tabular">Starts with ~{bootTokens.toLocaleString()} tokens</span>
            </div>
            <div className="studio-failover-grid">
              <div className="field">
                <label>Division</label>
                <select aria-label="Division"
                  className="select"
                  value={agent.division || (agent.coordinator ? 'executive' : 'engineering')}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      division: e.target.value as any,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                >
                  <option value="engineering">Engineering</option>
                  <option value="business">Business</option>
                  <option value="executive">Executive (sees both)</option>
                  <option value="custom">Custom Division</option>
                </select>
              </div>
              <div className="field">
                <label>Working style</label>
                <input aria-label="Working style"
                  className="input"
                  placeholder="e.g. Concise, skeptical staff engineer; cite exact file lines"
                  value={agent.persona_notes || ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      persona_notes: e.target.value,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Local router address (OmniRoute or 9Router)</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input aria-label="Local router address (OmniRoute or 9Router)"
                    className="input mono"
                    placeholder="http://127.0.0.1:20128/v1"
                    value={agent.router_base_url ?? 'http://127.0.0.1:20128/v1'}
                    onChange={(e) =>
                      onUpdate((a) => ({
                        ...a,
                        router_base_url: e.target.value,
                        updated_at: new Date().toISOString(),
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      const url = agent.router_base_url || 'http://127.0.0.1:20128/v1';
                      const res = await (window.nateroAPI as any)?.failover?.probeProxy?.(url);
                      if (res?.ok) {
                        setProxyProbeMsg(`Connected (${res.models?.length || 0} models · ${res.latencyMs || 0}ms)`);
                        onNotify(`OmniRoute/9Router healthy at ${url}`);
                      } else {
                        setProxyProbeMsg(`Offline: ${res?.error || 'Start OmniRoute or 9Router on port 20128'}`);
                      }
                    }}
                  >
                    Probe
                  </button>
                </div>
                {proxyProbeMsg && <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{proxyProbeMsg}</span>}
              </div>
              <div className="field">
                <label>Backup CLIs, in order</label>
                <input aria-label="Backup CLIs, in order"
                  className="input mono"
                  placeholder="Any installed CLI"
                  value={
                    Array.isArray(agent.failover_combo)
                      ? agent.failover_combo.join(', ')
                      : typeof (agent.failover_combo as unknown) === 'string' && String(agent.failover_combo).trim()
                        ? String(agent.failover_combo)
                        : ''
                  }
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      failover_combo: e.target.value
                        .split(',')
                        .map((s) => s.trim().toLowerCase())
                        .filter(Boolean),
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={agent.auto_failover === true}
                    onChange={(e) =>
                      onUpdate((a) => ({ ...a, auto_failover: e.target.checked, updated_at: new Date().toISOString() }))
                    }
                  />
                  Switch by itself when the quota runs out
                </label>
                <small className="field-hint">
                  The next CLI gets the last lines of the screen and the project context. It uses its default model. Freebuff is skipped unless the agent only handles public data.
                </small>
              </div>
            </div>
          </div>

          <div className="panel-card full-span">
            <div className="panel-title-row">
              <div className="panel-title">
                <Terminal size={15} color="var(--accent)" />
                CLI
              </div>
              <span className="mono opc-chart-sub">
                {detectedClis[agent.provider] || providerMeta?.binary || agent.provider}
              </span>
            </div>

            {agent.provider === 'shell' && bestAiCli && (
              <div className="shell-upgrade-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={14} color="var(--accent)" />
                  <span>
                    Currently set to plain <code className="mono">bash</code> shell. Switch to{' '}
                    <strong>{bestAiCli.label}</strong> for interactive AI &amp; MCP orchestration.
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    onUpdate((a) => ({
                      ...a,
                      provider: bestAiCli.id,
                      updated_at: new Date().toISOString(),
                    }));
                    onNotify(`Switched ${agent.name} to ${bestAiCli.label}`);
                  }}
                >
                  Switch to {bestAiCli.label} <ArrowRight size={12} />
                </button>
              </div>
            )}

            <div className="provider-grid">
              {sortedProviders.map((p) => {
                const active = agent.provider === p.id;
                const installed = p.id === 'custom' || !!detectedClis[p.id];
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`provider-card ${active ? 'active' : ''} ${
                      !installed ? 'unavailable' : ''
                    }`}
                    onClick={() =>
                      onUpdate((a) => ({
                        ...a,
                        provider: p.id,
                        updated_at: new Date().toISOString(),
                      }))
                    }
                    title={detectedClis[p.id] || p.hint}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '100%',
                      }}
                    >
                      <strong style={{ fontSize: 12 }}>{p.label}</strong>
                      {installed ? (
                        <span className="cli-dot" role="img" aria-label="Installed" title="Installed" style={{ width: 7, height: 7, flexShrink: 0 }} />
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Not found</span>
                      )}
                    </div>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {p.binary}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-title">
              <Cpu size={15} color="var(--accent)" />
              Identity &amp; Appearance
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Agent Name</label>
                <input aria-label="Agent Name"
                  className="input"
                  value={agent.name}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      name: e.target.value,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Role (preset or custom)</label>
                <input aria-label="Role (preset or custom)"
                  className="input"
                  list="studio-role-presets"
                  value={agent.role}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      role: e.target.value,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
                <datalist id="studio-role-presets">
                  {ROLE_PRESETS.map((r) => (
                    <option key={r.id} value={r.id} />
                  ))}
                </datalist>
              </div>
              <div className="field">
                <label>Group / Squad</label>
                <input aria-label="Group / Squad"
                  className="input"
                  placeholder="e.g. Engineering, Research"
                  value={agent.group || ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      group: e.target.value.trim() || null,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Hex Color</label>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input aria-label="Hex Color"
                    type="color"
                    value={agent.custom_color || '#fb923c'}
                    onChange={(e) =>
                      onUpdate((a) => ({
                        ...a,
                        custom_color: e.target.value,
                        updated_at: new Date().toISOString(),
                      }))
                    }
                    style={{
                      width: 32,
                      height: 32,
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                  <input aria-label="Hex colour value"
                    className="input mono"
                    value={agent.custom_color || '#fb923c'}
                    onChange={(e) =>
                      onUpdate((a) => ({
                        ...a,
                        custom_color: e.target.value,
                        updated_at: new Date().toISOString(),
                      }))
                    }
                  />
                </div>
              </div>
              <div className="field full">
                <label>Quick Swatches</label>
                <div className="swatch-row">
                  {AGENT_COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Use colour ${c}`}
                      aria-pressed={(agent.custom_color || '#fb923c') === c}
                      className={`swatch-dot ${(agent.custom_color || '#fb923c') === c ? 'active' : ''}`}
                      style={{ background: c }}
                      onClick={() =>
                        onUpdate((a) => ({
                          ...a,
                          custom_color: c,
                          updated_at: new Date().toISOString(),
                        }))
                      }
                    />
                  ))}
                </div>
              </div>
            </div>

            <div
              className="toggle-row"
              onClick={() =>
                onUpdate((a) => ({
                  ...a,
                  coordinator: !a.coordinator,
                  updated_at: new Date().toISOString(),
                }))
              }
            >
              <div>
                <div className="toggle-row-title">Coordinator / Orchestrator Agent</div>
                <div className="toggle-sub">
                  Injects native `natero` MCP tools &amp; natero-ctl to coordinate sibling agents
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Coordinator / Orchestrator Agent"
                aria-checked={agent.coordinator}
                className={`switch-btn ${agent.coordinator ? 'on' : ''}`}
              >
                <span className="switch-thumb" />
              </button>
            </div>

            <div
              className="toggle-row"
              onClick={() =>
                onUpdate((a) => ({
                  ...a,
                  auto_resume: a.auto_resume === false ? true : false,
                  updated_at: new Date().toISOString(),
                }))
              }
            >
              <div>
                <div className="toggle-row-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <History size={13} color="var(--tool-prompts)" />
                  Auto-Resume Previous Conversation
                </div>
                <div className="toggle-sub">
                  Automatically restores this agent&apos;s last CLI conversation on reopen (falls back cleanly if expired)
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Auto-Resume Previous Conversation"
                aria-checked={autoResumeOn}
                className={`switch-btn ${autoResumeOn ? 'on' : ''}`}
              >
                <span className="switch-thumb" />
              </button>
            </div>

            {agent.last_session_id && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border)',
                  fontSize: 11.5,
                }}
              >
                <span
                  className="mono"
                  style={{
                    color: 'var(--text-secondary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={agent.last_session_id}
                >
                  Saved session: {agent.last_session_id}
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    onUpdate((a) => ({
                      ...a,
                      last_session_id: null,
                      updated_at: new Date().toISOString(),
                    }));
                    onNotify(`Cleared saved session for ${agent.name}`);
                  }}
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="panel-card">
            <div className="panel-title">
              <Terminal size={15} color="var(--accent)" />
              Model, Flags &amp; Environment
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Model</label>
                <ModelInput
                  provider={agent.provider}
                  value={agent.model || ''}
                  onChange={(model) =>
                    onUpdate((a) => ({ ...a, model: model || null, updated_at: new Date().toISOString() }))
                  }
                />
              </div>
              <div className="field">
                <label>Reasoning Effort</label>
                <select aria-label="Reasoning Effort"
                  className="select"
                  value={agent.reasoning_effort || ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      reasoning_effort: e.target.value || null,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                >
                  <option value="">CLI Default</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="xhigh">X-High</option>
                  <option value="max">Max</option>
                  <option value="ultra">Ultra</option>
                </select>
              </div>
              <div className="field full">
                <label>Custom CLI Executable Override (optional)</label>
                <input
                  className="input mono"
                  placeholder="/usr/local/bin/my-agent-cli"
                  value={agent.cli_command || ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      cli_command: e.target.value.trim() || null,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
              </div>
              <div className="field full">
                <label>Extra CLI Flags (space-separated)</label>
                <input
                  className="input mono"
                  placeholder="--dangerously-skip-permissions --verbose"
                  value={cliOptsText}
                  onChange={(e) => {
                    setCliOptsText(e.target.value);
                    const parsed = e.target.value
                      .split(/\s+/)
                      .map((s) => s.trim())
                      .filter(Boolean);
                    onUpdate((a) => ({
                      ...a,
                      cli_options: parsed,
                      updated_at: new Date().toISOString(),
                    }));
                  }}
                />
              </div>
              <div className="field full">
                <label>Environment Variables (KEY=VALUE per line)</label>
                <textarea
                  className="textarea mono"
                  style={{ minHeight: 82 }}
                  placeholder="OPENAI_BASE_URL=http://localhost:11434/v1"
                  value={envText}
                  onChange={(e) => {
                    setEnvText(e.target.value);
                    const map: Record<string, string> = {};
                    for (const line of e.target.value.split('\n')) {
                      const idx = line.indexOf('=');
                      if (idx > 0) {
                        const k = line.slice(0, idx).trim();
                        const v = line.slice(idx + 1).trim();
                        if (k) map[k] = v;
                      }
                    }
                    onUpdate((a) => ({
                      ...a,
                      env_vars: map,
                      updated_at: new Date().toISOString(),
                    }));
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SYSTEM PROMPT (UNLIMITED) */}
      {subTab === 'prompt' && (
        <div className="panel-card">
          <div className="panel-title-row">
            <div className="panel-title">
              <Sparkles size={15} color="var(--tool-prompts)" />
              Custom System Prompt
              <span className="unlimited-pill">∞ No Character Limit</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className="mini-chip tabular">
                {agent.custom_system_prompt.length.toLocaleString()} chars ·{' '}
                {wordCount.toLocaleString()} words · ~{approxTokens.toLocaleString()} tok
              </span>
              <button type="button" className="btn btn-sm" onClick={handleImportPrompt}>
                <Upload size={12} /> Import
              </button>
              <button type="button" className="btn btn-sm" onClick={handleExportPrompt}>
                <Download size={12} /> Export
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleLoadRoleDefaultPrompt}
                title="Load role default template"
              >
                <RotateCcw size={12} /> Role Template
              </button>
              <button
                type="button"
                className={`btn btn-sm ${showPreview ? 'btn-primary' : ''}`}
                onClick={() => setShowPreview((p) => !p)}
              >
                <Eye size={12} /> {showPreview ? 'Edit' : 'Preview Boot Prompt'}
              </button>
              {agent.custom_system_prompt && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() =>
                    onUpdate((a) => ({
                      ...a,
                      custom_system_prompt: '',
                      updated_at: new Date().toISOString(),
                    }))
                  }
                >
                  <Trash2 size={12} /> Clear
                </button>
              )}
            </div>
          </div>

          <div
            className="toggle-row"
            onClick={() =>
              onUpdate((a) => ({
                ...a,
                minimal_system_prompt: !a.minimal_system_prompt,
                updated_at: new Date().toISOString(),
              }))
            }
          >
            <div>
              <div className="toggle-row-title">Raw / Minimal Boot Prompt</div>
              <div className="toggle-sub">
                When enabled, sends ONLY your exact system prompt below with zero injected role/memory wrapper
              </div>
            </div>
            <button
              type="button"
              role="switch"
                aria-label="Raw / Minimal Boot Prompt"
              aria-checked={agent.minimal_system_prompt}
              className={`switch-btn ${agent.minimal_system_prompt ? 'on' : ''}`}
            >
              <span className="switch-thumb" />
            </button>
          </div>

          {showPreview ? (
            <pre
              className="textarea prompt-editor"
              style={{ overflow: 'auto', whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}
            >
              {effectivePreview || '(Empty boot prompt)'}
            </pre>
          ) : (
            <textarea
              className="textarea prompt-editor"
              placeholder="Write an unlimited custom system prompt for this agent (supports full playbooks, coding standards, JSON schemas, and multi-file instructions with zero truncation)..."
              value={agent.custom_system_prompt}
              onChange={(e) =>
                onUpdate((a) => ({
                  ...a,
                  custom_system_prompt: e.target.value,
                  updated_at: new Date().toISOString(),
                }))
              }
            />
          )}

          <div className="scope-editor">
            <div className="panel-title" style={{ marginBottom: 8 }}>
              <Sparkles size={14} color="var(--accent)" />
              Scope &amp; Guardrails (Auto-Injected into Boot Prompt &amp; AGENTS.md)
            </div>
            <div className="form-grid">
              <div className="field">
                <label>Wing</label>
                <select aria-label="Wing"
                  className="input"
                  value={agent.scope?.wing || 'development'}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      scope: {
                        wing: e.target.value as AgentScopeWing,
                        access: a.scope?.access || 'read-write',
                        allowedPaths: a.scope?.allowedPaths || [],
                        deniedPaths: a.scope?.deniedPaths || ['.env*'],
                        rules: a.scope?.rules || [],
                        noCodeEdit: a.scope?.noCodeEdit,
                      },
                      updated_at: new Date().toISOString(),
                    }))
                  }
                >
                  <option value="executive">executive</option>
                  <option value="development">development</option>
                  <option value="qa">qa</option>
                  <option value="security">security</option>
                  <option value="growth">growth</option>
                  <option value="ops">ops</option>
                  <option value="custom">custom</option>
                </select>
              </div>
              <div className="field">
                <label>Access Mode</label>
                <select aria-label="Access Mode"
                  className="input"
                  value={agent.scope?.access || 'read-write'}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      scope: {
                        wing: a.scope?.wing || 'development',
                        access: e.target.value as AgentScopeAccess,
                        allowedPaths: a.scope?.allowedPaths || [],
                        deniedPaths: a.scope?.deniedPaths || ['.env*'],
                        rules: a.scope?.rules || [],
                        noCodeEdit: e.target.value === 'read-only',
                      },
                      updated_at: new Date().toISOString(),
                    }))
                  }
                >
                  <option value="read-only">read-only (no code edits)</option>
                  <option value="read-write">read-write</option>
                </select>
              </div>
              <div className="field">
                <label>Allowed Paths (comma-separated globs)</label>
                <input aria-label="Allowed Paths (comma-separated globs)"
                  className="input mono"
                  placeholder="desktop/src/**, docs/**"
                  value={(agent.scope?.allowedPaths || []).join(', ')}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      scope: {
                        wing: a.scope?.wing || 'development',
                        access: a.scope?.access || 'read-write',
                        allowedPaths: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                        deniedPaths: a.scope?.deniedPaths || ['.env*'],
                        rules: a.scope?.rules || [],
                        noCodeEdit: a.scope?.noCodeEdit,
                      },
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Denied Paths (comma-separated globs)</label>
                <input aria-label="Denied Paths (comma-separated globs)"
                  className="input mono"
                  placeholder=".env*, **/*.key, infra/secrets/**"
                  value={(agent.scope?.deniedPaths || []).join(', ')}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      scope: {
                        wing: a.scope?.wing || 'development',
                        access: a.scope?.access || 'read-write',
                        allowedPaths: a.scope?.allowedPaths || [],
                        deniedPaths: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                        rules: a.scope?.rules || [],
                        noCodeEdit: a.scope?.noCodeEdit,
                      },
                      updated_at: new Date().toISOString(),
                    }))
                  }
                />
              </div>
            </div>
            <div className="field" style={{ marginTop: 8 }}>
              <label>Guardrail Rules (one per line)</label>
              <textarea
                className="textarea"
                rows={3}
                placeholder="Never force-push main&#10;Ask before deleting files"
                value={(agent.scope?.rules || []).join('\n')}
                onChange={(e) =>
                  onUpdate((a) => ({
                    ...a,
                    scope: {
                      wing: a.scope?.wing || 'development',
                      access: a.scope?.access || 'read-write',
                      allowedPaths: a.scope?.allowedPaths || [],
                      deniedPaths: a.scope?.deniedPaths || ['.env*'],
                      rules: e.target.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
                      noCodeEdit: a.scope?.noCodeEdit,
                    },
                    updated_at: new Date().toISOString(),
                  }))
                }
              />
            </div>

            {/* Scoped MCP & Single-Source .natero/agents.json Manifest */}
            <div className="mcp-scope-box">
              <div className="panel-title-row" style={{ marginBottom: 8 }}>
                <div className="panel-title">
                  <Sparkles size={14} color="var(--accent)" />
                  Per-Agent Scoped MCP &amp; Canonical Manifest (<code>.natero/agents.json</code>)
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {onImportManifest && (
                    <button type="button" className="btn btn-sm" onClick={onImportManifest}>
                      <Upload size={12} /> Import Manifest
                    </button>
                  )}
                  {onSyncManifest && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={onSyncManifest}>
                      <Download size={12} /> Sync 1:1 to .agents/
                    </button>
                  )}
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label>Allowed MCP Servers (comma-separated)</label>
                  <input aria-label="Allowed MCP Servers (comma-separated)"
                    className="input mono"
                    placeholder="natero, github"
                    value={(agent.allowed_mcp_servers || ['natero']).join(', ')}
                    onChange={(e) =>
                      onUpdate((a) => ({
                        ...a,
                        allowed_mcp_servers: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                        updated_at: new Date().toISOString(),
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>Workflow SOP Path</label>
                  <input aria-label="Workflow SOP Path"
                    className="input mono"
                    placeholder={`.agents/skills/${(agent.manifest_id || agent.name || 'agent').toLowerCase().replace(/[^a-z0-9_-]+/g, '-')}/workflow.md`}
                    value={agent.workflow_path || ''}
                    onChange={(e) =>
                      onUpdate((a) => ({
                        ...a,
                        workflow_path: e.target.value.trim() || null,
                        updated_at: new Date().toISOString(),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="field" style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <label style={{ margin: 0 }}>Allowed Natero MCP Tools (Least-Privilege Allowlist)</label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {Object.entries(NATERO_TOOL_PRESETS).map(([presetKey, tools]) => (
                      <button
                        key={presetKey}
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          onUpdate((a) => ({
                            ...a,
                            allowed_natero_tools: [...tools],
                            updated_at: new Date().toISOString(),
                          }));
                          onNotify(`Applied ${presetKey} MCP tool preset (${tools.length} tools)`);
                        }}
                      >
                        {presetKey}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mcp-tool-chips">
                  {NATERO_TOOL_PRESETS.coordinator.map((toolName) => {
                    const current = agent.allowed_natero_tools && agent.allowed_natero_tools.length > 0
                      ? agent.allowed_natero_tools
                      : agent.coordinator
                        ? NATERO_TOOL_PRESETS.coordinator
                        : agent.scope?.access === 'read-only'
                          ? NATERO_TOOL_PRESETS['read-only']
                          : NATERO_TOOL_PRESETS['scoped-ic'];
                    const active = current.includes(toolName);
                    return (
                      <button
                        key={toolName}
                        type="button"
                        className={`mcp-tool-chip ${active ? 'on' : ''}`}
                        onClick={() =>
                          onUpdate((a) => {
                            const next = active ? current.filter((x) => x !== toolName) : [...current, toolName];
                            return { ...a, allowed_natero_tools: next, updated_at: new Date().toISOString() };
                          })
                        }
                      >
                        {toolName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {onToggleExcludeAgentsDir && (
                <label className="architect-mode-toggle" style={{ marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={excludeAgentsDir}
                    onChange={(e) => onToggleExcludeAgentsDir(e.target.checked)}
                  />
                  <span>Exclude canonical <code>.agents/agents/</code> &amp; <code>.agents/skills/</code> via <code>.git/info/exclude</code> (uncheck to track in Git)</span>
                </label>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MEMORY (UNLIMITED) */}
      {subTab === 'memory' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel-card">
            <div className="panel-title-row">
              <div className="panel-title">
                <Brain size={15} color="var(--tool-memory)" />
                Memory Policy
              </div>
              <button type="button" className="btn btn-sm" onClick={onOpenMemoryVault}>
                Open Full Memory Vault ({sharedMemory.length} shared · {agent.memory_notes.length} private)
              </button>
            </div>

            <div className="mode-card-grid">
              {MEMORY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`mode-card ${agent.memory_mode === m.id ? 'active' : ''}`}
                  onClick={() =>
                    onUpdate((a) => ({
                      ...a,
                      memory_mode: m.id,
                      updated_at: new Date().toISOString(),
                    }))
                  }
                >
                  <strong style={{ fontSize: 12.5 }}>{m.title}</strong>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.desc}</span>
                </button>
              ))}
            </div>

            <div
              className="toggle-row"
              onClick={() =>
                onUpdate((a) => ({
                  ...a,
                  always_memorize: !a.always_memorize,
                  updated_at: new Date().toISOString(),
                }))
              }
            >
              <div>
                <div className="toggle-row-title">Always Memorize</div>
                <div className="toggle-sub">
                  Encourage this agent to persist key decisions and discoveries across sessions
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Always Memorize"
                aria-checked={agent.always_memorize}
                className={`switch-btn ${agent.always_memorize ? 'on' : ''}`}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-title-row">
              <div className="panel-title">
                Private Notes for {agent.name}
                <span className="count-badge tabular">{agent.memory_notes.length} / ∞</span>
              </div>
            </div>

            <div className="form-grid" style={{ gridTemplateColumns: '1fr 2fr auto', alignItems: 'end' }}>
              <div className="field">
                <label>Key</label>
                <input aria-label="Key"
                  className="input"
                  placeholder="e.g. coding-style"
                  value={quickNoteKey}
                  onChange={(e) => setQuickNoteKey(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Content</label>
                <input aria-label="Content"
                  className="input"
                  placeholder="Knowledge injected into this agent's boot prompt..."
                  value={quickNoteContent}
                  onChange={(e) => setQuickNoteContent(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPrivateNote()}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={handleAddPrivateNote}>
                <Plus size={13} /> Save Note
              </button>
            </div>

            {agent.memory_notes.length === 0 ? (
              <div className="empty-state">No private notes yet for {agent.name}.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {agent.memory_notes.map((n) => (
                  <div key={n.id} className="note-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: 'var(--success)' }}>{n.key}</strong>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => handleDeletePrivateNote(n.id)}
                        title="Delete note"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{n.content}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CAPACITIES (UNLIMITED) */}
      {subTab === 'capacities' && (
        <div className="studio-grid">
          <div className="panel-card full-span">
            <div
              className="toggle-row"
              style={{
                borderColor: agent.capacities.unlimited ? 'var(--accent-border)' : undefined,
                background: agent.capacities.unlimited ? 'var(--accent-glow)' : undefined,
              }}
              onClick={() =>
                onUpdate((a) => {
                  const nextUnlimited = !a.capacities.unlimited;
                  return {
                    ...a,
                    capacities: {
                      ...a.capacities,
                      unlimited: nextUnlimited,
                      ...(nextUnlimited
                        ? {
                            max_concurrent_tasks: null,
                            max_memory_notes: null,
                            max_context_tokens: null,
                            terminal_scrollback_lines: null,
                            auto_pause_minutes: null,
                          }
                        : {}),
                    },
                    updated_at: new Date().toISOString(),
                  };
                })
              }
            >
              <div>
                <div className="toggle-row-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <InfinityIcon size={15} color="var(--accent)" />
                  No limits
                </div>
                <div className="toggle-sub">
                  Removes the caps below. Except for read-only agents, it also lets Antigravity, Claude Code, Kilo and Aider run commands and edit files without asking you. CommandCode keeps asking for commands outside its allow list.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={agent.capacities.unlimited}
                className={`switch-btn ${agent.capacities.unlimited ? 'on' : ''}`}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-title-row">
              <div className="panel-title">
                Capabilities
                <span className="count-badge tabular">{agent.capacities.capabilities.length}</span>
              </div>
            </div>
            <div className="chip-wrap">
              {BUILTIN_CAPABILITIES.map((cap) => {
                const active = agent.capacities.capabilities.includes(cap);
                return (
                  <button
                    key={cap}
                    type="button"
                    className={`cap-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleCapability(cap)}
                  >
                    {active && <Check size={11} />}
                    {cap}
                  </button>
                );
              })}
              {agent.capacities.capabilities
                .filter((c) => !BUILTIN_CAPABILITIES.includes(c))
                .map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    className="cap-chip active"
                    onClick={() => removeTag('capabilities', cap)}
                    title="Click to remove custom capability"
                  >
                    {cap} <X size={11} />
                  </button>
                ))}
            </div>
            <div className="inline-add">
              <input
                className="input"
                placeholder="Add custom capability (e.g. docker, k8s, stripe)..."
                value={customCap}
                onChange={(e) => setCustomCap(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addTag('capabilities', customCap, () => setCustomCap(''));
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => addTag('capabilities', customCap, () => setCustomCap(''))}
              >
                <Plus size={12} /> Add
              </button>
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-title">Skills, Toolkits &amp; Connections</div>

            <div className="field">
              <label>Skills ({agent.capacities.skills.length})</label>
              <div className="chip-wrap">
                {agent.capacities.skills.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="cap-chip skill active"
                    onClick={() => removeTag('skills', s)}
                  >
                    {s} <X size={11} />
                  </button>
                ))}
              </div>
              <div className="inline-add">
                <input
                  className="input"
                  placeholder="Add skill..."
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addTag('skills', customSkill, () => setCustomSkill(''));
                  }}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => addTag('skills', customSkill, () => setCustomSkill(''))}
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>

            <div className="field">
              <label>Toolkits ({agent.capacities.toolkits.length})</label>
              <div className="chip-wrap">
                {agent.capacities.toolkits.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="cap-chip toolkit active"
                    onClick={() => removeTag('toolkits', t)}
                  >
                    {t} <X size={11} />
                  </button>
                ))}
              </div>
              <div className="inline-add">
                <input
                  className="input"
                  placeholder="Add toolkit / MCP bundle..."
                  value={customToolkit}
                  onChange={(e) => setCustomToolkit(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter')
                      addTag('toolkits', customToolkit, () => setCustomToolkit(''));
                  }}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => addTag('toolkits', customToolkit, () => setCustomToolkit(''))}
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>

            <div className="field">
              <label>Connections ({agent.capacities.connections.length})</label>
              <div className="chip-wrap">
                {agent.capacities.connections.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="cap-chip conn active"
                    onClick={() => removeTag('connections', c)}
                  >
                    {c} <X size={11} />
                  </button>
                ))}
              </div>
              <div className="inline-add">
                <input
                  className="input"
                  placeholder="Add SSH / DB / API connection..."
                  value={customConn}
                  onChange={(e) => setCustomConn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addTag('connections', customConn, () => setCustomConn(''));
                  }}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => addTag('connections', customConn, () => setCustomConn(''))}
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
          </div>

          <div className="panel-card full-span">
            <div className="panel-title-row">
              <div className="panel-title">Optional Resource Ceilings</div>
              <span className="micro-label">
                {agent.capacities.unlimited
                  ? 'All ceilings bypassed (Unlimited Mode ON)'
                  : 'Custom numeric limits enabled'}
              </span>
            </div>
            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
              <div className="field">
                <label>Concurrent Tasks</label>
                <input aria-label="Concurrent Tasks"
                  className="input tabular"
                  placeholder="∞"
                  disabled={agent.capacities.unlimited}
                  value={agent.capacities.max_concurrent_tasks ?? ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      capacities: {
                        ...a.capacities,
                        max_concurrent_tasks: parseNumOrNull(e.target.value),
                      },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Context Tokens</label>
                <input aria-label="Context Tokens"
                  className="input tabular"
                  placeholder="∞"
                  disabled={agent.capacities.unlimited}
                  value={agent.capacities.max_context_tokens ?? ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      capacities: {
                        ...a.capacities,
                        max_context_tokens: parseNumOrNull(e.target.value),
                      },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Memory Notes</label>
                <input aria-label="Memory Notes"
                  className="input tabular"
                  placeholder="∞"
                  disabled={agent.capacities.unlimited}
                  value={agent.capacities.max_memory_notes ?? ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      capacities: {
                        ...a.capacities,
                        max_memory_notes: parseNumOrNull(e.target.value),
                      },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Scrollback Lines</label>
                <input aria-label="Scrollback Lines"
                  className="input tabular"
                  placeholder="∞"
                  disabled={agent.capacities.unlimited}
                  value={agent.capacities.terminal_scrollback_lines ?? ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      capacities: {
                        ...a.capacities,
                        terminal_scrollback_lines: parseNumOrNull(e.target.value),
                      },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Auto-Pause (min)</label>
                <input aria-label="Auto-Pause (min)"
                  className="input tabular"
                  placeholder="∞"
                  disabled={agent.capacities.unlimited}
                  value={agent.capacities.auto_pause_minutes ?? ''}
                  onChange={(e) =>
                    onUpdate((a) => ({
                      ...a,
                      capacities: {
                        ...a.capacities,
                        auto_pause_minutes: parseNumOrNull(e.target.value),
                      },
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
