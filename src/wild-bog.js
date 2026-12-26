// The new world's cosmetics from the Sourmere (act 2): the Barrowback, the Gloamwing, the Wickmother and the Underbell.
// What a piece is made of, and how to make one: wild-looks.js.
import * as THREE from 'three';
import { v3, dice, noise, mix, ramp, smooth, tube, blade, ball, sculpt, stand, paint } from './wild-looks.js';

const UP = v3(0, 1, 0), TAU = Math.PI * 2, { sin, cos, min, max, abs, exp, hypot, PI, sqrt } = Math;
// a smooth line through [at, value] points
const along = (T, s) => { let i = 1; while (i < T.length - 1 && s > T[i][0]) i++; const [a, b, c, d] = [T[max(0, i - 2)], T[i - 1], T[i], T[min(T.length - 1, i + 1)]], u = min(1, max(0, (s - b[0]) / (c[0] - b[0]))); return 0.5 * (2 * b[1] + (c[1] - a[1]) * u + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * u * u + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * u * u * u); };
// a skin of nu x nv patches: at(u, v) says where each point is; its front is its upper side
function sheet(nu, nv, at) {
  const pos = [], uv = [], index = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv);
    if (i && j) { const d = i * (nv + 1) + j, c = d - 1, b = d - nv - 1, a = b - 1; index.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  g.computeVertexNormals();
  const n = g.attributes.normal; let up = 0;
  for (let i = 0; i < n.count; i++) up += n.getY(i);
  if (up < 0) { g.setIndex(index.reverse()); g.computeVertexNormals(); }
  return g;
}
// many loose hairs or barbs, one triangle each: [root, tip, half its width (a vector), its normal]. uv: x root to tip, y its own number
function hairs(list) {
  const pos = [], nor = [], uv = [];
  list.forEach(([p, q, w, n], i) => { const own = (i * 0.618) % 1; pos.push(p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z, q.x, q.y, q.z); for (let k = 0; k < 3; k++) { nor.push(n.x, n.y, n.z); uv.push(k === 2 ? 1 : 0, own); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
// The way down over the bell from the crown: slope(s) = [r, y] after s units along its skin, whatever the species
function slopeOf(seat) {
  const T = [[0, 0, seat(0.001)]];
  for (let r = 0.004; r < 0.4; r += 0.004) { const [s, r0, y0] = T[T.length - 1], y = seat(r); if (y0 - y > 0.14) break; T.push([s + hypot(r - r0, y - y0), r, y]); }
  return (s) => { let i = 1; while (i < T.length - 1 && T[i][0] < s) i++; const a = T[i - 1], b = T[i], k = min(1.5, (s - a[0]) / (b[0] - a[0])); return [mix(a[1], b[1], k), mix(a[2], b[2], k)]; };
}

// The Gloamwing's own outline, in metres (gloamwing-model.js FORE and HIND)
const FORE = { lead: [[0, 0.02], [0.15, 0.036], [0.35, 0.06], [0.55, 0.077], [0.75, 0.084], [0.9, 0.077], [1, 0.06]], trail: [[0, -0.03], [0.15, -0.036], [0.35, -0.034], [0.55, -0.02], [0.75, 0.002], [0.9, 0.026], [1, 0.05]] };
const HIND = { z: [[0, 0.012], [0.15, -0.03], [0.3, -0.072], [0.45, -0.112], [0.6, -0.152], [0.75, -0.2], [0.9, -0.248], [1, -0.276]],
  inner: [[0, 0.006], [0.15, 0.007], [0.3, 0.012], [0.45, 0.034], [0.6, 0.07], [0.75, 0.084], [0.9, 0.094], [1, 0.105]], outer: [[0, 0.05], [0.15, 0.13], [0.3, 0.155], [0.45, 0.142], [0.6, 0.104], [0.75, 0.099], [0.9, 0.121], [1, 0.115]] };

export const hats = {
  // one pale moth at rest on the crown, its wings half open
  gloammoth: {
    name: 'Gloam moth',
    build({ add, seat }) {
      const K = 1.14, y0 = seat(0.045) + 0.02, z0 = 0.03, rnd = dice(11), arch = (z) => 0.012 - 1.75 * (z + 0.08) ** 2;   // K: how much bigger than life; arch: it lies over the crown, nose and tails down
      // where a point of a wing (x aside, z ahead, life size) is: raised from the root, never into the bell
      const lie = (x, z, hind, side) => {
        const a = abs(x), up = (hind ? 0.075 : 0.125) * (1 - exp(-a / 0.11)) - (hind ? 0.6 : 0.3) * a * a, tail = hind ? smooth(-0.13, -0.28, z) : 0;
        const y = y0 + K * (0.006 + up * (1 - 0.5 * tail) + arch(z) - 0.035 * tail + (hind ? -0.008 : 0.004) + 0.003 * sin(x * 60 + z * 30));
        return v3(x * side * K, max(y, seat(min(0.24, K * hypot(x, z))) + 0.016), z * K + z0);
      };
      const plum = '#3a1730', gold = '#e6c884';
      const breathe = (p) => 0.03 * smooth(0.02, 0.26, abs(p.x));
      for (const side of [1, -1]) for (const hind of [false, true]) {
        const nu = hind ? 32 : 26, nv = hind ? 10 : 12, rim = [];
        const flat = (u, v) => (hind ? [mix(along(HIND.inner, u), along(HIND.outer, u), v), along(HIND.z, u) - 0.012 * sin(PI * v) * smooth(0.5, 0, u)]
          : [0.006 + 0.229 * u - 0.004 * v * v * smooth(0.6, 1, u), mix(along(FORE.lead, u), along(FORE.trail, u), v)]);
        for (let i = 0; i <= 60; i++) { const f = i / 60; rim.push(flat(1, f), flat(f, 1)); if (!hind || f > 0.38) rim.push(flat(f, 0)); }
        if (!hind) rim.splice(0, rim.length, ...rim.filter(([x]) => x > 0.06));
        add(paint(sheet(nu, nv, (u, v) => lie(...flat(u, v), hind, side)), {
          color: (p, u, v) => {
            const [x, z] = flat(u, v), far = hypot(x, z); let d = 9;
            for (const q of rim) d = min(d, hypot(q[0] - x, q[1] - z));
            // cream at the root going to mint, hollowed between its veins, dusted; dark where the front wing lies over the back one
            const c = ramp(['#d9c49c', '#d3d3a6', '#a5c49c', '#84b59b', '#6aa394'], far / 0.23).clone();
            c.multiplyScalar((0.66 + 0.24 * cos(v * nv * PI) + 0.3 * noise(x * 80, z * 80, 3)) * (hind ? mix(0.4, 1, smooth(0.03, -0.055, z - 0.25 * x)) : 1));
            c.lerp(ramp(['#7d4a5c', '#7d4a5c'], 0), exp(-(((far - 0.08) / 0.006) ** 2)) * 0.5 + exp(-(((far - 0.15 - 0.006 * cos(v * 30)) / 0.007) ** 2)) * (hind ? 0.2 : 0.75));
            c.lerp(ramp([plum, '#5c2a45'], 0.5 + 0.5 * noise(x * 60, z * 60)), smooth(0.017, 0.007, d));
            return c.lerp(ramp([gold, gold], 0), 0.6 * smooth(0.003, 0.0005, d));
          },
          glow: (p, u) => 0.16 + 0.2 * exp(-(((hypot(p.x, p.z - z0) - 0.1) / 0.05) ** 2)), rim: 0.5, nacre: 0.1, lift: breathe, sway: (p) => (hind ? 0.014 * smooth(-0.13, -0.27, (p.z - z0) / K) : 0),
        }));
        // its eyespot: plum, gold, deep teal, and a slit of black
        const [cx, cz, r] = hind ? [0.09, -0.066, 0.025] : [0.145, 0.034, 0.0175];
        add(paint(sheet(5, 18, (u, v) => { const a = v * TAU, q = lie(cx + cos(a) * r * u, cz + sin(a) * r * u * 1.1, hind, side); q.y += 0.003; return q; }), {
          color: (p, u, v) => (u < 0.3 ? ramp(['#050308', '#050308'], 0) : ramp(['#0b3b40', '#2f9a92', gold, gold, plum], (u - 0.3) / 0.7)), glow: (p, u) => (u > 0.25 && u < 0.6 ? 0.9 : 0.15), beat: 0.35, rim: 0.2, lift: breathe }));
      }
      // its body: a fat furred trunk, lying along the crown
      const thick = [[-0.108, 0.004], [-0.098, 0.011], [-0.075, 0.0175], [-0.045, 0.0205], [-0.022, 0.0195], [0, 0.0245], [0.018, 0.023], [0.03, 0.0165], [0.036, 0.012]];
      const spine = (s) => v3(0, y0 + K * arch(s), s * K + z0), girth = (s) => along(thick, s) * K;
      add(paint(tube([-0.108, -0.085, -0.05, -0.02, 0.01, 0.036].map(spine), (u) => girth(mix(-0.108, 0.036, u)), { seg: 16, sides: 9 }), { color: (p, u) => ramp(['#8d7358', '#b59a78', '#cdb795'], u), rim: 0.3 }));
      const fur = [];
      for (let i = 0; i < 900; i++) {
        const s = i < 540 ? mix(-0.03, 0.036, rnd()) : mix(-0.104, -0.03, rnd()), a = rnd() * TAU, c = spine(s), n = v3(cos(a), sin(a), -0.15), r = girth(s) * 0.92, ruff = smooth(0.012, 0.032, s), len = (s > -0.03 ? 0.017 : 0.011) * (0.7 + 0.6 * rnd()) * (1 + 0.35 * ruff);
        const p = c.clone().add(v3(n.x * r, n.y * r, 0)), q = p.clone().add(v3(n.x * 0.45, n.y * 0.4, mix(-0.92, 0.3, ruff)).multiplyScalar(len));
        fur.push([p, q, v3(-n.y, n.x, 0).multiplyScalar(0.0021), n.normalize()]);
      }
      add(paint(hairs(fur), { color: (p, u, v) => { const s = (p.z - z0) / K, band = s < -0.034 ? smooth(0.3, 0.9, sin(s * 420)) * 0.6 : exp(-(((s - 0.03) / 0.007) ** 2)) * 0.85; return ramp(['#7c6248', '#cdb893', '#f3e6cc'], u * (0.6 + 0.4 * v)).lerp(ramp([plum, '#8a4a68'], u), band); }, rim: 0.4, glow: 0.05, sway: (p, u) => 0.0015 * u, phase: (p, u, v) => v * 9 }));
      // its head: eyes of black glass, and two feathers
      const hc = spine(0.044).add(v3(0, 0.002, 0));
      add(paint(ball(0.0125, 10, 8).translate(hc.x, hc.y, hc.z), { color: '#d8c6a6', rim: 0.3 }));
      for (const side of [1, -1]) {
        add(paint(ball(0.0085, 10, 8).translate(hc.x + side * 0.0098, hc.y + 0.001, hc.z + 0.005), { color: '#0a0710', rim: 1.6 }));
        const root = hc.clone().add(v3(side * 0.005, 0.01, 0.004)), pts = [root, root.clone().add(v3(side * 0.024, 0.04, 0.014)), root.clone().add(v3(side * 0.062, 0.066, 0.02)), root.clone().add(v3(side * 0.104, 0.068, 0.014))], curve = new THREE.CatmullRomCurve3(pts);
        const drift = (p) => 0.007 * smooth(0, 0.09, hypot(p.x - root.x, p.y - root.y)), barbs = [];
        add(paint(tube(curve, (u) => 0.0017 * (1 - 0.6 * u), { seg: 10, sides: 4 }), { color: gold, rim: 0.5, glow: 0.15, sway: drift, phase: side }));
        for (let i = 1; i < 26; i++) for (const s of [1, -1]) {
          const u = i / 26, p = curve.getPointAt(u), t = curve.getTangentAt(u), w = v3(-t.y, t.x, 0).multiplyScalar(s), L = 0.021 * sin(PI * (0.1 + 0.86 * u)) ** 0.7;
          barbs.push([p, p.clone().addScaledVector(w, L).addScaledVector(t, L * 0.55).add(v3(0, 0, 0.004)), t.clone().multiplyScalar(0.0012), v3(0, 0, 1)]);
        }
        add(paint(hairs(barbs), { color: (p, u) => ramp([gold, '#fbeec4'], u), rim: 0.3, glow: 0.18, sway: drift, phase: side }));
      }
    },
  },

  // dark wax grown on to the bell and run down over it; small cold flames that burn under water, and two that have gone out
  drownedcandles: {
    name: 'Drowned candles',
    build({ add, addClear, seat, toTop, faceTop }) {
      const rnd = dice(23), slope = slopeOf(seat), brow = faceTop - toTop + 0.012;
      // [way round (0 the front), out, tall, thick, lit]
      const list = [[0.35, 0.112, 0.045, 0.021, 1], [1.05, 0.125, 0.085, 0.024, 1], [1.75, 0.115, 0.055, 0.019, 0], [2.3, 0.128, 0.15, 0.025, 1], [2.75, 0.05, 0.11, 0.022, 1], [3.35, 0.135, 0.06, 0.02, 1], [4.05, 0.1, 0.2, 0.026, 1], [4.75, 0.13, 0.1, 0.022, 0], [5.4, 0.112, 0.07, 0.024, 1]];
      const wax = ['#0c0911', '#1d1422', '#30222f', '#4e3a46'];
      // the wax they stand in: a skin over the bell, and long runs down from it, each ending in a drop. off(a, s, k): k out from the bell, s down it
      const off = (a, s, k) => { const [r, y] = slope(s), [r1, y1] = slope(max(0, s - 0.008)), [r2, y2] = slope(s + 0.008), l = hypot(r2 - r1, y2 - y1) || 1, q = r + (y1 - y2) / l * k; return v3(sin(a) * q, y + (r2 - r1) / l * k, cos(a) * q); };
      const clear = (a, s) => { while (cos(a) > 0.1 && s > 0.1 && slope(s)[1] < brow) s -= 0.004; return s; };
      const N = 56, far = Array.from({ length: N + 1 }, (_, j) => { const a = (j % N) / N * TAU; return clear(a, 0.158 + 0.012 * sin(a * 3 + 1) + 0.012 * noise(sin(a) * 4, cos(a) * 4)); });
      add(paint(sheet(6, N, (u, v) => {
        const a = v * TAU, s1 = far[Math.round(v * N)], s = s1 * u ** 0.7, [r] = slope(s);
        return off(a, s, u > 0.99 ? -0.002 : 0.011 + 0.004 * smooth(0.06, 0.02, s1 - s) + 0.006 * (noise(cos(a) * r * 17, sin(a) * r * 17, 1) + smooth(0.07, 0, s)));
      }), { color: (p, u) => ramp(wax, 0.24 + 0.4 * u ** 3 + 0.2 * noise(p.x * 40, p.y * 40, p.z * 40)), rim: 0.8, nacre: 0.1, glow: 0.05 }));
      for (let i = 0; i < 10; i++) {
        const a0 = (i + 0.6 * rnd()) / 10 * TAU, long = i % 3 ? 0.17 + 0.035 * rnd() : 0.215 + 0.05 * rnd(), s1 = clear(a0, long), w = 0.0075 + 0.003 * rnd();
        add(paint(tube([0, 0.35, 0.7, 1].map((f) => off(a0 + 0.05 * sin(f * 3 + i), mix(0.115, s1, f), 0.004)), (u) => w * (0.9 - 0.3 * smooth(0, 0.7, u) + 0.55 * smooth(0.66, 0.88, u)) * (u > 0.95 ? 0.45 : 1), { seg: 8, sides: 6 }), { color: (p, u) => ramp(wax, 0.4 + 0.55 * u), rim: 1, nacre: 0.15, glow: 0.06 }));
      }
      for (const [i, [a, r, tall, w, lit]] of list.entries()) {
        const out = v3(sin(a), 0, cos(a)), foot = out.clone().multiplyScalar(r).setY(seat(r) - 0.006), lean = out.clone().multiplyScalar(0.12 + 0.25 * rnd()).add(v3((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3)).normalize();
        const head = foot.clone().addScaledVector(lean, tall), mid = foot.clone().lerp(head, 0.5).addScaledVector(out, 0.006 * (rnd() - 0.3)), own = i * 5.1;
        const lump = (u, v) => 0.1 * noise(cos(v * TAU) * 1.6 + own, sin(v * TAU) * 1.6, u * 5) + 0.13 * max(0, sin(v * TAU * 2 + own + u * 1.4)) ** 4 * (1 - 0.5 * u);
        const lightOf = (p) => (lit ? smooth(0.058, 0, head.distanceTo(p)) : 0);
        // the candle, its lip worn thin and lit through by its own flame
        add(paint(tube([foot, mid, head], (u) => w * (u > 0.97 ? 0.94 : 1.0) * (1 + 0.65 * exp(-u * tall / 0.016)) * (1 - 0.16 * u), { seg: 8, sides: 10, bump: lump }), {
          color: (p, u) => ramp(wax, 0.1 + 0.5 * u + 0.25 * noise(p.x * 60, p.y * 25, p.z * 60)).lerp(ramp(['#54262f', '#b87a56'], lightOf(p)), 0.9 * lightOf(p) ** 1.3), glow: (p) => 0.05 + 0.75 * lightOf(p) ** 3, beat: 0.18, phase: own, rim: 0.8, nacre: 0.1 }));
        // the pool in its top
        add(paint(stand(sheet(2, 10, (u, v) => { const b = v * TAU, q = w * 0.8 * u; return v3(cos(b) * q, -0.007 + 0.009 * u ** 3, sin(b) * q); }), head, lean), { color: (p, u) => (lit ? ramp(['#ffd9a0', '#d07a40', '#6a3a34'], u) : ramp(['#120d16', '#2c1f2c'], u)), glow: (p, u) => (lit ? 0.9 * (1 - u * 0.7) : 0.02), beat: 0.18, phase: own, rim: 0.4 }));
        // wax run down its side
        for (let k = 0; k < (tall > 0.08 ? 2 : 1); k++) {
          const b = own + k * 2.6, dir = v3(cos(b), 0, sin(b)), long = tall * (0.35 + 0.4 * rnd()), at = (d) => foot.clone().lerp(head, 1 - d / tall).addScaledVector(dir, w * 0.86 + 0.002);
          add(paint(tube([at(-0.001), at(long * 0.5), at(long)], (u) => 0.0032 + 0.0034 * smooth(0.6, 0.92, u) - 0.006 * smooth(0.95, 1, u), { seg: 6, sides: 5 }), { color: (p) => ramp(wax, 0.75).lerp(ramp(['#8a4632', '#8a4632'], 0), 0.8 * lightOf(p)), glow: (p) => 0.05 + 0.3 * lightOf(p) ** 2, rim: 0.9, nacre: 0.15 }));
        }
        // the wick, and the flame that stands on it
        const wick = head.clone().addScaledVector(lean, lit ? 0.007 : 0.011).add(v3(lit ? 0 : 0.004, 0, 0.002));
        add(paint(tube([head.clone().addScaledVector(lean, -0.008), head.clone(), wick], 0.0013, { seg: 3, sides: 4 }), { color: '#0a0708', glow: 0, rim: 0.5 }));
        const sway = (p) => 0.007 * smooth(0, 0.05, p.y - wick.y);
        if (lit) {
          const h = 0.042 + 0.012 * rnd() + tall * 0.05, fl = (k) => { const g = ball(1, 7, 7); sculpt(g, (q) => { const t = (q.y + 1) / 2; q.set(q.x * 0.0112 * k * (1 - 0.72 * t ** 1.5), t ** 1.15 * h * k, q.z * 0.0112 * k * (1 - 0.72 * t ** 1.5)); }); return g.translate(wick.x, wick.y - 0.004 * k, wick.z); };
          add(paint(fl(0.72), { color: (p) => ramp(['#4fb8b0', '#fff0c4', '#fff6dc', '#ffe3a0'], (p.y - wick.y) / h / 0.72), glow: 2.2, beat: 0.15, phase: own, sway }));
          addClear(paint(fl(1.35), { color: (p) => ramp(['#2f9a98', '#63cdb9', '#a8f0dc'], (p.y - wick.y) / h / 1.35), glow: 1.1, beat: 0.25, phase: own, sway, rim: 1.6, alpha: 0.3 }));
        } else {
          // what is left of a flame: a thread that will not quite go
          const up = Array.from({ length: 6 }, (_, k) => wick.clone().add(v3(0.008 * sin(k * 1.3 + own), k * 0.02, 0.007 * cos(k * 1.7 + own) - 0.007 * cos(own))));
          addClear(paint(tube(up, (u) => 0.0014 + 0.002 * u, { seg: 14, sides: 5 }), { color: '#8fb8b4', glow: 0.4, sway: (p) => 0.02 * smooth(0, 0.1, p.y - wick.y), phase: own, alpha: (p, u) => 0.42 * (1 - u) }));
        }
      }
    },
  },

  // thin pale mushrooms on black moss, lit under their caps
  ghostcaps: {
    name: 'Ghost caps',
    build({ add, addClear, seat, toTop, faceTop }) {
      const rnd = dice(31), slope = slopeOf(seat), brow = faceTop - toTop + 0.008;
      // [aside, ahead, tall, cap, leaning aside, leaning ahead]
      const list = [[-0.02, -0.02, 0.205, 0.056, -0.05, -0.035], [0.05, -0.045, 0.135, 0.043, 0.045, -0.04], [0.045, 0.035, 0.09, 0.034, 0.045, 0.02], [-0.075, 0.015, 0.115, 0.036, -0.06, 0.02], [-0.045, -0.085, 0.085, 0.038, -0.03, -0.065],
        [0.012, 0.062, 0.05, 0.022, 0.01, 0.022], [0.1, 0.0, 0.055, 0.023, 0.035, 0], [0.03, -0.11, 0.05, 0.026, 0.015, -0.035], [-0.105, -0.045, 0.045, 0.021, -0.03, -0.02], [-0.04, 0.06, 0.034, 0.014, -0.015, 0.012], [0.085, -0.075, 0.034, 0.015, 0.02, -0.012]];
      for (const [i, [x, z, tall, R, lx, lz]] of list.entries()) {
        const own = i * 2.4, y = seat(hypot(x, z)) + 0.004, foot = v3(x, y - 0.012, z), top = v3(x + lx, y + tall, z + lz), knee = v3(x + lx * 0.25 + 0.008 * sin(own), y + tall * 0.5, z + lz * 0.25 + 0.008 * cos(own));
        const curve = new THREE.CatmullRomCurve3([foot, knee, top]), dir = curve.getTangentAt(1).lerp(UP, 0.35).normalize(), far = 0.02 * tall / 0.2, sway = () => far, stem = (p) => far * smooth(0, 1, (p.y - y) / tall);
        add(paint(tube(curve, (u) => R * (0.075 + 0.05 * (1 - u) ** 3 + 0.03 * smooth(0.9, 1, u)), { seg: 9, sides: 5 }), { color: (p, u) => ramp(['#4a4438', '#a39c8e', '#e6dfcd', '#d8fff0'], u), glow: (p, u) => 0.06 + 0.5 * u ** 3, rim: 0.5, sway: stem, phase: own }));
        // gills: thin blades from the stem to the rim, lit
        const bend = 1.5 + 0.9 * ((i * 0.618) % 1), deep = R * (1.05 - 0.4 * ((i * 0.38) % 1)), n = R > 0.03 ? 18 : 12, gills = [], cap = (u) => deep * (1 - u ** bend) , open = 0.55;
        for (let k = 0; k < n; k++) { const a = k / n * TAU, o = v3(cos(a), 0, sin(a)), w = v3(-o.z, 0, o.x), at = (q, h) => o.clone().multiplyScalar(R * q).setY(h); gills.push([at(0.94, cap(0.95) - deep * open), at(0.1, cap(0.1) - deep * 0.5), v3(0, 0.0001, 0).addScaledVector(o, 0).add(v3(0, R * 0.12, 0)), w]); }
        add(paint(stand(hairs(gills), top, dir, own), { color: (p, u) => ramp(['#58b8a4', '#c9ffe9'], u), glow: (p, u) => 0.5 + 0.9 * u, beat: 0.35, phase: own, sway }));
        // the cap: a thin bell, seen through, its rim ragged and hung a little lower on one side
        addClear(paint(stand(sheet(R > 0.03 ? 6 : 5, R > 0.03 ? 26 : 15, (u, v) => { const a = v * TAU, q = R * u * (1 + 0.05 * u * sin(a * 3 + own) + 0.03 * u * sin(a * 7 + own * 2)); return v3(cos(a) * q, cap(u) - deep * 0.5 - R * 0.1 * u * u * sin(a + own) + deep * 0.12 * smooth(0.3, 0, u), sin(a) * q); }), top, dir, own), {
          color: (p, u, v) => ramp(['#6b5f4a', '#8f836a', '#9fb3a0', '#c8f0e2'], u).multiplyScalar(0.8 + 0.2 * cos(v * TAU * (R > 0.03 ? 13 : 7.5))), glow: (p, u) => 0.08 + 0.5 * u ** 5, rim: 0.7, nacre: 0.3, beat: 0.25, phase: own, sway, alpha: (p, u, v) => 0.95 - 0.35 * smooth(0.15, 0.75, u) + 0.3 * smooth(0.86, 1, u) - 0.08 * cos(v * TAU * (R > 0.03 ? 13 : 7.5)) }));
      }
      // the moss they stand in: a dark lumpy skin, ragged at its edge, and what stands up out of it
      const rag = (a) => 0.148 + 0.012 * sin(a * 2 + 1) + 0.006 * sin(a * 5) + 0.016 * noise(cos(a) * 9, sin(a) * 9) - 0.026 * smooth(0.3, 0.9, cos(a));
      const floor = (a, u) => { let edge = rag(a); while (cos(a) > 0.1 && edge > 0.08 && slope(edge)[1] < brow) edge -= 0.004; const s = edge * u, [r, y] = slope(s); return v3(sin(a) * r, y + (u > 0.99 ? 0 : 0.02 * (1 - u ** 4) + 0.013 * noise(sin(a) * r * 48, cos(a) * r * 48, 2) * (1 - u ** 6)), cos(a) * r); };
      const moss = ['#0b1409', '#1b2c12', '#3d5a22', '#6f8a3a'];
      const bed = sheet(7, 40, (u, v) => floor(v * TAU, u)), bn = bed.attributes.normal;
      for (let i = 0; i < bn.count; i++) { const a = (i % 41) / 40 * TAU, n = v3(sin(a) + 0.8 * (rnd() - 0.5), -0.5 + 0.6 * (rnd() - 0.5), cos(a) + 0.8 * (rnd() - 0.5)).normalize(); bn.setXYZ(i, n.x, n.y, n.z); }   // (turned from the light: it is the dark between the tufts, and never shines)
      add(paint(bed, { color: (p) => ramp(moss, 0.2 + 0.35 * noise(p.x * 70, p.y * 70, p.z * 70)), rim: 0.1, glow: 0.18 }));
      const tufts = [];
      for (let i = 0; i < 1350; i++) { const a = rnd() * TAU, u = i % 3 ? sqrt(rnd()) : 0.9 + 0.09 * rnd(), p = floor(a, min(0.98, u)), L = 0.008 + 0.012 * rnd(), t = rnd() * TAU, o = v3(sin(a) * (0.2 + u * 0.7) + 0.5 * cos(t), 1 - (i % 3 ? 0.5 : 1.3) * u, cos(a) * (0.2 + u * 0.7) + 0.5 * sin(t)).normalize(); tufts.push([p.addScaledVector(o, -0.003), p.clone().addScaledVector(o, L), v3(cos(t * 3), 0, sin(t * 3)).multiplyScalar(0.002), o.clone().add(v3(0.9 * (rnd() - 0.5), 0.3, 0.9 * (rnd() - 0.5))).normalize()]); }
      add(paint(hairs(tufts), { color: (p, u, v) => ramp(moss, 0.2 + u * (0.45 + 0.5 * v)), rim: 0.3, glow: (p, u) => 0.3 * u, sway: (p, u) => 0.003 * u, phase: (p, u, v) => v * 20 }));
    },
  },

  // a water lily, black at its edges, open round a pale light
  sourlily: {
    name: 'Night lily',
    build({ add, seat, toTop, faceTop }) {
      const rnd = dice(47), y = seat(0.05), brow = faceTop - toTop + 0.014;
      // [petals, long, wide, how they rise: out and up at a third, two thirds and the tip (parts of long), how lit at the root]
      const rings = [[8, 0.205, 0.040, [[0.35, 0.05], [0.72, 0.13], [1, 0.2]], 0.1], [8, 0.18, 0.036, [[0.32, 0.16], [0.66, 0.36], [0.88, 0.58]], 0.25], [7, 0.145, 0.03, [[0.34, 0.24], [0.66, 0.56], [0.84, 0.86]], 0.5], [5, 0.098, 0.02, [[0.36, 0.3], [0.6, 0.64], [0.7, 0.98]], 0.9]];
      rings.forEach(([n, long, wide, way, lit], ring) => {
        const hang = [0.85, 0.5, 0.2, 0][ring];   // the outer ones lie down over the bell
        for (let i = 0; i < n; i++) {
          const a = (i + ring * 0.5) / n * TAU + (rnd() - 0.5) * 0.2, L = long * (0.9 + 0.2 * rnd()) * (ring < 2 ? 1 - 0.2 * smooth(0.3, 0.9, cos(a)) : 1), out = v3(sin(a), 0, cos(a)), side = v3(out.z, 0, -out.x), skew = (rnd() - 0.5) * 0.03, y0 = y + 0.004 + ring * 0.006;
          const at = (o, h, s = 0) => { const p = out.clone().multiplyScalar(0.012 + o * L).addScaledVector(side, s); p.y = max(y0 + h * L + hang * (seat(min(0.22, hypot(p.x, p.z))) - y), seat(min(0.24, hypot(p.x, p.z))) + 0.012 + ring * 0.004, cos(a) > 0 ? min(y0, brow) : -9); return p; };   // (clear of the eyes)
          const face = (u) => v3(-out.x * (0.2 + ring * 0.35), 1, -out.z * (0.2 + ring * 0.35));
          add(paint(blade([at(0, 0), at(...way[0], skew * 0.4), at(...way[1], skew), at(...way[2], skew * 1.4)], (u) => wide * sin(PI * min(1, 0.14 + 0.86 * u)) ** 0.75 * (1 - 0.15 * u) + 0.0004, { seg: 11, across: 6, face, fold: 0.1, curl: 0.42, wave: [2, 0.0025] }), {
            color: (p, u, v) => {
              const e = abs(v * 2 - 1), vein = 0.5 + 0.5 * cos(v * TAU * 3);
              return ramp([ring > 1 ? '#f3dcec' : '#b58ac4', '#7e4a7c', '#542a63', '#210f2d', '#0b0612'], u * 0.75 + 0.3 * e * e).multiplyScalar(0.75 + 0.35 * vein);
            },
            glow: (p, u) => 0.2 + (0.25 + lit) * smooth(0.5, 0, u) ** 2, nacre: 0.35, rim: 1.1, sway: (p, u) => 0.007 * u * u * (ring + 1) * 0.5, phase: a * 0.6 }));
        }
      });
      // its heart: a pale cushion, and stamens leaning in round it
      const c = v3(0, y + 0.02, 0);
      add(paint(sculpt(ball(0.025, 14, 8), (q) => { q.y *= 0.7; q.multiplyScalar(1 + 0.1 * sin(Math.atan2(q.z, q.x) * 7)); }).translate(c.x, c.y, c.z), { color: (p) => ramp(['#e3b8ee', '#fff3d8'], (p.y - y - 0.01) / 0.025), glow: 1.5, beat: 0.4 }));
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4, o = v3(sin(a), 0, cos(a)), R = 0.016 + 0.02 * ((i * 0.618) % 1), h = 0.035 + 0.03 * rnd(), tip = o.clone().multiplyScalar(R * 1.15 + 0.004).add(v3(0, y + 0.02 + h, 0));
        const sway = (p) => 0.006 * smooth(0, 0.06, p.y - y - 0.02);
        add(paint(tube([o.clone().multiplyScalar(R * 0.75).add(v3(0, y + 0.018, 0)), o.clone().multiplyScalar(R * 1.4).add(v3(0, y + 0.02 + h * 0.55, 0)), tip], (u) => 0.0011 + 0.0022 * smooth(0.72, 0.9, u) - 0.0028 * smooth(0.93, 1, u), { seg: 7, sides: 4 }), { color: (p, u) => ramp(['#c89ad8', '#f0d8e8', '#fff0c0'], u), glow: (p, u) => 0.5 + 1.5 * smooth(0.7, 0.9, u), beat: 0.3, phase: a, sway }));
      }
    },
  },
};

// --- Patterns: painted on the bell's skin (256 x 128, x round it, y 0 the crown) ---
// a point `a` aside and `b` down from (x, y), with x widened toward the crown so that what is drawn keeps its shape there
const spread = (y) => 0.66 / sin(PI / 2 * min(1, max(5, y) / 100));
export const patterns = {
  // small pale jellies of light going slowly round inside the bell, near and far: the ones the Underbell keeps
  kept: {
    name: 'The Kept', drift: 0.006,
    paint(g, w, h, c) {
      const rnd = dice(91), deep = c.mix(c.base, '#03040b', 0.88), pale = '#c9d6f2';
      const bg = g.createLinearGradient(0, 0, 0, 115); bg.addColorStop(0, c.mix(c.base, '#0a0b1c', 0.62)); bg.addColorStop(0.45, deep); bg.addColorStop(0.8, '#020309'); bg.addColorStop(1, c.mix(c.base, '#070714', 0.7));
      g.fillStyle = bg; g.fillRect(0, 0, w, 115);
      g.lineCap = g.lineJoin = 'round';
      // one of them: middle of its bell (x, y), size r, leaning, how near (1 bright and sharp, 0 a smear far off)
      const jelly = (x, y, r, lean, near, own) => {
        const light = c.mix(pale, c.acc, 0.12 + 0.3 * own), cs = cos(lean), sn = sin(lean), fat = 0.92 + 0.3 * own, tall = 1.15 - 0.35 * own;
        for (const dx of [-w, 0, w]) {
          if (x + dx < -70 || x + dx > w + 70) continue;
          const at = (a, b) => { const p = a * cs - b * sn, q = a * sn + b * cs, Y = max(1, y + q * r); return [x + dx + p * r * spread(Y), Y]; };
          const line = (pts, wide, a, col = light) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(...p))); g.stroke(); };
          const shape = (pts, a, fill) => { g.globalAlpha = a; g.fillStyle = fill; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(...p))); g.closePath(); g.fill(); };
          // the light it gives the water
          g.globalCompositeOperation = 'lighter';
          const [mx, my] = at(0, 0.1), k = spread(my); g.save(); g.translate(mx, my); g.scale(k, 1); const halo = g.createRadialGradient(0, 0, 0, 0, 0, r * 3); halo.addColorStop(0, light); halo.addColorStop(0.3, c.mix(light, '#000000', 0.62)); halo.addColorStop(1, '#000000'); g.globalAlpha = 0.16 + 0.3 * near; g.fillStyle = halo; g.beginPath(); g.arc(0, 0, r * 3, 0, 7); g.fill(); g.restore();
          // arms: long threads, fading as they trail
          const n = near > 0.5 ? 9 : 6, long = 2.3 + 1.5 * own;
          for (let i = 0; i < n; i++) {
            const f = i / (n - 1) * 2 - 1, L = long * (0.65 + 0.5 * ((i * 0.618 + own) % 1)), pt = (t) => [f * fat * (0.86 - 0.25 * t) + 0.24 * sin(t * 4.2 + own * 9 + i * 0.5) * t + 0.5 * t * t * sin(own * 20), 0.42 + t * L];
            for (let j = 0; j < 6; j++) line([pt(j / 6), pt((j + 0.5) / 6), pt((j + 1) / 6)], r * mix(0.06, 0.022, j / 6), (0.3 + 0.55 * near) * (1 - j / 6.3) ** 1.3);
          }
          // the frilled arms in the middle
          for (const o of [-0.22, 0.2]) for (let j = 0; j < 7; j++) { const pt = (t) => [o * (1 + t) + 0.13 * sin(t * 9 + own * 12 + o * 9) + 0.4 * t * t * sin(own * 20), 0.3 + t * long * 0.62]; line([pt(j / 7), pt((j + 1) / 7)], r * mix(0.24, 0.05, j / 7), (0.12 + 0.3 * near) * (1 - j / 7.5)); }
          g.globalCompositeOperation = 'source-over';
          // its bell: clear, brightest along its edge
          const dome = [], hem = [], lobes = 7;
          for (let i = 0; i <= 28; i++) { const t = i / 28 * PI, q = sin(t) ** 0.8; dome.push([-cos(t) * fat * (1 - 0.06 * q), 0.45 - q * tall * 1.12]); }
          for (let i = 28; i >= 0; i--) { const f = i / 28 * 2 - 1; hem.push([f * fat, 0.45 + 0.1 * sqrt(max(0, 1 - f * f)) + 0.055 * abs(sin((f + 1) / 2 * PI * lobes))]); }
          const all = [...dome, ...hem];
          shape(all, 0.35 + 0.25 * near, deep);
          g.globalCompositeOperation = 'lighter';
          const [cx, cy] = at(0, 0.3), glass = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.25 * max(1, spread(cy))); glass.addColorStop(0, light); glass.addColorStop(0.45, c.mix(light, '#000000', 0.8)); glass.addColorStop(0.72, c.mix(light, '#000000', 0.55)); glass.addColorStop(1, light);
          shape(all, 0.3 + 0.5 * near, glass);
          if (near > 0.3) for (let i = 1; i < 8; i++) { const f = i / 8 * 2 - 1; line(Array.from({ length: 7 }, (_, j) => { const t = j / 6; return [f * fat * sin(t * PI / 2) ** 0.8, 0.45 - tall * 1.08 + tall * 1.12 * (1 - cos(t * PI / 2))]; }), r * 0.03, 0.22 * near); }
          line(hem, r * 0.14, 0.12 + 0.12 * near); line(hem, r * 0.045, 0.25 + 0.5 * near); line(dome, r * 0.2, 0.12 + 0.1 * near); line(dome, r * 0.05, 0.2 + 0.6 * near);
          // the four rings of its heart, still lit
          for (const [a, b] of [[-0.3, -0.12], [0.02, -0.24], [0.33, -0.1], [0.03, 0.04]]) { const ring = Array.from({ length: 11 }, (_, i) => { const t = 0.6 + i / 10 * 5; return [a * fat + 0.15 * cos(t), b + 0.1 * sin(t)]; }); line(ring, r * 0.055, 0.25 + 0.7 * near, c.mix(c.acc, '#ffffff', 0.35)); }
          g.globalCompositeOperation = 'source-over';
        }
        g.globalAlpha = 1;
      };
      // dust in the water, then the far ones, the middle ones, and the few that have come close
      for (let i = 0; i < 90; i++) { const x = rnd() * w, y = 8 + rnd() * 104, q = 0.3 + 0.5 * rnd() ** 3; g.globalAlpha = 0.15 + 0.4 * rnd(); g.fillStyle = pale; g.beginPath(); g.ellipse(x, y, q * spread(y), q, 0, 0, 7); g.fill(); }
      const far = [[20, 60], [52, 86], [83, 47], [107, 93], [150, 88], [172, 40], [197, 92], [232, 52], [134, 22], [246, 95], [92, 100], [150, 46]], mid = [[40, 40], [62, 74], [153, 78], [214, 64], [8, 88], [160, 26]], close = [[114, 50, 17, 0.28], [184, 56, 14, -0.35], [246, 34, 11.5, 0.2], [76, 36, 10.5, -0.25]];
      for (const [x, y] of far) jelly(x, y, 3 + 1.6 * rnd(), (rnd() - 0.5) * 1.6, 0.02 + 0.12 * rnd(), rnd());
      for (const [x, y] of mid) jelly(x, y, 6 + 1.6 * rnd(), (rnd() - 0.5) * 1.3, 0.4 + 0.15 * rnd(), rnd());
      for (const [x, y, r, lean] of close) jelly(x, y, r, lean, 1, rnd());
    },
  },

  // the Gloamwing's wing laid round the bell, in the jelly's own colours
  mothwing: {
    name: 'Moth wing',
    paint(g, w, h, c) {
      const rnd = dice(17);
      const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), dark = c.mix(c.base, '#0b0512', 0.88), pale = c.mix(c.acc, '#fff4dc', 0.5);
      // root to edge: fur, then the wing's own field, then the dusk toward its margin
      const field = [[0, c.mix(pale, c.base, 0.25)], [16, c.mix(c.acc, c.base, 0.5)], [34, c.mix(c.base, dark, 0.28)], [62, c.mix(c.mix(c.base, c.acc, 0.3), dark, 0.55)], [88, c.mix(c.base, dark, 0.8)], [115, c.mix(c.base, dark, 0.6)]].map(([y, col]) => [y, rgb(col)]);
      const D = rgb(dark), P = rgb(pale), veins = 20, W = 384, H = 172, soft = document.createElement('canvas'); soft.width = W; soft.height = H;
      const sg = soft.getContext('2d', { willReadFrequently: true }), im = sg.createImageData(W, H), px = im.data;
      for (let i = 0; i < W; i++) {
        const a = i / W * TAU, ca = cos(a) * 4, sa = sin(a) * 4, q = i / W * veins, cell = abs(q - Math.floor(q) - 0.5) * 2, dip = 5 * cos(a * 2) + 2.6 * (1 - cell * cell), vein = cell ** 14;
        for (let j = 0, f = 0; j < H; j++) {
          const y = j / H * 115, n = noise(ca, sa, y * 0.07), Y = y + dip + 4 * n, line = (at, wide) => exp(-(((Y - at) / wide) ** 2));
          while (f < field.length - 2 && y > field[f + 1][0]) f++;
          const t = (y - field[f][0]) / (field[f + 1][0] - field[f][0]), A = field[f][1], B = field[f + 1][1];
          const night = min(1, 0.85 * line(31, 2.6) + 0.5 * line(39, 1.2) + 0.9 * line(90, 3) + 0.9 * smooth(94, 101, Y) * smooth(112, 109, y + dip * 0.5) + 0.5 * vein * smooth(8, 30, y)), lit = min(1, 0.55 * line(34.5, 1.1) + 0.65 * line(86, 0.9) + 0.6 * smooth(109, 112, y + dip * 0.5) + 0.25 * vein * smooth(70, 92, Y));
          const shade = 0.82 + 0.3 * n - 0.25 * cell ** 3;
          for (let k = 0; k < 3; k++) px[(j * W + i) * 4 + k] = mix(mix((A[k] + (B[k] - A[k]) * t) * shade, D[k], night), P[k], lit);
          px[(j * W + i) * 4 + 3] = 255;
        }
      }
      sg.putImageData(im, 0, 0);
      g.drawImage(soft, 0, 0, w, 115);
      // its eyespots, the great pair toward the back
      for (const [x, y, r, turn] of [[96, 63, 19.5, 0.25], [160, 63, 19.5, -0.25], [46, 77, 9.5, 0.3], [210, 77, 9.5, -0.3]]) for (const dx of [-w, 0, w]) {
        if (abs(x + dx - w / 2) > w / 2 + 30) continue;
        g.save(); g.translate(x + dx, y); g.scale(spread(y) * 0.92, 1); g.rotate(turn);
        const disc = (k, fill, ox = 0, oy = 0, sx = 1) => { g.fillStyle = fill; g.beginPath(); g.ellipse(ox * r, oy * r, r * k * sx, r * k, 0, 0, TAU); g.fill(); };
        // dusk round it, a thin pale ring, a band of the arms' colour, and a dark well with a crescent of light in its upper edge
        const wash = g.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.7); wash.addColorStop(0, dark); wash.addColorStop(1, dark + '00');
        const well = g.createRadialGradient(0, r * 0.3, 0, 0, r * 0.1, r * 0.72); well.addColorStop(0, '#030106'); well.addColorStop(0.6, dark); well.addColorStop(1, c.mix(c.rim, dark, 0.6));
        disc(1.7, wash); disc(0.98, c.mix(pale, dark, 0.12)); disc(0.89, dark); disc(0.83, c.mix(c.acc, dark, 0.45), 0, 0.02); disc(0.72, well, 0, 0.04);
        const moon = (k, a, col) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(0, r * 0.04, r * 0.66, PI * 1.02, PI * 1.98); g.ellipse(0, r * 0.04 - r * 0.13, r * 0.65, r * (0.53 - k), 0, PI * 1.98, PI * 1.02, true); g.fill(); g.globalAlpha = 1; };
        moon(0.5, 0.22, c.mix(c.rim, c.base, 0.5)); moon(0.3, 0.55, c.rim); moon(0.13, 1, c.mix(c.rim, '#ffffff', 0.45));
        g.restore();
      }
      // and its scales, row over row, each a little lighter or darker than what lies under it
      const tile = document.createElement('canvas'), tw = 32; tile.width = tw * 4; tile.height = 460;
      const tg = tile.getContext('2d', { willReadFrequently: true }); tg.scale(4, 4);
      for (let j = 0; j < 64; j++) { const y = 1.8 * j, n = max(4, Math.round(38 * 0.66 / spread(y))), wide = tw / n; for (let i = 0; i <= n; i++) { const k = i % n === 0 && j % 2 ? 0.6 : rnd(); tg.fillStyle = k > 0.75 ? '#ffffff18' : k > 0.5 ? '#ffffff0a' : k > 0.25 ? '#0000001c' : '#00000034'; tg.fillRect((i - (j % 2) * 0.5) * wide, y, wide * 0.82, 1.4); tg.fillRect((i - (j % 2) * 0.5 + 0.18) * wide, y + 1.4, wide * 0.46, 0.4); } }
      for (let x = 0; x < w; x += tw) g.drawImage(tile, x, 0, tw, 115);
      g.globalAlpha = 1;
    },
  },
};
