#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Validate Blender-exported office themes against Natero M5 geometry budgets."""

import argparse
import json
import os
import struct
import sys

MAX_STATIC_TRIS = 50000
MAX_GLB_BYTES = 12 * 1024 * 1024


def validate_glb(path: str) -> dict:
    size = os.path.getsize(path)
    if size < 20 or size > MAX_GLB_BYTES:
        raise ValueError(f"{path}: size {size} outside safe bounds")
    with open(path, "rb") as fh:
        header = fh.read(20)
    magic, version, length, chunk_len, chunk_type = struct.unpack("<5I", header)
    if magic != 0x46546C67 or version != 2 or length != size or chunk_type != 0x4E4F534A:
        raise ValueError(f"{path}: invalid glTF 2.0 GLB header")
    if 20 + chunk_len > size:
        raise ValueError(f"{path}: truncated JSON chunk")
    return {"file": os.path.basename(path), "bytes": size, "version": version}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", required=True)
    args = parser.parse_args()
    manifest_path = os.path.join(args.dir, "office-manifest.json")
    with open(manifest_path, encoding="utf-8") as fh:
        manifest = json.load(fh)
    themes = manifest.get("themes", [])
    if len(themes) < 3:
        raise SystemExit(f"Expected >= 3 office themes, got {len(themes)}")
    results = []
    for item in themes:
        if item["tris"] > MAX_STATIC_TRIS:
            raise SystemExit(f"{item['theme']}: tris {item['tris']} > {MAX_STATIC_TRIS}")
        results.append(validate_glb(os.path.join(args.dir, item["glb"])))
    print("OFFICE_BUDGET_PASS", json.dumps(results))


if __name__ == "__main__":
    main()
