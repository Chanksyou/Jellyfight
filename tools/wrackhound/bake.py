# Bakes the Wrackhound's body (src/wrackhound-model.js reads it): assets/wrackhound.bin.gz.
#   python3 -m venv v && v/bin/pip install numpy numba scikit-image scipy fast-simplification && v/bin/python tools/wrackhound/bake.py
# hyena.py is the sculpt (kit.py melts it into one skin): it is thinned out, given bones, painted, and its coat is combed into locks, each a line of four points.
import gzip, json, os, struct
from hyena import *
from scipy.spatial import cKDTree
import fast_simplification
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../assets/wrackhound.bin.gz')
FACES, LOCKS, BEADS = 25000, 10500, 760
MOUTH = .42
rng = np.random.default_rng(4)

B, D = sculpt(HEAD, [(0, 0)] * 4, MOUTH, None)
v, f, inf = mesh(B, .024, {0: .05, 1: .04, 2: .02, 3: .02})
v = v.astype(float); tag = inf[:, 0].astype(int)
W = D['W']
# ---- bones: where each turns, and its far end (concept units, x ahead, y to its left, z up)
def leg(fr, sd):
    if fr: return [V(.92, sd*.30, 1.72), V(.70, sd*.37, 1.16), V(.83, sd*.33, .48), V(.96, sd*.31, .20), V(1.18, sd*.31, .06)]
    return [V(-1.22, sd*.24, 1.62), V(-.92, sd*.37, 1.10), V(-1.62, sd*.31, .68), V(-1.47, sd*.30, .20), V(-1.22, sd*.30, .06)]
BONES = [('pelvis', V(-1.25, 0, 1.78), V(-1.6, 0, 1.8)), ('loin', V(-.45, 0, 1.86), V(-1.0, 0, 1.8)), ('chest', V(.45, 0, 1.9), V(1.0, 0, 1.95)), ('neck', V(1.02, 0, 2.06), V(1.42, 0, 2.05)), ('nape', V(1.42, 0, 2.05), W((-.2, 0, 0))), ('head', W((-.16, 0, 0)), W((1.0, 0, -.1))), ('jaw', W((.10, 0, -.16)), W((.9, 0, -.55))),
         ('earL', W((-.06, .27, .22)), W((-.17, .46, .98))), ('earR', W((-.06, -.27, .22)), W((-.17, -.46, .98)))]
for fr, sd in [(1, 1), (1, -1), (0, 1), (0, -1)]:
    J = leg(fr, sd)
    for i, n in enumerate(('upper', 'lower', 'shank', 'paw')): BONES.append((f'{n}{"FH"[1-fr]}{"LR"[sd < 0]}', J[i], J[i+1]))
