# Knowledge Vault, Karpathy 3-Tier Context RAM & Obsidian Sync

Uncontrolled memory growth causes **context rot**: agents burn tokens re-reading stale notes and lose precision on active architecture contracts. Natero `v2.2.0` treats workspace memory like operating system RAM (`desktop/electron/knowledge/obsidian-sync.cjs`).

## 1. Karpathy 3-Tier Context-as-RAM Budget

`computeMemoryTokenBudget()` measures all active workspace notes against a strict **20,000-token ceiling** divided into three operational tiers:

| Tier | Token Cap | Purpose | Injection Rule |
| --- | --- | --- | --- |
| **Hot Tier** | `6,000 tok` | Active architecture contracts, current sprint milestone, hard security invariants | Injected at boot for agents with memory read access |
| **Warm Tier** | `8,000 tok` | Recent handoff summaries, unit-economics guardrails, division notes | Retrieved on-demand via `obsidian_search` or scoped topic lookup |
| **Cold Tier** | `6,000 tok` | Archived retrospectives, historical decisions, long-form research | Never auto-injected; queried explicitly with strict snippet caps |

When utilization exceeds `80%`, **Knowledge Vault** highlights a warning badge so founders or coordinators can archive stale entries before context quality degrades.

## 2. 8-State Obsidian Sync Lifecycle

Natero synchronizes workspace notes bidirectionally to a confined local directory (`<workspace>/.natero/vault/` by default) using an explicit 8-state machine:

```text
UNCONFIGURED → VALIDATING_PATH → CONNECTED_FS / CONNECTED_REST
  → SYNCING → SYNCED | CONFLICT_DETECTED | PATH_BLOCKED | ERROR
```

### Hard Path & Symlink Confinement

`resolveConfinedVaultPath()` enforces non-negotiable security boundaries:

- **Blocks `.obsidian/`:** Natero never reads, writes, or modifies `.obsidian/` plugin configs, workspace state, or community plugin scripts.
- **Blocks Path Traversal (`..`):** Any relative segment escaping the configured vault root fails closed with `PATH_ESCAPED`.
- **Blocks Symlink Escapes:** Resolves realpaths and rejects symlinks pointing outside the confined vault root (`SYMLINK_ESCAPE`).
- **Loopback-Only REST Probe:** `probeObsidianRestApi()` only permits `127.0.0.1`, `localhost`, or `[::1]` (default Obsidian Local REST API port `27124`), preventing SSRF.

### Conflict-Safe Markdown Frontmatter & `[[Wikilinks]]`

Every synced note is written atomically with YAML frontmatter (`id`, `title`, `tier`, `division`, `tags`, `updated_at`, `sha256`) and canonical `[[Wikilinks]]` referencing linked milestones, agents, and tickets. If a file was edited externally in Obsidian since the last hash, Natero preserves both versions as a `.conflict.md` copy rather than overwriting human edits.

## 3. JSON Canvas 1.0 Exporter (`.canvas`)

Clicking **Export JSON Canvas** (or calling `knowledge:exportCanvas`) generates a spec-compliant **JSON Canvas 1.0** file (`Natero-Fleet.canvas`) mapping:

- **Division Groups:** Executive, Engineering, and Business swimlanes
- **Agent Nodes:** Provider, model, data tier, and live role scope
- **Milestone & Ticket Nodes:** Active macro objectives connected by directed handoff edges

Open `Natero-Fleet.canvas` directly in Obsidian to inspect or annotate your live multi-agent topology visually.

## 4. Hybrid Search (`qmd` + Pure-JS BM25 Fallback)

Both the **Knowledge** tab UI and the `obsidian_search` MCP tool query the vault using:

1. **`tobi/qmd` CLI** when installed locally (BM25 + vector hybrid ranking).
2. **Built-in Pure-JS BM25 Engine** when `qmd` is absent — zero external dependencies, deterministic IDF/TF scoring.

All search responses are strictly capped to **`<= 3,000 tokens`** (`MAX_SEARCH_RESPONSE_TOKENS`) so an agent querying the vault can never overflow its own context window.
