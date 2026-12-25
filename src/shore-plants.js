// The Paleshore's plants: entries of the same kind as jungle-plants.js PLANTS, drawn and grown by it.
//
// Almost nothing grows in salt, and what does has stopped: grey, shut, dry as paper. `suitShore` gives every one of them the shore's own rule: asleep it has no
// colour, and it takes it back, and opens, as the river's coming reaches it (shore-salt.js `awakeAt`). What is left of the bog keeps its colour, in the
// one corner the bog still reaches, and goes grey and then white within a metre of it.
import { mix, ring, turn } from './jungle-plants.js';
import { MIRE_PLANTS } from './mire-plants.js';
import { smooth } from './jungle-land.js';
import { SALT } from './shore-salt.js';

const TAU = Math.PI * 2, dry = (S) => (S.pool > 0.015 ? 1 : 0), clear = (S) => dry(S) * (1 - 0.92 * S.bed) * (S.slope < 0.75 ? 1 : 0), salt = (S) => smooth(0.4, 0.12, S.stain);
const bog = (kind, more) => ({ ...kind, bog: true, ...more });

// a jointed stem, so many beads on a string, each fatter in its middle: P(u, k) its line, r its thickness (m)
const joints = (S, P, r, many, tip = 0.6) => S.sheet(many * 3, 4, (u, v, k) => {
  const p = P(u, k), q = P(Math.min(1, u + 0.01), k), a = v * TAU, f = u * many % 1, R = r * (1 - (1 - tip) * u) * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * f))) * (u > 0.995 ? 0.15 : 1) * mix(0.72, 1, k);
  let dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  const s = Math.hypot(dx, dz) || 1, sx = s > 1e-4 ? -dz / s : 1, sz = s > 1e-4 ? dx / s : 0, tx = dy * sz, ty = dz * sx - dx * sz, tz = -dy * sx;       // (two ways square to its line)
  return [p[0] + R * (Math.cos(a) * sx + Math.sin(a) * tx), p[1] + R * Math.sin(a) * ty, p[2] + R * (Math.cos(a) * sz + Math.sin(a) * tz)];
}, (u) => [u, 1, 0.1 * u], (u, v) => [Math.abs(v * 4 % 2 - 1), u * many * 0.3]);

