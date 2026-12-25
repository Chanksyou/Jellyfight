// The Saltwright's body, modelled once in a rest pose at load (saltwright-model.js bends it with bones in the vertex shader, so nothing
// here is worked out or sent again in play), painted corner by corner in its two coats (sick and well), and the picture of its shell.
//
// Rest pose, in metres: x to its left, y up, z ahead. The trunk lies straight along z (JOINTS: where each bone begins), its head, eyes, paddles,
// small arms and tail fan with it. A big arm lies straight along z from its shoulder (ARM), y the side its painted eye is on; a leg the same (LEG), y the way its knee points.
import * as THREE from 'three';
import { Clay } from './barrowback-sculpt.js';

const { sin, cos, exp, abs, min, max, floor, PI, pow, sign, hypot } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
const bell = (v, c, w) => exp(-(((v - c) / w) ** 2));
const curve = (K) => (u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const [a, p] = K[i], [b, q] = K[i + 1], o = K[i - 1] || K[i], n = K[i + 2] || K[i + 1], k = clamp((u - a) / (b - a)), h = b - a, m0 = (q - o[1]) / (b - o[0]), m1 = (n[1] - p) / (n[0] - a), k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * h * m0 + (3 * k2 - 2 * k3) * q + (k3 - k2) * h * m1; };
// soft noise in space, 0..1, and three of it on top of each other
const cube = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
const cloud = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c), f = (n) => mix(mix(cube(i, j, k + n), cube(i + 1, j, k + n), u), mix(cube(i, j + 1, k + n), cube(i + 1, j + 1, k + n), u), v); return mix(f(0), f(1), w); };
const clouds = (p, f, o = 0) => (cloud(p[0] * f + o, p[1] * f + o * 1.7, p[2] * f + o * 0.6) * 4 + cloud(p[0] * f * 2.1 + o + 9, p[1] * f * 2.1, p[2] * f * 2.1 + 4) * 2 + cloud(p[0] * f * 4.3 + 3, p[1] * f * 4.3 + o, p[2] * f * 4.3 + 7)) / 7;

// ---- its bones. RINGS: three joints of the chest behind the shield that carry its legs (6 to 8) with a bare one before them (5), then the six of its belly
export const RINGS = [
  // front end along z, long, half as wide, how high over its middle, how far its keels stand up
  { z: 0.060, l: 0.024, w: 0.0430, h: 0.0365, k: 0.0 }, { z: 0.036, l: 0.024, w: 0.0465, h: 0.0380, k: 0.1 }, { z: 0.012, l: 0.024, w: 0.0500, h: 0.0395, k: 0.15 }, { z: -0.012, l: 0.024, w: 0.0540, h: 0.0410, k: 0.2 },
  { z: -0.036, l: 0.032, w: 0.0595, h: 0.0430, k: 0.3 }, { z: -0.068, l: 0.032, w: 0.0625, h: 0.0440, k: 0.4 }, { z: -0.100, l: 0.032, w: 0.0630, h: 0.0435, k: 0.55 }, { z: -0.132, l: 0.032, w: 0.0610, h: 0.0415, k: 0.7 }, { z: -0.164, l: 0.032, w: 0.0560, h: 0.0385, k: 0.85 }, { z: -0.196, l: 0.030, w: 0.0510, h: 0.0350, k: 1 },
];
export const TAIL = { z: -0.226, l: 0.070 }, SHIELD = { z: 0.060, l: 0.088 }, HEAD = { y: 0.006, z: 0.142 };
export const ARM = { upper: 0.062, mid: 0.030, fist: 0.113 }, LEG = { upper: 0.048, lower: 0.072 };
export const SPOT = { z: 0.031, r: 0.0165 };                          // the painted eye on each upper arm: how far down it, and how big
const R0 = 0, L = RINGS.length;
export const BONES = { ring: (i) => R0 + i, tail: L, shield: L + 1, head: L + 2, eye: (s) => L + 3 + s, paddle: (s) => L + 5 + s, fan: (s, k) => L + 7 + s * 2 + k, small: (s, k) => L + 11 + s * 3 + k, arm: (s, k) => L + 17 + s * 3 + k, leg: (i, k) => L + 23 + i * 2 + k, count: L + 35 };
// where each part hangs in the rest pose, its left one (the right one's x is less than 0)
export const EYE = [0.0330, 0.0330, 0.1800], STALK = [0.0105, 0.0125, 0.1530], PADDLE = [0.0215, -0.0090, 0.1620], FAN = [[0.0340, -0.0110, -0.2300], [0.0230, -0.0140, -0.2320]];
export const SMALL = [[0.0270, -0.0500, 0.1180], [0.0340, -0.0500, 0.1040], [0.0390, -0.0470, 0.0880]], SMALL0 = [[0.0150, -0.0290, 0.1220], [0.0185, -0.0300, 0.1070], [0.0205, -0.0300, 0.0910]];
export const FEELERS = [[0.0068, 0.0020, 0.1790], [0.0095, -0.0010, 0.1780], [0.0060, -0.0040, 0.1760]];     // where the three on a side leave its brow
// where its bones begin: [x, y, z] in the rest pose of whatever they bend
export const JOINTS = []; {
  RINGS.forEach((r, i) => { JOINTS[i] = [0, 0, r.z]; }); JOINTS[BONES.tail] = [0, 0, TAIL.z]; JOINTS[BONES.shield] = [0, 0, SHIELD.z]; JOINTS[BONES.head] = [0, HEAD.y, HEAD.z];
  for (let s = 0; s < 2; s++) { const m = ([x, y, z]) => [s ? -x : x, y, z]; JOINTS[BONES.eye(s)] = m(EYE); JOINTS[BONES.paddle(s)] = m(PADDLE); for (let k = 0; k < 2; k++) JOINTS[BONES.fan(s, k)] = m(FAN[k]); for (let k = 0; k < 3; k++) JOINTS[BONES.small(s, k)] = m(SMALL[k]); JOINTS[BONES.arm(s, 0)] = [0, 0, 0]; JOINTS[BONES.arm(s, 1)] = [0, 0, ARM.upper]; JOINTS[BONES.arm(s, 2)] = [0, 0, ARM.upper + ARM.mid]; }
  for (let i = 0; i < 6; i++) { JOINTS[BONES.leg(i, 0)] = [0, 0, 0]; JOINTS[BONES.leg(i, 1)] = [0, 0, LEG.upper]; }
}
export const KIND = { shell: 0, soft: 1, bone: 2, blade: 3, bristle: 4, eye: 5, arm: 6, swim: 7, grain: 8, mouth: 9 };   // what the shader does with a part: never blended through one another

const noseAt = (z) => clamp((z + 0.31) / 0.5);                         // how far to its nose, 0 the end of its tail .. 1 (it heals from the one to the other)

