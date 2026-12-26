// The shapes the Broodkeeper is made of (src/broodkeeper-model.js bends, colours and draws them): his armored skin, his horned head and its jaws, his spines, his sail, his eggs, and one limb of leaves.
//
// All of him is made once, lying straight: as rings along a line from his snout (u = 0) to the tip of his tail (u = 1), with real relief on it (`relief`), so his plates stand out against the light.
// The measures here are in dm unless they say otherwise. It is all in one index, twice over: first a light set of triangles for far off (`userData.far` of them), then the whole of him.
import * as THREE from 'three';

const TAU = Math.PI * 2, { sin, cos, abs, min, max, floor, PI, hypot, exp } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const SIZE = 1.25, LEN = 0.6 * SIZE, EYE = 0.160, HINGE = 0.112, EGGS = 46;         // how much larger he is than the measures below, and his length (m); where along him his eyes are, and where his jaw hangs; his eggs
export const SKIN = 0, EYEBALL = 1, FIN = 2, THORN = 3, EGG = 4, HORN = 5, MOUTH = 6;      // what a corner is part of
export const RINGS = 46; const ARMOR = 0.212;                                       // the rings of his armor (counted over all of him), and where it begins
// along him: [u, half as wide, half as deep]
const SHAPE = [[0, .050, .050], [.012, .062, .066], [.03, .050, .054], [.06, .047, .056], [.09, .060, .078], [.112, .082, .112], [.13, .115, .155], [.15, .150, .200], [.168, .158, .215], [.186, .150, .205], [.205, .118, .165], [.225, .112, .165], [.26, .130, .195], [.30, .170, .265], [.35, .228, .355], [.41, .262, .430], [.47, .232, .375], [.53, .170, .262], [.60, .134, .186], [.70, .104, .134], [.80, .074, .092], [.90, .045, .052], [.97, .022, .026], [1, .006, .006]];
const thick = (u, k) => { let i = 0; while (i < SHAPE.length - 2 && u > SHAPE[i + 1][0]) i++; const a = SHAPE[i], b = SHAPE[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])); return mix(a[k], b[k], t * t * (3 - 2 * t)) * 0.1; };      // (m)
export const girth = (u, k) => thick(u, k) * SIZE;
// round him: seven ridges run his whole length, two along his back, one down each side, three under him; and the corners of a ring, close together at each
const KEELS = [0, PI / 2 - 0.42, PI / 2 + 0.42, PI, -PI / 2 - 0.62, -PI / 2, -PI / 2 + 0.62].map((a) => (a + TAU) % TAU), CORNERS = [], FEW = [];
KEELS.forEach((a, i) => { const gap = ((KEELS[(i + 1) % 7] - a + TAU) % TAU); (gap > 0.9 ? [0, 0.12, 0.34, 0.66, 0.88] : [0, 0.17, 0.5, 0.83]).forEach((k) => { if (k === 0 || k === 0.5 || k === 0.34) FEW.push(CORNERS.length); CORNERS.push(a + gap * k); }); });
const keel = (a) => { let k = 0; for (const q of KEELS) { const d = abs(Math.atan2(sin(a - q), cos(a - q))); k = max(k, exp(-d * d / 0.018) * (q === KEELS[5] ? 0.6 : 1)); } return k; };
const near = (a, b, w) => { const d = Math.atan2(sin(a - b), cos(a - b)) / w; return exp(-d * d); };

