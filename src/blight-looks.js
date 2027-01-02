// What a Blight (blights.js) looks like: a thing of its land that the corruption has grown over a Treasure, one for each land of the new world.
//   jungle  a snapped-off stump, furrowed and mossy, vines and bracket fungus on it
//   mire    an old toadstool, its cap sagging and split, dripping, its young round its foot
//   shore   blades of cloudy salt grown out of their own crust
//   coast   a worn, barnacled whelk half sunk in sand, weed at its foot
// Each is one mesh and one draw. It is cut beforehand into SHARDS pieces, and each piece knows which hit knocks it off (`aShard.w`, 0 to HITS - 1): the shader
// throws them, so nothing is built or moved by the CPU in play. Between the pieces the cracks open, hit by hit, on the gold of the Treasure inside.
// It should look like a real thing the corruption got into: the land's own photo-scanned ground for a skin, and the corruption only in a few veins (SKIN, WEAR, SEEP).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { standOut } from './enemies.js';
import { closeUp } from './jungle-shader.js';
import { grit } from './jungle-textures.js';
import { corruption } from './vfx.js';
import { ball, dice, mix, noise, ramp, sculpt, smooth, stand, tube, v3 } from './wild-looks.js';

export const HITS = 4, SCALE = 0.13;      // SCALE: m to one unit here (a body is about 1 across its middle and 2.5 tall)
const SHARDS = 22, TAU = Math.PI * 2, { sin, cos, exp, abs, max, min, PI } = Math;

