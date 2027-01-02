# Install, update and go back

## What you need

- Linux x64, or Windows 10 or 11 x64. There is no macOS build.
- Git, and a project folder with at least one commit.
- At least one AI command-line tool that you are signed in to. It uses your own account and quota.
- FFmpeg only if you want videos made on your computer.

## Download

From the [release page](https://github.com/sedam-or/Natero-Agents/releases/tag/v3.0.0-beta.1):

| File | For |
| --- | --- |
| `Natero-3.0.0-beta.1-x86_64.AppImage` | Linux |
| `Natero.Setup.3.0.0-beta.1.exe` | Windows, installer |
| `Natero.3.0.0-beta.1.exe` | Windows, portable |
| `SHA256SUMS`, `SHA256SUMS.sigstore.json` | checksums and their signature |
| `*.spdx.json`, `*.cdx.json` | lists of components (SBOM) |

The Windows files are not code-signed, so Windows SmartScreen warns about them.

## Check the download

```bash
sha256sum -c --ignore-missing SHA256SUMS
cosign verify-blob --bundle SHA256SUMS.sigstore.json SHA256SUMS \
  --certificate-identity-regexp "https://github.com/sedam-or/Natero-Agents/" \
  --certificate-oidc-issuer "https://token.actions.githubusercontent.com"
```

On Windows, compare `Get-FileHash <file>` with the line in `SHA256SUMS`.

## Install

Linux:

```bash
chmod +x Natero-3.0.0-beta.1-x86_64.AppImage
./Natero-3.0.0-beta.1-x86_64.AppImage
```

Windows: run the installer, or start the portable file directly.

## Update from 2.3.0

Copy your data folder first. Then install over the old version.

On the first start, project data moves from `state.json` into the database `state.db`. A copy is kept as `state.json.v2-backup`, and `state.json` stays as it was.

## Go back to 2.3.0

Close Natero and start 2.3.0 again. It reads `state.json`, which holds your data as it was before the update. **Work recorded in the beta is not there**, because 2.3.0 does not read the database.

## Where things are

| What | Linux | Windows |
| --- | --- | --- |
| Project data | `~/.local/share/natero` (or `$XDG_DATA_HOME/natero`) | `%APPDATA%\Natero` |
| Your own notes and prompts | `~/.natero` | `%USERPROFILE%\.natero` |
| Inside each project | `.natero/` (vault, memory, files, prompts) and `.worktrees/` | same |

Set `NATERO_DATA_DIR` to use another data folder.

## Uninstall

Linux: delete the AppImage and your menu entry. Windows: use "Installed apps"; for the portable version, delete the file. Your data stays. Delete the folders above only if you no longer want it.
