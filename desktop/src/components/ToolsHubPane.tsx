import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  Lock,
  Plug,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import { ActionButton, useActionReceipts } from './ActionButton';

export interface ToolRecord {
  id: string;
  name: string;
  category: string;
  transport: 'remote-http' | 'stdio' | 'cli' | 'webhook';
  baseUrl: string;
  secretRef: string;
  accessMode: 'read-only' | 'write-gated';
  roleBindings: string[];
  customCommand: string;
  customArgs: string[];
  allowLocalhostExplicit: boolean;
  state:
    | 'not_configured'
    | 'setup_required'
    | 'configuring'
    | 'verifying'
    | 'connected_healthy'
    | 'degraded_retry'
    | 'rate_limited'
    | 'auth_expired'
    | 'paused_disabled';
  retryAfterSec: number;
  discoveredToolsCount: number;
  lastProbeAt: string | null;
  lastMessage: string;
  prereqBin: string | null;
  installHint: string;
  docsUrl: string;
  setupSteps: string[];
  dailyWorkflow: string;
  humanGatedActions: string[];
}

export interface ToolsHubPaneProps {
  roomId: string;
  agents: Array<{ id: string; name: string; role: string }>;
  onToolEvent?: (msg: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Tools',
  business: 'Business & Ads MCP',
  design: 'Design & Prototyping',
  tracker: 'Issue Trackers',
  ci: 'Code & CI',
  gitops: 'GitOps & Infra',
  observability: 'Observability',
  chatops: 'ChatOps',
  knowledge: 'Knowledge',
  custom: 'Custom MCP',
};

const STATE_META: Record<ToolRecord['state'], { label: string; tone: 'ok' | 'warn' | 'err' | 'neutral' }> = {
  not_configured: { label: 'Not Configured', tone: 'neutral' },
  setup_required: { label: 'Setup Required', tone: 'warn' },
  configuring: { label: 'Saved · Unverified', tone: 'neutral' },
  verifying: { label: 'Verifying…', tone: 'neutral' },
  connected_healthy: { label: 'Connected', tone: 'ok' },
  degraded_retry: { label: 'Degraded · Retry', tone: 'warn' },
  rate_limited: { label: 'Rate Limited', tone: 'warn' },
  auth_expired: { label: 'Auth Expired', tone: 'err' },
  paused_disabled: { label: 'Paused', tone: 'neutral' },
};

export function ToolsHubPane({ roomId, agents, onToolEvent }: ToolsHubPaneProps) {
  const { pushReceipt } = useActionReceipts();
  const [tools, setTools] = useState<ToolRecord[]>([]);
  const [category, setCategory] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string>('figma');
  const [prereqResult, setPrereqResult] = useState<{
    available: boolean;
    bin: string | null;
    message: string;
    resolvedPath?: string;
    installHint?: string;
  } | null>(null);

  // Editable draft for selected tool
  const [draftUrl, setDraftUrl] = useState('');
  const [draftSecretRef, setDraftSecretRef] = useState('');
  const [draftTransport, setDraftTransport] = useState<ToolRecord['transport']>('remote-http');
  const [draftAccessMode, setDraftAccessMode] = useState<ToolRecord['accessMode']>('read-only');
  const [draftRoles, setDraftRoles] = useState<string[]>([]);
  const [draftCmd, setDraftCmd] = useState('');
  const [draftArgsText, setDraftArgsText] = useState('');
  const [draftAllowLocal, setDraftAllowLocal] = useState(false);

  // Custom MCP quick modal state
  const [addingCustom, setAddingCustom] = useState(false);
  const [newCustomName, setNewCustomName] = useState('');
  const [newCustomUrl, setNewCustomUrl] = useState('');

  const loadTools = useCallback(async () => {
    const api = (window as unknown as { nateroAPI?: { tools?: { list: (id: string) => Promise<{ ok: boolean; tools?: ToolRecord[] }> } } }).nateroAPI;
    if (!api?.tools?.list) return;
    const res = await api.tools.list(roomId);
    if (res?.ok && Array.isArray(res.tools)) {
      setTools(res.tools);
    }
  }, [roomId]);

  useEffect(() => {
    void loadTools();
  }, [loadTools]);

  const selectedTool = useMemo(
    () => tools.find((t) => t.id === selectedId) || tools[0] || null,
    [tools, selectedId]
  );

  useEffect(() => {
    if (!selectedTool) return;
    setDraftUrl(selectedTool.baseUrl || '');
    setDraftSecretRef(selectedTool.secretRef || '');
    setDraftTransport(selectedTool.transport || 'remote-http');
    setDraftAccessMode(selectedTool.accessMode || 'read-only');
    setDraftRoles(selectedTool.roleBindings || []);
    setDraftCmd(selectedTool.customCommand || '');
    setDraftArgsText((selectedTool.customArgs || []).join(' '));
    setDraftAllowLocal(Boolean(selectedTool.allowLocalhostExplicit));
    setPrereqResult(null);

    const api = (window as unknown as { nateroAPI?: { tools?: { checkPrereqs: (id: string) => Promise<{ ok: boolean; available: boolean; bin: string | null; message: string; resolvedPath?: string; installHint?: string }> } } }).nateroAPI;
    if (api?.tools?.checkPrereqs) {
      api.tools
        .checkPrereqs(selectedTool.id)
        .then((r) => {
          if (r?.ok) setPrereqResult(r);
        })
        .catch(() => {});
    }
  }, [selectedTool?.id]);

  const filteredTools = useMemo(
    () => (category === 'all' ? tools : tools.filter((t) => t.category === category)),
    [tools, category]
  );

  const uniqueRoles = useMemo(() => {
    const roles = new Set<string>(['*']);
    for (const a of agents) {
      if (a.role) roles.add(a.role);
      if (a.name) roles.add(a.name);
    }
    return [...roles];
  }, [agents]);

  const toggleRole = (role: string) => {
    setDraftRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));
  };

  const handleSave = async () => {
    if (!selectedTool) return { ok: false, error: 'No tool selected' };
    const api = (window as unknown as { nateroAPI?: { tools?: { configure: (p: Record<string, unknown>) => Promise<{ ok: boolean; error?: string; tools?: ToolRecord[]; tool?: ToolRecord }> } } }).nateroAPI;
    if (!api?.tools?.configure) return { ok: false, error: 'Tool Hub bridge unavailable' };
    const res = await api.tools.configure({
      roomId,
      id: selectedTool.id,
      patch: {
        baseUrl: draftUrl.trim(),
        secretRef: draftSecretRef.trim(),
        transport: draftTransport,
        accessMode: draftAccessMode,
        roleBindings: draftRoles,
        customCommand: draftCmd.trim(),
        customArgs: draftArgsText.trim() ? draftArgsText.trim().split(/\s+/) : [],
        allowLocalhostExplicit: draftAllowLocal,
        enabled: true,
      },
    });
    if (res?.ok && Array.isArray(res.tools)) {
      setTools(res.tools);
      onToolEvent?.(`Saved ${selectedTool.name} configuration`);
      return {
        ok: true,
        receiptTitle: `${selectedTool.name} saved`,
        receiptDetail: `Mode: ${draftAccessMode} · Roles: ${draftRoles.length || 'all'}`,
      };
    }
    return { ok: false, receiptTitle: `Cannot save ${selectedTool.name}`, error: res?.error || 'Validation failed' };
  };

  const handleProbe = async () => {
    if (!selectedTool) return { ok: false, error: 'No tool selected' };
    // Save draft first so probe tests latest settings
    const saveRes = await handleSave();
    if (!saveRes.ok) return saveRes;

    const api = (window as unknown as { nateroAPI?: { tools?: { probe: (p: Record<string, unknown>) => Promise<{ ok: boolean; error?: string; tools?: ToolRecord[]; tool?: ToolRecord }> } } }).nateroAPI;
    if (!api?.tools?.probe) return { ok: false, error: 'Probe bridge unavailable' };
    const res = await api.tools.probe({ roomId, id: selectedTool.id });
    if (res?.ok && Array.isArray(res.tools)) {
      setTools(res.tools);
      const t = res.tool;
      const healthy = t?.state === 'connected_healthy';
      onToolEvent?.(`${selectedTool.name}: ${t?.state}`);
      return {
        ok: healthy,
        receiptTitle: healthy ? `${selectedTool.name} Connected` : `${selectedTool.name}: ${t?.state || 'Check needed'}`,
        receiptDetail: t?.lastMessage || '',
        error: healthy ? undefined : t?.lastMessage || `State: ${t?.state}`,
      };
    }
    return { ok: false, error: res?.error || 'Live probe failed' };
  };

  const handleTogglePause = async () => {
    if (!selectedTool) return { ok: false, error: 'No tool selected' };
    const api = (window as unknown as { nateroAPI?: { tools?: { configure: (p: Record<string, unknown>) => Promise<{ ok: boolean; error?: string; tools?: ToolRecord[] }> } } }).nateroAPI;
    if (!api?.tools?.configure) return { ok: false, error: 'Bridge unavailable' };
    const enabling = selectedTool.state === 'paused_disabled';
    const res = await api.tools.configure({
      roomId,
      id: selectedTool.id,
      patch: { enabled: enabling },
    });
    if (res?.ok && Array.isArray(res.tools)) {
      setTools(res.tools);
      return {
        ok: true,
        receiptTitle: enabling ? `${selectedTool.name} resumed` : `${selectedTool.name} paused`,
        receiptDetail: enabling ? 'Run Test Live Connection to re-verify.' : 'Unbound cleanly from agent MCP configs.',
      };
    }
    return { ok: false, error: res?.error || 'Unable to toggle tool' };
  };

  const handleCreateCustom = async () => {
    const slug = newCustomName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!slug) return { ok: false, error: 'Enter a custom MCP name (e.g. Sentry or Postgres-RO)' };
    const id = `custom-${slug}`;
    const api = (window as unknown as { nateroAPI?: { tools?: { configure: (p: Record<string, unknown>) => Promise<{ ok: boolean; error?: string; tools?: ToolRecord[] }> } } }).nateroAPI;
    if (!api?.tools?.configure) return { ok: false, error: 'Bridge unavailable' };
    const res = await api.tools.configure({
      roomId,
      id,
      patch: {
        name: newCustomName.trim(),
        baseUrl: newCustomUrl.trim(),
        transport: 'remote-http',
        allowLocalhostExplicit: true,
        enabled: true,
      },
    });
    if (res?.ok && Array.isArray(res.tools)) {
      setTools(res.tools);
      setSelectedId(id);
      setAddingCustom(false);
      setNewCustomName('');
      setNewCustomUrl('');
      return { ok: true, receiptTitle: `Added ${newCustomName.trim()}`, receiptDetail: `ID: ${id}` };
    }
    return { ok: false, error: res?.error || 'Could not add custom MCP server' };
  };

  const connectedCount = tools.filter((t) => t.state === 'connected_healthy').length;

  return (
    <div className="tools-hub">
      <div className="tools-hub__header">
        <div>
          <h2 className="tools-hub__title">Tools &amp; Ecosystem Hub</h2>
          <p className="tools-hub__sub">
            Connect Figma, Penpot, Jira, Linear, GitHub, Argo CD, Grafana, or any MCP server in 3 guided steps. Zero raw tokens stored.
          </p>
        </div>
        <div className="tools-hub__header-right">
          <span className="status-pill status-pill--ok tabular">
            {connectedCount}/{tools.length} connected
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setAddingCustom((v) => !v)}
          >
            <Plus size={13} /> Custom MCP
          </button>
        </div>
      </div>

      {addingCustom && (
        <div className="tools-hub__custom-bar">
          <input
            type="text"
            className="input"
            placeholder="Custom MCP name (e.g. Postgres-RO, Playwright, Sentry)"
            value={newCustomName}
            onChange={(e) => setNewCustomName(e.target.value)}
          />
          <input
            type="text"
            className="input mono"
            placeholder="Endpoint URL (optional, e.g. http://127.0.0.1:8090/mcp)"
            value={newCustomUrl}
            onChange={(e) => setNewCustomUrl(e.target.value)}
          />
          <ActionButton variant="primary" size="sm" onAction={handleCreateCustom}>
            Add Server
          </ActionButton>
        </div>
      )}

      <div className="tools-hub__filters" role="tablist" aria-label="Tool categories">
        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={category === key}
            className={`filter-chip ${category === key ? 'active' : ''}`}
            onClick={() => setCategory(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="tools-hub__grid">
        <div className="tools-hub__list" role="listbox" aria-label="Available tools">
          {filteredTools.map((tool) => {
            const meta = STATE_META[tool.state] || STATE_META.not_configured;
            const active = selectedTool?.id === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                role="option"
                aria-selected={active}
                className={`tool-row ${active ? 'active' : ''}`}
                onClick={() => setSelectedId(tool.id)}
              >
                <div className="tool-row__top">
                  <span className="tool-row__name">{tool.name}</span>
                  <span className={`status-pill status-pill--${meta.tone}`}>{meta.label}</span>
                </div>
                <div className="tool-row__meta">
                  <span className="mono">{tool.transport}</span>
                  <span>·</span>
                  <span>{tool.accessMode === 'read-only' ? 'Read-Only' : 'Write-Gated'}</span>
                  {tool.roleBindings.length > 0 && (
                    <>
                      <span>·</span>
                      <span>{tool.roleBindings.length} role(s)</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {selectedTool && (
          <div className="tools-hub__detail">
            <div className="tool-detail__head">
              <div>
                <div className="tool-detail__title-row">
                  <h3>{selectedTool.name}</h3>
                  <span className={`status-pill status-pill--${STATE_META[selectedTool.state].tone}`}>
                    {STATE_META[selectedTool.state].label}
                  </span>
                </div>
                <p className="tool-detail__msg">{selectedTool.lastMessage}</p>
              </div>
              <div className="tool-detail__head-actions">
                <a
                  href={selectedTool.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  Official Docs <ExternalLink size={12} />
                </a>
                <ActionButton variant="ghost" size="sm" onAction={handleTogglePause}>
                  {selectedTool.state === 'paused_disabled' ? 'Resume' : 'Pause'}
                </ActionButton>
              </div>
            </div>

            {/* Step 1: Prerequisite Auto-Check */}
            <section className="tool-step">
              <div className="tool-step__head">
                <span className="tool-step__num">1</span>
                <div>
                  <h4>Prerequisite &amp; Local Runtime Check</h4>
                  <p>{selectedTool.setupSteps[0]}</p>
                </div>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<RefreshCw size={12} />}
                  onAction={async () => {
                    const api = (window as unknown as { nateroAPI?: { tools?: { checkPrereqs: (id: string) => Promise<{ ok: boolean; available: boolean; bin: string | null; message: string; resolvedPath?: string; installHint?: string }> } } }).nateroAPI;
                    if (!api?.tools?.checkPrereqs) return { ok: false, error: 'Bridge unavailable' };
                    const r = await api.tools.checkPrereqs(selectedTool.id);
                    if (r?.ok) {
                      setPrereqResult(r);
                      return {
                        ok: r.available,
                        receiptTitle: r.available ? 'Prerequisite ready' : `Missing '${r.bin}'`,
                        receiptDetail: r.resolvedPath || r.message,
                        error: r.available ? undefined : r.message,
                      };
                    }
                    return { ok: false, error: 'Check failed' };
                  }}
                >
                  Recheck
                </ActionButton>
              </div>
              <div className={`tool-prereq-box ${prereqResult && !prereqResult.available ? 'warn' : ''}`}>
                <div className="tool-prereq-box__status">
                  {prereqResult?.available !== false ? (
                    <CheckCircle2 size={14} className="text-ok" />
                  ) : (
                    <ShieldAlert size={14} className="text-warn" />
                  )}
                  <span>{prereqResult ? prereqResult.message : selectedTool.installHint}</span>
                </div>
                <div className="tool-prereq-box__hint">
                  <code>{selectedTool.installHint}</code>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(selectedTool.installHint).catch(() => {});
                      pushReceipt({ status: 'info', title: 'Copied setup instruction' });
                    }}
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
              </div>
            </section>

            {/* Step 2: Connect Safely (Zero-Read Secret Broker + Live Probe) */}
            <section className="tool-step">
              <div className="tool-step__head">
                <span className="tool-step__num">2</span>
                <div>
                  <h4>Connect Safely (Zero-Read Secret Broker &amp; Live Handshake)</h4>
                  <p>{selectedTool.setupSteps[1]}</p>
                </div>
              </div>

              <div className="tool-form-grid">
                <label className="field">
                  <span className="field__label">Transport</span>
                  <select
                    className="input"
                    value={draftTransport}
                    onChange={(e) => setDraftTransport(e.target.value as ToolRecord['transport'])}
                  >
                    <option value="remote-http">Remote Streamable HTTP / MCP</option>
                    <option value="stdio">Local Stdio MCP</option>
                    <option value="cli">Local CLI (e.g. gh / argocd)</option>
                    <option value="webhook">HTTPS Webhook</option>
                  </select>
                </label>

                <label className="field">
                  <span className="field__label">Endpoint URL (HTTPS or explicit localhost)</span>
                  <input
                    type="text"
                    className="input mono"
                    placeholder="https://mcp.figma.com/mcp or https://org.atlassian.net"
                    value={draftUrl}
                    onChange={(e) => setDraftUrl(e.target.value)}
                  />
                </label>

                <label className="field">
                  <span className="field__label">
                    <Lock size={11} /> Secret Broker Ref (never paste raw API keys!)
                  </span>
                  <input
                    type="text"
                    className="input mono"
                    placeholder="env://JIRA_API_TOKEN · op://Vault/Item · infisical://..."
                    value={draftSecretRef}
                    onChange={(e) => setDraftSecretRef(e.target.value)}
                  />
                </label>

                {draftTransport === 'stdio' && (
                  <div className="tool-form-row">
                    <label className="field">
                      <span className="field__label">
                        <Terminal size={11} /> Local Command
                      </span>
                      <input
                        type="text"
                        className="input mono"
                        placeholder="uvx or npx"
                        value={draftCmd}
                        onChange={(e) => setDraftCmd(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span className="field__label">Arguments</span>
                      <input
                        type="text"
                        className="input mono"
                        placeholder="mcp-atlassian"
                        value={draftArgsText}
                        onChange={(e) => setDraftArgsText(e.target.value)}
                      />
                    </label>
                  </div>
                )}

                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={draftAllowLocal}
                    onChange={(e) => setDraftAllowLocal(e.target.checked)}
                  />
                  <span>Allow explicit localhost endpoint (e.g. Penpot Plugin, local Grafana, Obsidian REST)</span>
                </label>
              </div>

              <div className="tool-step__actions">
                <ActionButton
                  variant="primary"
                  icon={<Plug size={13} />}
                  loadingLabel="Testing live handshake…"
                  successLabel="Connected"
                  onAction={handleProbe}
                >
                  Test Live Connection
                </ActionButton>
              </div>
            </section>

            {/* Step 3: Role Scoping & Daily Workflow */}
            <section className="tool-step">
              <div className="tool-step__head">
                <span className="tool-step__num">3</span>
                <div>
                  <h4>Assign Roles, Guardrails &amp; Daily Workflow</h4>
                  <p>{selectedTool.setupSteps[2]}</p>
                </div>
              </div>

              <div className="tool-scope-row">
                <div className="tool-scope-group">
                  <span className="field__label">Access Policy</span>
                  <div className="segmented">
                    <button
                      type="button"
                      className={draftAccessMode === 'read-only' ? 'active' : ''}
                      onClick={() => setDraftAccessMode('read-only')}
                    >
                      <ShieldCheck size={12} /> Read-Only Default
                    </button>
                    <button
                      type="button"
                      className={draftAccessMode === 'write-gated' ? 'active' : ''}
                      onClick={() => setDraftAccessMode('write-gated')}
                    >
                      <Wrench size={12} /> Write-Gated (Human Approval)
                    </button>
                  </div>
                </div>

                <div className="tool-scope-group">
                  <span className="field__label">Bound Agent Roles (empty = all roles)</span>
                  <div className="role-chip-wrap">
                    {uniqueRoles.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={`filter-chip ${draftRoles.includes(r) ? 'active' : ''}`}
                        onClick={() => toggleRole(r)}
                      >
                        {r === '*' ? 'All Roles' : r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {selectedTool.humanGatedActions.length > 0 && (
                <div className="tool-gated-box">
                  <span className="micro-label">Always Human-Gated Destructive Actions:</span>
                  <div className="tool-gated-chips">
                    {selectedTool.humanGatedActions.map((act) => (
                      <code key={act} className="kbd">
                        {act}
                      </code>
                    ))}
                  </div>
                </div>
              )}

              <div className="tool-workflow-card">
                <div className="tool-workflow-card__label">
                  <Layers size={13} /> Daily Workflow Example
                </div>
                <p>{selectedTool.dailyWorkflow}</p>
              </div>

              <div className="tool-step__actions">
                <ActionButton
                  variant="primary"
                  loadingLabel="Saving & syncing…"
                  successLabel="Synced to Workspace"
                  onAction={handleSave}
                >
                  Save &amp; Sync to Agents
                </ActionButton>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
