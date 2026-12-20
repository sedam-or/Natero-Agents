# Natero Wiki

**Less Building, More Shipping.**

Welcome to the official enterprise engineering & operations wiki for **Natero** (`sedam-or/Natero-Agents`, **Apache-2.0**, `natero.web.id`) — a local-first multi-agent desktop studio with native MCP orchestration, auto-resuming CLI sessions, sandboxed inline browser, and optional Tailscale self-hosted mobile/VPS companion.

## Quick Navigation

| Section | Description |
| --- | --- |
| [[Getting Started\|Getting-Started]] | Download signed binaries (Linux/Windows/macOS), verify SHA-256 + Cosign, launch first project |
| [[Architecture & Security\|Architecture-and-Security]] | Hexagonal DDD, UDS/Named Pipe IPC, Turbo containment, STRIDE, global compliance |
| [[Branching & Environments\|Branching-and-Environments]] | `dev` → `staging` → `main` (production), GitHub Environments, Rulesets, promotion flow |
| [[CI/CD & DevSecOps\|CI-CD-and-DevSecOps]] | PR Gate, Security Gate (9 jobs), Docs Gate, Release Pipeline, Dependabot, OpenSSF Scorecard |
| [[Android Companion & VPS\|Android-Companion-and-VPS]] | Optional Tailscale self-hosting, `S01`–`S14` screens, `UJ-01`–`UJ-10`, Play Store `.aab` checklist |
| [[Roadmap v1.0.0\|Roadmap-v1.0.0]] | Consolidated **143-feature** parity plan across Milestones `M0`–`M7` |
| [[Contributing & Governance\|Contributing-and-Governance]] | Apache-2.0, Conventional Commits, ADRs, CODEOWNERS, Coordinated Vulnerability Disclosure |

## System Overview

```mermaid
flowchart LR
    UI["React 19 Renderer (Strict CSP, window.nateroAPI)"] --> Main["Electron Main (Hexagonal DDD Composition Root)"]
    Main --> UDS["Unix Socket (0600) / Named Pipe + Idempotency-Key"]
    Main --> PTY["PTY Host (pty-host.py) / Auto-Resume CLIs"]
    Main --> Browser["Sandboxed WebContentsView (http/https only)"]
    UDS --> MCP["natero-mcp.cjs / natero-ctl (Per-Agent Ephemeral Token)"]
    Main -. "Optional Private Tailscale" .-> VPS["Self-Hosted VPS (Rootless Docker, Zero Public Ports)"]
    VPS -. "*.ts.net TLS" .-> Mobile["Android Companion (.apk / .aab, BiometricPrompt)"]
```

## Key Links

- **GitHub Repository:** [sedam-or/Natero-Agents](https://github.com/sedam-or/Natero-Agents)
- **Latest Signed Releases:** [Releases](https://github.com/sedam-or/Natero-Agents/releases)
- **Roadmap Board (Project v2):** [Natero Roadmap & Delivery](https://github.com/users/sedam-or/projects/1)
- **Security Policy:** [SECURITY.md](https://github.com/sedam-or/Natero-Agents/blob/main/SECURITY.md)
- **License:** Apache-2.0 ([LICENSE](https://github.com/sedam-or/Natero-Agents/blob/main/LICENSE))
