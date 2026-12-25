# The Shellwarden's body, sculpted: writes src/shellwarden-mesh.js.
#   pip install numpy numba scikit-image scipy      python3 tools/shellwarden-sculpt.py [--ply out.ply]
#
# Her head, mantle, crown, webs and the roots of her eight arms, all melted out of ellipsoids and tapered capsules into ONE skin (a signed distance),
# cut into triangles of the size each part needs. src/shellwarden-model.js grows the rest of the arms on from the eight open ends (RING points round, at
# s = CUT along each) and adds what is all alike: suckers, eyes, eyelids, the sheet of web, and the small warts.
# Here: +x ahead, +y her left, +z up, 1 unit = 10 cm, from the middle of the ring where her arms begin. Written out in metres as the game has it: x left, y up, z ahead.
import math, sys, base64, os
import numpy as np
from numba import njit, prange
from scipy import sparse
from scipy.sparse.csgraph import dijkstra
from scipy.sparse.linalg import spsolve
from skimage.measure import marching_cubes

V = lambda *a: np.array(a, float)
ROOT, LEN, CUT, RING = .46, 4.2, 1.18, 14                       # an arm begins here from her middle, is this long, is sculpted here up to CUT along it
LIFT = math.radians(27)                                         # her mantle is sculpted held up this much, clear of the arms under it (the model lets it back down)
PIVOT = V(-.62, .02, .52)                                       # what it turns on
EYE, EYER = V(.25, .525, 1.0), .285
LOOK = V(.60, .80, .10) / np.linalg.norm([.60, .80, .10]); BACK = V(-.80, .60, 0); OVER = np.cross(LOOK, BACK)   # the way her left eye looks; back along her head; and up, square to both (LOOKS, HINGE, OVER in the model)
azimuth = lambda a: (a + .5) * math.tau / 8 - (math.tau if a > 3 else 0)
thick = lambda u: .33 * (1 - u) ** .95 + .045

def rot(ax=0, ay=0, az=0):
    cx, sx, cy, sy, cz, sz = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
class Clay:
    def __init__(s): s.p = []
    def cone(s, a, b, ra, rb, k=.15, sub=False): s.p.append([0, *a, ra, *b, rb, k, -1 if sub else 1, *([0] * 9)])
    def ell(s, c, r, k=.15, R=np.eye(3), sub=False): s.p.append([1, *c, 0, *r, 0, k, -1 if sub else 1, *np.asarray(R).T.ravel()])
    def chain(s, pts, rad, k=.12):
        for i in range(len(pts) - 1): s.cone(pts[i], pts[i + 1], rad[i], rad[i + 1], k)
def spline(P, n):
    P = np.asarray(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); m = len(P) - 1; o = []
    for t in np.linspace(0, m, n):
        i = min(int(t), m - 1); f = t - i; a, b, c, d = Q[i:i + 4]; o.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(o)

@njit(fastmath=True)
def prim(q, x, y, z):
    if q[0] == 0:                                               # a tapered capsule
        bx, by, bz = q[5] - q[1], q[6] - q[2], q[7] - q[3]; l2 = bx * bx + by * by + bz * bz; px, py, pz = x - q[1], y - q[2], z - q[3]
        if l2 < 1e-12: return math.sqrt(px * px + py * py + pz * pz) - q[4]
        r1, r2 = q[4], q[8]; rr = r1 - r2; a2 = l2 - rr * rr; il = 1 / l2; yy = px * bx + py * by + pz * bz; zz = yy - l2
        vx, vy, vz = px * l2 - bx * yy, py * l2 - by * yy, pz * l2 - bz * yy; x2 = vx * vx + vy * vy + vz * vz; y2 = yy * yy * l2; z2 = zz * zz * l2; k = np.sign(rr) * rr * rr * x2
        if np.sign(zz) * a2 * z2 > k: return math.sqrt(x2 + z2) * il - r2
        if np.sign(yy) * a2 * y2 < k: return math.sqrt(x2 + y2) * il - r1
        return (math.sqrt(x2 * a2 * il) + yy * rr) * il - r1
    px, py, pz = x - q[1], y - q[2], z - q[3]                   # an ellipsoid
    a, b, c = (q[11] * px + q[12] * py + q[13] * pz) / q[5], (q[14] * px + q[15] * py + q[16] * pz) / q[6], (q[17] * px + q[18] * py + q[19] * pz) / q[7]
    k0 = math.sqrt(a * a + b * b + c * c); k1 = math.sqrt((a / q[5]) ** 2 + (b / q[6]) ** 2 + (c / q[7]) ** 2)
    return k0 * (k0 - 1) / k1 if k1 > 1e-9 else -min(q[5], q[6], q[7])