// A skin round an axis, closed on itself with no seam: fn(a, v) is a point, a 0 to TAU round it, v 0 to 1 along it (up, for its outside to be out)
function skin(around, along, fn) {
  const pos = [], uv = [], index = [];
  for (let j = 0; j <= along; j++) for (let i = 0; i < around; i++) { const p = fn(i / around * TAU, j / along); pos.push(p.x, p.y, p.z); uv.push(i / around * TAU, j / along); }
  for (let j = 0; j < along; j++) for (let i = 0; i < around; i++) { const a = j * around + i, b = j * around + (i + 1) % around, c = a + around, d = b + around; index.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
// a shape in its colours and its skin. color(point, normal, a, v) gives a THREE.Color. skin: [which picture of SKIN_OF it wears, how many of them to a unit, how strong (below 0:
// its cracks show pale flesh, not shade), how much of the land grows on it, how rough, and (a, v) => where the lines it grew by lie, if it has them]
function part(geo, color, skin) {
  if (geo.index) geo = geo.toNonIndexed();
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, col = new Float32Array(p.count * 3), own = new Float32Array(p.count * 4), lie = new Float32Array(p.count * 3), q = v3(0, 0, 0), m = v3(0, 0, 0);
  for (let i = 0; i < p.count; i++) { const c = color(q.fromBufferAttribute(p, i), m.fromBufferAttribute(n, i), uv.getX(i), uv.getY(i)); col.set([c.r, c.g, c.b], i * 3); own.set(skin.slice(0, 4), i * 4); lie[i * 3] = skin[4]; if (skin[5]) lie[i * 3 + 2] = skin[5](uv.getX(i), uv.getY(i)); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aSkin', new THREE.BufferAttribute(own, 4)); geo.setAttribute('aLie', new THREE.BufferAttribute(lie, 3)); geo.deleteAttribute('uv');
  return geo;
}
const fine = (q, k) => 0.5 + 0.5 * noise(q.x * k + 9, q.y * k + 3, q.z * k + 5), ridge = (x, y, z) => 1 - abs(noise(x, y, z));
const apart = (a, b) => abs(((a - b) % TAU + TAU + PI) % TAU - PI);

const SHAPES = {
  // a tree snapped off in some old storm: buttress roots, furrowed bark, a splintered rim round its rotten heart
  jungle() {
    const bark = ['#100c0a', '#33271f', '#5d4c3d', '#7d6c59'], wood = ['#2a1c12', '#6e5237', '#a98d66'], vine = ['#15100d', '#3d3026', '#5f4f3d'], BARK = 3, R = dice(5), out = [];
    const roots = [0.2, 1.25, 2.1, 3.35, 4.2, 5.3].map((a) => ({ a: a + 0.3 * (R() - 0.5), far: 0.4 + 0.5 * R(), wide: 0.15 + 0.11 * R(), fall: 2.6 + 1.6 * R(), bend: 0.5 * (R() - 0.5) }));
    const lean = (y) => 0.06 * y * y, girth = (a, y) => {
      const h = max(0, y + 0.1); let r = 0.64 + 0.22 * exp(-h * 2.2) + 0.1 * noise(cos(a) * 1.6, y * 0.7, sin(a) * 1.6);
      for (const o of roots) { const d = apart(a, o.a + o.bend * exp(-h * 3)) / (o.wide * (1 + 1.1 * h)); r += o.far * exp(-d * d) * exp(-h * o.fall) + 0.1 * exp(-d * d) * exp(-h); }
      return r + 0.1 * (ridge(cos(a) * 4.5, y * 0.55, sin(a) * 4.5) - 0.6) + 0.04 * (ridge(cos(a) * 11, y * 1.4, sin(a) * 11) - 0.5);
    };
    const top = (a) => 2.02 + 0.55 * noise(cos(a) * 1.3 + 4, 0, sin(a) * 1.3) + 0.5 * max(0, noise(cos(a) * 5, 2, sin(a) * 5)) + 0.4 * max(0, noise(cos(a) * 11, 5, sin(a) * 11)) ** 1.5 + 0.3 * exp(-((apart(a, 2.4) / 0.6) ** 2));
    out.push(part(skin(104, 40, (a, v) => {
      const T = top(a), y = v < 0.76 ? mix(-0.35, T, (v / 0.76) ** 0.9) : mix(T, 1.45, smooth(0.78, 1, v)), r = v < 0.76 ? girth(a, y) * (1 - 0.1 * smooth(T - 0.35, T, y)) : mix(girth(a, T) * 0.9, 0.02, smooth(0.76, 0.8, v) * 0.24 + smooth(0.8, 1, v) * 0.76);
      return v3(cos(a) * r + lean(y), y, sin(a) * r);
    }), (q, n, a, v) => {
      const torn = smooth(0.34, 0.06, top(a) - q.y + 0.25 * (fine(v3(q.x, q.y * 0.2, q.z), 9) - 0.5)), c = ramp(bark, 0.12 + 0.55 * fine(v3(q.x, q.y * 0.25, q.z), 6) + 0.35 * fine(q, 2));
      return v > 0.77 ? ramp(wood, 0.35 * fine(q, 6) + 0.2 * smooth(1.2, 2, q.y)) : c.lerp(ramp(wood, 0.25 + 0.7 * fine(v3(q.x, q.y * 0.12, q.z), 14)), torn * 0.9);
    }, [BARK, 0.8, 1, 1, 0.92]));
    // the vines that strangle it, grown into each other and into its bark
    for (let k = 0; k < 8; k++) {
      const a0 = k / 8 * TAU + R() * 0.7, turns = (k % 2 ? -1 : 1) * (0.15 + 0.5 * R()), to = 0.9 + 1.0 * R(), thick = 0.045 + 0.06 * R() ** 2, P = [];
      for (let i = 0; i <= 12; i++) { const u = i / 12, y = mix(-0.25, min(to, top(a0 + turns * u * TAU) - 0.05), u), a = a0 + turns * u * TAU + 0.16 * noise(u * 5, k) + 0.07 * noise(u * 13, k, 3), r = girth(a, y) + 0.01 + (i === 0 ? 0.45 : 0); P.push(v3(cos(a) * r + lean(y), y, sin(a) * r)); }
      out.push(part(tube(P, (u) => thick * (1.25 - 0.95 * u) * (1 + 0.16 * sin(u * 37 + k)), { seg: 40, sides: 7 }), (q) => ramp(vine, 0.15 + 0.7 * fine(q, 7)), [BARK, 1.9, 0.8, 0.55, 0.85]));
    }
    // bracket fungus: shelves one over another, banded as they grew, pale at the lip
    for (const [a0, y0, many] of [[0.75, 0.55, 5], [2.9, 0.95, 4], [4.75, 0.4, 3]]) for (let k = 0; k < many; k++) {
      const a = a0 + 0.3 * (R() - 0.5) + 0.12 * k, y = y0 + k * (0.15 + 0.05 * R()), w = (0.3 - 0.035 * k) * (0.7 + 0.5 * R()), r = girth(a, y) - 0.05, at = v3(cos(a) * r + lean(y), y, sin(a) * r), own = R() * 9, K = 0.85 + 0.3 * R();
      const lobe = (b) => 1 + 0.12 * noise(cos(b) * 2 + own, sin(b) * 2) + 0.05 * sin(b * 9 + own);
      const g = sculpt(ball(1, 26, 10), (q) => { const f = Math.hypot(q.x, q.z), e = lobe(Math.atan2(q.z, q.x)); q.y = q.y > 0 ? q.y * 0.17 + 0.022 * sin(f * 19) * f - 0.1 * f * f : q.y * 0.3 * (1 - 0.7 * f) - 0.1 * f * f; q.x *= e; q.z *= e; }).scale(w, w * K, w).translate(at.x, at.y, at.z);
      out.push(part(g, (q, n) => { const f = Math.hypot(q.x - at.x, q.z - at.z) / w; return n.y < -0.1 ? ramp(['#4a3c2c', '#9a8768'], f) : ramp(['#1d130d', '#3a2416', '#6b4527', '#4a2f1c', '#8a683f', '#c9b893'], f * 0.93 + 0.07 * sin(f * 30) + 0.1 * (fine(q, 7) - 0.5)); }, [BARK, 1.3, 0.35, 0.12, 0.6]));
    }
    return out;
  },

  // an old bog toadstool gone over: its cap sags, splits and drips, the flakes of its veil still on it
  mire() {
    const R = dice(11), out = [], flesh = ['#2b241c', '#6f624e', '#a89a7c'], hood = ['#1f120d', '#40291d', '#654834', '#877053'], BARK = 3, ROCK = 2;
    const shroom = (at, size, tilt, big) => {
      const ring = big ? 84 : 30, own = at.x * 7, bend = (q) => { q.x += tilt.x * q.y * q.y * 0.12; q.z += tilt.z * q.y * q.y * 0.12; return q.multiplyScalar(size).add(at); };
      const girth = (a, y) => 0.27 + 0.26 * exp(-((y - 0.05) ** 2) * 3.2) + 0.09 * smooth(1.1, 1.8, y) + 0.022 * (ridge(cos(a) * 7, y * 0.5 + own, sin(a) * 7) - 0.5) + 0.07 * noise(cos(a) * 1.8, y * 1.6 + own, sin(a) * 1.8);
      out.push(part(skin(big ? 46 : 16, big ? 20 : 8, (a, v) => { const y = mix(-0.4, 1.9, v), r = girth(a, y); return bend(v3(cos(a) * r, y, sin(a) * r)); }),
        (q) => ramp(flesh, 0.1 + 0.45 * fine(v3(q.x, q.y * 0.15, q.z), 11 / size) + 0.35 * smooth(0.1, 1.5, (q.y - at.y) / size)), [BARK, 0.9 / size ** 0.6, 0.55, 0.7, 0.75]));
      if (big) {      // what is left of its veil: a torn skirt round the stalk
        const g = skin(54, 6, (a, v) => { const y = 1.24 - 0.3 * v - 0.18 * v * max(0, noise(cos(a) * 3, 4, sin(a) * 3)) - 0.06 * v * sin(a * 9), r = girth(a, 1.24) + 0.02 + 0.24 * v ** 0.7 + 0.03 * sin(a * 13) * v; return bend(v3(cos(a) * r, y, sin(a) * r)); });
        out.push(part(g, (q) => ramp(['#3a3022', '#8d7f63'], fine(v3(q.x, q.y * 0.3, q.z), 12)), [BARK, 1.4, 0.5, 0.25, 0.7]));
      }
      // the cap: up over the top, a ragged hanging edge split here and there, and the gills under it
      const splits = [0.7, 2.5, 3.9, 5.4].map((a) => a + 0.5 * R()), split = (a) => { let s = 0; splits.forEach((b, i) => { s = max(s, (0.55 + 0.45 * (i % 2)) * exp(-((apart(a, b) / 0.085) ** 2))); }); return s; };
      const edge = (a) => 1.47 + 0.12 * noise(cos(a) * 1.4 + own, 1, sin(a) * 1.4) + 0.05 * noise(cos(a) * 6, own, sin(a) * 6) - 0.3 * split(a), hang = (a) => 0.2 + 0.17 * noise(cos(a) * 1.7, 7 + own, sin(a) * 1.7) + 0.07 * noise(cos(a) * 9, 3, sin(a) * 9);
      const dome = (a, f) => { const r = mix(1.45 + 0.06 * noise(cos(a) * 1.1 + own, 1, sin(a) * 1.1), edge(a), f ** 5) * sin(f * PI / 2); return v3(cos(a) * r, 1.72 + 0.72 * cos(f * PI / 2) - hang(a) * f ** 4 + 0.09 * noise(cos(a) * r * 2 + own, 3, sin(a) * r * 2) * (1 - f * 0.5) + 0.07 * exp(-((f / 0.25) ** 2)), sin(a) * r); };
      out.push(part(skin(ring, big ? 36 : 14, (a, w) => {
        const v = 1 - w; if (v < 0.6) return bend(dome(a, v / 0.6));
        const f = (v - 0.6) / 0.4, e = edge(a), r = mix(e * 0.975, 0.3, f); return bend(v3(cos(a) * r, 1.72 - hang(a) * (1 - f) ** 1.6 - 0.03 + 0.12 * sin(f * PI) + 0.028 * (Math.round(a / TAU * ring) % 2) * sin(f * PI), sin(a) * r));
      }), (q, n, a, w) => {
        const v = 1 - w, f = v / 0.6; if (v > 0.61) return ramp(['#221810', '#8b7657'], 0.18 + 0.5 * (Math.round(a / TAU * ring) % 2) + 0.25 * fine(q, 5 / size)).multiplyScalar(mix(1, 0.45, (v - 0.6) / 0.4));
        return ramp(hood, 0.16 + 0.34 * f + 0.4 * fine(v3(q.x, q.y, q.z), 2.2 / size) + 0.22 * (fine(q, 9 / size) - 0.5)).lerp(ramp(['#150c0a'], 0), 0.75 * split(a) * smooth(0.5, 1, f)).lerp(ramp(['#a08c68'], 0), 0.6 * smooth(0.82, 1, f) * (0.5 + 0.5 * fine(q, 6)));
      }, [BARK, 0.4 / size ** 0.6, -0.42, 0.3, 0.3]));
      for (let k = 0; k < (big ? 34 : 4); k++) {      // the veil's flakes, thickest in the middle, each lying on the cap
        const a = R() * TAU, f = 0.08 + 0.8 * R() ** 0.8, w = (0.03 + 0.075 * R() ** 2) * (1.25 - 0.6 * f), c = dome(a, f), up = v3(cos(a) * f ** 2 * 1.1, 1, sin(a) * f ** 2 * 1.1), g = stand(sculpt(ball(1, 9, 6), (q) => { const b = Math.atan2(q.z, q.x), e = 1 + 0.35 * noise(cos(b) * 1.5 + k, sin(b) * 1.5); q.x *= e; q.z *= e * 0.8; q.y *= 0.42; q.multiplyScalar(w); }), c, up, R() * 6);
        out.push(part(sculpt(g, (q) => bend(q)), (q) => ramp(['#5e503a', '#a3957a', '#c4b899'], fine(q, 10)), [ROCK, 1.6, 0.7, 0.2, 0.85]));
      }
      for (let k = 0; k < (big ? 11 : 0); k++) {       // the slime that hangs off it
        const a = k / 11 * TAU + R() * 0.5, q = dome(a, 0.985), l = 0.14 + 0.5 * R() ** 2, fat = 0.016 + 0.022 * R();
        out.push(part(tube([0, 0.45, 0.85, 1].map((u) => bend(v3(q.x, q.y + 0.05 - l * u, q.z))), (u) => fat * (1.5 - 1.1 * smooth(0, 0.5, u) + 1.1 * smooth(0.7, 0.93, u)) * (u > 0.98 ? 0.1 : 1), { seg: 14, sides: 6 }), () => ramp(['#1c1018'], 0), [ROCK, 1, 0.1, 0, 0.12]));
      }
    };
    shroom(v3(0, 0, 0), 1, v3(0.5, 0, 0.3), true);
    shroom(v3(0.95, -0.02, 0.5), 0.42, v3(1.2, 0, 0.6), false); shroom(v3(-0.85, -0.02, 0.62), 0.34, v3(-1.2, 0, 1), false); shroom(v3(-0.5, -0.02, -0.95), 0.48, v3(-0.8, 0, -1.3), false); shroom(v3(0.35, -0.02, 1.1), 0.24, v3(0.3, 0, 1.6), false); shroom(v3(1.12, -0.02, 0.05), 0.22, v3(1.6, 0, 0.1), false);
    return out;
  },

  // salt grown out of its own crust: cloudy blades, some of them snapped, a druse of small ones round their feet
  shore() {
    const R = dice(23), out = [], crust = ['#29272b', '#575256', '#898385', '#b9b4b2'], salt = ['#3d3a42', '#7d7a84', '#b2afb6', '#dddcdd'];
    out.push(part(skin(72, 22, (a, v) => { const r = mix(1.4, 0.05, v ** 1.3) * (1 + 0.2 * noise(cos(a) * 1.7, v * 2, sin(a) * 1.7)), y = -0.35 + 0.85 * Math.sqrt(v) + 0.17 * noise(cos(a) * r * 3, v * 3, sin(a) * r * 3) + 0.08 * (ridge(cos(a) * r * 7, 1, sin(a) * r * 7) - 0.5); return v3(cos(a) * r, y, sin(a) * r); }),
      (q) => ramp(crust, 0.05 + 0.5 * fine(q, 2.5) + 0.4 * fine(q, 9)), [0, 0.8, 1, 0.7, 0.9]));
    const crystal = (at, dir, l, w, turn, rows, whole = false) => {
      // six sides of uneven width, cut to a tip a little off the middle, or snapped off across; faces kept flat, as a crystal's are
      const wide = [0, 1, 2, 3, 4, 5].map(() => 0.6 + 0.6 * R()), ox = (R() - 0.5) * 0.9, oz = (R() - 0.5) * 0.9, snapped = R() < 0.3 && !whole, sx = R() - 0.5, sz = R() - 0.5, from = 0.68 + 0.16 * R(), own = R() * 9;
      const g = new THREE.CylinderGeometry(1, 1, 1, 6, rows, false).toNonIndexed(), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = p.getY(i) + 0.5, side = Math.round((Math.atan2(p.getZ(i), p.getX(i)) + TAU) / (TAU / 6)) % 6, onAxis = Math.hypot(p.getX(i), p.getZ(i)) < 0.1, tip = snapped ? 0 : max(0, (v - from) / (1 - from)), step = 1 - 0.07 * Math.floor(v * 3 + 0.3 * sin(side * 5 + own)), r = onAxis ? 0 : w * wide[side] * step * (1 - 0.92 * tip), x = (onAxis ? 0 : p.getX(i)) * r + ox * w * tip, z = (onAxis ? 0 : p.getZ(i)) * r + oz * w * tip;
        p.setXYZ(i, x, v * l * (snapped ? 0.72 : 1) + (snapped && v > 0.99 ? 0.8 * (x * sx + z * sz) + 0.05 * sin(side * 3) * w : 0), z);
      }
      g.computeVertexNormals(); stand(g, at, dir, turn); const d = dir.clone().normalize();
      out.push(part(g, (q) => { const u = q.clone().sub(at).dot(d) / l; return ramp(salt, 0.04 + 0.62 * smooth(0, 0.95, u) + 0.34 * (fine(q, 3) - 0.3)); }, [0, 0.45, 0.26, 0.15, 0.12]));
    };
    crystal(v3(0.05, 0.1, 0), v3(0.16, 1, 0.08), 2.85, 0.44, 0.3, 14, true); crystal(v3(-0.3, 0.1, 0.16), v3(-0.16, 1, 0.1), 2.3, 0.33, 1.3, 12); crystal(v3(0.2, 0.1, -0.32), v3(0.3, 1, -0.3), 2.4, 0.3, 2.1, 12);
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + R() * 0.6, r = 0.4 + 0.3 * R(); crystal(v3(cos(a) * r, 0.05, sin(a) * r), v3(cos(a) * (0.35 + 0.6 * R()), 1, sin(a) * (0.35 + 0.6 * R())), 1 + 1.15 * R(), 0.16 + 0.14 * R(), R() * 6, 9); }
    for (let k = 0; k < 34; k++) { const a = k / 34 * TAU * 3 + R() * 0.5, r = 0.6 + 0.62 * R(); crystal(v3(cos(a) * r, -0.05 + 0.25 * (1.2 - r), sin(a) * r), v3(cos(a) * (0.4 + R()), 1, sin(a) * (0.4 + R())), 0.22 + 0.45 * R() ** 2, 0.05 + 0.07 * R(), R() * 6, 3); }
    return out;
  },

  // a great whelk, dead a long time: worn, chalky, holed, barnacles on it and weed washed round it
  coast() {
    const R = dice(31), out = [], shell = ['#553d2c', '#8f6e51', '#bba07c', '#d3c19f', '#e8dcc2'], turns = 5.6, tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.26, 0, 0.34)), put = (q) => q.applyQuaternion(tilt).add(v3(0.32, 0.02, -0.26)), SAND = 0, ROCK = 1, STONE = 2;
    // the whorls: a tube wound up round a leaning axis, each turn smaller, ribbed, knobs along its shoulder worn down more here than there
    const grow = (t) => exp(-2.7 * t), frame = (t, b, extra = 0) => {
      const g = grow(t), end = 1 - 0.9 * smooth(0.9, 0.985, t), w = -t * turns * TAU + 0.9, lip = 1 + 0.25 * smooth(0.05, 0, t), knob = max(0, cos(t * turns * 11 + 0.6 * noise(t * 30))) ** 2 * (0.5 + 0.5 * noise(t * 37, 4)), rib = 0.03 * cos(t * turns * 44 + 0.8 * noise(t * 60, b)) + 0.02 * cos(b * 11), worn = 0.06 * noise(t * 40, cos(b) * 2, sin(b) * 2), spine = 0.24 * max(0, cos(b - 0.5)) ** 8 * knob, r = (0.75 * lip + rib + worn + spine + extra) * g * end, c = 0.6 * g * end;
      const wide = c + cos(b) * r, y = 0.02 + 3.1 * (1 - g) + sin(b) * r * 1.05; return put(v3(cos(w) * wide, y, sin(w) * wide));
    };
    out.push(part(skin(20, 236, (b, t) => frame(t * 0.99, b)), (q, n, b, t) => {
      const seam = smooth(-0.55, 0.05, cos(b - 0.3)), band = 0.5 + 0.5 * sin(b * 5 + 1.5 * noise(t * 50, b)), chalk = smooth(0.52, 0.72, fine(q, 2.3));
      return ramp(shell, 0.2 + 0.26 * band + 0.16 * sin(t * turns * 44 + 0.8 * noise(t * 60, b)) + 0.3 * fine(q, 6)).lerp(ramp(['#8d8271', '#c4baa4'], fine(q, 7)), chalk * 0.7).multiplyScalar(0.28 + 0.72 * seam);
    }, [STONE, 0.9, 0.38, 0.6, 0.42, (b, t) => t * turns * 150 + 1]));
    // barnacles on it and round its foot, weed, and the heap of sand it is sunk in (deep enough to reach the ground where that falls away, blights.js `sink`)
    const heap = (r) => -0.75 + 1.22 * smooth(2, 0.55, r) ** 0.85 + 0.09 * smooth(0.5, 0.9, r);
    const barnacle = (at, dir, w) => { const own = R() * 9; out.push(part(stand(skin(10, 6, (a, v) => { const f = v < 0.6 ? v / 0.6 : 1, r = (v < 0.6 ? mix(1, 0.46, f ** 0.7) : mix(0.46, 0.1, (v - 0.6) / 0.4)) * (1 + 0.12 * cos(a * 7) + 0.14 * noise(cos(a) * 1.5 + own, sin(a) * 1.5)), y = v < 0.6 ? f * (0.72 + 0.1 * sin(a * 3 + own)) : 0.72 - (v - 0.6) * 1.4; return v3(cos(a) * r * w, y * w, sin(a) * r * w); }), at, dir), (q) => ramp(['#3a3632', '#857c70', '#b5ab9a'], smooth(0, 1.1, q.distanceTo(at) / w) * 0.6 + 0.4 * fine(q, 14)).multiplyScalar(q.distanceTo(at) < w * 0.45 ? 0.25 : 1), [STONE, 1.6, 0.9, 0.4, 0.85])); };
    for (let k = 0; k < 7; k++) { const t0 = 0.03 + 0.42 * R(), b0 = -1 + 1.7 * R(); for (let j = 0; j < 4; j++) { const t = t0 + 0.022 * (R() - 0.3) * j, b = b0 + 0.42 * (R() - 0.5) * j, at = frame(t, b, -0.03), dir = frame(t, b, 0.4).sub(at); barnacle(at, dir, (0.045 + 0.1 * R() ** 2) * (0.5 + 0.5 * grow(t))); } }
    for (let k = 0; k < 12; k++) { const a = R() * TAU, r = 0.72 + 0.4 * R(); barnacle(v3(cos(a) * r, heap(r) - 0.04, sin(a) * r), v3(cos(a) * 0.4, 1, sin(a) * 0.4), 0.05 + 0.11 * R()); }
    out.push(part(skin(54, 9, (a, v) => { const r = mix(2, 0.02, v) * (1 + 0.16 * noise(cos(a) * 1.6, 0, sin(a) * 1.6)); return v3(cos(a) * r, heap(r) + 0.07 * noise(cos(a) * r * 3, 2, sin(a) * r * 3), sin(a) * r); }), (q) => ramp(['#3c3d46', '#5d5d67', '#7d7b80'], 0.2 + 0.6 * fine(q, 6)), [SAND, 1.5, 0.55, 0.3, 0.95]));
    for (let k = 0; k < 9; k++) {      // weed, lying where the tide left it
      const a = k / 9 * TAU + 0.6 * R(), l = 0.5 + 0.75 * R(), d = v3(cos(a), 0, sin(a)), sway = 0.28 * (R() - 0.5), P = [0, 0.25, 0.5, 0.75, 1].map((u) => { const r = 0.5 + u * l; return v3(d.x * r, max(heap(r) + 0.05, 0.03) + 0.05 * sin(u * 9 + k), d.z * r).add(v3(-d.z, 0, d.x).multiplyScalar(sway * sin(u * 5 + k) + 0.09 * sin(u * 11 + k))); });
      out.push(part(tube(P, (u) => (0.11 + 0.04 * sin(k * 3)) * sin(min(1, u * 0.9 + 0.1) * PI) ** 0.6 + 0.008, { seg: 18, sides: 8, flat: 0.16, bump: (u, v) => 0.35 * sin(u * 31 + k) * cos(v * TAU) }), (q) => ramp(['#14110c', '#3a2f1c', '#5c4a2a'], fine(q, 6)), [ROCK, 1.2, 0.5, 0, 0.3]));
    }
    return out;
  },
};
// the picture array each land's own ground is made of (jungle-textures.js): jungle and mire moss, soil, rock, bark; shore salt; coast sand, black rock, sandstone
const SKIN_OF = { jungle: closeUp, mire: closeUp, shore: () => grit('shore'), coast: () => grit('coast') };

