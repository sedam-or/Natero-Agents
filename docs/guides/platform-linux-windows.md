# 🖥️ Guide: Linux & Windows Platform Guide

Natero focuses on two native desktop targets: **🐧 Linux (`.AppImage`)** and **🪟 Windows 11/10 (`.exe`)**. Each target adapts its shell, IPC transport, window chrome, typography, scrollbars, and external terminal pop-out to match the host OS.

**Navigation:** [🏠 Docs Home](../index.md) · [← 🧩 Multi-Agent Workflows](./multi-agent-workflows.md) · **Next:** [📖 CLI, Env & MCP Reference →](../reference/env-and-mcp.md)

![Natero Dark Mode Workspace](../assets/natero-workspace-dark.png)

## Platform Comparison

| Feature | Linux (`.AppImage`) | Windows 11 / 10 (`.exe`) |
| --- | --- | --- |
| **Primary Artifact** | `Natero-<version>-x86_64.AppImage` | `Natero.Setup.<version>.exe` *(recommended)* |
| **Secondary Artifact** | — | `Natero.<version>.exe` *(portable)* |
| **Default Shell** | `$SHELL` (`bash`, `zsh`, `fish`) | `pwsh.exe` → `powershell.exe` → `wsl.exe` → `cmd.exe` |
| **PTY Backend** | POSIX `forkpty` (`pty-host.py`) | Native **ConPTY** (`node-pty`) with piped PowerShell fallback |
| **Control IPC** | Unix Domain Socket (`0600` in `0700` dir) | Named Pipe (`\\.\pipe\natero-<hash>-<pid>`) |
| **CLI Orchestrator** | `natero-ctl` | `natero-ctl.cmd` (zero-Python Node client) |
| **External Pop-Out** | **Alacritty** (auto-synced Light/Dark TOML) | **Windows Terminal** (`wt.exe`) → `pwsh.exe` → `powershell.exe` |
| **Data Directory** | `~/.local/share/natero` | `%APPDATA%\natero` |
| **Window Chrome** | Clean desktop frame | Hidden titlebar + **Mica** + synced `titleBarOverlay` |
| **Fonts** | `Inter` / system sans + `JetBrains Mono` | `Segoe UI Variable Text` + `Cascadia Mono` |

## Windows 11 Tips

### Copy & Paste in Embedded Terminals

- Press **`Ctrl+V`** or **`Ctrl+Shift+V`** to paste.
- Press **`Ctrl+C`** with text selected to copy; press **`Ctrl+C`** with nothing selected to send `SIGINT`.

### Installing Local AI CLIs & WSL2

Open the compact onboarding banner on the Projects screen and click **Install Commands** to copy ready-to-run snippets:

```powershell
# PowerShell 7 & Windows Terminal
winget install --id Microsoft.PowerShell --source winget
winget install --id Microsoft.WindowsTerminal --source winget

# WSL2 Ubuntu
wsl --install -d Ubuntu

# Optional AI CLIs (via Node.js / npm)
npm install -g @anthropic-ai/claude-code
npm install -g @openai/codex
```

Natero automatically detects installed WSL2 distros (`wsl.exe -l -q`) and displays them in the onboarding banner.

### Updating & Uninstalling (Windows)

- **Update:** Run the newer `Natero.Setup.<version>.exe`. Your user data and session histories in `%APPDATA%\natero` are preserved (`deleteAppDataOnUninstall: false`).
- **Uninstall:** Open **Settings → Apps → Installed apps → Natero → Uninstall**.

## Linux Tips

### Making `.AppImage` Executable

```bash
chmod +x Natero-*-x86_64.AppImage
./Natero-*-x86_64.AppImage
```

### Alacritty Pop-Out

Install **Alacritty** (`0.13+` / `0.17+`) and ensure `alacritty` is in your `PATH`. Natero automatically writes matching transparent Light or Dark TOML theme configs whenever you pop out an agent session.

### Updating & Uninstalling (Linux)

- Replace the old `.AppImage` file (remove older integrated copies under `~/.local/share/applications/` if using an AppImage launcher).
- To remove all local Natero data, delete `~/.local/share/natero`.

---

**Navigation:** [Docs Home](../index.md) · [← Multi-Agent Workflows](./multi-agent-workflows.md) · **Next:** [CLI, Env & MCP Reference →](../reference/env-and-mcp.md)
