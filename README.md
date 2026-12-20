# Natero

**Less Building, More Shipping.**

Natero is a local-first, Apache-2.0 multi-agent desktop studio that runs real
interactive coding CLIs side by side—**Claude Code, Codex, Gemini, OpenCode,
Antigravity (`agy`), Kiro, Aider, Copilot, Goose, Qwen, and shell**—inside one
calm workspace with native MCP delegation, automatic session resume, pre-task
git rollback checkpoints, and external Alacritty pop-out.

- **Website:** <https://natero.web.id>
- **Repository:** <https://github.com/sedam-or/Natero-Agents>
- **License:** [Apache-2.0](LICENSE) (brand marks reserved under [TRADEMARK.md](TRADEMARK.md))

---

## Why Natero

- **Bring your own CLIs & subscriptions:** No proxy, no prompt markup, no lock-in.
  Natero spawns the real interactive binaries installed on your machine inside
  genuine PTYs.
- **Native multi-agent orchestration (MCP + CLI):** Agents collaborate through
  Natero's built-in loopback MCP server (`natero-mcp.cjs`) and shell helper
  (`natero-ctl`) for `agents_list`, `agents_delegate`, `agents_send`,
  `agents_output`, `memory_*`, `tasks_*`, and `mail_*`.
- **Automatic session resume & per-agent isolation:** Each agent keeps its own
  persona, prompt file, memory notes, ephemeral control token, and persisted
  CLI session ID—with safe fallback if a saved session expires.
- **Alacritty pop-out:** Detach any agent into a native transparent Alacritty
  window while keeping session continuity and MCP context; Natero tracks the
  external PID to prevent dual-process session lock conflicts.
- **Calm Light Glassmorphism & dark parity:** High-contrast WCAG 2.1 AA tokens,
  light-adapted ANSI terminal colors, and an optional **Quiet Focus Mode** that
  hides the mascot when you want zero distraction.

---

## Turbo Mode & Containment

By default, Natero launches supported CLIs in **Turbo Mode** (skipping repetitive
interactive approval prompts such as `--dangerously-skip-permissions` /
`--yes-always`) so multi-agent workflows stay fast.

Speed is paired with layered compensating guardrails:

1. **Pre-task git checkpointing** before task dispatch (with a warning for large
   non-git folders so rollback remains clear).
2. **Workspace-scoped execution** — missing `workspace_path` fails closed instead
   of silently falling back to `$HOME`.
3. **Strict child-env denylist** blocking `LD_*`, `DYLD_*`, `NODE_OPTIONS`,
   `PYTHON*`, `ELECTRON_*`, `NATERO_*`, `PATH`, and `HOME` hijacks from agent
   `env_vars`.
4. **Ephemeral per-agent loopback tokens** verified with constant-time comparison,
   strict `Host` allowlisting, `1 MiB` request limits, and zero plaintext tokens
   written into `<workspace>/.agents/mcp_config.json`.
5. **Daily delegation cap** (default `500`/day, warning at 80%) to stop runaway
   agent loops.
6. **Hardened Electron renderer** (`sandbox: true`, `contextIsolation: true`,
   `nodeIntegration: false`, strict CSP, and blocked arbitrary navigation).

> Always run untrusted repositories in an isolated VM/container or review diffs
> from your git checkpoint before pushing.

---

## Self-Hosted VPS + Tailscale (24/7)

Natero includes an optional self-hosting blueprint in [`infra/`](infra/) for
running 24/7 on your own Linux VPS behind a private **Tailscale** tailnet:

- Rootless Docker Compose stack (`infra/docker-compose.prod.yml`) with **zero
  publicly exposed ports**
- `tailscale serve` HTTPS routing (`infra/serve.json`) strictly inside your
  tailnet (`100.64.0.0/10`)
- Hardened seccomp profile (`infra/seccomp-sandbox.json`) and idempotent VPS
  hardening script (`infra/harden-vps.sh`)

See [`infra/README.md`](infra/README.md) and
[`docs/how-to/vps-tailscale-self-host.md`](docs/how-to/vps-tailscale-self-host.md)
for setup steps.

---

## Quickstart (Local Development)

### Prerequisites

- **Node.js 20+** and `npm`
- **Python 3** (used by `desktop/electron/pty-host.py` and `natero-ctl` on POSIX)
- At least one supported CLI installed on `PATH` (e.g. `claude`, `codex`, `agy`,
  `opencode`, `gemini`, `aider`, or `bash`)
- *(Optional)* **Alacritty** for native external terminal pop-out

### Run from Source

```bash
git clone https://github.com/sedam-or/Natero-Agents.git
cd Natero-Agents/desktop
npm ci
npm run build:renderer
npm start
```

### Build Package (Linux AppImage)

```bash
cd desktop
npm run build:appimage
```

Cross-platform Windows (`.exe`) and macOS (`.dmg`) release builds are produced
via CI workflows in [`.github/workflows/`](.github/workflows/).

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────────────┐
│ Electron Main Process (desktop/electron/main.cjs)               │
│  ├─ Atomic state.json store (fsync + rolling .bak backups)      │
│  ├─ Hardened IPC handlers + BrowserWindow (sandboxed renderer)  │
│  ├─ Scoped loopback HTTP orchestration server (127.0.0.1:0)     │
│  ├─ Native MCP injection + per-agent ephemeral session tokens   │
│  └─ PTY Supervisor (pty-host.py) + Alacritty PID tracker        │
├──────────────────────────────┬──────────────────────────────────┤
│ Preload (preload.cjs)        │ Renderer (desktop/src/)          │
│  └─ window.nateroAPI         │  ├─ React 19 + Vite + TypeScript │
│                              │  ├─ xterm.js + light ANSI remap  │
│                              │  ├─ Studio / Backlog / Mail      │
│                              │  └─ Memory Vault / Natero Mascot │
└──────────────────────────────┴──────────────────────────────────┘
```

### Repository Layout

| Path | Purpose |
| --- | --- |
| `desktop/` | Electron desktop studio, React renderer, PTY host, MCP bridge & CLI helper |
| `brand/` | Single-source WCAG 2.1 AA design tokens (`brand/design-tokens.json`) |
| `docs/` | Diátaxis documentation (tutorials, how-to, reference, explanation, ADRs, security) |
| `infra/` | Sanitized rootless Docker + Tailscale self-hosting configs and VPS hardening runbook |
| `scripts/` | CI audit and supply-chain verification scripts |
| `.github/` | GitHub workflows, ruleset, issue/PR templates, and `CODEOWNERS` |

> Website source (`natero.web.id`) and brand/strategy masters live in private repositories (`sedam-or/natero-web`, `sedam-or/natero-internal`) outside this Apache-2.0 core.

---

## Documentation & Governance

- [CHANGELOG.md](CHANGELOG.md) — release history (Keep a Changelog)
- [CONTRIBUTING.md](CONTRIBUTING.md) — development workflow & PR standards
- [SECURITY.md](SECURITY.md) — vulnerability disclosure policy & SLAs
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — community expectations (Contributor Covenant v2.1)
- [TRADEMARK.md](TRADEMARK.md) — brand asset usage rules
- [NOTICE](NOTICE) & [LICENSE](LICENSE) — Apache License 2.0 terms and attribution
