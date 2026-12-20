---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
status: "canonical"
applies_to: ["android-direct-apk", "android-play-aab", "remote-web"]
---

# Natero Android Companion — Enterprise UI, Menu, User Journey & Compliance Specification

> **Architectural Invariant:** Natero Desktop is 100% standalone and local-first. **Self-Hosted VPS Mode** is strictly optional; the Android Companion (`id.web.natero.companion`) is a thin Capacitor client bundling static `desktop/remote-web` assets (zero remote JS execution) that connects **only** over a user's private Tailscale tailnet (`*.ts.net`). Zero data is collected, sold, or sent to Natero servers.

---

## 1. Visual Design System & Ergonomics

- **Palette & Surfaces:** Shares `brand/design-tokens.json` — default **Bright Glassmorphism (Light)** (`#F6F8FC` canvas, translucent frosted cards, crisp `#0F172A` text `>= 4.5:1` contrast) plus **Obsidian Dark** (`#0B1020`), auto-following OS theme with manual override in Settings.
- **Typography:** System UI sans (`Inter` fallback) with `>= 14sp` body, `>= 12sp` metadata labels, tabular numerals for counters/timestamps, and monospace (`JetBrains Mono` / `Roboto Mono`) with `adaptAnsiForTheme()` for readable Light-mode terminals.
- **Accessibility (WCAG 2.1 AA + Android TalkBack):**
  - Minimum interactive hit target **`48 × 48 dp`**.
  - Respects `prefers-reduced-motion` and Android Animator Duration Scale (`Quiet Focus` mode disables idle mascot bounce/glow).
  - Full `contentDescription` / semantic roles, live-region announcements for approvals/alerts, Dynamic Font Scale up to `200%` without clipping or horizontal overflow.
  - Edge-to-edge layout (`WindowInsets` system bars + IME keyboard inset handling).

---

## 2. Information Architecture & Menu Map

```mermaid
flowchart TD
    Boot["App Launch (Splash < 800ms)"] --> Gate{"Paired Host Exists?"}
    Gate -- No --> S01["S01 Welcome & Mode Picker"]
    S01 --> S04["S04 Read-Only Demo Mode"]
    S01 --> S02["S02 Tailscale Status Gate"]
    S02 --> S03["S03 QR / Manual Pairing"]
    S03 --> Hub["Main Shell (5 Bottom Tabs)"]
    Gate -- Yes --> Unlock{"Network & Keystore OK?"}
    Unlock -- Yes --> Hub
    Unlock -- Offline --> S14["S14 Offline Banner + Cached Read-Only View"]
    S14 --> Hub
    Hub --> T1["Tab 1: Home (S05 CEO Hub & Projects)"]
    Hub --> T2["Tab 2: Live CLI (S07 Terminal + S06 Workspace Rail)"]
    Hub --> T3["Tab 3: Approvals (S08 Biometric Gate & Delegation)"]
    Hub --> T4["Tab 4: Board (S10 Backlog / Jira QA / Loopholes)"]
    Hub --> T5["Tab 5: More (S11 Office, S12 Alerts, S13 Settings/Security)"]
```

### Persistent Chrome

- **Top App Bar (56 dp):**
  - Left: Active Project selector chip (opens Project & Workspace Bottom Sheet) + compact Tailscale connection pill (`Connected · *.ts.net` green / `Reconnecting` amber / `Offline` red / `Demo` slate).
  - Right: Pending approval badge button (jumps to Tab 3), Alerts bell (opens `S12`), and overflow menu (`Refresh`, `Reconnect Tailscale`, `Toggle Light/Dark`, `Lock Session`).
- **Bottom Navigation Bar (64 dp + gesture inset, 5 destinations, max 1-word labels):**
  1. **Home** — Single CEO Copilot chat, Executive Digest, active agents summary, quick actions.
  2. **CLI** — Live terminal stream (`@xterm/xterm`), agent switcher drawer, mobile IME accessory toolbar.
  3. **Approve** — Pending CEO handoffs, Turbo Mode high-risk prompts, daily cap status (`count / 500`), badge counter.
  4. **Board** — Kanban Backlog, Jira Req→Code evidence cards, Test Case runner status, Loophole Auditor findings.
  5. **More** — 2D/3D Virtual Office mini-view, Memory browser (read-only/gated), Diagnostics, Security Vault, Privacy & Legal, About/Version.

---

## 3. Complete Screen Inventory (`S01`–`S14`)

