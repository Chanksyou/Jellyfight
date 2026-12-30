# The living art round the new world's level-up and Treasure picks (src/wild-pick.js), modelled and rendered here, a set for each land:
#   strand  the branch the pods hang from
#   root    the root the level rows bud from
#   spray   growth reaching in from a corner of the screen
#   calyx   the bloom each card's icon sits in, open in the middle
# Needs Blender as a Python module and Pillow: pip install bpy pillow numpy (CPU is enough: about a minute a picture).
#
#   python tools/pick-art.py                              every picture, into assets/ui/pick
#   python tools/pick-art.py --only=jungle-strand,mire-calyx
#   python tools/pick-art.py --draft --out=DIR            half size and quick
import bpy, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageFilter

args = {a[2:].split('=')[0]: (a.split('=') + [''])[1] for a in sys.argv[1:] if a.startswith('--')}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = args.get('out') or os.path.join(ROOT, 'assets/ui/pick')
DRAFT = 'draft' in args
SIZE = {'strand': (1500, 320), 'root': (260, 1000), 'spray': (1000, 800), 'calyx': (320, 320)}
MOOD = {'strand': (.8, .8), 'root': (1.05, .9), 'spray': (.55, .6), 'calyx': (.62, .8)}   # how bright and how colourful each is left: the growth stays behind the choices

def rgb(h): return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)

# bark: dark and light of the wood; leaf: dark and light; glow: the land's own light; grow: what sprouts from it
LANDS = {
    'jungle': dict(bark=('#1d120b', '#6b4a2c'), moss='#5f8a2c', leaf=('#04191a', '#2f7058'), other=('#2a1038', '#9a5fae'), glow='#4fe8d2', petal=('#0a3038', '#8fd9c4'), rim='#58d8d0', grow='leaves'),
    'mire': dict(bark=('#0f0d0a', '#4a4234'), moss='#6d7a2e', leaf=('#14170a', '#6d7434'), other=('#14170a', '#6d7434'), glow='#dcd45e', petal=('#2a2030', '#c0a878'), rim='#c9c59a', grow='caps'),
    'shore': dict(bark=('#2f2c2a', '#9c9488'), moss='#bcd2da', leaf=('#0f3a4c', '#6fb6c4'), other=('#0f3a4c', '#6fb6c4'), glow='#6fe0ff', petal=('#16364f', '#a9d4ea'), rim='#a9c8ff', grow='crystals'),
    'coast': dict(bark=('#150c1c', '#5a3a5c'), moss='#6d5a80', leaf=('#161229', '#5f5688'), other=('#251a33', '#93708f'), glow='#ffb084', petal=('#2a2140', '#b08aa6'), rim='#b9a0e0', grow='kelp'),
}

def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; return m, t, t.nodes['Principled BSDF']

