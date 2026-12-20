#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# Create a clean, disposable Windows 11 QA VM in VMware Workstation (fail-closed disk guard).
set -euo pipefail

VM_NAME="Natero-Win11-QA"
VM_ROOT="${HOME}/vmware"
WIN_ISO="${HOME}/Downloads/Windows11_Client_x64_en-us_26300_9457.iso"
QA_DIR="/tmp/natero-win-qa"
MIN_FREE_GB=25
VCPUS=4
RAM_MB=4096
DISK_SIZE="40GB"
NETWORK_MODE="none"
ENABLE_3D="FALSE"
FORCE=0
START_MODE=""

usage() {
  cat <<'EOF'
Usage: create-win11-vm.sh [options]

Options:
  --name NAME          VM display name / folder (default: Natero-Win11-QA)
  --vm-root DIR        Parent VMware folder (default: ~/vmware)
  --win-iso PATH       Windows 11 ISO path
  --qa-dir DIR         Dir containing autounattend.iso & natero-qa-payload.iso (default: /tmp/natero-win-qa)
  --min-free-gb N      Refuse creation if free disk < N GB (default: 25)
  --vcpus N            CPU cores (default: 4)
  --ram-mb N           Memory MB (default: 4096)
  --disk-size SIZE     Sparse VMDK max size (default: 40GB)
  --nat                Enable NAT NIC instead of offline 'none' (offline is default during OOBE)
  --enable-3d          Enable svga 3D acceleration
  --start-gui          Launch in VMware Workstation GUI after creation
  --start-nogui        Start headless via vmrun after creation
  --force              Bypass free-disk safety check (NOT recommended)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --name) VM_NAME="$2"; shift 2 ;;
    --vm-root) VM_ROOT="$2"; shift 2 ;;
    --win-iso) WIN_ISO="$2"; shift 2 ;;
    --qa-dir) QA_DIR="$2"; shift 2 ;;
    --min-free-gb) MIN_FREE_GB="$2"; shift 2 ;;
    --vcpus) VCPUS="$2"; shift 2 ;;
    --ram-mb) RAM_MB="$2"; shift 2 ;;
    --disk-size) DISK_SIZE="$2"; shift 2 ;;
    --nat) NETWORK_MODE="nat"; shift ;;
    --enable-3d) ENABLE_3D="TRUE"; shift ;;
    --start-gui) START_MODE="gui"; shift ;;
    --start-nogui) START_MODE="nogui"; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "[create-win11-vm] Unknown arg: $1" >&2; usage; exit 2 ;;
  esac
done

for cmd in vmware-vdiskmanager vmrun df awk; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[create-win11-vm] Missing required tool: $cmd" >&2
    exit 1
  fi
done

UNATTEND_ISO="${QA_DIR}/autounattend.iso"
PAYLOAD_ISO="${QA_DIR}/natero-qa-payload.iso"

for req in "$WIN_ISO" "$UNATTEND_ISO" "$PAYLOAD_ISO"; do
  if [[ ! -f "$req" ]]; then
    echo "[create-win11-vm] Missing required ISO: $req" >&2
    exit 1
  fi
done

mkdir -p "$VM_ROOT"
FREE_GB="$(df -BG --output=avail "$VM_ROOT" | tail -n 1 | tr -dc '0-9')"
echo "[create-win11-vm] Free space on ${VM_ROOT}: ${FREE_GB}G (minimum required: ${MIN_FREE_GB}G)"
if [[ "$FREE_GB" -lt "$MIN_FREE_GB" && "$FORCE" -ne 1 ]]; then
  echo "[create-win11-vm] FAIL-CLOSED: Insufficient disk headroom (${FREE_GB}G < ${MIN_FREE_GB}G). Free space or pass --force." >&2
  exit 1
fi

VM_DIR="${VM_ROOT}/${VM_NAME}"
VMX_PATH="${VM_DIR}/${VM_NAME}.vmx"
VMDK_PATH="${VM_DIR}/${VM_NAME}.vmdk"

if [[ -e "$VM_DIR" ]]; then
  echo "[create-win11-vm] FAIL-CLOSED: Target VM directory already exists: ${VM_DIR} (refusing to overwrite)." >&2
  exit 1
