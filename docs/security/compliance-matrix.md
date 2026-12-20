---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
status: "canonical"
---

# Global Compliance & Secure Software Engineering Matrix

Natero maps both its **DevSecOps CI/CD pipeline** and its **line-by-line secure software engineering practices** to recognized global frameworks and regulatory baselines.

> **Disclaimer:** This matrix documents engineering controls and self-assessments for an open-source Apache-2.0 product. It does not constitute formal third-party ISO/SOC 2 certification or legal advice.

## 1. Framework Coverage Summary

| Framework / Regulation | Domain | Primary Controls in Natero | Evidence / Enforcement |
| --- | --- | --- | --- |
| **NIST SSDF v1.1 (SP 800-218)** | Secure SDLC (`PO`, `PS`, `PW`, `RV`) | `AGENTS.md` invariants, `SECURITY.md` CVD, branch ruleset, threat model (`stride-summary.md`), automated SAST/SCA/secret scans, signed releases | `.github/workflows/*.yml`, `.github/ruleset.json`, `docs/security/` |
| **OWASP ASVS v4.0.3 / v5.0 (L2)** | Desktop / API / Bridge AppSec | Per-agent Bearer tokens (`timingSafeEqual`), `Host` allowlist, `1 MiB` body cap, fail-closed `workspace_path`, `Idempotency-Key`, strict CSP, IPC sender verification | `desktop/electron/security/`, `desktop/electron/transport/`, `desktop/tests/` |
| **OWASP SAMM v2** | Software Assurance Maturity | Governance (`CODEOWNERS`, ADRs), Design (STRIDE, Hexagonal DDD), Implementation (CodeQL, Semgrep, ESLint, Ruff, mypy), Verification (coverage + Stryker), Operations (signed releases, rollback) | `docs/adrs/`, `.github/`, `scripts/` |
| **OWASP Top 10 (2025) & CWE Top 25** | Vulnerability Prevention | Zero `shell: true` (`CWE-78`), path containment (`CWE-22`), strict URL scheme allowlist (`CWE-79`/`CWE-918`), `env_vars` denylist (`CWE-426`/`CWE-526`), `timingSafeEqual` (`CWE-208`), atomic `fsync` + backup lock (`CWE-362`), bounded reads (`CWE-400`/`CWE-770`) | `desktop/electron/security/guards.cjs`, `desktop/electron/core/validation.cjs`, CodeQL + Semgrep |
| **OWASP MASVS v2** | Android Companion Mobile | Hardware Keystore `AES-256-GCM`, `BiometricPrompt` step-up, `usesCleartextTraffic=false`, `*.ts.net` TLS pin, zero remote JS, `FLAG_SECURE` option | `docs/reference/android-companion-spec.md`, Issues `#39`–`#43` |
| **SLSA v1.0 Level 3** | Supply-Chain Integrity | 40-char SHA-pinned GitHub Actions, `permissions: {}` least privilege, `npm ci --ignore-scripts` + allowlist, `sha512` lockfile verification, `SOURCE_DATE_EPOCH`, Cosign keyless signing, `actions/attest-build-provenance` | `.github/workflows/release-pipeline.yml`, `scripts/verify-install-scripts.mjs` |
| **OpenSSF Scorecard** | Repo Hygiene & Supply Chain | Automated weekly + push Scorecard scan, pinned deps, no dangerous workflow patterns, branch protection, secret scanning + push protection | `.github/workflows/security-gate.yml`, GitHub repo settings |
| **ISO/IEC 27001:2022 Annex A (`A.8.25`–`A.8.32`)** | Secure Engineering & Change Mgmt | Separation of duties (`CODEOWNERS`), signed commits, linear history, immutable SemVer tags, change logs (`CHANGELOG.md`), vulnerability SLA (`SECURITY.md`) | `.github/CODEOWNERS`, `.github/ruleset.json`, `SECURITY.md` |
| **SOC 2 Type II (`CC6`, `CC7`, `CC8`)** | Logical Access, Monitoring, Change | Least-privilege workflow tokens, scoped ephemeral agent tokens, `state.json` corruption lock, daily delegation cap (`500`/day), PR gate & security gate summaries | `security-gate.yml`, `pr-gate.yml`, `main.cjs` |
| **CIS Controls v8 & CIS Docker Benchmark** | VPS Self-Host Container Security | Rootless Docker, zero public HTTP/HTTPS ports (`*.ts.net` Tailscale only), non-root containers, read-only rootfs, `cap_drop: ALL`, `no-new-privileges`, seccomp profile, SSH key-only hardening | `infra/docker-compose.prod.yml`, `infra/seccomp-sandbox.json`, `infra/harden-vps.sh` |
| **GDPR (EU) & UU No. 27/2022 (UU PDP Indonesia)** | Privacy & Data Protection | Local-first architecture (zero telemetry/analytics/cloud relay), zero-data Play Safety posture, data minimization, instant local key/state erasure, transparent privacy notice | `https://natero.web.id/privacy.html` (source: private `sedam-or/natero-web`), `docs/reference/android-companion-spec.md` |
| **SPDX / Apache-2.0 / SBOM** | IP & License Governance | Zero GPL/AGPL/LGPL/SSPL/BSL/CC-BY-NC runtime deps, `LICENSE` + `NOTICE` + `TRADEMARK.md`, SPDX + CycloneDX SBOMs attached to every release | `scripts/license-gate.mjs`, `release-pipeline.yml` |

