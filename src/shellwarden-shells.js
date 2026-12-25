// The Shellwarden's shells, and the little hermit crabs that end up in them (her body is shellwarden-model.js, her fight shellwarden.js).
//
//   Shells     her hoard: big whelks, turbans and augers heaped round a hollow, and up to LOOSE of them in play at once (the one she throws, the one she
//              hands on). One instanced draw a kind, and one more for the dark they lie in
//   Shellkin   three hermit crabs in shells of their own, for her peaceful life: they come, climb out and change shells. One instanced draw for the crabs
//              (bent by bones kept in a small picture), one for every shell they wear or have left lying, one for the dark under them. Hidden, they cost nothing
//
// A shell is a real one: a profile (PROFILE, a line from the seam down over the shoulder to the base) swept round an axis while it grows by the same
// factor every turn. So a point on it is (T, a): how far round it was laid down, back from the lip (0 the lip, -2 pi one turn earlier), and how far down
// the profile. Its colours and relief are drawn in the same (T, a), into a picture (`skins`), so ribs, growth lines and stripes follow the growth by themselves.
// Its own frame, 1 long: the point of its spire up (+y), its mouth on its left-hand side as it looks at you (+x), looking ahead (+z). Nothing is allocated per frame.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { drawByEye } from './shellwarden-model.js';

const TAU = Math.PI * 2, { sin, cos, exp, log, sqrt, abs, min, max, floor, ceil, PI, pow, hypot, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const bell = (v, c, w) => exp(-(((v - c) / w) ** 2));
const V = () => new THREE.Vector3(), Qt = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// soft noise that repeats every px squares across (never down), -1..1. `own`: which of them
const DICE = Float32Array.from({ length: 4096 }, (_, i) => 2 * hash(i + 0.5) - 1);
const soft = (x, y, px, own) => {
  const i = floor(x), j = floor(y), u = x - i, v = y - j, a = ((i % px) + px) % px, b = (a + 1) % px, r = (j * 241 + own * 1013) & 4095, q = (r + 241) & 4095, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const p = DICE[(r + a * 17) & 4095], l = DICE[(q + a * 17) & 4095]; return (p + (DICE[(r + b * 17) & 4095] - p) * su) * (1 - sv) + (l + (DICE[(q + b * 17) & 4095] - l) * su) * sv;
};

// ------------------------------------------------------------------ the three kinds
export const WHELK = 0, TURBAN = 1, AUGER = 2;
export const LOOSE = 4;                                              // how many can be in play at once
// grow: how much bigger each turn is than the last. line: its profile, [out from the axis, down from the tip], first where it meets the turn above
// (which has to lie on the line itself, one turn smaller). knobs: how many a turn, how high, where down the line. flare: how far its lip opens out. pillar: how thick its middle is at the base, and how it gets there (under 1 waisted, over 1 full).
// round: points a turn, from the last turn back; down: points down the line where all of it shows, and where the next turn covers most
const PROFILE = [
  { grow: 1.6, line: [[0.176, 0.375], [0.235, 0.41], [0.3, 0.465], [0.318, 0.53], [0.29, 0.62], [0.222, 0.72], [0.14, 0.82], [0.085, 0.905], [0.055, 0.965], [0.02, 1]], knobs: [7, 0.054, 0.29, 0.11], flare: 0.12, thick: 0.022, chip: 0.13, pillar: [0.02, 0.62], round: [42, 28, 14, 8, 6, 5], down: [12, 5] },
  { grow: 1.85, line: [[0.292, 0.235], [0.37, 0.25], [0.465, 0.33], [0.525, 0.45], [0.53, 0.58], [0.47, 0.72], [0.36, 0.83], [0.22, 0.9], [0.1, 0.915], [0.03, 0.88]], knobs: [16, 0.012, 0.3, 0.2], flare: 0.05, thick: 0.03, chip: 0.08, pillar: [0.05, 1.7], round: [40, 22, 12, 8, 6], down: [14, 5] },
  { grow: 1.215, line: [[0.113, 0.79], [0.131, 0.803], [0.142, 0.835], [0.146, 0.88], [0.145, 0.93], [0.132, 0.98], [0.1, 1.02], [0.055, 1.045], [0.015, 1.06]], knobs: [12, 0.007, 0.4, 0.3], flare: 0.035, thick: 0.014, chip: 0.16, pillar: [0.015, 1.2], round: [20, 16, 14, 12, 12, 10, 10, 8, 8, 6, 5, 5], down: [8, 4] },
];
for (const K of PROFILE) {
  // the line by its own length, 0..1
  const at = [0]; for (let i = 1; i < K.line.length; i++) at.push(at[i - 1] + hypot(K.line[i][0] - K.line[i - 1][0], K.line[i][1] - K.line[i - 1][1]));
  const all = at.at(-1), P = K.line; K.b = log(K.grow) / TAU;
  K.curve = (a, c) => {
    const s = clamp(a) * all; let i = 0; while (i < P.length - 2 && s > at[i + 1]) i++;
    const h = at[i + 1] - at[i], k = (s - at[i]) / h, m = (q) => { const l = max(0, q - 1), r = min(P.length - 1, q + 1); return (P[r][c] - P[l][c]) / (at[r] - at[l]); }, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * P[i][c] + (k3 - 2 * k2 + k) * h * m(i) + (3 * k2 - 2 * k3) * P[i + 1][c] + (k3 - k2) * h * m(i + 1);
  };
  // how far down the line the next turn covers it from
  K.cover = 1; const seam = P[0][1] * K.grow; for (let a = 0; a < 1; a += 0.002) if (K.curve(a, 1) > seam) { K.cover = a; break; }
  K.turns = K.round.length;
  let r = 0; for (let a = 0; a < 1; a += 0.02) r = max(r, K.curve(a, 0)); K.long = max(P.at(-1)[1], 2 * r * 0.93); K.mid = 0.5 * max(...P.map((p) => p[1]));   // its longest measure, and how far down its middle is
}
// a point of a shell: T, a, and how far in from its skin (its own units, its tip at 0)
function skinAt(K, T, a, inset, to) {
  const g = exp(K.b * T), e = 0.004, dr = K.curve(min(1, a + e), 0) - K.curve(max(0, a - e), 0), dz = K.curve(min(1, a + e), 1) - K.curve(max(0, a - e), 1), l = hypot(dr, dz) || 1, [many, high, where, wide] = K.knobs;
  const lip = smooth(-1.1, 0.05, T), out = high * bell(a, where, wide) * pow(0.5 + 0.5 * cos(T * many + 0.6), 1.25) * (1 - 0.6 * lip) + K.flare * lip * lip * smooth(0.02, 0.45, a) * (1 - 0.75 * smooth(0.75, 1, a)) - inset;
  const r = K.curve(a, 0) + out * dz / l, z = K.curve(a, 1) - out * dr / l;
  return to.set(g * r * cos(T), -g * z, g * r * sin(T));
}
// where its lip ends: worn back unevenly, with a bite or two out of it
const lipAt = (K, a) => -K.chip * (0.35 + 0.35 * soft(a * 7, 0.5, 64, 40) + 0.8 * smooth(0.35, 0.8, soft(a * 5 + 3.3, 0.5, 64, K.turns))) - 0.12 * smooth(0.6, 1, a);

const _a = V(), _b = V(), _c = V(), _d = V(), _n = V(), _t = V(), _m = new THREE.Matrix4(), _q = Qt(), _q2 = Qt(), _s = V(), _p = V(), _sphere = new THREE.Sphere();
// one kind, built: { P, N, T, S (turns back from the lip, down the line, to where the next turn covers it, 1 inside its mouth), ix }
function grown(K) {
  const P = [], N = [], T = [], S = [], ix = [], k = 1 / K.long;
  const put = (t, a, at, inside, cover) => {                         // a point and the way out there, from its neighbours a hair away
    const e = 2e-3; at(t, a, _p); at(t + e, a, _a); at(t - e, a, _b); _t.subVectors(_a, _b); at(t, min(1, a + e), _a); at(t, max(0, a - e), _b); _d.subVectors(_a, _b); _n.crossVectors(_t, _d).normalize(); _t.normalize();
    P.push(_p.x * k, (_p.y + K.mid) * k, _p.z * k); N.push(_n.x, _n.y, _n.z); T.push(_t.x, _t.y, _t.z); S.push(t / TAU, a, cover, inside);
    return P.length / 3 - 1;
  };
  const face = (a, b, c) => { const v = (i, to) => to.fromArray(P, i * 3); v(a, _a); v(b, _b); v(c, _c); _b.sub(_a); _c.sub(_a); _b.cross(_c); if (_b.lengthSq() < 1e-16) return; _n.fromArray(N, a * 3); _b.dot(_n) > 0 ? ix.push(a, b, c) : ix.push(a, c, b); };
  // two rows sewn together, whatever number of points each has: [[a, which point], ...]
  const sew = (A, B) => { let i = 0, j = 0; while (i < A.length - 1 || j < B.length - 1) { if (j === B.length - 1 || (i < A.length - 1 && A[i + 1][0] <= B[j + 1][0])) { face(A[i][1], A[i + 1][1], B[j][1]); i++; } else { face(A[i][1], B[j + 1][1], B[j][1]); j++; } } };
  const [full, few] = K.down, skin = (t, a, to) => skinAt(K, t, a, 0, to), whole = -TAU - 1.75;
  const line = (n, end) => Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return end * (u + 0.09 * sin(TAU * u) * (n > 7 ? 1 : 0)); });   // (closer together at its ends... and over the shoulder)
  // its very tip, closed over by the first turn, then row after row out to the lip
  _p.set(0, -exp(-K.b * TAU * K.turns) * K.line[0][1] * 0.96, 0); P.push(0, (_p.y + K.mid) * k, 0); N.push(0, 1, 0); T.push(1, 0, 0); S.push(-K.turns, 0.2, 1, 0);
  let last = null, turn = K.round.length;
  for (const n of [...K.round].reverse()) {
    for (let i = 0; i < n; i++) {
      const t = (-turn + i / n) * TAU, all = t > whole, row = line(all ? full : few, all ? 1 : min(1, K.cover + 0.05)).map((a) => [a, put(t + (t > -TAU / 5 ? lipAt(K, a) * smooth(-TAU / 5, 0, t) : 0), a, skin, 0, t < -TAU ? K.cover - a : 1)]);
      if (last) { sew(last, row); if (t < (1.05 - K.turns) * TAU) face(0, last[0][1], row[0][1]); } last = row;
    }
    turn--;
  }
  // the lip, rolled over its edge into the mouth
  for (const [dt, inset] of [[0, 0], [0.035 / K.grow, 0.55], [-0.02, 1.05], [-0.4, 1.1]]) {
    const row = line(full, 1).map((a) => [a, put(lipAt(K, a) + dt, a, (t, a, to) => skinAt(K, t, a, inset * K.thick * smooth(0, 0.12, a), to), dt ? 1 : 0, 1)]);
    if (dt) for (const [, i] of row) for (let c = 0; c < 3; c++) if (inset > 1) N[i * 3 + c] *= -1;
    sew(last, row); last = row;
  }
  // the glazed wall across from it, over the turn before and down the pillar to the base
  const tip = K.line.at(-1), glaze = (t, a, to) => {
    const over = min(1, a / 0.6); skinAt(K, t - TAU, mix(K.cover * 0.93, 0.86, over), -0.02 * smooth(0.45, 0, t) + 0.02 * smooth(0.4, 0.8, t), to); if (a <= 0.6) return to;
    const w = (a - 0.6) / 0.4, g = exp(K.b * min(0, t)), r0 = hypot(to.x, to.z), y0 = to.y, r = mix(r0, g * (tip[0] + K.pillar[0]), w ** K.pillar[1]), y = mix(y0, -g * tip[1] * 0.985, w); return to.set(r * cos(t), y, r * sin(t));
  };
  last = null; for (const t of [2.2, 1.3, 0.5, 0.12, -0.3, -0.9, -1.7]) { const row = [0, 0.2, 0.4, 0.6, 0.73, 0.86, 1].map((a) => [a, put(t, a, glaze, smooth(0.7, 0.05, t), 1)]); if (last) sew(last, row); last = row; }
  return { P, N, T, S, ix, tris: ix.length / 3 };
}
let made = null;
const kinds = () => (made ||= PROFILE.map(grown));
// each kind three times over, with fewer points to a turn and down its line: near, from the play camera, from far off
let cut = null;
const cuts = () => (cut ||= [kinds(), ...[[0.5, 0.6], [0.28, 0.4]].map(([u, v]) => PROFILE.map((K) => grown({ ...K, round: K.round.map((n) => max(4, Math.round(n * u))), down: K.down.map((n) => max(3, Math.round(n * v))) })))]);

