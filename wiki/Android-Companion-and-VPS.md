# Android Companion & Optional VPS Self-Hosting

> **Local-First Principle:** Natero Desktop is 100% standalone. **Self-Hosted VPS Mode** is strictly optional; the Android Companion (`id.web.natero.companion`) connects **only** over your private Tailscale tailnet (`*.ts.net`). Zero data is collected or relayed through Natero servers.

## Android Architecture (`direct` `.apk` & Google Play `.aab`)

- **Shell:** Capacitor wrapping static `desktop/remote-web` (`zero` remote JS download).
- **Flavors:** `direct` (GitHub Releases / F-Droid, zero GMS blobs) and `play` (Google Play `.aab`, no `REQUEST_INSTALL_PACKAGES`).
- **Navigation (5 Tabs):** `Home` (`S05` CEO Hub) · `CLI` (`S07` live terminal + read-only default lock + IME bar) · `Approve` (`S08` Biometric Gate) · `Board` (`S10` Backlog / Jira QA / Loopholes) · `More` (`S11`–`S13` Office, Alerts, Security Vault, Legal).
- **Security:** Android Keystore (`AES-256-GCM`, StrongBox/TEE), `BiometricPrompt` (`BIOMETRIC_STRONG | DEVICE_CREDENTIAL`) step-up for all writes, `usesCleartextTraffic=false`, strict `*.ts.net` TLS allowlist, built-in **Read-Only Demo Mode (`S04`)**.
- **Compliance:** `targetSdk=36` (Android 16), 16 KB ELF page-size alignment, Data Safety = zero collected / zero shared, live `https://natero.web.id/privacy.html`, `>=12` opted-in testers (14 days) for personal Play accounts.

See full spec: [`docs/reference/android-companion-spec.md`](https://github.com/sedam-or/Natero-Agents/blob/main/docs/reference/android-companion-spec.md).

## Optional Self-Hosted VPS Stack (`infra/`)

- Rootless Docker (`infra/docker-compose.prod.yml`) behind Tailscale sidecar (`zero` public `80/443` ports).
- Hardened SSH key-only host script (`infra/harden-vps.sh` — Ed25519 required, UFW, fail2ban, egress guard blocking `169.254.169.254/32` and SMTP `:25`).
- Always rotate any temporary root password and enable SSH keys before running production deployment.
