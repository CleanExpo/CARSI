"""Lesson pictures for the CARSI equipment classes. Same house, same look as psychrometry_lessons.py."""
import argparse
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import carsi_cutaway as c  # noqa: E402
import psychrometry_lessons as p  # noqa: E402


def afd():
    """Dirty air into an air filtration unit behind sheeting; clean air ducted out."""
    M = p.bare(points=.7, scrubber=True, containment=True, ribbed_duct=True)
    dirty = c.mat("dirty", c.SPORE, .5, emit=c.SPORE, strength=5)
    trail = c.mat("trail", c.SPORE, .5, emit=(1, .36, .05, 1), strength=1.6)
    put = p.drops(dirty)
    face = (4.79, 1.70)                                   # scrubber grille, turned towards the room
    for _ in range(520):
        t = random.random() ** .7
        x = face[0] + .12 + 1.75 * t + random.gauss(0, .05 + .22 * t)
        y = face[1] + .10 + 1.35 * t + random.gauss(0, .04 + .26 * t)
        z = .38 + .55 * t + random.gauss(0, .07 + .26 * t)
        if 3.9 < x < 7.0 and .3 < y < 3.5 and .04 < z < 2.3:
            put((x, y, z), random.uniform(.0045, .0125))
    for i in range(12):
        k = i / 11
        c.tube([(6.3 + .3 * math.sin(k * 6), 2.4 + .9 * k, .25 + 1.5 * k), (5.7, 2.2 + .5 * k, .3 + .9 * k), (5.2, 1.9 + .15 * k, .3 + .35 * k), (face[0] + .05, face[1] + .02 + .06 * k, .2 + .38 * k)], .0036, trail, taper=True)
    assert M
    c.SHOTS["afd"] = ((6.55, -2.35, 1.75), (4.95, 2.05, .88), 36, 2.8, (4.7, 1.8, .6), 1200, 800)


def airmover():
    """Air laid along the wet floor and up the wet wall, stripping the damp layer off the surface."""
    M = p.bare(points=.6)
    p.KEEP["axial_fan"](M, 1.45, 1.55, math.radians(98))
    air = c.mat("sweep", (.75, .9, 1, 1), .4, emit=(.55, .82, 1, 1), strength=2.0)
    put = p.drops(p.droplet())
    p.sweep(([(1.72, 1.36, .12), (2.2, 1.2, .05), (2.9, 1.15, .04), (3.45, 1.3, .06), (3.64, 1.5, .35), (3.655, 1.7, 1.0), (3.60, 1.9, 1.55)],
             [(1.72, 1.86, .34), (2.2, 2.25, .11), (2.9, 2.55, .08), (3.45, 2.75, .10), (3.64, 2.85, .42), (3.655, 2.95, 1.1), (3.60, 3.0, 1.65)]), 15, air)
    for _ in range(420):                                  # the damp layer, thick ahead of the air
        x, y = random.uniform(1.9, 3.6), random.uniform(1.1, 2.8)
        put((x, y, .012 + abs(random.gauss(0, .035 + .05 * (x - 1.9)))), random.uniform(.004, .010))
    for _ in range(190):
        put((3.66 - abs(random.gauss(0, .06)), random.uniform(1.4, 3.0), random.uniform(.05, 1.5)), random.uniform(.004, .009))
    for _ in range(420):                                  # still air in the corner the fan misses
        put((random.uniform(1.4, 3.55), random.uniform(3.05, 3.5), .012 + abs(random.gauss(0, .055))), random.uniform(.005, .012))
    c.SHOTS["airmover"] = ((1.05, -1.75, 1.45), (2.75, 2.2, .45), 34, 4.0, (2.6, 1.9, .3), 1200, 800)


