---
owner: "@journey-qa-auditor"
last_reviewed: "2026-12-20"
review_interval_days: 90
status: "proposed"
license: "Apache-2.0"
applies_to: ["desktop", "remote-web", "android-companion", "m3-prep"]
---

# Reference: 3-Step User Journeys & Failure-Recovery UX Specification

> **Locked UX Mandate ("Less Building, More Shipping"):** Every user journey and external tool setup inside Natero **must complete in at most 3 user-facing steps** — with zero hidden config files, zero raw YAML editing on the default path, crystal-clear primary/secondary CTAs, inline preflight badges, and **fail-closed 1-click recovery** on every error. Grounded in **Don Norman** (affordances, signifiers, immediate feedback, constraints), **Jakob Nielsen** (visibility of system status, error prevention, progressive disclosure, recovery from errors), **Steve Krug** ("Don't Make Me Think"), and **Nancy Leveson (STAMP/STPA)** fail-closed control loops.

Related specs: [env-and-mcp.md](./env-and-mcp.md) · [enterprise-toolchain.md](./enterprise-toolchain.md) · [qa-design-mcp-integrations.md](./qa-design-mcp-integrations.md) · [android-companion-spec.md](./android-companion-spec.md) · [infra/gitops/README.md](../../infra/gitops/README.md) · [brand/design-tokens.json](../../brand/design-tokens.json).

---

## Universal 3-Step Setup Pattern

All 13 journeys reuse one consistent wizard shell (`ThreeStepSetupShell`) so users learn the interaction model once and never wonder "what happens next?".

```mermaid
flowchart LR
    S1["1. Pick Preset (Auto-Detected Defaults)"] --> S2["2. Connect Auth (Broker / OAuth / Local)"]
    S2 --> S3["3. Verify & Launch (Live Preflight Probe)"]
    S3 -->|"All Checks Green"| Ready["Active & Monitored (Undo / Rollback Ready)"]
    S3 -->|"Preflight Fail (401/403/TLS/Policy/Quota)"| Recover["Error Recovery Card (Plain Copy + 1-Click Fix)"]
    Recover -->|"Fail-Closed: Zero Partial Mutation"| S2
    Recover -->|"Switch Preset / Offline Demo / Export Diag"| S1
```

### Universal Wizard Invariants

- **Progress bar:** Always displays `Step 1 of 3`, `Step 2 of 3`, `Step 3 of 3` — never adds a stealth Step 4.
- **Primary vs. Secondary CTA hierarchy:** Exactly **one** filled Electric Cobalt Primary CTA (`#1d4ed8` Light w/ `#ffffff` ink `6.70:1` · `#60a5fa` Dark accent / `#2563eb` fill, per `brand/design-tokens.json` v2.0.0) on the bottom-right and **at most one** outline Secondary CTA (plus quiet `Cancel` / `Back`).
- **Zero-secret persistence:** Raw tokens are **never** written into `<workspace>/.agents/mcp_config.json`, CLI argv, or `state.json`. Every auth step resolves through `desktop/electron/security/secret-broker.cjs`, OS `safeStorage`, or OAuth 2.0 PKCE.
- **Progressive disclosure:** Advanced flags (custom headers, Helm values, regex allowlists, CLI options, namespace overrides) live behind a collapsed `Advanced options (optional)` drawer — never blocking Steps 1–3.
- **Fail-closed safety:** Any failed preflight leaves prior working state intact, rolls back temporary files, and surfaces a plain-language recovery card with a single safe action.
- **Bilingual microcopy rule:** Every primary CTA, hint, and error card uses short plain verbs compatible with both English (`EN`) and Bahasa Indonesia (`ID`) string tables without truncation (`<= 32` chars per CTA button).

---

## Journey Index (`<= 3` Steps Budget)

| # | Journey | Raw Setup Complexity | How Collapsed to `<= 3` Steps | Target Time |
| --- | --- | --- | --- | --- |
| 1 | First-Run Onboarding | 7 steps (dir, git, CLI, role, memory, MCP, launch) | Auto-detect CLIs + `Recommended Team` preset + auto-attach MCP | `< 45 s` |
| 2 | Multi-Workspace + Single CEO Copilot | 6 steps (project, 2+ dirs, ACLs, CEO, contracts, verify) | Role-wing template auto-wires ACLs, CEO scope, and daily cap | `< 60 s` |
| 3 | Brand Theme & Accessibility Switch | 5 steps (theme, contrast, motion, ANSI, Alacritty TOML) | 1 theme preset atomically updates UI, ANSI, motion, and Alacritty | `< 15 s` |
| 4 | K3s + Argo CD GitOps | 9 steps (VPS harden, K3s, ns, TS Op, Kyverno, ESO, OTel, Argo, verify) | Pre-built `infra/gitops/` bundle + single bootstrap script + health probe | `< 5 min` |
| 5 | Secrets Broker (Zero-Read) | 6 steps (provider, CLI check, project/env, refs, redactor, test) | Broker auto-detect + `Test Fetch (Redacted)` verifies without displaying secret | `< 60 s` |
| 6 | Observability (OTel + Grafana/Loki/Sentry) | 6 steps (endpoint, collector values, NetPol, redaction, Sentry, test span) | Bundled `otel-collector-values.yaml` + synthetic redacted ping span | `< 90 s` |
| 7 | Jira / Linear / GitHub Issues | 7 steps (tracker, URL, OAuth/PAT, project key, envelope, ACL, sync) | Remote MCP preset auto-enables `wrapUntrustedEnvelope()` + read-only default | `< 60 s` |
| 8 | QA Test Mgmt & Browser QA | 8 steps (TestRail/Xray/Qase, Playwright, Allure, allowlist, auditor, run) | `Closed-Loop QA` preset pairs tracker + pinned `@playwright/mcp` + Auditor | `< 90 s` |
| 9 | Figma MCP (`brand/design-tokens.json`) | 5 steps (OAuth PKCE, file URL, variables, Code Connect, WCAG check) | Official remote MCP preset runs live token diff + AA contrast gate | `< 60 s` |
| 10 | Penpot (Self-Hosted Open-Source) | 6 steps (server URL, TLS check, token broker, plugin WS, DTCG, AA gate) | Localhost-bound WS + W3C DTCG preset with built-in TLS probe | `< 90 s` |
| 11 | Docs & Comms (Notion / Obsidian / ChatOps) | 6 steps (tool, OAuth/path, allowlist, draft-only, envelope, test) | Safe default = allowlisted read + draft-only write (no auto-send) | `< 60 s` |
| 12 | Tailscale Remote + Android Companion | 6 steps (daemon, Serve/TLS, RBAC, APK, QR pair, biometric lock) | Tailnet auto-check + ephemeral 120 s QR handshake + biometric prompt | `< 90 s` |
| 13 | CLI Account Switch / Quota Failover | 5 steps (provider, `0700` dir, login, priority order, failover rule) | Isolated profile launcher + automatic `429` cooldown handoff | `< 45 s` |

---

## 1. First-Run Onboarding (Project → Team/Role + CLI → Launch Lead/CEO)

*Why collapsed to 3 steps:* Instead of forcing folder picking, CLI probing, role creation, prompt writing, MCP registration, and session-resume configuration as separate screens, Natero probes CLIs during splash, pre-selects the highest-priority detected AI CLI, and generates the workspace's isolated MCP context automatically on Launch.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick or drop a project folder and confirm name | Welcome Wizard (`Step 1 of 3`) | `Choose Folder` (switches to `Continue` once valid) | `Try Demo Workspace` | "Select your repo or project folder. Natero never uploads your files." | Auto-fills project name from folder basename; detects Git branch & worktree; rejects `/`, `$HOME`, `~/.ssh` inline | `<= 15 s` |
| **2** | Choose a starter team preset & verify detected CLI | Team & CLI Picker (`Step 2 of 3`) | `Use Selected Team` | `Customize Roles` (collapsed drawer) | "Pick your starting crew. You can add or switch roles anytime." | Pre-selects `Builder Duo (Lead + Dev)` + best detected AI CLI (`agy`, `claude`, `codex`, `opencode`, `gemini`); shows green/amber CLI pills; enables Turbo Mode with pre-task Git checkpoint + `500/day` cap badge | `<= 15 s` |
| **3** | Launch Lead / CEO Copilot with auto-resume enabled | Ready & Launch (`Step 3 of 3`) | `Launch Lead Agent` | `Back to Team` | "Your Lead starts with MCP tools attached and auto-saves sessions on exit." | Materializes UUID-keyed `.natero/` prompts & memory; attaches scoped `NATERO_AGENT_TOKEN` via env (never repo file); restores prior `last_session_id` if present | `<= 15 s` |

