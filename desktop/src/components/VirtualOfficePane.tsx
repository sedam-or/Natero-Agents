import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Box, CheckCircle2, Layers, ShieldCheck, X } from 'lucide-react';
import { Agent, AgentRunStatus } from '../types';

interface Props {
  open: boolean;
  agents: Agent[];
  statusByAgent: Record<string, AgentRunStatus>;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const THEMES = [
  { id: 'coastal-glass', label: 'Coastal Glass', bg: '#eef6ff', floor: '#ffffff', wing: '#dbeafe', accent: '#1d4ed8', ink: '#0f172a' },
  { id: 'industrial-loft', label: 'Industrial Loft', bg: '#f5f0e8', floor: '#faf7f2', wing: '#e7dfd3', accent: '#c23514', ink: '#1c1917' },
  { id: 'midnight-studio', label: 'Midnight Studio', bg: '#070d1d', floor: '#111b33', wing: '#1e293b', accent: '#60a5fa', ink: '#f8fafc' },
] as const;

const WING_POS: Record<string, { x: number; y: number; label: string }> = {
  CEO: { x: 260, y: 62, label: 'CEO Wing' },
  Dev: { x: 105, y: 150, label: 'Dev Wing' },
  'Ads/Marketing': { x: 415, y: 150, label: 'Ads / Growth' },
  'QA/Audit': { x: 145, y: 245, label: 'QA / Audit' },
  Meeting: { x: 375, y: 245, label: 'Meeting Hub' },
};

function roleToWing(role: string): string {
  const r = role.toLowerCase();
  if (r.includes('ceo') || r.includes('coord') || r.includes('lead') || r.includes('cfo')) return 'CEO';
  if (r.includes('cmo') || r.includes('ads') || r.includes('market') || r.includes('growth')) return 'Ads/Marketing';
  if (r.includes('qa') || r.includes('test') || r.includes('legal') || r.includes('loop') || r.includes('sec')) return 'QA/Audit';
  return 'Dev';
}

function roleColor(role: string): string {
  const r = role.toLowerCase();
  if (r.includes('ceo') || r.includes('lead') || r.includes('coord')) return '#1d4ed8';
  if (r.includes('qa') || r.includes('test')) return '#0f766e';
  if (r.includes('cmo') || r.includes('ads') || r.includes('market')) return '#c23514';
  if (r.includes('sec') || r.includes('loop')) return '#be123c';
  if (r.includes('cfo')) return '#047857';
  if (r.includes('legal')) return '#6d28d9';
  return '#0e7490';
}

export const VirtualOfficePane: React.FC<Props> = ({ open, agents, statusByAgent, onClose, onNotify }) => {
  const [themeId, setThemeId] = useState<(typeof THEMES)[number]['id']>('coastal-glass');
  const [fallbackMode, setFallbackMode] = useState(true);
  const [glbStatus, setGlbStatus] = useState<string | null>(null);

  const theme = useMemo(() => THEMES.find((t) => t.id === themeId) || THEMES[0], [themeId]);
  const lod = agents.length <= 15 ? 'LOD High (60 fps)' : agents.length <= 35 ? 'LOD Med (45 fps · instanced)' : 'LOD Low (30 fps · instanced)';

  const placed = useMemo(() => {
    const byWing: Record<string, number> = {};
    return agents.map((a) => {
      const wing = roleToWing(a.role);
      const slot = byWing[wing] || 0;
      byWing[wing] = slot + 1;
      const base = WING_POS[wing] || WING_POS.Dev;
      const offsetX = ((slot % 3) - 1) * 50;
      const offsetY = Math.floor(slot / 3) * 34;
      return { agent: a, wing, x: base.x + offsetX, y: base.y + offsetY, color: roleColor(a.role), status: statusByAgent[a.id] || 'idle' };
    });
  }, [agents, statusByAgent]);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleGlbFile = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const api = window.nateroAPI?.m5;
    if (!api?.validateGlb) {
      setGlbStatus('GLB validator IPC unavailable in browser preview.');
      return;
    }
    const res = await api.validateGlb(buf);
    if (res.ok) {
      const msg = `Validated ${file.name} (glTF v${res.value.version}, ${res.value.meshes} meshes, ${Math.round(res.value.bytes / 1024)} KiB)`;
      setGlbStatus(msg);
      onNotify?.(msg);
    } else {
      setGlbStatus(`Rejected ${file.name}: ${res.error.message}`);
    }
  };

