---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
status: "reference"
applies_to: ["windows-exe", "m5", "desktop-ux", "conpty", "packaging", "qa"]
---

# Reference: Windows `.exe` Enterprise Engineering & UX Blueprint

Authoritative, evidence-backed engineering and UI/UX specification to elevate **Natero** Windows builds (`Natero.Setup.<version>.exe` and `Natero.<version>.exe`) from fragile POSIX-first packaging to **production-grade, enterprise-grade Windows 11 desktop quality**.

Every defect, file path, line number, timing figure, and visual finding in this document was verified directly against **`v0.4.1`** (`1d065cb` / `3ba4cdd`) inside the clean disposable **`Natero-Win11-QA`** VMware virtual machine (**Windows 11 Pro `NT 10.0.26300.0`, `1024×768` viewport**) and live source inspection—zero assumptions.

## 1. Executive Summary

While `v0.4.1` fixed the `1024×768` header button clipping (`Open Project Folder`), removed the duplicate mascot, normalized `SHA256SUMS` asset names (`checksumFilenameMismatch: false`), and introduced `desktop/electron/platform/os-profile.cjs`, **live Windows 11 execution exposes severe functional blockers and poor native UX**:

- **Hard P0 functional blocker:** Opening any project auto-starts `Lead`, which attempts to spawn **`/bin/bash`** (`desktop/electron/main.cjs:1380`), immediately failing with `CLI binary "/bin/bash" not found or not executable`. Even if switched to PowerShell, `main.cjs:1724` bypasses `desktop/electron/pty/adapter.cjs` and launches POSIX `python3 pty-host.py`.
- **Portable cold-start failure:** `Natero.0.4.1.exe` (NSIS self-extractor) takes **>20 seconds** to unpack into `%TEMP%` with zero splash/progress feedback; the QA 20s startup poll timed out (`overallPass: false`) while 4 `Natero.exe` processes emerged immediately after deadline during teardown.
- **Unacceptable native Win11 chrome & density:** Legacy `#FFFFFF` Win32 titlebar clashes violently over Dark Mode, stacks a double `Natero` header, downscales `build/icon.png` without `build/icon.ico`, leaves a thick default grey scrollbar rail, and consumes **>53%** of a `720px`-tall usable viewport before showing project cards.

## 2. Live VMware QA Evidence (`v0.4.1` on Windows 11 Pro)

Executed inside `Natero-Win11-QA` using `scripts/qa/windows-vmware/run-win-qa.ps1 -WorkDir C:\qa041 -Version 0.4.1 -AliveSeconds 18 -SkipUninstall` against official **`v0.4.1`** release binaries.

### 2.1 Quantitative `qa-report.json` Results

| Check | Status | Observed Evidence |
| --- | --- | --- |
| `checksumSetup` | **PASS** | `SHA256SUMS` matched `Natero.Setup.0.4.1.exe` (`checksumFilenameMismatch: false`) |
| `checksumPortable` | **PASS** | `ok: true`, `checksumFilenameMismatch: false`, digest `29f8bb85...940b` |
| `nsisInstall` | **PASS** | `exitCode: 0`, installed to `%LOCALAPPDATA%\Programs\Natero\Natero.exe`, `DisplayName: "Natero 0.4.1"`, `DisplayVersion: "0.4.1"`, `/currentuser` |
| `installedStability` | **PASS** | `aliveSeconds: 18`, `memoryMB: 318.9`, `orphanCount: 0`, `crashEvents: 0` |
| `portableStability` | **FAIL** | `"Natero process did not appear within 20s startup poll"`, warning `"Portable had 4 process(es) alive 3s after CloseMainWindow; force-stopping."` |
| `overallPass` | **FAIL** | Failed exclusively on portable cold-start latency & late process spawn race |

> **Clock & environment note:** Guest clock displayed `1/1/2070` inside `Natero-Win11-QA` because the offline NIC (`ethernet0.startConnected = "FALSE"`) prevents NTP resync after earlier VM initialization. `rtc.startTime = "0"` was already removed from the `.vmx` template; QA harness updates should explicitly reset guest RTC before timestamp-sensitive assertions.

### 2.2 Verified Fixes vs. Live Defects (Screenshot & Runtime Audit)

