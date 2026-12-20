---
owner: "@infra-devsecops"
last_reviewed: "2026-12-20"
review_interval_days: 90
status: "proposed"
applies_to: ["enterprise-gitops", "k3s", "vps-optional", "m3-prep"]
---

# Reference: Enterprise Toolchain, GitOps Stack & Safe Agent Connection Mechanisms

> **Scope Invariant:** Natero Desktop remains **100% standalone and local-first** (zero VPS, cluster, or account required). Single-VPS rootless Docker Compose (`infra/docker-compose.prod.yml`) remains the recommended **lightweight solo self-host** tier. This reference defines the **optional Enterprise / Multi-Node GitOps tier** (K3s + Argo CD) and specifies how Natero and its AI agents connect to production-grade tools **without** plaintext tokens, public ports, or bypassing Turbo-Mode compensating controls.

**License Hygiene Note:** Natero's source code is **Apache-2.0**. Several operational backends below (e.g., Grafana/Loki/Tempo AGPLv3, OpenBao MPL-2.0, Harbor Apache-2.0) run strictly as **isolated external services** over network protocols (HTTP/gRPC/OTLP/REST/CRD) and are **never** linked or bundled into Natero's Apache-2.0 binary. Prefer **OpenBao** (Linux Foundation, MPL-2.0) over HashiCorp Vault (BSL-1.1) where open-source parity matters.

## 1. Reference Architecture (Zero-Public-Port Pull GitOps)

```mermaid
flowchart TD
    Client["Developer Laptop / Android Companion (Biometric Step-Up)"] -->|"Tailscale WireGuard (*.ts.net)"| TSOp["Tailscale K8s Operator (tailnet-only Ingress)"]
    TSOp -->|"mTLS / ClusterIP (zero public ports)"| GW["Envoy Gateway / Caddy (CSP + Rate Limit)"]
    GW --> Core["natero-core (StatefulSet/Deploy, non-root, readOnlyRootFS)"]
    Core -->|"Ephemeral Job / Sandbox Pool"| Sandbox["natero-sandbox (Turbo Mode, cap_drop ALL, seccomp)"]
    Core -->|"gRPC / OTLP (redacted)"| OTel["OTel Collector -> VictoriaMetrics / Loki / Tempo / Grafana"]
    Core -->|"MCP Gateway / REST via Broker"| Ext["Issue Trackers, ChatOps, Backstage, LiteLLM/Headroom"]
    GitRepo["GitHub Repo (Signed commits, SHA-pinned CI, Cosign/SLSA L3)"] -->|"Pull reconcile (no cluster creds in CI)"| ArgoCD["Argo CD v3.6 (Least-Privilege AppProject)"]
    ArgoCD -->|"Server-Side Apply"| Core
    ArgoCD -->|"Policy Sync"| Kyverno["Kyverno v1.20 (Non-Root, No :latest, Cosign Verify)"]
    OpenBao["OpenBao v2.7 / Infisical"] -->|"external-secrets.io/v1"| ESO["External Secrets Operator v2.15"]
    ESO -->|"Short-TTL K8s Secret (memory/tmpfs)"| Core
    Sandbox -->|"Egress guard: deny 169.254.169.254/32 & TCP/25"| LLM["LLM Providers / Approved Registries (via LiteLLM + Headroom)"]
```

*Baseline host/cluster invariants (matching Decision 3=C and `infra/harden-vps.sh`):*

