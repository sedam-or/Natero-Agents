---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 60
status: "canonical"
target_release: "v1.0.0"
---

# Natero v1.0.0 Consolidated Feature Parity & MVP Roadmap

This document maps **all 143 requested capabilities** into a tightly consolidated, shippable **v1.0.0 GA** roadmap across Milestones **`M2`–`M7`** (building on completed **`M0`** and **`M1` / `v0.1.4`**).

> **Principle (*Less Building, More Shipping*):** Rather than creating 143 fragmented micro-issues, related capabilities share **Hexagonal Ports & Adapters** (`IssueTrackerPort`, `SecretBrokerPort`, `AgentCliAdapter`, `ChatOpsAdapter`, `TelemetryPort`, `RunnerAdapter`). Every opt-in surface (public tunnel, real-Chrome control, outbound ChatOps/email, remote VPS worker, skip-permissions) remains **default-secure and fail-closed**.

## Release Flow to Stable `v1.0.0`

```mermaid
flowchart LR
    M0["M0 & M1 (Done, v0.1.4)"] --> M2["M2 v0.2.0: Parity, CLIs, Secrets, Network (#10-#13, #47-#50)"]
    M2 --> M3["M3 v0.3.0: Fleet, Automation, Knowledge, Input (#14-#18, #51-#54)"]
    M3 --> M4["M4 v0.4.0: Anti-Bias, Review, Observability (#19-#22, #55-#56)"]
    M4 --> M5["M5 v0.5.0: 3D Office, QA Runners, Live ADE (#23-#27, #57)"]
    M5 --> M6["M6 v0.6.0: Tailscale, Trackers, ChatOps, Android (#28-#32, #39-#41, #58-#60)"]
    M6 --> M7["M7 v1.0.0: GA Audit, 143-Feature Sign-off, Launch (#33-#38, #42-#43, #61)"]
```

## Category Summary (143 Total)

| Category | Count | Primary Milestones | Consolidated Issues |
| --- | --- | --- | --- |
| Run a fleet of agents | 32 | M2, M3, M4, M6 | `#14`–`#19`, `#30`, `#47`, `#51`, `#52`, `#58` |
| Talk to your agents your way | 23 | M3, M6 | `#28`, `#29`, `#39`–`#41`, `#53`, `#54`, `#59` |
| Stay in control, in real time | 18 | M2, M3, M4 | `#16`, `#20`–`#22`, `#47`, `#51`, `#56` |
| Review and validate the work | 15 | M4, M5, M6 | `#20`, `#21`, `#31`, `#55`, `#57` |
| Your dev environment | 36 | M2, M3, M5, M6 | `#10`, `#11`, `#29`, `#47`–`#50`, `#53`, `#55`–`#57`, `#59` |
| Anywhere, with any agent | 19 | M2, M6, M7 | `#12`, `#28`, `#29`, `#39`–`#43`, `#47`, `#60` |
| **Total** | **143** | **`M0`–`M7` -> `v1.0.0`** | **Existing `#10`–`#43` + New `#47`–`#61`** |

## Complete 143-Feature Mapping Matrix

### 1. Run a fleet of agents (32)

