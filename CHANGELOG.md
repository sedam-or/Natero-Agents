# Changelog

## [3.0.0-beta.1] - 2026-12-31

A beta for trying out. Keep a copy of your projects, and report what breaks.

### Known limits

- A command that an agent runs can read that agent's session token, because both run under your account. The token carries only that agent's rights and cannot approve anything.
- Only Antigravity agents are kept from changing Git hooks. Other CLIs rely on their own permissions.
- Search with Ctrl+K and an Indonesian interface are not in yet.

First stage of the v3 rebuild.

### Added

- A room for each of the eight divisions, under Work, with its open tickets, its agents and how it works.
- A ticket shows the goal it serves, and opens its terminal, the CEO or the project knowledge in one click.
- "Ask the CEO" takes the ticket or division along with your message. You can remove it before sending.
- A plan waiting for approval lists its tickets in order and about how many runs it takes.
- Business agents cannot hand over or merge code, and technical agents cannot use advertising tools. A refusal is recorded.
- A ticket gets the matching check when an agent publishes, sends, deploys or takes a payment through a connected tool.

- **Five places:** CEO room, Work, Agents, Results and Settings, in one sidebar. Natero opens in the CEO room.
- **CEO room:** what changed since your last visit, one list of everything waiting for you, work in progress, the eight divisions, and the message box.
- A new look in mint and deep green, light and dark. Every screen passes the automatic WCAG 2.2 AA check.
- A ticket is merged only after you approve it, and never while one of its checks has failed.
- **Stop all:** one button ends every agent and the programs they started, and says how many processes stopped.
- Runs have a status, a reason and a limit per ticket and per day. A warning comes at 80 percent.
- A message that does not reach its agent stays listed until you send it again or discard it.

### Changed

- Project data is kept in a SQLite database. Data from 2.3.0 is moved over once; its `state.json` stays as it was, so you can go back.
- Electron 45.8.3.

### Removed

- The Android companion (`mobile/`) and its web screen. v3 is a desktop app.
- The 3D office, the setup guides, the Security and CLI panel, the QA drawer, the inline browser and the integrations strip. Status stays on the status line and the agent list.

### Fixed

- When you and an agent change the same thing at the same moment, the change saved first stays and you are told, instead of yours replacing it without a word.
- The CEO Lead is told when the last active ticket is finished, so a promised report no longer goes missing.

- An agent whose ticket is finished goes back to the project folder for new work, so the result no longer ends up in the old ticket's folder.

- Antigravity agents can no longer change the Git hooks or Git settings of a project.

- An agent stopped by Antigravity's quota dialog is now reported as out of quota instead of looking busy.

- The window can only point at folders inside a project you opened.
- A connected server is reached at the address that was checked, even if its name changes address right after. Redirects from such a server are no longer followed.

- CommandCode sessions no longer all look resumable, and no `.commandcode` folders are left behind.
- A report that waits for your decision always names the decision.
- Help links open pages that exist.

## [2.3.0] - 2026-12-27

Agents share what they know, their work arrives in your project, and nothing you see is a placeholder. Tested with real teams on Antigravity CLI 1.6.4 and CommandCode 1.100.3, from the first proposal to merged and passing code. The 2.3.0 betas below are part of this release.

### Added

- **Finished work reaches your project:** When a ticket is done, the status line offers **Merge**. Natero commits what the agent left open, merges the ticket's branch into the branch you have open, and pushes nothing. If both sides changed the same file, your project stays as it was and you see which file it is.
- **Review in one place:** **Review** opens the ticket with the files it changed and the difference. Approve it, or send it back with a note that reaches its agent.
- **Tickets get the files they build on:** When an earlier ticket is done, its files are brought into the folder of the ticket that waits for it. `.env` files, keys and Natero's own files are never committed.
- **Order in a proposal:** The Setup Architect can say which tickets wait for others, so testing starts after the code exists.
- **Models from your CLI:** Model fields list what Antigravity, CommandCode or OpenCode offers on your account. Unknown names are refused with suggestions instead of failing when the agent starts.
- **Quota handling:** Natero notices when a CLI has run out of quota. You can switch the agent to its next CLI with one click or let it switch by itself. It keeps its ticket and folder.
- **Business numbers from agents:** `metrics_record` stores what an agent read from a connected source. The Cockpit shows where each number comes from, and "No data yet" when there is none.
- **Working page preview:** Preview Studio shows a page with its own styles and scripts, also from tickets that are not merged. **Approve** and **Request Revision** reach the agent.

### Changed

- A status line says where you are, what the agents are doing, when one needs your permission, and what to do next. The workspace shows which version you are running.
- CommandCode agents read, run tests and commit without asking. Pushing always asks, and `.env` and key files stay closed.
- Fewer buttons and plainer words. The team wizard no longer opens by itself in an empty project.
- Text is never smaller than 11 px, and terminal colours keep a readable contrast.
- Agents are placed in the right wing of the architecture diagram, and its labels no longer cover the cards. Cards can be used with the keyboard.

### Fixed

- A message from another agent could answer an open permission question. Messages now wait until you have answered.
- Work that the lead delegated started in your project folder instead of the ticket's own copy, unless it was the first ticket. Every ticket now has its own folder, and an agent that is still busy moves there when it is done.
- An agent could mark its own ticket as done, and waiting tickets then started without your review. Only you can approve a ticket now; an agent that says "done" moves it to **Review**.
- Tickets that agents added could get another prefix than the first tickets of the project.
- Delegated work was recorded on the first ticket a prompt mentioned, often a finished one. The receiver got the wrong brief, and its real ticket was not offered after a crash.
- The Kanban board had no column layout and stacked its columns. The Doctor and Security windows had no background.
- Antigravity did not start when a model id that names its effort was combined with an effort setting.
- Terminals were three columns too wide, so the ends of lines were cut off.
- Antigravity could not read Natero's `hooks.json`, so the secret guard never ran; your own hooks are now kept.
- Read-only agents no longer start with permission prompts switched off, and Antigravity's file writes are refused for them.
- CommandCode agents had no Natero tools, and shared one conversation. Each now has its own.
- A new coordinator could resume the Setup Architect's conversation.
- Approve & Launch now sends the first ticket, tickets are numbered, delegated work moves on the board, and `in_progress` is accepted.
- Role files replaced by an approval are backed up in `.natero/backup/`.
- "Running dev servers" lists only addresses that answer. If a view fails, the window offers a reload instead of staying blank.

