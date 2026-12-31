// What the Sourmere's hazards look like (mire-hazards.js is what they do; mire-beds.js where they grow).
//
//   Clasp     a flytrap low on the ground: two cupped halves on a hinge, toothed, with hairs standing in it that light when it has felt you
//   Dewhand   a sundew's tall arms. Each arm is an instance of its own that bends along its length (`armAt`), so one can reach over by itself
//   Drops     the glue at the ends of its hairs, a point each, shaded as the little lenses they are; and the threads it pulls into
//   Gulper    a great ribbed pitcher: a rolled lip, a lid, light down its throat, and a lump that travels down it when it has eaten
//   Swell     gas under a stretched skin. Burst, the skin lies torn in flaps, and knits as it fills again
//   Wisps     cold little flames, each with its light lying on the water under it
//
// Clasps, Dewhands and Gulpers are drawn by the jungle's own shader for what is alive (livingMesh, `posed`) with a few lines put in (`tune`).
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { ASIDE } from './mire-water.js';
import { leaf, livingMesh, mix, ring, turn } from './jungle-plants.js';
import { smooth } from './jungle-land.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, f = (x) => x.toFixed(4);

// a round tapering spike along P(u, pose) -> [x, y, z]; r(u): how thick
const _t = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
function spike(S, P, r, { nu = 3, sides = 3, mat = () => [0.3, 0, 0] } = {}) {
  S.sheet(nu, sides, (u, v, k) => {
    const p = P(u, k), q = P(u + 0.01, k), o = P(u - 0.01, k), a = v * TAU, R = r(u);
    _t.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(); _a.set(_t.z, 0.02, -_t.x + 0.01).cross(_t).normalize(); _b.crossVectors(_t, _a);
    return [0, 1, 2].map((i) => p[i] + (_a.getComponent(i) * Math.cos(a) + _b.getComponent(i) * Math.sin(a)) * R);
  }, mat, (u) => [0.5, u]);
}
const bead = (S, P, R, light) => S.sheet(4, 6, (u, v, k) => { const p = P(k), a = v * TAU, w = Math.sin(Math.PI * u) * R; return [p[0] + Math.cos(a) * w, p[1] - Math.cos(Math.PI * u) * R, p[2] + Math.sin(a) * w]; }, () => [0.3, 0, light], (u) => [0.5, u]);

// --- the shapes: pose 1 is open, 0 shut ------------------------------------------------
// a Clasp's half (side 1 or -1), `big` times life size about (x0, z0), its hinge lying at `yaw`. u: 0 at the hinge to 1 at the rim; thick: 0 on its inner face, 1 on its outer
const W = 0.05, D = 0.058, THROAT = 2, OUTSIDE = 3.4, TOOTH = 4;     // (what a part of it is, for `tune`: in the place of how far it bends, which nothing here does. THROAT: on to 3 at its lip; TOOTH: on to 5 at its tip)
const lobe = (side, big, x0, z0, yaw, y0) => (u, v, k, thick = 0, past = 0) => {
  const a = v * 2 - 1, A = a * 1.5, th = mix(1.45, 0.2, k), rim = D * (0.3 + 0.7 * Math.cos(A) ** 0.62), X = mix(a * W * 0.8, W * 1.08 * Math.sin(A), u ** 0.9), Y = rim * u;
  const cup = mix(0.027, 0.011, k) * Math.sin(Math.PI * Math.min(1, 0.04 + 0.96 * u)) * (1 - 0.5 * a * a) - mix(0, 0.0045, k) * smooth(0.72, 1, u) + thick * 0.0026 * (1 - 0.6 * u ** 5) + 0.0006 * Math.sin(a * 21) * u;
  // teeth: on past the rim, spread, and leaning in over the other half when it is shut
  const T = th + mix(0.42, 0.5, k), far = past * big, side0 = side * big;
  const q = turn(yaw, big * X + far * 0.5 * Math.sin(A), 0, side0 * (0.003 + Y * Math.cos(th) + cup * Math.sin(th)) + side * far * Math.cos(T));
  return [x0 + q[0], y0 + big * (Y * Math.sin(th) - cup * Math.cos(th)) + far * Math.sin(T), z0 + q[2]];
};
function clasp(S, big, x0, z0, yaw, y0, fine) {
  for (const side of [-1, 1]) {
    const L = lobe(side, big, x0, z0, yaw, y0), rows = fine ? [0, 0.1, 0.22, 0.34, 0.45, 0.53, 0.58, 0.61, 0.67, 0.78, 0.9, 1] : [0, 0.2, 0.4, 0.58, 0.61, 0.72, 0.86, 1], inner = (u) => Math.min(1, u / 0.58), outer = (u) => 1 - Math.max(0, u - 0.61) / 0.39;
    // its inner face, over the lip, and down its back, in one skin
    S.sheet(rows, fine ? 18 : 8, (u, v, k) => (u <= 0.58 ? L(inner(u), v, k) : L(outer(u), v, k, 1)),
      (u) => (u <= 0.6 ? [THROAT + inner(u), 0, 0.05 * (1 - inner(u)) ** 2] : [OUTSIDE, 1, 0]), (u, v) => (u <= 0.6 ? [Math.abs(v * 18 % 2 - 1), inner(u) * 0.9] : [Math.abs(v * 10 % 2 - 1), outer(u)]));
    const n = fine ? 15 : 7;
    for (let i = 0; i < n; i++) {
      const v = 0.035 + 0.93 * (i + (side > 0 ? 0.5 : 0)) / n, long = 0.0225 * (0.6 + 0.4 * Math.sin(Math.PI * v)) * (0.9 + 0.2 * ((i * 0.618) % 1));
      spike(S, (u, k) => { const p = L(1, v, k, 0.5, long * u); p[1] += big * long * 0.25 * u * u * (1 - k); return p; }, (u) => big * 0.0024 * (1 - u) ** 0.7, { nu: fine ? 3 : 1, mat: (u) => [TOOTH + u, 0, 0] });
    }
    // three hairs to a side, a bead on each: these feel (their light goes by how much it has felt: over 1.5 in `tune`)
    if (fine) for (const v of [0.27, 0.5, 0.73]) {
      const H = (u, k) => { const p = L(0.52, v, k), th = mix(1.45, 0.2, k), q = turn(yaw, 0, 0, -side * Math.sin(th)); return [p[0] + q[0] * 0.015 * u, p[1] + Math.cos(th) * 0.015 * u, p[2] + q[2] * 0.015 * u]; };
      spike(S, H, (u) => 0.0007 * (1 - 0.5 * u), { nu: 2, mat: (u) => [0.2, 0, 1.6 + 0.3 * u] });
      bead(S, (k) => H(1, k), 0.0016, 2.2);
    }
  }
  // the ridge it hinges on
  S.sheet(fine ? 8 : 4, fine ? 7 : 4, (u, v) => { const a = v * TAU, l = (u * 2 - 1) * W * 0.86 * big, R = big * 0.0062 * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 6)); const q = turn(yaw, l, 0, Math.cos(a) * R); return [x0 + q[0], y0 - big * 0.002 + Math.sin(a) * R, z0 + q[2]]; }, () => [THROAT, 0, 0.02], (u, v) => [Math.abs(v * 6 % 2 - 1), u]);
}

