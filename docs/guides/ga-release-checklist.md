# ✅ GA Release Readiness & Verification Checklist (`v1.0.0`)

This checklist tracks security verification, rollback drills, launch hygiene, and end-to-end feature parity before promoting any major release tag to **`main`**.

## 1. Security, STRIDE & Rollback GameDay (`MTTR <= 15m`)

- **Static & Supply-Chain Gates:** CodeQL (JS/TS, Python, Actions), Semgrep SAST, Trivy FS scan, Gitleaks secret scan, CycloneDX + SPDX SBOMs, keyless Cosign signatures, and SLSA L3 build provenance all green.
- **Zero Critical/High Open CVEs:** Verify latest Trivy and Dependency Review reports show zero unmitigated P0/P1 findings in shipped artifacts.
- **Rollback & `[YANKED]` Freeze Procedure:**
  1. Mark broken GitHub Release title with `[YANKED]` and add deprecation warning + safe target version link.
  2. Point distribution download links back to the previous signed release tag and verify `sha256sum -c SHA256SUMS`.
  3. Record incident timeline and confirm restoration time stays within **`<= 15 minutes`**.
- **DORA Baseline Metrics:** Track Deployment Frequency, Lead Time for Changes, Change Failure Rate, and Mean Time to Recovery per release tag.

## 2. Feature Parity & Stability Acceptance Summary

| Area | Verification Path | Status |
| --- | --- | --- |
| Core Security, Atomic State & IPC | `desktop/tests/core-security.test.cjs` | Automated (`pass`) |
| 26-CLI Runtime, Secret Brokers & Injection Guard | `desktop/tests/m2-foundation.test.cjs`, `m2-runtime.test.cjs` | Automated (`pass`) |
| Multi-Workspace, Single CEO Copilot & MCP Ports | `desktop/tests/m3-domain.test.cjs`, `m3-mcp-ports.test.cjs` | Automated (`pass`) |
| Anti-Yes-Man, Anti-Rot & Decision Ledger | `desktop/tests/m4-anti-bias.test.cjs` | Automated (`pass`) |
| Linux `.AppImage` & Windows `.exe` ConPTY + Office | `desktop/tests/os-profile.test.cjs`, `m5-windows-office.test.cjs` | Automated (`pass`) |
| Tailscale Bridge, Android Shell, Jira QA & Trackers | `desktop/tests/m6-remote-qa.test.cjs` | Automated (`pass`) |
| Android Policy, 12 Templates & GA Docs Gate | `desktop/tests/m7-ga-acceptance.test.cjs` | Automated (`pass`) |
| 24-Hour Multi-Agent Soak Test (0 leaked PTYs) | Pre-tag release sign-off on `staging` | Manual gate before `main` |

## 3. Launch Execution & Community Hygiene (`Day -14 -> Day +30`)

- **Day -14 to -1:** Freeze non-critical features on `staging`, verify fresh `natero-v2-workflow.mp4` / `.webm` media, confirm `good first issue` templates in [templates/](../../templates/README.md), and publish [Privacy Policy](../privacy.md).
- **Launch Day:** Cut signed `v1.0.0` release only after explicit maintainer approval to promote `staging` → `main`; share honest technical release notes with real demos (zero astroturfing).
- **Day +1 to +30:** Maintain `< 24h` PR/issue triage SLA, track community templates, and review Windows/Linux/Android crash-free reports.

## 4. Public Boundary Confirmation

- Private website source, brand masters, internal ADRs, and infrastructure manifests remain isolated outside this public repository and are continuously enforced by `scripts/public-boundary-audit.mjs`.
- Note: Rewriting historical commit metadata (if requested) requires explicit maintainer sign-off prior to running history-rewriting tools.
