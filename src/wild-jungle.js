// The new world's cosmetics from the jungle (act 1): the Veilcrane, the Lampback, the Loomwalker and the Tanglecrown.
// What a piece is made of, and how to make one: wild-looks.js.
import * as THREE from 'three';
import { v3, dice, noise, mix, ramp, smooth, tube, blade, ball, sculpt, stand, paint } from './wild-looks.js';

const { sin, cos, PI, max, min, abs } = Math, TAU = PI * 2;
const round = (a, r, y = 0) => v3(sin(a) * r, y, cos(a) * r);   // a point round the crown: a 0 is over the face, PI the back
// a flat disc facing `dir`, brightest in the middle (u 0 there, 1 at its edge): light caught in a skin
const disc = (r, at, dir, n = 12) => {
  const g = new THREE.CircleGeometry(r, n), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, i ? 1 : 0);
  g.rotateX(-PI / 2);
  return stand(g, at, dir);
};
// many slivers in one shape (barbs, moss, down): each [foot, half its width there (a vector), tip, how far along the whole it is, elbow].
// uv: x is that share, y 0 at its foot to 1 at its tip
const slivers = (list) => {
  const pos = [], uv = [], put = (p, u, k) => { pos.push(p.x, p.y, p.z); uv.push(u, k); };
  for (const [foot, b, tip, u = 0, elbow] of list) {
    const A = foot.clone().sub(b), B = foot.clone().add(b);
    if (elbow) {
      const C = elbow.clone().addScaledVector(b, -0.7), D = elbow.clone().addScaledVector(b, 0.7);
      put(A, u, 0); put(C, u, 0.6); put(B, u, 0); put(B, u, 0); put(C, u, 0.6); put(D, u, 0.6); put(D, u, 0.6); put(C, u, 0.6); put(tip, u, 1);
    } else { put(A, u, 0); put(tip, u, 1); put(B, u, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};
// the same curve with more of its points where at (0 to 1, both ways) crowds them: for a curl that tightens
const crowd = (curve, at) => Object.assign(Object.create(curve), { getPointAt: (t, o) => curve.getPointAt(at(t), o), getTangentAt: (t, o) => curve.getTangentAt(at(t), o) });

export const hats = {
  // young ferns round the crown, still curled, a grain of light in the heart of each
  fernring: {
    name: 'Fern ring',
    build({ add, addClear, seat }) {
      const rnd = dice(11), rc = 0.108, y = seat(rc), t = v3(0, 0, 0), b = v3(0, 0, 0);
      // [where round the crown, how tall, how big its curl, which way it curls: 0 in over the crown, 1 along the ring]
      for (const [a, tall, big, turn] of [[0.3, 0.085, 0.031, 0.8], [1.15, 0.165, 0.049, -0.9], [2.0, 0.08, 0.03, 0.7], [2.75, 0.2, 0.058, 1.0], [3.75, 0.105, 0.041, -0.8], [4.5, 0.18, 0.05, 0.9], [5.45, 0.125, 0.043, -1.0], [0.8, 0.028, 0.016, 0.5], [3.25, 0.035, 0.018, -0.6], [5.0, 0.03, 0.015, 0.9]]) {
        const baby = big < 0.02, out = round(a, 1), side = v3(out.z, 0, -out.x), h = out.clone().multiplyScalar(-cos(turn * 1.3)).addScaledVector(side, sin(turn * 1.3)), flat = v3(-h.z, 0, h.x);
        const foot = round(a, rc, y - 0.012), top = round(a, rc + 0.012 + tall * 0.16, y + tall).addScaledVector(h, -big * 0.7), heart = top.clone().addScaledVector(h, big);
        const pts = [foot, foot.clone().lerp(top, 0.5).addScaledVector(h, -big * 0.35)];
        for (let j = 0; j <= 18; j++) { const f = j / 18, th = PI - f * PI * 3.9, r = big * (1 - f * 0.84) ** 1.05; pts.push(heart.clone().addScaledVector(h, cos(th) * r).add(v3(0, sin(th) * r * 1.08, 0)).addScaledVector(flat, f * big * 0.2)); }
        const curve = new THREE.CatmullRomCurve3(pts), sway = (p) => 0.02 * smooth(0, 0.22, p.y - y), phase = a * 2.3;
        add(paint(tube(crowd(curve, (k) => 1 - (1 - k) ** 1.5), (k) => mix(0.0115, 0.0026, 1 - (1 - k) ** 1.5) * (0.55 + big * 11), { seg: baby ? 20 : 40, sides: baby ? 4 : 5 }), {
          color: (p, k, v) => ramp(['#080f0d', '#173026', '#2d6a4c', '#6fbf82', '#d2f7bd'], k ** 1.25 * (0.88 + 0.12 * cos(v * TAU))), rim: 1.2, glow: (p, k) => 0.06 + 0.25 * k + 0.4 * smooth(0.6, 1, k) ** 2, sway, phase }));
        // leaflets, two by two, still folded: long on the stem, only teeth on the curl
        const leaves = [];
        if (!baby) for (let j = 0; j < 24; j++) for (const s of [-1, 1]) {
          const u = 0.07 + j * 0.029; curve.getPointAt(u, b); curve.getTangentAt(u, t);
          const L = (0.006 + (0.02 + big * 0.42) * sin(PI * min(1, 0.22 + j / 24)) ** 1.3) * (0.85 + rnd() * 0.3), back = b.clone().sub(heart).normalize();
          leaves.push([b.clone(), t.clone().multiplyScalar(L * 0.13), b.clone().addScaledVector(flat, s * L * 0.8).addScaledVector(t, L * 0.62).addScaledVector(back, L * 0.05), u, b.clone().addScaledVector(flat, s * L * 0.55).addScaledVector(t, L * 0.16).addScaledVector(back, L * 0.26)]);
        }
        if (!baby) add(paint(slivers(leaves), { color: (p, u, k) => ramp(['#10261c', '#27583e', '#62ab72', '#cdf2b4'], u * 0.75 + k * 0.42 - 0.05), rim: 0.4, glow: (p, u, k) => 0.06 + 0.12 * k + k * u * 0.4, sway, phase }));
        const eye = pts[pts.length - 1];
        add(paint(ball(big * 0.16, 7, 5).translate(eye.x, eye.y, eye.z), { color: '#e6ffd8', glow: 1.7, beat: 0.6, sway, phase }));
        addClear(paint(disc(big * 0.8, heart, flat), { color: '#8fe6b0', glow: 0.9, beat: 0.5, sway, phase, alpha: (p, u) => 0.5 * (1 - u) + 0.03 }));
      }
      // a dark mossy root they all stand on, knotted, never quite a circle
      const at = (a) => { const r = rc + 0.006 * sin(a * 3 + 1); return round(a, r, seat(r) - 0.001 + 0.004 * sin(a * 2)); };
      add(paint(tube(new THREE.CatmullRomCurve3(Array.from({ length: 22 }, (_, i) => at((i / 22) * TAU)), true), 0.013, { seg: 44, sides: 5, bump: (u, v) => 0.4 * noise(cos(u * TAU) * 9, sin(u * TAU) * 9, v * 3) }), {
        color: (p) => ramp(['#060a08', '#101a12', '#233a24'], 0.5 + 0.6 * noise(p.x * 60, p.y * 60, p.z * 60)), rim: 0.3, glow: 0.02 }));
      add(paint(slivers(Array.from({ length: 330 }, () => {
        const a = rnd() * TAU, q = -0.7 + rnd() * 3.6, d = round(a, cos(q), sin(q)), f = at(a).addScaledVector(d, 0.011), L = 0.007 + rnd() ** 2 * 0.017;
        return [f, round(a + PI / 2, 0.0021), f.clone().addScaledVector(d, L).add(v3((rnd() - 0.5) * 0.012, L * 0.35, (rnd() - 0.5) * 0.012)), rnd()];
      })), { color: (p, u, k) => ramp(['#0c1710', '#1f3b22', '#4c7a3e', '#a9cf7a'], k * 0.6 + u * 0.4), glow: 0.12, rim: 0.2 }));
    },
  },

  // the Lampback's buds: papery skins, lit from inside, bowing on long stems out of the dark leaves it wears. One is opening
  lanternbuds: {
    name: 'Lantern buds',
    build({ add, addClear, seat, faceTop, toTop }) {
      const rnd = dice(4), y0 = seat(0.03), low = faceTop - toTop;
      // [where round, how high it arches, how far out it hangs, how big]
      const buds = [[0.85, 0.12, 0.17, 0.034], [1.9, 0.21, 0.17, 0.046], [2.95, 0.125, 0.2, 0.039], [4.0, 0.255, 0.14, 0.051], [5.2, 0.16, 0.185, 0.041]];
      buds.forEach(([a, high, reach, r], n) => {
        const phase = n * 1.9, open = n === 3, foot = round(a + 0.6, 0.03, y0 - 0.01), neck = round(a, reach * 0.86, max(y0 + high, low + r * 4)), hang = round(a, reach, neck.y - r * 0.7);
        const sway = (p, u) => 0.022 * u * u;
        add(paint(tube([foot, round(a + 0.42, reach * 0.26, y0 + high * 0.42), round(a + 0.16, reach * 0.52, neck.y - high * 0.1), neck, hang], (u) => mix(0.0062, 0.0024, u), { seg: 18, sides: 5 }), {
          color: (p, u) => ramp(['#081312', '#14302c', '#3a3a34', '#6d4a3a'], u), rim: 0.6, glow: 0.04, sway, phase }));
        const dir = round(a, 0.42, -1).normalize(), tall = r * 2.3, mid = hang.clone().addScaledVector(dir, tall * 0.42), s = 0.022;
        // the ember in it
        add(paint(stand(ball(r * 0.12, 7, 5).scale(1, 1.6, 1), mid, dir), { color: open ? '#ffc070' : '#ff9a3c', glow: 2.4, beat: 0.45, sway: s, phase }));
        addClear(paint(stand(ball(r * 0.62, 10, 7).scale(1, 1.35, 1), mid, dir), { color: '#ffa648', glow: 0.9, beat: 0.45, alpha: 0.3, sway: s, phase }));
        if (open) {   // its skin has split into petals, and curls back
          for (let j = 0; j < 6; j++) {
            const q = (j / 6) * TAU + 0.2, l = (0.9 + rnd() * 0.3), P = (w, d) => { const v = v3(cos(q) * w * r, d * tall, sin(q) * w * r); return v; };
            const g = blade([P(0.2, -0.02), P(0.95, 0.2), P(1.0, 0.55), P(0.82 * l, 0.9), P(1.15 * l, 1.2)], (u) => r * 0.66 * sin(PI * min(1, 0.2 + u * 0.8)) ** 0.7, { seg: 9, across: 4, face: v3(-cos(q), 0.2, -sin(q)), curl: 0.3 });
            add(paint(stand(g, hang, dir), { color: (p, u, v) => ramp(['#a03c1c', '#ff9a40', '#d8662a', '#6a2230', '#2a1026'], u * 0.98 + (abs(v - 0.5) < 0.1 ? 0.2 : 0)), glow: (p, u) => 0.55 * sin(PI * min(1, u * 1.2)), beat: 0.3, rim: 0.9, sway: s, phase }));
          }
        } else addClear(paint(stand(sculpt(ball(1, 24, 12), (p) => {   // a drop with six ribs, ending in a wisp
          const t = (1 - p.y) / 2, q = Math.atan2(p.z, p.x), w = sin(PI * min(1, t * 0.94 + 0.03)) ** 0.7 * (1.05 - 0.45 * t) * (1 + 0.1 * cos(q * 6)) * (1 + 0.08 * noise(p.x * 3 + n, p.y * 3, p.z * 3));
          p.set(cos(q) * w * r, (t + 0.18 * smooth(0.8, 1, t)) * tall, sin(q) * w * r);
        }), hang, dir), {
          color: (p, u, v) => ramp(['#1c0c1e', '#4a1828', '#a03c1c', '#e87e2c', '#ffae58'], (0.1 + 0.9 * sin(PI * min(1, v * 1.02)) ** 2.4) * (abs(cos(u * PI * 6)) > 0.8 ? 0.42 : 1 - 0.3 * abs(noise(p.x * 90, p.y * 90, p.z * 90)))),
          glow: (p, u, v) => 0.75 * sin(PI * min(1, v * 1.15)) ** 4, beat: 0.35, rim: 0.9, alpha: (p, u, v) => (abs(cos(u * PI * 6)) > 0.8 ? 0.95 : 0.9 - 0.42 * sin(PI * v)), sway: s, phase }));
        for (let j = 0; j < 4; j++) {   // the dark cup it hangs from
          const q = (j / 4) * TAU + n, P = (w, d) => v3(cos(q) * w * r, d * tall, sin(q) * w * r);
          add(paint(stand(blade([P(0, -0.06), P(0.66, 0.05), P(1.0, 0.2), P(1.3, 0.38)], (u) => r * 0.3 * (1 - u) ** 0.7, { seg: 5, across: 2, fold: -0.3, face: v3(cos(q), -0.4, sin(q)) }), hang, dir), { color: (p, u) => ramp(['#0b1a1a', '#1c3a38', '#4a3058'], u), rim: 0.6, glow: 0.03, sway: s, phase }));
        }
      });
      // the leaves of its back, laid like scales
      for (let i = 0; i < 15; i++) {
        const ringed = i < 9, a = i * (ringed ? TAU / 9 : TAU / 6) + rnd() * 0.3, r0 = ringed ? 0.045 : 0.012, L = (ringed ? 0.085 : 0.06) * (0.85 + rnd() * 0.35), up = ringed ? 0.012 : 0.05;
        const P = (d, h) => round(a, r0 + d, seat(r0 + d) + h);
        add(paint(blade([P(0, 0.002), P(L * 0.45, up), P(L, up * 0.6 + 0.012)], (u) => L * 0.3 * sin(PI * min(1, 0.22 + u * 0.78)) ** 0.8, { seg: 6, across: 2, face: v3(0, 1, 0), fold: -0.35 }), {
          color: (p, u, v) => ramp(['#050d0f', '#0c2427', '#17403f', '#3d2f56'], u * 0.95 + (abs(v - 0.5) < 0.1 ? 0.18 : 0)), rim: 0.8, glow: (p, u) => 0.03 + 0.08 * u, sway: (p, u) => 0.004 * u, phase: i }));
      }
    },
  },

  // the Veilcrane's plumes: sheer fronds swept back, an eye of nectar near the tip of each
  veilplumes: {
    name: 'Veil plumes',
    build({ add, addClear, seat }) {
      const y0 = seat(0.05), rnd = dice(8);
      // [which way (0 straight back), how long, how high it arches first]
      // and how far it bows aside
      [[-1.3, 0.25, 0.08, 0.55], [-0.95, 0.36, 0.15, -0.3], [-0.5, 0.42, 0.115, 0.42], [-0.18, 0.47, 0.19, -0.35], [0.22, 0.4, 0.13, 0.5], [0.62, 0.43, 0.175, -0.28], [1.15, 0.32, 0.105, -0.5]].forEach(([f, L, high, bow], i) => {
        const phase = i * 0.55, a = PI + f, o = round(PI + f * 0.8, 0.024, y0 - 0.008), P = (d, h, da = 0) => o.clone().add(round(a + da, d * L, h));
        const curve = new THREE.CatmullRomCurve3([P(0, 0), P(0.1, high * 0.68), P(0.34, high * 1.02), P(0.66, high * 0.8, bow * 0.3), P(0.9, high * 0.3, bow * 0.7), P(1, high * 0.12, bow)]);
        const wide = (u) => (0.002 + 0.13 * L * smooth(0.04, 0.66, u) ** 0.9) * max(0.03, 1 - smooth(0.78, 1.03, u)) ** 0.75, sway = (p, u) => 0.05 * u ** 1.8;
        const hue = (u, k) => ramp(['#122a38', '#2b606e', '#6a62a4', '#a274b8', '#b98fce', '#d0b4e0', '#eefaf4'], u * 0.88 + k * 0.12);
        add(paint(tube(curve, (u) => mix(0.0036, 0.0008, u), { seg: 18, sides: 4 }), { color: (p, u) => ramp(['#0f1f2a', '#28525c', '#8fc4c6', '#f4fffb'], u * 1.1), glow: (p, u) => 0.04 + 0.35 * u, rim: 0.5, sway, phase }));
        addClear(paint(blade(curve, (u) => wide(u) * 0.86, { seg: 16, across: 2, curl: -0.25 }), { color: (p, u) => hue(u, 0), glow: 0.16, rim: 0.7, alpha: (p, u, v) => 0.6 - 0.55 * abs(v - 0.5), sway, phase }));
        const barbs = [], t = v3(0, 0, 0), c = v3(0, 0, 0), side = v3(0, 0, 0), up = v3(0, 0, 0);
        for (let j = 0; j < 50; j++) for (const s of [-1, 1]) {
          const u = 0.1 + 0.885 * (j / 49); curve.getPointAt(u, c); curve.getTangentAt(u, t); side.crossVectors(t, v3(0, 1, 0)).normalize().multiplyScalar(s); up.crossVectors(side, t).multiplyScalar(s);
          const w = wide(u) * (1.04 + 0.16 * sin(j * 2.4 + i) + 0.1 * rnd()), q = (x, y, z) => c.clone().addScaledVector(side, x * w).addScaledVector(t, y * w).addScaledVector(up, z * w);
          barbs.push([c.clone(), t.clone().multiplyScalar(0.0014), q(0.94, 1.5, -0.22), u, q(0.66, 0.66, 0.03)]);
        }
        addClear(paint(slivers(barbs), { color: (p, u, k) => hue(u, k), glow: (p, u, k) => 0.1 + 0.35 * k * u, rim: 0.5, alpha: (p, u, k) => 0.85 - 0.4 * k, sway: (p, u, k) => 0.05 * u ** 1.8 + 0.004 * k, phase }));
        // the eye: nectar in a cup of light
        const e = curve.getPointAt(0.76), n = v3(0, 1, 0).addScaledVector(curve.getTangentAt(0.76), -curve.getTangentAt(0.76).y).normalize(), s8 = 0.05 * 0.76 ** 1.8, r = L * 0.05;
        addClear(paint(disc(r, e.clone().addScaledVector(n, 0.003), n, 10), { color: '#e6a9d8', glow: 0.9, beat: 0.4, alpha: (p, u) => 0.75 - 0.68 * u, sway: s8, phase }));
        add(paint(stand(ball(r * 0.3, 6, 4).scale(1, 0.35, 1.5), e.clone().addScaledVector(n, 0.004), n), { color: '#ffe9f8', glow: 1.3, beat: 0.5, sway: s8, phase }));
      });
      // the dark down they spring from
      add(paint(slivers(Array.from({ length: 150 }, () => {
        const a = PI + (rnd() - 0.5) * 5.4, r0 = rnd() * 0.038, L = 0.022 + rnd() * 0.034, f = round(a, r0, seat(r0) - 0.002), lift = 0.03 * (1 - r0 / 0.06) * rnd();
        return [f, round(a + PI / 2, 0.0034), round(a + (rnd() - 0.5) * 0.3, r0 + L, seat(r0 + L) + 0.003 + lift * 0.4), rnd(), round(a, r0 + L * 0.5, seat(r0 + L * 0.5) + 0.008 + lift)];
      })), { color: (p, u, k) => ramp(['#0d1822', '#1d3f4a', '#4b8a92', '#cfd8d0'], k * 0.55 + u * 0.4), rim: 0.4, glow: 0.04, sway: (p, u, k) => 0.005 * k, phase: (p, u) => u * 6 }));
    },
  },

  // the Tanglecrown's: roots that grew round nothing into a crown, gold at the thorns, its seven taken lights still in it
  tanglecrown: {
    name: 'Tangled crown',
    build({ add, addClear, seat }) {
      const rnd = dice(21), rc = 0.112, y0 = seat(rc), bark = ['#120a0d', '#2c1822', '#4a3530', '#7a5a38'];
      const wood = (id, tip) => (p, u, v) => u > tip ? ramp(['#5a4030', '#a87a3c', '#e8b860', '#ffe2a0'], (u - tip) / (1 - tip)) : ramp(bark, 0.45 + 0.42 * noise(p.x * 55 + id, p.y * 40, p.z * 55) + 0.2 * cos(v * TAU * 2 + u * 20)).lerp(ramp(['#3f8fb8', '#3f8fb8'], 0), 0.4 * inside(p));
      const inside = (p) => smooth(rc, rc - 0.024, Math.hypot(p.x, p.z)) * smooth(0.2, 0.06, p.y - y0);   // how far the seven lights reach it
      // each root climbs off the bell, winds round, over one and under the next, and ends in a thorn
      const tall = [0.25, 0.16, 0.215, 0.14, 0.27, 0.175, 0.2];
      for (let i = 0; i < 7; i++) {
        const way = i % 3 === 1 ? -1 : 1, end = (i / 7) * TAU + 0.35 + (rnd() - 0.5) * 0.3, span = 2.5 + rnd() * 0.9, start = end - way * span, back = abs(Math.atan2(sin(start), cos(start))) > 1.2, pts = [];
        if (back) pts.push(round(start - way * 0.25, 0.185, seat(0.185) + 0.001), round(start - way * 0.1, 0.15, seat(0.15) + 0.006));
        for (let j = 0; j <= 9; j++) {
          const f = j / 9, a = start + way * span * f * 0.94, wave = sin(f * 8.5 + i * 2.1), r = rc + 0.016 * cos(f * 8.5 + i * 2.1) + 0.006 * noise(i * 7, j);
          pts.push(round(a, r, y0 + 0.012 + 0.03 * (1 + wave) * (0.5 + f * 0.7)));
        }
        const h = tall[i];
        const lean = i % 3 === 2 ? 0.035 : -0.03;
        pts.push(round(end, rc + 0.026, y0 + h * 0.5), round(end + way * 0.08, rc + 0.028 + lean * 0.3, y0 + h * 0.8), round(end + way * 0.3, rc + lean, y0 + h));
        add(paint(tube(pts, (u) => 0.0118 * mix(0.12, 1, smooth(0, 0.22, u)) * (1 - smooth(0.5, 1.02, u)) + 0.0006, { seg: 46, sides: 5, bump: (u, v) => 0.22 * noise(u * 30, i, v * 4) }), {
          color: wood(i * 9, 0.8), rim: 1.1, glow: (p, u) => 0.05 + 0.5 * smooth(0.82, 1, u) + 0.12 * inside(p), sway: (p) => 0.005 * smooth(0.08, 0.25, p.y - y0), phase: i }));
      }
      // rootlets, some with a thorn of their own
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU + rnd() * 0.5, up = i % 2, h = up ? 0.05 + rnd() * 0.05 : 0.02, w = (rnd() - 0.5) * 0.7;
        const p0 = round(a, rc, y0 + 0.02 + rnd() * 0.03), pts = up ? [p0, round(a + w * 0.4, rc + 0.028, p0.y + h * 0.4), round(a + w, rc + 0.024, p0.y + h)] : [p0, round(a + w * 0.4, rc + 0.02, y0 + 0.008), round(a + w, rc + 0.05, seat(rc + 0.05) + 0.002)];
        add(paint(tube(pts, (u) => mix(0.0058, 0.0004, u), { seg: 8, sides: 4 }), { color: wood(i * 5, up ? 0.8 : 2), rim: 1.1, glow: (p, u) => up * 0.45 * smooth(0.75, 1, u) + 0.05 + 0.12 * inside(p) }));
      }
      // the seven: little jellies, pale, still lit
      for (let i = 0; i < 7; i++) {
        const [a, r, up, s] = [[2.2, 0.012, 0.135, 0.026], [0.5, 0.055, 0.05, 0.018], [1.75, 0.068, 0.085, 0.016], [2.9, 0.06, 0.045, 0.02], [3.9, 0.066, 0.1, 0.0165], [4.8, 0.058, 0.055, 0.0185], [5.75, 0.064, 0.095, 0.015]][i], at = round(a, r, max(seat(r) + 0.035, min(seat(r) + up, y0 + 0.17))), fx = { sway: 0.007, phase: i * 1.6 };
        const tilt = v3((rnd() - 0.5) * 0.8, 1, (rnd() - 0.5) * 0.8);
        add(paint(stand(ball(s * 0.24, 7, 5), at.clone().add(v3(0, s * 0.3, 0)), tilt), { color: '#e8fcff', glow: 1.7, beat: 0.5, ...fx }));
        addClear(paint(stand(sculpt(new THREE.SphereGeometry(s, 12, 6, 0, TAU, 0, PI * 0.6), (p, u, v) => { p.y *= 1.1; const k = v < 0.1 ? 1 + 0.12 * cos(u * TAU * 6) : 1; p.x *= k; p.z *= k; }), at, tilt), {
          color: (p, u, v) => ramp(['#9fe8ff', '#2f8fc8', '#1c5a96', '#3f9fd0'], v), glow: (p, u, v) => 0.3 + 0.8 * (1 - v) ** 3, rim: 1.3, alpha: (p, u, v) => 0.42 + 0.5 * (1 - v) ** 2, ...fx }));
        for (let j = 0; j < 4; j++) { const q = j / 4 * TAU + i, l = 2 + rnd() * 1.4, P = (d, y) => at.clone().add(v3(cos(q) * d * s, y * s, sin(q) * d * s)); addClear(paint(blade([P(0.6, 0), P(0.8, -l * 0.5), P(0.45, -l)], (u) => s * 0.1 * (1 - u * 0.8), { seg: 4, across: 1, face: v3(cos(q), 0, sin(q)) }), { color: '#8fdcf8', glow: 0.8, alpha: (p, u) => 0.8 * (1 - u), sway: (p, u) => 0.007 + 0.006 * u, phase: i * 1.6 })); }
      }
    },
  },
};

// --- Patterns: painted flat, seen wrapped round the bell -------------------
const across = (y) => max(0.08, 2 * sin((PI * min(128, y)) / 256));   // how wide 1 of x is there, in units of y (a point at the crown)
// what reaches from `lo` to `hi` is drawn again a whole turn away, wherever that shows: so it wraps
const wrapped = (g, lo, hi, draw) => { for (const x of [-256, 0, 256]) if (hi + x > 0 && lo + x < 256) { g.save(); g.translate(x, 0); draw(); g.restore(); } };
// strands [points [x, y], width in units of y: (u) => width], all one fill; they keep their width near the crown
const strands = (g, colour, list) => {
  g.fillStyle = colour; g.beginPath();
  for (const [pts, w] of list) {
    const L = [], R = [], n = pts.length - 1;
    for (let i = 0; i <= n; i++) {
      const [x, y] = pts[i], p = pts[max(0, i - 1)], q = pts[min(n, i + 1)], k = across(y), dx = (q[0] - p[0]) * k, dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, h = w(i / n) / 2;
      L.push([x - (dy / d) * h / k, y + (dx / d) * h]); R.push([x + (dy / d) * h / k, y - (dx / d) * h]);
    }
    const loop = [...L, ...R.reverse()], xs = loop.map((p) => p[0]);
    wrapped(g, min(...xs), max(...xs), () => { loop.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); });
  }
  g.fill();
};
// a soft light at x, y, `r` its size in units of y, its colours from the middle out: [[0, '#…'], … [1, '#…']]
const glowAt = (g, x, y, r, stops) => {
  const far = r / across(y);
  wrapped(g, x - far, x + far, () => { g.translate(x, y); g.scale(1 / across(y), 1); const d = g.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([k, c]) => d.addColorStop(k, c)); g.fillStyle = d; g.fillRect(-r, -r, 2 * r, 2 * r); });
};
const dim = (g, w, h, colour, a) => { g.globalAlpha = a; g.fillStyle = colour; g.fillRect(0, 0, w, 115); g.globalAlpha = 1; };   // quiet the bell's own canals