TL = [V(-1.60, 0, 1.88), V(-1.95, .03, 1.72), V(-2.15, .10, 1.35), V(-2.2, .18, .98)]
for i in range(3): BONES.append((f'tail{i}', TL[i], TL[i+1]))
name = [b[0] for b in BONES]; at = {n: i for i, n in enumerate(name)}; NB = len(BONES)
def seg(p, a, b): d = b-a; t = np.clip(((p-a)@d)/(d@d), 0, 1); return np.linalg.norm(p-a-t[:, None]*d, axis=1)
def ramp(x, a, b): return ss(a, b, x)
# which bones a spot belongs to by its part, then spread over the skin so nothing ends in a line
w = np.zeros((len(v), NB)); x = v[:, 0]
trunk = np.isin(tag, (1, 2)); k1 = ramp(x, -1.05, -.55); k2 = ramp(x, -.35, .45); w[trunk, at['pelvis']] = (1-k1)[trunk]; w[trunk, at['loin']] = (k1*(1-k2))[trunk]; w[trunk, at['chest']] = (k1*k2)[trunk]
ny = tag == 3; k3 = ramp(x, .85, 1.2); k4 = ramp(x, 1.3, 1.62); w[ny, at['chest']] = (1-k3)[ny]; w[ny, at['neck']] = (k3*(1-k4))[ny]; w[ny, at['nape']] = (k3*k4)[ny]
hd = np.isin(tag, (8, 11)); w[hd, at['head']] = 1; w[np.isin(tag, (9, 12)), at['jaw']] = 1
for s, n in ((1, 'earL'), (-1, 'earR')): m = (tag == 10) & (v[:, 1]*s > 0); w[m, at[n]] = 1
for li, (fr, sd) in enumerate([(1, 1), (1, -1), (0, 1), (0, -1)]):
    side = (v[:, 1]*sd > 0) & ((x > -.25) if fr else (x < -.25)) & np.isin(tag, (4, 5, 6)); J = leg(fr, sd); b0 = 9+li*4
    d = np.stack([seg(v, J[i], J[i+1]) for i in range(4)], 1); pick = np.argmin(d+np.array([0, 0, 0, .0]), 1)
    pick = np.where(tag == 6, 3, np.minimum(pick, 2)); pick = np.where(tag == 4, np.minimum(pick, 1), pick)
    for i in range(4): w[side & (pick == i), b0+i] = 1
    # the top of the shoulder and haunch slide under the skin of the trunk
    top = side & (tag == 4); k = ramp(v[:, 2], 1.98 if fr else 1.82, 1.35 if fr else 1.25); body = at['chest'] if fr else at['pelvis']; keep = w[top, b0]; w[top, b0] = keep*k[top]; w[top, body] += keep*(1-k[top])