@njit(parallel=True, fastmath=True)
def dist(P, v):
    out = np.empty(len(v))
    for i in prange(len(v)):
        d = 1e9
        for j in range(len(P)):
            e = prim(P[j], v[i, 0], v[i, 1], v[i, 2]); k = P[j, 9]
            if P[j, 10] > 0: h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * .25
            else: h = max(k - abs(d + e), 0) / k; d = max(d, -e) + h * h * k * .25
        out[i] = d
    return out
def grad(P, v, e=.012):
    g = np.stack([dist(P, v + e * np.eye(3)[i]) - dist(P, v - e * np.eye(3)[i]) for i in range(3)], 1); return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)
def onto(P, v, n=6):
    for _ in range(n): v = v - grad(P, v) * np.clip(dist(P, v), -.06, .06)[:, None]
    return v
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# --- the clay. horns: with the points of skin that stand up when she is angry; without, how she is with them smoothed away
def bag(p): p = np.asarray(p, float) - PIVOT; c, s = math.cos(LIFT), math.sin(LIFT); return PIVOT + V(p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s)   # (turns up and forward about the pivot)
def sculpt(horns=True):
    B = Clay(); up = rot(0, LIFT, 0)
    # the crown her arms start in, and each arm's root climbing up onto her head
    B.ell(V(0, 0, .02), V(.62, .62, .40), .3)
    B.ell(V(.05, 0, .52), V(.58, .56, .50), .34)                                                     # head
    B.ell(V(-.52, .02, .62), V(.56, .50, .52), .36)                                                  # neck
    B.ell(bag(V(-1.20, .10, 1.02)), V(1.00, .77, .80), .42, up @ rot(0, .55, .12))                   # mantle: a heavy bag, all one skin with the head
    B.ell(bag(V(-1.72, .17, 1.12)), V(.74, .66, .69), .45, up @ rot(0, .5, .2))
    for a in range(8):
        d = V(math.cos(azimuth(a)), math.sin(azimuth(a)), 0); U = lambda r: max(0, (r - ROOT) / LEN)
        B.cone(d * .22 + V(0, 0, .40), d * .80 + V(0, 0, .03), .25, .325, .24)
        B.cone(d * .3, d * (ROOT + CUT + .5), thick(U(.3)), thick(U(ROOT + CUT + .5)), .16)      # (one piece: melted into another it would swell)
        # the web to the next arm: a sheet, thick at her body and thin at its edge, that hangs in a curve between them
        e = V(math.cos(azimuth(a) + math.tau / 8), math.sin(azimuth(a) + math.tau / 8), 0)
        for r in np.arange(.55, 1.50, .085):
            t = np.linspace(0, 1, 7)[:, None]; W = d * r * (1 - t) + e * r * t; W *= 1 - .22 * ss(.5, 1.45, r) * 4 * t * (1 - t); W[:, 2] = .05 - .03 * (4 * t * (1 - t))[:, 0]
            B.chain(W, [.115 - .055 * (r - .55)] * 7, .13)
    for s in (1, -1):
        S = lambda *p: V(p[0], p[1] * s, p[2]); e = EYE * V(1, s, 1)
        B.ell(S(.19, .43, .97), V(.37, .30, .33), .24, rot(s * -.25, .1, 0))                         # the turret an eye stands in
        B.ell(S(.42, .26, .62), V(.26, .20, .24), .24)                                               # her cheek
        B.chain(spline([S(.62, .12, .74), S(.55, .22, .98), S(.34, .30, 1.20), S(.02, .34, 1.32), S(-.30, .30, 1.30)], 9), [.06, .08, .09, .10, .10, .10, .10, .08, .06], .20)   # the frown: a ridge from between her eyes back over them
        # what frames the eye follows it round: a fold of skin over it, coming down to the front, and a lighter one under it
        def round_(R, out, t, tilt): t = math.radians(t); p = LOOK * out + R * (BACK * math.cos(t) + OVER * math.sin(t)); a = math.radians(tilt); c = math.cos(a); p = p * c + np.cross(LOOK, p) * math.sin(a) + LOOK * (LOOK @ p) * (1 - c); return (EYE + p) * V(1, s, 1)
        B.chain([round_(.375, .095, t, 12) for t in np.linspace(-14, 196, 12)], [.045, .06, .075, .088, .098, .105, .108, .106, .098, .084, .066, .045], .13)
        B.chain([round_(.350, .050, t, 0) for t in np.linspace(196, 344, 9)], [.035, .046, .055, .060, .062, .060, .055, .046, .035], .10)
        B.ell(e + LOOK * V(1, s, 1) * .13, np.full(3, .27), .05, sub=True)                           # its socket, no deeper than shows
    B.chain([V(-.55, .46, .50), V(-.32, .72, .56), V(-.02, .90, .60)], [.17, .165, .150], .16)       # the siphon, on her left
    B.cone(V(-.14, .84, .585), V(.14, 1.01, .62), .075, .115, .03, sub=True)
    B.ell(V(0, 0, -.50), V(.20, .20, .16), .16, sub=True); B.ell(V(0, 0, -.40), V(.085, .085, .11), .05)   # her mouth, and the beak in it
    if horns:
        def horn(p, d, l, r, k=.09): d = np.asarray(d, float) / np.linalg.norm(d); p = np.asarray(p, float); B.chain([p - d * .04, p + d * l * .5, p + d * l], [r, r * .72, max(.036, r * .25)], k)
        for s in (1, -1):
            S = lambda *p: V(p[0], p[1] * s, p[2])
            at = lambda t, o=.055: round_(.375, o + .035, t, 12); out = lambda t, b=0: (lambda t: (BACK * math.cos(t) + OVER * math.sin(t) + V(-b, 0, 0)) * V(1, s, 1))(math.radians(t))
            horn(at(68, -.03), out(82, .28), .58, .098, .10)                                         # the great horn over each eye,
            for t, o, l, r in [(34, -.02, .27, .072), (98, .02, .21, .064), (120, .03, .11, .055), (12, .0, .13, .06), (146, .05, .085, .05), (75, .10, .07, .045), (107, .11, .06, .04), (48, .10, .07, .042), (133, -.06, .09, .05)]: horn(at(t, o), out(t), l + .05, r, .07)   # and lesser ones all along the fold
            for t, o, l, r in [(212, .05, .07, .04), (238, .07, .06, .042), (264, .06, .075, .045), (292, .07, .06, .04), (318, .05, .06, .036)]: horn(round_(.350, o, t, 0), out(t), l + .04, r, .06)
            for x, y, z, l, r in [(.52, .20, 1.12, .08, .055), (.30, .20, 1.33, .12, .065), (.02, .26, 1.44, .15, .070), (-.24, .20, 1.42, .11, .062), (.60, .06, .92, .07, .055), (.14, .06, 1.22, .08, .06), (.66, .30, .66, .06, .05), (.46, .44, .56, .06, .055), (-.02, .74, .72, .07, .05)]:   # her crown and cheeks
                p, n = S(x, y, z), 0
                for _ in range(10): n = grad(np.array(B.p), p[None])[0]; p = p - n * np.clip(dist(np.array(B.p), p[None])[0], -.1, .1)
                horn(p, n + V(-.2, 0, .3), l, r, .08)
        for x, y, z, l in [(-1.0, .15, 1.72, .17), (-1.32, .52, 1.62, .15), (-1.45, -.18, 1.80, .18), (-1.75, .30, 1.78, .16), (-1.9, -.10, 1.68, .15), (-.95, -.42, 1.55, .15), (-1.6, .72, 1.35, .13), (-1.55, -.52, 1.45, .15), (-2.1, .45, 1.45, .13)]:   # and down her back
            p = bag(V(x, y, z)); c = bag(V(-1.4, .12, 1.08)); d = p - c; d /= np.linalg.norm(d); P = np.array(B.p); q = p
            for _ in range(12): q = q - d * dist(P, q[None])[0]
            horn(q, d + V(-.25, 0, 0), l * .85, .068, .12)
    return np.array(B.p)