- **Zero public application ports** (`80/443/6443` closed on WAN; reachable only on `tailscale0` / `*.ts.net`).
- **Egress denylist:** unrestricted outbound for agent builds/APIs **except** cloud metadata (`169.254.169.254/32`) and outbound SMTP (`TCP :25`).
- **Default Turbo Mode compensating controls:** every sandbox runs non-root, `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `seccomp`, workspace-only mount, pre-task Git checkpoint ref, and daily delegation/token cap.

---

## 2. Curated Production & Enterprise Stack Matrix

### A. Orchestration & GitOps

| Tool (Version Ref) | Role | Why Chosen (RAM / Cost Fit) | Connection Mechanism | Auth Model | Read-Only Default vs Turbo Guardrail | Health / Audit Check | M3 Integration Task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **K3s** (`v1.36` / `v1.37` stable) | Lightweight CNCF Kubernetes runtime | ~512 MiB idle RAM (single-node VPS capable) yet scales to HA multi-node clusters; built-in etcd/SQLite + secrets encryption | K8s API (`6443` tailnet-only), `kubectl` CLI, Helm/Kustomize CRDs via `k8s-readonly` MCP adapter | Short-lived OIDC JWT (`kubelogin`/Keycloak) or Tailscale API proxy RBAC — zero static admin kubeconfig on agent disk | Default `ClusterRole` `view` only; Turbo agents execute edits via PR to Git, never direct `kubectl delete/apply` in prod | `GET /livez`, `GET /readyz`, kube-apiserver audit JSONL (`RequestReceived`/`ResponseComplete`), `kube-bench` CIS check | Add optional `k3s` RunnerAdapter spec + read-only cluster inspector tool |
| **Argo CD** (`v3.6.7`, chart `10.20.x`) | Pull-based declarative GitOps controller (App-of-Apps) | ~400–700 MiB RAM (core + repo-server); eliminates push-SSH cluster credentials from CI; Server-Side Diff by default | Git pull (HTTPS/SSH deploy key), Argo CD REST/gRPC API (`argocd` CLI), optional Argo CD MCP server (read-only) | OIDC SSO (Keycloak) + scoped Argo CD RBAC tokens (`p, role:natero-ro, applications, get, natero/*, allow`) | Agents **read** sync/diff/health status; deploys happen only via signed PR merge to `main` (manual approval for `prod` sync waves) | `/healthz`, Prometheus `argocd_app_sync_status` + `argocd_app_info{health_status!="Healthy"}`, audit log | Ship `infra/gitops/argocd/*` + M3 PR-to-GitOps preview status card in Natero UI |
| **Argo Rollouts** | Progressive canary / blue-green delivery + auto-rollback | ~60 MiB RAM; pairs with Prometheus/VictoriaMetrics `AnalysisTemplate` for automated error-budget rollback | `Rollout` & `AnalysisTemplate` K8s CRDs, `kubectl argo rollouts` CLI | Inherited Argo CD / K8s RBAC (no direct pod exec) | Read-only progress inspection; pause/promote/abort requires step-up human/CEO approval | `argocd_rollout_phase`, abort latency `< 60s` on error-rate spike | Document canary `AnalysisTemplate` wired to `natero_http_requests_total` |
| **Helm / Kustomize** | Templating & environment overlays (`base/` + `overlays/{dev,prod}`) | Zero daemon RAM (build-time CLI); clean DRY environment promotion without copy-pasting manifests | CLI (`helm template`, `kustomize build`) inside CI + Argo CD repo-server | Git commit signature verification; OCI chart registry pull via Workload Identity | Agents edit `overlays/dev` in isolated git worktree; `pr-gate` runs `kubeconform` + `kyverno test` | `helm lint`, `kustomize build --enable-restrict-load-restrictions`, schema diff | Add `gitops-validate` CI job for `infra/gitops/**` |

### B. CI & Artifact Supply Chain

| Tool (Version Ref) | Role | Why Chosen (RAM / Cost Fit) | Connection Mechanism | Auth Model | Read-Only Default vs Turbo Guardrail | Health / Audit Check | M3 Integration Task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **GitHub Actions** (40-char SHA pinned) | Hosted CI/CD, PR gates, release matrix | $0 for public Apache-2.0 repo; zero VPS CI CPU burn; reusable workflows | GitHub REST/GraphQL API, signed webhooks, `gh` CLI via `IssueTrackerPort` / `CiPort` | Fine-grained GitHub App installation token (1h TTL) + OIDC (`id-token: write`, no long-lived deploy secrets) | Read run logs/checks by default; Turbo agents open draft PRs, **never** force-push `main` or modify `.github/workflows/**` unreviewed | `pr-gate-summary`, `security-gate-summary`, OpenSSF Scorecard `>= 8.0` | Expose CI run summary inside Natero Agent Mail / Inbox |
| **Sigstore Cosign + SLSA L3** | Keyless artifact/image signing & provenance attestation | Zero key-management ops; cryptographic proof linking binary/image digest to exact workflow commit | OCI referrer tags + Rekor transparency log; `cosign verify` / `gh attestation verify` | Fulcio short-lived OIDC cert (GitHub Actions issuer) | Read/verify-only inside cluster & desktop auto-updater; signing restricted to protected release workflow | Rekor inclusion proof, Kyverno `verifyImages` audit report | Wire `infra/gitops/policies/kyverno-supply-chain.yaml` `verifyImages` rule |
| **GHCR / Harbor** | OCI container & Helm chart registry | **GHCR**: $0 public, zero RAM. **Harbor** (Apache-2.0): ~1–2 GiB RAM for air-gapped/on-prem enterprise with built-in Trivy + robot accounts | OCI Distribution API v2 (`docker`/`podman`/`oras`), webhook on push | GHCR: `GITHUB_TOKEN` (ephemeral). Harbor: short-TTL robot account via ESO + OIDC | Pull-only in cluster (`imagePullSecrets` from ESO); push restricted to release CI | Digest immutability check (tag-overwrite disabled), vulnerability scan age `< 24h` | Add Harbor overlay notes to `infra/gitops/README.md` |
| **Trivy** | FS, container, IaC, secret & license scanner | Zero persistent daemon in CI (CLI binary); single tool covers CVE + misconfig + Apache-2.0 license gate | CLI JSON/SARIF output, K8s `trivy-operator` CRD (`VulnerabilityReport`) optional | Read-only registry pull token; SARIF upload via `security-events: write` | Read-only reporting; Critical/High CVE blocks promotion (`exit-code: 1`) | Daily scan cron, OpenVEX expiry `<= 30d` | Surface `trivy` summary in M3 release readiness card |
| **Kyverno** (`v1.20.0`, chart `3.10.0`) | Kubernetes-native policy-as-code & admission controller | YAML-native (no Rego learning curve); ~150–300 MiB RAM; verifies Cosign signatures natively | K8s Mutating/Validating Admission Webhook + `PolicyReport` CRD | K8s API mTLS + dedicated least-privilege ServiceAccount | Agents **cannot** bypass admission (`ClusterPolicy` immutable by non-admin); exceptions require time-bound `PolicyException` PR | `kyverno_policy_results_total{rule_result="fail"}`, `Audit` -> `Enforce` rollout | Validate `infra/gitops/policies/kyverno-supply-chain.yaml` in CI |

### C. Secrets & Identity

| Tool (Version Ref) | Role | Why Chosen (RAM / Cost Fit) | Connection Mechanism | Auth Model | Read-Only Default vs Turbo Guardrail | Health / Audit Check | M3 Integration Task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **External Secrets Operator** (`v2.15.0`, `external-secrets.io/v1`) | Syncs external secret stores into K8s `Secret` objects | ~60 MiB RAM; keeps **zero** plaintext secrets in Git repos or Helm values | K8s CRDs (`SecretStore`, `ClusterSecretStore`, `ExternalSecret`) | K8s ServiceAccount projected JWT (OIDC/Kubernetes Auth) — zero static root token | Agents never read `Secret` values directly; only reference `envFrom`/`secretKeyRef` names via Zero-Read Broker | `externalsecret_status_condition{condition="Ready",status="True"}`, refresh lag `< 15m` | Ship `infra/gitops/secrets/externalsecret-natero.yaml` |
| **OpenBao** (`v2.7.3`) *or* **Infisical** | Secret vault / KMS (Apache-2.0/MPL-2.0 friendly; dynamic creds) | **OpenBao**: ~128–256 MiB RAM (single-node Raft), Linux Foundation MPL-2.0 (avoids Vault BSL-1.1). **Infisical**: ~512 MiB, polished team UI | HTTPS REST/gRPC API, `bao` CLI, ESO `vault` provider | AppRole/K8s JWT auth, short-TTL leases, namespace sealing, auto-unseal KMS | **Zero-Read Secret Broker**: proxy injects credentials outbound; Turbo sandboxes never receive raw master keys | Seal status (`/sys/health`), audit device log, lease TTL `< 1h` | Implement `SecretBrokerPort` adapter interface in M2/M3 |
| **Keycloak** (optional Enterprise) | Self-hosted OIDC/SAML SSO & MFA identity provider | ~512 MiB–1 GiB RAM (Quarkus); skip on solo VPS (use Tailscale WhoIs instead), enable for multi-team Enterprise | OIDC Discovery / OAuth2 PKCE / JWKS HTTPS, SCIM webhook | WebAuthn/Passkey + TOTP MFA; PKCE public client for Desktop/Android; confidential client for Argo CD/Grafana | Read-only `/userinfo` & RBAC group claims (`natero-admins`, `natero-devs`, `natero-auditors`) | Token expiry `<= 15m` for write scope, login audit events | Document Keycloak realm JSON spec for Enterprise tier |

### D. Zero-Trust Networking

| Tool (Version Ref) | Role | Why Chosen (RAM / Cost Fit) | Connection Mechanism | Auth Model | Read-Only Default vs Turbo Guardrail | Health / Audit Check | M3 Integration Task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Tailscale K8s Operator** (`v1.106.6`) | Private WireGuard mesh ingress (`*.ts.net`) & API server proxy | ~50–100 MiB RAM per proxy pod; zero public IPs/ports, auto-TLS certs, phone-to-VPS native | `Ingress` (`ingressClassName: tailscale`), `Service` annotation, K8s API proxy | Tailnet ACL tags (`tag:natero-vps`, `tag:natero-k8s`), WhoIs identity + `action: check` SSH re-auth | Default tailnet ACL allows read-only view; write/Turbo routes require step-up token / Android `BiometricPrompt` | `tailscale status --json`, `natero_tailscale_whois_rejects_total`, cert expiry `< 14d` | Add optional Tailscale Operator Helm values to `infra/gitops/` |
| **Caddy** (`2.9.x`) *or* **Envoy Gateway** | L7 internal reverse proxy, CSP headers, rate limiting, WebSocket routing | **Caddy**: ~30 MiB RAM (solo VPS). **Envoy Gateway**: ~150 MiB RAM, CNCF Gateway API standard for multi-service K3s | `Gateway` / `HTTPRoute` CRDs (Envoy) or `Caddyfile` (Compose) | Internal ClusterIP only; verifies upstream `Host` + injects CSP/HSTS/no-referrer headers | Agents never edit ingress routing directly in prod; PR-reviewed route changes only | 5xx ratio, p99 latency `< 50ms`, ZAP header scan | Keep `infra/Caddyfile` for Compose; document Envoy `HTTPRoute` in M3+ |
| **Cilium** (optional eBPF CNI) | L3/L4/L7 `NetworkPolicy` + mTLS (WireGuard) + DNS-aware egress | ~300–500 MiB RAM (node agent); replaces kube-proxy & adds FQDN/port-level rules (native `TCP/25` block!) | `CiliumNetworkPolicy` CRD, Hubble gRPC flow stream | Node-to-node WireGuard/SPIFFE identity | Default-deny all namespaces; explicit DNS/API/OTel allowlist; blocks `169.254.169.254/32` & `TCP/25` | Hubble dropped-packet flow alerts, `natero_egress_blocked_total` | Pair with `infra/gitops/policies/networkpolicy-default-deny.yaml` |

### E. Observability & FinOps

| Tool (Version Ref) | Role | Why Chosen (RAM / Cost Fit) | Connection Mechanism | Auth Model | Read-Only Default vs Turbo Guardrail | Health / Audit Check | M3 Integration Task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **OpenTelemetry Collector** (chart `0.184.x`, binary `0.166.0+`) | Unified vendor-neutral telemetry pipeline (traces, metrics, logs) | ~128–256 MiB RAM (`memory_limiter` capped); single agent avoids SDK lock-in | OTLP gRPC (`4317`) / OTLP HTTP (`4318`), Prometheus scrape (`9464`) | Cluster-internal mTLS or NetworkPolicy-restricted namespace; zero external egress by default | Read-only export; `redaction` processor scrubs tokens/keys/PATs **before** leaving pod | `otelcol_exporter_send_failed_spans`, dropped-span ratio `== 0`, redaction unit test | Ship `infra/gitops/observability/otel-collector-values.yaml` |
| **VictoriaMetrics** *(or Prometheus)* | Metrics TSDB & SRE alerting (`vmalert` / Alertmanager) | VictoriaMetrics single-node uses ~3–5× less RAM than Prometheus (~200 MiB vs ~1 GiB) with PromQL compatibility | PromQL HTTP API (read-only), Prometheus remote-write (`8428`) | Tailnet-only auth proxy / OIDC; read-only API token for agent queries | Agents query PromQL read-only to diagnose regressions; cannot silence/delete alerts | Error-budget burn alerts (`14.4x/1h` fast, `3x/24h` slow) | Wire `natero_*` SLI dashboard JSON in M4 |
| **Grafana + Loki + Tempo** | Dashboards, structured log aggregation, distributed traces | ~400–800 MiB combined (tuned single-binary monolithic mode for VPS); correlates `trace_id` end-to-end | HTTP REST API, Grafana MCP server (read-only), LogQL/TraceQL | OIDC SSO (Keycloak) + Viewer-scoped ServiceAccount token for agents | Read-only query mode; dashboard mutations via Git-synced ConfigMaps (GitOps) | Dashboard provisioning sync, retention cap (7–14d VPS / 30–90d Ent) | Add starter Grafana JSON dashboard to `infra/gitops/observability/` |
| **Sentry** *(self-hosted or SaaS opt-in)* | Crash/exception tracking for Desktop, `remote-web` & Android | SaaS free tier = 0 VPS RAM; self-hosted needs ~8+ GiB RAM (Enterprise only) | HTTPS ingest DSN (opt-in only), REST API webhook for issue triage | Scoped read-only API token via ESO; strict PII/secret `beforeSend` scrubber | Off by default in Natero (privacy-first); opt-in read-only crash summary into Bug board | Crash-free session SLO `>= 99.5%` | Map to `TelemetryPort` opt-in setting |
| **OpenCost** (optional FinOps) | Per-namespace / per-agent-sandbox CPU/RAM cost allocation | ~64 MiB RAM; exposes Prometheus metrics showing real infra cost per workspace | REST API (`/allocation/compute`) + Prometheus metrics (`9003`) | Read-only K8s API (`get/list` pods/nodes) | Read-only reporting fed into CEO Copilot budget digest | Reconciliation check vs VPS/cloud invoice delta `< 10%` | Combine infra cost with LLM token spend in M4 |

### F. AI / Agentic Ops & Governance

| Tool (Version Ref) | Role | Why Chosen (RAM / Cost Fit) | Connection Mechanism | Auth Model | Read-Only Default vs Turbo Guardrail | Health / Audit Check | M3 Integration Task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **LiteLLM Proxy + Headroom** | Unified LLM gateway (routing, fallbacks, per-key spend caps) + reversible context compression (CCR, 50–90% fewer tokens) | LiteLLM ~250 MiB + Headroom sidecar ~150 MiB; cuts runaway API bills dramatically across multi-agent fleets | OpenAI/Anthropic-compatible HTTP (`/v1/chat/completions`, `/v1/messages`), `headroom_retrieve` MCP tool | Virtual short-TTL per-agent API keys mapped to room budget; real provider keys stay inside proxy (never inside `natero-sandbox`!) | Hard daily budget & model-family allowlist enforced server-side (backs Anti-Yes-Man diversity!); blocks unauthorized model calls (`429`) | Spend vs cap alert (`80%` warn / `100%` block), cache hit ratio, fallback error rate | Integrate optional `NATERO_LLM_GATEWAY_URL` + Headroom profile in M3/M4 |
| **MCP Gateway** (in-cluster proxy) | Centralized policy, allowlist & audit proxy for external MCP servers | ~64–128 MiB RAM; stops each Turbo agent from holding raw third-party MCP credentials | Streamable HTTP / stdio-to-HTTP bridge, JSON-RPC 2.0 | Per-agent ephemeral scoped token (256-bit, `timingSafeEqual`) + per-tool ACL | Explicit tool allowlist (`read_*` default; `write_*`/`delete_*` gated by capability + audit log) | Denied tool-call counter, JSON-RPC latency p99, payload size cap `1 MiB` | Align with `natero-mcp.cjs` UDS/token contract |
| **Langfuse** *or* **Arize Phoenix** | Agent trace inspection, prompt versioning & regression evals | **Phoenix**: ~256–512 MiB RAM (SQLite/Postgres). **Langfuse**: richer team eval UI (~1 GiB+ Postgres/ClickHouse) | OTLP GenAI semantic conventions (`openinference` / `gen_ai.*`), REST SDK | Project-scoped ingest key via ESO; secret-redaction processor strips code/keys if configured | Read-only trace review; eval gate flags Anti-Yes-Man regression before prompt rollout | Eval pass-rate baseline, prompt-injection canary suite score | Optional M4 observability exporter (`TelemetryPort`) |

### G. Work Management, Comms & Developer Portal

| Tool (Version Ref) | Role | Why Chosen (RAM / Cost Fit) | Connection Mechanism | Auth Model | Read-Only Default vs Turbo Guardrail | Health / Audit Check | M3 Integration Task |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **GitHub Issues / Linear / Jira** | Issue tracking, AC-to-code QA verification, backlog sync | SaaS / existing repo tools (0 VPS RAM); unified under Natero `IssueTrackerPort` | REST v3 / GraphQL API, HMAC-verified webhooks, restricted `natero-parser` sanitization | Fine-grained OAuth / PAT stored in `safeStorage` (desktop) or ESO/OpenBao (cluster) | **Untrusted input** runs through `natero-parser` (`network_mode: none`, Zod output, `<untrusted_data>` framing); write/transition requires approval/policy | Webhook HMAC verify failures, parser schema rejects | Deliver `IssueTrackerPort` contract (`GitHub` first, `Linear`/`Jira` M6) |
| **Slack / Discord / Telegram** | Asynchronous ChatOps alerts, CEO digests & approval prompts | $0 infra (0 VPS RAM); unified under `ChatOpsAdapter` | Socket Mode / Bot WebSocket / HMAC-signed webhook (zero public inbound ports preferred) | Allowlisted workspace + user IDs only; bot tokens in Zero-Read Broker | Read/notify default; mutating commands require signed user ID + **15m step-up approval** for Turbo/deploy actions | Message delivery SLA, unauthorized sender rejects | Deliver `ChatOpsAdapter` interface spec (adapters land M6) |
| **Backstage** (optional Enterprise) | Internal developer portal & service/agent catalog | ~1–2 GiB RAM (enterprise 20+ devs only; skip for solo/small teams — use Diátaxis docs instead) | `catalog-info.yaml` Git sync, TechDocs, Argo CD / Scorecard plugins | Keycloak OIDC + read-only catalog tokens | Read-only service ownership, SLO, runbook & ADR discovery | Stale `last_reviewed` doc check, broken owner links | Optional Enterprise M7 RFC |

---

## 3. Universal Agent-to-Tool Safety Rules (All Integrations)

1. **Zero plaintext credentials in agent sandboxes or Git:** agents never receive raw DB passwords, cloud keys, GitHub admin PATs, or OpenBao root tokens. All outbound auth flows through **Zero-Read Broker / LiteLLM / ESO / `natero-mcp.cjs`**.
2. **Pull over push for production mutation:** AI agents propose changes by opening signed/scoped **Git PRs**; **Argo CD** reconciles cluster state after CI (`pr-gate`, `security-gate`, `kyverno test`) and human/CODEOWNERS approval.
3. **Untrusted external text isolation:** Jira/Linear/GitHub issue bodies, PR comments, Slack messages, and web fetches pass through `natero-parser` (`network_mode: none`, non-root, read-only, Zod schema) before entering an Executor agent prompt.
4. **Fail-closed & auditable:** unknown scopes, invalid HMAC signatures, expired tokens, missing `workspace_path`, or redaction-processor failures return explicit errors (`401`/`403`/`503`) and increment Prometheus audit counters.
5. **Solo-first pragmatism (*Less Building, More Shipping*):** start with **Desktop local-first** -> add **Docker Compose + Tailscale** when 24/7 uptime is needed -> adopt **K3s + Argo CD + OpenBao + Kyverno + OTel** only when multi-node HA, team RBAC, or regulated audit trails justify the RAM and ops footprint.

## 4. Related Artifacts

- [ADR-0002: Enterprise GitOps Toolchain (K3s + Argo CD)](../adrs/ADR-0002-enterprise-gitops-toolchain.md)
- [GitOps Starter Manifests & Bootstrap Runbook](../../infra/gitops/README.md)
- [Solo VPS Compose Runbook](../../infra/README.md)
- [Environment Variables & MCP Contract](env-and-mcp.md)