// a Dewhand's arm lies straight in its shape, x along it, y off its upper face, z across it: armAt bends it. (x below 0: a leaf at its foot, left as it is)
const ARM = [0.084, 0.096, 0.06], REACH = ARM[0] + ARM[1] + ARM[2], HELD = [0.12, 0.42, 0.4], OVER = [0.42, 1.45, 2.1], UPRIGHT = 1.45;   // its three lengths (m), how far each turns held up and bent over (rad), and how it starts
export const DROPS = [];
const strap = (s) => 0.0078 * smooth(0.07, 0.115, s) * (1 - 0.35 * smooth(0.12, 0.2, s)) * Math.sqrt(Math.max(0, 1 - smooth(0.2, REACH + 0.002, s) ** 2));

export const TRAPS = {
  clasp: {
    tall: 0.06, tint: ['#7f8c48', '#94803f'], pale: '#d47f5c', glow: '#ffa544', veins: [0.5, 0.35], sheen: 1.3,
    shape: (S, r) => {
      ring(S, 8, r, (yaw, i) => leaf(S, { yaw, len: 0.074 + 0.018 * r(), wid: 0.0135, rise: [0.05 + 0.06 * (i % 2), 0.05 + 0.06 * (i % 2)], droop: [0.12, 0.12], fold: [0.3, 0.3], nu: 5, nv: 2, base: 0.018, wave: 0.3, outline: (u) => 0.32 + 0.68 * Math.sin(Math.PI * Math.min(1, 0.08 + 0.86 * u ** 1.5)) ** 0.8 - 0.32 * smooth(0.9, 1, u) }), 0.35);
      S.sheet(2, 8, (u, v) => { const a = v * TAU, R = mix(0.017, 0.0055, u ** 0.6); return [Math.cos(a) * R * 1.5, -0.006 + 0.022 * u, Math.sin(a) * R]; }, () => [0.2, 1, 0], (u, v) => [Math.abs(v * 8 % 2 - 1), u]);      // its stalk
      clasp(S, 1, 0, 0, 0, 0.0175, true);
      // young ones at the ends of two of its leaves
      for (const [a, big] of [[0.95, 0.36], [3.75, 0.44]]) clasp(S, big, Math.cos(a) * 0.092, Math.sin(a) * 0.092, a + 0.5, 0.013, false);
    },
  },
  dewhand: {
    tall: 0.2, tint: ['#98a24c', '#b0843f'], pale: '#c07a55', glow: '#ffb552', veins: [0.35, 0.5], sheen: 1, skin: ['blade', 'blade'],
    shape: (S, r) => {
      DROPS.length = 0;
      S.sheet(6, 5, (u, v) => { const s = u * 0.094, a = v * TAU, R = 0.0026 - 0.001 * u; return [s, Math.sin(a) * R, Math.cos(a) * R]; }, (u) => [0.3, u < 0.5 ? 0 : 1, 0.02], (u) => [0.5, u]);
      const rows = [0.066, 0.076, 0.088, 0.1, 0.113, 0.127, 0.141, 0.155, 0.169, 0.183, 0.197, 0.21, 0.222, 0.232, REACH].map((s) => s / REACH), lift = (s, a) => 0.3 * strap(s) * a * a;
      S.sheet(rows, 4, (u, v) => { const s = u * REACH, a = v * 2 - 1; return [s, lift(s, a), a * strap(s)]; }, () => [0.5, 1, 0.06], (u, v) => [v * 2 - 1, u]);
      // hairs all along its blade, longest at the edges, a drop of glue on each
      for (let i = 0; i < 46; i++) {
        const s = 0.088 + (REACH - 0.09) * ((i + 0.5 * r()) / 46), row = i % 3, a = [-1, 1, 0][row] * (0.85 + 0.15 * r()) + (row === 2 ? (r() - 0.5) * 0.8 : 0), out = row === 2 ? 0.2 : 1, l = (row === 2 ? 0.006 : 0.0105) * (0.75 + 0.5 * r()) * (0.7 + 0.5 * smooth(0.09, 0.14, s));
        const from = [s, lift(s, a), a * strap(s) * 0.96], to = [s + (r() - 0.4) * 0.005 + (s > REACH - 0.02 ? 0.006 : 0), from[1] + l * (row === 2 ? 1 : 0.55 + 0.3 * r()), from[2] + Math.sign(a || 1) * l * out * 0.85];
        S.sheet(1, 1, (u, v) => { const w = (v - 0.5) * 0.0009 * (1 - 0.4 * u); return [mix(from[0], to[0], u) + w, mix(from[1], to[1], u), mix(from[2], to[2], u)]; }, (u) => [0.4, 0, 0.1 + 0.25 * u], (u) => [0.5, u]);
        DROPS.push(...to, 0.0019 + 0.0011 * r());
      }
      // a leaf at its foot
      const own = r() * 0.6; S.sheet(5, 2, (u, v) => { const a = v * 2 - 1, w = 0.011 * Math.sin(Math.PI * (0.12 + 0.88 * u)) ** 0.8, q = turn(own, 0.004 + 0.062 * u, 0.003 + 0.03 * Math.sin(u * 2) - 0.012 * u * u + 0.25 * w * a * a, a * w); return [-q[0], q[1], q[2]]; }, (u) => [0.3, 1, 0], (u, v) => [v * 2 - 1, u]);
    },
  },
  gulper: {
    tall: 0.34, tint: ['#8c8a4c', '#7d6a48'], pale: '#cb8a62', glow: '#ffae4a', veins: [0.55, 0.3], sheen: 1.4,
    shape: (S, r) => {
      pitcher(S, 1, 0, 0, 0, true);
      pitcher(S, 0.34, 0.085, 0.05, 0.9, false); pitcher(S, 0.24, 0.02, -0.092, -1.4, false);
      ring(S, 6, r, (yaw, i) => leaf(S, { yaw, len: 0.13 + 0.05 * r(), wid: 0.017, rise: [0.75, 0.75], droop: [0.66, 0.66], fold: [0.4, 0.4], nu: 7, nv: 2, base: 0.012, wave: 0.2 }), 0.6);
    },
  },
};