tl = tag == 7; d = np.stack([seg(v, TL[i], TL[i+1]) for i in range(3)], 1); q = np.argmin(d, 1)
for i in range(3): w[tl & (q == i), at[f'tail{i}']] = 1
w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
a = np.r_[f[:, 0], f[:, 1], f[:, 2]]; b = np.r_[f[:, 1], f[:, 2], f[:, 0]]; from scipy.sparse import csr_matrix
A = csr_matrix((np.ones(len(a)), (a, b)), (len(v), len(v))); deg = np.asarray(A.sum(1)).ravel()+1e-9
soft = np.where(np.isin(tag, (8, 9, 10, 11, 12, 6)), 0.25, 1.)[:, None]                  # (face and paws keep nearer to one bone)
for _ in range(46): w += (A@w/deg[:, None]-w)*soft
# ---- paint, per point of the full skin: colour (well; the model darkens it while it is sick), how much mane, how it is combed, how long
nr = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]]); Nv = np.zeros_like(v)
for i in range(3): np.add.at(Nv, f[:, i], nr)
Nv /= np.linalg.norm(Nv, axis=1, keepdims=True)+1e-12
if np.mean(np.sum((v-v.mean(0))*Nv, 1)) < 0: Nv = -Nv; f = f[:, ::-1]
def coat(p, N, tag):   # hyena_r.py's: length, which way, colour, mane 0..1
    n = len(p); L = np.zeros(n); d = np.tile(V(-1, 0, -.45), (n, 1)); sd = np.sign(p[:, 1])
    choc, umb, cream, black, ash = np.array([.15, .080, .043]), np.array([.24, .14, .080]), np.array([.64, .54, .40]), np.array([.012, .009, .008]), np.array([.42, .35, .27])
    k = fbm(p*2.3+8, 3); c = choc+(umb-choc)*ss(.35, .65, k)[:, None]
    trunk = np.isin(tag, (1, 2, 4)); low = ss(1.75, 1.05, p[:, 2]); L = np.where(trunk, .25+.13*k+.10*low*(tag == 1), L); d[:, 2] = np.where(trunk, -.35-.65*ss(.75, -.3, N[:, 2]), d[:, 2])
    leg = np.isin(tag, (5, 6)); up = (tag == 4) & (p[:, 2] < 1.35); L = np.where(leg, .055+.05*ss(.5, 1.1, p[:, 2]), L); L = np.where(up, .12+.25*ss(1.05, 1.6, p[:, 2]), L); d = np.where((leg | up)[:, None], V(-.25, 0, -1), d)
    st = np.sin(p[:, 2]*17+2.2*noise(p*2.2)+p[:, 0]*1.5); str_ = ss(.15, .5, st)*ss(.16, .3, p[:, 2])*ss(1.55, 1.1, p[:, 2]); c = np.where((leg | up)[:, None], ash+(black-ash)*str_[:, None], c)
    ny = tag == 3; cr = tag == 2; m = np.where(ny, 1., np.where(cr, ss(-1.6, .6, p[:, 0])*.95, 0.)); sh = trunk*ss(.35, .75, p[:, 0])*ss(1.75, 2.05, p[:, 2]); m = np.maximum(m, sh*.9)
    front = ss(1.25, 1.75, p[:, 0]); L = np.where(m > 0, np.maximum(L, (.44+.34*noise(p*3))*m*(1-.55*front*ny)), L)
    d = np.where((m > 0)[:, None], np.stack([-.75+.0*sd, sd*.28, -.10-1.0*ss(.75, -.1, N[:, 2])], 1), d); c = c+(cream*(.62+.60*fbm(p*np.array([2, 7, 7])+3, 3)[:, None])-c)*(np.clip(m*1.15, 0, 1)*ss(.12, .55, m))[:, None]
    H = (p-D['hp'])@D['R']; hd = np.isin(tag, (8, 9, 10)); L = np.where(hd, .030+.05*ss(.6, .1, H[:, 0]), L); ruff = hd & (H[:, 0] < .10) & (tag != 10); L = np.where(ruff, .13+.20*ss(.12, -.15, H[:, 0]), L); back = D['R']@V(-1, 0, .12)
    d = np.where(hd[:, None], back+np.stack([0*sd, sd*.25, -.1+0*sd], 1), d); face = np.array([.030, .021, .018])+(umb*1.05-np.array([.030, .021, .018]))*ss(.55, .0, H[:, 0])[:, None]; face = face+(ash*.9-face)*(ss(.18, .0, np.abs(H[:, 0]-.40))*ss(.10, .17, H[:, 2]))[:, None]*.6
    c = np.where(hd[:, None], face, c); c = np.where(ruff[:, None], cream*(.45+.5*k[:, None]), c); m = np.where(ruff, .6, m); er = tag == 10; L = np.where(er, .05, L); d = np.where(er[:, None], D['R']@V(-.35, 0, 1), d); c = np.where(er[:, None], choc*1.1, c)
    L = np.where((H[:, 0] > .95) & hd, 0, L); tl = tag == 7; L = np.where(tl, .30+.18*k, L); d = np.where(tl[:, None], V(-.45, .05, -1), d); c = np.where(tl[:, None], choc*.8, c)
    L = np.where(np.isin(tag, (11, 12)), 0, L); L = np.where(tag == 6, .035, L)
    return L, d, c, m, hd, H
