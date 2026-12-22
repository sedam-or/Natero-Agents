import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Box,
  CheckCircle2,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  ShieldCheck,
  Terminal,
  Users,
} from 'lucide-react';
import { Agent, AgentRunStatus } from '../types';
import {
  FloorFilter,
  OFFICE_PALETTES,
  OfficeCharacter,
  OfficeThemeId,
  WAYPOINTS,
  assignWaypoint,
  createCharacters,
  pushLiveBubble,
  renderVirtualOffice,
  stepCharacters,
  triggerReportToBoss,
} from '../office/virtualOfficeRenderer';
import { getRoleAvatarUrl } from '../utils/roleAvatar';

interface Props {
  open: boolean;
  embedded?: boolean;
  roomName?: string;
  workspacePath?: string;
  agents: Agent[];
  statusByAgent: Record<string, AgentRunStatus>;
  liveSnippets?: Record<string, string>;
  onSelectAgent?: (agentId: string) => void;
  onClose?: () => void;
  onNotify?: (msg: string) => void;
}

const THEME_LIST: OfficeThemeId[] = ['coastal-glass', 'industrial-loft', 'midnight-studio'];

export const VirtualOfficePane: React.FC<Props> = ({
  open,
  embedded = false,
  roomName = 'Workspace',
  workspacePath = '',
  agents,
  statusByAgent,
  liveSnippets = {},
  onSelectAgent,
  onClose,
  onNotify,
}) => {
  const [themeId, setThemeId] = useState<OfficeThemeId>('coastal-glass');
  const [floorFilter, setFloorFilter] = useState<FloorFilter>('both');
  const [paused, setPaused] = useState(false);
  const [expandedFs, setExpandedFs] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [glbStatus, setGlbStatus] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const charsRef = useRef<OfficeCharacter[]>([]);
  const pausedRef = useRef(paused);
  const themeRef = useRef(themeId);
  const floorRef = useRef(floorFilter);
  const selectedRef = useRef<string | null>(selectedId);
  const snippetsRef = useRef<Record<string, string>>(liveSnippets);
  pausedRef.current = paused;
  themeRef.current = themeId;
  floorRef.current = floorFilter;
  selectedRef.current = selectedId;
  snippetsRef.current = liveSnippets;

  const palette = OFFICE_PALETTES[themeId];
  const liveCount = agents.filter((a) => statusByAgent[a.id] === 'running').length;
  const failedCount = agents.filter((a) => statusByAgent[a.id] === 'failed').length;
  const idleCount = Math.max(0, agents.length - liveCount - failedCount);

  // Sync character roster strictly to the real agents in the active workspace
  useEffect(() => {
    const existing = new Map(charsRef.current.map((c) => [c.id, c]));
    const fresh = createCharacters(agents, statusByAgent);
    charsRef.current = fresh.map((f) => {
      const prev = existing.get(f.id);
      if (!prev) return f;
      const changedToRunning = prev.status !== 'running' && f.status === 'running';
      if (changedToRunning) {
        assignWaypoint(prev, prev.homeWaypoint);
      }
      return { ...prev, name: f.name, role: f.role, status: f.status };
    });
  }, [agents, statusByAgent]);

  // Inject real workspace terminal output lines as live bubbles
  useEffect(() => {
    for (const c of charsRef.current) {
      const snip = liveSnippets[c.id];
      if (snip && snip.trim() && statusByAgent[c.id] === 'running') {
        pushLiveBubble(c.id, snip, 4.5);
      }
    }
  }, [liveSnippets, statusByAgent]);

  useEffect(() => {
    if (!open) return;
    if (embedded && !expandedFs) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (embedded && expandedFs) setExpandedFs(false);
        else onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, embedded, expandedFs, onClose]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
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
      const cssW = Math.max(360, Math.round(rect.width || window.innerWidth - 280));
      const cssH = Math.max(360, Math.round(rect.height || window.innerHeight - 108));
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

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedId) || agents[0] || null,
    [agents, selectedId]
  );
  const selectedChar = useMemo(
    () => (selectedAgent ? charsRef.current.find((c) => c.id === selectedAgent.id) || null : null),
    [selectedAgent, paused, floorFilter, themeId, agents.length]
  );

  if (!open) return null;

  const handleCanvasClick = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    let best: OfficeCharacter | null = null;
    let bestDist = 36;
    for (const c of charsRef.current) {
      const d = Math.hypot(c.hitX - mx, c.hitY - my);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    if (best) setSelectedId(best.id);
  };

  const sendSelectedTo = (target: 'desk' | 'meeting' | 'coffee' | 'boss') => {
    const ch = selectedChar;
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

  const isFullOverlay = !embedded || expandedFs;

  return (
    <section
      className={isFullOverlay ? 'office-fullscreen' : 'office-embedded'}
      role="region"
      aria-label={`3D Virtual Office — ${roomName}`}
    >
      <header className="office-fs-bar">
        <div className="office-fs-left">
          {!embedded && onClose && (
            <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Back to workspace">
              <ArrowLeft size={14} aria-hidden={true} /> Workspace
            </button>
          )}
          <Box size={16} color="var(--accent)" aria-hidden={true} />
          <strong className="office-fs-title">{roomName} · 3D Studio</strong>
          <span className="mini-chip live">{liveCount} live</span>
          <span className="mini-chip">{idleCount} idle</span>
          {failedCount > 0 && <span className="mini-chip warn">{failedCount} error</span>}
        </div>

        <div className="office-fs-controls">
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
          <label className="btn btn-sm" style={{ cursor: 'pointer' }} data-tip="Validate .glb Scene|Inspect custom glTF 2.0 3D scene safely before import">
            <ShieldCheck size={12} aria-hidden={true} /> .glb
            <input type="file" accept=".glb" style={{ display: 'none' }} onChange={handleGlbFile} />
          </label>
          {embedded && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setExpandedFs((v) => !v)}
              data-tip={expandedFs ? 'Exit Fullscreen|Return 3D Office into Command Center|Esc' : 'Expand Fullscreen|View 3D Office across the full window'}
            >
              {expandedFs ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              {expandedFs ? 'Dock' : 'Fullscreen'}
            </button>
          )}
        </div>
      </header>

      {glbStatus && (
        <div className={`m5-status-bar ${glbStatus.startsWith('Rejected') ? 'warn' : 'ok'}`}>
          {glbStatus.startsWith('Rejected') ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
          <span>{glbStatus}</span>
        </div>
      )}

      <div className="office-fs-body">
        <div className="office-fs-stage">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="office-fs-canvas"
            aria-label={`Interactive full-screen 2-floor virtual office (${palette.label}) synced to ${roomName}`}
          />
          {workspacePath && <div className="office-fs-path mono">{workspacePath}</div>}
        </div>

        <aside className="office-fs-sidebar" aria-label="Live workspace crew">
          <div className="office-fs-side-head">
            <Activity size={14} color="var(--accent)" aria-hidden={true} />
            <strong>Active Crew ({agents.length})</strong>
          </div>
          <div className="office-fs-roster">
            {agents.map((ag) => {
              const st = statusByAgent[ag.id] || 'idle';
              const isSel = selectedAgent?.id === ag.id;
              return (
                <button
                  key={ag.id}
                  type="button"
                  className={`office-roster-item ${isSel ? 'selected' : ''}`}
                  onClick={() => setSelectedId(ag.id)}
                >
                  <img
                    src={getRoleAvatarUrl(ag)}
                    alt={`${ag.name} mascot`}
                    className="office-roster-avatar"
                  />
                  <div className="office-roster-meta">
                    <div className="office-roster-name">{ag.name}</div>
                    <div className="office-roster-role">
                      {ag.role} · <span className={`st-${st}`}>{st}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedAgent && (
            <div className="office-fs-inspector">
              <div className="office-inspector-head">
                <img
                  src={getRoleAvatarUrl(selectedAgent)}
                  alt={`${selectedAgent.name} role mascot`}
                  className="office-inspector-avatar"
                />
                <div>
                  <strong>{selectedAgent.name}</strong>
                  <div className="office-roster-role">
                    {selectedAgent.role} · {selectedAgent.provider}
                  </div>
                </div>
              </div>
              <div className="office-inspector-snippet mono">
                {liveSnippets[selectedAgent.id] || `Status: ${statusByAgent[selectedAgent.id] || 'idle'} — waiting for next task.`}
              </div>
              <div className="office-inspector-actions">
                <button type="button" className="btn btn-sm" onClick={() => sendSelectedTo('desk')}>
                  Desk
                </button>
                <button type="button" className="btn btn-sm" onClick={() => sendSelectedTo('meeting')}>
                  <Users size={12} /> Meeting
                </button>
                <button type="button" className="btn btn-sm" onClick={() => sendSelectedTo('coffee')}>
                  <Coffee size={12} /> Break
                </button>
                {selectedChar && !selectedChar.isBoss && (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => sendSelectedTo('boss')}>
                    Report to Boss
                  </button>
                )}
                {onSelectAgent && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      onSelectAgent(selectedAgent.id);
                      if (expandedFs) setExpandedFs(false);
                      onClose?.();
                    }}
                  >
                    <Terminal size={12} /> Open Terminal
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
};
