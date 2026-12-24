"""
Lesson pictures for "Introduction to Psychrometry Science and Calculations".

The same CARSI Cutaway house (carsi_cutaway.py), one camera per lesson, with one hidden thing made
visible in each. Modelled in code: no stock, no AI-generated image, no third-party asset.

  v/bin/python scripts/blender/psychrometry_lessons.py --shot vent --out vent.png --samples 96
"""
import argparse
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import carsi_cutaway as c  # noqa: E402

DAMP, WARM = (0.02, 0.36, 1, 1), (1, 0.42, 0.10, 1)
KEEP = {k: getattr(c, k) for k in ("airflow", "spores", "dehumidifier", "axial_fan", "scrubber", "containment", "ribbed_duct", "light")}


def bare(points=0.45, **on):
    """Build the house with only the gear named in `on`."""
    for k in KEEP:
        setattr(c, k, KEEP[k] if on.get(k) else (lambda *a, **q: None))
    c.light = lambda kind, p, e, *a, **q: KEEP["light"](kind, p, e * (points if kind == "POINT" else 1), *a, **q)
    c.build()
    for k in KEEP:
        setattr(c, k, KEEP[k])
    # the scrubber's wall outlet belongs to a different picture
    for o in list(bpy.data.objects):
        if o.type == "MESH" and not on.get("scrubber") and abs(o.location.x - 4.4) < 0.01 and abs(o.location.z - 2.15) < 0.01:
            bpy.data.objects.remove(o)
    return {m.name: m for m in bpy.data.materials}


def quiet_walls():
    """Plain plaster, so the wall contours do not compete with the thing being shown."""
    plain = c.mat("plain", (0.50, 0.48, 0.45, 1), .8)
    for o in bpy.data.objects:
        if o.type == "MESH" and o.data.materials and o.data.materials[0] and o.data.materials[0].name.startswith("wet_"):
            o.data.materials[0] = plain


def sweep(paths, n, mat):
    """Streamlines spread between two edge paths, so they never merge into a sheet."""
    a, b = paths
    for i in range(n):
        k = i / (n - 1)
        c.tube([tuple(p + (q - p) * k + random.uniform(-.012, .012) for p, q in zip(u, v)) for u, v in zip(a, b)], .0042, mat, taper=True)


def loop(M):
    """One circuit: across the wet boards, along the wet wall, back to the machine."""
    KEEP["axial_fan"](M, 3.36, 2.98, math.radians(-82))
    sweep(([(.95, 1.02, .16), (1.6, .62, .10), (2.4, .62, .08), (3.0, 1.0, .10), (3.40, 1.7, .22), (3.45, 2.35, .30)],
           [(.95, 1.26, .42), (1.6, 1.55, .20), (2.3, 1.70, .14), (2.75, 1.95, .20), (3.02, 2.30, .55), (3.20, 2.62, .80)]), 12, M["air"])
    sweep(([(3.18, 2.84, .14), (2.8, 2.48, .10), (2.4, 2.22, .14), (2.0, 2.20, .22), (1.74, 2.44, .28)],
           [(3.18, 3.10, .44), (2.8, 3.25, .62), (2.4, 3.22, .80), (2.05, 2.90, .72), (1.70, 2.62, .52)]), 11, M["air"])


def drops(mat):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0, 0, -50), segments=20, ring_count=12)
    proto = c.link(bpy.context.object, mat)
    for f in proto.data.polygons:
        f.use_smooth = True

    def put(p, s, squash=(1, 1, 1)):
        o = proto.copy()
        o.location, o.scale = p, tuple(s * k for k in squash)
        bpy.context.collection.objects.link(o)
    return put


def words(text, p, size, mat, yaw=0.0, tilt=90, align="CENTER"):
    d = bpy.data.curves.new("words", "FONT")
    d.body, d.size, d.align_x, d.align_y, d.extrude = text, size, align, "CENTER", 0.0006
    o = bpy.data.objects.new("words", d)
    o.location, o.rotation_euler = p, (math.radians(tilt), 0, math.radians(yaw))
    d.materials.append(mat)
    bpy.context.collection.objects.link(o)
    return o