| ID | Screen Name | Purpose | Primary Actions | Empty / Error / Loading States |
| --- | --- | --- | --- | --- |
| `S01` | **Welcome & Mode Picker** | Zero-friction first launch | `Pair Self-Hosted VPS`, `Try Read-Only Demo Mode`, `How Self-Hosting Works` | Clear disclaimer that desktop is standalone and VPS is optional |
| `S02` | **Tailscale Status Gate** | Detects `com.tailscale.ipn` via targeted `<queries>` | `Open Tailscale`, `Re-check Connectivity`, `Advanced: CGNAT Dev Toggle` | Actionable guide if Tailscale missing or VPN tunnel inactive |
| `S03` | **QR / Manual Pairing** | Pairs phone with VPS bridge using ephemeral challenge | `Scan QR Code` (runtime `CAMERA`), `Paste Pairing Code`, `Verify Fingerprint` | Blocks non-`*.ts.net` hosts; shows expired-QR / clock-skew errors |
| `S04` | **Read-Only Demo Mode** | Instant offline evaluation (and Play Store reviewer access) | Explore mocked CEO, CLI stream, Board, Approvals (writes blocked with toast) | Banner: `Demo Mode — Simulated Local Data`; `Exit Demo` action |
| `S05` | **Project & CEO Copilot Hub** | Single executive entry point (`Less Building, More Shipping.`) | Send prompt to CEO (biometric step-up), view Executive Digest, switch project | Skeleton shimmer on cold fetch; `Degraded Diversity` amber badge if single-CLI |
| `S06` | **Multi-Workspace & Agent Rail** | Side sheet / drawer listing Workspaces & Agents | Filter (`All`, `Live`, `Idle`, `Blocked`), switch active agent, inspect role | Shows agent provider, model, session ID (`Resumed` pill), cap usage |
| `S07` | **Live Terminal (`CLI`)** | Full-viewport ANSI terminal with zero dropped lines | Read live stream, pinch/zoom font size, tap mobile IME keys (`Esc`, `Tab`, `Ctrl+C`, `↑`, `↓`, `Enter`, `Paste`), toggle input lock | `seq` gap-free reconnect banner; `PTY stays alive on server` reassurance |
| `S08` | **Approval & Biometric Gate Sheet** | Human-in-the-loop gate for Turbo/destructive/handoff actions | `Approve Once` (triggers `BiometricPrompt`), `Reject`, `Inspect Full Diff/Command` | Displays risk level, workspace path, checkpoint ref, daily cap counter |
| `S09` | **Agent Detail & Delegation Timeline** | Deep inspection of one agent's actions and context | View recent logs, delegation chain (`from → to`), token budget bar, `Stop Agent` (biometric) | Warning at `>=80%` token/delegation budget; `429 Cap Reached` guidance |
| `S10` | **Backlog, Jira QA & Loophole Board** | Mobile view of Kanban, Jira req→code evidence, and audits | Filter by severity/status, inspect file/symbol/test proof, comment/approve move | Untrusted Jira text rendered in read-only sandboxed card (no auto-exec) |
| `S11` | **Virtual Office Mini-View** | Live lightweight team status visualization | Tap role tile to jump to `S09`, switch to 2D Isometric SVG fallback | Automatically falls back to 2D SVG on low-RAM / `webglcontextlost` |
| `S12` | **Alerts & Notifications Inbox** | Unified queue for approvals, failures, budget alerts | Mark read, jump to target screen, mute category | Optional `POST_NOTIFICATIONS`; zero third-party push relays in `direct` |
| `S13` | **Settings, Security Vault & Legal** | Manage paired hosts, Keystore tokens, theme, diagnostics | `Test Connection`, `Rotate/Unpair Host`, `Panic Lock / Wipe Keys`, `Theme`, `Quiet Focus`, `Privacy Policy`, `Open Source Licenses` | Shows app version, flavor (`direct` vs `play`), SHA-256 fingerprint |
| `S14` | **Offline & Recovery Overlay** | Graceful degradation when tailnet drops | `Retry Now`, `Open Tailscale`, `View Last Cached Snapshot` | Never crashes, never silently drops queued approval drafts |

### Mobile Terminal Input Safety (`S07`)

- **Default Read-Only Lock:** Terminal opens in scroll/inspect mode so accidental thumb taps never inject keystrokes into a live Turbo CLI.
- **Explicit Unlock (`Unlock Input`):** Unlocks keyboard + IME toolbar only after confirming valid 15-minute write token (`BiometricPrompt` step-up). Auto-locks after 15 minutes or when backgrounded > 60 seconds.
- **No Clipboard Auto-Send:** Pasting inserts text into a preview bar before submission so untrusted URLs/newlines cannot execute silently.

