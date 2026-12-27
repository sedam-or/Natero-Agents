# CLI (`natero-ctl`), MCP Server & Environment Reference

Every agent launched inside Natero receives a scoped local control plane over Unix Domain Sockets (Linux/macOS, `0600`), Windows Named Pipes (`\\.\pipe\natero-*`), or loopback HTTP (`127.0.0.1`), authenticated with a per-session Bearer token and automatic `Idempotency-Key` headers on all mutations.

## 1. Environment Variables Injected into Agent PTYs

| Variable | Purpose | Scope |
| --- | --- | --- |
| `NATERO_CTL_SOCKET` | UDS or Windows Named Pipe path for zero-port local IPC | All agents |
| `NATERO_CTL_URL` | Loopback HTTP fallback URL (`http://127.0.0.1:<port>`) | All agents |
| `NATERO_AGENT_TOKEN` | Per-session high-entropy Bearer token (loopback-only enforced) | All agents |
| `NATERO_ROOM_ID` | Active workspace UUID | All agents |
| `NATERO_AGENT_ID` | Launching agent UUID | All agents |
| `NATERO_AGENT_NAME` | Human-readable agent name | All agents |
| `NATERO_ALLOWED_TOOLS` | Comma-separated allowlist restricting `natero-mcp.cjs` tools | Scoped roles |
| `OPENAI_BASE_URL` | Set to `http://127.0.0.1:20128/v1` when OmniRoute failover is active | Auto-failover agents |
| `CMD_LOCAL_ONLY` | Optional `1` for CommandCode local-only privacy mode | Opt-in |

**Tier-C Scrubbing:** `scrubEnvForAgent()` strips host API keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `STRIPE_`, `META_`, `AWS_`, etc.) from `Tier-C` public agents while preserving Natero control variables.

## 2. Core MCP Tools (`desktop/electron/natero-mcp.cjs`)

| # | MCP Tool Name | Description | Destructive / Gated |
| --- | --- | --- | --- |
| 1 | `agents_list` | List agents, divisions, providers, and live running statuses | Read-only |
| 2 | `agents_launch` | Wake an idle agent with an optional initial prompt | Scoped |
| 3 | `agents_delegate` | Delegate a scoped task to a sibling agent and log mail | Scoped |
| 4 | `agents_send` | Write direct input to a running agent's PTY | Scoped |
| 5 | `agents_output` | Read the last `N` lines of an agent's terminal scrollback | Read-only |
| 6 | `agents_stop` | Stop a running agent cleanly | Scoped |
| 7 | `memory_list` | Read project memory, the memory of your division, or your own private memory | Read-only |
| 8 | `memory_save` | Propose a memory for the project, your division or yourself | Saved after user approval |
| 9 | `tasks_list` | List tickets with owner, division, milestone, dependencies and recent notes; filter by `mine`, `status`, `division` or `milestone` | Read-only |
| 10 | `tasks_add` | Create a monotonic `PFX-S<N>-<seq>` ticket, optionally with milestone, division, dependencies and criteria | Write |
| 11 | `tasks_handoff` | Submit a structured handoff (`featureSummary`, `residualRisks`, `testInstructions`) | Max-cycles guarded |
| 12 | `mail_send` | Send structured inter-agent or founder escalation mail | Prompt-injection scanned |
| 13 | `milestones_create` | Create a macro milestone with objective and success criteria | Coordinator |
| 14 | `report_publish` | Publish a concise CEO milestone or escalation report | Coordinator |
| 15 | `tools_authorize` | Request authorization for an external MCP tool action | Human-gated on destructive actions |
| 16 | `preview_list` | List deliverable images, videos, SVGs, and live dev URLs | Read-only |
| 17 | `natero_doctor` | Run full host diagnostics (Node compat, CLIs, OmniRoute, MCP, Obsidian, Git) | Read-only |
| 18 | `natero_setup_guide` | Retrieve step-by-step configuration docs for any Natero topic | Read-only |
| 19 | `natero_fix_tool` | Propose a dry-run remediation plan (`REM-*`); requires human confirmation to apply | Dry-run default |
| 20 | `failover_status` | Inspect 5-state circuit breaker snapshot, proxy latency & Node compat | Read-only |
| 21 | `metrics_query` | Query OPC Unit Economics (MER, CAC, LTV), Creative Fatigue, and Funnel Leaks | Read-only |
| 22 | `knowledge_search`, `knowledge_read` | Search and read the linked project knowledge graph | Read-only |
| 23 | `context_get` | Read your current brief: milestone, ticket, dependencies, notes and news from other agents | Read-only |
| 24 | `tasks_move` | Move a ticket; refused while tickets it waits for are open | Owner, division head or coordinator |
| 25 | `metrics_record` | Store a number read from a connected source, with its source and time | Write |
| 26 | `tasks_update` | Leave a note on a ticket, report a blocker, ask the user a question, tick criteria or set dependencies | Notes: everyone; the rest: owner, division head or coordinator |

See [Shared Context and Persistence](../guides/shared-context.md) for how these tools work together.

The server also offers `blueprint_propose` and `blueprint_preview` to the Setup Architect, and `agents_create`, `agents_update`, `mail_list`, `reports_list`, `milestones_list`, `milestones_approve`, `milestones_transition`, `milestone_decompose`, `worktree_status`, `tools_list`, `integration_status`, `qa_run`, `security_scan`, `ci_status` and `ci_logs`. `tools/list` returns those an agent may use, with their parameters.

*(Note: `natero-mcp.cjs` filters both `tools/list` and `tools/call` strictly against `NATERO_ALLOWED_TOOLS` when scoped.)*

## 3. `natero-ctl` CLI Command Parity

```bash
# Fleet control
natero-ctl agents list
natero-ctl agents launch "Backend & API" --prompt "Verify ORB-S4-01"
natero-ctl agents delegate "QA & Security" "Audit PR diff" --subject "Security review"
natero-ctl agents output "Backend & API" --lines 120

# Milestones, Kanban & Reports
natero-ctl milestones list
natero-ctl milestones create --title "Launch" --goal "Events page is online"
natero-ctl tasks list
natero-ctl tasks add --title "Add CFI alert" --assign "Frontend Craft"
natero-ctl tasks move <ticket-id> review
natero-ctl tasks note <ticket-id> "Signup endpoint is live" --kind result
natero-ctl context --ticket <ticket-id>
natero-ctl reports publish --title "Sprint 4 Complete" --summary "All 88 tests green"

# Diagnostics, quota, numbers and knowledge
natero-ctl doctor
natero-ctl guide failover
natero-ctl fix REM-NODE-OMNIROUTE --dry-run
natero-ctl failover status
natero-ctl insights summary --days 30
natero-ctl sdlc status
natero-ctl knowledge search "Unit Economics" --limit 6
```

## 4. Local Control Plane HTTP Endpoints

All endpoints require `Authorization: Bearer <NATERO_AGENT_TOKEN>` and bind strictly to loopback/UDS/Named Pipe:

- `GET /api/rooms/:roomId/context?ticket=<ticket-id>`
- `POST /api/rooms/:roomId/tasks/update`
- `GET /api/rooms/:roomId/failover/status`
- `GET /api/rooms/:roomId/insights?rangeDays=30`
- `GET /api/rooms/:roomId/sdlc`
- `POST /api/rooms/:roomId/knowledge/search`
- `GET /api/rooms/:roomId/doctor`
- `GET /api/rooms/:roomId/guide?topic=<topic>`
- `POST /api/rooms/:roomId/fix` (enforces `apply: false` dry-run over HTTP; mutations require direct Electron desktop confirmation)