| # | Feature | Milestone | Issue | Status |
| --- | --- | --- | --- | --- |
| 1 | Many projects, many AI agents, one window | M3 | `#14`, `#51` | Foundation shipped (`v0.1.4`) |
| 2 | Idea board that sorts user feedback | M3 | `#52` | Planned |
| 3 | Bug report button in app -> ticket for agents | M3 | `#52` | Planned |
| 4 | Drag a task, spawn an agent | M3 | `#51` | Planned |
| 5 | Clients drive the backlog, agents ship it | M3 | `#52` | Planned |
| 6 | Scope fuzzy feedback into a mockup before build | M3 | `#52` | Planned |
| 7 | Agent Teams: real tech crew, scripted | M3 | `#17`, `#51` | Planned |
| 8 | Agents write to each other, from any CLI | M1/M3 | `#9`, `#15`, `#51` | Shipped (`v0.1.4` MCP + UDS) |
| 9 | Agent Morphing: switch roles, keep context | M3 | `#51` | Planned |
| 10 | Fork an agent, keep whole conversation | M3 | `#51` | Planned |
| 11 | Fresh context without losing the thread | M3/M4 | `#20`, `#51` | Planned |
| 12 | Agents that learn from your corrections | M3 | `#52` | Planned |
| 13 | Build, share and install AI coding agents | M3/M7 | `#36`, `#52` | Planned |
| 14 | Describe the task, get the right agent | M3 | `#51` | Planned |
| 15 | Schedule AI agents like cron, without cron | M3 | `#52` | Planned |
| 16 | Agent starts when something actually happens | M3 | `#52` | Planned |
| 17 | AI assistant interviews you, then splits work | M3 | `#16`, `#51` | Planned |
| 18 | Dev agent delegates tests to cheaper QA agent | M3 | `#15`, `#51` | Planned |
| 19 | Resume conversations started in a terminal | M2 | `#47` | Foundation shipped (`v0.1.4`) |
| 20 | Git worktree for every agent, prepared & reviewed | M3 | `#51` | Planned |
| 21 | Claude Code vs Codex on your own code | M4 | `#19`, `#21` | Planned |
| 22 | Give agents several folders and repositories | M3 | `#14`, `#51` | Planned |
| 23 | Give agents work that is not code | M3 | `#17`, `#51` | Planned |
| 24 | AI agents for work that isn't code (Board/Ops) | M3 | `#17`, `#51` | Planned |
| 25 | Work Linear issues with AI agents | M6 | `#58` | Planned |
| 26 | Import tickets into AI agents | M6 | `#58` | Planned |
| 27 | Work Jira issues with AI agents | M6 | `#30`, `#31`, `#58` | Planned |
| 28 | Work GitHub issues with AI agents | M6 | `#58` | Planned |
| 29 | Work Azure DevOps work items with AI agents | M6 | `#58` | Planned |
| 30 | Work YouTrack issues with AI agents | M6 | `#58` | Planned |
| 31 | Work GitLab issues with AI agents | M6 | `#58` | Planned |
| 32 | Forgejo and Gitea wired to AI agents | M6 | `#58` | Planned |

### 2. Talk to your agents your way (23)

| # | Feature | Milestone | Issue | Status |
| --- | --- | --- | --- | --- |
| 33 | Ask a busy agent without interrupting it | M3 | `#54` | Planned |
| 34 | Every agent answers in your language | M3 | `#54` | Planned |
| 35 | Draw it, and the agent sees what you mean | M3 | `#54` | Planned |
| 36 | Screenshot to agent, in one shortcut | M3 | `#54` | Planned |
| 37 | Dictate your prompts, your agent codes (STT) | M3 | `#54` | Planned |
| 38 | Talk to agents, hear them talk back (TTS) | M3 | `#54` | Planned |
| 39 | Listen to docs instead of reading them | M3 | `#54` | Planned |
| 40 | Stack messages, send them in order | M3 | `#54` | Planned |
| 41 | Agent asks, you click, it waits | M3 | `#18`, `#54` | Planned |
| 42 | Mention in Slack -> agent answers in thread | M6 | `#59` | Planned |
| 43 | Write to Telegram bot -> agent answers in chat | M6 | `#59` | Planned |
| 44 | Type `/agent` in Discord -> answers in thread | M6 | `#59` | Planned |
| 45 | Your phone, a remote for your AI agents | M6 | `#28`, `#29`, `#39`–`#41` | Spec complete |
| 46 | Personal assistant, one sentence from phone | M6 | `#29`, `#59` | Planned |
| 47 | Save and reuse best prompts | M3 | `#53` | Planned |
| 48 | Modular procedures, any runtime | M3 | `#52`, `#53` | Planned |
| 49 | Shared brain of your codebase | M3 | `#53` | Planned |
| 50 | Memory agents read, kept on your computer | M1/M3 | `#53` | Foundation shipped (`v0.1.4`) |
| 51 | Sync an Obsidian vault folder with memory | M3 | `#53` | Planned |
| 52 | Write prompt like you write an email | M3 | `#53` | Planned |
| 53 | One click turns rough request into real prompt | M3 | `#53` | Planned |
| 54 | Prompts that call other prompts | M3 | `#53` | Planned |
| 55 | From a Figma frame to shipped UI | M3 | `#54` | Planned |

### 3. Stay in control, in real time (18)