- **Happy Path:** Splash detects local CLIs in `< 1 s` → Step 1 shows folder path, Git branch chip (`main`), and green `Writable` badge → Step 2 pre-selects `Builder Duo` + installed CLI with `Turbo + Git Checkpoint ON` pill → Step 3 spins up Lead PTY, emits `ready` → `mcpConnected: true` green ring, prints concise greeting, and saves `state.json` atomically (`0600` + `.bak`). Confirmation banner: `"Lead is live · MCP connected · Session auto-resume enabled"`.
- **Edge Cases:**
  1. **Zero AI CLIs installed:** Step 2 swaps Primary CTA to `Open Interactive Shell` (bash/PowerShell fallback) with 1-line install cards per CLI (`agy`, `claude`, `codex`, `opencode`) — never blocks exploring Natero.
  2. **Non-Git folder selected:** Git checkpoint badge turns amber (`Non-Git snapshot mode · 250 MB cap`) and hides branch pill cleanly without throwing errors.
  3. **Windows / macOS path differences:** Spaces, Unicode (`José D`), and `MAX_PATH` paths canonicalize safely; Windows uses PowerShell/ConPTY fallback instead of `/bin/bash`; macOS adds Homebrew `/opt/homebrew/bin` to probe path.
  4. **Existing prior installation detected:** Non-blocking top banner offers `Import Existing Data` (migrates into new versioned backup atomically while leaving old directory untouched).
  5. **Bilingual OS locale (`id-ID`):** Wizard labels switch cleanly between `EN` / `ID` (`Pilih Folder`, `Luncurkan Agen Utama`) without wrapping button text.
- **Worst Cases & 1-Click Recovery:**
  1. **Corrupt `state.json` on boot:** *Error copy:* `"We couldn't safely read your workspace list. Your original file was backed up so nothing is lost."` · *1-Click CTA:* `Restore Latest Backup` (or `Export Corrupt Copy`) · *Fail-closed:* Opens read-only recovery mode; refuses any `saveState()` overwrite until restored.
  2. **Deleted / unmounted folder on launch:** *Error copy:* `"This project folder is no longer available at <path>. Natero stopped before launching to protect your home directory."` · *1-Click CTA:* `Re-link Folder` · *Fail-closed:* Never falls back to `$HOME` or `DATA_DIR`.
  3. **Missing `python3` / PTY host runtime:** *Error copy:* `"Terminal engine (python3) isn't available in PATH. Agents cannot start until it's installed."` · *1-Click CTA:* `Copy Install Command` · *Fail-closed:* Fails pre-flight cleanly before spawning (never reports false `ok: true`).
  4. **Disk full (`ENOSPC`) saving initial state:** *Error copy:* `"Your disk is full, so Natero couldn't save your new project safely."` · *1-Click CTA:* `Retry Save` (with free-space readout + `Open Disk Cleanup Guide`) · *Fail-closed:* Cleans `.tmp` file and keeps previous `state.json` untouched.
- **UX Confusion-Elimination Checklist:**
  - [ ] Empty state shows 3 large tactile preset cards (no blank sidebar).
  - [ ] Inline CLI preflight dots (`Green = Ready`, `Amber = Needs Login`, `Gray = Not Installed`) before clicking Launch.
  - [ ] Advanced CLI flags, custom env vars, and manual prompt editing stay collapsed under `Advanced options`.
  - [ ] `Reset Wizard` / `Change Folder` undo remains accessible from Project Menu.

---

## 2. Multi-Workspace + Single CEO Copilot Setup (`Dev` + `Business/Marketing` under 1 CEO)

*Why collapsed to 3 steps:* Cross-workspace ACLs, CEO delegation routing, `HandoffContract` rules, and daily caps are pre-bundled inside one `Company OS` blueprint instead of asking users to write JSON policies per wing.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Choose a Multi-Wing template & toggle wings (`Dev`, `Business/Marketing`, `QA/Audit`) | New Project → Wings (`Step 1 of 3`) | `Continue with Wings` | `Single Workspace Only` | "Keep code, marketing, and QA isolated under one CEO you actually talk to." | Pre-checks `Engineering / Dev` + `Business / Marketing`; assigns isolated memory scopes, task boards, and wing color tokens (`brand/design-tokens.json`) | `<= 20 s` |
| **2** | Attach one distinct folder per wing | Wing Folder Mapper (`Step 2 of 3`) | `Verify Isolation` | `Create Subfolders` | "Each wing needs its own folder so agents never edit the wrong team's files." | Auto-runs `realpathSync` overlap & symlink check; creates sibling folders `../<project>-dev`, `../<project>-marketing` on 1 click if user chooses | `<= 25 s` |
| **3** | Appoint the Single CEO Copilot & confirm diversity + daily cap | CEO & Guardrails (`Step 3 of 3`) | `Launch CEO Copilot` | `Edit Daily Cap` | "Chat only with your CEO. Cross-wing work requires a tracked handoff." | Enables Anti-Yes-Man (`author !== reviewer` model family), `maxHops: 5`, `500/day` delegation cap, and Executive Digest-only CEO replies | `<= 15 s` |

- **Happy Path:** User picks `Engineering + Business/Marketing` → creates/links two disjoint folders → Step 3 shows green `Paths Isolated · Cycle Guard ON · Daily Cap 500/day · Cross-Model Review ON` → clicking `Launch CEO Copilot` opens a unified CEO chat hub with wing status pills (`Dev: Idle`, `Marketing: Idle`). Confirmation toast: `"CEO Copilot ready across 2 isolated wings."`
- **Edge Cases:**
  1. **Mix of Git and non-Git folders:** `Dev` uses Git checkpoints; `Marketing` auto-uses non-Git folder snapshot mode with zero user warnings obstructing progress.
  2. **Only 1 AI CLI installed (no second model family):** Step 3 switches Diversity pill to amber `Reduced Diversity (Single CLI)` with checkbox `Continue with fresh-context devil's advocate`.
  3. **Case-insensitive duplicate wing names (`Dev` vs `dev`) or agent names (`QA-1` vs `QA 1`):** Validator flags duplicate wing names inline; agent prompt/memory files key by UUID so filenames never collide.
  4. **Existing single-workspace project upgraded to Multi-Wing:** Wraps existing folder safely as the `Dev` wing without moving files, deleting memory, or resetting `last_session_id`.
- **Worst Cases & 1-Click Recovery:**
  1. **Overlapping or symlinked wing folders (`Marketing` inside `Dev` or symlink alias):** *Error copy:* `"These two folders overlap via a real path or symlink, which could let one team overwrite the other."` · *1-Click CTA:* `Pick Separate Folder` · *Fail-closed:* Blocks Step 2 progression until `realpathSync` paths are strictly disjoint.
  2. **Unauthorized cross-wing write attempt (`Dev` → `Marketing` without CEO contract):** *Error copy:* `"Blocked: Dev agent tried to write inside Marketing without a CEO handoff contract."` · *1-Click CTA:* `Review & Request CEO Handoff` · *Fail-closed:* HTTP `403` from `ctlServer`; zero target file or memory mutation; audit log entry recorded.
  3. **Circular delegation loop (`CEO → Dev → QA → CEO`) or `500/day` cap reached:** *Error copy:* `"Delegation paused to prevent runaway runs (cycle detected / daily cap 500/500 reached)."` · *1-Click CTA:* `Inspect Chain & Raise Cap` (or `Reset for Tomorrow`) · *Fail-closed:* Returns `409` (cycle) / `429` (cap) in `< 100 ms`; active sessions stay inspectable.
  4. **Laptop closed or app killed mid-cross-wing handoff:** *Error copy:* `"A handoff to Marketing was interrupted before confirmation."` · *1-Click CTA:* `Resume Handoff Safely` (or `Roll Back Dev Checkpoint`) · *Fail-closed:* Idempotency key prevents double delivery; pre-task checkpoint preserves clean revert.
- **UX Confusion-Elimination Checklist:**
  - [ ] Visual wing diagram shows arrows going *through* CEO Copilot (never spider-webbing between wings).
  - [ ] Every wing displays a crisp path pill + Git/Non-Git badge + agent count.
  - [ ] `HandoffContract` schema, raw ACL rules, and hop-count sliders live under `Advanced options`.
  - [ ] `Remove Wing` detaches from Natero only — never deletes user folders on disk.

---

## 3. Brand Theme & Accessibility Switch (Light-Glass Default / Dark / Reduced Motion / Alacritty Sync)

*Why collapsed to 3 steps:* UI tokens, WCAG AA Light/Dark terminal ANSI colors (`adaptAnsiForTheme`), OS motion flags, and Alacritty TOML generation apply atomically from one preset rather than 5 scattered settings tabs.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick appearance preset (`Daylight Ceramic Glass`, `Carbon Obsidian`, or `Follow System`) | Settings → Appearance (`Step 1 of 3`) | `Preview Theme` | `Reset to Default` | "Default Daylight Ceramic Glass is WCAG 2.1 AA verified for daylight clarity." | Loads `brand/design-tokens.json` v2.0.0 live preview (including readable Light-mode terminal ANSI sample) with zero page reload | `<= 5 s` |
| **2** | Toggle accessibility & Alacritty sync switches | Comfort & Terminal Sync (`Step 2 of 3`) | `Apply Preferences` | `Skip Terminal Sync` | "Turn on Quiet Focus to pause animations. Keep Alacritty colors matched." | Auto-reads OS `prefers-reduced-motion`; auto-detects `alacritty` binary; checks `>= 4.5:1` contrast badge before enabling Apply | `<= 5 s` |
| **3** | Confirm live theme & optional Alacritty smoke test | Verify & Save (`Step 3 of 3`) | `Save & Done` | `Undo Change` (10 s toast) | "Theme applied across desktop, terminal, and synced external windows." | Writes `0600` Alacritty TOML atomically in `RUNTIME_DIR` (`ensureDir` first); syncs preference to `remote-web` & Android Companion | `<= 5 s` |

