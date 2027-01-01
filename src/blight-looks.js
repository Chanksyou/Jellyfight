// What a Blight (blights.js) looks like: a thing of its land that the corruption has grown over a Treasure, one for each land of the new world.
//   jungle  a hollow stump, throttled by black creepers and eaten by bracket fungus
//   mire    a swollen toadstool, dripping, its young round its foot
//   shore   a cluster of salt crystals burst out of a crust
//   coast   a barnacled spiral shell, spined, weed at its foot
// Each is one mesh and one draw. It is cut beforehand into SHARDS pieces, and each piece knows which hit knocks it off (`aShard.w`, 0 to HITS - 1): the shader
// throws them, so nothing is built or moved by the CPU in play. Between the pieces the cracks open, hit by hit, on the gold of the Treasure inside. Its own
// colours carry the same streaks of corruption the land's bugs do (enemies.js standOut).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { standOut } from './enemies.js';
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
// a shape in its colours: color(point, normal, a, v) gives a THREE.Color
function part(geo, color) {
  if (geo.index) geo = geo.toNonIndexed();
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, col = new Float32Array(p.count * 3), q = v3(0, 0, 0), m = v3(0, 0, 0);
  for (let i = 0; i < p.count; i++) { const c = color(q.fromBufferAttribute(p, i), m.fromBufferAttribute(n, i), uv.getX(i), uv.getY(i)); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.deleteAttribute('uv');
  return geo;
}
const fine = (q, k) => 0.5 + 0.5 * noise(q.x * k + 9, q.y * k + 3, q.z * k + 5);

const SHAPES = {
  jungle() {
    const bark = ['#1c1512', '#4a3527', '#8a6a4c'], moss = ['#2c4a1c', '#7fa03c'], creeper = ['#120a0c', '#3c1a1c'], R = dice(5), out = [];
    const lean = (y) => 0.1 * y * y * 0.6, girth = (a, y) => 0.66 + 0.3 * exp(-max(0, y) * 2.6) + 0.95 * exp(-max(0, y + 0.1) * 3.4) * max(0, cos(a * 5 + 0.5 * sin(a * 2))) ** 2 + 0.07 * sin(a * 9 + y * 1.3 + noise(a * 2, y) * 2) + 0.07 * noise(cos(a) * 5, y * 1.1, sin(a) * 5);
    const top = (a) => 2.15 + 0.5 * noise(cos(a) * 1.7 + 4, 0, sin(a) * 1.7) + 0.22 * noise(cos(a) * 6, 2, sin(a) * 6);
    out.push(part(skin(64, 44, (a, v) => {
      const T = top(a), rim = min(1, v / 0.74), y = v < 0.74 ? mix(-0.35, T, rim) : mix(T, 1.15, smooth(0.78, 1, v)), r = v < 0.74 ? girth(a, y) : mix(girth(a, T), 0.02, smooth(0.74, 0.8, v) * 0.22 + smooth(0.8, 1, v) * 0.78);
      return v3(cos(a) * r + lean(y), y, sin(a) * r);
    }), (q, n) => {
      const deep = smooth(0.15, 0.9, fine(v3(q.x, q.y * 0.25, q.z), 7)), c = ramp(bark, deep * 0.8 + 0.2 * fine(q, 15)), green = smooth(0.5, 0.75, fine(q, 1.6) + 0.3 * n.y - 0.05 * q.y) * smooth(-0.2, 0.3, n.y + 0.35);
      return c.lerp(ramp(moss, fine(q, 11)), green * 0.85);
    }));
    // the creepers that throttle it, thorned
    for (let k = 0; k < 5; k++) {
      const a0 = k / 5 * TAU + R() * 0.6, turns = (k % 2 ? -1 : 1) * (0.55 + 0.4 * R()), from = -0.3, to = 1.5 + 0.9 * R(), P = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14, y = mix(from, to, u), a = a0 + turns * u * TAU * 0.8, r = girth(a, y) + 0.05 + (i === 0 ? 0.5 : 0); P.push(v3(cos(a) * r + lean(y), y, sin(a) * r)); }
      P.push(P.at(-1).clone().add(v3(P.at(-1).x * 0.3, 0.3, P.at(-1).z * 0.3)));
      const c = new THREE.CatmullRomCurve3(P);
      out.push(part(tube(c, (u) => 0.13 * (1 - 0.82 * u) + 0.02 * sin(u * 60), { seg: 44, sides: 6 }), (q) => ramp(creeper, fine(q, 9))));
      for (let i = 1; i < 9; i++) { const at = c.getPointAt(i / 10 + 0.05 * R()), dir = v3(at.x - lean(at.y), 0.35, at.z); out.push(part(stand(new THREE.ConeGeometry(0.05, 0.24 + 0.1 * R(), 5, 2).translate(0, 0.1, 0), at, dir), (q) => ramp(['#3c1a1c', '#d8b090'], smooth(0.05, 0.3, q.distanceTo(at))))); }
    }
    // bracket fungus, in steps up one side
    for (let k = 0; k < 7; k++) {
      const a = 0.5 + k * 0.33 + (k > 3 ? 2.2 : 0), y = 0.55 + (k * 0.37) % 1.35, r = girth(a, y), w = 0.24 + 0.16 * R(), at = v3(cos(a) * r + lean(y), y, sin(a) * r);
      const g = sculpt(ball(1, 20, 9), (q) => { const f = Math.hypot(q.x, q.z); q.y = q.y > 0 ? q.y * 0.2 + 0.03 * sin(f * 16) : q.y * 0.34 * (1 - 0.6 * f); q.x *= 1 + 0.07 * sin(Math.atan2(q.z, q.x) * 7); }).scale(w, w, w).translate(at.x, at.y, at.z);
      out.push(part(g, (q, n) => ramp(['#e8c9a0', '#b0552c', '#6a2018'], smooth(1.15, 0.2, q.distanceTo(at) / w) + 0.25 * (fine(q, 8) - 0.5)).multiplyScalar(n.y < -0.2 ? 0.6 : 1)));
    }
    return out;
  },

  mire() {
    const R = dice(11), out = [], flesh = ['#2a2430', '#8d8472', '#d8d0b0'], hood = ['#1c1216', '#4a2f38', '#8a6a58'];
    const shroom = (at, size, tilt, big) => {
      const ring = big ? 60 : 28, bend = (q) => { q.x += tilt.x * q.y * q.y * 0.12; q.z += tilt.z * q.y * q.y * 0.12; return q.multiplyScalar(size).add(at); };
      out.push(part(skin(ring * 0.6 | 0, big ? 20 : 9, (a, v) => { const y = mix(-0.4, 1.95, v), r = 0.36 + 0.36 * exp(-((y - 0.25) ** 2) * 2.4) + 0.03 * sin(a * 11 + y * 2) + 0.05 * noise(cos(a) * 3, y * 2, sin(a) * 3); return bend(v3(cos(a) * r, y, sin(a) * r)); }),
        (q) => ramp(flesh, 0.25 + 0.5 * fine(v3(q.x, q.y * 0.3, q.z), 8 / size) + 0.25 * fine(q, 3)).multiplyScalar(mix(0.55, 1, smooth(0, 0.9, (q.y - at.y) / size)))));
      // the hood: up over the top, a ragged hanging edge, and the gills under it
      const edge = (a) => 1.32 + 0.12 * noise(cos(a) * 2, 1, sin(a) * 2) + 0.06 * sin(a * 7), hang = (a) => 0.28 + 0.3 * max(0, noise(cos(a) * 3.4, 7, sin(a) * 3.4)) + 0.06 * sin(a * 13);
      out.push(part(skin(ring, big ? 34 : 16, (a, w) => {
        const v = 1 - w;
        const e = edge(a); let r, y;
        if (v < 0.6) { const f = v / 0.6; r = e * sin(f * PI / 2) ** 0.9; y = 1.62 + 0.95 * cos(f * PI / 2) ** 0.8 - hang(a) * f ** 5 + 0.05 * noise(cos(a) * r * 3, 3, sin(a) * r * 3); }
        else { const f = (v - 0.6) / 0.4, gill = 0.07 * sin(a * (big ? 20 : 9)) * sin(f * PI); r = mix(e * 0.985, 0.34, f); y = 1.62 - hang(a) * (1 - f) ** 2 + 0.16 * sin(f * PI) + gill; }
        return bend(v3(cos(a) * r, y, sin(a) * r));
      }), (q, n) => (n.y < -0.25 ? ramp(['#3a2434', '#c8a890'], fine(q, 10 / size)) : ramp(hood, 0.15 + 0.55 * fine(q, 2.4 / size) + 0.3 * fine(q, 9 / size)))));
      for (let k = 0; k < (big ? 24 : 4); k++) {      // warts
        const a = R() * TAU, f = 0.12 + 0.72 * Math.sqrt(R()), r = 1.28 * sin(f * PI / 2) ** 0.9, y = 1.62 + 0.95 * cos(f * PI / 2) ** 0.8, w = (0.06 + 0.1 * R()) * (1.1 - 0.5 * f);
        const g = sculpt(ball(1, 16, 11), (q) => { q.multiplyScalar(1 + 0.25 * noise(q.x * 2 + k, q.y * 2, q.z * 2)); q.y *= 0.75; q.multiplyScalar(w).add(v3(cos(a) * r, y, sin(a) * r)); bend(q); });
        out.push(part(g, (q) => ramp(['#c8b48c', '#f0e6c4'], fine(q, 12))));
      }
      for (let k = 0; k < (big ? 9 : 0); k++) {       // what drips off it
        const a = k / 9 * TAU + R() * 0.4, r = edge(a) * 0.97, y = 1.62 - hang(a), l = 0.25 + 0.45 * R();
        out.push(part(tube([0, 0.5, 0.85, 1].map((u) => bend(v3(cos(a) * r, y + 0.08 - l * u, sin(a) * r))), (u) => (0.035 + 0.045 * smooth(0.5, 0.9, u)) * (u > 0.98 ? 0.1 : 1), { seg: 12, sides: 6 }), () => ramp(['#3a0f4a'], 0)));
      }
    };
    shroom(v3(0, 0, 0), 1, v3(0.5, 0, 0.3), true);
    shroom(v3(0.95, -0.02, 0.5), 0.42, v3(1.2, 0, 0.6), false); shroom(v3(-0.85, -0.02, 0.62), 0.34, v3(-1.2, 0, 1), false); shroom(v3(-0.5, -0.02, -0.95), 0.48, v3(-0.8, 0, -1.3), false); shroom(v3(0.35, -0.02, 1.1), 0.24, v3(0.3, 0, 1.6), false);
    return out;
  },

  shore() {
    const R = dice(23), out = [], crust = ['#4a3038', '#a88a90', '#ecdcdc'], salt = ['#6a1c40', '#d890ac', '#f6e6ea', '#ffffff'];
    out.push(part(skin(64, 22, (a, v) => { const r = mix(1.35, 0.05, v ** 1.4) * (1 + 0.14 * noise(cos(a) * 2, v * 2, sin(a) * 2)), y = -0.35 + 1.0 * Math.sqrt(v) + 0.16 * noise(cos(a) * r * 4, v * 3, sin(a) * r * 4) + 0.05 * noise(cos(a) * r * 13, 1, sin(a) * r * 13); return v3(cos(a) * r, y, sin(a) * r); }),
      (q) => ramp(crust, 0.15 + 0.5 * fine(q, 3) + 0.35 * fine(q, 12))));
    const crystal = (at, dir, l, w, turn) => {
      // six sides of uneven width, cut to a tip a little off the middle; faces kept flat, as a crystal's are
      const wide = [0, 1, 2, 3, 4, 5].map(() => 0.82 + 0.36 * R()), ox = (R() - 0.5) * 0.5, oz = (R() - 0.5) * 0.5, rows = 14;
      const g = new THREE.CylinderGeometry(1, 1, 1, 6, rows, false).toNonIndexed(), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = p.getY(i) + 0.5, side = Math.round((Math.atan2(p.getZ(i), p.getX(i)) + TAU) / (TAU / 6)) % 6, onAxis = Math.hypot(p.getX(i), p.getZ(i)) < 0.1, tip = smooth(0, 1, 1) * max(0, (v - 0.74) / 0.26), r = onAxis ? 0 : w * wide[side] * (0.86 + 0.14 * v) * (1 - 0.94 * tip);
        p.setXYZ(i, (onAxis ? 0 : p.getX(i)) * r + ox * w * tip, v * l, (onAxis ? 0 : p.getZ(i)) * r + oz * w * tip);
      }
      g.computeVertexNormals(); stand(g, at, dir, turn); const d = dir.clone().normalize();
      out.push(part(g, (q, n) => { const u = q.clone().sub(at).dot(d) / l; return ramp(salt, 0.1 + 0.75 * smooth(0, 0.85, u) + 0.14 * fine(v3(q.x, q.y, q.z), 5) + 0.1 * n.x); }));
    };
    crystal(v3(0.05, 0.2, 0), v3(0.12, 1, 0.05), 2.75, 0.46, 0.3);
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + R() * 0.5, r = 0.45 + 0.2 * R(); crystal(v3(cos(a) * r, 0.1, sin(a) * r), v3(cos(a) * 0.62, 1, sin(a) * 0.62), 1.25 + 0.85 * R(), 0.24 + 0.12 * R(), R() * 6); }
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU + R() * 0.5, r = 0.85 + 0.3 * R(); crystal(v3(cos(a) * r, -0.08, sin(a) * r), v3(cos(a) * 1.3, 1, sin(a) * 1.3), 0.5 + 0.5 * R(), 0.11 + 0.08 * R(), R() * 6); }
    return out;
  },

  coast() {
    const R = dice(31), out = [], shell = ['#1a2130', '#40536c', '#9a6c52', '#e2c8a2'], turns = 5.6, tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0, -0.3)), put = (q) => q.applyQuaternion(tilt).add(v3(-0.1, 0.02, 0));
    // the whorls: a tube wound up round a leaning axis, each turn smaller, ribbed, its shoulder drawn out into blunt spines
    const grow = (t) => exp(-2.7 * t), frame = (t, b, extra = 0) => {
      const g = grow(t), w = -t * turns * TAU + 0.9, lip = 1 + 0.25 * smooth(0.05, 0, t), beat = max(0, cos(t * turns * 8)) ** 2, rib = 0.018 * cos(t * turns * 40), spine = 0.34 * max(0, cos(b - 0.5)) ** 8 * beat, r = (0.62 * lip + rib + spine + extra) * g, c = 0.5 * g;
      const wide = c + cos(b) * r, y = 0.52 + 2.55 * (1 - g) + sin(b) * r * 1.05; return put(v3(cos(w) * wide, y, sin(w) * wide));
    };
    out.push(part(skin(18, 230, (b, t) => frame(t * 0.99, b)), (q, n, b, t) => ramp(shell, 0.05 + 0.3 * (0.5 + 0.5 * sin(b * 6 + 2.5 * noise(t * 50, b))) + 0.38 * smooth(0.2, 1, cos(b - 0.5)) + 0.3 * fine(q, 7)).multiplyScalar(0.45 + 0.55 * smooth(-1, 0.1, cos(b - 0.3)))));
    // barnacles on it and round its foot, weed, and the heap of sand it is sunk in (deep enough to reach the ground where that falls away, blights.js `sink`)
    const heap = (r) => -0.75 + 1.3 * smooth(1.6, 0.35, r);
    const barnacle = (at, dir, w) => out.push(part(stand(skin(14, 9, (a, v) => { const f = v < 0.6 ? v / 0.6 : 1, r = (v < 0.6 ? mix(1, 0.5, f ** 0.7) : mix(0.5, 0.12, (v - 0.6) / 0.4)) * (1 + 0.1 * cos(a * 7)), y = v < 0.6 ? f * 0.95 : 0.95 - (v - 0.6) * 1.5; return v3(cos(a) * r * w, y * w, sin(a) * r * w); }), at, dir), (q) => ramp(['#5a5866', '#cfc8bc', '#f6f0e4'], smooth(0, 1.1, q.distanceTo(at) / w) * 0.7 + 0.3 * fine(q, 14)).multiplyScalar(q.distanceTo(at) < w * 0.5 ? 0.35 : 1)));
    for (let k = 0; k < 16; k++) { const t = 0.05 + 0.5 * R(), b = -0.9 + 1.6 * R(), at = frame(t, b, -0.03), dir = frame(t, b, 0.4).sub(at); barnacle(at, dir, (0.1 + 0.11 * R()) * (0.5 + 0.5 * grow(t))); }
    for (let k = 0; k < 13; k++) { const a = R() * TAU, r = 0.75 + 0.4 * R(); barnacle(v3(cos(a) * r, heap(r) - 0.04, sin(a) * r), v3(cos(a) * 0.4, 1, sin(a) * 0.4), 0.12 + 0.13 * R()); }
    out.push(part(skin(48, 8, (a, v) => { const r = mix(1.6, 0.02, v) * (1 + 0.1 * noise(cos(a) * 2, 0, sin(a) * 2)); return v3(cos(a) * r, heap(r) + 0.05 * noise(cos(a) * r * 4, 2, sin(a) * r * 4), sin(a) * r); }), (q) => ramp(['#6e5a48', '#c0a684'], fine(q, 9))));
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU + R(), r = 0.8, l = 0.8 + 0.8 * R(), d = v3(cos(a), 0, sin(a)), P = [0, 0.3, 0.65, 1].map((u) => v3(d.x * (r + u * l * 0.9), 0.05 + 0.42 * sin(u * 2.7) * l, d.z * (r + u * l * 0.9)).add(v3(-d.z, 0, d.x).multiplyScalar(0.15 * sin(u * 5 + k))));
      out.push(part(tube(P, (u) => 0.13 * sin(min(1, u * 0.9 + 0.1) * PI) ** 0.6 + 0.01, { seg: 18, sides: 8, flat: 0.22, bump: (u) => 0.3 * sin(u * 24) }), (q) => ramp(['#241a22', '#7a4a3a'], fine(q, 7))));
    }
    return out;
  },
};