### Removed

- **Remote & Mobile** and **Decision Ledger** in the More menu. The first created pairing links for a connection that never started, the second was always empty. Decisions are in Hub, under Inbox.
- "Sync MCPs" in the Cockpit, which reported success without reading anything.

## [2.3.0-beta.2] - 2026-12-25

### Knowledge vault

- Each project has an Obsidian vault in `.natero/vault/` with linked notes for memory, milestones, tickets and agents. It replaces `.natero/memory/*.md`, the linked external vault, the Obsidian REST probe and QMD.
- New tools `knowledge_read` and `knowledge_search`. `obsidian_search` is gone.
- Start prompts include at most about 6,000 characters per memory section instead of 24,000; the rest is listed by name.
- Edits made to memory files are applied after your approval.

Pre-release on `dev`.

### Added

- **Shared context between agents and divisions:** Every agent starts with a current brief: milestones, its ticket, results it builds on, work in its division, and news from other agents since it last looked. Agents read it again at any time with `context_get`. See [Shared Context and Persistence](docs/guides/shared-context.md).
- **Ticket notes and dependencies:** `tasks_update` shares progress, questions, decisions and results. A ticket cannot start before the tickets it depends on are done, and Natero tells a running owner or the coordinator when it can.
- **Memory approval and division memory:** Memories proposed by agents wait for your approval. They can be limited to one division, and the same key replaces the earlier version.
- **Continue after a crash:** Interrupted tickets are shown with what was finished. Repeated actions return the earlier result instead of running twice.
- **Data recovery screen:** If the project data is damaged, nothing is overwritten and you choose which backup to restore.
- **Role import:** Read a team from `.agents/skills`, review conflicts, then approve it.
- **Approval requests in the window:** Sensitive tool actions wait for your answer, which counts once.

### Changed

- Milestone tasks keep their dependencies after approval. Before, they were dropped.
- Approving a question on a ticket sends the answer to the agent and lets the work go on. Before, it closed the ticket.
- Agents can only move, hand over or change tickets that are theirs or in their charge, and read only their own mail and private memory. The coordinator sees everything.
- The team setup changes only what a proposal names, and an approval applies once.

### Fixed

- Changes made in the window and by agents at the same moment are merged instead of overwriting each other.

## [2.2.0] - 2026-12-24

### Added

- **First-Class CommandCode CLI (`cmd`) & 5-State OmniRoute / 9Router Failover Router (`model-failover-router.cjs`):** Full CommandCode CLI integration (`defaultModel: deepseek/deepseek-v4.1-flash`, `--effort`, `--local-only`, `.commandcode/mcp.json` sync), deterministic 5-state circuit breaker (`CLOSED → DEGRADED → OPEN_COOLDOWN → HALF_OPEN_PROBE → EXHAUSTED_ALL`), precedence-ordered PTY failure detection (`AUTH > QUOTA > OVERLOAD > RATE_LIMIT`), Michael Nygard decorrelated jitter, single-flight canary mutex, NVM/Volta/fnm Node `>= 22.22.2` resolver, strict `Tier-A ↛ Tier-C` Data-Tier Firewall, loopback SSRF guard, and `natero.handoff/v2` bounded warm handoff envelopes.
- **OPC Business Cockpit & Zero-Dependency Tufte SVG Charts (`metrics-engine.cjs`, `OpcInsightsDashboard.tsx`):** Strict CSP L3 zero-dependency SVG visualizations combining local agent delivery with live read-only **Meta Ads**, **Google Ads**, **GA4**, **PostHog**, and **Stripe** MCP streams — featuring Avinash Kaushik Blended MER + `1.35×` Attribution Drift alerts, Byron Sharp Creative Fatigue Index (`CFI`), Peep Laja Funnel Leak Share, honest zero-fake-data empty states, and HMAC-SHA256 120s single-use `Propose → Confirm` mutation gates.
- **Isolated Engineering SDLC Pillar (`sdlc-inspector.cjs`, `EngineeringPane.tsx`):** Dedicated division bulkhead separating Live CLI PTY, Git branches, `.worktrees/<ticket-id>` leases, Conventional Commits, draft changelogs, and technical handoff mail from Business/GTM threads to eliminate context rot.
- **Knowledge Vault: Karpathy 3-Tier Context-as-RAM & Obsidian Sync (`obsidian-sync.cjs`, `MemoryVault.tsx`):** 20,000-token RAM meter (`Hot 6k` / `Warm 8k` / `Cold 6k`), 8-state Obsidian sync with `.obsidian/` and symlink hard confinement, loopback-only Local REST API probe, conflict-safe YAML+`[[Wikilinks]]` writes, **JSON Canvas 1.0 (`.canvas`)** fleet export, and `qmd` hybrid search with built-in pure-JS BM25 fallback (`<= 3,000 tok`).
- **Self-Healing Doctor Diagnostics & Agent-Friendly MCP/CLI Parity (`doctor-engine.cjs`, `natero-mcp.cjs` v2.2.0, `natero-ctl.cjs`):** Top-bar **Doctor** modal plus 6 new MCP tools (`natero_doctor`, `natero_setup_guide`, `natero_fix_tool`, `failover_status`, `metrics_query`, `obsidian_search`) and full `natero-ctl` CLI parity with dry-run-first `REM-*` remediations.
- **3D Architectural Office Overhaul (`ThreeOfficeScene.ts`):** Carved a true Floor-2 stairwell atrium (`x ∈ [+6.6, +11.6]`) joined to `upperLanding` with a 16-step oak+charcoal staircase, steel stringers, glass balustrades, and automated AABB zero-overlap verification, plus procedural Dark/Light Sky Horizon Dome, exterior skyline silhouettes, courtyard trees, 4 framed wall paintings, Floor-1 Sprint Kanban Whiteboard, and division floor pods.
- **Unified Milestones ↔ Linear-Clean Kanban & 5-Pillar Calm Navigation (`App.tsx`, `CommandCenterPane.tsx`, `BacklogBoard.tsx`):** Consolidated 9 top-bar tabs into 5 calm pillars (`Cockpit`, `Engineering`, `Studio`, `Knowledge`, `Hub`), embedded unified Milestones Ribbon + Lineage Connector + drag-and-drop Kanban inside `Cockpit`, and added Studio orientation & live misconfiguration Do/Don't guardrails.

## [2.0.0] - 2026-12-22

### Added