P, P0 = sculpt(), sculpt(False)
st = .03; lo, hi = V(-2.6, -2.3, -.75), V(2.3, 2.3, 3.1); n = ((hi - lo) / st).astype(int) + 1
G = np.stack(np.meshgrid(*[lo[i] + st * np.arange(n[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
v, f, _, _ = marching_cubes(dist(P, G).reshape(n), 0.); v = v * st + lo
_, part = sparse.csgraph.connected_components(sparse.coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (len(v), len(v)))); keep = part == np.bincount(part).argmax(); to = np.cumsum(keep) - 1; f = to[f[keep[f].all(1)]]; v = v[keep]   # (no loose bubbles)
print('clay', len(v), 'points')

# --- cut into triangles as big as each part can do with
arms = np.array([[math.cos(azimuth(a)), math.sin(azimuth(a)), 0] for a in range(8)])
def size(v):
    eye = np.minimum(*[np.linalg.norm(v - EYE * V(1, s, 1), axis=1) for s in (1, -1)]); r = np.hypot(v[:, 0], v[:, 1]); top = ss(.2, .55, v[:, 2])
    h = .115 + (.086 - .115) * top; h = h + (.050 - h) * ss(.60, .40, eye) * top + (.115 - .115) * r
    h = np.minimum(h, .045 + .5 * np.clip(np.linalg.norm(v - V(.0, .92, .60), axis=1) - .20, 0, None))      # (her siphon's lip)
    face = ss(.75, .35, np.linalg.norm((v - V(.40, 0, .80)) * V(1, .8, 1), axis=1)); h = np.minimum(h, .115 + (.070 - .115) * face)
    up = np.linalg.norm(v - onto(P0, v), axis=1); near = np.zeros(len(v)); near[:] = ss(.02, .06, up); h = np.minimum(h, .086 + (.056 - .086) * near)
    return np.where(v[:, 2] < -.1, np.maximum(h, .13), h)
def graded(v, f, h, it=60):                                     # no triangle much bigger than its neighbour
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); l = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) * .22
    for _ in range(it): np.minimum.at(h, e[:, 0], h[e[:, 1]] + l); np.minimum.at(h, e[:, 1], h[e[:, 0]] + l)
    return h
edges = lambda f: np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
def flipped(v, f, h):                                           # every edge turned to whichever way across its two triangles is shorter for its spot
    f = [tuple(t) for t in f]; of = {}
    for k, t in enumerate(f):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): of[a, b] = k
    N_ = grad(P, v); many = 0
    for a, b in list(of):
        i, j = of.get((a, b)), of.get((b, a))
        if a > b or i is None or j is None: continue
        c, d = next(x for x in f[i] if x not in (a, b)), next(x for x in f[j] if x not in (a, b))
        if (c, d) in of or (d, c) in of or c == d: continue
        ang = lambda o, p, q: math.acos(max(-1, min(1, float(np.dot(v[p] - v[o], v[q] - v[o])) / (np.linalg.norm(v[p] - v[o]) * np.linalg.norm(v[q] - v[o]) + 1e-12))))
        if ang(c, a, b) + ang(d, a, b) <= math.pi + .02: continue
        t1, t2 = (c, a, d), (c, d, b); n = N_[a] + N_[b]
        if min(np.cross(v[a] - v[c], v[d] - v[c]) @ n, np.cross(v[d] - v[c], v[b] - v[c]) @ n) < 1e-6: continue
        for k in ((a, b), (b, a)): del of[k]
        f[i], f[j] = t1, t2; many += 1
        for k, t in ((i, t1), (j, t2)):
            for q, r in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): of[q, r] = k
    return np.array(f), many