// Cut it up into the cells round SHARDS places spread over it, along ragged lines. A triangle on a line goes to both pieces, and the shader draws each piece's own
// side of it (aEdge.x below 0 is the other's). aShard: the piece's middle, and which hit it goes at; aEdge: how far this point is inside it, and a number of its own
function cut(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, n = P.count, R = dice(7), q = v3(0, 0, 0), at = [], far = new Float32Array(n).fill(Infinity); let next = (R() * n) | 0;
  for (let s = 0; s < SHARDS; s++) { at.push(v3(0, 0, 0).fromBufferAttribute(P, next)); let best = 0; for (let i = 0; i < n; i++) { const d = q.fromBufferAttribute(P, i).distanceTo(at[s]); if (d < far[i]) far[i] = d; if (far[i] > best) { best = far[i]; next = i; } } }
  // the high ones go first: its top is gone before it falls
  const order = at.map((a, i) => [a.y + 0.9 * R(), i]).sort((a, b) => b[0] - a[0]), goes = [], KEEP = [3, 7, 11], own = at.map(() => R()); order.forEach(([, i], k) => { const h = KEEP.findIndex((m) => k < m); goes[i] = h < 0 ? HITS - 1 : h; });
  const pos = [], nor = [], col = [], shard = [], edge = [], d = [0, 1, 2].map(() => new Float32Array(SHARDS)), near = [0, 0, 0], ALL = at.map((_, i) => i);
  for (let i = 0; i < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      q.fromBufferAttribute(P, i + k); const a = 0.13 * noise(q.x * 5, q.y * 5, q.z * 5), b = 0.13 * noise(q.x * 5 + 7, q.y * 5, q.z * 5); q.x += a; q.y += b; q.z += a - b; near[k] = 0;
      for (let s = 0; s < SHARDS; s++) { d[k][s] = q.distanceTo(at[s]); if (d[k][s] < d[k][near[k]]) near[k] = s; }
    }
    const whose = [...new Set(near)], rest = whose.length > 1 ? whose : ALL;      // (on a line, only its own pieces count: so each takes exactly what the other leaves)
    for (const s of whose) for (let k = 0; k < 3; k++) {
      let other = Infinity; for (const o of rest) if (o !== s) other = min(other, d[k][o]);
      pos.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k)); nor.push(N.getX(i + k), N.getY(i + k), N.getZ(i + k)); col.push(C.getX(i + k), C.getY(i + k), C.getZ(i + k));
      shard.push(at[s].x, at[s].y, at[s].z, goes[s]); edge.push(other - d[k][s], own[s]);
    }
  }
  const g = new THREE.BufferGeometry(), set = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('aShard', shard, 4); set('aEdge', edge, 2);
  return g;
}

