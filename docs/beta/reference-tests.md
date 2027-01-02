# Test list

The titles of the tests in `desktop/tests`, by file.

Generated from the source at tag `v3.0.0-beta.1`.

## agent-input-guards.test.cjs

- a diagram from an agent is drawn only if it is a known kind without scripts or links
- a branch or folder name cannot smuggle a command or an option into git
- preview reads only files inside the project, and says why when it cannot
- preview reads the size of common pictures and returns nothing for damaged ones

## architect-blueprint.test.cjs

- buildNateroSystemContext injects MCP rules, roster, diversity policy, and never leaks secrets
- extractBlueprintFromText extracts fenced natero-blueprint from noisy ANSI output
- validateBlueprint fails closed on path traversal, invalid provider, duplicates, and dangling edges
- buildExecutiveSummary and generateArchitectureMermaid compute accurate stats & reject unsafe Mermaid
- applyBlueprintToRoom refuses without approved=true and preserves last_session_id on update
- compileScopedAgentPrompt wraps minimal prompt with scope guardrails and MCP tools
- extractBlueprintFromText handles TUI box borders, unfenced JSON, smart quotes, trailing commas & wrapped lines
- an agent without a wing is placed by its role
- proposed tasks can wait for earlier ones, and nothing else

## core-security.test.cjs

- result helpers preserve typed ok/err discriminated unions
- validation rejects malformed IDs, null bytes, bad JSON, and bad idempotency keys
- security guards block dangerous env overrides, hosts, URLs, and missing workspaces
- idempotency store prevents double execution, replays cached results, aborts & prunes
- StateStore enforces atomic writes, backups, FIFO mutex, and corruption lockout
- transport endpoint resolves safe UDS paths & Windows named pipes

## e2e-live-opencode.test.cjs

- E2E-1: Real natero-mcp.cjs stdio JSON-RPC speaks v2.0.0 parity, sends /mcp/hello & creates milestone + gates destructive tool
- E2E-2: Real live AI CLI (Command Code deepseek-v4.1-flash / opencode) orchestrates Natero via natero-ctl & triggers Preview + Telemetry

## e2e-places.test.cjs

- five places in the real window

## e2e-recovery.test.cjs

- real window: approval, sudden death, resume, role import, all tabs, damaged data
- real window: messages arrive or say why not, proposals stay put and stay in their project
- real window: two divisions share tickets, notes and approved memory
- real window: delegated tickets are worked on in their own folder, never in the project folder
- real window: an agent whose quota runs out continues on its backup CLI
- real window: a message never answers an open permission question

## e2e-smoke.test.cjs

- E2E headless Electron 42: fresh init, UDS 0600, idempotency replay, auth/Host fail-closed & clean exit

## m2-foundation.test.cjs

- platform paths resolve Linux, macOS, Windows, PATHEXT, Homebrew, and shell fallbacks
- PtyAdapter handles optional node-pty, Windows ConPTY error, and safeWriteChildStdin
- CLI catalog covers 26 CLIs, isolated profiles, WSL wrap, failover, and preflight diagnostics
- zero-read secret broker enforces fail-closed fetch and multi-format redaction
- prompt-injection scanner blocks adversarial directives

## m2-runtime.test.cjs

- CLI runtime: isolated 0700 multi-account profiles, zero-lag SSH & powerSaveBlocker
- all 8 secret broker adapters use parameterized execFile & never leak stdout on errors
- prompt-injection adversarial eval corpus achieves 100% precision & recall

## m5-windows-office.test.cjs

- win32-shell never returns /bin/bash on win32 and prefers pwsh -> powershell -> wsl -> cmd
- buildPlatformWindowOptions enables Mica + transparent titleBarOverlay + icon.ico on win32 and clamps bounds
- formatBackendBadge, external popout, WSL parser, and quickstarts adapt cleanly
- pty adapter guards node-pty against double-kill (0xc0000374) and disposes all sessions
- win32-bridge handles ConPTY and pipe fallback cleanly without double-kill
- natero-ctl.cjs parses Content-Length HTTP responses and communicates over socket
- buildSshCommand omits Unix ControlMaster on win32 and retains it on Linux
- Windows terminal: an AI CLI is never started without a real terminal, and stopping ends its whole tree

## m7-ga-acceptance.test.cjs

- M7 #61: desktop package version is bumped to 1.0.0 and core GA docs exist
- M7 #36: 12 community templates parse cleanly and match schema contract
- M7 #33/#37/#38/#43: Privacy, Enterprise/Cloud & GA Checklist meet compliance requirements

## orchestration-v107.test.cjs

- TC-01 & TC-02: generateTicketId derives prefix monotonically and never reuses deleted IDs
- TC-03..TC-09: validateAndRecordHandoff enforces maxCycles, anti-cycle, diff cap, safe paths & injection quarantine
- TC-10..TC-12 & TC-15..TC-17: single-source manifest syncs 1:1 for arbitrary N agents & preserves sessions
- TC-13 & TC-14: natero-mcp.cjs enforces NATERO_ALLOWED_TOOLS on tools/list and fails closed on tools/call
- TC-18..TC-25: parallel worktrees isolate 5 concurrent ICs, register .git/info/exclude & protect dirty expired branches