- **Flexible Tool Ecosystem Hub (`tool-hub.cjs`, `ToolsHubPane.tsx`):** 7-state deterministic lifecycle (`not_configured` -> `setup_required` -> `configuring` -> `verifying` -> `connected_healthy` / `degraded_retry` / `rate_limited` / `auth_expired` / `paused_disabled`) with friendly 3-step guided setup, real live HTTP/MCP/CLI handshake probing, Zero-Read Secret Broker validation, per-role tool scoping, and explicit Human Approval Gates for **Figma MCP**, **Penpot MCP (OSS)**, **Jira**, **Linear (`/readonly`)**, **GitHub**, **Argo CD / K3s**, **Grafana**, **ChatOps**, **Obsidian/Notion**, and **Custom MCP** servers.
- **Cross-Role Preview Studio (`artifact-watcher.cjs`, `PreviewStudioPane.tsx`):** Dedicated `Preview` tab auto-discovering Photo, Video, and HTML deliverables plus live `localhost` dev servers across workspace &amp; Git worktrees, featuring zoom/pan, alpha checkerboard, Git `HEAD` Before/After split-compare, XSS-sanitized SVG preview, `-1f/+1f` video frame stepping with pinned timestamps, multi-viewport web testing (`1440px` / `1280px` / `768px` / `390px`), and 1-click `Approve` / `Request Revision -> Agent Mail`.
- **True 3D Interactive Telemetry Office (`ThreeOfficeScene.ts`, `HumanoidRig.ts`, `AdaptiveQualityMonitor.ts`):** Lazy-loaded Three.js WebGL 2-floor studio with 360° `OrbitControls`, camera presets, 12+ bone articulated humanoid rigs (seated typing/mousepad gestures, collision-free A* staircase navigation), monotonic `AdaptiveQualityMonitor`, automatic 2D WebGL fallback, and 100% live workspace telemetry (zero hardcoded dialogue).
- **Agnostic Boundary Firewall, Step-Budget Breaker &amp; Honest Risk Engine (`boundary-firewall.cjs`, `risk-analyzer.cjs`):** Pluggable `strict` / `advisory` / `off` firewall, Tier-C env scrubbing, auto-generated `.agents/hooks.json`, ping-pong &amp; step-budget circuit breaker, resilient fuzzy output parser for non-strict agents, and Honest Risk &amp; Consequence disclosure during One-Time Setup.
- **New Signature Brand Identity (*The Convergence Aperture*) &amp; *Precision Instrumentalist* Design System (`NateroLogoMark.tsx`, `ActionButton.tsx`):** Replaced generic `N` gradient logo and radial glass mesh with a flat geometric tri-relay mark, 95/5 neutral-first surfaces, Graphite/Chalk Ink primary CTAs, zero-friction hover transitions, and 4-state `ActionButton` + `ActionReceiptStack`.
- **Full MCP / `natero-ctl` / HTTP Parity &amp; Persistent Runtime Staging:** Staged `natero-mcp.cjs` &amp; `natero-ctl` into persistent user-data runtime (`~/.local/share/natero/runtime/bin`) so AppImage restarts never break MCP paths, isolated `agy --no-server`, and added full `milestones`, `reports`, `tools`, `preview`, and `/firewall/check` parity.

### Changed &amp; Removed

- **100% Free &amp; Open-Source Commitment:** Removed all Cloud, Billing, Pricing, Auth, and Supabase plans across website, CSP, and documentation.
- **One-Time Setup Lifecycle &amp; Cleaner Chrome:** Removed the bottom-left `AGENTS / LIVE CLIS` counter box, removed `Setup Architect` from the top bar once bootstrapped (reopenable via `More ▾ -> Re-Architect Team`), and eliminated top-bar label clipping.

## [1.0.8] - 2026-12-22

### Added

- **Command Center with Embedded 3D Virtual Office & Macro-to-Micro Decision Engine (`CommandCenterPane.tsx`, `milestone-engine.cjs`):** Unified first tab (`Command`) with 3 sub-views (**Overview & Milestones**, **Live Collaboration**, and **3D Virtual Office** embedded with optional fullscreen). Introduces deterministic Macro Milestone state machine (`draft` → `proposed` → `active` → `needs_decision` / `blocked` → `ready_for_review` → `completed` → `archived`), MCP `milestone_decompose` approval gate before seeding specific atomic tasks into `Backlog`, automatic bidirectional progress/blocker roll-up, and Central Decision Input Queue.
- **Custom Workspace Logos (`workspace-logo.cjs`, `dialog:pickWorkspaceLogo`):** Upload, change, or reset a custom PNG/JPEG/WebP logo per workspace across the Projects Rail, Project Launcher, and Command Center. Strict magic-byte verification, 2 MiB input cap, raw SVG XSS rejection, and `128×128` PNG re-encoding via Electron `nativeImage` strip EXIF/polyglot payloads.
- **Enterprise App Integrations 6-State Machine & QA/CI Provisioner (`enterprise-hub.cjs`, `tool-provisioner.cjs`, `QaRunnersDrawer.tsx`):** Explicit lifecycle (`unconfigured` → `configured` → `connected` → `degraded` / `rate_limited` → `auth_expired` → `disabled`) for Jira, Argo CD/K3s, GitHub Actions, Linear/GitLab, Figma/Penpot, Grafana/SigNoz, and ChatOps, wired with Zero-Read Secret Brokers (`broker-adapters.cjs`), IPv4/IPv6-mapped SSRF guards, allowlisted `shell: false` runners, SHA-256 Evidence JSON, and 7 new scoped MCP tools (`milestone_decompose`, `report_publish`, `qa_run`, `ci_status`, `ci_logs`, `security_scan`, `integration_status`).
- **Unified Inbox, Concise Major-Only CEO Reports & Global 500 ms Tooltips (`MailInbox.tsx`, `TooltipProvider.tsx`):** Clicking **Wake CEO Lead with Mail** automatically marks mail read (`status: 'waked'`) and moves it out of `Unread` into `All`; `Unread` focuses on incoming agent items awaiting `Accept` / `Reject` (with 1-line revision directive auto-reply); CEO Executive Reports enforce concise major-only triggers mirrored to `.natero/reports/<id>.md` (`.git/info/exclude`). Global WCAG 1.4.13 500 ms hover/focus tooltip engine covers every button and icon.
- **Deterministic Seeded Monkey-Test & Loophole Stress-Test Suite (`v108-monkey-stress.test.cjs`):** 550+ seeded randomized operations verifying Macro↔Micro invariants, Inbox/Quarantine safety, Enterprise Hub SSRF/secret redaction, Workspace Logo fuzzing, Scoped MCP enforcement, and business-process loophole resistance.