// how far off, in metres, each coarser body may be; and what light turned right about, a wholly other colour (or all of the sky) and a whole other bend count as
const COARSER = [0.0015, 0.0022, 0.0035, 0.0055], LEAN = 0.0005, HUE = 0.010, BEND = 0.01;
// c: its colours, linear [r, g, b] by name (saltwright-model.js): the sick coat and the well one
export function sculpt(c) {
  class Body extends Clay {
    // (a sheet's grid is kept, so `coarser` can leave rows and columns of it out)
    sheet(n, s, at, fx, uv, bone, round, arc) { const from = this.ix.length; super.sheet(n, s, at, fx, uv, bone, round, arc); (this.grids ||= []).push({ n, s, k0: this.P.length / 3 - n * (s + 1), from, to: this.ix.length }); }
    // The same points in fewer triangles: every row and column of a sheet that the ones kept on either side of it stand in for to within `off` metres is left out.
    // Turned light, another colour, more or less of the sky and another bend count as metres too (LEAN, HUE twice, BEND), or its relief and paint would go with them.
    coarser(off) {
      const { P, N, F, B, ix } = this, out = []; let next = 0;
      const far = (v, a, b, k) => {
        const p = v * 3, q = a * 3, r = b * 3, f = v * 12, g = a * 12, h = b * 12; if (B[p] !== B[q] || B[p] !== B[r] || B[p + 1] !== B[q + 1] || B[p + 1] !== B[r + 1]) return Infinity;
        let x = 0, l = 0, c = ((F[f] - mix(F[g], F[h], k)) * (F[f + 2] === KIND.soft ? 3 : 1)) ** 2; for (let i = 0; i < 3; i++) { x += (P[p + i] - mix(P[q + i], P[r + i], k)) ** 2; l += (N[p + i] - mix(N[q + i], N[r + i], k)) ** 2; c += (Math.sqrt(F[f + 4 + i]) - Math.sqrt(mix(F[g + 4 + i], F[h + 4 + i], k))) ** 2; }
        return (Math.sqrt(x + l * LEAN * LEAN + c * HUE * HUE) + abs(B[p + 2] - mix(B[q + 2], B[r + 2], k)) * BEND) * (F[f + 2] === KIND.eye ? 4 : 1);   // (its eyes stay round, and the folds of its soft chest apart: their edges are what the mark lights)
      };
      // the lines of a grid to keep: from each, as far ahead as all between are near enough
      const keep = (n, m, id) => { const to = [0]; for (let a = 0; a < n - 1;) { let b = a + 1; grow: while (b + 1 < n) { for (let i = a + 1; i <= b; i++) for (let j = 0; j < m; j++) if (far(id(i, j), id(a, j), id(b + 1, j), (i - a) / (b + 1 - a)) > off) break grow; b++; } to.push(a = b); } return to; };
      for (const { n, s, k0, from, to } of this.grids) {
        for (; next < from; next++) out.push(ix[next]); next = to;   // (the bristles between are single blades)
        const id = (i, j) => k0 + i * (s + 1) + j, rows = keep(n, s + 1, id), cols = keep(s + 1, n, (j, i) => id(i, j)), flip = ix[from + 1] !== k0 + 1;
        for (let i = 1; i < rows.length; i++) for (let j = 1; j < cols.length; j++) { const a = id(rows[i - 1], cols[j - 1]), b = id(rows[i - 1], cols[j]), c = id(rows[i], cols[j - 1]), d = id(rows[i], cols[j]); flip ? out.push(a, c, b, b, c, d) : out.push(a, b, c, b, d, c); }
      }
      for (; next < ix.length; next++) out.push(ix[next]); return out;
    }
    spike(p, d, len, r, bone, fx, g, flat, n = 4, s = 5) { super.spike(p, d, len, r, bone, fx, g, flat, n, s); }
    geometry() {
      const g = new THREE.BufferGeometry(), n = this.P.length / 3, F = this.F, f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s), fx = new Float32Array(n * 4), a = new Uint8Array(n * 4), b = new Uint8Array(n * 4), byte = (v) => clamp(Math.sqrt(max(0, v))) * 255;
      for (let i = 0; i < n; i++) { const N = this.N, k = i * 3; if (hypot(N[k], N[k + 1], N[k + 2]) < 0.5) { const l = hypot(this.P[k], this.P[k + 1]) || 1; N[k] = this.P[k] / l; N[k + 1] = this.P[k + 1] / l; N[k + 2] = 0; } }   // (a thin edge has no side of its own)
      for (let i = 0; i < n; i++) { const o = i * 12; for (let k = 0; k < 4; k++) { fx[i * 4 + k] = F[o + k]; a[i * 4 + k] = byte(F[o + 4 + k]); b[i * 4 + k] = byte(F[o + 8 + k]); } }   // (colours go as square roots: more steps where it is dark)
      g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 4)); g.setAttribute('aUv', f(this.UV, 2)); g.setAttribute('aBone', new THREE.BufferAttribute(new Float32Array(this.B), 3)); g.setAttribute('aSick', new THREE.BufferAttribute(a, 4, true)); g.setAttribute('aWell', new THREE.BufferAttribute(b, 4, true));
      // every coarser index follows the full one over the same points: `userData.detail` says where each begins, how long it is and how far off it may be (saltwright-model.js picks)
      const ix = [], detail = g.userData.detail = [];
      for (const off of [0, ...COARSER]) { const from = ix.length; for (const i of off ? this.coarser(off) : this.ix) ix.push(i); detail.push({ from, count: ix.length - from, off }); }
      g.setIndex(ix); g.setDrawRange(0, detail[0].count); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.42); return g;
    }
  }
  const C = new Body(), rgb = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], dim = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  // one corner's paint: how open to the sky, how far to its nose, kind, that kind's own number, the sick coat and how it shines, the well coat and how rough it is
  const paint = (open, nose, kind, own, sick, shine, well, rough) => [open, nose, kind, own, sick[0], sick[1], sick[2], shine * shine, well[0], well[1], well[2], rough * rough];
  const spin = (u, w, p) => [w, p[2] * 15];
  // the coat of a plate: ink going to a black green, rust along its back edge and its keels, salt dried on its knobs; well, teal and green with orange edges and pale spots low on its sides
  const coat = (p, edge, side, seed) => {
    const n1 = clouds(p, 34, seed), n2 = clouds(p, 90, seed + 5), n3 = clouds(p, 21, seed + 31), rust = clamp(edge * (0.30 + 0.9 * n2) + 0.22 * smooth(0.60, 0.74, n3));
    let s = rgb(c.ink, c.shell, smooth(0.36, 0.64, n1)); s = rgb(s, c.cream, 0.22 * smooth(0.60, 0.74, n2)); s = rgb(s, dim(c.rust, 0.6 + 0.8 * n1), rust);
    let w = rgb(c.teal, c.green, smooth(0.42, 0.6, n3)); w = rgb(w, dim(c.teal, 0.45), 0.6 * smooth(0.55, 0.4, n1)); w = rgb(w, c.orange, clamp(edge * 1.25 + 0.55 * smooth(0.62, 0.74, n1))); w = rgb(w, c.pale, 0.75 * side * smooth(0.63, 0.68, clouds(p, 120, seed + 2)));
    return [s, w];
  };
  // hard skin of the arms and legs
  const limb = (p, joint, seed) => { const n1 = clouds(p, 60, seed), n2 = clouds(p, 150, seed + 3); let s = rgb(c.limb, dim(c.shell, 0.9), 0.55 * smooth(0.5, 0.62, n1)); s = rgb(s, c.rust, joint); s = rgb(s, c.cream, 0.35 * smooth(0.6, 0.72, n2)); const w = rgb(rgb(c.green, c.teal, 0.6 * smooth(0.45, 0.6, n1)), c.orange, joint); return [dim(s, 0.75 + 0.5 * n2), dim(w, 0.75 + 0.5 * n2)]; };

  // ---- a plate of armour: over the top from side to side, its front edge under the plate before it, its back edge rolled over and lying on the next.
  // At [t along its outside, 0 front .. 1 back; how far in from the outside]: the line it is drawn along, front lip first
  const LINE = (k) => (k < 0.10 ? [0.10 * (1 - k / 0.10), 1] : k < 0.72 ? [(k - 0.10) / 0.62, 0] : k < 0.80 ? [1 + 0.03 * sin((k - 0.72) / 0.08 * PI), (1 - cos((k - 0.72) / 0.08 * PI)) / 2] : [1 - (k - 0.80) / 0.20 * 0.5, 1]);
  const plate = (n, s, bone, o) => {
    C.sheet(n, s, (u, w) => {
      const [t, deep] = LINE(u), q = w * 2 - 1, a = q * o.arch, z = mix(o.z0, o.z1, t), W = o.wide(t), H = o.high(t), up = PI / 2, A = abs(a), S = sign(a);
      let x, y, nx, ny; if (A <= up) { x = W * S * pow(sin(A), 0.9); y = H * pow(cos(A), 0.86); nx = sin(a); ny = cos(a); } else { const k = (A - up) / (o.arch - up); x = S * W * (1 - 0.13 * k * k); y = -o.drop(t) * k; nx = S; ny = -0.15 * k; }
      const p = [x, y, z], out = deep > 0.5 ? 0 : o.lift(t, a, p) + 0.0014 * (clouds(p, 75, o.seed) - 0.5) * 2 * o.rough, thick = deep * 0.0036 * smooth(1, 0.86, abs(q));
      const e = o.flare(t) + out - thick; return [x + nx * e, y + ny * e, z + (o.sweep ? o.sweep(a, t) : 0)];
    }, (u, w, p) => {
      const [t, deep] = LINE(u), a = (w * 2 - 1) * o.arch, side = smooth(0.9, 1.7, abs(a)), [sick, well] = coat(p, o.edge(t, a), side, o.seed), low = 1 - 0.35 * side;
      return paint(deep > 0.5 ? 0.16 : low * o.open(t), noseAt(p[2]), KIND.shell, o.edge(t, a), deep > 0.5 ? dim(sick, 0.3) : sick, 0.85, deep > 0.5 ? dim(well, 0.3) : well, 1);
    }, spin, () => [bone, bone, 0], false, 0.5);
  };
  RINGS.forEach((r, i) => {
    const belly = i > 3, keels = [0.26, 0.62, 0.98, 1.32];
    plate(14, 36, BONES.ring(i), {
      z0: r.z + 0.007, z1: r.z - r.l - 0.0095, arch: belly ? 2.02 : 1.86, seed: i * 3.7 + 1, rough: 1, wide: () => r.w, high: () => r.h,
      drop: (t) => (belly ? 0.019 + 0.011 * smooth(0.15, 0.8, t) - 0.012 * smooth(0.86, 1, t) - 0.008 * smooth(0.25, 0, t) : 0.010 + 0.004 * smooth(0.1, 0.6, t) - 0.004 * smooth(0.8, 1, t)),
      flare: (t) => -0.0052 * smooth(0.34, 0, t) + 0.0022 * t, sweep: (a) => 0.0035 * smooth(0.6, 1.9, abs(a)) * (belly ? -1 : 0.3),
      // smooth where it slides under, a groove, then its knobbed back, and a thick beaded edge
      lift: (t, a, p) => -0.0011 * bell(t, 0.36, 0.035) + 0.0026 * smooth(0.80, 0.90, t) * (0.8 + 0.35 * abs(sin(a * 11))) + r.k * 0.0042 * smooth(0.35, 0.95, t) * keels.reduce((k, b) => k + bell(abs(a), b, 0.055), 0) + 0.0016 * smooth(0.52, 0.72, clouds(p, 150, i)) * smooth(0.36, 0.46, t),
      edge: (t, a) => clamp(smooth(0.80, 0.90, t) + 0.35 * r.k * smooth(0.4, 0.8, t) * keels.reduce((k, b) => k + bell(abs(a), b, 0.06), 0) + 0.5 * smooth(1.75, 1.98, abs(a))), open: (t) => mix(0.28, 1, smooth(0.12, 0.42, t)),
    });
    // its last keels end in thorns that stick out over the next ring
    if (r.k > 0.5) for (const b of keels) for (const s of [1, -1]) { const x = s * r.w * pow(sin(b), 0.9), y = r.h * pow(cos(b), 0.86) + 0.003; C.spike([x, y, r.z - r.l - 0.004], [s * 0.12, 0.12, -1], 0.009 + 0.007 * r.k, 0.0026, [i, i, 0], (u) => paint(1, noseAt(r.z), KIND.shell, 1, rgb(c.rust, c.cream, 0.2 + 0.6 * u), 0.7, rgb(c.orange, c.pale, u), 0.3), [0, 0.25, 0]); }
  });
  // the shield over its chest and its neck: two furrows down it, a groove across, a low ridge along each side, its front corners drawn into points
  const SW = curve([[0, 0.0345], [0.25, 0.0410], [0.55, 0.0480], [0.80, 0.0498], [1, 0.0470]]), SH = curve([[0, 0.0290], [0.25, 0.0350], [0.55, 0.0400], [0.85, 0.0405], [1, 0.0385]]);
  plate(26, 44, BONES.shield, {
    z0: SHIELD.z + SHIELD.l, z1: SHIELD.z - 0.013, arch: 1.98, seed: 77, rough: 1.25, wide: SW, high: SH, drop: (t) => 0.012 + 0.014 * bell(t, 0.42, 0.35), flare: (t) => 0.0028 * t,
    sweep: (a, t) => (0.010 * smooth(0.5, 1.3, abs(a)) - 0.004 - 0.010 * smooth(1.5, 1.95, abs(a))) * smooth(0.35, 0, t) + 0.007 * smooth(0.9, 0, abs(a)) * smooth(0.6, 1, t),
    lift: (t, a, p) => -0.0030 * bell(abs(a), 0.46 + 0.16 * t, 0.055) * smooth(0.95, 0.7, t) - 0.0026 * bell(t, 0.62 - 0.10 * cos(a * 1.5), 0.028) * smooth(1.5, 1.1, abs(a)) + 0.0030 * bell(abs(a), 1.12, 0.09) * smooth(0.1, 0.4, t) + 0.0022 * bell(a, 0, 0.05) * smooth(0.55, 0.8, t) + 0.0022 * smooth(0.90, 0.95, t) + 0.0020 * smooth(0.07, 0.02, t) + 0.0022 * smooth(0.50, 0.70, clouds(p, 120, 9)) + 0.0014 * smooth(0.52, 0.7, clouds(p, 210, 3)),
    edge: (t, a) => clamp(smooth(0.90, 0.96, t) + smooth(0.09, 0.03, t) * 0.8 + 0.5 * bell(abs(a), 1.12, 0.1) + 0.6 * smooth(1.8, 1.95, abs(a))), open: () => 1,
  });

  // ---- the soft body under the plates, one skin from its tail to its neck: folded where it bends, ribbed across below
  const order = [BONES.tail, ...RINGS.map((_, i) => L - 1 - i), BONES.shield], ends = [TAIL.z, ...RINGS.map((r) => r.z).reverse()];   // the bones from the back, and the joint after each
  const softBone = (z) => { let i = 0; while (i < ends.length && z > ends[i]) i++; const a = order[i], half = 0.009; if (i < ends.length && z > ends[i] - half) return [a, order[i + 1], 0.5 * smooth(-half, 0, z - ends[i])]; if (i > 0 && z < ends[i - 1] + half) return [a, order[i - 1], 0.5 * smooth(half, 0, z - ends[i - 1])]; return [a, a, 0]; };
  const BW = curve([[-0.24, 0.030], [-0.19, 0.042], [-0.10, 0.050], [-0.02, 0.046], [0.05, 0.038], [0.10, 0.034], [0.142, 0.027]]), BB = curve([[-0.24, -0.016], [-0.19, -0.025], [-0.10, -0.031], [-0.02, -0.034], [0.05, -0.034], [0.10, -0.034], [0.142, -0.026]]);
  C.sheet(66, 26, (u, w) => {
    const z = u < 0.36 ? mix(-0.24, 0.0, u / 0.36) : mix(0.0, 0.146, (u - 0.36) / 0.64), a = w * TAU, W = BW(z), T = W * 0.70, B = BB(z), y = -cos(a), near = min(...ends.map((e) => abs(e - z))), fold = -0.0030 * smooth(0.006, 0, near);
    // under its chest the ribs its small arms hang from, a furrow down the middle
    const chest = smooth(0.004, 0.024, z) * smooth(0.146, 0.134, z) * smooth(0.25, -0.35, y), rib = chest * (0.0046 * pow(abs(sin((z - 0.002) * PI / 0.0165)), 0.6) - 0.0040 * bell(sin(a), 0, 0.20) - 0.0012);
    return [sign(sin(a)) * pow(abs(sin(a)), y < 0 ? 0.88 : 1) * (W + fold + rib), y > 0 ? y * (T + fold) : -y * (B - fold - rib), z];
  }, (u, w, p) => {
    const z = p[2], near = min(...ends.map((e) => abs(e - z))), n = clouds(p, 70, 4), dark = mix(1, 0.5, smooth(0.006, 0.0, near)), y = -cos(w * TAU), chest = smooth(0.004, 0.024, z) * smooth(0.25, -0.35, y), top = pow(abs(sin((z - 0.002) * PI / 0.0165)), 0.6), hard = chest * smooth(0.35, 0.8, top) * smooth(0.12, 0.3, abs(sin(w * TAU)));
    return paint((p[1] < 0 ? 0.62 * dark : 0.3 * dark) * mix(1, 0.45 + 0.75 * top, chest), noseAt(z), KIND.soft, 0, rgb(dim(rgb(c.soft, c.rust, 0.5 * smooth(0.45, 0.65, n)), 1 - 0.5 * chest), rgb(rgb(c.shell, c.limb, 0.7 * smooth(0.4, 0.6, n)), c.cream, 0.35 * smooth(0.5, 0.7, clouds(p, 160, 12))), hard), 0.75, rgb(rgb(c.softWell, c.orange, 0.3 * smooth(0.5, 0.65, n)), rgb(c.teal, c.pale, 0.35 * n), 0.7 * hard), 1);
  }, spin, (p) => softBone(p[2]), true, 0.0);

  // ---- its tail shield: thick, ridged from front to back, its edge cut into teeth; and the two blades on either side that fan out
  { const b = BONES.tail, B = [b, b, 0], half = curve([[0, 0.0410], [0.2, 0.0455], [0.5, 0.0440], [0.8, 0.0345], [0.93, 0.022], [1, 0.006]]), ridges = [0, 0.36, 0.70], z0 = TAIL.z + 0.007;
    C.sheet(20, 34, (u, w) => {
      const a = w * TAU, x = sin(a), top = -cos(a), W = half(u) * (1 + 0.05 * abs(sin(u * PI * 5)) * smooth(0.4, 0.7, u)), z = z0 - (TAIL.l + 0.007) * u, H = mix(0.030, 0.007, smooth(0, 0.95, u)), q = x * pow(abs(x), -0.25) || 0;
      if (top < 0) return [q * W * 0.97, -0.010 - (0.007 - 0.005 * u) * -top + 0.003 * u, z];
      const across = abs(q), rid = ridges.reduce((k, r) => k + bell(across, r, 0.075), 0) * smooth(0.1, 0.35, u) * smooth(1, 0.8, u), knob = bell(across, 0, 0.12) * bell(u, 0.22, 0.12); return [q * W, -0.008 + H * pow(max(0, 1 - across * across), 0.55) + 0.0045 * rid + 0.005 * knob + 0.0012 * (clouds([q * W, 1, z], 110, 8) - 0.5), z];
    }, (u, w, p) => { const top = -cos(w * TAU) > 0, x = abs(p[0]) / half(u), rid = ridges.reduce((k, r) => k + bell(x, r, 0.09), 0), [s, k] = coat(p, clamp(0.75 * rid * smooth(0.15, 0.5, u) + smooth(0.8, 0.95, max(u, x))), 0.6, 51); return paint(top ? mix(0.3, 1, smooth(0.08, 0.25, u)) : 0.35, 0.10 * (1 - u), KIND.shell, 0.5, s, 0.85, k, 1); }, spin, () => B, true, 0.5);
    for (const [q, u, len] of [[0.16, 0.985, 0.013], [0.52, 0.90, 0.015], [0.86, 0.70, 0.014], [0.98, 0.42, 0.009]]) for (const s of [1, -1]) C.spike([s * half(u) * (q > 0.4 ? 0.96 : 0.35) , -0.004, z0 - (TAIL.l + 0.004) * u + 0.004], [s * 0.45 * q, 0.02, -1], len, 0.0042, B, (k) => paint(1, 0.02, KIND.shell, 1, rgb(c.rust, c.bone, 0.15 + 0.75 * k), 0.8, rgb(c.orange, c.pale, k), 0.3), [-s * 0.12, 0.05, 0], 0.7);
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) {
      const m = s ? -1 : 1, J = JOINTS[BONES.fan(s, k)], bn = BONES.fan(s, k), len = k ? 0.056 : 0.072, wide = k ? 0.0125 : 0.0165, BN = [bn, bn, 0];
      // (the outer one: a stout stem, a joint, then the blade; the inner one a plain leaf)
      const W = (u) => (k ? wide * pow(sin(PI * clamp(0.12 + 0.86 * u)), 0.7) : u < 0.42 ? mix(0.0085, 0.0125, u / 0.42) * (1 - 0.35 * bell(u, 0.42, 0.03)) : wide * pow(sin(PI * clamp(0.30 + 0.68 * (u - 0.42) / 0.58)), 0.65));
      C.sheet(15, 10, (u, w) => { const a = w * TAU, x = sin(a), y = -cos(a), t = mix(0.0062, 0.0014, smooth(0, 0.55, u)); return [J[0] + x * W(u) + m * 0.004 * u * u, J[1] + y * t + 0.0024 * bell(x, 0, 0.3) * (y > 0 ? 1 : 0) * smooth(1, 0.7, u), J[2] + 0.010 - (len + 0.010) * u]; },
        (u, w, p) => { const n = clouds(p, 80, 14), e = smooth(0.55, 0.95, abs(sin(w * TAU))); return paint(cos(w * TAU) < 0 ? 0.95 : 0.45, 0.08 * (1 - u), KIND.blade, u, dim(rgb(c.rust, c.limb, smooth(0.4, 0.6, n) * (1 - e)), 0.65 + 0.6 * n), 0.75, dim(rgb(c.orange, k ? c.teal : c.green, 0.7 * smooth(0.45, 0.6, n) * (1 - e)), 0.7 + 0.5 * n), 0.6); }, spin, (p) => [bn, BONES.tail, 0.8 * smooth(-0.004, 0.010, p[2] - J[2])], true, 0.5);
      if (!k) for (let h = 0; h < 6; h++) { const u = 0.13 + h * 0.055; C.spike([J[0] + m * W(u) * 0.9 + m * 0.004 * u * u, J[1], J[2] + 0.010 - (len + 0.010) * u], [m * 1, 0, -1.1], 0.0065, 0.0016, BN, () => paint(1, 0.05, KIND.shell, 1, c.bone, 0.6, c.pale, 0.2), [0, 0, -0.4], 1, 3, 4); }
      for (let h = 0; h < 34; h++) { const u = k ? 0.30 + 0.70 * h / 33 : 0.5 + 0.5 * h / 33, S = (h % 2 ? 1 : -1), uu = min(u, 0.995); hair([J[0] + S * W(uu) * 0.95 + m * 0.004 * uu * uu, J[1], J[2] + 0.010 - (len + 0.010) * uu], [S * (1 - 0.7 * uu), -0.05, -0.5 - uu], 0.008 + 0.004 * hash(h), 0.0007, BN, 0.04); }
    }
  }
  // a bristle: one thin blade
  function hair(p, d, len, r, bone, nose, own = 0) {
    const l = hypot(...d), k0 = C.P.length / 3, z = d.map((v) => v / l), a = abs(z[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]; let x = [a[1] * z[2] - a[2] * z[1], a[2] * z[0] - a[0] * z[2], a[0] * z[1] - a[1] * z[0]]; const xl = hypot(...x); x = x.map((v) => v / xl);
    const F = (e) => paint(0.9, nose, KIND.bristle, own, rgb(c.rust, c.cream, 0.25 + 0.4 * e), 0.4, rgb(c.orange, c.pale, 0.35 * e), 0);
    for (const [q, e] of [[r, 0], [-r, 0], [0, 1]]) { C.P.push(p[0] + x[0] * q + z[0] * len * e, p[1] + x[1] * q + z[1] * len * e, p[2] + x[2] * q + z[2] * len * e); const n = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]]; C.N.push(...n); C.F.push(...F(e)); C.UV.push(0, e); C.B.push(...bone); }
    C.ix.push(k0, k0 + 1, k0 + 2);
  }

  // ---- the leaves it swims with, two on either side under each ring of its belly but the last. `own`: when each one's turn comes in the wave
  for (let i = 4; i < 9; i++) for (const m of [1, -1]) for (let k = 0; k < 2; k++) {
    const r = RINGS[i], x0 = m * r.w * (k ? 0.40 : 0.62), y0 = -0.020, z = r.z - r.l * 0.5, len = 0.028 - 0.003 * k;
    C.sheet(5, 6, (u, w) => { const a = w * TAU, q = 0.0105 * pow(sin(PI * clamp(0.16 + 0.80 * u)), 0.6); return [x0 + sin(a) * q + m * 0.006 * u, y0 - len * u, z - cos(a) * 0.0016 * (1 - 0.6 * u) - 0.010 * u - 0.004 * k]; },
      (u, w, p) => paint(0.55 + 0.3 * u, noseAt(z), KIND.swim, (9 - i) * 1.05 + k * 0.4, dim(rgb(c.rust, c.soft, 0.5 * u), 0.7), 0.6, rgb(c.orange, c.pale, 0.35 * u), 0.4), spin, () => [i, i, 0]);
  }

  // ---- six legs: thin and jointed, thick at the hip, a knuckle, then a long shin with a second joint, down to one curved claw; bristles all down them
  for (let i = 0; i < 6; i++) {
    const a = BONES.leg(i, 0), b = BONES.leg(i, 1), all = LEG.upper + LEG.lower, seed = i * 9 + 3;
    const wide = curve([[-0.10, 0.0100], [0.02, 0.0122], [0.16, 0.0100], [0.30, 0.0076], [0.385, 0.0098], [0.44, 0.0082], [0.54, 0.0078], [0.66, 0.0060], [0.70, 0.0068], [0.76, 0.0050], [0.90, 0.0030], [1, 0.0004]]);
    C.sheet(28, 11, (u, w) => { const q = -0.10 + 1.10 * u, t = w * TAU, r = wide(q), z = q * all, crook = 0.0028 * bell(q, 0.40, 0.06); return [cos(t) * r * 0.86, sin(t) * r * 1.12 + crook - 0.010 * smooth(0.72, 1, q) * (q - 0.72) * 3, z]; },
      (u, w, p) => { const q = -0.10 + 1.10 * u, joint = clamp(bell(q, 0.39, 0.05) + 0.8 * bell(q, 0.69, 0.035) + smooth(0.82, 0.9, q) * 0.6), [s, k] = limb(p, joint, seed); return paint(mix(0.45, 1, smooth(-0.05, 0.2, q)) * (0.75 + 0.25 * sin(w * TAU)), noseAt(0.02 - 0.02 * (i >> 1)), KIND.shell, 0.4, smooth(0.93, 0.98, q) ? c.bone : s, 0.8, k, 0.7); }, (u, w, p) => [w * 0.6 + i * 0.2, p[2] * 15], (p) => [a, b, smooth(LEG.upper - 0.005, LEG.upper + 0.005, p[2])], true, 0.25);
    for (let h = 0; h < 72; h++) { const q = 0.10 + 0.80 * hash(h * 3.1 + i), t = hash(h * 5.3 + i * 2) * TAU, r = wide(q); hair([cos(t) * r * 0.8, sin(t) * r, q * all], [cos(t), sin(t), 0.9 + 0.4 * hash(h)], 0.007 + 0.007 * hash(h * 1.9), 0.0008, q * all < LEG.upper ? [a, a, 0] : [b, b, 0], 0.6); }
    for (const q of [0.48, 0.56, 0.64]) C.spike([0, -wide(q), q * all], [0, -0.9, 1], 0.0065, 0.0017, [b, b, 0], () => paint(0.8, 0.6, KIND.shell, 1, c.cream, 0.6, c.pale, 0.2), [0, 0, 0.4], 1, 3, 4);
  }

  // ---- the two big arms. The upper one heavy and bowed, its inner side (y) flattened between two toothed edges where the fist folds in, with the painted eye there; a short knobbed
  // wrist; the long forearm; and at its end the hammer: the swollen heel of a finger whose spear lies folded back along the arm
  for (let s = 0; s < 2; s++) {
    const m = s ? -1 : 1, [a, b, d] = [0, 1, 2].map((k) => BONES.arm(s, k)), z1 = ARM.upper, z2 = ARM.upper + ARM.mid, nose = 0.93;
    const MR = curve([[-0.014, 0.0080], [-0.006, 0.0120], [0.008, 0.0178], [0.022, 0.0218], [0.036, 0.0222], [0.050, 0.0186], [0.060, 0.0150], [0.066, 0.0132], [0.070, 0.0060]]);
    C.sheet(26, 26, (u, w) => {
      const z = mix(-0.014, 0.070, u), t = w * TAU, x = cos(t), y = sin(t), r = MR(z), flat = smooth(0.35, 0.95, y) * smooth(-0.004, 0.012, z) * smooth(0.062, 0.050, z), edge = bell(abs(t - PI / 2), 0.92, 0.12) * smooth(0, 0.012, z) * smooth(0.064, 0.054, z), p = [x * r, y * r, z];
      const e = 0.0032 * edge * (0.8 + 0.4 * abs(sin(z * 420))) - 0.0036 * flat + 0.0022 * smooth(0.055, 0.061, z) + 0.0016 * (1 - flat) * (1 - edge) * (clouds(p, 95, s * 7 + 2) - 0.5) * 2 + 0.0012 * (1 - flat) * smooth(0.55, 0.7, clouds(p, 190, 5));
      return [x * (r * 0.98 + e), y * (r + e) - 0.0035 * bell(z, 0.028, 0.03), z];
    }, (u, w, p) => { const t = w * TAU, end = clamp(smooth(0.046, 0.058, p[2]) + 0.7 * bell(abs(t - PI / 2), 0.92, 0.14) * smooth(0.005, 0.02, p[2]) + 0.7 * smooth(0.004, -0.006, p[2])), [k, q] = limb(p, end, 20 + s), n = clouds(p, 60, 8), sk = rgb(k, dim(c.shell, 0.8 + 0.7 * n), 0.8 * (1 - end)); return paint(mix(0.35, 1, smooth(-0.008, 0.012, p[2])), nose, KIND.arm, s, sk, 0.9, rgb(q, dim(c.green, 0.7 + 0.6 * n), 0.7 * (1 - end)), 0.7); }, spin, (p) => [a, b, 0.5 * smooth(z1 - 0.002, z1 + 0.006, p[2])], true, 0.75);
    for (const e of [1, -1]) for (let h = 0; h < 5; h++) { const z = 0.018 + h * 0.0095, t = PI / 2 + e * 0.92, r = MR(z) + 0.001; C.spike([cos(t) * r, sin(t) * r - 0.003 * bell(z, 0.028, 0.03), z], [cos(t) * 0.7, 0.9, 0.35], 0.0075, 0.0022, [a, a, 0], (k) => paint(1, nose, KIND.shell, 1, rgb(c.rust, c.bone, 0.3 + 0.6 * k), 0.8, rgb(c.orange, c.pale, k), 0.2), [0, 0.1, 0.1]); }
    const CR = curve([[0, 0.0060], [0.12, 0.0128], [0.35, 0.0150], [0.62, 0.0146], [0.85, 0.0135], [0.96, 0.0118], [1, 0.0070]]);
    C.sheet(16, 22, (u, w) => { const z = mix(z1 - 0.007, z2 + 0.006, u), t = w * TAU, r = CR(u), p = [cos(t) * r, sin(t) * r, z], e = 0.0018 * smooth(0.5, 0.7, clouds(p, 160, 12)) + 0.0024 * smooth(0.72, 0.82, u) * (0.7 + 0.5 * abs(sin(t * 4))) - 0.0016 * bell(u, 0.68, 0.05); return [cos(t) * (r + e), sin(t) * (r + e) * 1.05, z]; },
      (u, w, p) => { const [k, q] = limb(p, 0.85, 33 + s); return paint(mix(0.4, 1, smooth(0.05, 0.3, u)), nose, KIND.shell, 0.8, k, 0.85, q, 0.9); }, spin, (p) => [b, d, 0.6 * smooth(z2 - 0.002, z2 + 0.006, p[2])], true, 0.75);
    C.spike([0, -0.012, z1 + 0.018], [m * 0.25, -1, 0.5], 0.013, 0.0042, [b, b, 0], (k) => paint(1, nose, KIND.shell, 1, rgb(c.rust, c.bone, 0.2 + 0.7 * k), 0.8, rgb(c.orange, c.pale, k), 0.3), [0, 0.1, 0.5]);
    // the forearm, keeled down its back, thorns along it
    const FR = curve([[-0.005, 0.0060], [0.004, 0.0108], [0.018, 0.0138], [0.034, 0.0146], [0.046, 0.0146], [0.056, 0.0162], [0.062, 0.0158], [0.067, 0.0118]]);
    C.sheet(24, 18, (u, w) => { const z = mix(-0.005, 0.067, u), t = w * TAU, r = FR(z), p = [cos(t) * r, sin(t) * r, z], back = bell(sin(t), -1, 0.25), e = 0.0026 * back * abs(sin(z * 260)) + 0.0020 * bell(abs(cos(t)), 0.9, 0.12) + 0.0020 * smooth(0.52, 0.7, clouds(p, 130, 17 + s)) - 0.0018 * bell(sin(t), 0.55, 0.12) + 0.0016 * smooth(0.050, 0.058, z) * (0.6 + 0.6 * abs(sin(t * 3.5))); return [cos(t) * (r * 0.96 + e), sin(t) * (r * 1.08 + e) + 0.0030 * sin(z * 34) * smooth(0.066, 0.045, z), z2 + z + 0.004 * smooth(0.048, 0.062, z) * sin(t * 3 + s)]; },
      (u, w, p) => { const z = p[2] - z2, end = clamp(smooth(0.014, 0.002, z) + 0.8 * smooth(0.046, 0.058, z)), [k, q] = limb(p, end * 0.9, 41 + s); return paint(mix(0.45, 1, smooth(0, 0.014, z)), nose, KIND.shell, 0.6, k, 0.9, q, 0.9); }, spin, () => [d, d, 0], true, 0.75);
    // the hammer: the swollen heel of that finger. It comes out of the arm's collar as thick as the arm is, swells (most to its outer side) and ends in a face worn blunt;
    // bone, battered: growth lines round its neck, chips broken out round the edge of its face, dents and old holes everywhere
    const HZ = curve([[0, 0.040], [0.12, 0.052], [0.25, 0.0635], [0.40, 0.0765], [0.55, 0.0890], [0.68, 0.0995], [0.80, 0.1078], [0.90, 0.1120], [1, 0.113]]), HR = curve([[0, 0.0118], [0.12, 0.0142], [0.25, 0.0160], [0.40, 0.0186], [0.55, 0.0208], [0.68, 0.0204], [0.80, 0.0162], [0.90, 0.0092], [1, 0.0004]]);
    const dent = (p) => { const o = p.map((v) => v + (s ? 3 : 0)); return [clouds(o, 60, 3) - 0.5, smooth(0.54, 0.70, clouds(o, 85, 15)), smooth(0.58, 0.68, clouds(o, 170, 31)), smooth(0.46, 0.66, clouds(o, 100, 44))]; };
    C.sheet(40, 36, (u, w) => {
      const t = w * TAU, r = HR(u), z = HZ(u), neck = smooth(0.50, 0.25, u), [soft, hole, pock, chip] = dent([cos(t) * r, sin(t) * r, z]), rim = bell(u, 0.76, 0.07);
      const e = r * (0.12 * soft * (1 - neck) - 0.16 * hole * (1 - 0.7 * neck) - 0.08 * pock - 0.11 * rim * chip + 0.05 * rim + neck * (0.035 * abs(sin(t * 4 + 2 * soft))));
      return [cos(t) * (r * 0.92 + e), sin(t) * (r * 1.12 + e) - 0.0042 * bell(u, 0.56, 0.24), z2 + z];
    }, (u, w, p) => { const t = w * TAU, r = HR(u), n = clouds(p, 95, 15 + s), [, hole, pock] = dent([cos(t) * r, sin(t) * r, HZ(u)]), pit = max(hole, 0.8 * pock), skin = smooth(0.46, 0.30, u + 0.30 * (clouds(p, 70, 71) - 0.5)); return paint((0.5 + 0.5 * smooth(0.18, 0.34, u)) * (1 - 0.5 * pit), nose, KIND.bone, smooth(0.15, 0.45, u), dim(rgb(c.bone, dim(c.rust, 0.6), clamp(0.6 * pit + 0.25 * smooth(0.55, 0.7, clouds(p, 60, 71)) + 0.85 * skin)), 0.72 + 0.5 * n), 0.45, dim(rgb(c.boneWell, c.orange, clamp(0.3 * pit + 0.8 * skin)), 0.75 + 0.45 * n), 1); },
    (u, w) => [cos(w * TAU) * (1 - u) * 0.9 + s * 0.4, sin(w * TAU) * (1 - u) * 0.9], () => [d, d, 0]);
    // the finger's spear, folded back down the inside of the arm, three barbs on it
    const SP = (u) => [m * -0.004, 0.0165 + 0.0035 * sin(PI * u) - 0.001 * u, z2 + 0.080 - 0.052 * u];
    C.sheet(12, 9, (u, w) => { const p = SP(u), t = w * TAU, r = 0.0062 * pow(1 - u, 0.6) + 0.0003; return [p[0] + cos(t) * r * 0.8, p[1] + sin(t) * r, p[2]]; }, (u) => paint(0.8, nose, KIND.bone, 0.3, rgb(c.bone, c.rust, 0.5 - 0.4 * u), 0.8, c.boneWell, 0.4), (u, w) => [w * 0.4, u * 0.7], () => [d, d, 0]);
    for (const u of [0.35, 0.55, 0.74]) { const p = SP(u); C.spike(p, [m * -0.5, 1, -0.7], 0.0075, 0.0022, [d, d, 0], () => paint(1, nose, KIND.shell, 1, c.bone, 0.7, c.pale, 0.2), [0, 0, -0.3], 1, 4, 5); }
    for (const z of [0.018, 0.034, 0.050]) C.spike([m * 0.004, -FR(z), z2 + z], [m * 0.2, -1, -0.5], 0.0085, 0.0028, [d, d, 0], (k) => paint(1, nose, KIND.shell, 1, rgb(c.rust, c.bone, 0.2 + 0.7 * k), 0.8, rgb(c.orange, c.pale, k), 0.3), [0, 0.1, -0.4]);
  }

  // ---- the small arms folded under its chin: three a side, thin, each ending in a round hand with one finger shut on it
  for (let s = 0; s < 2; s++) for (let k = 0; k < 3; k++) {
    const m = s ? -1 : 1, b = BONES.small(s, k), S = BONES.shield, A = [SMALL0[k][0] * m, SMALL0[k][1], SMALL0[k][2]], E = [SMALL[k][0] * m, SMALL[k][1], SMALL[k][2]], H = [E[0] - m * 0.009, E[1] - 0.012 + 0.002 * k, E[2] + 0.021 - 0.002 * k], P = (u) => (u < 0.5 ? A.map((v, i) => mix(v, E[i], u * 2)) : E.map((v, i) => mix(v, H[i], u * 2 - 1))), r = curve([[0, 0.0056], [0.25, 0.0048], [0.46, 0.0040], [0.52, 0.0046], [0.70, 0.0034], [0.78, 0.0038], [0.87, 0.0064], [0.94, 0.0058], [0.98, 0.0036], [1, 0.0004]]);
    C.sheet(30, 14, (u, w) => { const v = smooth(0, 1, u) * 0.35 + u * 0.65, p = P(v), q = P(min(1, v + 0.02)), o = P(max(0, v - 0.02)), d = q.map((x, i) => x - o[i]), l = hypot(...d), z = d.map((x) => x / l), x0 = hypot(z[2], z[0]) || 1, X = [z[2] / x0, 0, -z[0] / x0], Y = [z[1] * X[2] - z[2] * X[1], z[2] * X[0] - z[0] * X[2], z[0] * X[1] - z[1] * X[0]], t = w * TAU, R = r(v) + 0.0007 * smooth(0.45, 0.7, clouds(p.map((x, i) => x + (X[i] * cos(t) + Y[i] * sin(t)) * 0.005), 260, 7)); return p.map((x, i) => x + (X[i] * cos(t) * 0.85 + Y[i] * sin(t) * 1.1) * R); },
      (u, w, p) => { const [q, e] = limb(p, 0.75 + 0.25 * bell(u, 0.5, 0.06), 60 + k); return paint(0.7, 0.92, KIND.shell, 0.6, q, 0.9, e, 0.5); }, (u, w) => [w * 0.4, u * 0.8 + k * 0.3], () => [S, b, 0]);
    const n = C.B.length / 3, rows = 30, cols = 15; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) C.B[(n - rows * cols + i * cols + j) * 3 + 2] = smooth(0.46, 0.54, smooth(0, 1, i / (rows - 1)) * 0.35 + i / (rows - 1) * 0.65);   // (the elbow bends)
    C.spike([H[0], H[1] + 0.004, H[2] - 0.001], [-m * 0.3, 0.75, -0.6], 0.0095, 0.0022, [b, b, 0], () => paint(0.9, 0.92, KIND.shell, 1, c.cream, 0.8, c.pale, 0.2), [0, -0.3, -0.8]);
  }

  // ---- its face
  { const h = BONES.head, H = [h, h, 0], y0 = HEAD.y, z0 = HEAD.z, at = (x, y, z) => [x, y0 + y, z0 + z], face = (p, k = 0) => { const n = clouds(p, 85, 90); return [dim(rgb(c.limb, c.rust, clamp(k + 0.5 * smooth(0.45, 0.6, n))), 0.6 + 0.7 * n), dim(rgb(c.orange, c.teal, clamp(0.55 * smooth(0.45, 0.6, n) - k)), 0.65 + 0.6 * n)]; };
    // the block of it, under the eyes: cheeks swelling behind the jaws, hollow in front where its mouth is
    const W = curve([[0, 0.0280], [0.35, 0.0290], [0.6, 0.0262], [0.82, 0.0200], [0.95, 0.0110], [1, 0.0010]]), T = curve([[0, 0.0200], [0.35, 0.0190], [0.6, 0.0140], [0.82, 0.0070], [0.95, 0.0000], [1, -0.0070]]), B = curve([[0, -0.0290], [0.35, -0.0320], [0.6, -0.0300], [0.82, -0.0230], [0.95, -0.0150], [1, -0.0080]]);
    C.sheet(20, 28, (u, w) => { const t = w * TAU, x = sin(t), y = -cos(t), X = W(u), top = T(u), bot = B(u), mid = (top + bot) / 2, half = (top - bot) / 2; let e = 0.0042 * bell(abs(x), 0.95, 0.25) * bell(y, -0.25, 0.35) * bell(u, 0.52, 0.2) - 0.0026 * bell(abs(x), 0.95, 0.4) * bell(y, 0.45, 0.2) * smooth(0.3, 0.6, u); const p = at(sign(x) * pow(abs(x), 0.85) * X, mid + half * y, -0.022 + 0.046 * u); e += 0.0016 * (clouds(p, 160, 6) - 0.5) * 2; return [p[0] + x * e, p[1] + y * e, p[2] + e * smooth(0.6, 1, u)]; },
      (u, w, p) => { const [s, k] = face(p, 0.1), y = -cos(w * TAU), deep = smooth(0.62, 0.85, u) * smooth(0.3, -0.2, y); return paint(mix(0.3, 0.85, smooth(0.25, 0.7, u)) * (0.75 + 0.25 * y) * (1 - 0.8 * deep), 0.97, KIND.shell, 0.8, dim(s, 1 - 0.8 * deep), 0.9, dim(k, 1 - 0.8 * deep), 1); }, spin, () => H, true, 0.5);
    // its mouth plate: a horned shield hung under the feelers, a ridge down the middle, a boss to either side, coming to a lip over the jaws
    const PW = curve([[0, 0.0100], [0.2, 0.0142], [0.45, 0.0158], [0.7, 0.0112], [0.88, 0.0066], [1, 0.0022]]);
    C.sheet(15, 18, (u, w) => { const q = w * 2 - 1, x = q * 1.12, in_ = abs(x) > 1 ? (abs(x) - 1) / 0.12 : 0, k = min(1, abs(x)), X = sign(x) * PW(u) * k * (1 - 0.1 * in_); return at(X, -0.0010 - 0.0265 * u, 0.0215 + 0.0085 * sin(PI * clamp(0.12 + 0.8 * u)) - 0.0110 * k * k + 0.0034 * bell(X, 0, 0.0016) * smooth(1.05, 0.6, u) + 0.0028 * bell(k, 0.55, 0.22) * bell(u, 0.42, 0.18) + 0.0016 * bell(k, 0.95, 0.10) - 0.006 * in_ + 0.004 * bell(u, 0.97, 0.06)); },
      (u, w, p) => { const x = abs(w * 2 - 1) * 1.12, n = clouds(p, 170, 3), e = clamp(smooth(0.72, 0.95, x) + smooth(0.80, 0.95, u) + 0.7 * bell(p[0], 0, 0.0018)); return paint(mix(0.55, 1, smooth(0, 0.3, u)), 0.985, KIND.shell, 0.8, dim(rgb(rgb(c.ink, c.shell, n), rgb(c.rust, c.cream, 0.45 * n), e), 0.8 + 0.5 * n), 0.95, dim(rgb(c.teal, c.orange, e), 0.8 + 0.4 * n), 0.8); }, spin, () => H, false, 0.5);
    C.sheet(9, 14, (u, w) => { const t = PI * u, a = w * TAU; return at(cos(a) * sin(t) * 0.0125, -0.0275 + sin(a) * sin(t) * 0.0105, 0.0120 - cos(t) * 0.0085); }, () => paint(0.10, 0.98, KIND.mouth, 0, dim(c.rust, 0.12), 0.6, dim(c.rust, 0.2), 0.3), (u, w) => [w, u], () => H);
    // the beak of its brow: a pointed plate between the eyes with a thorn to either side, over a dark hollow
    C.sheet(12, 16, (u, w) => { const t = w * TAU, x = sin(t), y = -cos(t), X = 0.0200 * pow(1 - u, 0.8) * (1 - 0.25 * bell(u, 0.5, 0.15)) + 0.0004, H0 = 0.0062 * pow(1 - u, 0.5) + 0.0003; return at(x * X, 0.0215 + 0.002 * u - 0.013 * u * u + y * H0 * (y > 0 ? 1 : 0.5) + (y > 0 ? 0.0036 * bell(x, 0, 0.18) * smooth(1, 0.8, u) : 0), -0.014 + 0.066 * u); },
      (u, w, p) => { const [s, k] = coat(p, smooth(0.35, 0.9, max(u, abs(sin(w * TAU)))), 0, 97); return paint(cos(w * TAU) < 0 ? 1 : 0.25, 0.98, KIND.shell, 0.8, rgb(s, c.bone, 0.6 * smooth(0.8, 1, u)), 0.9, k, 0.8); }, spin, () => H, true, 0.5);
    for (const m of [1, -1]) {
      C.spike(at(m * 0.0135, 0.0200, 0.006), [m * 0.30, 0.42, 1], 0.0215, 0.0042, H, (k) => paint(1, 0.98, KIND.shell, 1, rgb(c.rust, c.bone, 0.1 + 0.8 * k), 0.9, rgb(c.orange, c.pale, k), 0.4), [-m * 0.1, -0.2, 0]);
      // jaws: two heavy hooks that close from the sides under its mouth plate, dark at the tip, a row of teeth down the inside of each; and a feeler of its lip beside them
      const Jw = (u) => at(m * (0.0225 * cos(u * 1.45) + 0.0010), -0.0150 - 0.0245 * sin(u * 1.65), 0.0095 + 0.0165 * sin(u * 1.7));
      C.sheet(18, 12, (u, w) => { const p = Jw(u), t = w * TAU, r = 0.0088 * pow(1 - u, 0.60) + 0.0005 + 0.0012 * bell(u, 0.32, 0.06), a = Jw(max(0, u - 0.03)), b = Jw(min(1, u + 0.03)), d = b.map((v, i) => v - a[i]), l = hypot(...d), z = d.map((v) => v / l), xl = hypot(z[1], z[2]) || 1, X = [0, z[2] / xl, -z[1] / xl], Y = [z[1] * X[2] - z[2] * X[1], z[2] * X[0] - z[0] * X[2], z[0] * X[1] - z[1] * X[0]]; return p.map((v, i) => v + (X[i] * cos(t) + Y[i] * sin(t) * 0.8) * r); },
        (u, w, p) => { const [s, k] = face(p, 0.5); return paint(0.55 + 0.4 * u, 0.98, KIND.shell, 0.8, rgb(s, c.ink, smooth(0.42, 0.62, u)), 1, rgb(k, dim(c.teal, 0.3), smooth(0.45, 0.7, u)), 0.6); }, (u, w) => [w * 0.5, u * 0.6], () => H);
      for (let k = 0; k < 5; k++) { const u = 0.36 + k * 0.135, p = Jw(u); C.spike([p[0] - m * 0.0030 * (1 - u), p[1] + 0.0010, p[2] + 0.0030 * (1 - u)], [-m * 0.75, 0.55, 0.45], 0.0082 - 0.0009 * k, 0.0021, H, () => paint(1, 0.98, KIND.shell, 1, c.cream, 1, c.pale, 0.1), [0, 0.1, 0], 1, 4, 5); }
      tubeOf([at(m * 0.0250, -0.0140, 0.006), at(m * 0.0300, -0.0220, 0.020), at(m * 0.0235, -0.0370, 0.030), at(m * 0.0150, -0.0440, 0.028)], (u) => 0.0032 * (1 - 0.6 * u) + 0.0014 * bell(u, 0.45, 0.07) + 0.0014 * bell(u, 0.80, 0.06), 14, 8, H, 0.8);
      for (let k = 0; k < 3; k++) C.spike(at(m * (0.0275 - 0.002 * k), -0.002 - 0.009 * k, 0.002 + 0.005 * k), [m * 1, 0.1 - 0.2 * k, 0.7], 0.0085, 0.0024, H, (e) => paint(1, 0.97, KIND.shell, 1, rgb(c.rust, c.bone, e), 0.8, rgb(c.orange, c.pale, e), 0.2), [0, 0.1, 0]);
      // the thick stems its feelers grow from, in three joints
      const [fx, fy, fz] = FEELERS[0], root = [m * 0.0072, y0 - 0.0060, z0 + 0.014], tip = [m * fx, fy - 0.001, fz];
      tubeOf([root, root.map((v, i) => mix(v, tip[i], 0.45)), tip], (u) => 0.0053 - 0.0012 * u + 0.0010 * bell(u, 0.38, 0.05) + 0.0010 * bell(u, 0.72, 0.05), 16, 10, H, 0.5);
      // the arm of its paddle, then the paddle, a stiff oval fringed all round
      const P = [PADDLE[0] * m, PADDLE[1], PADDLE[2]], pb = BONES.paddle(m > 0 ? 0 : 1);
      tubeOf([at(m * 0.0140, -0.0090, 0.004), at(m * 0.0165, -0.0095, 0.016), P, [P[0], P[1], P[2] + 0.018]], (u) => 0.0078 - 0.0038 * u + 0.0012 * bell(u, 0.62, 0.06), 16, 11, null, 0.6, (p) => [h, pb, smooth(-0.004, 0.004, p[2] - P[2])]);
      const Pw = (u) => 0.0132 * pow(sin(PI * clamp(0.06 + 0.92 * pow(u, 0.85))), 0.62);
      C.sheet(14, 12, (u, w) => { const t = w * TAU, x = sin(t), y = -cos(t); return [P[0] + x * Pw(u), P[1] + y * (0.0022 * (1 - 0.7 * u) + 0.0002) + 0.0016 * bell(x, 0.1, 0.16) * (y > 0 ? 1 : 0) + 0.0030 * x * x * u, P[2] + 0.012 + 0.058 * u]; },
        (u, w, p) => { const n = clouds(p, 60, 5), x = abs(sin(w * TAU)), rim = clamp(max(smooth(0.72, 0.86, x), smooth(0.88, 0.95, u))), rib = smooth(0.22, 0.06, x) * smooth(1, 0.7, u), stem = smooth(0.22, 0, u); return paint(0.95, 0.99, KIND.blade, u, dim(rgb(rgb(c.limb, c.shell, smooth(0.4, 0.62, n)), c.rust, clamp(rib + stem + 0.8 * rim)), 0.8 + 0.5 * n), 0.75, dim(rgb(rgb(c.orange, c.green, 0.8 * smooth(0.45, 0.62, n)), rgb(c.orange, c.pale, 0.4 * rim), clamp(rib + stem + rim)), 0.8 + 0.4 * n), 0.5); }, (u, w, p) => [0.4 + sin(w * TAU) * 0.2, p[2] * 15], () => [pb, pb, 0]);
      for (let k = 0; k < 64; k++) { const t = -2.35 + 4.7 * k / 63, u = 0.5 + 0.5 * cos(t), q = clamp(u, 0.03, 0.985), S = sin(t) < 0 ? -1 : 1; hair([P[0] + S * Pw(q) * 0.94, P[1] + 0.003 * q, P[2] + 0.012 + 0.058 * q], [S * (0.95 - 0.75 * q), 0, 0.35 + q], 0.0085 + 0.004 * hash(k), 0.0007, [pb, pb, 0], 0.99); }
      // the eye: an egg set crosswise on a stout stalk that thickens into it, a ragged brow of shell over it
      const e = [EYE[0] * m, EYE[1], EYE[2]], q = [STALK[0] * m, STALK[1], STALK[2]], eb = BONES.eye(m > 0 ? 0 : 1);
      tubeOf([[q[0] * 0.8, q[1] - 0.004, q[2] - 0.008], q, q.map((v, i) => mix(v, e[i], 0.5) + (i === 1 ? 0.001 : 0)), e.map((v, i) => mix(q[i], v, 0.92))], (u) => mix(0.0066, 0.0068, u) + 0.0060 * smooth(0.62, 1, u), 16, 14, null, 0.45, (p) => [h, eb, smooth(0.15, 0.85, (p[1] - q[1]) / (e[1] - q[1]))]);
      C.sheet(19, 20, (u, w) => { const t = PI * u, a = w * TAU, r = sin(t); return [e[0] + cos(a) * r * 0.0142, e[1] - cos(t) * 0.0186, e[2] + sin(a) * r * 0.0142]; }, (u, w) => paint(1, 0.99, KIND.eye, m, c.eye, 1, c.eyeWell, 0), (u, w) => [w, u * 2 - 1], () => [eb, eb, 0]);
    }
    function tubeOf(P, r, n, s, bone, rust, bones) {
      const X = [0, 1, 2].map((k) => curve(P.map((p, i) => [i / (P.length - 1), p[k]]))), on = (u) => X.map((f) => f(u));
      C.sheet(n, s, (u, w) => { const v = clamp(u / 0.94), cap = u > 0.94 ? Math.sqrt(max(0.0004, 1 - ((u - 0.94) / 0.06) ** 2)) : 1, p = on(v), a = on(max(0, v - 0.02)), b = on(min(1, v + 0.02)), d = b.map((q, i) => q - a[i]), l = hypot(...d), z = d.map((q) => q / l), xl = hypot(z[2], z[0]) || 1, A = [z[2] / xl, 0, -z[0] / xl], Y = [z[1] * A[2] - z[2] * A[1], z[2] * A[0] - z[0] * A[2], z[0] * A[1] - z[1] * A[0]], t = w * TAU, R = r(v) * cap; return p.map((q, i) => q + (A[i] * cos(t) + Y[i] * sin(t)) * R + (u > 0.94 ? z[i] * r(1) * 0.5 * (u - 0.94) / 0.06 : 0)); },
        (u, w, p) => { const [s0, k] = limb(p, rust, 70); return paint(mix(0.45, 1, smooth(0, 0.3, u)), 0.98, KIND.shell, rust, s0, 0.9, k, 0.6); }, (u, w) => [w * 0.45, u * 0.7], bones || (() => bone));
    }
  }

  // ---- salt grown on its back: little cubes, thickest along the middle, in patches. `own`: how much salt must be left for this one to stay
  { const G = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]], white = [c.salt, 0.9];
    for (let n = 0, t = 0; n < 260 && t < 9000; t++) {
      const ringN = floor(hash(t * 1.3 + 2) * 12.99), sh = ringN > 9, r = RINGS[min(9, ringN)], q = hash(t * 2.9), a = (hash(t * 4.7) - 0.5) * 2.3, k = sh ? 0.12 + 0.8 * hash(t * 5.1) : 0.45 + 0.42 * q, z = sh ? SHIELD.z + SHIELD.l * (1 - k) : mix(r.z + 0.007, r.z - r.l - 0.0095, k), W = sh ? SW(k) : r.w, H = sh ? SH(k) : r.h, p = [W * sign(a) * pow(abs(sin(a)), 0.9), H * pow(cos(a), 0.86), z], patch = clouds(p, 30, 17);
      if (patch < 0.60) continue; n++;
      const size = 0.0010 + 0.0021 * hash(t * 7.7) ** 2.2 * (0.5 + 2.2 * (patch - 0.5) * 2), e = [hash(t * 3.3) * TAU, hash(t * 6.1) * TAU, hash(t * 8.3) * TAU].map((v) => v * 0.35), E = new THREE.Euler(...e), v = new THREE.Vector3(), own = clamp(0.08 + 0.80 * cloud(p[0] * 26 + 5, p[1] * 26, p[2] * 26) + 0.12 * hash(t), 0.05, 0.98), bone = sh ? BONES.shield : ringN;
      const nx = sin(a), ny = cos(a), c0 = [p[0] + nx * (size * 0.6 + 0.0022), p[1] + ny * (size * 0.6 + 0.0022), z], stretch = [1, 0.7 + 0.7 * hash(t * 9.1), 1];
      for (const f of G.slice(0, 5)) { const u = [f[1], f[2], f[0]], w = [f[2], f[0], f[1]], k0 = C.P.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(...[0, 1, 2].map((q) => (f[q] + u[q] * i + w[q] * j) * size * stretch[q])).applyEuler(E); C.P.push(c0[0] + v.x, c0[1] + v.y, c0[2] + v.z); v.set(...f).applyEuler(E); C.N.push(v.x, v.y, v.z); C.F.push(...paint(1, noseAt(z), KIND.grain, own, white[0], white[1], white[0], 0)); C.UV.push(i, j); C.B.push(bone, bone, 0); } C.ix.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3); }
    }
  }
  return C.geometry();
}

