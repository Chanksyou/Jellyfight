// The new world's cosmetics from the Paleshore (act 3): the Saltwright, the Wrackhound, the Shellwarden and the Stillclaw.
// What a piece is made of, and how to make one: wild-looks.js.
import * as THREE from 'three';
import { v3, dice, noise, mix, ramp, smooth, tube, blade, ball, stand, paint } from './wild-looks.js';

const TAU = Math.PI * 2, { sin, cos, exp, abs, min, max, floor, hypot, sqrt } = Math;
const pick = (rnd, a, b) => a + rnd() * (b - a);

// --- Shapes the shore needs --------------------------------------------------
// A skin over a grid: at(u, v) gives each point. `round`: v goes all the way round, so its two edges share their light
function skin(nu, nv, at, round = false) {
  const pos = [], uv = [], index = [], n = nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv);
    if (i < nu && j < nv) { const a = i * n + j, b = a + n; index.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  g.computeVertexNormals();
  if (round) {
    const N = g.attributes.normal, a = v3(0, 0, 0), b = v3(0, 0, 0);
    for (let i = 0; i <= nu; i++) { a.fromBufferAttribute(N, i * n).add(b.fromBufferAttribute(N, i * n + nv)).normalize(); N.setXYZ(i * n, a.x, a.y, a.z); N.setXYZ(i * n + nv, a.x, a.y, a.z); }
  }
  return g;
}
// A limb: a tube whose cross-section has a flat way. wide(u) across, thick(u) towards `face`; bump(u, v) more or less of
// both (v 0 its +side edge, 0.25 its face, 0.5 the other edge); twist: how far its grain turns on the way (radians)
function limb(points, wide, thick, face, { seg = 14, sides = 10, bump = null, twist = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points), c = v3(0, 0, 0), t = v3(0, 0, 0), up = v3(0, 0, 0), side = v3(0, 0, 0);
  return skin(seg, sides, (u, v) => {
    curve.getPointAt(u, c); curve.getTangentAt(u, t); up.copy(face).addScaledVector(t, -face.dot(t)).normalize(); side.crossVectors(t, up);
    const a = (v % 1) * TAU + twist * u, k = bump ? 1 + bump(u, v % 1) : 1;
    return c.clone().addScaledVector(side, cos(a) * wide(u) * k).addScaledVector(up, sin(a) * thick(u) * k);
  }, true);
}
// Flat faces, from a list of [corners…]: no two share a point, so each takes the light by itself. uv.x comes with each
// corner ([x, y, z, u]); uv.y is one number for the whole face, so that a face can have a shade of its own
function facets(faces, rnd) {
  const pos = [], uv = [];
  for (const f of faces) { const own = rnd(); for (let i = 1; i + 1 < f.length; i++) for (const p of [f[0], f[i], f[i + 1]]) { pos.push(p[0], p[1], p[2]); uv.push(p[3], own); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
// a needle of salt along +y: `sides` uneven faces, narrowing, its point cut on the slant
function needle(h, r, sides, rnd) {
  const turn = rnd() * TAU, ks = Array.from({ length: sides }, () => pick(rnd, 0.72, 1.18)), as = ks.map((_, i) => turn + ((i + pick(rnd, -0.22, 0.22)) / sides) * TAU);
  const cuts = ks.map(() => pick(rnd, 0.66, 0.86)), ring = (y, k) => ks.map((q, i) => [cos(as[i]) * r * q * k, (y ?? cuts[i]) * h, sin(as[i]) * r * q * k, y ?? cuts[i]]);
  const a = ring(0, 1), b = ring(0.34, 0.92), c = ring(null, 0.7), tip = [pick(rnd, -0.3, 0.3) * r, h, pick(rnd, -0.3, 0.3) * r, 1], out = [];
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; out.push([a[i], b[i], b[j], a[j]], [b[i], c[i], c[j], b[j]], [c[i], tip, c[j]]); }
  return facets(out, rnd);
}
// a hopper cube, as salt grows when it is in a hurry: its edges run ahead and its faces are left behind in steps. s: half its side; uv.x: how deep
function hopper(s, steps, rnd, skip = -1) {
  const out = [], sq = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let f = 0; f < 6; f++) {
    if (f === skip) continue;
    const ax = f >> 1, sg = f & 1 ? 1 : -1, put = (a, d, [x, y], u) => { const p = [0, 0, 0, u]; p[ax] = sg * (s - d); p[(ax + 1) % 3] = x * a; p[(ax + 2) % 3] = y * a; return p; };
    let a = s, d = 0;
    for (let k = 0; k < steps; k++) {
      const a1 = a - s * pick(rnd, 0.13, 0.2), d1 = d + s * pick(rnd, 0.14, 0.24), u = k / steps, w = (k + 0.8) / steps;
      for (let i = 0; i < 4; i++) { const p = sq[i], q = sq[(i + 1) % 4]; out.push([put(a, d, p, u), put(a, d, q, u), put(a1, d, q, u), put(a1, d, p, u)], [put(a1, d, p, u), put(a1, d, q, u), put(a1, d1, q, w), put(a1, d1, p, w)]); }
      a = a1; d = d1;
    }
    out.push(sq.map((p) => put(a, d, p, 1)));
  }
  return facets(out, rnd);
}
// a grain of salt: a plain small cube, a little out of true
const grain = (s, rnd) => { const k = [pick(rnd, 0.7, 1.2), pick(rnd, 0.6, 1.1), pick(rnd, 0.7, 1.2)], g = new THREE.BoxGeometry(s * k[0], s * k[1], s * k[2]).toNonIndexed(); return g.rotateY(rnd() * 3).rotateX(pick(rnd, -0.5, 0.5)); };

const SALT = ['#26364a', '#5c7690', '#a9bccd', '#e6eff6'];

export const hats = {
  // salt that has grown out of the bell: needles in a spray, hopper cubes about their feet, light a long way in
  saltspires: {
    name: 'Salt spires',
    build({ add, addClear, seat }) {
      const rnd = dice(31), foot = (x, z, sink) => v3(x, seat(hypot(x, z)) - sink, z);
      // [x, z, tall, thick, leaning to x, z]: one leads, and the rest fall away from it
      const spray = [[-0.018, -0.012, 0.3, 0.025, -0.10, -0.06], [0.034, -0.024, 0.215, 0.0205, 0.26, -0.14], [-0.058, 0.004, 0.2, 0.0185, -0.44, 0.04], [0.002, -0.056, 0.235, 0.018, 0.04, -0.5],
        [0.014, 0.034, 0.13, 0.0145, 0.12, 0.34], [-0.05, -0.055, 0.185, 0.0155, -0.56, -0.62], [0.076, -0.052, 0.165, 0.0145, 0.7, -0.5], [-0.054, 0.048, 0.1, 0.0115, -0.44, 0.48], [-0.096, -0.016, 0.12, 0.0115, -1.0, -0.12],
        [0.045, -0.09, 0.16, 0.0125, 0.42, -1.05], [0.06, 0.012, 0.115, 0.0105, 0.6, 0.12], [-0.02, -0.1, 0.13, 0.0115, -0.2, -1.2]];
      spray.forEach(([x, z, h, r, lx, lz], i) => {
        const at = foot(x, z, 0.02), dir = v3(lx, 1, lz), sides = 5 + (i % 2);
        addClear(paint(stand(needle(h, r, sides, rnd), at, dir), {
          color: (p, u, v) => ramp(SALT, 0.34 + 0.3 * u + 0.7 * (v - 0.5) * u + 0.25 * smooth(0.3, 0.1, u)), film: true, alpha: (p, u, v) => mix(0.9, 0.16 + 0.36 * v, smooth(0.06, 0.4, u)), rim: 0.9, nacre: 0.4, glow: (p, u, v) => 0.03 + 0.12 * v * u }));
        // what is lit inside it: a thread that thins out as it climbs
        const d = dir.clone().normalize(), pt = (f) => at.clone().addScaledVector(d, h * f);
        if (i < 9) add(paint(tube([pt(0.08), pt(0.3), pt(0.7)], (u) => r * 0.36 * (1 - u) + 0.0005, { seg: 5, sides: 4 }), { color: (p, u) => ramp(['#c9fbf4', '#5cc0c4', '#1f4a62'], u), glow: (p, u) => 2.4 * (1 - u) ** 1.1, beat: 0.45, phase: i * 0.5 }));
      });
      const deep = foot(-0.012, -0.02, -0.045);
      addClear(paint(ball(0.075, 12, 9).translate(deep.x, deep.y, deep.z), { color: '#5fd0cc', halo: true, alpha: 0.4, glow: 0.7, beat: 0.45 }));
      for (const [x, z, s, tx, ty, tz] of [[0.062, 0.05, 0.03, 0.3, 0.5, -0.35], [0.094, 0.004, 0.0205, -0.2, 1.1, 0.5], [0.022, 0.086, 0.0165, 0.6, 0.2, 0.2], [-0.088, 0.045, 0.019, 0.4, 0.8, 0.4], [-0.066, -0.085, 0.027, -0.4, 0.3, 0.3], [0.072, -0.088, 0.017, 0.5, 0.9, -0.3]]) {
        const at = foot(x, z, -s * 0.45), g = hopper(s, 3, rnd).rotateY(ty).rotateX(tx).rotateZ(tz).translate(at.x, at.y, at.z);
        add(paint(g, { color: (p, u, v) => ramp(['#e9f1f7', '#93a9bd', '#47627c', '#2b5a72'], u + 0.25 * (v - 0.5)), rim: 0.5, nacre: 0.3, glow: (p, u) => 0.07 + 1.1 * smooth(0.6, 1, u), beat: 0.4, phase: x * 30 }));
      }
      for (let i = 0; i < 34; i++) {
        const a = rnd() * TAU, r = 0.03 + 0.098 * sqrt(rnd()), x = sin(a) * r, z = cos(a) * r, s = 0.0045 + 0.012 * rnd() ** 2 * (1 - r * 4.5), at = foot(x, z, 0);
        add(paint(grain(s * 1.4, rnd).translate(at.x, at.y, at.z), { color: ramp(SALT, 0.35 + rnd() * 0.6), rim: 0.6, glow: 0.05 }));
      }
    },
  },

  // two branches the sea has had for years, and what it hung on them
  driftantlers: {
    name: 'Drift antlers',
    build({ add, seat }) {
      const rnd = dice(12), WOOD = ['#14100e', '#40352d', '#857869', '#c2b4a2', '#efe5d8'], y0 = seat(0.05) - 0.016;
      // a branch: its grain turns as it climbs, and has split in places down to the dark
      const branch = (pts, r0, r1, seg, sides, own, foot = 0) => {
        const row = (v) => Math.round(v * sides) % sides, split = (u, v) => { const j = row(v), a = (own * 0.37 + j * 0.61) % 1; return (j * 3 + own) % 5 < 2 ? smooth(a - 0.02, a + 0.08, u) * smooth(a + 0.5, a + 0.3, u) : 0; };
        const r = (u) => (mix(r0, r1, u ** 0.75) + foot * exp(-u * 16)) * (1 + 0.2 * noise(u * 9 + own * 7)) * (foot ? smooth(-0.03, 0.09, u) : 1);   // (it goes to a point under the skin)
        add(paint(limb(pts, r, (u) => r(u) * 0.78, v3(0.2, 0.15, 1).normalize(), { seg, sides, twist: 1.6 + own % 3 * 0.5, bump: (u, v) => 0.2 * noise(row(v) * 2.7, u * 4, own) - 0.5 * split(u, v) }), {
          color: (p, u, v) => ramp(WOOD, 0.5 + 0.42 * noise(row(v) * 3.7 + own * 9, u * 3 + own) - 0.7 * split(u, v) + 0.3 * u - (foot ? 0.4 * smooth(0.2, 0, u) : 0.05)), rim: 0.6, glow: 0.13 }));
        return new THREE.CatmullRomCurve3(pts);
      };
      const Q = (x, y, z) => v3(x, y0 + y, z);
      // its left one stands tall, bent by a wind that always blew one way; its right one is lower, reaches out, and was broken once
      const L = branch([Q(-0.05, 0, 0), Q(-0.072, 0.052, -0.006), Q(-0.118, 0.09, -0.012), Q(-0.128, 0.15, 0.006), Q(-0.168, 0.2, 0.004), Q(-0.158, 0.262, 0.02), Q(-0.122, 0.315, 0.024)], 0.0165, 0.003, 32, 10, 1, 0.012);
      const R = branch([Q(0.052, 0, 0.004), Q(0.068, 0.045, 0.002), Q(0.12, 0.066, -0.016), Q(0.148, 0.112, -0.03), Q(0.205, 0.134, -0.03), Q(0.232, 0.178, -0.012)], 0.015, 0.0034, 26, 10, 2, 0.011);
      // their roots, still holding on to what they grew on
      for (const [x, z, s] of [[-0.05, 0, -1], [0.052, 0.004, 1]]) for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + pick(rnd, -0.4, 0.4) + s, long = pick(rnd, 0.032, 0.06), at = (f, up) => { const X = x + sin(a + 0.5 * f * s) * long * f, Z = z + cos(a + 0.5 * f * s) * long * f; return v3(X, seat(hypot(X, Z)) + up, Z); };
        add(paint(tube([at(0.05, 0.022), at(0.3, 0.007), at(0.65, 0.003), at(1, -0.004)], (u) => mix(0.0105, 0.0018, u ** 0.6), { seg: 7, sides: 5 }), { color: (p, u, v) => ramp(WOOD, 0.3 + 0.35 * noise(v * 9, i * 3.1) + 0.25 * u), rim: 0.4, glow: 0.03 }));
      }
      const fork = (C, f, d, long, bend, r, own, seg = 12) => { const a = C.getPointAt(f), D = v3(...d).normalize(), b = v3(...bend), at = (g, q) => a.clone().addScaledVector(D, long * g).addScaledVector(b, long * q); return branch([a, at(0.36, 0.16), at(0.62, 0.02), at(1, 0.5)], r, 0.0022, seg, 7, own); };
      const L1 = fork(L, 0.23, [0.45, 1, 0.45], 0.125, [0.55, 0.3, 0.1], 0.0095, 3, 14), L2 = fork(L, 0.42, [-1, 0.45, -0.25], 0.088, [0, 1, 0.1], 0.0085, 4), L3 = fork(L, 0.69, [-0.7, 0.8, -0.4], 0.055, [0.4, 0.7, 0], 0.0056, 5, 8);
      fork(L1, 0.55, [-0.35, 1, 0.1], 0.05, [0.3, 0.2, 0.1], 0.005, 9, 7);
      const R1 = fork(R, 0.34, [-0.15, 1, 0.1], 0.15, [-0.45, 0.2, 0.1], 0.0095, 6, 14), R2 = fork(R, 0.72, [0.5, 1, -0.35], 0.07, [-0.5, 0.3, 0], 0.0065, 7, 9);
      fork(R1, 0.45, [0.8, 0.8, -0.25], 0.052, [0, 0.5, 0], 0.0052, 8, 7); void L3; void R2;
      // the one that broke: a stub, dark at the heart
      { const a = R.getPointAt(0.52), b = a.clone().add(v3(0.03, -0.012, 0.018)); branch([a, a.clone().lerp(b, 0.6), b], 0.009, 0.0068, 4, 7, 11); add(paint(ball(0.0062, 6, 4).translate(b.x, b.y, b.z), { color: WOOD[0] })); }
      // wrack caught in the forks, its bladders along it, and salt dried on the ends of it in beads
      const weed = (C, f, long, w, i) => {
        const a = C.getPointAt(f), s = a.x < 0 ? -1 : 1, pts = [[0, 0.004, -0.004], [0.006, -0.2, 0.009], [0.001, -0.6, 0.005 + 0.006 * sin(i * 2)], [0.012, -1, 0.012]].map(([x, y, z]) => a.clone().add(v3(s * x, y < 0 ? y * long : y, z)));
        const sway = (p) => 0.018 * smooth(0, 0.11, a.y - p.y), C2 = new THREE.CatmullRomCurve3(pts), look = { rim: 1.4, glow: 0.14, sway, phase: i };
        add(paint(blade(pts, (u) => w * (0.4 + 0.6 * sin(Math.PI * min(1, 0.12 + u * 0.8))) * (1 + 0.3 * sin(u * 23 + i)), { seg: 18, across: 2, face: v3(sin(i * 1.9) * 0.6, 0, 1), wave: [3.5, w * 0.7] }), { ...look, color: (p, u) => ramp(['#0b0908', '#1c1510', '#3a2d1a', '#66552c'], u) }));
        for (const q of [0.28, 0.5, 0.7]) { const b = C2.getPointAt(q); add(paint(ball(w * 0.62, 7, 5).scale(1, 1.5, 0.9).translate(b.x + w * 0.7 * (i % 2 ? 1 : -1), b.y, b.z + 0.002), { ...look, color: '#3c2c15' })); }
        for (const [q, big] of [[0.62, 0.7], [0.84, 0.8], [1, 1.25]]) { const b = C2.getPointAt(q); add(paint(grain(0.0072 * big, rnd).translate(b.x, b.y - 0.002, b.z), { ...look, color: '#dfe9f4', glow: 0.4 })); }
      };
      weed(L, 0.45, 0.125, 0.007, 1); weed(L2, 0.75, 0.15, 0.0062, 2); weed(R, 0.66, 0.165, 0.007, 3); weed(R, 0.9, 0.105, 0.0052, 4); weed(L, 0.7, 0.085, 0.005, 5);
      for (const [C, f, s] of [[L, 0.36, 0.011], [L, 0.385, 0.007], [R, 0.31, 0.009], [R, 0.335, 0.0065], [L1, 0.03, 0.008]]) { const b = C.getPointAt(f); add(paint(grain(s, rnd).translate(b.x + 0.002, b.y + 0.011, b.z + 0.006), { color: '#dfe9f4', glow: 0.25, rim: 0.6 })); }
    },
  },

  // a nautilus so thin that its empty rooms show, and something is still lit in the first of them
  ghostshell: {
    name: 'Ghost nautilus',
    build({ add, addClear, seat }) {
      const B = Math.log(3.05) / TAU, T0 = -TAU * 2.15, R = 0.165;
      // T: how far round it was laid down (0 its lip), a: round its mouth (0 its back, half way the inside of the coil). Its own frame: coiled in x, y, its width along z
      const mid = (T) => R * exp(B * T), at = (T, a, k = 1) => { const g = mid(T), out = g * (0.6 + 0.54 * k * cos(a)); return v3(cos(T) * out, sin(T) * out, sin(a) * g * 0.45 * k * (1 - 0.12 * cos(a))); };
      // its mouth down on the bell and a little ahead, its coil up and back, turned so that its side shows
      const Z = v3(0.6, -0.42, -0.62).normalize(), X = v3(0.64, -0.26, 0.7), Y = v3(0, 0, 0); X.addScaledVector(Z, -X.dot(Z)).normalize(); Y.crossVectors(Z, X);
      const M = new THREE.Matrix4().makeBasis(X, Y, Z), parts = [], push = (to, g, look) => parts.push([to, g.applyMatrix4(M), look]);
      // the walls between its rooms, dished, each a little brighter than the last on the way in
      for (let i = 0; i < 15; i++) {
        const T = -1.75 - i * 0.4, deep = i / 14;
        push(addClear, skin(3, 12, (u, v) => { const p = at(T, (v % 1) * TAU, 0.05 + u * 0.93), dip = (1 - u * u) * mid(T) * 0.2; return p.add(v3(sin(T) * dip, -cos(T) * dip, 0)); }, true), {
          color: (p, u) => ramp(['#8fa9b8', '#d9c3a8', '#ffcf8a'], deep), alpha: (p, u) => 0.16 + 0.3 * u ** 3 + 0.2 * deep, nacre: 0.6 * (1 - deep), rim: 0.6, glow: 0.04 + 0.5 * deep ** 2, beat: 0.4 });
      }
      push(addClear, skin(64, 14, (u, v) => { const T = T0 * (1 - u) ** 1.25; return at(T, (v % 1) * TAU + Math.PI, 1 + 0.05 * smooth(-0.35, 0, T)); }, true), {
        color: (p, u, v) => ramp(['#51606e', '#a9b3ba', '#e8dccf'], 0.1 + abs(v - 0.5) * 1.3 + 0.16 * sin(u ** 1.5 * 150) * smooth(0.5, 1, u)), film: true, alpha: (p, u, v) => 0.12 + 0.2 * smooth(0.7, 1, u) + 0.05 * sin(u ** 1.5 * 150), nacre: 0.8, rim: 0.9, glow: 0.03 });
      // the flames it was dyed in, up over its back, fading towards the mouth
      const rnd = dice(9);
      for (let T = -0.75, i = 0; T > -TAU - 1.6; i++) {
        const w = pick(rnd, 0.07, 0.13), reach = pick(rnd, 0.95, 1.75), reach2 = pick(rnd, 0.95, 1.75), T1 = T, own = rnd() * 9, pale = smooth(-2.6, -0.5, T);
        push(addClear, skin(13, 2, (u, v) => { const a = mix(-reach, reach2, u), e = 1 - abs(u * 2 - 1); return at(T1 - 0.28 * (abs(a) / 2) ** 1.6 + 0.05 * sin(a * 4 + own) + (v - 0.5) * 2 * w * (0.25 + 0.75 * e ** 0.6) * smooth(0, 0.12, e), a, 1.012); }), {
          color: (p, u, v) => ramp(['#b0623c', '#7a3519', '#3d150c'], 1 - abs(u * 2 - 1) * 0.9 - 0.3 * abs(v - 0.5)), alpha: (p, u) => (1 - 0.75 * pale) * smooth(0, 0.35, 1 - abs(u * 2 - 1)) * 0.95, nacre: 0.15, rim: 0.5, glow: 0.05 });
        T -= w * 2 + pick(rnd, 0.1, 0.34);
      }
      const heart = at(T0 * 0.72, 0, 0);
      push(add, ball(0.0125, 10, 8).translate(heart.x, heart.y, heart.z), { color: '#ffd08a', glow: 2.4, beat: 0.4 });
      push(add, tube(new THREE.CatmullRomCurve3(Array.from({ length: 18 }, (_, i) => at(0.012 * sin(i * 2.3), (i / 18) * TAU, 1.05)), true), (u) => 0.0021 + 0.0009 * sin(u * 31), { seg: 44, sides: 5 }), { color: (p, u) => ramp(['#4a3a34', '#a99684', '#d9c8b8'], 0.5 + 0.5 * sin(u * 17)), nacre: 0.7, rim: 0.8, glow: 0.03 });
      push(addClear, ball(0.042, 12, 8).translate(heart.x, heart.y, heart.z), { color: '#ff9a3c', halo: true, alpha: 0.42, glow: 0.6, beat: 0.4 });
      // over the middle of the bell, and down onto it, sunk in it a little
      const box = new THREE.Box3(); for (const [, g] of parts) { g.computeBoundingBox(); box.union(g.boundingBox); }
      for (const [, g] of parts) g.translate(-(box.min.x + box.max.x) / 2, 0, -(box.min.z + box.max.z) / 2 - 0.012);
      let low = 9; for (const [, g] of parts) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) low = min(low, p.getY(i) - seat(min(0.2, hypot(p.getX(i), p.getZ(i))))); }
      for (const [to, g, look] of parts) to(paint(g.translate(0, -low - 0.03, 0), look));
    },
  },

  // the Stillclaw's: two claws all but shut, and what they would not let end
  stillclaw: {
    name: 'Still crown',
    build({ add, addClear, seat, faceTop, toTop }) {
      let rc = 0.135; while (rc > 0.106 && seat(rc) - 0.018 < faceTop - toTop) rc -= 0.003;   // (drawn in where it would come down on the eyes)
      const rnd = dice(77), y0 = seat(rc), SHELL = ['#0d1824', '#17283a', '#3d5f76', '#7ea6bd', '#dfe9f1'], WARM = ['#3a1a12', '#7a3f2a', '#c08a62'];
      const lean = 0.16, P = (x, y) => v3(x, y0 + y * cos(lean), y * sin(lean)), F = v3(0, -sin(lean), cos(lean));
      const crust = (p, k = 60) => noise(p.x * k, p.y * k, p.z * k);
      const claw = (s, bulk, tall, lift) => {   // s: -1 its left, the big one
        const Q = (x, y) => P((x - 0.135 + rc) * s, lift + y * tall), out = s < 0 ? 0.5 : 0, away = (v) => { const d = abs(v - out); return 1 - 2 * min(d, 1 - d); };   // away: 1 its outer edge, 0 its inner
        const warm = (p) => smooth(0.085, 0.01, hypot(p.x - e.x, p.y - e.y, p.z - e.z));   // what the ember lights
        const look = (from) => ({ rim: 0.8, nacre: 0.12, glow: (p) => 0.08 + 0.9 * warm(p) ** 2, color: (p, u, v) => {
          const k = mix(from, 1, u), salt = smooth(0.62, 0.9, away(v) + 0.34 * crust(p, 48) + 0.2 * crust(p, 120)) * smooth(0.78, 0.55, k);
          return ramp(SHELL, 0.2 + 0.4 * away(v) + 0.12 * crust(p, 90)).lerp(ramp(SALT, 0.8), salt).lerp(ramp(['#0a1016'], 0), 0.85 * smooth(0.74, 0.92, k)).lerp(ramp(['#ff9a3a'], 0), 0.75 * warm(p)); } });
        // its arm, up out of the rim, and the soft red of its joints
        add(paint(limb([Q(0.118, -0.02), Q(0.146, 0.008), Q(0.168, 0.034)], (u) => (0.017 + 0.005 * sin(u * 3)) * bulk, (u) => 0.016 * bulk, F, { seg: 5, sides: 9 }), { color: (p, u, v) => ramp(SHELL, 0.25 + 0.45 * away(v) + 0.2 * crust(p, 70)), rim: 0.6 }));
        const j = Q(0.17, 0.038), h = Q(0.17, 0.128);
        add(paint(ball(0.0165 * bulk, 9, 6).translate(j.x, j.y, j.z), { color: (p) => ramp(WARM, 0.35 + 0.4 * crust(p, 90)), rim: 0.6 }), paint(ball(0.0135 * bulk, 9, 6).translate(h.x, h.y, h.z), { color: (p) => ramp(WARM, 0.35 + 0.4 * crust(p, 90)), rim: 0.6 }));
        // the palm, and the finger that doesn't move
        const line = [Q(0.168, 0.034), Q(0.196, 0.078), Q(0.2, 0.125), Q(0.19, 0.178), Q(0.157, 0.23), Q(0.1, 0.268), Q(0.165 - rc, 0.272)], C = new THREE.CatmullRomCurve3(line);
        const W = (u) => bulk * (u < 0.42 ? mix(0.015, 0.048, smooth(0, 0.2, u)) - 0.026 * smooth(0.24, 0.42, u) : mix(0.022, 0.0012, ((u - 0.42) / 0.58) ** 1.2));
        add(paint(limb(line, W, (u) => W(u) * 0.68, F, { seg: 26, sides: 12, bump: (u, v) => 0.06 * noise(u * 22, v * 6, s) }), look(0)));
        // its thumb
        const T = [Q(0.17, 0.124), Q(0.142, 0.158), Q(0.121, 0.196), Q(0.082, 0.23), Q(0.165 - rc, 0.246)], TC = new THREE.CatmullRomCurve3(T), TW = (u) => bulk * mix(0.0185, 0.001, u ** 1.4);
        add(paint(limb(T, TW, (u) => TW(u) * 0.75, F, { seg: 14, sides: 9 }), look(0.4)));
        // the blunt teeth it holds with, on both; and the spines down its back
        for (const [K, w, n, f0, df, r] of [[C, W, 5, 0.52, 0.075, 0.006], [TC, TW, 4, 0.3, 0.13, 0.005]]) for (let i = 0; i < n; i++) {
          const f = f0 + i * df, c = K.getPointAt(f), t = K.getTangentAt(f), d = v3(0, 0, 0).crossVectors(t, F).multiplyScalar(K === C ? -s : s).multiplyScalar(w(f) * 0.9);
          add(paint(ball(r * (1 - i * 0.13) * bulk, 6, 4).translate(c.x + d.x, c.y + d.y, c.z + d.z), { color: (p) => ramp(['#cdbfa9', '#ffb45a'], warm(p)), rim: 0.5, glow: 0.05 }));
        }
        for (let i = 0; i < 6; i++) {
          const f = 0.13 + i * 0.075, c = C.getPointAt(f), t = C.getTangentAt(f), d = v3(0, 0, 0).crossVectors(t, F).multiplyScalar(s), long = (0.026 - abs(i - 1.8) * 0.0035) * bulk;
          const g = new THREE.ConeGeometry(0.0075 * bulk, long, 5, 1, true).translate(0, long * 0.4, 0);
          add(paint(stand(g, c.clone().addScaledVector(d, W(f) * 0.9), d.clone().addScaledVector(t, 0.5)), { color: (p, u, v) => ramp(SHELL, 0.45 + 0.55 * v), rim: 0.6, glow: 0.04 }));
        }
        for (let i = 0; i < 10; i++) { const f = pick(rnd, 0.08, 0.5), a = C.getPointAt(f), d = v3(0, 0, 0).crossVectors(C.getTangentAt(f), F).multiplyScalar(s * W(f) * pick(rnd, 0.35, 0.95)), z = pick(rnd, -1, 1) > 0 ? 1 : -1; a.add(d).addScaledVector(F, z * W(f) * 0.5); add(paint(grain(pick(rnd, 0.006, 0.0135), rnd).translate(a.x, a.y, a.z), { color: ramp(SALT, pick(rnd, 0.6, 1)), rim: 0.6, glow: 0.06 })); }
      };
      const e = P(0.004, 0.258);   // the ember
      claw(-1, 1, 1, 0); claw(1, 0.8, 0.95, 0.004);
      // the ember
      add(paint(ball(0.0085, 10, 8).translate(e.x, e.y, e.z), { color: '#ffc45a', glow: 2.6, beat: 0.35 }));
      addClear(paint(ball(0.052, 14, 10).translate(e.x, e.y, e.z), { color: '#ff8a1e', halo: true, alpha: 0.42, glow: 0.8, beat: 0.5 }));
      // the rim: plates of shell, one over the next, in a bed of salt
      add(paint(skin(48, 6, (u, v) => { const a = u * TAU, b = (v % 1) * TAU, k = 0.0125 * (1 + 0.5 * noise(sin(a) * 5, cos(a) * 5, b)); const r = rc + cos(b) * k * 1.3; return v3(sin(a) * r, y0 - 0.004 + sin(b) * k, cos(a) * r); }, true), { color: (p) => ramp(SALT, 0.35 + 0.4 * crust(p, 60)), rim: 0.4, glow: 0.03 }));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + pick(rnd, -0.13, 0.13) + 0.35, side = abs(sin(a)) ** 2, h = pick(rnd, 0.026, 0.038) + 0.034 * side, w = pick(rnd, 0.05, 0.062), o = v3(sin(a), 0, cos(a)), t = v3(cos(a), 0, -sin(a)), q = (r, y, d) => o.clone().multiplyScalar(r).addScaledVector(t, d).setY(y0 + y), jut = 0.012 + 0.008 * (i % 2);
        add(paint(blade([q(rc + jut - 0.004, -0.016, 0), q(rc + jut + 0.012, h * 0.4, 0.002), q(rc + jut + 0.006 + 0.012 * side, h, 0.012)], (u) => w * (0.7 + 0.3 * u) * sqrt(max(0, 1 - max(0, (u - 0.4) / 0.6) ** 2.2)) + 0.0015, { seg: 8, across: 8, face: o, curl: -0.42 }), {
          color: (p, u, v) => { const edge = max(smooth(0.8, 1, u), smooth(0.8, 1, abs(v - 0.5) * 2)); return ramp(SHELL, 0.12 + 0.26 * u + 0.1 * sin(u * 24 + 3 * crust(p, 20)) + 0.14 * crust(p, 45)).lerp(ramp(SALT, 0.75), edge * (0.55 + 0.45 * crust(p, 80))); }, rim: 0.7, nacre: 0.15, glow: 0.03 }));
      }
      for (let i = 0; i < 26; i++) { const a = rnd() * TAU, r = rc + pick(rnd, -0.024, 0.01); add(paint(grain(pick(rnd, 0.005, 0.016), rnd).translate(sin(a) * r, y0 + pick(rnd, -0.004, 0.014) - max(0, r - rc) * 0.6, cos(a) * r), { color: ramp(SALT, pick(rnd, 0.45, 1)), rim: 0.5, glow: 0.05 })); }
    },
  },
};
// --- Patterns ----------------------------------------------------------------
// They are drawn as if on a ball, so nothing is pinched at the crown: a place is a unit vector, + y the crown, and
// `flat` says where on the canvas it lies (x round the bell, y down it)
// (The canvas is read as light, not as a picture: #202020 comes out a middle grey, so all but the light itself is very dark)
const DOWN = 80;   // canvas units for a radian down from the crown (115, the rim band, is 1.44)
const spot = (down, round) => v3(sin(down) * cos(round), cos(down), sin(down) * sin(round));
const downOf = (p) => Math.acos(max(-1, min(1, p.y)));
// Add a closed shape to the path, again on the other side where it goes over the canvas's edge, and right up to the top where the crown is inside it
function shape(g, w, points, soft = false) {
  const q = points.map((p) => [Math.atan2(p.z, p.x) / TAU * w, downOf(p) * DOWN]);
  for (let i = 1; i < q.length; i++) q[i][0] -= Math.round((q[i][0] - q[i - 1][0]) / w) * w;
  const turned = Math.round((q.at(-1)[0] - q[0][0] + (((q[0][0] - q.at(-1)[0]) / w - Math.round((q[0][0] - q.at(-1)[0]) / w)) * w)) / w);
  if (turned) { q.push([q[0][0] + turned * w, q[0][1]], [q[0][0] + turned * w, -2], [q[0][0], -2]); soft = false; }
  let lo = 1e9, hi = -1e9; for (const [x] of q) { lo = min(lo, x); hi = max(hi, x); }
  for (let o = -2 * w; o <= 2 * w; o += w) {
    if (hi + o < 0 || lo + o > w) continue;
    const n = q.length, half = (i) => [(q[i][0] + q[(i + 1) % n][0]) / 2 + o, (q[i][1] + q[(i + 1) % n][1]) / 2];
    if (soft) { g.moveTo(...half(n - 1)); for (let i = 0; i < n; i++) g.quadraticCurveTo(q[i][0] + o, q[i][1], ...half(i)); }
    else q.forEach(([x, y], i) => (i ? g.lineTo(x + o, y) : g.moveTo(x + o, y)));
    g.closePath();
  }
}
// a line with a width (radians, (t) => half of it), along places on the ball
function streak(g, w, line, half) {
  const a = [], b = [], n = line.length - 1, side = v3(0, 0, 0), along = v3(0, 0, 0);
  for (let i = 0; i <= n; i++) { along.subVectors(line[min(n, i + 1)], line[max(0, i - 1)]); side.crossVectors(along, line[i]).normalize().multiplyScalar(half(i / n)); a.push(line[i].clone().add(side).normalize()); b.unshift(line[i].clone().sub(side).normalize()); }
  shape(g, w, a.concat(b));
}