- **Happy Path:** User clicks `Carbon Obsidian` → live canvas & terminal preview swap instantly with `AA 13.09:1` green secondary-contrast badge → toggles `Quiet Focus (Reduced Motion)` + `Sync Alacritty` → clicks `Save & Done` → toast confirms `"Carbon Obsidian saved · Alacritty synced"` with `Undo`.
- **Edge Cases:**
  1. **Alacritty not installed:** Toggle shows muted `Not detected (optional)` with `Install Guide` link; UI theme still saves cleanly.
  2. **200% OS display scaling / narrow split window (`930 px`):** Preview card wraps cleanly with zero horizontal overflow or clipped text.
  3. **Custom brand accent hex entered in Advanced:** Live WCAG contrast calculator blocks text/fill pairs below `4.5:1` with auto-suggested nearest AA hex.
  4. **Running Alacritty pop-out window already open:** Theme updates config safely on disk and shows `Takes effect on next pop-out` (or hot-reloads if supported) without interrupting active CLI typing.
- **Worst Cases & 1-Click Recovery:**
  1. **GPU / WebGL crash on translucent blur (`backdrop-filter`) on Linux VM/RDP:** *Error copy:* `"Hardware graphics slowed down or reset. Natero switched to Solid High-Contrast surfaces to stay fast."` · *1-Click CTA:* `Keep Solid Mode` (or `Retry Glass Mode`) · *Fail-closed:* Disables heavy blur automatically without closing running PTYs.
  2. **Corrupt or missing `design-tokens.json` override:** *Error copy:* `"Custom theme tokens couldn't be validated, so Natero loaded the built-in safe theme."` · *1-Click CTA:* `Restore Default Tokens` · *Fail-closed:* Always falls back to bundled WCAG AA Light/Dark tokens (never blank/invisible text).
  3. **Unwritable `RUNTIME_DIR` when writing Alacritty TOML:** *Error copy:* `"Couldn't update Alacritty's color config due to folder permissions."` · *1-Click CTA:* `Keep Desktop Theme Only` · *Fail-closed:* Desktop theme remains active; Alacritty keeps previous valid TOML.
  4. **Read-only disk during preference persist:** *Error copy:* `"Theme is previewed for this session, but couldn't be saved to disk."` · *1-Click CTA:* `Retry Save` · *Fail-closed:* Leaves existing `state.json` intact.
- **UX Confusion-Elimination Checklist:**
  - [ ] Side-by-side miniature ANSI terminal preview shows red/green/yellow/cyan text readability on Light background.
  - [ ] Global `Undo` toast stays visible for 10 s after switching theme.
  - [ ] CSS token overrides, font ligatures, and custom transparency sliders stay inside `Advanced options`.
  - [ ] Status indicators never rely on color alone (always pair color + icon + text label).

---

## 4. Connect K3s + Argo CD GitOps (Optional Enterprise Tier — `infra/gitops/`)

*Why collapsed to 3 steps:* `infra/gitops/` already contains the hardened 9-step K3s, Pod Security Restricted, Tailscale Operator, Kyverno, ESO `v1`, OpenBao, OTel, and Argo CD manifests. Natero collapses manual YAML assembly into: **Pick cluster target → Connect read-only auth via Tailscale → Verify health & sync**.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick tier (`Generate infra/gitops/ Starter` or `Connect Existing K3s + Argo CD`) | Integrations → GitOps (`Step 1 of 3`) | `Continue` | `Stay Local / Docker Compose` | "Optional Enterprise tier. Natero Desktop never requires Kubernetes." | Pre-loads `infra/gitops/` checklist (`k3s/install-config.yaml`, `appproject-natero.yaml`, `application-natero.yaml`, `kyverno-supply-chain.yaml`, `networkpolicy-default-deny.yaml`); flags `<PIN_...>` placeholders | `<= 60 s` |
| **2** | Enter `*.ts.net` Argo CD endpoint + link read-only broker secret ref | GitOps Auth (`Step 2 of 3`) | `Run Preflight` | `Copy Bootstrap Commands` | "Connect over Tailscale only. Agents get read-only status — deploys happen via signed PRs." | Defaults to `role:natero-ro` OIDC/RBAC token ref in Secrets Broker; rejects non-HTTPS public WAN endpoints unless explicitly allowlisted tailnet | `<= 2 min` |
| **3** | Review live sync, Kyverno policy & zero-public-port probe | Verify & Activate (`Step 3 of 3`) | `Enable GitOps View` | `Open Argo CD Runbook` | "All 4 checks must pass before Natero shows live cluster health." | Checks Argo CD `/healthz`, `natero-prod` sync/health, `ClusterPolicy` presence, `ExternalSecret` ready, and confirms zero WAN ports (`80/443/8080/9090/9464`) | `<= 60 s` |

- **Happy Path:** User runs the copied `infra/gitops/` bootstrap (with `infra/harden-vps.sh` first) → Step 2 resolves read-only token via OpenBao/broker over `*.ts.net` → Step 3 shows green `Argo CD Healthy · Synced · Kyverno Active · 0 Public Ports` → PR-to-GitOps card appears in Natero Board. Confirmation: `"GitOps connected (read-only) · Rollback target ready (RTO <= 15m)."`.
- **Edge Cases:**
  1. **Single-VPS user under 4 GiB RAM:** Inline banner recommends `infra/docker-compose.prod.yml` instead of K3s so solo builders never hit OOM.
  2. **Kyverno `verifyImages` still in `Audit` mode pre-Cosign:** Shows amber info badge `Audit mode (flip to Enforce once GHCR images are signed)` — does not falsely block initial preview.
  3. **Private Harbor registry instead of GHCR:** Single toggle inside `Advanced options` substitutes Harbor hostname cleanly in preflight instructions.
  4. **Unpinned `<PIN_RELEASE_TAG_OR_COMMIT_SHA>` placeholder left in `application-natero.yaml`:** Preflight detects placeholder and displays exact commit/tag to pin before production sync.
- **Worst Cases & 1-Click Recovery:**
  1. **Argo CD `Degraded` / Kyverno `AdmissionDeny` (`:latest` tag or root UID):** *Error copy:* `"Deployment blocked safely by Kyverno policy (<rule-name>) — app stayed on the last healthy version."` · *1-Click CTA:* `Open Policy Fix Diff` (or `Revert Git Commit`) · *Fail-closed:* Zero privileged pod admitted; `selfHeal: true` prevents manual drift.
  2. **`401` / `403` Argo CD RBAC or expired OIDC JWT:** *Error copy:* `"Your Argo CD token expired or lacks read access to project 'natero'."` · *1-Click CTA:* `Refresh Token in Broker` · *Fail-closed:* Read-only view freezes on last verified snapshot labeled `Stale`.
  3. **Tailscale Operator down / `*.ts.net` unreachable:** *Error copy:* `"Can't reach Argo CD over your private tailnet. Public fallback is disabled by design."` · *1-Click CTA:* `Retry Tailscale Check` · *Fail-closed:* Never falls back to `0.0.0.0` or NodePort/LoadBalancer.
  4. **NetworkPolicy / `ExternalSecret` `SecretSyncedError`:** *Error copy:* `"Natero pods couldn't sync secrets from OpenBao (check SecretStore URL or policy)."` · *1-Click CTA:* `Run ESO Diagnostics` · *Fail-closed:* Pods stay unready rather than booting with empty/default credentials.
- **UX Confusion-Elimination Checklist:**
  - [ ] Banner clarifies `"Optional Tier — skip if you only run Natero Desktop or solo Docker Compose"`.
  - [ ] Copyable bootstrap block groups `infra/gitops/` commands with live step checkmarks.
  - [ ] Raw Helm values, `AppProject` RBAC, and `NetworkPolicy` YAML stay inside `Advanced / View Manifest`.
  - [ ] 1-click `Copy git revert Rollback` button always visible when `natero-prod` shows `Degraded`.

---

## 5. Connect Secrets Broker (OpenBao / Infisical / 1Password / Vault Zero-Read)

