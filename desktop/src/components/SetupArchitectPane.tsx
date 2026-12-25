import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FileCode2,
  Lock,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Agent,
  AgentRunStatus,
  ArchitectBlueprint,
  ArchitectBlueprintAgent,
  ArchitectExecutiveSummaryComputed,
  ArchitectParseResult,
  PROVIDER_PRESETS,
  Room,
} from '../types';
import { RealTerminalPane } from './RealTerminalPane';
import { ArchitectureDiagram } from './ArchitectureDiagram';
import { getRoleAvatarUrl } from '../utils/roleAvatar';

interface Props {
  open: boolean;
  room: Room;
  detectedClis: Record<string, string | null>;
  statusByAgent: Record<string, AgentRunStatus>;
  theme: 'dark' | 'light';
  onApplied: (nextRoom: Room, launchIds: string[]) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const ARCHITECT_CLIS = ['commandcode', 'antigravity', 'opencode', 'kilocode', 'claude', 'codex', 'freebuff', 'gemini'];

const STARTER_CARDS = [
  {
    title: '4-Agent Squad',
    desc: 'CEO Lead (RO) · Architect (RO) · Dev · QA Cross-Model',
    prompt:
      'Buatkan tim 4 agent: CEO Lead (read-only), Architect (read-only docs/), Fullstack Dev (read-write desktop/src/), dan QA Cross-Model (read-write tests/). Gunakan provider CLI berbeda untuk anti-yes-man lalu panggil blueprint_propose agar langsung muncul di Proposal Review Gate.',
  },
  {
    title: 'Security + QA Pair',
    desc: 'Read-only Auditor + Skeptical Verifier (diverse CLIs)',
    prompt:
      'Buatkan pasangan Security Auditor (read-only, noCodeEdit) + QA Verifier dengan harness CLI berbeda agar anti-yes-man, lalu kirim hasilnya melalui tool blueprint_propose.',
  },
  {
    title: 'Audit Existing Scopes',
    desc: 'Tighten prompts, allowedPaths & guardrails',
    prompt:
      'Audit & perbaiki system prompt, scope allowedPaths/deniedPaths, serta rules untuk seluruh agent yang sudah ada di proyek ini, lalu panggil blueprint_propose.',
  },
  {
    title: 'Eng + Growth Wings',
    desc: 'Isolated Dev/QA wing + read-only Marketing wing',
    prompt:
      'Buatkan 2 wing terpisah: Engineering (Dev read-write + QA cross-model) dan Growth (marketing/copywriting read-only noCodeEdit), lalu panggil blueprint_propose.',
  },
];

function formatClock(): string {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

function sourceLabel(src: string | null): string {
  switch (src) {
    case 'mcp': return 'MCP blueprint_propose';
    case 'file': return 'Proposal File';
    case 'transcript': return 'CLI Transcript';
    case 'terminal': return 'Terminal Buffer';
    case 'paste': return 'Manual Paste';
    default: return 'Waiting';
  }
}

function buildDefaultPreviewPrompt(room: Room, ag: ArchitectBlueprintAgent): string {
  const lines = [
    `# Agent: ${ag.name} (role: ${ag.role}${ag.coordinator ? ', Coordinator' : ''})`,
    `Project: ${room.name} (${room.workspace_path})`,
    `Harness: ${ag.provider}${ag.model ? ` · Model: ${ag.model}` : ''}${ag.reasoning_effort ? ` · Effort: ${ag.reasoning_effort}` : ''}`,
    '',
    '## Persona & System Prompt',
    ag.system_prompt || '(default persona)',
    '',
    '## Scope & Guardrails (Auto-Enforced by Natero)',
    `- Wing: ${ag.scope.wing}`,
    `- Access: ${ag.scope.access}${ag.scope.noCodeEdit ? ' (no code edits allowed)' : ''}`,
    `- Allowed Paths: ${ag.scope.allowedPaths.join(', ') || '(workspace default)'}`,
    `- Denied Paths: ${ag.scope.deniedPaths.join(', ') || '(none)'}`,
    ...(ag.scope.rules.length > 0 ? ['- Rules:', ...ag.scope.rules.map((r) => `  - ${r}`)] : []),
    '',
    '## Native Natero System Context (Auto-Injected)',
    '- Native `natero` MCP tools attached (agents_list, agents_delegate, memory_*, tasks_*, mail_*, blueprint_preview, blueprint_propose).',
  ];
  return lines.join('\n');
}

export const SetupArchitectPane: React.FC<Props> = ({
  open,
  room,
  detectedClis,
  statusByAgent,
  theme,
  onApplied,
  onNotify,
  onClose,
}) => {
  const availableClis = useMemo(() => {
    const installed = ARCHITECT_CLIS.filter((id) => Boolean(detectedClis[id]));
    return installed.length > 0 ? installed : ['antigravity', 'opencode', 'kilocode', 'claude'];
  }, [detectedClis]);

  const [selectedCli, setSelectedCli] = useState<string>(() =>
    detectedClis.antigravity ? 'antigravity' : availableClis[0] || 'antigravity'
  );
  const [autoApply, setAutoApply] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [contextPreview, setContextPreview] = useState('');
  const [proposalFilePath, setProposalFilePath] = useState<string | null>(null);
  const [architectAgent, setArchitectAgent] = useState<Agent | null>(null);
  const [starting, setStarting] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [revisionInput, setRevisionInput] = useState('');

  // Proposal Review Gate state
  const [blueprint, setBlueprint] = useState<ArchitectBlueprint | null>(null);
  const [execSummary, setExecSummary] = useState<ArchitectExecutiveSummaryComputed | null>(null);
  const [mermaidSafe, setMermaidSafe] = useState('');
  const [proposalSource, setProposalSource] = useState<string | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [selectedProposalAgent, setSelectedProposalAgent] = useState<ArchitectBlueprintAgent | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteValidPreview, setPasteValidPreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [lastScanStatus, setLastScanStatus] = useState<string>('Auto-listening via MCP · Transcript · Terminal');
  const [applying, setApplying] = useState(false);
  const [proposalVersion, setProposalVersion] = useState(1);
  /** The user asked for a change: the proposal on screen can no longer be approved. */
  const [revising, setRevising] = useState(false);
  /** The proposal on screen, readable from timers without waiting for a render. */
  const shownRef = useRef<{ id: string; hash: string } | null>(null);
  const [showStarters, setShowStarters] = useState(true);

  const pasteAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const pasteBoxRef = useRef<HTMLDivElement | null>(null);
  const previewPaneRef = useRef<HTMLElement | null>(null);

  const applyProposalState = (res: ArchitectParseResult, announce?: string) => {
    if (!res.blueprint || !res.executiveSummary || !res.proposalId || !res.proposalHash) return;
    // The same proposal is found again on every check. Leave the user's place alone.
    if (shownRef.current?.id === res.proposalId) return;
    shownRef.current = { id: res.proposalId, hash: res.proposalHash };
    setProposalVersion(res.version || 1);
    setRevising(false);
    setBlueprint(res.blueprint);
    setExecSummary(res.executiveSummary);
    setMermaidSafe(res.mermaidSafe || '');
    setProposalSource(res.source || 'mcp');
    setParseErrors([]);
    const next = res.blueprint.agents;
    setSelectedProposalAgent((prev) => next.find((a) => a.name === prev?.name) || next[0] || null);
    setPasteMode(false);
    setLastScanStatus(`Loaded via ${sourceLabel(res.source || 'mcp')} at ${formatClock()}`);
    if (previewPaneRef.current) previewPaneRef.current.scrollTop = 0;
    if (announce) onNotify(announce);
  };

  useEffect(() => {
    if (!open) return;
    if (detectedClis[selectedCli]) return;
    const best = ARCHITECT_CLIS.find((id) => Boolean(detectedClis[id]));
    if (best) setSelectedCli(best);
  }, [open, detectedClis, selectedCli]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    window.nateroAPI.architect
      ?.buildContext({ room, autoApply })
      .then((res) => {
        if (alive && res?.ok) {
          setContextPreview(res.context);
          if (res.proposalFilePath) setProposalFilePath(res.proposalFilePath);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, room.id, room.agents.length, autoApply]);

  // 1. REAL-TIME PUSH from MCP blueprint_propose tool (zero scraping lag!)
  useEffect(() => {
    if (!open || !window.nateroAPI.architect?.onProposal) return;
    const off = window.nateroAPI.architect.onProposal((payload) => {
      if (!payload || payload.roomId !== room.id || !payload.ok) return;
      applyProposalState(
        { ...payload, source: payload.source || 'mcp' },
        `Proposal ready via ${sourceLabel(payload.source || 'mcp')} — review & approve!`
      );
    });
    return () => off?.();
  }, [open, room.id]);

  // 2. Background multi-source poll (MCP queue -> File drop -> agy Transcript -> Terminal)
  useEffect(() => {
    if (!open || !window.nateroAPI.architect?.scanProposal) return;
    let checking = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        const res = await window.nateroAPI.architect!.scanProposal({
          room,
          agentId: architectAgent?.id || `architect-${room.id}`,
        });
        // Reopened while its CLI still runs: go back to that one, or the next message would replace it.
        if (res?.runningAgent && !architectAgent) {
          setArchitectAgent(res.runningAgent);
          setSelectedCli(res.runningAgent.provider);
        }
        if (res?.ok) applyProposalState(res, `Proposal detected via ${sourceLabel(res.source || 'terminal')}!`);
      } catch {
        // Ignore transient poll errors
      } finally {
        checking = false;
      }
    };
    void check();
    const timer = window.setInterval(check, 2200);
    return () => window.clearInterval(timer);
  }, [open, architectAgent?.id, room.id]);

  // Auto-focus & scroll Paste JSON panel cleanly when opened
  useEffect(() => {
    if (!pasteMode) return;
    window.setTimeout(() => {
      pasteBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      pasteAreaRef.current?.focus();
    }, 40);
  }, [pasteMode]);

  // Live lightweight validation feedback inside Paste JSON panel
  useEffect(() => {
    if (!pasteMode) {
      setPasteValidPreview(null);
      return;
    }
    const raw = pasteText.trim();
    if (!raw) {
      setPasteValidPreview(null);
      return;
    }
    const t = window.setTimeout(async () => {
      const res = await window.nateroAPI.architect?.parseBlueprint({ room, rawText: raw });
      if (res?.ok && res.blueprint) {
        setPasteValidPreview(`Valid blueprint detected: ${res.blueprint.agents.length} agent(s) ready to review.`);
        setParseErrors([]);
      } else {
        setPasteValidPreview(null);
      }
    }, 260);
    return () => window.clearTimeout(t);
  }, [pasteMode, pasteText, room]);

  // Escape key closes Paste JSON first, otherwise closes modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pasteMode) setPasteMode(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, pasteMode, onClose]);

  if (!open) return null;

  const parseRawProposal = async (rawText: string) => {
    if (!window.nateroAPI.architect) return;
    if (!rawText.trim()) {
      setParseErrors(['Paste a natero-blueprint JSON object (or fenced markdown block) first.']);
      onNotify('Nothing to validate — textarea is empty.');
      return;
    }
    const res = await window.nateroAPI.architect.parseBlueprint({ room, rawText, submit: true });
    if (res.ok && res.blueprint && res.executiveSummary) {
      setPasteMode(false);
      applyProposalState(
        res,
        `Validated ${res.blueprint.agents.length} agent(s) — review Executive Summary & Diagram.`
      );
    } else {
      const errs = res.errors?.length ? res.errors : ['Could not parse natero-blueprint JSON.'];
      setParseErrors(errs);
      setLastScanStatus(`Validation failed at ${formatClock()}`);
      onNotify(errs[0]);
    }
  };

  const handleReadClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip || !clip.trim()) {
        onNotify('Clipboard is empty.');
        return;
      }
      setPasteText(clip);
      setParseErrors([]);
      await parseRawProposal(clip);
    } catch {
      onNotify('Clipboard permission denied — press Ctrl+V directly inside the box.');
      pasteAreaRef.current?.focus();
    }
  };

  /** Starts the CLI or, when it already runs, sends to it. False means the text did not arrive. */
  const startArchitect = async (initialPrompt?: string, forceRestart = false): Promise<boolean> => {
    if (!window.nateroAPI.architect) {
      onNotify('Architect IPC bridge unavailable — rebuild desktop app.');
      return false;
    }
    setStarting(true);
    // The open proposal closes as soon as something new is asked for.
    if (initialPrompt || forceRestart) setRevising(true);
    try {
      const res = await window.nateroAPI.architect.startSession({
        room,
        provider: selectedCli,
        autoApply,
        initialPrompt: initialPrompt || undefined,
        forceRestart,
        cols: 100,
        rows: 26,
      });
      if (!res.ok || !res.agent) {
        const why = res.error || `Failed to launch ${selectedCli}`;
        // Load the open proposal again on the next check, which also unlocks it.
        shownRef.current = null;
        setParseErrors([why]);
        setLastScanStatus(`${selectedCli} did not get the request`);
        onNotify(why);
        return false;
      } else {
        setArchitectAgent(res.agent);
        if (res.context) setContextPreview(res.context);
        if (res.proposalFilePath) setProposalFilePath(res.proposalFilePath);
        setParseErrors([]);
        setLastScanStatus(
          initialPrompt
            ? `${selectedCli} got your request at ${formatClock()}. Waiting for its proposal.`
            : `${selectedCli} started at ${formatClock()}. Describe the team you need.`
        );
        onNotify(initialPrompt ? `Sent to ${selectedCli}` : `${forceRestart ? 'Restarted' : 'Started'} ${selectedCli}`);
        return true;
      }
    } catch (err) {
      shownRef.current = null;
      setParseErrors([(err as Error).message]);
      return false;
    } finally {
      setStarting(false);
    }
  };

  const handleSendPrompt = async (textOverride?: string): Promise<boolean> => {
    const text = (textOverride ?? promptInput).trim();
    if (!text) return false;
    const framed = [
      text,
      '',
      '(IMPORTANT: After finishing your analysis, IMMEDIATELY call the native MCP tool `blueprint_propose({ blueprint: { ...schemaVersion: 1... } })` so it opens Natero\'s Proposal Review Gate UI directly. Do NOT write any agents or files until I approve.' +
        (proposalFilePath ? ` Fallback if MCP unavailable: write pure JSON to ${proposalFilePath}.)` : ')'),
    ].join('\n');
    const sent = await startArchitect(framed);
    // The text stays in the box until the CLI really has it.
    if (sent && textOverride === undefined) setPromptInput('');
    if (sent) setShowStarters(false);
    return sent;
  };

  const handleAskCliToSubmitProposal = async () => {
    await handleSendPrompt(
      'Now call the native MCP tool `blueprint_propose` with the full `natero-blueprint` JSON (schemaVersion: 1) matching the Executive Summary you just wrote, so Natero renders the interactive Proposal Review Gate for my approval.'
    );
  };

  const handleRequestRevision = async () => {
    const feedback = revisionInput.trim();
    if (!feedback) {
      onNotify('Write what you want revised before sending back to Architect.');
      return;
    }
    const sent = await handleSendPrompt(
      `Revise the previous proposal based on this feedback, then immediately call \`blueprint_propose\` with the updated blueprint:\n${feedback}`
    );
    if (sent) setRevisionInput('');
  };

  const handleScanOutput = async () => {
    if (!window.nateroAPI.architect?.scanProposal) {
      onNotify('Scan IPC unavailable.');
      return;
    }
    setScanning(true);
    try {
      const res = await window.nateroAPI.architect.scanProposal({
        room,
        agentId: architectAgent?.id || null,
      });
      const checked = (res?.checkedSources || ['mcp', 'file', 'transcript', 'terminal']).join(' · ');
      if (res?.ok && res.blueprint && res.executiveSummary) {
        applyProposalState(
          res,
          `Found valid proposal via ${sourceLabel(res.source || 'terminal')}!`
        );
      } else {
        const msg = res?.errors?.[0] || `Checked (${checked}) — no valid blueprint found yet.`;
        setParseErrors([msg]);
        setLastScanStatus(`Scanned ${checked} at ${formatClock()} — no proposal yet`);
        onNotify(`Scan complete (${formatClock()}): no blueprint found yet.`);
      }
    } finally {
      setScanning(false);
    }
  };

  const handleApprove = async (launch: boolean) => {
    const shown = shownRef.current;
    if (!shown || revising || applying || !window.nateroAPI.architect) return;
    setApplying(true);
    try {
      const res = await window.nateroAPI.architect.applyBlueprint({
        roomId: room.id,
        proposalId: shown.id,
        proposalHash: shown.hash,
        approved: true,
        launch,
      });
      if (!res.ok || !res.room) {
        const why = res.error || 'Nothing was changed.';
        if (res.proposal) applyProposalState(res.proposal);
        setParseErrors([why]);
        onNotify(why);
        return;
      }
      const d = res.diffSummary;
      const launches = res.launches || [];
      const started = launches.filter((l) => l.ok);
      const failed = launches.filter((l) => !l.ok);
      onApplied(res.room, started.map((l) => l.id));
      onNotify(
        [
          `Team saved: ${d?.created.length || 0} new, ${d?.updated.length || 0} changed.`,
          launch ? `${started.length} of ${launches.length} started.` : '',
          ...failed.map((l) => `${l.name} did not start: ${l.error}`),
          ...(res.warnings || []),
        ]
          .filter(Boolean)
          .join(' ')
      );
      shownRef.current = null;
      setBlueprint(null);
      setExecSummary(null);
      setMermaidSafe('');
      setProposalSource(null);
      setSelectedProposalAgent(null);
    } finally {
      setApplying(false);
    }
  };

  const handleReject = async () => {
    await window.nateroAPI.architect?.clearProposal?.(room.id).catch(() => {});
    shownRef.current = null;
    setRevising(false);
    setBlueprint(null);
    setExecSummary(null);
    setMermaidSafe('');
    setProposalSource(null);
    setSelectedProposalAgent(null);
    setParseErrors([]);
    setLastScanStatus(`Proposal rejected at ${formatClock()} — zero changes written`);
    onNotify('Proposal rejected — zero changes were written.');
  };

  const existingNames = room.agents.map((a) => a.name);
  const liveStatus: AgentRunStatus = architectAgent
    ? statusByAgent[architectAgent.id] || 'idle'
    : 'idle';

  const currentStep = applying ? 3 : blueprint ? 2 : 1;
  const ctxKb = (contextPreview.length / 1024).toFixed(1);

  return (
    <div className="architect-overlay" role="dialog" aria-label="Natero Setup Architect">
      <header className="architect-header">
        <div className="architect-header-left">
          <div className="architect-title-row">
            <span className="architect-brand-icon" aria-hidden={true}>
              <Wand2 size={16} />
            </span>
            <h2>Setup Architect</h2>
            <span className="architect-status-badge" title="Passive status indicator — writes remain locked until you approve">
              <Lock size={11} aria-hidden={true} />
              {autoApply ? 'Auto-Apply Opt-In' : 'Read-Only Proposal Gate'}
            </span>
          </div>
          <p>
            Active runtime: <strong>{PROVIDER_PRESETS.find((p) => p.id === selectedCli)?.label || selectedCli}</strong> · Natero auto-injects MCP rules, roster &amp; scope policy.
          </p>
        </div>

        {/* Clear 3-Step Flow Indicator (non-clickable navigation map) */}
        <ol className="arch-stepper" aria-label="Setup workflow steps">
          <li className={currentStep === 1 ? 'active' : currentStep > 1 ? 'done' : ''}>
            <span className="step-num">{currentStep > 1 ? <Check size={11} /> : '1'}</span>
            <span>Prompt CLI</span>
          </li>
          <li className={currentStep === 2 ? 'active' : currentStep > 2 ? 'done' : ''}>
            <span className="step-num">{currentStep > 2 ? <Check size={11} /> : '2'}</span>
            <span>Review Gate</span>
          </li>
          <li className={currentStep === 3 ? 'active' : ''}>
            <span className="step-num">3</span>
            <span>Approve &amp; Setup</span>
          </li>
        </ol>

        <button
          type="button"
          className="architect-close-btn"
          onClick={onClose}
          aria-label="Close Setup Architect"
          title="Close (Esc)"
        >
          <X size={14} />
          <span>Close</span>
          <kbd>Esc</kbd>
        </button>
      </header>

      <div className="architect-shell">
        {/* LEFT PANE: LIVE ARCHITECT CLI CHAT */}
        <section className="architect-chat-pane">
          {/* Toolbar Row 1: Selectable CLI Tabs + Primary Launch CTA */}
          <div className="architect-cli-bar">
            <div className="architect-cli-group" role="tablist" aria-label="Select AI CLI Harness">
              {ARCHITECT_CLIS.map((id) => {
                const preset = PROVIDER_PRESETS.find((p) => p.id === id);
                const installed = Boolean(detectedClis[id]);
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selectedCli === id}
                    className={`architect-cli-tab ${selectedCli === id ? 'active' : ''} ${installed ? 'installed' : 'missing'}`}
                    onClick={() => setSelectedCli(id)}
                    title={installed ? `Installed: ${detectedClis[id]}` : `${preset?.label || id} not found on PATH`}
                  >
                    <span className={`cli-dot-mini ${installed ? 'on' : ''}`} />
                    <span>{preset?.label || id}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="btn btn-primary arch-launch-btn"
              onClick={() => void startArchitect(undefined, Boolean(architectAgent))}
              disabled={starting}
            >
              {starting ? <RefreshCw size={13} className="spin" /> : <Play size={13} />}
              {architectAgent ? 'Restart CLI' : `Launch ${selectedCli}`}
            </button>
          </div>

          {/* Toolbar Row 2: Mode Segmented Toggle + Context Inspector + Starters Toggle */}
          <div className="architect-meta-bar">
            <div className="arch-segmented" role="group" aria-label="Safety mode">
              <button
                type="button"
                className={!autoApply ? 'active safe' : ''}
                onClick={() => setAutoApply(false)}
                title="Recommended: block all writes until you click Approve & Setup"
              >
                <ShieldCheck size={12} /> Proposal-First
              </button>
              <button
                type="button"
                className={autoApply ? 'active optin' : ''}
                onClick={() => setAutoApply(true)}
                title="Opt-in: allow CLI write tools after confirmation"
              >
                Auto-Apply
              </button>
            </div>

            <div className="arch-meta-actions">
              <button
                type="button"
                className={`arch-nav-btn ${showContext ? 'active' : ''}`}
                onClick={() => setShowContext((v) => !v)}
              >
                <Sparkles size={12} />
                <span>Inspect Context ({ctxKb} KB)</span>
                {showContext ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              <button
                type="button"
                className={`arch-nav-btn ${showStarters ? 'active' : ''}`}
                onClick={() => setShowStarters((v) => !v)}
              >
                <FileCode2 size={12} />
                <span>Templates</span>
              </button>
            </div>
          </div>

          {showContext && (
            <pre className="architect-context-pre mono">{contextPreview || 'Loading Natero context envelope...'}</pre>
          )}

          {showStarters && (
            <div className="architect-starter-grid">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  className="architect-starter-card"
                  onClick={() => {
                    setPromptInput(card.prompt);
                    onNotify(`Loaded template: ${card.title} — press Send or Ctrl+Enter`);
                  }}
                >
                  <strong>{card.title}</strong>
                  <span>{card.desc}</span>
                </button>
              ))}
            </div>
          )}

          <div className="architect-terminal-box">
            {architectAgent ? (
              <RealTerminalPane
                room={room}
                agent={architectAgent}
                status={liveStatus}
                theme={theme}
                autoStart={false}
              />
            ) : (
              <div className="architect-empty-term">
                <div className="architect-empty-icon">
                  <Wand2 size={24} />
                </div>
                <strong>Ready to design {room.name}&apos;s AI squad</strong>
                <p>
                  Pick a template above or describe your team below. Natero boots <strong>{selectedCli}</strong> with native MCP tool <code>blueprint_propose</code> pre-wired so proposals appear on the right instantaneously.
                </p>
              </div>
            )}
          </div>

          <div className="architect-composer">
            <textarea
              className="architect-prompt-input"
              rows={2}
              placeholder="Describe roles, system prompts, scope (read-only/write + paths), models, and CLI harnesses..."
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSendPrompt();
                }
              }}
            />
            <div className="architect-composer-side">
              <button
                type="button"
                className="btn btn-primary arch-send-btn"
                onClick={() => void handleSendPrompt()}
                disabled={starting || !promptInput.trim()}
                title={promptInput.trim() ? 'Send prompt (Ctrl+Enter)' : 'Type a prompt or pick a template first'}
              >
                <Send size={13} />
                <span>{architectAgent ? 'Send' : 'Start & Send'}</span>
              </button>
              <span className="arch-shortcut-hint">Ctrl + Enter</span>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: PROPOSAL REVIEW GATE */}
        <section ref={previewPaneRef} className="architect-preview">
          <div className="architect-preview-head">
            <div>
              <div className="arch-preview-title-row">
                <h3>Proposal Review Gate</h3>
                <span className={`arch-source-tag ${blueprint ? 'ready' : ''}`}>
                  {blueprint ? revising ? `Version ${proposalVersion} · Being revised` : `Version ${proposalVersion} · ${sourceLabel(proposalSource)}` : 'Awaiting Proposal'}
                </span>
              </div>
              <span className="arch-scan-status">{lastScanStatus}</span>
            </div>

            <div className="arch-preview-actions">
              <button
                type="button"
                className="arch-action-btn"
                onClick={() => void handleScanOutput()}
                disabled={scanning}
                title="Checks MCP queue, proposal file, CLI transcript JSONL, and terminal buffer"
              >
                <RefreshCw size={12} className={scanning ? 'spin' : ''} />
                <span>{scanning ? 'Scanning…' : 'Scan Output'}</span>
              </button>
              <button
                type="button"
                className={`arch-action-btn ${pasteMode ? 'active' : ''}`}
                onClick={() => {
                  setPasteMode((v) => !v);
                  setParseErrors([]);
                }}
              >
                <ClipboardPaste size={12} />
                <span>Paste JSON</span>
              </button>
            </div>
          </div>

          {pasteMode && (
            <div ref={pasteBoxRef} className="architect-paste-box">
              <div className="arch-paste-head">
                <strong>Paste Blueprint JSON (raw JSON, fenced markdown, or full chat copy)</strong>
                <button type="button" className="arch-action-btn" onClick={() => void handleReadClipboard()}>
                  <ClipboardPaste size={12} /> Read Clipboard
                </button>
              </div>
              <textarea
                ref={pasteAreaRef}
                className="textarea mono arch-paste-textarea"
                rows={7}
                placeholder='{ "schemaVersion": 1, "summary": "...", "agents": [ ... ] }'
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
              />
              {pasteValidPreview && (
                <div className="arch-paste-ok">
                  <CheckCircle2 size={13} /> {pasteValidPreview}
                </div>
              )}
              <div className="arch-paste-footer">
                <button type="button" className="btn btn-sm" onClick={() => setPasteMode(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => void parseRawProposal(pasteText)}
                  disabled={!pasteText.trim()}
                >
                  <Check size={12} /> Validate &amp; Preview
                </button>
              </div>
            </div>
          )}

          {parseErrors.length > 0 && (
            <div className="architect-error-box">
              <AlertTriangle size={15} />
              <div className="arch-error-body">
                <strong>Proposal not loaded yet</strong>
                <ul>
                  {parseErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
                {architectAgent && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ marginTop: 8 }}
                    onClick={() => void handleAskCliToSubmitProposal()}
                  >
                    <Send size={12} /> Ask {selectedCli} to Call blueprint_propose
                  </button>
                )}
              </div>
            </div>
          )}

          {!blueprint || !execSummary ? (
            <div className="architect-preview-empty">
              <div className="architect-shield-orb">
                <ShieldCheck size={28} />
              </div>
              <h4>Zero changes written yet</h4>
              <p>
                When the Architect CLI calls <code>blueprint_propose</code>, Natero immediately renders the <strong>Executive Summary</strong>, interactive <strong>Architecture Diagram</strong>, and <strong>Roster Diff</strong> here.
              </p>

              <div className="architect-empty-actions">
                {architectAgent ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleAskCliToSubmitProposal()}
                  >
                    <Send size={13} /> Trigger Proposal via blueprint_propose
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void startArchitect(undefined, false)}
                    disabled={starting}
                  >
                    <Play size={13} /> Launch {selectedCli} First
                  </button>
                )}
                <button
                  type="button"
                  className="arch-action-btn"
                  onClick={() => setPasteMode(true)}
                >
                  <ClipboardPaste size={13} /> Paste JSON Manually
                </button>
              </div>

              <div className="architect-channels">
                <span>Auto-listen channels:</span>
                <code>1. MCP blueprint_propose</code>
                <code>2. Proposal file</code>
                <code>3. CLI transcript</code>
                <code>4. Terminal buffer</code>
              </div>
            </div>
          ) : (
            <div className="architect-proposal-body">
              {/* 1. Executive Summary */}
              <div className="arch-exec-card">
                <div className="arch-exec-top">
                  <strong>Executive Summary</strong>
                  <span
                    className={`arch-diversity-badge ${
                      execSummary.diversityCheck === 'diverse' ? 'ok' : 'warn'
                    }`}
                  >
                    {execSummary.diversityCheck === 'diverse'
                      ? 'Anti-Yes-Man: Diverse CLIs'
                      : 'Single-Provider Warning'}
                  </span>
                </div>
                <p className="arch-exec-goal">{execSummary.goal}</p>
                <div className="arch-exec-metrics">
                  <div className="arch-metric">
                    <strong>+{execSummary.createCount}</strong>
                    <span>Create</span>
                  </div>
                  <div className="arch-metric">
                    <strong>~{execSummary.updateCount}</strong>
                    <span>Update</span>
                  </div>
                  <div className="arch-metric">
                    <strong>{execSummary.wings.length}</strong>
                    <span>Wings</span>
                  </div>
                  <div className="arch-metric">
                    <strong>{execSummary.harnesses.length}</strong>
                    <span>Harnesses</span>
                  </div>
                  <div className="arch-metric">
                    <strong>{execSummary.readOnlyCount}/{execSummary.readWriteCount}</strong>
                    <span>RO / RW</span>
                  </div>
                </div>
                <div className="arch-exec-meta">
                  <div><strong>Harnesses:</strong> {execSummary.harnesses.join(', ')}</div>
                  <div><strong>Models:</strong> {execSummary.models.length > 0 ? execSummary.models.join(', ') : 'CLI defaults'}</div>
                  <div><strong>Flow:</strong> {execSummary.estimatedFlow}</div>
                </div>
                {execSummary.risksAndGuardrails.length > 0 && (
                  <ul className="arch-risk-list">
                    {execSummary.risksAndGuardrails.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 2. Architecture Diagram */}
              <ArchitectureDiagram
                blueprint={blueprint}
                existingAgentNames={existingNames}
                mermaidSafe={mermaidSafe}
                selectedAgentName={selectedProposalAgent?.name || null}
                onSelectAgent={(ag) => setSelectedProposalAgent(ag)}
              />

              {/* 3. Roster Diff */}
              <div className="arch-diff-list">
                {blueprint.agents.map((ag) => {
                  const isUpdate =
                    ag.action === 'update' ||
                    existingNames.some((n) => n.toLowerCase() === ag.name.toLowerCase());
                  const active = selectedProposalAgent?.name === ag.name;
                  return (
                    <button
                      key={ag.name}
                      type="button"
                      className={`architect-diff-row ${active ? 'active' : ''}`}
                      onClick={() => setSelectedProposalAgent(ag)}
                    >
                      <img
                        src={getRoleAvatarUrl({
                          name: ag.name,
                          role: ag.role,
                          coordinator: Boolean(ag.coordinator),
                        })}
                        alt={ag.name}
                        className="arch-diff-avatar"
                      />
                      <div className="arch-diff-meta">
                        <div className="arch-diff-title">
                          <strong>{ag.name}</strong>
                          <span className={`arch-action-tag ${isUpdate ? 'upd' : 'new'}`}>
                            {isUpdate ? '~UPDATE' : '+CREATE'}
                          </span>
                          <span className="arch-mini-tag">{ag.provider}</span>
                          <span className="arch-mini-tag">{ag.scope.wing}</span>
                          <span className={`arch-mini-tag ${ag.scope.access === 'read-only' ? 'ro' : 'rw'}`}>
                            {ag.scope.access}
                          </span>
                        </div>
                        <div className="arch-diff-sub">
                          {ag.role} · {ag.model || 'default model'} · paths: {ag.scope.allowedPaths.join(', ') || 'workspace'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedProposalAgent && (
                <div className="arch-prompt-inspector">
                  <div className="arch-exec-top">
                    <strong>Effective Boot Prompt — {selectedProposalAgent.name}</strong>
                    <span className="arch-mini-tag">User Prompt + Auto-Injected Natero Context</span>
                  </div>
                  <pre className="mono">{buildDefaultPreviewPrompt(room, selectedProposalAgent)}</pre>
                </div>
              )}

              {/* 4. Revise feedback bar */}
              <div className="arch-revise-row">
                <input
                  className="input"
                  placeholder="Request revision (e.g. 'Switch QA to kilocode read-only and restrict Dev to desktop/src/**')"
                  value={revisionInput}
                  onChange={(e) => setRevisionInput(e.target.value)}
                />
                <button
                  type="button"
                  className="arch-action-btn"
                  onClick={() => void handleRequestRevision()}
                  disabled={!revisionInput.trim()}
                >
                  <RefreshCw size={12} /> Revise in Chat
                </button>
              </div>

              {/* 5. Sticky Approval Gate Actions */}
              <div className="arch-gate-actions">
                <p className="arch-consequence" role="status">
                  {revising
                    ? 'You asked for a change. This version is locked until the new one arrives.'
                    : `Approve & Setup saves ${execSummary?.createCount || 0} new and ${execSummary?.updateCount || 0} changed agents and starts nobody. Approve & Launch also starts the lead or the agents marked for launch, which uses your CLI quota.`}
                </p>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void handleReject()}
                  disabled={applying}
                >
                  <XCircle size={14} /> Reject
                </button>
                <button
                  type="button"
                  className="btn arch-approve-btn"
                  onClick={() => void handleApprove(false)}
                  disabled={applying || revising}
                >
                  <CheckCircle2 size={14} /> Approve &amp; Setup
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleApprove(true)}
                  disabled={applying || revising}
                >
                  <Play size={14} /> Approve &amp; Launch
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
