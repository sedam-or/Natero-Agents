# Natero Enterprise GitOps Starter (`K3s` + `Argo CD`)

> **Optional Tier Only.** Natero Desktop is standalone and local-first, and `infra/docker-compose.prod.yml` is the recommended lightweight solo-VPS deployment. Use `infra/gitops/` when you need multi-node HA, pull-based GitOps drift healing, admission-time Cosign verification, RBAC, or regulated audit trails (recommended **>= 4 GiB RAM, 2+ vCPU**).
>
> **Zero Secrets Rule:** Never commit plaintext secrets, kubeconfigs, Tailscale auth keys, OpenBao root tokens, or raw credentials to Git. All image tags/digests marked `<PIN_...>` must be pinned before production sync.

## Directory Layout

| Path | Purpose |
| --- | --- |
| `k3s/install-config.yaml` | Hardened K3s server config (zero Traefik/ServiceLB public ingress, secrets encryption, audit log, `0600` kubeconfig) |
| `argocd/appproject-natero.yaml` | Least-privilege `AppProject` (pinned `sourceRepos`, explicit namespaces, scoped RBAC, minimal cluster resources) |
| `argocd/application-natero.yaml` | Pull-based `Application` (auto-sync, `prune`, `selfHeal`, backoff retry, `ServerSideApply=true`, pinned `targetRevision`) |
| `policies/kyverno-supply-chain.yaml` | `ClusterPolicy` banning `:latest`, enforcing Pod Security Restricted (`non-root`, `readOnlyRootFilesystem`, drop `ALL`, `RuntimeDefault`), plus keyless Cosign `verifyImages` (`Audit` -> `Enforce`) |
| `policies/networkpolicy-default-deny.yaml` | Default-deny `Ingress`/`Egress` + explicit allow for DNS, tailnet proxy -> API `9090`, monitoring -> metrics `9464`, OTel `4317/4318`, and `169.254.169.254/32` exclusion |
| `observability/otel-collector-values.yaml` | Minimal non-root OTel Collector Helm values with secret-redaction processor (`memory_limiter` capped) |
| `observability/networkpolicy-allow-otel.yaml` | Ingress allowlist in `monitoring` ns (kept outside `policies/` so Argo CD `natero` AppProject never writes to `monitoring`) |
| `secrets/externalsecret-natero.yaml` | `external-secrets.io/v1` `SecretStore` + `ExternalSecret` pulling Natero secrets from OpenBao (with Infisical swap note) |

## Bootstrap Runbook

### 0. Host Hardening First

Run `infra/harden-vps.sh` first so UFW (`allow in on tailscale0`, deny WAN inbound) and Decision 3=C egress blocks (`169.254.169.254/32` **and** `TCP :25`, which standard K8s `NetworkPolicy` cannot express by port-deny alone) are active at the host kernel level.

### 1. Install Hardened K3s

```bash
sudo install -d -m 0750 /etc/rancher/k3s /var/lib/rancher/k3s/server/logs
sudo install -m 0600 infra/gitops/k3s/install-config.yaml /etc/rancher/k3s/config.yaml
# Set your node's *.ts.net MagicDNS hostname in tls-san before running:
# Install pinned K3s version (check https://update.k3s.io/v1-release/channels)
curl -sfL https://get.k3s.io | INSTALL_K3S_VERSION="v1.36.0+k3s1" sh -s - server
sudo kubectl get nodes
```

*(Verify CIS profile alignment with `kube-bench` and copy kubeconfig only via Tailscale SSH; never mount admin kubeconfig inside agent sandboxes.)*

### 2. Create Locked Namespaces (Pod Security Admission: `restricted`)

```bash
for ns in natero-system natero-sandboxes argocd external-secrets kyverno monitoring tailscale; do
  kubectl create namespace "$ns" --dry-run=client -o yaml | kubectl apply -f -
done
kubectl label namespace natero-system natero-sandboxes \
  pod-security.kubernetes.io/enforce=restricted \
  pod-security.kubernetes.io/warn=restricted --overwrite
```

