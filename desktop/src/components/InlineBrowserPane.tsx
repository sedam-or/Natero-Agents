import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  RotateCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrowserAction, BrowserStateEvent } from '../types';

interface Props {
  visible: boolean;
  onNotify?: (msg: string) => void;
}

const QUICK_CHIPS = [
  { label: 'localhost:3000', url: 'http://localhost:3000' },
  { label: 'localhost:5173', url: 'http://localhost:5173' },
  { label: 'localhost:8080', url: 'http://localhost:8080' },
  { label: 'natero.web.id', url: 'https://natero.web.id' },
];

const INITIAL_BROWSER_STATE: BrowserStateEvent = {
  url: '',
  title: '',
  loading: false,
  canGoBack: false,
  canGoForward: false,
  error: null,
  visible: false,
};

function normalizeError(res: unknown): string | null {
  if (!res || typeof res !== 'object') return null;
  if ('ok' in res && (res as { ok?: boolean }).ok === false) {
    return String((res as { error?: string }).error || 'Navigation failed');
  }
  return null;
}

export const InlineBrowserPane: React.FC<Props> = ({ visible, onNotify }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const inputFocusedRef = useRef(false);
  const [browserState, setBrowserState] = useState<BrowserStateEvent>(INITIAL_BROWSER_STATE);
  const [urlInput, setUrlInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [hasRequestedUrl, setHasRequestedUrl] = useState(false);

  const shouldShowView = visible && (hasRequestedUrl || !!browserState.url || browserState.loading);

  const pushBounds = useCallback(() => {
    const el = hostRef.current;
    if (!el || !window.nateroAPI.browserSetBounds) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.round(rect.left));
    const y = Math.max(0, Math.round(rect.top));
    const width = Math.max(0, Math.round(rect.width));
    const height = Math.max(0, Math.round(rect.height));
    if (width < 4 || height < 4) return;
    void window.nateroAPI.browserSetBounds({ x, y, width, height });
  }, []);

  useEffect(() => {
    const off = window.nateroAPI.onBrowserState?.((next) => {
      setBrowserState(next);
      if (next.url) {
        setHasRequestedUrl(true);
        if (!inputFocusedRef.current) {
          setUrlInput(next.url);
        }
      }
      if (next.error) {
        setLocalError(next.error);
      } else if (next.loading) {
        setLocalError(null);
      }
    });
    return () => {
      off?.();
    };
  }, []);

  useEffect(() => {
    if (!shouldShowView) {
      void window.nateroAPI.browserSetVisible?.(false);
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      pushBounds();
      void window.nateroAPI.browserSetVisible?.(true);
    });

    const el = hostRef.current;
    const ro =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            pushBounds();
          })
        : null;
    if (el && ro) ro.observe(el);

    const onResize = () => pushBounds();
    window.addEventListener('resize', onResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
      void window.nateroAPI.browserSetVisible?.(false);
    };
  }, [shouldShowView, pushBounds]);

  // Also re-sync bounds when error banner appears/clears while visible
  useEffect(() => {
    if (!shouldShowView) return;
    const rafId = window.requestAnimationFrame(() => pushBounds());
    return () => window.cancelAnimationFrame(rafId);
  }, [shouldShowView, localError, browserState.error, pushBounds]);

  const navigateTo = async (rawTarget: string) => {
    const trimmed = rawTarget.trim();
    if (!trimmed) return;
    if (!window.nateroAPI.browserNavigate) {
      setLocalError('Inline browser IPC is unavailable in this runtime.');
      return;
    }
    setLocalError(null);
    setUrlInput(trimmed);
    const res = await window.nateroAPI.browserNavigate(trimmed);
    const err = normalizeError(res);
    if (err) {
      setLocalError(err);
      return;
    }
    setHasRequestedUrl(true);
    pushBounds();
    void window.nateroAPI.browserSetVisible?.(visible);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void navigateTo(urlInput);
  };

  const handleAction = async (action: BrowserAction) => {
    if (!window.nateroAPI.browserAction) return;
    const res = await window.nateroAPI.browserAction(action);
    const err = normalizeError(res);
    if (err) {
      setLocalError(err);
    } else if (action === 'openExternal' && browserState.url) {
      onNotify?.(`Opened ${browserState.url} in default browser`);
    }
  };

  const handleResetView = async () => {
    setLocalError(null);
    setUrlInput('');
    setHasRequestedUrl(false);
    setBrowserState(INITIAL_BROWSER_STATE);
    await window.nateroAPI.browserClose?.();
  };

  const displayError = localError || browserState.error;

  return (
    <div className="browser-layout">
      <div className="browser-toolbar">
        <div className="browser-nav-controls">
          <button
            type="button"
            className="icon-btn"
            disabled={!browserState.canGoBack}
            onClick={() => void handleAction('back')}
            title="Back"
            aria-label="Browser back"
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={!browserState.canGoForward}
            onClick={() => void handleAction('forward')}
            title="Forward"
            aria-label="Browser forward"
          >
            <ArrowRight size={14} />
          </button>
          {browserState.loading ? (
            <button
              type="button"
              className="icon-btn"
              onClick={() => void handleAction('stop')}
              title="Stop loading"
              aria-label="Stop loading"
            >
              <X size={14} />
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn"
              disabled={!hasRequestedUrl && !browserState.url}
              onClick={() => void handleAction('reload')}
              title="Reload"
              aria-label="Reload page"
            >
              <RotateCw size={14} />
            </button>
          )}
        </div>

        <form className="browser-url-form" onSubmit={handleSubmit}>
          <span className="browser-url-icon" aria-hidden="true">
            {browserState.loading ? (
              <Loader2 size={13} className="spin-icon" />
            ) : (
              <Globe size={13} />
            )}
          </span>
          <input
            type="text"
            className="browser-url-input mono"
            placeholder="http://localhost:5173 or https://natero.web.id"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onFocus={() => {
              inputFocusedRef.current = true;
            }}
            onBlur={() => {
              inputFocusedRef.current = false;
            }}
            aria-label="Browser URL"
          />
          {urlInput && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setUrlInput('')}
              aria-label="Clear URL"
            >
              <X size={12} />
            </button>
          )}
        </form>

        <div className="browser-right-controls">
          <span className="mini-chip" title="Sandboxed WebContentsView (http/https only, isolated partition)">
            <ShieldCheck size={11} /> Sandbox
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!browserState.url}
            onClick={() => void handleAction('openExternal')}
            title="Open current URL in system browser"
          >
            <ExternalLink size={12} /> External
          </button>
          {(hasRequestedUrl || browserState.url) && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => void handleResetView()}
              title="Close sandboxed view"
              aria-label="Close sandboxed browser view"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="browser-chip-strip">
        <span className="micro-label">Quick Preview</span>
        <div className="chip-wrap">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.url}
              type="button"
              className={`cap-chip mono ${browserState.url.startsWith(chip.url) ? 'active' : ''}`}
              onClick={() => void navigateTo(chip.url)}
            >
              <Globe size={11} /> {chip.label}
            </button>
          ))}
        </div>
        {browserState.title && (
          <span className="browser-page-title" title={browserState.title}>
            {browserState.title}
          </span>
        )}
      </div>

      {displayError && (
        <div className="terminal-error-banner" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <AlertCircle size={14} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {displayError}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setLocalError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div ref={hostRef} className={`browser-host ${shouldShowView ? 'active' : ''}`}>
        {!shouldShowView && (
          <div className="browser-empty">
            <div className="brand-logo" style={{ width: 48, height: 48, borderRadius: 13 }}>
              <Globe size={22} />
            </div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
              Sandboxed Inline Browser
            </h2>
            <p style={{ maxWidth: 440, color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.55 }}>
              Preview local dev servers or docs right inside Natero using an isolated Chromium view
              (strictly <code className="mono">http:</code> / <code className="mono">https:</code>,
              sandboxed, no Node access).
            </p>
            <div className="chip-wrap" style={{ justifyContent: 'center', marginTop: 4 }}>
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.url}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void navigateTo(chip.url)}
                >
                  <Globe size={12} /> {chip.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