fi

mkdir -p "$VM_DIR"
echo "[create-win11-vm] Creating sparse ${DISK_SIZE} VMDK at ${VMDK_PATH}..."
vmware-vdiskmanager -c -s "$DISK_SIZE" -a lsilogic -t 0 "$VMDK_PATH"

ETH_BLOCK=""
if [[ "$NETWORK_MODE" == "nat" ]]; then
  ETH_BLOCK='ethernet0.present = "TRUE"
ethernet0.virtualDev = "e1000e"
ethernet0.connectionType = "nat"
ethernet0.addressType = "generated"'
else
  ETH_BLOCK='ethernet0.present = "TRUE"
ethernet0.virtualDev = "e1000e"
ethernet0.connectionType = "nat"
ethernet0.startConnected = "FALSE"
ethernet0.addressType = "generated"'
fi

cat > "$VMX_PATH" <<EOF
.encoding = "UTF-8"
config.version = "8"
virtualHW.version = "21"
displayName = "${VM_NAME}"
guestOS = "windows11-64"
firmware = "efi"
uefi.secureBoot.enabled = "FALSE"
numvcpus = "${VCPUS}"
cpuid.coresPerSocket = "${VCPUS}"
memsize = "${RAM_MB}"
powerType.powerOff = "soft"
powerType.powerOn = "soft"
powerType.suspend = "soft"
powerType.reset = "soft"
bios.bootOrder = "cdrom,hdd"
bios.bootDelay = "3000"
nvram = "${VM_NAME}.nvram"
mks.enable3d = "${ENABLE_3D}"
svga.graphicsMemoryKB = "262144"
pciBridge0.present = "TRUE"
pciBridge4.present = "TRUE"
pciBridge4.virtualDev = "pcieRootPort"
pciBridge4.functions = "8"
pciBridge5.present = "TRUE"
pciBridge5.virtualDev = "pcieRootPort"
pciBridge5.functions = "8"
pciBridge6.present = "TRUE"
pciBridge6.virtualDev = "pcieRootPort"
pciBridge6.functions = "8"
pciBridge7.present = "TRUE"
pciBridge7.virtualDev = "pcieRootPort"
pciBridge7.functions = "8"
usb.present = "TRUE"
ehci.present = "TRUE"
usb_xhci.present = "TRUE"
hpet0.present = "TRUE"
rtc.startTime = "0"
sata0.present = "TRUE"
sata0:0.present = "TRUE"
sata0:0.deviceType = "cdrom-image"
sata0:0.fileName = "${WIN_ISO}"
sata0:0.startConnected = "TRUE"
sata0:1.present = "TRUE"
sata0:1.deviceType = "cdrom-image"
sata0:1.fileName = "${UNATTEND_ISO}"
sata0:1.startConnected = "TRUE"
sata0:2.present = "TRUE"
sata0:2.deviceType = "cdrom-image"
sata0:2.fileName = "${PAYLOAD_ISO}"
sata0:2.startConnected = "TRUE"
sata0:3.present = "TRUE"
sata0:3.fileName = "${VM_NAME}.vmdk"
${ETH_BLOCK}
isolation.tools.hgfs.disable = "TRUE"
hgfs.mapRootShare = "FALSE"
vmci0.present = "TRUE"
cleanShutdown = "TRUE"
softPowerOff = "TRUE"
tools.syncTime = "TRUE"
EOF

chmod 700 "$VM_DIR"
chmod 600 "$VMX_PATH" "$VMDK_PATH"

echo "[create-win11-vm] Created VM at ${VMX_PATH} (network during boot: ${NETWORK_MODE})."

case "$START_MODE" in
  gui)
    echo "[create-win11-vm] Starting VM in VMware Workstation GUI via vmrun..."
    vmrun -T ws start "$VMX_PATH" gui
    ;;
  nogui)
    echo "[create-win11-vm] Starting headless VM via vmrun..."
    vmrun -T ws start "$VMX_PATH" nogui
    ;;
  "")
    echo "[create-win11-vm] Ready. Start with: vmrun -T ws start \"${VMX_PATH}\" gui"
    ;;
esac
