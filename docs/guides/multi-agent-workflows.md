# 🧩 Guide: Multi-Agent Workflows

Use Natero's unified **Command Center**, **AI Setup Architect**, **Tactical Backlog**, **Unified Inbox**, and **Enterprise Integrations Hub** to steer multi-agent teams from high-level Milestones down to atomic Git worktree execution.

**Navigation:** [🏠 Docs Home](../index.md) · [← 🎓 First Multi-Agent Project](../tutorials/01-first-multi-agent-project.md) · **Next:** [🖥️ Linux & Windows Platform Guide →](./platform-linux-windows.md)

![Natero Virtual Office](../assets/natero-virtual-office.png)

## 🧭 Command Center (Macro → Micro Control Hub)

The **`Command`** tab (`Ctrl+1`) provides one central boss cockpit with three focused sub-views:

1. **Overview & Milestones:** Define high-level **Milestones & Sprints** (`M1`, `M2`), ask **CEO Lead** to propose concrete task breakdowns via MCP `milestone_decompose`, approve & seed them atomically into **`Backlog`**, monitor live computed progress bars, and resolve rolled-up escalations in the **Central Decision Input Queue**.
2. **Live Collaboration:** Inspect every real workspace agent grouped dynamically by role scope, along with active tickets, worktree branches, and delegation links — with one-click jump to **Live CLI**.
3. **3D Virtual Office (Embedded):** Visualize real-time agent activity across the 2-floor architectural studio (**Coastal Glass**, **Industrial Loft**, **Midnight Studio**) directly inside **`Command`**, with optional fullscreen expansion and `.glb` scene validation.

> **Custom Workspace Logos:** Click the workspace emblem in **Command Center**, **Project Launcher**, or the **Projects Rail** to upload a PNG/JPG/WebP logo (strict magic-byte check, zero raw SVG XSS, re-encoded cleanly to `128×128` PNG) or reset to the default monogram.

## 🪄 AI Setup Architect (Proposal-First Gate)

Open **Architect** from the simplified top bar to chat with `agy`, `kilocode`, `opencode`, `freebuff`, `claude`, `codex`, or `gemini` while Natero automatically injects MCP rules, roster context, and least-privilege scopes. Every blueprint passes through the **Proposal Review Gate** (Executive Summary + Interactive SVG Architecture Diagram + Diff Preview) before any agent or file is written.

## 📋 Tactical Backlog, Bounded Handoffs & Isolated Worktrees

The **`Backlog`** tab (`Ctrl+5`) stays strictly tactical — holding specific atomic tickets (`TRL-S1-01..N`) linked to their parent Milestone:

- **Per-Task Git Worktrees:** Dispatching an IC ticket provisions an isolated worktree (`.worktrees/<ticket-id>` registered in `.git/info/exclude`, or sibling `../wt-<agent>-<ticket>`) protected by a dirty-safe 24-hour TTL reaper.
- **Bounded Handoff Edges:** Agents hand off via MCP `tasks_handoff` carrying `featureSummary`, capped `git diff` (64 KiB), `touchedFiles`, `residualRisks`, and `testInstructions` under strict `max_cycles` and anti-circular guards.
- **Escalation Roll-Up:** Any ticket flagged `Needs Decision`, `Blocked`, or hitting `max_cycles` automatically surfaces in the **Command Center Decision Queue**.

## 📬 Unified Inbox & Major-Only CEO Reports

The **`Inbox`** tab (`Ctrl+6`) unifies Agent Mail, handoff/quarantine approvals, and CEO Lead updates:

- Clicking **Wake CEO Lead with Mail** dispatches the message and automatically marks it `read` (`status: waked`), moving it out of **`Unread`** into **`All`**.
- **`Unread`** shows only incoming agent items awaiting **`Accept`** or **`Reject`** (Reject supports a 1-line optional directive that automatically replies to the sender for revision; quarantined messages with risk `>= 50` block Accept without explicit human override).
- **Major-Only CEO Reports:** CEO Lead publishes concise executive reports (`report_publish`, mirrored to `.natero/reports/<id>.md`) strictly for major lifecycle events (`milestone_complete`, `sprint_review`, `blocker_escalation`, `human_decision_required`).

## 🧪 QA, CI/CD & Enterprise Integrations Hub

![Natero QA Runners & Safety Gates](../assets/natero-qa-runners.png)

Open **QA & CI** from the top bar to manage local verification and enterprise tools:

- **Runners & Signed Evidence:** Allowlisted `shell: false` runners (`node-test`, `tsc`, `playwright`, `gitleaks`, `semgrep`, `trivy`) writing SHA-256 evidence records to `.natero/evidence/`.
- **6-State Enterprise Integrations:** Track `unconfigured` → `configured` → `connected` → `degraded` / `rate_limited` / `auth_expired` / `disabled` across **Jira**, **Argo CD / K3s**, **GitHub Actions**, **Linear / GitLab**, **Figma / Penpot**, **Grafana / SigNoz**, and **ChatOps** using Zero-Read Secret Brokers and explicit human approval gates for destructive actions.
- **More ▾ Menu & 500 ms Tooltips:** Secondary tools (**Decision Ledger**, **Security & CLI Hub**, **Remote & Mobile**, **3-Step Setup Journeys**) sit cleanly under **More ▾**, and every button displays a WCAG 1.4.13 tooltip after 500 ms hover or keyboard focus.

---

**Navigation:** [Docs Home](../index.md) · [← First Multi-Agent Project](../tutorials/01-first-multi-agent-project.md) · **Next:** [Linux & Windows Platform Guide →](./platform-linux-windows.md)
