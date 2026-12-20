# 🏢 Team Cloud & Enterprise Architecture Guide

This public architecture note defines the strict boundary between **Natero Open-Source Core (Apache-2.0)** and optional future **Team Cloud** and **Enterprise** capabilities.

> **Core Guarantee:** Multi-workspace execution, CLI orchestration, MCP tools, Virtual Office, Tailscale remote bridge, Android companion, Jira QA, and security guardrails remain **100% free and Apache-2.0** forever.

## 1. Team Cloud Boundary (Zero-Knowledge E2E Sync)

Optional hosted collaboration features never require weakening local-first behavior:

- **Client-Side Encryption:** Workspaces, shared notes, and template overrides are encrypted locally (AEAD envelope per workspace) before leaving the device.
- **Zero-Knowledge Relay:** Cloud storage holds ciphertext envelopes and opaque routing metadata only; decryption keys remain on authorized team devices.
- **Shared Template Registry:** Publishes validated JSON packs conforming to [templates/schema.json](../../templates/schema.json) alongside SHA-256 checksums.
- **QA Trend Rollups:** Aggregates pass/fail counts and test durations locally before optional opt-in team export.

## 2. Enterprise Governance Profile

Designed for regulated teams running Natero across on-prem or private VPC environments:

- **Org Tailscale ACL & SSO:** Maps OIDC/SSO groups to Tailnet identity claims verified via fail-closed WhoIs checks (`100.64.0.0/10` and `*.ts.net` only).
- **Non-Bypassable Model Diversity Policy:** Disables local override waivers so high-risk PRs and specs always require cross-provider independent review.
- **Tamper-Evident SIEM Audit Logs:** Exports append-only JSON Lines events linked by SHA-256 hash chain (`prevHash`, `eventHash`, `actor`, `action`, `workspaceId`, `timestamp`).
- **On-Prem Relay & Availability Target:** Stateless container relay with health probes, horizontal scaling, and a documented `99.9%` availability architecture.

See also: [Documentation Index](../index.md) · [Multi-Agent Workflows](./multi-agent-workflows.md) · [Privacy Policy](../privacy.md)