| # | Feature | Milestone | Issue | Status |
| --- | --- | --- | --- | --- |
| 56 | See every agent at once, side by side | M3 | `#51` | Foundation shipped (`Grid` view) |
| 57 | Agent's terminal read as a conversation | M4 | `#56` | Planned |
| 58 | See who is working, right now | M3/M5 | `#25`, `#51` | Foundation shipped |
| 59 | Agents' status, always in sight | M3/M5 | `#27`, `#51` | Foundation shipped |
| 60 | Catch an AI agent before hallucinating | M4 | `#22`, `#56` | Planned |
| 61 | Runaway process finder for AI coding agents | M4 | `#56` | Planned |
| 62 | What each AI coding agent costs your machine | M4 | `#56` | Planned |
| 63 | Keep computer awake while AI agents work | M2 | `#47` | Planned |
| 64 | Pause AI coding agents and resume later | M3 | `#51` | Planned |
| 65 | Right AI model per message without restart | M2 | `#47` | Planned |
| 66 | Default reasoning effort per agent CLI | M2 | `#47` | Planned |
| 67 | Default model per agent CLI | M2 | `#47` | Planned |
| 68 | Know exactly which agent finished | M3 | `#51` | Planned |
| 69 | Per-session Claude token usage + cache hit rate | M4 | `#20`, `#56` | Planned |
| 70 | Project stats: time, prompts, cost per project | M4 | `#56` | Planned |
| 71 | Notification before usage limit, not after | M4 | `#56` | Planned |
| 72 | Claude & Codex quota glance in menu bar | M4 | `#56` | Planned |
| 73 | 5-hour limit starts when you say | M4 | `#56` | Planned |

### 4. Review and validate the work (15)

| # | Feature | Milestone | Issue | Status |
| --- | --- | --- | --- | --- |
| 74 | Every commit keeps the conversation that wrote it | M4 | `#55` | Planned |
| 75 | Commit messages written from real diff | M4 | `#55` | Planned |
| 76 | Diff per agent & task | M4 | `#55` | Planned |
| 77 | Undo agent's last turn, files and all | M4 | `#55` | Checkpoint foundation (`v0.1.4`) |
| 78 | Agents click, type and test the browser | M5 | `#57` | Inline Browser shipped (`v0.1.4`) |
| 79 | Agents test mobile app on a simulator | M5 | `#57` | Planned |
| 80 | Agents test desktop app they built | M5 | `#57` | Planned |
| 81 | Agents' test runs in one card | M5 | `#57` | Planned |
| 82 | Review the plan before the code | M4 | `#55` | Planned |
| 83 | Mermaid diagrams drawn instead of printed | M4 | `#55` | Planned |
| 84 | Artifacts for every agent CLI | M4 | `#55` | Planned |
| 85 | See the code graph your agents query | M3 | `#53` | Planned |
| 86 | Open pull request without leaving agents | M4 | `#55` | Planned |
| 87 | Failed pipeline goes straight to an agent | M4 | `#55` | Planned |
| 88 | Review all changes, file by file | M4 | `#55` | Planned |

### 5. Your dev environment (36)

