#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
# Build disposable autounattend.iso + natero-qa-payload.iso for Windows 11 VMware QA.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_DIR="/tmp/natero-win-qa"
VERSION="0.3.0"
AUTOUNATTEND_XML="${SCRIPT_DIR}/autounattend.xml"
QA_SCRIPT="${SCRIPT_DIR}/run-win-qa.ps1"

usage() {
  cat <<'EOF'
Usage: build-qa-iso.sh [--out-dir DIR] [--version VER] [--xml PATH] [--script PATH]

Expects in OUT_DIR:
  Natero.Setup.<VER>.exe
  Natero.<VER>.exe
  SHA256SUMS

Outputs in OUT_DIR:
  autounattend.iso        (label: UNATTEND)
  natero-qa-payload.iso   (label: NATEROQA)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --out-dir) OUT_DIR="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --xml) AUTOUNATTEND_XML="$2"; shift 2 ;;
    --script) QA_SCRIPT="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "[build-qa-iso] Unknown arg: $1" >&2; usage; exit 2 ;;
  esac
done

for cmd in xorriso xmllint sha256sum python3; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[build-qa-iso] Missing required tool: $cmd" >&2
    exit 1
  fi
done

SETUP_EXE="${OUT_DIR}/Natero.Setup.${VERSION}.exe"
PORTABLE_EXE="${OUT_DIR}/Natero.${VERSION}.exe"
SUMS_FILE="${OUT_DIR}/SHA256SUMS"

for req in "$AUTOUNATTEND_XML" "$QA_SCRIPT" "$SETUP_EXE" "$PORTABLE_EXE" "$SUMS_FILE"; do
  if [[ ! -f "$req" ]]; then
    echo "[build-qa-iso] Missing required file: $req" >&2
    exit 1
  fi
done

echo "[build-qa-iso] Validating XML syntax..."
xmllint --noout "$AUTOUNATTEND_XML"

echo "[build-qa-iso] Verifying SHA-256 digests (with dot-vs-space normalization check)..."
python3 - "$SUMS_FILE" "$SETUP_EXE" "$PORTABLE_EXE" <<'PY'
import hashlib, pathlib, sys
sums_path = pathlib.Path(sys.argv[1])
targets = [pathlib.Path(p) for p in sys.argv[2:]]
entries = {}
for line in sums_path.read_text(encoding='utf-8').splitlines():
    parts = line.strip().split(None, 1)
    if len(parts) == 2 and len(parts[0]) == 64:
        entries[parts[1].lstrip('*').strip()] = parts[0].lower()
for t in targets:
    h = hashlib.sha256()
    with t.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    actual = h.hexdigest()
    expected = entries.get(t.name)
    if expected is None:
        # Check GitHub dot-normalized counterpart
        for k, v in entries.items():
            if k.replace(' ', '.') == t.name:
                expected = v
                print(f"[build-qa-iso] WARN: SHA256SUMS lists '{k}' instead of '{t.name}' (filename drift).")
                break
    if expected is None:
        sys.exit(f"[build-qa-iso] FAIL: No SHA256SUMS entry for {t.name}")
    if actual != expected:
        sys.exit(f"[build-qa-iso] FAIL: Digest mismatch for {t.name}: expected {expected}, got {actual}")
    print(f"[build-qa-iso] OK: {t.name} sha256={actual}")
PY

STAGE_UNATTEND="$(mktemp -d)"
STAGE_PAYLOAD="$(mktemp -d)"
trap 'rm -rf "$STAGE_UNATTEND" "$STAGE_PAYLOAD"' EXIT

cp "$AUTOUNATTEND_XML" "${STAGE_UNATTEND}/autounattend.xml"
cp "$AUTOUNATTEND_XML" "${STAGE_UNATTEND}/AutoUnattend.xml"

cp "$SETUP_EXE" "$PORTABLE_EXE" "$SUMS_FILE" "$QA_SCRIPT" "${STAGE_PAYLOAD}/"

rm -f "${OUT_DIR}/autounattend.iso" "${OUT_DIR}/natero-qa-payload.iso"

echo "[build-qa-iso] Building autounattend.iso..."
xorriso -as mkisofs -quiet -R -J -joliet-long -V "UNATTEND" \
  -o "${OUT_DIR}/autounattend.iso" "$STAGE_UNATTEND"

echo "[build-qa-iso] Building natero-qa-payload.iso..."
xorriso -as mkisofs -quiet -R -J -joliet-long -V "NATEROQA" \
  -o "${OUT_DIR}/natero-qa-payload.iso" "$STAGE_PAYLOAD"

ls -lh "${OUT_DIR}/autounattend.iso" "${OUT_DIR}/natero-qa-payload.iso"
echo "[build-qa-iso] Done."
