# Bakes the Stillclaw's body (src/stillclaw-model.js reads it): assets/stillclaw.bin.gz.
#   python3 -m venv v && v/bin/pip install numpy numba scikit-image scipy fast-simplification && v/bin/python tools/stillclaw/bake.py
# A crab is hard pieces on joints, so there are no bones to weigh: each piece is sculpted by itself, its joint at (0, 0, 0) and lying out along x (1 unit = 10 cm, x ahead, y to its left, z up; tools/wrackhound/kit.py
# melts it into one skin), worked over with pits and plates, thinned out, and written out in metres in the game's frame (x its left, y up, z ahead). What there are two or four of is baked once.
import gzip, json, math, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../wrackhound'))
from kit import *
from kit import grid, near
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
import fast_simplification
OUT = os.path.join(HERE, '../../assets/stillclaw.bin.gz')
SALTED, CRYSTAL, EYE, LID = 0, 1, 2, 3                    # what a point is made of (stillclaw-skin.js)
unit = lambda v: np.asarray(v, float)/np.linalg.norm(v)
rng = np.random.default_rng(11)

def field_of(B, st, gk=None, pad=.3):
    P = np.array(B.p, float); T = np.array(B.tag, float); o = np.argsort(P[:, 10], kind='stable'); P = P[o]; T = T[o]; ng = int(P[:, 10].max())+1; GK = np.full(ng, .02)
    for g, k in (gk or {}).items(): GK[g] = k
    lo = np.full(3, 1e9); hi = -lo
    for q in P[P[:, 11] > 0]:
        for c, r in ([(q[1:4], q[4]), (q[5:8], q[8])] if q[0] == 0 else [(q[1:4], max(q[5:8]))]): lo = np.minimum(lo, c-r); hi = np.maximum(hi, c+r)
    lo -= pad; hi += pad; n = np.ceil((hi-lo)/st).astype(int)+1; return grid(P, ng, GK, lo, st, *n, 12, max(P[:, 9].max(), GK.max())), lo, P, T
def normals(v, f):
    n = np.zeros_like(v); q = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]])
    for i in range(3): np.add.at(n, f[:, i], q)
    return n/(np.linalg.norm(n, axis=1, keepdims=True)+1e-12)
def spread(f, n):
    a = np.r_[f[:, 0], f[:, 1], f[:, 2]]; b = np.r_[f[:, 1], f[:, 2], f[:, 0]]; A = csr_matrix((np.ones(len(a)), (a, b)), (n, n)); A = A+A.T; d = np.asarray(A.sum(1)).ravel()+1e-9
    def go(x, it):
        for _ in range(it): x = A@x/(d if x.ndim == 1 else d[:, None])
        return x
    return go
PARTS = {}
def part(name, B, st, faces, paint, gk=None, carve=None, extra=None):
    """paint(v, N, tag, u, blur) -> how far it is pushed out, bare 0..1 (shell showing through the salt), rust 0..1 (soft: joints, mouth), tip 0..1 (worn and dark), seam -1..1 (light of its own; below 0, dark in a hole)"""
    F, lo, P, T = field_of(B, st, gk)
    if carve: x, y, z = np.meshgrid(*[lo[i]+np.arange(F.shape[i])*st for i in range(3)], indexing='ij'); F = carve(F, x, y, z).astype(np.float32); F = np.pad(F, 1, constant_values=1.); lo = lo-st
    v, f, _, _ = marching_cubes(F, 0.); v = v*st+lo; inf = near(P, T, v.astype(np.float32)); tag, u = inf[:, 0], inf[:, 1]; N = normals(v, f)
    if np.mean([map_coordinates(F, ((v+N*st-lo)/st).T, order=1).mean()]) < 0: N = -N; f = f[:, ::-1]
    blur = spread(f, len(v)); d, bare, rust, tip, seam = paint(v, N, tag, u, blur); v2 = v+N*d[:, None]; N = normals(v2, f)
    # how open it is to the light: how fast it gets away from the rest of its own piece
    ao = np.zeros(len(v))
    for k in (.10, .22, .45): ao += np.clip(k-map_coordinates(F, ((v+normals(v, f)*k-lo)/st).T, order=1, mode='nearest'), 0, k)/k/3
    ao = blur(1-ao, 4)
    pv, pf = fast_simplification.simplify(v2.astype(np.float32), f.astype(np.int32), target_count=faces, agg=7); j = cKDTree(v2).query(pv)[1]
    pf = pf[[len(set(j[t])) == 3 for t in pf]]; used = np.unique(pf); re = -np.ones(len(pv), int); re[used] = np.arange(len(used)); pf = re[pf]; j = j[used]; p = pv[used].astype(float)
    n1 = blur(N, 2); n1 /= np.linalg.norm(n1, axis=1, keepdims=True)+1e-9; S = dict(p=p, n=n1[j], bare=bare[j], rust=rust[j], tip=tip[j], seam=seam[j], ao=ao[j], made=np.full(len(p), SALTED), run=np.linalg.norm(p[:, [0, 1]], axis=1)*.1 if name in ('lid', 'under') else p[:, 0]*.1, f=pf)
    if extra: S = extra(S, v2, N, bare)
    PARTS[name] = S; print(name, len(S['p']), 'points', len(S['f']), 'faces', flush=True)
