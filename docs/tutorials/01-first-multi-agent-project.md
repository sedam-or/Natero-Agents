---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# Tutorial 01: Your First Multi-Agent Project

In this tutorial, you will open a local Git repository in Natero, launch two AI CLI agents side-by-side, delegate one task over native MCP, and resume a session inside Alacritty.

## Prerequisites

- Natero installed from [GitHub Releases](https://github.com/sedam-or/Natero-Agents/releases) (Linux `.AppImage`, macOS `.dmg`, or Windows `.exe`).
- At least one supported CLI installed and authenticated (`agy`, `claude`, `codex`, `gemini`, `opencode`, or `aider`).
- `git` available on your `PATH`.
- Optional: `alacritty` if you want to pop out a terminal window.

## Step 1: Create a Project Room

1. Launch **Natero**.
2. Click **Open Project** and select any local Git repository.
3. Verify Natero displays the active branch name and detected CLIs in the launcher bar.

## Step 2: Add a Lead and a Specialist

1. Choose **Team Setup** to create two agents:
   - **Lead** (`coordinator` role, using your primary CLI).
   - **Backend** (`backend` role, using the same or a second CLI).
2. Leave **Auto-Resume** enabled so both agents keep session continuity across restarts.

## Step 3: Run Your First Delegation

1. Start **Lead** from the studio workspace.
2. Ask Lead to delegate a small, read-only task:

   ```text
   Delegate a quick summary of the repo structure to Backend using your natero MCP tools.
   ```

3. Watch the live delegation badge appear and inspect the response in **Backend**'s terminal pane.

## Step 4: Pop Out to Alacritty (Optional)

1. Click **Open in Alacritty** in Backend's toolbar.
2. Natero cleanly hands off the active session and tracks the external window until you close it.

## What You Accomplished

You launched a persistent two-agent workspace, executed a live MCP delegation, and verified session continuity without writing any glue scripts.

Next steps:

- Read [Why Turbo Mode Ships with Containment](../explanation/turbo-containment.md) to understand how checkpoints protect your repo.
- Explore [Environment Variables & MCP Tools](../reference/env-and-mcp.md) when you customize agents.
