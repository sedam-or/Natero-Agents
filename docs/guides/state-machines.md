# States and rules

This specification documents every deterministic state machine, transition guard, and failure mode in Natero. AI agents and auditors should treat this file as the canonical contract for Natero behavior.

## 1. Setup Architect State Machine (One-Time Onboarding)

| State | Meaning | Allowed Transitions |
| --- | --- | --- |
| `uninitialized` | Brand-new workspace with no approved blueprint | `drafting` (user enters goal or runs Architect CLI) |
| `drafting` | Architect CLI is generating a `natero-blueprint` JSON + Mermaid diagram | `review_pending` (blueprint extracted & validated) |
| `review_pending` | Executive summary, Mermaid diagram, and Honest Risk Matrix displayed | `bootstrapped` (explicit human approval `approved: true`) or `drafting` (revise) |
| `bootstrapped` | Agents, scoped MCP, and memory materialized; Setup wizard locks away from main bar | `reconfiguring` (explicit **Re-run Setup** inside **Studio** only) |

**Invariant:** `applyBlueprintToRoom()` refuses execution unless `approved === true` and always preserves existing `last_session_id` values during reconfiguration.

## 2. Model & Provider Failover Circuit Breaker (5 States)

Implemented in `desktop/electron/cli/model-failover-router.cjs`.

- `CLOSED` — Healthy lane; full routing weight (`1.0`).
- `DEGRADED` — Single transient `RATE_LIMIT` or `OVERLOAD`; half weight (`0.5`). Returns to `CLOSED` after `3` consecutive successes.
- `OPEN_COOLDOWN` — Hard `QUOTA`, `AUTH`, or `>= 2` consecutive errors; zero traffic until `now >= nextLeaseAt` (fail-closed if `nextLeaseAt` is missing).
- `HALF_OPEN_PROBE` — Cooldown expired and single-flight canary mutex acquired (`15s` TTL); allows **1** probe only.
- `EXHAUSTED_ALL` — All Tier-compatible routes exhausted; fails closed (never downgrades `Tier-S`/`Tier-A` to `Tier-C`).

## 3. Tool & Ecosystem Hub State Machine (7 States)

Implemented in `desktop/electron/integrations/tool-hub.cjs`.

- `not_configured` — Default initial state.
- `configuring` — User saved partial endpoint/binding; awaiting live probe.
- `probing` — Live HTTP/stdio/CLI handshake in flight.
- `connected_healthy` — Verified HTTP `200`, valid MCP `tools/list`, or authenticated CLI exit `0`.
- `auth_required` — HTTP `401`/`403` or missing broker reference.
- `rate_limited` — HTTP `429` with parsed `retryAfterSec`.
- `error_unreachable` — DNS, timeout, SSRF block, or non-zero CLI failure.

**Invariant:** Every destructive tool action (`argocd:sync`, `github:merge_main`, `meta:update_budget`, `gads:mutate_budget`, `stripe:create_refund`, etc.) is denied by default unless `humanApproved: true` is supplied with a valid confirmation token.

## 4. Macro Milestone ↔ Micro Kanban Lineage Machine

Implemented in `desktop/electron/orchestration/milestone-engine.cjs` and unified in **Cockpit → Milestones & Kanban**.

- **Milestone States:** `draft → proposed → active → in_review → completed | archived`
- **Ticket States:** `todo → in-progress → review → done` (drag and drop, `tasks_move`, `tasks_handoff`). A ticket that is given to an agent moves to `in-progress`. Agents move it to `review`; the user approves it or sends it back.
- **Dependencies:** A ticket cannot start while a ticket in `depends_on` is open. When the last one is done, its files are merged into the waiting ticket's folder and its owner is told.
- **Folders:** Agents that write files work only in `.worktrees/<ticket>`. The user's branch changes only through **Merge**, which is undone completely on a conflict.
- **Roll-Up Invariant:** A Milestone's completion percentage is computed deterministically from its linked child tickets (`ticket.milestone_id === milestone.id`). Deleting a ticket never recycles its monotonic `PFX-S<N>-<seq>` ID.
- **Handoff Cycle Guard:** Each ticket tracks `cycle_count <= max_cycles` (default `3`) and blocks self-loops (`A → A`) and ping-pong loops (`A ↔ B`).

## 5. Division Bulkhead (`Engineering` vs `Business` vs `Executive`)

Implemented in `desktop/electron/engineering/sdlc-inspector.cjs`.

- **Engineering Division** owns the **Engineering** pillar: Live CLI PTY, Git branches, `.worktrees/<ticket-id>` leases, Conventional Commits, draft changelogs, and technical handoff mail.
- **Business Division** owns Growth/Ads/Analytics connectors (`meta_ads`, `google_ads`, `ga4`, `posthog`, `stripe`), creative fatigue monitoring, and funnel diagnostics inside **Cockpit**.
- **Executive Division** (`coordinator: true`) synthesizes milestone-only CEO digests and escalates human approval decisions without polluting technical threads.

`filterEngineeringItems()` strictly isolates Business/Ads mail and tasks from Engineering views to eliminate cross-division context rot.

## 6. Knowledge vault

The vault in `.natero/vault/` is written from the project data. An edit to a file in `memory/` becomes a proposal and applies after the user's approval. See [Knowledge vault](./knowledge-vault.md).

### Agent activity

`starting → working ↔ waiting`, with `needs-you` while a permission question is open and `quota` when the CLI reports that its limit is reached. Messages are held while an agent is in `needs-you`.

## 7. Action Confirmation UI State Machine

Every asynchronous button (`ActionButton.tsx`) implements `idle → loading → success | error → idle` with an in-flight double-click mutex and a live **Action Receipt** toast (`action-receipt-stack`) showing status, detail, and one-click retry on failure.

## 8. 3D Interactive Office Architectural Invariant

Implemented in `desktop/src/office/ThreeOfficeScene.ts` and verified by automated AABB geometry tests (`TC-V22-26`):

- Floor 2 main slab ends cleanly at `x = +6.6`, forming an open stairwell atrium (`x ∈ [+6.6, +11.6]`) joined to `upperLanding` (`z ∈ [-9.0, -6.4]`).
- All 16 oak+charcoal stair treads ascend monotonically from `y = 0.0` to `y = 3.8` inside the open cutout with **zero overlap** against the Floor 2 slab.
- Procedural sky/horizon gradient dome adapts live to Dark/Light theme alongside exterior skyline silhouettes, courtyard trees, 4 framed wall paintings, Floor-1 Kanban whiteboard, and Engineering/Business floor pods.