## os-profile.test.cjs

- getOsProfile returns Windows .exe adaptive profile
- getOsProfile defaults Windows shell to powershell when ComSpec is cmd/empty
- getOsProfile returns Linux .AppImage adaptive profile
- getOsProfile returns non-primary fallback for other platforms

## v108-monkey-stress.test.cjs

- Suite 1 — 150 deterministic monkey ops: Macro &lt;-> Micro Milestone Decomposition, Roll-Up & Completion Gates
- Suite 2 — 150 deterministic monkey ops: Unified Inbox, Wake Auto-Read, Quarantine Block & Major-Only CEO Reports
- Suite 3 — 150 deterministic monkey ops: Enterprise Integrations 6-State Machine, Secret Guard, SSRF & Tool Allowlist
- Suite 4 — 50 Workspace Logo Adversarial Fuzz Ops + 30 Business-Process Loophole Probes & Scoped MCP Guard

## v200-tool-hub-preview.test.cjs

- T-01..T-05: Tool Hub performs REAL live HTTP/MCP probes and transitions across 7 states honestly
- T-06..T-10: Tool Hub blocks SSRF (incl ::ffff:), raw secrets, unbound roles & destructive actions without approval
- P-01..P-07: Preview Studio inspects dimensions, sanitizes SVG XSS, extracts localhost URLs & formats revision mail

## v200-unexpected-agents.test.cjs

- U-01: parseFuzzyAgentOutput recovers fenced/prose JSON & handles pure prose gracefully
- U-04: evaluateHandoffBreaker stops self-loops, A&lt;->B ping-pong, and exhausted stepBudget
- U-09 & U-10 & X-01: boundary firewall blocks traversal in ALL modes, enforces Tier C strict vs advisory
- X-02: scrubEnvForAgent strips secrets for Tier C while keeping Natero control vars

## v220-failover-and-opc.test.cjs

- TC-V22-01..02: CommandCode CLI catalog support and compatible Node >= 22.22.2 resolver
- TC-V22-03..08: Failover circuit breaker statechart, Nygard jitter, Tier firewall, canary mutex & warm handoff
- TC-V22-09..14: OPC Unit Economics, Creative Fatigue, Funnel Leaks, Ads MCP & Propose->Confirm Gate
- TC-V22-15..23: Division bulkhead, SDLC git inspector & Doctor self-heal
- TC-V22-25..26: 300-op deterministic monkey chaos stress & 3D staircase zero-overlap AABB invariant

## v230-live-cli.test.cjs

- guard: secrets ask or block, ordinary files are left to the CLI
- guard: a read-only agent cannot write into the project, and other sessions are untouched
- guard: runs as a hook process and always answers with JSON
- hooks.json: the user keeps their own hooks, the unreadable old format is replaced
- CommandCode: every agent resumes only its own session in this folder
- CommandCode: MCP servers are registered through its own command, once
- tickets: an approved team gets numbered tickets, and common status spellings are accepted
- activity: starting, working, waiting and a permission question are told apart
- delivery: a message counts as typed only when the CLI shows it
- next step: one thing at a time, the blocked one first
- role files: what an approval replaces is kept in a backup
- guard: a read-only agent may read and delegate, not change files from the shell
- CommandCode: Natero tools are allowed once, other rules stay
- activity: a title update is not work
- an Antigravity model id that carries its effort is not given a second one
- model names written by an agent become the ids the CLI accepts
- only a CLI saying that the account ran out counts as quota
- business numbers are only what an agent recorded, and a second reading corrects the first
- a ticket gets the files of the tickets it builds on, and its result can be merged into the project
- delegated work belongs to the receiver's ticket, not to one it only mentions
- preview: a page is shown with its own files, and nothing else is reachable
- the last error a CLI printed is found, and ordinary text about errors is not
- text that CommandCode folds into its first words counts as typed, another text does not
- CommandCode asking to work outside its folder is a question for the user

## v230-setup-stability.test.cjs

- an update changes only the parts the proposal names
- one named scope field does not reset the others
- an agent without limits does not silently get some
- a new agent still needs a CLI and starts read-only
- the setup agent may submit its proposal and nothing that writes
- the same proposal seen again keeps its id, a new one gets the next version
- a revision hides the old proposal, even while it is still on the terminal
- a rejected proposal can come back only when the CLI submits it again
- a proposal belongs to one project
- approving twice applies once
- a team that changed after the proposal asks for a second look
- running agents and their sessions do not count as a team change
- the example in the instructions is not a proposal
- approve and launch falls back to the lead, never to nobody
- an agent saved without its lists is completed on load

## v230-shared-context.test.cjs