def glass(alpha=0.13):
    return c.mat("clear", (0.80, 0.92, 1, 1), 0.04, alpha=alpha, coat=1)


def water():
    return c.mat("tank_water", (0.05, 0.42, 0.95, 1), 0.05, coat=1, emit=(0.01, 0.16, 0.7, 1), strength=0.35)


def droplet():
    return c.mat("droplet", (0.35, 0.75, 1, 1), 0.05, trans=0.6, emit=(0.08, 0.5, 1, 1), strength=1.8)


# ---------------------------------------------------------------- one scene per lesson
def chart():
    """Two samples of air, both at 70% RH. Drops are in proportion to 9.0 and 16.7 g/kg."""
    M = bare()
    quiet_walls()
    put, g = drops(droplet()), glass()
    edge = {"cool": c.mat("cool", DAMP, 0.4, emit=(0.05, 0.42, 1, 1), strength=1.6), "warm": c.mat("warm", WARM, 0.4, emit=(1, 0.36, 0.06, 1), strength=1.6)}
    lit = c.mat("lit", (1, 1, 1, 1), 0.5, emit=(0.9, 0.96, 1, 1), strength=1.5)
    s = 0.39
    for cx, kind, n, label in ((1.75, "cool", 90, "18 °C"), (3.0, "warm", 167, "28 °C")):
        cy, cz = 1.15, 0.62
        c.box(cx - s, cx + s, cy - s, cy + s, cz - s, cz + s, g)
        for a in (-s, s):
            for b in (-s, s):
                c.box(cx + a - .006, cx + a + .006, cy + b - .006, cy + b + .006, cz - s, cz + s, edge[kind])
                c.box(cx - s, cx + s, cy + a - .006, cy + a + .006, cz + b - .006, cz + b + .006, edge[kind])
                c.box(cx + a - .006, cx + a + .006, cy - s, cy + s, cz + b - .006, cz + b + .006, edge[kind])
        c.box(cx - .3, cx + .3, cy - .3, cy + .3, 0.0, cz - s - .008, M["dark"], 0.01)
        for _ in range(n):
            put([q + random.uniform(-s + .04, s - .04) for q in (cx, cy, cz)], 0.0165)
        words(label, (cx, cy - s - .02, cz + s + .12), 0.15, lit)
    c.SHOTS["chart"] = ((2.38, -3.3, 1.25), (2.38, 1.2, 0.70), 47, 5.0, (2.38, .9, .6), 1200, 800)


def dewpoint():
    """A cold window pane below the room's dew point, with an infrared thermometer reading it."""
    M = bare(points=0.8)
    put = drops(droplet())
    y = c.D - 0.016
    for _ in range(1500):
        z = 1.0 + 1.03 * random.random() ** 1.5
        x = random.uniform(5.02, 5.98)
        if abs(x - 5.5) < 0.025:
            continue
        r = random.uniform(0.002, 0.0075) * (1.35 - 0.5 * (z - 1))
        put((x, y, z), r, (1, 0.5, 1.1))
    for _ in range(16):
        x, top = random.uniform(5.05, 5.95), random.uniform(1.25, 1.8)
        if abs(x - 5.5) < 0.04:
            continue
        c.tube([(x, y, top), (x + .004, y, top - .1), (x - .003, y, top - .2), (x, y, 1.01)], 0.0028, bpy.data.materials["droplet"], taper=True)
    for i in range(26):
        put((5.02 + i * .037 + random.uniform(-.01, .01), c.D - .045 - random.random() * .02, 0.957), random.uniform(.004, .011), (1, 1, .5))
    laser = c.mat("laser", (1, .05, .02, 1), .4, emit=(1, .03, .01, 1), strength=9)
    gx, gy, gz = 5.30, 2.62, 1.33
    c.box(gx - .035, gx + .035, gy - .11, gy + .09, gz - .035, gz + .045, M["shell"], .014)
    c.box(gx - .026, gx + .026, gy - .07, gy - .02, gz - .20, gz - .02, M["dark"], .012)
    c.cyl((gx, gy + .095, gz + .005), .022, .02, M["dark"], (math.radians(90), 0, 0))
    c.cyl((gx, gy - .045, .57), .010, 1.13, M["steel"])
    c.box(gx - .028, gx + .028, gy - .114, gy - .108, gz - .022, gz + .034, M["screen"], .003)
    c.tube([(gx, gy + .1, gz + .005), (gx + .03, 3.1, gz + .015), (gx + .06, y, gz + .03)], .0011, laser)
    put2 = drops(laser)
    put2((gx + .06, y - .004, gz + .03), .008, (1, .3, 1))
    c.light("AREA", (4.6, 1.7, 1.9), 11, (.72, .84, 1), .8, (5.5, 3.5, 1.4))
    c.SHOTS["dewpoint"] = ((4.62, 1.35, 1.62), (5.52, 3.45, 1.38), 34, 2.8, (5.4, 3.4, 1.4), 1200, 800)


