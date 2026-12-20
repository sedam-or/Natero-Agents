---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# Explanation: Why Turbo Mode Ships with Containment

Natero adopts an opinionated ethos: **Less Building, More Shipping.** One of the biggest productivity killers in multi-agent CLI workflows is confirmation fatigue—babysitting dozens of repetitive permission prompts across parallel terminals.

At the same time, running autonomous CLIs with auto-approval flags (`--dangerously-skip-permissions`, `--yes-always`, or equivalent) without guardrails invites irreversible mistakes.

## The Trade-Off

Most tools force a false binary choice:

1. **Click-every-time safety:** Developers disable it manually after ten minutes because nothing ships.
2. **Unbounded YOLO mode:** Agents run with full host environment, leaked shared tokens, and no recovery snapshot.

Natero resolves this tension by **keeping Turbo Mode enabled by default while pairing it with strict compensating controls**.

## Layered Defense (Defense in Depth)

- **Reversibility before execution:** A lightweight git checkpoint reference captures workspace state before dispatched tasks so mistakes remain cheap to inspect and revert.
- **Least-privilege tokens:** Every agent receives its own ephemeral, timing-safe token in process memory/env instead of a shared static secret stored inside your repository's `.agents/` directory.
- **Process boundary integrity:** User `env_vars` cannot shadow `LD_*`, `NODE_OPTIONS`, `ELECTRON_*`, `PATH`, `HOME`, or `NATERO_*` keys. The Electron renderer runs sandboxed with a strict Content Security Policy.
- **Bounded blast radius:** Daily delegation caps prevent runaway loops from draining API credits or flooding the machine.
- **Durable local state:** Atomic `fsync` + rename writes with rolling backups guarantee that even a crash mid-dispatch cannot silently wipe your workspace configuration.
- **Network isolation on VPS:** Self-hosted 24/7 operation runs behind private Tailscale (`100.64.0.0/10`) with rootless containers—removing public attack surface altogether.

## When to Tighten Further

For untrusted external inputs (such as arbitrary web pages or issue-tracker comments in future integrations), containment must move beyond local checkpoints into read-only parser isolation and explicit human sign-off on destructive or outbound actions.