def remesh(v, f, h, rounds=22):
    # points spread over the skin as far apart as `h` says there, each the middle of all that lies nearest to it; joined where their ground meets
    e = edges(f); w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) * 2 / (h[e[:, 0]] + h[e[:, 1]]); g = sparse.coo_matrix((np.r_[w, w], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v), len(v))).tocsr()
    A = np.zeros(len(v)); np.add.at(A, f.ravel(), np.repeat(np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) / 6, 3)); m = A / h ** 2; K = int(m.sum() / .866)
    seeds = np.random.default_rng(4).choice(len(v), K, False, m / m.sum())
    for _ in range(rounds):
        _, _, own = dijkstra(g, indices=seeds, min_only=True, return_predecessors=True); at = np.full(len(v), -1); at[seeds] = np.arange(len(seeds)); own = at[own]
        W = np.bincount(own, m, len(seeds)) + 1e-12; C = np.stack([np.bincount(own, m * v[:, i], len(seeds)) for i in range(3)], 1) / W[:, None]
        d = np.linalg.norm(v - C[own], axis=1); o = np.lexsort((d, own)); first = np.r_[True, own[o][1:] != own[o][:-1]]; seeds = o[first]
    t = own[f]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]; k = np.sort(t, 1); _, i = np.unique(k, axis=0, return_index=True); f = t[i]; v = v[seeds]; h = h[seeds]
    for r in range(8):
        f, many = flipped(v, f, h); e = edges(f); w = np.ones(len(e)) * (h[e[:, 0]] + h[e[:, 1]]) ** -2; l = np.zeros(len(v)); to = np.zeros_like(v)
        for a, b in ((0, 1), (1, 0)): np.add.at(l, e[:, a], w); np.add.at(to, e[:, a], w[:, None] * v[e[:, b]])
        n = grad(P, v); go = to / l[:, None] - v; go -= n * (go * n).sum(1, keepdims=True); v = onto(P, v + .5 * go, 3)
    return v, f