export const patterns = {
  // the Elderbell's living roots: out of the crown, forking and thinning, brightest where they fork
  rootlight: {
    name: 'Rootlight',
    paint(g, w, h, c) {
      const rnd = dice(90), runs = [], forks = [], taken = Array.from({ length: 28 }, () => []);   // (what is grown, by height, 4.5 a step)
      // a root goes its own way until it comes near another
      const free = (x, y, own) => ![-1, 0, 1].some((d) => taken[Math.floor(y / 4.5) + d]?.some(([a, b, o]) => o !== own && abs(b - y) < 4.5 && abs(((((a - x) % 256) + 384) % 256) - 128) * across(y) < 4.5));
      const grow = (x, y, way, wide, left, own) => {
        const pts = [[x, y]], bend = rnd() * 9; let head = way;
        for (let i = 0; i < left && y < 113; i++) {
          head += (0.42 * sin(i * 0.24 + bend) + 0.3 * noise(i * 0.4, bend * 3) - head) * 0.13;   // it wavers, and always turns down again
          const X = x + (sin(head) * 1.7 * smooth(-6, 26, y)) / across(y), Y = y + cos(head) * 1.7;
          if (i > 5 && !free(X, Y, own)) { left = 0; break; }
          x = X; y = Y; pts.push([x, y]);
        }
        const id = runs.length + 1, tip = !left || wide < 0.8 || y > 106, end = tip ? 0.25 : wide * 0.8;
        runs.push([pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1), wide, end]); for (const [a, b] of pts) taken[Math.floor(b / 4.5)].push([a, b, own]);
        if (tip) return;
        forks.push([x, y, wide]);
        const s = rnd() < 0.5 ? -1 : 1;
        grow(x, y, head - s * (0.2 + rnd() * 0.25), end, 9 + rnd() * 9, id);
        grow(x, y, head + s * (0.85 + rnd() * 0.35), end * 0.62, 12 + rnd() * 9, id);
      };
      const wides = [8.6, 4, 6.6, 3.4, 7.8, 5, 3.6, 6];
      wides.forEach((wide, i) => grow((i + 0.5 + (rnd() - 0.5) * 0.4) / 8 * w, 0, (rnd() - 0.5) * 0.4, wide, 9 + rnd() * 11, 0));
      dim(g, w, h, c.mix(c.base, '#000805', 0.9), 0.82);
      const each = (k, colour, a) => { g.globalAlpha = a; strands(g, colour, runs.map(([pts, wide, end]) => [pts, (u) => mix(wide, end, u) * k])); };
      each(2, '#0b3f3c', 0.3); each(1, '#17544e', 1); each(0.6, '#216e65', 1);
      // it is many fibres grown together, twisting as they go; the light runs in them, and gathers where a root forks
      const fibres = (s) => runs.filter(([, wide]) => !s || wide > 1.6).map(([pts, wide, end], i) => {
        const at = (j) => mix(wide, end, j / pts.length) * 0.3 * s * sin(j * 0.66 + s * 1.3 + i);
        return [pts.map(([x, y], j) => [x + at(j) / across(y), y]), (u) => max(0.3, mix(wide, end, u) * (s ? 0.07 : 0.09 + 0.16 * abs(u * 2 - 1) ** 4))];
      });
      g.globalAlpha = 0.6; strands(g, '#3aa598', [...fibres(-1), ...fibres(1)]);
      g.globalAlpha = 0.8; strands(g, '#5cc9ba', fibres(0));
      g.globalAlpha = 1;
      for (const [x, y, wide] of forks) { glowAt(g, x, y, 0.8 + wide * 1.35, [[0, '#b8fff0e6'], [0.2, '#6fd6c899'], [0.5, '#2a948840'], [1, '#2a948800']]); }
    },
  },
  // the Loomwalker's web, hung from the crown: sagging, torn in one place, dew on every thread
  dewweb: {
    name: 'Dew web', drift: 0.004,
    paint(g, w, h, c) {
      const rnd = dice(9), N = 13, rings = [8, 14, 21, 29, 38, 48, 59, 71, 84, 98], pale = c.mix(c.mix(c.base, '#d8fff6', 0.62), '#000000', 0.42), beads = [];
      const spoke = Array.from({ length: N }, (_, i) => ((i + (rnd() - 0.5) * 0.45) / N) * w), off = (x) => 1 + 0.13 * sin((x / w) * TAU + 0.8);
      const node = spoke.map((x) => rings.map((y) => [x + (rnd() - 0.5) * 2, y * off(x) * (0.97 + rnd() * 0.06)]));
      const torn = (i, j) => (i === 5 && j > 4 && j < 9) || (i === 6 && j > 5 && j < 8) || rnd() < 0.045;
      dim(g, w, h, c.mix(c.base, '#00040a', 0.9), 0.84);
      const lines = [], line = (pts, wide) => lines.push([pts, () => wide * smooth(-30, 40, pts[0][1])]);
      const dew = (pts, every) => { if (pts[0][1] > 18) for (let i = 1; i < pts.length - 1; i++) if (rnd() < every) beads.push([...pts[i], 0.7 + rnd() ** 3 * 1.9]); };
      for (let i = 0; i < N; i++) {
        const end = min(114, node[i][9][1] + 6 + rnd() * 9), s = [[spoke[i], 1], ...node[i], [spoke[i], end]];
        line(s.flatMap((p, j) => (j ? [[(p[0] + s[j - 1][0]) / 2, (p[1] + s[j - 1][1]) / 2], p] : [p])), 0.8);
        for (let j = 0; j < 10; j++) {
          const a = node[i][j], b = i < N - 1 ? node[i + 1][j] : [node[0][j][0] + w, node[0][j][1]], sag = min(5.5, a[1] * 0.11) * (0.7 + rnd() * 0.6), at = (t) => [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t)];
          if (torn(i, j)) {   // a loose end, hanging
            const l = 5 + rnd() * 9, s2 = rnd() < 0.5 ? a : b, d = s2 === a ? 1 : -1;
            line(Array.from({ length: 7 }, (_, k) => [s2[0] + (d * 4 * sin(k * 0.45)) / across(s2[1]), s2[1] + (k / 6) * l]), 0.7);
            beads.push([s2[0] + (d * 4 * sin(2.7)) / across(s2[1]), min(112, s2[1] + l), 1.3 + rnd() * 0.6]);
            continue;
          }
          const pts = Array.from({ length: 11 }, (_, k) => at(k / 10));
          line(pts, 0.6); dew(pts, 0.08 + 0.03 * j);
        }
        for (let j = 3; j < 10; j++) if (rnd() < 0.6) beads.push([...node[i][j], 1.1 + rnd() ** 2 * 1.9]);
      }
      g.globalAlpha = 0.1; strands(g, pale, lines.map(([pts, wide]) => [pts, () => wide() * 3.4]));
      g.globalAlpha = 0.8; strands(g, pale, lines);
      // each bead: a dark clear drop, its light at the top left and gathered again at the foot
      g.globalAlpha = 1;
      const tint = [c.mix(c.acc, '#ffffff', 0.35), c.mix(c.base, '#ffffff', 0.55), '#bff5ea'].map((t) => [t, c.mix(t, '#000000', 0.5), c.mix(t, '#000000', 0.8)]);
      beads.forEach(([x, y, r], i) => {
        const [lit, half, deep] = tint[i % 3];
        if (y > 112) return;
        glowAt(g, x, y, r * 2.3, [[0, half + '90'], [1, half + '00']]);
        wrapped(g, x - r / across(y), x + r / across(y), () => { g.translate(x, y); g.scale(1 / across(y), 1);
          const d = g.createRadialGradient(0, -r * 0.5, 0, 0, -r * 0.35, r * 1.45); d.addColorStop(0, deep); d.addColorStop(0.5, half); d.addColorStop(0.85, lit); d.addColorStop(1, '#ffffff');
          g.fillStyle = d; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
          g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-r * 0.32, -r * 0.4, r * 0.2, 0, 7); g.fill(); });
      });
    },
  },
};