// ------------------------------------------------------------------ their skins
// one picture a kind, one turn wide and the profile high: how the surface tilts along its growth and down its line (rg), how high it stands (b), its stripes (a)
const SW = 512, SH = 256;
const SKIN = [
  // the whelk: fine cords round it, growth lines leaning back across them, now and then a stop in its growth; flames of colour down each fold
  (u, a) => {
    const lean = u + 0.05 * a * a - 0.03 * a, grow1 = soft(lean * 96, a * 3, 96, 1), grow2 = soft(lean * 34, a * 2, 34, 2), stop = smooth(0.32, 0.6, soft(lean * 11, a, 11, 3)), cord = 0.5 + 0.5 * cos(a * TAU * 21 + 0.8 * soft(u * 8, a * 5, 8, 4)), fold = 0.5 + 0.5 * cos(TAU * 7 * u + 0.6);
    const flame = u * 14 + 0.16 * sin(a * 17) + 0.55 * soft(u * 7, a * 6, 7, 5) + 0.9 * a, f = abs(flame - floor(flame) - 0.5) * 2;
    return [0.0085 * grow1 + 0.013 * grow2 + 0.02 * stop + 0.007 * cord * (0.6 + 0.4 * soft(u * 40, a * 21, 40, 6)) + 0.045 * fold * bell(a, 0.4, 0.22) + 0.02 * (0.5 + 0.5 * cos(TAU * 21 * lean)) * bell(a, 0.4, 0.4) + 0.004 * soft(u * 200, a * 110, 200, 7),
      smooth(0.52, 0.3, f + 0.3 * soft(u * 24, a * 11, 24, 8)) * (0.45 + 0.55 * smooth(-0.35, 0.2, soft(u * 6, a * 4, 6, 9))) + 0.12 * grow2];
  },
  // the turban: heavy cords beaded where the ribs cross them, scaly growth; broad bands across its turns, broken and wandering
  (u, a) => {
    const lean = u + 0.09 * a, c = a * 11.5, cord = pow(0.5 + 0.5 * cos(TAU * c), 0.8), rib = 0.5 + 0.5 * cos(TAU * 44 * lean + 1.3 * soft(u * 11, a * 4, 11, 12)), scale = soft(lean * 120, floor(c + 0.5) * 3.1, 120, 13), grow = soft(lean * 28, a * 2, 28, 14);
    const band = lean * 11 + 0.42 * soft(u * 9, a * 5, 9, 15) + 0.1 * sin(a * 23), f = abs(band - floor(band) - 0.5) * 2;
    return [0.024 * cord + 0.013 * cord * rib + 0.006 * scale * cord + 0.012 * grow + 0.004 * soft(u * 200, a * 110, 200, 16),
      smooth(0.62, 0.36, f + 0.12 * soft(u * 30, a * 13, 30, 17)) * (0.72 + 0.28 * cord) + 0.1 * grow];
  },
  // the auger: a beaded cord under the seam, bowed ribs, two rows of spots
  (u, a) => {
    const bow = u + 0.05 * sin(a * 5), rib = pow(0.5 + 0.5 * cos(TAU * 24 * bow), 1.4), bead = bell(a, 0.13, 0.055), cut = bell(a, 0.235, 0.022), cord = 0.5 + 0.5 * cos(a * TAU * 15), grow = soft(bow * 90, a * 3, 90, 21);
    const s = u * 9 + 0.35 * soft(u * 9, a * 4, 9, 22), f = abs(s - floor(s) - 0.5) * 2, row = max(bell(a, 0.16, 0.09), 0.9 * bell(a, 0.43, 0.075));
    return [0.017 * rib * (1 - 0.55 * bead) + 0.02 * bead * (0.55 + 0.45 * rib) - 0.02 * cut + 0.006 * cord + 0.007 * grow + 0.004 * soft(u * 160, a * 90, 160, 23),
      clamp(row * smooth(0.66, 0.4, f + 0.25 * soft(u * 30, a * 12, 30, 24)) + 0.35 * smooth(0.2, 0.6, soft(u * 14, a * 6, 14, 25)))];
  },
  // and the hermit crabs' own: small round grains of two sizes over pitted horn (its two ways the same)
  (u, a) => {
    let h = 0; for (const [k, big, own] of [[13, 0.42, 31], [29, 0.4, 32]]) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const U = 2 * k, x = floor(u * U) + i, y = floor(a * U) + j, m = (x + k) % k, w = (y + k) % k, q = DICE[(m * 17 + w * 241 + own * 1013) & 4095], r = DICE[(m * 29 + w * 131 + own * 577) & 4095], d = hypot(u * U - x - 0.5 - 0.35 * q, a * U - y - 0.5 - 0.35 * r); h = max(h, sqrt(max(0, 1 - (d / (big * (0.75 + 0.3 * q))) ** 2)) * 13 / k * (r > -0.5 ? 1 : 0.2)); }
    return [0.018 * h + 0.006 * soft(u * 40, a * 40, 20, 33), 0.5 + 0.3 * soft(u * 8, a * 8, 4, 34) + 0.2 * soft(u * 30, a * 30, 15, 35)];
  },
];
let drawn = null;
function skins() {
  if (drawn) return drawn;
  const d = new Uint8Array(SW * SH * 4 * SKIN.length), H = new Float32Array(SW * SH), byte = (v) => 255 * clamp(v);
  SKIN.forEach((at, k) => {
    const K = PROFILE[k], o = k * SW * SH * 4; let r = K ? 0 : 0.2, l = K ? 0 : 1; if (K) for (let i = 1; i <= 50; i++) { r = max(r, K.curve(i / 50, 0)); l += hypot(K.curve(i / 50, 0) - K.curve((i - 1) / 50, 0), K.curve(i / 50, 1) - K.curve((i - 1) / 50, 1)); }
    const across = SW / (TAU * r * 0.8) / 2, down = SH / l / 2;       // (a slope is height over the length of the two pixels between)
    let lo = 9, hi = -9;
    for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
      const q = j * SW + i; if (!K && (i >= SW / 2 || j >= SH / 2)) { const p = j % (SH / 2) * SW + i % (SW / 2); H[q] = H[p]; d[o + q * 4 + 3] = d[o + p * 4 + 3]; continue; }      // (the crabs' grain is drawn once and laid four times)
      const [h, tone] = at(i / SW, (j + 0.5) / SH); H[q] = h; lo = min(lo, h); hi = max(hi, h); d[o + q * 4 + 3] = byte(tone);
    }
    for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
      const q = j * SW + i, x = H[j * SW + (i + 1) % SW] - H[j * SW + (i + SW - 1) % SW], y = H[min(SH - 1, j + 1) * SW + i] - H[max(0, j - 1) * SW + i];
      d[o + q * 4] = byte(0.5 + 0.5 * x * across); d[o + q * 4 + 1] = byte(0.5 + 0.5 * y * down); d[o + q * 4 + 2] = byte((H[q] - lo) / (hi - lo));
    }
  });
  drawn = new THREE.DataArrayTexture(d, SW, SH, SKIN.length);
  drawn.wrapS = THREE.RepeatWrapping; drawn.wrapT = THREE.ClampToEdgeWrapping; drawn.minFilter = THREE.LinearMipmapLinearFilter; drawn.magFilter = THREE.LinearFilter; drawn.anisotropy = 4; drawn.generateMipmaps = true; drawn.needsUpdate = true;
  return drawn;
}

// ------------------------------------------------------------------ shaders
// what reaches a corner that a pixel can't work out for itself: the jelly's light, the glow on the ground; and how high it is over the ground
const REACH = /* glsl */`
  vec4 w = texture2D(uWeave, onMap(at.xz)), g = texture2D(uGlowMap, onMap(at.xz));
  float up = at.y - texture2D(uLand, onMap(at.xz)).r;
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - at; float d2 = dot(j, j);
  vL = uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n))) + (g.rgb * 1.6 + uPulse * w.r * 1.2) * exp(-max(0.0, up) * 9.0);
  vAir = vec3(up, 0.45 + 0.55 * canopy(at.xz), 0.0);
  vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vAir.z = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>`;
