// The river that comes down a channel of the Paleshore when its Elite falls: how it lies in its bed, runs over rock, goes over an edge and lands.
//
//   the river   one ribbon a little wider than its bed. Where it lies level it is a flat sheet that ends, pixel by pixel, where the ground comes up through it, so
//               its edge is the ground's own. It is clear: the bed shows at its edges, its middle is dark and deep, and the sky lies on it in streaks that slide with the
//               flow (`bodyAt`). It foams only where it turns, narrows or runs against a bank (`aRub`). Where it rises it thins away to wet rock. Where it runs steep it
//               lies on the rock as a film: thin dark water with round strands in it, some running together. At its foot it opens out into whatever low ground lies by the hill
//   the falls   three curtains in ropes. Up to the lip, over it and some way down they are the river's own body (`bodyAt`, `bendAt`: one colour, one clock, the same lines),
//               so no edge shows between the two. Each strand falls by itself (`drop`) till it meets the ground or the water under it, wherever that is, so
//               none ends in the air; at the sides they hug the rock and come apart. Where they land: foam laid over the ground or the water as it lies there, drops
//               thrown up out of it, and a breath of mist
//
// Everything runs at one speed: nothing here multiplies the time by what changes. The rock either side is wet by the ground's own shader (shore-salt.js `bank`).
// Costs: two draws for each channel once it runs, no second look at the scene. (Its look values are the jungle's river's, read as the shore's: --shore-river-*)
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { SKY } from './shore-horizon.js';
import { SALT } from './shore-salt.js';
import { fallsOf } from './jungle-falls.js';
import { smooth } from './jungle-land.js';

const TAU = Math.PI * 2, { max, min, abs, sin, cos, hypot, sign } = Math;
const ACROSS = 16, WIDER = 0.09, FINE = 0.04;       // squares across; how far past its bed the ribbon reaches (m), and how long a step of it is at most, down a face
const DRIFT = 0.2, RUN = 1.3;                       // m/s where it lies level, and where it falls
const STRANDS = 14, DOWN = 16, ROWS = 5, BACK = 0.12;   // a curtain: strands across, steps down; and in how many steps, how far back, it gathers on the river (m)
const OUTWARD = 0.42, PULL = 5.5;                   // m/s it leaves the lip; m/s2 it falls
const BENDS = 0.15, PULLED = 0.36;                // m short of a lip: where the river begins to sink toward it, and where it begins to be drawn out
const MOUTH = 0.42, OPENS = 0.36;                   // m: how far past the end of its bed it may lie, and how far to either side

// a channel's river as it is drawn: from where it rises among the slabs of the rim (what is further out is `gone`) to its foot
const drawnOf = (line) => line.filter((p) => !p.gone);

// where a channel's river is, l m on from the lip of a fall and `across` to the side of its middle
const placeOf = (F, R, across) => (l) => { const s = R[F.i].s + l; let k = 0; while (k < R.length - 2 && R[k + 1].s < s) k++; const a = R[k], b = R[k + 1], u = min(1, max(0, (s - a.s) / (b.s - a.s))), dx = a.dx + (b.dx - a.dx) * u, dz = a.dz + (b.dz - a.dz) * u; return { x: a.x + (b.x - a.x) * u - dz * across, z: a.z + (b.z - a.z) * u + dx * across, y: a.y + (b.y - a.y) * u, dx, dz }; };
// how far from there the ground goes from under it
const lipOf = (land, F, place) => { let l = -0.3; while (l < F.reach * 0.6) { const p = place(l); if (land.at(p.x, p.z) < F.y - 0.05) break; l += 0.01; } return l; };
// does the river go over the lip here at all, or is this its bank?
function brink(land, F, R, across) { const place = placeOf(F, R, across), l = lipOf(land, F, place), a = place(l - 0.02), b = place(l + 0.04); return land.at(a.x, a.z) < F.y - 0.002 && land.at(b.x, b.z) < F.y - 0.03; }
// how far the water has sunk toward a lip, l m short of it: it bends over as one body, further where it runs thin and at its sides, so that no edge is one straight line
const ropeAt = (F, v) => 0.5 + 0.5 * sin(v * 7 + F.lobe + 1.4 * sin(v * 3.1 + F.lobe));
function bendAt(F, across, l) { const v = max(-1, min(1, across / (across < 0 ? F.left : F.right))); return (0.008 + 0.014 * (1 - ropeAt(F, v)) + 0.006 * v ** 4) * max(0, 1 - max(0, l) / BENDS) ** 2; }
// a strand of a fall, `across` m from its middle. It leaves the river where the ground goes from under it, there and not at one line for all of them, is thrown
// out, falls, and slides on over whatever it meets, till it has come down to where the river goes on. [{ x, y, z, t, air (how much it flies), water, floor }], and `from`: its lip
export function drop(land, F, R, levelAt, across, out, clear) {
  const place = placeOf(F, R, across), from = lipOf(land, F, place), more = across * ((across < 0 ? F.splay[0] : F.splay[1]) - 1);
  const path = [], bend = bendAt(F, across, 0); let along = from, y = F.y - bend, down = 2 * bend / BENDS * out, fast = out, air = 0, inward = 0;
  for (let t = 0; t < 4; t += 0.008) {
    const p = place(along), aside = more * min(1, max(0, F.y - y) / F.high) - inward, to = -0.02 * sign(across); p.x -= p.dz * aside; p.z += p.dx * aside; const g = land.at(p.x, p.z), w = levelAt(p.x, p.z), floor = max(g, w), low = floor + clear, was = y, lower = abs(inward) < abs(across) * 0.35 && land.at(p.x - p.dz * to, p.z + p.dx * to) < g - 0.002; if (path.length && floor > was + 0.004) { if (!lower) break; along -= fast * 0.008; inward -= to * 0.16; continue; }      // (it does not run up what stands in its way, but round it)
    if (y <= low) { y = min(was, low); down = min(down, 0.5); fast = OUTWARD; air *= 0.8; } else air = min(1, air + 0.05);
    path.push({ x: p.x, z: p.z, y: max(y, floor + clear * 0.5), dx: p.dx, dz: p.dz, t, air, water: w > g + 0.004 ? 1 : 0, floor });
    if (y <= low + 1e-4) { if ((w > g || floor <= F.foot + 0.012) && along > min(0.05, from + 0.1) || along > F.reach + 0.14) break; if (lower) inward -= to * 0.16; }      // (beside the river it runs down the bank and into that)
    down += PULL * 0.008; y -= down * 0.008; along += fast * 0.008;
  }
  const end = path[path.length - 1]; if (end.y > end.floor + clear) path.push({ ...end, y: end.floor + clear, t: end.t + 0.05 });      // (stopped by what stands in its way, it goes straight down there)
  return { path, from, place };
}
// the strands of one layer of a fall (c: 0 to 2), from side to side. What comes down on a step far above the rest is no part of it (`gone`): the curtain ends there as at a side, and the river runs over that as a film
const DIRS = Array.from({ length: STRANDS + 1 }, (_, j) => { const w = j / STRANDS * 2 - 1; return sign(w) * (1 - (1 - abs(w)) ** 1.4); });
function strandsOf(land, F, R, levelAt, c) {
  const lines = DIRS.map((v) => {
    const s = drop(land, F, R, levelAt, v * (v < 0 ? F.left : F.right), OUTWARD * (0.3 + 0.7 * (1 - v ** 4)) * (0.8 + 0.4 * ropeAt(F, v)) * (1 + (c - 1) * 0.14), 0.005 + 0.005 * c), { path } = s; let long = 0; path.forEach((p, i) => { const q = path[i - 1]; long += q ? hypot(p.x - q.x, p.y - q.y, p.z - q.z) : 0; p.long = long; });
    return { ...s, v, long, foot: path[path.length - 1], side: v };
  });
  for (const way of [-1, 1]) for (let j = STRANDS / 2 + way, was = lines[STRANDS / 2]; lines[j]; j += way) { if (was.gone || lines[j].foot.floor > was.foot.floor + max(0.05, F.high * 0.35)) { lines[j].gone = true; lines[j].side = way; lines[j].foot = was.foot; } was = lines[j]; }
  // and where its neighbour comes to rest on a ledge, a strand that runs on down the rock ends about as high: from there on it is the river's film. (So its foot is one edge, not a row of points)
  for (const way of [1, -1]) for (let j = way > 0 ? 1 : STRANDS - 1; lines[j]; j += way) { const l = lines[j], by = lines[j - way]; if (l.gone || by.gone) continue; if (l.foot.y > by.foot.y - 0.02) continue; let k = l.path.length - 1; l.path.forEach((p, i) => { if (p.y <= p.floor + 0.005 + 0.005 * c + 1e-4 && abs(p.y - by.foot.y) < abs(l.path[k].y - by.foot.y)) k = i; }); l.path.length = k + 1; l.foot = l.path[k]; l.long = l.foot.long; }
  // and one that comes down on a face, where the river runs on as a film, goes over into that softly (slid: how far it has gone over). On level ground it stays whole, down to the foam
  const { foot } = lines[STRANDS / 2], on = R.reduce((m, p) => { const d = hypot(p.x - foot.x, p.z - foot.z); return d < m[0] ? [d, p.fall] : m; }, [9, 0])[1] > 0.3;
  if (on) for (const l of lines) for (const p of l.path) p.slid = smooth(0.65, 1, p.long / l.long);
  return lines;
}