## 2. Automated CI/CD Gate Mapping

| Gate | Workflow | Tools | Fail-Closed Trigger |
| --- | --- | --- | --- |
| **Commit & Code Quality** | `pr-gate.yml` | `commitlint`, `rebrand-audit`, `verify-install-scripts`, `license-gate`, `tsc --noEmit`, `eslint`, `ruff`, `mypy`, `node --test` + coverage, `actionlint`, bundle budget | Any lint, type, policy, budget, or coverage regression |
| **DevSecOps & SAST/SCA** | `security-gate.yml` | `gitleaks`, `CodeQL` (`js-ts`, `python`, `actions`), `Semgrep` (`owasp-top-ten`, `security-audit`, `typescript`, `python`), `Trivy` (FS + IaC misconfig/vuln/secret), `npm audit`, `OpenSSF Scorecard`, CycloneDX SBOM | Any secret leak, High/Crit runtime CVE, Crit dev CVE, SAST error, copyleft dep |
| **Documentation Integrity** | `docs-gate.yml` | `markdownlint-cli2`, `lychee` link checker | Broken internal/external links or lint errors |
| **Immutable Release** | `release-pipeline.yml` | 3-OS `electron-builder`, SPDX + CycloneDX SBOMs, `SHA256SUMS`, keyless `cosign`, SLSA L3 `attest-build-provenance`, `gh release` | Any build/hash/SBOM/signature failure |
| **SHA-256 Git Compatibility** | All workflows | `actions/checkout@v7.0.1` (native `--object-format=sha256` support) | Pinned to 40-char commit SHA `3d3c42e5aac5ba805825da76410c181273ba90b1` |

## 3. Secure Software Engineering Invariants (Code-Level)

1. **Result-Oriented Error Handling:** Domain/core helpers return `{ ok: true, value }` or `{ ok: false, error }` (`desktop/electron/core/result.cjs`) — never bare `catch {}` swallowing failures into empty state.
2. **Runtime Boundary Validation:** All IPC, control-socket HTTP, and persisted `state.json` payloads pass explicit schema guards (`desktop/electron/core/validation.cjs`).
3. **Defense-in-Depth Transport:** Local orchestration binds to a `0600` **Unix Domain Socket** inside a `0700` runtime directory (or current-user **Windows Named Pipe** `\\.\pipe\natero-...`) with ephemeral per-agent Bearer tokens, `timingSafeEqual`, `Host` validation, `1 MiB` body cap, and `Idempotency-Key` deduplication.
4. **Process & Sandbox Isolation:** `BrowserWindow` and inline `WebContentsView` enforce `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, strict CSP, and `http:`/`https:` allowlisting. Subprocesses use parameterized `spawn`/`execFile` with `shell: false` and environment denylisting.
5. **Atomic Persistence & Integrity:** `StateStore` serializes writes via an async mutex using temp-file + `fsync` + directory `fsync` + atomic `renameSync` + rolling `.bak.1..3` + `.corrupt.<ts>` read-only lockout.
6. **Turbo Mode Compensating Containment:** Automatic pre-task git checkpoint refs (`refs/natero/checkpoints/...`), non-git size warning (`1 GiB`), and daily delegation cap (`500`/day, alert at `80%`).