*Why collapsed to 3 steps:* Instead of teaching users env-file plumbing or CLI flags, Natero reuses `desktop/electron/security/secret-broker.cjs` and `broker-adapters.cjs` to pick a provider, bind symbolic secret references (`envVar -> vaultPath`), and execute a **redacted zero-read smoke fetch**.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick broker (`OpenBao`, `Infisical`, `1Password`, `HashiCorp Vault`, `Doppler`, `AWS SM`, `Bitwarden`, `Akeyless`) | Settings → Secrets (`Step 1 of 3`) | `Use Selected Broker` | `OS Keychain Only` | "Agents never see plaintext values saved in your project folder." | Auto-detects installed broker CLIs (`bao`, `infisical`, `op`, `vault`, `doppler`); marks **OpenBao (MPL-2.0)** as open-source default; warns on Vault BSL-1.1 | `<= 15 s` |
| **2** | Sign in via short-lived CLI/OIDC session & map key refs | Broker Binding (`Step 2 of 3`) | `Test Redacted Fetch` | `Paste Secret Reference` | "Enter vault paths only — never paste raw API keys here." | Detects pasted raw keys (`sk-`, `ghp_`, `ATATT`) and blocks saving with inline warning; stores only broker URI refs + `createSecretRedactor()` active | `<= 30 s` |
| **3** | Confirm ephemeral fetch & redaction probe | Verify & Activate (`Step 3 of 3`) | `Activate Broker` | `Revert to Previous` | "Secret resolved in memory (length checked, value hidden) and scrubbed from logs." | Verifies `raw`, `url-encoded`, and `base64` redaction patterns pass; wires `external-secrets.io/v1` `SecretStore` hint if K3s mode active | `<= 15 s` |

- **Happy Path:** User clicks `OpenBao` → enters server `https://bao.tailnet.ts.net` + path `secret/natero/dev` → `Test Redacted Fetch` returns green `Resolved 3 keys · 0 values displayed · Redactor active` → `Activate Broker` binds project securely. Confirmation: `"Zero-read broker active · Plaintext disk writes disabled."`.
- **Edge Cases:**
  1. **Headless Linux without `libsecret` / desktop keyring:** Shows explicit amber warning (`Keyring unavailable — session-only memory fallback, re-auth on restart`), never silently writes plaintext.
  2. **Multiple environments (`dev` / `staging` / `prod`):** Step 2 defaults to `dev` and offers one dropdown swap; `prod` refs default to read-only approval gate.
  3. **Duplicate secret key mapped from two brokers:** Conflict pill highlights exact env key and asks which broker wins (no silent override).
  4. **Broker CLI installed in non-standard path (`~/.local/bin`, `/opt/homebrew/bin`):** Uses `buildRichPath()` probe automatically before marking unavailable.
- **Worst Cases & 1-Click Recovery:**
  1. **`401` / `403` / revoked Vault or OpenBao lease:** *Error copy:* `"Your broker session expired or doesn't have read access to <path>. Agents are paused safely."` · *1-Click CTA:* `Re-authenticate Broker` · *Fail-closed:* `resolveSecretsWithBroker()` fails closed — agents **never** start with stale/empty secrets.
  2. **User accidentally pastes a real raw token into Reference field:** *Error copy:* `"That looks like a raw API key, not a vault reference. Rotate it if shared, then enter the path instead."` · *1-Click CTA:* `Clear Field & Open Rotation Tip` · *Fail-closed:* Input masked, never persisted to disk, telemetry, or logs.
  3. **Broker unreachable / sealed OpenBao instance (`503`):** *Error copy:* `"Your secrets broker is offline or sealed right now."` · *1-Click CTA:* `Retry Connection` (or `Run Local Keyless Agents`) · *Fail-closed:* Blocks broker-dependent connectors while keeping local offline coding usable.
  4. **Reserved env-var collision (`LD_PRELOAD`, `NATERO_*`, `PATH`):** *Error copy:* `"Secret key '<NAME>' is protected by Natero security policy and cannot be injected."` · *1-Click CTA:* `Rename Env Target` · *Fail-closed:* Guard denylist strips protected prefixes unconditionally.
- **UX Confusion-Elimination Checklist:**
  - [ ] Visual badge `"Zero-Read · Never written to .agents/mcp_config.json"` on every broker card.
  - [ ] Test probe prints `✓ Key present (38 chars, masked ••••••)` — never leaks even partial prefix/suffix.
  - [ ] Token TTL, Kubernetes auth role, and custom CA bundle options stay collapsed under `Advanced options`.
  - [ ] 1-click `Disconnect Broker` clears in-memory cache immediately without deleting vault entries.

---

## 6. Connect Observability (OTel Collector + Grafana / Loki / Sentry)

*Why collapsed to 3 steps:* Ships with pre-configured `infra/gitops/observability/otel-collector-values.yaml` (with secret-redaction processor & capped `memory_limiter`) + `networkpolicy-allow-otel.yaml`, turning manual collector wiring into **Pick preset → Auth → Send redacted test span**.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Choose stack (`OTel + Grafana/Loki/Tempo`, `Sentry Error Triage`, or `Both`) | Integrations → Observability (`Step 1 of 3`) | `Continue` | `Keep Local Logs Only` | "Optional telemetry to your own stack. Natero sends zero data to Natero servers." | Pre-enables secret-redaction processor (`createSecretRedactor()`), `16 KiB` Sentry stacktrace cap, and PII scrub defaults | `<= 20 s` |
| **2** | Paste collector OTLP endpoint (`4317/4318`) and/or Sentry OAuth/token ref | Endpoint & Auth (`Step 2 of 3`) | `Send Test Event` | `Copy OTel Helm Command` | "Use tailnet or ClusterIP endpoints. Sentry runs read-only by default." | Auto-picks `https://mcp.sentry.dev/mcp` for Sentry; validates `monitoring` ns `NetworkPolicy` checklist for K3s mode | `<= 45 s` |
| **3** | Confirm redacted synthetic span/event received | Verify & Enable (`Step 3 of 3`) | `Enable Observability` | `Disable Export` | "Test payload contained a fake secret marker and arrived fully scrubbed." | Sends synthetic trace with dummy canary string; confirms `[REDACTED]` in response check & displays live OTel latency badge | `<= 25 s` |

- **Happy Path:** User selects `Both` → links OTel `http://otel-collector.monitoring.svc:4318` + Sentry OAuth PKCE → `Send Test Event` verifies trace `200 OK` and Sentry `mcp:ping` green with `Canary scrubbed ✓` → `Enable Observability` activates structured JSON logs + Prometheus `/metrics` card.
- **Edge Cases:**
  1. **Offline laptop / intermittent VPS VPN:** OTel exporter buffers briefly with bounded queue, drops oldest gracefully (never blocks PTY or fills disk).
  2. **Self-hosted Grafana/Loki behind basic auth or corporate proxy:** Proxy/TLS options live cleanly under `Advanced options`.
  3. **Existing `sentry` issues flooding intake:** Default cap limits triage pull to top 20 unresolved issues per sync with `16 KiB` stacktrace truncation.
  4. **Local-only privacy preference:** `Keep Local Logs Only` keeps structured rotating JSONL logs inside `userData/logs/` with 0 network egress.
- **Worst Cases & 1-Click Recovery:**
  1. **OTel Collector unreachable or `monitoring` NetworkPolicy blocking `4317/4318`:** *Error copy:* `"Traces can't reach your OTel Collector (check network policy 'allow-natero-core-to-otel'). Natero keeps running locally."` · *1-Click CTA:* `Copy NetPol Apply Command` · *Fail-closed:* Drops telemetry silently without stalling agents or crashing UI.
  2. **Sentry `401` / `403` / revoked OAuth scope:** *Error copy:* `"Sentry access expired. Triage is paused; your past draft tickets are safe."` · *1-Click CTA:* `Reconnect Sentry` · *Fail-closed:* Read-only triage freezes; zero partial Jira issues opened.
  3. **Secret canary leaked unredacted during Step 3 probe:** *Error copy:* `"Safety check failed: the test secret wasn't scrubbed by your collector pipeline."` · *1-Click CTA:* `Apply Redaction Processor` · *Fail-closed:* **Refuses** to enable export until scrubbing passes.
  4. **Collector OOM / `429` backpressure storm:** *Error copy:* `"Your telemetry backend is overloaded. Export paused automatically to protect performance."` · *1-Click CTA:* `Pause Export for 1h` · *Fail-closed:* Circuit breaker opens; agent throughput remains unaffected.
- **UX Confusion-Elimination Checklist:**
  - [ ] Plain badge: `"Self-hosted / BYO only · Zero telemetry sent to Natero"`.
  - [ ] License note clarifies Grafana/Loki/Tempo (AGPLv3) run strictly as external network services.
  - [ ] Sampling ratio, OTLP headers, and histogram buckets tucked inside `Advanced options`.
  - [ ] 1-click `Download Redacted Support Bundle` strips all tokens before sharing.

---

## 7. Connect Jira / Linear / GitHub Issues (Ticket → Code-Check → QA Loop)

