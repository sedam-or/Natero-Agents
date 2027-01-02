# MCP tools

Agents reach Natero through the `natero` MCP server, which has 48 tools of its own. Which of them an agent may use depends on its role. Tools of services you connect are added under names of the form `service__tool`.

Generated from the source at tag `v3.0.0-beta.1`.

## All tools

| Tool | What it does |
| --- | --- |
| `agents_list` | List all agents in the active Natero project with their roles, CLI providers, live terminal status, session ID, and MCP connection state. |
| `agents_create` | Create a new custom agent in the active Natero project (unlimited count, unlimited system prompt, custom memory & capacities). |
| `agents_update` | Update an existing agent configuration (name, role, provider, model, system prompt, capabilities, auto_resume). |
| `agents_delegate` | Delegate a task/prompt to another Natero agent. Automatically wakes/launches the target agent CLI if idle (cold-start) OR injects & submits the composed prompt into its running interactive CLI (warm-start) so it executes immediately without user intervention, and logs the delegation to Agent Mail. |
| `agents_send` | Send a follow-up message or prompt directly to a target agent terminal (auto-launches if idle unless auto_launch is false, waits for TUI readiness, and submits cleanly with bracketed paste + Enter). |
| `agents_output` | Read recent ANSI-stripped terminal output from a sibling agent to inspect progress and results. |
| `agents_stop` | Stop a running agent interactive CLI terminal cleanly. |
| `context_get` | Your current brief from Natero: the milestone, your ticket with its criteria, results it builds on, notes, open work in your division, and news from other agents since you last looked. Call it before starting and when returning to work. |
| `memory_list` | List project memory and the memory of your division, or your own private memory. |
| `memory_save` | Propose a long-term memory. The user approves it before it is saved and shared. A memory with the same key replaces the earlier one. For news about current work, use tasks_update instead. |
| `tasks_list` | List tickets with owner, division, milestone, dependencies and recent notes. |
| `tasks_add` | Create a new backlog ticket, optionally assigning it to an agent. |
| `tasks_move` | Move a ticket to another column. Move it to review when your work is finished; the user approves it as done. |
| `tasks_update` | Share information on a ticket: a note that dependent agents and divisions will see, a blocker, a question for the user, finished criteria, or dependencies. Anyone may leave a note; other fields need the owner, the division head or the coordinator. |
| `tasks_handoff` | Execute a bounded structured handoff for an explicit ticket (e.g. TRL-S1-01) to another agent with max-cycles guard, anti-circular check, automatic worktree git diff collection, touchedFiles, residualRisks, and testInstructions. |
| `tasks_check` | Record the result of a check on a ticket somebody else made: QA test, claims and legal, brand, personal data or security. A pass needs proof that others can repeat. A fail goes back to the maker. |
| `tasks_return` | Send work that was handed to you back to its sender because something you need is missing. |
| `worktree_status` | Inspect active per-task git worktrees, branches, dirty file counts, and remaining 24h TTL leases in the current workspace. |
| `mail_send` | Send an Agent Mail message to another agent or the room inbox. |
| `mail_list` | List Agent Mail you sent or received. The coordinator sees all mail. |
| `blueprint_preview` | Read-only validator for a proposed natero-blueprint v1 JSON setup. Returns verified Executive Summary metrics and a sanitized Mermaid architecture diagram without modifying any agents or workspace files. |
| `blueprint_propose` | PREFERRED tool for Setup Architect: validate and immediately push a proposed natero-blueprint v1 JSON straight into Natero's Proposal Review Gate UI (Executive Summary + Architecture Diagram) so the user can review and approve. Strictly read-only — writes ZERO agents or files until the user explicitly clicks Approve & Setup. |
| `milestone_decompose` | Propose a concrete breakdown of specific atomic Backlog tasks for an existing Macro Milestone. Enters proposed state for explicit Boss review and approval before seeding tasks. |
| `report_publish` | Publish a report the user reads as a page and can save as PDF. Write in the language of the user. Start with the conclusion (at most 450 characters), at most 5 findings and 3 decisions. Give every number its source; never estimate a number or fill a gap in a series. |
| `qa_run` | Run an allowlisted local QA verification runner (node-test, tsc, playwright) and return a signed Evidence JSON summary. |
| `ci_status` | Inspect read-only CI check status (GitHub Actions PR checks or Argo CD app status). |
| `ci_logs` | Fetch failed GitHub Actions run logs wrapped inside NATERO_UNTRUSTED_DATA prompt-injection quarantine boundaries. |
| `security_scan` | Run an allowlisted read-only DevSecOps scanner (gitleaks, semgrep, trivy) in the active workspace. |
| `integration_status` | Inspect the 7-state Tool Ecosystem & Integrations health map (Figma, Penpot, Jira, Linear, GitHub, Argo CD, Grafana, ChatOps, Knowledge, Custom MCP). |
| `milestones_list` | List all Macro Milestones & Sprints in the active Natero project. |
| `milestones_create` | Create a new Macro Milestone or Sprint in the Command Center. |
| `milestones_approve` | Approve a proposed milestone decomposition and seed atomic tasks into the Backlog. |
| `milestones_transition` | Transition a milestone status (draft, proposed, active, review, completed, blocked). |
| `reports_list` | List published executive CEO reports in the active project. |
| `tools_list` | List configured ecosystem tools (Figma, Penpot, Jira, Linear, GitHub, Argo CD, Grafana, Custom MCP) and their live health states. |
| `tools_authorize` | Check whether you may run a sensitive external tool action. If a person has to agree, Natero asks them; call this again after their answer. |
| `connections_find` | Search the outside tools the user connected in Natero (design, tickets, ads, analytics, payments and more). Returns their names and inputs. Then run one with connections_call. |
| `connections_call` | Run one outside tool found with connections_find. Reading runs at once. Anything that changes, publishes or spends waits for the user; call it again with the same values after they agree. |
| `page_render` | Make a poster, a social picture, a print PDF or a video from an HTML page in this project, on this computer and without cost. Animate with CSS animations or define window.renderFrame(seconds). Only project files load, no internet. Look at the result before you hand it over. |
| `preview_list` | List recent Photo, Video, and Website deliverables plus detected localhost dev servers across workspace & worktrees. |
| `natero_doctor` | Run deterministic read-only health diagnostics across CLIs (incl. CommandCode), OmniRoute Node >=22.22.2 runtime, MCP staging, git excludes, and memory token budget. |
| `natero_setup_guide` | Retrieve exact machine-readable setup snippets, config paths, and verification commands for any AI CLI harness. |
| `natero_fix_tool` | Propose a deterministic dry-run remediation diff for a failing natero_doctor check (human confirmation required before disk writes). |
| `failover_status` | Show for each agent which CLI it runs on, its backup CLIs in order, and which CLIs ran out of quota since Natero started. |
| `metrics_query` | Query normalized OPC Cockpit business & delivery metrics (Blended MER, CAC, Creative Fatigue Index, Funnel LeakShare, and Local Fleet Velocity). |
| `metrics_record` | Save business numbers you have just read from a connected source (ads, analytics, payments), so the Cockpit can show them. Record only values the source returned; never estimate or fill gaps. Sending the same source, entity, metric and date again corrects the earlier value. |
| `knowledge_read` | Read one note of the project knowledge graph with its links and backlinks. Names are ticket ids (DEM-S1-01), milestone codes (M1), agent names or memory note names. |
| `knowledge_search` | Search the project knowledge graph (memory, tickets, milestones, agents). Returns names, one-line summaries and links. Then open what you need with knowledge_read. |

