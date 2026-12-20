# 🛠️ Troubleshooting

Fast fixes for common installation, CLI detection, terminal, and session issues on Linux and Windows.

**Navigation:** [Docs Home](./index.md) · [← CLI, Env & MCP Reference](./reference/env-and-mcp.md) · **Next:** [FAQ →](./faq.md)

## Quick Symptom Matrix

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| **Windows Defender SmartScreen shows *Unknown publisher*** | Release binary is not yet Authenticode-signed | Verify the download digest against `SHA256SUMS` first (`Get-FileHash`), then click **More info → Run anyway**. |
| **Portable `Natero.exe` takes >15s to open** | NSIS self-extractor unpacks into `%TEMP%` on cold start | Use **`Natero.Setup.<version>.exe`** (per-user installer, `<2s` startup, no admin needed) instead of the portable wrapper. |
| **Project shows `0 ready` CLIs** | External CLIs are not installed or missing from `PATH` | Open **Install Commands** in the onboarding banner, install a CLI (e.g., Claude Code or Codex), restart Natero, or use native OS shell (`pwsh`/`powershell` on Windows, `bash`/`zsh` on Linux). |
| **Agent terminal fails to resume prior session** | Session ID was deleted externally or provider history reset | Toggle **Fresh Session** once (`--fresh` in `natero-ctl`) or relaunch the agent from **Live CLI**. |
| **`natero-ctl` prints token/socket error** | Invoked outside a Natero-managed terminal | Run `natero-ctl` inside an agent terminal launched by Natero so `NATERO_CTL_SOCKET` and `NATERO_AGENT_TOKEN` are injected automatically. |
| **State file corruption lockout warning** | Interrupted write or manual edit broke JSON syntax in `state.json` | Check the saved `.corrupt.<timestamp>` copy and `.bak` backups inside your data directory (`~/.local/share/natero` or `%APPDATA%\natero`), restore the latest valid JSON, and relaunch. |
| **Linux `.AppImage` does not launch** | Missing executable bit or missing FUSE library | Run `chmod +x Natero-*-x86_64.AppImage`. If FUSE2 is missing on your distro, launch with `--appimage-extract-and-run`. |
| **Light Mode terminal text looks washed out** | Custom CLI colors using bright pastel ANSI codes | Confirm Natero's built-in Light ANSI contrast adapter is active (default in Natero) and toggle Dark → Light once to resync. |
| **External pop-out cannot find Alacritty / Windows Terminal** | Binary not installed in `PATH` | Install **Alacritty** on Linux or **Windows Terminal** (`winget install Microsoft.WindowsTerminal`) on Windows. |

## Reporting a Bug

When opening an issue on [GitHub Issues](https://github.com/sedam-or/Natero-Agents/issues), include:

1. **OS & version** (e.g., Windows 11 24H2, Ubuntu 24.04 x64)
2. **Natero version** and package (`AppImage`, `Natero.Setup.exe`, or portable `.exe`)
3. **Exact reproduction steps** and error text (**redact** any personal paths, tokens, or project secrets!)

---

**Navigation:** [Docs Home](./index.md) · [← CLI, Env & MCP Reference](./reference/env-and-mcp.md) · **Next:** [FAQ →](./faq.md)
