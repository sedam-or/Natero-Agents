---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 180
id: RFC-0001
title: Open-Core Boundary & Apache-2.0 Non-Relicensing Pledge
status: Proposed
---

## RFC-0001: Open-Core Boundary & Apache-2.0 Non-Relicensing Pledge

## 1. Context

Natero adopts a **Buyer-Based Open Core** model to stay commercially sustainable without paywalling solo builders, compromising local-first privacy, or eroding contributor trust. This RFC defines the exact legal and architectural line between **Natero Core (Apache-2.0)** and planned **Team / Enterprise commercial add-ons**.

## 2. Hard Non-Relicensing Pledge

- Every commit merged into `sedam-or/Natero-Agents` under **Apache License 2.0** remains Apache-2.0 permanently.
- Natero will **not** adopt Elastic/Redis/SSPL-style relicensing on existing Apache-2.0 source tags or core packages.
- Brand assets (`Natero` wordmark, `natero.web.id`, Kinetic Vector `N` logo, and Natero Bot silhouette) remain separately governed under `TRADEMARK.md` so forks cannot impersonate official signed binaries.

## 3. Tier Boundary Matrix

| Capability | Natero Core (`$0`, Apache-2.0) | Natero Team (`~$19/user/mo` est.) | Natero Enterprise (`~$49/user/mo` est.) |
| --- | --- | --- | --- |
| Desktop Studio (Linux / macOS / Windows) | Included forever | Included | Included |
| Unlimited Projects, Workspaces & Local Agents | Included forever | Included | Included |
| BYO CLIs & Zero Token Markup | Included forever | Included | Included |
| CEO Copilot, Anti-Yes-Man & Decision Ledger | Included forever | Included | Included |
| Turbo Mode + Git Rollback + Daily Caps | Included forever | Included | Included |
| Local MCP Ports (Figma, Penpot, Jira, QA, Docs) | Included forever | Included | Included |
| Optional Self-Hosted Docker VPS & Tailscale | Included forever | Included | Included |
| Android Companion (`.apk` / Play Store) | Included forever | Included | Included |
| K3s + Argo CD GitOps Starter Manifests | Included forever | Included | Included + Governance Packs |
| E2E-Encrypted Multi-Device Workspace Sync | Not included | Add-on package | Add-on package |
| Shared Org Template & Policy Registry | Local Git only | Managed / Relay | Self-hosted / Air-gapped |
| Centralized QA Trend Dashboard | Local export | Managed | Self-hosted |
| SAML / OIDC SSO (Keycloak / Okta) & Org RBAC | Not included | Optional | Included |
| Non-Bypassable Org `ModelDiversityPolicy` | Local toggle | Team preset | Enforced cluster-wide |
| Tamper-Evident SIEM Audit Sink (OTel / Syslog) | Raw local logs | Standard retention | Enterprise compliance sink |
| Support SLA & Security Review Pack | Community / CVD | Priority email / Discord | Dedicated SLA (99.9% target) |

## 4. Separation Architecture

1. All paid add-ons live in **separate private/commercial repositories or optional plugins** wired through documented public ports (sync relay, auth provider, audit sink).
2. `Natero Core` builds, tests, and runs **100% offline** with zero license-key phone-home checks and zero feature degradation when add-ons are absent.
3. No contributor PR is ever moved from Apache-2.0 Core into a proprietary tier.

## 5. Verification Gates

- CI license gate (`scripts/license-gate.mjs`) blocks incompatible copyleft dependencies inside Core.
- Pricing and tier disclosures on `natero.web.id` must clearly label Team/Enterprise prices as *indicative estimates* until design-partner validation finishes.
- Any change to this boundary requires a superseding RFC approved by maintainers and public review window of at least 14 days.