## Parameters

### agents_list

No parameters.

### agents_create

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `name` | string | yes | Unique display name for the new agent. |
| `role` | string | no | Role identifier (e.g. frontend, backend, fullstack, qa, security, custom). |
| `provider` | `commandcode`, `antigravity`, `claude`, `codex`, `opencode`, `kilocode`, `freebuff`, `gemini`, `kiro`, `aider`, `copilot`, `goose`, `qwen`, `shell`, `custom` | no | CLI runtime provider for this agent (default: antigravity). |
| `model` | string | no | Optional model override for the provider. |
| `custom_system_prompt` | string | no | Unlimited custom persona/system instructions. |
| `memory_mode` | `off`, `read`, `write`, `read-write` | no | Memory access mode (default: read-write). |
| `capabilities` | array | no | List of capabilities (e.g. ["shell","fs_read","fs_write","git","mcp"]). |
| `coordinator` | boolean | no | Whether this agent has coordinator/orchestrator privileges. |
| `auto_resume` | boolean | no | Auto-resume last conversation when opened (default: true). |
| `scope` | object | no | Optional least-privilege workspace scope & guardrails enforced by Natero. |

### agents_update

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `agent` | string | yes | Target agent name or UUID. |
| `name` | string | no | New display name. |
| `role` | string | no | New role identifier. |
| `provider` | `commandcode`, `antigravity`, `claude`, `codex`, `opencode`, `kilocode`, `freebuff`, `gemini`, `kiro`, `aider`, `copilot`, `goose`, `qwen`, `shell`, `custom` | no | New CLI provider. |
| `model` | string | no | Model override. |
| `custom_system_prompt` | string | no | Updated custom system prompt. |
| `memory_mode` | `off`, `read`, `write`, `read-write` | no | Updated memory mode. |
| `capabilities` | array | no | Updated capabilities list. |
| `coordinator` | boolean | no | Updated coordinator flag. |
| `auto_resume` | boolean | no | Updated auto-resume flag. |
| `scope` | object | no | Optional least-privilege workspace scope & guardrails enforced by Natero. |

