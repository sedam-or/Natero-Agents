import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector


def srgb_to_linear(hex_color):
    """Convert '#rrggbb' hex string to linear RGB tuple for Blender shaders."""
    h = hex_color.lstrip("#")
    vals = [int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in vals)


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
    scene.view_settings.exposure = -0.05


def make_material(name, base_hex, metallic=0.2, roughness=0.30, emission_hex=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(base_hex), 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_hex is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*srgb_to_linear(emission_hex), 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_slash_gradient_material(name):
    """Electric Cyan (#22d3ee) -> Electric Cobalt (#2563eb) -> Deep Cobalt (#1d4ed8) diagonal blade shader."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = 0.28
    bsdf.inputs["Roughness"].default_value = 0.20

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.05
    ramp.color_ramp.elements[0].color = (*srgb_to_linear("#1d4ed8"), 1.0)
    mid = ramp.color_ramp.elements.new(0.55)
    mid.color = (*srgb_to_linear("#2563eb"), 1.0)
    ramp.color_ramp.elements[2].position = 0.96
    ramp.color_ramp.elements[2].color = (*srgb_to_linear("#22d3ee"), 1.0)

    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    if "Emission Color" in bsdf.inputs:
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.55
    return mat


def add_studio_lights():
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (*srgb_to_linear("#090d16"), 1.0)
        bg.inputs["Strength"].default_value = 0.65

    def add_area(name, loc, rot_deg, energy, size, color_hex):
        light_data = bpy.data.lights.new(name=name, type="AREA")
        light_data.energy = energy
        light_data.size = size
        light_data.color = srgb_to_linear(color_hex)
        light_obj = bpy.data.objects.new(name=name, object_data=light_data)
        bpy.context.collection.objects.link(light_obj)
        light_obj.location = loc
        light_obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        return light_obj

    add_area("KeyLight", (3.2, -4.4, 4.2), (48, 0, 34), 310, 4.6, "#ffffff")
    add_area("CobaltFill", (-4.4, -3.4, 2.5), (64, 0, -48), 220, 5.2, "#60a5fa")
    add_area("CoralRim", (3.6, 3.0, 3.4), (-52, 0, 145), 210, 3.6, "#ff7a59")
    add_area("CyanTopRim", (-1.0, 4.2, 4.0), (-56, 0, 192), 180, 4.0, "#22d3ee")


def add_camera(loc, target=(0, 0, 0), lens=50):
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = lens
    cam_obj = bpy.data.objects.new("Camera", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = loc
    direction = Vector(target) - Vector(loc)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj
    return cam_obj


def svg_to_world(pts_svg, scale=0.0185):
    """Map 128x128 SVG coords (y down) into Blender X-Z plane (Z up), centered at (0, 0)."""
    return [((x - 64.0) * scale, (64.0 - y) * scale) for x, y in pts_svg]


def create_extruded_blade(name, pts_svg, y_center, thickness, mat, bevel_width=0.018, bevel_segs=3, scale=0.0185):
    """Build a crisp extruded 3D monolith blade from 2D SVG polygon points."""
    pts = svg_to_world(pts_svg, scale=scale)
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    front_y = y_center - thickness / 2.0
    verts_front = [bm.verts.new((x, front_y, z)) for x, z in pts]
    face = bm.faces.new(verts_front)
    bm.normal_update()
    if face.normal.y > 0:
        bm.faces.ensure_lookup_table()
        bmesh.ops.reverse_faces(bm, faces=[face])
    ret = bmesh.ops.extrude_face_region(bm, geom=[face])
    verts_back = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=verts_back, vec=(0.0, thickness, 0.0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = bevel_width
    bev.segments = bevel_segs
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(30)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def create_squircle_tile(name, size_xy=2.28, thickness=0.38, corner_svg=28.0, mat=None):
    """Precision chamfered obsidian squircle matching rx=28 on 128x128 SVG."""
    half = size_xy / 2.0
    r = size_xy * (corner_svg / 128.0)
    pts = []
    segs = 10
    corners = [
        (half - r, half - r, 0.0),
        (-half + r, half - r, math.pi * 0.5),
        (-half + r, -half + r, math.pi),
        (half - r, -half + r, math.pi * 1.5),
    ]
    for cx, cz, start in corners:
        for i in range(segs + 1):
            a = start + (math.pi * 0.5) * (i / segs)
            pts.append((cx + math.cos(a) * r, cz + math.sin(a) * r))

    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    vf = [bm.verts.new((x, -thickness / 2.0, z)) for x, z in pts]
    face = bm.faces.new(vf)
    ret = bmesh.ops.extrude_face_region(bm, geom=[face])
    vb = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=vb, vec=(0.0, thickness, 0.0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = 0.065
    bev.segments = 5
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(35)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def render_logo(out_path):
    clear_scene()
    setup_renderer(samples=64, res=512, transparent=True)
    add_studio_lights()

    mat_tile = make_material("NateroCarbonTile", "#0b1220", metallic=0.52, roughness=0.22)
    mat_frame = make_material(
        "NateroMicroRim",
        "#2563eb",
        metallic=0.72,
        roughness=0.20,
        emission_hex="#60a5fa",
        emission_strength=0.22,
    )
    mat_white = make_material("NateroCeramicWhite", "#edf3fc", metallic=0.14, roughness=0.22, emission_hex="#ffffff", emission_strength=0.06)
    mat_cobalt = make_material("NateroElectricCobalt", "#2563eb", metallic=0.35, roughness=0.20, emission_hex="#3b82f6", emission_strength=0.45)
    mat_slash = make_slash_gradient_material("NateroVelocitySlash")
    mat_coral = make_material(
        "NateroSignalCoral",
        "#ff4d2a",
        metallic=0.15,
        roughness=0.16,
        emission_hex="#ff5e3a",
        emission_strength=0.88,
    )

    tile = create_squircle_tile("CarbonTile", size_xy=2.34, thickness=0.36, corner_svg=28.0, mat=mat_tile)
    rim_plate = create_squircle_tile("RimBackplate", size_xy=2.38, thickness=0.04, corner_svg=28.5, mat=mat_frame)
    rim_plate.location = (0, 0.16, 0)

    # Exact polygon coordinates from brand/logo/natero-mark.svg (uniform 2:1 kerf!)
    left_blade = [(22, 24), (29, 24), (40, 46), (40, 104), (29, 104), (22, 97)]
    slash_blade = [(34, 24), (51, 24), (91, 104), (74, 104)]
    right_blade = [(88, 56.5), (106, 38.5), (106, 104), (96, 104), (88, 88)]
    spark_diamond = [(97, 14), (110.5, 27.5), (97, 41), (83.5, 27.5)]

    create_extruded_blade("N_LeftBlade", left_blade, y_center=-0.25, thickness=0.18, mat=mat_white, bevel_width=0.016)
    create_extruded_blade("N_VelocitySlash", slash_blade, y_center=-0.27, thickness=0.20, mat=mat_slash, bevel_width=0.016)
    create_extruded_blade("N_RightBlade", right_blade, y_center=-0.25, thickness=0.18, mat=mat_cobalt, bevel_width=0.016)
    create_extruded_blade("N_CoralSpark", spark_diamond, y_center=-0.30, thickness=0.20, mat=mat_coral, bevel_width=0.022)

    # Slight heroic 3/4 framing matching flagship macOS/Linux icon polish
    add_camera((0.36, -4.55, 0.22), target=(0.0, -0.10, 0.0), lens=50)
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


def render_mascot(out_path):
    clear_scene()
    setup_renderer(samples=64, res=512, transparent=True)
    add_studio_lights()

    # Bold, dynamic, modern studio robot palette (Ceramic White + Carbon Obsidian + Cobalt + Signal Coral)
    mat_carbon = make_material("BotCarbon", "#0e1729", metallic=0.45, roughness=0.30)
    mat_ceramic = make_material("BotCeramic", "#f1f5fa", metallic=0.10, roughness=0.24)
    mat_visor = make_material("BotVisor", "#060a12", metallic=0.72, roughness=0.09)
    mat_cyan = make_material(
        "BotEyeCyan",
        "#22d3ee",
        metallic=0.0,
        roughness=0.12,
        emission_hex="#22d3ee",
        emission_strength=1.35,
    )
    mat_cobalt = make_material(
        "BotCobalt",
        "#2563eb",
        metallic=0.38,
        roughness=0.22,
        emission_hex="#3b82f6",
        emission_strength=0.42,
    )
    mat_coral = make_material(
        "BotCoralSpark",
        "#ff4d2a",
        metallic=0.15,
        roughness=0.16,
        emission_hex="#ff5e3a",
        emission_strength=1.05,
    )

    # Compact matte carbon torso (sculpted tapered capsule)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.58, segments=48, ring_count=32, location=(0, 0, -0.46))
    body = bpy.context.active_object
    body.scale = (0.90, 0.75, 0.98)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    body.data.materials.append(mat_carbon)

    # Chest emblem: cobalt chamfered diamond ring + electric cyan core (echoes logo mark!)
    chest_frame = [(64, 52), (76, 64), (64, 76), (52, 64)]
    chest_core = [(64, 57), (71, 64), (64, 71), (57, 64)]
    cf = create_extruded_blade("ChestFrame", chest_frame, y_center=-0.43, thickness=0.08, mat=mat_cobalt, bevel_width=0.015, scale=0.016)
    cf.location = (0, 0, -0.35)
    cc = create_extruded_blade("ChestCore", chest_core, y_center=-0.46, thickness=0.07, mat=mat_coral, bevel_width=0.012, scale=0.016)
    cc.location = (0, 0, -0.35)

    # Sculpted ceramic-white industrial squircle helmet (head:body ~1.25:1)
    bpy.ops.mesh.primitive_cube_add(size=1.30, location=(0, 0, 0.62))
    head = bpy.context.active_object
    head.scale = (1.30, 0.94, 0.92)
    bpy.ops.object.transform_apply(scale=True)
    hbev = head.modifiers.new("Bevel", "BEVEL")
    hbev.width = 0.36
    hbev.segments = 10
    bpy.ops.object.shade_smooth()
    head.data.materials.append(mat_ceramic)

    # Wide glossy obsidian visor
    bpy.ops.mesh.primitive_cube_add(size=1.08, location=(0, -0.36, 0.61))
    visor = bpy.context.active_object
    visor.scale = (1.26, 0.58, 0.68)
    bpy.ops.object.transform_apply(scale=True)
    vbev = visor.modifiers.new("Bevel", "BEVEL")
    vbev.width = 0.24
    vbev.segments = 10
    bpy.ops.object.shade_smooth()
    visor.data.materials.append(mat_visor)

    # Dynamic electric cyan pill eyes (confident forward angle)
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=0.22, location=(side * 0.27, -0.68, 0.62))
        eye = bpy.context.active_object
        eye.scale = (1.05, 0.28, 0.72)
        eye.rotation_euler = (0, math.radians(side * -6), 0)
        bpy.ops.object.transform_apply(scale=True)
        ebev = eye.modifiers.new("Bevel", "BEVEL")
        ebev.width = 0.06
        ebev.segments = 6
        bpy.ops.object.shade_smooth()
        eye.data.materials.append(mat_cyan)

    # Ear cups (matte carbon + cobalt accent ring)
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
        ear.data.materials.append(mat_carbon)

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.17,
            minor_radius=0.028,
            major_segments=32,
            minor_segments=12,
            location=(side * 0.99, 0.0, 0.62),
            rotation=(0, math.radians(90), 0),
        )
        ering = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        ering.data.materials.append(mat_cobalt)

    # Swept beveled cobalt owl-fin blades (architectural upgrade over cones!)
    fin_l = [(32, 32), (42, 6), (52, 26), (48, 34)]
    fin_r = [(96, 32), (86, 6), (76, 26), (80, 34)]
    fl = create_extruded_blade("FinLeft", fin_l, y_center=-0.02, thickness=0.14, mat=mat_cobalt, bevel_width=0.022, scale=0.020)
    fl.location = (0, 0, 0.60)
    fr = create_extruded_blade("FinRight", fin_r, y_center=-0.02, thickness=0.14, mat=mat_cobalt, bevel_width=0.022, scale=0.020)
    fr.location = (0, 0, 0.60)

    # Antenna stem + floating Signal Coral diamond spark beacon (brand DNA twin!)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.032, depth=0.28, vertices=16, location=(0, 0, 1.32))
    stem = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    stem.data.materials.append(mat_carbon)

    beacon_pts = [(64, 52), (76, 64), (64, 76), (52, 64)]
    beacon = create_extruded_blade("AntennaCoralSpark", beacon_pts, y_center=0.0, thickness=0.14, mat=mat_coral, bevel_width=0.024, scale=0.015)
    beacon.location = (0, 0, 1.56)

    # Floating ceramic capsule arms (dynamic forward wave on right)
    for side, z_off, rot_y in ((-1, -0.44, 24), (1, -0.22, -46)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.19, segments=24, ring_count=16, location=(side * 0.82, -0.06, z_off))
        arm = bpy.context.active_object
        arm.scale = (0.72, 0.72, 1.48)
        arm.rotation_euler = (math.radians(-16), math.radians(rot_y), 0)
        bpy.ops.object.transform_apply(scale=True)
        bpy.ops.object.shade_smooth()
        arm.data.materials.append(mat_ceramic)

    add_camera((0.55, -5.0, 0.50), target=(0.0, 0.0, 0.30), lens=46)
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    desktop_dir = "/home/kepolu/AGENTS-CRAFT/desktop"
    os.makedirs(os.path.join(desktop_dir, "build"), exist_ok=True)
    os.makedirs(os.path.join(desktop_dir, "public"), exist_ok=True)
    render_logo(os.path.join(desktop_dir, "build", "icon.png"))
    render_logo(os.path.join(desktop_dir, "public", "natero-logo.png"))
    render_mascot(os.path.join(desktop_dir, "public", "natero-mascot.png"))
    print("NATERO_BLENDER_V2_ASSETS_DONE")