### Changed & Cleaned Up

- **Removed Static `Wings` & Standalone `Handoffs` Drawers:** Deleted `MultiWorkspaceRail.tsx`, `HandoffDrawer.tsx`, and dead `.mw-*` / `.hd-*` CSS; replaced static wing counters with dynamic real-agent grouping inside `Command → Live Collaboration` and merged handoff/quarantine approvals into `Inbox`.
- **Simplified Top Bar:** Trimmed right-hand top bar from 13 controls to 6 clean controls (`Natero` status · `Architect` · `QA & CI` · `More ▾` · `IDE ▾` · `Workspace Path`) and relocated `3D Office` into `Command`.

## [1.0.7] - 2026-12-22

### Added

- **Kanban Explicit Ticket IDs & Bounded Structured Handoff Edges (`handoff-engine.cjs`):** Monotonic human-readable ticket IDs (e.g. `TRL-S1-01`, never reusing deleted IDs), `max_cycles` guard with escalation & explicit human override, anti-circular delegation enforcement via `m4/anti-rot`, automatic 64 KiB capped `git diff` + `touchedFiles` collection, prompt-injection quarantine, MCP `tasks_handoff`, and Structured Handoff Inspector Slide-Over in `BacklogBoard`.
- **Single-Source Role Manifest & Per-Agent Scoped MCP (`agent-manifest.cjs`, `natero-mcp.cjs`):** Arbitrary `1..N` declarative role definitions in `.natero/agents.json` synced 1:1 to `<workspace>/.agents/agents/<id>.md` and `<workspace>/.agents/skills/<id>/{SKILL.md,workflow.md}` for uniform discovery in Natero and Antigravity 2.0, plus strict `NATERO_ALLOWED_TOOLS` allowlist enforcement (`tools/list` filtering + fail-closed `TOOL_DENIED_BY_SCOPE` on `tools/call`) and per-agent `allowedMcpServers` filtering.
- **Git Worktree Per-Task Isolation & 24h TTL Reaper (`worktree-manager.cjs`, `WorktreePanel.tsx`):** Automatic isolated worktree provisioning (`.worktrees/<ticket-id>` registered in `.git/info/exclude`, optional sibling `../wt-<agent>-<ticket>`) when dispatching IC tasks, `worktree_status` MCP tool, and dirty-safe 24-hour branch TTL reaper (never auto-deletes dirty or unmerged worktrees).

### Changed & Cleaned Up

- Removed all hardcoded demo arrays (`INITIAL_HANDOFF_CONTRACTS`, `INITIAL_REVIEWS`, `INITIAL_LEDGER`) from `HandoffDrawer` & `DisagreementLedgerDrawer`.
- Replaced broken `m4.checkDiversity` call & FNV-1a mock hash with live `m4:evaluateReviewGate` & SHA-256 `m4:appendDecision` persisted to `state.json`.
- Persisted `active_wing` filtering in `MultiWorkspaceRail` and removed stale local `__pycache__` artifacts.

## [1.0.6] - 2026-12-21

### Fixed & Improved

- **Instant Proposal Review Gate via `blueprint_propose` MCP Tool:** Added native read-only MCP tool `blueprint_propose` (`POST /api/rooms/:id/blueprint/propose`) that validates proposed blueprints server-side and immediately pushes `architect:proposal` to the UI without fragile terminal scraping — zero state writes until explicit user approval.
- **4-Layer Proposal Detection (`architect:scanProposal`):** `Scan Output` now shows active spinner + timestamp and checks (1) MCP `blueprint_propose` queue, (2) file-drop fallback, (3) Antigravity CLI full JSONL transcript (beats TUI `ctrl+o to expand` collapse), and (4) hardened PTY buffer extraction (strips box-drawing margins, handles unterminated fences, unfenced balanced `{ ... }` JSON, smart quotes, trailing commas, and PTY hard-wraps).
- **Fixed `Paste JSON` Workflow:** Auto-focuses and scrolls into view, adds one-click **Read Clipboard**, live valid-blueprint indicator, and clear error feedback with **Ask CLI to Call blueprint_propose** action.
- **Setup Architect UI/UX Overhaul:** Added 3-step workflow stepper (`Prompt CLI` → `Review Gate` → `Approve & Setup`), unmistakable affordance hierarchy (CLI tabs vs segmented safety toggle vs bordered secondary buttons vs solid primary CTAs vs passive status badges vs clear disabled states), readable 2×2 starter prompt cards, high-contrast bottom composer with `Ctrl + Enter` hint, `Esc` shortcut, and sticky approval actions.
- **Windows TitleBar Overlay Polish:** Added `padding-right: 148px` on `[data-os='win32'] .architect-header` so the Close button never overlaps native Windows window controls.

## [1.0.5] - 2026-12-21

### Added

- **AI Setup Architect Chat & Auto-Injected Natero System Context:** Launch an interactive Architect session with `agy` (Antigravity CLI), `kilocode`, `opencode`, `freebuff`, `claude`, `codex`, or `gemini` to design system prompts, roles, agents, wing scopes, shared memory, and starter tasks while Natero automatically injects MCP rules, roster, scope policy, and anti-yes-man diversity rules.
- **Mandatory Proposal Review Gate (*Plan → Approve → Setup*):** Forces proposal-first read-only mode until the user reviews the **Executive Summary**, interactive **Architecture Diagram** (wings, 3D avatars, harness, model, scope, delegation & review edges + copyable sanitized Mermaid), and **Roster Diff**, blocking all state writes unless explicitly approved (`approved: true`).
- **Per-Agent Scope & Guardrails:** Added `Agent.scope` (`wing`, `access: read-only | read-write`, `allowedPaths`, `deniedPaths`, `rules`, `noCodeEdit`) editable in Agent Studio and automatically compiled into every agent's boot prompt, `.natero/prompts/*.md`, and `AGENTS.md` / `GEMINI.md` / `SKILL.md`.
- **Read-Only `blueprint_preview` MCP Tool:** Added `blueprint_preview` and optional `scope` support on `agents_create` / `agents_update` in `natero-mcp.cjs`.

### Security

