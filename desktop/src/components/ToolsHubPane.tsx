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
import type { ToolLogEntry } from '../types';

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
  templateCommand?: string;
  settingNames?: string[];
  settings?: Record<string, string>;
  needs?: string;
  supportedClients?: string;
  route?: string;
  bridgeCli?: string;
  bridgeServer?: string;
  oauthClientId?: string;
  trustReads?: boolean;
  acceptedTools?: ToolSummary[];
  pendingChange?: { added: string[]; changed: string[]; removed: string[]; tools: ToolSummary[] } | null;
  toolPolicy?: Record<string, 'read' | 'ask' | 'block'>;
}

interface ToolSummary {
  name: string;
  title: string;
  description: string;
  kind: 'read' | 'write' | 'unknown';
}

type ToolsResult = { ok: boolean; error?: string; tools?: ToolRecord[]; tool?: ToolRecord; persistent?: boolean };
type ToolsBridge = Record<'configure' | 'probe' | 'accept' | 'signIn' | 'signOut' | 'saveToken', (p: Record<string, unknown>) => Promise<ToolsResult>>;
const bridge = () => (window as unknown as { nateroAPI: { tools: ToolsBridge } }).nateroAPI.tools;

const LOG_WORDS: Record<ToolLogEntry['result'], string> = {
  read: 'Read',
  done: 'Done after your yes',
  asked: 'Waiting for you',
  closed: 'Not allowed',
  failed: 'Failed, nothing ran',
  error: 'The tool reported an error',
  unknown: 'Result unknown, check it',
};

