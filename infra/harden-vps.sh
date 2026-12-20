#!/usr/bin/env bash
# Natero VPS Hardening Script (Idempotent, Ubuntu/Debian)
# Safe bootstrap order:
#   1. Verify an Ed25519/valid SSH public key exists BEFORE disabling PasswordAuthentication.
#   2. Validate sshd_config with `sshd -t` BEFORE reloading sshd.
#   3. Configure UFW (deny incoming, allow tailscale0; keep rate-limited SSH_PORT until --lock-public-ssh).
#   4. Enforce DOCKER-USER inbound guard + Decision 3=C egress blocks (169.254.169.254/32, TCP :25).
#   5. Configure fail2ban (sshd jail) and unattended-upgrades.
#
# Usage:
#   sudo DEPLOY_USER=natero SSH_PORT=<SSH_PORT> bash infra/harden-vps.sh
#   sudo DEPLOY_USER=natero SSH_PORT=<SSH_PORT> bash infra/harden-vps.sh --lock-public-ssh   # ONLY after testing Tailscale SSH!
#
# SECURITY: Never stores, accepts, or prints raw passwords.

set -euo pipefail

DEPLOY_USER="${DEPLOY_USER:-natero}"
SSH_PORT="${SSH_PORT:-}"
LOCK_PUBLIC_SSH=0
DRY_RUN=0

for arg in "$@"; do
  case "$arg" in
    --lock-public-ssh) LOCK_PUBLIC_SSH=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help)
      sed -n '2,15p' "$0"
      exit 0
      ;;
    *)
      echo "[harden-vps] Unknown argument: $arg" >&2
      exit 2
      ;;
  esac
done

run() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] $*"
  else
    "$@"
  fi
}

if [[ "$DRY_RUN" -eq 0 && "$(id -u)" -ne 0 ]]; then
  echo "[harden-vps] ERROR: Run as root (sudo)." >&2
  exit 1
fi

if [[ -z "$SSH_PORT" ]] || ! [[ "$SSH_PORT" =~ ^[0-9]+$ ]] || (( SSH_PORT < 1 || SSH_PORT > 65535 )); then
  echo "[harden-vps] ERROR: Set a valid numeric SSH_PORT explicitly (e.g. SSH_PORT=2222)." >&2
  exit 1
fi

if ! [[ "$DEPLOY_USER" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]]; then
  echo "[harden-vps] ERROR: Invalid DEPLOY_USER='$DEPLOY_USER'." >&2
  exit 1
fi

# 1. Pre-flight: require an installed SSH public key BEFORE disabling password authentication.
AUTH_KEYS_FILE=""
if [[ "$DEPLOY_USER" == "root" ]]; then
  AUTH_KEYS_FILE="/root/.ssh/authorized_keys"
else
  AUTH_KEYS_FILE="/home/${DEPLOY_USER}/.ssh/authorized_keys"
fi

if [[ "$DRY_RUN" -eq 0 ]]; then
  if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
    echo "[harden-vps] ERROR: User '${DEPLOY_USER}' does not exist. Create it and install your Ed25519 key first." >&2
    exit 1
  fi
  if [[ ! -s "$AUTH_KEYS_FILE" ]] || ! grep -Eq '^(ssh-ed25519|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com) ' "$AUTH_KEYS_FILE"; then
    echo "[harden-vps] ABORT: No Ed25519/ECDSA public key found in ${AUTH_KEYS_FILE}." >&2
    echo "[harden-vps] Refusing to disable PasswordAuthentication to prevent lockout." >&2
    exit 1
  fi
  echo "[harden-vps] Verified SSH public key present in ${AUTH_KEYS_FILE}."
fi

# 2. Packages (idempotent)
export DEBIAN_FRONTEND=noninteractive
run apt-get update -qq
run apt-get install -y --no-install-recommends \
  ufw \
  fail2ban \
  unattended-upgrades \
  iptables \
  ca-certificates \
  curl

# 3. SSH hardening drop-in (validated with `sshd -t` before reload)
SSHD_DROPIN="/etc/ssh/sshd_config.d/99-natero-hardening.conf"
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[dry-run] write ${SSHD_DROPIN} (Port ${SSH_PORT}, key-only Ed25519, PermitRootLogin no, PasswordAuthentication no, AllowUsers ${DEPLOY_USER})"
else
  mkdir -p /etc/ssh/sshd_config.d
  cat > "${SSHD_DROPIN}.tmp" <<EOF
# Managed by Natero infra/harden-vps.sh
Port ${SSH_PORT}
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AuthenticationMethods publickey
AllowUsers ${DEPLOY_USER}
AllowAgentForwarding no
AllowTcpForwarding no
X11Forwarding no
PermitEmptyPasswords no
MaxAuthTries 3
LoginGraceTime 30
ClientAliveInterval 300
ClientAliveCountMax 2
KexAlgorithms curve25519-sha256,curve25519-sha256@libssh.org
Ciphers chacha20-poly1305@openssh.com,aes256-gcm@openssh.com,aes128-gcm@openssh.com
MACs hmac-sha2-512-etm@openssh.com,hmac-sha2-256-etm@openssh.com
EOF
  chmod 0644 "${SSHD_DROPIN}.tmp"
  if ! sshd -t -f /etc/ssh/sshd_config; then
    rm -f "${SSHD_DROPIN}.tmp"
    echo "[harden-vps] ERROR: Existing sshd_config failed validation." >&2
    exit 1
  fi
  mv "${SSHD_DROPIN}.tmp" "${SSHD_DROPIN}"
  if ! sshd -t; then
    rm -f "${SSHD_DROPIN}"
    echo "[harden-vps] ERROR: New sshd drop-in failed validation; reverted ${SSHD_DROPIN}." >&2
    exit 1
  fi
  systemctl reload ssh || systemctl reload sshd
  echo "[harden-vps] Applied and reloaded ${SSHD_DROPIN}."
