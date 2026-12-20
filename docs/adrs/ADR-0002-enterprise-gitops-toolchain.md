---
owner: "@infra-devsecops"
last_reviewed: "2026-12-20"
review_interval_days: 180
id: ADR-0002
title: Optional Enterprise GitOps Toolchain (K3s + Argo CD) Alongside Solo Compose
status: Proposed
date: 2026-12-20
supersedes: null
superseded_by: null
---

## ADR-0002: Optional Enterprise GitOps Toolchain (K3s + Argo CD) Alongside Solo Compose

## Context

Natero Desktop is local-first (`ADR-0001`), and `infra/docker-compose.prod.yml` already delivers a minimal single-VPS 24/7 deployment behind Tailscale (`*.ts.net`). As teams adopt Natero in multi-developer or regulated environments with **Turbo Mode ON by default**, push-based SSH/Compose deploys introduce real operational gaps:

1. **Blast radius of deploy credentials:** push-based CI pipelines require SSH keys or container-daemon access on production hosts.
2. **Configuration drift:** ad-hoc manual edits on a VPS silently diverge from Git, weakening rollback predictability and auditability.
3. **Policy enforcement & multi-tenancy:** Compose alone lacks cluster-level admission control (Kyverno keyless Cosign verification), namespace-scoped RBAC, automated canary rollbacks (Argo Rollouts), and declarative secret reconciliation (`external-secrets.io/v1`).

At the same time, forcing every solo developer onto Kubernetes would violate **Less Building, More Shipping** and waste RAM/ops bandwidth on a small VPS.

## Options Considered

1. **Docker Compose only (push-based SSH / CI deploy):** Lowest overhead (~100–250 MiB overhead), simple for 1 VPS. *Trade-off:* no admission control, no native drift self-healing, requires push credentials in CI, hard to scale beyond one host.
2. **Managed Cloud Kubernetes (EKS / GKE / AKS):** Full enterprise ecosystem. *Trade-off:* higher monthly cost, cloud-vendor lock-in, conflicts with Natero's self-hosted zero-public-port VPS ethos.
3. **Full Vanilla Kubernetes (`kubeadm`) + Flux/Argo CD:** Maximum control. *Trade-off:* heavy control-plane memory and upgrade overhead for small/mid-size teams.
4. **Dual-Tier Strategy — Keep Compose for Solo VPS, Add Optional K3s + Argo CD Pull GitOps for Enterprise (Chosen):**
   - **Tier 0 (Default):** Standalone Desktop (zero server required).
   - **Tier 1 (Solo 24/7 VPS):** Rootless Docker Compose + Tailscale sidecar (`infra/docker-compose.prod.yml`).
   - **Tier 2 (Team / Enterprise GitOps):** **K3s** (lightweight CNCF K8s) + **Argo CD** (pull-based reconciliation, App-of-Apps) + **Tailscale K8s Operator** + **External Secrets Operator (`v1`) / OpenBao** + **Kyverno** + **OpenTelemetry Collector** (`infra/gitops/`).

## Decision

We will maintain **both** deployment tiers sharing the exact same hardened container images (`natero-core`, `natero-web`, `natero-sandbox`, `natero-parser`), security invariants (zero public ports, non-root, read-only rootfs, `cap_drop: [ALL]`, Decision 3=C egress denylist blocking `169.254.169.254/32` and `TCP :25`), and Apache-2.0 supply chain (Cosign keyless + SLSA L3 + SBOM):

1. **Solo VPS stays on `infra/docker-compose.prod.yml`** with zero Kubernetes dependency.
2. **Enterprise / multi-node deploys use pull-based GitOps** via **K3s + Argo CD (`v3.6.x`)** defined in `infra/gitops/`. CI never holds cluster-admin credentials; AI agents propose changes strictly via signed Git PRs, never direct `kubectl apply` against production.
3. **Supply-chain & secret policy:** All cluster secrets reconcile via **ESO `external-secrets.io/v1`** from **OpenBao** (MPL-2.0) or **Infisical** — zero plaintext secrets in Git. **Kyverno** blocks `:latest` tags, enforces Pod Security Restricted posture, and verifies Sigstore keyless image signatures (starting in `Audit` until production images are published and signed, then flipped to `Enforce`).
4. **Network isolation:** Public WAN exposure remains prohibited; ingress flows exclusively through **Tailscale K8s Operator** (`*.ts.net`). Standard K8s `NetworkPolicy` handles CIDR isolation (including `except: [169.254.169.254/32]`); port-level `TCP :25` egress blocking is enforced by host `infra/harden-vps.sh` (`iptables`/`nftables`) or optional **Cilium** L4 policy.
5. **Observability redaction:** Telemetry passes through an **OpenTelemetry Collector** configured with a secret-redaction processor before exporting to VictoriaMetrics/Loki/Tempo/Grafana.

## Consequences

- **Positive:** Solo devs keep a tiny, fast Compose stack; enterprise teams gain drift-free pull GitOps, audit trails, progressive delivery, admission-time signature enforcement, and clean zero-read secrets without rewriting Natero containers.
- **Negative / Debt:** Two deployment manifest surfaces (`infra/docker-compose.prod.yml` and `infra/gitops/`) must stay aligned on env vars, ports (`9090` API, `9464` metrics), and security posture; K3s + Argo CD + Kyverno + ESO + OTel requires ~2–4 GiB RAM minimum (4+ GiB recommended).

## Verification Gate

- Every manifest in `infra/gitops/` parses cleanly via PyYAML (`yaml.safe_load_all`), contains zero `:latest` image tags, and zero plaintext secrets/tokens.
- CI (`infra-validate` planned in M3) runs `kubeconform` + `kyverno test` + `trivy config infra/gitops/`.
- GameDay verification before promoting Tier 2 to GA: drift self-heal test, unsigned-image rejection test, and `< 15m` rollback via `git revert` + Argo CD sync.

## References

- [Enterprise Toolchain & Connection Mechanisms](../reference/enterprise-toolchain.md)
- [GitOps Starter Manifests & Bootstrap Runbook](../../infra/gitops/README.md)
- [ADR-0001: Natero Brand, Apache-2.0 Licensing & Core Local-First Architecture](ADR-0001-natero-apache2-architecture.md)
