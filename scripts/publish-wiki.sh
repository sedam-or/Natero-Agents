#!/usr/bin/env bash
# Publish repo ./wiki/*.md to GitHub Wiki repo (after creating the initial blank page once in GitHub UI).
set -euo pipefail

REPO_URL="${1:-https://github.com/sedam-or/Natero-Agents.wiki.git}"
SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)/wiki"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "[wiki] Cloning $REPO_URL ..."
if ! git clone "$REPO_URL" "$TMP_DIR/wiki"; then
  echo "[wiki] ERROR: GitHub has not initialized the Wiki repo yet."
  echo "[wiki] Visit https://github.com/sedam-or/Natero-Agents/wiki -> click 'Create the first page' -> Save, then re-run this script."
  exit 1
fi

cp "$SRC_DIR"/*.md "$TMP_DIR/wiki/"
cd "$TMP_DIR/wiki"
git add -A
if git diff --cached --quiet; then
  echo "[wiki] Already up to date."
  exit 0
fi
git commit -m "docs(wiki): publish Natero enterprise wiki pages"
git push origin HEAD
echo "[wiki] Published successfully."