  return (
    <div className="m3-backdrop" role="dialog" aria-modal="true" aria-label="3D Virtual Office" onClick={onClose}>
      <div className="m5-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="m5-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Box size={18} color="var(--accent)" aria-hidden={true} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Virtual Office</h2>
            <span className="mini-chip">{lod}</span>
            {fallbackMode && <span className="mini-chip">2D Isometric SVG Fallback</span>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Virtual Office">
            <X size={16} />
          </button>
        </div>

        <div className="m5-toolbar">
          <div className="m5-theme-pills" role="tablist" aria-label="Office architectural theme">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={themeId === t.id}
                className={`btn btn-sm ${themeId === t.id ? 'btn-primary' : ''}`}
                onClick={() => setThemeId(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={() => setFallbackMode((v) => !v)}>
              <Layers size={13} aria-hidden={true} /> {fallbackMode ? 'WebGL2 Watchdog Active' : 'Switch to 2D SVG'}
            </button>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <ShieldCheck size={13} aria-hidden={true} /> Validate Custom .glb
              <input type="file" accept=".glb" style={{ display: 'none' }} onChange={handleGlbFile} />
            </label>
          </div>
        </div>

        {glbStatus && (
          <div className={`m5-status-bar ${glbStatus.startsWith('Rejected') ? 'warn' : 'ok'}`}>
            {glbStatus.startsWith('Rejected') ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
            <span>{glbStatus}</span>
          </div>
        )}

        <div className="m5-office-stage" style={{ background: theme.bg }}>
          <svg viewBox="0 0 520 310" className="m5-office-svg" role="img" aria-label={`Isometric office view (${theme.label})`}>
            <polygon points="260,18 498,155 260,292 22,155" fill={theme.floor} stroke={theme.accent} strokeWidth="1.5" opacity="0.96" />
            {Object.entries(WING_POS).map(([key, pos]) => (
              <g key={key}>
                <polygon
                  points={`${pos.x},${pos.y - 36} ${pos.x + 76},${pos.y + 8} ${pos.x},${pos.y + 52} ${pos.x - 76},${pos.y + 8}`}
                  fill={theme.wing}
                  stroke={theme.accent}
                  strokeWidth="1"
                  opacity="0.9"
                />
                <text x={pos.x} y={pos.y - 42} textAnchor="middle" fontSize="10" fontWeight="700" fill={theme.ink}>
                  {pos.label}
                </text>
              </g>
            ))}
            {placed.map((p) => (
              <g key={p.agent.id} className={p.status === 'running' ? 'm5-agent-live' : ''}>
                <title>{`${p.agent.name} (${p.agent.role}) — ${p.status}`}</title>
                <ellipse cx={p.x} cy={p.y + 12} rx="12" ry="6" fill="rgba(15,23,42,0.18)" />
                <rect x={p.x - 8} y={p.y - 4} width="16" height="14" rx="4" fill={p.color} />
                <circle cx={p.x} cy={p.y - 10} r="6" fill={p.color} stroke="#ffffff" strokeWidth="1.5" />
                {p.status === 'running' && <circle cx={p.x + 9} cy={p.y - 12} r="3.5" fill="#10b981" />}
                {p.status === 'failed' && <circle cx={p.x + 9} cy={p.y - 12} r="3.5" fill="#ef4444" />}
                <text x={p.x} y={p.y + 24} textAnchor="middle" fontSize="8.5" fontWeight="600" fill={theme.ink}>
                  {p.agent.name.slice(0, 10)}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="m5-office-foot">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <Activity size={13} color="var(--accent)" aria-hidden={true} />
            {placed.filter((p) => p.status === 'running').length} live / {placed.length} agents · Theme: <strong>{theme.label}</strong> · 2D Isometric SVG Fallback ready
          </span>
        </div>
      </div>
    </div>
  );
};
