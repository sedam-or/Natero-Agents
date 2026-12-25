import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Globe,
  MonitorPlay,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import {
  EnterpriseIntegrationConfig,
  QaRunnerInfo,
  QaToolInfo,
  TestRunSummary,
} from '../types';

type QaHubTab = 'runners' | 'cicd' | 'enterprise' | 'gates';

interface Props {
  open: boolean;
  roomId: string;
  workspacePath: string;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const QaRunnersDrawer: React.FC<Props> = ({
  open,
  roomId,
  workspacePath,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<QaHubTab>('runners');
  const [runners, setRunners] = useState<QaRunnerInfo[]>([]);
  const [tools, setTools] = useState<QaToolInfo[]>([]);
  const [integrations, setIntegrations] = useState<EnterpriseIntegrationConfig[]>([]);
  const [brokers, setBrokers] = useState<string[]>([]);
  const [editingIntgId, setEditingIntgId] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState('');
  const [editRef, setEditRef] = useState('');
  const [runningId, setRunningId] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<TestRunSummary | null>(null);
  const [prNumber, setPrNumber] = useState('');
  const [argoApp, setArgoApp] = useState('');
  const [cdpOptIn, setCdpOptIn] = useState(false);
  const [cdpBannerAck, setCdpBannerAck] = useState(false);
  const [cdpAccount, setCdpAccount] = useState('default');
  const [stagingPreviewed, setStagingPreviewed] = useState(false);
  const [humanApproved, setHumanApproved] = useState(false);
  const [gateResult, setGateResult] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    window.nateroAPI?.m5?.qaRunners?.().then((list) => {
      if (Array.isArray(list)) setRunners(list);
    }).catch(() => {});
    window.nateroAPI?.qa?.discover?.(workspacePath).then((res) => {
      if (res?.ok && Array.isArray(res.tools)) setTools(res.tools);
    }).catch(() => {});
    window.nateroAPI?.integrations?.list?.(roomId).then((res) => {
      if (res?.ok) {
        setIntegrations(res.integrations || []);
        setBrokers(res.brokers || []);
      }
    }).catch(() => {});

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, roomId, workspacePath, onClose]);

  if (!open) return null;

  const runAllowlisted = async (runnerId: string, options: Record<string, string> = {}) => {
    setRunningId(runnerId);
    try {
      const res = await window.nateroAPI?.qa?.run?.({ runnerId, workspacePath, options });
      if (!res?.ok) {
        onNotify?.(res?.error || `Runner ${runnerId} failed`);
      } else if (res.summary) {
        setLastSummary(res.summary);
        onNotify?.(`${runnerId}: ${res.summary.status.toUpperCase()} (${res.summary.durationMs}ms · sha256:${res.summary.sha256.slice(0, 8)})`);
      }
    } finally {
      setRunningId(null);
    }
  };

  const handleSaveIntegration = async (id: string) => {
    const res = await window.nateroAPI?.integrations?.configure?.({
      roomId,
      id,
      patch: { baseUrl: editUrl.trim(), secretRef: editRef.trim(), enabled: true },
    });
    if (!res?.ok) {
      onNotify?.(res?.error || 'Configuration rejected');
      return;
    }
    if (res.integrations) setIntegrations(res.integrations);
    setEditingIntgId(null);
    onNotify?.(`Configured ${id} (zero raw secret stored)`);
  };

  const handleProbe = async (id: string) => {
    const res = await window.nateroAPI?.integrations?.probe?.({ roomId, id });
    if (!res?.ok) {
      onNotify?.(res?.error || 'Probe failed');
      return;
    }
    if (res.integrations) setIntegrations(res.integrations);
    onNotify?.(`${id} -> ${res.integration?.state || 'probed'}: ${res.integration?.lastMessage || ''}`);
  };