---

## 4. End-to-End User Journeys (`UJ-01`–`UJ-10`)

### `UJ-01` — First-Time Install → Tailscale Check → QR Pairing (Happy Path)

1. User installs `Natero Companion` (direct `.apk` or Play `.aab`) → `S01 Welcome`.
2. Taps `Pair Self-Hosted VPS` → `S02` checks `com.tailscale.ipn` installation and probes tailnet reachability.
3. User runs pairing command on VPS (`natero-remote pair`) → displays one-time QR containing `wss://<host>.ts.net/...` + ephemeral challenge + TLS fingerprint pin.
4. `S03` requests runtime `CAMERA` permission → scans QR → validates `^([a-z0-9-]+\.)+[a-z0-9-]+\.ts\.net$` regex and pinned fingerprint → exchanges challenge for pairing token stored inside **Android Keystore (`AES-256-GCM`, StrongBox/TEE)**.
5. App lands on `S05 CEO Copilot Hub` showing live projects and Tailscale pill `Connected`.

### `UJ-02` — Play Store Reviewer / New User Without VPS (Happy Path)

1. User taps `Try Read-Only Demo Mode` on `S01` → enters `S04` immediately (zero account, zero network call, zero permissions).
2. Reviews mocked CEO Hub, Live CLI ANSI stream, Approval sheet, Backlog/Jira QA evidence, and 2D Office status.
3. Any mutating action displays: `"Demo Mode is read-only. Pair your self-hosted Natero VPS to execute actions."`

### `UJ-03` — Morning Executive Check-In & CEO Delegation (Happy Path)

1. User opens app → `S05` displays overnight Executive Digest (tasks completed, open PRs, Jira gaps, delegation count `42 / 500`).
2. User types prompt to CEO → taps `Send` → **`BiometricPrompt` (`BIOMETRIC_STRONG | DEVICE_CREDENTIAL`)** authorizes a 15-minute write token.
3. CEO delegates to Backend & QA agents → user switches to `CLI` tab (`S07`) and watches live ANSI output stream with `Resumed` session indicator.

### `UJ-04` — Approving a Cross-Workspace Handoff / Turbo Action (Happy Path)

1. Approval badge increments on Tab 3 (`Approve`).
2. User opens `S08`, inspects source workspace, target workspace, exact command/diff, and automatic pre-task git checkpoint ref.
3. User taps `Approve Once` → completes `BiometricPrompt` → signed approval sent with `Idempotency-Key` header (prevents double execution on flaky mobile networks).

### `UJ-05` — Mobile Network Switch (Wi-Fi → 5G → Tunnel Drop) (Degraded / Edge Case)

1. WebSocket disconnects while user reads `S07`.
2. App retains rendered scrollback, displays amber `Reconnecting (seq #1482)…` pill, and uses exponential backoff with jitter (`0.5s → 1s → 2s → 5s → 15s max`).
3. Server PTY **never** terminates on client disconnect. Upon reconnect, client sends `lastSeq=1482` and replays missing frames with zero duplication or gaps.

### `UJ-06` — Adversarial Host / MITM / Non-`*.ts.net` QR Code (Worst Case)

1. QR code or manual URL points to `http://185.137.122.67:8080`, `https://evil.example`, `javascript:...`, or a mismatched TLS cert.
2. App fails closed immediately: `usesCleartextTraffic=false`, `allowMixedContent=false`, strict `*.ts.net` hostname regex + certificate check blocks request before transmitting any token.
3. Security event logged locally in `S13 Diagnostics` (zero secret logged).

### `UJ-07` — Expired Write Token, Biometric Cancel or Lockout (Worst Case)

1. User backgrounds app > 15 min → write token expires.
2. Tapping `Approve` or `Unlock Input` prompts `BiometricPrompt`.
3. If user cancels or hits OS biometric lockout, **zero** write requests are dispatched; read-only monitoring stays intact; user can fall back to device PIN/pattern only as permitted by `DEVICE_CREDENTIAL`, or re-pair from `S13`.

### `UJ-08` — Daily Delegation Cap (`429`) or Corrupt Server State (`503`) (Worst Case)

