#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""
Natero M5 — Reproducible Blender bpy generator for 3 switchable architectural
3D virtual office themes + 9 distinct physical role silhouettes exported as .glb.

Usage:
  blender --background --python scripts/blender/build_office_themes.py -- --out-dir /tmp/natero-office-glb
"""

import argparse
import json
import os
import sys

THEMES = {
    "coastal-glass": {"floor": (0.94, 0.96, 0.99, 1.0), "wall": (0.78, 0.84, 0.91, 1.0), "accent": (0.11, 0.31, 0.85, 1.0)},
    "industrial-loft": {"floor": (0.89, 0.85, 0.79, 1.0), "wall": (0.62, 0.59, 0.56, 1.0), "accent": (0.76, 0.21, 0.08, 1.0)},
    "midnight-studio": {"floor": (0.07, 0.11, 0.20, 1.0), "wall": (0.12, 0.16, 0.23, 1.0), "accent": (0.38, 0.65, 0.98, 1.0)},
}

WINGS = {
    "CEO": (0.0, 4.0, 3.2, 2.4),
    "Dev": (-4.0, 0.0, 3.6, 3.0),
    "Ads/Marketing": (4.0, 0.0, 3.6, 3.0),
    "QA/Audit": (-3.0, -4.0, 3.2, 2.4),
    "Meeting": (3.0, -4.0, 3.2, 2.4),
}

ROLES = {
    "ceo": {"pos": (0.0, 4.0, 0.0), "color": (0.11, 0.31, 0.85, 1.0), "height": 1.75},
    "dev": {"pos": (-4.2, 0.4, 0.0), "color": (0.05, 0.45, 0.56, 1.0), "height": 1.65},
    "cmo": {"pos": (3.8, 0.4, 0.0), "color": (0.76, 0.21, 0.08, 1.0), "height": 1.70},
    "ads": {"pos": (4.8, -0.5, 0.0), "color": (0.71, 0.33, 0.04, 1.0), "height": 1.58},
    "cfo": {"pos": (1.0, 3.8, 0.0), "color": (0.02, 0.47, 0.34, 1.0), "height": 1.68},
    "legal": {"pos": (-2.4, -3.7, 0.0), "color": (0.43, 0.16, 0.85, 1.0), "height": 1.72},
    "ops": {"pos": (-3.3, -0.5, 0.0), "color": (0.20, 0.25, 0.33, 1.0), "height": 1.66},
    "qa": {"pos": (-3.6, -4.2, 0.0), "color": (0.06, 0.46, 0.43, 1.0), "height": 1.62},
    "loophole": {"pos": (-1.8, -4.3, 0.0), "color": (0.75, 0.07, 0.24, 1.0), "height": 1.74},
}


def make_mat(bpy, name, rgba):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = 0.55
    return mat


def build_theme(bpy, theme_id, cfg, out_dir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    floor_mat = make_mat(bpy, f"{theme_id}_floor", cfg["floor"])
    wall_mat = make_mat(bpy, f"{theme_id}_wall", cfg["wall"])
    accent_mat = make_mat(bpy, f"{theme_id}_accent", cfg["accent"])

    # Main floor slab
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.1))
    floor = bpy.context.active_object
    floor.name = "Office_Floor"
    floor.scale = (14.0, 12.0, 0.2)
    floor.data.materials.append(floor_mat)

    # 5 architectural wings
    for wing_name, (wx, wy, ww, wd) in WINGS.items():
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(wx, wy, 0.06))
        pad = bpy.context.active_object
        pad.name = f"Wing_{wing_name.replace('/', '_')}"
        pad.scale = (ww, wd, 0.12)
        pad.data.materials.append(wall_mat)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(wx, wy + wd * 0.45, 0.55))
        rail = bpy.context.active_object
        rail.name = f"Rail_{wing_name.replace('/', '_')}"
        rail.scale = (ww * 0.9, 0.08, 0.9)
        rail.data.materials.append(accent_mat)

    # 9 distinct role silhouettes (low-poly stylized desk + prop + capsule figure)
    for role_id, rcfg in ROLES.items():
        rx, ry, rz = rcfg["pos"]
        rmat = make_mat(bpy, f"role_{role_id}", rcfg["color"])
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.28, depth=rcfg["height"] * 0.65, location=(rx, ry, rcfg["height"] * 0.325))
        body = bpy.context.active_object
        body.name = f"Role_{role_id}_Body"
        body.data.materials.append(rmat)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.22, location=(rx, ry, rcfg["height"] * 0.78))
        head = bpy.context.active_object
        head.name = f"Role_{role_id}_Head"
        head.data.materials.append(rmat)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(rx, ry - 0.55, 0.38))
        desk = bpy.context.active_object
        desk.name = f"Role_{role_id}_Desk"
        desk.scale = (0.95, 0.45, 0.08)
        desk.data.materials.append(accent_mat)

    total_tris = 0
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            total_tris += sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)

    os.makedirs(out_dir, exist_ok=True)
    glb_path = os.path.join(out_dir, f"natero-office-{theme_id}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    return {"theme": theme_id, "glb": os.path.basename(glb_path), "bytes": os.path.getsize(glb_path), "tris": total_tris, "objects": len(bpy.data.objects)}


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", default="/tmp/natero-office-glb")
    return parser.parse_args(argv)


def main():
    import bpy
    args = parse_args()
    manifest = []
    for theme_id, cfg in THEMES.items():
        manifest.append(build_theme(bpy, theme_id, cfg, args.out_dir))
    manifest_path = os.path.join(args.out_dir, "office-manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as fh:
        json.dump({"schemaVersion": 1, "themes": manifest}, fh, indent=2)
    print("BLENDER_OFFICE_OK", json.dumps(manifest))


if __name__ == "__main__":
    main()