const made = new Map();
// A land's Blight: { geo, mat, u }. u: what blights.js moves. uGone: seconds since each of the four hits (below 0: not yet)
export function blightLook(land) {
  if (made.has(land)) return made.get(land);
  const geo = cut(mergeGeometries((SHAPES[land] || SHAPES.jungle)()));
  const u = { uGone: { value: new THREE.Vector4(-1, -1, -1, -1) }, uCrack: { value: 0 }, uFlash: { value: 0 }, uWither: { value: 0 }, uPulse: { value: 0 }, uVeil: { value: 0 }, uGold: { value: new THREE.Color(LOOK.color('blight-gold', '#ff9a1e')) }, uGoldK: { value: LOOK.num('blight-gold-glow', 1.3) } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: land === 'shore' ? 0.28 : land === 'mire' ? 0.45 : 0.75 });
  standOut(mat, { base: LOOK.num('blight-body', 0.4), rim: LOOK.num('blight-rim', 0.5), corrupt: true });
  const lit = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    lit.call(this, sh, r); Object.assign(sh.uniforms, u); sh.uniforms.uCorruptK.value.w *= LOOK.num('blight-streak', 0.6); sh.uniforms.uOwn.value.set(0.12, 1, 1);      // (finer than on a bug, which is smaller; and its dark parts stay dark)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aShard; attribute vec2 aEdge; uniform vec4 uGone; uniform float uWither; varying vec3 vCut;
      mat3 tumble(vec3 a, float r) { float s = sin(r), c = cos(r); vec3 k = a * (1.0 - c); return mat3(k.x * a.x + c, k.x * a.y + a.z * s, k.x * a.z - a.y * s, k.y * a.x - a.z * s, k.y * a.y + c, k.y * a.z + a.x * s, k.z * a.x + a.y * s, k.z * a.y - a.x * s, k.z * a.z + c); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float own = aEdge.y, gone = aShard.w < 0.5 ? uGone.x : aShard.w < 1.5 ? uGone.y : aShard.w < 2.5 ? uGone.z : uGone.w, at = 0.0; mat3 spin = mat3(1.0);
      vec2 away = normalize(aShard.xz + vec2(0.01, 0.02)); float up = 5.0 + 6.0 * own, lands = (up + sqrt(up * up + 84.0 * max(0.0, aShard.y - 0.15))) / 42.0;   // (thrown up, down by 42 units/s2, and it lies where it lands)
      if (gone >= 0.0) { at = min(gone, lands); spin = tumble(normalize(vec3(-away.y, 0.6 * own - 0.3, away.x)), at * (5.0 + 9.0 * own)); objectNormal = spin * objectNormal; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vCut = vec3(aEdge.x, gone, own);
      if (gone >= 0.0) {
        float less = 1.0 - smoothstep(1.1 + 0.7 * own, 1.9 + 0.7 * own, gone);
        transformed = aShard.xyz + spin * (position - aShard.xyz) * less; transformed.xz += away * at * (2.6 + 3.4 * fract(own * 7.0)); transformed.y += up * at - 21.0 * at * at - (1.0 - less) * 0.25;
      }
      transformed.xz *= 1.0 - 0.35 * uWither;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut; uniform float uCrack, uFlash, uWither, uPulse, uVeil, uGoldK; uniform vec3 uGold;')
      .replace('#include <lights_physical_fragment>', `{
        if (uVeil > 0.01 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uVeil) discard;      // (thinned out while the jelly is behind it)
        if (uCrack > 0.0 && vCut.x < -0.004) discard;
        totalEmissiveRadiance *= 1.0 + uPulse;      // (its streaks flare on every heartbeat)
        float e = vCut.x, px = fwidth(e), wide = 0.015 + 0.13 * uCrack, off = step(0.0, vCut.y), cool = exp(-2.2 * max(0.0, vCut.y));
        float open = uCrack * (1.0 - smoothstep(wide * 0.35, wide + px, e)), near = uCrack * exp(-max(0.0, e) * 7.0) * 0.35;
        diffuseColor.rgb *= 1.0 - 0.9 * max(open, near) * (1.0 - 0.7 * off); totalEmissiveRadiance *= 1.0 - open;
        if (!gl_FrontFacing) { diffuseColor.rgb *= 0.3; totalEmissiveRadiance = vec3(0.0); near *= 0.5; open = open * 0.5 + uCrack * 0.5 * exp(-1.1 * length(vCorrupt - vec3(0.0, 0.35, 0.0))) * (1.0 - off); }      // (its inside, seen through a hole: lit by what it holds)
        totalEmissiveRadiance += uGold * uGoldK * (1.0 + 0.5 * uPulse) * (open + near) * mix(1.0, cool, off) * (1.0 - uWither) + (diffuseColor.rgb * 1.6 + 0.12) * uFlash * (1.0 - off);
        diffuseColor.rgb *= 1.0 - 0.75 * uWither; totalEmissiveRadiance *= 1.0 - 0.9 * uWither;
      }
      #include <lights_physical_fragment>`);
  };
  mat.customProgramCacheKey = () => key() + ':blight';
  const look = { geo, mat, u }; made.set(land, look);
  return look;
}