h = graded(v, f, size(v))
v, f = remesh(v, f, h)
def loops(f):                                                   # from each point on the edge of a hole to the next
    e = {}; [e.__setitem__((a, b), 1) for t in f.tolist() for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))]; nx = {}
    for a, b in e:
        if (b, a) not in e: nx.setdefault(a, []).append(b)
    return nx
def ring_of(nx, start):
    o = [start]
    while nx[o[-1]] != start: o.append(nx[o[-1]])
    return o
def trimmed(f):                                                 # (no point two holes, or two ends of one, share)
    while True:
        bad = [a for a, b in loops(f).items() if len(b) > 1]
        if not bad: return f
        f = f[~np.isin(f, bad).any(1)]
for _ in range(6):                                              # where the skin was pinched together: cut out, and closed over a new point in the middle
    e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); print('remeshed', len(v), len(f), 'edges not shared by two:', (c != 2).sum(), flush=True)
    if (c == 2).all(): break
    f = trimmed(f[~np.isin(f, u[c != 2]).any(1)]); nx = {a: b[0] for a, b in loops(f).items()}; done = set()
    for start in nx:
        if start in done: continue
        o = ring_of(nx, start); done.update(o); mid = onto(P, v[o].mean(0)[None], 6); f = np.vstack([f, [[o[(i + 1) % len(o)], o[i], len(v)] for i in range(len(o))]]); v = np.vstack([v, mid])