const SHELLV = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand;
attribute vec3 aTan, aBase, aBand; attribute vec4 aSkin, aLook; attribute float aKind;   // aLook: how worn, how much of its lip is broken off (turns), glowing, which kind it is and a number of its own. aKind: the kind this corner is of
varying vec3 vN, vT, vV, vL, vAir, vBase, vBand; varying vec4 vS, vK; varying float vKind;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec3 at = (m * vec4(position * step(abs(aKind - floor(aLook.w)), 0.5), 1.0)).xyz, n = normalize(mat3(m) * normal);
  vN = n; vT = normalize(mat3(m) * aTan); vV = cameraPosition - at; vS = aSkin; vK = vec4(aLook.xyz, fract(aLook.w)); vBase = aBase; vBand = aBand; vKind = aKind;
  ${REACH}
}`;
const LIGHT = /* glsl */`
uniform vec3 uSky, uUnder, uMoon, uMoonDir, uHaze, uSaltDust;
varying vec3 vN, vV, vL, vAir;
// the open sky, the moon (soft round its edge) and what else reaches it
// (some of it without its blue, or a cream shell goes green in it)
vec3 lightOn(vec3 n) { vec3 l = (mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * vAir.y * max(0.0, dot(n, uMoonDir) + 0.3) / 1.3 + vL) * 1.08; return mix(l, vec3(dot(l, vec3(0.33))), 0.42); }
float shine(vec3 n, vec3 v, float tight) { return pow(max(0.0, dot(n, normalize(v + uMoonDir))), tight); }
`;
const SHELLF = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2DArray uSkin; uniform sampler2D uNoise; uniform vec3 uCorrupt, uPearl, uThroat, uHot; uniform float uT, uSick; uniform vec4 uHeap;
${LIGHT}
varying vec3 vT, vBase, vBand; varying vec4 vS, vK; varying float vKind;
void main() {
  #include <logdepthbuf_fragment>
  float own = vK.w * 7.3, inside = vS.w;
  vec4 mark = texture2D(uNoise, vS.xy * vec2(1.0, 0.7) + own), fine = texture2D(uNoise, vS.xy * vec2(5.0, 3.1) + own);
  float torn = -vS.x - vK.y * (1.0 + 0.5 * (mark.g - 0.5)) - 0.05 * vK.y * fine.b; if (vK.y > 0.0 && torn < 0.0) discard;      // (a broken one's lip ends short, along a ragged line)
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) { n = -n; inside = 1.0; }
  float skin = 1.0 - inside;
  vec4 t = texture(uSkin, vec3(vS.xy, vKind + 0.5)), t2 = texture(uSkin, vec3(vS.xy * vec2(3.0, 2.3) + own, vKind + 0.5));
  // its relief, read from its picture and leant along its growth and down its line
  vec3 T = normalize(vT - n * dot(vT, n)), B = cross(n, T); vec2 lean = ((t.rg - 0.5) * 2.0 * (1.0 - 0.45 * vK.x) + (t2.rg - 0.5) * 0.3) * mix(0.12, 1.0, skin);
  if (!gl_FrontFacing) lean = -lean * 0.8;
  vec3 bent = normalize(n - (T * lean.x + B * lean.y) * 0.95);
  float ndv = max(0.0, dot(bent, v)), edge = pow(1.0 - max(0.0, dot(n, v)), 2.5);
  // colour: its ground, its stripes (none two alike), rubbed pale where it stands up, dark in the grooves and the seam
  float worn = clamp(vK.x + 0.55 * (mark.r - 0.5) + 0.45 * smoothstep(-2.2, -4.5, vS.x) * step(vKind, 1.5), 0.0, 1.0), stripe = t.a * (1.0 - 0.55 * worn) * smoothstep(0.25, 0.42, mark.a + 0.12);
  vec3 col = vBase * (0.74 + 0.42 * mark.r + 0.16 * (fine.g - 0.5)); col = mix(col, vBand * (0.8 + 0.5 * mark.g), stripe * 0.86);
  col *= mix(0.6, 1.1, smoothstep(0.12, 0.62, t.b)) * (0.92 + 0.16 * t2.b); col = mix(col, vBase * 1.18 + 0.03, 0.4 * worn * smoothstep(0.5, 0.85, t.b));
  float seam = max(smoothstep(0.05, 0.0, vS.y) * step(vS.x, -0.12), smoothstep(0.045, -0.01, vS.z)); col *= 1.0 - 0.62 * seam * skin;
  // salt, crusted on its tip, in its grooves and where it lies in the ground
  float sunk = smoothstep(0.007, 0.0, vAir.x + 0.006 * (fine.r - 0.5) - 0.002), crust = clamp(smoothstep(0.62, 0.8, mark.g * 0.55 + fine.g * 0.3 + 0.3 * worn * (1.0 - t.b) + 0.16 * bent.y) * 0.75 + sunk * 0.85, 0.0, 0.9) * mix(0.3, 1.0, skin);
  col = mix(col, uSaltDust * (0.75 + 0.5 * fine.b), crust);
  // its mouth: glazed and pearly at the lip, dark within. (How deep: how far back round the turn)
  float deep = smoothstep(0.03, 0.4, -vS.x - vK.y) * inside, turns_ = ndv * 0.9 + mark.r * 0.9 + vS.y * 0.5;
  vec3 pearl = uPearl * (0.7 + 0.08 * cos(6.2831 * (turns_ + vec3(0.0, 0.33, 0.67)))) * (0.82 + 0.3 * mark.g);
  col = mix(col, mix(pearl, mix(uThroat, vBase * uThroat * 2.0, 0.4), deep), inside * (1.0 - crust * 0.6));
  float dark = (1.0 - 0.62 * deep) * (1.0 - 0.5 * seam * skin) * mix(0.36, 1.0, smoothstep(-0.002, 0.026, vAir.x));
  // down among the others of the heap it is dark (uHeap: its middle on the ground, how far round, how high)
  vec2 off = (vV.xz - cameraPosition.xz) * -1.0 - uHeap.xy; float dome = uHeap.w * max(0.0, 1.0 - dot(off, off) / (uHeap.z * uHeap.z)) - vAir.x; dark *= mix(1.0, 0.4, smoothstep(0.0, 0.05, dome));
  col *= lightOn(bent) * dark;
  float gloss = mix(0.55 * (1.0 - worn) * (1.0 - crust) + 0.08, 0.9 * (1.0 - 0.8 * deep), inside);
  col += uMoon * (shine(bent, v, 46.0) * 0.55 + shine(bent, v, 11.0) * 0.1) * gloss * dark;
  col += uSky * edge * (0.1 + 0.25 * gloss) * dark;
  col += (1.0 - uSick) * uPearl * (0.6 + 0.4 * cos(6.2831 * (turns_ + vec3(0.0, 0.33, 0.67)))) * (0.03 + 0.22 * edge) * dark * (1.0 - crust);                    // healed, a breath of pearl all over
  // the shore's corruption: a few thin streaks along its growth, broken into grains that glow, with a stray grain or two beside them
  float run = abs(texture2D(uNoise, vS.xy * vec2(0.62, 0.3) + own * 1.7).r - 0.5), some = smoothstep(0.52, 0.6, texture2D(uNoise, vS.xy * vec2(0.37, 0.21) + own).a), grit = texture2D(uNoise, vS.xy * vec2(7.0, 4.3)).b;
  float hot = uSick * some * skin * (smoothstep(1.0, 0.35, run / (0.008 + 0.034 * fine.r)) * (0.12 + 0.95 * smoothstep(0.44, 0.56, grit)) + smoothstep(0.085, 0.02, run) * smoothstep(0.62, 0.7, grit) * 0.8) * (0.75 + 0.25 * sin(uT * 3.1 + vS.x * 9.0));
  col = mix(col, uCorrupt * 1.15, min(1.0, hot)) + uCorrupt * uSick * some * skin * smoothstep(0.1, 0.0, run) * 0.09;
  // thrown: its edge and its ridges lit in her Warnings' purple
  col += uHot * vK.z * (1.7 * pow(1.0 - max(0.0, dot(n, v)), 1.6) + 0.13 * t.b * skin + 0.025);
  gl_FragColor = vec4(mix(col, uHaze, vAir.z), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// the dark something lies in: a soft round patch that takes the shape of the ground (aLook: how dark)
const DARKV = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand; attribute float aDark; varying vec3 vP;
void main() {
  vec3 at = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; at.y = max(at.y, texture2D(uLand, onMap(at.xz)).r + 0.003);
  vP = vec3(position.xz, aDark); vec4 mv = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mv; vP.z *= 1.0 - hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const DARKF = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP;
void main() {
  #include <logdepthbuf_fragment>
  float k = max(0.0, 1.0 - dot(vP.xy, vP.xy)); gl_FragColor = vec4(0.0, 0.0, 0.0, vP.z * k * k);
}`;

const colour = (n, d) => lit('shellwarden-' + n, d);
const uniformsOf = (world, more) => ({ ...world.uniforms, uSkin: { value: skins() }, uSaltDust: { value: colour('shell-salt', '#a9b0bc') }, uPearl: { value: colour('shell-pearl', '#e2c9c8') }, uThroat: { value: colour('shell-throat', '#3a1c18') }, uHot: { value: lit('hostile-shellwarden', '#b030f0') }, uHeap: { value: new THREE.Vector4(0, 0, 1, -1) }, uSick: { value: 0 }, ...more });
// their colours: [ground, stripes], and what each kind comes in
const DYES = () => { const c = Object.fromEntries([['cream', '#e4c8b0'], ['sand', '#bb8c69'], ['rust', '#7a3a20'], ['slate', '#57536a'], ['violet', '#75688a']].map(([n, d]) => [n, colour('shell-' + n, d)])); return [[c.cream, c.rust], [c.cream, c.sand], [c.sand, c.rust], [c.cream, c.slate], [c.violet, c.slate], [c.cream, c.violet], [c.sand, c.slate]]; };
const COATS = [[0, 1, 5, 2, 0, 3], [3, 4, 0, 5, 6, 2], [1, 2, 6, 0]];   // the dyes of the whelks, the turbans and the augers

