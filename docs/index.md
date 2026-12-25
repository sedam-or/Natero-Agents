# Natero Documentation (`v2.2.0`)

Welcome to the exhaustive **Natero `v2.2.0`** documentation — built for **One-Person Company (OPC) founders** and **autonomous AI agents** researching, configuring, operating, or self-healing Natero from zero context.

> **14-Chapter Documentation Book:** [https://natero.web.id/docs/](https://natero.web.id/docs/) (and [https://docs.natero.web.id/](https://docs.natero.web.id/))
> **Official Website:** [https://natero.web.id/](https://natero.web.id/)
> **License:** 100% Free & Open-Source (`Apache-2.0`) — Zero cloud subscriptions, zero forced accounts, zero telemetry.

## End-to-End OPC Command Center Architecture

```mermaid
flowchart LR
  Setup["1. Adaptive One-Time Setup\n& Honest Risk Matrix"] --> Bulkhead["2. Division Bulkhead\n(Business Cockpit vs Engineering SDLC)"]
  Bulkhead --> Failover["3. Zero-Downtime Failover\n(CommandCode + OpenCode + OmniRoute 5-State)"]
  Failover --> Knowledge["4. Knowledge Vault\n(Karpathy 20k RAM + Obsidian + QMD)"]
  Knowledge --> Gate["5. Preview Studio & Human Gate\n(HMAC Propose -> Confirm & Ship)"]
```

## Documentation Map (Diátaxis)

### Tutorials (Learn by Doing)

- [3-Minute Quickstart](./getting-started.md) — Install Linux `.AppImage` or Windows `.exe`, verify SHA-256, and launch without an account.
- [Your First Multi-Agent Project](./tutorials/01-first-multi-agent-project.md) — Run your first adaptive setup, review honest risks, and delegate across Business & Engineering divisions.

### How-To Guides (Accomplish Specific Tasks)

- [CommandCode CLI & OmniRoute 5-State Failover](./guides/commandcode-and-failover.md) — `cmd` setup, Node `>= 22.22.2` resolver, circuit breaker, Nygard jitter, Data-Tier Firewall, and `natero.handoff/v2`.
- [OPC Business Cockpit, Tufte SVG Charts & Ads/Revenue MCP](./guides/ads-and-business-mcp.md) — Meta Ads, Google Ads, GA4, PostHog, Stripe MCP, Blended MER, Creative Fatigue Index, Funnel Leaks, and HMAC `Propose → Confirm` gates.
- [Knowledge Vault, Karpathy RAM Budget & Obsidian/QMD Sync](./guides/obsidian-and-qmd.md) — 3-tier 20k token budget, `.obsidian/` & symlink confinement, JSON Canvas 1.0, and hybrid BM25/QMD search.
- [Tools & Ecosystem Hub](./guides/tools-hub.md) — Friendly 3-step setup for Figma, Penpot, Jira, Linear, GitHub, Argo CD/K3s, Grafana, ChatOps, and Custom MCP.
- [Preview Studio (Photo, Video & Live Web)](./guides/preview-studio.md) — Inspect deliverables across roles, split-compare Before/After, step video frames, and send revisions to Agent Mail.
- [Multi-Agent Workflows & True 3D Office](./guides/multi-agent-workflows.md) — Unified Milestones ↔ Kanban, Division Bulkhead, Boundary Firewall, Step-Budget Breaker, and upgraded 3D Office.
- [Shared Context and Persistence](./guides/shared-context.md) — How agents and divisions share memory, tickets and milestones, and what survives a crash.
- [Linux & Windows Platform Guide](./guides/platform-linux-windows.md) — Persistent AppImage runtime staging, Windows 11 ConPTY, and Named Pipes.

### Technical Reference

- [State Machines & Architectural Invariants](./guides/state-machines.md) — Complete formal transitions for Setup, Failover (5-state), Tool Hub (7-state), Obsidian Sync (8-state), Milestones ↔ Kanban, Division Bulkhead, and 3D Office AABB geometry.
- [CLI (`natero-ctl`), MCP Tools & Environment Reference](./reference/env-and-mcp.md) — Exact subcommands, MCP schemas, PTY env vars, and `NATERO_ALLOWED_TOOLS` scoping.
- [Privacy & Zero-Telemetry Guarantee](./privacy.md) — 100% local-first, Apache-2.0, zero cloud lock-in, zero forced accounts.

### Troubleshooting & FAQ

- [Troubleshooting & Self-Healing Doctor Runbook](./troubleshooting.md) — `natero_doctor`, `natero_setup_guide`, and dry-run `REM-*` fixes.
- [Frequently Asked Questions](./faq.md) — Licensing, supported CLIs, privacy, and architecture.
