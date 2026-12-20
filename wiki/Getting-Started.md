# Getting Started

## 1. Download Signed Binaries

Grab the latest release from [GitHub Releases](https://github.com/sedam-or/Natero-Agents/releases/latest):

- **Linux (`x64`):** `Natero-<version>-x86_64.AppImage`
- **Windows (`x64`):** `Natero.Setup.<version>.exe` (installer) or `Natero.<version>.exe` (portable)
- **macOS (`arm64` / `x64`):** `Natero-<version>-arm64.dmg` / `Natero-<version>.dmg`

## 2. Verify Integrity & Signature (SHA-256 + Cosign)

```bash
sha256sum -c SHA256SUMS
cosign verify-blob \
  --bundle SHA256SUMS.sigstore.json \
  SHA256SUMS \
  --certificate-identity-regexp "https://github.com/sedam-or/Natero-Agents/" \
  --certificate-oidc-issuer "https://token.actions.githubusercontent.com"
```

## 3. Launch From Source (Development)

```bash
git clone https://github.com/sedam-or/Natero-Agents.git
cd Natero-Agents/desktop
npm ci --ignore-scripts
npx tsc --noEmit
npm run test:coverage
npm run build:renderer
npm start
```

## 4. First Multi-Agent Workspace

1. Pick or create a project workspace directory (Natero fails closed if missing — never falls back to `$HOME`).
2. Add your agents (e.g., `Lead`, `Backend`, `QA`) and assign CLI runtimes (`antigravity`, `claude`, `codex`, `opencode`, etc.).
3. Open `Live CLI` — Natero injects native MCP tools over a private `0600` Unix Domain Socket (or Windows Named Pipe) with ephemeral per-agent tokens and auto-resumes prior sessions.
4. Use `Browser` (`Ctrl+6`) for sandboxed local preview or `Open IDE` to launch VS Code / Cursor / VSCodium / Windsurf / Zed / Antigravity IDE.