*Why collapsed to 3 steps:* Reuses `IssueTrackerPort`, pinned remote MCP presets, `wrapUntrustedEnvelope()`, and read-only defaults — eliminating manual JSON editing and immediate write-permission risk.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick tracker (`Jira Cloud`, `Jira DC`, `Linear`, `GitHub Issues`, `GitLab`, `Azure DevOps`, `YouTrack`, `Forgejo`) | Integrations → Tracker (`Step 1 of 3`) | `Connect Tracker` | `Browse All 8` | "Read-only by default. Ticket text is always treated as untrusted data." | Loads official MCP endpoint (`https://mcp.atlassian.com/v1/mcp`, `https://mcp.linear.app/mcp`, or pinned GitHub server); locks write actions OFF until opted in | `<= 15 s` |
| **2** | Sign in via OAuth 2.0 PKCE (or Broker PAT) & pick project key / repo | Auth & Scope (`Step 2 of 3`) | `Test Read Access` | `Allow Draft Comments` (checkbox, off by default) | "Choose the single project key agents can read. Closing tickets always needs your approval." | Auto-fetches project list; binds `read:jira-work` / `read` minimal scope; enables `wrapUntrustedEnvelope()` + `scanUntrustedText()` automatically | `<= 30 s` |
| **3** | Preview 3 real tickets (with injection-scan badge) & activate loop | Verify & Map (`Step 3 of 3`) | `Enable Ticket Loop` | `Back to Scope` | "Tickets mapped cleanly. Ready for Req → Code checks." | Checks `GET /rest/api/3/myself` (or equivalent), tests ADF/Markdown parsing, confirms idempotency key support for future approved comments | `<= 15 s` |

- **Happy Path:** User selects `Jira Cloud` → OAuth PKCE completes in browser → picks project `NAT` → Step 3 displays 3 sample tickets with green `Injection Scan: Clean · Read-Only · 60 req/min Guard` → clicking `Enable Ticket Loop` populates the Board drawer.
- **Edge Cases:**
  1. **Jira Cloud ADF vs. Jira Data Center wiki markup / renamed custom field:** Adapter normalizes both and quarantines unknown fields as non-fatal metadata warnings.
  2. **Monorepo referencing multiple Jira project keys:** Step 2 supports multi-select allowlist under one `IssueTrackerPort` connection.
  3. **Existing connector entry already configured:** Detects duplicate URL + project key and offers `Update Existing` instead of creating shadow duplicates.
  4. **Bilingual tickets (English AC + Indonesian comments):** Preserves UTF-8 text verbatim inside `<UNTRUSTED_DATA>` blocks without corrupting diacritics or formatting.
- **Worst Cases & 1-Click Recovery:**
  1. **Hidden prompt injection in ticket description/comment (`riskScore >= 50`):** *Error copy:* `"Quarantined: <PROJ-123> contains suspicious instructions that tried to override agent rules or run shell commands."` · *1-Click CTA:* `Inspect Flagged Text Safely` (or `Skip Ticket`) · *Fail-closed:* Blocks autonomous tool calls, shell exec, and Turbo writes derived from that item until human review.
  2. **`429` rate limit storm / `503` tracker outage:** *Error copy:* `"Jira is temporarily rate-limiting requests. Sync paused automatically and will retry after <N>s."` · *1-Click CTA:* `Retry After Cooldown` · *Fail-closed:* Honors `Retry-After` + jittered backoff (max 3×); keeps cached local ACs intact; zero duplicate comments (idempotency hash).
  3. **`401` / `403` expired PAT or revoked OAuth scope:** *Error copy:* `"Your tracker session expired or lost access to <PROJ>. Local drafts are untouched."` · *1-Click CTA:* `Reconnect Tracker` · *Fail-closed:* Halts outbound sync immediately; never wipes mapped test cases.
  4. **Partial write / timeout while posting approved comment:** *Error copy:* `"We aren't sure if Jira received your comment yet. Natero saved a dedup key so it won't post twice."` · *1-Click CTA:* `Verify & Retry Safely` · *Fail-closed:* Idempotency marker `[natero-run:<hash>]` prevents duplicates; ticket status never transitions automatically.
- **UX Confusion-Elimination Checklist:**
  - [ ] Every imported ticket card renders an explicit shield pill (`Untrusted Data Wrapped`).
  - [ ] Write permissions split cleanly: `Read Only` (default) · `Draft Comments` (opt-in) · `Transition Ticket` (always human sign-off).
  - [ ] JQL filters, webhook secrets, and custom AC field IDs stay collapsed under `Advanced options`.
  - [ ] 1-click `Revoke Connector` disconnects tracker without deleting local evidence logs.

---

## 8. Connect QA Test Management & Browser QA (TestRail / Xray / Qase + Playwright / Allure + Loophole Audit)

*Why collapsed to 3 steps:* Bundles `TestManagementPort`, exact-pinned `@playwright/mcp` (`--isolated`), redacted Allure output, and opposing-model `loophole-auditor` into one **Closed-Loop QA** wizard.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick Test Tool (`Xray`, `Zephyr Scale`, `TestRail`, `Qase`, or `Repo Tests Only`) + Browser (`Playwright` / `Cypress`) | Integrations → QA Suite (`Step 1 of 3`) | `Continue` | `Skip Test Management` | "Run real browser checks against staging previews and catch hidden logic loopholes." | Pre-selects exact-pinned `@playwright/mcp` (`allow_real_chrome_profile: false`), Allure static output, and opposing-model `loophole-auditor` | `<= 20 s` |
| **2** | Link Broker auth ref (if using tracker) & set allowed preview URL | QA Target & Auth (`Step 2 of 3`) | `Verify Runner` | `Use Localhost Preview` | "Browser QA can visit only the URLs you allow — never file:// or internal metadata IPs." | Auto-fills `http://127.0.0.1:*` / `http://localhost:*`; blocks `169.254.169.254/32` and `file://`; binds results to `{gitHeadSha, dirtyDiffHash}` | `<= 40 s` |
| **3** | Run 1-page smoke & verify redacted Allure + Loophole Audit badge | Smoke & Activate (`Step 3 of 3`) | `Enable QA Loop` | `Open Sample Report` | "Smoke passed with redacted traces. Test skips and stale logs will fail future gates." | Runs `mcp:tools/list`, tests 30 s nav timeout + process reaper, verifies `auditorModelFamily !== devModelFamily` (or flags waiver) | `<= 30 s` |

- **Happy Path:** User selects `TestRail` + `Playwright` → authenticates TestRail key via Broker + allowlists `https://staging.example.com` → Step 3 launches isolated headless browser smoke, writes redacted trace to `.natero/qa-artifacts/allure/`, verifies opposing-model Auditor ready → `"Closed-Loop QA ready · 0 secrets in trace."`
- **Edge Cases:**
  1. **No external test manager (solo OSS repo):** `Repo Tests Only` skips Step 2 broker auth entirely, writing Req → Code + Playwright evidence locally.
  2. **Cypress project instead of Playwright:** Auto-detects `cypress.config.*`, enforces single-runner workspace lock and `shell: false`.
  3. **Existing Chrome profile open on user machine:** Isolated ephemeral context ensures Natero never touches user cookies or logged-in bank/email tabs.
  4. **Slow CI preview cold-start (>15 s):** Offers inline retry within 30 s nav timeout with clear `Waiting for preview HTTP 200` status.
- **Worst Cases & 1-Click Recovery:**
  1. **False-pass attempt (`test.skip`/deleted assertion or stale log from older commit SHA):** *Error copy:* `"QA Gate rejected: test evidence is from an older commit or skipped assertions."` · *1-Click CTA:* `Re-run on Current HEAD` · *Fail-closed:* Marks ticket `Unverified`, blocks transition to `Done`, flags diff for human review.
  2. **Flaky / hanging browser test leaving zombie Chromium locking port:** *Error copy:* `"A browser test exceeded the timeout and was stopped cleanly to free your port."` · *1-Click CTA:* `Inspect Timeout Trace` · *Fail-closed:* Process-group reaper kills Chromium + frees port within deadline; result marked `Fail (Timeout)`.
  3. **Secret / cookie captured in Playwright trace or Allure report:** *Error copy:* `"Trace upload halted: secret patterns were detected and scrubbed locally."` · *1-Click CTA:* `Open Scrubbed Report` · *Fail-closed:* `createSecretRedactor()` blocks raw artifact upload to external TestRail/Xray/Allure servers.
  4. **`401` / `403` / invalid `run_id` when posting execution results:** *Error copy:* `"Couldn't upload results to run #<id>. Your local Allure report is safely saved."` · *1-Click CTA:* `Pick Existing Run ID` · *Fail-closed:* Never auto-deletes/creates unapproved test suites; idempotency key prevents duplicate posts.
- **UX Confusion-Elimination Checklist:**
  - [ ] Clear 4-stage visual pill bar: `AC → Req:Code → Browser E2E → Loophole Audit`.
  - [ ] Prominent warning if `Loophole Auditor` runs on the same model family as `Dev`.
  - [ ] Spec globs, viewport matrix, and Allure server URLs tucked inside `Advanced options`.
  - [ ] `Clean QA Artifacts` 1-click button purges `.natero/qa-artifacts/` safely.

---

## 9. Connect Figma MCP (Dev Mode / Variables ↔ `brand/design-tokens.json` / Code Connect)