# --- opened at the end of every arm, and sewn there to the first ring of points the model grows that arm from
s = v @ arms.T; own = s.argmax(1); far = np.where(np.abs(v[:, 2]) < .42, s[np.arange(len(v)), own] - ROOT, 0); keep = (far[f] < CUT - .05).all(1); f = f[keep]
f = trimmed(f)
used = np.unique(f); to = np.full(len(v), -1); to[used] = np.arange(len(used)); v, f, own = v[used], to[f], own[used]; N = len(v)
nx = {a: b[0] for a, b in loops(f).items()}; sew = []; done = set()
for start in list(nx):
    if start in done: continue
    loop = ring_of(nx, start)
    done.update(loop); print('  hole of', len(loop), 'on arm', own[start], v[start].round(2))
    if len(loop) < 6: sew += [[loop[0], loop[i + 1], loop[i]] for i in range(1, len(loop) - 1)]; continue        # (a triangle or two missing)
    a = own[start]; d = arms[a]; side = V(-d[1], d[0], 0)
    ring = np.array([d * (ROOT + CUT) + (side * math.cos(t) + V(0, 0, 1) * math.sin(t)) * thick(CUT / LEN) for t in np.arange(RING) / RING * math.tau]); L = v[loop]
    ang = lambda p: math.atan2(p[2], p @ side); turns = sum((ang(L[(i + 1) % len(L)]) - ang(L[i]) + math.pi) % math.tau - math.pi for i in range(len(L))); way = 1 if turns > 0 else -1
    j0 = min(range(RING), key=lambda j: np.linalg.norm(ring[j] - L[0])); n = len(L); R_ = lambda j: (j0 + way * j) % RING
    D = np.linalg.norm(L[np.arange(n + 1) % n][:, None] - ring[[R_(j) for j in range(RING + 1)]][None], axis=2); best = np.full((n + 1, RING + 1), 1e9); best[0, 0] = 0; back = np.zeros((n + 1, RING + 1), int)
    for i in range(n + 1):                                      # (the shortest set of threads between the two)
        for j in range(RING + 1):
            for k, (p, q) in enumerate(((i - 1, j), (i, j - 1))):
                if p >= 0 and q >= 0 and best[p, q] + D[i, j] < best[i, j]: best[i, j] = best[p, q] + D[i, j]; back[i, j] = k
    i, j = n, RING
    while i or j:
        if back[i, j] == 0: sew.append([loop[i % n], loop[i - 1], N + a * RING + R_(j)]); i -= 1
        else: sew.append([loop[i % n], N + a * RING + R_(j - 1), N + a * RING + R_(j)]); j -= 1
print('body', N, 'points', len(f), 'triangles, sewn on with', len(sew))

# --- what each point is: where it lies with her horns smoothed away, whose arm it goes with, how much it hangs with her mantle, how shut in it is
v0 = onto(P0, v, 12); rise = v - v0; low = np.linalg.norm(rise, axis=1) < .012; v0[low] = v[low]; rise[low] = 0
n0, n1 = grad(P0, v0, .02), grad(P, v, .015)
cot = lambda a, b, c: (lambda p, q: np.clip((p * q).sum(1) / (np.linalg.norm(np.cross(p, q), axis=1) + 1e-9), .05, 6))(v[a] - v[c], v[b] - v[c])
L = sum(sparse.coo_matrix((np.r_[-w, -w, w, w], (np.r_[a, b, a, b], np.r_[b, a, a, b])), (N, N)) for a, b, c in (f.T, f.T[[1, 2, 0]], f.T[[2, 0, 1]]) for w in (cot(a, b, c) / 2,)).tocsr() + 1e-9 * sparse.eye(N)
r, z = np.hypot(v[:, 0], v[:, 1]), v[:, 2]; lat = np.abs(v @ np.cross(V(0, 0, 1), arms).T); s = v @ arms.T
sack = P0[(P0[:, 0] == 1) & (P0[:, 6] > .6) & (P0[:, 5] > .7)]; core = (r < .50) | (z > .50) | ((z > .36) & (r < .62)) | ((dist(sack, v) < .16) & (z > .2)); W = np.zeros((N, 8))
for a in range(8):
    mine = ~core & (s[:, a] > .98) & (lat[:, a] < .20 + .1 * ss(1.0, 1.5, s[:, a])); other = np.zeros(N, bool)
    for b in range(8):
        if b != a: other |= ~core & (s[:, b] > .98) & (lat[:, b] < .20 + .1 * ss(1.0, 1.5, s[:, b]))
    fix = core | mine | other; free = ~fix; W[mine, a] = 1; W[free, a] = spsolve(L[free][:, free].tocsc(), -(L[free][:, fix] @ W[fix, a]))
e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.vstack([e, e[:, ::-1]]); A = sparse.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (N, N)); A.data[:] = 1; A = sparse.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
for _ in range(5): W = .5 * W + .5 * (A @ W)
two = np.argsort(-W, 1)[:, :2]; w2 = np.take_along_axis(W, two, 1); all_ = W.sum(1); w2 *= (all_ / (w2.sum(1) + 1e-9))[:, None]; w2 = np.clip(w2, 0, 1)
B = ss(.30, .02, dist(sack, v)) * ss(-.30, .12, (v - PIVOT) @ V(-.62, 0, .78))
for _ in range(10): B = .4 * B + .6 * (A @ B)
ao = np.ones(N)
for q, k in ((.06, .9), (.14, .8), (.28, .6), (.5, .45)): ao -= k * np.clip(q - dist(P, v + n1 * q), 0, None) / q * .55
ao = np.clip(ao, .12, 1); ao = .6 * ao + .4 * (A @ ao)

