# Changelog

All notable changes to **Natero** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Cross-platform PTY backend and Windows (`.exe`) / macOS (`.dmg`) release builds.
- Multi-workspace-per-project studio orchestration and 2D/3D office views.
- Jira QA requirement verification and loophole auditing workflows.

## [0.1.0] - 2026-12-20

### Added

- **Sandboxed Inline Browser** (`Browser` tab, `Ctrl+6`, Electron
  `WebContentsView` with `partition: 'persist:natero-browser'`, `sandbox: true`,
  `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`,
  `allowRunningInsecureContent: false`, and `webviewTag: false`). Includes
  frosted glass navigation controls, quick-preview chips (`localhost:3000`,
  `localhost:5173`, `localhost:8080`, `natero.web.id`), external link action,
  error banner, and automatic detachment when hidden or behind modals/tabs.
- **Open IDE** topbar button (`ide:detect` and `ide:open` IPC handlers) with
  auto-detection for **VS Code (`code`), Cursor (`cursor`), VSCodium (`codium`),
  Windsurf (`windsurf`), Zed (`zed`), and Antigravity (`antigravity`)**,
  remembering the user's preferred IDE in `localStorage['natero-default-ide']`.

### Changed

- Adopted dynamic **Semantic Versioning** for desktop releases and bumped
  `desktop/package.json` and `desktop/electron/natero-mcp.cjs`
  (`serverInfo.version`) from `0.0.1` to **`0.1.0`**.

### Security

- Enforced strict `http:` / `https:` URL allowlist on inline browser navigation,
  redirects, and window-open handling (rejecting `file:`, `javascript:`,
  `data:`, `chrome:`, and control characters) plus `verifySenderFrame` checks on
  all browser and IDE IPC handlers.
- Enforced strict `IDE_CATALOG` allowlist, parameterized `shell: false` spawns,
  and fail-closed `workspace_path` validation for `ide:open`.

## [0.0.1] - 2026-12-20

### Added

- Apache License 2.0 (`LICENSE`), `NOTICE`, `TRADEMARK.md`, `CONTRIBUTING.md`,
  `SECURITY.md` (48h / 7d / 90d CVD SLA), `CODE_OF_CONDUCT.md` (Contributor
  Covenant v2.1), and `AGENTS.md`.
- Single-source WCAG 2.1 AA design tokens (`brand/design-tokens.json`), static
  website scaffold for `natero.web.id` (`website/`), and Diátaxis documentation
  baseline (`docs/`).
- Rootless Docker + Tailscale self-hosting blueprint (`infra/`) with zero public
  ports and VPS hardening runbook.
- GitHub CI/CD gates, supply-chain audit scripts (`scripts/`), `CODEOWNERS`,
  issue/PR templates, and `renovate.json`.
- Pre-task git checkpoint helper and daily delegation cap (`500`/day default,
  80% warning) for default Turbo Mode containment.
- Quiet Focus Mode toggle in the Natero mascot companion widget.

### Changed

- Full rebrand from Melviro to **Natero** (`sedam-or/Natero-Agents`,
  `id.web.natero.desktop`, `window.nateroAPI`, `NATERO_*` env vars, `.natero/`,
  `natero-mcp.cjs`, `natero-ctl`, and Natero geometric `N` + owl-fin bot assets).
- Light Glassmorphism, Obsidian Dark, semantic, and light ANSI palette tokens
  updated to meet WCAG 2.1 AA contrast ratios and `prefers-reduced-motion`.
- State directory standardized to `$XDG_DATA_HOME/natero` on Linux (with
  one-time non-destructive migration) and `app.getPath('userData')` on
  Windows/macOS.

### Security

- Replaced static shared orchestration token with ephemeral per-agent scoped
  tokens checked via `crypto.timingSafeEqual`; stopped writing plaintext tokens
  into `<workspace>/.agents/mcp_config.json`.
- Hardened `ctlServer` with strict room isolation (no fallback to `rooms[0]`),
  `Host` allowlist, `1 MiB` body cap, and malformed-URI rejection; removed the
  `<15s` `/mcp/hello` wildcard match.
- Hardened child process env construction with protected-key precedence and a
  strict denylist (`LD_*`, `DYLD_*`, `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`,
  `NATERO_*`, `MELVIRO_*`, `AGENTSROOM_*`, `PATH`, `HOME`).
- Hardened `BrowserWindow` (`sandbox: true`, `contextIsolation: true`,
  `nodeIntegration: false`, `webSecurity: true`), strict CSP, blocked
  navigation/popups, and IPC sender validation.
- Hardened `state.json` persistence with atomic temp writes, `fsync`, rolling
  `.bak` backups, and non-destructive `.corrupt.<ts>` preservation.
- Failed closed when `workspace_path` is missing (no silent `$HOME` fallback).

### Fixed

- Corrected swapped arguments in `openAlacritty` `prepareMcpForAgent` call,
  ensured `RUNTIME_DIR` exists, awaited PTY stop before launch, and tracked
  external Alacritty PID to avoid dual-process session locks.
- Fixed `ensureGitInfoExclude` for git worktree/submodule `.git` files via
  `git rev-parse --git-path info/exclude`.
- Switched `agyLogFile` scanning to incremental byte-offset reading and stopped
  clearing `last_session_id` unless an explicit resume error is matched.
- Added `5 MB` cap to `importTextFile`.
