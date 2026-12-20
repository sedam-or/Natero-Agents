import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, Box, CheckCircle2, Coffee, Pause, Play, ShieldCheck, Users, X } from 'lucide-react';
import { Agent, AgentRunStatus } from '../types';
import {
  FloorFilter,
  OFFICE_PALETTES,
  OfficeCharacter,
  OfficeThemeId,
  WAYPOINTS,
  assignWaypoint,
  createCharacters,
  renderVirtualOffice,
  stepCharacters,
  triggerReportToBoss,
} from '../office/virtualOfficeRenderer';

interface Props {
  open: boolean;
  agents: Agent[];
  statusByAgent: Record<string, AgentRunStatus>;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const THEME_LIST: OfficeThemeId[] = ['coastal-glass', 'industrial-loft', 'midnight-studio'];

export const VirtualOfficePane: React.FC<Props> = ({ open, agents, statusByAgent, onClose, onNotify }) => {
  const [themeId, setThemeId] = useState<OfficeThemeId>('coastal-glass');
  const [floorFilter, setFloorFilter] = useState<FloorFilter>('both');
  const [paused, setPaused] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [glbStatus, setGlbStatus] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const charsRef = useRef<OfficeCharacter[]>([]);
  const pausedRef = useRef(paused);
  const themeRef = useRef(themeId);
  const floorRef = useRef(floorFilter);
  const selectedRef = useRef<string | null>(selectedId);
  pausedRef.current = paused;
  themeRef.current = themeId;
  floorRef.current = floorFilter;
  selectedRef.current = selectedId;

  const palette = OFFICE_PALETTES[themeId];
  const lodLabel = agents.length <= 15 ? '60 fps · 2-Floor 3D' : agents.length <= 35 ? '45 fps · Instanced' : '30 fps · Low LOD';

  // Seed or sync character roster whenever agents/statuses change
  useEffect(() => {
    const existing = new Map(charsRef.current.map((c) => [c.id, c]));
    const fresh = createCharacters(agents, statusByAgent);
    charsRef.current = fresh.map((f) => {
      const prev = existing.get(f.id);
      return prev ? { ...prev, name: f.name, role: f.role, status: f.status } : f;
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

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (!pausedRef.current && !prefersReduced) {
        elapsed += dt;
        stepCharacters(charsRef.current, dt);
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(320, Math.round(rect.width || 920));
      const cssH = Math.max(320, Math.round(rect.height || 460));
      if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
        canvas.width = cssW * dpr;
        canvas.height = cssH * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderVirtualOffice(
        ctx,
        cssW,
        cssH,
        OFFICE_PALETTES[themeRef.current],
        charsRef.current,
        floorRef.current,
        elapsed,
        selectedRef.current
      );
      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const selectedChar = useMemo(
    () => charsRef.current.find((c) => c.id === selectedId) || null,
    [selectedId, paused, floorFilter, themeId]
  );

  if (!open) return null;

  const handleCanvasClick = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    let best: OfficeCharacter | null = null;
    let bestDist = 30;
    for (const c of charsRef.current) {
      const d = Math.hypot(c.hitX - mx, c.hitY - my);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    setSelectedId(best ? best.id : null);
  };

  const sendSelectedTo = (target: 'desk' | 'meeting' | 'coffee' | 'boss') => {
    const ch = charsRef.current.find((c) => c.id === selectedId);
    if (!ch) return;
    if (target === 'boss') {
      triggerReportToBoss(ch);
      onNotify?.(`${ch.name} heading upstairs to report to Boss...`);
      return;
    }
    if (target === 'desk') assignWaypoint(ch, ch.homeWaypoint);
    else if (target === 'meeting') assignWaypoint(ch, Math.random() < 0.5 ? WAYPOINTS.meeting1 : WAYPOINTS.meeting2);
    else assignWaypoint(ch, WAYPOINTS.coffee);
    onNotify?.(`${ch.name} walking to ${target}...`);
  };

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
    <div className="m3-backdrop" role="dialog" aria-modal="true" aria-label="2-Floor 3D Virtual Office" onClick={onClose}>
      <div className="m5-modal-card" style={{ width: 'min(1040px, 96vw)' }} onClick={(e) => e.stopPropagation()}>
        <div className="m5-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Box size={18} color="var(--accent)" aria-hidden={true} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>3D Virtual Office</h2>
            <span className="mini-chip live">{lodLabel}</span>
            <span className="mini-chip">Click any character to command</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Virtual Office">
            <X size={16} />
          </button>
        </div>

        <div className="m5-toolbar">
          <div className="m5-theme-pills" role="tablist" aria-label="Office theme">
            {THEME_LIST.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={themeId === id}
                className={`btn btn-sm ${themeId === id ? 'btn-primary' : ''}`}
                onClick={() => setThemeId(id)}
              >
                {OFFICE_PALETTES[id].label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {(['both', 'f1', 'f2'] as FloorFilter[]).map((fl) => (
              <button
                key={fl}
                type="button"
                className={`btn btn-sm ${floorFilter === fl ? 'btn-primary' : ''}`}
                onClick={() => setFloorFilter(fl)}
              >
                {fl === 'both' ? 'Both Floors' : fl === 'f1' ? 'Floor 1' : 'Floor 2'}
              </button>
            ))}
            <button type="button" className="btn btn-sm" onClick={() => setPaused((v) => !v)}>
              {paused ? <Play size={12} /> : <Pause size={12} />} {paused ? 'Resume' : 'Pause'}
            </button>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <ShieldCheck size={12} aria-hidden={true} /> .glb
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

        <div className="m5-office-stage" style={{ padding: 0 }}>
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            style={{ width: '100%', height: 480, display: 'block', cursor: 'pointer' }}
            aria-label={`Interactive 2-floor isometric virtual office (${palette.label})`}
          />
        </div>

        <div className="m5-office-foot" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <Activity size={13} color="var(--accent)" aria-hidden={true} />
            {agents.filter((a) => statusByAgent[a.id] === 'running').length} live / {agents.length} agents · A* collision pathfinding, stairwell, parking lot, sliding doors &amp; live chat bubbles
          </span>
          {selectedChar && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 12 }}>{selectedChar.name}</strong>
              <span className="mini-chip">{selectedChar.trait} · {selectedChar.role}</span>
              <button type="button" className="btn btn-sm" onClick={() => sendSelectedTo('desk')}>💻 Desk</button>
              <button type="button" className="btn btn-sm" onClick={() => sendSelectedTo('meeting')}><Users size={12} /> Meeting</button>
              <button type="button" className="btn btn-sm" onClick={() => sendSelectedTo('coffee')}><Coffee size={12} /> Coffee</button>
              {!selectedChar.isBoss && (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => sendSelectedTo('boss')}>👔 Report to Boss</button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