export const SHORE_PLANTS = {
  // Glasswort: fat little jointed candles that come up along the cracks and lever the plates apart. Grey stubs, until the river
  glasswort: {
    many: 950, size: [0.55, 1.35], tall: 0.07, far: [2.6, 4], shade: 0.022, gap: 0.03, clump: 0.2, perch: 0.95, sway: [0.35, 0.4, 0, 0], ring: [14, 0.25],
    tint: ['#4f9a5c', '#c2495f'], pale: '#8d98a8', glow: '#9ff0c8', skin: ['blade', 'blade'], open: [0.05, 0.35, 0.3, 0.3], veins: [0.25, 0.3], bend: 0.35, sheen: 0.9,
    where: (S) => clear(S) * salt(S) * smooth(0.02, 0.008, S.crack) * (0.25 + 0.75 * smooth(0.6, 0.1, S.pool)),
    shape: (S, r) => ring(S, 5, r, (yaw, i) => {
      const h = (i ? 0.024 : 0.05) + r() * 0.02, out = i ? 0.009 + r() * 0.008 : 0.001, P = (u, k) => turn(yaw, out * (0.4 + 0.6 * u) + (i ? 0.012 : 0.003) * u * u * (0.4 + 0.6 * k), h * u * mix(0.36, 1, k), 0);
      joints(S, P, i ? 0.0034 : 0.0044, i ? 3 : 5);
      if (!i) for (let q = 0; q < 4; q++) { const a = q * 1.7 + r(), u0 = 0.35 + 0.14 * q, l = 0.02 - 0.003 * q; joints(S, (u, k) => { const b = P(u0, k), t = turn(a, l * u * (0.55 + 0.2 * u), l * u * mix(0.4, 1.1, k), 0); return [b[0] + t[0], b[1] + t[1], b[2] + t[2]]; }, 0.0029, 2); }
    }, 0.6),
  },
  // Halite: the salt's own flowers, square and stepped, grown where brine has dried. They only stand there and glint, and hold a little of any light that goes by
  halite: {
    many: 1500, size: [0.4, 1.7], tall: 0.022, far: [2.4, 3.6], shade: 0.014, lies: 0.8, clump: 0.12, stone: true, sway: [0, 0, 0, 0], ring: [1, 0],
    tint: ['#9fb0c8', '#c4cfdd'], pale: '#8fa0ba', glow: '#a9e6ff', skin: ['cap', 'cap'], open: [0, 0, 0, 0], veins: [0, 0.5], bend: 0, sheen: 2.6, dew: 0,
    where: (S) => clear(S) * salt(S) * (0.12 + 0.9 * smooth(0.2, 0.03, S.pool) + 0.5 * smooth(0.018, 0.006, S.crack) + 0.4 * S.steps),
    shape: (S, r) => ring(S, 6, r, (yaw, i) => {
      const s = (i ? 0.0042 : 0.0072) * (0.7 + 0.6 * r()), out = i ? 0.006 + 0.007 * r() : 0, [cx, , cz] = turn(yaw, out, 0, 0), a = r() * TAU, lean = 0.5 * (r() - 0.5), y = s * (i ? 0.55 : 0.8), c = Math.cos(a), q = Math.sin(a);
      const at = (x, h, z) => { const X = x + lean * h, Z = z + lean * 0.6 * h; return [cx + X * c - Z * q, y + h, cz + X * q + Z * c]; };
      // a cube, its top a step smaller: five sheets
      for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) S.sheet(1, 1, (u, v) => at(s * (ux ? ux : v * 2 - 1), (u * 2 - 1) * s, s * (uz ? uz : v * 2 - 1)), () => [0, 1, 0.07], (u, v) => [v * 2 - 1, u], [ux * c - uz * q, 0.1, ux * q + uz * c]);
      S.sheet(1, 1, (u, v) => at((u * 2 - 1) * s, s, (v * 2 - 1) * s), () => [0, 0, 0.1], (u, v) => [v * 2 - 1, u], [0, 1, 0]);
    }, 1),
  },
  // Straw: what was a reed bed once, a few snapped stalks of it still standing in the crust
  strawstub: {
    many: 420, size: [0.6, 1.5], tall: 0.06, far: [2.4, 3.6], shade: 0.016, clump: 0.16, perch: 0.9, sway: [0.5, 0.6, 0, 0], ring: [16, 0.3],
    tint: ['#8f8a7c', '#b3ab98'], pale: '#7d786e', glow: '#cfe4d8', skin: ['blade', 'blade'], open: [0.4, 0.1, 0, 0.1], veins: [0.1, 0.1], bend: 0.7, sheen: 0.2,
    where: (S) => clear(S) * smooth(0.6, 0.3, S.stain) * (0.1 + 0.9 * smooth(0.02, 0.14, S.stain)) + 0.05 * clear(S) * S.bed,
    shape: (S, r) => ring(S, 6, r, (yaw, i) => { const h = 0.02 + r() * 0.045, out = 0.004 + r() * 0.014, lean = 0.008 + 0.022 * r(), s = Math.sin(yaw), c = Math.cos(yaw); S.sheet(2, 1, (u, v) => { const p = turn(yaw, out + lean * u * u, h * u, 0), w = (v - 0.5) * 0.0026 * (1 - 0.4 * u); return [p[0] - s * w, p[1], p[2] + c * w]; }, (u) => [u, 1, 0]); }, 0.8),
  },
  // --- what the bog has left: its moss and its sedge, close in
  ashmoss: bog(MIRE_PLANTS.ashmoss, { many: 420, where: (S) => dry(S) * smooth(0.62, 0.92, S.stain) }),
  starmoss: bog(MIRE_PLANTS.starmoss, { many: 620, where: (S) => dry(S) * smooth(0.5, 0.85, S.stain) }),
  rustsedge: bog(MIRE_PLANTS.rustsedge, { many: 70, where: (S) => dry(S) * smooth(0.7, 0.95, S.stain) }),
};

// what the shore asks of a plant besides the jungle's shader
export function suitShore(material, kind) {
  const cut = (a, b) => { if (!material.vertexShader.includes(a)) throw new Error(`shore-plants: the jungle's plants have no ${a}`); material.vertexShader = material.vertexShader.replace(a, b); };
  if (kind.stone) return;
  cut('void main() {', `${SALT}void main() { float woke = awakeAt(aRoot.xz);`);
  if (kind.bog) { cut('vWet = uPosed', 'vTint = mix(vTint, vec3(dot(vTint, vec3(0.3, 0.5, 0.2))) * vec3(1.05, 1.1, 1.2), smoothstep(0.95, 0.6, texture2D(uKind, onMap(aRoot.xz)).b)); vWet = uPosed'); return; }   // (it goes grey, and then white)
  cut('clamp(uOpen.x + ', 'clamp(uOpen.x + 0.85 * woke * step(0.01, uOpen.y) + ');
  cut('vWet = uPosed', 'vTint = mix(vec3(dot(vTint, vec3(0.3, 0.5, 0.2))) * vec3(0.92, 1.0, 1.16), vTint, woke); vWet = uPosed');
}