// How shut in each point is (aLie.y: 1 open, 0 deep in a corner), from how much of the shape lies just off it: what seats its parts on each other and the whole on the ground
function shade(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, L = geo.attributes.aLie, C = 0.11, n = 48, full = new Float32Array(n ** 3), cell = (x, y, z) => { const i = (x / C + n / 2) | 0, j = (y / C + 8) | 0, k = (z / C + n / 2) | 0; return i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n ? -1 : (i * n + j) * n + k; };
  for (let i = 0; i < P.count; i++) { const c = cell(P.getX(i), P.getY(i), P.getZ(i)); if (c >= 0) full[c] = 1; }
  for (let i = 0; i < P.count; i++) {
    let shut = 0; for (const d of [0.2, 0.34, 0.5]) { const c = cell(P.getX(i) + N.getX(i) * d, P.getY(i) + N.getY(i) * d, P.getZ(i) + N.getZ(i) * d); if (c >= 0) shut += full[c] * (0.6 - d * 0.7); }
    L.setY(i, L.getX(i) > 0.94 ? max(0.5, 1 - shut) : max(0.12, 1 - shut) * mix(0.45, 1, smooth(-0.1, 0.55, P.getY(i))));      // (sand, the roughest, lies open to the sky)
  }
  return geo;
}

