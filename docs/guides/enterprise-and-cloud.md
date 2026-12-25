# 🏢 Self-Hosted & Enterprise Governance Guide

Natero `v2.0.0` is **100% Free & Open-Source (`Apache-2.0`)** with **zero paid tiers, zero hosted SaaS cloud, and zero forced accounts**. Every enterprise orchestration, security, and preview capability ships directly in the open-source core.

> **Core Guarantee:** Multi-workspace execution, Tool Ecosystem Hub (Figma, Penpot, Jira, Linear, GitHub, Argo CD, Grafana, Custom MCP), Cross-Role Preview Studio, 3D Telemetry Office, Tailscale remote bridge, Android companion, and security guardrails are **100% free and Apache-2.0** forever.

## 1. Self-Hosted Zero-Trust Deployment

Teams running Natero across shared developer workstations, private VPS instances, or air-gapped clusters keep full ownership of every byte:

- **Local-First Persistence:** Workspaces, `.natero/agents.json` manifests, audit ledgers, and memory notes live strictly as inspectable files on your machine or private volume.
- **Zero-Read Secret Broker:** External tool credentials are referenced exclusively via `env://`, `keychain://`, `op://`, or `vault://` — Natero never writes raw secrets into configuration files or agent prompt contexts.
- **Pluggable Data Boundary Firewall:** Configure per-workspace `strict`, `advisory`, or `off` write-scope rules, Tier-C environment scrubbing, and shared runaway-loop step budgets.
- **Human Approval Gates:** Mutating tool operations (`argocd:sync`, `github:merge`, `jira:transition`) always fail closed with HTTP `403` until explicitly authorized by a human operator.

## 2. Enterprise Governance Profile

Designed for regulated teams operating in on-prem or private VPC environments:

- **Org Tailscale ACL & SSO:** Maps OIDC/SSO groups to Tailnet identity claims verified via fail-closed WhoIs checks (`100.64.0.0/10` and `*.ts.net` only).
- **Cross-Model Independent Verification:** Route build and review roles to distinct AI CLIs and model providers to eliminate single-model blind spots.
- **Tamper-Evident Audit Ledgers:** Append-only JSON Lines events linked by SHA-256 hash chain (`prevHash`, `eventHash`, `actor`, `action`, `workspaceId`, `timestamp`).
- **Supply-Chain Attestation:** Every release ships with `SHA256SUMS`, CycloneDX SBOMs, and Sigstore Cosign verification alongside automated CodeQL, Semgrep, Trivy, and Gitleaks CI gates.

See also: [Documentation Index](../index.md) · [Tools Hub Guide](./tools-hub.md) · [Preview Studio Guide](./preview-studio.md) · [Privacy Policy](../privacy.md)