1. Server returns `429 Too Many Requests` (`500 / 500` delegations reached) or `503 Service Unavailable` (corrupt `state.json` locked read-only).
2. App displays a clear blocking banner explaining the exact cause, preserves user draft text, hides destructive buttons, and provides safe recovery steps (`Review Cap in Desktop/VPS` or `Restore .bak Snapshot`).

### `UJ-09` — App Killed by OS Mid-Approval / Duplicate Tap (Edge Case)

1. User double-taps `Approve Once` or OS kills app before HTTP response returns.
2. Client generates a UUIDv4 `Idempotency-Key` before dispatch and persists pending key briefly in encrypted state.
3. On relaunch, client queries approval status before retrying so the command executes **at most once**.

### `UJ-10` — Direct `.apk` ↔ Google Play `.aab` Migration (Edge Case)

1. User previously sideloaded `direct` `.apk` (direct signing key) and switches to Google Play `.aab` (Play App Signing key).
2. Android rejects in-place upgrade due to signature mismatch.
3. Release notes and `S13 About` clearly explain: unpair/export nothing (keys are hardware-bound anyway), uninstall old flavor, install new flavor, and re-pair via QR in `< 30 seconds`.

---

## 5. Production-Grade & Enterprise Compliance Checklist

| Standard / Policy | Control Required for Android Companion | Milestone / Issue |
| --- | --- | --- |
| **OWASP MASVS v2 — STORAGE** | Hardware-backed Android Keystore (`AES-256-GCM`); `android:allowBackup="false"`; exclude secrets from Auto Backup / D2D transfer | `#40` |
| **OWASP MASVS v2 — CRYPTO** | TLS 1.3 only, `usesCleartextTraffic=false`, zero hardcoded keys/IVs, `SecureRandom` nonces | `#40` |
| **OWASP MASVS v2 — AUTH** | `BiometricPrompt` (`BIOMETRIC_STRONG \| DEVICE_CREDENTIAL`) `CryptoObject`-bound step-up for all writes | `#40` |
| **OWASP MASVS v2 — NETWORK** | `network_security_config.xml` system CAs only, strict `*.ts.net` host allowlist, zero mixed content | `#40` |
| **OWASP MASVS v2 — PLATFORM** | `webContentsDebuggingEnabled=false` in release, JS bridge strictly allowlisted, zero `addJavascriptInterface` untrusted exposure, `FLAG_SECURE` option on `S08`/`S13` | `#39`, `#40` |
| **OWASP MASVS v2 — CODE/RESILIENCE** | R8/ProGuard minify+shrink, zero remote JS download, deterministic reproducible build, SBOM (`CycloneDX`), `SHA256SUMS`, Cosign signature, SLSA L3 provenance | `#42` |
| **Google Play 2026 Policy** | `compileSdk = 36`, `targetSdk = 36` (Android 16), `minSdk = 26`, **16 KB ELF page-size alignment**, no `REQUEST_INSTALL_PACKAGES` in `play` flavor, no `QUERY_ALL_PACKAGES` (targeted `<queries>` for `com.tailscale.ipn`), Data Safety = zero collected / zero shared, IARC rating, live `https://natero.web.id/privacy.html`, `>=12` opted-in testers (target 15–20) for 14 consecutive days | `#39`, `#42`, `#43` |
| **F-Droid Readiness (`direct`)** | Zero GMS/Firebase/proprietary SDK blobs in `direct` flavor; reproducible Gradle verification | `#42` |
| **GDPR & UU PDP No. 27/2022** | Data minimization (zero telemetry, zero cloud relay), transparent privacy policy, local-first wipe/unpair (`Right to Erasure` instant local key zeroization) | `#43` |
| **WCAG 2.1 AA** | `>= 4.5:1` contrast (Light & Dark), `>= 48dp` hit targets, TalkBack labels, `200%` font scale, reduced motion | `#41` |

---

## 6. Performance & Reliability SLOs

- **Cold Start (to interactive `S05` / `S04`):** `< 1.8 s` p95 on mid-range ARM64 device.
- **Frame Rate:** `60 fps` steady during terminal scroll; zero ANRs (`0%` target, `< 0.47%` Play Vital threshold).
- **Crash-Free Sessions:** `>= 99.9%`.
- **Artifact Size Budget:** `direct` `arm64-v8a` `.apk` `<= 18 MB`; `play` `.aab` download `<= 15 MB`.
- **Battery:** Zero background polling loops or persistent foreground service in v1 (foreground WebSocket closes cleanly after OS background grace window).