// shells drawn together: an instanced mesh of `room` of one kind, or (kind -1) of any
class Bed {
  constructor(material, kind, room, name) {
    const g = new THREE.BufferGeometry(), P = [], N = [], T = [], S = [], K = [], ix = [], ends = [0, 0, 0];
    cuts().forEach((all, c) => { for (const k of kind < 0 ? [0, 1, 2] : [kind]) { const s = all[k], k0 = P.length / 3; for (const [to, from] of [[P, s.P], [N, s.N], [T, s.T], [S, s.S]]) for (const v of from) to.push(v); for (let i = 0; i < s.P.length / 3; i++) K.push(k); for (const i of s.ix) ix.push(i + k0); ends[c] += s.ix.length; } });
    const f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n), each = (n) => new THREE.InstancedBufferAttribute(new Float32Array(room * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N, 3)); g.setAttribute('aTan', f(T, 3)); g.setAttribute('aSkin', f(S, 4)); g.setAttribute('aKind', f(K, 1)); g.setIndex(ix);
    g.setAttribute('aLook', this.look = each(4)); g.setAttribute('aBase', this.base = each(3)); g.setAttribute('aBand', this.band = each(3));
    const m = this.mesh = new THREE.InstancedMesh(g, material, room); keepOut(m, name); this.room = room; for (let i = 0; i < room; i++) m.setMatrixAt(i, NONE); drawByEye(m, ends);
  }
  put(i, at, turn, size) { this.mesh.setMatrixAt(i, _m.compose(at, turn, _s.setScalar(size))); this.mesh.instanceMatrix.needsUpdate = true; }
  hide(i) { this.mesh.setMatrixAt(i, NONE); this.mesh.instanceMatrix.needsUpdate = true; }
  dress(i, { kind, dye, worn = 0.2, torn = 0, own = 0 }) { this.look.setXYZW(i, worn, torn, 0, kind + 0.02 + 0.95 * own); this.base.setXYZ(i, dye[0].r, dye[0].g, dye[0].b); this.band.setXYZ(i, dye[1].r, dye[1].g, dye[1].b); this.look.needsUpdate = this.base.needsUpdate = this.band.needsUpdate = true; }
  glow(i, k) { if (this.look.getZ(i) !== k) { this.look.setZ(i, k); this.look.needsUpdate = true; } }
}
// drawn from points of the world, never walked into nor faded for the camera; culled by one ball kept round all of its kind
function keepOut(m, name) { m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.boundingSphere = new THREE.Sphere(V(), 0); return m; }
// soft dark patches on the ground under things
class Dark {
  constructor(uniforms, room, name) {
    const g = new THREE.CircleGeometry(1, 14).rotateX(-PI / 2), P = [0, 0, 0], ix = [], R = 3, A = 14;      // (rings, so it can follow the ground's bumps)
    for (let r = 1; r <= R; r++) for (let a = 0; a < A; a++) { P.push(cos(a / A * TAU) * r / R, 0, sin(a / A * TAU) * r / R); const k = 1 + (r - 1) * A + a, n = 1 + (r - 1) * A + (a + 1) % A; if (r === 1) ix.push(0, n, k); else ix.push(k - A, n - A, k, n - A, n, k); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.setIndex(ix); g.setAttribute('aDark', this.dark = new THREE.InstancedBufferAttribute(new Float32Array(room), 1).setUsage(THREE.DynamicDrawUsage));
    const m = this.mesh = keepOut(new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: DARKV, fragmentShader: DARKF, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), room), name); m.renderOrder = 1;
    for (let i = 0; i < room; i++) m.setMatrixAt(i, NONE);
  }
  // under something `up` over the ground at (x, y, z), r round
  put(i, x, y, z, r, up, k = 0.75) { this.dark.setX(i, k * clamp(1 - up / (r * 2.2)) ** 1.5); this.dark.needsUpdate = true; this.mesh.setMatrixAt(i, _m.makeScale(r * (1 + up * 4), 1, r * (1 + up * 4)).setPosition(x, y, z)); this.mesh.instanceMatrix.needsUpdate = true; }
  hide(i) { this.mesh.setMatrixAt(i, NONE); this.mesh.instanceMatrix.needsUpdate = true; }
}

// ------------------------------------------------------------------ the heap
// balls that fill each kind of shell, for piling them up: [x, y, z, r], a shell 1 long
const balls = PROFILE.map((K, k) => { let out = null; return () => { if (out) return out; const { P, S } = kinds()[k], n = 9; out = [];
  for (let b = 0; b < n; b++) { let x0 = 9, x1 = -9, z0 = 9, z1 = -9; const y0 = -0.5 + b / n, y1 = y0 + 1 / n; for (let i = 0, j = 0; i < P.length; i += 3, j += 4) if (S[j + 3] === 0 && P[i + 1] >= y0 && P[i + 1] <= y1) { x0 = min(x0, P[i]); x1 = max(x1, P[i]); z0 = min(z0, P[i + 2]); z1 = max(z1, P[i + 2]); } if (x1 > x0) out.push([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0.235 * (x1 - x0 + z1 - z0)]); }
  let x = 0, y = 0, z = 0, m = 0; for (let i = 0, j = 0; i < P.length; i += 3, j += 4) if (S[j + 3] === 1 && S[j] > -0.03 && S[j] < 0.02) { x += P[i]; y += P[i + 1]; z += P[i + 2]; m++; }
  out.push([x / m, y / m, z / m, 0.42 * (K.curve(K.cover, 1) - K.line[0][1]) / K.long]);      // (its open mouth, that nothing pokes into it)
  return out; }; });
// what lies in it, the big ones first and in the order they came to lie there, so the last of them lie on the others: [kind, size (m), how much of its lip is gone (turns), how far out it fell, over a radian apart]
const HOARD = [[0, 0.108, 0, 0.055], [1, 0.082, 0, 0.06], [0, 0.098, 0.2, 0.062], [2, 0.11, 0, 0.07], [1, 0.074, 0, 0.07], [0, 0.09, 0, 0.064], [2, 0.098, 0, 0.09], [0, 0.082, 0, 0.02], [1, 0.068, 0, 0.034], [2, 0.09, 0, 0.03], [0, 0.092, 0, 0.012], [1, 0.062, 0.16, 0.05], [2, 0.078, 0, 0.028], [0, 0.074, 0, 0.012],
  [0, 0.044, 0.28, 0.135], [1, 0.036, 0, 0.125], [2, 0.046, 0, 0.14], [1, 0.024, 0, 0.155], [0, 0.03, 0, 0.15], [2, 0.03, 0.3, 0.165], [1, 0.03, 0.24, 0.17], [0, 0.022, 0, 0.12]];
const BIG = 14;

export class Shells {
  // world: the shore ({ uniforms, land }); home: the Shellwarden's spot; holder: a Group drawn from world points. Everything here is given and kept in the world's own points but the heap's spot
  constructor(world, home, holder) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.sick = 1;
    this.uniforms = uniformsOf(world); const dyes = DYES();
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SHELLV, fragmentShader: SHELLF, side: THREE.DoubleSide });
    const n = [0, 0, 0], random = dice(4242), times = [0, 0, 0];
    this.lying = HOARD.map(([kind, size, torn], i) => ({ kind, size, torn, slot: n[kind]++, i, at: V(), turn: Qt(), here: true, up: 0, worn: 0.1 + 0.5 * random() ** 2, own: random(), dye: dyes[COATS[kind][times[kind]++ % COATS[kind].length]] }));   // what is in the heap: read, not written, by her fight
    this.first = n; this.loose = Array.from({ length: LOOSE }, () => ({ on: false, kind: 0, size: 0.08, at: V(), turn: Qt() })); this.coats = COATS.map((c) => c.map((i) => dyes[i]));
    this.beds = n.map((room, k) => new Bed(this.material, k, room + LOOSE, ['whelks', 'turbans', 'augers'][k])); this.dark = new Dark(this.uniforms, HOARD.length + LOOSE, 'shells dark');
    this.ball = new THREE.Sphere(V(), 0); this.middle = V(); this.round = 0;
    for (const s of this.lying) this.beds[s.kind].dress(s.slot, s);
    holder.add(...this.beds.map((b) => b.mesh), this.dark.mesh); this.reset();
  }
  // lays the heap, its middle at { x, z } from her spot. They fall one by one, each till it lies on the ground or on those before it, and stays
  heap({ x, z }) {
    const X = this.home.x + x, Z = this.home.z + z, { at } = this.land, random = dice(977), laid = []; let high = 0;
    this.lying.forEach((s, i) => {
      const [, size, , far] = HOARD[i], turn = i * 2.4 + 0.9 * random(), r = far * (0.8 + 0.4 * random()), own = balls[s.kind](), I = 0.07 * size * size, big = i < BIG;
      // lying on its side, mostly: its spire any way round, a little up or down, its mouth any way
      s.turn.setFromUnitVectors(UP, _a.set(cos(turn * 1.7 + 1), 0.55 * (random() - 0.35), sin(turn * 1.7 + 1)).normalize()).multiply(_q.setFromAxisAngle(UP, random() * TAU));
      s.at.set(X + cos(turn) * r, 0, Z + sin(turn) * r); s.at.y = at(s.at.x, s.at.z) + size * 0.5 + (big && i > 6 ? 0.075 : 0.01);
      const here = own.map(() => V()), place = () => own.forEach(([a, b, c, q], k) => here[k].set(a, b, c).multiplyScalar(size).applyQuaternion(s.turn).add(s.at));
      const push = (k, n, by) => { _c.copy(here[k]).sub(s.at).addScaledVector(n, -own[k][3] * size); _d.crossVectors(_c, n); const l = by / (1 + _d.lengthSq() / I); s.at.addScaledVector(n, l); _d.multiplyScalar(l / I); const w = min(0.25, _d.length()); if (w > 1e-6) s.turn.premultiply(_q.setFromAxisAngle(_d.normalize(), w)); place(); };
      place();
      for (let q = 0; q < 170; q++) {
        const drop = q < 120 ? 0.002 : 0.0005; s.at.y -= drop; for (const p of here) p.y -= drop;
        for (let k = 0; k < own.length; k++) {
          const p = here[k], ball = own[k][3] * size, g = at(p.x, p.z), e = 0.012; _n.set(at(p.x - e, p.z) - at(p.x + e, p.z), 2 * e, at(p.x, p.z - e) - at(p.x, p.z + e)).normalize();
          const deep = (g - p.y) * _n.y + ball * 0.86; if (deep > 0) push(k, _n, deep);          // (its fattest part sinks a little into the salt)
          for (const o of laid) if (o.p.distanceToSquared(here[k]) < (o.r + ball) ** 2) { _n.subVectors(here[k], o.p); const d = _n.length() || 1e-4; push(k, _n.multiplyScalar(1 / d), o.r + ball - d); }
        }
      }
      for (let k = 0; k < own.length; k++) laid.push({ p: here[k].clone(), r: own[k][3] * size * 0.97 });
      s.up = Infinity; for (let k = 0; k < own.length; k++) s.up = min(s.up, here[k].y - own[k][3] * size - at(here[k].x, here[k].z)); s.up = max(0, s.up);
      high = max(high, s.at.y + size * 0.2 - at(X, Z)); s.here = true; this.show(s);
    });
    this.uniforms.uHeap.value.set(X, Z, 0.2, high * 0.92); this.middle.set(X, at(X, Z) + high / 2, Z); this.round = 0.27; this.fit();
  }
  show(s) { const b = this.beds[s.kind]; if (s.here) { b.put(s.slot, s.at, s.turn, s.size); this.dark.put(s.i, s.at.x, s.at.y - s.up - s.size * 0.25, s.at.z, s.size * 0.72, s.up, 0.62); } else { b.hide(s.slot); this.dark.hide(s.i); } }
  // which of the heap's big shells to take next: the last to have fallen, so nothing lies on it. It is gone from the heap till heapPut (-1: none left).
  // `lying[h]` has its kind, size, at and turn, to begin from
  heapPick() { for (let i = BIG - 1; i >= 0; i--) { const s = this.lying[i]; if (s.here && !s.torn) { s.here = false; this.show(s); return i; } } return -1; }
  heapPut(h) { const s = this.lying[h]; if (s && !s.here) { s.here = true; this.show(s); } }

  // a shell in play: a kind (WHELK, TURBAN, AUGER) and how long (m). like: a heap shell's index, to be that very one. -> its number, or -1 when LOOSE are out already
  take(kind, size, like = -1) {
    const i = this.loose.findIndex((l) => !l.on); if (i < 0) return -1;
    const l = this.loose[i], s = this.lying[like]; l.on = true; l.kind = s ? s.kind : kind; l.size = size; this.beds[l.kind].dress(this.first[l.kind] + i, s || { kind, dye: this.coats[kind][i % this.coats[kind].length], own: hash(i + kind * 7), worn: 0.15 }); return i;
  }
  // where it is now (the world's points), and how hot its edge is, 0..1
  set(i, at, turn, glow = 0) {
    const l = this.loose[i]; if (!l?.on) return; const b = this.beds[l.kind], k = this.first[l.kind] + i; l.at.copy(at); l.turn.copy(turn); b.put(k, at, turn, l.size); b.glow(k, glow);
    const y = this.land.at(at.x, at.z); this.dark.put(HOARD.length + i, at.x, y, at.z, l.size * 0.6, max(0, at.y - y - l.size * 0.3), 0.6);
  }
  give(i) { const l = this.loose[i]; if (!l?.on) return; l.on = false; this.beds[l.kind].hide(this.first[l.kind] + i); this.dark.hide(HOARD.length + i); }
  // the ball round all that is drawn, for culling; and no shell sent that is not out
  fit() { const b = this.ball; b.center.copy(this.middle); b.radius = this.round; for (const l of this.loose) if (l.on) { _sphere.center.copy(l.at); _sphere.radius = l.size * 1.2; b.union(_sphere); } for (let k = 0; k < 3; k++) { const m = this.beds[k].mesh; m.boundingSphere.copy(b); m.count = this.first[k]; for (let i = 0; i < LOOSE; i++) if (this.loose[i].on && this.loose[i].kind === k) m.count = this.first[k] + i + 1; } this.dark.mesh.boundingSphere.copy(b); }
  update(dt) { this.t += dt; this.uniforms.uSick.value = this.sick; this.fit(); }
  reset() { this.sick = 1; for (let i = 0; i < LOOSE; i++) this.give(i); for (const s of this.lying) if (!s.here) { s.here = true; this.show(s); } this.update(0); }
  dispose() { for (const m of [...this.beds.map((b) => b.mesh), this.dark.mesh]) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } this.material.dispose(); this.dark.mesh.material.dispose(); }
}

