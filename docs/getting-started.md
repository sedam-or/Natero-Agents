# ⚡ Getting Started

Install **Natero** in under two minutes on **Linux (`.AppImage`)** or **Windows 11/10 (`.exe`)**, verify download integrity, and open your first project folder.

**Navigation:** [🏠 Docs Home](./index.md) · **Next:** [🎓 Your First Multi-Agent Project →](./tutorials/01-first-multi-agent-project.md)

![Natero Light Mode Project Launcher](./assets/natero-projects-light.png)

## 1. System Requirements

| Platform | Target Build | Requirements |
| --- | --- | --- |
| **Linux (x64)** | `Natero-<version>-x86_64.AppImage` | Modern x86_64 distribution, `python3` (for POSIX PTY bridge), optional **Alacritty** for external pop-out |
| **Windows 11 / 10 (x64)** | `Natero.Setup.<version>.exe` *(recommended)* | Windows 10 1809+ (build 18309+) or Windows 11; per-user install (**no administrator rights required**) |
| **Windows Portable (x64)** | `Natero.<version>.exe` | Self-extracting single-file build (slower cold start on first launch) |

> **AI CLIs (optional):** Natero orchestrates any installed local CLI (`agy`, `claude`, `codex`, `opencode`, `gemini`, `kiro-cli`, `aider`, `copilot`, `goose`, `qwen`). If none are installed yet, Natero falls back cleanly to your native OS shell (`bash`/`zsh` on Linux, `pwsh`/`powershell` on Windows).

## 2. Download & Install

Grab the latest release from [GitHub Releases](https://github.com/sedam-or/Natero-Agents/releases/latest) along with `SHA256SUMS`.

### Linux (`.AppImage`)

```bash
sha256sum -c SHA256SUMS --ignore-missing
chmod +x Natero-*-x86_64.AppImage
./Natero-*-x86_64.AppImage
```

### Windows 11 / 10 (`.exe`)

1. Verify the digest in PowerShell:

   ```powershell
   Get-FileHash .\Natero.Setup.*.exe -Algorithm SHA256
   ```

   Compare the hash with the matching line inside `SHA256SUMS`.

2. Double-click **`Natero.Setup.<version>.exe`** (recommended for fast startup, Start Menu/Desktop shortcuts, and clean upgrades that keep `%APPDATA%\natero` intact).
3. If Windows Defender SmartScreen shows *Unknown publisher* for an unsigned community build, click **More info → Run anyway** after verifying `SHA256SUMS`.

## 3. First Launch Checklist

1. Click **Open Project Folder** (`Ctrl+O`) and pick any local repository.
2. Check the **Local Agent CLIs** strip to confirm which CLIs were auto-detected in your `PATH`.
3. Click **Light** or **Dark** in the top bar — terminal ANSI contrast adapts automatically for readable output in both themes.
4. Choose a starter team or add individual agents with custom roles, prompts, and memory modes.

---

**Navigation:** [← Docs Home](./index.md) · **Next:** [Your First Multi-Agent Project →](./tutorials/01-first-multi-agent-project.md)