L, d, col, mane, hd, H = coat(v, Nv, tag)
KIND = dict(hide=0, nose=1, mouth=2, tooth=3, claw=4, eye=5, ear=6)
inside = np.isin(tag, (8, 9)) & (np.abs(H[:, 1]) < .125) & (H[:, 0] > .16) & (((tag == 8) & (Nv@(D['R']@V(0, 0, -1)) > .25) & (H[:, 2] < -.13)) | ((tag == 9) & (Nv@(D['R']@V(-.40, 0, .9)) > .2)))
kind = np.zeros(len(v)); kind[tag == 11] = 1; kind[(tag == 12) | inside] = 2
cup = (tag == 10) & (np.sum(Nv*(D['R']@V(1, 0, .2)), 1) > .55); kind[cup] = 6
col[tag == 11] = (.016, .013, .013); col[tag == 12] = (.44, .13, .12); col[inside & (tag != 12)] = (.20, .045, .045); col[cup] = (.17, .11, .085); L[inside] = 0; L[cup] = 0
d -= Nv*np.sum(d*Nv, 1, keepdims=True); d /= np.linalg.norm(d, axis=1, keepdims=True)+1e-9
# blend the painted edges a little
for _ in range(3): col += (A@col/deg[:, None]-col)*.6; d += (A@d/deg[:, None]-d)*.8
# ---- thinned out: the face, ears and paws are swollen first, so they keep more of the triangles
g = np.where(np.isin(tag, (8, 9, 10, 11, 12)), 1.9, np.where(tag == 6, 1.5, 1.)); 
for _ in range(60): g = A@g/deg
centre = np.where((tag == 6)[:, None], 0, 0)
V2 = v*1.0; hc = D['hp']
# (a swelling about one middle: every head point moves out from the head's own)
grow = np.where(np.isin(tag, (8, 9, 10, 11, 12)), 1., 0.)
for _ in range(80): grow = A@grow/deg
warp = v+(v-hc)*grow[:, None]*1.0
pv, pf = fast_simplification.simplify(warp.astype(np.float32), f.astype(np.int32), target_count=FACES, agg=4)
_, j = cKDTree(warp).query(pv)
P = v[j]; keep = np.array([len(set(j[t])) == 3 for t in pf]); F = pf[keep]
used = np.unique(F); re = -np.ones(len(P), int); re[used] = np.arange(len(used)); F = re[F]; j = j[used]; P = v[j]
fn = np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]); wrong = np.sum(fn*Nv[j][F[:, 0]], 1) < 0
S = dict(p=P, n=Nv[j], w=w[j], c=col[j], k=kind[j], d=d[j], l=np.clip(L[j], 0, 1), m=mane[j]); print('skin', len(P), len(F), 'flipped', wrong.mean())
# ---- teeth, claws, eyes: whole parts on one bone
def add(pts, nor, tri, c, kd, bone, dd=None):
    global F
    n = len(pts); k0 = len(S['p']); one = np.zeros((n, NB)); one[:, at[bone]] = 1; S['p'] = np.vstack([S['p'], pts]); S['n'] = np.vstack([S['n'], nor]); S['w'] = np.vstack([S['w'], one]); S['c'] = np.vstack([S['c'], np.tile(c, (n, 1)) if np.ndim(c) == 1 else c]); S['k'] = np.r_[S['k'], np.full(n, KIND[kd])]
    S['d'] = np.vstack([S['d'], np.zeros((n, 3)) if dd is None else dd]); S['l'] = np.r_[S['l'], np.zeros(n)]; S['m'] = np.r_[S['m'], np.zeros(n)]; F = np.vstack([F, np.array(tri)+k0])
def horn(line, rad, sides, c, kd, bone):
    line = np.asarray(line, float); n = len(line); P_, N_, T = [], [], []; t = np.gradient(line, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); s = np.cross(t[0], V(.3, .9, .2)); s /= np.linalg.norm(s)
    for i in range(n):
        s_ = s-t[i]*(s@t[i]); s_ /= np.linalg.norm(s_); u = np.cross(t[i], s_)
        for q in range(sides): a_ = q/sides*2*np.pi; o = s_*np.cos(a_)+u*np.sin(a_); P_.append(line[i]+o*rad[i]); N_.append(o)
    for i in range(n-1):
        for q in range(sides): a_, b_ = i*sides+q, i*sides+(q+1) % sides; T += [(a_, b_, a_+sides), (b_, b_+sides, a_+sides)]
    base = np.array([.80, .62, .42]) if c is None else c; add(np.array(P_), np.array(N_), T, base, kd, bone)
hinge = W((.10, 0, -.16))
for a_, b_, r in D['teeth']:
    up = abs(((a_-D['hp'])@D['R'])[2]) if False else None; H_ = (a_-D['hp'])@D['R']; lower = b_[2] > a_[2]; dr = b_-a_; ln = np.linalg.norm(dr); back = D['R']@V(-1, 0, 0)*ln
    horn([a_-dr*.25, a_+dr*.45, a_+dr*.85+back*.06, b_+back*.14], [r*1.05, r*.8, r*.36, r*.05], 6 if r > .025 else 4, None, 'tooth', 'jaw' if lower else 'head')
