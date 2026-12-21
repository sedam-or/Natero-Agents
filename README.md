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
[![Release v1.0.0](https://img.shields.io/badge/release-v1.0.0-ff4d2a.svg)](https://github.com/sedam-or/Natero-Agents/releases/tag/v1.0.0)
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

- 🤖 **Real Interactive Terminals, Multi-Agent Native:** Run 26+ local AI coding CLIs (`agy`, `claude`, `codex`, `opencode`, `gemini`, `kiro-cli`, `aider`, `copilot`, `goose`, `qwen`) or native shells side by side.
- 🔄 **True Session Auto-Resume:** Reopen any project and every agent restores its exact previous session ID automatically — zero repeated context setup.
- 🧠 **Zero-Friction MCP & `natero-ctl`:** Every spawned terminal receives native `natero` MCP tools (`agents_list`, `agents_delegate`, `agents_send`, `agents_output`, `memory_*`, `tasks_*`, `mail_*`) plus `natero-ctl` in `PATH`.
- ⚖️ **Anti-Yes-Man Reviews & Decision Ledger:** Pair independent models (`author !== reviewer`) and record verdicts inside a tamper-evident SHA-256 hash-chained ledger.
- 🏢 **Virtual Office & QA Runners:** Switchable office themes with automatic 2D Isometric SVG fallback, plus unified Playwright, opt-in Chrome CDP, Mobile, Desktop E2E, and preview-before-publish gates.
- ☀️ **Light & Dark Glass Themes:** Crisp WCAG-minded themes with automatic Light-adapted ANSI terminal contrast so output stays sharp and readable.
- 🔒 **Local-First Privacy:** Zero mandatory cloud account, zero telemetry, atomic `state.json` writes with `.bak` recovery, `sandbox: true`, and `shell: false`.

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