def ramped(name, dark, light, scale, rough=.6, bump=.4, sss=0, glow=None, top=None, stretch=(1, 1, 1), spread=(.35, .68)):
    m, t, b = nodes(name); n, l = t.nodes, t.links
    c = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    x = n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = 9; x.inputs['Roughness'].default_value = .65
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = rgb(dark); r.color_ramp.elements[1].color = rgb(light)
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = spread
    l.new(c.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], x.inputs['Vector']); l.new(x.outputs['Fac'], r.inputs[0])
    col = r.outputs[0]
    if top:   # moss, salt or slime lying on whatever faces up
        g = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Normal'], s.inputs[0])
        a = n.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; l.new(x.outputs['Fac'], a.inputs[1]); a.inputs[0].default_value = 2.2; l.new(s.outputs['Y'], a.inputs[2])
        q = n.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position = .62; q.color_ramp.elements[1].position = .95
        k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = .55; l.new(a.outputs[0], k.inputs[0]); l.new(k.outputs[0], q.inputs[0])
        mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; l.new(q.outputs[0], mix.inputs['Factor']); l.new(col, mix.inputs[6]); mix.inputs[7].default_value = rgb(top); col = mix.outputs[2]
    l.new(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.12, .1, .06)
    b.inputs['Coat Weight'].default_value = .35; b.inputs['Coat Roughness'].default_value = .25
    u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .05; l.new(x.outputs['Fac'], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    if glow: b.inputs['Emission Color'].default_value = rgb(glow[0]); b.inputs['Emission Strength'].default_value = glow[1]
    return m

def leafy(name, dark, light, veins, glow=0, trans=.5):
    """a leaf or petal by its own u (across, -1 to 1) and v (stem to tip): veins, a darker heart, light coming through"""
    m, t, b = nodes(name); n, l = t.nodes, t.links
    a = n.new('ShaderNodeAttribute'); a.attribute_name = 'tone'
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = rgb(dark); r.color_ramp.elements[1].color = rgb(light)
    l.new(a.outputs['Fac'], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .38; b.inputs['Coat Weight'].default_value = .4; b.inputs['Coat Roughness'].default_value = .2
    tr = n.new('ShaderNodeBsdfTranslucent'); l.new(r.outputs[0], tr.inputs[0]); mx = n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = trans
    out = n['Material Output']; l.new(b.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], out.inputs[0])
    if glow:
        g = n.new('ShaderNodeAttribute'); g.attribute_name = 'vein'; k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = glow
        l.new(g.outputs['Fac'], k.inputs[0]); l.new(k.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = rgb(veins)
    return m

def light_of(name, col, power):
    m, t, b = nodes(name); n, l = t.nodes, t.links
    w = n.new('ShaderNodeLayerWeight'); w.inputs[0].default_value = .35; r = n.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color = tuple(.55 + .45 * c for c in rgb(col)); r.color_ramp.elements[1].color = rgb(col); r.color_ramp.elements[1].position = .3
    l.new(w.outputs['Facing'], r.inputs[0]); l.new(r.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = power; b.inputs['Base Color'].default_value = rgb(col)
    return m

def add(name, verts, faces, mat, tone=None, vein=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    for k, v in (('tone', tone), ('vein', vein)):
        if v is not None: me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', v)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.data.materials.append(mat); return o

def tube(points, radii, mat, sides=14, rough=.18, seed=0):
    pts = [Vector(p) for p in points]; V, F = [], []
    up = Vector((0, 0, 1)); prev = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        x = (prev - d * prev.dot(d)).normalized() if prev is not None else d.orthogonal().normalized(); prev = x; y = d.cross(x)
        for k in range(sides):
            a = 2 * math.pi * k / sides; q = x * math.cos(a) + y * math.sin(a)
            n = noise.noise(Vector((p.x * 3 + seed, p.y * 3, k * .55))) + .55 * noise.noise(Vector((p.x * 9, p.y * 9 + seed, k * 1.3)))
            V.append(p + q * radii[i] * (1 + rough * 1.6 * n))
        if i:
            for k in range(sides): F.append(((i - 1) * sides + k, (i - 1) * sides + (k + 1) % sides, i * sides + (k + 1) % sides, i * sides + k))
    return add('tube', V, F, mat)

def blade(M, length, width, mat, curl=.5, cup=.25, wave=0, shape=1.0, tip=1.4, nu=8, nv=22, veins=9, notch=0):
    """one leaf or petal growing along +Y of M, its face to +Z"""
    V, F, tone, vein = [], [], [], []; ph = random.random() * 6
    for j in range(nv + 1):
        v = j / nv; w = width * (math.sin(math.pi * min(1, v ** .72 * shape)) ** .85 * (1 - v ** (6 * tip)) + .05 * (1 - v))
        ang = curl * v * v
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            edge = 1 + notch * abs(math.sin(v * 26)) * abs(u)
            x = u * w * edge; z = cup * width * (u * u) * (1 - .3 * v) + wave * width * math.sin(v * 11 + ph) * u * abs(u)
            y = length * v
            V.append(M @ Vector((x, y * math.cos(ang * .7), z + length * math.sin(ang) * v * .8)))
            rib = max(0, 1 - abs(u) * 9); side = max(0, 1 - abs(((v * veins - abs(u) * 1.6) % 1) - .5) * 9) * (1 - abs(u)) * .7
            vein.append(min(1, rib + side) * (1 - v * .6)); tone.append(max(0, min(1, .28 + .5 * v + .3 * abs(u) + .25 * min(1, rib + side) + .22 * noise.noise(Vector((u * 3, v * 7, ph))))))
            if i and j: a = j * (nu + 1) + i; F.append((a - nu - 2, a - nu - 1, a, a - 1))
    return add('blade', V, F, mat, tone, vein)

def ball(p, r, mat, squash=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=r, location=p); o = bpy.context.object; o.scale = (1, squash, 1); o.data.materials.append(mat)
    bpy.ops.object.shade_smooth(); return o

def facing(at, angle, tilt=0, roll=0): return Matrix.Translation(at) @ Matrix.Rotation(angle, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(roll, 4, 'Y')

def sprout(L, M, at, ang, size, mats):
    """what grows at a point: a tuft of the land's own, leaning along `ang`"""
    R = random; at = Vector(at)
    if L['grow'] == 'leaves':
        if R.random() < .5:   # a fern frond: leaflets both sides of a bent stem
            n = 13; stem = [at + Vector((math.cos(ang + .06 * i) * size * i / n * 1.7, math.sin(ang - .05 * i) * size * i / n * 1.7, .04 + .012 * i)) for i in range(n + 1)]
            tube(stem, [.012 * (1 - i / (n + 4)) for i in range(n + 1)], mats['bark'], 6)
            for i in range(1, n + 1):
                d = stem[i] - stem[i - 1]; a = math.atan2(d.y, d.x) - math.pi / 2
                for s in (-1, 1): blade(facing(stem[i], a + s * 1.05, .15, s * .3), size * .62 * math.sin(math.pi * (i / n * .82 + .13)), .035 * size / .5, mats['leaf'], curl=.5, nv=10, nu=4, veins=4, notch=.35)
        else:
            which = mats['other' if R.random() < .45 else 'leaf']
            for k in range(R.randint(3, 5)): blade(facing(at, ang - math.pi / 2 + R.uniform(-1.1, 1.1), R.uniform(-.1, .5), R.uniform(-.5, .5)), size * R.uniform(.6, 1.15), size * R.uniform(.13, .21), which, curl=R.uniform(-.7, .6), cup=.35, wave=.18)
    elif L['grow'] == 'caps':
        for k in range(R.randint(2, 4)):   # mushrooms, lit from under their caps
            h = size * R.uniform(.28, .62); b = at + Vector((R.uniform(-.09, .09), 0, R.uniform(.02, .12))); lean = R.uniform(-.35, .35)
            tip = b + Vector((lean * h, h, .03)); r = h * R.uniform(.34, .5)
            tube([b.lerp(tip, i / 8) + Vector((math.sin(i * .4) * .01, 0, 0)) for i in range(9)], [r * .16] * 9, mats['petal'], 8, .1)
            V, F, tone = [], [], []
            for j in range(9):
                f = j / 8; rr = r * math.sin(f * 1.62); y = r * .75 * math.cos(f * 1.62) - .06 * r
                for i in range(28): a = i / 28 * 2 * math.pi; q = 1 + .05 * math.sin(a * 7 + k); V.append(tip + Vector((math.cos(a) * rr * q, y + .35 * math.sin(a) * rr * .5, math.sin(a) * rr * q))); tone.append(1 - f * .8)
                if j: F += [((j - 1) * 28 + i, (j - 1) * 28 + (i + 1) % 28, j * 28 + (i + 1) % 28, j * 28 + i) for i in range(28)]
            add('cap', V, F, mats['petalleaf'], tone, [0] * len(V)); ball(tip + Vector((0, -.02 * r, 0)), r * .62, mats['glow'], .22)
        for k in range(R.randint(5, 9)):   # hanging moss
            x = at + Vector((R.uniform(-.28, .28), -.04, R.uniform(-.05, .12))); n = 9; g = R.uniform(.5, 1.25) * size
            tube([x + Vector((math.sin(i * .8 + k) * .014 * i / 3, -g * i / n, 0)) for i in range(n + 1)], [.011 * (1 - i / (n + 1)) + .002 for i in range(n + 1)], mats['moss'], 5, .5)
    elif L['grow'] == 'crystals':
        for k in range(R.randint(5, 9)):   # six-sided salt spears, cut to a point
            a = ang + R.uniform(-.85, .85); h = size * R.uniform(.22, .75); r = h * R.uniform(.1, .17); d = Vector((math.cos(a), math.sin(a), R.uniform(.05, .6))).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); b = at + Vector((R.uniform(-.1, .1), R.uniform(-.04, .04), .03))
            V = [b + (x * math.cos(i * math.pi / 3) + y * math.sin(i * math.pi / 3)) * r * q + d * h * f for f, q in ((-.1, 1), (.74, 1)) for i in range(6)] + [b + d * h]
            F = [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]; side = [R.uniform(-.28, .34) for _ in range(12)]
            # (each face its own points, so each can have its own tone: dark in the rock, clear at the point)
            add('spear', [V[v] for f in F for v in f], [tuple(range(sum(map(len, F[:q])), sum(map(len, F[:q + 1])))) for q in range(12)], mats['crystal'], [max(0, min(1, (0 if v < 6 else .62 if v < 12 else 1) + side[q])) for q, f in enumerate(F) for v in f], [.5 if v > 11 else .08 for f in F for v in f], smooth=False)
    else:
        for k in range(R.randint(2, 4)): blade(facing(at, ang - math.pi / 2 + R.uniform(-.7, .7), R.uniform(0, .3), R.uniform(-.6, .6)), size * R.uniform(.9, 1.6), size * R.uniform(.07, .12), mats['other' if R.random() < .4 else 'leaf'], curl=R.uniform(-.5, .8), cup=.1, wave=.9, shape=.9, nv=34)
        for k in range(R.randint(1, 3)):   # float bladders on short stalks, lit inside
            p = at + Vector((math.cos(ang) * size * R.uniform(.2, .5) + R.uniform(-.1, .1), math.sin(ang) * size * R.uniform(.2, .5), .1)); tube([at.lerp(p, i / 5) for i in range(6)], [.01] * 6, mats['bark'], 6); ball(p, size * R.uniform(.026, .048), mats['glow'], 1.2)

def wood(path, thick, mats, L, strands=3, turns=5, seed=0):
    """a rope of twisted stems along `path` (a function of 0 to 1), thinning to the tip"""
    N = 170; at = [Vector(path(i / N)) for i in range(N + 1)]
    for s in range(strands):
        P, W = [], []
        for i, p in enumerate(at):
            f = i / N; d = (at[min(i + 1, N)] - at[max(i - 1, 0)]).normalized(); n = Vector((-d.y, d.x, 0)); a = f * turns * 2 * math.pi + s * 2 * math.pi / strands + math.sin(f * 9 + s + seed) * .5
            t = thick(f); r = t * (.62 if s else .8); P.append(p + n * math.cos(a) * t * .85 + Vector((0, 0, math.sin(a) * t * .85)) + n * .02 * noise.noise(Vector((f * 14, s, seed)))); W.append(r * (.55 + .12 * math.sin(f * 30 + s)))
        tube(P, W, mats['bark'], 16, .22, s * 7 + seed)
    return at

def tendril(at, ang, size, mats, turn=1):
    """a curling feeler"""
    n = 44; p = Vector(at); P = [p.copy()]
    for i in range(n): a = ang + turn * (i / n) ** 2 * 8.5; p = p + Vector((math.cos(a), math.sin(a), .1 * math.cos(i * .2))) * size * 2.3 / n * (1 - .55 * i / n); P.append(p.copy())
    tube(P, [.02 * size / .5 * (1 - .8 * i / n) + .003 for i in range(n + 1)], mats['tendril'], 8, .1)

def materials(L):
    return dict(bark=ramped('bark', *L['bark'], 7, .75, .9, top=L['moss'], stretch=(1, 2.4, 2.4)), leaf=leafy('leaf', *L['leaf'], L['glow'], glow=.35), other=leafy('other', *L['other'], L['glow'], glow=.3), petal=ramped('stalk', *L['petal'], 6, .5, .2, sss=.4),
        petalleaf=leafy('petal', *L['petal'], L['glow'], glow=.4, trans=.42), moss=ramped('moss', L['bark'][0], L['moss'], 12, .9, .2), glow=light_of('glow', L['glow'], 2.6), tendril=ramped('tendril', *L['leaf'], 5, .4, .2, sss=.5, glow=(L['glow'], .12)),
        crystal=leafy('crystal', *L['leaf'], L['glow'], glow=.7, trans=.25))

def dew(points, mats, n, spread=.12):
    for k in range(n): p = random.choice(points); ball(p + Vector((random.uniform(-spread, spread), random.uniform(-spread, spread), .16)), random.uniform(.004, .011), mats['glow'])

def strand(L, mats, turn=0):
    path = lambda f: (f * 8.4 - 4.2, .16 * math.sin(f * 7.4 + .6) + .06 * math.sin(f * 19), 0)
    if turn: path = lambda f, p=path: (p(f)[1] * 1.1, 4.2 - f * 8.4, 0)
    at = wood(path, lambda f: (.17 if turn else .125) - .045 * f, mats, L, turns=9)
    for k in range(20):
        f = (k + .5 + random.uniform(-.3, .3)) / 20; p = at[int(f * 170)]; up = 1 if k % 2 else -1
        side = up * math.pi / 2 - (math.pi / 2 if turn else 0)
        sprout(L, None, p + Vector((0, 0 if turn else up * .05, .08)), side + random.uniform(-.7, .7) if L['grow'] != 'caps' else math.pi / 2, random.uniform(.24, .4) * (1.15 if up > 0 else .8), mats)
        if k % 3 == 0: tendril(p + Vector((0, 0, .08)), side + math.pi, random.uniform(.2, .32), mats, up)
    dew(at, mats, 22)

def root(L, mats): strand(L, mats, 1)

def spray(L, mats):
    # from the top left corner in: three limbs of different weights
    for j, (dx, dy, t) in enumerate(((4.3, -.75, .17), (2.6, -2.5, .12), (.9, -3.3, .085))):
        path = lambda f: (-2.75 + dx * f + .16 * math.sin(f * 6 + j), 2.1 + dy * f ** 1.35 + .16 * math.sin(f * 8 + j * 2), -.15 * j); at = wood(path, lambda f: t * (1 - .82 * f), mats, L, turns=5, seed=j)
        n = (11, 9, 7)[j]
        for k in range(n):
            f = (k + .6) / n; p = at[min(170, int(f * 170))]; d = at[min(170, int(f * 170) + 4)] - at[max(0, int(f * 170) - 4)]; a = math.atan2(d.y, d.x)
            sprout(L, None, p + Vector((0, 0, .08)), (a + (1 if k % 2 else -1) * random.uniform(.5, 1.1)) if L['grow'] != 'caps' else math.pi / 2, random.uniform(.5, .85) * (1.1 - .4 * f), mats)
        tendril(at[-1], -1.1, .5, mats, 1 if j % 2 else -1); tendril(at[100], -1.9, .4, mats, -1); dew(at, mats, 9, .2)

def calyx(L, mats):
    # three rings of petals, opened back from the middle, longest behind
    n, long, wide = {'leaves': (8, 1.42, .46), 'caps': (7, 1.42, .44), 'crystals': (9, 1.4, .26), 'kelp': (10, 1.42, .34)}[L['grow']]
    for ring, (l, w, z, open_) in enumerate(((1, 1, 0, .1), (.8, .9, .14, .3), (.55, .75, .3, .55))):
        for i in range(n):
            a = 2 * math.pi * (i + ring * .5) / n + random.uniform(-.09, .09); at = Vector((math.sin(-a) * .36, math.cos(a) * .36, z))
            blade(facing(at, a, open_, random.uniform(-.2, .2)), long * l * random.uniform(.88, 1.08), wide * w, mats['petalleaf'], curl=.55, cup=.7, wave=.16, tip=3 if L['grow'] != 'crystals' else .7, nu=12, nv=34, veins=11, shape=.86)
    if L['grow'] == 'crystals':
        for i in range(11): a = i / 11 * 2 * math.pi + random.uniform(-.1, .1); sprout(L, None, (math.cos(a) * .8, math.sin(a) * .8, .3), a, .5, mats)
    for i in range(26):   # fine stamens, uneven, a light at the end of some
        a = i / 26 * 2 * math.pi + random.uniform(-.1, .1); r0, r1 = .5, random.uniform(.95, 1.25); P = [Vector((math.cos(a + .1 * f) * (r0 + (r1 - r0) * f), math.sin(a + .1 * f) * (r0 + (r1 - r0) * f), .5 + .25 * math.sin(f * 2.6))) for f in (0, .25, .5, .75, 1)]
        tube(P, [.012, .011, .01, .008, .006], mats['tendril'], 6, .1)
        if i % 3 == 0: ball(P[-1], random.uniform(.018, .034), mats['glow'])

def lamp(kind, at, to, col, power, size):
    d = bpy.data.lights.new('l', kind); d.energy = power; d.color = rgb(col)[:3]; d.size = size
    o = bpy.data.objects.new('l', d); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)

def shoot(name, what, L):
    w, h = SIZE[what]; s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24 if DRAFT else 144; s.cycles.use_denoising = True; s.cycles.max_bounces = 6
    s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 50 if DRAFT else 100; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - High Contrast'
    wide = {'strand': 8.0, 'root': 8.0, 'spray': 5.5, 'calyx': 3.8}[what]
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = wide; o = bpy.data.objects.new('c', c); o.location = (0, 0, 9); bpy.context.collection.objects.link(o); s.camera = o
    world = bpy.data.worlds.new('w'); s.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = rgb(L['rim']); world.node_tree.nodes['Background'].inputs[1].default_value = .16
    k = wide / 5.5
    lamp('AREA', (-4 * k, 3 * k, 3.5 * k), (0, 0, 0), '#ffe9cc', 150 * k * k, 1.4 * k); lamp('AREA', (3.5 * k, 2.4 * k, -2.6 * k), (0, 0, 0), L['rim'], 760 * k * k, 2 * k); lamp('AREA', (-1 * k, -4 * k, -1.5 * k), (0, 0, 0), L['glow'], 260 * k * k, 2 * k)
    raw = os.path.join(OUT, name + '.png'); s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = raw; bpy.ops.render.render(write_still=True)
    # the lights in it bleed a little into the air round them, kept in the picture so nothing has to be blurred in play
    im = Image.open(raw).convert('RGBA'); a = np.asarray(im).astype(np.float32) / 255; pre = a[..., :3] * a[..., 3:]; m, sat = MOOD[what]; g = pre.mean(2, keepdims=True)
    lit = np.clip((pre.max(2, keepdims=True) - .72) / .28, 0, 1) * (what != 'calyx'); tint = np.array([int(L['glow'][i:i + 2], 16) / 255 for i in (1, 3, 5)]) * .72 + .22; pre = pre * lit * tint + (g + (pre - g) * sat) * m * (1 - lit)   # (its lights keep their strength, in the land's colour)
    hot = np.clip((pre.max(2, keepdims=True) - .72) / .28, 0, 1) * pre; air = np.zeros_like(pre)
    for r, g in ((5, .55), (16, .8)):
        R = r * im.width / w * w / 1000; air += g * np.stack([np.asarray(Image.fromarray((hot[..., c] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(R * 1.6))) / 255 for c in range(3)], 2)
    pre = np.clip(pre + air, 0, 1); al = np.clip(np.maximum(a[..., 3:], air.max(2, keepdims=True)), 1e-4, 1); out = np.concatenate([np.clip(pre / al, 0, 1), al], 2)
    if what in ('strand', 'root'): i = int(what == 'strand'); n = out.shape[i]; ends = np.clip(np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n * .07), 0, 1); out[..., 3] *= ends if i else ends[:, None]   # (its ends melt away)
    Image.fromarray((out * 255).astype(np.uint8), 'RGBA').save(os.path.join(OUT, name + '.webp'), quality=74, method=6); os.remove(raw)
    print('done', name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB', flush=True)

os.makedirs(OUT, exist_ok=True)
only = [x for x in args.get('only', '').split(',') if x]
for land, L in LANDS.items():
    for what, build in (('strand', strand), ('root', root), ('spray', spray), ('calyx', calyx)):
        name = f'{land}-{what}'
        if only and name not in only: continue
        bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(name); build(L, materials(L)); shoot(name, what, L)