// ---- the skin of its shell: knobs of two sizes standing out of it, pits between them, hair-fine wear. A picture that repeats. r, g: which way the
// surface leans; b: how high it stands; a: the pits (dark, 0) and the worn tops of its knobs (pale, 1)
let picture = null;
export function crust() {
  if (picture) return picture;
  const n = 256, high = new Float32Array(n * n), tone = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  const cells = (c, seed) => { const P = Array.from({ length: c * c }, (_, k) => [hash(k * 1.7 + seed), hash(k * 2.3 + seed + 7), hash(k * 3.9 + seed + 3)]); return (x, y, out) => { const u = x / n * c, v = y / n * c, i = floor(u), j = floor(v); let a = 9; for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const o = P[((j + q + c) % c) * c + (i + r + c) % c], e = hypot(i + r + o[0] - u, j + q + o[1] - v); if (e < a) { a = e; out[1] = o[2]; } } out[0] = a; }; };
  const big = cells(9, 1), small = cells(22, 40), pit = cells(13, 80), o = [0, 0];
  const soft = (x, y, f, s) => { const u = x / n * f, v = y / n * f, i = floor(u), j = floor(v), a = u - i, b = v - j, h = (p, q) => hash(((p % f) + f) % f + (((q % f) + f) % f) * 57 + s), su = a * a * (3 - 2 * a), sv = b * b * (3 - 2 * b); return mix(mix(h(i, j), h(i + 1, j), su), mix(h(i, j + 1), h(i + 1, j + 1), su), sv); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const wx = x + 5 * soft(x, y, 16, 3), wy = y + 5 * soft(x, y, 16, 9), k = y * n + x; let h = 0.30 + 0.22 * soft(x, y, 8, 5) + 0.10 * soft(x, y, 32, 6) + 0.05 * soft(x, y, 64, 8), t = 0.5;
    big(wx, wy, o); { const r = 0.24 + 0.22 * o[1], b = smooth(r, r * 0.25, o[0]) * (o[1] > 0.3 ? 1 : 0); h += 0.34 * b; t += 0.32 * smooth(0.55, 1, b); }
    small(wx, wy, o); { const b = smooth(0.40, 0.08, o[0]) * smooth(0.25, 0.6, o[1]); h += 0.15 * b; t += 0.14 * b; }
    pit(wx, wy, o); if (o[1] > 0.55) { const b = smooth(0.24, 0.10, o[0]); h -= 0.36 * b; t -= 0.5 * b; }
    high[k] = h; tone[k] = t + 0.14 * (soft(x, y, 32, 12) - 0.5);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const h = (i, j) => high[((j + n) % n) * n + (i + n) % n], k = (y * n + x) * 4;
    d[k] = clamp(0.5 + (h(x + 1, y) - h(x - 1, y)) * 2.4) * 255; d[k + 1] = clamp(0.5 + (h(x, y + 1) - h(x, y - 1)) * 2.4) * 255; d[k + 2] = clamp(high[y * n + x]) * 255; d[k + 3] = clamp(tone[y * n + x]) * 255;
  }
  picture = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); picture.wrapS = picture.wrapT = THREE.RepeatWrapping; picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.generateMipmaps = true; picture.anisotropy = 4; picture.needsUpdate = true;
  return picture;
}