// Cut it up into the cells round SHARDS places spread over it, along ragged lines. A triangle on a line goes to both pieces, and the shader draws each piece's own
// side of it (aEdge.x below 0 is the other's). aShard: the piece's middle, and which hit it goes at; aEdge: how far this point is inside it, and a number of its own
function cut(geo) {
  const P = geo.attributes.position, COPY = ['normal', 'color', 'aSkin', 'aLie'].map((name) => [name, geo.attributes[name], []]), n = P.count, R = dice(7), q = v3(0, 0, 0), at = [], far = new Float32Array(n).fill(Infinity); let next = (R() * n) | 0;
  for (let s = 0; s < SHARDS; s++) { at.push(v3(0, 0, 0).fromBufferAttribute(P, next)); let best = 0; for (let i = 0; i < n; i++) { const d = q.fromBufferAttribute(P, i).distanceTo(at[s]); if (d < far[i]) far[i] = d; if (far[i] > best) { best = far[i]; next = i; } } }
  // the high ones go first: its top is gone before it falls
  const order = at.map((a, i) => [a.y + 0.9 * R(), i]).sort((a, b) => b[0] - a[0]), goes = [], KEEP = [3, 7, 11], own = at.map(() => R()); order.forEach(([, i], k) => { const h = KEEP.findIndex((m) => k < m); goes[i] = h < 0 ? HITS - 1 : h; });
  const pos = [], shard = [], edge = [], d = [0, 1, 2].map(() => new Float32Array(SHARDS)), near = [0, 0, 0], ALL = at.map((_, i) => i);
  for (let i = 0; i < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      q.fromBufferAttribute(P, i + k); const a = 0.13 * noise(q.x * 5, q.y * 5, q.z * 5), b = 0.13 * noise(q.x * 5 + 7, q.y * 5, q.z * 5); q.x += a; q.y += b; q.z += a - b; near[k] = 0;
      for (let s = 0; s < SHARDS; s++) { d[k][s] = q.distanceTo(at[s]); if (d[k][s] < d[k][near[k]]) near[k] = s; }
    }
    const whose = [...new Set(near)], rest = whose.length > 1 ? whose : ALL;      // (on a line, only its own pieces count: so each takes exactly what the other leaves)
    for (const s of whose) for (let k = 0; k < 3; k++) {
      let other = Infinity; for (const o of rest) if (o !== s) other = min(other, d[k][o]);
      pos.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k)); for (const [, from, to] of COPY) for (let c = 0, o = (i + k) * from.itemSize; c < from.itemSize; c++) to.push(from.array[o + c]);
      shard.push(at[s].x, at[s].y, at[s].z, goes[s]); edge.push(other - d[k][s], own[s]);
    }
  }
  const g = new THREE.BufferGeometry(), set = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  set('position', pos, 3); for (const [name, from, to] of COPY) set(name, to, from.itemSize); set('aShard', shard, 4); set('aEdge', edge, 2);
  return g;
}