  const checkCdp = async () => {
    const res = await window.nateroAPI?.m5?.authorizeCdp?.({
      optIn: cdpOptIn,
      accountId: cdpAccount,
      bannerAcknowledged: cdpBannerAck,
    });
    if (!res) return;
    const msg = res.ok ? res.value.bannerText : `CDP blocked: ${res.error.message}`;
    setGateResult(msg);
    onNotify?.(msg);
  };

  const checkPublish = async () => {
    const res = await window.nateroAPI?.m5?.authorizePublish?.({
      stagingPreviewed,
      humanApproved,
      previewUrl: 'https://staging.natero.web.id',
    });
    if (!res) return;
    const msg = res.ok ? `Publish gate APPROVED (${res.value.previewUrl})` : `Publish blocked: ${res.error.message}`;
    setGateResult(msg);
    onNotify?.(msg);
  };

  return (
    <div className="m3-backdrop" role="dialog" aria-modal="true" aria-label="QA, CI & Enterprise Integrations Hub" onClick={onClose}>
      <div className="m5-modal-card" style={{ maxWidth: 860 }} onClick={(e) => e.stopPropagation()}>
        <div className="m5-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MonitorPlay size={18} color="var(--accent)" aria-hidden={true} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>QA, CI/CD &amp; Enterprise Integrations Hub</h2>
            <span className="mini-chip">Zero-Read Brokers</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close QA and Enterprise Hub">
            <X size={16} />
          </button>
        </div>

        <div className="filter-pills" style={{ marginBottom: 12 }}>
          <button type="button" className={`filter-pill ${tab === 'runners' ? 'active' : ''}`} onClick={() => setTab('runners')}>
            Runners &amp; Evidence
          </button>
          <button type="button" className={`filter-pill ${tab === 'cicd' ? 'active' : ''}`} onClick={() => setTab('cicd')}>
            CI/CD &amp; Security Probes
          </button>
          <button type="button" className={`filter-pill ${tab === 'enterprise' ? 'active' : ''}`} onClick={() => setTab('enterprise')}>
            Enterprise Apps ({integrations.length})
          </button>
          <button type="button" className={`filter-pill ${tab === 'gates' ? 'active' : ''}`} onClick={() => setTab('gates')}>
            Safety Gates
          </button>
        </div>

        {tab === 'runners' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['node-test', 'tsc', 'playwright'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={runningId !== null}
                  onClick={() => runAllowlisted(r)}
                >
                  <Play size={11} /> {runningId === r ? `Running ${r}...` : `Run ${r}`}
                </button>
              ))}
            </div>
            <div className="m5-runner-grid">
              {tools.map((t) => (
                <div key={t.id} className="m5-runner-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 12.2, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Terminal size={12} /> {t.label}
                    </span>
                    <span className={`mini-chip ${t.available ? 'live' : ''}`}>{t.available ? 'ready' : 'missing'}</span>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    {t.version || `${t.category} CLI not found in PATH`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'cicd' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="m5-gate-box">
              <strong style={{ fontSize: 12.5 }}>Read-Only CI/CD &amp; DevSecOps Probes (shell: false · prompt-injection wrapped)</strong>
              <div className="m5-gate-controls">
                <input
                  className="input"
                  style={{ width: 120 }}
                  placeholder="PR # (optional)"
                  value={prNumber}
                  onChange={(e) => setPrNumber(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={runningId !== null}
                  onClick={() => runAllowlisted('gh-pr-checks', prNumber ? { prNumber } : {})}
                >
                  <Activity size={11} /> GitHub PR Checks
                </button>
                <input
                  className="input"
                  style={{ width: 160 }}
                  placeholder="Argo CD App Name"
                  value={argoApp}
                  onChange={(e) => setArgoApp(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={runningId !== null || !argoApp.trim()}
                  onClick={() => runAllowlisted('argocd-status', { appName: argoApp.trim() })}
                >
                  <Globe size={11} /> Argo CD Status
                </button>
              </div>
              <div className="m5-gate-controls">
                {(['gitleaks', 'semgrep', 'trivy'] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className="btn btn-sm"
                    disabled={runningId !== null}
                    onClick={() => runAllowlisted(sec)}
                  >
                    <ShieldCheck size={11} /> Scan: {sec}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'enterprise' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Active Zero-Read Secret Brokers: <span className="mono">{brokers.join(', ') || '8 adapters ready'}</span>
            </div>
            <div className="ent-grid">
              {integrations.map((intg) => (
                <div key={intg.id} className="ent-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 12.5 }}>{intg.name}</strong>
                    <span className={`mini-chip ${intg.state === 'connected' ? 'live' : intg.state === 'degraded' || intg.state === 'auth_expired' ? 'warn' : ''}`}>
                      {intg.state}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {intg.lastMessage}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    Human-gated: <span className="mono">{intg.humanGatedActions.join(', ')}</span>
                  </div>
                  {editingIntgId === intg.id ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                      <input
                        className="input"
                        placeholder="https://company.atlassian.net (HTTPS only)"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                      />
                      <input
                        className="input"
                        placeholder="Broker secretRef (e.g. infisical://prod/jira or env://JIRA_TOKEN)"
                        value={editRef}
                        onChange={(e) => setEditRef(e.target.value)}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSaveIntegration(intg.id)}>
                          Save
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => setEditingIntgId(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setEditingIntgId(intg.id);
                          setEditUrl(intg.baseUrl || '');
                          setEditRef(intg.secretRef || '');
                        }}
                      >
                        Configure
                      </button>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => handleProbe(intg.id)}>
                        <RefreshCw size={11} /> Test Connection
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'gates' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="m5-runner-grid">
              {runners.map((r) => (
                <div key={r.id} className="m5-runner-item">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 12.2 }}>{r.label}</span>
                    <span className={`mini-chip ${r.available ? 'live' : ''}`}>{r.available ? 'ready' : 'missing'}</span>
                  </div>
                  <p style={{ fontSize: 11.2, color: 'var(--text-secondary)', margin: '4px 0 0' }}>{r.description}</p>
                </div>
              ))}
            </div>
            <div className="m5-gate-box">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                <ShieldAlert size={14} color="var(--accent)" aria-hidden={true} /> Opt-In Chrome CDP &amp; Preview-Before-Publish
              </div>
              <div className="m5-gate-controls">
                <label><input type="checkbox" checked={cdpOptIn} onChange={(e) => setCdpOptIn(e.target.checked)} /> Opt-in Real Chrome CDP</label>
                <label><input type="checkbox" checked={cdpBannerAck} onChange={(e) => setCdpBannerAck(e.target.checked)} /> Acknowledge banner</label>
                <input className="input" style={{ width: 110 }} value={cdpAccount} onChange={(e) => setCdpAccount(e.target.value)} aria-label="CDP account" />
                <button type="button" className="btn btn-sm" onClick={checkCdp}>Verify CDP</button>
              </div>
              <div className="m5-gate-controls">
                <label><input type="checkbox" checked={stagingPreviewed} onChange={(e) => setStagingPreviewed(e.target.checked)} /> Staging previewed</label>
                <label><input type="checkbox" checked={humanApproved} onChange={(e) => setHumanApproved(e.target.checked)} /> Explicit human approval</label>
                <button type="button" className="btn btn-sm btn-primary" onClick={checkPublish}>Verify Publish Gate</button>
              </div>
              {gateResult && (
                <div className={`m5-status-bar ${gateResult.includes('blocked') ? 'warn' : 'ok'}`}>
                  {gateResult.includes('blocked') ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
                  <span>{gateResult}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {lastSummary && (
          <div className="m5-gate-box" style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 12 }}>
                Evidence: {lastSummary.runnerId} ({lastSummary.status.toUpperCase()} · {lastSummary.durationMs}ms)
              </strong>
              <span className="mini-chip mono">sha256:{lastSummary.sha256.slice(0, 12)}</span>
            </div>
            <pre className="mono" style={{ maxHeight: 140, overflow: 'auto', fontSize: 11, margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>
              {lastSummary.excerpt || '(no output)'}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