### agents_delegate

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `agent` | string | yes | Target agent name or UUID. |
| `prompt` | string | yes | Composed task prompt for the target agent to execute immediately. |
| `ticket` | string | no | Ticket ID this work belongs to. Its goal, dependencies and notes are sent along. |
| `subject` | string | no | Optional short summary/subject for Agent Mail & UI notification. |
| `from` | string | no | Optional sender agent name (defaults to caller). |
| `provider` | `commandcode`, `antigravity`, `claude`, `codex`, `opencode`, `kilocode`, `freebuff`, `gemini`, `kiro`, `aider`, `copilot`, `goose`, `qwen`, `shell`, `custom` | no | Optional CLI provider override if waking an agent. |
| `force_fresh_session` | boolean | no | Start a brand new conversation instead of resuming the target agent previous session. |
| `allow_shell` | boolean | no | Allow delegating directly to a raw bash shell agent without auto-switching to an AI CLI. |

### agents_send

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `agent` | string | yes | Target agent name or UUID. |
| `message` | string | yes | Message or instructions to send. |
| `from` | string | no | Optional sender agent name. |
| `no_enter` | boolean | no | If true, type text without pressing Enter. |
| `auto_launch` | boolean | no | If true (default), auto-launch the target agent if it is not currently running. |

### agents_output

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `agent` | string | yes | Target agent name or UUID. |
| `lines` | integer | no | Number of trailing lines to read (default: 60). |

### agents_stop

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `agent` | string | yes | Target agent name or UUID. |