*Why collapsed to 3 steps:* Connects straight to Figma's official Streamable HTTP MCP (`https://mcp.figma.com/mcp`) using OAuth 2.0 PKCE, auto-diffs against `brand/design-tokens.json`, and enforces WCAG 2.1 AA contrast before any token write.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Choose `Figma MCP (Official)` and paste a Figma file/frame URL | Integrations → Design (`Step 1 of 3`) | `Connect Figma` | `Use Penpot Instead` | "Read frames, Variables, and Code Connect snippets — Figma files stay read-only." | Pre-fills `https://mcp.figma.com/mcp`; parses fileKey & nodeId from any copied Figma share link; defaults to read-only scopes | `<= 15 s` |
| **2** | Complete OAuth 2.0 PKCE sign-in (`files:read`, `file_variables:read`, `file_dev_resources:read`) | Figma Authorization (`Step 2 of 3`) | `Check File Access` | `Cancel Sign-In` | "Minimal read-only scopes. Edit/comment actions require separate design-branch approval." | Stores token ephemerally via Secret Broker; enables `wrapUntrustedEnvelope()` on `node.name`, `text.characters`, and `comment.message` | `<= 25 s` |
| **3** | Review token diff vs. `brand/design-tokens.json` & WCAG AA check | Verify & Sync (`Step 3 of 3`) | `Enable Figma Sync` | `Export Token Diff` | "Green AA badge means every text/surface pair meets >= 4.5:1 contrast." | Runs live `mcp:ping`, previews matched Code Connect components, and highlights any failing contrast token before saving | `<= 20 s` |

- **Happy Path:** User pastes frame URL → signs in via PKCE → Step 3 displays 12 matched Variables, 2 updated hex previews, green `WCAG AA 100% Pass` badge, and Code Connect snippet preview → clicking `Enable Figma Sync` unlocks UI-to-code handoffs for Dev agents.
- **Edge Cases:**
  1. **Starter / Viewer seat without Dev Mode Variables API:** Shows `Frame specs available · Variables API unavailable on current seat` and degrades gracefully to frame-read mode.
  2. **Figma share URL missing `node-id`:** Defaults safely to page index list rather than failing parse.
  3. **Custom dark-mode + light-mode Variable collections:** Maps Light → `themes.light`, Dark → `themes.dark` cleanly without flattening modes.
  4. **Brand-new repo without `brand/design-tokens.json`:** Offers 1-click `Initialize Token File` seeded from Natero's AA template.
- **Worst Cases & 1-Click Recovery:**
  1. **Figma MCP unreachable / `502` / corporate proxy block:** *Error copy:* `"Can't reach mcp.figma.com right now. Check internet/proxy or continue with local design tokens."` · *1-Click CTA:* `Retry Ping` (or `Use Local Tokens`) · *Fail-closed:* Local `brand/design-tokens.json` stays untouched and usable offline.
  2. **Token sync breaks WCAG 2.1 AA contrast (`< 4.5:1`):** *Error copy:* `"Sync blocked: '<token-name>' has 3.1:1 contrast, below the required 4.5:1 AA minimum."` · *1-Click CTA:* `Apply Suggested AA Hex` (or `Skip Failing Token`) · *Fail-closed:* Zero failing tokens written to `brand/design-tokens.json`.
  3. **`401` / `403` revoked OAuth or missing file permission:** *Error copy:* `"Figma rejected access to this file. Request View access or sign in with the right account."` · *1-Click CTA:* `Switch Figma Account` · *Fail-closed:* Drops cached read token; zero stale comment/edit calls executed.
  4. **`429` rate limit or malicious prompt text inside Figma comment/layer name:** *Error copy:* `"Figma slowed requests / Flagged suspicious instructions inside a layer comment — quarantined safely."` · *1-Click CTA:* `Inspect Flagged Node` · *Fail-closed:* Honors `Retry-After`; wraps text inside `<UNTRUSTED_DATA>` so Dev agents never execute injected instructions.
- **UX Confusion-Elimination Checklist:**
  - [ ] Live side-by-side color swatch diff (`Current` vs `Figma`) with printed contrast ratio numbers.
  - [ ] `Code Connect` readiness badge tells devs immediately which components already map.
  - [ ] `use_figma` write-back toggle stays locked behind `Advanced options` + design-branch gate.
  - [ ] 1-click `Undo Last Token Sync` reverts `brand/design-tokens.json` via git diff cleanly.

---

## 10. Connect Penpot (Open-Source Self-Hosted MCP / REST / Tokens Sync)

*Why collapsed to 3 steps:* Pairs self-hosted `penpot/penpot` `/mcp`, REST API, and localhost-bound Plugin WebSocket into the **exact same** W3C DTCG → `brand/design-tokens.json` + AA contrast gate pipeline as Figma.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Choose `Self-Hosted Penpot` & enter server URL (`https://penpot.tailnet.ts.net` or `http://127.0.0.1:9001`) | Integrations → Design (`Step 1 of 3`) | `Check Server` | `Copy Docker Recipe` | "Open-source design sync over W3C DTCG tokens. Plugin bridge binds strictly to localhost." | Auto-validates HTTPS (except loopback), checks `/api/rpc/command/get-profile` reachability, and pre-locks Plugin WS to `127.0.0.1` | `<= 25 s` |
| **2** | Link Penpot Access Token via Secrets Broker (never plaintext) | Penpot Auth (`Step 2 of 3`) | `Connect & Export Tokens` | `Use Localhost Plugin Only` | "Stored securely in your broker. Natero writes only scratch pages if editing is enabled." | Wraps `shape.name`, `text.content`, `comment.content`, and `token.$description` via `wrapUntrustedEnvelope()` | `<= 35 s` |
| **3** | Preview W3C DTCG diff + AA contrast gate & activate | Verify & Sync (`Step 3 of 3`) | `Enable Penpot Sync` | `Download DTCG JSON` | "Identical token pipeline to Figma — safe to switch tools anytime." | Runs hash check before touching `brand/design-tokens.json` and verifies WCAG AA (`>= 4.5:1`) across Light/Dark themes | `<= 30 s` |

- **Happy Path:** User enters `https://penpot.tailnet.ts.net` → links token via OpenBao → Step 3 imports W3C DTCG JSON, shows clean diff + green `AA Pass · Localhost WS Ready` → `Enable Penpot Sync` completes.
- **Edge Cases:**
  1. **Self-hosted Penpot behind Tailscale Serve HTTPS:** Recognizes `*.ts.net` certs automatically without asking to disable TLS verification.
  2. **Legacy Penpot version without `/mcp` endpoint:** Falls back seamlessly to REST API + DTCG export with info badge `REST Token Mode active`.
  3. **Both Figma and Penpot connected in same project:** Displays single `Source of Truth` radio toggle so agents never flip-flop `brand/design-tokens.json`.
  4. **Air-gapped offline studio (`127.0.0.1:9001`):** Works with zero internet egress; Plugin WS remains strictly loopback.
- **Worst Cases & 1-Click Recovery:**
  1. **Invalid / self-signed / expired TLS certificate:** *Error copy:* `"Penpot's HTTPS certificate couldn't be verified. Natero won't bypass TLS security automatically."` · *1-Click CTA:* `Trust Custom CA File` (opens pinned CA selector) · *Fail-closed:* **Never** sets `rejectUnauthorized: false` globally.
  2. **Penpot server down / wrong port / firewall block:** *Error copy:* `"Couldn't reach Penpot at <url>. Check if the container is running on your tailnet or localhost."` · *1-Click CTA:* `Retry Check` (or `Switch to Offline DTCG File`) · *Fail-closed:* Existing local tokens remain intact.
  3. **Malicious/corrupted DTCG JSON or Plugin WS origin spoof:** *Error copy:* `"Token import rejected: invalid schema or untrusted WebSocket origin."` · *1-Click CTA:* `Inspect Validation Errors` · *Fail-closed:* Schema check (`additionalProperties` / strict JSON) + loopback Origin check reject payload before disk write.
  4. **Penpot token overwrite attempt against `main` library:** *Error copy:* `"Blocked: agents can only write to a scratch branch/page copy, never your main library."` · *1-Click CTA:* `Duplicate to Scratch Page` · *Fail-closed:* Enforces read-only protection on approved library.
- **UX Confusion-Elimination Checklist:**
  - [ ] Clear `"Open-Source · Apache/MPL Ecosystem · Self-Host Ready"` badge alongside Figma.
  - [ ] Explicit `Single Source of Truth` indicator whenever >1 design connector exists.
  - [ ] Custom CA paths, Plugin WS port, and DTCG mapping prefixes stay inside `Advanced options`.
  - [ ] 1-click `Revert Token Sync` restores previous `brand/design-tokens.json`.

---

## 11. Connect Docs & Comms (Notion, Obsidian Vault, Slack / Discord / Telegram)

