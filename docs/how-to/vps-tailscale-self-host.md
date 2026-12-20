---
owner: "@sedam-or"
last_reviewed: "2026-12-20"
review_interval_days: 90
---

# How-To: Self-Host Natero 24/7 on a VPS with Tailscale

This guide configures a private, headless Natero instance on a single Linux VPS accessible **exclusively over your Tailscale tailnet** (`*.ts.net`). Never expose the Natero control surface to the public internet.

## Prerequisites

- A fresh Linux VPS with SSH key access (Ed25519 key recommended).
- A Tailscale account and auth key stored outside version control.
- Docker Engine / Podman with Compose v2 installed on the VPS.
- Repo files under `infra/` (`docker-compose.prod.yml`, `serve.json`, `harden-vps.sh`).

## 1. Harden the Host Before Starting Containers

1. Confirm your Ed25519 SSH public key is installed in `~/.ssh/authorized_keys` and works in a second terminal.
2. Run the idempotent hardening script as root/sudo:

   ```bash
   sudo bash infra/harden-vps.sh
   ```

3. Verify that `PasswordAuthentication` is disabled, UFW denies public incoming ports, and traffic is permitted on `tailscale0`.

## 2. Configure Secrets via Environment File

Create an unversioned environment file (`chmod 600 infra/.env.prod`) with your Tailscale auth key and provider credentials. Never commit `.env.prod` or embed tokens in `docker-compose.prod.yml`.

## 3. Start the Tailnet-Only Stack

```bash
docker compose -f infra/docker-compose.prod.yml --env-file infra/.env.prod up -d
```

## 4. Verify Private-Only Access

1. Check running containers and healthchecks:

   ```bash
   docker compose -f infra/docker-compose.prod.yml ps
   ```

2. From a device joined to your Tailscale network, open the `https://<host>.ts.net` URL shown by `tailscale status`.
3. From an **external** network (not on Tailscale), confirm ports `80`, `443`, and `8080` are closed/unreachable and no public DNS record points `studio.natero.web.id` to the VPS public IP.

## 5. Rotate Credentials & Recover Cleanly

- To restart safely without dropping data, use `docker compose -f infra/docker-compose.prod.yml restart natero-core`.
- Back up the persistent state volume on a schedule and test restoring into a staging directory.
