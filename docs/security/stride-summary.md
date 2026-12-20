---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# STRIDE Threat Model Summary — Natero

Concise threat-to-control matrix for Natero's local-first desktop studio and self-hosted Tailscale VPS mode.

| # | Asset / Flow | STRIDE | Risk | Primary Controls |
| --- | --- | --- | --- | --- |
| 1 | Local control HTTP / MCP server | Spoofing, Elevation, Info Disclosure | Critical | Per-agent ephemeral `NATERO_AGENT_TOKEN` checked via `crypto.timingSafeEqual`; `Host` allowlist (`127.0.0.1`/`localhost`); `1 MiB` body cap; no static token written into `<cwd>/.agents/mcp_config.json`; invalid `roomId` returns `404`. |
| 2 | Child PTY spawn & user `env_vars` | Tampering, Elevation | Critical | Apply user `env_vars` **before** protected keys; strip `LD_*`, `DYLD_*`, `NODE_OPTIONS`, `PYTHON*`, `ELECTRON_*`, `NATERO_*`, `MELVIRO_*`, `AGENTSROOM_*`, `PATH`, `HOME`. |
| 3 | Electron Renderer / IPC | Tampering, Elevation | High | `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, strict CSP, deny `will-navigate` & `setWindowOpenHandler`, sender-frame check on IPC handlers. |
| 4 | Autonomous Turbo Mode edits | Tampering, Repudiation | High | Pre-task git checkpoint ref + 1-click rollback; non-git warning above size threshold; daily delegation cap (`500/day`, alert at 80%). |
| 5 | `state.json` persistence | Tampering, Denial of Service | High | Atomic temp write + `fsync` + `rename` + parent dir `fsync` + 3 rolling `.bak` files; corrupt JSON quarantined to `.corrupt.<ts>` and write-blocked (zero silent wipe). |
| 6 | Self-hosted VPS remote PWA | Spoofing, Info Disclosure, Elevation | Critical | Rootless Docker/Podman, read-only rootfs, non-root UID, `cap_drop: [ALL]`, `no-new-privileges`, seccomp profile, Tailscale-only access (`100.64.0.0/10`), zero public `ports:`, SSH Ed25519 key-only + UFW + `fail2ban`. |
| 7 | Supply chain & dependencies | Tampering | High | `npm ci --ignore-scripts` allowlist, Apache-2.0 license gate (blocking GPL/AGPL/SSPL), SHA-pinned GitHub Actions, Gitleaks + CodeQL + Trivy, signed `SHA256SUMS` & SLSA provenance on releases. |
| 8 | Static site (`natero.web.id`) | Tampering, Info Disclosure | Medium | Zero third-party scripts/cookies, strict CSP (`default-src 'self'`), HSTS preload, `X-Frame-Options: DENY`, `/.well-known/security.txt`. |

## Reporting a Vulnerability

See [security.html](../../website/security.html) or report privately via [GitHub Security Advisories](https://github.com/sedam-or/Natero-Agents/security/advisories/new). SLA: **48h triage / 7d update / 90d coordinated disclosure**.