*Why collapsed to 3 steps:* Reuses `DocsKnowledgePort` and `CommsAdapterPort` with allowlisted channels/folders, strict `draft-only` default (zero autonomous external sends or `@everyone`), and symlink-safe Obsidian guards.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick connector (`Notion`, `Confluence`, `Obsidian`, `Slack`, `Discord`, `Telegram`, `Email Triage`) | Integrations → Docs & Comms (`Step 1 of 3`) | `Connect Tool` | `Browse All` | "Read allowlisted docs/channels and draft replies. Nothing auto-sends externally." | Locks Notion/Confluence to `draft` pages, Slack/Discord/Telegram to pinned allowlist + blocks `@everyone`/`@here`, Email to Drafts-only | `<= 15 s` |
| **2** | Sign in (OAuth/Broker token) OR pick Obsidian vault path + allowlist IDs | Auth & Allowlist (`Step 2 of 3`) | `Test Read Scope` | `Add Channel / Folder` | "Pick the exact channels or folder agents may read. DMs and private vaults stay off-limits." | Obsidian auto-sets `follow_symlinks: false`, denies `.obsidian/**`, `**/*.js`, `**/.env*`, writes only inside `Natero-Exports/` | `<= 30 s` |
| **3** | Confirm 1 redacted read preview + send optional self-test draft | Verify & Activate (`Step 3 of 3`) | `Activate Connector` | `Keep Read-Only` | "External messages are wrapped as untrusted data so chat spam can't hijack agents." | Runs `GET /v1/users/me`, `POST /api/auth.test`, `GET /getMe`, or `fs:stat-directory`; verifies `64 KiB` / `2 MiB` read caps | `<= 15 s` |

- **Happy Path:** User picks `Obsidian` → selects `~/Notes/Work` → Step 3 verifies `follow_symlinks: false`, previews 3 markdown notes, confirms `Natero-Exports/` target → `"Obsidian ready · Read <= 2 MiB/file."` (For Slack: `"Slack ready · 2 allowlisted channels · Zero auto-DMs."`)
- **Edge Cases:**
  1. **Large Notion database / 10 MB Markdown note:** Truncates gracefully at `64 KiB` (Notion) / `2 MiB` (Obsidian) with `Summary truncated` badge instead of flooding context.
  2. **Discord/Slack channel renamed or bot not invited yet:** Displays exact channel name + `"Invite bot to #channel and click Retry"` instruction.
  3. **Bilingual mixed chat threads (EN + ID):** UTF-8 emoji/text preserved intact with zero garbled JSON escaping.
  4. **Telegram polling vs. VPS webhook:** Auto-selects long-polling on Desktop (zero inbound port needed) and tailnet webhook option only on VPS mode.
- **Worst Cases & 1-Click Recovery:**
  1. **Symlink escape inside Obsidian vault (`.obsidian/plugins`, `~/.ssh`, `*.js`):** *Error copy:* `"Blocked: Natero detected a symlink or protected config file inside this vault."` · *1-Click CTA:* `Choose Clean Subfolder` · *Fail-closed:* `follow_symlinks: false` + denylist abort read/write before touching target.
  2. **Prompt injection inside Slack/Discord/Telegram/Email message (`riskScore >= 50`):** *Error copy:* `"Suspicious instructions inside message from <channel/sender> were quarantined."` · *1-Click CTA:* `View Quarantined Text` · *Fail-closed:* Never executes agent actions or forwards secrets from quarantined messages.
  3. **`401` / revoked bot token / `429` Slack/Discord rate limit:** *Error copy:* `"Connection paused (auth expired or rate limited). Drafts stay saved locally."` · *1-Click CTA:* `Reconnect Bot` (or `Wait & Retry`) · *Fail-closed:* Honors `Retry-After` / `X-RateLimit-Reset-After`; zero duplicate posts via `ts`/`Message-ID` dedup.
  4. **Accidental attempt to send external email or `@everyone` blast:** *Error copy:* `"Blocked by safety rule: external emails and mass mentions always require your manual click."` · *1-Click CTA:* `Open Draft to Send Manually` · *Fail-closed:* Saved in Drafts only; zero outbound transmission.
- **UX Confusion-Elimination Checklist:**
  - [ ] Every card clearly labels `Draft Only` / `Allowlisted Read` before login.
  - [ ] Channel/chat allowlist chips let users revoke single channels with 1 `×` click.
  - [ ] Polling intervals, IMAP host ports, and webhook secret rotation live under `Advanced options`.
  - [ ] 1-click `Pause All Outbound Comms` emergency toggle in Settings header.

---

## 12. Connect Tailscale Remote + Android Companion (`.apk`, Zero Public Ports)

*Why collapsed to 3 steps:* Aligns directly with [android-companion-spec.md](./android-companion-spec.md) (`id.web.natero.companion`): **Enable tailnet bridge → Pair via 120 s QR → Biometric unlock & monitor**.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Enable Remote Access & pass automatic `tailscaled` + zero-WAN check | Settings → Remote (`Step 1 of 3`) | `Generate Pairing QR` | `Download Android APK` | "Connects strictly over your private Tailscale tailnet — zero public ports opened." | Probes `tailscaled`, verifies Tailscale Serve HTTPS (`*.ts.net`), confirms Funnel is **OFF**, and displays signed SHA-256 link for `.apk` | `<= 25 s` |
| **2** | Scan ephemeral QR on Android Companion (`S03`) or paste one-time code | Desktop QR + Phone `S03` (`Step 2 of 3`) | `Scan & Pair` (Phone) | `Copy Pairing Code` | "Code expires in 120 seconds and works once. Default role is Read-Only Viewer." | Binds pairing token to device ID + `Tailscale-User-Login` verified via `tailscale whois`; uses `crypto.timingSafeEqual`; stores token in Android Keystore | `<= 35 s` |
| **3** | Confirm Biometric Step-Up lock & live CEO sync check | Phone `S08` / Desktop (`Step 3 of 3`) | `Finish & Open Home` | `Keep Read-Only Mode` | "Approve high-risk actions from your phone with fingerprint or face unlock." | Runs round-trip `seq` terminal stream check, enables TalkBack-safe `48×48 dp` controls, shows green `Connected · *.ts.net` pill | `<= 30 s` |

- **Happy Path:** Desktop shows green `Tailscale Running · Funnel OFF · 0 Public Ports` → generates 120 s QR → Android Companion scans, confirms Keystore + biometric unlock, opens 5-tab hub (`Home`, `CLI`, `Approve`, `Board`, `More`) synced live over `*.ts.net` → Desktop shows `1 Paired Device (Revoke)`.
- **Edge Cases:**
  1. **No phone / demo inspection first:** Android `S04 Read-Only Demo Mode` lets users explore the full UI safely without pairing or Tailscale.
  2. **Phone roaming Wi-Fi → 5G mid-session:** Top pill shifts `Reconnecting` amber → resumes live terminal cleanly from last received `seq` with zero duplicated commands.
  3. **Expired QR code after 120 s:** Single `Refresh QR` regenerates a fresh nonce immediately (old QR invalidated).
  4. **Android Dynamic Font Scale `200%` + Dark Mode:** Layouts scale edge-to-edge (`WindowInsets`) without clipping approval buttons or `count / 500` cap badge.
- **Worst Cases & 1-Click Recovery:**
  1. **`tailscaled` stopped, logged out, or key expired:** *Error copy:* `"Tailscale isn't connected on this device. Natero won't expose a public address as a fallback."` · *1-Click CTA:* `Open Tailscale & Retry` · *Fail-closed:* Binds exclusively to tailnet/loopback (never `0.0.0.0`); cached view switches to read-only `Offline`.
  2. **Tailscale Funnel accidentally enabled (public internet exposure):** *Error copy:* `"Security block: Tailscale Funnel is ON, which exposes your host publicly. Turn it off to pair."` · *1-Click CTA:* `Copy Funnel-Off Command` · *Fail-closed:* **Refuses** to generate pairing QR or serve API while Funnel is active.
  3. **Lost/stolen phone or `viewer` RBAC bypass attempt:** *Error copy:* `"Access denied / Device revoked immediately. All active mobile sessions signed out."` · *1-Click CTA:* `Revoke Device Now` (Desktop) · *Fail-closed:* Server-side RBAC returns `403` on direct mutation POSTs; revoked token fails `401` instantaneously.
  4. **Phone disconnects mid-approval of Turbo/high-risk command:** *Error copy:* `"Connection dropped before approval completed. Nothing was executed."` · *1-Click CTA:* `Check Pending Status` · *Fail-closed:* Lease-based approval expires cleanly; `idempotencyKey` prevents double execution on tap retry.
- **UX Confusion-Elimination Checklist:**
  - [ ] Prominent padlock pill `"Private Tailnet Only · *.ts.net"` on both Desktop and Phone.
  - [ ] Default paired role = `Viewer` (user explicitly promotes to `Operator` w/ biometric lock).
  - [ ] Reverse-proxy headers, ACL tag snippets, and token TTL sliders tucked under `Advanced options`.
  - [ ] Paired device list shows last-seen timestamp + 1-click `Revoke`.

---

## 13. CLI Account Switch / Quota Failover (Multi-Account `0700` Isolated Profiles)

*Why collapsed to 3 steps:* Gives builders using multiple paid/team subscriptions (e.g., personal + work `claude`/`codex`/`agy`) safe `0700`-isolated credential directories and automatic `429`/quota failover — **without** overwriting global `~/.claude` or mixing billing tokens.