### context_get

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ticket` | string | no | Optional ticket ID (e.g. TRL-S1-01) for its full details. |

### memory_list

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `agent` | string | no | Optional agent name or UUID; omit for shared project memory. |

### memory_save

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `key` | string | yes | Short descriptive key/title for the memory note. |
| `content` | string | yes | Full memory content. |
| `scope` | `project`, `division`, `agent` | no | Who may read it: the whole project (default), your division, or only you. |
| `division` | string | no | Coordinator only: another division for scope "division". |
| `agent` | string | no | Coordinator only: save it as the private memory of this agent. |
| `tags` | array | no | Optional list of tags. |

### tasks_list

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `mine` | boolean | no | Only tickets assigned to you. |
| `status` | `todo`, `in-progress`, `review`, `done` | no | - |
| `division` | string | no | Only this division. |
| `milestone` | string | no | Only this milestone (ID or code). |

### tasks_add

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `title` | string | yes | Ticket title. |
| `description` | string | no | Detailed ticket instructions or acceptance criteria. |
| `assign` | string | no | Optional agent name or UUID to assign. |
| `milestone` | string | no | Milestone ID or code this ticket belongs to. |
| `division` | string | no | Responsible division, if nobody is assigned yet. |
| `depends_on` | array | no | Ticket IDs that must be done first. |
| `acceptance_criteria` | array | no | Checks that must hold before it is done. |
| `checks` | array | no | Reviews by someone else before the user sees it. Natero adds them itself for public material, releases, logins, payments and personal data. Leave out for small work. |

### tasks_move

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | string | yes | Task ID (ticket_id like TRL-S1-01, full UUID, or unique prefix). |
| `status` | `todo`, `in-progress`, `review`, `done` | yes | New status column. |

### tasks_update

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ticket` | string | yes | Ticket ID (e.g. TRL-S1-01). |
| `note` | string | no | What others need to know. |
| `kind` | `progress`, `question`, `decision`, `result` | no | Kind of note (default: progress). |
| `blocked_reason` | string | no | Why work cannot continue. Empty text removes the blocker. |
| `decision_prompt` | string | no | Question that only the user can answer. |
| `criteria_done` | array | no | Numbers of the acceptance criteria you verified, starting at 1. |
| `depends_on` | array | no | Replaces the list of ticket IDs that must be done first. |
| `milestone` | string | no | Milestone ID or code. |
| `assign` | string | no | New owner. Coordinator, or the division head within the division. |

### tasks_handoff

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ticket` | string | yes | Explicit ticket_id (e.g. TRL-S1-01) or task UUID. |
| `to_agent` | string | yes | Recipient agent name or ID (e.g. QA). |
| `feature_summary` | string | yes | Concise summary of what was implemented or verified. |
| `touched_files` | array | no | Workspace-relative paths touched (auto-augmented from worktree git status when available). |
| `residual_risks` | array | no | Known residual risks, assumptions, or edge cases. |
| `test_instructions` | array | yes | Concrete verification commands or test steps for the next agent. |
| `sources` | array | no | Where facts and numbers come from. |
| `open_questions` | array | no | What is not decided or not known. |
| `max_cycles` | integer | no | Optional max handoff cycles override (1-10, default 3). |

### tasks_check

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ticket` | string | yes | Ticket ID. |
| `check` | `qa`, `claims`, `brand`, `privacy`, `security` | yes | - |
| `verdict` | `pass`, `fail` | yes | - |
| `evidence` | array | no | Files, commands with their result, or sources. |
| `note` | string | no | What you found. For a fail: what has to change. |

### tasks_return

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `ticket` | string | yes | Ticket ID. |
| `missing` | array | yes | What is missing, one item each. |

### worktree_status

No parameters.

### mail_send

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `to` | string | yes | Recipient agent name or "inbox". |
| `subject` | string | yes | Subject line. |
| `body` | string | yes | Message body. |
| `from` | string | no | Optional sender name (defaults to caller). |

### mail_list

No parameters.

### blueprint_preview

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `blueprint` | object | yes | Proposed natero-blueprint JSON object (schemaVersion: 1). |

### blueprint_propose

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `blueprint` | object | yes | Proposed natero-blueprint JSON object (schemaVersion: 1). |

### milestone_decompose

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `milestone_id` | string | yes | Target Milestone ID (e.g. ms-1234abcd). |
| `tasks` | array | yes | Specific atomic tasks derived from the milestone. |

### report_publish

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `trigger` | `milestone_complete`, `sprint_review`, `blocker_escalation`, `human_decision_required` | yes | Major lifecycle trigger. |
| `title` | string | yes | Short report headline. |
| `verdict` | `approve`, `revise`, `block`, `needs_human_decision` | yes | Executive recommendation. |
| `executive_summary` | string | yes | Concise summary (&lt;= 450 characters). |
| `findings` | array | no | Up to 5 key findings. |
| `decisions_needed` | array | no | Up to 3 Boss decisions needed. |
| `evidence_refs` | array | no | File paths, ticket IDs, or SHA-256 evidence IDs. |
| `language` | `id`, `en` | no | - |
| `metrics` | array | no | Up to 6 key numbers. |
| `done` | array | no | What is finished. |
| `problems` | array | no | - |
| `unknowns` | array | no | What is not certain or not checked. |
| `sources` | array | no | - |
| `milestone_id` | string | no | - |
| `ticket_id` | string | no | - |
| `mail_id` | string | no | - |

