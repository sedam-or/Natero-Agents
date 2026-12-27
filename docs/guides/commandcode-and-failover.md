# CLIs, models and quota

Natero runs AI CLIs that are installed on your computer. This page describes how it chooses models, what happens when a quota ends, and the details for CommandCode and OmniRoute.

## Models

The model field in **Studio** and in the Setup Architect lists what the CLI offers on your account (Antigravity, CommandCode and OpenCode). A name that the CLI does not know is refused with suggestions, before the agent starts.

## When a quota ends

Natero recognises the message of the CLI, marks the agent as **Out of quota**, and offers **Switch CLI**. The agent continues on the next CLI in its list with the same ticket, the same folder, a summary of the project, and the last lines of its screen. In **Studio** you can let an agent switch by itself.

## Permissions on CommandCode

Natero writes rules to `.commandcode/settings.local.json` in the agent's folder. Reading, tests and local commits run without asking. `git push` always asks. `.env` and key files are refused. Each agent has its own conversation.

## CommandCode and OmniRoute in detail

Natero supports **CommandCode CLI (`cmd`)** alongside **OpenCode**, **Antigravity (`agy`)**, **Claude Code**, **Codex**, and **22+ additional AI CLIs**, backed by a deterministic **5-state model & provider failover router** (`desktop/electron/cli/model-failover-router.cjs`).

This reference is written for both One-Person Company (OPC) founders and autonomous AI agents configuring or debugging Natero without prior context.

## 1. CommandCode CLI (`cmd`) First-Class Integration

Natero automatically detects `cmd` in `PATH` (or via a custom executable override in **Studio**) and configures it as a Tier-A engineering & growth runtime.

| Property | Value |
| --- | --- |
| Provider ID | `commandcode` |
| Binary / Alias | `cmd` |
| Default Model | `deepseek/deepseek-v4.1-flash` |
| Supported Effort Flags | `--effort low \| medium \| high \| xhigh` |
| Local-Only Privacy Flag | `--local-only` (optional via `CMD_LOCAL_ONLY=1`) |
| MCP Config Sync Target | `<workspace>/.commandcode/mcp.json` (auto-synced per scoped role) |
| Router Injection Env | `OPENAI_BASE_URL=http://127.0.0.1:20128/v1` (when `auto_failover` is enabled) |

### Launching CommandCode Manually or via Natero

```bash
cmd -m deepseek/deepseek-v4.1-flash --effort high
```

Inside Natero, open **Studio → General & CLI**, select **CommandCode CLI (`cmd`)**, set **Reasoning Effort** (`high` recommended for architectural and deterministic tasks), and enable **Auto-Failover via OmniRoute / 9Router**.

## 2. Node.js `>= 22.22.2` Resolver for OmniRoute

OmniRoute v3+ requires Node.js `>= 22.22.2`. Many Linux/macOS hosts ship an older `/usr/bin/node` (for example `v22.17.0`) while a newer binary exists under `/usr/sbin/node`, NVM (`~/.nvm/versions/node/*`), `fnm`, or Volta.

Natero's `resolveCompatibleNodeBin()` scans NVM, `fnm`, Volta, and every `PATH` directory using `execFileSync(binPath, ['-v'], { shell: false })` and returns:

- `COMPATIBLE` — resolves the highest compatible binary (for example `/usr/sbin/node v26.15.1` or `~/.nvm/versions/node/v22.23.2/bin/node`).
- `INCOMPATIBLE` — reports the exact current version and emits remediation `REM-NODE-OMNIROUTE`.
- `MISSING` — no Node binary detected in standard paths.

## 3. 5-State Circuit Breaker Statechart

Every `(provider, combo, model)` route is tracked independently inside `createFailoverRouter()`.

```text
CLOSED ──(1st transient 429/503)──▶ DEGRADED ──(3 consecutive OK)──▶ CLOSED
  │                                    │
  │ (hard QUOTA / AUTH / >=2 errors)   │ (2nd error)
  ▼                                    ▼
OPEN_COOLDOWN ◀────────────────────────┘
  │
  │ (now >= nextLeaseAt AND single-flight canary mutex acquired)
  ▼
HALF_OPEN_PROBE ──(probe OK)──▶ CLOSED
  │
  │ (probe FAIL or consecutive failures >= 5)
  ▼
EXHAUSTED_ALL (fail-closed; emits warm handoff or halts safely)
```

