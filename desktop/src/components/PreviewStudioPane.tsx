import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Eye,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Laptop,
  Maximize2,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Smartphone,
  SplitSquareHorizontal,
  Tablet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ActionButton } from './ActionButton';

const PdfReader = React.lazy(() => import('./PdfReader').then((m) => ({ default: m.PdfReader })));

export interface PreviewDeliverable {
  id: string;
  kind: 'photo' | 'video' | 'web' | 'pdf';
  relPath: string;
  absPath: string;
  name: string;
  ext: string;
  mimeType: string;
  sizeBytes: number;
  mtimeMs: number;
  gitStatus: string;
  worktreePath: string | null;
  roleHint: string;
  dimensions: { width: number; height: number } | null;
  svgSafety: { hasUnsafeContent: boolean; warnings: string[] } | null;
}

export interface LiveDevUrl {
  url: string;
  agentId: string;
  port: number;
}

export interface PreviewStudioPaneProps {
  roomId: string;
  workspacePath: string;
  agents: Array<{ id: string; name: string; role: string }>;
  onSendRevision: (payload: {
    deliverable: PreviewDeliverable;
    note: string;
    timestampSec?: number | null;
    viewport?: string;
    targetAgent: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onApproveDeliverable?: (deliverable: PreviewDeliverable, targetAgent: string) => Promise<{ ok: boolean; error?: string }>;
}

const VIEWPORTS = [
  { id: 'desktop', label: '1440px', width: 1440, icon: Monitor },
  { id: 'laptop', label: '1280px', width: 1280, icon: Laptop },
  { id: 'tablet', label: '768px', width: 768, icon: Tablet },
  { id: 'mobile', label: '390px', width: 390, icon: Smartphone },
] as const;

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function PreviewStudioPane({
  roomId,
  workspacePath,
  agents,
  onSendRevision,
  onApproveDeliverable,
}: PreviewStudioPaneProps) {
  const [deliverables, setDeliverables] = useState<PreviewDeliverable[]>([]);
  const [liveUrls, setLiveUrls] = useState<LiveDevUrl[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | 'photo' | 'video' | 'web' | 'pdf'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeLiveUrl, setActiveLiveUrl] = useState<string>('');

  // Loaded media content
  const [mediaDataUrl, setMediaDataUrl] = useState<string>('');
  const [mediaText, setMediaText] = useState<string>('');
  const [svgSafety, setSvgSafety] = useState<{ hasUnsafeContent: boolean; warnings: string[]; safePreviewSvg?: string } | null>(null);
  const [mediaError, setMediaError] = useState<string>('');

  // Photo controls
  const [zoom, setZoom] = useState<number>(100);
  const [backdrop, setBackdrop] = useState<'checker' | 'light' | 'dark'>('checker');
  const [showSvgSource, setShowSvgSource] = useState<boolean>(false);
  const [compareBeforeUrl, setCompareBeforeUrl] = useState<string>('');
  const [compareSplit, setCompareSplit] = useState<number>(50);
  const [compareActive, setCompareActive] = useState<boolean>(false);

  // Video controls
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoPlaying, setVideoPlaying] = useState<boolean>(false);
  const [videoSpeed, setVideoSpeed] = useState<number>(1);
  const [videoTime, setVideoTime] = useState<number>(0);

  // Web controls
  const [viewportId, setViewportId] = useState<(typeof VIEWPORTS)[number]['id']>('desktop');
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [pageUrl, setPageUrl] = useState<string>('');

  // Direct Review bar
  const [targetAgent, setTargetAgent] = useState<string>(agents[0]?.name || 'Lead');
  const [revisionNote, setRevisionNote] = useState<string>('');

  const discover = useCallback(async () => {
    const api = (window as unknown as {
      nateroAPI?: {
        preview?: {
          discover: (p: { roomId: string; workspacePath: string }) => Promise<{
            ok: boolean;
            deliverables?: PreviewDeliverable[];
            liveUrls?: LiveDevUrl[];
          }>;
        };
      };
    }).nateroAPI;
    if (!api?.preview?.discover) return { ok: false, error: 'Preview Studio bridge unavailable' };
    const res = await api.preview.discover({ roomId, workspacePath });
    if (res?.ok) {
      const items = res.deliverables || [];
      setDeliverables(items);
      setLiveUrls(res.liveUrls || []);
      if (!selectedId && items.length > 0) setSelectedId(items[0].id);
      return {
        ok: true,
        receiptTitle: 'Preview index refreshed',
        receiptDetail: `${items.length} media/web file(s) · ${(res.liveUrls || []).length} live dev server(s)`,
      };
    }
    return { ok: false, error: 'Could not scan workspace deliverables' };
  }, [roomId, workspacePath, selectedId]);

  useEffect(() => {
    void discover();
  }, [roomId, workspacePath]);

  const selected = useMemo(
    () => deliverables.find((d) => d.id === selectedId) || null,
    [deliverables, selectedId]
  );

  useEffect(() => {
    if (!selected) return;
    setActiveLiveUrl('');
    setMediaError('');
    setMediaDataUrl('');
    setMediaText('');
    setPageUrl('');
    setSvgSafety(null);
    setCompareBeforeUrl('');
    setCompareActive(false);
    setShowSvgSource(false);
    setZoom(100);
    if (selected.roleHint) setTargetAgent(selected.roleHint);

    const api = (window as unknown as {
      nateroAPI?: {
        preview?: {
          readFile: (p: { workspaceRoot: string; relPath: string }) => Promise<{
            ok: boolean;
            dataUrl?: string;
            text?: string;
            svgSafety?: { hasUnsafeContent: boolean; warnings: string[]; safePreviewSvg?: string };
            error?: string;
          }>;
          getGitHead: (p: { workspaceRoot: string; relPath: string }) => Promise<{ ok: boolean; dataUrl?: string }>;
        };
      };
    }).nateroAPI;
    if (!api?.preview?.readFile) return;

    const root = selected.worktreePath || workspacePath;
    if (selected.kind === 'web') {
      let current = true;
      window.nateroAPI.preview!.openPage({ workspaceRoot: root, relPath: selected.relPath }).then(
        (res) => current && (res.ok ? setPageUrl(res.url!) : setMediaError(res.error || 'Could not open this page')),
        (err) => current && setMediaError(String(err?.message || err))
      );
      return () => {
        current = false;
      };
    }
    // Video and PDF are streamed: no size limit, and a video can be moved forward at once.
    if (selected.kind === 'video' || selected.kind === 'pdf') {
      let current = true;
      window.nateroAPI.files.open({ workspaceRoot: root, relPath: selected.relPath }).then(
        (res) => current && (res.ok && res.url ? setMediaDataUrl(res.url) : setMediaError(res.error || 'Could not open this file')),
        (err) => current && setMediaError(String(err?.message || err))
      );
      return () => {
        current = false;
      };
    }
    api.preview
      .readFile({ workspaceRoot: root, relPath: selected.relPath })
      .then((res) => {
        if (!res?.ok) {
          setMediaError(res?.error || 'Could not load deliverable');
          return;
        }
        setMediaDataUrl(res.dataUrl || '');
        setMediaText(res.text || '');
        if (res.svgSafety) setSvgSafety(res.svgSafety);
      })
      .catch((err) => setMediaError(err instanceof Error ? err.message : 'Read error'));

    if (selected.kind === 'photo' && api.preview.getGitHead) {
      api.preview
        .getGitHead({ workspaceRoot: root, relPath: selected.relPath })
        .then((headRes) => {
          if (headRes?.ok && headRes.dataUrl) setCompareBeforeUrl(headRes.dataUrl);
        })
        .catch(() => {});
    }
  }, [selected?.id, workspacePath]);

  const filtered = useMemo(
    () => (filterKind === 'all' ? deliverables : deliverables.filter((d) => d.kind === filterKind)),
    [deliverables, filterKind]
  );

  const stepVideoFrame = (deltaFrames: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setVideoPlaying(false);
    const next = Math.max(0, Math.min(v.duration || 0, v.currentTime + deltaFrames / 30));
    v.currentTime = next;
    setVideoTime(next);
  };

  const pinVideoTimestamp = () => {
    const t = videoRef.current ? videoRef.current.currentTime : videoTime;
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = (t % 60).toFixed(2).padStart(5, '0');
    setRevisionNote((prev) => `${prev ? `${prev} ` : ''}[@${mm}:${ss}] `);
  };

  const currentViewport = VIEWPORTS.find((v) => v.id === viewportId) || VIEWPORTS[0];

  const safeSvgDataUrl = useMemo(() => {
    if (!selected || selected.ext !== '.svg') return mediaDataUrl;
    const clean = svgSafety?.safePreviewSvg || mediaText;
    if (!clean) return mediaDataUrl;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
  }, [selected, svgSafety, mediaText, mediaDataUrl]);

  return (
    <div className="preview-studio">
      <div className="preview-studio__sidebar">
        <div className="preview-studio__side-head">
          <div>
            <h3>Preview Studio</h3>
            <p className="micro-label">Photo · Video · PDF · Web</p>
          </div>
          <ActionButton variant="ghost" size="sm" icon={<RefreshCw size={13} />} onAction={discover} silent>
            Scan
          </ActionButton>
        </div>

        <div className="preview-studio__tabs" role="tablist">
          {(['all', 'photo', 'video', 'pdf', 'web'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filterKind === k}
              className={`filter-chip ${filterKind === k ? 'active' : ''}`}
              onClick={() => setFilterKind(k)}
            >
              {k === 'all' ? `All (${deliverables.length})` : k === 'pdf' ? 'PDF' : k}
            </button>
          ))}
        </div>

        {liveUrls.length > 0 && (
          <div className="preview-studio__live-group">
            <div className="micro-label">Running dev servers</div>
            {liveUrls.map((lu) => (
              <button
                key={lu.url}
                type="button"
                className={`preview-item ${activeLiveUrl === lu.url ? 'active' : ''}`}
                onClick={() => {
                  setSelectedId(null);
                  setActiveLiveUrl(lu.url);
                }}
              >
                <Globe size={13} className="text-ok" />
                <div className="preview-item__info">
                  <span className="preview-item__name mono">{lu.url}</span>
                  <span className="preview-item__meta">Port {lu.port}</span>
                </div>
              </button>
            ))}
          </div>
        )}

        <div className="preview-studio__list">
          {filtered.length === 0 ? (
            <div className="preview-empty-list">
              No images, videos or pages yet. They appear here when agents create them.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`preview-item ${selected?.id === item.id && !activeLiveUrl ? 'active' : ''}`}
                onClick={() => {
                  setActiveLiveUrl('');
                  setSelectedId(item.id);
                }}
              >
                {item.kind === 'photo' ? (
                  <ImageIcon size={14} />
                ) : item.kind === 'video' ? (
                  <Film size={14} />
                ) : item.kind === 'pdf' ? (
                  <FileText size={14} />
                ) : (
                  <Globe size={14} />
                )}
                <div className="preview-item__info">
                  <span className="preview-item__name">{item.name}</span>
                  <span className="preview-item__meta">
                    {item.roleHint} · {formatBytes(item.sizeBytes)}
                    {item.dimensions ? ` · ${item.dimensions.width}×${item.dimensions.height}` : ''}
                  </span>
                </div>
                {item.gitStatus !== 'committed' && <span className="kbd">{item.gitStatus}</span>}
              </button>
            ))
          )}
        </div>
      </div>

      <div className="preview-studio__stage-wrap">
        {/* Toolbar adapts to Photo / Video / Web */}
        <div className="preview-studio__toolbar">
          <div className="preview-studio__path mono">
            {activeLiveUrl ? activeLiveUrl : selected ? selected.relPath : 'Select a deliverable to inspect'}
          </div>

          {selected?.kind === 'photo' && (
            <div className="preview-studio__controls">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoom((z) => Math.max(25, z - 25))}>
                <ZoomOut size={13} />
              </button>
              <span className="mono tabular">{zoom}%</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoom((z) => Math.min(400, z + 25))}>
                <ZoomIn size={13} />
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoom(100)}>
                <Maximize2 size={12} /> 1:1
              </button>
              <select
                className="input input-sm"
                value={backdrop}
                onChange={(e) => setBackdrop(e.target.value as 'checker' | 'light' | 'dark')}
              >
                <option value="checker">Checkerboard</option>
                <option value="light">Light Paper</option>
                <option value="dark">Obsidian</option>
              </select>
              {compareBeforeUrl && (
                <button
                  type="button"
                  className={`btn btn-sm ${compareActive ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setCompareActive((v) => !v)}
                >
                  <SplitSquareHorizontal size={13} /> Before / After
                </button>
              )}
              {selected.ext === '.svg' && (
                <button
                  type="button"
                  className={`btn btn-sm ${showSvgSource ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setShowSvgSource((v) => !v)}
                >
                  {showSvgSource ? <Eye size={13} /> : <Code2 size={13} />} {showSvgSource ? 'Rendered' : 'SVG Source'}
                </button>
              )}
            </div>
          )}

          {selected?.kind === 'video' && (
            <div className="preview-studio__controls">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => stepVideoFrame(-1)} title="Previous frame (-1f)">
                <SkipBack size={13} /> -1f
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  if (v.paused) {
                    v.play().catch(() => {});
                    setVideoPlaying(true);
                  } else {
                    v.pause();
                    setVideoPlaying(false);
                  }
                }}
              >
                {videoPlaying ? <Pause size={13} /> : <Play size={13} />}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => stepVideoFrame(1)} title="Next frame (+1f)">
                +1f <SkipForward size={13} />
              </button>
              <select
                className="input input-sm"
                value={videoSpeed}
                onChange={(e) => {
                  const sp = Number(e.target.value);
                  setVideoSpeed(sp);
                  if (videoRef.current) videoRef.current.playbackRate = sp;
                }}
              >
                {[0.25, 0.5, 1, 1.5, 2].map((s) => (
                  <option key={s} value={s}>
                    {s}x
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn-secondary btn-sm" onClick={pinVideoTimestamp}>
                Pin Timestamp
              </button>
            </div>
          )}

          {(selected?.kind === 'web' || activeLiveUrl) && (
            <div className="preview-studio__controls">
              {VIEWPORTS.map((vp) => {
                const Icon = vp.icon;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    className={`btn btn-sm ${viewportId === vp.id ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setViewportId(vp.id)}
                  >
                    <Icon size={13} /> {vp.label}
                  </button>
                );
              })}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIframeKey((k) => k + 1)}>
                <RefreshCw size={13} />
              </button>
            </div>
          )}
        </div>

        {/* SVG XSS Safety Warning */}
        {svgSafety?.hasUnsafeContent && (
          <div className="preview-safety-banner">
            <ShieldAlert size={14} />
            <span>
              Sanitized unsafe SVG content before preview ({svgSafety.warnings.join(', ')}). Scripts &amp; event handlers are blocked.
            </span>
          </div>
        )}

        {/* Main Viewport Canvas */}
        <div className={`preview-studio__canvas preview-bg--${backdrop} ${selected?.kind === 'pdf' && !activeLiveUrl ? 'preview-studio__canvas--pdf' : ''}`}>
          {mediaError ? (
            <div className="preview-error-card">{mediaError}</div>
          ) : activeLiveUrl ? (
            <div className="preview-web-frame" style={{ width: Math.min(currentViewport.width, 1440) }}>
              <iframe
                key={iframeKey}
                src={activeLiveUrl}
                title="Live Dev Server Preview"
                sandbox="allow-scripts allow-same-origin allow-forms"
                className="preview-iframe"
              />
            </div>
          ) : !selected ? (
            <div className="preview-placeholder">
              Choose an image, a video or a page. You can approve it or ask the agent for changes.
            </div>
          ) : selected.kind === 'photo' ? (
            showSvgSource ? (
              <pre className="preview-code-box mono">{mediaText}</pre>
            ) : compareActive && compareBeforeUrl ? (
              <div className="preview-compare-wrap">
                <div className="preview-compare-box" style={{ transform: `scale(${zoom / 100})` }}>
                  <img src={compareBeforeUrl} alt="Before (HEAD)" className="preview-compare-img" />
                  <div className="preview-compare-after" style={{ clipPath: `inset(0 0 0 ${compareSplit}%)` }}>
                    <img src={safeSvgDataUrl} alt="After (Working)" className="preview-compare-img" />
                  </div>
                  <div className="preview-compare-divider" style={{ left: `${compareSplit}%` }} />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={compareSplit}
                  onChange={(e) => setCompareSplit(Number(e.target.value))}
                  className="preview-compare-slider"
                  aria-label="Before and after split position"
                />
              </div>
            ) : (
              <img
                src={safeSvgDataUrl}
                alt={selected.name}
                className="preview-photo-img"
                style={{ transform: `scale(${zoom / 100})` }}
              />
            )
          ) : selected.kind === 'pdf' ? (
            mediaDataUrl && (
              <React.Suspense fallback={<p role="status">Opening…</p>}>
                <PdfReader
                  url={mediaDataUrl}
                  name={selected.name}
                  onSend={(comments) =>
                    onSendRevision({
                      deliverable: selected,
                      note: comments.map((c) => `Page ${c.page}${c.quote ? `, "${c.quote}"` : ''}: ${c.note}`).join('\n'),
                      timestampSec: null,
                      viewport: '',
                      targetAgent,
                    })
                  }
                />
              </React.Suspense>
            )
          ) : selected.kind === 'video' ? (
            <video
              ref={videoRef}
              src={mediaDataUrl}
              controls
              className="preview-video-el"
              onPlay={() => setVideoPlaying(true)}
              onPause={() => setVideoPlaying(false)}
              onTimeUpdate={(e) => setVideoTime((e.target as HTMLVideoElement).currentTime)}
            />
          ) : (
            <div className="preview-web-frame" style={{ width: Math.min(currentViewport.width, 1440) }}>
              <iframe
                key={iframeKey}
                src={pageUrl || undefined}
                title={selected.name}
                sandbox="allow-scripts allow-same-origin allow-forms"
                className="preview-iframe"
              />
            </div>
          )}
        </div>

        {/* Direct Agent Feedback Bar */}
        {selected && (
          <div className="preview-studio__review-bar">
            <select
              className="input input-sm"
              value={targetAgent}
              onChange={(e) => setTargetAgent(e.target.value)}
              aria-label="Target agent for review"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.name}>
                  To: {a.name} ({a.role})
                </option>
              ))}
              {agents.length === 0 && <option value="Lead">To: Lead</option>}
            </select>
            <input
              type="text"
              className="input"
              placeholder="What should change?"
              value={revisionNote}
              onChange={(e) => setRevisionNote(e.target.value)}
            />
            {onApproveDeliverable && (
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Check size={13} />}
                successLabel="Approved"
                onAction={async () => {
                  const res = await onApproveDeliverable(selected, targetAgent);
                  return {
                    ok: Boolean(res?.ok),
                    receiptTitle: `Approved ${selected.name}`,
                    receiptDetail: selected.relPath,
                    error: res?.error,
                  };
                }}
              >
                Approve
              </ActionButton>
            )}
            <ActionButton
              variant="primary"
              size="sm"
              icon={<Send size={13} />}
              successLabel="Sent"
              onAction={async () => {
                if (!revisionNote.trim()) {
                  return { ok: false, error: 'Add a short revision note before sending.' };
                }
                const res = await onSendRevision({
                  deliverable: selected,
                  note: revisionNote.trim(),
                  timestampSec: selected.kind === 'video' ? videoTime : null,
                  viewport: selected.kind === 'web' ? currentViewport.label : '',
                  targetAgent,
                });
                if (res?.ok) {
                  setRevisionNote('');
                  return {
                    ok: true,
                    receiptTitle: `Revision sent to ${targetAgent}`,
                    receiptDetail: selected.relPath,
                  };
                }
                return { ok: false, error: res?.error || 'Could not send revision mail' };
              }}
            >
              Request Revision
            </ActionButton>
          </div>
        )}
      </div>
    </div>
  );
}
