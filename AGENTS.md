# AGENTS.md — Rules for AI Agents Working in Natero

Natero (`sedam-or/Natero-Agents`, Apache-2.0, `natero.web.id`) — **Less Building, More Shipping.**

## Architecture & Scope

- `desktop/electron/`: Electron main (`main.cjs`), preload (`preload.cjs`), POSIX PTY host (`pty-host.py`), MCP server (`natero-mcp.cjs`), CLI helper (`natero-ctl`).
- `desktop/src/`: React 19 + TypeScript + Vite renderer (`window.nateroAPI` only).
- `desktop/build/` & `desktop/public/`: Compiled runtime icon/logo/mascot PNGs (Blender source generator lives in private `sedam-or/natero-internal`).
- `brand/`: Single source of truth for public WCAG 2.1 AA UI tokens (`design-tokens.json`, `tokens.css`; logo/guideline masters live in private `sedam-or/natero-internal`).
- `docs/`: Diátaxis docs with YAML frontmatter.
- `infra/`: Sanitized rootless Docker + Tailscale VPS configs (zero public ports, zero real IPs/ports).
- `.github/` & `scripts/`: CI/CD workflows and supply-chain/rebrand/public-boundary audit scripts.
- Excluded (never commit or reintroduce): `website/`, `brand/logo/`, `brand/BRAND_GUIDELINES.md`, `**/render_natero.py`, `docs/explanation/business-*.md`, `docs/how-to/design-partner-*.md`, `app/`, `*.AppImage`, `desktop/node_modules/`, `desktop/dist*`, `.agentsroom/`, `.melviro/`, `.natero/`.

## Naming & Rebrand Invariants

- Use **Natero** / `natero` / `NATERO_*` / `window.nateroAPI` / `.natero/` everywhere in runtime code, UI, docs, and env vars.
- Do **not** introduce `agentsroom` or `melviro` references outside explicit one-time migration paths or denylists.
- Keep `desktop/src/utils/terminalTheme.ts` (`adaptAnsiForTheme`, `splitTrailingIncompleteEsc`) intact for light-glass ANSI contrast.

## Security & Reliability Invariants

- **Never** weaken `BrowserWindow` hardening (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, CSP, navigation/window-open denial).
- **Never** commit secrets, tokens, passwords, private keys, or `.env` files.
- **Never** write plaintext orchestration tokens into workspace `.agents/mcp_config.json`.
- **Never** let agent `env_vars` override protected keys (`LD_*`, `DYLD_*`, `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`, `NATERO_*`, `PATH`, `HOME`).
- Always use parameterized spawns (`shell: false`), validate IPC sender/inputs, and fail closed if `workspace_path` is missing (never fall back to `$HOME`).
- Keep `state.json` writes atomic (`tmp` + `fsync` + `renameSync` + rolling `.bak`); never swallow JSON parse errors into an empty state.
- Preserve **Turbo Mode** compensating controls (pre-task git checkpoint, daily delegation cap) unless explicitly directed by the maintainer.
- All code is **Apache-2.0**; keep `LICENSE`, `NOTICE`, and `TRADEMARK.md` consistent.

## Verification Commands

Run the checks relevant to every file you modify before finishing:

```bash
# TypeScript & renderer build
cd desktop && npx tsc --noEmit && npm run build:renderer

# Electron JS syntax
node -c desktop/electron/main.cjs desktop/electron/preload.cjs desktop/electron/natero-mcp.cjs

# Python syntax
python3 -m py_compile desktop/electron/pty-host.py desktop/electron/natero-ctl

# Audit scripts (if present)
node scripts/rebrand-audit.mjs && node scripts/verify-install-scripts.mjs
```

## Git & Style Conventions

- Use **Conventional Commits** (`feat:`, `fix:`, `security:`, `refactor:`, `docs:`, `ci:`, `chore:`).
- Keep edits minimal, typed, and scoped to your assigned directory; do not touch sibling agents' files.
- Never silently swallow errors with bare `catch {}` blocks—log or return typed `{ ok: false, error }` envelopes.
- Maintain WCAG 2.1 AA contrast (`>= 4.5:1` for readable text) and respect `prefers-reduced-motion`.
