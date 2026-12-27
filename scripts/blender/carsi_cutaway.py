"""
The CARSI Cutaway: one Australian house, sliced open, lit at night.

Every picture in the series is the SAME house seen from a different place, with one hidden thing
made visible: moisture contours in the plaster, the path of the air, or what is floating in it.
The section faces are always CARSI blue. That pairing (blue cut + glowing contour) is the look.

Everything here is modelled in code, so there is no stock, no AI-generated image and no
third-party asset to clear. To make a new class image, add a camera to SHOTS.

  python3.13 -m venv v && v/bin/pip install bpy
  v/bin/python scripts/blender/carsi_cutaway.py --shot hero --out hero.png --samples 160
"""
import argparse
import math
import random
import sys

import bpy
from mathutils import Vector

BLUE = (0.010, 0.155, 0.52, 1)       # section faces, CARSI #146fc2 in linear light
GLOW = (0.02, 0.36, 1.0, 1)          # moisture and air
SPORE = (1.0, 0.42, 0.06, 1)         # airborne contaminants
NIGHT = (0.0038, 0.0085, 0.022, 1)   # page navy

random.seed(14)


# ---------------------------------------------------------------- materials
def mat(name, color=(0.8, 0.8, 0.8, 1), rough=0.6, metal=0.0, emit=None, strength=0.0, trans=0.0, alpha=1.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = color
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Transmission Weight"].default_value = trans
    b.inputs["Alpha"].default_value = alpha
    b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = emit
        b.inputs["Emission Strength"].default_value = strength
    return m


def bump(m, scale, strength, detail=6.0, stretch=None, colour=None):
    """Noise bump, and optionally the same noise between two colours."""
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    co = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    if stretch:
        mp.inputs["Scale"].default_value = stretch
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    bp = nt.nodes.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = strength
    bp.inputs["Distance"].default_value = 0.02
    nt.links.new(co.outputs["Object"], mp.inputs[0])
    nt.links.new(mp.outputs[0], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], bp.inputs["Height"])
    nt.links.new(bp.outputs[0], b.inputs["Normal"])
    if colour:
        r = nt.nodes.new("ShaderNodeValToRGB")
        r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.35, 0.68
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = colour
        nt.links.new(n.outputs["Fac"], r.inputs[0])
        nt.links.new(r.outputs[0], b.inputs["Base Color"])
    return m