- Fail-closed `validateBlueprint` rejects path traversal (`..`, absolute paths, Windows drive letters, null bytes), unsupported CLI providers, duplicate agent names, and unsafe Mermaid directives via `m4.sanitizeMermaidDiagram`.
- `applyBlueprintToRoom` enforces `approved: true` and preserves existing `last_session_id` values on agent updates.

## [1.0.2] - 2026-12-21

### Added

- **Kilo Code (`kilo`) & Freebuff (`freebuff`) Integration (#150):** Native `natero` MCP injection, `--auto` / `--trust-agents` turbo flags, auto-resume, and free-tier failover routing.
- **Unique 3D Role Mascot Avatars:** 8 Blender 5.2 Cycles role portraits (`lead`, `architect`, `frontend`, `backend`, `security`, `qa`, `growth`, `default`) across Launcher, Studio, Console, and Virtual Office.
- **Full-Screen Live Virtual Office:** Embedded viewport studio synced to active workspace crew & live speech bubbles with docked roster and inspector.
- **SEO & GEO Discovery (#149):** Root `llms.txt`, entity disambiguation, `natero.web.id` links, and FAQ.

### Security & Fixed

- Upgraded `@capacitor/android`, `@capacitor/core`, and `@capacitor/cli` to `^7.6.11` (closes critical `#90`).
- Sanitized HTTP orchestration error responses in `desktop/electron/main.cjs` (`#32`).
- Removed hardcoded `bash` label for Windows interactive shell (`types.ts`).

All notable changes to **Natero** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Cross-platform PTY backend (`node-pty` ConPTY + forkpty) and Electron 42/45 security upgrade (tracked in Dependabot PR `#46`).
- Multi-workspace-per-project studio orchestration and 2D/3D office views.
- Jira QA requirement verification and loophole auditing workflows.

## [0.4.1] - 2026-12-20

### Added

- **Kinevo-Inspired SEO & GEO `README.md` (`#105`):** Rebuilt public README with adaptive light/dark vector banners (`docs/assets/banner-natero-{light,dark}.svg`), direct `.AppImage`/`.exe` downloads, platform comparison, architecture diagram, and GEO-ready FAQ with zero internal dev notes.
- **OS-Adaptive 2-Target Desktop Profile (`#106`):** Added `desktop/electron/platform/os-profile.cjs`, `window.nateroAPI.osProfile()`, `data-os` CSS typography/scrollbar adaptation (`linux` vs `win32`), unit tests (`desktop/tests/os-profile.test.cjs`), and focused `.AppImage` + `.exe` (NSIS/Portable) `electron-builder` and CI release matrix configs.

## [0.4.0] - 2026-12-20

### Added

- **Anti-Yes-Man Diversity & Anti-Context-Rot (`#19`, `#20`, `#22`):**
  - `desktop/electron/m4/model-diversity.cjs`: enforces `authorProvider !== reviewerProvider`, Red-Team/Devil's Advocate gate, sycophancy & dissent scoring.
  - `desktop/electron/m4/anti-rot.cjs`: per-role token budgets (`75%` warn / `90%` handoff), fresh-context reviewer spec, compaction-rot detector, and circular-delegation cycle refusal.
  - `desktop/electron/m4/decision-ledger.cjs`: append-only SHA-256 hash-chained Decision Ledger with tamper detection (`verifyLedgerIntegrity`) and multi-filter query.
  - `desktop/tests/m4-anti-bias.test.cjs`: deterministic eval harness (`100%` line coverage across `desktop/electron/m4/*`).
- **Review Ops, Observability & Windows Diagnostics (`#55`, `#56`, `#101`):**
  - `desktop/electron/m4/review-ops.cjs`: conversation-linked commit trailers, Conventional Commit validator, undo checkpoint spec, CI failure routing envelope, strict Mermaid sanitizer, and artifacts validator.
  - `desktop/electron/m4/observability.cjs`: terminal turn parser, token/cost burn tracker, human-confirmed runaway-process policy, evidence-gap guard, project search, and `diagnoseWindowsOnboarding`.
  - Wired `16` `handleIpc('m4:...')` handlers in `desktop/electron/main.cjs` and `window.nateroAPI.m4.*` in `desktop/electron/preload.cjs`.
- **Disagreement Diff, Decision Ledger UI & Windows Onboarding (`#21`, `#101`):**
  - Added `DisagreementLedgerDrawer.tsx` (side-by-side author vs reviewer, Devil's Advocate badge, SHA-256 chain verification pill) and `WindowsOnboardingBanner.tsx` (compact 3-step setup guide when `0` AI CLIs detected).
  - Added `docs/reference/windows-authenticode-evaluation.md`.
- **Public-Repo Boundary Gate (`#97`):**
  - Added `scripts/public-boundary-audit.mjs` wired into `.github/workflows/pr-gate.yml` rejecting private paths, non-doc public IPv4 literals, hardcoded `/home/<user>/` paths, and personal Gmail addresses.

### Changed

- **Private Repository Split (`#95`, `#96`):** Moved `website/` (`natero.web.id` source) to private `sedam-or/natero-web` and moved `brand/BRAND_GUIDELINES.md`, `brand/logo/`, `desktop/build/render_natero.py`, `docs/explanation/business-brand-research.md`, and `docs/how-to/design-partner-intake.md` to private `sedam-or/natero-internal`. Removed those paths from public `HEAD` while retaining minimal compiled runtime assets (`desktop/build/icon.png`, `desktop/public/natero-{logo,mascot}.png`, `brand/design-tokens.json`, `brand/tokens.css`).
- Updated `.github/workflows/docs-gate.yml`, `.github/workflows/pr-gate.yml`, and `scripts/m3-static-checks.mjs` for the split layout.
- Lowered `BrowserWindow` `minWidth` from `1080` to `960` and bumped `desktop/package.json`, `desktop/electron/natero-mcp.cjs`, and `.release-please-manifest.json` to **`0.4.0`**.
- Added `tests/m4-anti-bias.test.cjs` to `desktop/package.json` `test` and `test:coverage`.

### Security

- **PII & Infrastructure Redaction (`#94`):** Replaced real VPS IPv4, custom SSH port default (now fails closed in `infra/harden-vps.sh`), keyfile name, and personal Gmail addresses (`CODE_OF_CONDUCT.md`, `SECURITY.md`, `TRADEMARK.md`, `desktop/package.json`) with documentation placeholders and `@natero.web.id` role addresses. *(History purge via `git filter-repo` remains tracked separately in `#98`.)*

### Fixed

- **Windows Release `SHA256SUMS` Normalization (`#99`):** Renamed space-containing release asset filenames to dots **before** generating and verifying `SHA256SUMS` in `.github/workflows/release-pipeline.yml`.
- **Windows 11 QA Harness & `1024×768` Layout (`#100`, `#101`):** Added a 20s startup poll loop for NSIS portable extraction in `scripts/qa/windows-vmware/run-win-qa.ps1`, removed `rtc.startTime = "0"` in `scripts/qa/windows-vmware/create-win11-vm.sh`, added `@media (max-width: 1120px)` responsive header rules fixing `Open Project Folder` clipping at `1024×768`, and removed the duplicate 2D hero SVG beside `natero-mascot.png`.

## [0.3.0] - 2026-12-20

### Added

- **Multi-Workspace Domain & Single CEO Copilot (`#14`, `#15`, `#16`, `#17`):**
  - `desktop/electron/m3/workspace-schema.cjs`: `Project -> isolated Workspace[]` (`schemaVersion: 2`) with lossless idempotent `Room[]` migration and SHA-256 rollback snapshot.
  - `desktop/electron/m3/workspace-acl.cjs`: default-deny cross-workspace capability ACLs and idempotent `HandoffContract` envelopes with prompt-injection quarantine (`>= 50`).
  - `desktop/electron/m3/ceo-copilot.cjs`: single CEO coordinator designation, cross-wing `ExecutiveDigest` aggregator, and ACL-gated routing.
  - `desktop/electron/m3/templates.cjs`: domain-agnostic `board-of-directors`, `general-startup`, and `engineering-pod` starter packs.
- **Fleet, Automation, Knowledge & Input/Media Modules (`#51`, `#52`, `#53`, `#54`):**
  - `fleet-ops.cjs` (DAG team runner w/ cycle detection, role morphing, clean-session forking, fresh-context handoff summaries, `shell: false` git worktree commands, smart model-tier routing).
  - `automation.cjs` (cron-free interval/window scheduler, event-trigger rules, bounded correction-memory ledger, feedback intake w/ injection quarantine).
  - `knowledge.cjs` (cycle-checked prompt chaining, safe template rendering, Obsidian vault guard w/ `followSymlinks: false` & `.obsidian/**` deny, codebase brain index & dependency graph, MCP catalog validator).
  - `input-media.cjs` (non-interrupting ask queue, FIFO message queue, `en`/`id` i18n, magic-byte media validator, voice STT/TTS adapter contract, secret-free Figma metadata helper).
  - Wired 15 `handleIpc('m3:...')` handlers in `main.cjs` and `window.nateroAPI.m3.*` in `preload.cjs`.
- **MCP Integration Ports (`#85`, `#86`, `#89`):**
  - `desktop/electron/mcp-ports/` (`connector-registry.cjs`, `design-system-port.cjs`, `qa-tracker-port.cjs`, `docs-comms-port.cjs`) implementing read-only-default Figma/Penpot/Mermaid/Storybook/Chromatic/Blender, Jira/Linear/GitHub/Xray/TestRail/Qase/Playwright/Cypress/Sentry/PostHog, and Notion/Confluence/Obsidian/Slack/Discord/Telegram/Email contracts with draft-only outbound gating and `${SECRET_REF:...}` validation.
- **Brand v2.0 Desktop & Website Rollout (`#79`, `#80`, `#81`):**
  - Rolled out Electric Cobalt × Signal Coral-Vermilion × Kinetic Cyan palette, Daylight Ceramic Glass / Carbon Obsidian dual polarity, Brand v2.0 logo suite, and Blender 5.2.2 Natero Bot v2.0 assets across `desktop/` and `website/`.
  - Updated `natero.web.id` with Multi-Workspace CEO showcase, zero-mascot `/security` trust page, factual Conductor migration guide, and 3-tier open-core pricing matrix.
  - Added `docs/rfcs/RFC-0001-open-core-boundary.md`, `docs/reference/telemetry-wasp-spec.md` (default-OFF anonymized WASP schema), and `docs/how-to/design-partner-intake.md`.
- **Multi-Workspace UI & Max-3-Step Setup Wizards (`#18`, `#88`):**
  - Added `MultiWorkspaceRail.tsx`, `HandoffDrawer.tsx` (disables `Approve` when `quarantined`), `ThreeStepSetupShell.tsx` (EN/ID, `<= 3` steps, 1-click fail-closed recovery cards), and `M3SetupWizards.tsx` (all 13 journeys).
- **Enterprise GitOps, Observability & CI Gates (`#82`, `#83`, `#84`, `#87`):**
  - Added Argo CD root App-of-Apps, Kustomization, Kyverno CLI test suite + fixtures, Infisical ESO `SecretStore`, Tailscale K8s Operator Ingress (`funnel: "false"`), and Grafana starter dashboard JSON under `infra/gitops/`.
  - Added `scripts/m3-static-checks.mjs` wired into `.github/workflows/pr-gate.yml`.

### Changed

- Bumped `desktop/package.json`, `desktop/electron/natero-mcp.cjs`, and `.release-please-manifest.json` to **`0.3.0`**.
- Added `tests/m3-mcp-ports.test.cjs` alongside `tests/m3-domain.test.cjs` in `desktop/package.json` `test` and `test:coverage` scripts.

### Fixed

- Removed unused `Matrix` import and `tile` local variable in `desktop/build/render_natero.py` (CodeQL `#45`, `#46`).
- Scoped `.gitignore` exception strictly to `infra/gitops/secrets/{externalsecret-natero,secretstore-infisical}.yaml` while keeping `secrets/` ignored everywhere else.

## [0.2.1] - 2026-12-20

### Added

- **M2 Completion — Runtime Modules (`#47`, `#48`, `#49`, `#50`):**
  - `desktop/electron/cli/runtime.cjs`: isolated `0700` multi-account profile creation, zero-lag parameterized SSH command builder (`ControlMaster=auto`, `Compression=yes`, `BatchMode=yes`), and `powerSaveBlocker` controller wired into live PTY state.
  - `desktop/electron/security/broker-adapters.cjs`: parameterized (`shell: false`, stdout-scrubbed errors) adapters for all 8 secret brokers (Infisical, Doppler, 1Password, AWS Secrets Manager, HashiCorp Vault, Bitwarden Secrets Manager, OpenBao, Akeyless).
  - `desktop/electron/network/db-connector.cjs`: bastionless private DB target validators (AWS RDS IAM, GCP Cloud SQL private IP, direct TLS floor `require`/`verify-full`, read-only default).
  - `desktop/tests/m2-runtime.test.cjs`: runtime test suite + 13-case adversarial prompt-injection eval corpus (100% precision & recall).

## [0.2.0] - 2026-12-20

### Added

- **Cross-Platform Parity Foundation (`#10`, `#11`):** Added `desktop/electron/platform/paths.cjs` (Linux XDG, macOS App Support, Windows `%APPDATA%`, Homebrew/Scoop/Chocolatey/nvm PATH, `PATHEXT` binary resolver, shell fallback) and `desktop/electron/pty/adapter.cjs` (optional `node-pty` ConPTY/forkpty + `python-pty-host` adapter with `exitCode` stdin guard).
- **26-CLI Hub (`#47`), 8 Zero-Read Secret Brokers (`#48`), Network/DB Guards (`#49`), Injection & Selective Permission Policy (`#50`):** Complete Hexagonal DDD backend modules + unit test suite (`desktop/tests/m2-foundation.test.cjs`).
- **Security & CLI Hub UI (`M2ControlPanel.tsx`):** Frosted-glass topbar modal (`Shield` icon) with interactive CLI Hub/Diagnostics, live Turbo Policy tester, 8-broker Zero-Read overview, Prompt-Injection Scanner, and Read-Only SQL Guard.
- **Automated E2E Smoke Suite (`#13`):** Added `desktop/tests/e2e-smoke.test.cjs` testing headless Electron 42 fresh init, UDS `0600`, auth/Host fail-closed, `Idempotency-Key` replay, corrupt `state.json` `503` lockout, and clean shutdown.
- **Linux `.deb` Release Target:** Added `deb` alongside `AppImage` under `linux.target` in `desktop/package.json`.

### Changed

- **Upgraded Electron `34.5.8` → `42.11.16`:** Eliminated 45+ Dependabot high/medium/low advisories in a single controlled PR.
- **Environment Isolation & Wiki:** Separated `dev`, `staging`, and `main` (`production`) branches + GitHub Deployment Environments + active Ruleset `natero-env-protection`, removed `.github/dependabot.yml` (alerts stay enabled, zero branch spam), and prepared enterprise Wiki pages in `wiki/`.

### Security

- Fixed 4 HIGH CodeQL alerts (`js/file-system-race` TOCTOU via `O_NOFOLLOW` + `fstatSync(fd)` and `js/insecure-temporary-file`), pinned Docker base images to `@sha256` OCI digests, pinned Ruff Action (`v4.1.0` SHA), and scoped OpenSSF Scorecard to `main`/schedule.

## [0.1.4] - 2026-12-20

### Fixed

- Updated `cosign sign-blob` and verification notes in `release-pipeline.yml` to use `--bundle SHA256SUMS.sigstore.json` (Cosign v3 new bundle format).

## [0.1.3] - 2026-12-20

### Fixed

- Added `author.email` in `desktop/package.json` required by Debian (`.deb`) packager in the 3-OS Release Pipeline.
- Moved `# nosemgrep` annotation directly above `os.execvpe` in `desktop/electron/pty-host.py` so Semgrep matches it on the target line.

## [0.1.2] - 2026-12-20

### Fixed

- Added `homepage` and `repository` metadata to `desktop/package.json` required by `electron-builder` 26 for Linux/Windows/macOS release packaging.
- Resolved Semgrep false-positive on intentional PTY launcher `os.execvpe` (`desktop/electron/pty-host.py`) with documented `# nosemgrep` rationale.
- Fixed CodeQL `py/uninitialized-local-variable` in `desktop/electron/natero-ctl`.
- Added `HEALTHCHECK` to `infra/Dockerfile.sandbox` (`DS-0026`).
- Scoped `release-please.yml` `permissions` strictly to the job level (`permissions: {}` at top level for OpenSSF Scorecard `TokenPermissionsID`).
- Fixed all `markdownlint-cli2` and `lychee` link-check findings (`CODE_OF_CONDUCT.md`, GitHub Discussions enabled, `docs/`, `infra/README.md`, `.github/PULL_REQUEST_TEMPLATE.md`).

## [0.1.1] - 2026-12-20

### Added

- **Hexagonal DDD Core Decomposition (`desktop/electron/`)**: extracted zero-dependency `core/result.cjs` (`Result<T,E>`), `core/validation.cjs`, `security/guards.cjs`, `security/idempotency.cjs`, `state/store.cjs` (async FIFO mutex + atomic `fsync` + `.bak.1..3` + `.corrupt.<ts>` lock), and `transport/endpoint.cjs`.
- **Unix Domain Socket (`0600`) & Windows Named Pipe Transport**: replaced loopback TCP HTTP control server with `NATERO_CTL_SOCKET` inside a `0700` runtime dir (zero open localhost port), plus `Idempotency-Key` deduplication (`409` in-flight, `X-Idempotent-Replay: true`) across `main.cjs`, `natero-mcp.cjs`, and `natero-ctl`.
- **Unit Test Coverage & Bundle Budget Gates**: added `desktop/tests/core-security.test.cjs` (`node --test --experimental-test-coverage`: `93%` lines, `84%` branches, `94%` funcs) and `scripts/check-bundle-budget.mjs` (`JS <= 800 KiB`, `CSS <= 80 KiB`).
- **Enterprise Android Companion Spec (`docs/reference/android-companion-spec.md`)**: complete `S01`–`S14` screen inventory, 5-tab navigation menu, `UJ-01`–`UJ-10` journeys (happy path → worst case), OWASP MASVS v2 compliance, and SLOs reflected across Milestones M6/M7 (`#39`–`#43`).
- **Global Compliance & Secure Software Engineering Matrix (`docs/security/compliance-matrix.md`)**: explicit mappings to NIST SSDF v1.1, OWASP ASVS/SAMM/Top 10/MASVS v2, CWE Top 25, SLSA v1.0 L3, OpenSSF Scorecard, ISO/IEC 27001:2022, SOC 2 Type II, CIS v8/Docker, GDPR, and UU PDP No. 27/2022.
- **Automated Versioning (`release-please.yml`)**: added `.github/release-please-config.json` and `.release-please-manifest.json`.

### Changed

- Upgraded `electron-builder` from `25.1.8` to `26.18.0` and ran safe `npm audit fix` (reduced devDependencies by 90 packages; eliminated critical `tar <=8.0.1` CVE; `0` runtime High+ CVEs; `0` critical CVEs; synced root package license metadata to `Apache-2.0`).
- Updated all CI/CD workflows to **`actions/checkout@v7.0.1`** (`3d3c42e5aac5ba805825da76410c181273ba90b1`) to support this repository's SHA-256 Git object format natively; upgraded all action SHAs to verified latest releases.
- Expanded `security-gate.yml` with **CodeQL `actions`**, **Semgrep SAST (OWASP Top 10 / CWE)**, **Trivy critical/high SARIF split**, **CycloneDX SBOM**, and **OpenSSF Scorecard** (`publish_results: false` for SHA-256 compatibility).
- Expanded `pr-gate.yml` with **Ruff** Python static/security checks, unit coverage gates, and renderer bundle budget enforcement.
- Updated `release-pipeline.yml` to extract matching `CHANGELOG.md` sections into GitHub Release notes alongside Cosign verification commands.

### Fixed

- **SHA-256 Git CI checkout failure**: fixed `fatal: mismatched algorithms: client sha1; server sha256` across all workflows.
- **`normalizeBrowserUrl('localhost:5173')` scheme bug**: bare `localhost:<port>` / `127.0.0.1:<port>` URLs now normalize to `http://` instead of being misclassified as a custom URL scheme.
- **Narrow window tab wrap**: `.tabs` now stays on a single clean horizontal row with hidden overflow scrolling at `~930px` width.

## [0.1.0] - 2026-12-20

### Added

- **Sandboxed Inline Browser** (`Browser` tab, `Ctrl+6`, Electron
  `WebContentsView` with `partition: 'persist:natero-browser'`, `sandbox: true`,
  `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`,
  `allowRunningInsecureContent: false`, and `webviewTag: false`). Includes
  frosted glass navigation controls, quick-preview chips (`localhost:3000`,
  `localhost:5173`, `localhost:8080`, `natero.web.id`), external link action,
  error banner, and automatic detachment when hidden or behind modals/tabs.
- **Open IDE** topbar button (`ide:detect` and `ide:open` IPC handlers) with
  auto-detection for **VS Code (`code`), Cursor (`cursor`), VSCodium (`codium`),
  Windsurf (`windsurf`), Zed (`zed`), and Antigravity (`antigravity`)**,
  remembering the user's preferred IDE in `localStorage['natero-default-ide']`.

### Changed

- Adopted dynamic **Semantic Versioning** for desktop releases and bumped
  `desktop/package.json` and `desktop/electron/natero-mcp.cjs`
  (`serverInfo.version`) from `0.0.1` to **`0.1.0`**.

### Security

- Enforced strict `http:` / `https:` URL allowlist on inline browser navigation,
  redirects, and window-open handling (rejecting `file:`, `javascript:`,
  `data:`, `chrome:`, and control characters) plus `verifySenderFrame` checks on
  all browser and IDE IPC handlers.
- Enforced strict `IDE_CATALOG` allowlist, parameterized `shell: false` spawns,
  and fail-closed `workspace_path` validation for `ide:open`.

## [0.0.1] - 2026-12-20

### Added

- Apache License 2.0 (`LICENSE`), `NOTICE`, `TRADEMARK.md`, `CONTRIBUTING.md`,
  `SECURITY.md` (48h / 7d / 90d CVD SLA), `CODE_OF_CONDUCT.md` (Contributor
  Covenant v2.1), and `AGENTS.md`.
- Single-source WCAG 2.1 AA design tokens (`brand/design-tokens.json`), static
  website scaffold for `natero.web.id` (`website/`), and Diátaxis documentation
  baseline (`docs/`).
- Rootless Docker + Tailscale self-hosting blueprint (`infra/`) with zero public
  ports and VPS hardening runbook.
- GitHub CI/CD gates, supply-chain audit scripts (`scripts/`), `CODEOWNERS`,
  issue/PR templates, and `renovate.json`.
- Pre-task git checkpoint helper and daily delegation cap (`500`/day default,
  80% warning) for default Turbo Mode containment.
- Quiet Focus Mode toggle in the Natero mascot companion widget.

### Changed

- Full rebrand from Melviro to **Natero** (`sedam-or/Natero-Agents`,
  `id.web.natero.desktop`, `window.nateroAPI`, `NATERO_*` env vars, `.natero/`,
  `natero-mcp.cjs`, `natero-ctl`, and Natero geometric `N` + owl-fin bot assets).
- Light Glassmorphism, Obsidian Dark, semantic, and light ANSI palette tokens
  updated to meet WCAG 2.1 AA contrast ratios and `prefers-reduced-motion`.
- State directory standardized to `$XDG_DATA_HOME/natero` on Linux (with
  one-time non-destructive migration) and `app.getPath('userData')` on
  Windows/macOS.

### Security

- Replaced static shared orchestration token with ephemeral per-agent scoped
  tokens checked via `crypto.timingSafeEqual`; stopped writing plaintext tokens
  into `<workspace>/.agents/mcp_config.json`.
- Hardened `ctlServer` with strict room isolation (no fallback to `rooms[0]`),
  `Host` allowlist, `1 MiB` body cap, and malformed-URI rejection; removed the
  `<15s` `/mcp/hello` wildcard match.
- Hardened child process env construction with protected-key precedence and a
  strict denylist (`LD_*`, `DYLD_*`, `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`,
  `NATERO_*`, `MELVIRO_*`, `AGENTSROOM_*`, `PATH`, `HOME`).
- Hardened `BrowserWindow` (`sandbox: true`, `contextIsolation: true`,
  `nodeIntegration: false`, `webSecurity: true`), strict CSP, blocked
  navigation/popups, and IPC sender validation.
- Hardened `state.json` persistence with atomic temp writes, `fsync`, rolling
  `.bak` backups, and non-destructive `.corrupt.<ts>` preservation.
- Failed closed when `workspace_path` is missing (no silent `$HOME` fallback).

### Fixed

- Corrected swapped arguments in `openAlacritty` `prepareMcpForAgent` call,
  ensured `RUNTIME_DIR` exists, awaited PTY stop before launch, and tracked
  external Alacritty PID to avoid dual-process session locks.
- Fixed `ensureGitInfoExclude` for git worktree/submodule `.git` files via
  `git rev-parse --git-path info/exclude`.
- Switched `agyLogFile` scanning to incremental byte-offset reading and stopped
  clearing `last_session_id` unless an explicit resume error is matched.
- Added `5 MB` cap to `importTextFile`.
