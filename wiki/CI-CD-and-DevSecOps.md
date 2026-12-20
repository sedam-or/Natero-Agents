# CI/CD & DevSecOps

All GitHub Actions workflows enforce **least privilege (`permissions: {}`)**, **40-character SHA-pinned actions**, and native **SHA-256 Git repository support** via `actions/checkout@v7.0.1` (`3d3c42e5aac5ba805825da76410c181273ba90b1`).

## Workflow Matrix

| Workflow | Trigger | Mandatory Gates |
| --- | --- | --- |
| `pr-gate.yml` | PR / push (`main`, `staging`, `dev`) | Conventional Commits, Rebrand Audit, Install-Script & `sha512` Integrity, Apache-2.0 License Gate, Python `py_compile` + **Ruff Action** (SHA-pinned), `tsc --noEmit`, JS syntax, Unit Coverage (`lines >=85%`, `branches >=75%`, `funcs >=85%`), Bundle Budget (`JS <=800 KiB`, `CSS <=80 KiB`), `pr-gate-summary` |
| `security-gate.yml` | PR / push (`main`, `staging`, `dev`) / weekly cron | **Gitleaks v3**, **CodeQL v4** (`js-ts`, `python`, `actions`), **Semgrep OSS** (`1.190.0` pinned, OWASP Top 10 & Security Audit), **Trivy FS/IaC** (CRITICAL fail-closed + HIGH SARIF), **Apache-2.0 License Gate**, **`npm audit`** (0 runtime High+, 0 Critical), **CycloneDX SBOM**, **OpenSSF Scorecard**, `security-gate-summary` |
| `docs-gate.yml` | PR / push (`main`, `staging`, `dev`) on docs/web | `markdownlint-cli2`, `lychee` link checker |
| `release-pipeline.yml` | Tag `v*.*.*` / manual dispatch | 3-OS build matrix (`linux-x64`, `win-x64`, `macos-universal`), SPDX + CycloneDX SBOMs per OS, `SHA256SUMS`, keyless **Cosign Sigstore bundle**, **SLSA L3** build provenance, changelog extraction, GitHub Release publish |
| `release-please.yml` | Push `main` | Automated SemVer & `CHANGELOG.md` PRs |
| `promote-env.yml` | Manual dispatch | Fast-forward promotion `dev -> staging` / `staging -> main` with matching GitHub Environment gates |

## Supply-Chain Controls

- Docker base images pinned by immutable `@sha256` OCI digest (`infra/Dockerfile.core`, `infra/Dockerfile.sandbox`).
- `npm ci --ignore-scripts` enforced across CI builds with reviewed allowlist (`scripts/verify-install-scripts.mjs`).
- Dependabot Vulnerability Alerts + Automated Security Fixes enabled, routing PRs to `dev`.
