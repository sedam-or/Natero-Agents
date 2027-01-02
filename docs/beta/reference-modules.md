# Source files

Every file of the application, its size, and what its opening comment says. An empty cell means the file has no opening comment.

Generated from the source at tag `v3.0.0-beta.1`.

## desktop/electron

| File | Lines | Purpose |
| --- | --- | --- |
| `main.cjs` | 6331 | - |
| `natero-bridge-guard.cjs` | 32 | - |
| `natero-ctl.cjs` | 408 | Zero-Python cross-platform natero-ctl CLI client. Connects over Windows Named Pipes (\\.\pipe\natero-*), Unix Domain Sockets, or loopback HTTP, with bounded Content-Length framing and ERROR_PIPE_BUSY (EBUSY/EAGAIN) exponential backoff. |
| `natero-mcp.cjs` | 1529 | Natero — Native Stdio MCP Server Automatically injected into agy (Antigravity CLI), claude, codex, and opencode sessions. Speaks JSON-RPC 2.0 NDJSON over stdin/stdout and proxies every tool call to the local Natero Electron HTTP orchestration server (NATERO_CTL_URL + NATERO_AGENT_TOKEN). |
| `preload.cjs` | 192 | - |
| `pty-host.py` | 404 | - |

## desktop/electron/architect

| File | Lines | Purpose |
| --- | --- | --- |
| `proposal-store.cjs` | 104 | Only settings a proposal can change. Sessions, notes and timestamps move on their own. |
| `system-context.cjs` | 1216 | AI Setup Architect System Context & Blueprint Engine Pure, fail-closed, unit-testable module for: - Generating the auto-injected Natero System Context Envelope - Safely extracting & validating `natero-blueprint` JSON proposals - Computing verified Executive Summaries & sanitized Mermaid diagrams - Atomically applying approved blueprints (preserving last_session_id) - Compiling scoped boot prompts for every Natero agent |

## desktop/electron/cli

| File | Lines | Purpose |
| --- | --- | --- |
| `catalog.cjs` | 159 | Authoritative Natero Agent CLI Catalog (26 CLIs). Supports multi-account profile env isolation, reasoning effort flags, resume metadata, WSL wrapping, and startup preflight diagnostics. |
| `commandcode.cjs` | 133 | CommandCode keeps sessions and per-project MCP servers under ~/.commandcode/projects. Every Natero agent gets its own named session, so agents of one project never share a chat. |
| `model-failover-router.cjs` | 838 | - |
| `models.cjs` | 83 | Reads the model list from the CLI itself, so the choices match the account that is signed in. |
| `runtime.cjs` | 152 | Create an isolated 0700 multi-account profile directory and return protected env overrides. Refuses path traversal, symlinks, and unknown providers. |

## desktop/electron/core

| File | Lines | Purpose |
| --- | --- | --- |
| `result.cjs` | 60 | Result&lt;T, E> discriminated union helpers for domain and boundary logic. Avoids silent catch blocks and unstructured error returns. |
| `validation.cjs` | 113 | - |

## desktop/electron/diagnostics

| File | Lines | Purpose |
| --- | --- | --- |
| `doctor-engine.cjs` | 287 | - |

## desktop/electron/engineering

| File | Lines | Purpose |
| --- | --- | --- |
| `sdlc-inspector.cjs` | 155 | - |

## desktop/electron/files

| File | Lines | Purpose |
| --- | --- | --- |
| `attachments.cjs` | 256 | Files the user hands to agents. Each is copied into the project under .natero/files, which Git ignores, together with a version an agent can read when its CLI cannot open the original. |
| `media-server.cjs` | 101 | Hands single files to Natero's own window, so large videos and PDFs stream instead of being copied through the app. Only this computer, only files that were opened, each behind a random key. |
| `page-render.cjs` | 179 | Turns an HTML page from the project into a PNG, a print PDF or an MP4, on this computer. For a video every frame is set by time: CSS and Web Animations are moved to that moment, and a page may also define window.renderFrame(seconds). |
| `zip-reader.cjs` | 51 | Reads names and chosen entries of a ZIP in memory. Nothing is ever unpacked to disk. |

## desktop/electron/insights

| File | Lines | Purpose |
| --- | --- | --- |
| `metrics-engine.cjs` | 701 | - |

## desktop/electron/integrations