// ------------------------------------------------------------------ Shellkin
// The crab, 1 long from its tail end to its folded claws' tips, about: its shield's middle over its own spot, z ahead, y up. Its bones: the body, three
// down its soft tail, two eyestalks, two feelers, three a claw (arm, palm, thumb), three a leg (thigh, shin, claw). A bone's own z runs down it and its y is the way its knee points.
// Two pairs of legs to walk on, as a hermit crab has; its last two pairs are small and stay in the shell
const CRABS = 3, B_TAIL = 1, B_EYE = 4, B_WHIP = 6, B_CLAW = 8, B_LEG = 14, BONES = 26;
const ARM = 0.2, PALM = 0.36, THUMB = 0.185, THIGH = 0.31, SHIN = 0.28, TOE = 0.29, BODY = 0.31, OUT = 0.8;   // how long each is, how high its body rides, how far ahead of its shell it stands when it is out of it
const HIP = [[0.12, -0.05, 0.07], [0.125, -0.045, -0.04]], FOOT = [[0.56, 0.42], [0.72, -0.02]], SHOULDER = [0.085, -0.045, 0.15];
const HORN = 0, SOFT = 1, EYE = 2, WHIP = 3;                           // what the shader paints
let crab = null;
function crabShape() {
  if (crab) return crab;
  const P = [], N = [], F = [], B = [], ix = [];
  // a tube of n rings and s sides down a bone's z: ring(u) -> [z, half wide, half high, aside, up]. paint(u) -> [what, how dark a band 0..1]. bone(z) -> [a, b, how much of b]. girth: for its grain
  const tube = (n, s, ring, paint, bone, around = 1, along = 1) => {
    const k0 = P.length / 3, rows = Array.from({ length: n }, (_, i) => ring(i / (n - 1))), norm = [];
    for (const [z, a, b, x, y] of rows) for (let j = 0; j <= s; j++) { const w = j / s * TAU, c = cos(w), e = sin(w); P.push((x || 0) + a * c, (y || 0) + b * e, z); norm.push(0, 0, 0); }
    const tri = (a, b, c) => { ix.push(k0 + a, k0 + b, k0 + c); _a.fromArray(P, (k0 + a) * 3); _b.fromArray(P, (k0 + b) * 3).sub(_a); _c.fromArray(P, (k0 + c) * 3).sub(_a); _b.cross(_c); for (const q of [a, b, c]) { norm[q * 3] += _b.x; norm[q * 3 + 1] += _b.y; norm[q * 3 + 2] += _b.z; } };
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < s; j++) { const k = i * (s + 1) + j; tri(k, k + 1, k + s + 1); tri(k + 1, k + s + 2, k + s + 1); }
    const back = rows[n - 1][0] < rows[0][0] ? -1 : 1;                 // (a tail runs the other way)
    for (let i = 0; i < n; i++) { const p = paint(i / (n - 1)); for (let c = 0; c < 3; c++) { const a = (i * (s + 1)) * 3 + c, b = a + s * 3; norm[a] = norm[b] = norm[a] + norm[b]; }
      for (let j = 0; j <= s; j++) { const q = (i * (s + 1) + j) * 3; _n.set(norm[q], norm[q + 1], norm[q + 2]); if (_n.lengthSq() < 1e-14) _n.set(0, 0, i ? back : -back); _n.normalize().multiplyScalar(back < 0 ? -1 : 1); if (back < 0 && (i === 0 || i === n - 1) && abs(_n.z) === 1) _n.z *= -1; N.push(_n.x, _n.y, _n.z); F.push(p[0], p[1], j / s * around, i / (n - 1) * along); B.push(...bone(rows[i][0])); } }
    if (back < 0) for (let i = ix.length - (n - 1) * s * 6; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  };
  const line = (K) => (u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], k = clamp((u - a[0]) / (b[0] - a[0])), e = k * k * (3 - 2 * k) * 0.5 + k * 0.5; return a.slice(1).map((v, c) => mix(v, b[c + 1], e)); };
  const on = (b) => () => [b, b, 0], horn = (from, to) => (u) => [HORN, max(smooth(from, 0, u), smooth(to, 1, u))];
  // the shield: a blunt front with a small point between the eyes, widest behind; a dark seam across it
  const back = line([[0, -0.215, 0.05, 0.05, 0, 0.01], [0.08, -0.205, 0.115, 0.085, 0, 0.005], [0.3, -0.12, 0.15, 0.112, 0, 0.004], [0.55, 0.0, 0.142, 0.115, 0, 0.004], [0.8, 0.12, 0.112, 0.088, 0, 0.012], [0.93, 0.175, 0.075, 0.05, 0, 0.026], [1, 0.205, 0.012, 0.008, 0, 0.05]]);
  tube(11, 14, back, (u) => [HORN, 0.9 * bell(u, 0.57, 0.035) + 0.35 * bell(u, 0.05, 0.08)], on(0), 1.3, 0.8);
  for (const e of [1, -1]) tube(5, 5, line([[0, 0.13, 0.026, 0.03, e * 0.035, -0.035], [0.5, 0.2, 0.026, 0.026, e * 0.035, -0.07], [1, 0.205, 0.006, 0.008, e * 0.016, -0.135]]), horn(0.1, 0.5), on(0), 0.4, 0.3);   // (its mouth's little hands)
  // the soft tail: pale, ringed, a hook at its end
  tube(14, 9, (u) => { const z = -0.18 - 0.72 * u, r = (0.05 + 0.075 * smooth(0, 0.22, u)) * (1 - 0.55 * u) * (1 - 0.85 * smooth(0.9, 1, u)) * (1 + 0.05 * cos(u * TAU * 6)); return [z, r, r * 0.95, 0, 0.004]; }, (u) => [SOFT, 0.5 + 0.5 * cos(u * TAU * 6) + 0.8 * smooth(0.9, 1, u)], (z) => { const q = clamp((-0.18 - z) / 0.24, 0, 2.99), i = floor(q), k = smooth(0.1, 0.9, q - i); return [i ? B_TAIL + i - 1 : 0, B_TAIL + i, k]; }, 1, 1.6);
  for (const e of [0, 1]) {
    tube(5, 6, line([[0, -0.01, 0.026, 0.026], [0.45, 0.06, 0.017, 0.017], [0.8, 0.118, 0.021, 0.021], [1, 0.13, 0.02, 0.02]]), (u) => [HORN, 0.25 + 0.5 * bell(u, 0.6, 0.15)], on(B_EYE + e), 0.3, 0.4);
    tube(5, 8, (u) => { const a = -0.45 + (PI / 2 + 0.45) * u; return [0.142 + 0.03 * sin(a), 0.029 * cos(a) + 0.0004, 0.031 * cos(a) + 0.0004]; }, () => [EYE, 0], on(B_EYE + e));
    tube(9, 3, (u) => [0.62 * u, mix(0.011, 0.0022, sqrt(u)), mix(0.011, 0.0022, sqrt(u)), (e ? -1 : 1) * 0.16 * u * u, 0.1 * sin(u * 2.2) - 0.02 * u], (u) => [WHIP, u], on(B_WHIP + e), 0.1, 4);
    // a claw: its arm, a heavy palm running out into the lower finger, the thumb over it
    const k = e ? 0.8 : 1, c = B_CLAW + e * 3;                         // (its left is the big one)
    tube(6, 7, line([[0, -0.015, 0.03 * k, 0.03 * k], [0.35, 0.06, 0.042 * k, 0.046 * k], [0.8, ARM * 0.92, 0.054 * k, 0.058 * k], [1, ARM + 0.02, 0.03 * k, 0.03 * k]]), horn(0.12, 0.8), on(c), 0.6, 0.6);
    tube(10, 10, line([[0, -0.02, 0.018 * k, 0.02 * k], [0.07, 0.0, 0.045 * k, 0.048 * k], [0.3, 0.09, 0.075 * k, 0.088 * k, 0, 0], [0.5, 0.17, 0.07 * k, 0.082 * k, 0, -0.008], [0.62, 0.215, 0.042 * k, 0.042 * k, 0, -0.045 * k], [0.82, 0.295, 0.028 * k, 0.026 * k, 0, -0.046 * k], [1, PALM, 0.004, 0.005, 0, -0.02 * k]]), (u) => [HORN, max(0.9 * smooth(0.08, 0, u), 1.6 * smooth(0.78, 1, u))], on(c + 1), 0.9, 0.9);
    tube(7, 7, line([[0, -0.015, 0.02 * k, 0.022 * k, 0, 0], [0.15, 0.015, 0.036 * k, 0.034 * k, 0, 0], [0.5, 0.09, 0.03 * k, 0.03 * k, 0, 0.012], [0.8, 0.145, 0.019 * k, 0.018 * k, 0, 0.0], [1, THUMB, 0.003, 0.004, 0, -0.03 * k]]), (u) => [HORN, max(0.8 * smooth(0.1, 0, u), 1.6 * smooth(0.6, 1, u))], on(c + 2), 0.5, 0.5);
  }
  for (let l = 0; l < 4; l++) {
    const b = B_LEG + l * 3;                                           // flat-sided thighs, a knuckle at the knee, long bowed toes with dark points
    tube(6, 7, line([[0, -0.015, 0.02, 0.024], [0.2, 0.05, 0.034, 0.046], [0.6, 0.19, 0.031, 0.048], [0.9, THIGH * 0.95, 0.029, 0.037], [1, THIGH + 0.012, 0.016, 0.02]]), horn(0.12, 0.8), on(b), 0.5, 0.9);
    tube(8, 7, line([[0, -0.022, 0.014, 0.016], [0.1, 0.0, 0.03, 0.034], [0.27, 0.065, 0.028, 0.034], [0.36, 0.1, 0.02, 0.023], [0.62, 0.18, 0.026, 0.029], [0.92, SHIN * 0.96, 0.021, 0.024], [1, SHIN + 0.01, 0.012, 0.014]]), (u) => [HORN, max(max(smooth(0.1, 0, u), 0.9 * bell(u, 0.36, 0.05)), 0.8 * smooth(0.85, 1, u))], on(b + 1), 0.4, 0.9);
    tube(7, 6, line([[0, -0.015, 0.012, 0.014], [0.1, 0.012, 0.02, 0.022, 0, 0.002], [0.4, 0.11, 0.0165, 0.018, 0, 0.012], [0.75, 0.21, 0.0105, 0.0115, 0, 0.01], [1, TOE, 0.0012, 0.0014, 0, -0.012]]), (u) => [HORN, max(0.6 * smooth(0.12, 0, u), 0.45 * bell(u, 0.45, 0.13) + 1.8 * smooth(0.72, 0.95, u))], on(b + 2), 0.3, 0.9);
  }
  return crab = { P, N, F, B, ix };
}
const CRABV = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand, uBones; attribute vec4 aFx; attribute vec3 aBone; attribute float aWho;
varying vec3 vN, vV, vL, vAir; varying vec4 vFx;
mat4 bone(float b) { int y = int(aWho * ${BONES}.0 + b + 0.5); return transpose(mat4(texelFetch(uBones, ivec2(0, y), 0), texelFetch(uBones, ivec2(1, y), 0), texelFetch(uBones, ivec2(2, y), 0), vec4(0.0, 0.0, 0.0, 1.0))); }
void main() {
  mat4 m = bone(aBone.x); if (aBone.z > 0.0) m = m * (1.0 - aBone.z) + bone(aBone.y) * aBone.z;
  vec3 at = (m * vec4(position, 1.0)).xyz, n = normalize(mat3(m) * normal + 1e-9);
  vN = n; vV = cameraPosition - at; vFx = aFx;
  ${REACH}
}`;
const CRABF = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2DArray uSkin; uniform sampler2D uNoise; uniform vec3 uLeg, uBand, uBelly, uEyeball, uPearl;
${LIGHT}
varying vec4 vFx;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float soft = step(0.5, vFx.x) * step(vFx.x, 1.5), eye = step(1.5, vFx.x) * step(vFx.x, 2.5), horn = step(vFx.x, 0.5), dark = mix(0.3, 1.0, smoothstep(-0.001, 0.012, vAir.x));
  // its grain leans the light: which way across and along run on the screen, from its own place on the limb
  vec4 t = texture(uSkin, vec3(vFx.zw * 0.42, 3.5)); vec3 dx = dFdx(vV), dy = dFdy(vV); vec2 ux = dFdx(vFx.zw), uy = dFdy(vFx.zw);
  vec3 p2 = cross(dy, n), p1 = cross(n, dx), T = p2 * ux.x + p1 * uy.x, B = p2 * ux.y + p1 * uy.y; vec2 lean = (t.rg - 0.5) * (horn * 1.5 + soft * 0.4);
  vec3 bent = normalize(n + (T * lean.x + B * lean.y) * inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)));
  vec4 mark = texture2D(uNoise, vFx.zw * vec2(0.5, 0.37));
  float band = clamp(vFx.y + 0.35 * (mark.g - 0.5), 0.0, 1.0), tip = smoothstep(1.0, 1.5, vFx.y), rim = pow(1.0 - max(0.0, dot(n, v)), 2.2);
  vec3 col = mix(uLeg * (0.72 + 0.6 * t.a), uBand, smoothstep(0.12, 0.7, band) * 0.85) * mix(0.72, 1.12, smoothstep(0.1, 0.7, t.b)); col = mix(col, uBelly * 0.9, 0.3 * smoothstep(0.55, 0.95, t.b) * (1.0 - band)); col = mix(col, uBand * 0.25, tip);   // (its grains rubbed pale, its points black)
  col = mix(col, uBelly * (0.8 + 0.35 * mark.g) * mix(vec3(1.0), vec3(0.86, 0.6, 0.56), clamp(vFx.y, 0.0, 1.0)), soft); col = mix(col, uEyeball, eye); col = mix(col, uLeg * 0.8, step(2.5, vFx.x));
  vec3 l = lightOn(bent); col *= l * dark; col += soft * uBelly * uBelly * (0.12 + 0.35 * rim) * l;                                 // (light goes into its soft tail)
  col += uMoon * (shine(bent, v, 40.0) * (0.45 * horn + 0.4 * soft + 1.6 * eye) + shine(n, v, 9.0) * 0.12) * dark + uSky * rim * (0.16 + 0.3 * eye) * dark;
  col += eye * smoothstep(0.955, 0.985, dot(n, normalize(v + vec3(0.0, 0.75, 0.0)))) * 0.7;                                             // a glint in each eye, wherever it is seen from
  gl_FragColor = vec4(mix(col, uHaze, vAir.z), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// how each kind of shell is worn: its spire back, down and to one side, its mouth down and a little ahead (squared up below); how far back of the crab's middle its mouth is, in shells. And `low`: how far its lowest point is under its middle then
const WORN = [{ up: [0.5, -0.3, -0.8], mouth: [0, -0.86, 0.5], back: 0.13 }, { up: [0.62, 0.12, -0.78], mouth: [0.1, -0.7, 0.7], back: 0.28 }, { up: [0.34, -0.2, -0.92], mouth: [0, -0.9, 0.42], back: 0.07 }];
function worn(k) {
  const W = WORN[k]; if (W.turn) return W;
  const y = V().fromArray(W.up).normalize(), z = V().fromArray(W.mouth); z.addScaledVector(y, -z.dot(y)).normalize(); W.turn = Qt().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z));
  const { P, S } = kinds()[k], lip = V(); let m = 0; W.low = 0;
  for (let i = 0, j = 0; i < P.length; i += 3, j += 4) { _p.fromArray(P, i); if (S[j + 3] === 1 && S[j] > -0.03 && S[j] < 0.02) { lip.add(_p); m++; } W.low = max(W.low, -_p.applyQuaternion(W.turn).y); }
  W.lip = lip.multiplyScalar(1 / m).applyQuaternion(W.turn); return W;   // where its mouth is, from its middle
}
const REACHES = [[0.045, TURBAN, 0.058], [0.034, WHELK, 0.055], [0.025, TURBAN, 0.032]], EMPTY = 4;   // the three: how big (m), and the shell each comes in
const wrap = (a) => a - TAU * floor(a / TAU + 0.5);

export class Shellkin {
  // as Shells: `holder` is a Group drawn from world points. All its x and z are from `home`. 0 is the biggest
  constructor(world, home, holder) {
    this.home = home.clone(); this.land = world.land; this.t = 0; this.shown = 0; const dyes = DYES();
    const n = CRABS * BONES, data = this.data = new Float32Array(n * 12), bones = this.bones = new THREE.DataTexture(data, 3, n, THREE.RGBAFormat, THREE.FloatType); bones.needsUpdate = true;
    this.uniforms = uniformsOf(world, { uBones: { value: bones }, uLeg: { value: colour('crab-leg', '#cc7238') }, uBand: { value: colour('crab-band', '#74301a') }, uBelly: { value: colour('crab-belly', '#dba08c') }, uEyeball: { value: colour('crab-eye', '#0c0a0e') } });
    const s = crabShape(), g = new THREE.InstancedBufferGeometry(), f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(s.P, 3)); g.setAttribute('normal', f(s.N, 3)); g.setAttribute('aFx', f(s.F, 4)); g.setAttribute('aBone', f(s.B, 3)); g.setAttribute('aWho', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 2]), 1)); g.setIndex(s.ix); g.instanceCount = CRABS; g.boundingSphere = new THREE.Sphere(V(), 1);
    this.body = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: CRABV, fragmentShader: CRABF })); this.body.name = 'shellkin'; this.body.userData.noCollide = this.body.userData.noCameraFade = true; this.body.matrixAutoUpdate = this.body.matrixWorldAutoUpdate = false;
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SHELLV, fragmentShader: SHELLF, side: THREE.DoubleSide });
    this.bed = new Bed(this.material, -1, CRABS + EMPTY, 'shellkin shells'); this.dark = new Dark(this.uniforms, CRABS + EMPTY, 'shellkin dark');
    this.look = (kind, own) => ({ kind, own, worn: 0.12, dye: dyes[COATS[kind][floor(own * 97) % COATS[kind].length]] });
    this.crabs = REACHES.map(([size], i) => ({ i, on: false, size, kind: 0, shell: 0, own: 0, x: 0, z: 0, y: 0, yaw: 0, tx: 0, tz: 0, v: 0, pace: 0, out: 1, scare: 0, lift: 0, roll: 0, side: i % 2 ? 1 : -1, act: 0, at: 0, bare: 0, to: null, mx: 0, mz: 0, look: 0,
      feet: Array.from({ length: 4 }, () => ({ x: 0, z: 0, fx: 0, fz: 0, k: 1 })) }));
    this.empties = Array.from({ length: EMPTY }, () => ({ on: false, kind: 0, size: 0, own: 0, x: 0, z: 0, yaw: 0, claimed: false }));   // shells lying about, by where a crab wearing them would stand
    holder.add(this.body, this.bed.mesh, this.dark.mesh); this.meshes = [this.body, this.bed.mesh, this.dark.mesh]; this.hideAll();
  }
  hideAll() { for (const c of this.crabs) { c.on = false; c.act = 0; c.to = null; } for (const e of this.empties) { e.on = e.claimed = false; } for (let i = 0; i < CRABS + EMPTY; i++) { this.bed.hide(i); this.dark.hide(i); } this.data.fill(0); for (const m of this.meshes) m.visible = false; this.shown = 0; }
  // crab i, in its own first shell, at (x, z), looking `yaw` (0: +z)
  show(i, x, z, yaw = 0) {
    const c = this.crabs[i], [, kind, shell] = REACHES[i]; Object.assign(c, { on: true, x, z, tx: x, tz: z, yaw, out: 1, scare: 0, act: 0, bare: 0, to: null, v: 0, kind, shell, own: 0.31 * i + 0.12, y: this.land.at(this.home.x + x, this.home.z + z) });
    this.bed.dress(i, this.look(kind, c.own)); c.feet.forEach((f, l) => { this.stand(c, l, 0); f.x = f.fx = _p.x; f.z = f.fz = _p.z; f.k = 1; }); for (const m of this.meshes) m.visible = true;
  }
  walk(i, x, z) { const c = this.crabs[i]; c.tx = x; c.tz = z; }
  there(i) { const c = this.crabs[i]; return !c.act && c.scare <= 0 && hypot(c.tx - c.x, c.tz - c.z) < 0.004; }
  flinch(i) { const c = this.crabs[i]; if (c.on && !c.act) c.scare = 1.1 + 0.2 * c.i; }
  // lays an empty shell down at (x, z), its spire away from `yaw`; -> its number (-1: EMPTY lie there already). lift(e) takes it away again
  offer(kind, size, x, z, yaw = 0, own = 0.5) {
    const e = this.empties.findIndex((q) => !q.on); if (e < 0) return -1; const E = this.empties[e], W = worn(kind); this.anchor(W, size, yaw, _p);
    Object.assign(E, { on: true, claimed: false, kind, size, own, yaw, x: x - _p.x, z: z - _p.z }); this.bed.dress(CRABS + e, this.look(kind, own)); for (const m of this.meshes) m.visible = true; return e;
  }
  lift(e) { if (this.empties[e]) this.empties[e].on = false; }
  // crab i changes shells: into the nearest one lying about of that kind and size (offered, or left by another crab), or, if there is none, one that lies down beside it. What it had stays where it was.
  // It feels it over, climbs out, scuttles across bare and backs in; `there(i)` is true again when it has
  swap(i, kind, size) {
    const c = this.crabs[i]; if (!c.on || c.act) return false; let best = null, far = 9;
    for (const e of this.empties) if (e.on && !e.claimed && e.kind === kind && abs(e.size - size) < 0.006) { const d = hypot(e.x - c.x, e.z - c.z); if (d < far) { far = d; best = e; } }
    if (!best) { const a = c.yaw + 1.6 * c.side, d = c.shell * 0.6 + size * 0.7, e = this.offer(kind, size, 0, 0, c.yaw + 0.3 * c.side); if (e < 0) return false; best = this.empties[e]; best.x = c.x + sin(a) * d; best.z = c.z + cos(a) * d; }
    best.claimed = true; c.to = best; c.act = 1; c.at = 0; c.scare = 0; c.tx = c.x; c.tz = c.z; return true;
  }
  // a worn shell's middle from the spot of the crab in it
  anchor(W, shell, yaw, to) { const x = -W.lip.x * shell, z = -(W.back + W.lip.z) * shell; return to.set(x * cos(yaw) + z * sin(yaw), 0, z * cos(yaw) - x * sin(yaw)); }
  // where a foot of it wants to stand (in _p, from home), `ahead` s on
  stand(c, l, ahead) { const [a, b] = FOOT[l >> 1], s = l & 1 ? -1 : 1, x = s * a * c.size, z = b * c.size, k = c.pace * ahead; _p.set(c.x + (c.mx || 0) * k + x * cos(c.yaw) + z * sin(c.yaw), 0, c.z + (c.mz || 0) * k + z * cos(c.yaw) - x * sin(c.yaw)); }
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z); }

  // goes toward (x, z) and turns to `yaw`; -> how far it still has
  go(c, x, z, yaw, fast, dt) {
    const dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), want = d < 0.002 ? 0 : fast * min(1, d / (c.size * 0.25) + 0.15); c.pace += (want - c.pace) * min(1, dt * 14);
    const step = min(d, c.pace * dt); if (d > 1e-5) { c.mx = dx / d; c.mz = dz / d; c.x += c.mx * step; c.z += c.mz * step; }
    const turn = wrap(yaw - c.yaw); c.yaw += turn * (1 - exp(-dt * 7)); return d - step;
  }
  move(c, dt) {
    const { size } = c; c.at += dt; c.scare = max(0, c.scare - dt);
    const hid = c.scare > 0 ? 0 : 1; c.out += (hid - c.out) * (1 - exp(-dt * (hid ? 3.2 : 26))); let bare = 0;
    if (!c.act) {
      const dx = c.tx - c.x, dz = c.tz - c.z, d = hypot(dx, dz), ok = c.out > 0.85, bursts = 0.72 + 0.5 * sin(this.t * 2.6 + c.i * 2.1) * smooth(size, size * 3, d);
      // near by it just goes, whichever way it is looking; farther, it turns, never quite straight to where it goes
      this.go(c, ok ? c.tx : c.x, ok ? c.tz : c.z, d > size * 1.6 && ok ? atan2(dx, dz) + 0.45 * c.side : c.yaw, (0.03 + 1.3 * size) * bursts, dt);
    } else {
      const E = c.to, ex = sin(E.yaw), ez = cos(E.yaw), sx = sin(c.yaw), sz = cos(c.yaw); c.look = clamp(wrap(atan2(E.x - c.x, E.z - c.z) - c.yaw) / 1.2, -1, 1);
      if (c.act === 1 && c.at > 0.75) {                                 // felt it over: out it comes, and its old shell stays
        const e = this.empties.findIndex((q) => !q.on); if (e >= 0) { Object.assign(this.empties[e], { on: true, claimed: false, kind: c.kind, size: c.shell, own: c.own, yaw: c.yaw, x: c.x, z: c.z }); this.bed.dress(CRABS + e, this.look(c.kind, c.own)); }
        c.act = 2; c.at = 0; c.bare = 1; c.tx = c.x + sx * OUT * size; c.tz = c.z + sz * OUT * size;
      } else if (c.act === 2) { if (this.go(c, c.tx, c.tz, c.yaw, 5.5 * size, dt) < 0.002 || c.at > 0.7) { c.act = 3; c.at = 0; } }
      else if (c.act === 3) { if (this.go(c, E.x + ex * OUT * size, E.z + ez * OUT * size, E.yaw, 5 * size, dt) < 0.0025 && abs(wrap(E.yaw - c.yaw)) < 0.12 || c.at > 4) { c.act = 4; c.at = 0; c.yaw = E.yaw; } }
      else if (c.act === 4 && (this.go(c, E.x, E.z, E.yaw, 3.6 * size, dt) < 0.0015 || c.at > 0.9)) { Object.assign(c, { act: 5, at: 0, bare: 0, x: E.x, z: E.z, kind: E.kind, shell: E.size, own: E.own }); this.bed.dress(c.i, this.look(c.kind, c.own)); E.on = E.claimed = false; }
      else if (c.act === 5 && c.at > 0.5) { c.act = 0; c.to = null; c.tx = c.x; c.tz = c.z; }        // (it shifts about in it, till it sits)
      if (c.bare) bare = c.act === 2 ? clamp(1 - hypot(c.tx - c.x, c.tz - c.z) / (OUT * size)) : c.act === 4 ? clamp(hypot(E.x - c.x, E.z - c.z) / (OUT * size)) : 1;
    }
    c.tail = smooth(0.12, 0.6, bare); c.lift += ((c.pace > 0.01 && c.out > 0.8 ? 1 : 0) - c.lift) * min(1, dt * 9); c.y += (this.ground(c.x, c.z) - c.y) * (1 - exp(-dt * 16));
    // its feet: each stays where it is put till its body has left it behind, then steps, never beside another that is in the air
    const reach = 0.2 * size, quick = 0.085 + 0.03 * smooth(0.12, 0.04, c.pace);
    for (let l = 0; l < 4; l++) {
      const f = c.feet[l], other = c.feet[l ^ 1], mate = c.feet[l ^ 2]; if (f.k < 1) { f.k = min(1, f.k + dt / quick); continue; }
      this.stand(c, l, 0.06); const d = hypot(_p.x - f.x, _p.z - f.z); if (d > size * 2) { f.x = f.fx = _p.x; f.z = f.fz = _p.z; } else if (d > reach && ((other.k >= 1 && mate.k >= 1) || d > reach * 2.6)) { f.fx = f.x; f.fz = f.z; f.x = _p.x; f.z = _p.z; f.k = 0; }
    }
  }
  // one bone: from p, its z along d, its y toward up, all in the crab's own frame (_F: where that is)
  bone(c, b, p, d, up, k = 1) {
    _z.copy(d).normalize(); _y.copy(up).addScaledVector(_z, -up.dot(_z)); if (_y.lengthSq() < 1e-8) _y.set(_z.y, -_z.z, _z.x).addScaledVector(_z, -(_z.y * _z.x - _z.z * _z.y + _z.x * _z.z)); _y.normalize(); _x.crossVectors(_y, _z);
    const D = this.data, o = (c.i * BONES + b) * 12, s = c.size * k, C = cos(c.yaw), S = sin(c.yaw), Z = c.size;
    for (let i = 0; i < 3; i++) { const v = i === 0 ? _x : i === 1 ? _y : _z; D[o + i] = (v.x * C + v.z * S) * s; D[o + 4 + i] = v.y * s; D[o + 8 + i] = (v.z * C - v.x * S) * s; }
    D[o + 3] = this.home.x + c.x + (p.x * C + p.z * S) * Z; D[o + 7] = c.y + p.y * Z; D[o + 11] = this.home.z + c.z + (p.z * C - p.x * S) * Z;
  }
  pose(c) {
    const { size, out, i } = c, t = this.t + i * 3.7, go = clamp(c.pace / (2 * size)), gait = sin(t * 17), inn = 1 - out, C = cos(c.yaw), S = sin(c.yaw), feel = c.act === 1 ? 1 : 0;
    const k = 1 - 0.5 * inn, y = BODY + 0.012 * gait * go + 0.03 * c.tail - 0.08 * inn, z = -inn * (0.12 + worn(c.kind).back * c.shell / size), nod = -0.1 + 0.03 * sin(t * 1.3) + 0.1 * inn, sway = 0.05 * cos(t * 8.5) * go;
    // the body; what hangs on it is placed by `on`, in its frame
    _bd.set(sin(sway), sin(nod), cos(nod)).normalize(); _bu.set(sway, cos(nod), -sin(nod)).normalize(); _br.crossVectors(_bu, _bd); _bp.set(0, y, z);
    const on = (a, b, e, to) => to.copy(_bp).addScaledVector(_br, a * k).addScaledVector(_bu, b * k).addScaledVector(_bd, e * k);
    this.bone(c, 0, _bp, _bd, _bu, k);
    // the soft tail, curled to its right and under; gone while a shell hides it. (Each bone keeps the tail's own places: its z starts at the shield)
    { let a = 0, q = 0; const curl = 0.55 + 0.12 * sin(t * 9) * c.tail; on(0, 0, -0.18, _e); for (let b = 0; b < 3; b++) { a += curl; q += 0.12; _d.set(-sin(a), sin(q) * 0.6 + 0.1, cos(a)).normalize(); _g.copy(_e).addScaledVector(_d, (0.18 + 0.24 * b) * c.tail); this.bone(c, B_TAIL + b, _g, _d, _bu, c.tail > 0.02 ? c.tail : 0); _e.addScaledVector(_d, -0.24 * c.tail); } }
    for (let e = 0; e < 2; e++) {
      const s = e ? -1 : 1, watch = 0.16 * sin(t * 0.9 + e * 2) + 0.1 * sin(t * 2.7 + e);
      on(s * 0.045, 0.045, 0.165, _e); this.bone(c, B_EYE + e, _e, _d.copy(_bd).multiplyScalar(0.55 + 0.2 * watch).addScaledVector(_bu, 0.95 - 0.8 * inn).addScaledVector(_br, s * (0.32 + 0.3 * watch) + 0.3 * c.look * feel), _bd, k);
      on(s * 0.07, 0.01, 0.17, _e); const flick = 0.35 * sin(t * (feel ? 11 : 2.3) + e * 2.2) + 0.15 * sin(t * 5.1 + e); this.bone(c, B_WHIP + e, _e, _d.copy(_bd).addScaledVector(_bu, 0.75 + flick).addScaledVector(_br, s * (0.55 + 0.25 * flick) + 0.8 * c.look * feel), _bu, k * (1 - 0.7 * inn));
      // a claw: held low ahead of it, the big one in front; in its shell, both shut its door. It feels a new shell with them
      const [hx, hy, hz] = SHOULDER, open = (0.18 + 0.16 * sin(t * 1.7 + e * 2.5) ** 2 + 0.25 * feel * max(0, sin(t * 9 + e * 3))) * out + 0.05, reach = feel * (0.5 + 0.5 * sin(t * 8 + e * PI));
      on(s * hx, hy, hz, _e); _d.set(s * (0.75 - 0.45 * inn) + 0.5 * c.look * feel, -0.35 + 0.05 * gait * go * s + 0.3 * inn, 0.7 + 0.25 * reach).normalize(); _u.set(0, 1, 0); this.bone(c, B_CLAW + e * 3, _e, _d, _u, k); _e.addScaledVector(_d, ARM * k);
      _d.set(-s * (0.42 + 0.3 * inn) + 0.7 * c.look * feel, -0.22 + 0.3 * reach + (e ? 0.05 : 0) + 0.06 * sin(t * 1.1 + e), 0.95 - 0.2 * inn).normalize(); _u.set(s * 0.35, 1, 0.1); this.bone(c, B_CLAW + e * 3 + 1, _e, _d, _u, k);
      _u.addScaledVector(_d, -_u.dot(_d)).normalize(); _e.addScaledVector(_d, 0.165 * k).addScaledVector(_u, 0.036 * k * (e ? 0.8 : 1)); _d.multiplyScalar(cos(open)).addScaledVector(_u, sin(open)); this.bone(c, B_CLAW + e * 3 + 2, _e, _d, _u, k);
    }
    for (let l = 0; l < 4; l++) {
      const f = c.feet[l], s = l & 1 ? -1 : 1, [hx, hy, hz] = HIP[l >> 1], q = f.k * f.k * (3 - 2 * f.k), wx = mix(f.fx, f.x, q), wz = mix(f.fz, f.z, q), dx = (wx - c.x) / size, dz = (wz - c.z) / size;
      on(s * hx, hy, hz, _e); _g.set(dx * C - dz * S, (this.ground(wx, wz) - c.y) / size + 0.2 * sin(PI * f.k) * (f.k < 1 ? 1 : 0), dx * S + dz * C);
      if (inn > 0.01) _g.lerp(_d.set(s * 0.13, 0.06, z + 0.17 - 0.1 * (l >> 1)), smooth(0, 0.8, inn));
      _u.set(_g.x - _e.x, 0, _g.z - _e.z); let far = _u.length() || 1e-3; _u.multiplyScalar(1 / far);                                        // (_u: straight out over the ground)
      _w.copy(_g).addScaledVector(_u, -0.1 * k).addScaledVector(UP, (TOE - 0.025) * k);                                                          // its toe stands nearly straight up from its point
      const A = THIGH * k, Bk = SHIN * k; _d.subVectors(_w, _e); let L = _d.length(); if (L > (A + Bk) * 0.995) { _w.copy(_e).addScaledVector(_d, (A + Bk) * 0.995 / L); L = (A + Bk) * 0.995; } _d.subVectors(_w, _e).multiplyScalar(1 / L);
      const co = clamp((A * A + L * L - Bk * Bk) / (2 * A * L), -1, 1), up = _v.set(0, 1, 0).addScaledVector(_d, -_d.y).normalize(); _h.copy(_d).multiplyScalar(co).addScaledVector(up, sqrt(1 - co * co)); _n.copy(_e).addScaledVector(_h, A);
      this.bone(c, B_LEG + l * 3, _e, _h, up, k); _d.subVectors(_w, _n); this.bone(c, B_LEG + l * 3 + 1, _n, _d, _v.copy(_u).addScaledVector(UP, 0.6), k * _d.length() / Bk); _d.subVectors(_g, _w); this.bone(c, B_LEG + l * 3 + 2, _w, _d, _v.copy(_u), _d.length() / TOE);
    }
    // the shell on its back rocks as it hauls it, and sits down on the salt when it stops or hides
    if (!c.bare) {
      const W = worn(c.kind), settle = c.act === 5 ? sin(c.at * 26) * (1 - c.at / 0.5) : 0, rock = (0.055 * sin(t * 8.5) + 0.02 * gait) * c.lift + 0.12 * settle, pitch = (0.035 * sin(t * 17 + 1) - 0.05) * c.lift;
      this.anchor(W, c.shell, c.yaw, _p); _q.setFromAxisAngle(UP, c.yaw).multiply(_q2.setFromEuler(_eu.set(pitch, 0.6 * rock, rock))).multiply(W.turn);
      _p.x += this.home.x + c.x; _p.z += this.home.z + c.z; _p.y = this.land.at(_p.x, _p.z) * 0.6 + c.y * 0.4 + (W.low - 0.03 + 0.045 * c.lift + 0.02 * abs(settle)) * c.shell; this.bed.put(i, _p, _q, c.shell);
      this.dark.put(i, _p.x, c.y, _p.z, max(c.shell * 0.62, size * 0.75), 0, 0.7);
    } else { this.bed.hide(i); this.dark.put(i, this.home.x + c.x, c.y, this.home.z + c.z, size * 0.6, 0, 0.55); }
  }
  update(dt) {
    let any = 0, last = CRABS; this.t += dt; const ball = this.body.geometry.boundingSphere; ball.radius = -1;
    for (const c of this.crabs) { if (c.on) { this.move(c, dt); this.pose(c); any++; _sphere.center.set(this.home.x + c.x, c.y, this.home.z + c.z); _sphere.radius = c.size + c.shell * 1.4; ball.union(_sphere); } else if (this.shown) { this.data.fill(0, c.i * BONES * 12, (c.i + 1) * BONES * 12); this.bed.hide(c.i); this.dark.hide(c.i); } }
    for (let e = 0; e < EMPTY; e++) {
      const E = this.empties[e], n = CRABS + e; if (!E.on) { if (this.shown) { this.bed.hide(n); this.dark.hide(n); } continue; } any++; last = n + 1;
      const W = worn(E.kind); this.anchor(W, E.size, E.yaw, _p); _p.x += this.home.x + E.x; _p.z += this.home.z + E.z; _p.y = this.land.at(_p.x, _p.z) + (W.low - 0.03) * E.size; this.bed.put(n, _p, _q.setFromAxisAngle(UP, E.yaw).multiply(W.turn), E.size); this.dark.put(n, _p.x, _p.y - W.low * E.size, _p.z, E.size * 0.62, 0, 0.7);
      _sphere.center.copy(_p); _sphere.radius = E.size; ball.union(_sphere);
    }
    if (any) { this.bones.needsUpdate = true; this.bed.mesh.count = last; this.bed.mesh.boundingSphere.copy(ball); this.dark.mesh.boundingSphere.copy(ball); } else if (this.shown) for (const m of this.meshes) m.visible = false;
    this.shown = any;
  }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); } this.bones.dispose(); }
}
const _x = V(), _y = V(), _z = V(), _e = V(), _g = V(), _h = V(), _u = V(), _v = V(), _w = V(), _bd = V(), _bu = V(), _br = V(), _bp = V(), _eu = new THREE.Euler();
