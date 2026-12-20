import React, { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { Agent, AgentRunStatus, Room } from '../types';
import { adaptAnsiForTheme, splitTrailingIncompleteEsc } from '../utils/terminalTheme';

interface Props {
  room: Room;
  agent: Agent;
  status: AgentRunStatus;
  theme: 'dark' | 'light';
  autoStart?: boolean;
  initialPrompt?: string;
  onConsumedInitialPrompt?: () => void;
}

const LIGHT_TERMINAL_THEME = {
  background: 'rgba(255, 255, 255, 0)',
  foreground: '#0f172a',
  cursor: '#4f46e5',
  cursorAccent: '#ffffff',
  selectionBackground: 'rgba(79, 70, 229, 0.22)',
  black: '#0f172a',
  red: '#b91c1c',
  green: '#047857',
  yellow: '#92400e',
  blue: '#1d4ed8',
  magenta: '#6d28d9',
  cyan: '#0e7490',
  white: '#334155',
  brightBlack: '#475569',
  brightRed: '#be123c',
  brightGreen: '#065f46',
  brightYellow: '#b45309',
  brightBlue: '#1e40af',
  brightMagenta: '#7e22ce',
  brightCyan: '#0369a1',
  brightWhite: '#0f172a',
};

const DARK_TERMINAL_THEME = {
  background: 'rgba(15, 23, 42, 0)',
  foreground: '#f1f5f9',
  cursor: '#38bdf8',
  cursorAccent: '#0f172a',
  selectionBackground: 'rgba(99, 102, 241, 0.34)',
  black: '#1e293b',
  red: '#f87171',
  green: '#34d399',
  yellow: '#fbbf24',
  blue: '#60a5fa',
  magenta: '#c084fc',
  cyan: '#38bdf8',
  white: '#e2e8f0',
  brightBlack: '#64748b',
  brightRed: '#fca5a5',
  brightGreen: '#6ee7b7',
  brightYellow: '#fde68a',
  brightBlue: '#93c5fd',
  brightMagenta: '#d8b4fe',
  brightCyan: '#7dd3fc',
  brightWhite: '#ffffff',
};

interface PtyDataPayloadWithSeq {
  agentId: string;
  data: string;
  seq?: number;
}

interface PtyBufferWithSeq {
  status: AgentRunStatus;
  data: string;
  plain: string;
  seq?: number;
}

export const RealTerminalPane: React.FC<Props> = ({
  room,
  agent,
  status,
  theme,
  autoStart = true,
  initialPrompt,
  onConsumedInitialPrompt,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const startedRef = useRef<boolean>(false);
  const hydratedRef = useRef<boolean>(false);
  const lastSizeRef = useRef<{ cols: number; rows: number }>({ cols: 0, rows: 0 });
  const pendingEscRef = useRef<string>('');
  const themeRef = useRef<'dark' | 'light'>(theme);
  const prevThemeRef = useRef<'dark' | 'light'>(theme);
  themeRef.current = theme;

  // Always keep latest props accessible inside mount/autoStart callbacks without remounting xterm
  const roomRef = useRef(room);
  const agentRef = useRef(agent);
  const initialPromptRef = useRef(initialPrompt);
  const onConsumedRef = useRef(onConsumedInitialPrompt);
  const autoStartRef = useRef(autoStart);

  roomRef.current = room;
  agentRef.current = agent;
  initialPromptRef.current = initialPrompt;
  onConsumedRef.current = onConsumedInitialPrompt;
  autoStartRef.current = autoStart;

  const fitAndSyncSize = (notifyBackend: boolean): { cols: number; rows: number } => {
    const el = containerRef.current;
    const term = termRef.current;
    const fit = fitRef.current;
    if (!el || !term || !fit) {
      return { cols: 120, rows: 34 };
    }
    if (el.clientWidth > 24 && el.clientHeight > 24) {
      try {
        fit.fit();
      } catch {
        // Ignore transient fit errors while layout is settling
      }
    }
    const cols = Math.max(20, term.cols || 120);
    const rows = Math.max(6, term.rows || 34);
    if (notifyBackend && (lastSizeRef.current.cols !== cols || lastSizeRef.current.rows !== rows)) {
      lastSizeRef.current = { cols, rows };
      window.nateroAPI.ptyResize({
        agentId: agentRef.current.id,
        cols,
        rows,
      });
    }
    return { cols, rows };
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const agentId = agent.id;
    const scrollback = Math.min(100000, Math.max(500, agent.capacities.terminal_scrollback_lines ?? 25000));

    const isWin = document.documentElement.getAttribute('data-os') === 'win32';
    const rootMono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim();
    const term = new XTerm({
      allowTransparency: true,
      cursorBlink: true,
      cursorStyle: 'bar',
      convertEol: false,
      windowsMode: isWin,
      macOptionIsMeta: true,
      rightClickSelectsWord: true,
      fontSize: 13.5,
      lineHeight: 1.32,
      fontFamily: rootMono || (isWin ? '"Cascadia Mono", Consolas, ui-monospace, monospace' : "'IBM Plex Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace"),
      scrollback,
      theme: themeRef.current === 'light' ? LIGHT_TERMINAL_THEME : DARK_TERMINAL_THEME,
    });

    const writeAdapted = (raw: string) => {
      if (!raw) return;
      const combined = pendingEscRef.current + raw;
      const [ready, rest] = splitTrailingIncompleteEsc(combined);
      pendingEscRef.current = rest;
      if (ready) {
        term.write(adaptAnsiForTheme(ready, themeRef.current));
      }
    };

    const fit = new FitAddon();
    const links = new WebLinksAddon();
    term.loadAddon(fit);
    term.loadAddon(links);
    term.open(el);

    termRef.current = term;
    fitRef.current = fit;
    startedRef.current = false;
    hydratedRef.current = false;
    lastSizeRef.current = { cols: 0, rows: 0 };

    // Copy/Paste ergonomics: Ctrl+Shift+C/V everywhere, plus Windows-friendly Ctrl+V and smart Ctrl+C when text is selected.
    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type !== 'keydown') return true;
      const hasSel = term.hasSelection();
      if ((ev.ctrlKey && ev.shiftKey && ev.code === 'KeyC') || (isWin && ev.ctrlKey && !ev.shiftKey && ev.code === 'KeyC' && hasSel)) {
        const sel = term.getSelection();
        if (sel) {
          navigator.clipboard?.writeText(sel).catch(() => {});
          if (isWin && !ev.shiftKey) term.clearSelection();
        }
        return false;
      }
      if ((ev.ctrlKey && ev.shiftKey && ev.code === 'KeyV') || (isWin && ev.ctrlKey && !ev.shiftKey && ev.code === 'KeyV')) {
        navigator.clipboard
          ?.readText()
          .then((text) => {
            if (text) {
              window.nateroAPI.ptyWrite({ agentId, data: text });
            }
          })
          .catch(() => {});
        return false;
      }
      return true;
    });

    const dataDisposable = term.onData((data) => {
      window.nateroAPI.ptyWrite({ agentId, data });
    });

    // Queue live chunks until ptyBuffer snapshot is hydrated to prevent duplicate/out-of-order writes
    let hydrated = false;
    let lastSeq = 0;
    const queuedChunks: PtyDataPayloadWithSeq[] = [];

    const offPty = window.nateroAPI.onPtyData((rawPayload) => {
      const payload = rawPayload as PtyDataPayloadWithSeq;
      if (payload.agentId !== agentId) return;
      if (!hydrated) {
        queuedChunks.push(payload);
        return;
      }
      if (typeof payload.seq === 'number' && payload.seq <= lastSeq) {
        return;
      }
      if (typeof payload.seq === 'number') {
        lastSeq = payload.seq;
      }
      writeAdapted(payload.data);
    });

    let cancelled = false;
    let rafId: number | null = null;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    const launchOrAttach = async () => {
      const { cols, rows } = fitAndSyncSize(false);
      const buf = (await window.nateroAPI.ptyBuffer(agentId)) as PtyBufferWithSeq;
      if (cancelled) return;

      if (buf.data) {
        writeAdapted(buf.data);
      }
      if (typeof buf.seq === 'number') {
        lastSeq = buf.seq;
      }
      hydrated = true;
      hydratedRef.current = true;

      // Flush any live chunks that arrived strictly after the buffer snapshot
      for (const chunk of queuedChunks) {
        if (typeof chunk.seq === 'number') {
          if (chunk.seq <= lastSeq) continue;
          lastSeq = chunk.seq;
        }
        writeAdapted(chunk.data);
      }
      queuedChunks.length = 0;

      if (buf.status === 'running') {
        startedRef.current = true;
        lastSizeRef.current = { cols, rows };
        window.nateroAPI.ptyResize({ agentId, cols, rows });
        term.focus();
      } else if (buf.status === 'idle' && autoStartRef.current && !startedRef.current) {
        startedRef.current = true;
        lastSizeRef.current = { cols, rows };
        const promptToUse = initialPromptRef.current;
        await window.nateroAPI.ptyStart({
          room: roomRef.current,
          agent: agentRef.current,
          cols,
          rows,
          initialPrompt: promptToUse,
        });
        if (promptToUse && onConsumedRef.current) {
          onConsumedRef.current();
        }
        if (!cancelled) {
          term.focus();
        }
      }
    };

    // Wait one animation frame so flex/grid layout settles before measuring initial cols/rows
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      if (!cancelled) {
        void launchOrAttach();
      }
    });

    const ro = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeTimer = null;
        if (!cancelled && hydrated) {
          fitAndSyncSize(true);
        }
      }, 40);
    });
    ro.observe(el);

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (resizeTimer) clearTimeout(resizeTimer);
      ro.disconnect();
      offPty();
      dataDisposable.dispose();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      hydratedRef.current = false;
      pendingEscRef.current = '';
    };
  }, [agent.id]);

  // If autoStart flips to true on an idle agent (e.g., clicking an idle card in Split Grid), start once
  useEffect(() => {
    if (!autoStart || status !== 'idle' || startedRef.current || !hydratedRef.current) {
      return;
    }
    startedRef.current = true;
    const { cols, rows } = fitAndSyncSize(false);
    lastSizeRef.current = { cols, rows };
    const promptToUse = initialPromptRef.current;
    void window.nateroAPI
      .ptyStart({
        room: roomRef.current,
        agent: agentRef.current,
        cols,
        rows,
        initialPrompt: promptToUse,
      })
      .then(() => {
        if (promptToUse && onConsumedRef.current) {
          onConsumedRef.current();
        }
        termRef.current?.focus();
      });
  }, [autoStart, status]);

  // Live-update transparent terminal theme and re-adapt buffered ANSI colors when toggling Light <-> Dark
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    const switched = prevThemeRef.current !== theme;
    prevThemeRef.current = theme;
    term.options.theme = theme === 'light' ? LIGHT_TERMINAL_THEME : DARK_TERMINAL_THEME;
    if (!switched || !hydratedRef.current) return;
    let alive = true;
    void window.nateroAPI.ptyBuffer(agentRef.current.id).then((buf) => {
      if (!alive || !termRef.current || !buf?.data) return;
      pendingEscRef.current = '';
      termRef.current.reset();
      termRef.current.write(adaptAnsiForTheme(buf.data, theme));
    });
    return () => {
      alive = false;
    };
  }, [theme]);

  // Refocus and sync size when status transitions to running
  useEffect(() => {
    if (status === 'running') {
      startedRef.current = true;
      fitAndSyncSize(true);
      termRef.current?.focus();
    }
  }, [status]);

  return (
    <div
      ref={containerRef}
      className="xterm-host"
      onClick={() => termRef.current?.focus()}
    />
  );
};
