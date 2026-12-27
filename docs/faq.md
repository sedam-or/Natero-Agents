# Frequently Asked Questions (FAQ)

**Navigation:** [Docs Home](./index.md) · [← Troubleshooting](./troubleshooting.md)

## General

### Is Natero free and open source?

Yes. Natero is licensed under **Apache-2.0**. Review `LICENSE`, `NOTICE`, and `TRADEMARK.md` in the repository root for exact terms.

### Does Natero send my code, prompts, or telemetry to a cloud server?

No. Natero is **local-first**. Your projects, memory, task boards, and session states remain on your machine (`~/.local/share/natero` on Linux or `%APPDATA%\natero` on Windows). Network traffic only occurs when the external AI CLIs you choose to run talk to their respective providers.

### Do I need to create a Natero account?

No. Open any local folder and start working immediately.

## Platforms & Compatibility

### Which desktop platforms are supported?

Official binary releases focus on **Linux x64 (`.AppImage`)** and **Windows 11/10 x64 (`.exe`)** — both per-user installer (`Natero.Setup.<version>.exe`, recommended) and portable executable (`Natero.<version>.exe`).

### Which AI CLIs work with Natero?

Natero finds the CLIs in your `PATH`, including CommandCode (`cmd`), Antigravity CLI (`agy`), Claude Code (`claude`), Codex (`codex`), OpenCode (`opencode`), Gemini CLI (`gemini`), Kiro (`kiro-cli`), Aider (`aider`), GitHub Copilot CLI (`copilot`), Goose (`goose`), Qwen (`qwen`), plus native OS shells (`bash`/`zsh`/`fish` on Linux, `pwsh`/`powershell`/`wsl`/`cmd` on Windows).

### Do I need Python installed on Windows?

No. Windows uses the zero-Python **`natero-ctl.cmd`** client over Named Pipes and native PowerShell / ConPTY (when `node-pty` is available) or piped PowerShell fallback.

### Are the agents allowed to do anything?

Agents that may write files start with the permission prompts of their CLI switched off, except on CommandCode, where risky commands always ask. Read-only agents keep the prompts. You can change both for each agent in **Studio**. Work happens in the ticket's own copy of the project, and your branch changes only when you choose **Merge**.

### Is there a macOS version?

No.

## Maintenance & Privacy

### How are releases promoted?

Small fixes, refactors, and incremental changelog updates live strictly on **`dev`** and **`staging`**. The **`main`** branch is reserved exclusively for **major, meaningful releases** with curated human-readable changelogs.

### Will uninstalling on Windows delete my projects or agent memory?

No. `Natero.Setup.exe` preserves `%APPDATA%\natero` during upgrades and uninstalls (`deleteAppDataOnUninstall: false`). Delete that folder manually only if you want a full wipe.

### How do I verify a download wasn't tampered with?

Download `SHA256SUMS` alongside the release binary from [GitHub Releases](https://github.com/sedam-or/Natero-Agents/releases/latest) and verify the SHA-256 hash (`sha256sum -c SHA256SUMS --ignore-missing` on Linux, `Get-FileHash` on Windows PowerShell).

---

**Navigation:** [← Docs Home](./index.md) · [README](../README.md) · [GitHub Issues](https://github.com/sedam-or/Natero-Agents/issues)