def vpd():
    """Same wet boards. Damp air on the left barely pulls; drier air on the right pulls hard."""
    bare()
    quiet_walls()
    put = drops(droplet())
    v = c.mat("vapour", DAMP, .4, emit=(.06, .46, 1, 1), strength=2.4)
    for i in range(84):
        x, y = random.uniform(1.25, 3.55), random.uniform(.25, 2.9)
        pull = 0.14 if x < 2.4 else 1.18
        h = pull * random.uniform(.75, 1.15)
        c.tube([(x, y, .01), (x + .02, y, h * .3), (x - .04, y + .03, h * .65), (x + random.uniform(-.07, .07), y, h)], .0042, v, taper=True)
        put((x, y, h), .009)
    for _ in range(330):
        put((random.uniform(1.25, 2.33), random.uniform(.25, 3.0), random.uniform(.2, 1.65)), random.uniform(.005, .012))
    for _ in range(34):
        put((random.uniform(2.5, 3.6), random.uniform(.25, 3.0), random.uniform(.9, 1.7)), random.uniform(.004, .009))
    c.box(2.395, 2.405, .02, 3.55, 0.0, 1.85, glass(.16))
    c.box(2.392, 2.408, .012, .024, 0.0, 1.85, bpy.data.materials["steel"])
    c.SHOTS["vpd"] = ((2.4, -3.45, 1.55), (2.4, 1.5, .72), 40, 4.0, (2.4, 1.2, .6), 1200, 800)


def dehu():
    """Damp air into a dehumidifier, warmer and drier air out, and the water it caught."""
    M = bare()
    X, Y = 2.35, 2.35
    KEEP["dehumidifier"](M, X, Y, math.radians(90))
    damp = c.mat("damp", DAMP, .4, emit=(.05, .42, 1, 1), strength=2.6)
    dry = c.mat("dry", WARM, .4, emit=(1, .36, .06, 1), strength=2.6)
    for i in range(15):
        k = i / 14
        y, z = Y - .19 + .38 * k, .24 + .30 * random.random()
        c.tube([(3.60, y + random.uniform(-.55, .55), .10 + .95 * random.random()), (3.25, y + random.uniform(-.25, .25), .16 + z * .8), (2.95, y, z), (X + .28, y, z)], .0045, damp, taper=True)
    for i in range(13):
        k = i / 12
        y, z = Y - .17 + .34 * k, .42 + .30 * random.random()
        c.tube([(X - .26, y, z), (1.85, y, z + .08), (1.35, y + random.uniform(-.12, .12), z + .42 + .2 * k), (.95, y + random.uniform(-.3, .3), 1.25 + .5 * random.random()), (1.05, y + random.uniform(-.4, .4), 1.95)], .0042, dry, taper=True)
    put = drops(droplet())
    for _ in range(210):
        t = random.random()
        put((X + .30 + 1.05 * t, Y + random.gauss(0, .10 + .20 * t), .14 + abs(random.gauss(.26, .10 + .17 * t))), random.uniform(.005, .013))
    for _ in range(16):
        t = random.random()
        put((X - .30 - t, Y + random.gauss(0, .12), .55 + .55 * t + random.gauss(0, .07)), random.uniform(.004, .008))
    cx, cy = 2.0, 1.45
    c.cyl((cx, cy, .19), .145, .38, glass(.22), bevel=.01)
    c.cyl((cx, cy, .125), .136, .235, water())
    c.cyl((cx, cy, .385), .15, .018, M["shell"], bevel=.004)
    c.tube([(X, Y - .30, .22), (X, Y - .48, .10), (2.22, 1.72, .06), (2.06, 1.50, .30), (cx, cy, .52), (cx, cy, .39)], .012, M["rubber"])
    c.light("AREA", (3.0, .4, 1.9), 9, (.72, .84, 1), 1, (X, Y, .45))
    c.SHOTS["dehu"] = ((2.75, -1.75, 1.30), (2.18, 2.2, .62), 40, 2.8, (X, Y - .25, .5), 1200, 800)


