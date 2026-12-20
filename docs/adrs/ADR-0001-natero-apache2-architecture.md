---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 180
id: ADR-0001
title: Natero Brand, Apache-2.0 Licensing & Core Local-First Architecture
status: Accepted
date: 2026-12-20
supersedes: null
superseded_by: null
---

## ADR-0001: Natero Brand, Apache-2.0 Licensing & Core Local-First Architecture

## Context

The prototype previously evolved under legacy names (`AgentsRoom` / `Melviro`) with an MIT license draft, a monolithic Electron main process, shared plaintext `CTL_TOKEN` injection inside project directories, and unverified UI contrast ratios on light themes. To ship rapidly without compromising security or long-term open-source sustainability, we need a locked baseline decision.

## Options Considered

1. **Retain `Melviro` + MIT License:** Lower short-term rename effort, but lacks explicit patent grant and clean trademark separation for official signed binaries.
2. **Switch to Copyleft (AGPL/GPL):** Stronger reciprocity, but adds friction for commercial builder teams adopting the desktop studio.
3. **Full Rebrand to `Natero` + Apache-2.0 + `TRADEMARK.md` (Chosen):** Clean identity on `natero.web.id`, permissive commercial adoption with explicit patent grant, and trademark protection preventing impersonation of signed releases.

## Decision

We will:

1. Standardize all code, UI, packages, runtime directories (`.natero/`), and env vars (`NATERO_*`) on **Natero** and domain **`natero.web.id`** (keeping one-time non-destructive migration reads from legacy state paths).
2. License source code under **Apache License 2.0** (`LICENSE` + `NOTICE`) while keeping brand marks under **`TRADEMARK.md`**.
3. Follow a **Less Building, More Shipping** MVP cut line: ship reliable multi-CLI desktop orchestration, auto-resume, Alacritty pop-out, daily delegation caps (`500/day`), default Turbo Mode with compensating containment, and WCAG 2.1 AA Light/Dark UI in `v0.1` before expanding to multi-workspace CEO Copilot, 2D/3D virtual office, and Jira QA.
4. Expose 24/7 self-hosted VPS access exclusively over private **Tailscale** (`*.ts.net`), never via public DNS/ports.

## Consequences

- **Positive:** Clear legal/patent posture, zero brand confusion, faster time-to-MVP, stronger security defaults out of the box, accessible daylight UI.
- **Negative / Debt:** One-time migration pass touching Electron, React, assets, and CI; `TRADEMARK.md` requires light maintenance when brand assets change.

## Verification Gate

- `scripts/rebrand-audit.mjs` blocks runtime leaks of legacy identifiers.
- License CI check enforces Apache-2.0 compatible dependencies (rejects GPL/AGPL/SSPL).
- `brand/design-tokens.json` documents WCAG 2.1 AA contrast ratios (`>= 4.5:1` body text).