// Its skin close up, in the shader: a photo scan of the land's own ground laid on from three sides (its length runs up a wall, as bark's does), shade in the cracks, what grows on it where it can;
// and the corruption, seen in the depths of those cracks along a few veins that climb from its foot, the skin round them dead and dark
const SKIN = /* glsl */`
uniform highp sampler2DArray uSkin; uniform vec3 uGrown, uVein; uniform vec2 uVeinK; uniform float uBeatT; uniform mat3 normalMatrix; varying vec3 vAt, vFace; varying vec4 vSkin; varying vec3 vLie;
float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); vec4 a = vec4(0.0, 1.0, 57.0, 58.0) + dot(i, vec3(1.0, 57.0, 113.0)), lo = fract(sin(a) * 437.585), hi = fract(sin(a + 113.0) * 437.585); lo = mix(lo, hi, f.z); lo.xy = mix(lo.xz, lo.yw, f.x); return mix(lo.x, lo.y, f.y); }
`, WEAR = /* glsl */`
  vec3 wall = pow(abs(normalize(vFace)), vec3(4.0)), p = vAt * vSkin.y, lean; wall /= wall.x + wall.y + wall.z; float kind = floor(vSkin.x + 0.5), much = abs(vSkin.z);
  vec4 sx = texture(uSkin, vec3(p.yz, kind)), sy = texture(uSkin, vec3(p.xz + 0.31, kind)), sz = texture(uSkin, vec3(p.yx + 0.57, kind)), s = sx * wall.x + sy * wall.y + sz * wall.z;
  lean = (vec3(0.0, sx.xy - 0.5) * wall.x + vec3(sy.x - 0.5, 0.0, sy.y - 0.5) * wall.y + vec3(sz.y - 0.5, sz.x - 0.5, 0.0) * wall.z) * 2.2 * much;
  float patchy = lump(vAt * 2.1), grain = lump(vAt * 9.0), z = vLie.z + 1.5 * grain, seen = 1.0 - smoothstep(0.8, 2.4, fwidth(z));
  if (vLie.z > 0.0) { diffuseColor.rgb *= 1.0 + seen * (0.2 * sin(z) + 0.16 * sin(z * 0.37 + 2.0 * patchy)) - 0.12; }
  float crack = smoothstep(0.55, 0.2, s.a) * much, rough = vLie.x;
  diffuseColor.rgb *= max(0.1, 1.0 + (s.b * 2.0 - 1.0) * 1.3 * much) * (0.78 + 0.44 * patchy);
  diffuseColor.rgb = vSkin.z < 0.0 ? mix(diffuseColor.rgb, vec3(0.3, 0.23, 0.15) * (0.6 + 0.8 * s.b), crack * 0.6) : diffuseColor.rgb * (1.0 - 0.8 * crack);
  float grown = vSkin.w * smoothstep(0.55, 0.75, 0.45 * patchy + 0.3 * grain + 0.35 * normalize(vFace).y + 0.25 * smoothstep(1.2, 0.0, vAt.y) + 0.15 * s.a);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGrown * (0.45 + 1.1 * s.b) * (0.6 + 0.8 * grain), grown * 0.85); rough = mix(rough, 0.95, grown); lean *= 1.0 - 0.4 * grown;
  // the veins: where a slow field crosses its middle, its line broken up by the skin it runs under
  vec3 q = vAt * vec3(1.15, 0.6, 1.15) + 0.5 * vec3(lump(vAt * 1.7), lump(vAt * 1.7 + 9.0), lump(vAt * 1.7 + 21.0)); float line = abs(lump(q + 4.0) - 0.5 + 0.09 * (grain - 0.5) + 0.05 * (s.a - 0.5)), high = smoothstep(2.3, 0.2, vAt.y + 0.7 * patchy);
  float near = exp(-line * 16.0) * (0.25 + 0.75 * high) * (vLie.x > 0.94 ? 0.3 : 1.0), dead = clamp(near * 1.1, 0.0, 1.0); diffuseColor.rgb *= 1.0 - 0.72 * dead; diffuseColor.rgb *= vLie.y; rough = mix(rough, 0.35, 0.5 * dead);
`, SEEP = /* glsl */`
  float throb = 0.8 + 0.2 * sin(uBeatT * 2.4 - vAt.y * 2.5), thin = 0.011 + 0.014 * high, core = (1.0 - smoothstep(thin * 0.4, thin + fwidth(line), line)) * (0.15 + 0.85 * high) * smoothstep(0.25, 0.55, lump(vAt * 3.1 + 5.0)) * (vLie.x > 0.94 ? 0.3 : 1.0), pit = smoothstep(0.5, 0.12, s.a) * near;
  totalEmissiveRadiance += uVein * throb * (uVeinK.x * core + uVeinK.y * (0.55 * pit + 0.06 * near));
`;