def vent():
    """Humid night air coming in through an open window: more water arriving than leaving."""
    M = bare(points=0.7)
    put = drops(droplet())
    damp = c.mat("incoming", DAMP, .4, emit=(.05, .42, 1, 1), strength=2.6)
    # the right-hand sash swung open
    a = math.radians(152)
    for r0, z0, r1, z1 in ((0, 1.0, .5, 1.03), (0, 2.02, .5, 2.05), (0, 1.0, .035, 2.05), (.465, 1.0, .5, 2.05)):
        o = c.box(-r1, -r0, -.015, .015, z0, z1, M["trim"], .003)
        o.location = (5.99 + o.location.x * math.cos(a), c.D - .05 + o.location.x * math.sin(a), o.location.z)
        o.rotation_euler = (0, 0, a)
    for i in range(20):
        k = i / 19
        x, z = 5.08 + .8 * k, 1.12 + .8 * random.random()
        c.tube([(x, c.D - .02, z), (x - .08, 3.1, z - .05), (x - .3 + .2 * k, 2.4, z - .45), (x - .55 + .5 * k, 1.7, .32 + .3 * random.random()), (x - .8 + .8 * k, .95, .18 + .35 * random.random())], .0044, damp, taper=True)
    for _ in range(560):
        t = random.random() ** .8
        put((5.48 - .35 * t + random.gauss(0, .24 + .32 * t), 3.5 - 2.6 * t, 1.5 - 1.05 * min(1, t * 1.5) + random.gauss(0, .2)), random.uniform(.005, .0125))
    c.SHOTS["vent"] = ((4.35, -2.7, 1.75), (5.4, 2.6, 1.02), 37, 2.8, (5.4, 2.4, 1), 1200, 800)


def balance():
    """The working set-up from above: two air movers sweep the wet boards, one machine takes the water."""
    M = bare(points=0.5, axial_fan=True, dehumidifier=True)
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.data.vertices and min((o.matrix_world @ v.co).z for v in o.data.vertices) >= c.H - .02:
            bpy.data.objects.remove(o)
    loop(M)
    c.light("AREA", (-3.2, .8, 4.6), 170, (.72, .84, 1), 2.2, (2.2, 1.8, 0))
    c.SHOTS["balance"] = ((2.25, -1.55, 4.75), (2.12, 1.72, .15), 35, 4.0, (2.2, 1.8, .3), 1200, 800)