for i, (fr, sd) in enumerate([(1, 1), (1, -1), (0, 1), (0, -1)]):
    paw = D['legs'][i]
    for q in (-1.5, -.5, .5, 1.5): o = .03*abs(q); horn([paw+V(.235-o, q*.063, -.012), paw+V(.30-o, q*.066, -.018), paw+V(.345-o, q*.067, -.048), paw+V(.365-o, q*.067, -.090)], [.032, .029, .018, .003], 6, np.array([.055, .045, .04]), 'claw', 'paw'+('F' if fr else 'H')+('L' if sd > 0 else 'R'))
for s in (1, -1):   # the eye: a cap, its `d` where on it (x round, y up), 1 at its edge
    c0 = W((.350, s*.200, .072)); z = D['R']@V(.80, s*.60, -.02); z /= np.linalg.norm(z); xx = np.cross(V(0, 0, 1), z); xx /= np.linalg.norm(xx); yy = np.cross(z, xx); Pp, Nn, Uu, T = [], [], [], []; R_, M_ = 7, 18
    for i in range(R_+1):
        t = i/R_*1.45
        for q in range(M_+1): a_ = q/M_*2*np.pi; o = xx*np.cos(a_)*np.sin(t)+yy*np.sin(a_)*np.sin(t)+z*np.cos(t); Pp.append(c0+o*.072); Nn.append(o); Uu.append((np.cos(a_)*np.sin(t)*s, np.sin(a_)*np.sin(t), 0))
    for i in range(R_):
        for q in range(M_): a_ = i*(M_+1)+q; T += [(a_, a_+M_+1, a_+1), (a_+1, a_+M_+1, a_+M_+2)]
    add(np.array(Pp), np.array(Nn), T, np.array([.9, .5, .1]), 'eye', 'head', np.array(Uu))