| File | Lines | Purpose |
| --- | --- | --- |
| `enterprise-hub.cjs` | 411 | Enterprise App Integrations 6-State Machine & Policy Hub Manages lifecycle state for: Jira, Argo CD / K3s, GitHub Actions, Linear / GitLab, Figma / Penpot, Grafana / SigNoz, ChatOps Security invariants: - Zero raw tokens/secrets persisted in state (secretRef metadata only) - Strict SSRF block (no metadata IPs, no loopback/RFC1918 unless explicit dev allow, no file://) - Parameterized CLI probes only (shell: false, timeout &lt;= 10s) - Explicit Human Approval Gate on destructive/production actions |
| `harness-bridge.cjs` | 270 | The official CLI as a bridge, for providers that accept only certain clients. Natero starts the user's own, unchanged CLI with the user's own sign-in and asks it for one tool call. |
| `mcp-connect.cjs` | 315 | Opens connections for the gateway: local servers over stdio, remote ones over HTTP. Sign-in uses the official MCP client. |
| `mcp-gateway.cjs` | 389 | MCP gateway. Every CLI connects to Natero's own MCP server only. |
| `tool-catalog.cjs` | 324 | Connections Natero offers. Checked against the providers' own pages on 29 December 2026. |
| `tool-hub.cjs` | 819 | Flexible Tool Ecosystem & Deterministic 7+ State Integration Hub Supports: Figma, Penpot (OSS), Jira (Cloud & DC), Linear, GitHub, Argo CD / K3s, Grafana, ChatOps (Slack/Discord/Telegram), Obsidian / Notion, and Custom MCP. Security invariants: - Zero raw API tokens persisted in state or injected into agent prompts (secretRef only) - Real live probing (CLI / HTTP / JSON-RPC MCP initialize) — NEVER fakes connected on regex - Strict SSRF protection (blocks IPv4/IPv6-mapped ::ffff:, fe80:, fc/fd, metadata IPs) - Explicit allowLocalhostExplicit opt-in for local tools (Penpot plugin, local Grafana, Custom MCP) - Per-role tool scoping (roleBindings) & explicit Human Approval Gate on destructive/prod actions |
| `tool-service.cjs` | 166 | Connects the gateway to a project: its saved connections, accepted tools, secrets and log. |

## desktop/electron/knowledge

| File | Lines | Purpose |
| --- | --- | --- |
| `vault.cjs` | 415 | The project's knowledge graph, stored as an Obsidian vault in `.natero/vault/`. memory/… long-term memory. |

## desktop/electron/m3

| File | Lines | Purpose |
| --- | --- | --- |
| `fleet-ops.cjs` | 66 | Natero M3 — Fleet Operations (#51) Agent Teams DAG runner spec, role morphing, session-clean forking, fresh-context handoff summaries, safe parameterized git worktree command builder, and deterministic model/cost routing. |

## desktop/electron/m4

| File | Lines | Purpose |
| --- | --- | --- |
| `anti-rot.cjs` | 60 | Natero M4 — Anti-Rot Context Budgets, Fresh-Context Reviewer Spec & Compaction Detector (#20) Prevents context drift and confirmation bias via hard per-role token budgets (75% warn / 90% handoff), bias-stripped reviewer spawn envelopes, and compaction-rot detection. |
| `model-diversity.cjs` | 11 | - |
| `review-ops.cjs` | 36 | Natero M4 — Review Ops, Commit Trailers, Undo Checkpoints & Strict Artifacts (#55) Conversation-linked commit trailer formatter, Conventional Commit validator, git-ref turn undo checkpoint spec, CI failure-to-fix routing envelope, Mermaid securityLevel:'strict' sanitizer, and Artifacts registry validator. |

## desktop/electron/orchestration

| File | Lines | Purpose |
| --- | --- | --- |
| `agent-activity.cjs` | 72 | What a running agent is doing, read from its terminal. "Running" alone says nothing to the user. |
| `agent-manifest.cjs` | 601 | Single-Source Role Manifest (.natero/agents.json) & Per-Agent Scoped MCP Maps ANY number of user-defined agents (1..N unlimited) 1:1 to: - &lt;workspace>/.natero/agents.json - &lt;workspace>/.agents/agents/&lt;agent-id>.md - &lt;workspace>/.agents/skills/&lt;agent-id>/SKILL.md - &lt;workspace>/.agents/skills/&lt;agent-id>/workflow.md Ensures uniform discovery across Natero-Agents AND Antigravity CLI 2.0, plus strict per-agent MCP server & Natero tool allowlists. |
| `divisions.cjs` | 280 | How each division of a one-person company works, and the checks a ticket must pass. Rules are few on purpose. |
| `handoff-engine.cjs` | 344 | Explicit Ticket IDs & Bounded Structured Handoff Engine Pure, fail-closed orchestration logic: - Deterministic explicit ticket IDs (e.g. TRL-S1-01, never reusing deleted IDs) - Bounded max-cycles guard + circular delegation refusal (reuses m4/anti-rot) - Prompt-injection quarantine on untrusted handoff payloads (reuses security/prompt-injection) - Real git diff + touchedFiles collector (shell: false, 64 KiB cap) |
| `milestone-engine.cjs` | 830 | Macro-to-Micro Milestone Engine, Major-Only CEO Reports & Unified Inbox Triage Enforces: - Deterministic Milestone state machine: draft -> proposed -> active -> (needs_decision \| blocked) -> ready_for_review -> completed -> archived - Atomic Milestone -> Backlog Task decomposition (no cyclic dependencies) - Computed progress & automatic decision roll-up from Micro tasks to Macro milestones - Major-Only Concise CEO Executive Reports (summary &lt;= 450 chars, findings &lt;= 5, decisions &lt;= 3) - Unified Inbox transitions: Wake auto-reads (leaves Unread), Accept blocks quarantined without humanOverride, Reject produces a single idempotent revision reply to sender. |
| `outbox.cjs` | 72 | Messages on their way to an agent, kept in the database. queued waiting for its turn in this process sending being typed into the terminal delivered the terminal showed it held was still queued when Natero closed; goes out when the agent runs again failed did not arrive, or nobody knows; the user decides A message is typed at most once by Natero itself: one that was being typed when the app died is reported instead of sent again. |
| `role-import.cjs` | 317 | Read a team that the user already described in &lt;workspace>/.agents/skills/&lt;id>/SKILL.md. scanRoles only reads. |
| `run-log.cjs` | 271 | Runs, kept in the database. A run is one agent working on one ticket. |
| `shared-context.cjs` | 611 | Shared project context: what one agent or division needs to know from the others. The project file is the only source. |
| `stall-watch.cjs` | 72 | No ticket may go quiet without anybody knowing. When the agent that has the ticket stopped without recording a result, it is reminded once. |
| `worktree-manager.cjs` | 613 | Git Worktree Per-Task Isolation & 24-Hour Branch TTL Reaper Executes IC agents in isolated git worktrees (default `.worktrees/&lt;ticket-id>`, registered in `.git/info/exclude`, optional sibling `../wt-&lt;agent>-&lt;ticket>`) with strict 24h branch TTL tracking and dirty-safe cleanup (never force-deletes uncommitted work). |

## desktop/electron/platform

| File | Lines | Purpose |
| --- | --- | --- |
| `os-profile.cjs` | 85 | OS-adaptive runtime profile for Natero's focused desktop targets: Linux (.AppImage) and Windows (.exe — NSIS Installer & Portable). |
| `paths.cjs` | 216 | Cross-platform data directory resolution: - Explicit NATERO_DATA_DIR override (trimmed, resolved) - Linux: $XDG_DATA_HOME/natero (fallback ~/.local/share/natero) - macOS: ~/Library/Application Support/Natero (or electronUserData) - Windows: electronUserData (fallback %APPDATA%\Natero) |
| `process-tree.cjs` | 87 | The programs an agent started, and their programs, so that "stop" can mean all of them and Natero can say how many are really gone. |
| `project-paths.cjs` | 33 | The screen may only point at folders inside a project the user opened (R-91). |
| `win32-shell.cjs` | 244 | Deep module encapsulating Windows 11 desktop conventions, shell resolution, Fluent 2 window options, WSL2 discovery, and external terminal popout logic. |

## desktop/electron/preview

| File | Lines | Purpose |
| --- | --- | --- |
| `artifact-watcher.cjs` | 625 | Preview Studio Artifact Watcher & Safe Media Inspector Discovers Photo, Video, and Website deliverables created by ANY agent role across the workspace and isolated Git worktrees, parses image dimensions without native deps, sandboxes unsafe SVG content, detects live localhost dev servers from agent PTYs, and reads Git HEAD versions for Before/After split comparison. Security invariants: - Strict workspaceRoot path confinement (canonical realpath + null-byte rejection) - TOCTOU-safe file reads via fs.openSync + fs.fstatSync + fs.readFileSync(fd) - Parameterized git calls only (execFile with shell: false, timeout &lt;= 6000ms) |
| `static-server.cjs` | 78 | Shows a page the way a browser would, with its own styles and scripts. Only the folder of that page, only known file types, only this computer. |

## desktop/electron/pty

| File | Lines | Purpose |
| --- | --- | --- |
| `adapter.cjs` | 221 | Safe write helper for child stdin pipes — prevents uncaught ERR_STREAM_WRITE_AFTER_END crashes. |
| `win32-bridge.cjs` | 244 | Windows PTY bridge exposing the same JSON-line stdio contract as `pty-host.py`: - Preferred: native `node-pty` (ConPTY, Windows 10 1809+) with idempotent single-kill guard (0xc0000374). - Fallback: direct piped process spawn (shell: false, windowsHide: true) so interactive PowerShell / CLI sessions launch reliably even when native node-pty binaries are absent (e.g. |

## desktop/electron/qa

| File | Lines | Purpose |
| --- | --- | --- |
| `tool-provisioner.cjs` | 274 | QA, CI & Security Tool Provisioner Detects local developer/QA/DevSecOps CLIs and provides allowlisted, parameterized (shell: false) execution with: - 256 KiB output cap - Secret redaction - Prompt-injection envelope wrapping for external CI logs - Signed Evidence JSON + SHA-256 written to .natero/evidence/ (git-excluded) |

## desktop/electron/reports

| File | Lines | Purpose |
| --- | --- | --- |
| `report-page.cjs` | 223 | One page for reading in Natero and for the PDF, so both always say the same. No scripts, no outside content. |

## desktop/electron/security

| File | Lines | Purpose |
| --- | --- | --- |
| `agent-guard.cjs` | 214 | PreToolUse hook for Antigravity (`.agents/hooks.json`). Reads one tool call on stdin and answers on stdout. |
| `approvals.cjs` | 66 | Human approvals. An agent can ask, only the app window can answer. |
| `boundary-firewall.cjs` | 458 | Agnostic Pluggable Boundary Firewall, Step-Budget Circuit Breaker & Fuzzy Parser Modes: - 'strict' : Hard-blocks path/tier violations & emits security alert - 'advisory' : Allows creative/exploratory edits while recording explicit warnings - 'off' : Disables scope checks (still ALWAYS blocks null bytes & ../ traversal!) |
| `broker-adapters.cjs` | 159 | - |
| `guards.cjs` | 241 | - |
| `idempotency.cjs` | 76 | Bounded TTL Idempotency-Key store for mutating orchestration/MCP routes. Prevents duplicate execution on retries (e.g. |
| `prompt-injection.cjs` | 62 | Deterministic prompt-injection & hidden-directive scanner for untrusted inputs (Jira/Linear/GitHub tickets, fetched web content, client feedback, external MCP text). |
| `secret-broker.cjs` | 113 | Zero-read secret broker provider registry (8 enterprise secret managers). Secrets are fetched ephemerally at launch into a sanitized child env and scrubbed from all stdout/stderr/MCP/log streams — NEVER written to disk. |
| `workspace-logo.cjs` | 139 | Workspace Logo Security Validator Strictly enforces raster-only image uploads (PNG, JPEG, WebP) by magic bytes, caps input payload size (&lt;= 2 MiB), and explicitly rejects SVG/XML/HTML/script payloads to eliminate stored XSS and polyglot attacks. |

## desktop/electron/state

| File | Lines | Purpose |
| --- | --- | --- |
| `db.cjs` | 181 | The SQLite file behind Natero's data. Every project and every item in one of its lists is its own row with its own version, so a save writes only what changed, inside one transaction. |
| `merge.cjs` | 163 | Three-way merge for Natero state. Two writers (the window and the agents) edit the same JSON document. |
| `store.cjs` | 472 | - |

## desktop/electron/transport

| File | Lines | Purpose |
| --- | --- | --- |
| `endpoint.cjs` | 83 | Resolve a private, current-user-only IPC endpoint for the local orchestration server: - Windows: Named Pipe (\\.\pipe\natero-&lt;hash>-&lt;pid>) - POSIX: Unix Domain Socket (0600) inside a 0700 directory |

## desktop/src

| File | Lines | Purpose |
| --- | --- | --- |
| `App.tsx` | 2021 | - |
| `main.tsx` | 17 | - |
| `state-sync.ts` | 124 | Keeps the window's copy of the project data in step with the main process. Agents write to the same data, so every copy handed to React carries `sync_base`: the version it was made from. |
| `types.ts` | 1388 | - |

## desktop/src/components

| File | Lines | Purpose |
| --- | --- | --- |
| `ActionButton.tsx` | 258 | - |
| `AgentStudio.tsx` | 1719 | - |
| `ArchitectureDiagram.tsx` | 429 | - |
| `BacklogBoard.tsx` | 978 | Opens this ticket's details, for example when the status line asks for a review. |
| `CommandCenterPane.tsx` | 974 | A ticket that the board should show, set by the status line. |
| `ConsoleWorkspace.tsx` | 596 | - |
| `EngineeringPane.tsx` | 296 | - |
| `ErrorBoundary.tsx` | 32 | Without this, one faulty view leaves the whole window blank while the agents keep running. |
| `MailInbox.tsx` | 512 | - |
| `MemoryVault.tsx` | 538 | - |
| `MessageComposer.tsx` | 126 | Unsent text per project, so it is still there after a visit elsewhere. |
| `ModelInput.tsx` | 56 | Model field that offers the models the CLI itself reports; any other id can still be typed. |
| `NateroLogoMark.tsx` | 53 | Natero v2.0.0 Signature Mark — "The Convergence Aperture" Zero generic 'N' monogram · Zero gradients · 48x48u optical grid Three 120-deg converging relay blades around one Operator Signal Pivot. |
| `NateroMascot.tsx` | 347 | - |
| `OpcInsightsDashboard.tsx` | 499 | - |
| `PdfReader.tsx` | 318 | One page: drawn when it comes near the screen, with real text on top for selecting and searching. |
| `PreviewStudioPane.tsx` | 648 | - |
| `ProjectMenu.tsx` | 497 | - |
| `RealTerminalPane.tsx` | 375 | - |
| `ReportReader.tsx` | 41 | The whole report as a page to read. The PDF is made from the same page. |
| `SafetyPanels.tsx` | 199 | Shown when the project data cannot be read. Nothing is replaced until the user picks a backup. |
| `SetupArchitectPane.tsx` | 1018 | - |
| `TeamSetupWizard.tsx` | 840 | - |
| `TicketExtras.tsx` | 120 | Checks by someone who did not make the work. The user may decide against them, with a reason. |
| `ToolsHubPane.tsx` | 909 | - |
| `TooltipProvider.tsx` | 164 | - |
| `WindowsOnboardingBanner.tsx` | 86 | - |
| `WorktreePanel.tsx` | 182 | - |

## desktop/src/files

| File | Lines | Purpose |
| --- | --- | --- |
| `attachments.tsx` | 105 | Files on their way to agents: copied into the project, then made readable. |
| `derive.ts` | 96 | - |
| `pdf.ts` | 33 | PDF scripts, forms and remote parts stay off: the file is only drawn. |

## desktop/src/places

| File | Lines | Purpose |
| --- | --- | --- |
| `CeoRoom.tsx` | 319 | Something about a waiting run or message changed. |
| `DivisionRooms.tsx` | 85 | One room per division: how it works, who is in it and what is open. Nothing of the others (T-12). |
| `PlaceNav.tsx` | 50 | The one navigation: the project on top, five places, and "Stop all" while something runs. |
| `useWaiting.ts` | 27 | What waits for the user but is not part of the project document. |

## desktop/src/text

| File | Lines | Purpose |
| --- | --- | --- |
| `en.ts` | 109 | Everything the five places say. Components take their words from here (R-53). |

## desktop/src/utils

| File | Lines | Purpose |
| --- | --- | --- |
| `decisions.ts` | 192 | Stable while the same thing is waiting. |
| `next-step.ts` | 141 | A ticket whose earlier tickets are all finished. |
| `roleAvatar.ts` | 36 | - |
| `terminalTheme.ts` | 193 | - |
| `useGuide.ts` | 21 | An explanation strip that stays closed once the user has said "Got it". |
