# 🎓 Tutorial: Your First Multi-Agent Project

Learn how to launch a multi-agent workspace, delegate tasks automatically from a Coordinator agent, and resume conversations without losing context.

**Navigation:** [🏠 Docs Home](../index.md) · [← ⚡ Getting Started](../getting-started.md) · **Next:** [🧩 Multi-Agent Workflows →](../guides/multi-agent-workflows.md)

![Natero Live Multi-Agent Terminal](../assets/natero-workspace-light.png)

## What You Will Build

A local workspace with **three coordinated agents**:

1. **Lead (Coordinator)** — Plans tasks and delegates work to specialist agents.
2. **Developer** — Implements code changes in the repository.
3. **QA Engineer** — Runs checks, reviews diffs, and reports regressions.

## Step 1: Open a Repository

1. Launch **Natero**.
2. Click **Open Project Folder** (`Ctrl+O`) and select any local folder or Git repository.
3. Natero stores project metadata locally inside your user data directory (`~/.local/share/natero` on Linux, `%APPDATA%\natero` on Windows). Your source code never leaves your machine.

## Step 2: Configure Your Agents

1. Open the **Studio** tab (`Ctrl+2`).
2. Click **+ Add** in the sidebar to add an agent if needed.
3. For each agent, set:
   - **Role** (e.g., `coordinator`, `developer`, `qa`).
   - **Provider / CLI** (pick any installed CLI from the dropdown, or native OS `shell`).
   - **System Prompt** (concise instructions describing responsibilities and boundaries).
   - **Memory Mode** (`read-write` for active collaboration or `read-only` for reviewers).
   - **Auto-Resume** (enabled by default so reopening the project restores the exact prior session ID).

## Step 3: Launch & Delegate Live

1. Switch to **Live CLI** (`Ctrl+1`).
2. Select **Lead** and click **Start CLI**.
3. Every agent spawned inside Natero receives:
   - Native **`natero` MCP tools** (`agents_list`, `agents_delegate`, `agents_send`, `agents_output`, `memory_*`, `tasks_*`, `mail_*`).
   - The **`natero-ctl`** shell fallback pre-wired in `PATH`.
4. Ask Lead to delegate a concrete task (for example: *"Ask QA to inspect our latest test output and summarize any flaky checks"*).
5. Watch the target agent boot automatically in its own terminal tab and execute the composed prompt immediately.

## Step 4: Test Session Auto-Resume

1. Close the project or quit Natero cleanly.
2. Reopen Natero and select the same project.
3. Active agents automatically reconnect to their persisted session IDs rather than starting blank conversations.

---

**Navigation:** [Docs Home](../index.md) · [← Getting Started](../getting-started.md) · **Next:** [Multi-Agent Workflows →](../guides/multi-agent-workflows.md)