| # | Feature | Milestone | Issue | Status |
| --- | --- | --- | --- | --- |
| 89 | Share localhost with public HTTPS URL (opt-in) | M2 | `#49` | Planned |
| 90 | Agents drive real Chrome, one target per account | M5 | `#57` | Planned |
| 91 | Project terminal driven from your pocket | M6 | `#29`, `#39` | Planned |
| 92 | One search bar for everything in project | M4 | `#56` | Planned |
| 93 | Restore agents and terminals on next launch | M2 | `#47` | Foundation shipped (`v0.1.4`) |
| 94 | Close window, agents keep working | M2 | `#47` | Planned |
| 95 | An ADE your AI agents can pilot | M5 | `#57` | `Open IDE` shipped (`v0.1.4`) |
| 96 | Run agents straight on remote server over SSH | M2 | `#47` | Planned |
| 97 | Edit your live website with AI agents | M5 | `#57` | Planned |
| 98 | Run agents inside WSL | M2 | `#10`, `#11`, `#47` | Planned |
| 99 | No more SSH typing lag | M2 | `#47` | Planned |
| 100 | Secrets agents can use but never read | M2 | `#48` | Env denylist shipped (`v0.1.4`) |
| 101 | Infisical secrets in every agent | M2 | `#48` | Planned |
| 102 | Doppler config in every agent | M2 | `#48` | Planned |
| 103 | 1Password item in every agent | M2 | `#48` | Planned |
| 104 | AWS Secrets Manager in every agent | M2 | `#48` | Planned |
| 105 | HashiCorp Vault secrets in every agent | M2 | `#48` | Planned |
| 106 | Bitwarden Secrets Manager in every agent | M2 | `#48` | Planned |
| 107 | OpenBao secrets in every agent | M2 | `#48` | Planned |
| 108 | Akeyless secrets in every agent | M2 | `#48` | Planned |
| 109 | Query databases, read-only by default | M2 | `#49` | Planned |
| 110 | Reach RDS in private subnet without bastion | M2 | `#49` | Planned |
| 111 | Reach Cloud SQL on private IP without bastion | M2 | `#49` | Planned |
| 112 | Per-agent CLI network proxy | M2 | `#49` | Planned |
| 113 | Run every agent through Headroom or direct API | M2 | `#49` | Planned |
| 114 | Skip permission prompts, and what still asks | M2 | `#50` | Turbo controls shipped (`v0.1.4`) |
| 115 | Hidden orders in a ticket get flagged | M2 | `#50` | Planned |
| 116 | Hand same MCP servers to every agent CLI | M3 | `#53` | Foundation shipped (`v0.1.4`) |
| 117 | Google Drive/Docs/Sheets/BigQuery MCP servers | M3 | `#53` | Planned |
| 118 | Interactive views MCP tools return | M3 | `#53` | Planned |
| 119 | Harness engineering: persona, tools & memory | M3 | `#53` | Planned |
| 120 | Push notifications from cURL | M6 | `#59` | Planned |
| 121 | Developer email inbox per project | M6 | `#59` | Planned |
| 122 | Agents answer email (approval-gated) | M6 | `#59` | Planned |
| 123 | Know why agent CLI would not start | M2 | `#47` | Planned |
| 124 | Bring GitHub and GitLab repositories in | M4 | `#55` | Planned |

### 6. Anywhere, with any agent (19)

| # | Feature | Milestone | Issue | Status |
| --- | --- | --- | --- | --- |
| 125 | Control agents from your phone | M6 | `#28`, `#29`, `#39`–`#41` | Spec complete |
| 126 | Every agent you run on lock screen | M6 | `#60` | Planned |
| 127 | Switch across Claude, Codex, Copilot, Cursor & 22+ CLIs | M2 | `#47` | Planned |
| 128 | DeepSeek Harness in real terminal | M2 | `#47` | Planned |
| 129 | Kilo Code GUI: parallel agents | M2 | `#47` | Planned |
| 130 | Several Claude Code accounts, zero shell gymnastics | M2 | `#47` | Planned |
| 131 | Several Codex accounts, zero shell gymnastics | M2 | `#47` | Planned |
| 132 | Several Grok accounts, zero logout | M2 | `#47` | Planned |
| 133 | Several Cursor accounts, zero logout | M2 | `#47` | Planned |
| 134 | Hit a usage limit, keep working | M2 | `#47` | Planned |
| 135 | Claude Code + Codex together on both quotas | M2 | `#47` | Planned |
| 136 | Task runs while computer is off (optional VPS) | M6 | `#28`, `#60` | Infra scaffolded |
| 137 | Natero Web in a browser tab, nothing to install | M6 | `#29`, `#60` | Planned |
| 138 | Every project, every machine, one window | M6 | `#60` | Planned |
| 139 | Two people on one agent, live | M6 | `#60` | Planned |
| 140 | Continue conversation on other computer | M6 | `#60` | Planned |
| 141 | Agents start on computer that has room | M6 | `#60` | Planned |
| 142 | Agents keep working with laptop closed | M6 | `#60` | Planned |
| 143 | Take over a running agent from your phone | M6 | `#29`, `#40`, `#60` | Planned |

## Security & Stability Gate for `v1.0.0` GA (`#61`)

- Zero P0/P1 open CVEs (`Electron >=42`, `npm audit --omit=dev` clean, `Semgrep` + `CodeQL` + `Trivy` + `gitleaks` green).
- Full STRIDE + OWASP ASVS L2 + MASVS v2 + NIST SSDF v1.1 + UU PDP/GDPR compliance verification (`docs/security/compliance-matrix.md`).
- 24-hour stability soak test, `>=99.9%` crash-free target, `<=15 min` rollback drill, 3-OS signed binaries (`AppImage`, `NSIS`/`Portable`, `DMG`) + Android `direct` `.apk` / `play` `.aab` verified.