def desiccant():
    """A desiccant dehumidifier with its side cut away: the wheel dries one stream and a hot stream dries the wheel."""
    M = p.bare(points=.45)
    X, Y, Z = 2.35, 1.75, .78
    glass = p.glass(.10)
    hot = c.mat("hot", (1, .30, .04, 1), .4, emit=(1, .24, .03, 1), strength=3.4)
    dry = c.mat("dryair", (1, .72, .42, 1), .4, emit=(1, .52, .18, 1), strength=2.0)
    damp = c.mat("dampair", p.DAMP, .4, emit=(.05, .42, 1, 1), strength=2.6)
    comb = c.mat("comb", (.10, .30, .62, 1), .7, emit=(.02, .20, .75, 1), strength=.45)
    combhot = c.mat("combhot", (1, .36, .08, 1), .7, emit=(1, .24, .03, 1), strength=1.6)
    c.box(X - .62, X + .62, Y - .5, Y + .5, .12, .20, M["shell"], .02)
    c.box(X - .62, X + .62, Y - .5, Y + .5, 1.36, 1.44, M["shell"], .02)
    for x in (X - .60, X + .60):
        for y in (Y - .48, Y + .48):
            c.box(x - .02, x + .02, y - .02, y + .02, .2, 1.36, M["shell"], .004)
    c.box(X - .60, X + .60, Y - .495, Y - .49, .2, 1.36, glass)
    for x in (X - .45, X + .45):
        c.cyl((x, Y, .07), .07, .8, M["rubber"], (math.radians(90), 0, 0), 48, .01)
    r = .52                                               # the wheel, axis along x, honeycomb of small tubes
    n = 17
    for i in range(-n, n + 1):
        for j in range(-n, n + 1):
            yy, zz = (i + (j % 2) * .5) * .030, j * .0262
            if yy * yy + zz * zz > (r - .02) ** 2 or yy * yy + zz * zz < .055 ** 2:
                continue
            m = combhot if (zz > 0 and abs(yy) < zz * .84) else comb
            bpy.ops.mesh.primitive_cylinder_add(radius=.0125, depth=.17, location=(X, Y + yy, Z + zz), rotation=(0, math.radians(90), 0), vertices=6, end_fill_type="NOTHING")
            o = bpy.context.object
            o.data.materials.append(m)
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.022, location=(X, Y, Z), rotation=(0, math.radians(90), 0), major_segments=96)
    c.link(bpy.context.object, M["steel"])
    c.cyl((X, Y, Z), .05, .24, M["steel"], (0, math.radians(90), 0), 48, .006)
    put = p.drops(p.droplet())
    for i in range(17):                                   # process air: damp in from the right, warm and dry out left
        k = i / 16
        y, z = Y - .36 + .72 * k, .36 + .30 * math.sin(k * 9) ** 2
        c.tube([(3.62, y + random.uniform(-.4, .4), .1 + .8 * random.random()), (3.25, y, z), (X + .45, y, z), (X + .10, y, z)], .0046, damp, taper=True)
        c.tube([(X - .10, y, z), (X - .5, y, z), (1.45, y + random.uniform(-.1, .1), z + .08), (.85, y + random.uniform(-.3, .3), z + .3 * k)], .0046, dry, taper=True)
    for _ in range(230):
        t = random.random()
        put((X + .14 + 1.2 * t, Y + random.gauss(0, .16 + .16 * t), .48 + random.gauss(0, .09 + .14 * t)), random.uniform(.005, .012))
    for i in range(6):                                    # reactivation: hot air back through the top sector, then outside
        k = i / 5 - .5
        c.tube([(X - .58, Y + .44 * k, Z + .30 + .12 * (i % 2)), (X, Y + .44 * k, Z + .30 + .12 * (i % 2)), (X + .50, Y + .20 * k, Z + .34 + .06 * (i % 2)), (X + .72, Y + .14 * k, Z + .35 + .05 * (i % 2))], .0055, hot, taper=True)
    c.ribbed_duct([(X + .62, Y, Z + .37), (X + .95, Y, Z + .42), (X + 1.18, Y + .5, Z + .62), (X + 1.2, Y + 1.2, Z + .75), (X + 1.2, 3.6, Z + .75)], .115, c.mat("hotduct", (.80, .42, .22, 1), .4, emit=(1, .24, .03, 1), strength=.10), M["steel"])
    c.cyl((X + 1.2, c.D - .012, Z + .75), .17, .024, M["steel"], (math.radians(90), 0, 0), 64, .004)
    c.light("AREA", (1.6, -.6, 2.1), 15, (.80, .89, 1), 1.0, (X, Y, .8))
    c.SHOTS["desiccant"] = ((1.35, -2.15, 1.45), (2.33, 1.85, .80), 39, 4.0, (2.3, 1.5, .8), 1200, 800)


def hangtime():
    """The same liquid 30 seconds after release: 100, 50 and 10 micrometre drops, and a gas that never lands."""
    M = p.bare()
    p.quiet_walls()
    clear, lit = p.glass(), c.mat("lit", (1, 1, 1, 1), .5, emit=(.9, .96, 1, 1), strength=1.5)
    put = p.drops(p.droplet())
    gas = p.drops(c.mat("gas", c.SPORE, .5, emit=(1, .36, .05, 1), strength=2.4))
    top, base = 1.58, .10
    for i, (name, size, fell) in enumerate((("SPRAY", "100 µm", 3.1), ("MIST", "50 µm", .89), ("FOG", "10 µm", .04), ("OZONE", "GAS", None))):
        x, y, r = 1.62 + i * .56, 1.15, .215
        c.cyl((x, y, (top + base) / 2), r, top - base, clear, bevel=.008)
        c.cyl((x, y, base / 2 + .01), r + .02, base, M["dark"], bevel=.008)
        c.cyl((x, y, top + .012), r + .012, .024, M["shell"], bevel=.004)
        for _ in range(300):
            a, q, h = random.random() * math.tau, (r - .02) * math.sqrt(random.random()), random.random()
            pos = (x + q * math.cos(a), y + q * math.sin(a))
            if fell is None:
                gas((*pos, base + .02 + h * (top - base - .05)), random.uniform(.0035, .0055))
                continue
            z = top - .03 - h * (top - base) * .98 - fell * (top - base)
            s = {3.1: .0125, .89: .0095, .04: .006}[fell]
            put((*pos, max(z, base + .008 + random.random() * .03)), s * random.uniform(.8, 1.2), (1, 1, .6) if z < base else (1, 1, 1))
        p.words(name, (x, y - r - .02, top + .20), .088, lit)
        p.words(size, (x, y - r - .02, top + .095), .070, lit)
    c.SHOTS["hangtime"] = ((2.46, -3.15, 1.50), (2.46, 1.2, 1.0), 42, 5.0, (2.46, 1.0, .9), 1200, 800)


SCENES = {f.__name__: f for f in (afd, airmover, desiccant, hangtime)}

if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--shot", choices=SCENES, required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--samples", type=int, default=56)
    a.add_argument("--scale", type=int, default=100)
    q = a.parse_args()
    random.seed(7)
    SCENES[q.shot]()
    c.render(q.shot, q.out, q.samples, q.scale)