def instruments():
    """Two meters in the same air that disagree by 6% RH, a logger, and a surface thermometer."""
    M = bare(points=0.6)
    ink = c.mat("ink", (0, 0, 0, 1), .5, emit=(.55, .93, 1, 1), strength=3.2)
    lcd = c.mat("lcd", (.004, .02, .04, 1), .25, coat=.6)
    label = c.mat("label", (.85, .86, .84, 1), .6)
    top = .62
    c.box(1.72, 3.32, 1.0, 1.62, top - .035, top, M["pine"], .006)
    for x in (1.84, 3.2):
        for y in (1.08, 1.54):
            c.box(x - .025, x + .025, y - .025, y + .025, 0, top - .035, M["pine"], .004)

    def meter(x, y, yaw, lines, tag):
        before = set(bpy.data.objects)
        c.box(-.05, .05, -.022, .022, 0, .21, M["shell"], .014)
        c.box(-.04, .04, -.0245, -.021, .085, .185, lcd, .003)
        c.cyl((0, 0, .245), .014, .08, M["steel"])
        c.cyl((0, 0, .29), .017, .025, M["dark"])
        for i in range(3):
            c.cyl((-.025 + i * .025, -.023, .05), .008, .004, M["dark"], (math.radians(90), 0, 0))
        for i, t in enumerate(lines):
            words(t, (0, -.0258, .158 - i * .044), .031, ink)
        c.box(-.032, .032, -.0245, -.0225, .012, .034, label)
        words(tag, (0, -.0256, .023), .0135, M["dark"])
        c.place([o for o in bpy.data.objects if o not in before], x, y, top, math.radians(yaw), 1.55)

    meter(2.12, 1.28, 8, ("24.0°C", "72.0%"), "REF 01")
    meter(2.50, 1.22, -3, ("24.0°C", "66.0%"), "KIT 07")
    before = set(bpy.data.objects)                       # data logger
    c.box(-.06, .06, -.018, .018, 0, .085, label, .012)
    c.box(-.045, .045, -.0205, -.017, .03, .07, lcd, .003)
    words("15 MIN", (0, -.0218, .050), .020, ink)
    c.place([o for o in bpy.data.objects if o not in before], 2.84, 1.24, top, math.radians(-10), 1.55)
    gx, gy = 3.12, 1.32                                  # surface thermometer lying down
    c.box(gx - .13, gx + .10, gy - .045, gy + .045, top, top + .075, M["shell"], .016)
    c.box(gx - .02, gx + .035, gy - .20, gy - .03, top, top + .05, M["dark"], .014)
    c.cyl((gx - .135, gy, top + .038), .026, .02, M["dark"], (0, math.radians(90), 0))
    c.light("AREA", (1.7, -.4, 1.9), 16, (.80, .89, 1), .9, (2.5, 1.25, .75))
    c.SHOTS["instruments"] = ((2.42, -.42, 1.10), (2.56, 1.28, .80), 42, 5.0, (2.4, 1.2, .8), 1200, 800)


def log():
    """Water caught each day on one job: 54, 41, 27, 14 and 7 litres. Levels are to scale."""
    M = bare(points=0.5)
    quiet_walls()
    g, w = glass(.2), water()
    lit = c.mat("lit", (1, 1, 1, 1), .5, emit=(.9, .96, 1, 1), strength=1.5)
    for i, litres in enumerate((54, 41, 27, 14, 7)):
        x, y = 1.42 + i * .485, 1.05
        c.cyl((x, y, .43), .175, .86, g, bevel=.01)
        h = .80 * litres / 54
        c.cyl((x, y, .02 + h / 2), .163, h, w)
        c.cyl((x, y, .868), .18, .02, M["shell"], bevel=.004)
        words(f"DAY {i + 1}", (x, y - .22, 1.0), .085, lit)
    c.SHOTS["log"] = ((2.39, -2.75, 1.35), (2.39, 1.1, .60), 42, 5.0, (2.39, .95, .5), 1200, 800)


def cover():
    """The whole idea in one room: wet boards, moving air, and the machine that takes the water out."""
    M = bare(points=.6, axial_fan=True, dehumidifier=True)
    loop(M)
    put = drops(droplet())
    for _ in range(230):
        t = random.random()
        put((3.1 - 1.35 * t + random.gauss(0, .10), 2.72 - .25 * t + random.gauss(0, .16), .10 + .32 * t + abs(random.gauss(0, .16))), random.uniform(.004, .011))
    c.SHOTS["cover"] = ((1.75, -3.1, 1.95), (2.15, 1.85, .72), 32, 4.0, (2.2, 1.8, .7), 1600, 900)


SCENES = {f.__name__: f for f in (chart, dewpoint, vpd, dehu, vent, balance, instruments, log, cover)}

if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--shot", choices=SCENES, required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--samples", type=int, default=96)
    a.add_argument("--scale", type=int, default=100)
    q = a.parse_args()
    random.seed(7)
    SCENES[q.shot]()
    c.render(q.shot, q.out, q.samples, q.scale)