const made = new Map();
// A land's Blight: { geo, mat, u }. u: what blights.js moves. uGone: seconds since each of the four hits (below 0: not yet)
export function blightLook(land) {
  if (made.has(land)) return made.get(land);
  const geo = cut(shade(mergeGeometries((SHAPES[land] || SHAPES.jungle)())));
  const vein = new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c')); vein.multiplyScalar(1 - 0.65 * (0.21 * vein.r + 0.72 * vein.g + 0.07 * vein.b));      // (a pale one is held back, or it burns out to white)
  const u = { uGone: { value: new THREE.Vector4(-1, -1, -1, -1) }, uCrack: { value: 0 }, uFlash: { value: 0 }, uWither: { value: 0 }, uPulse: { value: 0 }, uVeil: { value: 0 }, uGold: { value: new THREE.Color(LOOK.color('blight-gold', '#ff9a1e')) }, uGoldK: { value: LOOK.num('blight-gold-glow', 1.3) },
    uSkin: { value: (SKIN_OF[land] || closeUp)() }, uGrown: { value: new THREE.Color(LOOK.color(`blight-grown-${land}`, '#4a5c28')).convertSRGBToLinear() }, uVein: { value: vein }, uVeinK: { value: new THREE.Vector2(LOOK.num('blight-vein', 1), LOOK.num('blight-seep', 1)) }, uBeatT: corruption.uT || { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  standOut(mat, { base: LOOK.num('blight-body', 0.4), rim: LOOK.num('blight-rim', 0.1) });
  const lit = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    lit.call(this, sh, r); Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aShard, aSkin; attribute vec2 aEdge; attribute vec3 aLie; uniform vec4 uGone; uniform float uWither; varying vec3 vCut, vAt, vFace; varying vec4 vSkin; varying vec3 vLie;
      mat3 tumble(vec3 a, float r) { float s = sin(r), c = cos(r); vec3 k = a * (1.0 - c); return mat3(k.x * a.x + c, k.x * a.y + a.z * s, k.x * a.z - a.y * s, k.y * a.x - a.z * s, k.y * a.y + c, k.y * a.z + a.x * s, k.z * a.x + a.y * s, k.z * a.y - a.x * s, k.z * a.z + c); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float own = aEdge.y, gone = aShard.w < 0.5 ? uGone.x : aShard.w < 1.5 ? uGone.y : aShard.w < 2.5 ? uGone.z : uGone.w, at = 0.0; mat3 spin = mat3(1.0);
      vec2 away = normalize(aShard.xz + vec2(0.01, 0.02)); float up = 5.0 + 6.0 * own, lands = (up + sqrt(up * up + 84.0 * max(0.0, aShard.y - 0.15))) / 42.0;   // (thrown up, down by 42 units/s2, and it lies where it lands)
      if (gone >= 0.0) { at = min(gone, lands); spin = tumble(normalize(vec3(-away.y, 0.6 * own - 0.3, away.x)), at * (5.0 + 9.0 * own)); objectNormal = spin * objectNormal; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vCut = vec3(aEdge.x, gone, own); vAt = position; vFace = normal; vSkin = aSkin; vLie = aLie;
      if (gone >= 0.0) {
        float less = 1.0 - smoothstep(1.1 + 0.7 * own, 1.9 + 0.7 * own, gone);
        transformed = aShard.xyz + spin * (position - aShard.xyz) * less; transformed.xz += away * at * (2.6 + 3.4 * fract(own * 7.0)); transformed.y += up * at - 21.0 * at * at - (1.0 - less) * 0.25;
      }
      transformed.xz *= 1.0 - 0.35 * uWither;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SKIN + 'varying vec3 vCut; uniform float uCrack, uFlash, uWither, uPulse, uVeil, uGoldK; uniform vec3 uGold;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + WEAR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + faceDirection * normalize(normalMatrix * lean + 1e-6) * length(lean));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + SEEP)
      .replace('#include <lights_physical_fragment>', `{
        if (uVeil > 0.01 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uVeil) discard;      // (thinned out while the jelly is behind it)
        if (uCrack > 0.0 && vCut.x < -0.004) discard;
        totalEmissiveRadiance *= 1.0 + uPulse;      // (its veins flare on every heartbeat)
        float e = vCut.x, px = fwidth(e), wide = 0.015 + 0.13 * uCrack, off = step(0.0, vCut.y), cool = exp(-2.2 * max(0.0, vCut.y));
        float open = uCrack * (1.0 - smoothstep(wide * 0.35, wide + px, e)), near = uCrack * exp(-max(0.0, e) * 7.0) * 0.35;
        diffuseColor.rgb *= 1.0 - 0.9 * max(open, near) * (1.0 - 0.7 * off); totalEmissiveRadiance *= 1.0 - open;
        if (!gl_FrontFacing) { diffuseColor.rgb *= 0.3; totalEmissiveRadiance = vec3(0.0); near *= 0.5; open = open * 0.5 + uCrack * 0.5 * exp(-1.1 * length(vAt - vec3(0.0, 0.35, 0.0))) * (1.0 - off); }      // (its inside, seen through a hole: lit by what it holds)
        totalEmissiveRadiance += uGold * uGoldK * (1.0 + 0.5 * uPulse) * (open + near) * mix(1.0, cool, off) * (1.0 - uWither) + (diffuseColor.rgb * 1.6 + 0.12) * uFlash * (1.0 - off);
        diffuseColor.rgb *= 1.0 - 0.75 * uWither; totalEmissiveRadiance *= 1.0 - 0.9 * uWither;
      }
      #include <lights_physical_fragment>`);
  };
  mat.customProgramCacheKey = () => key() + ':blight';
  const look = { geo, mat, u }; made.set(land, look);
  return look;
}
