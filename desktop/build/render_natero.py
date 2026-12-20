import math
import os
import bpy
from mathutils import Vector


def srgb_to_linear(hex_color):
    """Convert '#rrggbb' hex string to linear RGB tuple for Blender shaders."""
    h = hex_color.lstrip("#")
    vals = [int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    out = []
    for c in vals:
        if c <= 0.04045:
            out.append(c / 12.92)
        else:
            out.append(((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_renderer(samples=64, res=512, transparent=True):
    scene = bpy.context.scene
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"):
        try:
            scene.render.engine = eng
            break
        except Exception:
            continue

    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    if scene.render.engine == "CYCLES":
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
    elif hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = samples

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -0.10


def make_material(name, base_color, metallic=0.2, roughness=0.32, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_studio_lights():
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*srgb_to_linear("#0f172a"), 1.0)
        bg.inputs["Strength"].default_value = 0.72

    def add_area(name, loc, rot_deg, energy, size, color):
        light_data = bpy.data.lights.new(name=name, type="AREA")
        light_data.energy = energy
        light_data.size = size
        light_data.color = color
        light_obj = bpy.data.objects.new(name=name, object_data=light_data)
        bpy.context.collection.objects.link(light_obj)
        light_obj.location = loc
        light_obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        return light_obj

    add_area("KeyLight", (3.8, -4.2, 4.5), (48, 0, 40), 290, 5.0, (1.0, 0.98, 0.96))
    add_area("FillLight", (-4.5, -3.5, 2.8), (62, 0, -48), 190, 5.5, (0.68, 0.84, 1.0))
    add_area("RimLight", (0.2, 4.5, 3.6), (-52, 0, 180), 250, 4.0, (0.35, 0.75, 1.0))


def add_camera(loc, target=(0, 0, 0), lens=48):
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = lens
    cam_obj = bpy.data.objects.new("Camera", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = loc
    direction = (target[0] - loc[0], target[1] - loc[1], target[2] - loc[2])
    cam_obj.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj
    return cam_obj


def add_capsule_segment(name, p1, p2, radius, mat):
    v1 = Vector(p1)
    v2 = Vector(p2)
    mid = (v1 + v2) / 2.0
    diff = v2 - v1
    length = diff.length
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=length, vertices=32, location=mid)
    cyl = bpy.context.active_object
    cyl.name = name
    cyl.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    bpy.ops.object.shade_smooth()
    cyl.data.materials.append(mat)

    for idx, pt in enumerate((p1, p2)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=24, ring_count=16, location=pt)
        cap = bpy.context.active_object
        cap.name = f"{name}_cap_{idx}"
        bpy.ops.object.shade_smooth()
        cap.data.materials.append(mat)


def render_logo(out_path):
    clear_scene()
    setup_renderer(samples=48, res=512, transparent=True)
    add_studio_lights()

    # Obsidian squircle + indigo rim + geometric cyan N + amber apex spark (#fbbf24)
    mat_tile = make_material("NateroTile", srgb_to_linear("#0e1729"), metallic=0.40, roughness=0.24)
    mat_border = make_material(
        "NateroBorder",
        srgb_to_linear("#4f46e5"),
        metallic=0.48,
        roughness=0.22,
        emission=srgb_to_linear("#6366f1"),
        emission_strength=0.60,
    )
    mat_n = make_material(
        "NateroN",
        srgb_to_linear("#0ea5e9"),
        metallic=0.30,
        roughness=0.18,
        emission=srgb_to_linear("#38bdf8"),
        emission_strength=0.68,
    )
    mat_spark = make_material(
        "NateroApexSpark",
        srgb_to_linear("#fbbf24"),
        metallic=0.12,
        roughness=0.15,
        emission=srgb_to_linear("#fbbf24"),
        emission_strength=1.05,
    )

    # Front-facing rounded obsidian squircle tile
    bpy.ops.mesh.primitive_cube_add(size=2.3, location=(0, 0, 0))
    tile = bpy.context.active_object
    tile.scale = (1.0, 0.22, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    bev = tile.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.30
    bev.segments = 10
    bpy.ops.object.shade_smooth()
    tile.data.materials.append(mat_tile)

    # Subtle indigo ring frame accent on front face
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.88,
        minor_radius=0.046,
        major_segments=72,
        minor_segments=24,
        location=(0, -0.22, 0),
        rotation=(math.radians(90), 0, 0),
    )
    ring = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    ring.data.materials.append(mat_border)

    # Crisp 3D geometric "N" monogram: two full-height vertical cyan pillars + diagonal bridge strut
    r_n = 0.118
    y_n = -0.28
    x_left, x_right = -0.42, 0.42
    z_bot, z_top = -0.43, 0.41
    add_capsule_segment("N_Left", (x_left, y_n, z_bot), (x_left, y_n, z_top), r_n, mat_n)
    add_capsule_segment("N_Diag", (x_left, y_n, z_top), (x_right, y_n, z_bot), r_n, mat_n)
    add_capsule_segment("N_Right", (x_right, y_n, z_bot), (x_right, y_n, z_top), r_n, mat_n)

    # Warm amber shipping spark orb anchored cleanly at upper-right apex of the N
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=0.125, segments=32, ring_count=24, location=(x_right + 0.09, y_n - 0.09, z_top + 0.16)
    )
    orb = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    orb.data.materials.append(mat_spark)

    add_camera((0.28, -4.45, 0.24), target=(0.0, -0.1, 0.02), lens=50)
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


def render_mascot(out_path):
    clear_scene()
    setup_renderer(samples=48, res=512, transparent=True)
    add_studio_lights()

    # Natero Bot palette from brand design system (#65)
    mat_slate = make_material("NateroBotSlate", srgb_to_linear("#172138"), metallic=0.30, roughness=0.36)
    mat_silver = make_material("NateroBotSilver", srgb_to_linear("#e4ebf5"), metallic=0.12, roughness=0.30)
    mat_visor = make_material("NateroBotVisor", srgb_to_linear("#0a0f1c"), metallic=0.68, roughness=0.11)
    mat_eye = make_material(
        "NateroBotEye",
        srgb_to_linear("#38bdf8"),
        metallic=0.0,
        roughness=0.14,
        emission=srgb_to_linear("#38bdf8"),
        emission_strength=1.25,
    )
    mat_indigo = make_material(
        "NateroBotIndigo",
        srgb_to_linear("#4f46e5"),
        metallic=0.25,
        roughness=0.24,
        emission=srgb_to_linear("#818cf8"),
        emission_strength=0.58,
    )
    mat_beacon = make_material(
        "NateroBotBeacon",
        srgb_to_linear("#fbbf24"),
        metallic=0.20,
        roughness=0.18,
        emission=srgb_to_linear("#fbbf24"),
        emission_strength=1.05,
    )

    # Obsidian slate capsule torso (head:body ratio ~1.25:1)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.59, segments=48, ring_count=32, location=(0, 0, -0.46))
    body = bpy.context.active_object
    body.scale = (0.90, 0.76, 1.00)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    body.data.materials.append(mat_slate)

    # Chest core emblem (indigo ring + glowing cyan center)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.17,
        minor_radius=0.038,
        major_segments=32,
        minor_segments=16,
        location=(0, -0.45, -0.36),
        rotation=(math.radians(90), 0, 0),
    )
    chest_ring = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    chest_ring.data.materials.append(mat_indigo)

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.095, segments=24, ring_count=16, location=(0, -0.46, -0.36))
    chest_core = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    chest_core.data.materials.append(mat_eye)

    # Rounded ceramic-silver squircle head
    bpy.ops.mesh.primitive_cube_add(size=1.32, location=(0, 0, 0.62))
    head = bpy.context.active_object
    head.scale = (1.28, 0.96, 0.94)
    bpy.ops.object.transform_apply(scale=True)
    hbev = head.modifiers.new("Bevel", "BEVEL")
    hbev.width = 0.42
    hbev.segments = 10
    bpy.ops.object.shade_smooth()
    head.data.materials.append(mat_silver)

    # Glossy obsidian visor sitting cleanly on front of face
    bpy.ops.mesh.primitive_cube_add(size=1.08, location=(0, -0.38, 0.61))
    visor = bpy.context.active_object
    visor.scale = (1.22, 0.60, 0.72)
    bpy.ops.object.transform_apply(scale=True)
    vbev = visor.modifiers.new("Bevel", "BEVEL")
    vbev.width = 0.28
    vbev.segments = 10
    bpy.ops.object.shade_smooth()
    visor.data.materials.append(mat_visor)

    # Expressive cyan eyes sitting cleanly on visor surface
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.115, segments=24, ring_count=16, location=(side * 0.26, -0.71, 0.63))
        eye = bpy.context.active_object
        eye.scale = (0.95, 0.34, 1.32)
        bpy.ops.object.transform_apply(scale=True)
        bpy.ops.object.shade_smooth()
        eye.data.materials.append(mat_eye)

    # Ear cups + twin indigo owl-fin ears clearly visible above head
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(
            radius=0.22,
            depth=0.18,
            vertices=32,
            location=(side * 0.90, 0.0, 0.62),
            rotation=(0, math.radians(90), 0),
        )
        ear = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        ear.data.materials.append(mat_slate)

        bpy.ops.mesh.primitive_cone_add(
            radius1=0.18,
            radius2=0.055,
            depth=0.52,
            vertices=24,
            location=(side * 0.50, -0.01, 1.24),
            rotation=(math.radians(4), math.radians(side * -18), 0),
        )
        fin = bpy.context.active_object
        fbev = fin.modifiers.new("Bevel", "BEVEL")
        fbev.width = 0.025
        fbev.segments = 4
        bpy.ops.object.shade_smooth()
        fin.data.materials.append(mat_indigo)

    # Center antenna + warm amber shipping beacon (#fbbf24)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.035, depth=0.30, vertices=16, location=(0, 0, 1.34))
    stem = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    stem.data.materials.append(mat_slate)

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12, segments=24, ring_count=16, location=(0, 0, 1.56))
    tip = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    tip.data.materials.append(mat_beacon)

    # Floating ceramic-silver capsule arms (friendly wave on right, zero legs)
    for side, z_off, rot_y in ((-1, -0.44, 24), (1, -0.22, -46)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.19, segments=24, ring_count=16, location=(side * 0.82, -0.06, z_off))
        arm = bpy.context.active_object
        arm.scale = (0.72, 0.72, 1.48)
        arm.rotation_euler = (math.radians(-16), math.radians(rot_y), 0)
        bpy.ops.object.transform_apply(scale=True)
        bpy.ops.object.shade_smooth()
        arm.data.materials.append(mat_silver)

    add_camera((0.52, -5.0, 0.52), target=(0.0, 0.0, 0.30), lens=46)
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    desktop_dir = "/home/kepolu/AGENTS-CRAFT/desktop"
    os.makedirs(os.path.join(desktop_dir, "build"), exist_ok=True)
    os.makedirs(os.path.join(desktop_dir, "public"), exist_ok=True)
    render_logo(os.path.join(desktop_dir, "build", "icon.png"))
    render_logo(os.path.join(desktop_dir, "public", "natero-logo.png"))
    render_mascot(os.path.join(desktop_dir, "public", "natero-mascot.png"))
    print("NATERO_BLENDER_ASSETS_DONE")
