import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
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

const ARCHITECT_CLIS = ['antigravity', 'kilocode', 'opencode', 'freebuff', 'claude', 'codex', 'gemini'];

const STARTER_PROMPTS = [
  'Buatkan tim 4 agent: CEO Lead (read-only), Architect (read-only docs/), Fullstack Dev (read-write desktop/src/), dan QA Cross-Model (read-write tests/)',
  'Buatkan pasangan Security Auditor (read-only) + QA Verifier dengan CLI berbeda agar anti-yes-man',
  'Audit & perbaiki system prompt, scope allowedPaths/deniedPaths, serta rules untuk agent yang sudah ada di proyek ini',
  'Buatkan 2 wing terpisah: Engineering (dev/qa) dan Growth (marketing/copywriting noCodeEdit read-only)',
];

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
    '- Native `natero` MCP tools attached (agents_list, agents_delegate, memory_*, tasks_*, mail_*, blueprint_preview).',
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
  const [architectAgent, setArchitectAgent] = useState<Agent | null>(null);
  const [sessionRunning, setSessionRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [promptInput, setPromptInput] = useState('');
  const [revisionInput, setRevisionInput] = useState('');

  // Proposal Review Gate state
  const [blueprint, setBlueprint] = useState<ArchitectBlueprint | null>(null);
  const [execSummary, setExecSummary] = useState<ArchitectExecutiveSummaryComputed | null>(null);
  const [mermaidSafe, setMermaidSafe] = useState('');
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [selectedProposalAgent, setSelectedProposalAgent] = useState<ArchitectBlueprintAgent | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [applying, setApplying] = useState(false);
  const lastScannedLenRef = useRef(0);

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
        if (alive && res?.ok) setContextPreview(res.context);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, room.id, room.agents.length, autoApply]);

  const parseRawProposal = async (rawText: string, silent = false) => {
    if (!window.nateroAPI.architect) return;
    const res = await window.nateroAPI.architect.parseBlueprint({ room, rawText });
    if (res.ok && res.blueprint && res.executiveSummary) {
      setBlueprint(res.blueprint);
      setExecSummary(res.executiveSummary);
      setMermaidSafe(res.mermaidSafe || '');
      setParseErrors([]);
      setSelectedProposalAgent(res.blueprint.agents[0] || null);
      setPasteMode(false);
      if (!silent) onNotify('Proposal ready — review Executive Summary & Architecture Diagram before approving.');
    } else if (!silent) {
      setParseErrors(res.errors || ['Could not parse natero-blueprint JSON.']);
    }
  };

  // Auto-detect emitted ```natero-blueprint blocks from the live Architect CLI output
  useEffect(() => {
    if (!open || !architectAgent) return;
    const timer = window.setInterval(async () => {
      try {
        const buf = await window.nateroAPI.ptyBuffer(architectAgent.id);
        const plain = buf?.plain || '';
        if (plain.length === lastScannedLenRef.current) return;
        lastScannedLenRef.current = plain.length;
        if (plain.includes('"schemaVersion"') && plain.includes('```')) {
          await parseRawProposal(plain, true);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2200);
    return () => window.clearInterval(timer);
  }, [open, architectAgent?.id]);

  if (!open) return null;

  const startArchitect = async (initialPrompt?: string, forceRestart = false) => {
    if (!window.nateroAPI.architect) {
      onNotify('Architect IPC bridge unavailable — rebuild desktop app.');
      return;
    }
    setStarting(true);
    try {
      const res = await window.nateroAPI.architect.startSession({
        room,
        provider: selectedCli,
        autoApply,
        initialPrompt: initialPrompt || undefined,
        cols: 100,
        rows: 26,
      });
      if (!res.ok || !res.agent) {
        onNotify(res.error || `Failed to launch ${selectedCli}`);
      } else {
        setArchitectAgent(res.agent);
        if (res.context) setContextPreview(res.context);
        setSessionRunning(true);
        lastScannedLenRef.current = 0;
        if (forceRestart) {
          onNotify(`Restarted Setup Architect with ${selectedCli}`);
        } else {
          onNotify(`Setup Architect ready (${selectedCli}) — Natero System Context injected`);
        }
      }
    } finally {
      setStarting(false);
    }
  };

  const handleSendPrompt = async (textOverride?: string) => {
    const text = (textOverride ?? promptInput).trim();
    if (!text) return;
    if (!architectAgent || !sessionRunning) {
      setPromptInput('');
      await startArchitect(text);
      return;
    }
    const framed = `${text}\n\n(Reminder: Return a concise Executive Summary + one fenced \`\`\`natero-blueprint\`\`\` JSON block with schemaVersion 1 showing wings, agents, scope, model, harness, and relations. Do NOT apply writes until I approve.)`;
    await window.nateroAPI.ptyWrite({ agentId: architectAgent.id, data: framed + '\r' });
    setPromptInput('');
    onNotify('Sent prompt to Setup Architect');
  };

  const handleRequestRevision = async () => {
    const feedback = revisionInput.trim();
    if (!feedback) {
      onNotify('Write what you want revised before sending back to Architect.');
      return;
    }
    await handleSendPrompt(`Revise the previous proposal based on this feedback and emit an updated Executive Summary + natero-blueprint JSON:\n${feedback}`);
    setRevisionInput('');
  };

  const handleScanTerminal = async () => {
    if (!architectAgent) return;
    const buf = await window.nateroAPI.ptyBuffer(architectAgent.id);
    await parseRawProposal(buf?.plain || '', false);
  };

  const handleApprove = async (launch: boolean) => {
    if (!blueprint || !window.nateroAPI.architect) return;
    setApplying(true);
    try {
      const res = await window.nateroAPI.architect.applyBlueprint({
        roomId: room.id,
        blueprint,
        approved: true,
        launch,
      });
      if (!res.ok || !res.room) {
        onNotify(res.error || 'Failed to apply blueprint.');
        return;
      }
      const d = res.diffSummary;
      onApplied(res.room, launch ? res.launchAgentIds || [] : []);
      onNotify(
        `Applied approved setup: +${d?.created.length || 0} created, ~${d?.updated.length || 0} updated, ${d?.memoryAdded || 0} memory, ${d?.tasksAdded || 0} tasks${launch ? ` · launched ${res.launchAgentNames?.length || 0}` : ''}`
      );
      setBlueprint(null);
      setExecSummary(null);
      setMermaidSafe('');
      setSelectedProposalAgent(null);
    } finally {
      setApplying(false);
    }
  };

  const handleReject = () => {
    setBlueprint(null);
    setExecSummary(null);
    setMermaidSafe('');
    setSelectedProposalAgent(null);
    setParseErrors([]);
    onNotify('Proposal rejected — zero changes were written.');
  };

  const existingNames = room.agents.map((a) => a.name);
  const liveStatus: AgentRunStatus = architectAgent
    ? statusByAgent[architectAgent.id] || (sessionRunning ? 'running' : 'idle')
    : 'idle';

  return (
    <div className="architect-overlay" role="dialog" aria-label="Natero Setup Architect">
      <header className="architect-header">
        <div className="architect-header-left">
          <div className="architect-title-row">
            <Wand2 size={17} color="var(--accent)" />
            <h2>Setup Architect</h2>
            <span className={`architect-gate-pill ${blueprint ? 'awaiting' : ''}`}>
              <ShieldCheck size={12} />
              {blueprint ? 'Awaiting Your Approval' : autoApply ? 'Auto-Apply Opt-In' : 'Proposal-First Gate'}
            </span>
          </div>
          <p>
            Chat with <strong>{selectedCli}</strong> to design prompts, roles, scope &amp; teams — Natero injects MCP rules automatically and blocks writes until you approve.
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Setup Architect">
          <X size={16} />
        </button>
      </header>

      <div className="architect-shell">
        {/* LEFT PANE: LIVE ARCHITECT CLI CHAT */}
        <section className="architect-chat-pane">
          <div className="architect-cli-bar">
            <div className="architect-cli-pills">
              {ARCHITECT_CLIS.map((id) => {
                const preset = PROVIDER_PRESETS.find((p) => p.id === id);
                const installed = Boolean(detectedClis[id]);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`architect-cli-chip ${selectedCli === id ? 'active' : ''} ${!installed ? 'missing' : ''}`}
                    onClick={() => setSelectedCli(id)}
                    title={installed ? `Detected: ${detectedClis[id]}` : `${id} not detected on PATH`}
                  >
                    <span className={`cli-dot-mini ${installed ? 'on' : ''}`} />
                    {preset?.label || id}
                  </button>
                );
              })}
            </div>

            <div className="architect-cli-actions">
              <label className="architect-mode-toggle" title="Allow MCP write tools only after you opt in">
                <input
                  type="checkbox"
                  checked={autoApply}
                  onChange={(e) => setAutoApply(e.target.checked)}
                />
                <span>Auto-Apply via MCP</span>
              </label>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => void startArchitect(undefined, Boolean(architectAgent))}
                disabled={starting}
              >
                {starting ? <RefreshCw size={12} className="spin" /> : <Play size={12} />}
                {architectAgent ? 'Restart CLI' : `Launch ${selectedCli}`}
              </button>
            </div>
          </div>

          <div className="architect-context-drawer">
            <button
              type="button"
              className="architect-context-toggle"
              onClick={() => setShowContext((v) => !v)}
            >
              <span>
                <Sparkles size={12} /> Auto-Injected Natero System Context ({contextPreview.length.toLocaleString()} chars · MCP rules + roster + scope policy)
              </span>
              {showContext ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showContext && (
              <pre className="architect-context-pre mono">{contextPreview || 'Loading Natero context envelope...'}</pre>
            )}
          </div>

          <div className="architect-starters">
            {STARTER_PROMPTS.map((sp, i) => (
              <button
                key={i}
                type="button"
                className="architect-starter-chip"
                onClick={() => setPromptInput(sp)}
                title={sp}
              >
                {sp}
              </button>
            ))}
          </div>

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
                <Wand2 size={28} color="var(--accent)" />
                <strong>Ready to design {room.name}&apos;s AI squad</strong>
                <p>
                  Write your prompt below (or pick a starter chip) and Natero will boot <strong>{selectedCli}</strong> with native MCP rules, current roster, anti-yes-man diversity policy, and mandatory Executive Summary + Diagram output.
                </p>
              </div>
            )}
          </div>

          <div className="architect-input-bar">
            <textarea
              className="input architect-prompt-input"
              rows={2}
              placeholder="Describe the agents, system prompts, scope (read-only/write + paths), models, and CLI harnesses you want..."
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSendPrompt();
                }
              }}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleSendPrompt()}
              disabled={starting || !promptInput.trim()}
            >
              <Send size={13} /> {architectAgent ? 'Send' : 'Start & Send'}
            </button>
          </div>
        </section>

        {/* RIGHT PANE: APPROVAL GATE (EXECUTIVE SUMMARY + DIAGRAM + DIFF) */}
        <section className="architect-preview">
          <div className="architect-preview-head">
            <div>
              <h3>Proposal Review Gate</h3>
              <span>Executive Summary · Architecture Diagram · Diff Preview</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {architectAgent && (
                <button type="button" className="btn btn-sm" onClick={() => void handleScanTerminal()}>
                  <RefreshCw size={12} /> Scan Output
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPasteMode((v) => !v)}
              >
                <ClipboardPaste size={12} /> Paste JSON
              </button>
            </div>
          </div>

          {pasteMode && (
            <div className="architect-paste-box">
              <textarea
                className="textarea mono"
                rows={6}
                placeholder='Paste fenced ```natero-blueprint JSON or raw { "schemaVersion": 1, ... }'
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-sm" onClick={() => setPasteMode(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => void parseRawProposal(pasteText, false)}
                >
                  Validate Proposal
                </button>
              </div>
            </div>
          )}

          {parseErrors.length > 0 && (
            <div className="architect-error-box">
              <AlertTriangle size={14} />
              <div>
                <strong>Proposal validation failed:</strong>
                <ul>
                  {parseErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {!blueprint || !execSummary ? (
            <div className="architect-preview-empty">
              <ShieldCheck size={32} color="var(--accent)" />
              <h4>Zero changes written yet</h4>
              <p>
                After you prompt the Architect CLI, Natero intercepts the <code>natero-blueprint</code> proposal and renders an <strong>Executive Summary</strong> + <strong>Architecture Diagram</strong> here for your explicit approval.
              </p>
              <div className="architect-checklist">
                <span>1. Describe goals, roles, scopes &amp; harnesses in chat</span>
                <span>2. Review Executive Summary &amp; visual SVG diagram</span>
                <span>3. Approve &amp; Setup — or send revisions back to chat</span>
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
                <button type="button" className="btn btn-sm" onClick={() => void handleRequestRevision()}>
                  <RefreshCw size={12} /> Revise in Chat
                </button>
              </div>

              {/* 5. Mandatory Approval Actions */}
              <div className="arch-gate-actions">
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleReject}
                  disabled={applying}
                >
                  <XCircle size={14} /> Reject
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleApprove(false)}
                  disabled={applying}
                >
                  <CheckCircle2 size={14} /> Approve &amp; Setup
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleApprove(true)}
                  disabled={applying}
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