| Surface | Status in `v0.4.1` | Exact Observed Defect or Fix |
| --- | --- | --- |
| Project Menu `Open Project Folder` CTA | **FIXED** | Fully visible and unclipped at `1024×768`; `Ctrl+O` badge hides via `@media (max-width: 1120px)`. |
| Hero mascot | **FIXED** | Single mascot renders cleanly in Project Menu hero strip. |
| `SHA256SUMS` dot-vs-space names | **FIXED** | Both `.exe` digests pass with `checksumFilenameMismatch: false`. |
| **Workspace auto-start terminal** | **BROKEN (P0)** | Renders red banner `CLI binary "/bin/bash" not found or not executable` (`● failed`) immediately upon opening `Documents`. |
| **Dark Mode titlebar chrome** | **BROKEN (P1)** | Blazing `#FFFFFF` legacy Win32 caption bar sits directly above deep `#070D1D` obsidian canvas. |
| **Double header & vertical waste** | **BROKEN (P1)** | Win32 caption (`32px`) + app header (`68px`) + hero mascot (`70px`) + onboarding banner (`165px`) + CLI strip (`48px`) = **`~383px` (`>53%` of usable height)**; `Projects` card actions (`6`, `1h ago`, `+ Agents`, `Open →`) are half-clipped below the fold. |
| **Duplicate `0 ready` signaling** | **BROKEN (P2)** | `WindowsOnboardingBanner` says `No local AI CLIs detected yet (0 ready)`; 12px below it, another full-width strip repeats `Local Agent CLIs 0 ready`. Step 1 wraps to 2 lines while steps 2–3 stay 1 line. |
| **Misleading `shell` badges** | **BROKEN (P2)** | Project card & sidebar show `shell` / `bash` on Windows even though no native PowerShell/ConPTY backend is wired. |
| **Narrow `1024×768` sidebar cards** | **BROKEN (P2)** | Status pill (`failed`/`idle`) wraps onto its own line, pushing action icons onto a 3rd row (~108px per card; only ~4.5 agents visible). Filter placeholder truncates to `Filter agents, roles, CLIs... (`. |
| **Cramped Workspace top toolbar** | **BROKEN (P2)** | Top tab bar has unused space past `Browser`, yet the mascot + 8 unlabelled tiny icon buttons wrap to a 2nd row (`~42px` lost; violates Fitts's Law & recognition-over-recall). |
| **Taskbar & titlebar icon quality** | **BROKEN (P2)** | Single `build/icon.png` downscaled by Win32 yields mismatched square padding/dark border at `16px` and `32px`. |
| **Default Chromium scrollbar** | **BROKEN (P3)** | Thick, high-contrast grey/white classic rail renders on right edge in both Light and Dark themes because scrollbar thumb/track colors and `scrollbar-color` are unstyled. |
| **Portable cold-start UX** | **BROKEN (P1)** | >20s silent extraction into `%TEMP%` with zero splash/progress UI encourages double-clicks, compounded by missing `requestSingleInstanceLock()`. |

## 3. Verified Source-Level Defects (`v0.4.1` Code Audit)

Every item below maps to verified lines in the current repository:

| ID | Location | Exact Defect | Severity |
| --- | --- | --- | --- |
| `SRC-01` | `desktop/electron/main.cjs:1380`, `main.cjs:455` | Default shell hardcoded to `bash` / `'/bin/bash'` instead of `pwsh.exe` / `powershell.exe` on `win32`. | **P0** |
| `SRC-02` | `desktop/electron/main.cjs:1724`, `desktop/package.json` | Spawns POSIX `python3 pty-host.py` directly (fallback `'/usr/bin/python3'`), bypassing `desktop/electron/pty/adapter.cjs`; `node-pty` is absent from `dependencies`/`optionalDependencies`. | **P0** |
| `SRC-03` | `desktop/electron/pty/adapter.cjs:95-115` | `node-pty` wrapper lacks an idempotent `isKilled` / `hasExited` guard around `term.kill()`, risking double-free `STATUS_HEAP_CORRUPTION` (`0xc0000374`) on concurrent teardown in Windows ConPTY. | **P0** |
| `SRC-04` | `desktop/electron/main.cjs:2852-2868` | Missing `titleBarStyle: 'hidden'`, `titleBarOverlay`, `backgroundMaterial: 'mica'`, `nativeTheme` sync, `app.setAppUserModelId('id.web.natero.desktop')`, `app.requestSingleInstanceLock()`, and `crashReporter`. Hardcodes `backgroundColor: '#eef4ff'` (white flash on Dark theme launch) and `build/icon.png` (no `.ico`). | **P1** |
| `SRC-05` | `desktop/electron/main.cjs:3002-3011` | External terminal popout hardcodes `alacritty`; no `wt.exe` (Windows Terminal) or PowerShell popout support. | **P1** |
| `SRC-06` | `desktop/electron/natero-ctl:54-75`, `desktop/package.json:58-62` | Windows Named Pipe branch uses `open(sock_path, 'r+b', buffering=0)` + `pipe.read()` without `ERROR_PIPE_BUSY` (`WaitNamedPipeW`) retry or length-bounded reading. Missing `natero-ctl.cmd` / `.py` shim in `asarUnpack` and `PATHEXT`. | **P1** |
| `SRC-07` | `desktop/electron/cli/runtime.cjs:59-83` | `buildSshCommand` unconditionally passes Unix-only `ControlMaster=auto`, `ControlPersist=10m`, and `cd '...' && exec ${SHELL:-/bin/bash} -l`, which fail on native Windows OpenSSH. | **P1** |
| `SRC-08` | `desktop/package.json:78-105` | Missing `build/icon.ico` (`16/24/32/48/64/256px`), `win.requestedExecutionLevel: 'asInvoker'`, `win.publisherName`, `nsis.installerIcon`, `nsis.uninstallerIcon`, `nsis.deleteAppDataOnUninstall: false`, `nsis.createDesktopShortcut: true`, `nsis.shortcutName`, and `nsis.differentialPackage`. No Authenticode signing step wired. | **P1** |
| `SRC-09` | `desktop/src/components/RealTerminalPane.tsx:150-198` | Hardcodes `'IBM Plex Mono', 'JetBrains Mono'` instead of `var(--font-mono)` (`Cascadia Mono`/`Consolas` on Win11), omits `windowsMode: true` for ConPTY reflow, and lacks `Ctrl+V` / right-click paste ergonomics expected by Windows users. | **P2** |
| `SRC-10` | `desktop/src/components/WindowsOnboardingBanner.tsx:54-66` | Renders passive checklist text only—no one-click copyable `winget`/`npm` install commands, no WSL2 distro detection, and duplicates the `0 ready` state shown right below it. | **P2** |
| `SRC-11` | `desktop/src/styles.css:3683-3701` | Defines `::-webkit-scrollbar` width only—omits styled thumb/track/hover colors and `scrollbar-color`, causing stark classic grey/white rails inside Dark Mode. | **P3** |
| `SRC-12` | `desktop/electron/main.cjs:2852-2860` | Always opens at `1460×920` without clamping to `screen.getPrimaryDisplay().workAreaSize` or persisting window bounds/maximized state. | **P2** |

## 4. Primary-Source Research & Scrapling Verification

Primary documentation was retrieved directly via **Scrapling (`0.5.4`)** and cross-checked with official search references. Only HTTP 200 non-gated sources with real body content are cited as verified.

| Source | Method & Status | Key Verified Engineering Fact |
| --- | --- | --- |
| [MicrosoftDocs/Console-Docs — Creating a Pseudoconsole session](https://raw.githubusercontent.com/MicrosoftDocs/Console-Docs/main/docs/creating-a-pseudoconsole-session.md) | Scrapling HTTP `200` (`14,365` bytes) | ConPTY is Windows' official pseudoconsole host replacing legacy console UI for character-mode apps; requires proper pipe lifecycle & teardown. |
| [microsoft/node-pty README](https://raw.githubusercontent.com/microsoft/node-pty/main/README.md) | Scrapling HTTP `200` | `node-pty` dropped `winpty` completely; **ConPTY on Windows 10 1809+ (build 18309+)** is the sole supported Windows backend for `xterm.js`. |
| [MicrosoftDocs/win32 — Job Objects](https://raw.githubusercontent.com/MicrosoftDocs/win32/docs/desktop-src/ProcThread/job-objects.md) | Scrapling HTTP `200` (`12,047` bytes) | Job objects manage process groups as a unit; pairing with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` enforces kernel-guaranteed orphan cleanup even after abrupt supervisor death. |
| [MicrosoftDocs/win32 — AppUserModelIDs](https://raw.githubusercontent.com/MicrosoftDocs/win32/docs/desktop-src/shell/appids.md) | Scrapling HTTP `200` (`21,493` bytes) | Explicit AUMIDs bind processes, shortcuts, taskbar buttons, jump lists, and toast notifications into a single identity. |
| [MicrosoftDocs/win32 — High DPI Desktop Development](https://raw.githubusercontent.com/MicrosoftDocs/win32/docs/desktop-src/hidpi/high-dpi-desktop-application-development-on-windows.md) | Scrapling HTTP `200` (`24,676` bytes) | Applications must handle dynamic per-monitor scale changes (`100%–400%`) without bitmap blur or clipped layouts. |
| [MicrosoftDocs/win32 — Named Pipes](https://raw.githubusercontent.com/MicrosoftDocs/win32/docs/desktop-src/ipc/named-pipes.md) | Scrapling HTTP `200` (`2,544` bytes) | Named pipes support duplex local IPC subject to Windows ACLs and explicit instance/buffer handling. |
| [MicrosoftDocs/windows-dev-docs — Mica material](https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/design/style/mica.md) | Scrapling HTTP `200` (`10,021` bytes) | Mica samples the desktop wallpaper **once** for performance, provides opaque focus hierarchy in Light/Dark themes, and suits long-lived desktop apps. |
| [Electron — Custom Title Bar](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/custom-title-bar.md) | Scrapling HTTP `200` (`7,656` bytes) | `titleBarStyle: 'hidden'` + `titleBarOverlay` preserves native Windows snap layouts, caption buttons, and drag regions. |
| [Electron — Windows Taskbar](https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/windows-taskbar.md) | Scrapling HTTP `200` (`8,581` bytes) | Documents JumpLists, thumbnail toolbars, icon overlays, and taskbar progress APIs requiring valid `AppUserModelId`. |
| [Electron — Performance](https://www.electronjs.org/docs/latest/tutorial/performance) | Scrapling HTTP `200` | Disable unused default menus (`Menu.setApplicationMenu(null)`), avoid synchronous main-thread stalls, offload CPU work. |
| [SignPath Foundation — OSS Terms](https://signpath.org/terms) | Scrapling HTTP `200` (`13,679` bytes) | Free OSS HSM code signing requires OSI-approved license (Apache-2.0 qualifies), zero proprietary components, active maintenance, and documented reproducible public builds. |
| [electron-builder — NSIS & Windows docs](https://www.electron.build/docs/nsis) | Scrapling HTTP `200` (`37,431` bytes) | Unicode enabled by default (`8192`-byte strings), customizable `oneClick: false`, `perMachine: false`, icons, shortcuts, and quoted path handling. |

## 5. Real-World Authorities & Engineering Paradigm Synthesis

Every Windows engineering decision in Natero M5 is explicitly anchored to proven industry authorities rather than ad-hoc styling preferences:

| Authority / Source | Core Paradigm | Concrete Natero Windows `.exe` Invariant |
| --- | --- | --- |
| **Raymond Chen** (*The Old New Thing*, Microsoft) | Respect Windows shell contracts, taskbar grouping, AppUserModelID, High-DPI, installer hygiene, and never fight the OS window manager. | Set `app.setAppUserModelId('id.web.natero.desktop')`, ship multi-res `icon.ico` (`16/24/32/48/64/256px`), honor `titleBarOverlay` (keeps Win11 Snap Layouts intact), never hijack user shortcuts or wipe `%APPDATA%` on uninstall. |
| **Mark Russinovich, David Solomon & Alex Ionescu** (*Windows Internals*) | Kernel-enforced process lifecycle via Job Objects (`EJOB`) and creation-time assignment (`PROC_THREAD_ATTRIBUTE_JOB_LIST`). | Bind spawned ConPTY / CLI helper trees to a Job Object configured with **`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`** so abrupt Electron crashes or Task Manager kills leave **zero** orphaned `conhost.exe` or agent sub-processes. |
| **Microsoft Fluent 2 / Windows 11 Design** | Purposeful hierarchy: **`32px` standard title bar**, **Mica** single-sample backdrop, **`Segoe UI Variable`** optical text/display ramps, subtle surface elevation, `>= 4.5:1` contrast. | Fuse caption strip into Natero header (`titleBarOverlay` with transparent `#00000000` color + dynamic `symbolColor` on `nativeTheme` toggle), use `Segoe UI Variable Text` + `Cascadia Mono`, eliminate the double header. |
| **Don Norman** (*The Design of Everyday Things*) | Clear affordances, signifiers, immediate feedback, and closing the Gulfs of Execution & Evaluation. | Never display `shell`/`bash` badges if no shell backend works on Windows; replace passive onboarding text with executable `winget`/WSL2 actions and honest live status indicators; show a native splash/progress cue for portable startup. |
| **Alan Cooper** (*About Face: Interaction Design*) | Goal-directed desktop UX, persistent window memory, zero modal nag loops, respect power users and keyboard workflows. | Persist window bounds + maximized state clamped to `workAreaSize`; support `Ctrl+V` / right-click paste in `xterm.js`; keep `Projects` above the fold at `1024×768`. |
| **Jakob Nielsen** (*10 Usability Heuristics*, NN/g) | Visibility of system status (#1), Match real world (#2), Consistency & standards (#4), Error prevention (#5), Recognition rather than recall (#6), Minimalist design (#8). | Remove duplicate `0 ready` banner; label or tooltip every workspace toolbar action (`>= 32×32px` hit area); use `PowerShell` / `WSL2` terminology on Windows; fail gracefully with actionable remediation instead of `/bin/bash` red crash bars. |
| **Casey Muratori & Mike Acton** (*Performance / Data-Oriented Design*) | Respect machine reality and frame-time budgets (`<16.67ms` UI frames); eliminate bloat and silent stalls. | Eliminate >20s silent portable unpack lag (prioritize **NSIS installed** as primary download + lightweight bootstrapper or explicit progress splash); keep Mica single-sample; batch PTY chunks cleanly and disable unused default Electron menus. |
| **John Ousterhout** (*A Philosophy of Software Design*) | **Deep modules** — simple interfaces hiding complex OS differences. | Unify `main.cjs` behind the existing `desktop/electron/pty/adapter.cjs` deep module (`spawnSession`, `write`, `resize`, `kill`) + `os-profile.cjs`, eliminating scattered `platform === 'win32'` branches and POSIX leaks. |
| **Jerome Saltzer & Michael Schroeder (1975), Ross Anderson, NIST SP 800-218 (SSDF)** | Least privilege, economy of mechanism, safe defaults, auditable supply chain. | Enforce `requestedExecutionLevel: 'asInvoker'` (never require admin), ACL-scoped current-user Named Pipes, strict `idempotency`/single-kill state guard (`0xc0000374` prevention), `SignPath.io` HSM Authenticode + Cosign keyless + SLSA L3, and `sandbox: true` / `shell: false`. |

## 6. Target Architecture & Detailed Engineering Specs (`M5-WIN-01` .. `M5-WIN-06`)

### 6.1 `M5-WIN-01`: Native Win11 Window Chrome, `icon.ico`, `AppUserModelId` & Single-Instance

- Generate committed **`desktop/build/icon.ico`** containing crisp PNG/BMP layers at **`16×16`, `24×24`, `32×32`, `48×48`, `64×64`, and `256×256`** px (transparent margin normalized so taskbar & `16px` titlebar show zero ugly border halo).
- In `desktop/electron/main.cjs`:
  - Call `app.setAppUserModelId('id.web.natero.desktop')` on `win32` **before** `app.whenReady()`.
  - Enforce `app.requestSingleInstanceLock()`; on `second-instance`, restore and focus `mainWindow` (stops duplicate windows during portable extraction / double-click).
  - Call `Menu.setApplicationMenu(null)` on `win32`/`linux` when no native menu is used.
  - Enable `crashReporter.start({ uploadToServer: false })` locally for diagnostic minidump capture on native `0xc0000374` faults.
  - Compute initial `isDark` from persisted user setting / `nativeTheme.shouldUseDarkColors` and set `BrowserWindow` options dynamically:
    - `backgroundColor: isDark ? '#070d1d' : '#eef4ff'` (zero white flash!)
    - On `win32`: `titleBarStyle: 'hidden'`, `backgroundMaterial: 'mica'`, `titleBarOverlay: { color: '#00000000', symbolColor: isDark ? '#f8fafc' : '#0f172a', height: 36 }`.
    - Clamp initial `width`/`height` to `screen.getPrimaryDisplay().workAreaSize` and persist/restore `windowBounds` + `isMaximized` atomically.
  - Expose IPC handler `theme:syncNative` to call `mainWindow.setTitleBarOverlay({ symbolColor })` and sync `nativeTheme.themeSource` instantaneously on Light/Dark toggle.
  - Add `-webkit-app-region: drag` to top bar and `-webkit-app-region: no-drag` to all interactive controls.

### 6.2 `M5-WIN-02`: Native ConPTY (`node-pty`), Idempotent Teardown (`0xc0000374`), & Win32 Job Object

- Add `node-pty` to `desktop/package.json` (`optionalDependencies` or platform-guarded `dependencies`) rebuilt strictly against Electron's exact Node ABI via `@electron/rebuild` in the `windows-latest` CI job.
- Refactor `desktop/electron/main.cjs:1724` to route **ALL** platforms through `desktop/electron/pty/adapter.cjs` (delete direct `pty-host.py` spawn bypass).
- Harden `desktop/electron/pty/adapter.cjs` against `STATUS_HEAP_CORRUPTION` (`0xc0000374`):
  - Track per-session `{ exited: boolean, killing: boolean, disposed: boolean }`.
  - Make `kill()` **strictly idempotent** (single-shot; never call `term.kill()` twice or after `onExit`).
  - Dispose all `node-pty` sessions **synchronously before** `before-quit` destroys window/V8 `napi_env`, detaching data/exit listeners first.
- Default Windows shell resolution (`desktop/electron/main.cjs:455, 1380`): probe `pwsh.exe` → `powershell.exe` → `wsl.exe` → `cmd.exe` (never fall back to `'/bin/bash'` on `win32`!).
- Attach spawned Windows terminal/agent helper processes to a **Win32 Job Object** configured with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` (via lightweight native helper or `node-addon-api` module / verified teardown supervisor) so even forced parent termination leaves **0** orphans.
- Wire `RealTerminalPane.tsx` to `windowsMode: osProfile.id === 'win32'`, CSS `var(--font-mono)` (`Cascadia Mono`/`Consolas` on Win11), `Ctrl+V` / right-click paste, and safe `Ctrl+C` (copy when text selected, `SIGINT` when no selection).

### 6.3 `M5-WIN-03`: Windows `natero-ctl` Shim, Named Pipe Resilience, `wt.exe` Popout & Win32 OpenSSH

- Add `desktop/electron/natero-ctl.cmd` and include both `natero-ctl.cmd` + `natero-ctl.py` (or standalone Node `natero-ctl.cjs` launcher invoked via Electron/Node so **zero Python install is required on Windows!**) in `desktop/package.json` `asarUnpack`.
- Replace raw `open(sock_path, 'r+b')` pipe read in `natero-ctl` with bounded `Content-Length` HTTP/1.1 framing + exponential retry on `ERROR_PIPE_BUSY` (`231`) + clean timeout, verified against `\\.\pipe\natero-<hash>-<pid>`.
- Replace `alacritty`-only external popout (`main.cjs:3002-3011`) with OS-aware adapter: `wt.exe` (Windows Terminal with tab title & profile color scheme) → `pwsh.exe` → `powershell.exe` on `win32`; keep `alacritty` on Linux.
- Update `desktop/electron/cli/runtime.cjs:59-83` (`buildSshCommand`) to omit Unix-only `ControlMaster=auto` / `ControlPersist=10m` and replace `exec ${SHELL:-/bin/bash} -l` cleanly when `platform === 'win32'` (native Windows OpenSSH compatibility).

### 6.4 `M5-WIN-04`: Compact Fluent 2 Density, `1024×768` Layout, Scrollbars & Actionable Onboarding

- **Single unified top chrome (`36px`–`44px`):** Fuse caption strip with Natero logo, workspace indicator, and Light/Dark toggle on `win32`—**recovering ~36–48px** vertically.
- **Deduplicate `0 ready` state & compact onboarding:** Fold `WindowsOnboardingBanner` into a single **collapsible, high-signal 1-row quickstart card** with equal-height action pills, **1-click copy/run `winget` / `npm` install snippets**, and **auto-detected WSL2 distros** (`wsl.exe -l -q`). Target total above-the-fold chrome **`<= 240px`** at `1024×768` so at least **1 full row of `Projects` cards + action buttons** is completely visible with zero scrolling!
- **Workspace `1024×768` polish:**
  - Inline status dot + single-row agent card actions (`~68px` height → 7+ agents visible simultaneously).
  - Un-truncate sidebar search placeholder (`Filter agents...`).
  - Consolidate top toolbar onto **1 clean row** with visible labels/tooltips and **`>= 32×32px`** hit targets.
  - Display honest backend chip (`pwsh`, `powershell`, `wsl`, `conpty`) on Windows instead of hardcoded `bash`.
- **Styled Windows scrollbars** across both Light and Dark themes (`scrollbar-width: thin`, `scrollbar-color`, `::-webkit-scrollbar-thumb` translucent glass matching active theme—zero stark grey/white rail).

### 6.5 `M5-WIN-05`: Enterprise NSIS Packaging, Fast Startup & SignPath Authenticode

- Update `desktop/package.json` `build.win` and `build.nsis`:
  - `win.icon: "build/icon.ico"`
  - `win.requestedExecutionLevel: "asInvoker"`
  - `win.publisherName: "Natero"`
  - `nsis.installerIcon: "build/icon.ico"`
  - `nsis.uninstallerIcon: "build/icon.ico"`
  - `nsis.deleteAppDataOnUninstall: false` (preserve user projects/settings across upgrades!)
  - `nsis.createDesktopShortcut: true`, `nsis.createStartMenuShortcut: true`, `nsis.shortcutName: "Natero"`
  - `nsis.differentialPackage: true` (blockmap delta updates)
- **Fix portable cold-start regression:**
  - Promote **`Natero.Setup.<version>.exe` (NSIS per-user installer)** as the **primary recommended Windows download** in README and release notes (cold start `<2s` vs `>20s` portable self-extraction).
  - For portable `Natero.<version>.exe`, evaluate `nsis` `unpackDirName` persistence or splash progress indicator so cold start gives instant `<1s` feedback and stays well below the QA SLA.
- Wire **SignPath.io OSS** Authenticode signing in `.github/workflows/release-pipeline.yml` **before** generating `SHA256SUMS`, Cosign keyless signatures, and SLSA L3 attestations (keeping zero `.pfx` files in Git/Secrets; see [Windows Authenticode Evaluation](./windows-authenticode-evaluation.md)).

### 6.6 `M5-WIN-06`: Dual-Layer QA Gate (`windows-latest` CI + Disposable Win11 VMware)

- Extend `scripts/qa/windows-vmware/run-win-qa.ps1` with:
  - Guest clock sanity check (`2024 <= Year <= 2030` warning).
  - Explicit **portable unpack measurement** (separate `unpackSeconds` from `aliveSeconds`, enforce `<= 15s` SLA for installed and honest configurable SLA + splash verification for portable).
  - **Functional ConPTY smoke test** inside installed `Natero.exe` (open workspace, verify **zero** `/bin/bash` error, spawn `pwsh`/`powershell`, echo sentinel string, verify `natero-ctl.cmd` Named Pipe round-trip, close cleanly, assert `0` `conhost.exe` orphans).
  - **Dark + Light screenshot capture** at `1024×768` and `1280×720` (`125%` DPI).
  - `Get-AuthenticodeSignature` check (assert `Status -eq 'Valid'` once SignPath is active).
- Add automated `node-pty` ConPTY ABI rebuild + unit/smoke execution on GitHub Actions **`windows-latest`** runner in `pr-gate.yml` / `release-pipeline.yml`.

## 7. Comprehensive QA Test Matrix (Happy Path → Edge → Worst Case)

| ID | Tier | Scenario | Expected Production-Grade Behavior |
| --- | --- | --- | --- |
| `WIN-QA-01` | Happy | Silent per-user install `Natero.Setup.x.y.z.exe /S` without admin | `exitCode: 0`, `%LOCALAPPDATA%\Programs\Natero\Natero.exe` created, Uninstall registry key valid, Start/Desktop shortcuts crisp `icon.ico`. |
| `WIN-QA-02` | Happy | First launch on clean Win11 Light & Dark system theme | Zero white/black flash, Mica backdrop active, `titleBarOverlay` `symbolColor` matches theme, `Projects` card visible above fold at `1024×768`. |
| `WIN-QA-03` | Happy | Open project folder on Windows with 0 external AI CLIs | Auto-launches `pwsh.exe` or `powershell.exe` over ConPTY (`node-pty`); zero `/bin/bash` errors; interactive typing, ANSI colors, resize, copy/paste work. |
| `WIN-QA-04` | Happy | Run `natero-ctl agents list` inside Natero Windows terminal | Resolves `natero-ctl.cmd` without Python installed, communicates over `\\.\pipe\natero-*`, returns JSON roster in `<200ms`. |
| `WIN-QA-05` | Happy | External terminal popout on Windows 11 | Detects and opens `wt.exe` (Windows Terminal) at project `cwd` with Natero env injected (falls back to `pwsh.exe`). |
| `WIN-QA-06` | Edge | Switch Light ↔ Dark theme live while terminals run | `titleBarOverlay.symbolColor`, Mica tint, scrollbar colors, and `xterm.js` ANSI contrast update synchronously with zero flicker. |
| `WIN-QA-07` | Edge | Drag window across `100%` (laptop) ↔ `150%` (4K) DPI monitors | Text stays crisp (`Segoe UI Variable`, `Cascadia Mono`), `icon.ico` picks matching resolution, `xterm.js` recalculates cols/rows cleanly. |
| `WIN-QA-08` | Edge | Project path with spaces, Unicode, or `>200` chars (`C:\Users\Budi Santoso\Proyek Demo 🚀`) | Parameterized spawn (`shell: false`) & quoted NSIS/ConPTY paths launch without splitting or truncation. |
| `WIN-QA-09` | Edge | Double-click `Natero.exe` or `Natero.x.y.z.exe` rapidly 3 times | `requestSingleInstanceLock()` focuses the single existing window; zero duplicate state writers or overlapping tray icons. |
| `WIN-QA-10` | Edge | Concurrent `natero-ctl` calls from 4 agents over Named Pipe | `ERROR_PIPE_BUSY` retry succeeds cleanly; bounded `Content-Length` reads return intact JSON with zero hang. |
| `WIN-QA-11` | Edge | Upgrade `0.4.x` → `0.5.0` and uninstall/reinstall | `%APPDATA%\natero` preserved (`deleteAppDataOnUninstall: false`); `state.json` and agent sessions survive untouched. |
| `WIN-QA-12` | Worst | Rapidly close terminal tab & quit app while ConPTY streams output | Idempotent `kill()` guard prevents `0xc0000374` (`STATUS_HEAP_CORRUPTION`); zero crash events in Event Log (`1000/1001/1026`). |
| `WIN-QA-13` | Worst | Force-kill `Natero.exe` via `taskkill /F` / Task Manager | Win32 Job Object (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`) terminates all child `conhost.exe` & agent CLIs immediately (`0` orphans). |
| `WIN-QA-14` | Worst | Windows machine with **no Python**, **no Git Bash**, **no `wt.exe`**, **no internet** | App launches, uses bundled Node `natero-ctl.cmd` + native `powershell.exe` + `node-pty` ConPTY; shows offline-friendly onboarding. |
| `WIN-QA-15` | Worst | Native Windows OpenSSH target with host key prompt or bad port | `buildSshCommand` omits unsupported Unix `ControlMaster`; fails closed with typed error (no silent hang or shell injection). |
| `WIN-QA-16` | Worst | Portable `Natero.<ver>.exe` cold start on slow VM disk | Displays instant splash/progress feedback; single instance locked; closes cleanly leaving zero stray `%TEMP%` orphan processes. |
| `WIN-QA-17` | Worst | Corrupted `state.json` or non-UTF8 output on Windows CP1252 locale | Atomic `.bak` recovery preserves prior state without wiping to empty; ConPTY forces UTF-8 (`chcp 65001` / VT) cleanly. |

## 8. Milestone `M5` Execution Sequence & Exit Criteria

1. **`M5-WIN-01`** — Native Win11 Chrome, `icon.ico`, `AppUserModelId`, `requestSingleInstanceLock`, dark startup & window bounds persistence.
2. **`M5-WIN-02`** — Native ConPTY (`node-pty` ABI rebuild), single-kill `0xc0000374` guard, PowerShell default shell & Win32 Job Object orphan protection.
3. **`M5-WIN-03`** — Zero-Python `natero-ctl.cmd` Named Pipe client (`ERROR_PIPE_BUSY` retry), `wt.exe` popout & Win32 OpenSSH parity.
4. **`M5-WIN-04`** — Compact Fluent 2 `1024×768` density overhaul, unified toolbar, styled scrollbars, honest OS chips & `winget`/WSL2 onboarding.
5. **`M5-WIN-05`** — Enterprise NSIS installer flags, portable cold-start UX fix & SignPath.io OSS Authenticode wiring.
6. **`M5-WIN-06`** — Upgraded `run-win-qa.ps1` ConPTY/DPI/Dark-Light suite + `windows-latest` CI smoke gate.

**Release Gate for Windows `.exe` (`M5` exit):** `overallPass: true` inside clean disposable **`Natero-Win11-QA`**, `0` Event Log crashes (`1000/1001/1026`), `0` orphaned processes after both normal close and `taskkill /F`, visual screenshot review passing both Light and Dark themes at `1024×768`, and `SHA256SUMS` + Cosign keyless + SLSA L3 green (plus `Get-AuthenticodeSignature` once SignPath grant is active).

## 9. Related Documents

- [Windows 11 VMware Unattended QA Standard](../how-to/windows-vmware-qa-standard.md)
- [Windows Authenticode Signing Evaluation](./windows-authenticode-evaluation.md)
- [Max 3-Step User Journeys](./three-step-user-journeys.md)