### Precedence-Ordered PTY Output Classification

`classifyPtyFailure(text)` scans stripped PTY output in strict priority order so hard credential or quota failures are never masked by generic retry messages:

1. `AUTH` (highest priority) — `401 Unauthorized`, `403 Forbidden`, `invalid_api_key`, `expired token`
2. `QUOTA` — `insufficient_quota`, `quota exceeded`, `credit balance is too low`, `billing hard limit`, `usage limit reached`
3. `OVERLOAD` — `503 Service Unavailable`, `529 Overloaded`, `upstream_error`, `bad gateway`
4. `RATE_LIMIT` — `429 Too Many Requests`, `rate_limit_exceeded`, `Retry-After: <N>` (automatically extracts `retryAfterSec`)

### Michael Nygard Decorrelated Jitter Cooldown

To prevent thundering herds when multiple agents hit a rate limit simultaneously, cooldown duration is computed with bounded decorrelated jitter:

```text
cooldownMs = min(maxCapMs, randomUniform(baseMs, prevMs * 3))
if retryAfterSec > 0: cooldownMs = max(cooldownMs, retryAfterSec * 1000)
```

- `RATE_LIMIT`: `baseMs = 1000`, `maxCapMs = 60000`
- `OVERLOAD`: `baseMs = 2000`, `maxCapMs = 120000`
- `QUOTA`: `baseMs = 30000`, `maxCapMs = 900000`
- `AUTH`: `baseMs = 60000`, `maxCapMs = 1800000`

### Single-Flight Canary Mutex

When a route's cooldown expires (`now >= nextLeaseAt`), `tryAcquireCanaryLease(routeKey)` issues **at most one** cryptographic probe lease (`CANARY_LEASE_TTL_MS = 15000`). All concurrent callers receive `{ ok: false, code: 'CANARY_LEASE_HELD' }` and route around the probing lane until `releaseCanary(routeKey, success)` settles the state.

## 4. Strict Data-Tier Firewall (Anti-Downgrade Rule)

Natero classifies every agent and route into three data-handling tiers:

| Tier | Policy | Allowed Routes |
| --- | --- | --- |
| `Tier-S` (Restricted) | Executive, Security, Legal, Billing secrets | Tier-S zero-data-retention (ZDR) routes only |
| `Tier-A` (Internal) | Private repository source code, migrations, APIs | Tier-S or Tier-A ZDR routes only |
| `Tier-C` (Public Only) | Public marketing copy, public assets | Tier-S, Tier-A, or Tier-C free/ad-supported routes (for example Freebuff) |

**Hard Invariant:** `selectNextSafeFailoverRoute()` enforces `routeTierRank(route.dataTier) <= agentRank`. A `Tier-A` private engineering agent is **strictly forbidden** from failing over onto a `Tier-C` non-ZDR route. If no safe route remains, the router fails closed with `{ ok: false, exhaustedAll: true }`.

## 5. Warm Handoff Envelope (`natero.handoff/v2`)

When an agent's active CLI exhausts its quota mid-task, Natero triggers a bounded warm handoff via `buildWarmHandoffEnvelope()`:

- **Schema:** `natero.handoff/v2`
- **Deterministic Idempotency Key:** `ho2_<sha256>`
- **Anti-Context-Rot Bounds:** Capped to `maxTurns = 6` recent turns and `pinnedFiles` (always keeping `AGENTS.md`).
- **Loop Prevention:** Enforces `priorHandoffs < maxHandoffs` (default `3`); exceeding the cap fails closed with `MAX_HANDOFFS_EXCEEDED`.

## 6. SSRF Guard & Secret-Free Proxy Configuration

`probeOmniRouteProxy(baseUrl)` strictly permits loopback hosts only (`127.0.0.1`, `localhost`, `[::1]`) and rejects non-loopback targets with `SSRF_BLOCKED`.

`buildOpenCodeRouterConfig()` generates a clean OpenCode provider block referencing `${OMNIROUTE_API_KEY}` — never writing plaintext secrets to disk.