export class ShoreRiver {
  // water: jungle-water.js waterUniforms with uLand in them · line: the channel's (shore-land.js `carve`)
  constructor(root, water, land, line, random) {
    const R = this.line = drawnOf(line), last = R[R.length - 1], falls = this.falls = fallsOf(R);
    // how high its water stands here, -9 off it
    const levelAt = this.levelAt = (x, z) => { let d = 1e9, best = null; for (const p of R) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d) { d = q; best = p; } } return best && Math.sqrt(d) < best.half + 0.04 && !(best.fall > 0.7) ? best.y : -9; };
    this.across = ACROSS; this.mesh = this.surface(water, land, R, last, falls, levelAt); this.fall = this.curtains(water, land, R, falls, levelAt, random); root.add(this.mesh); if (this.fall) root.add(this.fall);
  }

  surface(water, land, R, last, falls, levelAt) {
    const at = [], flow = [], deep = [], rub = [], ix = [], W = ACROSS + 1, rows = [];
    const churn = R.map((p) => R.reduce((m, q) => { const d = p.s - q.s; return q.fall > 1 && d > -0.03 && d < 0.5 ? max(m, smooth(0.5, 0.05, d)) : m; }, 0) * (p.fall > 1 ? 1 : R.reduce((m, q) => (q.fall > 1 && q.s > p.s ? min(m, smooth(0.03, 0.18, q.s - p.s)) : m), 1)));      // (it is drawn out smooth again where it runs up to the next lip)
    R.forEach((p, i) => { const q = R[i - 1] || p, r = R[i + 1] || p, l = hypot(r.x - q.x, r.z - q.z) || 1; p.dx = (r.x - q.x) / l; p.dz = (r.z - q.z) / l; });
    // how wide each fall is to either side of its middle: as wide as the river that comes to it, where its lip is under water that far; and at its foot as wide as the one that goes on from there, or a little wider than it began
    const lies = (p, way) => { let w = 0; while (w < p.half + WIDER && land.at(p.x - p.dz * w * way, p.z + p.dx * w * way) < p.y - 0.01) w += 0.005; return w; }, near = (from, to, way) => { const all = R.filter((p) => p.s > from && p.s < to && !(p.fall > 0.9)).map((p) => lies(p, way)); return all.length ? all.reduce((a, b) => a + b) / all.length : 0; };
    for (const F of falls) { const most = min(R[F.i].half * 0.9, 0.5 * R[F.i].half + 0.5 * R[min(R.length - 1, F.e)].half), room = (way) => { let w = 0.03; while (w < most && brink(land, F, R, w * way)) w += 0.005; return w; }, s0 = R[F.i].s, s1 = R[F.e].s, side = (way) => min(room(way), max(0.05, near(s0 - 0.17, s0 - 0.04, way))), left = F.left = side(-1), right = F.right = side(1); F.wide = (left + right) / 2; F.splay = [[-1, left], [1, right]].map(([way, w]) => max(1.04, min(1.15, near(s1 + 0.04, s1 + 0.2, way) / w))); F.lobe = R[F.i].s * 3.7; F.lips = Array.from({ length: 17 }, (_, j) => lipOf(land, F, placeOf(F, R, (j / 8 - 1) * (j < 8 ? left : right)))); }
    // behind a fall that is clear of the rock from side to side nothing runs, down to where it lands: that would stand out beside it. (lanes: where each strand lands. Broken by a step on the way, it runs on as a film)
    for (const F of falls) { const lines = strandsOf(land, F, R, levelAt, 1); F.steps = [-1, 1].map((way) => lines.some((l) => l.gone && l.v * way > 0 && abs(l.v) < 0.7)); F.lanes = lines.every((l) => abs(l.v) > 0.7 || (!l.gone && F.y - l.foot.y > F.high * 0.7)) && lines.map((l) => l.foot.y); }
    const free = (F, off, y) => { if (!F.lanes) return 0; const v = max(-1, min(1, off / (off < 0 ? F.left : F.right))); let k = 1; while (k < STRANDS && DIRS[k] < v) k++; const lands = F.lanes[k - 1] + (F.lanes[k] - F.lanes[k - 1]) * (v - DIRS[k - 1]) / (DIRS[k] - DIRS[k - 1]); return smooth(F.y - 0.02, F.y - 0.05, y) * smooth(lands + 0.02, lands + 0.06, y); };
    const lipAt = (F, off) => { const u = max(0, min(15.999, (off / (off < 0 ? F.left : F.right) + 1) * 8)), k = u | 0; return F.lips[k] + (F.lips[k + 1] - F.lips[k]) * (u - k); };
    const away = (F, s) => max(0, R[F.i].s - s, s - R[F.e].s);      // (how far along from the nearest fall. Down that, what runs on the rock is no wider than what falls)
    R.forEach((p) => { p.by = falls.reduce((m, F) => (!m || away(F, p.s) < away(m, p.s) ? F : m), null); p.tight = p.by ? smooth(0.16, 0.05, away(p.by, p.s)) : 0; p.pull = p.by && p.y > p.by.y - 0.03 ? smooth(PULLED, 0.02, R[p.by.i].s - p.s) : 0; });
    R.forEach((p, i) => { p.film = 0; for (let k = max(0, i - 5); k <= i; k++) p.film = max(p.film, smooth(0.2, 0.75, R[k].fall) * smooth(6, 0, i - k)); });      // (how much of a film it is: below a face that gives out over a hand's breadth, so no seam shows where one ends)
    R.forEach((p, i) => {
      const q = R[i - 1], many = q ? Math.ceil(max(1, abs(q.y - p.y) / FINE)) : 1;
      for (let k = 1; k <= many; k++) { const u = k / many, v = (a) => (q ? q[a] + (p[a] - q[a]) * u : p[a]); rows.push({ x: v('x'), z: v('z'), y: v('y'), dx: v('dx'), dz: v('dz'), half: v('half') + WIDER, steep: smooth(0.2, 0.75, v('fall')), film: v('film'), churn: q ? churn[i - 1] + (churn[i] - churn[i - 1]) * u : churn[i], by: p.by, tight: v('tight'), pull: v('pull'), s: v('s'), begins: 1, rises: i, step: q ? hypot(p.x - q.x, p.y - q.y, p.z - q.z) / many : 0 }); }
    });
    // its foot: it lies on into the low ground by the hill, and opens out
    for (let l = 0.035; l <= MOUTH; l += 0.035) { const u = l / MOUTH; rows.push({ x: last.x + last.dx * l, z: last.z + last.dz * l, y: last.y, dx: last.dx, dz: last.dz, half: last.half + WIDER + (OPENS - last.half - WIDER) * smooth(0, 0.6, u), steep: 0, film: 0, churn: 0, tight: 0, pull: 0, s: last.s + l, begins: smooth(1, 0.7, u), step: 0.035 * (1 + 3 * u) }); }
    let time = 0; this.clock = [];
    rows.forEach((p, i) => {
      const bed = land.at(p.x, p.z); time += p.step / (DRIFT + (RUN - DRIFT) * max(p.steep, p.churn * 0.25, p.pull * 0.4)); this.clock.push([p.s, time]);
      for (let j = 0; j <= ACROSS; j++) {
        const v = j / ACROSS * 2 - 1, off = v * p.half, x = p.x - p.dz * off, z = p.z + p.dx * off, g = land.at(x, z), pool = land.level(x, z) > -1, lies = max(p.steep, smooth(0.05, 0.075, p.y - g)), top = p.pull ? max(p.y - bendAt(p.by, off, R[p.by.i].s + lipAt(p.by, off) - p.s), min(p.y, g + 0.006)) : p.y, begins = p.rises < 14 ? smooth(0, 3, p.rises - v * v - 1 - 1.2 * sin(v * 5.3 + last.s * 7)) : p.begins, even = lies ? (2 * g + land.at(x + 0.035, z) + land.at(x - 0.035, z) + land.at(x, z + 0.035) + land.at(x, z - 0.035)) / 6 : g;
        const y = top + (max(max(even, g) + 0.004, min(p.y - 0.014, even + 0.02)) - top) * lies, brim = p.tight ? (off < 0 ? p.by.left : p.by.right) * (1 + (p.by.steps[off < 0 ? 0 : 1] ? -0.45 : p.by.splay[off < 0 ? 0 : 1] - 1) * min(1, max(0, p.by.y - y) / p.by.high)) : 0;      // (brim: how far to this side the fall reaches at this height; where that side runs over a step, it draws in as it goes down)
        const none = p.tight ? 1 - (1 - p.tight * smooth(brim - 0.01, brim + 0.02, abs(off))) * (1 - free(p.by, off, y)) : 0;      // (none: 1 where nothing of it may show)
        at.push(x, y, z); flow.push(off, time, max(p.film, lies), p.churn);      // (lies: how much of it lies on the rock: down a face, and where the ground has gone from under it at the side)
        deep.push(top - g + (max(p.y - g, 0.024 + min(0, bed - g)) - (top - g)) * p.steep, v, begins * (pool ? 0 : 1) * (1 - lies * (1 - p.steep)) * (1 - none) - none, p.pull);      // (down a face its depth is a film's on that rock, though the rock may stand higher than the line the river was laid along. None where a pool stands, nor on what it would only hang over at the side of a lip)
        { const a = rows[max(0, i - 4)], b = rows[min(rows.length - 1, i + 4)], turn = (a.dx * b.dz - a.dz * b.dx) / 0.28, tight = (a.half - b.half) / 0.28, out = land.at(x - p.dz * sign(v) * 0.03, z + p.dx * sign(v) * 0.03) - g; rub.push(smooth(0.45, 0.95, abs(v)) * min(1, smooth(0.5, 2.2, -turn * sign(v)) + smooth(0.06, 0.25, tight) + smooth(0.015, 0.035, out) * 0.8)); }      // (where it turns, on the outside of the bend; where it narrows; where a steep bank stands in its way)
        if (i && j) { const k = i * W + j; ix.push(k, k - 1, k - W, k - 1, k - W - 1, k - W); }
      }
    });
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(at, 3)); g.setAttribute('aFlow', f(flow, 4)); g.setAttribute('aDeep', f(deep, 4)); g.setAttribute('aRub', f(rub, 1)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shore river', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: water, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: RIVER_VERTEX, fragmentShader: RIVER_FRAGMENT }));
    m.name = 'shore river'; m.renderOrder = -2; m.userData.noCollide = m.userData.noCameraFade = true;
    return m;
  }

  curtains(water, land, R, falls, levelAt, random) {
    if (!falls.length) return null;
    const at = [], out = [], flow = [], kind = [], ix = [], R2 = (a, b) => a + (b - a) * random();
    const put = (p, o, w, k) => { at.push(...p); out.push(...o); flow.push(...w); kind.push(...k); return at.length / 3 - 1; };
    const grid = (nu, nv, q) => { const from = at.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) q(i, j); for (let j = 1; j <= nv; j++) for (let i = 1; i <= nu; i++) { const k = from + i * (nv + 1) + j; ix.push(k, k - 1, k - nv - 1, k - 1, k - nv - 2, k - nv - 1); } };      // (strand by strand: seen from the side one half of a curtain lies over the other)
    const card = (p, w, k) => { const n = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((o) => put(p, o, w, k)); ix.push(n[0], n[1], n[2], n[0], n[2], n[3]); };
    for (const F of falls) {
      const own = random() * 7, clock = (s) => { let k = 1; while (k < this.clock.length - 1 && this.clock[k][0] < s) k++; const [a, t] = this.clock[k - 1], [b, w] = this.clock[k]; return t + (w - t) * (s - a) / (b - a || 1); }, { left, right, wide } = F, off = (v) => v * (v < 0 ? left : right), feet = F.feet = [], big = min(1, F.high / 0.3);
      for (let c = 0; c < 3; c++) {
        const lines = strandsOf(land, F, R, levelAt, c), mid = lines[STRANDS / 2];
        if (c === 1) feet.push(...lines.map((l) => ({ ...l.foot, v: l.v })));
        grid(ROWS + DOWN, STRANDS, (i, j) => {
          const { v, side, path, long, from, place } = lines[j], u = max(0, (i - ROWS) / DOWN), up = max(0, 1 - i / ROWS) * BACK, p = path.find((q) => q.long >= long * u - 1e-6) || path[path.length - 1], m = mid.path.find((q) => q.long >= mid.long * u - 1e-6) || mid.path[mid.path.length - 1], b = up ? place(from - up) : p;      // (up: on the river still, and bending over with it. What it has in it goes on from the river's, at the river's time)
          put([b.x, (up ? max(max(F.y, b.y) - bendAt(F, off(v), up), min(F.y, land.at(b.x, b.z) + 0.006)) : p.y) + 0.002 + 0.002 * c * (u ? 1 : 0), b.z], [p.dx, p.dz], [off(v), clock(R[F.i].s + from - up) + m.t, u || -up / BACK, side], [c, up ? 0 : p.slid ? -p.slid : p.air]);
        });
      }
      // what it does where it lands: foam that lies on whatever is there, stretched out the way the water goes on
      const r = 0.055 + 0.16 * min(0.6, F.high), { dx, dz } = feet[STRANDS / 2], under = (v) => { let k = 1; while (k < STRANDS && feet[k].v < v) k++; const a = feet[k - 1], b = feet[k], u = (v - a.v) / (b.v - a.v), m = (q) => a[q] + (b[q] - a[q]) * u; return { x: m('x'), z: m('z'), floor: m('floor') }; };
      grid(6, 26, (i, j) => {
        const u = i / 6, a = j / 26 * TAU, fore = cos(a), wave = 1 + 0.16 * sin(a * 3 + own) + 0.1 * sin(a * 5 + own * 3), f = under(sin(a) * 0.82 * min(1, u * 1.8)), along = fore * u * r * wave * (fore > 0 ? 1 + 0.9 * fore : 0.55) - 0.01, side = sin(a) * u * r * wave, x = f.x + dx * along - dz * side, z = f.z + dz * along + dx * side, g = land.at(x, z), w = levelAt(x, z), wet = w > g + 0.002;
        put([x, min(f.floor + 0.05, max(g, w)) + 0.004 + (wet ? 0.012 * (1 - u) ** 2 * big : 0), z], [dx, dz], [a * r * 2.2 + own, min(1, u + smooth(0.008, 0.04, max(g, w) - f.floor)), wet ? 1 : 0, a], [3, big]);
      });
      // drops thrown up out of it, each over and over on a path of its own; and mist
      for (let k = Math.round(10 + 26 * big); k > 0; k--) { const f = feet[Math.floor(R2(0.12, 0.88) * STRANDS)], a = R2(-1.9, 1.9), fast = R2(0.05, 0.2) * (0.6 + 0.6 * big), ux = dx * cos(a) - dz * sin(a), uz = dz * cos(a) + dx * sin(a); card([f.x, f.floor + 0.004, f.z], [ux * fast, uz * fast, R2(0.22, 0.52) * (0.55 + 0.6 * big), random()], [5, R2(0.0011, 0.0024)]); }
      for (let k = Math.round(2 + 5 * big); k > 0; k--) { const f = feet[Math.floor(R2(0.1, 0.9) * STRANDS)]; card([f.x + dx * 0.02, f.floor + 0.03, f.z + dz * 0.02], [dx * R2(0.02, 0.05) + R2(-0.02, 0.02), dz * R2(0.02, 0.05) + R2(-0.02, 0.02), R2(0.05, 0.11) * (0.5 + big), random()], [4, R2(0.045, 0.075) * (0.6 + 0.5 * big)]); }
    }
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(at, 3)); g.setAttribute('aOut', f(out, 2)); g.setAttribute('aFlow', f(flow, 4)); g.setAttribute('aKind', f(kind, 2)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shore falls', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: water, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: FALL_VERTEX, fragmentShader: FALL_FRAGMENT }));
    m.name = 'shore falls'; m.renderOrder = -1; m.userData.noCollide = m.userData.noCameraFade = true;
    return m;
  }
}

