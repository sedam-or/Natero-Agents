import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Box,
  Camera,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Users,
} from 'lucide-react';
import type { Agent, AgentRunStatus } from '../types';
import type {
  OfficeAgentInput,
  OfficeCameraPreset,
  OfficeTelemetryEvent,
  ThreeOfficeHandle,
} from '../office/ThreeOfficeScene';
import type { QualityTier } from '../office/AdaptiveQualityMonitor';

interface Props {
  open: boolean;
  embedded?: boolean;
  roomName?: string;
  workspacePath?: string;
  theme?: 'light' | 'dark';
  agents: Agent[];
  statusByAgent: Record<string, AgentRunStatus>;
  liveSnippets?: Record<string, string>;
  milestonesCount?: number;
  backlogCount?: number;
  connectedToolsCount?: number;
  onSelectAgent?: (agentId: string) => void;
  onClose?: () => void;
  onNotify?: (msg: string) => void;
}

export const VirtualOfficePane: React.FC<Props> = ({
  open,
  embedded = false,
  roomName = 'Workspace',
  theme = 'dark',
  agents,
  statusByAgent,
  liveSnippets = {},
  milestonesCount = 0,
  backlogCount = 0,
  connectedToolsCount = 0,
  onSelectAgent,
  onClose,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ThreeOfficeHandle | null>(null);
  const [expandedFs, setExpandedFs] = useState(false);
  const [activePreset, setActivePreset] = useState<OfficeCameraPreset>('overview');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qualityTier, setQualityTier] = useState<QualityTier>('standard');
  const [webglFallback, setWebglFallback] = useState<boolean>(false);
  const [recentEvents, setRecentEvents] = useState<OfficeTelemetryEvent[]>([]);

  const officeAgents: OfficeAgentInput[] = useMemo(
    () =>
      agents.map((a) => {
        const st = statusByAgent[a.id];
        return {
          id: a.id,
          name: a.name,
          role: a.role,
          provider: a.provider,
          coordinator: a.coordinator,
          status:
            st === 'running'
              ? 'running'
              : st === 'failed'
              ? 'error'
              : st === 'idle' || st === 'stopped' || !st
              ? 'sleeping'
              : 'idle',
          recentLine: liveSnippets[a.id] || '',
          accentHex: a.custom_color || undefined,
        };
      }),
    [agents, statusByAgent, liveSnippets]
  );

  const liveCount = officeAgents.filter((a) => a.status === 'running').length;
  const errorCount = officeAgents.filter((a) => a.status === 'error').length;

  useEffect(() => {
    if (!open || webglFallback) return;
    const el = hostRef.current;
    if (!el) return;

    let cancelled = false;
    let handle: ThreeOfficeHandle | null = null;

    import('../office/ThreeOfficeScene')
      .then((mod) => {
        if (cancelled || !hostRef.current) return;
        try {
          handle = mod.createThreeOfficeScene(hostRef.current, {
            theme,
            onSelectAgent: (id) => {
              setSelectedId(id);
              onSelectAgent?.(id);
            },
            onQualityChange: (tier) => setQualityTier(tier),
            onContextLost: () => setWebglFallback(true),
          });
          sceneRef.current = handle;
          handle.updateAgents(officeAgents, { milestonesCount, backlogCount, connectedToolsCount });
        } catch {
          setWebglFallback(true);
        }
      })
      .catch(() => {
        if (!cancelled) setWebglFallback(true);
      });

    return () => {
      cancelled = true;
      sceneRef.current = null;
      handle?.dispose();
    };
  }, [open, webglFallback]);

  useEffect(() => {
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    sceneRef.current?.updateAgents(officeAgents, { milestonesCount, backlogCount, connectedToolsCount });
  }, [officeAgents, milestonesCount, backlogCount, connectedToolsCount]);

  // Subscribe to 100% live workspace telemetry IPC (zero hardcoded fake dialogue!)
  useEffect(() => {
    if (!open) return;
    const api = (window as unknown as {
      nateroAPI?: { onOfficeTelemetry?: (cb: (ev: OfficeTelemetryEvent) => void) => () => void };
    }).nateroAPI;
    if (!api?.onOfficeTelemetry) return;
    return api.onOfficeTelemetry((ev) => {
      setRecentEvents((prev) => [ev, ...prev].slice(0, 8));
      sceneRef.current?.pushTelemetry(ev);
    });
  }, [open]);

  useEffect(() => {
    if (!open || (embedded && !expandedFs)) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (embedded && expandedFs) setExpandedFs(false);
        else onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, embedded, expandedFs, onClose]);

  if (!open) return null;

  const applyPreset = (preset: OfficeCameraPreset) => {
    setActivePreset(preset);
    sceneRef.current?.setCameraPreset(preset, selectedId || undefined);
  };

  const containerClass =
    embedded && !expandedFs ? 'office-pane office-pane--embedded' : 'office-pane office-pane--fullscreen';

  return (
    <div className={containerClass}>
      <div className="office-pane__toolbar">
        <div className="office-pane__left">
          {!embedded && onClose && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              <ArrowLeft size={13} /> Back
            </button>
          )}
          <Box size={14} className="text-signal" />
          <span className="office-pane__title">{roomName} · 3D Telemetry Office</span>
          <span className="status-pill status-pill--ok tabular">
            <Activity size={11} /> {liveCount} live
          </span>
          <span className="status-pill status-pill--neutral tabular">
            <Users size={11} /> {agents.length} total
          </span>
          {errorCount > 0 && (
            <span className="status-pill status-pill--err tabular">
              <AlertTriangle size={11} /> {errorCount} blocked
            </span>
          )}
          {qualityTier === 'low' && (
            <span className="status-pill status-pill--warn">Adaptive Low GPU</span>
          )}
        </div>

        <div className="office-pane__controls">
          <button
            type="button"
            className={`btn btn-sm ${activePreset === 'overview' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => applyPreset('overview')}
          >
            <Camera size={12} /> Overview
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activePreset === 'floor1' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => applyPreset('floor1')}
          >
            <Layers size={12} /> Floor 1
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activePreset === 'floor2' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => applyPreset('floor2')}
          >
            <Layers size={12} /> Floor 2
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activePreset === 'follow' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => applyPreset('follow')}
            disabled={agents.length === 0}
          >
            <Eye size={12} /> Follow
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => applyPreset('reset')}
            title="Reset camera"
          >
            <RotateCcw size={12} />
          </button>
          {embedded && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setExpandedFs((v) => !v)}
              title={expandedFs ? 'Exit fullscreen' : 'Expand 3D Office'}
            >
              {expandedFs ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
        </div>
      </div>

      <div className="office-pane__viewport">
        {webglFallback ? (
          <div className="office-fallback">
            <h4>2D Spatial Fallback (WebGL Unavailable)</h4>
            <p>Your GPU/driver reported WebGL context unavailable. Live agent status remains synchronized below:</p>
            <div className="office-fallback__grid">
              {officeAgents.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="office-fallback__card"
                  onClick={() => onSelectAgent?.(a.id)}
                >
                  <strong>{a.name}</strong>
                  <span className="micro-label">{a.role}</span>
                  <span className={`status-pill status-pill--${a.status === 'running' ? 'ok' : a.status === 'error' ? 'err' : 'neutral'}`}>
                    {a.status}
                  </span>
                  {a.recentLine && <code className="mono">{a.recentLine.slice(0, 48)}</code>}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div ref={hostRef} className="office-pane__canvas-host" />
        )}

        <div className="office-pane__hint">
          Left-drag: Rotate 360° · Right-drag: Pan · Scroll: Zoom · Click agent to inspect
        </div>
      </div>

      {recentEvents.length > 0 && (
        <div className="office-pane__feed">
          <span className="micro-label">Live Telemetry</span>
          <div className="office-pane__feed-items">
            {recentEvents.slice(0, 3).map((ev) => (
              <span key={ev.id} className="office-feed-chip mono">
                <strong>{ev.agentName}</strong>: {ev.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