// a pitcher `big` times life size standing at (x0, z0), its mouth turned to `face`
const BODY = [[0, 0.011], [0.1, 0.024], [0.22, 0.043], [0.36, 0.054], [0.5, 0.0535], [0.64, 0.045], [0.78, 0.0385], [0.9, 0.0405], [1, 0.0455]];
const girth = (u) => { let i = 0; while (i < BODY.length - 2 && u > BODY[i + 1][0]) i++; const [a, b] = [BODY[i], BODY[i + 1]], P = BODY[i - 1] || a, Q = BODY[i + 2] || b, t = (u - a[0]) / (b[0] - a[0]), m0 = (b[1] - P[1]) / 2, m1 = (Q[1] - a[1]) / 2; return a[1] * (1 - t) ** 2 * (1 + 2 * t) + b[1] * t * t * (3 - 2 * t) + m0 * t * (1 - t) ** 2 - m1 * t * t * (1 - t); };
const TALL = 0.27;
function pitcher(S, big, x0, z0, face, fine) {
  const lean = (u) => -0.022 * Math.sin(Math.PI * u) + 0.03 * u * u, mouth = (a) => 0.016 * (1 - Math.cos(a)), put = (x, y, z) => { const q = turn(face, x * big, y * big, z * big); return [x0 + q[0], q[1] - 0.004, z0 + q[2]]; };
  const wall = (u, a, k, inn = 0) => { const R = (girth(u) - inn) * (1 + 0.035 * Math.cos(a * 11) * Math.sin(Math.PI * u) ** 0.7); return [lean(u) + Math.cos(a) * R, TALL * u + mouth(a) * smooth(0.6, 1, u), Math.sin(a) * R]; };
  S.sheet(fine ? 14 : 7, fine ? 22 : 11, (u, v) => put(...wall(u, v * TAU)), (u) => [0.25, 1, 0.035 + 0.1 * Math.sin(Math.PI * smooth(0.05, 0.75, u)) ** 2], (u, v) => [Math.abs(v * 22 % 2 - 1), u * 1.4]);
  // inside: light that thickens toward what it is digesting
  if (fine) {
    S.sheet(4, 22, (u, v) => { const t = 1 - 0.52 * u; return put(...wall(t, v * TAU, 0, 0.003)); }, (u) => [0.3, 0, 0.3 + 0.8 * u], (u, v) => [Math.abs(v * 22 % 2 - 1), u]);
    S.sheet(1, 22, (u, v) => { const p = wall(0.5, v * TAU, 0, 0.003); return put(mix(p[0], lean(0.5), u), p[1], p[2] * (1 - u)); }, () => [0.1, 0, 1.05], (u, v) => [0.6, u]);
  }
  // the lip: rolled out and under, finely ribbed, lit
  const n = fine ? 66 : 12;
  S.sheet(fine ? 5 : 3, n, (u, v) => { const a = v * TAU, e = -0.7 + u * 4.3, roll = (0.0105 + 0.0035 * (0.5 - 0.5 * Math.cos(a))) * (1 + (fine ? 0.09 * Math.cos(a * 33) : 0)), p = wall(1, a), o = roll * (0.55 + Math.cos(e)); return put(p[0] + Math.cos(a) * o, p[1] + roll * (Math.sin(e) + 0.45), p[2] + Math.sin(a) * o); }, (u) => [0.35, 0, 0.16 + 0.22 * Math.sin(Math.PI * Math.min(1, u * 1.3)) ** 2], (u, v) => [Math.abs(v * n % 2 - 1), u]);
  // the lid, hinged on the back of the lip
  const hinge = [lean(1) - girth(1) - 0.004, TALL + 0.032 + 0.006], lid = (u, a, k, under = 0) => { const th = mix(-0.12, 0.92, k) + 0.5 * u * mix(0.05, -0.75, k), L = 0.122 * u, w = 0.056 * Math.sin(Math.PI * (0.13 + 0.8 * u)) ** 0.75, dome = 0.016 * Math.sin(Math.PI * u) - 0.014 * a * a * Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.002 * Math.sin(u * 14) * a * a - under; return put(hinge[0] + L * Math.cos(th) - dome * Math.sin(th), hinge[1] + L * Math.sin(th) + dome * Math.cos(th), a * w); };
  S.sheet(fine ? 7 : 4, fine ? 6 : 4, (u, v, k) => lid(u, v * 2 - 1, k), (u) => [0.35, 1, 0.04], (u, v) => [v * 2 - 1, u]);
  S.sheet(fine ? 7 : 4, fine ? 6 : 4, (u, v, k) => lid(u, v * 2 - 1, k, 0.0022), (u) => [0.6, 0, 0.1 + 0.12 * u], (u, v) => [Math.abs(v * 6 % 2 - 1), u]);
  if (!fine) return;
  spike(S, (u) => put(hinge[0] - 0.02 * u, hinge[1] + 0.034 * u - 0.012 * u * u, 0), (u) => 0.0022 * (1 - u) + 0.0002, { nu: 4, sides: 4, mat: () => [0.3, 1, 0] });
  // two fringed wings down its front
  for (const side of [-1, 1]) {
    const edge = (u, out) => { const t = 0.12 + 0.76 * u, p = wall(t, side * 0.36), o = out * 0.017 * Math.sin(Math.PI * u) ** 0.6; return [p[0] + Math.cos(side * 0.55) * o, p[1], p[2] + Math.sin(side * 0.55) * o]; };
    S.sheet(14, 1, (u, v) => put(...edge(u, v)), (u) => [0.3, 1, 0.05], (u, v) => [v, u]);
    for (let i = 0; i < 15; i++) { const t = 0.06 + 0.88 * i / 14, p = edge(t, 1); spike(S, (u) => put(p[0] + Math.cos(side * 0.7) * 0.009 * u, p[1] - 0.004 * u * u, p[2] + Math.sin(side * 0.7) * 0.009 * u), (u) => 0.0008 * (1 - u) + 0.0001, { nu: 1, mat: (u) => [0.3, 0, 0.25 * u] }); }
  }
}