// what falls on it: the sky, the moon and the jelly
const LIGHT = /* glsl */`
// how far it has come here: a nose of it runs ahead down the middle, ragged, and it is all there a little behind (tip: 0 none, 1 all)
float tipAt(vec2 p, float side) { return smoothstep(0.24, 0.8, awakeAt(p) + 0.34 * (texture2D(uNoise, p * 5.3).g - 0.5) + 0.16 * (texture2D(uNoise, p * 17.0).b - 0.5) - 0.2 * side * side); }
vec3 lightOn(vec3 at) { float near = distance(at, uJ); return uSky * mix(uNight, 1.0, 0.3) * 0.55 + uMoon * canopy(at.xz) * 0.5 + uJellyColor * uJellyLight / (near * near + uJellySoft.x + 0.002); }
`;
const RIVER_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aFlow, aDeep; attribute float aRub;      // m across, s from its spring, how steep, how churned; m deep, side to side -1..1, how much of it is here (below 0: none, however deep), how far a lip draws it; how hard it runs against its edge
varying vec4 vFlow, vDeep; varying vec3 vW; varying float vAir, vRub;
${SHARED}
void main() {
  vFlow = aFlow; vDeep = aDeep; vRub = aRub; vW = position; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = hazeAt(-mvPosition.z);
  mvPosition.xyz -= normalize(mvPosition.xyz) * 0.02 * aFlow.z;      // (what lies on the rock as a film is drawn a hair in front of it: the rock is all flat faces, and would come through)
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
// the water is what the bugs stand out from: its small quick things (glints, flecks, drops, the net of light on its bed) are few, fewer close about the jelly, and gone a few steps off.
// (goes after SHARED and `uniform float uBent;`: look.css --shore-river-caustics)
export const CALM = /* glsl */`
float calmAt(vec3 p) { return uBent * smoothstep(-0.12, 0.55, distance(p, uJ)) * smoothstep(3.0, 0.7, distance(p, cameraPosition)); }
`;
// the river's own water, whether it lies in its bed or bends over an edge: one colour, and the same lines in it, for both
const BODY = /* glsl */`
uniform highp sampler2D uLand; uniform float uBent; uniform vec3 uShoal, uDeep, uFoam, uAlive;
${SHARED}
${CALM}
${SKY}
${SALT}
${LIGHT}
float bedAt(vec2 p) { vec2 m = onMap(p); const float e = 0.003125; return (texture2D(uLand, m + vec2(e, e)).r + texture2D(uLand, m + vec2(-e, e)).r + texture2D(uLand, m + vec2(e, -e)).r + texture2D(uLand, m - vec2(e, e)).r) * 0.25; }
// how thick the water stands: ropes, with finer strings in them (m across, s from its spring)
float ropes(vec2 p) { return texture2D(uNoise, p * vec2(3.6, 0.6)).r * 0.55 + texture2D(uNoise, p * vec2(8.5, 1.1) + 0.3).g * 0.45; }
// (its own colour, lent by what lies on its bed there)
vec3 liveAt(vec2 p) { vec3 own = texture2D(uTint, onMap(p)).rgb * 2.0; return mix(own * own * 0.42, uShoal, 0.75); }
// clear: over the shallows one sees the bed, dark with wet, and toward the middle it goes dark and deep. What colour it has is a tint in that depth, and glows only in the jelly's light. On it lies the sky, at the slant one looks at it
// (net: the light on its bed. sky: 1 in a streak of it, which has the pale of the sky low down on the moon's side, never the fire on the other; 0 between them, where the sky stands in it as it is. drawn: how far a lip draws it out: there it throws the sky back from high up. cover: how much of the bed it hides)
vec3 bodyAt(vec3 at, vec3 v, vec3 n, float deep, float grain, float net, float sky, float drawn, vec3 light, out float cover) {
  vec3 r = reflect(-v, n); r = normalize(vec3(r.x, abs(r.y) + 0.1 + 0.4 * drawn, r.z)); vec3 to = uJ + vec3(0.0, 0.05, 0.0) - at; float near2 = dot(to, to), miss = length(to - r * max(0.0, dot(to, r)));
  float d = max(0.0, deep), glance = min(0.85, 0.12 + 0.5 * sky + 0.6 * pow(1.0 - max(0.0, dot(n, v)), 3.0)), take = 1.0 - 0.72 * exp(-d / max(0.22, abs(v.y)) * 26.0), shallow = exp(-d * 55.0);
  vec3 live = liveAt(at.xz), glow = live * uJellyColor * uJellyLight / (near2 + uJellySoft.x + 0.004);
  vec3 col = (uDeep * (1.0 - 0.6 * shallow) + live * (0.15 + 0.9 * shallow * (1.0 - shallow) + 0.45 * drawn)) * grain * light * take + glow * grain * take * 0.45 + live * uEmit * 0.015 * take + live * light * net * (0.12 + 0.5 * shallow);
  vec2 off = r.xz / max(0.16, r.y); float m = max(0.0, dot(normalize(r.xz + 1e-5), normalize(uMoonAt.xz))); vec3 glass = mix(skyAt(r), uAirLow * 0.95 + uMoonGlow * (0.03 * m * m + 0.05 * pow(m, 12.0)), sky) + texture2D(uGlowMap, onMap(at.xz + off * 0.09)).rgb * uEmit * 0.9;
  col = col * (1.0 - glance * 0.6) + glass * glance; cover = max(take, glance);
  return col + uJellyColor * (smoothstep(0.05, 0.014, miss) * 0.16 + exp(-miss * 24.0) * 0.1) * (0.3 + glance) + uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 300.0) * 0.3 * (1.0 - drawn) * calmAt(at);
}
`;
const RIVER_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vFlow, vDeep; varying vec3 vW; varying float vAir, vRub;
${BODY}
${RIPPLE}
// how thick the film stands on a face: strands drawn out the way it runs
float strands(vec2 p) { return texture2D(uNoise, p * vec2(5.2, 0.8)).r * 0.58 + texture2D(uNoise, p * vec2(11.0, 1.3) + 0.3).g * 0.42; }
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; float steep = vFlow.z, churn = vFlow.w, side = abs(vDeep.y), thin = 1.0 - max(0.0, vDeep.z), pull = vDeep.w * (1.0 - steep); vec4 c = texture2D(uNoise, (p + vW.y * steep) * 9.1), wide = texture2D(uNoise, p * 2.7 + 0.2);
  float tip = tipAt(p, side); if (tip < 0.01) discard;
  // where it ends is where the ground comes up through it, and no edge of the ground's is even. (Its nose is thin, and keeps to the lowest of the bed; and where it rises it comes out of the wet rock a little at a time)
  float bed = mix(vW.y - bedAt(p), vDeep.x, steep), deep = bed - 0.024 * (1.0 - tip), over = deep + 0.012 * (mix(c.r, c.b, 0.3 * (1.0 - steep)) - 0.5) + 0.02 * (wide.r - 0.5) - 0.045 * smoothstep(0.7, 1.0, side) - 0.03 * thin + 0.08 * thin * (c.r * 0.4 + wide.g * 0.6 - 0.5) + 0.5 * min(0.0, vDeep.z), edge = min(0.012, fwidth(over) * 1.5); if (over < 0.0) discard;
  deep = min(mix(deep, over, thin), mix(1.0, 0.036, pull)); float soft = smoothstep(0.0, max(edge, mix(0.0016, 0.026, thin)), over) * smoothstep(1.0, mix(0.96, 0.82, steep), side + 0.2 * (c.r - 0.5) * steep);
  float s = vFlow.y - uT; vec2 way = vec2(vFlow.x, s * ${DRIFT.toFixed(2)}), slow = vec2(vFlow.x, (vFlow.y - uT * 0.72) * ${DRIFT.toFixed(2)});      // (two layers of everything, one overtaking the other)
  vec4 a = texture2D(uNoise, way * vec2(2.4, 1.1)), b = texture2D(uNoise, slow * vec2(3.1, 1.5) + 0.4), w = texture2D(uWeave, onMap(p));
  // toward a lip it is drawn out in lines, and those go on over it (FALL_FRAGMENT)
  float h = ropes(vec2(vFlow.x, s)), hx = ropes(vec2(vFlow.x + 0.006, s)) - h, lift = smoothstep(0.32, 0.68, h);
  vec3 wave = rippleAt(p) * (1.0 - steep), light = lightOn(vW), v = normalize(cameraPosition - vW), n = normalize(vec3((a.g - b.g) * 0.07 - wave.x * 0.42 + hx * 3.0 * pull, 1.0, (a.r - b.r) * 0.07 - wave.y * 0.42 - hx * 3.0 * pull));
  vec2 bends = (wide.rg - 0.5) * 0.03; float streak = min(1.0, smoothstep(0.34, 0.65, texture2D(uNoise, (way + bends) * vec2(3.6, 0.5) + 0.15).r * 0.42 + texture2D(uNoise, (slow + bends) * vec2(1.9, 0.45) + 0.6).r * 0.28 + texture2D(uNoise, (slow + bends) * vec2(2.6, 0.32) + 0.3).g * 0.3) * mix(0.65, 1.3, smoothstep(0.35, 0.62, b.r))), calm = calmAt(vW), cover; vec2 low = v.xz / max(0.22, abs(v.y)) * deep * 0.7;
  float net = smoothstep(0.085, 0.0, abs(texture2D(uNoise, (way - low) * 2.6).r - texture2D(uNoise, (slow - low) * 2.6 + 0.37).g)) * smoothstep(0.0, 0.012, deep) * calm * (1.0 - pull);
  vec3 col = bodyAt(vW, v, n, deep, mix(0.8 + 0.4 * a.b, 0.4 + 0.95 * lift, pull), net, mix(streak, 0.3 * lift, pull), pull, light, cover);
  col += uAirLow * 0.4 * smoothstep(0.0, 0.0012, over) * smoothstep(0.0055, 0.002, over) * (0.3 + 0.7 * c.g) * (1.0 - thin);
  // foam: caught along its edge, a hand wide here and a hair there; off the foot of a fall, in rafts that come apart as they drift; and a few flecks that ride down it
  float caught = smoothstep(0.35, 0.68, wide.g * 0.65 + c.r * 0.35), hem = mix(0.004, 0.019, caught), froth = 0.55 + 0.45 * smoothstep(0.35, 0.6, texture2D(uNoise, p * 23.0 + vec2(uT * 0.03, 0.0)).b);
  float lace = smoothstep(hem, 0.0, over) * mix(0.1, 0.75, caught) * froth * (1.0 - 0.7 * thin) * max(vRub, churn), bits = texture2D(uNoise, way * vec2(9.0, 4.0)).g * 0.6 + texture2D(uNoise, slow * vec2(19.0, 9.0)).r * 0.4;
  float raft = smoothstep(0.66 - 0.36 * churn, 0.96 - 0.36 * churn, bits + 0.12 * (a.b - 0.5)) * smoothstep(0.0, 0.25, churn) * (1.0 - pull), fleck = smoothstep(0.6, 0.74, bits) * smoothstep(0.48, 0.62, b.b) * calm, nose = smoothstep(1.0, 0.25, tip) * smoothstep(0.36, 0.56, c.r * 0.4 + froth * 0.35 + 0.1);
  float foam = clamp(max(max(lace, raft * 0.6), max(fleck * (1.0 - pull), nose * 0.8)) + max(0.0, wave.z - 0.25) * 0.3, 0.0, 1.0); col = mix(col, uFoam * (light * 0.85 + 0.02), foam * 0.85);
  // what lives in it glows when it is stirred
  float moved = min(1.0, length(wave.xy) * 1.3), specks = smoothstep(0.6, 0.76, c.b); col += uAlive * uEmit * (1.0 - 0.8 * w.b) * (moved * 0.6 + w.r * 0.6 + w.a * 0.12) * (0.04 + 0.28 * specks);
  vec4 on = vec4(col, 1.0) * max(cover, foam * 0.9) * soft;
  // down a face it is a film: strands that each find their own way down the rock, so some run together. They are round, thick and pale in the middle and clear at their edges and ends, and the rock between them is wet and dark
  if (steep > 0.01) {
    vec2 q = vec2(vFlow.x + 0.13 * (texture2D(uNoise, vec2(vFlow.x * 0.9, vFlow.y * 0.32) + 0.3).r - 0.5), s);
    float f = strands(q), fx = strands(q + vec2(0.006, 0.0)) - f, fine = texture2D(uNoise, q * vec2(27.0, 1.9)).r, less = 0.42 * max(0.0, side - 0.4) - 5.0 * min(0.0, over - 0.014) + 0.3 * (1.0 - tip);
    float thick = smoothstep(0.34, 0.64, f + 0.12 * (fine - 0.5) - less), broke = smoothstep(0.5, 0.74, f + 0.12 * churn + 0.3 * (fine - 0.5)) * thick, lit = fx * 13.0, round = 0.5 + 0.5 * lit / (1.0 + abs(lit));
    vec3 live = liveAt(p), film = mix(uDeep + live * 0.45, live * vec3(1.1, 1.25, 1.2), round) * light * (0.35 + 0.75 * round) * (0.7 + 0.6 * fine) + uFoam * light * broke * (0.2 + 0.45 * round) + uAirLow * 0.05 * round; cover = thick * mix(0.55, 0.88, broke);
    float wet = 0.72 * smoothstep(0.0, 0.014, over) * smoothstep(0.98, 0.6, side + 0.4 * (wide.g - 0.5) + 0.2 * (c.r - 0.5)) * tip;
    on = mix(on, vec4(film * cover + ((uDeep + live * 0.5) * light + uAirLow * (0.03 + 0.25 * fine * fine)) * wet * (1.0 - cover), cover + wet * (1.0 - cover)) * soft, smoothstep(0.1, 0.8, steep));
  }
  on.rgb = mix(on.rgb, on.rgb * vec3(0.5, 0.35, 0.35), w.b) + uCorrupt * uBlight * w.b * w.b * 0.15 * specks * on.a;
  gl_FragColor = vec4(mix(on.rgb / max(0.001, on.a), hazeOf(-v), vAir), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= on.a;
}`;

const FALL_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aOut, aKind; attribute vec4 aFlow;      // which part: 0..2 a curtain, back to front, 3 the foam it lands in, 4 mist, 5 drops (shore-river.js)
varying vec2 vKind, vOut; varying vec4 vFlow; varying vec3 vW, vN; varying float vAir;
${SHARED}
void main() {
  vec3 p = position; vKind = aKind; vOut = aOut; vFlow = aFlow; vN = normal; vec4 mvPosition;
  if (aKind.x < 3.5) {
    // lumps of water ride down it while it is in the air
    if (aKind.x < 2.5) { float lump = texture2D(uNoise, vec2(aFlow.x * 2.2 + aKind.x * 0.3, (aFlow.y - uT) * 0.5)).r - 0.5; p.xz += aOut * lump * 0.06 * max(0.0, aKind.y) * smoothstep(0.05, 0.5, aFlow.z) * smoothstep(1.0, 0.8, aFlow.z) * (1.0 - aFlow.w * aFlow.w); }
    else p.y += 0.02 * aFlow.z * aKind.y * (texture2D(uNoise, position.xz * 3.7 + uT * 0.35).r - 0.4) * (1.0 - aFlow.y);
    mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xyz -= normalize(mvPosition.xyz) * 0.005;
  } else if (aKind.x < 4.5) {
    float life = fract(uT * 0.45 + aFlow.w); p += vec3(aFlow.x, aFlow.z, aFlow.y) * life * 1.6; p.xz += uWind.xy * wind(p.xz) * 0.05 * life; mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xy += aOut * aKind.y * (0.55 + 0.9 * life);
    vFlow = vec4(aFlow.w * 9.0, uT * 0.05, sin(life * 3.14159), life);
  } else {
    float fly = 2.0 * aFlow.z / ${PULL.toFixed(1)}, t = fract(uT / (fly * 1.35) + aFlow.w) * fly * 1.35; p += vec3(aFlow.x, aFlow.z, aFlow.y) * t; p.y -= ${(PULL / 2).toFixed(3)} * t * t; mvPosition = viewMatrix * vec4(p, 1.0);
    vec2 go = (viewMatrix * vec4(aFlow.x, aFlow.z - ${PULL.toFixed(1)} * t, aFlow.y, 0.0)).xy; go /= length(go) + 1e-4; mvPosition.xy += (vec2(go.y, -go.x) * aOut.x + go * aOut.y * 1.9) * aKind.y * step(t, fly);
    vFlow = vec4(0.0, 0.0, smoothstep(fly, fly * 0.6, t), 0.0);
  }
  vW = p; vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FALL_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vKind, vOut; varying vec4 vFlow; varying vec3 vW, vN; varying float vAir;
${BODY}
void main() {
  #include <logdepthbuf_fragment>
  float part = vKind.x, t = vFlow.z, side = abs(vFlow.w), near = distance(vW, uJ), calm = calmAt(vW), cover;
  float come = awakeAt(vW.xz); if (come < 0.2) discard;
  vec3 v = normalize(cameraPosition - vW), n = normalize(vN), c, light = lightOn(vW); if (dot(n, v) < 0.0) n = -n; vec4 w = texture2D(uWeave, onMap(vW.xz));
  if (part < 2.5) {
    vec2 p = vec2(vFlow.x + part * 0.37, vFlow.y - uT * (1.0 + 0.13 * part)); float h = ropes(p), hx = ropes(p + vec2(0.006, 0.0)) - h, hy = ropes(p + vec2(0.0, 0.03)) - h;
    // every rope is round: lit on one side, dark on the other
    vec3 across = vec3(-vOut.y, 0.0, vOut.x); float rough = smoothstep(0.03, 0.45, t); n = normalize(n - (across * hx * 14.0 - vec3(0.0, hy * 6.0, 0.0)) * (0.25 + 0.75 * rough));
    float lift = smoothstep(0.32, 0.68, h), slid = max(0.0, -vKind.y), foot = smoothstep(0.55, 1.0, t + 0.5 * (h - 0.5)) * (1.0 - slid), air = max(rough * smoothstep(0.5 - 0.22 * t, 0.74 - 0.2 * t, h), foot), glance = 0.03 + 0.4 * pow(1.0 - max(0.0, dot(n, v)), 4.0); vec3 lamp = uJ + vec3(0.0, 0.07, 0.0) - vW;
    vec3 lit = uSky * mix(uNight, 1.0, 0.3) * (0.3 + 0.45 * max(0.0, n.y + 0.4)) + uMoon * canopy(vW.xz) * max(0.0, dot(n, uMoonDir) * 0.8 + 0.2) * 1.1 + uJellyColor * uJellyLight / (near * near + uJellySoft.x + 0.002) * (0.25 + 0.75 * max(0.0, dot(n, normalize(lamp))));
    // a glassy tongue at the lip, that whitens as it takes in air, most of all where it strikes
    c = mix(mix(uDeep, liveAt(vW.xz) * vec3(1.0, 1.15, 1.1), 0.35 + 0.65 * lift) * light, uFoam * lit * (0.95 + 0.7 * foot), air * 0.9); c *= mix(0.42 + 0.3 * foot, 1.0, lift) * (part < 0.5 ? 0.5 : 1.0);
    c += uSky * mix(uNight, 1.0, 0.3) * glance * 0.35 + uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 60.0) * canopy(vW.xz) * 0.4 * calm;
    // at the lip it is the river still, of its colour and with its lines, bending over; and that goes over into the fall's own, sooner here and later there
    float lead = 1.0 - smoothstep(0.02, 0.5, t + 0.3 * (h - 0.5)), body;
    if (lead > 0.0) c = mix(c, bodyAt(vW, v, normalize(mix(n, vec3(across.x * hx * -3.0, 1.0, across.z * hx * -3.0), 0.45 * lead)), min(vW.y - bedAt(vW.xz), 0.036), 0.4 + 0.95 * lift, 0.0, 0.3 * lift, 1.0, light, body), lead);
    // whole in the middle; toward its sides it thins, comes apart in strands, and there is rock between them
    float thin = smoothstep(0.6, 1.0, side + 0.5 * (texture2D(uNoise, vec2(vFlow.w * 0.6 + part * 0.3, t * 0.7 + vFlow.x)).b - 0.5)), holds = part < 0.5 ? 0.12 : part < 1.5 ? mix(0.2, 0.4, rough) : mix(0.75, 0.55 + 0.06 * t, rough);
    cover = smoothstep(holds + 0.3 * thin, holds + 0.14 + 0.3 * thin, h) * (part < 0.5 ? 0.8 : part < 1.5 ? 0.92 : rough); if (part < 0.5) cover = mix(cover, 1.0, lead * (1.0 - thin));
    cover *= smoothstep(1.0, 0.9, side) * smoothstep(-0.95, -0.3, t + 0.5 * (h - 0.5)) * smoothstep(1.03, 0.92, t + 0.18 * (h - 0.42)) * smoothstep(0.95, 0.15, slid + 0.6 * (h - 0.5));      // (out of the river at the top, and into the foam at the foot, or into the film it runs on as)
    // it parts over the jelly
    cover *= 1.0 - 0.92 * smoothstep(0.1, 0.055, distance(vW.xz, uJ.xz) + 0.03 * (h - 0.5)) * smoothstep(0.13, 0.09, vW.y - uJ.y);
    c += uAlive * uEmit * (1.0 - 0.8 * w.b) * (w.r * 0.5 + 0.35 * exp(-near * 14.0) + 0.05) * (0.15 + air);
  } else if (part < 3.5) {
    // on water it boils up in the middle and runs out in broken rings; on salt and rock it is a thin froth that runs off in fingers
    float u = vFlow.y, on = t, turn = vFlow.w, a = texture2D(uNoise, vec2(vFlow.x * 1.6, u * 0.9 - uT * 0.42)).g, b = texture2D(uNoise, vW.xz * 6.0 + vec2(uT * 0.11, -uT * 0.09)).b, fine = texture2D(uNoise, vW.xz * 21.0).r, h = a * 0.42 + b * 0.38 + fine * 0.2, out_ = u + 0.7 * (texture2D(uNoise, vW.xz * 5.0 + 0.2).r - 0.5);
    float boil = smoothstep(0.28 + 0.38 * out_, 0.54 + 0.4 * out_, h) * smoothstep(1.0, 0.5, out_), fingers = smoothstep(0.38 + 0.3 * out_, 0.64 + 0.3 * out_, texture2D(uNoise, vec2(turn * 1.9 + 0.3 * b, u * 0.35 - uT * 0.3)).r * 0.6 + h * 0.4) * smoothstep(0.95, 0.4, out_);
    float ring = on * 0.2 * smoothstep(0.55, 1.0, sin((u + 0.1 * (b - 0.5)) * 24.0 - uT * 7.0)) * smoothstep(0.3, 0.55, u) * smoothstep(1.0, 0.75, u) * smoothstep(0.35, 0.6, a);
    c = uFoam * light * (0.5 + 0.5 * smoothstep(0.35, 0.7, h)) + uAlive * uEmit * (w.r * 0.4 + 0.03); cover = max(mix(max(fingers * 0.45, boil * 0.12), boil * 0.9, on), ring) * smoothstep(1.0, 0.8, u) * smoothstep(0.5, 0.9, abs(normalize(vN).y));      // (none on the side of a step)
  } else if (part < 4.5) {
    float puff = texture2D(uNoise, vOut * 0.16 + vFlow.xy).r * 0.65 + texture2D(uNoise, vOut * 0.4 - vFlow.yx).g * 0.35;
    c = (uMist * 0.6 + uFoam * 0.35) * light; cover = 0.17 * smoothstep(1.0, 0.1, length(vOut) + 0.7 * (0.5 - puff)) * t;
  } else { c = uFoam * light; cover = smoothstep(1.0, 0.3, length(vOut)) * t * (0.25 + calm); }
  cover *= part < 2.5 ? smoothstep(0.0, 0.12, come - 0.24 - 0.4 * t + 0.2 * (texture2D(uNoise, vec2(vFlow.x * 3.0, 0.3)).r - 0.5)) : smoothstep(0.62, 0.8, come);      // (it goes over the lip, and down, and only then is there foam)
  c = mix(c, c * vec3(0.5, 0.25, 0.25), w.b) + uCorrupt * uBlight * w.b * w.b * 0.1;
  gl_FragColor = vec4(mix(c, uHaze, vAir), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= cover;
}`;
