# Natero Documentation (`v2.0.0`)

Welcome to the official **Natero** documentation — a **100% free, Apache-2.0**, local-first multi-agent AI CLI desktop studio for **Linux (`.AppImage`)** and **Windows (`.exe`)**.

> **Live Documentation Portal:** [https://docs.natero.web.id/](https://docs.natero.web.id/)  
> **Official Website:** [https://natero.web.id/](https://natero.web.id/)

## End-to-End Product & Business Flow

```mermaid
flowchart LR
  Setup["1. One-Time Adaptive Setup\n& Honest Risk Matrix"] --> Tools["2. Connect Real Tools\n(Figma, Penpot, Jira, Argo CD, MCP)"]
  Tools --> Exec["3. Parallel Execution\n(Isolated Git Worktrees + Firewall)"]
  Exec --> Preview["4. Preview Studio\n(Photo · Video · Live Web)"]
  Preview --> Approve["5. Human Decision Gate\n& Ship"]
```

## Documentation Map (Diátaxis)

### Tutorials (Learn by Doing)

- [3-Minute Quickstart](./getting-started.md) — Install Linux `.AppImage` or Windows `.exe`, verify SHA-256, and launch without an account.
- [Your First Multi-Agent Project](./tutorials/01-first-multi-agent-project.md) — Run your first adaptive setup, review honest risks, and delegate tasks.

### How-To Guides (Accomplish Specific Tasks)

- [Tools & Ecosystem Hub](./guides/tools-hub.md) — Friendly 3-step setup for Figma, Penpot, Jira, Linear, GitHub, Argo CD/K3s, Grafana, ChatOps, and Custom MCP.
- [Preview Studio (Photo, Video & Live Web)](./guides/preview-studio.md) — Inspect deliverables across roles, split-compare Before/After, step video frames, and send revisions to Agent Mail.
- [Multi-Agent Workflows & True 3D Office](./guides/multi-agent-workflows.md) — Command Center, Macro-to-Micro Backlog, Boundary Firewall, Step-Budget Breaker, and 3D Telemetry.
- [Linux & Windows Platform Guide](./guides/platform-linux-windows.md) — Persistent AppImage runtime staging, Windows 11 ConPTY, and Named Pipes.

### Technical Reference

- [CLI (`natero-ctl`), Env & MCP Reference](./reference/env-and-mcp.md) — Complete subcommand list, MCP tool schemas, and environment variables.
- [Privacy & Zero-Telemetry Guarantee](./privacy.md) — 100% local-first, Apache-2.0, zero cloud lock-in, zero forced accounts.

### Troubleshooting & FAQ

- [Troubleshooting](./troubleshooting.md) — Recovering non-strict agents, MCP heartbeats, and tool auth states.
- [Frequently Asked Questions](./faq.md) — Licensing, supported CLIs, privacy, and architecture.