fi

# 4. UFW firewall
run ufw --force default deny incoming
run ufw --force default allow outgoing
run ufw allow in on tailscale0 comment "Natero tailnet access"

if [[ "$LOCK_PUBLIC_SSH" -eq 1 ]]; then
  if [[ "$DRY_RUN" -eq 0 ]]; then
    if ! command -v tailscale >/dev/null 2>&1 || ! tailscale status >/dev/null 2>&1; then
      echo "[harden-vps] ABORT: --lock-public-ssh requested, but tailscale is not active/connected." >&2
      exit 1
    fi
  fi
  run ufw delete limit "${SSH_PORT}/tcp" || true
  run ufw delete allow "${SSH_PORT}/tcp" || true
  echo "[harden-vps] Public port ${SSH_PORT}/tcp removed; SSH is now tailnet-only."
else
  run ufw limit "${SSH_PORT}/tcp" comment "Bootstrap SSH rate-limited until Tailscale SSH verified"
fi

# Block cloud metadata SSRF and outbound SMTP (Decision 3=C) via UFW outbound rules as well
run ufw deny out to 169.254.169.254/32 comment "Block cloud metadata SSRF"
run ufw deny out proto tcp to any port 25 comment "Block outbound SMTP :25"
run ufw --force enable

# 5. DOCKER-USER guard + container egress blocks (Decision 3=C)
# Docker bypasses UFW for forwarded container traffic; install an idempotent host script + systemd unit.
FW_SCRIPT="/usr/local/sbin/natero-docker-egress-guard.sh"
FW_UNIT="/etc/systemd/system/natero-docker-egress-guard.service"
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[dry-run] install ${FW_SCRIPT} and ${FW_UNIT} (DOCKER-USER + OUTPUT blocks for 169.254.169.254/32 & TCP :25)"
else
  cat > "$FW_SCRIPT" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

# Host OUTPUT blocks (idempotent)
iptables -C OUTPUT -d 169.254.169.254/32 -j REJECT 2>/dev/null || \
  iptables -I OUTPUT 1 -d 169.254.169.254/32 -j REJECT
iptables -C OUTPUT -p tcp --dport 25 -j REJECT 2>/dev/null || \
  iptables -I OUTPUT 1 -p tcp --dport 25 -j REJECT

# DOCKER-USER chain exists when Docker is installed
if iptables -L DOCKER-USER -n >/dev/null 2>&1; then
  # Decision 3=C: block container egress to cloud metadata and SMTP :25
  iptables -C DOCKER-USER -d 169.254.169.254/32 -j DROP 2>/dev/null || \
    iptables -I DOCKER-USER 1 -d 169.254.169.254/32 -j DROP
  iptables -C DOCKER-USER -p tcp --dport 25 -j DROP 2>/dev/null || \
    iptables -I DOCKER-USER 1 -p tcp --dport 25 -j DROP
  # Prevent unsolicited public inbound reaching containers (allow tailscale0, lo, established)
  iptables -C DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN 2>/dev/null || \
    iptables -I DOCKER-USER 1 -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
  iptables -C DOCKER-USER -i tailscale0 -j RETURN 2>/dev/null || \
    iptables -A DOCKER-USER -i tailscale0 -j RETURN
  iptables -C DOCKER-USER -i lo -j RETURN 2>/dev/null || \
    iptables -A DOCKER-USER -i lo -j RETURN
fi
EOF
  chmod 0750 "$FW_SCRIPT"
  cat > "$FW_UNIT" <<EOF
[Unit]
Description=Natero Docker Inbound Guard & Egress Denylist (169.254.169.254, TCP :25)
After=network-online.target docker.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=${FW_SCRIPT}
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable --now natero-docker-egress-guard.service
fi

# 6. fail2ban (sshd jail)
JAIL_FILE="/etc/fail2ban/jail.d/natero-sshd.local"
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[dry-run] write ${JAIL_FILE} (port=${SSH_PORT}, backend=systemd, maxretry=3, bantime=1h)"
else
  cat > "$JAIL_FILE" <<EOF
[sshd]
enabled = true
port = ${SSH_PORT}
backend = systemd
findtime = 10m
maxretry = 3
bantime = 1h
bantime.increment = true
EOF
  systemctl enable --now fail2ban
  systemctl restart fail2ban
fi

# 7. Unattended security upgrades
if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[dry-run] enable unattended-upgrades"
else
  cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
  systemctl enable --now unattended-upgrades
fi

cat <<EOF

[harden-vps] COMPLETE.
Next mandatory steps (verify in a SECOND SSH session before closing this one):
  1. Test Ed25519 login:   ssh -p ${SSH_PORT} ${DEPLOY_USER}@<VPS_IP>
  2. Rotate initial OS login credentials locally via \`passwd\` or your VPS provider console.
  3. Enable Tailscale SSH: \`sudo tailscale up --ssh --advertise-tags=tag:natero-vps\`
  4. Verify Tailscale SSH from your laptop/phone: \`ssh ${DEPLOY_USER}@natero-vps\`
  5. Only after step 4 succeeds, remove public SSH port ${SSH_PORT}:
       sudo DEPLOY_USER=${DEPLOY_USER} SSH_PORT=${SSH_PORT} bash infra/harden-vps.sh --lock-public-ssh
EOF