// how far his skin stands out at (u, a): plates that rise toward their back edge and drop to the next, keeled along every ridge; a brow, a socket, a cheek plate and a ridged snout
const EYE_AT = [0.108, 0.036, 0.112];                                  // his eye: across, up, and as big as
function relief(u, a) {
  if (u >= ARMOR) { const f = (u * RINGS) % 1, saw = f < 0.93 ? (f / 0.93) ** 1.4 : (1 - f) / 0.07, k = keel(a), g = min(thick(u, 1), thick(u, 2)) * 10, on = smooth(ARMOR, 0.24, u); return { h: on * g * (0.12 * saw + k * (0.07 + 0.17 * saw) - 0.05 * (1 - k)), up: on * (0.25 * saw + 0.75 * k * (0.4 + 0.6 * saw)), ao: 1 - on * 0.62 * (1 - smooth(0, 0.45, saw)) * (1 - 0.4 * k) }; }
  let h = 0, up = 0, ao = 1; const c = cos(a), s = sin(a), side = abs(c), w = thick(u, 1) * 10, d = thick(u, 2) * 10, y = s * d;
  const ex = (u - EYE) * 6, ey = y - EYE_AT[1], er = hypot(ex, ey) / EYE_AT[2]; if (side > 0.35) { const dip = exp(-(er ** 4) * 1.3), rim = exp(-(((er - 1.16) / 0.17) ** 2)) * (0.8 + 0.2 * sin(Math.atan2(ey, ex) * 11)); h += -0.050 * dip + 0.026 * rim; up += 0.7 * rim; ao *= 1 - 0.55 * dip; }
  const plate = smooth(0.176, 0.184, u) * (1 - smooth(0.2035, 0.2065, u)) * smooth(0.30, 0.55, side) * smooth(-0.16, -0.10, y) * smooth(0.15, 0.09, y); h += plate * (0.030 + 0.007 * sin(y * 150)); up += 0.5 * plate; ao *= 1 - 0.6 * smooth(0.2035, 0.2075, u) * (1 - smooth(0.2075, 0.214, u)) * smooth(0.3, 0.6, side);      // (the plate over his gills, its edge standing off his neck)
  const crown = near(a, PI / 2, 0.26) * smooth(0.085, 0.13, u) * (1 - smooth(0.196, 0.212, u)); h += 0.038 * crown; up += 0.6 * crown;
  const pipe = 1 - smooth(0.10, 0.135, u), knob = 0.5 + 0.5 * sin(u * 720), ridge = max(near(a, PI / 2 - 0.5, 0.2), near(a, PI / 2 + 0.5, 0.2)), low = max(near(a, -PI / 2 - 0.7, 0.22), near(a, -PI / 2 + 0.7, 0.22)); h += pipe * (0.014 * ridge * (0.5 + 0.5 * knob) + 0.010 * low * (0.4 + 0.6 * knob) - 0.006 * near(a, PI / 2, 0.22)); up += pipe * (0.6 * ridge + 0.4 * low) * (0.4 + 0.6 * knob); ao *= 1 - 0.3 * pipe * (1 - knob) * (1 - ridge);
  const nose = exp(-(((u - 0.094) / 0.005) ** 2)) * max(near(a, 1.0, 0.16), near(a, PI - 1.0, 0.16)); h -= 0.022 * nose; ao *= 1 - 0.85 * nose;
  const jowl = max(near(a, -0.75, 0.4), near(a, PI + 0.75, 0.4)) * smooth(0.10, 0.135, u) * (1 - smooth(0.17, 0.19, u)); h += 0.022 * jowl;
  return { h, up, ao };
}
const at = (u, a, k = 1) => { const c = cos(a), s = sin(a), w = thick(u, 1) * 10, d = thick(u, 2) * 10, l = hypot(c / w, s / d), R = relief(u, a), h = R.h * k; return { x: (c * w + c / w / l * h) / 10, y: (s * d + s / d / l * h) / 10, up: R.up, ao: R.ao * (0.66 + 0.34 * smooth(-0.9, 0.4, s)) }; };      // (m)