// --- drawing them ----------------------------------------------------------------------
const ARMS = /* glsl */`
// where s metres along an arm is, and which way it runs there: three arcs, each turning by its own angle (curl: 0 held up, 1 bent over)
void armAt(float s, float curl, float seed, out vec2 p, out float way) {
  vec3 bends = mix(vec3(${HELD.map(f)}), vec3(${OVER.map(f)}), curl) + vec3(0.05, 0.09, 0.14) * sin(uT * (0.7 + 0.3 * seed) + seed * 30.0 + vec3(0.0, 0.8, 1.7)) * (1.0 - 0.5 * curl), spans = vec3(${ARM.map(f)});
  p = vec2(0.0); way = ${f(UPRIGHT)};
  for (int i = 0; i < 3; i++) { float l = clamp(s, 0.0, spans[i]), h = 0.5 * bends[i] * l / spans[i]; p += l * (abs(h) < 1e-3 ? 1.0 : sin(h) / h) * vec2(cos(way - h), sin(way - h)); way -= 2.0 * h; s -= spans[i]; }
}`;
// the same sum on this side, for what an arm holds: where a point s metres along it is, into `out`
export function armPoint(arm, s, t, out) {
  let x = 0, y = 0, way = UPRIGHT; s /= arm.size;
  for (let i = 0; i < 3; i++) { const l = Math.min(Math.max(s, 0), ARM[i]), bend = mix(HELD[i], OVER[i], arm.curl) + [0.05, 0.09, 0.14][i] * Math.sin(t * (0.7 + 0.3 * arm.seed) + arm.seed * 30 + [0, 0.8, 1.7][i]) * (1 - 0.5 * arm.curl), h = 0.5 * bend * l / ARM[i], c = l * (Math.abs(h) < 1e-3 ? 1 : Math.sin(h) / h); x += c * Math.cos(way - h); y += c * Math.sin(way - h); way -= 2 * h; s -= ARM[i]; }
  return out.set(arm.x + Math.cos(arm.yaw) * x * arm.size, arm.y + y * arm.size, arm.z + Math.sin(arm.yaw) * x * arm.size);
}
export const ARM_LONG = REACH;

// Lines put into the shader for living things: aLit (its light; that of what feels, over 1.5; how far down it a swallow is, 0 none),
// a swaying in the wind, what swallows, and a clear view of the jelly through what stands before it
function tune(material, { arm, stands, jaws }) {
  const swap = (where, from, to) => { if (!material[where].includes(from)) throw new Error(`mire-traps.js: jungle-shader.js no longer has "${from}"`); material[where] = material[where].replace(from, () => to); };
  swap('vertexShader', 'void main() {', `attribute vec4 aLit; varying float vClear; uniform float uHer; ${ASIDE} ${arm ? ARMS : ''}\nvoid main() {`);
  if (arm) swap('vertexShader', 'vec3 p = mix(position, aOpen, k), n = normal;', `vec3 p = vec3(-position.x, position.yz), n = vec3(-normal.x, normal.yz);
  if (position.x >= 0.0) { vec2 q; float way; armAt(position.x, k, seed, q, way); vec2 on = vec2(cos(way), sin(way)), off = vec2(-on.y, on.x); p = vec3(q + position.y * off, position.z); n = vec3(normal.x * on + normal.y * off, normal.z); }`);
  swap('vertexShader', 'vec3 at = aRoot.xyz + p;', `float gulp = 0.0;
  if (aLit.z > 0.0) { float d = (position.y / uTall - aLit.z) / 0.085; gulp = exp(-d * d) * step(0.004, position.y); p.xz += normalize(p.xz + 1e-5) * gulp * 0.011 * size; }
  vec3 at = aRoot.xyz + p;`);
  swap('vertexShader', 'vec4 mvPosition = viewMatrix * vec4(at, 1.0);', `vLife.y = aMat.z * (aMat.z > 1.5 ? aLit.y : aLit.x) + gulp * 0.55;
  { vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float q = clamp(dot(at - j, e) / dot(e, e), 0.0, 1.0); vClear = ${stands ? 'max(smoothstep(0.05, 0.11, distance(at, j + e * q)), smoothstep(0.02, 0.0, q))' : '1.0'}; vClear *= aside(aRoot.xyz); }
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);`);
  if (jaws) {      // a Clasp: a dark wet throat, darker down its hinge, and pale teeth. Once it has felt something, light runs round its lips
    swap('vertexShader', 'varying float vClear;', 'varying float vClear, vFelt;'); swap('vertexShader', 'vec3 at = aRoot.xyz + p;', 'vFelt = max(0.0, aLit.y - 0.35);\n  vec3 at = aRoot.xyz + p;');
    material.uniforms.uThroat = { value: lit('mire-clasp-throat', '#5a1e2c') }; material.uniforms.uTooth = { value: lit('mire-clasp-tooth', '#e8dfb4') };
    swap('fragmentShader', 'void main() {', 'uniform vec3 uThroat, uTooth; varying float vFelt;\nvoid main() {');
    swap('fragmentShader', '  vec3 tint = vTint;', `  vec3 tint = vTint; float in_ = step(1.6, vLife.z) * step(vLife.z, 3.05), up_ = clamp(vLife.z - 2.0, 0.0, 1.0), tooth = step(3.7, vLife.z);
  if (in_ > 0.5) tint = uThroat * mix(0.22, 1.25, up_ * up_) * (0.65 + 0.7 * mark.b) + uTooth * 0.22 * smoothstep(0.86, 0.98, up_); else if (tooth > 0.5) tint = mix(uTooth * vec3(0.62, 0.55, 0.42), uTooth, smoothstep(4.0, 4.5, vLife.z)) * 1.35;`);
    swap('fragmentShader', '  float shine = max(0.0, dot(n, normalize(eye + uMoonDir)))', '  gloss = mix(gloss, 7.0 * (0.5 + skin.b), in_);\n  float shine = max(0.0, dot(n, normalize(eye + uMoonDir)))');
    swap('fragmentShader', '* vLife.z * alive + vLife.x * (vein * 2.2 + edge * 1.9 + 0.16 * vLife.z)', '* min(vLife.z, 0.12) * (1.0 - in_) * (1.0 - tooth)');
    swap('fragmentShader', '  col = mix(col, uMist * uMistLit.x', '  col += uGlow * uEmit * vFelt * (1.3 * in_ * smoothstep(0.74, 0.97, up_) + 0.28 * tooth * smoothstep(5.0, 4.0, vLife.z));\n  col = mix(col, uMist * uMistLit.x');
  }
  swap('fragmentShader', 'void main() {', 'varying float vClear;\nvoid main() {');
  swap('fragmentShader', 'vec2 uv = vUv2, on = vSkin.xy; float solid = 1.0;', 'if (vClear < 0.99) { ivec2 c = ivec2(gl_FragCoord.xy) & 1; if (vClear < (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard; }\n  vec2 uv = vUv2, on = vSkin.xy; float solid = 1.0;');
}

