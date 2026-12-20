---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# How-To: Windows 11 VMware Unattended QA Standard

Use this reusable, zero-credential harness under `scripts/qa/windows-vmware/` to test Natero Windows installers (`Natero.Setup.<ver>.exe`) and portable builds (`Natero.<ver>.exe`) on a clean disposable **Windows 11** VMware VM — with **no Microsoft account, no email, and no password**.

## 1. Host Prerequisites & Disk Budget Guardrail

| Requirement | Safe Minimum | Fail-Closed Behavior |
| --- | --- | --- |
| Free host disk on `~/vmware` | **`>= 25 GB`** (40 GB sparse VMDK grows ~18–24 GB on fresh Win11 Pro) | `create-win11-vm.sh` exits non-zero below `25 GB` unless `--force` is explicitly passed |
| Host RAM | `>= 6 GB` available (VM allocates `4096 MB`) | Keeps Linux desktop responsive |
| Kernel modules | `vmmon` and `vmnet` loaded (`lsmod \| grep -E 'vmmon\|vmnet'`) | Verify with `vmrun list` |
| Host CLI tools | `vmrun`, `vmware`, `vmware-vdiskmanager`, `xorriso`, `xmllint`, `python3`, `gh` | Checked before building ISOs or VMs |
| Windows 11 ISO | `Windows11_Client_x64_en-us_26300_9457.iso` (Index `6`: `Windows 11 Pro`) | Never commit `*.iso`, `*.exe`, or `*.vmdk` into Git |

## 2. Quickstart (3 Commands)

### Step 1: Download & Verify Release Artifacts Outside the Repo

```bash
mkdir -p /tmp/natero-win-qa
gh release download v0.3.0 --repo sedam-or/Natero-Agents --dir /tmp/natero-win-qa \
  --pattern 'Natero.Setup.0.3.0.exe' \
  --pattern 'Natero.0.3.0.exe' \
  --pattern 'SHA256SUMS' \
  --pattern 'SHA256SUMS.sigstore.json'
gh attestation verify /tmp/natero-win-qa/SHA256SUMS --repo sedam-or/Natero-Agents
```

### Step 2: Build the Unattended & Payload ISOs

```bash
bash scripts/qa/windows-vmware/build-qa-iso.sh --out-dir /tmp/natero-win-qa --version 0.3.0
```

Outputs:

- `/tmp/natero-win-qa/autounattend.iso` (label `UNATTEND`, contains `autounattend.xml` + `AutoUnattend.xml` for case-insensitive discovery).
- `/tmp/natero-win-qa/natero-qa-payload.iso` (label `NATEROQA`, contains both `.exe` artifacts, `SHA256SUMS`, and `run-win-qa.ps1`).

### Step 3: Create & Boot the Clean VM

```bash
bash scripts/qa/windows-vmware/create-win11-vm.sh --start-gui
```

Key isolation defaults inside `create-win11-vm.sh`:

- Offline NIC on first boot (`ethernet0.startConnected = "FALSE"`), preventing Microsoft account prompts and background updates during OOBE.
- Local offline account `nateroqa` with **blank password**, single `AutoLogon`, zero email, zero product key (`<WillShowUI>Never</WillShowUI>`).
- `LabConfig` flags (`BypassTPMCheck`, `BypassSecureBootCheck`, `BypassRAMCheck`, `BypassStorageCheck`, `BypassCPUCheck`) applied solely inside the disposable VMware VM.
- `FirstLogonCommands` copies `NATEROQA` payload to `C:\NateroQA\` and invokes `run-win-qa.ps1`, saving `qa-report.json` and PNG screenshots to `C:\Users\Public\Desktop\NateroQA-Result\`.
- When UEFI prompts `Press any key to boot from CD or DVD...`, click inside the VM console (or press Space within 3 seconds).

## 3. Clean Baseline Snapshot Workflow

Once Windows 11 Pro finishes first boot and `qa-report.json` completes for your first baseline run:

1. Shut down the VM cleanly (`powercfg` sleep disabled; use Start -> Shut down or `vmrun stop ... soft`).
2. Take a reusable clean snapshot (before installing any future `.exe` release):

   ```bash
   vmrun -T ws snapshot "${HOME}/vmware/Natero-Win11-QA/Natero-Win11-QA.vmx" clean-baseline
   ```

3. For every subsequent release (`v0.3.x` / `v0.4.0`), revert to `clean-baseline`, swap `natero-qa-payload.iso` on `sata0:2`, boot, and run `C:\NateroQA\run-win-qa.ps1`.

## 4. Windows `.exe` QA Test Matrix

| Category | Test Case | Expected Result | Automated by `run-win-qa.ps1`? |
| --- | --- | --- | --- |
| Happy Path | `SHA256SUMS` digest match + SLSA attestation | Exact 64-hex SHA-256 match (flags space-vs-dot filename drift) | Yes (`checksumSetup`, `checksumPortable`) |
| Happy Path | NSIS silent install (`Natero.Setup.<ver>.exe /S`) | Exit `0`, binary present, Registry `Uninstall` key matches version | Yes (`nsisInstall`) |
| Happy Path | Installed `Natero.exe` launch + 15s stability | Alive `>= 15s`, screenshot captured, `0` crash Event Log entries (`1000/1001/1026`) | Yes (`installedStability`) |
| Happy Path | NSIS silent uninstall (`/S`) | Exit `0`, `Natero.exe` removed, `0` leftover processes | Yes (`uninstall`) |
| Happy Path | Portable `Natero.<ver>.exe` launch + 15s stability | Alive `>= 15s`, screenshot captured, clean exit | Yes (`portableStability`) |
| Edge Case | Space-vs-dot asset filename in `SHA256SUMS` | Detected as **known `v0.3.0` release bug** (`Natero Setup 0.3.0.exe` vs `Natero.Setup.0.3.0.exe`) | Yes (`checksumFilenameMismatch`) |
| Edge Case | Non-ASCII / space username (`C:\Users\José D`) | No spawn/state path break | Manual (post-baseline snapshot) |
| Edge Case | Windows ConPTY / PowerShell PTY + missing `python3` | Honest diagnostic card; zero silent crash | Manual (M4 parity test) |
| Edge Case | DPI scaling (`150%` / `200%`) & Light/Dark ANSI | Crisp text, `>= 4.5:1` contrast, no clipping | Visual screenshot check |
| Worst Case | Unsigned Authenticode / SmartScreen prompt | Interactive warning documented until Windows code-signing cert lands | Manual GUI check |
| Worst Case | Corrupt / truncated `.exe` download | `run-win-qa.ps1` fails closed before executing installer | Yes |
| Worst Case | Orphan process after `CloseMainWindow` | Logged as warning and force-stopped; `orphanCount == 0` required | Yes |
| Worst Case | Host disk drops below `25 GB` | `create-win11-vm.sh` refuses to allocate VM | Yes (`--min-free-gb 25`) |

## 5. VMware Local QA vs. GitHub Actions `windows-latest` Parity

| Aspect | Local VMware `Natero-Win11-QA` | GitHub Actions `windows-latest` |
| --- | --- | --- |
| Primary use | True Windows 11 desktop GUI, NSIS UX, SmartScreen, screenshots, ConPTY ergonomics | Automated per-PR build, unit tests, packaging, SBOM, release checksums |
| Cost & speed | Local disk (~20 GB sparse), manual/snapshot reuse | Hosted runner, clean ephemeral VM per run |
| Clean state | `vmrun revertToSnapshot ... clean-baseline` | Fresh image every job |
| Release gate | Pre-GA desktop smoke checklist | Required CI gate on every PR and tag |

## 6. Known Findings & Proposed M4 Issues

During `v0.3.0` artifact verification (`gh release download v0.3.0` + `gh attestation verify`), one **real release-pipeline bug** was caught immediately:

- **Bug found (`SHA256SUMS` filename drift):** GitHub Releases renames spaces to dots on upload (`Natero.Setup.0.3.0.exe` and `Natero.0.3.0.exe`), while `SHA256SUMS` lists spaces (`Natero Setup 0.3.0.exe` and `Natero 0.3.0.exe`), breaking naive `sha256sum -c SHA256SUMS`. Digests themselves match 100% and SLSA v1 attestation passed.

Proposed Milestone M4 issues:

- **`M4-WIN-01`** (`fix(release): normalize Windows NSIS/portable artifact names so SHA256SUMS matches GitHub Releases`) — Labels: `bug`, `area:ci-cd`, `os:windows`, `P1-high`. Set `artifactName` without spaces (e.g., `Natero-Setup-${version}.${ext}` / `Natero-${version}.${ext}`) in `desktop/package.json` or release workflow and assert `sha256sum -c` passes against downloaded GitHub assets.
- **`M4-WIN-02`** (`test(windows): wire automated Windows 11 NSIS + portable smoke suite into CI & VMware QA standard`) — Labels: `chore`, `area:ci-cd`, `os:windows`, `P1-high`. Run `run-win-qa.ps1` (with `-SkipUninstall` optional) inside `windows-latest` release canary and standardize VMware `clean-baseline` screenshot review before GA tags.
- **`M4-WIN-03`** (`feat(windows): Authenticode signing evaluation & clean ConPTY/missing-runtime onboarding`) — Labels: `feat`, `security`, `os:windows`, `P2-medium`. Document/evaluate Windows code signing (eliminating SmartScreen warnings) and verify ConPTY + space-in-username + missing-`python3` diagnostic cards inside the clean Win11 VM.