let grown = null;
export function growSkin() {
  if (grown) return grown;
  const on = [], nor = [], fixed = [], rise = [], what = [], full = [], far = [], random = rng(12); let n = 0;
  // a corner: across him, up, along (m, toward his snout), how far down him; which way it faces (`exact`: just so; if not, that side is out and the faces round it say the rest); rise; what it is
  const put = (x, y, z, u, N, r, kind, own, round, ao, exact = false) => { const l = hypot(...N) || 1; on.push(x * SIZE, y * SIZE, z * SIZE, u); nor.push(N[0] / l, N[1] / l, N[2] / l); fixed.push(exact); rise.push(r[0] * SIZE, r[1] * SIZE, r[2] * SIZE, r[3]); what.push(kind, own, round, ao); return n++; };
  // the skin between rows of corners; `rows` and `cols`: which of them
  const weave = (to, from, wide, rows, cols, loop) => { for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < cols.length - (loop ? 0 : 1); i++) { const p = cols[i], q = cols[(i + 1) % cols.length], a = from + rows[j] * wide, b = from + rows[j + 1] * wide; to.push(a + p, a + q, b + p, b + p, a + q, b + q); } };
  const all = (k) => Array.from({ length: k }, (_, i) => i), both = (from, rows, wide, loop) => { weave(full, from, wide, all(rows), all(wide), loop); weave(far, from, wide, all(rows), all(wide), loop); };
  const M = CORNERS.length, half = CORNERS.findIndex((a) => abs(a - PI) < 1e-6);

  // a horn, a spine or a tooth: a tapering tube through `pts` ([across, up, ahead, how thick], dm), moving with him as one piece from `u`; flat: how thin across. `jaw`: how it goes with his jaw
  const tube = (pts, sides, u, { kind = HORN, jaw = 0, flat = 1, ruff = false, own = 0, light = false, knob = 0 } = {}) => {
    const P = pts.map((p) => p.map((v) => v / 10)), from = n, O = P[0]; P.forEach((p, j) => {
      const a = P[max(0, j - 1)], b = P[min(P.length - 1, j + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...t) || 1; t.forEach((v, i) => { t[i] = v / l; });
      let s = abs(t[1]) > 0.98 ? [1, 0, 0] : [t[2], 0, -t[0]]; const k = hypot(...s) || 1; s = s.map((v) => v / k); const o = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]], v = j / (P.length - 1), r = p[3] * (1 + knob * (j % 2 ? 1 : -1) * (1 - v));
      for (let i = 0; i < sides; i++) { const q = i / sides * TAU, e = [0, 1, 2].map((m) => s[m] * cos(q) * r * flat + o[m] * sin(q) * r), N = [0, 1, 2].map((m) => s[m] * cos(q) + o[m] * sin(q) + t[m] * 0.2); if (ruff) put(O[0] + (j ? 0 : e[0]), O[1] + (j ? 0 : e[1]), O[2] + (j ? 0 : e[2]), u, N, j ? [p[0] - O[0] + e[0], p[1] - O[1] + e[1], p[2] - O[2] + e[2], 0] : [0, 0, 0, 0], kind, v, own, 0.55 + 0.45 * v); else put(p[0] + e[0], p[1] + e[1], p[2] + e[2], u, N, [0, 0, 0, jaw], kind, v, own, 0.6 + 0.4 * v); }
    });
    weave(full, from, sides, all(P.length), all(sides), true); if (light) weave(far, from, sides, all(P.length).filter((j) => j % 2 === 0 || j === P.length - 1), sides > 4 ? [0, 2, 4] : all(sides), true);
  };

  { // his head behind the hinge, and all the rest of him: five rows to a ring of armor
    const us = [], few = []; for (let i = 0; i <= 27; i++) { if (i % 3 === 0) few.push(us.length); us.push(mix(HINGE, 0.2115, i / 27)); }
    for (let r = Math.ceil(ARMOR * RINGS); r < RINGS; r++) [0, 0.32, 0.64, 0.91, 0.985].forEach((f, i) => { const u = (r + f) / RINGS; if (i === 0 || i === 3) few.push(us.length); us.push(u); }); few.push(us.length); us.push(1);
    const from = n; for (const u of us) for (const a of CORNERS) { const q = at(u, a), b = 0.10 * smooth(0.27, 0.40, u) * smooth(0.6, 0.45, u); put(q.x, q.y, 0, u, [cos(a) / thick(u, 1), sin(a) / thick(u, 2), 0], [q.x * b, q.y * b, 0, 0], SKIN, q.up, a, q.ao); }
    weave(full, from, M, all(us.length), all(M), true); weave(far, from, M, few, FEW, true);
  }
  { // his snout: an upper half and a lower jaw that hangs from the hinge, each closed at its tip, wet flesh inside
    const us = [], tip = [[0.0042, 0.02], [0.0036, 0.55], [0.0018, 0.88]]; for (const [z, k] of tip) us.push([0, z, k]); for (let i = 0; i <= 22; i++) us.push([HINGE * (i / 22) ** 1.15, 0, 1]);
    for (const jaw of [0, 1]) {
      const arc = jaw ? [...all(M).slice(half), M] : all(half + 1), w = arc.length, turn = jaw ? 1 : -0.22, from = n;
      for (const [u, z, k] of us) for (const i of arc) { const a = i === M ? TAU : CORNERS[i], q = at(u, a); put(q.x * k, q.y * k * (jaw ? 0.96 : 1), z, u, [cos(a), sin(a), z ? 0.6 : 0], [0, 0, 0, turn], SKIN, q.up, a, q.ao); }
      const rows = all(us.length), few = rows.filter((j) => j % 4 === 0 || j === us.length - 1); weave(full, from, w, rows, all(w), false); weave(far, from, w, few, arc.map((c, i) => (c === M || i === 0 || FEW.includes(c) ? i : -1)).filter((i) => i >= 0), false);
      const in_ = n; for (const [u, z, k] of us) for (let i = 0; i < 7; i++) { const v = i / 3 - 1, a = v < 0 ? PI : 0, q = at(u, a), d = thick(u, 2); put(abs(q.x) * v * k, (jaw ? -1 : 1) * d * 0.55 * (1 - v * v) * k * (jaw ? 0.9 + 0.25 * cos(v * 9) : 1), z, u, [0, jaw ? 1 : -1, 0], [0, 0, 0, turn], MOUTH, 0, u / HINGE, 1 - 0.7 * (u / HINGE) * (1 - v * v)); }
      weave(full, in_, 7, rows, all(7), false);
    }
    tube([[0, -.030, 0, .012], [0, -.022, .12, .013], [0, -.014, .24, .011], [0, -.018, .34, .008], [0, -.004, .42, .001]], 6, 0.104, { kind: MOUTH, jaw: 1, flat: 2, own: 0.45 });
    const back = n; for (const [k, z] of [[0.97, 0.0004], [0.5, -0.004], [0.02, -0.007]]) for (const a of CORNERS) { const q = at(HINGE, a); put(q.x * k, q.y * k, z, HINGE, [0, 0, 1], [0, 0, 0, 0], MOUTH, 0, 1.2, 0.3); } weave(full, back, M, all(3), all(M), true);      // (the back of his throat)
  }
  // his horns: a brow that starts low by his snout, roofs his eye, and goes back from there in a long horn; a blade over his nose and three up his crown; spikes off his cheek plates and his chin
  for (const d of [1, -1]) {
    tube([[.088, .070, .275, .012], [.140, .105, .175, .034], [.176, .142, .070, .046], [.186, .172, -.045, .050], [.188, .206, -.155, .046], [.206, .262, -.270, .040], [.240, .336, -.385, .033], [.282, .420, -.490, .025], [.322, .515, -.570, .016], [.345, .610, -.615, .002]].map(([x, y, z, r]) => [x * d, y, z, r]), 7, EYE, { light: true, knob: 0.09 });
    tube([[.120, -.085, .200, .010], [.166, -.070, .100, .026], [.176, -.076, -.020, .028], [.176, -.050, -.120, .014]].map(([x, y, z, r]) => [x * d, y, z, r]), 5, EYE);      // (the bone under his eye)
    for (const [y, l, up] of [[.085, .26, .5], [.005, .34, .1], [-.075, .24, -.4]]) tube([[.128, y, 0, .024], [.165, y + up * .05, -l * .35, .019], [.190, y + up * .15, -l * .72, .011], [.196, y + up * .28, -l, .001]].map(([x, yy, z, r]) => [x * d, yy, z, r]), 5, 0.196, { light: true });
    tube([[.045, -.10, 0, .016], [.060, -.17, -.03, .012], [.066, -.24, -.09, .007], [.060, -.30, -.17, .001]].map(([x, y, z, r]) => [x * d, y, z, r]), 4, 0.124);
    // his teeth: needles, longest at the tip, leaning back, the upper ones outside the lower jaw and the lower ones between them
    for (const jaw of [0, 1]) for (let i = 0; i < 9; i++) { const u = 0.003 + 0.0105 * (i + (jaw ? 0.5 : 0)), w = thick(u, 1) * 10, s = jaw ? 1 : -1, l = (i === 0 ? 0.090 : 0.042 + 0.028 * abs(sin(i * 2.1 + jaw))) * (1 - 0.35 * i / 9), x = w * (jaw ? 0.84 : 0.98), r = 0.0085 + l * 0.05; tube([[x * d, -s * 0.012, 0, r], [(x + l * 0.16) * d, s * l * 0.5, -l * 0.06, r * 0.7], [(x + l * 0.10) * d, s * l, -l * 0.28, 0.0006]], 4, u, { jaw: jaw ? 1 : -0.22, own: 9 }); }
  }
  for (const [u, y, tall, back, r] of [[0.092, .080, .085, .11, .017], [0.118, .125, .13, .16, .022], [0.142, .200, .22, .25, .030], [0.166, .235, .30, .36, .034], [0.190, .215, .22, .34, .029]]) tube([[0, y - 0.03, .04, r], [0, y + tall * .38, -back * .07, r * .84], [0, y + tall * .68, -back * .26, r * .62], [0, y + tall * .89, -back * .58, r * .36], [0, y + tall, -back, .001]], 5, u, { flat: 0.5, light: tall > 0.2 });
  // spines along his ridges, hooked back, longer and shorter by turns; none under him where his eggs are
  for (let r = Math.ceil(ARMOR * RINGS) + 1; r < RINGS - 3; r++) KEELS.forEach((a, i) => {
    const u = (r + 0.8) / RINGS, back = i === 1 || i === 2, side = i === 0 || i === 3, big = back ? (r % 3 === 0 ? 1.9 : 0.8) : side ? (r % 3 === 1 ? 1.5 : r % 3 === 2 ? 0 : 0.55) : r % 2 ? 0.55 : 0; if (!big || (!back && u > 0.53 && (!side || u < 0.79))) return;
    const w = thick(u, 1) * 10, l = big * (0.045 + 0.52 * w), q = at(u, a), k = 0.93, x = q.x * 10 * k, y = q.y * 10 * k, c = cos(a), s = sin(a), t = 0.013 + l * 0.10; tube([[x, y, 0, t], [x + c * l * 0.45, y + s * l * 0.45, -l * 0.10, t * 0.72], [x + c * l * 0.82, y + s * l * 0.82, -l * 0.38, t * 0.38], [x + c * l, y + s * l, -l * 0.80, 0.0008]], back || side ? 5 : 4, u, { kind: THORN, ruff: true, own: a, light: big > 1 });
  });
  // fins, each a fan of rays with skin between them, torn along its edge: the sail down his back, which stands when he is angry; the small one that drives him; one behind each cheek
  const fan = (rays, own, root, out) => { const from = n, sub = 3, wide = (rays - 1) * sub + 1, tall = 5; for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) { const x = i / (wide - 1), ray = i % sub === 0, v = j / (tall - 1) * (ray ? 1 : 0.80 - 0.1 * (i % 2) * random()), R = root(x), O = out(x), bow = ray ? 0.0012 : -0.0006; put(R.x + R.n[0] * bow, R.y + R.n[1] * bow, R.z || 0, R.u, R.n, [O[0] * v, O[1] * v, O[2] * v * (0.6 + 0.4 * v), v], FIN, own, x * (rays - 1), ray ? 1 : 0.55); } both(from, tall, wide, false); };
  fan(14, 2, (x) => { const u = mix(0.262, 0.478, x); return { x: 0, y: at(u, PI / 2).y * 0.95, u, n: [1, 0, 0] }; }, (x) => { const l = 0.062 * (0.25 + 0.75 * sin(PI * clamp(x * 0.86 + 0.10)) ** 0.8); return [0, l, -l * 0.75]; });
  fan(9, 0, (x) => { const u = mix(0.492, 0.545, x); return { x: 0, y: thick(u, 2) * 0.95, u, n: [1, 0, 0] }; }, (x) => { const l = 0.034 * (0.6 + 0.4 * sin(PI * x)); return [0, l, -l * 0.5 - (x - 0.3) * 0.018]; });
  for (const d of [1, -1]) fan(7, 1, (x) => ({ x: d * thick(0.222, 1) * 0.95, y: mix(0.012, -0.014, x), z: 0, u: 0.222, n: [0, 0.3, 1] }), (x) => { const a = mix(0.9, -0.9, x), l = 0.036; return [d * l * cos(a) * 0.75, l * sin(a) * 0.9, -l * 0.62]; });
  // his eyes: the ball in its socket, and the lids are drawn on it
  for (const d of [1, -1]) { const from = n, R = 0.0104, rows = 9, sides = 20; for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const t = (j / (rows - 1)) * 1.75 + 0.001, a = i / sides * TAU * -d, N = [cos(t) * d, sin(t) * sin(a), sin(t) * cos(a)]; put(d * EYE_AT[0] / 10 + N[0] * R, EYE_AT[1] / 10 + N[1] * R, N[2] * R, EYE, N, [0, 0, 0, 0], EYEBALL, 0, a, 1, true); } weave(full, from, sides, all(rows), all(sides), true); weave(far, from, sides, [0, 4, 8], all(sides).filter((i) => i % 2 === 0), true); }
  // the eggs he carries, under his tail: rows of domes, each a little sunk in him
  { const rows = 7, list = []; for (let r = 0; r < rows; r++) for (let k = 0; k < 7; k++) { const u = 0.556 + r * 0.033, a = -PI / 2 + (k - 3 + (r % 2 ? 0.5 : 0)) * 0.47; if (abs(a + PI / 2) < 1.45) list.push([u, a, 0.0080 * (0.9 + 0.22 * random()) * (0.8 + 0.3 * (1 - r / rows))]); }
    const order = list.map((_, i) => i).sort(() => random() - 0.5).slice(0, EGGS); order.forEach((i, own) => {
      const [u, a, R] = list[i], c = cos(a), s = sin(a), x = c * (thick(u, 1) + R * 0.5), y = s * (thick(u, 2) + R * 0.5), from = n, S = 8; [0.01, 0.55, 1.1, 1.75].forEach((q, j) => { for (let k = 0; k < S; k++) { const b = (k + (j % 2) * 0.5) / S * TAU, N = [c * cos(q) - s * sin(q) * cos(b), s * cos(q) + c * sin(q) * cos(b), sin(q) * sin(b)]; put(x + N[0] * R, y + N[1] * R, N[2] * R, u, N, [N[0] * R, N[1] * R, N[2] * R, 0], EGG, own, 0, j === 3 ? 0.35 : j === 2 ? 0.75 : 1, true); } });
      weave(full, from, S, all(4), all(S), true); weave(far, from, S, [0, 1, 3], [0, 2, 4, 6], true); }); }

  // each triangle faces the way its corners do; then each corner that isn't `fixed` faces as the triangles round it do
  const at_ = new Float32Array(n * 3), sum = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = i * 4, r = what[k] === THORN || what[k] === FIN ? 1 : 0; for (let m = 0; m < 3; m++) at_[i * 3 + m] = on[k + m] + rise[k + m] * r; at_[i * 3 + 2] -= on[k + 3] * LEN; }
  for (const I of [full, far]) for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = at_[b] - at_[a], uy = at_[b + 1] - at_[a + 1], uz = at_[b + 2] - at_[a + 2], vx = at_[c] - at_[a], vy = at_[c + 1] - at_[a + 1], vz = at_[c + 2] - at_[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const s = x * (nor[a] + nor[b] + nor[c]) + y * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + z * (nor[a + 2] + nor[b + 2] + nor[c + 2]) < 0 ? -1 : 1; if (s < 0) { const q = I[t]; I[t] = I[t + 1]; I[t + 1] = q; }
    if (I === full) for (const q of [a, b, c]) { sum[q] += x * s; sum[q + 1] += y * s; sum[q + 2] += z * s; }
  }
  for (let i = 0; i < n; i++) { const l = hypot(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]); if (!fixed[i] && l > 0) for (let m = 0; m < 3; m++) nor[i * 3 + m] = sum[i * 3 + m] / l; }
  const g = grown = new THREE.BufferGeometry(), set = (name, a, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, k)); set('position', new Float32Array(n * 3), 3); set('normal', nor, 3); set('aOn', on, 4); set('aRise', rise, 4); set('aWhat', what, 4); g.setIndex([...far, ...full]); g.userData = { far: far.length, full: full.length };
  return g;
}