// one kind of trap: room for `most`; write them from 0 each frame with `put`, then `send`
export class Herd {
  constructor(root, shared, name, most, random) {
    const kind = TRAPS[name], M = livingMesh({ ...kind, posed: true, bend: 0 }, shared, most, random);
    this.mesh = M.mesh; this.data = M.data; this.triangles = M.triangles; this.n = 0; this.most = most;
    tune(M.mesh.material, { arm: name === 'dewhand', stands: name !== 'clasp', jaws: name === 'clasp' });
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); M.mesh.geometry.setAttribute('aLit', this.lit);
    M.mesh.name = name; root.add(M.mesh);
  }
  put(x, y, z, size, yaw, pose, roll, seed, light = 1, feels = 1, gulp = 0) {
    const o = this.n * 8, q = this.n * 4, a = this.data.array, l = this.lit.array; this.n++;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = size; a[o + 4] = -yaw; a[o + 5] = pose; a[o + 6] = roll; a[o + 7] = seed; l[q] = light; l[q + 1] = feels; l[q + 2] = gulp;
  }
  send() { const n = this.n; this.n = 0; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) { upload(this.data, n * 8); upload(this.lit, n * 4); } return n; }
}

const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', TAIL = '\n#include <logdepthbuf_vertex>\n}', PIXEL = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
const instanced = (g, name, most, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
const draw = (root, mesh, name, order) => { mesh.name = name; mesh.frustumCulled = false; mesh.renderOrder = order; mesh.userData.noCollide = mesh.userData.noCameraFade = true; mesh.visible = false; root.add(mesh); return mesh; };

// the glue on the Dewhands' hairs, over the arms `herd` draws. scale: how tall the picture is, in pixels
export function dropsOf(root, shared, herd, scale) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(DROPS.length / 4 * 3), 3)); g.setAttribute('aDrop', new THREE.Float32BufferAttribute(DROPS.slice(), 4));
  for (const k of ['aRoot', 'aTurn', 'aLit']) g.setAttribute(k, herd.mesh.geometry.attributes[k]);
  return draw(root, new THREE.Points(g, new THREE.ShaderMaterial({
    name: 'mire dew', transparent: true, depthWrite: false, uniforms: { ...shared, uScale: scale, uHoney: { value: lit('mire-honey', '#ffae3d') } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `${HEAD}attribute vec4 aDrop, aRoot, aTurn, aLit; uniform float uScale, uHer; varying vec3 vAt, vRight, vUp; varying vec2 vMore;
      ${SHARED}${ASIDE}${ARMS}
      void main() {
        vec2 q; float way; armAt(aDrop.x, aTurn.y, aTurn.w, q, way); vec3 p = vec3(q + aDrop.y * vec2(-sin(way), cos(way)), aDrop.z) * aRoot.w; float s = sin(aTurn.x), c = cos(aTurn.x); p.xz = mat2(c, -s, s, c) * p.xz;
        vAt = aRoot.xyz + p; vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float k = clamp(dot(vAt - j, e) / dot(e, e), 0.0, 1.0), clear = max(smoothstep(0.04, 0.09, distance(vAt, j + e * k)), smoothstep(0.02, 0.0, k)) * aside(aRoot.xyz);
        vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition; float size = aDrop.w * (0.85 + 0.3 * fract(aTurn.w * 7.0 + aDrop.x * 99.0)) * min(1.0, aRoot.w * 1.2);
        vMore = vec2(aLit.x * (0.7 + 0.6 * fract(aTurn.w * 3.0 + aDrop.z * 777.0)), clear * (1.0 - hazeAt(-mvPosition.z))); gl_PointSize = max(2.0, size * uScale * projectionMatrix[1][1] / -mvPosition.z) * step(0.02, clear);${TAIL}`,
    fragmentShader: `${PIXEL}varying vec3 vAt, vRight, vUp; varying vec2 vMore; uniform vec3 uHoney;
      ${SHARED}
      void main() {
      #include <logdepthbuf_fragment>
      vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0); float r2 = dot(q, q); if (r2 > 1.0) discard;
      vec3 eye = normalize(cameraPosition - vAt), n = normalize(vRight * q.x + vUp * q.y + eye * sqrt(1.0 - r2)), to = uJ + vec3(0.0, 0.06, 0.0) - vAt; float d2 = dot(to, to);
      // a lens: what light falls on one side of it gathers on the other
      float moon = max(0.0, dot(n, normalize(eye + uMoonDir))), jelly = max(0.0, dot(n, normalize(eye + normalize(to)))), through = pow(max(0.0, 0.5 - 0.5 * dot(n, uMoonDir)), 2.0), edge = sqrt(r2);
      vec3 near = uJellyColor * uJellyLight / (d2 + 0.004);
      vec3 c = uHoney * mix(0.62, 1.25, edge * edge) * vec3(1.0, 0.82 + 0.18 * edge, 0.6 + 0.4 * edge) * ((uSky * 0.5 + uMoon * canopy(vAt.xz) * (0.25 + 1.1 * through) + near * (0.4 + 0.6 * max(0.0, -dot(n, normalize(to))))) * 0.75 + uEmit * vMore.x * (0.16 + 0.5 * through + 0.22 * edge * edge));
      c += uMoon * 1.6 * smoothstep(0.93, 0.985, moon) + near * 2.0 * smoothstep(0.93, 0.98, jelly);
      float a = smoothstep(1.0, 0.8, r2) * vMore.y * mix(0.72, 1.0, edge);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor *= a;
      }`,
  })), 'the glue on their hairs', 1);
}

