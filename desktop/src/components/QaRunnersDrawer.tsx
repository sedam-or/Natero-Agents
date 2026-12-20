import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Globe, MonitorPlay, ShieldAlert, Smartphone, Terminal, X } from 'lucide-react';
import { QaRunnerInfo } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const QaRunnersDrawer: React.FC<Props> = ({ open, onClose, onNotify }) => {
  const [runners, setRunners] = useState<QaRunnerInfo[]>([]);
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
    }).catch((err) => {
      console.warn('[natero] qaRunners unavailable:', err);
    });
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const iconFor = (id: string) => {
    if (id.includes('chrome') || id.includes('playwright') || id.includes('site')) return <Globe size={14} />;
    if (id.includes('mobile')) return <Smartphone size={14} />;
    if (id.includes('ade')) return <Terminal size={14} />;
    return <MonitorPlay size={14} />;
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
    <div className="m3-backdrop" role="dialog" aria-modal="true" aria-label="QA Runners & Preview Gates" onClick={onClose}>
      <div className="m5-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="m5-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MonitorPlay size={18} color="var(--accent)" aria-hidden={true} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>QA Runners &amp; Live Gates</h2>
            <span className="mini-chip">v0.5.0 · M5</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close QA Runners">
            <X size={16} />
          </button>
        </div>

        <div className="m5-runner-grid">
          {runners.map((r) => (
            <div key={r.id} className="m5-runner-item">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 12.5 }}>
                  {iconFor(r.id)} {r.label}
                </span>
                <span className={`mini-chip ${r.available ? 'live' : ''}`}>{r.available ? 'ready' : 'missing'}</span>
              </div>
              <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', margin: '4px 0 0' }}>{r.description}</p>
            </div>
          ))}
        </div>

        <div className="m5-gate-box">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
            <ShieldAlert size={14} color="var(--accent)" aria-hidden={true} /> Safety Gates (Opt-In Chrome CDP &amp; Preview-Before-Publish)
          </div>
          <div className="m5-gate-controls">
            <label><input type="checkbox" checked={cdpOptIn} onChange={(e) => setCdpOptIn(e.target.checked)} /> Opt-in Real Chrome CDP</label>
            <label><input type="checkbox" checked={cdpBannerAck} onChange={(e) => setCdpBannerAck(e.target.checked)} /> Acknowledge active banner</label>
            <input className="input" style={{ width: 120 }} value={cdpAccount} onChange={(e) => setCdpAccount(e.target.value)} aria-label="Isolated CDP account" />
            <button type="button" className="btn btn-sm" onClick={checkCdp}>Verify CDP Gate</button>
          </div>
          <div className="m5-gate-controls">
            <label><input type="checkbox" checked={stagingPreviewed} onChange={(e) => setStagingPreviewed(e.target.checked)} /> Staging preview verified</label>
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
    </div>
  );
};
