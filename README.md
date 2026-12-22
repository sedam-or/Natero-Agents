<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-natero-dark.svg">
  <img src="docs/assets/banner-natero-light.svg" alt="Natero — Local-First Multi-Agent Desktop Studio for Linux and Windows" width="100%">
</picture>

<p><strong>🚀 Less Building, More Shipping.</strong><br>
A local-first multi-agent desktop studio with native MCP delegation, automatic session resume, real interactive terminals, and cross-model review — built for <strong>Linux (<code>.AppImage</code>)</strong> and <strong>Windows 11/10 (<code>.exe</code>)</strong>.</p>

[![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-0f766e.svg)](LICENSE)
[![Linux AppImage](https://img.shields.io/badge/Linux-.AppImage-1d4ed8.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Windows exe](https://img.shields.io/badge/Windows-.exe-2563eb.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Official Website](https://img.shields.io/badge/website-natero.web.id-1d4ed8.svg)](https://natero.web.id/)
[![Release v1.0.8](https://img.shields.io/badge/release-v1.0.8-ff4d2a.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Zero Cloud Lock-In](https://img.shields.io/badge/privacy-local--first-047857.svg)](https://natero.web.id/privacy)
[![llms.txt](https://img.shields.io/badge/GEO-llms.txt-0369a1.svg)](https://natero.web.id/llms.txt)

</div>

---

## 🎬 Live Demo (Real Desktop App)

<div align="center">
  <img src="docs/assets/natero-demo.gif" alt="Natero real desktop walkthrough — Project Launcher, live terminal with natero-ctl, Virtual Office, and QA Runners" width="100%">
  <p><sub>📹 Real screen recording captured directly from Natero desktop app — <a href="docs/assets/natero-demo.mp4">Download full H.264 MP4 (348 KB)</a></sub></p>
</div>

## 📸 Real Screenshots

| ☀️ Light Glass Launcher | 🌙 Obsidian Dark Launcher |
| :---: | :---: |
| ![Natero Light Mode Project Launcher](docs/assets/natero-projects-light.png) | ![Natero Dark Mode Project Launcher](docs/assets/natero-projects-dark.png) |

| 💻 Live Multi-Agent Terminal (Light) | 🖥️ Live Multi-Agent Terminal (Dark) |
| :---: | :---: |
| ![Natero Live Terminal Light](docs/assets/natero-workspace-light.png) | ![Natero Live Terminal Dark](docs/assets/natero-workspace-dark.png) |

| 🏢 Virtual Office (2D Isometric Fallback) | 🧪 QA Runners & Safety Gates |
| :---: | :---: |
| ![Natero Virtual Office](docs/assets/natero-virtual-office.png) | ![Natero QA Runners](docs/assets/natero-qa-runners.png) |

---

## 📦 Install (Linux & Windows)

Natero focuses on two native desktop formats, tuned for each operating system: **Linux (`.AppImage`)** and **Windows (`.exe`)**.

| Platform | Download | How to Run |
| --- | --- | --- |
| 🐧 **Linux (x64)** | [`Natero-x86_64.AppImage`](https://github.com/sedam-or/Natero-Agents/releases/latest) | `chmod +x Natero-*-x86_64.AppImage && ./Natero-*-x86_64.AppImage` |
| 🪟 **Windows 11 / 10 (x64, Recommended)** | [`Natero.Setup.exe`](https://github.com/sedam-or/Natero-Agents/releases/latest) | Fast startup installer (per-user, no admin rights required) |
| 💼 **Windows Portable (x64)** | [`Natero.exe`](https://github.com/sedam-or/Natero-Agents/releases/latest) | Self-extracting portable build (slower cold start on first run) |

### 🔐 Verify Checksums

```bash
# Linux
sha256sum -c SHA256SUMS --ignore-missing
```

```powershell
# Windows PowerShell
Get-FileHash .\Natero.Setup.*.exe -Algorithm SHA256
```

---

## ✨ Why Natero?

- 🤖 **Real Interactive Terminals, Multi-Agent Native:** Run 26+ local AI coding CLIs (`agy`, `claude`, `codex`, `opencode`, `kilo`, `freebuff`, `gemini`, `kiro-cli`, `aider`, `copilot`, `goose`, `qwen`) or native shells side by side with **AI Setup Architect** (Proposal-First Approval Gate + Architecture Diagram).
- 🧭 **Command Center (Macro → Micro) & Embedded 3D Virtual Office:** Track high-level **Milestones & Sprints**, decompose them into atomic **Backlog** tickets (`TRL-S1-01..N`) with isolated 24h TTL Git worktrees, resolve escalations in the **Central Decision Input Queue**, and watch live crew activity in the **embedded 2-floor 3D Virtual Office**.
- 🔄 **True Session Auto-Resume & Custom Workspace Logos:** Reopen any project and every agent restores its exact previous session ID automatically; personalize each workspace with a sanitized custom PNG/JPG/WebP logo.
- 🧠 **Zero-Friction Scoped MCP & `.natero/agents.json`:** Single-source role manifest synced 1:1 to `.agents/agents/` and `.agents/skills/` with strict per-agent `NATERO_ALLOWED_TOOLS` allowlists (`agents_*`, `tasks_handoff`, `worktree_status`, `milestone_decompose`, `report_publish`, `qa_run`, `ci_status`, `ci_logs`, `security_scan`, `integration_status`, `blueprint_propose`).
- 📬 **Unified Inbox, Major-Only CEO Reports & Anti-Yes-Man Ledger:** Wake CEO Lead with automatic read-triage, Accept/Reject incoming agent mail with auto-revision replies, read concise Executive Reports mirrored to `.natero/reports/`, and seal verdicts in a SHA-256 hash-chained Decision Ledger.
- 🏢 **Enterprise Integrations Hub & QA/CI Provisioner:** Explicit 6-state health monitoring (`unconfigured` → `connected` → `degraded` / `rate_limited` / `auth_expired`) for Jira, Argo CD/K3s, GitHub Actions, Linear/GitLab, Figma/Penpot, Grafana/SigNoz, and ChatOps using Zero-Read Secret Brokers and human approval gates.
- 🔒 **Local-First Privacy & Hardened Security:** Zero mandatory cloud account, zero telemetry, atomic `state.json` writes with `.bak` recovery, `sandbox: true`, `shell: false`, SSRF/quarantine guards, and global WCAG 1.4.13 500 ms tooltips.

---

## 🖥️ Platform Adaptation (Linux vs Windows)

| Capability | 🐧 Linux (`.AppImage`) | 🪟 Windows (`.exe`) |
| --- | --- | --- |
| **PTY Backend** | POSIX `forkpty` (`pty-host.py`) | Native **ConPTY** (`node-pty`) / piped PowerShell fallback |
| **Default Shell** | `$SHELL` (`bash` / `zsh` / `fish`) | `pwsh.exe` → `powershell.exe` → `wsl.exe` → `cmd.exe` |
| **Control IPC** | Unix Domain Socket (`0600` in `0700` dir) | Named Pipe (`\\.\pipe\natero-*`) |
| **CLI Orchestrator** | `natero-ctl` | `natero-ctl.cmd` (zero-Python Node client) |
| **External Pop-Out** | **Alacritty** with live theme sync | **Windows Terminal** (`wt.exe`) → `pwsh.exe` |
| **Window Chrome** | Clean desktop frame | Hidden titlebar + **Mica** + synced `titleBarOverlay` |
| **Fonts** | `Inter` / system sans + `JetBrains Mono` | `Segoe UI Variable Text` + `Cascadia Mono` |

---

## 🛠️ Build from Source

```bash
git clone https://github.com/sedam-or/Natero-Agents.git
cd Natero-Agents/desktop
npm ci
npm run build:renderer
npm start
```

Package installers locally:

```bash
cd desktop
npm run build:appimage   # Linux .AppImage
npm run build:win        # Windows NSIS & Portable .exe
```

---

## ❓ Frequently Asked Questions (FAQ)

**Is Natero free and open source?**  
Yes. Natero Desktop is free forever under Apache-2.0 with unlimited local projects, wings, and agents — no account or cloud subscription required.

**Which AI CLIs work inside Natero?**  
Antigravity CLI (`agy`), Claude Code, OpenAI Codex CLI, OpenCode, Gemini CLI, GitHub Copilot CLI, Cursor, and 20+ terminal-based AI agents with native MCP tools.

**How is Natero different from natera.com or the legacy Zendesk Natero?**  
Natero ([natero.web.id](https://natero.web.id/) · `sedam-or/Natero-Agents`) is an Apache-2.0 multi-agent AI CLI desktop studio, unrelated to medical diagnostics or customer-success SaaS.

---

## 📚 Documentation

- 🌐 [Official Website (natero.web.id)](https://natero.web.id/) · [Web Docs](https://natero.web.id/docs) · [Trust Center](https://natero.web.id/security) · [llms.txt](https://natero.web.id/llms.txt)
- 🏠 [Documentation Home](docs/index.md)
- ⚡ [Getting Started (Linux & Windows)](docs/getting-started.md)
- 🎓 [Your First Multi-Agent Project](docs/tutorials/01-first-multi-agent-project.md)
- 🧩 [Multi-Agent Workflows](docs/guides/multi-agent-workflows.md)
- 🖥️ [Linux & Windows Platform Guide](docs/guides/platform-linux-windows.md)
- 📖 [CLI, Env & MCP Reference](docs/reference/env-and-mcp.md)
- 🛠️ [Troubleshooting](docs/troubleshooting.md)
- ❓ [FAQ](docs/faq.md)

## 🤝 Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- To report a security vulnerability privately, see [SECURITY.md](SECURITY.md).
- Licensed under [Apache-2.0](LICENSE) · Daily changes land in `dev` and `staging`; `main` is reserved strictly for major releases.