# ---- the coat: locks, each combed as hyena_r.py grows a hair, thicker where it is long
tri = v[f]; ar = np.linalg.norm(nr, axis=1); ft = tag[f[:, 0]]; Lf = L[f[:, 0]]
face_ = np.isin(ft, (8, 9, 10)); wgt = ar*np.where(Lf < .02, 0, np.where(face_, np.where(Lf > .1, 2.2, 3.0), np.where(np.isin(ft, (5, 6)), 2.6, np.where(mane[f[:, 0]] > .3, 1.5, 1.))))
t = rng.choice(len(f), LOCKS, p=wgt/wgt.sum()); r = np.sqrt(rng.random(LOCKS)); s = rng.random(LOCKS); bary = np.stack([1-r, r*(1-s), r*s], 1); R0 = np.einsum('nk,nkd->nd', bary, tri[t]); near_ = f[t, np.argmax(bary, 1)]
N0, L0, d0, m0, h0 = Nv[near_], L[near_], d[near_], mane[near_], hd[near_]
sw = np.stack([noise(R0*2.6+i*17)-.5 for i in range(3)], 1); lift = np.where(m0 > .3, .50, np.where(h0, .30, .30)); q = d0*(1-lift[:, None]*.5)+N0*lift[:, None]+sw*.62+rng.normal(0, .09, (LOCKS, 3)); q /= np.linalg.norm(q, axis=1, keepdims=True)
LL = L0*rng.uniform(.8, 1.3, LOCKS)*np.where(np.isin(tag[near_], (5, 6)), 1.25, 1.1); X = np.zeros((LOCKS, 10, 3)); X[:, 0] = R0-N0*.012; crest = (N0[:, 2] > .55) & (m0 > .3); G = np.where(crest, .08, .26)*np.clip(LL*2.4, 0, 1.2)
for i in range(1, 10): q = q+V(0, 0, -1)*G[:, None]*.27+d0*.05; q /= np.linalg.norm(q, axis=1, keepdims=True); X[:, i] = X[:, i-1]+q*(LL/9)[:, None]
X[:, :, 2] = np.maximum(X[:, :, 2], .02); lk = X[:, [0, 3, 6, 9]]
wide = np.where(m0 > .3, .019, .020)*np.clip(LL/.28, .55, 1.25)*np.where(h0 & (LL < .12), .75, 1)*rng.uniform(.75, 1.25, LOCKS)
shade = np.clip((.70+.60*rng.random(LOCKS))/1.4, 0, 1)
hide_ = np.where(S['k'] < 1)[0]; jn = hide_[cKDTree(S['p'][hide_]).query(R0)[1]]          # (it hangs on the thinned skin's nearest point: its bones, normal and colour)
order = rng.permutation(LOCKS); tips = lk[:, 3]
want = np.where(((LL > .36) & (R0[:, 2] < 2.2) & (m0 > .3)) | ((LL > .42) & (rng.random(LOCKS) < .22)))[0]; bw = .06+ss(1.75, 1.15, tips[want, 2]); bead = rng.choice(want, min(BEADS, len(want)), replace=False, p=bw/bw.sum())   # (thickest along the mane's low edge)
# ---- out: the game's frame (x its left, y up, z ahead), metres
G3 = lambda a_: np.asarray(a_)[..., [1, 2, 0]]*.1; dirs = lambda a_: np.clip(np.round(np.asarray(a_)[..., [1, 2, 0]]*127), -127, 127).astype(np.int8); SC = 32767/.36
q16 = lambda a_: np.round(G3(a_)*SC).astype(np.int16); u8 = lambda a_: np.clip(np.round(np.asarray(a_)*255), 0, 255).astype(np.uint8)
o4 = np.argsort(-S['w'], 1)[:, :4]; w4 = np.take_along_axis(S['w'], o4, 1); w4 /= w4.sum(1, keepdims=True); wq = np.floor(w4*255+.5).astype(int); wq[:, 0] += 255-wq.sum(1)
inv = np.empty(LOCKS, int); inv[order] = np.arange(LOCKS)
uv = S['d'].copy(); eye = S['k'] == 5; dq = dirs(uv); dq[eye] = np.round(uv[eye]*127)
parts = [('pos', q16(S['p'])), ('nor', dirs(S['n'])), ('bone', o4.astype(np.uint8)), ('weight', wq.astype(np.uint8)), ('col', u8(np.sqrt(np.clip(S['c'], 0, 1)))), ('kind', S['k'].astype(np.uint8)), ('comb', dq), ('long', u8(S['l'])), ('mane', u8(S['m'])), ('index', F.astype(np.uint16)),
         ('lock', q16(lk[order])), ('lockAt', jn[order].astype(np.uint16)), ('lockWide', u8(wide[order]*10)), ('lockShade', u8(shade[order])), ('bead', inv[bead].astype(np.uint16))]
assert len(S['p']) < 65536
J3 = lambda p: [round(float(c), 5) for c in G3(p)]
head = dict(scale=1/SC, bones=[[n, *J3(a_), *J3(b_)] for n, a_, b_ in BONES], mouth=MOUTH, parts=[[n, str(a_.dtype), int(a_.size)] for n, a_ in parts])
blob = b''; js = json.dumps(head, separators=(',', ':')).encode(); js += b' '*(-len(js) % 4); blob = struct.pack('<I', len(js))+js
for n, a_ in parts: b_ = a_.astype(a_.dtype.newbyteorder('<')).tobytes(); blob += b_+b'\0'*(-len(b_) % 4)
open(OUT, 'wb').write(gzip.compress(blob, 9, mtime=0)); print('verts', len(S['p']), 'tris', len(F), 'locks', LOCKS, 'beads', len(bead), 'raw', len(blob), 'gz', os.path.getsize(OUT), 'bones', NB)
if os.environ.get('NPZ'): np.savez(os.environ['NPZ'], p=S['p'], f=F, c=S['c'], k=S['k'], lk=lk)