export const patterns = {
  // the pan's cracked salt, and the Weave's light finding its way down through it from the crown
  weavecracks: {
    name: 'Weave cracks',
    grown: null,   // its shapes, worked out once: { plates: [[tone, [path…]]…], light: [[power, [path…]]…], grit }
    grow(w) {
      const rnd = dice(404), seeds = [], cells = [];
      // where the plates are: as close as they like near the crown, further apart below
      for (let i = 0; i < 2600; i++) { const p = spot(Math.acos(1 - rnd() * 1.12), rnd() * TAU), gap = mix(0.12, 0.34, smooth(0, 1.2, downOf(p))) * pick(rnd, 0.58, 1.3); if (seeds.every((q) => q.distanceTo(p) > gap)) seeds.push(p); }
      const near = (a, b) => 0.0085 + 0.02 * smooth(-0.3, 0.6, noise((a.x + b.x) * 2.6, (a.y + b.y) * 2.6, (a.z + b.z) * 2.6));   // how wide the crack between two is
      const wob = (p, k) => p.clone().add(v3(noise(p.x * 17, p.y * 17, p.z * 17), noise(p.y * 17, p.z * 17, p.x * 17 + 5), noise(p.z * 17, p.x * 17, p.y * 17 + 9)).multiplyScalar(k)).normalize();
      const plate = (s, inset) => {   // its outline: all that is nearer to it than to any other
        const X = v3(s.y, -s.x, 0.001).normalize(), Y = v3(0, 0, 0).crossVectors(s, X); let P = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (const q of seeds) {
          if (q === s || q.distanceTo(s) > 0.85) continue;
          const nx = X.dot(q), ny = Y.dot(q), d = 1 - s.dot(q) - (inset ? (near(s, q) + inset) * hypot(nx, ny) : 0), out = [];   // the line half way: x nx + y ny = d
          P.forEach((a, i) => { const b = P[(i + 1) % P.length], da = d - a[0] * nx - a[1] * ny, db = d - b[0] * nx - b[1] * ny; if (da >= 0) out.push(a); if (da * db < 0) { const t = da / (da - db); out.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]); } });
          P = out; if (P.length < 3) return null;
        }
        return P.map(([x, y]) => s.clone().addScaledVector(X, x).addScaledVector(Y, y).normalize());
      };
      const rough = (P, k) => P.flatMap((a, i) => { const b = P[(i + 1) % P.length], n = max(2, Math.round(a.distanceTo(b) / 0.035)); return Array.from({ length: n }, (_, j) => wob(a.clone().lerp(b, (j + 0.15) / n), k)); });
      // the cracks, as ways between knots; the light sets out from the crown and goes down them
      const knots = [], ways = [], knot = (p) => { let i = knots.findIndex((q) => q.distanceTo(p) < 0.004); if (i < 0) { i = knots.push(p) - 1; ways.push(new Set()); } return i; };
      for (const s of seeds) { const P = plate(s, 0); if (!P) continue; cells.push(s); const ids = P.map(knot); ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length]; if (a !== b) { ways[a].add(b); ways[b].add(a); } }); }
      const lit = [], been = new Set(), walk = (at, power) => {
        for (let n = 0; n < 40 && power > 0.08; n++) {
          const on = [...ways[at]].filter((b) => !been.has(b) && downOf(knots[b]) > downOf(knots[at]) - 0.02).sort((a, b) => downOf(knots[b]) - downOf(knots[a]));
          if (!on.length || downOf(knots[at]) > 1.5) return;
          const to = on[rnd() < 0.72 ? 0 : on.length - 1]; been.add(to); lit.push([at, to, power, power * 0.95]);
          if (on.length > 1 && rnd() < 0.3) { const other = on.find((b) => b !== to); been.add(other); lit.push([at, other, power * 0.6, power * 0.45]); walk(other, power * 0.45); }
          at = to; power *= pick(rnd, 0.9, 0.985);
        }
      };
      const top = knots.map((_, i) => i).sort((a, b) => downOf(knots[a]) - downOf(knots[b])).slice(0, 7);
      for (const i of [0, 2, 3, 5, 6]) { been.add(top[i]); walk(top[i], pick(rnd, 0.75, 1)); }
      const line = (a, b) => { const n = max(2, Math.round(knots[a].distanceTo(knots[b]) / 0.03)); return Array.from({ length: n + 1 }, (_, j) => wob(knots[a].clone().lerp(knots[b], j / n), 0.012 * sin(Math.PI * j / n))); };
      const ring = (p, r) => { const X = v3(p.y, -p.x, 0.001).normalize(), Y = v3(0, 0, 0).crossVectors(p, X); return Array.from({ length: 10 }, (_, j) => p.clone().addScaledVector(X, cos(j / 10 * TAU) * r).addScaledVector(Y, sin(j / 10 * TAU) * r).normalize()); };
      const path = (fn) => { const p = new Path2D(); fn(p); return p; };
      const plates = cells.map((s) => [pick(rnd, 0.42, 1) * mix(0.75, 1, smooth(0, 0.8, downOf(s))), [[0, 0.01], [0.0045, 0.01], [0.011, 0.012], [0.028, 0.022], [0.058, 0.034]].map(([inset, k]) => { const P = plate(s, inset); return P && path((g) => shape(g, w, rough(P, k), true)); })]);
      const light = lit.map(([a, b, p, p1]) => { const way = line(a, b); return [p, [0.06, 0.03, 0.0135, 0.0055].map((wide) => path((g) => { streak(g, w, way, (t) => wide * (0.45 + 0.55 * mix(p, p1, t))); shape(g, w, ring(knots[b], wide * (0.45 + 0.55 * p1))); }))]; });
      const grit = [0, 1, 2, 3].map(() => path((g) => { for (let i = 0; i < 190; i++) { const down = Math.acos(1 - rnd()), r = pick(rnd, 0.16, 0.48), x = rnd() * w, y = down * DOWN, rx = r * 0.5 / max(0.1, sin(down)); g.rect(x - rx, y - r, rx * 2, r * 2); } }));
      return { plates, light, grit };
    },
    paint(g, w, h, c) {
      const { plates, light, grit } = (this.grown ||= this.grow(w)), salt = (hex, t) => c.mix(hex, c.base, t);
      g.fillStyle = salt('#010102', 0.015); g.fillRect(0, 0, w, 116);
      // each plate is worn round: its side, its lip, and then a little hollow
      const tones = ['#15161a', '#4a4c52', '#66686d', '#505257', '#424448'].map((hex) => salt(hex, 0.07));
      for (const [tone, rings] of plates) rings.forEach((p, i) => { if (p) { g.fillStyle = c.mix('#000000', tones[i], tone); g.fill(p); } });
      grit.forEach((p, i) => { g.globalAlpha = 0.14 + 0.09 * i; g.fillStyle = i % 2 ? '#7d828a' : '#020203'; g.fill(p); });
      // the light: wide and dim, so that it lies on the plates' sides; then the thread of it itself
      [['#04201c', 0.6], ['#0a463e', 0.7], ['#2a9e8a', 1.3], ['#a8ffe8', 1]].forEach(([hex, alpha], i) => { g.globalCompositeOperation = i < 2 ? 'lighter' : 'source-over'; g.fillStyle = hex; for (const [power, wide] of light) { g.globalAlpha = min(1, alpha * power); g.fill(wide[i]); } });
      g.globalAlpha = 1;
    },
  },

  // salt creeping up out of the rim as frost does, fern on fern, down to single grains at the crown
  saltbloom: {
    name: 'Salt bloom',
    grown: null,   // its shapes, worked out once: { beds: [[path…] back to front], grains: [dim, bright] }
    grow(w) {
      const rnd = dice(47), beds = [[], [], []], X = w / TAU;
      // a line of crystals from `round`, `down` on the ball, heading `way` (0 up to the crown), bending as it goes; a twig is one splinter
      const put = (g, out) => { for (let o = -w; o <= w; o += w) { if (out[0] + o < -40 || out[0] + o > w + 40) continue; g.moveTo(out[0] + o, out[1]); for (let i = 2; i < out.length; i += 2) g.lineTo(out[i] + o, out[i + 1]); g.closePath(); } };
      const grow = (g, round, down, way, long, half, bend, depth) => {
        if (!depth) { const k = 1 / max(0.1, sin(down)), a = sin(way), b = cos(way); return put(g, [(round + b * half * k) * X, (down + a * half) * DOWN, (round + a * long * k) * X, (down - b * long) * DOWN, (round - b * half * k) * X, (down - a * half) * DOWN]); }
        const n = max(2, Math.round(long / 0.06)), step = long / n, at = [[round, down, way]];
        for (let i = 1; i <= n; i++) { const [r, d, a] = at[i - 1], m = a + bend / n / 2; at.push([r + sin(m) * step / max(0.1, sin(d)), d - cos(m) * step, a + bend / n]); }
        const edge = (i, s) => { const [r, d, a] = at[i], k = half * (1 - i / n * 0.8) * s; out.push((r + cos(a) * k / max(0.1, sin(d))) * X, (d + sin(a) * k) * DOWN); }, out = [];
        for (let i = 0; i <= n; i++) edge(i, 1); for (let i = n; i >= 0; i--) edge(i, -1); put(g, out);
        // its side branches: longest a third of the way up, gone at the tip
        const many = floor(long / (depth > 1 ? 0.047 : 0.026));
        for (let i = 1; i < many; i++) { const t = i / many, j = min(n - 1, floor(t * n)), f = t * n - j;
          for (const s of [-1, 1]) { if (rnd() < 0.14) continue; const l = long * (depth > 1 ? 0.4 : 0.34) * sin(Math.PI * min(1, t * 0.72 + 0.22)) ** 1.2 * pick(rnd, 0.6, 1.15); if (l > 0.015) grow(g, mix(at[j][0], at[j + 1][0], f), mix(at[j][1], at[j + 1][1], f), way + bend * t + s * pick(rnd, 0.72, 1.1), l, half * 0.62, -s * pick(rnd, 0, 0.6), depth - 1); } }
      };
      const fern = (bed, ...a) => { const p = new Path2D(); grow(p, ...a); beds[bed].push(p); };
      // a low thicket, then the tall ones, no two alike
      for (let i = 0; i < 36; i++) fern(0, ((i + rnd()) / 36) * TAU, 1.5, pick(rnd, -0.8, 0.8), pick(rnd, 0.14, 0.4), 0.0045, pick(rnd, -1, 1), 1);
      for (let i = 0; i < 14; i++) fern(1, ((i + rnd()) / 14) * TAU, 1.5, pick(rnd, -0.6, 0.6), pick(rnd, 0.34, 0.74), 0.0042, pick(rnd, -1.2, 1.2), 2);
      for (let i = 0; i < 10; i++) fern(2, ((i + pick(rnd, 0, 0.5)) / 10) * TAU, 1.5, pick(rnd, -0.4, 0.4), pick(rnd, 0.45, 0.85) + (i % 3 === 0 ? 0.42 : 0), 0.0056, pick(rnd, -0.8, 0.8), 2);
      // the grains that went on ahead: small squares, any way up
      const grains = [new Path2D(), new Path2D()];
      for (let i = 0; i < 620; i++) {
        const down = max(0.06, 1.35 * rnd() ** 0.62), r = pick(rnd, 0.0035, 0.0085) * (rnd() < 0.06 ? 1.9 : 1) * DOWN, a = rnd() * TAU, x = rnd() * w, wide = 1 / sin(down) * X / DOWN, p = grains[rnd() < 0.4 ? 1 : 0];
        for (let j = 0; j < 4; j++) p[j ? 'lineTo' : 'moveTo'](x + cos(a + j * TAU / 4) * r * wide, down * DOWN + sin(a + j * TAU / 4) * r); p.closePath();
      }
      return { beds, grains };
    },
    paint(g, w, h, c) {
      const { beds, grains } = (this.grown ||= this.grow(w)), ice = c.mix(c.acc, '#e8f1f8', 0.5), mid = c.mix('#000000', ice, 0.34), low = c.mix('#000000', c.mix(ice, c.base, 0.4), 0.14);
      const down = (y0, y1, ...stops) => { const f = g.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s)); return f; }, dark = (hex, t) => c.mix(hex, '#000102', t);
      g.fillStyle = down(0, 116, dark(c.base, 0.95), dark(c.base, 0.97), dark(ice, 0.9)); g.fillRect(0, 0, w, 116);
      beds.forEach((bed, i) => { const tint = [low, mid, ice][i]; g.fillStyle = down(30, 112, c.mix('#000000', tint, 0.62), tint); for (const p of bed) g.fill(p); });   // brightest by the rim, where it is thickest
      g.fillStyle = mid; g.fill(grains[0]); g.fillStyle = ice; g.fill(grains[1]);
    },
  },
};