### qa_run

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `runner` | `node-test`, `tsc`, `playwright` | yes | Allowlisted QA runner ID. |
| `target` | string | no | Optional relative test path (no .. or shell metacharacters). |

### ci_status

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `provider` | `gh-pr-checks`, `argocd-status` | yes | CI/CD provider probe. |
| `pr_number` | string | no | Optional numeric PR number for GitHub Actions. |
| `app_name` | string | no | Safe Argo CD application name. |

### ci_logs

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `run_id` | string | yes | Numeric GitHub Actions run ID. |

### security_scan

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `scanner` | `gitleaks`, `semgrep`, `trivy` | yes | Security scanner ID. |

### integration_status

No parameters.

### milestones_list

No parameters.

### milestones_create

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `code` | string | no | Short milestone code (e.g. M1, S1). |
| `title` | string | yes | Milestone title. |
| `goal` | string | no | Outcome-oriented goal description. |
| `owner_agent` | string | no | Owner agent name. |
| `target_date` | string | no | Optional ISO target date. |

### milestones_approve

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `milestone_id` | string | yes | Milestone ID or code. |

### milestones_transition

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `milestone_id` | string | yes | Milestone ID or code. |
| `status` | string | yes | Next lifecycle status. |

### reports_list

No parameters.

### tools_list

No parameters.

### tools_authorize

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `tool_id` | string | yes | Tool ID (e.g. figma, jira, argocd, github). |
| `action` | string | yes | Action identifier (e.g. argocd:sync, jira:close_issue). |
| `reason` | string | no | Brief rationale. |

### connections_find

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `query` | string | yes | What you want to do, e.g. "list campaigns". |

### connections_call

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `name` | string | yes | Exact name from connections_find, e.g. linear__list_issues. |
| `args` | object | no | Inputs as that tool describes them. |

### page_render

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `path` | string | yes | HTML file, relative to the project. |
| `out` | string | yes | Result, ending in .png, .jpg, .pdf or .mp4. |
| `width` | integer | no | Pixels, e.g. 1080. |
| `height` | integer | no | Pixels, e.g. 1920 for 9:16, 1080 for 1:1. |
| `seconds` | number | no | Length of a video. |
| `fps` | integer | no | Frames per second, default 30. |
| `at` | number | no | For a picture: the moment of the animation in seconds. |
| `audio` | string | no | Sound file in the project for a video. |
| `paper_mm` | object | no | Paper size for a PDF, e.g. A3 with 3 mm bleed: 303 x 426. |

### preview_list

No parameters.

### natero_doctor

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `scope` | `all`, `clis`, `router`, `mcp`, `worktrees`, `memory` | no | - |

### natero_setup_guide

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `harness` | `commandcode`, `opencode`, `antigravity`, `claude`, `codex`, `kilocode` | no | - |
| `topic` | `initial_setup`, `omniroute_failover`, `ads_mcp`, `obsidian`, `worktrees` | no | - |

### natero_fix_tool

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `remediation_id` | `REM-NODE-OMNIROUTE`, `REM-CMD-MCP-SYNC`, `REM-ROUTER-COMBO-INIT`, `REM-OBSIDIAN-EXCLUDE` | yes | - |

### failover_status

No parameters.

### metrics_query

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `days` | number | no | Lookback window in days (7, 14, 30, or 90). |

### metrics_record

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `readings` | array | yes | - |

### knowledge_read

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `name` | string | yes | Note name, with or without [[ ]]. |

### knowledge_search

| Parameter | Type | Required | Meaning |
| --- | --- | --- | --- |
| `query` | string | yes | Search query terms. |
| `limit` | number | no | Max results (default 8). |