def join(S, p, n, f, made, **more):
    k = len(S['p']); m = len(p); S['f'] = np.vstack([S['f'], np.asarray(f)+k]); S['p'] = np.vstack([S['p'], p]); S['n'] = np.vstack([S['n'], n]); S['made'] = np.r_[S['made'], np.full(m, made)]
    for q in ('bare', 'rust', 'tip', 'seam', 'ao', 'run'): S[q] = np.r_[S[q], np.broadcast_to(more.get(q, 1. if q == 'ao' else 0.), m)]
    return S
def blocks(S, P, N, n, size, hub=9, tall=(.9, 2.6)):
    """blocks of salt grown out of it, a few big ones and small ones about their feet"""
    h = P[rng.integers(0, len(P), hub)]; D = np.min([np.linalg.norm(P-q, axis=1) for q in h], 0); pr = np.exp(-(D/.26)**2)+1e-3; pr /= pr.sum()
    for i in rng.choice(len(P), n, p=pr):
        q = size*rng.uniform(.25, 1)**1.8; z = unit(N[i]+rng.normal(0, .42, 3)); x = unit(np.cross(z, rng.normal(0, 1, 3))); y = np.cross(z, x); a, b, c = q*rng.uniform(.7, 1.1), q*rng.uniform(.7, 1.1), q*rng.uniform(*tall); at = P[i]-N[i]*.05
        for k, (u, w, t, l, m, o) in enumerate([(x, y, z, a, b, c), (-x, z, y, a, c, b), (x, z, -y, a, c, b), (y, z, x, b, c, a), (-y, z, -x, b, c, a)]):
            mid = at+(z*c if k == 0 else t*o); L = 0. if k == 0 else 1.; pts = [mid+u*l*s+w*m*r for s, r in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            if np.dot(np.cross(pts[1]-pts[0], pts[2]-pts[0]), t) < 0: pts = pts[::-1]
            up = [np.dot(pt-at, z)/c*.5+.5 for pt in pts]; S = join(S, np.array(pts), np.tile(t, (4, 1)), [(0, 1, 2), (0, 2, 3)], CRYSTAL, run=np.array(up)*1., ao=.35+.65*np.clip(up, 0, 1))
    return S

# ---------------------------------------------------------------- the skin of all its limbs: pits, warts and rims, and a crease at every joint
def limb(v, N, tag, u, blur, seed=0, wart=1., sharp=.86):
    is_ = lambda *t: np.isin(tag, t).astype(float); hard = blur(is_(1, 2, 3, 7), 3); j = blur(is_(8), 3); t7 = blur(is_(7), 2)
    big = fbm(v*1.6+seed, 3)-.5; pit = ss(.62, .80, noise(v*8+9+seed)); w = ss(.66, .86, noise(v*4.6+3+seed))*ss(-.2, .5, N[:, 2])
    d = hard*(.10*big-.022*pit+.060*wart*w); tip = blur((np.isin(tag, (2, 3)) & (u > sharp)).astype(float), 8); tip = np.clip(tip+t7, 0, 1)
    bare = np.clip(.95+.35*big-.18*w-.30*ss(.3, .9, N[:, 2])*ss(-.05, .12, big), 0, 1); return d, bare+tip*.4, np.clip(j*1.1, 0, 1), tip, -.25*pit*hard
# ---------------------------------------------------------------- its shell. Three rings of plates, as the hill it slept as had them; and hollow, for the end
SEAM = -.26
def shell(B, p=1):
    E = lambda c, r, k, g=0, tag=1, sub=False: B.ell(c, V(*r), k, g, sub=sub, tag=tag)
    E((0, 0, 0), (2.25, 3.35, 1.05), .5); E((-.35, 0, -.05), (2.35, 2.6, 1.1), .6); E((.75, 0, .52), (1.05, 1.15, .66), .45); E((-.85, 0, .62), (.95, .90, .60), .4); E((-1.75, 0, .25), (.75, 1.2, .6), .4)
    for q in (1, -1): E((-.35, q*1.70, .46), (1.35, 1.15, .70), .45); E((1.05, q*1.55, .28), (.80, .80, .55), .35); E((.35, q*2.75, .06), (1.0, .75, .52), .4); E((1.55, q*.62, .38), (.45, .38, .30), .25)
    E((.10, 0, -.10), (2.50, 3.74, .26), .30)
    for q in (1, -1):
        for a, l in [(36, .62), (48, .74), (60, .86), (72, .98), (84, 1.15), (97, 1.55)]:
            w = math.radians(a); b = V(2.38*math.cos(w)+.10, q*3.62*math.sin(w), -.06); o = unit(V(math.cos(w)*1.25+.35, q*math.sin(w), .12)); B.chain([b-o*.25, b+o*l*.45+V(.05, 0, .03), b+o*l+V(.16*l, 0, .10*l)], [.30, .17, .012], .10, 0, tag=1, u0=0, u1=1)
        for a in (112, 130, 148): w = math.radians(a); B.ell(V(2.4*math.cos(w)+.1, q*3.55*math.sin(w), -.08), V(.24, .24, .15), .2, 0, tag=1)
        E((2.14, q*1.02, .00), (.44, .46, .34), .08, sub=True); B.chain([V(1.90, q*.50, .36), V(2.40, q*.62, .34), V(2.72, q*.70, .30)], [.25, .14, .012], .10, 0, tag=1, u0=0, u1=1); B.chain([V(1.80, q*1.50, .32), V(2.25, q*1.54, .26), V(2.52, q*1.56, .22)], [.25, .14, .012], .10, 0, tag=1, u0=0, u1=1)
    B.chain([V(2.0, 0, .30), V(2.50, 0, .12), V(2.66, 0, -.04)], [.32, .15, .015], .12, 0, tag=1, u0=0, u1=1)
RINGS = [(.46, 9, .115, .3), (.74, 13, .105, 1.9)]                     # how far out the edge of a ring lies (1: the shell's own rim), its plates, how thick (units), turned by
def plates(v):
    """how much each ring adds here; how near its edge; how near a join between two plates"""
    x, y = (v[:, 0]+.15)/2.45, v[:, 1]/3.65; r = np.hypot(x, y); a = np.arctan2(y, x); d = np.zeros(len(v)); edge = np.zeros(len(v)); join_ = np.zeros(len(v)); under = np.zeros(len(v))
    for ro, many, thick, off in RINGS:
        s = (a+off+.10*np.sin(a*3+off))/(2*np.pi)*many; k = s-np.floor(s); own = np.sin(np.floor(s % many)*37+off*9); arch = 1-(2*k-1)**2; R = ro+.055*(arch-.5)+.022*own+.014*(noise(v*3+off)-.5); at = R-r
        d += thick*ss(-.012, .010, at)*(1+.25*ss(.16, 0., at)); edge = np.maximum(edge, ss(.10, .0, at)*(at > -.012)); under = np.maximum(under, ss(-.075, -.012, at)*(at <= -.004)); join_ = np.maximum(join_, ss(.055, .012, np.minimum(k, 1-k))*ss(0, .02, at)*ss(.34, .12, at)*ss(.10, .25, r))
    return d, edge, join_, under
def skull(v, N, tag, u, blur):
    up = ss(.10, .45, N[:, 2])*(v[:, 2] > .05); d, edge, jn, under = plates(v); inside = ((v[:, 0]/2.2)**2+(v[:, 1]/3.2)**2 < 1) & (map_in(v) > -.10); big = fbm(v*1.2+4, 3)-.5; pit = ss(.62, .80, noise(v*7+9)); w = ss(.70, .88, noise(v*3.6+3))
    up = blur(up*(~inside), 2); out = (~inside).astype(float); rim = ss(.80, .97, np.hypot((v[:, 0]-.10)/2.5, v[:, 1]/3.74))*ss(.5, -.05, v[:, 2]); tip = blur((u > .72).astype(float)*np.isin(tag, (1,)), 3)*(np.hypot((v[:, 0]-.10)/2.5, v[:, 1]/3.74) > .95)
    push = up*(d-.075*jn)+out*(.085*big-.02*pit+.05*w*(1-edge)); bare = 1.02+.30*big-.62*edge*up-.55*rim*(1-tip)-.15*w
    seam = up*(.95*jn-.75*under)-.25*pit; return push, np.where(inside, .55, np.clip(bare, 0, 1.2)), np.where(inside, .75, 0.), tip, np.where(inside, -.35, seam)
hollow = lambda x, y, z: (np.sqrt(((x+.12)/1.95)**2+(y/2.85)**2+((z+.02)/.88)**2)-1)*.88
map_in = lambda v: -hollow(v[:, 0], v[:, 1], v[:, 2])
line = lambda x, y: SEAM+.05*np.sin(y*2.1)+.03*np.sin(x*5+y)
B = Body(); shell(B)
part('lid', B, .036, 8200, skull, {0: .05}, carve=lambda F, x, y, z: np.maximum(np.maximum(F, line(x, y)+.012-z), -hollow(x, y, z)), extra=lambda S, v, N, bare: blocks(S, *[a[(N[:, 2] > .5) & (v[:, 2] > .2) & (bare > .2) & (np.abs(v[:, 1]) > .9)] for a in (v, N)], 52, .17))
B = Body(); shell(B)
E = lambda c, r, k, g=0, tag=1: B.ell(c, V(*r), k, g, tag=tag)
E((-.1, 0, -.62), (1.80, 2.45, .60), .35, 0); E((1.50, 0, -.55), (.62, 1.45, .52), .3, 0)
for q in (1, -1):
    B.ell(V(1.30, q*2.05, -.42), V(.62, .62, .52), .2, 0, tag=8)       # the sockets of its limbs
    for x in (.55, -.55): B.ell(V(x, q*2.55, -.45), V(.42, .50, .42), .2, 0, tag=8)
    for x, y in ((-1.30, 2.05), (-1.85, 1.25)): B.ell(V(x, q*y, -.22), V(.34, .36, .32), .2, 0, tag=8)
def belly(v, N, tag, u, blur):
    d, bare, rust, tip, seam = limb(v, N, tag, u, blur, 5); inside = (map_in(v) > -.10); fold = .5+.5*np.cos(v[:, 0]*5.2); low = ss(-.55, -.80, v[:, 2])*ss(-.2, -.7, N[:, 2]); d = np.where(inside, 0, d*.6-.05*low*ss(.75, 1, fold)*(np.abs(v[:, 1]) < 1.6))
    return d, np.where(inside, .55, bare-.55*low), np.clip(np.where(inside, .85, rust*.8+.35*low), 0, 1), tip*0, np.where(inside, -.45, -.5*low*ss(.75, 1, fold))
part('under', B, .038, 3200, belly, {0: .05}, carve=lambda F, x, y, z: np.maximum(np.maximum(F, z-line(x, y)+.012), -hollow(x, y, z)))

# ---------------------------------------------------------------- its limbs, each along x from its joint
def claw(l, bulk):
    """the palm and the finger that does not move; its thumb is hung at HINGE and opens up (z)"""
    B = Body(); P = lambda a, b, c=0: V(a, c, b)*l; k = bulk; e = lambda p, r, kk, g=0, tag=2, u=0: B.ell(p, V(r[0], r[2], r[1])*l, kk*l, g, tag=tag, u=u)
    e(P(.24, 0), (.27, .200*k, .150*k), .12, 0, 2, .2); e(P(.40, -.01), (.17, .185*k, .130*k), .12, 0, 2, .4); e(P(.08, 0), (.12, .12, .11), .08, 0, 2, 0)
    f = spline([P(.42, -.085*k), P(.60, -.135*k), P(.80, -.125*k), P(.94, -.055*k), P(1.02, .035*k)], 9); B.chain(f, np.array([.112, .108, .098, .088, .076, .062, .046, .030, .008])*l, .06*l, 0, tag=2, u0=.45, u1=1)
    for a, r in [(.53, .036), (.61, .046), (.69, .040), (.77, .033), (.85, .024)]: e(P(a, -.040*k-.035*(a-.5)*k), (r*.95, r, r*.9), .02, 0, 7, 1)
    for i in range(5): B.cone(P(.10+.13*i, .165*k-.02*abs(i-1.5), .03*(-1)**i), P(.13+.13*i, .245*k-.03*abs(i-1.5), .035*(-1)**i), .042*l, .010*l, .05*l, 0, tag=2, u0=.3, u1=.3)
    for s in (1, -1):
        for i in range(4): e(P(.16+.15*i, -.02+.06*(-1)**i, s*(.140*k-.012*i)), (.035, .035, .022), .05, 0, 2, .3)
    B.ell(V(-.02, 0, 0)*l, V(.075, .080, .080)*l, .03*l, 0, tag=8); return B
def thumb(l, bulk):
    B = Body(); Q = lambda a, b: V(a, 0, b)*l; m = spline([Q(-.02, 0), Q(.14, .055), Q(.32, .045), Q(.48, -.03), Q(.585, -.130)], 9); B.chain(m, np.array([.082, .098, .094, .084, .072, .058, .042, .027, .008])*l, .05*l, 0, tag=2, u0=.45, u1=1)
    for a, r in [(.13, .034), (.21, .042), (.29, .034), (.37, .025)]: B.ell(Q(a, -.040), V(r*.95, r*.9, r*.95)*l, .02*l, 0, tag=7, u=1)
    for i in range(3): B.cone(Q(.08+.13*i, .115-.02*i), Q(.12+.13*i, .185-.03*i), .034*l, .008*l, .04*l, 0, tag=2, u0=.6, u1=.6)
    B.ell(V(0, 0, 0), V(.075, .095, .075)*l, .03*l, 0, tag=8); return B
HAND = [(4.3, 1.15, .62), (3.6, .92, .50)]; UPPER, FORE = 3.0, 2.0
def knuckles(S, v, N, bare, n=11): k = (N[:, 2] > .55) & (v[:, 0] < 2.6) & (v[:, 0] > .5) & (bare > .3); return blocks(S, v[k], N[k], n, .10, 3)
for n, (l, bulk, r) in zip(('big', 'small'), HAND):
    pt = lambda s: (lambda v, N, tag, u, blur: limb(v, N, tag, u, blur, s, 1.2, .84))
    part(n, claw(l, bulk), .034 if n == 'big' else .030, 3000 if n == 'big' else 2300, pt(3 if n == 'big' else 17), extra=knuckles if n == 'big' else None); part(n+'Thumb', thumb(l, bulk), .030, 1100 if n == 'big' else 900, pt(8))
    B = Body(); B.chain([V(UPPER*i/6, 0, .10*r*math.sin(i/6*math.pi)) for i in range(7)], np.array([.70, .86, .98, 1.06, 1.08, 1.0, .82])*r, .25*r, 0, tag=2, u0=0, u1=.3); B.ell(V(0, 0, 0), V(.72, .72, .72)*r, .1*r, 0, tag=8); B.ell(V(UPPER, 0, 0), V(.74, .74, .74)*r, .1*r, 0, tag=8)
    for f_ in (.35, .6, .85): q = V(UPPER*f_, 0, .95*r); B.cone(q, q+V(.35, 0, .55)*r, .2*r, .015*r, .15*r, 0, tag=7, u0=1, u1=1)
    part(n+'Arm', B, .032, 1300, pt(21))
    B = Body(); C = V(FORE*.48, 0, 0); B.ell(C, V(1.12, 1.05, 1.0)*r, .25*r, 0, tag=2, u=.3); B.cone(V(0, 0, 0), V(FORE, 0, 0), .60*r, .62*r, .3*r, 0, tag=8)
    for a in (-.6, .1, .8): q = V(0, math.sin(a), math.cos(a)); B.cone(C+q*r*.8, C+q*r*1.5+V(.3*r, 0, 0), .22*r, .015*r, .15*r, 0, tag=7, u0=1, u1=1)
    part(n+'Fore', B, .032, 1000, pt(27))
LEG = (2.7, 2.45, 1.65); BACK = (2.2, 1.3, 1.25)
for n, L, r, F in (('leg', LEG, .45, (800, 700, 420)), ('back', BACK, .30, (420, 360, 280))):
    pt = lambda s: (lambda v, N, tag, u, blur: limb(v, N, tag, u, blur, s, .8, .90))
    B = Body(); a = L[0]
    for q in (1, -1): B.chain(spline([V(0, q*.12*r, 0), V(a/2, q*.42*r, .1*r), V(a, q*.18*r, 0)], 6), np.array([.62, .76, .82, .80, .72, .58])*r, .3*r, 0, tag=3, u0=0, u1=.4)
    for f_ in (.3, .55, .8): B.cone(V(a*f_, 0, .72*r), V(a*f_+.40*r, 0, 1.08*r), .17*r, .015*r, .12*r, 0, tag=7, u0=1, u1=1)
    for x in (0, a): B.ell(V(x, 0, 0), V(.56, .56, .56)*r, .1*r, 0, tag=8)
    part(n+'Hip', B, .028, F[0], pt(33))
    B = Body(); a = L[1]; m = a*.34; B.chain([V(0, 0, 0), V(m/2, 0, .10*r), V(m, 0, 0)], np.array([.70, .80, .62])*r, .2*r, 0, tag=3, u0=.4, u1=.55); B.chain([V(m, 0, 0), V(m+(a-m)*.5, 0, .06*r), V(a, 0, 0)], np.array([.62, .66, .42])*r, .12*r, 1, tag=3, u0=.55, u1=.8); B.ell(V(m, 0, 0), V(.52, .56, .56)*r, .05*r, 1, tag=8); B.ell(V(a, 0, 0), V(.40, .40, .40)*r, .1*r, 1, tag=8)
    part(n+'Shin', B, .028, F[1], pt(39), {0: .03, 1: .03})
    B = Body(); a = L[2]; B.chain([V(a*i/6, 0, .16*r*math.sin(i/6*math.pi)) for i in range(7)], np.array([.40, .39, .34, .27, .19, .10, .015])*r, .1*r, 0, tag=3, u0=.8, u1=1.); part(n+'Foot', B, .022, F[2], pt(45))
# ---------------------------------------------------------------- its face: the doors of its mouth, the palps before them, its eyes
def soft(v, N, tag, u, blur): d, bare, rust, tip, seam = limb(v, N, tag, u, blur, 51, .5, 2.); return d*.5, bare*.35+.3, np.clip(.62+.5*(noise(v*5)-.5), 0, 1), tip*0, seam
B = Body(); B.ell(V(.02, 0, -.42), V(.17, .36, .52), .06, 0, tag=4, u=.5); B.ell(V(.12, 0, .02), V(.15, .27, .20), .05, 0, tag=4, u=.8); B.chain(spline([V(-.10, .44, -.70), V(.12, .44, -.35), V(.10, .38, .10)], 6), [.10, .12, .11, .10, .07, .03], .04, 0, tag=4); part('door', B, .022, 520, soft)
B = Body(); B.chain(spline([V(0, 0, 0), V(.26, -.03, -.08), V(.32, -.12, -.36), V(.22, -.15, -.62)], 6), [.10, .12, .115, .10, .07, .02], .04, 0, tag=4); part('palp', B, .018, 220, soft)
B = Body(); B.chain(spline([V(0, 0, 0), V(.30, 0, .14), V(.62, 0, .55), V(.86, 0, 1.10)], 8), [.10, .10, .085, .07, .05, .04, .026, .008], .04, 0, tag=8); part('horn', B, .016, 180, soft)
STALK = .72
def ringed(v, N, tag, u, blur): d, bare, rust, tip, seam = limb(v, N, tag, u, blur, 57, .4, 2.); return .022*np.sin(v[:, 0]*34), np.clip(bare, .7, 1), np.full(len(v), .30), tip*0, -.3*ss(0, -1, np.sin(v[:, 0]*34))
B = Body(); B.chain([V(STALK*i/5, 0, 0) for i in range(6)], [.24, .20, .175, .175, .21, .27], .08, 0, tag=6); part('stalk', B, .020, 420, ringed)
def ball(name, r, made, t0, t1, n, m, thick=0):
    """a cap of a ball about its own middle, its pole up (z), from t0 to t1 down it; `thick`: with an inside to its edge"""
    rows = [(r*(1+.02*math.sin(i*2.4)), t0+(t1-t0)*i/(n-1)) for i in range(n)]+([(r-thick, t1), (r-thick, t1-.35)] if thick else []); p = []; nn = []; run = []
    for i, (q, t) in enumerate(rows):
        for k in range(m): a = k/m*2*math.pi; o = V(math.sin(t)*math.cos(a), math.sin(t)*math.sin(a), math.cos(t)); p.append(o*q); nn.append(o if i < n else V(0, 0, -1) if i == n else -o); run.append(t/math.pi)
    f = [t for i in range(len(rows)-1) for k in range(m) for t in ((i*m+k, i*m+m+k, i*m+(k+1) % m), (i*m+(k+1) % m, i*m+m+k, i*m+m+(k+1) % m))]; S = dict(p=np.zeros((0, 3)), n=np.zeros((0, 3)), f=np.zeros((0, 3), int), made=np.zeros(0), **{q: np.zeros(0) for q in ('bare', 'rust', 'tip', 'seam', 'ao', 'run')})
    PARTS[name] = join(S, np.array(p), np.array(nn), f, made, run=np.array(run), bare=1., ao=1.)
ball('eye', .36, EYE, 0, math.pi, 13, 20); ball('brow', .395, LID, 0, math.pi*.52, 7, 20, .05)

# ---------------------------------------------------------------- out: the game's frame, metres
G = lambda a: np.asarray(a)[:, [1, 2, 0]]; SC = 32767/.55; names = list(PARTS); table = {}; n0 = 0; f0 = 0; cat = {k: [] for k in ('p', 'n', 'a', 'b', 'f')}
u8 = lambda x: np.clip(np.round(np.asarray(x)*255), 0, 255).astype(np.uint8)
for k in names:
    S = PARTS[k]; m = len(S['p']); assert np.abs(S['p']).max() < 5.5, k
    # (x, y, z) -> (y, z, x) keeps its hand, so a face stays the way round it was
    cat['p'].append(np.round(G(S['p'])*.1*SC).astype(np.int16)); cat['n'].append(np.c_[np.round(G(S['n'])*127), np.clip(np.round(S['seam']*127), -127, 127)].astype(np.int8)); cat['a'].append(np.c_[u8(S['bare']/1.25), u8(S['rust']), u8(S['tip']), u8(S['ao'])]); cat['b'].append(np.c_[S['made'].astype(np.uint8), u8(np.clip(S['run'], 0, 1))]); cat['f'].append(S['f'].astype(np.uint16)); table[k] = [n0, m, f0, len(S['f'])]; n0 += m; f0 += len(S['f'])
arr = [('pos', np.vstack(cat['p'])), ('nor', np.vstack(cat['n'])), ('skin', np.vstack(cat['a'])), ('own', np.vstack(cat['b'])), ('index', np.vstack(cat['f']))]
js = json.dumps(dict(scale=1/SC, table=table, parts=[[n, str(a.dtype), int(a.size)] for n, a in arr]), separators=(',', ':')).encode(); js += b' '*(-len(js) % 4); blob = struct.pack('<I', len(js))+js
for n, a in arr: b = a.astype(a.dtype.newbyteorder('<')).tobytes(); blob += b+b'\0'*(-len(b) % 4)
z = gzip.compress(blob, 9, mtime=0); open(OUT, 'wb').write(z); times = dict(leg=4, back=4, door=2, palp=2, horn=2, stalk=2, eye=2, brow=2); drawn = sum(t[3]*next((q for w, q in times.items() if k.startswith(w)), 1) for k, t in table.items()); print(len(z), 'bytes;', n0, 'points baked;', drawn, 'triangles drawn')
