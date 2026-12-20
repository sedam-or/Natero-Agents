# Contributing to Natero

Thanks for helping improve **Natero** — *Less Building, More Shipping.*

Every contribution submitted to this repository is governed by the
[Apache License, Version 2.0](LICENSE) (Section 5: Submission of Contributions)
and our [Code of Conduct](CODE_OF_CONDUCT.md).

## Branching & Commit Workflow

- **Environment separation (`dev` → `staging` → `main`):**
  - Branch off **`dev`** with short-lived names (`feat/<topic>`, `fix/<topic>`,
    `chore/<topic>`, `docs/<topic>`, `security/<topic>`).
  - Daily changes, documentation improvements, and incremental changelog updates
    stay strictly in **`dev`** and **`staging`**.
  - **`main`** is reserved exclusively for **major, meaningful releases** with
    curated human-readable changelogs (never push routine minor edits straight to `main`).
- **Conventional Commits:** Prefix commit messages and PR titles with a type:
  - `feat:` new user-facing capability
  - `fix:` bug fix
  - `security:` security hardening or vulnerability fix
  - `refactor:` behavior-preserving code restructuring
  - `docs:` documentation updates
  - `ci:` workflow or tooling changes
  - `chore:` maintenance and dependency updates
  - Append `!` (or add a `BREAKING CHANGE:` footer) for breaking changes.

## Local Verification Before Opening a PR

From the repository root:

```bash
# Type-check & build desktop renderer
cd desktop && npm ci && npx tsc --noEmit && npm run build:renderer

# Syntax-check Electron main/preload/MCP scripts
node -c desktop/electron/main.cjs desktop/electron/preload.cjs desktop/electron/natero-mcp.cjs

# Compile-check Python helpers
python3 -m py_compile desktop/electron/pty-host.py desktop/electron/natero-ctl

# Run repo verification scripts (when present)
node scripts/rebrand-audit.mjs
node scripts/verify-install-scripts.mjs
```

## Pull Request Checklist

- Keep changes focused and minimal; avoid mixing unrelated refactors with features.
- Never commit secrets, `.env` files, tokens, personal paths, build artifacts, or
  installers (`*.AppImage`, `*.exe`, `*.dmg`, `desktop/dist*`, `desktop/node_modules`).
- Preserve security invariants:
  - `BrowserWindow` stays `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`.
  - No plaintext secrets in `state.json` or project `.agents/mcp_config.json`.
  - Parameterized process spawns only (`shell: false`).
  - Keep `window.nateroAPI` clean (do not reintroduce legacy aliases).
- Update `docs/` when user-facing behavior or configuration changes.
- Never reintroduce internal ADRs, infra manifests, private brand assets, personal names/emails, or local home paths into this public repository (`scripts/public-boundary-audit.mjs` enforces this in CI).
- Verify light and dark themes remain WCAG 2.1 AA compliant (`>= 4.5:1` for normal text).

## Reporting Security Issues

Do **not** open a public issue for security vulnerabilities. Follow
[SECURITY.md](SECURITY.md) instead.

## Brand & Forks

Apache-2.0 grants broad freedom to modify and redistribute code, while the Natero
name, logo, and mascot remain covered by [TRADEMARK.md](TRADEMARK.md).