| Step | User Action | Screen/Surface | Exact Primary CTA | Secondary CTA | Microcopy / Hint | Auto-Default / Zero-Friction Magic | Time Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | Pick CLI provider (`Claude`, `Codex`, `Antigravity`, `Gemini`, `OpenCode`) & name profile (`Work`, `Personal`) | Settings → Accounts (`Step 1 of 3`) | `Create Isolated Profile` | `Use Current Default` | "Each profile gets its own locked folder (0700) — never overwrites your global CLI login." | Creates `~/.natero/profiles/<provider>/<uuid>` (`0700`); maps provider-specific isolated home/config env vars safely | `<= 10 s` |
| **2** | Sign in inside the isolated profile terminal & set failover priority | Login & Order (`Step 2 of 3`) | `Verify Quota Probe` | `Skip Auto-Failover` | "On quota limits (429), Natero switches to your next account in order — same model family only unless allowed." | Runs non-destructive auth probe; checks `0700` permissions; preserves Anti-Yes-Man diversity rules during failover | `<= 25 s` |
| **3** | Confirm active profile & dry-run failover order | Verify & Activate (`Step 3 of 3`) | `Activate Profile Pool` | `Pause Secondary` | "Primary: Work · Backup: Personal (cooldown 15m). Sessions stay safely isolated." | Saves profile metadata only (zero plaintext tokens in `state.json`); shows cooldown + daily cap bar per account | `<= 10 s` |

- **Happy Path:** User adds `Work` (priority 1) + `Personal` (priority 2) for Claude → both login cleanly in isolated `0700` folders → Step 3 verifies both green + `Diversity Guard Preserved` → when `Work` hits `429`, Natero places `Work` on 15 m cooldown and routes new task to `Personal` with subtle amber toast: `"Switched to Personal (Work quota cooldown: 15m)"`.
- **Edge Cases:**
  1. **Cross-OS permissions (Windows ACL vs. POSIX `0700`):** Linux/macOS enforce `chmod 0700`; Windows applies current-user-only NTFS DACL via `icacls` equivalent.
  2. **All accounts belong to same Org sharing 1 rate-limit bucket:** Shows warning `Both profiles may share org quota` if org metadata matches.
  3. **Existing active session mid-switch:** Never rips auth out from under a running PTY — switches cleanly on **next** task or after graceful checkpoint/restart.
  4. **Duplicate profile label (`Work` twice):** Inline validator prompts unique nickname (`Work-2`).
- **Worst Cases & 1-Click Recovery:**
  1. **All profiles exhausted (`429` / billing cap across entire pool):** *Error copy:* `"All configured <CLI> accounts are at quota limit. Tasks are paused safely with checkpoints saved."` · *1-Click CTA:* `Resume in 15m` (or `Switch Model Family`) · *Fail-closed:* Circuit breaker stops retry storms; never loops infinitely or loses session state.
  2. **Profile directory permissions loosened (`0755` / group-readable):** *Error copy:* `"Profile folder permissions are too open, so Natero paused it to protect your login."` · *1-Click CTA:* `Lock Permissions (0700)` · *Fail-closed:* Refuses to launch CLI with world/group-readable credential directory.
  3. **Expired auth / revoked session (`401`) on backup profile during failover:** *Error copy:* `"Backup account '<name>' needs sign-in again. Failover skipped it safely."` · *1-Click CTA:* `Re-login Profile` · *Fail-closed:* Marks account `Needs Auth`, skips to next healthy profile, never wipes valid `last_session_id`.
  4. **Failover would silently violate Anti-Yes-Man (`authorModelFamily === reviewerModelFamily`):** *Error copy:* `"Blocked automatic fallback because it would assign the same model family as the author."` · *1-Click CTA:* `Choose Different Family` (or `Waive Once`) · *Fail-closed:* Preserves independent review integrity; escalates to Decision Inbox.
- **UX Confusion-Elimination Checklist:**
  - [ ] Every profile row shows status dot (`Ready` / `Cooldown 12m` / `Needs Login`), priority `#`, and `0700 Locked` shield.
  - [ ] Zero billing/API keys displayed anywhere in Natero UI (CLI owns its own isolated login).
  - [ ] Custom cooldown durations, retry jitter, and org-quota grouping live inside `Advanced options`.
  - [ ] 1-click `Pin Account for This Task` overrides automatic failover cleanly.

---

## M3 UI/UX Task Proposals (For Backlog Consolidation)

These concrete UI/UX tasks map directly to the 13 journeys above so M3 delivers the **Max 3 Steps** mandate without bloating scope (aligned with `brand/`, `infra/gitops/`, `docs/reference/enterprise-toolchain.md`, and `docs/reference/qa-design-mcp-integrations.md`):

| Task ID | Proposed Issue Title | Labels | Scope & Key Acceptance Criteria | Effort | Dependencies |
| --- | --- | --- | --- | --- | --- |
| `M3-UX-01` | `feat(ui): ThreeStepSetupShell wizard framework & universal Recovery Card` | `feat`, `area:ui-ux`, `P0-critical` | Reusable `Step 1/2/3 of 3` wizard modal (fixed 1 Primary + 1 Secondary CTA, collapsed `Advanced options`, EN/ID i18n-ready layout, `>= 4.5:1` AA, keyboard nav, fail-closed `ErrorRecoveryCard` with 1-click CTA). | `M` | `brand/design-tokens.json` |
| `M3-UX-02` | `feat(ui): 3-step First-Run Onboarding & Multi-Wing CEO Setup wizards` | `feat`, `area:ui-ux`, `P0-critical` | Implement Journeys 1 & 2 (`Choose Folder` → `Team/Wings + CLI` → `Launch Lead/CEO`) with live CLI dots, `realpathSync` overlap check, `$HOME` refusal, non-Git snapshot indicator, and corrupt-state recovery mode. | `L` | `M3-UX-01`, `state/store.cjs` |
| `M3-UX-03` | `feat(ui): Atomic Theme, Accessibility & Alacritty Sync wizard` | `feat`, `area:ui-ux`, `P1-high` | Implement Journey 3 with live ANSI Light/Dark preview (`adaptAnsiForTheme`), `Quiet Focus` toggle, AA contrast gate, 10 s `Undo` toast, GPU-loss Solid fallback banner, and Alacritty TOML sync fix. | `M` | `M3-UX-01`, `brand/tokens.css` |
| `M3-UX-04` | `feat(ui): Zero-Read Secrets Broker & CLI Account Profile Pool wizards` | `feat`, `area:ui-ux`, `security`, `P0-critical` | Implement Journeys 5 & 13: raw-key paste blocker, masked redacted probe, `libsecret`-missing warning, `0700` isolated profile creator, cooldown badges, and diversity-preserving failover guard. | `L` | `M3-UX-01`, `secret-broker.cjs`, `cli/runtime.cjs` |
| `M3-UX-05` | `feat(ui): Guided GitOps (K3s/Argo CD) & Observability (OTel/Sentry) setup cards` | `feat`, `area:ui-ux`, `P2-medium` | Implement Journeys 4 & 6: copyable `infra/gitops/` bootstrap checklist, `<PIN_...>` detector, Kyverno `Audit`/`Enforce` badge, synthetic secret-canary redaction probe, and `Copy git revert` action. | `M` | `M3-UX-01`, `infra/gitops/README.md` |
| `M3-UX-06` | `feat(ui): 3-step Tracker, QA/Browser & Loophole Audit connector wizards` | `feat`, `area:ui-ux`, `area:jira-qa`, `P1-high` | Implement Journeys 7 & 8 with `Untrusted Data Wrapped` pills, quarantined prompt-injection inspector, stale-SHA / `test.skip` fail card, and trace-redaction verification gate. | `L` | `M3-UX-01`, `M3-QA-01`, `M3-QA-04`, `M3-QA-05` |
| `M3-UX-07` | `feat(ui): 3-step Figma MCP, Penpot & Docs/Comms connector wizards` | `feat`, `area:ui-ux`, `area:mcp`, `P1-high` | Implement Journeys 9, 10 & 11: side-by-side color diff + AA blocker, `Single Source of Truth` toggle, TLS custom-CA selector, Obsidian symlink blocker, and `Draft Only` global kill switch. | `L` | `M3-UX-01`, `M3-DES-01`, `M3-DES-02`, `M3-COM-01`, `M3-COM-02` |
| `M3-UX-08` | `feat(ui): Tailscale + Android Companion 3-step QR pairing flow` | `feat`, `area:tailscale`, `security`, `P1-high` | Implement Journey 12: `tailscaled` + Funnel-OFF hard gate, 120 s single-use QR, default `Viewer` RBAC badge, device revoke list, and signed `.apk` SHA-256 display matching `android-companion-spec.md`. | `M` | `M3-UX-01`, `android-companion-spec.md` |
| `M3-UX-09` | `test(ux): Automated 3-step budget, empty-state & fail-closed recovery E2E` | `test`, `area:ui-ux`, `P1-high` | Playwright checks asserting every wizard renders `<= 3` steps, exposes 1 Primary + `<= 1` Secondary CTA, passes `axe-core` WCAG 2.1 AA, and recovers cleanly from mocked `401`/`429`/TLS/corrupt-state/injection failures. | `M` | `M3-UX-01`–`M3-UX-08` |