export interface ToolsHubPaneProps {
  roomId: string;
  agents: Array<{ id: string; name: string; role: string }>;
  log?: ToolLogEntry[];
  onToolEvent?: (msg: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Tools',
  business: 'Ads and business',
  creative: 'Images, video, sound',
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
  not_configured: { label: 'Not set up', tone: 'neutral' },
  setup_required: { label: 'Something is missing', tone: 'warn' },
  configuring: { label: 'Not tested', tone: 'neutral' },
  verifying: { label: 'Verifying…', tone: 'neutral' },
  connected_healthy: { label: 'Connected', tone: 'ok' },
  degraded_retry: { label: 'Not answering', tone: 'warn' },
  rate_limited: { label: 'Rate Limited', tone: 'warn' },
  auth_expired: { label: 'Sign-in needed', tone: 'warn' },
  paused_disabled: { label: 'Paused', tone: 'neutral' },
};

export function ToolsHubPane({ roomId, agents, log = [], onToolEvent }: ToolsHubPaneProps) {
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
  const [draftToken, setDraftToken] = useState('');
  const [draftWay, setDraftWay] = useState('');
  const [draftServer, setDraftServer] = useState('');
  const [draftClientId, setDraftClientId] = useState('');
  const [servers, setServers] = useState<Array<{ name: string; signIn: boolean }> | null>(null);
  const [draftSettings, setDraftSettings] = useState<Record<string, string>>({});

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
    setDraftToken('');
    setDraftWay(selectedTool.route === 'harness' ? selectedTool.bridgeCli || 'codex' : '');
    setDraftServer(selectedTool.bridgeServer || '');
    setDraftClientId(selectedTool.oauthClientId || '');
    setServers(null);
    setDraftSettings(selectedTool.settings || {});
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
        settings: draftSettings,
        route: draftWay ? 'harness' : 'gateway',
        bridgeCli: draftWay,
        bridgeServer: draftServer.trim(),
        oauthClientId: draftClientId,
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

  /** Save, then one step in the app itself: sign in, store a token or accept a changed list. */
  const runStep = async (step: 'accept' | 'signIn' | 'signOut' | 'saveToken', done: string, extra: Record<string, unknown> = {}) => {
    if (!selectedTool) return { ok: false, error: 'No tool selected' };
    if (step === 'signIn' || step === 'saveToken') {
      const saved = await handleSave();
      if (!saved.ok) return saved;
    }
    const res = await bridge()[step]({ roomId, id: selectedTool.id, ...extra });
    if (Array.isArray(res.tools)) setTools(res.tools);
    if (step === 'saveToken') setDraftToken('');
    if (!res.ok) return { ok: false, receiptTitle: selectedTool.name, error: res.error || 'That did not work' };
    const healthy = step === 'signOut' || !res.tool || res.tool.state === 'connected_healthy';
    return {
      ok: healthy,
      receiptTitle: healthy ? done : selectedTool.name,
      receiptDetail: res.persistent === false ? 'This computer has no keyring, so the token is kept only until Natero closes.' : res.tool?.lastMessage || '',
      error: healthy ? undefined : res.tool?.lastMessage,
    };
  };

  const setPolicy = async (name: string, value: string) => {
    if (!selectedTool) return;
    const res = await bridge().configure({ roomId, id: selectedTool.id, patch: { toolPolicy: { [name]: value } } });
    if (res.ok && res.tools) {
      // Saving asks for a new test; the connection itself did not change.
      const tested = await bridge().probe({ roomId, id: selectedTool.id });
      setTools(tested.tools || res.tools);
    } else pushReceipt({ status: 'error', title: 'Could not save', detail: res.error });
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
          <h2 className="tools-hub__title">Tools &amp; connections</h2>
          <p className="tools-hub__sub">
            Agents never see your sign-in or token: they ask Natero, and Natero asks you before anything is changed.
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
                  <span>{tool.route === 'harness' ? `Through ${tool.bridgeCli === 'claude' ? 'Claude Code' : 'Codex'}` : { 'remote-http': 'Online', stdio: 'On this computer', cli: 'Command line', webhook: 'Webhook' }[tool.transport]}</span>
                  <span>·</span>
                  <span>{tool.accessMode === 'read-only' ? 'Read only' : 'Changes after your yes'}</span>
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
                  <h4>What this needs</h4>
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
                  <h4>Connect and test</h4>
                  <p>{selectedTool.setupSteps[1]}</p>
                </div>
              </div>

              <div className="tool-form-grid">
                {draftTransport !== 'cli' && draftTransport !== 'webhook' && (
                  <label className="field">
                    <span className="field__label">Way in</span>
                    <select className="input" value={draftWay} onChange={(e) => (setDraftWay(e.target.value), setServers(null))}>
                      <option value="">Natero connects by itself</option>
                      <option value="codex">Through Codex, with your sign-in there</option>
                      <option value="claude">Through Claude Code, with your sign-in there</option>
                    </select>
                  </label>
                )}
                {draftWay && (
                  <div className="tool-form-row">
                    <label className="field">
                      <span className="field__label">Name of the connection in {draftWay === 'codex' ? 'Codex' : 'Claude Code'}</span>
                      <input className="input mono" list="bridge-servers" value={draftServer} onChange={(e) => setDraftServer(e.target.value)} />
                      <datalist id="bridge-servers">
                        {(servers || []).map((s) => (
                          <option key={s.name} value={s.name}>{s.signIn ? 'Sign-in needed' : 'Ready'}</option>
                        ))}
                      </datalist>
                    </label>
                    <div className="field field--end">
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        loadingLabel="Asking the CLI…"
                        onAction={async () => {
                          const res = await (window as unknown as { nateroAPI: { tools: { bridgeServers: (p: { cli: string }) => Promise<{ ok: boolean; error?: string; servers?: Array<{ name: string; signIn: boolean }> }> } } }).nateroAPI.tools.bridgeServers({ cli: draftWay });
                          if (!res.ok) return { ok: false, error: res.error };
                          setServers(res.servers || []);
                          return { ok: true, receiptTitle: `${res.servers?.length ?? 0} connections found`, receiptDetail: (res.servers || []).map((s) => s.name).join(', ') };
                        }}
                      >
                        Show what is there
                      </ActionButton>
                    </div>
                  </div>
                )}
                {!draftWay && (
                <>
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

                {draftTransport !== 'stdio' && <label className="field">
                  <span className="field__label">Address</span>
                  <input
                    type="text"
                    className="input mono"
                    placeholder="https://mcp.figma.com/mcp or https://org.atlassian.net"
                    value={draftUrl}
                    onChange={(e) => setDraftUrl(e.target.value)}
                  />
                </label>}
                {draftTransport === 'remote-http' && selectedTool.supportedClients?.includes('own') && (
                  <label className="field">
                    <span className="field__label">ID of your own app, if the provider asks for one</span>
                    <input className="input mono" value={draftClientId} onChange={(e) => setDraftClientId(e.target.value)} />
                  </label>
                )}

                {(selectedTool.settingNames || []).filter((n) => !/TOKEN|KEY|SECRET/.test(n)).map((name) => (
                  <label className="field" key={name}>
                    <span className="field__label">{name.replace(/_/g, ' ').toLowerCase()}</span>
                    <input
                      type="text"
                      className="input mono"
                      value={draftSettings[name] || ''}
                      onChange={(e) => setDraftSettings((prev) => ({ ...prev, [name]: e.target.value }))}
                    />
                  </label>
                ))}

                {(draftTransport === 'remote-http' || draftTransport === 'stdio') && (
                  <div className="tool-form-row">
                    <label className="field">
                      <span className="field__label">
                        <Lock size={11} /> {draftTransport === 'remote-http' ? 'Token, if you do not sign in' : 'Token'}
                      </span>
                      <input
                        type="password"
                        autoComplete="off"
                        className="input mono"
                        placeholder={selectedTool.secretRef ? 'Saved. Type a new one to replace it' : 'Kept encrypted on this computer'}
                        value={draftToken}
                        onChange={(e) => setDraftToken(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span className="field__label">Or where the token is kept</span>
                      <input
                        type="text"
                        className="input mono"
                        placeholder="env://JIRA_API_TOKEN or op://…"
                        value={draftSecretRef}
                        onChange={(e) => setDraftSecretRef(e.target.value)}
                      />
                    </label>
                  </div>
                )}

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

                {draftTransport !== 'stdio' && <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={draftAllowLocal}
                    onChange={(e) => setDraftAllowLocal(e.target.checked)}
                  />
                  <span>The address is on this computer</span>
                </label>}
                </>
                )}
              </div>

              {!draftWay && draftTransport === 'stdio' && (draftCmd || selectedTool.templateCommand) && (
                <p className="tool-run-note">
                  Testing starts this program on your computer: <code>{draftCmd ? `${draftCmd} ${draftArgsText}`.trim() : selectedTool.templateCommand}</code>
                </p>
              )}
              {selectedTool.supportedClients && <p className="tool-run-note">{selectedTool.supportedClients}</p>}

              <div className="tool-step__actions">
                {!draftWay && draftToken && (
                  <ActionButton variant="primary" size="sm" onAction={() => runStep('saveToken', 'Connected', { token: draftToken })}>
                    Save token and test
                  </ActionButton>
                )}
                {(draftWay || (draftTransport === 'remote-http' && !draftSecretRef && !draftToken)) && (
                  <ActionButton variant="primary" size="sm" loadingLabel="Finish in your browser…" onAction={() => runStep('signIn', 'Signed in')}>
                    {draftWay ? `Sign in through ${draftWay === 'codex' ? 'Codex' : 'Claude Code'}` : 'Sign in'}
                  </ActionButton>
                )}
                {(selectedTool.secretRef || selectedTool.state === 'connected_healthy') && draftTransport === 'remote-http' && (
                  <ActionButton variant="ghost" size="sm" onAction={() => runStep('signOut', 'Signed out')}>
                    Sign out
                  </ActionButton>
                )}
                <ActionButton
                  variant="secondary"
                  icon={<Plug size={13} />}
                  loadingLabel="Testing…"
                  successLabel="Connected"
                  onAction={handleProbe}
                >
                  Test connection
                </ActionButton>
              </div>
            </section>

            {selectedTool.pendingChange && (
              <section className="tool-step tool-step--warn" aria-label="Changed tools">
                <h4>The provider changed its tools</h4>
                <p>
                  {[
                    selectedTool.pendingChange.added.length ? `New: ${selectedTool.pendingChange.added.join(', ')}` : '',
                    selectedTool.pendingChange.changed.length ? `Changed: ${selectedTool.pendingChange.changed.join(', ')}` : '',
                  ].filter(Boolean).join('. ')}
                  . Agents cannot use these until you accept them.
                </p>
                <ul className="tool-list">
                  {selectedTool.pendingChange.tools
                    .filter((t) => [...selectedTool.pendingChange!.added, ...selectedTool.pendingChange!.changed].includes(t.name))
                    .map((t) => (
                      <li key={t.name}>
                        <div>
                          <strong>{t.title}</strong>
                          <span>{t.description}</span>
                        </div>
                      </li>
                    ))}
                </ul>
                <div className="tool-step__actions">
                  <ActionButton variant="primary" size="sm" onAction={() => runStep('accept', 'Accepted')}>
                    Accept these tools
                  </ActionButton>
                </div>
              </section>
            )}

            {(selectedTool.acceptedTools || []).length > 0 && (
              <section className="tool-step" aria-label="What agents may do">
                <h4>What agents may do</h4>
                {selectedTool.id.startsWith('custom-') && !selectedTool.trustReads && (
                  <div className="tool-run-note">
                    You added this server yourself, so even reading asks first.{' '}
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={async () => {
                        const res = await bridge().configure({ roomId, id: selectedTool.id, patch: { trustReads: true } });
                        const tested = res.ok ? await bridge().probe({ roomId, id: selectedTool.id }) : res;
                        if (tested.tools) setTools(tested.tools);
                      }}
                    >
                      Let reading run without asking
                    </button>
                  </div>
                )}
                <ul className="tool-list">
                  {selectedTool.acceptedTools!.map((t) => {
                    const policy = selectedTool.toolPolicy?.[t.name];
                    const value = policy || (t.kind === 'read' && (!selectedTool.id.startsWith('custom-') || selectedTool.trustReads) ? 'read' : 'ask');
                    return (
                      <li key={t.name}>
                        <div>
                          <strong>{t.title}</strong>
                          <span>{t.description}</span>
                        </div>
                        <select className="input" aria-label={`Rule for ${t.title}`} value={value} onChange={(e) => setPolicy(t.name, e.target.value)}>
                          {(t.kind !== 'write' || value === 'read') && <option value="read">Run without asking</option>}
                          <option value="ask">{selectedTool.accessMode === 'write-gated' ? 'Ask me each time' : 'Off while read-only'}</option>
                          <option value="block">Never</option>
                        </select>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {log.some((e) => e.tool === selectedTool.id) && (
              <section className="tool-step" aria-label="Recent use">
                <h4>Recent use</h4>
                <ul className="tool-log">
                  {log.filter((e) => e.tool === selectedTool.id).slice(-8).reverse().map((e, i) => (
                    <li key={`${e.at}-${i}`}>
                      <time dateTime={e.at}>{new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                      <span>{e.agent}</span>
                      <code>{e.action}</code>
                      <span>{LOG_WORDS[e.result] || e.result}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Step 3: Role Scoping & Daily Workflow */}
            <section className="tool-step">
              <div className="tool-step__head">
                <span className="tool-step__num">3</span>
                <div>
                  <h4>Who may use it</h4>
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
                      <ShieldCheck size={12} /> Read only
                    </button>
                    <button
                      type="button"
                      className={draftAccessMode === 'write-gated' ? 'active' : ''}
                      onClick={() => setDraftAccessMode('write-gated')}
                    >
                      <Wrench size={12} /> Changes after my yes
                    </button>
                  </div>
                </div>

                <div className="tool-scope-group">
                  <span className="field__label">Roles that may use it (none chosen = everyone)</span>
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
                  loadingLabel="Saving…"
                  successLabel="Saved"
                  onAction={handleSave}
                >
                  Save
                </ActionButton>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
