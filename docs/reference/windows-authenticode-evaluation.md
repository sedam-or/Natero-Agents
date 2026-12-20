---
owner: "@infra-devsecops"
last_reviewed: "2026-12-20"
review_interval_days: 120
status: "reference"
applies_to: ["windows-release", "supply-chain", "apache-2.0"]
---

# Reference: Windows Authenticode Signing Evaluation

Evaluates Windows code-signing options for **Natero** (`sedam-or/Natero-Agents`, **Apache-2.0**) to eliminate Microsoft Defender SmartScreen *Unknown publisher* prompts while keeping CI keyless/hardened and honoring our **Zero Long-Lived Private Keys on Developer Laptops** principle.

## 1. Option Comparison Matrix

| Option | Estimated Cost | SmartScreen Reputation | CI / HSM Wiring | OSS / Apache-2.0 Eligibility & Friction | Verdict |
| --- | --- | --- | --- | --- | --- |
| **SHA-256 + Sigstore Cosign Keyless + SLSA L3** (current baseline) | **$0** | None (Windows SmartScreen still warns *Unknown publisher*) | Already live in `.github/workflows/release-pipeline.yml` via GitHub OIDC (`id-token: write`) | Full fit; zero approval gate; cryptographic proof via Rekor & `gh attestation verify` | **Keep permanently as cryptographic baseline** |
| **SignPath.io OSS Free Program** | **$0** (OSS grant) | High (EV/OV-backed HSM via SignPath Foundation; builds SmartScreen reputation over time) | GitHub Actions calls SignPath API via OIDC / scoped token; **private key never leaves SignPath HSM**; supports manual release-approver gate | Strong fit for **Apache-2.0** public repos; requires SignPath Foundation application & reproducible public CI build review | **Recommended primary Windows Authenticode path** |
| **Microsoft Artifact Signing (formerly Azure Trusted Signing)** | **~$9.99/mo** (Basic SKU, ~5,000 signs/mo; verify live Azure pricing) | High (modern Azure-managed short-lived certs; builds SmartScreen reputation quickly) | `azure/artifact-signing-action` + GitHub OIDC federated identity (no `.pfx` file in secrets) | Requires verified legal entity / eligible individual region & Azure tenant onboarding (geo/eligibility restrictions apply) | **Recommended fallback** if SignPath OSS grant is declined or delayed |
| **Commercial OV / EV Certificate + USB HSM Token** | **~$200–$600/yr** + hardware token shipping (verify live CA pricing) | High (note: Microsoft transitioned EV instant-SmartScreen advantage toward reputation + Artifact Signing) | **Poor CI ergonomics** — requires physical HSM token on a self-hosted runner or paid Cloud HSM add-on | Works for any verified entity, highest ops/renewal burden & single-maintainer bottleneck | **Not recommended** for Natero's current stage |

## 2. Verification & Eligibility Notes

- **SmartScreen Caveat:** Signing with OV/SignPath/Artifact Signing identifies the publisher immediately, but full warning suppression may still require organic download reputation across early releases.
- **Price & Program Verification:** Pricing and regional eligibility for Microsoft Artifact Signing and SignPath Foundation change periodically; verify current terms directly on vendor pages before budgeting or applying.
- **Reproducible Asset Names:** Always pair Authenticode signing with space-free normalized filenames (`.github/workflows/release-pipeline.yml`) so `sha256sum -c SHA256SUMS` matches GitHub Releases asset names identically — sign **before** generating final `SHA256SUMS` and Cosign/SLSA attestations!

## 3. Recommended Phased Plan for Natero

1. **Now (`v0.4.0`):** Keep **SHA-256 + Sigstore Cosign keyless + SLSA L3** active for every release (already verified with `gh attestation verify` and normalized `SHA256SUMS`). Document SmartScreen click-through honestly in release notes for unsigned binaries.
2. **Next (`M4`/`M5` — Zero-Cost Primary):** Submit **SignPath.io OSS** application referencing `LICENSE` (Apache-2.0), `CODEOWNERS`, `security-gate.yml`, and reproducible `release-pipeline.yml`. Wire SignPath signing into `build-matrix` (`win-x64`) **before** `attest-and-sign` computes `SHA256SUMS` and SLSA provenance.
3. **Fallback (If ineligible / delayed):** Provision **Microsoft Artifact Signing** using GitHub OIDC federated credentials (never export a `.pfx` into GitHub Secrets or Git).
4. **Release Gate:** Verify every signed installer inside `scripts/qa/windows-vmware/run-win-qa.ps1` using `Get-AuthenticodeSignature` (assert `Status -eq 'Valid'`).

## 4. Security Invariants (All Options)

- Never commit `.pfx`, `.p12`, `.key`, `.pem` signing certificates or HSM PINs into Git.
- Enforce **release-approver protection** (GitHub `environment: production` or SignPath approval policy) so PRs and forks can never trigger signing.
- Keep **Cosign keyless + SLSA L3** active **even after** Authenticode is enabled — defense in depth across Linux, macOS, and Windows.
- Validate downloaded artifacts with both `Get-AuthenticodeSignature` (OS trust) and `sha256sum -c SHA256SUMS` + `cosign verify-blob` (supply-chain integrity).

## 5. Related Documents

- [Windows 11 VMware Unattended QA Standard](../how-to/windows-vmware-qa-standard.md)
- [ADR-0001: Natero Brand, Apache-2.0 Licensing & Core Local-First Architecture](../adrs/ADR-0001-natero-apache2-architecture.md)
