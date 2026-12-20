import React, { useEffect, useState } from 'react';
import { Globe, QrCode, ShieldAlert, Smartphone, X } from 'lucide-react';
import { Agent, AgentRunStatus } from '../types';

interface Props {
  open: boolean;
  workspacePath: string;
  projectName: string;
  agents: Agent[];
  statusByAgent: Record<string, AgentRunStatus>;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

type TabId = 'tailscale' | 'audit' | 'fleet';

export const M6RemoteDrawer: React.FC<Props> = ({
  open,
  workspacePath,
  projectName,
  agents,
  statusByAgent,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<TabId>('tailscale');
  const [magicHost, setMagicHost] = useState('natero-node.tailnet.ts.net');
  const [pairUri, setPairUri] = useState<string | null>(null);
  const [specText, setSpecText] = useState(
    'Checkout workflow processes customer wallet refund and triggers automated retry worker to deploy production invoice updates.'
  );
  const [auditOut, setAuditOut] = useState<{ totalFindings: number; criticalCount: number; findings: Array<{ id: string; severity: string; title: string; recommendation: string }> } | null>(null);
  const [trackers, setTrackers] = useState<Array<{ id: string; label: string; apiKind: string }>>([]);
  const [digest, setDigest] = useState<string>('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const api = window.nateroAPI?.m6;
    if (api) {
      api.trackers().then((list) => setTrackers(Array.isArray(list) ? list : [])).catch(() => {});
      api
        .lockScreenDigest({
          projectName,
          agents: agents.map((a) => ({ name: a.name, status: statusByAgent[a.id] || 'idle' })),
          pendingApprovals: 0,
          burnUsd: 0,
        })
        .then((d) => setDigest(d?.headline || ''))
        .catch(() => {});
    }
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, projectName, agents, statusByAgent]);

  if (!open) return null;

  const generatePair = async () => {
    setErrMsg(null);
    const api = window.nateroAPI?.m6;
    if (!api) return;
    const res = await api.createQrPairing({ magicDnsHost: magicHost });
    if (res.ok) {
      setPairUri(res.value.uri);
      onNotify?.('Generated 5-min one-time Tailscale QR pairing URI.');
    } else {
      setPairUri(null);
      setErrMsg(res.error.message || 'Invalid *.ts.net host.');
    }
  };

  const runLoopholeAudit = async () => {
    setErrMsg(null);
    const api = window.nateroAPI?.m6;
    if (!api) return;
    const res = await api.auditLoopholes({ specText, domain: projectName || 'workspace' });
    if (res.ok) {
      setAuditOut(res.value);
      onNotify?.(`Auditor found ${res.value.totalFindings} loophole(s) (${res.value.criticalCount} P0).`);
    } else {
      setErrMsg(res.error.message || 'Audit failed.');
    }
  };

  return (
    <div className="m3-backdrop" role="dialog" aria-modal="true" aria-label="Tailscale Remote, Android & Jira QA" onClick={onClose}>
      <div className="m5-modal-card" style={{ width: 'min(820px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m5-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Smartphone size={18} color="var(--accent)" aria-hidden={true} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Remote, Android &amp; Jira QA</h2>
            <span className="mini-chip live">M6 · Tailscale + *.ts.net</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Remote Drawer">
            <X size={16} />
          </button>
        </div>

        <div className="m5-toolbar">
          <div className="m5-theme-pills" role="tablist" aria-label="Remote & QA tabs">
            <button type="button" role="tab" aria-selected={tab === 'tailscale'} className={`btn btn-sm ${tab === 'tailscale' ? 'btn-primary' : ''}`} onClick={() => setTab('tailscale')}>
              <QrCode size={12} /> Tailscale &amp; Android
            </button>
            <button type="button" role="tab" aria-selected={tab === 'audit'} className={`btn btn-sm ${tab === 'audit' ? 'btn-primary' : ''}`} onClick={() => setTab('audit')}>
              <ShieldAlert size={12} /> Jira QA &amp; Auditor
            </button>
            <button type="button" role="tab" aria-selected={tab === 'fleet'} className={`btn btn-sm ${tab === 'fleet' ? 'btn-primary' : ''}`} onClick={() => setTab('fleet')}>
              <Globe size={12} /> Trackers &amp; Fleet
            </button>
          </div>
        </div>

        {errMsg && <div className="m5-status-bar warn">{errMsg}</div>}

        <div style={{ padding: 14, display: 'grid', gap: 12, maxHeight: '62vh', overflowY: 'auto' }}>
          {tab === 'tailscale' && (
            <>
              <div style={{ fontSize: 13 }}>
                Optional Tailscale bridge binds strictly to <code>100.64.0.0/10</code> or <code>*.ts.net</code>, defaults to <strong>Read-Only</strong>, and gates CEO write prompts behind a short-lived HMAC step-up token + Android BiometricPrompt.
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={magicHost}
                  onChange={(e) => setMagicHost(e.target.value)}
                  placeholder="node.tailnet.ts.net"
                  style={{ flex: 1, minWidth: 220, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)' }}
                />
                <button type="button" className="btn btn-primary" onClick={generatePair}>Generate One-Time QR URI</button>
              </div>
              {pairUri && (
                <div className="m5-status-bar ok" style={{ wordBreak: 'break-all' }}>
                  <code>{pairUri}</code>
                </div>
              )}
              <div style={{ fontSize: 12, opacity: 0.8 }}>
                Workspace: <code>{workspacePath}</code> · Android companion flavors: <code>direct</code> (APK) &amp; <code>play</code> (AAB) with built-in Read-Only Demo Mode.
              </div>
            </>
          )}

          {tab === 'audit' && (
            <>
              <div style={{ fontSize: 13 }}>
                <strong>Business Process &amp; Loophole Auditor (#32)</strong> + <strong>Jira Req→Code Verifier (#30/#31)</strong> — flags race conditions, IDOR, bypassable approvals, cost loops, and missing audit trails.
              </div>
              <textarea
                rows={4}
                value={specText}
                onChange={(e) => setSpecText(e.target.value)}
                style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid var(--border)', fontFamily: 'inherit', fontSize: 13 }}
              />
              <div>
                <button type="button" className="btn btn-primary" onClick={runLoopholeAudit}>Run Loophole Audit</button>
              </div>
              {auditOut && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div className="m5-status-bar warn">
                    Found {auditOut.totalFindings} loophole(s) ({auditOut.criticalCount} P0 critical) — ready to file to Backlog / Jira.
                  </div>
                  {auditOut.findings.map((f) => (
                    <div key={f.id} style={{ padding: 10, borderRadius: 10, border: '1px solid var(--border)', fontSize: 12 }}>
                      <strong>[{f.severity}] {f.title}</strong>
                      <div style={{ opacity: 0.85, marginTop: 4 }}>{f.recommendation}</div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'fleet' && (
            <>
              <div className="m5-status-bar ok">
                Lock-Screen Digest: <strong>{digest || `${agents.length} agents configured`}</strong>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Unified IssueTrackerPort ({trackers.length} adapters)</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {trackers.map((t) => (
                  <span key={t.id} className="mini-chip">{t.label} ({t.apiKind})</span>
                ))}
              </div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>
                ChatOps ready: Slack HMAC-SHA256 replay-guarded webhooks, Telegram secret token, Discord <code>/agent</code> router, per-project sanitized dev inbox, signed cross-computer handoff &amp; smart host scheduler.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
