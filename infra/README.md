# Natero Self-Hosted VPS Deployment Runbook

Production runbook for deploying **Natero** 24/7 on a single Linux VPS (`<YOUR_VPS_IP>`, SSH port `<SSH_PORT>`), accessed privately via **Tailscale HTTPS (`*.ts.net`)** with **zero public application ports**.

> **Security rule:** Never store, commit, paste, or pass raw passwords or Tailscale auth keys in Git, chat, shell history, or Compose env values.

## Architecture Summary

- **Public `natero.web.id`** (`docs`, `templates`, `trust`, `status`, `releases`): host on static CDN/Pages (source in private `sedam-or/natero-web`), isolated from the VPS.
- **Private Control Plane (`natero-web` + `natero-core`)**: runs behind `ts-natero` (`tailscale/tailscale`) + internal `caddy` (`infra/Caddyfile`). Zero `ports:` published on the host interface.
- **Ephemeral Turbo-Mode Workers (`infra/Dockerfile.sandbox`)**: non-root (`10002`), read-only rootfs, `cap_drop: [ALL]`, `no-new-privileges`, `infra/seccomp-sandbox.json`, workspace-only mount.
- **Egress Policy (Decision 3=C)**: unrestricted outbound internet for agent builds/APIs **except** cloud metadata (`169.254.169.254/32`) and outbound SMTP (`TCP :25`), enforced by `infra/harden-vps.sh` in both `OUTPUT` and `DOCKER-USER`.
- **Untrusted Content Parser (`natero-parser`)**: `network_mode: "none"`, `read_only: true`, zero workspace mount (activated with `--profile parser` once the Jira QA parser bundle lands in M6).

## 1. Initial Bootstrap (Ed25519 Key + Credential Rotation)

From your local workstation (do **not** disable password login until key login is verified):

```bash
# 1. Generate a dedicated Ed25519 key (if you do not already have one)
ssh-keygen -t ed25519 -a 100 -f ~/.ssh/<YOUR_SSH_KEY_FILE> -C "natero-vps-admin"

# 2. Create the unprivileged deploy user on the VPS and install the public key
ssh -p <SSH_PORT> <BOOTSTRAP_USER>@<YOUR_VPS_IP>
# On VPS:
adduser natero
usermod -aG sudo natero
install -d -m 0700 -o natero -g natero /home/natero/.ssh
# Paste ONLY the contents of ~/.ssh/<YOUR_SSH_KEY_FILE>.pub into /home/natero/.ssh/authorized_keys
chmod 0600 /home/natero/.ssh/authorized_keys
chown natero:natero /home/natero/.ssh/authorized_keys

# 3. Rotate the initial VPS password interactively right after provisioning
#    (use `passwd` or your VPS provider web console; never share or log the value).
passwd
```

From a **second local terminal**, verify Ed25519 login works **before** hardening SSH:

```bash
ssh -i ~/.ssh/<YOUR_SSH_KEY_FILE> -p <SSH_PORT> natero@<YOUR_VPS_IP>
```

## 2. Harden the VPS Host

Dry-run first, then apply:

```bash
sudo DEPLOY_USER=natero SSH_PORT=<SSH_PORT> bash infra/harden-vps.sh --dry-run
sudo DEPLOY_USER=natero SSH_PORT=<SSH_PORT> bash infra/harden-vps.sh
```

What it enforces idempotently:

- Refuses to disable `PasswordAuthentication` if no Ed25519/ECDSA key exists in `authorized_keys`.
- Validates `/etc/ssh/sshd_config.d/99-natero-hardening.conf` via `sshd -t` before reloading.
- UFW: `default deny incoming`, `allow in on tailscale0`, rate-limited `<SSH_PORT>/tcp` during bootstrap.
- `natero-docker-egress-guard.service`: blocks `169.254.169.254/32` and outbound `TCP :25`, and guards `DOCKER-USER` against unsolicited public inbound.
- `fail2ban` (`sshd` jail on port `<SSH_PORT>`, incremental 1h ban after 3 failures / 10m).
- `unattended-upgrades` (security patches).

## 3. Configure Rootless Docker & Tailscale Secret

1. Install Docker Engine (Rootless) or Podman 5+ under user `natero` (`dockerd-rootless-setuptool.sh install`).
2. Create the Tailscale auth-key secret file (reusable/ephemeral pre-auth key tagged `tag:natero-vps` from Tailscale Admin):

```bash
sudo install -d -m 0700 /etc/natero/secrets
sudo install -m 0400 /dev/null /etc/natero/secrets/ts_authkey
# Populate /etc/natero/secrets/ts_authkey via editor/stdin (never shell args).
```

1. Pin every image in `infra/docker-compose.prod.yml` to an immutable `@sha256:` digest (Renovate automates updates after initial pin).

## 4. Launch the Private Stack

```bash
# Build static web bundle (when deploying from repo)
cd desktop && npm ci --ignore-scripts && npm run build:renderer && cd ..

# Start Tailscale sidecar + Caddy + natero-core + natero-web
docker compose -f infra/docker-compose.prod.yml up -d

# Verify health and confirm ZERO public ports are bound
docker compose -f infra/docker-compose.prod.yml ps
ss -tulpn | grep -E ':(80|443|8080|9090|9464)\b' || echo "OK: no public app ports"
```

*(Headless entrypoint note: `infra/Dockerfile.core` targets `node electron/main.cjs --headless`; headless extraction lands in Sprint 2 / M1. For Jira QA parser isolation in M6, add `--profile parser` once `infra/parser/parser.cjs` is built.)*

## 5. Lock Down Public SSH (Post-Tailscale Verification)

Once `tailscale status` shows `natero-vps` online AND you verify Tailscale SSH works from a **second terminal** (`ssh natero@natero-vps`):

```bash
sudo DEPLOY_USER=natero SSH_PORT=<SSH_PORT> bash infra/harden-vps.sh --lock-public-ssh
```

Verify from outside your tailnet that `<SSH_PORT>/tcp`, `80/tcp`, and `443/tcp` are closed.

## 6. Backups, Verification & Observability

- **Metrics**: Prometheus `/metrics` listens strictly on `127.0.0.1:9464` inside the `ts-natero` namespace (scrape over tailnet or local collector only).
- **Probes**: `/livez` (event-loop alive, no dependency checks), `/readyz` (state writable, Tailscale connected, not draining).
- **Backup target (RPO <= 5m, RTO <= 15m)**: Schedule encrypted (`age`) snapshots of `natero_state` every 5 minutes to off-host immutable object storage (S3/R2/B2 Object Lock). Run weekly restore checks (`PRAGMA integrity_check` once migrated to SQLite WAL) and quarterly rebuild GameDays.

## 7. GitHub Branch Protection Bootstrap

For solo-maintainer bootstrap, temporarily set `required_approving_review_count: 0` and `require_last_push_approval: false` in a copy of `.github/ruleset.json`, then restore `1` / `true` as soon as a second maintainer joins:

```bash
gh api repos/sedam-or/Natero-Agents/rulesets -X POST --input .github/ruleset.json
```