// one limb, 1 long: a stalk up +y and its leaves, all round it, each cupped, curled back at its tip and ruffled along its edges; in its index twice over too, the light set first. `full`: his own; if not, the weed's, lighter to draw
const limbs = {};
export function growLimb(full) {
  if (limbs[full]) return limbs[full];
  const at = [], leaf = [], ix = [], few = [], random = rng(5), sides = full ? 5 : 3, up = full ? 7 : 5, across = full ? 5 : 3, J = full ? 9 : 6, count = full ? 9 : 7; let n = 0; const put = (p, l) => { at.push(...p); leaf.push(...l); return n++; };
  const stem = (t) => [0.10 * sin(t * 3.2) * t, t * 0.62, 0.07 * sin(t * 5) * t];
  for (let j = 0; j < up; j++) { const t = j / (up - 1), c = stem(t), r = 0.032 * (1 - 0.72 * t) * (j % 2 ? 1.18 : 0.9); for (let i = 0; i < sides; i++) { const a = i / sides * TAU; put([c[0] + cos(a) * r, c[1], c[2] + sin(a) * r], [t, 0, 2, t * 0.6]); } } for (let j = 0; j < up - 1; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; ix.push(a, b, a + sides, a + sides, b, b + sides); if (j % 2 === 0) few.push(a, b, a + sides * 2, a + sides * 2, b, b + sides * 2); }
  for (let k = 0; k < count; k++) {
    const last = k === count - 1, t = 0.22 + 0.78 * k / (count - 1), c = stem(t), s = k % 2 ? 1 : -1, a = last ? 0.1 : s * (0.95 + 0.25 * random()), round = last ? 0 : (random() - 0.5) * 2.0, len = (last ? 0.50 : 0.28 + 0.17 * random()), wide = len * (0.20 + 0.06 * random()), curl = (last ? 0.9 : 1.1 + 0.7 * random()) * (random() < 0.3 ? -1 : 1), twist = (random() - 0.5) * 1.5, own = random() * 9, lobes = 2.5 + random(), from = n;
    const D = [sin(a) * cos(round), cos(a), sin(a) * sin(round)], S0 = new THREE.Vector3(...D), F = new THREE.Vector3(0, 0, 1).addScaledVector(S0, -S0.z).normalize(), W = new THREE.Vector3().crossVectors(S0, F), p = new THREE.Vector3(...c), d = new THREE.Vector3(), f = new THREE.Vector3(), w_ = new THREE.Vector3(), o = new THREE.Vector3();
    for (let j = 0; j <= J; j++) { const v = j / J, bend = curl * v * v * 0.95 - 0.22, tw = twist * v; d.copy(S0).multiplyScalar(cos(bend)).addScaledVector(F, -sin(bend)); f.copy(F).multiplyScalar(cos(bend)).addScaledVector(S0, sin(bend)); if (j) p.addScaledVector(d, len / J); w_.copy(W).multiplyScalar(cos(tw)).addScaledVector(f, sin(tw)); f.multiplyScalar(cos(tw)).addScaledVector(W, -sin(tw)); const w = wide * (0.14 + 0.95 * max(0, sin(PI * (v * 0.94 + 0.03) ** 0.62)) ** 0.75);
      for (let i = 0; i < across; i++) { const e = i / (across - 1) * 2 - 1, x = abs(e) ** 0.8 * Math.sign(e), ruff = full ? sin(v * lobes * TAU + own + (e > 0 ? 1.6 : 0)) * 0.42 * x * x * smooth(0.05, 0.3, v) : 0; o.copy(p).addScaledVector(w_, x * w * (1 - 0.12 * x * x)).addScaledVector(f, w * (0.48 * x * x + ruff)); put([o.x, o.y, o.z], [v, x, k / count, min(1, t * 0.6 + v * 0.5)]); } }
    for (let j = 0; j < J; j++) for (let i = 0; i < across - 1; i++) { const q = from + j * across + i; ix.push(q, q + 1, q + across, q + across, q + 1, q + across + 1); }
    const wide_ = across > 3 ? 2 : 1, long_ = across * 3; for (let j = 0; j < J; j += 3) for (let i = 0; i < across - 1; i += wide_) { const q = from + j * across + i; few.push(q, q + wide_, q + long_, q + long_, q + wide_, q + long_ + wide_); }
  }
  const g = limbs[full] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(leaf, 4)); g.setIndex(ix); g.computeVertexNormals(); g.setIndex([...few, ...ix]); g.userData = { far: few.length, full: ix.length }; return g;
}