def brick():
    m = mat("brick", rough=0.9)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    co = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Rotation"].default_value = (math.radians(90), 0, 0)
    t = nt.nodes.new("ShaderNodeTexBrick")
    t.inputs["Color1"].default_value = (0.20, 0.062, 0.035, 1)
    t.inputs["Color2"].default_value = (0.115, 0.036, 0.024, 1)
    t.inputs["Mortar"].default_value = (0.28, 0.25, 0.21, 1)
    t.inputs["Scale"].default_value = 1.0
    t.inputs["Brick Width"].default_value = 0.24    # 230 mm brick + 10 mm joint
    t.inputs["Row Height"].default_value = 0.086    # 76 mm brick + 10 mm joint
    t.inputs["Mortar Size"].default_value = 0.006
    bp = nt.nodes.new("ShaderNodeBump")
    bp.invert = True
    bp.inputs["Strength"].default_value = 0.6
    bp.inputs["Distance"].default_value = 0.01
    nt.links.new(co.outputs["Object"], mp.inputs[0])
    nt.links.new(mp.outputs[0], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(t.outputs["Fac"], bp.inputs["Height"])
    nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m


def contour_wall(name, centre, reach, base=(0.62, 0.60, 0.56, 1), strength=3.0):
    """
    Plasterboard with a wet patch drawn as moisture contours. Wetness falls away from `centre`
    (x, y, z in world space) and is pushed about by noise, so it wicks the way water does.
    """
    m = mat(name, base, 0.75)
    nt, L = m.node_tree, m.node_tree.links
    b = nt.nodes["Principled BSDF"]
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sub = nt.nodes.new("ShaderNodeVectorMath")
    sub.operation = "SUBTRACT"
    sub.inputs[1].default_value = centre
    div = nt.nodes.new("ShaderNodeVectorMath")
    div.operation = "DIVIDE"
    div.inputs[1].default_value = reach
    ln = nt.nodes.new("ShaderNodeVectorMath")
    ln.operation = "LENGTH"
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.5
    noise.inputs["Detail"].default_value = 3.0
    L.new(geo.outputs["Position"], sub.inputs[0])
    L.new(sub.outputs[0], div.inputs[0])
    L.new(div.outputs[0], ln.inputs[0])
    L.new(geo.outputs["Position"], noise.inputs["Vector"])

    def op(kind, a, bb, clamp=False):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation, n.use_clamp = kind, clamp
        for i, v in enumerate((a, bb)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            elif v is not None:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    push = op("MULTIPLY", op("SUBTRACT", noise.outputs["Fac"], 0.5), 0.75)
    wet = op("SUBTRACT", 1.0, op("ADD", ln.outputs["Value"], push), clamp=True)
    band = op("FRACT", op("MULTIPLY", wet, 6.0), None)
    line = op("LESS_THAN", band, 0.13)
    inside = op("GREATER_THAN", wet, 0.02)
    lines = op("MULTIPLY", op("MULTIPLY", line, inside), op("ADD", op("MULTIPLY", wet, 1.3), 0.35))
    fill = op("MULTIPLY", op("POWER", wet, 2.0), 0.22)
    L.new(op("MULTIPLY", op("ADD", lines, fill), strength), b.inputs["Emission Strength"])
    b.inputs["Emission Color"].default_value = GLOW
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs[6].default_value = base
    mix.inputs[7].default_value = (0.05, 0.075, 0.12, 1)
    L.new(op("MULTIPLY", wet, 1.5, clamp=True), mix.inputs[0])
    L.new(mix.outputs[2], b.inputs["Base Color"])
    return m


# ---------------------------------------------------------------- geometry
def link(o, material=None, bevel=0.0):
    if material:
        o.data.materials.append(material)
    if bevel:
        mod = o.modifiers.new("b", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, 3, "ANGLE"
    return o


def box(x0, x1, y0, y1, z0, z1, material, bevel=0.0, name="box"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.name = name
    o.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(location=False, scale=True)
    return link(o, material, bevel)


def cyl(p, r, h, material, rot=(0, 0, 0), verts=48, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=p, rotation=rot, vertices=verts)
    o = link(bpy.context.object, material, bevel)
    for f in o.data.polygons:
        f.use_smooth = len(f.vertices) == 4
    return o


def tube(points, r, material, taper=False):
    c = bpy.data.curves.new("tube", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.resolution_u = "3D", r, 4, 24
    s = c.splines.new("NURBS")
    s.points.add(len(points) - 1)
    for i, p in enumerate(points):
        s.points[i].co = (*p, 1)
        s.points[i].radius = (0.15 + 0.85 * math.sin(math.pi * (i + 0.6) / len(points))) if taper else 1
    s.use_endpoint_u, s.order_u = True, 4
    o = bpy.data.objects.new("tube", c)
    bpy.context.collection.objects.link(o)
    c.materials.append(material)
    return o


def light(kind, p, energy, color, size=1.0, target=None, spot=60):
    d = bpy.data.lights.new("l", kind)
    d.energy, d.color = energy, color
    if kind == "AREA":
        d.size = size
    else:
        d.shadow_soft_size = size
    if kind == "SPOT":
        d.spot_size, d.spot_blend = math.radians(spot), 0.7
    o = bpy.data.objects.new("l", d)
    o.location = p
    if target:
        o.rotation_euler = (Vector(target) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- the house
# x runs left to right, y front (cut, towards the camera) to back, z up. Metres. Floor level z=0.
W, D, H = 7.2, 3.6, 2.55


def house(M):
    # ground, cut clean: topsoil over clay
    box(-0.7, W + 0.7, -0.35, D + 0.9, -1.55, -0.95, M["clay"])
    box(-0.7, W + 0.7, -0.35, D + 0.9, -0.95, -0.72, M["soil"])
    # stumps, bearers, joists at 450 centres, boards
    for x in (0.15, 1.95, 3.75, 5.4, 7.05):
        for y in (0.2, 1.8, 3.4):
            box(x - 0.06, x + 0.06, y - 0.06, y + 0.06, -0.95, -0.27, M["concrete"], 0.006)
    for y in (0.2, 1.8, 3.4):
        box(-0.1, W + 0.1, y - 0.04, y + 0.04, -0.27, -0.13, M["pine"], 0.004)
    x = 0.02
    while x < W:
        box(x - 0.022, x + 0.022, -0.02, D, -0.13, -0.022, M["pine"], 0.003)
        x += 0.45
    y = 0.0
    while y < D - 0.01:
        shade = M["board"][random.randrange(3)]
        box(-0.02, W + 0.02, y + 0.002, y + 0.131, -0.022, 0.0, shade, 0.003)
        y += 0.133

    # back wall: brick veneer, cavity, frame, plaster
    box(-0.25, W + 0.25, D + 0.20, D + 0.31, -0.72, H + 0.12, M["brick"])
    stud = 0.0
    while stud <= W + 0.01:
        box(stud - 0.022, stud + 0.022, D + 0.02, D + 0.11, 0, H, M["pine"], 0.003)
        stud += 0.45
    for z in (0.0, H - 0.045, 1.25):
        box(0, W, D + 0.021, D + 0.109, z, z + 0.045, M["pine"], 0.003)
    # plaster stops short on the left so the frame and batts show
    box(1.35, 3.72, D, D + 0.012, 0.0, H, M["wet_back"])
    box(3.72, W, D, D + 0.012, 0.0, H, M["plaster_r"])
    for i in range(3):
        box(0.03 + i * 0.45, 0.42 + i * 0.45, D + 0.035, D + 0.10, 0.05, 1.24, M["batts"], 0.03)
        box(0.03 + i * 0.45, 0.42 + i * 0.45, D + 0.035, D + 0.10, 1.30, H - 0.05, M["batts"], 0.03)
    # left end wall, whole
    box(-0.36, -0.25, -0.06, D + 0.31, -0.72, H + 0.12, M["brick_s"])
    box(-0.13, -0.02, 0, D, 0, H, M["pine"])
    box(-0.02, 0.0, 0, D, 0, H, M["wet_left"])
    # dividing wall
    box(3.70, 3.79, 0.0, D, 0, H, M["pine"])
    box(3.688, 3.70, 0.0, D, 0, H, M["wet_div"])
    box(3.79, 3.802, 0.0, D, 0, H, M["plaster_r"])
    # ceiling and joists, held back from the cut so light falls in
    box(-0.02, W, 1.15, D, H, H + 0.012, M["ceiling"])
    x = 0.02
    while x < W + 0.02:
        box(x - 0.02, x + 0.02, 0.75, D + 0.1, H + 0.013, H + 0.13, M["pine"], 0.003)
        x += 0.6

    # section faces: the CARSI blue cut
    c = M["cut"]
    e = 0.004
    box(-0.7, W + 0.7, -0.35 - e, -0.35, -1.55, -0.72, M["cut_soil"])
    box(-0.36, -0.25, -0.06 - e, -0.06, -0.72, H + 0.12, c)
    box(-0.13, 0.0, -0.012, 0.0, 0, H, c)
    box(3.688, 3.802, -0.012, 0.0, 0, H, c)
    box(-0.02, W + 0.02, -0.012, 0.0, -0.13, 0.0, c)
    box(-0.36, 0.0, -0.06, D + 0.31, H + 0.12, H + 0.126, c)
    box(-0.02, W, 1.14, 1.15, H, H + 0.02, c)
    box(W + 0.02, W + 0.026, 0, D + 0.31, -0.13, 0.0, c)
    box(W + 0.25, W + 0.256, D + 0.20, D + 0.31, -0.72, H + 0.12, c)

    # skirtings
    box(1.35, 3.688, D - 0.018, D, 0, 0.12, M["trim"], 0.004)
    box(3.802, W, D - 0.018, D, 0, 0.12, M["trim"], 0.004)


def window(M, x0, x1, z0, z1):
    y = D - 0.03
    for a in ((x0 - 0.06, x1 + 0.06, z1, z1 + 0.06), (x0 - 0.08, x1 + 0.08, z0 - 0.05, z0), (x0 - 0.06, x0, z0, z1), (x1, x1 + 0.06, z0, z1)):
        box(a[0], a[1], y - 0.015, D, a[2], a[3], M["trim"], 0.004)
    box((x0 + x1) / 2 - 0.018, (x0 + x1) / 2 + 0.018, y, D, z0, z1, M["trim"], 0.003)
    box(x0, x1, D - 0.012, D - 0.002, z0, z1, M["dusk"])


# ---------------------------------------------------------------- equipment (invented, unbranded)
def axial_fan(M, x, y, yaw, z=0.0, s=1.0):
    parts = []
    r = 0.23
    parts.append(cyl((0, 0, 0.29), r, 0.26, M["shell"], (math.radians(90), 0, 0), 64, 0.02))
    parts.append(cyl((0, -0.131, 0.29), r - 0.022, 0.006, M["dark"], (math.radians(90), 0, 0), 64))
    for k in range(7):
        a = k * math.tau / 7
        bpy.ops.mesh.primitive_cube_add(size=1, location=(math.cos(a) * 0.11, -0.138, 0.29 + math.sin(a) * 0.11), rotation=(0.5, -a, 0))
        o = bpy.context.object
        o.scale = (0.17, 0.004, 0.07)
        parts.append(link(o, M["steel"], 0.002))
    for q in (0.06, 0.11, 0.16, 0.2):
        bpy.ops.mesh.primitive_torus_add(major_radius=q, minor_radius=0.0028, location=(0, -0.152, 0.29), rotation=(math.radians(90), 0, 0), major_segments=64)
        parts.append(link(bpy.context.object, M["steel"]))
    parts.append(cyl((0, -0.152, 0.29), 0.035, 0.014, M["shell"], (math.radians(90), 0, 0)))
    parts.append(box(-0.2, 0.2, -0.15, 0.15, 0.0, 0.045, M["dark"], 0.012))
    parts.append(box(-0.24, -0.215, -0.05, 0.05, 0.03, 0.3, M["dark"], 0.006))
    parts.append(box(0.215, 0.24, -0.05, 0.05, 0.03, 0.3, M["dark"], 0.006))
    parts.append(tube([(-0.12, 0, 0.5), (-0.1, 0, 0.58), (0.1, 0, 0.58), (0.12, 0, 0.5)], 0.013, M["dark"]))
    place(parts, x, y, z, yaw, s)


def dehumidifier(M, x, y, yaw):
    p = [box(-0.26, 0.26, -0.25, 0.25, 0.14, 0.86, M["shell"], 0.05)]
    p.append(box(-0.21, 0.21, -0.262, -0.24, 0.2, 0.56, M["dark"], 0.01))
    for i in range(9):
        p.append(box(-0.2, 0.2, -0.272, -0.258, 0.222 + i * 0.037, 0.234 + i * 0.037, M["steel"], 0.003))
    p.append(box(-0.17, 0.17, -0.262, -0.246, 0.64, 0.78, M["dark"], 0.01))
    p.append(box(-0.145, 0.02, -0.268, -0.26, 0.665, 0.755, M["screen"], 0.004))
    for sx in (-0.27, 0.27):
        p.append(cyl((sx, 0.16, 0.13), 0.13, 0.05, M["rubber"], (0, math.radians(90), 0), 48, 0.012))
        p.append(cyl((sx * 1.1, 0.16, 0.13), 0.055, 0.012, M["steel"], (0, math.radians(90), 0)))
    p.append(tube([(-0.2, 0.24, 0.8), (-0.2, 0.33, 1.06), (0.2, 0.33, 1.06), (0.2, 0.24, 0.8)], 0.014, M["steel"]))
    place(p, x, y, 0, yaw, 1)


def scrubber(M, x, y, yaw):
    p = [box(-0.3, 0.3, -0.26, 0.26, 0.06, 0.74, M["shell"], 0.03)]
    p.append(box(-0.25, 0.25, -0.272, -0.25, 0.12, 0.62, M["dark"], 0.008))
    for i in range(12):
        p.append(box(-0.235 + i * 0.04, -0.215 + i * 0.04, -0.279, -0.268, 0.135, 0.605, M["filter"], 0.003))
    for a in (-0.24, 0.24):
        for b in (-0.2, 0.2):
            p.append(cyl((a, b, 0.035), 0.035, 0.03, M["rubber"], (0, math.radians(90), 0)))
    p.append(cyl((0, 0, 0.78), 0.13, 0.09, M["dark"], (0, 0, 0), 48, 0.01))
    place(p, x, y, 0, yaw, 1)


def place(parts, x, y, z, yaw, s):
    e = bpy.data.objects.new("rig", None)
    bpy.context.collection.objects.link(e)
    for o in parts:
        o.parent = e
    e.location, e.rotation_euler, e.scale = (x, y, z), (0, 0, yaw), (s, s, s)


def ribbed_duct(points, r, material, ring):
    tube(points, r, material)
    c = bpy.data.curves.new("path", "CURVE")
    c.dimensions, c.resolution_u = "3D", 40
    s = c.splines.new("NURBS")
    s.points.add(len(points) - 1)
    for i, p in enumerate(points):
        s.points[i].co = (*p, 1)
    s.use_endpoint_u, s.order_u = True, 4
    o = bpy.data.objects.new("path", c)
    bpy.context.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    v = [w.co.copy() for w in o.evaluated_get(dg).to_mesh().vertices]
    bpy.data.objects.remove(o)
    gone = 0.0
    for a, b in zip(v, v[1:]):
        gone += (b - a).length
        if gone > 0.055:
            gone = 0
            q = (b - a).to_track_quat("Z", "Y").to_euler()
            bpy.ops.mesh.primitive_torus_add(major_radius=r + 0.002, minor_radius=0.007, location=b, rotation=q, major_segments=40, minor_segments=8)
            link(bpy.context.object, ring)
            for f in bpy.context.object.data.polygons:
                f.use_smooth = True


def damp_film(M, x0, x1, y0, y1, depth=0.004):
    """Boards still wet after extraction. Never standing water: drying gear does not run in it."""
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=160, y_subdivisions=90, size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, depth))
    o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, 1)
    bpy.ops.object.transform_apply(location=False, scale=True)
    for v in o.data.vertices:
        v.co.z += 0.0009 * math.sin(v.co.x * 9 + 1.7 * math.sin(v.co.y * 5)) + 0.0007 * math.sin(v.co.y * 13 + v.co.x * 4)
    for f in o.data.polygons:
        f.use_smooth = True
    link(o, M["water"])


def airflow(M):
    """Air leaves the fan low, sweeps the wet floor, climbs the wet wall and returns to the dehumidifier."""
    for i in range(13):
        k = i / 12
        y = 1.0 + 0.55 * (k - 0.5) + random.uniform(-0.03, 0.03)
        lift = 0.07 + 0.4 * k
        tube(
            [
                (0.95, 1.15 + 0.22 * (k - 0.5), 0.17 + 0.26 * k),
                (1.5, y + 0.15, lift),
                (2.3, y + 0.55 + 0.5 * k, lift * 0.8),
                (3.0, 2.2 + 0.8 * k, 0.16 + 0.5 * k),
                (3.38 - 0.1 * k, 2.95 + 0.32 * k, 0.9 + 0.55 * k),
                (2.9 - 0.4 * k, 3.05 + 0.3 * k, 1.75 + 0.2 * k),
                (2.1 - 0.3 * k, 2.8 + 0.2 * k, 1.75 - 0.2 * k),
            ],
            0.0042,
            M["air"],
            taper=True,
        )


def spores(M, n=620):
    """Denser near the source low on the back wall, thinning towards the scrubber's intake."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=(0, 0, -50))
    proto = bpy.context.object
    link(proto, M["spore"])
    for _ in range(n):
        t = random.random() ** 0.75
        x = 6.35 - 1.7 * t + random.gauss(0, 0.33)
        y = 3.2 - 1.75 * t + random.gauss(0, 0.28)
        z = 0.55 + 0.75 * math.sin(t * 2.6) + random.gauss(0, 0.28)
        if not (3.95 < x < W - 0.15 and 0.25 < y < D - 0.06 and 0.05 < z < H - 0.1):
            continue
        o = proto.copy()
        o.location = (x, y, z)
        s = random.uniform(0.0035, 0.0105)
        o.scale = (s, s, s)
        bpy.context.collection.objects.link(o)


def containment(M):
    """Clear sheeting on spring poles across the front of the right-hand room, zip part open."""
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=220, y_subdivisions=60, size=1, location=(0, 0, 0), rotation=(math.radians(90), 0, 0))
    o = bpy.context.object
    o.scale = (1.5, H - 0.04, 1)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for v in o.data.vertices:
        sag = 1 - abs(v.co.z) / H
        v.co.y += 0.022 * math.sin(v.co.x * 16 + 0.8 * math.sin(v.co.z * 3)) * (0.4 + sag) + 0.012 * math.sin(v.co.x * 41 + v.co.z * 5)
    for f in o.data.polygons:
        f.use_smooth = True
    o.location = (4.62, 1.22, H / 2)
    link(o, M["poly"])
    for x in (3.88, 5.36):
        cyl((x, 1.2, H / 2), 0.016, H, M["steel"])


# ---------------------------------------------------------------- cameras
SHOTS = {
    # name: (camera, look-at, lens mm, f-stop, focus point, width, height)
    "hero": ((6.7, -10.4, 3.7), (3.5, 1.2, 0.62), 47, 4.0, (3.2, 1.0, 0.8), 1600, 1200),
    "drying": ((0.35, -4.0, 1.9), (2.2, 2.2, 0.9), 34, 2.0, (2.6, 2.6, 0.8), 1500, 1000),
    "jobs": ((3.55, -9.0, 1.25), (3.55, 1.6, 0.86), 42, 4.0, (3.72, 0.0, 0.9), 1500, 1000),
    "air": ((7.7, -2.9, 1.85), (5.15, 2.4, 0.86), 34, 1.8, (5.6, 2.2, 0.9), 1500, 1000),
}


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = {
        "cut": mat("cut", BLUE, 0.42, coat=0.3, emit=BLUE, strength=0.35),
        "cut_soil": bump(mat("cut_soil", BLUE, 0.6), 3, 0.25, colour=((0.004, 0.05, 0.19, 1), (0.008, 0.11, 0.38, 1))),
        "clay": bump(mat("clay", rough=0.95), 4, 0.6, colour=((0.10, 0.045, 0.024, 1), (0.17, 0.075, 0.036, 1))),
        "soil": bump(mat("soil", rough=1), 14, 1.0, colour=((0.018, 0.02, 0.011, 1), (0.05, 0.05, 0.022, 1))),
        "concrete": bump(mat("concrete", rough=0.85), 18, 0.3, colour=((0.22, 0.22, 0.21, 1), (0.34, 0.33, 0.31, 1))),
        "pine": bump(mat("pine", rough=0.65), 5, 0.25, stretch=(1, 1, 9), colour=((0.42, 0.24, 0.10, 1), (0.60, 0.38, 0.18, 1))),
        "board": [
            bump(mat(f"board{i}", rough=0.32, coat=0.35), 3.5, 0.12, stretch=(0.35, 7, 7), colour=c)
            for i, c in enumerate([((0.12, 0.045, 0.02, 1), (0.24, 0.10, 0.045, 1)), ((0.15, 0.06, 0.026, 1), (0.29, 0.13, 0.06, 1)), ((0.09, 0.035, 0.017, 1), (0.20, 0.085, 0.038, 1))])
        ],
        "brick": brick(),
        "brick_s": mat("brick_s", (0.15, 0.048, 0.03, 1), 0.9),
        "batts": bump(mat("batts", rough=1), 22, 1.0, colour=((0.52, 0.42, 0.16, 1), (0.74, 0.62, 0.28, 1))),
        "trim": mat("trim", (0.70, 0.69, 0.66, 1), 0.4, coat=0.2),
        "ceiling": mat("ceiling", (0.72, 0.71, 0.68, 1), 0.85),
        "plaster_r": contour_wall("plaster_r", (6.45, 3.6, 0.0), (1.05, 1.3, 1.15), strength=2.0),
        "wet_back": contour_wall("wet_back", (3.1, 3.6, 0.0), (1.9, 1.0, 1.45)),
        "wet_div": contour_wall("wet_div", (3.7, 2.7, 0.0), (1.0, 2.1, 1.35)),
        "wet_left": contour_wall("wet_left", (0.0, 1.0, 0.0), (1.0, 1.1, 0.5), strength=1.8),
        "water": mat("water", (0.55, 0.82, 1.0, 1), 0.03, trans=0.92, emit=GLOW, strength=0.012),
        "air": mat("air", GLOW, 0.4, emit=(0.10, 0.52, 1.0, 1), strength=2.6),
        "spore": mat("spore", SPORE, 0.5, emit=SPORE, strength=6),
        "shell": mat("shell", (0.012, 0.13, 0.42, 1), 0.34, coat=0.5),
        "dark": mat("dark", (0.012, 0.014, 0.018, 1), 0.5),
        "rubber": mat("rubber", (0.01, 0.01, 0.011, 1), 0.85),
        "steel": mat("steel", (0.62, 0.64, 0.67, 1), 0.28, metal=1),
        "filter": mat("filter", (0.72, 0.74, 0.76, 1), 0.9),
        "screen": mat("screen", (0, 0, 0, 1), 0.2, emit=(0.15, 0.75, 1, 1), strength=5),
        "duct": mat("duct", (0.72, 0.74, 0.78, 1), 0.35, coat=0.2),
        "poly": mat("poly", (0.82, 0.92, 1, 1), 0.16, trans=0.0, alpha=0.2, coat=1.0),
        "dusk": mat("dusk", (0.01, 0.02, 0.05, 1), 0.06, emit=(0.02, 0.055, 0.17, 1), strength=1.2),
        "bulb": mat("bulb", (1, 0.8, 0.5, 1), 0.5, emit=(1, 0.62, 0.28, 1), strength=30),
    }
    house(M)
    window(M, 5.0, 6.0, 1.0, 2.05)
    damp_film(M, 1.15, 3.688, 0.0, D)
    axial_fan(M, 0.72, 1.05, math.radians(78))
    dehumidifier(M, 1.55, 2.95, math.radians(-14))
    scrubber(M, 4.55, 1.85, math.radians(62))
    ribbed_duct([(4.55, 1.85, 0.8), (4.55, 1.85, 1.25), (4.45, 2.0, 1.75), (4.4, 2.45, 2.1), (4.4, 3.05, 2.15), (4.4, 3.6, 2.15)], 0.12, M["duct"], M["steel"])
    cyl((4.4, D - 0.012, 2.15), 0.17, 0.024, M["steel"], (math.radians(90), 0, 0), 64, 0.004)
    containment(M)
    airflow(M)
    spores(M)
    # pendants: warm light, the only warm thing on the drying side
    for x, y in ((2.35, 1.95), (5.75, 1.75)):
        cyl((x, y, 2.33), 0.004, 0.46, M["dark"])
        bpy.ops.mesh.primitive_cone_add(radius1=0.17, radius2=0.035, depth=0.15, location=(x, y, 2.08), vertices=64)
        link(bpy.context.object, M["dark"])
        for f in bpy.context.object.data.polygons:
            f.use_smooth = len(f.vertices) == 4
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.04, location=(x, y, 2.02))
        link(bpy.context.object, M["bulb"])
        light("POINT", (x, y, 1.95), 46, (1, 0.66, 0.36), 0.06)
    light("AREA", (-4.5, -6.5, 7.5), 520, (0.42, 0.62, 1.0), 5, (3, 1, 0.5))        # moon key
    light("AREA", (12.5, 3.5, 5.5), 330, (0.30, 0.52, 1.0), 4, (4, 1.5, 0.8))         # rim
    light("AREA", (4, -8, 1.6), 60, (0.7, 0.82, 1.0), 6, (3.6, 0, 0.3))               # fill on the cut
    light("AREA", (2.4, 1.6, -0.2), 9, (0.1, 0.5, 1.0), 1.5, (2.4, 1.6, -1))          # damp subfloor


def render(shot, out, samples, scale):
    cam, look, lens, fstop, focus, w, h = SHOTS[shot]
    s = bpy.context.scene
    d = bpy.data.cameras.new("cam")
    d.lens, d.dof.use_dof, d.dof.aperture_fstop = lens, True, fstop
    d.dof.focus_distance = (Vector(focus) - Vector(cam)).length
    o = bpy.data.objects.new("cam", d)
    o.location = cam
    o.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    s.camera = o
    world = bpy.data.worlds.new("w")
    s.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value, bg.inputs[1].default_value = NIGHT, 1.0
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device, c.samples, c.use_denoising, c.denoiser = "CPU", samples, True, "OPENIMAGEDENOISE"
    c.use_adaptive_sampling, c.adaptive_threshold = True, 0.02
    c.max_bounces, c.transmission_bounces, c.transparent_max_bounces, c.glossy_bounces = 7, 6, 12, 4
    c.sample_clamp_indirect = 4
    c.caustics_reflective = c.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, scale
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = 0.35
    s.render.image_settings.file_format = "PNG"
    s.render.filepath = out
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--shot", choices=SHOTS, default="hero")
    a.add_argument("--out", required=True)
    a.add_argument("--samples", type=int, default=160)
    a.add_argument("--scale", type=int, default=100)
    args = a.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else None)
    build()
    render(args.shot, args.out, args.samples, args.scale)
