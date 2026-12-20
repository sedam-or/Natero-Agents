<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-natero-dark.svg">
  <img src="docs/assets/banner-natero-light.svg" alt="Natero — Local-First Multi-Agent Desktop Studio for Linux and Windows" width="100%">
</picture>

[![CI](https://github.com/sedam-or/Natero-Agents/actions/workflows/pr-gate.yml/badge.svg)](https://github.com/sedam-or/Natero-Agents/actions/workflows/pr-gate.yml)
[![Security Gate](https://github.com/sedam-or/Natero-Agents/actions/workflows/security-gate.yml/badge.svg)](https://github.com/sedam-or/Natero-Agents/actions/workflows/security-gate.yml)
[![Latest Release](https://img.shields.io/github/v/release/sedam-or/Natero-Agents?color=1d4ed8&label=release)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-1d4ed8.svg)](LICENSE)
[![Linux AppImage](https://img.shields.io/badge/Linux-.AppImage-0369a1.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Windows exe](https://img.shields.io/badge/Windows-.exe-2563eb.svg)](https://github.com/sedam-or/Natero-Agents/releases/latest)
[![Electron](https://img.shields.io/badge/Electron-42-ff4d2a.svg)](https://www.electronjs.org/)

**A local-first multi-agent desktop studio you actually own.**
Run Claude Code, Codex, Gemini, OpenCode, Antigravity (`agy`), Kiro, Aider, Copilot, Goose, Qwen, and 16+ real interactive CLIs side by side inside one workspace — with native MCP delegation, automatic session resume, isolated multi-workspace teams, cross-provider review, and zero vendor lock-in.

`PROJECT → WORKSPACES → CLI TEAM → MCP HANDOFF → ANTI-BIAS REVIEW → VERIFY → SHIP`

</div>

---

## Download & Install

Natero focuses on two native desktop formats, tuned for each operating system: **Linux (`.AppImage`)** and **Windows (`.exe`)**.

| Platform | Package | Install Command / Usage |
| --- | --- | --- |
| **Linux (x64)** | [`Natero-x86_64.AppImage`](https://github.com/sedam-or/Natero-Agents/releases/latest) | `chmod +x Natero-*-x86_64.AppImage && ./Natero-*-x86_64.AppImage` |
| **Windows 11 / 10 (x64, Recommended)** | [`Natero.Setup.exe`](https://github.com/sedam-or/Natero-Agents/releases/latest) | Fast startup installer (per-user, no admin rights required) |
| **Windows Portable (x64)** | [`Natero.exe`](https://github.com/sedam-or/Natero-Agents/releases/latest) | Self-extracting portable build (slower cold start on first run) |

### Verify Download Integrity

Every release publishes `SHA256SUMS`, a keyless **Sigstore Cosign** bundle (`SHA256SUMS.sigstore.json`), SPDX & CycloneDX SBOMs, and **SLSA v1** build provenance:

```bash
sha256sum -c SHA256SUMS --ignore-missing
gh attestation verify SHA256SUMS --repo sedam-or/Natero-Agents
```

On Windows PowerShell:

```powershell
Get-FileHash .\Natero.Setup.*.exe -Algorithm SHA256
```

---

## Why Natero

Most AI coding tools trap your prompts, tokens, and session history inside a single proprietary wrapper. Natero runs the **real CLI binaries already installed on your machine**, keeping every workspace, conversation session, and secret under your control.

- **Bring your own CLIs & subscriptions** — No proxy markup and no lock-in. Connect Claude Code, Codex, Gemini, OpenCode, Antigravity (`agy`), Kiro, Aider, GitHub Copilot CLI, Goose, Qwen, or plain shell inside genuine interactive PTYs.
- **Multi-workspace orchestration under one coordinator** — Separate Engineering, QA, Design, Growth, Operations, Finance, and Legal into isolated workspaces under a single CEO/Lead Copilot with explicit capability ACLs and approved handoff envelopes.
- **Automatic session resume** — Reopen any project and every agent restores its own persisted CLI session, persona, prompt file, and memory notes without context restarts.
- **Cross-provider anti-bias review** — Enforce `authorProvider !== reviewerProvider` reviews, fresh-context reviewer spawning, Devil's Advocate dissent scoring, and a tamper-evident SHA-256 Decision Ledger.
- **Native MCP & safe integrations** — Connect built-in loopback MCP tools (`agents_list`, `agents_delegate`, `agents_send`, `agents_output`, `memory_*`, `tasks_*`, `mail_*`) plus opt-in read-only-default connectors for Jira, Linear, GitHub, Playwright, Sentry, Figma MCP, Penpot, Notion, Obsidian, Slack, and Discord.
- **Zero-read secrets & prompt-injection defense** — Pull credentials at launch via Infisical, Doppler, 1Password, AWS Secrets Manager, HashiCorp Vault, Bitwarden, OpenBao, or Akeyless, and wrap untrusted external payloads in quarantine envelopes.
- **3-step guided setup** — Every workflow and connector follows a three-step flow with preflight checks, clear CTAs, and one-click recovery cards.

---

## What you get

| Area | Highlights |
| --- | --- |
| **Multi-Agent Orchestration** | 26+ CLI catalog, isolated `0700` multi-account profiles, quota failover, Agent Teams, Morphing, Forking, and safe git worktrees |
| **Multi-Workspace Governance** | Project → isolated Workspace hierarchy, Board of Directors & General-Purpose templates, capability ACLs, and Executive Digest |
| **Anti-Yes-Man & Anti-Rot** | Cross-provider review gates, token-budget warnings (`75%`/`90%`), compaction-rot detection, and SHA-256 chained Decision Ledger |
| **Review & Observability** | Session-linked git commit trailers, turn undo checkpoints, strict Mermaid preview, token/cost burn tracking, and evidence-gap checks |
| **Security & Containment** | Hardened sandboxed Electron renderer, loopback-only ephemeral tokens, protected env denylist, and selective Turbo Mode guardrails |
| **Platform Experience** | Light Ceramic Glass & Carbon Obsidian themes (WCAG 2.1 AA), adapted ANSI terminal contrast, Quiet Focus Mode, and OS-native adaptation |

---

## Platform Adaptation (Linux vs Windows)

Natero detects the host operating system at startup and adapts its shell integration, typography, shortcuts, and packaging behavior automatically.

| Capability | Linux (`.AppImage`) | Windows (`.exe`) |
| --- | --- | --- |
| **Package Formats** | Portable single-file `.AppImage` | Per-user NSIS Installer & Portable `.exe` |
| **PTY Engine** | POSIX `forkpty` (`pty-host.py`) | ConPTY & WSL2 bridge |
| **Default Shell** | Auto-detected (`bash` / `zsh` / `fish`) | Auto-detected (`pwsh` / `powershell`) |
| **External Pop-Out** | Native **Alacritty** with live theme sync | **Windows Terminal** / ConPTY |
| **UI Typography** | System Sans + JetBrains/Fira Mono | Segoe UI Variable + Cascadia Mono |
| **Local Data Path** | `~/.local/share/natero` | `%APPDATA%\natero` |
| **Uninstall** | Delete `.AppImage` & `.desktop` entry | Settings → Apps → Natero → Uninstall |

---

## Security & Containment

Natero supports **Turbo Mode** (skipping repetitive interactive prompts inside supported CLIs) paired with defense-in-depth guardrails:

1. **Pre-task git checkpointing** before task dispatch so changes stay reviewable and reversible.
2. **Fail-closed workspace scoping** — missing `workspace_path` is rejected instead of falling back to your home directory.
3. **Protected environment denylist** blocking `LD_*`, `DYLD_*`, `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`, `NATERO_*`, `PATH`, and `HOME` overrides.
4. **Ephemeral per-agent loopback tokens** verified with constant-time comparison, strict `Host` validation, and zero plaintext tokens written into `<workspace>/.agents/mcp_config.json`.
5. **Hardened Electron window** (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, strict CSP, and blocked navigation).
6. **Daily delegation cap** and selective confirmation rules for destructive commands.

---

## Optional Self-Hosted Remote Access

Need to keep your team organized across projects? See [Multi-Agent Workflows](docs/guides/multi-agent-workflows.md) for wings, handoffs, cross-model reviews, Virtual Office, and QA Runners.

---

## How it fits together

```text
Desktop App (Linux .AppImage · Windows .exe)
  ├── Renderer (React 19 + TypeScript + Vite + xterm.js)
  │     ├── Multi-Workspace Rail · Handoff Approval Drawer
  │     ├── Disagreement Diff · SHA-256 Decision Ledger
  │     ├── 3-Step Setup Wizards · Inline Browser · Memory Vault
  │     └── OS-Adaptive Theme (Light Ceramic Glass / Carbon Obsidian)
  ▼
Preload Bridge (window.nateroAPI — contextIsolated & sandboxed)
  ▼
Electron Main Process (desktop/electron/main.cjs)
  ├── Atomic state.json store (fsync + rolling .bak backups)
  ├── Loopback HTTP orchestration + built-in MCP server (natero-mcp.cjs)
  ├── Zero-read Secret Broker · Prompt-Injection Quarantine · ACL Engine
  ├── Anti-Bias Review Policy · Token Budget · Decision Ledger
  └── OS-Adaptive PTY Supervisor (POSIX forkpty / Windows ConPTY)
```

---

## Run from Source

```bash
git clone https://github.com/sedam-or/Natero-Agents.git
cd Natero-Agents/desktop
npm ci
npm run build:renderer
npm start
```

Build desktop installers locally:

```bash
cd desktop
npm run build:appimage   # Linux .AppImage
npm run build:win        # Windows NSIS & Portable .exe
```

---

## Frequently Asked Questions (FAQ)

### What is Natero?

Natero is an open-source, local-first multi-agent desktop studio licensed under Apache-2.0. It lets developers and teams run real interactive AI coding CLIs side by side inside genuine terminals with automatic session resume, native MCP delegation, and cross-provider code review.

### Which operating systems does Natero support?

Natero ships native, verified installers for **Linux x64 (`.AppImage`)** and **Windows 11/10 x64 (`.exe` NSIS installer and portable executable)**.

### Which AI agent CLIs work with Natero?

Natero supports 26+ agent CLIs including Claude Code, OpenAI Codex, Gemini CLI, OpenCode, Antigravity (`agy`), Kiro, Aider, GitHub Copilot CLI, Goose, Qwen, Cursor CLI, and standard shells (`bash`, `zsh`, `fish`, `powershell`, `pwsh`).

### Does Natero require a Natero cloud account or subscription?

No. Natero runs locally on your machine using your own installed CLIs and API subscriptions. Project state stays on your disk with zero mandatory telemetry.

### How does Natero reduce AI bias and context rot?

Natero enforces `authorProvider !== reviewerProvider` reviews with fresh-context reviewers, tracks per-role token budgets (`75%` warning, `90%` handoff), flags circular delegation and sycophancy patterns, and records decisions in a SHA-256 hash-chained Decision Ledger.

### How does Natero handle secrets and untrusted input?

Credentials are injected at launch through zero-read secret broker adapters (Infisical, Doppler, 1Password, AWS Secrets Manager, HashiCorp Vault, Bitwarden, OpenBao, or Akeyless) rather than plaintext config files. External tickets and comments are wrapped in untrusted-data envelopes and quarantined on high injection risk.

### How are releases managed?

Daily fixes, docs improvements, and incremental changelog notes stay strictly on **`dev`** and **`staging`**. The **`main`** branch is reserved exclusively for **major, meaningful releases** with curated human-readable changelogs.

---

## Documentation

- [Documentation Home](docs/index.md)
- [Getting Started (Linux & Windows)](docs/getting-started.md)
- [Your First Multi-Agent Project](docs/tutorials/01-first-multi-agent-project.md)
- [Multi-Agent Workflows](docs/guides/multi-agent-workflows.md)
- [Linux & Windows Platform Guide](docs/guides/platform-linux-windows.md)
- [CLI, Env & MCP Reference](docs/reference/env-and-mcp.md)
- [Troubleshooting](docs/troubleshooting.md)
- [FAQ](docs/faq.md)

## Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- To report a security vulnerability privately, see [SECURITY.md](SECURITY.md).

## License

Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attribution and [TRADEMARK.md](TRADEMARK.md) for brand usage terms.