// Threads of glue between a Dewhand and what is pulling away from it. put(from, to, sag, width)
export class Threads {
  constructor(root, shared, most) {
    const g = new THREE.InstancedBufferGeometry(), n = 14, at = [], ix = []; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { at.push(i / n, s, 0); if (i && s > 0) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); this.from = instanced(g, 'aFrom', most, 4); this.to = instanced(g, 'aTo', most, 4); this.most = most; this.n = 0;
    this.mesh = draw(root, new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'mire glue', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...shared, uHoney: { value: lit('mire-honey', '#ffae3d') } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${HEAD}attribute vec4 aFrom, aTo; varying vec2 vOn;
        ${SHARED}
        void main() { float t = position.x, l = distance(aFrom.xyz, aTo.xyz); vec3 at = mix(aFrom.xyz, aTo.xyz, t); at.y -= aFrom.w * 4.0 * t * (1.0 - t);
          vec3 along = aTo.xyz - aFrom.xyz - vec3(0.0, aFrom.w * 4.0 * (1.0 - 2.0 * t), 0.0), side = normalize(cross(along, cameraPosition - at) + 1e-6);
          float bead = pow(0.5 + 0.5 * sin(t * l * 420.0 + aFrom.x * 900.0), 6.0); vOn = vec2(position.y, bead);
          at += side * position.y * aTo.w * (0.28 + 0.72 * pow(abs(2.0 * t - 1.0), 2.5) + 0.75 * bead);
          vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}varying vec2 vOn; uniform vec3 uHoney;
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        float e = abs(vOn.x), shine = smoothstep(0.35, 0.0, abs(vOn.x - 0.25));
        gl_FragColor = vec4(uHoney * (0.42 + 0.35 * vOn.y) * uEmit + (uMoon * 0.5 + uJellyColor * 0.4) * shine, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= smoothstep(1.0, 0.6, e) * 0.85;
        }`,
    })), 'threads of glue', 2);
  }
  put(ax, ay, az, bx, by, bz, sag, width) { if (this.n >= this.most) return; const i = this.n++; this.from.setXYZW(i, ax, ay, az, sag); this.to.setXYZW(i, bx, by, bz, width); }
  send() { const n = this.n; this.n = 0; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) { upload(this.from, n * 4); upload(this.to, n * 4); } }
}

// a Swell's skin, in the flaps it tears into: a big blister and two or three small at its foot. `position` torn, `aFull` full
function blisters(random) {
  const at = [], full = [], nor = [], uv = [], ix = [], R0 = 0.045;
  for (const [x, z, R] of [[0, 0, R0], [0.047, 0.018, 0.0135], [-0.03, 0.044, 0.018], [-0.014, -0.05, 0.011]]) {
    const main = R === R0, flaps = main ? 6 : 1, nv = main ? 5 : 14, rows = main ? [-0.14, 0, 0.12, 0.26, 0.42, 0.58, 0.74, 0.88, 1] : [0, 0.25, 0.5, 0.75, 1]; let a0 = random() * TAU;
    const wide = Array.from({ length: flaps }, () => 0.7 + 0.6 * random()), all = wide.reduce((s, w) => s + w, 0);
    wide.forEach((w, q) => {
      const span = w / all * TAU, mid = a0 + span / 2, long = 0.45 + 0.45 * random(), curl = 0.008 + 0.012 * random(), from = at.length / 3;
      rows.forEach((u, i) => { for (let j = 0; j <= nv; j++) {
        const v = j / nv, a = a0 + span * v, e = Math.max(0, u) * Math.PI / 2, skirt = Math.max(0, -u), r = R * (Math.cos(e) ** 0.9 * (1 + 0.035 * Math.sin(a * 3)) + skirt * 2.4), y = R * 1.16 * Math.sin(e) - skirt * 0.03;
        full.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); const n = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) * 0.92 + skirt * 4, Math.sin(a) * Math.cos(e)).normalize(); nor.push(n.x, n.y, n.z); uv.push(a / TAU, u);
        if (!main) { at.push(x + Math.cos(a) * r * 0.55, y * 0.1, z + Math.sin(a) * r * 0.55); continue; }
        const t = Math.max(0, u), A = mix(a, mid, 0.06 * (t > 0) + 0.94 * t ** 1.8) + 0.05 * Math.sin(t * 9 + q * 2) * t, rr = R * (0.96 + skirt * 2 + long * t * (1 - 0.25 * t)); at.push(x + Math.cos(A) * rr, 0.0025 + curl * (4 * t * (1 - t) * 0.55 + 0.75 * t ** 3) + 0.0016 * Math.sin(a * 23 + t * 7) * t - skirt * 0.03, z + Math.sin(A) * rr);
      } });
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < nv; j++) { const k = from + i * (nv + 1) + j; ix.push(k, k + nv + 1, k + 1, k + 1, k + nv + 1, k + nv + 2); }
      a0 += span;
    });
  }
  const g = new THREE.InstancedBufferGeometry(); for (const [n, l, s] of [['position', at, 3], ['aFull', full, 3], ['normal', nor, 3], ['aUv', uv, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, s));
  g.setIndex(ix); return g;
}
export class Skins {
  constructor(root, shared, most, random) {
    const g = blisters(random); this.triangles = g.index.count / 3; this.at = instanced(g, 'aRoot', most, 4); this.how = instanced(g, 'aTurn', most, 4); this.n = 0;
    this.mesh = draw(root, new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'mire swell', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uSkin: { value: lit('mire-swell', '#a39a5c') } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${HEAD}attribute vec3 aFull; attribute vec2 aUv; attribute vec4 aRoot, aTurn; varying vec3 vAt, vN; varying vec2 vOn; varying vec4 vHow; varying float vAir;
        ${SHARED}
        void main() {
          // aTurn: how it is turned, how full (0 torn, 1 full, over that stretched), its light, its own number
          float age = aTurn.y - 10.0, k = smoothstep(0.0, 0.4, aTurn.y), over = max(0.0, aTurn.y - 1.0), seed = aTurn.w, s = sin(aTurn.x), c = cos(aTurn.x), high = max(0.0, aUv.y);
          vec3 whole = aFull * (1.0 + over); whole.xz *= 0.74 + 0.26 * min(1.0, aTurn.y); whole.y *= min(1.0, aTurn.y) + 0.6 * over;
          if (age >= 0.0) { over = 0.0; whole = aFull * (1.0 + 2.1 * sqrt(age)); whole.y += 0.012 + 0.05 * age; }      // the gas let go: a cloud, its age 0 to 1
          float wave = sin(uT * 1.9 + seed * 40.0 + aFull.x * 70.0) * 0.5 + sin(uT * 2.7 + seed * 23.0 - aFull.z * 80.0) * 0.5; whole += normal * wave * 0.0014 * high * (1.0 + 5.0 * over);
          vec3 p = mix(position, whole, k) * aRoot.w, n = mix(normalize(vec3(sin(position.x * 260.0) * 0.5, 1.0, sin(position.z * 240.0) * 0.5)), normal, smoothstep(0.0, 0.7, k)); n.xz *= 1.0 + 0.15 * wave;
          mat2 m = mat2(c, -s, s, c); p.xz = m * p.xz; n.xz = m * n.xz;
          vAt = aRoot.xyz + p; vN = n; vOn = aUv; vHow = vec4(k, aTurn.z, seed, age >= 0.0 ? -age : over);
          vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}varying vec3 vAt, vN; varying vec2 vOn; varying vec4 vHow; varying float vAir; uniform vec3 uSkin, uSour;
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        if (vHow.x > 0.5 && !gl_FrontFacing) discard;      // (whole, only its near side; torn, both sides of the flaps)
        vec3 eye = normalize(cameraPosition - vAt), n = normalize(vN); n *= sign(dot(n, eye) + 1e-4); float k = vHow.x, seed = vHow.z, u = max(0.0, vOn.y), facing = max(0.0, dot(n, eye)), rim = 1.0 - facing;
        vec3 to = uJ + vec3(0.0, 0.06, 0.0) - vAt; float d2 = dot(to, to); vec3 near = uJellyColor * uJellyLight / (d2 + 0.004), dir = to / sqrt(d2 + 1e-6);
        if (vHow.w < 0.0) {
          float age = -vHow.w; vec3 m = normalize(vN); vec2 q = 0.5 * m.xz / (1.0 + max(0.0, m.y)) + seed; float n1 = texture2D(uNoise, q * (1.0 - 0.45 * age) + vec2(0.0, 0.35 * age)).r * 0.6 + texture2D(uNoise, q * 2.7 - age * 0.4).g * 0.4;
          float thick = pow(facing, 1.6) * smoothstep(0.32 + age * 0.5, 0.5 + age * 0.5, n1 + 0.1) * (1.0 - age) * step(0.0, vOn.y);
          gl_FragColor = vec4(uSour * uEmit * (0.28 + 0.9 * (1.0 - age) * (1.0 - age) * n1) + uSkin * (uSky + near) * 0.5, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor *= thick * 0.62; return;
        }
        // the skin: thin, freckled, veined from its foot up, stretched thinnest at the top
        float a = vOn.x * 6.2832, wander = texture2D(uNoise, vec2(vOn.x * 2.0 + seed, u * 0.6)).r - 0.5, vein = smoothstep(0.11, 0.0, abs(sin(a * 4.5 + wander * 9.0 + seed * 9.0))) * smoothstep(0.95, 0.15, u) + 0.7 * smoothstep(0.035, 0.0, abs(texture2D(uNoise, vec2(vOn.x * 3.0, u * 1.3) + seed).g - 0.5));
        float freckle = smoothstep(0.62, 0.72, texture2D(uNoise, vAt.xz * 9.0 + vAt.y * 7.0).b), thin = k * (0.35 + 0.65 * u);
        // the gas in it, turning over: read a little way behind the skin
        vec3 deep = vAt - eye * 0.03 * facing; vec2 q = 5.0 * vec2(deep.x + 0.6 * deep.y, deep.z - 0.9 * deep.y) + seed * 7.0; float gas = texture2D(uNoise, q + uT * vec2(0.021, -0.03)).r * 0.6 + texture2D(uNoise, q * 2.3 - uT * vec2(0.03, 0.017)).g * 0.5; gas = smoothstep(0.38, 0.78, gas);
        vec3 light = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * canopy(vAt.xz) * max(0.0, 0.25 + 0.75 * dot(n, uMoonDir)) + near * (0.35 + 0.65 * max(0.0, dot(n, dir)));
        vec3 skin = uSkin * mix(vec3(1.0), vec3(0.45, 0.32, 0.34), min(1.0, vein * 0.9 + freckle * 0.35)) * light;
        vec3 glow = uSour * uEmit * vHow.y * k * ((0.1 + 0.42 * gas) * (0.35 + 0.65 * facing) * (1.0 - 0.6 * vein) + 0.3 * pow(rim, 2.5) + 0.35 * smoothstep(0.25, 0.0, u) + vHow.w * 1.2);
        float shine = max(0.0, dot(n, normalize(eye + uMoonDir))), shineJ = max(0.0, dot(n, normalize(eye + dir)));
        vec3 wet = uMoon * (0.9 * smoothstep(0.975, 0.995, shine) + 0.14 * pow(shine, 24.0)) + near * (1.2 * smoothstep(0.97, 0.992, shineJ) + 0.15 * pow(shineJ, 20.0));
        skin *= mix(0.55 + 0.75 * smoothstep(0.1, 0.9, u), 1.0, k); glow += uSour * uEmit * 0.1 * (1.0 - k) * smoothstep(0.5, 0.0, u);
        float cover = clamp(mix(0.72 + 0.25 * vein, 0.58 - 0.2 * thin + 0.5 * rim * rim + 0.4 * vein + 0.25 * freckle + 0.2 * gas, k), 0.0, 1.0) * (vOn.y < 0.0 ? 1.0 + vOn.y / 0.14 : 1.0);
        vec3 c = skin * (0.95 + 0.5 * rim) + glow + wet; c = mix(c, uHaze, vAir);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= max(cover, min(1.0, dot(glow + wet, vec3(0.5))) * k);
        }`,
    })), 'swells', 1);
  }
  put(x, y, z, size, yaw, full, light, seed) { const i = this.n++; this.at.setXYZW(i, x, y, z, size); this.how.setXYZW(i, -yaw, full, light, seed); }
  send() { const n = this.n; this.n = 0; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) { upload(this.at, n * 4); upload(this.how, n * 4); } return n; }
}