# --- each arm's root eased into the round the model carries it on with, so no step shows where they are sewn
for a in range(8):
    al = v0 @ arms[a] - ROOT; off = v0 - np.outer(v0 @ arms[a], arms[a]); far = np.linalg.norm(off, axis=1); t = thick(np.clip(al, 0, LEN) / LEN); k = ss(CUT - .55, CUT - .06, al) * (far < 1.7 * t); r_ = off / (far[:, None] + 1e-9)
    print('  arm', a, 'was', (far[k > .9] / t[k > .9]).mean().round(3), 'of its round'); go = r_ * ((t - far) * k)[:, None]; v0 = v0 + go; v = v + go; n0 = n0 + (r_ - n0) * k[:, None]; n1 = n1 + (r_ - n1) * k[:, None]; ao = ao + ((.72 + .28 * ss(-.8, .3, r_[:, 2])) - ao) * k

# --- written out
game = lambda p: np.stack([p[:, 1], p[:, 2], p[:, 0]], 1)       # her left, up, ahead
q16 = lambda p: np.round(game(p) / 3.2 * 32767).astype('<i2').tobytes(); q8 = lambda x: np.round(np.clip(x, -1, 1) * 127).astype('i1').tobytes(); u8 = lambda x: np.round(np.clip(x, 0, 1) * 255).astype('u1')
up = np.nonzero(~low)[0]; index = np.vstack([f, sew]); assert index.max() < 65536 and np.abs(v).max() < 3.2 and np.abs(rise).max() < .6
blob = {'at': q16(v0), 'normal': q8(game(n0)), 'arms': (two[:, 0] + 8 * two[:, 1]).astype('u1').tobytes(), 'skin': np.stack([u8(w2[:, 0]), u8(w2[:, 1]), u8(B), u8(ao)], 1).tobytes(),
        'horn': up.astype('<u2').tobytes(), 'rise': q8(game(rise[up]) / .6), 'horned': q8(game(n1[up])), 'index': index.astype('<u2').tobytes()}
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'shellwarden-mesh.js')
with open(out, 'w') as o:
    o.write('// Written by tools/shellwarden-sculpt.py: don\'t edit. The Shellwarden\'s head, mantle, crown and arm roots as one skin, packed in base64.\n// at: points (int16, 1 = 32767 of 0.32 m), with her horns smoothed away; horn, rise (int8 of 0.06 m), horned: which points stand up when they rise, how far, their normals then;\n'
            '// arms: which two arms a point goes with (a + 8 b); skin: how much with each, with her mantle, and how open it is to the light; index: the last POINTS + 8 x RING are the arms\' first rings\n')
    o.write(f'export const POINTS = {N}, RING = {RING}, CUT = {CUT / 10:.3f}, LIFT = {LIFT:.4f}, PIVOT = [{PIVOT[1] / 10:.4f}, {PIVOT[2] / 10:.4f}, {PIVOT[0] / 10:.4f}], EYE = [{EYE[1] / 10:.4f}, {EYE[2] / 10:.4f}, {EYE[0] / 10:.4f}], EYER = {EYER / 10:.4f};\n')
    o.write('export const PACKED = {\n' + ''.join(f"  {k}: '{base64.b64encode(b).decode()}',\n" for k, b in blob.items()) + '};\n')
print('wrote', os.path.getsize(out) // 1024, 'KB', len(index), 'triangles')
if '--ply' in sys.argv:
    vv = np.vstack([v] + [[arms[a] * (ROOT + CUT) + (V(-arms[a][1], arms[a][0], 0) * math.cos(t) + V(0, 0, 1) * math.sin(t)) * thick(CUT / LEN) for t in np.arange(RING) / RING * math.tau] for a in range(8)])
    np.savez(sys.argv[sys.argv.index('--ply') + 1], v=vv, f=index, w=W, b=B, ao=ao)
