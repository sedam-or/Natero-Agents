# Troubleshooting & Self-Healing Doctor Runbook

Natero `v2.2.0` includes an interactive **Doctor** diagnostics engine (`desktop/electron/diagnostics/doctor-engine.cjs`) accessible from the top bar **Doctor** button, `natero-ctl doctor`, and MCP tool `natero_doctor`.

## 1. One-Command Self-Diagnosis

From any AI harness or terminal inside Natero:

```bash
natero-ctl doctor
```

Or ask any connected AI agent (Antigravity, CommandCode, OpenCode, Claude Code):

> "Call `natero_doctor` and inspect any warnings. If a fix is needed, call `natero_fix_tool` in dry-run mode and show me the exact commands before applying."

## 2. Built-In Remediation IDs (`REM-*`)

All remediations default to **dry-run** (`apply: false`) and require explicit human approval before executing any shell or filesystem write.

| Remediation ID | Root Cause Detected | Safe Fix Performed |
| --- | --- | --- |
| `REM-NODE-OMNIROUTE` | Default `/usr/bin/node` is `< 22.22.2`, causing OmniRoute v3+ startup crash | Detects compatible Node (`>= 22.22.2`) in `/usr/sbin/node`, NVM, `fnm`, or Volta and prints the exact wrapper/PATH export |
| `REM-CMD-MCP-SYNC` | Workspace lacks `.commandcode/mcp.json` or has stale tool schemas | Regenerates scoped `.commandcode/mcp.json` matching `.natero/agents.json` with zero secrets |
| `REM-ROUTER-COMBO-INIT` | `http://127.0.0.1:20128/v1` unreachable or missing combo preset | Generates secret-free OpenCode/CommandCode router config (`combo-zdr-workhorse`) referencing `${OMNIROUTE_API_KEY}` |
| `REM-OBSIDIAN-EXCLUDE` | `.worktrees/` or `.natero/vault/*.conflict.md` missing from `.git/info/exclude` | Appends clean local exclude rules without polluting tracked `.gitignore` |

## 3. Common Platform Issues & Deterministic Fixes

### OmniRoute Fails with `SyntaxError` or `Unsupported Node version`

1. Run `natero-ctl doctor` and check the `node-compat` row.
2. Start OmniRoute explicitly with the compatible binary resolved by Natero (for example `/usr/sbin/node` or `~/.nvm/versions/node/v22.23.2/bin/node`).
3. Verify loopback health:

```bash
curl -s http://127.0.0.1:20128/v1/models | head -c 200
```

### Agent Refuses to Fail Over to Freebuff (`EXHAUSTED_ALL`)

This is **intentional security behavior**. Private `Tier-A` and `Tier-S` agents are forbidden from downgrading onto non-ZDR `Tier-C` routes.

- Add a second `Tier-A` ZDR route (for example `opencode` or `claude`) to the agent's failover chain in **Studio**, OR
- Reclassify the agent to `Tier-C` **only** if it works exclusively on public non-sensitive content.

### Obsidian Vault Shows `PATH_BLOCKED` or `SYMLINK_ESCAPE`

- Point the vault path to a folder inside your workspace (default `.natero/vault`), never inside `.obsidian/`.
- Replace symlinks targeting outside the vault root with direct local copies.

### Windows `.exe` Named Pipe Busy (`ERROR_PIPE_BUSY`)

`natero-ctl.cjs` automatically retries `EBUSY` / `ERROR_PIPE_BUSY` up to 6 times with exponential backoff (`40ms → 1280ms`). If a third-party antivirus blocks named pipe creation, whitelist `Natero.exe` or restart Natero so a fresh session pipe is allocated.

### Linux `.AppImage` FUSE / Sandbox Notice

If your Linux host lacks `libfuse2`, extract and launch without FUSE:

```bash
./Natero-2.2.0-x86_64.AppImage --appimage-extract-and-run
```