### 3. Install Tailscale Kubernetes Operator (Tailnet-Only Access)

Create OAuth client credentials tagged `tag:k8s-operator` in Tailscale Admin, supply them interactively (never commit to Git), then install:

```bash
helm repo add tailscale https://pkgs.tailscale.com/helmcharts && helm repo update
helm upgrade --install tailscale-operator tailscale/tailscale-operator \
  --namespace tailscale \
  --version 1.106.6 \
  --set-string operatorConfig.hostname=natero-k3s-operator \
  --set-string oauth.clientId="${TS_OAUTH_CLIENT_ID}" \
  --set-string oauth.clientSecret="${TS_OAUTH_CLIENT_SECRET}"
```

### 4. Install Kyverno, ESO (`v1`), OpenBao & OTel Collector

```bash
# Kyverno (chart 3.10.0 / app v1.20.0)
helm repo add kyverno https://kyverno.github.io/kyverno/
helm upgrade --install kyverno kyverno/kyverno \
  --namespace kyverno --version 3.10.0 --set admissionController.replicas=1

# External Secrets Operator (chart 2.15.0, uses external-secrets.io/v1)
helm repo add external-secrets https://charts.external-secrets.io
helm upgrade --install external-secrets external-secrets/external-secrets \
  --namespace external-secrets --version 2.15.0 --set installCRDs=true

# OpenTelemetry Collector (chart 0.184.x)
helm repo add open-telemetry https://open-telemetry.github.io/opentelemetry-helm-charts
helm upgrade --install otel-collector open-telemetry/opentelemetry-collector \
  --namespace monitoring --version 0.184.0 \
  -f infra/gitops/observability/otel-collector-values.yaml
```

Apply baseline policies & secret contract (after provisioning OpenBao/Infisical and verifying `SecretStore` service URL):

```bash
kubectl apply -f infra/gitops/observability/networkpolicy-allow-otel.yaml
kubectl apply -f infra/gitops/policies/networkpolicy-default-deny.yaml
kubectl apply -f infra/gitops/policies/kyverno-supply-chain.yaml
kubectl apply -f infra/gitops/secrets/externalsecret-natero.yaml
```

*Flip `verify-natero-image-signatures` in `kyverno-supply-chain.yaml` from `Audit` to `Enforce` immediately once CI publishes Cosign-signed GHCR/Harbor images.*

### 5. Install Argo CD (`v3.6.x`) & Register Natero App

```bash
helm repo add argo https://argoproj.github.io/argo-helm && helm repo update
helm upgrade --install argocd argo/argo-cd \
  --namespace argocd --version 10.20.0 \
  --set server.insecure=true \
  --set configs.params."server\.rootpath"=""
# Expose argocd-server strictly through Tailscale Ingress (never LoadBalancer/NodePort!)
kubectl apply -f infra/gitops/argocd/appproject-natero.yaml
# Replace <PIN_RELEASE_TAG_OR_COMMIT_SHA> in application-natero.yaml before applying:
kubectl apply -f infra/gitops/argocd/application-natero.yaml
```

### 6. Verify Sync, Policy & Zero Public Exposure

```bash
kubectl -n argocd get applications.argoproj.io natero-prod
kubectl get clusterpolicy
kubectl -n natero-system get externalsecret,networkpolicy,pods
ss -tulpn | grep -E ':(80|443|8080|9090|9464)\b' || echo "OK: zero public app ports"
```

## Day-2 Notes & Rollback

- **Drift Self-Heal:** manual `kubectl` mutations in `natero-system` are automatically reverted by Argo CD (`selfHeal: true`).
- **Rollback (`RTO <= 15m`):** revert the offending commit in Git (`git revert <sha>`) or pin `targetRevision` to the previous signed release tag — Argo CD reconciles cleanly without needing direct shell access.
- **Enterprise Harbor option:** replace `ghcr.io/sedam-or/*` in `kyverno-supply-chain.yaml` and `appproject-natero.yaml` with your private Harbor hostname and add an ESO-synced pull secret.
