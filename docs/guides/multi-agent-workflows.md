# 🧩 Guide: Multi-Agent Workflows

Use Natero's built-in orchestration views to coordinate larger teams, prevent single-model bias, visualize live activity, and gate risky actions behind human approval.

**Navigation:** [🏠 Docs Home](../index.md) · [← 🎓 First Multi-Agent Project](../tutorials/01-first-multi-agent-project.md) · **Next:** [🖥️ Linux & Windows Platform Guide →](./platform-linux-windows.md)

![Natero Virtual Office](../assets/natero-virtual-office.png)

## Multi-Workspace Wings

Separate engineering, growth/marketing, and QA inside a single project while keeping one **Coordinator (CEO Copilot)** view:

- Click the **Wings** icon in the workspace top bar to switch context or apply a starter pack (`Board of Directors` or `General-Purpose`).
- Use **Handoffs** to review, approve, reject, or narrow the scope of cross-wing handoff requests before execution.

## Anti-Yes-Man Cross-Model Reviews & Decision Ledger

Avoid blind agreement by pairing independent models and logging important verdicts:

- Open **Ledger** from the top bar to compare author vs reviewer critiques side by side.
- Trigger a fresh cross-model re-review whenever conclusions look weak or unsupported.
- Record final verdicts (`approved`, `revised`, `blocked`) into the tamper-evident hash-chained Decision Ledger.

## Virtual Office

Visualize every agent's real-time state across architectural wings (**CEO**, **Dev**, **Ads/Marketing**, **QA/Audit**, **Meeting Hub**):

- Open **Office** from the workspace top bar.
- Switch between three themes: **Coastal Glass**, **Industrial Loft**, and **Midnight Studio**.
- Works reliably everywhere via the built-in **2D Isometric SVG Fallback**, with automatic LOD scaling for larger teams (`15`, `35`, `50+` agents).
- Validate custom local `.glb` (glTF 2.0) scene files through the sandboxed header & URI checker before importing.

## 🧪 QA Runners & Safety Gates

![Natero QA Runners & Safety Gates](../assets/natero-qa-runners.png)

Open **QA** from the workspace top bar to inspect available test runners and enforce safety invariants:

- **Playwright Browser** — Sandboxed headless browser automation.
- **Real Chrome (CDP)** — Strictly **opt-in**, isolated per account, requires acknowledging the active session banner.
- **Mobile Simulator** — Detects local Android (`adb`) or iOS (`xcrun`) simulators.
- **Desktop E2E / ADE Bridge** — Launches IDE bridges (`VS Code`, `Cursor`, `VSCodium`, `Windsurf`, `Zed`).
- **Live Site Editor** — Blocks publishing unless **both** staging preview and explicit human approval are verified.

## Memory, Backlog & Agent Mail

- **Memory** (`Ctrl+3`) — Shared project facts and per-agent notes synced cleanly to disk.
- **Backlog** (`Ctrl+4`) — Lightweight Kanban task board agents can read and update via MCP or `natero-ctl`.
- **Mail** (`Ctrl+5`) — Asynchronous structured handoffs and messages between sibling agents.
- **Browser** (`Ctrl+6`) — Built-in sandboxed inline preview browser for checking local dev servers and docs.

---

**Navigation:** [Docs Home](../index.md) · [← First Multi-Agent Project](../tutorials/01-first-multi-agent-project.md) · **Next:** [Linux & Windows Platform Guide →](./platform-linux-windows.md)