// put(x, y, z, size, how bright, its own number, which way it leans (x, z), where the water or the ground under it is)
export class Flames {
  constructor(root, shared, most) {
    const g = new THREE.InstancedBufferGeometry(), at = [], ix = [];
    for (const kind of [0, 1]) { const k = at.length / 3, n = kind ? 1 : 6; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { at.push(s, i / n, kind); if (i && s > 0) { const q = k + i * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q); } } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); this.at = instanced(g, 'aAt', most, 4); this.how = instanced(g, 'aHow', most, 4); this.low = instanced(g, 'aLow', most, 1); this.n = 0; this.most = most;
    this.mesh = draw(root, new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'mire wisps', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...shared, uCold: { value: lit('mire-wisp', '#a8f0e0') }, uTip: { value: lit('mire-wisp-tip', '#ffd98a') } },
      vertexShader: `${HEAD}attribute vec4 aAt, aHow; attribute float aLow; varying vec3 vOn; varying vec3 vHow; varying vec2 vXZ;
        ${SHARED}
        void main() {
          vec3 at = aAt.xyz, eye = cameraPosition - at; vec2 flat_ = normalize(eye.xz + 1e-5), side = vec2(-flat_.y, flat_.x); float t = position.y, x = position.x, on = 1.0;
          if (position.z < 0.5) {      // the flame: it stands up, seen from above it leans to the eye; its top trails after it
            vec3 up = normalize(vec3(0.0, 1.0, 0.0) + vec3(flat_.x, 0.0, flat_.y) * -0.75 * smoothstep(0.35, 0.95, eye.y / length(eye)));
            float h = t - 0.22, lick = 0.09 * sin(uT * 6.0 + aHow.y * 40.0 - t * 5.0) + 0.06 * sin(uT * 9.7 + aHow.y * 17.0 - t * 8.0);
            at += up * h * aAt.w * 3.4 + (vec3(side.x, 0.0, side.y) * (x * 1.05 + lick * max(0.0, h) * 1.6)) * aAt.w + vec3(aHow.z, 0.0, aHow.w) * h * abs(h) * aAt.w * 3.0;
          } else {                     // its light on the water, drawn out toward the eye
            vec2 p = at.xz + flat_ * (t * 9.0 - 2.5) * aAt.w + side * x * aAt.w * 1.5; at = vec3(p.x, aLow + 0.0025, p.y); on = smoothstep(0.3, 0.05, aAt.y - aLow);
          }
          vOn = vec3(x, t, position.z); vXZ = at.xz; vec4 mvPosition = viewMatrix * vec4(at, 1.0); vHow = vec3(aHow.x * on * (1.0 - hazeAt(-mvPosition.z)), aHow.y, 0.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}varying vec3 vOn, vHow; varying vec2 vXZ; uniform vec3 uCold, uTip;
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        float x = vOn.x, t = vOn.y; vec3 c;
        if (vOn.z < 0.5) {
          float curl = texture2D(uNoise, vec2(x * 0.22 + vHow.y * 3.0, t * 0.35 - uT * 0.55)).g - 0.5, X = abs(x + curl * 0.9 * t), w = 0.52 * pow(max(0.0, sin(3.1416 * pow(clamp(t * 0.97, 0.0, 1.0), 0.62))), 0.85) * (1.0 - 0.35 * t);
          float body = smoothstep(w, w * 0.25, X), heart = smoothstep(w * 0.55, 0.0, X) * smoothstep(0.62, 0.12, t) * smoothstep(0.02, 0.16, t);
          c = mix(uCold, uTip, smoothstep(0.35, 0.8, t + curl * 0.3)) * body * (0.35 + 0.5 * smoothstep(0.9, 0.2, t)) + vec3(1.0, 1.0, 0.95) * heart * 0.32;
        } else {
          float wave = texture2D(uNoise, vXZ * 5.0 + uT * vec2(0.05, 0.03)).g - 0.5, X = x + wave * 1.6, y = (t - 0.28) / (t > 0.28 ? 0.72 : 0.28);
          c = uCold * exp(-X * X * 5.0) * (1.0 - y * y) * (1.0 - y * y) * (0.12 + 0.35 * smoothstep(0.45, 0.62, texture2D(uNoise, vXZ * vec2(7.0) + uT * 0.06).b));
        }
        c *= vHow.x * uEmit; gl_FragColor = vec4(c, min(1.0, max(c.r, max(c.g, c.b))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    })), 'wisps', 2);
  }
  put(x, y, z, size, light, seed, leanX, leanZ, low) { if (this.n >= this.most) return; const i = this.n++; this.at.setXYZW(i, x, y, z, size); this.how.setXYZW(i, light, seed, leanX, leanZ); this.low.setX(i, low); }
  send() { const n = this.n; this.n = 0; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) { upload(this.at, n * 4); upload(this.how, n * 4); upload(this.low, n); } }
}