- finished work reaches the division that waits for it, and only those concerned
- a ticket cannot start before its dependencies, or close with open criteria
- dependency loops and unknown tickets are refused and change nothing
- other divisions may leave a note, but not steer the ticket
- only the user answers a decision
- memory waits for approval, replaces the same key and stays inside its division
- approved milestone tasks keep their dependencies, in any order
- news survives a restart and an older window copy
- briefs and prompts stay bounded, and only name tools the agent has
- mail and ticket lists show an agent its own part
- new tickets keep the prefix that the first tickets of a project already have

## v230-state-and-runs.test.cjs

- 1,000 interleaved window and agent writes lose nothing
- a handler holding an old copy does not undo what agents wrote meanwhile
- an item added and removed in the window stays removed
- merge: field edits combine, deletion wins, equal ticket numbers are split
- a save based on an unknown version is refused instead of overwriting
- the data of v2 is moved into the database once and the old file stays as it was
- a save writes only the rows that changed and counts their versions
- damaged data offers backups, keeps the damaged file and restores the chosen one
- a damaged v2 file is kept and the app can start empty
- a ticket survives sudden death and finished actions are answered, not repeated
- a new run of the same agent replaces its older open run
- asking twice gives one run, a ticket has one worker, and a check does not replace it
- each status carries its reason and its time, and overdue runs are marked
- the run limit warns at 80 percent and stops only the ticket that reached it
- open runs of v2.3.0 are taken over once
- an approval covers one action, one agent, once, for a limited time
- roles are read, conflicts shown, and nothing changes before approval
- role import blocks unsafe folders, two coordinators and private data on a training CLI
- syncing the manifest keeps role files the user wrote
- role helpers

## v230-vault.test.cjs

- the vault holds a linked graph, and private notes stay out of the index
- agents follow links and only see what they may read
- an edit in the vault waits for approval, then applies; a declined one is undone
- a new file becomes one note after approval, and deleting a note removes its file
- symlinks cannot pull outside files in or push writes out
- a formatting-only edit is not proposed and does not freeze the file

## v240-divisions.test.cjs

- only work that can do harm gets checks
- every division says how it works
- a ticket reaches review only after someone else recorded the checks with proof
- changing the owner does not let the maker check their own work
- a failed check returns the ticket, and the user can decide otherwise
- a handoff to a checker does not count as ready, and carries sources and questions
- stall watch: one reminder, then the user is told, and never a loop
- a ticket that had gone quiet is watched again once an agent writes about it
- a ticket with two checks goes on to the second checker, then back to its maker

## v240-files.test.cjs

- a file is copied into the project and described with full paths
- disguised, empty and program files are refused with a clear reason
- office files and archives get a readable version, and a zip bomb is not opened
- page pictures are checked before they are kept
- the media server gives parts of a file, only with the key

## v240-harness-bridge.test.cjs

- the guard lets exactly one call with the approved values through
- ${cli} as a bridge follows the same rules as a direct connection

## v240-mcp-gateway.test.cjs

- a connection is healthy only after the server really listed its tools
- reads run, writes wait for a yes to these exact values, and secrets never reach the agent
- a tool that lies about being read-only still has to ask
- tools that change or appear later stay closed until the user accepts them
- a write without an answer is not repeated and is reported as unknown
- only agents with the right role see or call the connection
- addresses named by a server cannot lead into the local network
- without a real keyring a token is never written to disk
- every tool Natero offers can be used by someone, except the user's own decision
- natero-ctl without a command explains how it is used
- a call without its inputs is refused before the user is asked
- inputs in the wrong place are named to the agent, not dropped

## v240-reports-render.test.cjs

- report: text from agents cannot become markup, and links must be web addresses
- report: a gap in the data stays a gap, and a number without a source says so
- page render: only project files, known formats and sane sizes
- report: waiting for a decision means naming it, and publishing again replaces the open one
- report: the decision comes right after the conclusion, before the contents
- report: long numbers fit beside the chart

## v300-core.test.cjs

- 500 messages to slow, busy and dead agents: each one arrives once or is reported
- a message that was removed or already sent is not typed, and old ones expire
- 50 times killed in the middle of saving: every confirmed ticket and decision is still there
- stop all ends the agent and every program below it, and counts them
- R-70: two changes to one field do not overwrite each other, and the second writer is told

## v300-places.test.cjs

- one list holds every kind of decision, most urgent and longest waiting first
- the report never calls a ticket with a failed check done, and only shows what is new
- four empty states are told apart
- the eight divisions show their open work and what needs attention
- a ticket is merged only after approval, and never with a failed check
- divisions have limits that code enforces, and actions call for checks
- a ticket folder is recognized as one

## v300-security.test.cjs

- T-91: the screen cannot point at a folder outside its projects
- T-92: a name that answers differently after the check does not move the request
- T-43: a saved secret is not readable in the file
- the Antigravity quota dialog is noticed after its warning line has scrolled away
- A-04: an agent cannot change Git hooks or settings
- A-03: a tool whose description changed after approval is closed until approved again
