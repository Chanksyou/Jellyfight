// The new world's cosmetics from the Morrowstrand (act 4): the Nightmantle, the Holdfast, the Broodkeeper and the Farbell.
// What a piece is made of, and how to make one: wild-looks.js.
import * as THREE from 'three';
import { v3, dice, noise, mix, ramp, smooth, tube, blade, ball, sculpt, stand, paint } from './wild-looks.js';

const { sin, cos, abs, min, max, PI, hypot } = Math, TAU = PI * 2;
// a sheet of rows of points, each [x, y, z, u, v]; `round`: its columns close into a ring
function sheet(rows, round = false) {
  const pos = [], uv = [], ix = [], n = rows[0].length;
  for (const r of rows) for (const [x, y, z, u, v] of r) { pos.push(x, y, z); uv.push(u, v); }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (round ? n : n - 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

// --- Night ray ---
// the Nightmantle's own outline (nightmantle-sculpt.js): at each share of the way out to a tip, its front and back edges, and how thick it is
const K = [0, 0.06, 0.12, 0.155, 0.22, 0.35, 0.5, 0.65, 0.8, 0.9, 0.96, 1];
const LE = [1.40, 1.39, 1.33, 1.12, 1.00, 0.97, 0.78, 0.40, -0.14, -0.60, -0.93, -1.20], TE = [-1.42, -1.36, -1.26, -1.19, -1.02, -0.74, -0.55, -0.52, -0.66, -0.88, -1.05, -1.22], TH = [0.60, 0.60, 0.57, 0.53, 0.45, 0.29, 0.18, 0.11, 0.066, 0.042, 0.026, 0.004];
const along = (L, s) => { let i = 0; while (i < K.length - 2 && s > K[i + 1]) i++; return mix(L[i], L[i + 1], min(1, (s - K[i]) / (K[i + 1] - K[i]))); };
const foil = (q) => 2.969 * Math.sqrt(q) - 1.260 * q - 3.516 * q * q + 2.843 * q ** 3 - 1.036 * q ** 4;

function nightray({ add, addClear, seat }) {
  const SPAN = 0.345, LONG = 0.1, BACK = -0.045, rnd = dice(11);
  // its wings bend down round the bell as far as they can without touching it
  const arch = (bend) => { const P = [[0, 0, 0]]; for (let i = 1; i <= 60; i++) { const s = i / 60, t = bend * s ** 1.15, [x, y] = P[i - 1]; P.push([x + cos(t) * SPAN / 60, y - sin(t) * SPAN / 60, t]); } return P; };
  let A = arch(0.3), rise = 0;
  const clears = (P, up) => P.every(([x, y], i) => { const s = i / 60; return [LE, TE].every((L) => y + up >= seat(hypot(x, along(L, s) * LONG + BACK)) + 0.026); });
  const top = seat(0.001);
  for (rise = top + 0.03; rise < top + 0.09; rise += 0.01) { let ok = false; for (let b = 1.35; b >= 0.5; b -= 0.05) if (clears(arch(b), rise)) { A = arch(b); ok = true; break; } if (ok) break; }
  const spar = (s) => { const q = min(1, abs(s)) * 60, i = min(59, Math.floor(q)), f = q - i, a = A[i], b = A[i + 1]; return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]; };
  const at = (s, c, up, lift = 0) => {
    const e = abs(s), side = s < 0 ? -1 : 1, [x, y, t] = spar(s), F = along(LE, e), B = along(TE, e), z = mix(B, F, c);
    let h = along(TH, e) * foil(1 - c) * (up > 0 ? 0.062 : -0.034) * 0.84;
    if (up > 0) {      // what lies under its skin: its spine, its shoulders, the rays its wings are strung on
      const X = e * 3.5, fan = smooth(0.7, 1.4, X) * smooth(3.5, 2.7, X) * smooth(0, 0.12, c) * smooth(1, 0.88, c) * smooth(1, 0.8, e);
      h += 0.0075 * Math.exp(-((X / 0.14) ** 2)) * smooth(0, 0.1, c) * smooth(1, 0.85, c) + 0.007 * Math.exp(-(((X - 0.95) / 0.3) ** 2) - (((z - 0.15) / 0.5) ** 2)) + 0.0028 * fan * (0.4 + sin(Math.atan2(z + 2.6, X + 0.4) * 34));
    }
    h += lift + 0.010 * e * e * sin(e * 5 + side * 0.8) + 0.007 * e * sin(c * 5 + side);      // (never quite level)
    return v3(side * (x + sin(t) * h), rise + y + cos(t) * h, z * LONG + BACK);
  };
  const sway = (s, c) => 0.05 * abs(s) ** 1.7 + 0.004, phase = (s, c) => -abs(s) * 2.6 + c * 1.3 + (s < 0 ? 0.5 : 0);
  // how much dawn gets out here: strongest along its torn back edge, uneven, never quite the same on both sides
  const leak = (s, c) => { const chord = (along(LE, abs(s)) - along(TE, abs(s))) * LONG, back = c * chord, fore = (1 - c) * chord, n = 0.55 + 0.6 * noise(s * 8 + 3, 1.5); return max(smooth(0.026 * n * n + 0.002, 0, back), 0.7 * smooth(0.009 * n * n + 0.0015, 0, fore)); };
  const TOP = 15, UNDER = 6, ring = [...Array.from({ length: TOP }, (_, i) => (i / TOP) * PI), ...Array.from({ length: UNDER }, (_, i) => PI + (i / UNDER) * PI)], COLS = 46;
  add(paint(sheet(Array.from({ length: COLS + 1 }, (_, i) => { const q = (i / COLS) * 2 - 1, s = Math.sign(q) * abs(q) ** 0.92 * 0.997; return ring.map((k) => { const c = 0.5 * (1 + cos(k)), up = k < PI ? 1 : -1, p = at(s, c, up); return [p.x, p.y, p.z, s, up > 0 ? c : c + 2]; }); }), true), {
    color: (p, s, v) => {
      const under = v > 1.5, c = under ? v - 2 : v, L = leak(s, c);
      const sky = under ? ramp(['#2a2744', '#4a3f63'], 0.5 + 0.5 * noise(p.x * 30, p.z * 30)) : ramp(['#05060f', '#0d1024', '#1d1b41', '#38306a'], 0.42 + 0.55 * noise(p.x * 15 + 7, p.z * 15, 3) + 0.12 * sin(p.x * 14 - p.z * 20));
      return sky.lerp(ramp(['#4a1440', '#b8323f', '#ff6a45', '#ffc27a'], L), smooth(0.02, 0.5, L));
    },
    glow: (p, s, v) => { const L = leak(s, v > 1.5 ? v - 2 : v); return (v > 1.5 ? 0.1 : 0.22) + 0.9 * L * L; }, matte: 0.9,
    rim: 0.5, sway: (p, s, v) => sway(s, v % 2), phase: (p, s, v) => phase(s, v > 1.5 ? v - 2 : v) }));
  // the stars on its back, thicker along a river of them
  for (let i = 0; i < 64; i++) {
    const river = i % 3 > 0, s = (rnd() * 2 - 1) * 0.86, c = river ? 0.52 + s * 0.42 + (rnd() - 0.5) * 0.16 : 0.12 + rnd() * 0.76;
    if (c < 0.1 || c > 0.9) continue;
    const e = 0.02, p = at(s, c, 1, 0.0012), n = at(s, c - e, 1).sub(at(s, c + e, 1)).cross(at(min(0.95, s + e), c, 1).sub(at(s - e, c, 1))).normalize(), big = i % 13 === 0, r = big ? 0.0036 : 0.0010 + rnd() * 0.0013;
    if (n.y < 0) n.negate();
    add(paint(stand(new THREE.CircleGeometry(r, big ? 8 : 5).rotateX(-PI / 2), p, n), { color: rnd() < 0.2 ? '#ffd9b0' : '#dfe8ff', glow: big ? 2.6 : 1.2 + rnd(), beat: big ? 0.35 : 0.6 * rnd(), sway: sway(s, c), phase: phase(s, c) }));
  }
  // light going out of it into the water, all along its edge
  for (const [L, c, far] of [[TE, 0, 0.026], [LE, 1, 0.014]]) addClear(paint(sheet(Array.from({ length: 61 }, (_, i) => { const s = ((i / 60) * 2 - 1) * 0.997, p = at(s, c, 1), q = p.clone(), n = 0.55 + 0.45 * noise(s * 9 + 3, 1.5), w = far * n * (0.35 + 0.65 * smooth(1, 0.8, abs(s)));
    return [0, 0.35, 1].map((f) => [p.x + Math.sign(s) * w * f * 0.35 * abs(s), p.y, p.z + (c ? 1 : -1) * w * f, s, f]); })), {
    color: (p, s, f) => ramp(['#ff9a5a', '#e0503f', '#7a2360'], f), glow: 1, alpha: (p, s, f) => 0.5 * (1 - f) ** 1.6, sway: (p, s) => sway(s, c), phase: (p, s) => phase(s, c) }));
  // the two horns before its mouth
  for (const s of [-1, 1]) { const p = at(s * 0.125, 0.9, 1); add(paint(blade([p, v3(p.x + s * 0.006, p.y + 0.001, p.z + 0.026), v3(p.x + s * 0.001, p.y - 0.010, p.z + 0.047), v3(p.x - s * 0.012, p.y - 0.018, p.z + 0.053)], (u) => 0.0085 * (1 - u * 0.75), { seg: 9, across: 2, face: v3(s * 0.7, 1, 0), curl: 0.5 }), { color: (p, u) => ramp(['#141629', '#2c2a52', '#c4553f'], u), glow: (p, u) => 0.1 + 0.6 * u ** 3, rim: 0.8, sway: 0.004 })); }
  // a long thin tail, trailing down behind the bell
  const root = at(0, 0.03, 1, -0.004), line = [root.clone().setZ(root.z + 0.03), root];
  for (let i = 1; i <= 7; i++) { const z = root.z - i * 0.038; line.push(v3(0.012 * sin(i * 0.9) * i * 0.4, max(seat(abs(z)) + 0.03, root.y - 0.0035 * i * i), z)); }
  add(paint(tube(line, (u) => 0.0062 * (1 - u) ** 0.8 + 0.0009, { seg: 34, sides: 5 }), { color: (p, u) => ramp(['#1d1b41', '#141629', '#5a2c50', '#ff8a5a'], u), glow: (p, u) => 0.15 + 0.9 * u ** 4, rim: 0.7, sway: (p, u) => 0.05 * u * u + 0.004, phase: (p, u) => 1.3 - u * 4 }));
}

// --- Pearl crest ---
function pearlcrest({ add, bellR, toTop, crownH, faceTop }) {
  const rnd = dice(23), path = [];
  // the line it grows on: up from over the eyes, across the crown and down the back
  const low = max(faceTop + 0.012, crownH - 0.12);
  for (let y = low; y < crownH - 0.001; y += 0.006) path.push(v3(0, y - toTop, bellR(y)));
  path.push(v3(0, crownH - toTop, 0));
  for (let y = crownH - 0.003; y > crownH - 0.27; y -= 0.006) path.push(v3(0, y - toTop, -bellR(y)));
  const len = [0]; for (let i = 1; i < path.length; i++) len.push(len[i - 1] + path[i].distanceTo(path[i - 1]));
  const on = (d) => { let i = 1; while (i < path.length - 1 && len[i] < d) i++; return path[i - 1].clone().lerp(path[i], (d - len[i - 1]) / (len[i] - len[i - 1] || 1)); };
  const all = len.at(-1), N = 27, crown = len[path.findIndex((p) => p.z === 0)] / all;
  const way = (d) => on(min(all, d + 0.03)).sub(on(max(0, d - 0.03))).normalize();
  // the skin it stands on, a low ridge
  add(paint(tube(Array.from({ length: 24 }, (_, i) => on(all * i / 23)), (u) => 0.017 * sin(PI * min(1, 0.06 + u * 0.92)) ** 0.7, { seg: 44, sides: 8, bump: (u, v) => 0.16 * noise(u * 60, v * 8) }), { color: (p) => ramp(['#0d0a0c', '#2a2226', '#57302b'], 0.45 + 0.5 * noise(p.z * 80, p.y * 80, p.x * 80)), rim: 0.5, glow: 0.03, matte: 0.5 }));
  for (let i = 0; i < N; i++) {
    const q = (i + 0.3 + rnd() * 0.4) / N, d = q * all, p = on(d), t = way(d), n = v3(0, -t.z, t.y);
    const hill = 0.34 + 0.66 * Math.exp(-(((q - crown - 0.1) / 0.34) ** 2)), tall = 0.205 * hill * (0.62 + 0.55 * rnd()) * ([7, 16].includes(i) ? 0.5 : 1), lean = (i % 2 ? 1 : -1) * (0.05 + 0.2 * rnd()) * (1 + 2.2 * smooth(crown - 0.1, crown + 0.35, q)) + 0.05, back = 0.25 + 0.3 * rnd(), lay = 0.25 + 0.75 * smooth(crown - 0.25, crown + 0.3, q) + 0.25 * rnd(), wide = 0.0062 + 0.05 * tall;
    const dir = n.clone().multiplyScalar(0.75).addScaledVector(t, lay).add(v3(lean, 0.1, 0)).normalize(), P = [0, 0.33, 0.68, 1].map((f) => p.clone().addScaledVector(dir, tall * f - 0.004).addScaledVector(t, back * f * f * tall).add(v3(lean * 0.5 * f * f * tall, 0, 0)));
    const own = rnd() * 6;
    add(paint(tube(P, (u) => wide * (1 - u * 0.94) ** 0.8 * (1 + 0.13 * sin(u * 26 + own) * u), { seg: 11, sides: 6, flat: 0.5 }), {
      color: (p, u) => ramp(['#0b080a', '#1d1719', '#5a434e', '#a9bccb', '#f1dfd6'], u * (1.1 + 0.4 * smooth(crown - 0.1, 1, q)) + 0.06 * sin(u * 34 + own)), nacre: (p, u) => smooth(0.3, 0.6, u), rim: (p, u) => 0.4 + 0.6 * u, glow: (p, u) => 0.02 + 0.46 * smooth(0.4, 1, u), matte: (p, u) => 0.6 * (1 - u), sway: (p, u) => 0.012 * u * u * (tall / 0.18), phase: q * 7 }));
  }
  // scales where they come out of the skin
  for (let i = 0; i < 38; i++) {
    const s = i % 2 ? 1 : -1, d = (0.05 + 0.9 * (i + rnd()) / 38) * all, p = on(d), t = way(d), n = v3(0, -t.z, t.y), r = 0.006 + rnd() * 0.0055, x = s * (0.011 + rnd() * 0.007);
    add(paint(stand(sculpt(new THREE.ConeGeometry(r, r * 1.3, 5, 2), (q) => { q.z *= 1.4; }), p.addScaledVector(n, -0.001 - abs(x) * 0.2).add(v3(x, 0, 0)), n.clone().add(v3(s * 0.7, 0, -0.5))), { color: (q) => ramp(['#0f0b0d', '#2a1f22', '#5d4a4a'], q.distanceTo(p) / r * 0.6), rim: 0.5, glow: 0.02, matte: 0.4 }));
  }
}

// --- Held pearls ---
const LEAF = ['#120c14', '#2b2433', '#39432b', '#6d5a33', '#a85c58'];
function heldpearls({ add, addClear, seat, faceTop, toTop }) {
  const rnd = dice(31), up = v3(0, 1, 0);
  // [x, z, radius, lit]
  const clutch = [[0.008, -0.018, 0.057, 1], [-0.074, 0.016, 0.037, 0], [0.050, 0.052, 0.030, 0], [-0.052, -0.076, 0.034, 1], [0.040, -0.088, 0.024, 0], [-0.016, 0.068, 0.020, 0], [-0.094, -0.038, 0.015, 0]];
  for (const [x, z, r, lit] of clutch) {
    const y = min(seat(hypot(x, z)), seat(0.075) + 0.04) + r * 0.8, own = rnd() * 6;
    if (!lit) { add(paint(sculpt(ball(r, r > 0.028 ? 16 : 11, r > 0.028 ? 11 : 8), (p) => { p.multiplyScalar(1 + 0.05 * noise(p.x * 30 + own, p.y * 30, p.z * 30)); }).translate(x, y, z), { color: (p) => ramp(['#1b1626', '#5a5370', '#a7a5bd', '#d9c9c6'], 0.5 + (p.y - y) / r * 0.5), nacre: 1, rim: 0.7, glow: 0.04 })); continue; }
    // the young one: curled round itself, its long nose down on its tail
    const E = new THREE.Euler(-0.95, 0.25 * sin(own), 0.5), spin = (a, k) => v3(cos(a) * k * r, sin(a) * k * r, 0).applyEuler(E).add(v3(x, y, z));
    const body = Array.from({ length: 18 }, (_, i) => { const f = i / 17; return spin(0.6 + f * 7.2, 0.1 + 0.46 * smooth(0, 0.6, f) - 0.1 * smooth(0.85, 1, f)); });
    add(paint(tube(body, (u) => r * (0.02 + 0.13 * smooth(0, 0.62, u) - 0.05 * smooth(0.72, 0.82, u) + 0.05 * smooth(0.84, 0.9, u) - 0.1 * smooth(0.91, 0.97, u)), { seg: 34, sides: 6 }), { color: (p, u) => ramp(['#ff9a4a', '#ff6a24', '#a82c12'], u), glow: (p, u) => 1.7 - u * 0.5, beat: 0.4, phase: own }));
    addClear(paint(sculpt(ball(r, 20, 12), (p) => { p.multiplyScalar(1 + 0.03 * noise(p.x * 30 + own, p.y * 30, p.z * 30)); }).translate(x, y, z), { color: (p) => ramp(['#8a2c1c', '#7d5560', '#cdb9bd'], 0.5 + (p.y - y) / r * 0.5), nacre: 0.75, rim: 1.3, glow: 0.08, beat: 0.3, phase: own, alpha: (p) => 0.34 }));
  }
  // the weed that holds them, his own leaves: broad torn ones laid out under the clutch and up round it, higher on one side
  for (let i = 0; i < 17; i++) {
    const low = i < 9, a = low ? i / 9 * TAU + rnd() * 0.5 : 1.2 + (i - 9) * 0.21 + rnd() * 0.2, out = v3(sin(a), 0, cos(a)), sd = v3(cos(a), 0, -sin(a)), own = rnd() * 9, tw = (rnd() - 0.5) * 0.09;
    const at = (r, y, s) => out.clone().multiplyScalar(r).addScaledVector(sd, s).setY(y), L = low ? 0.075 + rnd() * 0.05 : 0.10 + 0.12 * sin((i - 8) / 9 * PI) * (0.6 + 0.6 * rnd()), wide = (low ? 0.022 : 0.015) + rnd() * 0.009, r0 = 0.075, y0 = seat(r0);
    const brow = cos(a) > 0.2 ? faceTop - toTop + 0.012 : -9, P = (low ? [at(0.05, y0 + 0.006, 0), at(0.10, seat(0.10) + 0.010, tw * 0.3), at(0.10 + L * 0.5, seat(0.10 + L * 0.5) + 0.020, tw), at(0.10 + L * 0.9, seat(0.10 + L * 0.9) + 0.034 + rnd() * 0.02, tw * 1.7)]
      : [at(r0, y0, 0), at(0.112, seat(0.112) + 0.022, tw * 0.3), at(0.122, y0 + L * 0.62, tw), at(0.095 - rnd() * 0.05, y0 + L, tw * 1.6)]).map((p) => p.setY(max(p.y, brow)));      // (clear of the eyes)
    add(paint(blade(P, (u) => wide * sin(PI * min(1, 0.12 + u * 0.87)) ** 0.7 * (1 - 0.6 * max(0, sin(u * 27 + own)) ** 3 * smooth(0.15, 0.5, u)), { seg: 15, across: 4, face: (u) => (low ? v3(0, 1, 0) : out.clone().multiplyScalar(-1).add(v3(0, 0.6 * u, 0))), fold: 0.3, wave: [2.1, 0.007] }), {
      color: (p, u, v) => ramp(LEAF, 0.05 + u * 0.72 + 0.2 * noise(own + u * 6, v * 3)).multiplyScalar(abs(v - 0.5) < 0.1 ? 0.5 : 1), rim: 0.6, glow: (p, u) => 0.03 + 0.1 * u, matte: 0.45, sway: (p, u) => 0.016 * u * u, phase: own }));
  }
  // and three limbs of it that trail down behind
  for (const [a, L] of [[2.55, 0.24], [3.2, 0.34], [3.75, 0.22]]) {
    const out = v3(sin(a), 0, cos(a)), sd = v3(cos(a), 0, -sin(a)), own = rnd() * 9, y0 = seat(0.08);
    const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((f) => { const r = 0.09 + L * f * 0.72; return out.clone().multiplyScalar(r).addScaledVector(sd, 0.03 * f * sin(f * 3 + own)).setY(max(seat(r), y0 - L * 0.9 * f) + 0.012 + 0.02 * f); })), sway = (u) => 0.024 * u * u + 0.001;
    add(paint(tube(curve, (u) => 0.0055 * (1 - u * 0.75), { seg: 12, sides: 4 }), { color: (p, u) => ramp(['#1c1220', '#4d2f48', '#86622f'], u), rim: 0.5, glow: 0.04, matte: 0.4, sway: (p, u) => sway(u), phase: own }));
    const n = Math.round(3 + L * 14);
    for (let j = 0; j <= n; j++) {
      const f = min(1, 0.24 + 0.76 * j / n), last = j === n, base = curve.getPointAt(f), t = curve.getTangentAt(f), s = j % 2 ? 1 : -1, long = (last ? 0.066 : 0.040 + rnd() * 0.030), wide = long * (0.24 + 0.09 * rnd()), hue = rnd() * 0.3, ow = rnd() * 9, cr = rnd() * 0.02;
      const dir = last ? t : sd.clone().multiplyScalar(s * 0.85).addScaledVector(t, 0.6).normalize();
      add(paint(blade([base, base.clone().addScaledVector(dir, long * 0.5).add(v3(0, long * 0.14, 0)), base.clone().addScaledVector(dir, long).add(v3(0, cr, 0))], (u) => wide * sin(PI * min(1, 0.06 + u * 0.92)) ** 0.75 * (1 - 0.5 * max(0, sin(u * 15 + ow)) ** 3), { seg: 7, across: 2, face: up.clone().addScaledVector(t, -0.3), fold: 0.3, curl: 0.2 }), {
        color: (p, u, v) => ramp(LEAF, 0.12 + hue + u * 0.6 - (abs(v - 0.5) < 0.1 ? 0.16 : 0)), rim: 0.6, glow: (p, u) => 0.03 + 0.1 * u, matte: 0.45, sway: (p, u) => sway(f) + 0.007 * u, phase: (p, u) => own + u * 0.8 }));
    }
  }
}

// --- Last dark ---
function lastdark({ add, addClear, seat }) {
  const rnd = dice(41), r = 0.098, LEAN = 0.4, y0 = seat(0.05) + r * cos(LEAN) + 0.004, z0 = -0.075, BEAD = 0.95, TURN = 0.3;
  // flat in x and y while it is made; its top leans to the front, so its back looks up at the play camera
  const set = (g) => g.rotateX(LEAN).translate(0, y0, z0);
  // the light round it, as it is round the sun: long soft streamers to both sides, short combed ones over its poles
  const lobes = [[0, 0.95, 0.30], [0.42, 0.62, 0.16], [-0.5, 0.5, 0.2], [PI + 0.1, 0.8, 0.26], [PI - 0.42, 0.62, 0.17], [PI + 0.62, 0.55, 0.15]], off = (a, b) => abs(((a - b) % TAU + TAU + PI) % TAU - PI);
  const reach = (a) => r * (0.27 + lobes.reduce((m, [b, k, w]) => m + k * Math.exp(-off(a - TURN, b) / w), 0) + 0.07 * noise(cos(a) * 9, sin(a) * 9) + 0.05 * noise(cos(a) * 30, sin(a) * 30));
  const F = [0, 0.06, 0.2, 0.5, 1], M = 200;
  addClear(paint(set(sheet(F.map((f) => Array.from({ length: M }, (_, i) => { const a = (i / M) * TAU, R = r * 0.995 + reach(a) * f; return [cos(a) * R, sin(a) * R, 0, i / M, f]; })), true)), {
    color: (p, u, f) => ramp(['#ffe9c8', '#ffb870', '#e07a62', '#7a62b0'], f ** 0.6), glow: 1.35, alpha: (p, u, f) => (1 - f) ** 1.45 * (0.8 + 0.3 * noise(cos(u * TAU) * 34, sin(u * TAU) * 34)) }));
  const b = v3(cos(BEAD) * r * 1.01, sin(BEAD) * r * 1.01, 0);
  const flare = (R, a0) => addClear(paint(set(sheet([0, 0.3, 1].map((f) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return [b.x + cos(a) * R * f, b.y + sin(a) * R * f, 0, i / 24, f]; })), true)), { color: '#ffd9a8', glow: 1.6, alpha: (p, u, f) => a0 * (1 - f) ** 1.8 }));
  flare(0.08, 0.85);
  addClear(paint(set(new THREE.CircleGeometry(r, 72)), { color: '#000000' }));      // (all of it see-through, so that the jelly's own glow is behind it)
  addClear(paint(set(sheet([0, 1].map((f) => Array.from({ length: 144 }, (_, i) => { const a = (i / 144) * TAU, w = 0.0008 + 0.0014 * max(0, noise(cos(a) * 5 + 2, sin(a) * 5)) + 0.005 * Math.exp(-((off(a, BEAD) / 0.2) ** 2)); return [cos(a) * (r + w * f), sin(a) * (r + w * f), 0, i / 144, f]; })), true)), { color: '#ffe9cc', glow: 1.7 }));
  // faint long rays
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + (rnd() - 0.5) * 0.45, L = r * (0.5 + 1.5 * abs(cos(a - TURN)) ** 2 * (0.6 + 0.6 * rnd())), w = 0.0018 + rnd() * 0.0035, d = v3(cos(a), sin(a), 0), s = v3(-sin(a), cos(a), 0);
    addClear(paint(set(sheet([0, 0.5, 1].map((f) => [-1, 0, 1].map((k) => { const q = d.clone().multiplyScalar(r * 1.01 + L * f).addScaledVector(s, k * w * (1 + f) + (f * f) * 0.008 * sin(i * 2.4)); return [q.x, q.y, 0.0004, f, abs(k)]; })))), { color: (p, f) => ramp(['#ffe4c8', '#b4a8d0'], f), glow: 1, alpha: (p, f, k) => 0.34 * (1 - f) ** 1.2 * (1 - k) }));
  }
  // the one bead where the sun is about to come out
  flare(0.03, 0.8);
  addClear(paint(set(ball(0.0078, 14, 10).translate(b.x, b.y, 0)), { color: '#fff4e0', glow: 3 }));
}

// --- Patterns -------------------------------------------------------------
// how much wider than tall a round spot has to be painted at height y, to be round on the bell
const squeeze = (y) => 0.55 / max(0.16, sin(min(1, (y + 3) / 118) * PI / 2));
// a soft round light (or dark), its middle at x, y
function puff(g, x, y, r, rgb, a, tall = 1) {
  const k = squeeze(y);
  for (const X of x < r * k ? [x, x + 256] : x > 256 - r * k ? [x, x - 256] : [x]) {
    g.save(); g.translate(X, y); g.scale(k, tall);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(0.5, `rgba(${rgb},${a * 0.42})`); f.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = f; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
  }
}
// noise that joins up with itself all the way round the bell
const round = (x, y, k, own = 0) => noise(cos(x / 256 * TAU) * k + own, sin(x / 256 * TAU) * k + own, y);

function swalloweddawn(g, w, h) {
  const rnd = dice(77), sky = g.createLinearGradient(0, 0, 0, 116);
  for (const [at, c] of [[0, '#010208'], [0.3, '#03051a'], [0.52, '#0b0830'], [0.68, '#210c42'], [0.79, '#4a1247'], [0.87, '#8c2438'], [0.93, '#d2532c'], [0.97, '#f49a4e'], [1, '#ffd08c']]) sky.addColorStop(at, c);
  g.fillStyle = sky; g.fillRect(0, 0, w, 116);
  // the dawn is stronger on one side
  for (let i = 0; i < 9; i++) puff(g, 60 + i * 9, 113, 20 + rnd() * 16, '255,120,60', 0.13, 0.9);
  for (let i = 0; i < 12; i++) puff(g, 170 + i * 10, 108, 26, '20,6,44', 0.20, 0.8);
  // the river of stars, over the crown's shoulder and down toward the dawn
  const river = (x) => 47 + 21 * sin(x / 256 * TAU + 0.6) + 5 * sin(x / 256 * TAU * 2 + 2);
  for (let i = 0; i < 150; i++) { const x = rnd() * w, d = (rnd() + rnd() - 1) * 11; puff(g, x, river(x) + d, 3 + rnd() * 8, ['92,96,190', '120,86,170', '70,110,180', '190,130,150'][i % 4], 0.10 + 0.08 * rnd()); }
  for (let i = 0; i < 44; i++) { const x = rnd() * w; puff(g, x, river(x) + 2 * sin(x * 0.11) + (rnd() - 0.5) * 4, 1.5 + rnd() * 4, '3,3,20', 0.42, 0.7); }
  const star = (x, y, r, a, c) => { const k = squeeze(y) * r; g.globalAlpha = a; g.fillStyle = c; for (const X of [x - w, x, x + w]) if (X > -9 && X < w + 9) { g.beginPath(); g.ellipse(X, y, k, r, 0, 0, 7); g.fill(); } };
  for (let i = 0; i < 620; i++) { const x = rnd() * w, y = river(x) + (rnd() + rnd() + rnd() - 1.5) * 13; if (y > 2) star(x, y, 0.16 + rnd() * 0.22, 0.25 + rnd() * 0.5, '#cfd6ff'); }
  for (let i = 0; i < 230; i++) { const y = 3 + 88 * Math.sqrt(rnd()), low = 1 - smooth(66, 92, y); star(rnd() * w, y, 0.2 + rnd() ** 4 * 0.75, (0.35 + rnd() * 0.65) * low, ['#ffffff', '#cfe0ff', '#ffe2c4'][i % 3]); }
  for (const [x, y, r] of [[34, 40, 1.0], [101, 58, 0.8], [143, 30, 1.15], [196, 66, 0.75], [231, 36, 0.9]]) { puff(g, x, y, r * 6, '170,190,255', 0.5); star(x, y, r, 1, '#ffffff'); }
  g.globalAlpha = 1;
  // thin dark clouds across the dawn, lit from below
  for (let i = 0; i < 13; i++) {
    const X = rnd() * w, y = 88 + rnd() * 21, L = 22 + rnd() * 44, t = 0.7 + rnd() * 1.7;
    for (const [dy, c, a, k] of [[0.55, '#ff9a5a', 0.55 * smooth(84, 108, y), 0.8], [0, '#16082a', 0.86, 1]]) for (const x0 of [X - w, X, X + w]) {
      if (x0 > w + L || x0 < -L) continue;
      g.globalAlpha = a; g.fillStyle = c; g.beginPath();
      for (let s = 0; s <= 40; s++) { const f = s / 40, q = sin(PI * f) ** 0.7; g.lineTo(x0 + (f - 0.5) * L, y + dy - t * k * q * (0.6 + 0.8 * abs(noise(f * 9, i * 7)))); }
      for (let s = 40; s >= 0; s--) { const f = s / 40; g.lineTo(x0 + (f - 0.5) * L, y + dy + t * k * 0.35 * sin(PI * f) * (0.7 + 0.5 * noise(f * 7, i * 3))); }
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

function ebbsand(g, w, h, c) {
  const rnd = dice(61), foam = c.mix(c.acc, '#ffffff', 0.55), wet = c.mix(c.base, '#000000', 0.93), sand = c.mix(c.base, '#000000', 0.55), sheen = c.mix(c.base, c.acc, 0.22);
  g.fillStyle = wet; g.fillRect(0, 0, w, 116);
  // each wave reached a little less far than the one before, and washed out what it covered
  for (let y0 = 4, n = 0; y0 < 116; n++, y0 += 7 + rnd() * 8) {
    const many = 3 + Math.floor(rnd() * 3), own = n * 5.3, high = smooth(0, 34, y0), lobes = Array.from({ length: many }, (_, i) => [(i + 0.2 + rnd() * 0.6) / many * w, w * (0.14 + rnd() * 0.16), (6 + rnd() * 13) * (0.08 + 0.92 * high)]);
    const edge = (x) => { let up = 0; for (const [m, wide, tall] of lobes) { const d = abs(((x - m) % w + w * 1.5) % w - w / 2) / wide; if (d < 1) up = max(up, tall * (1 - d * d)); } return y0 + 5 - up + (1.7 * round(x, 0, 2.2, own) + 0.45 * round(x, 3, 6, own)) * (0.4 + 0.6 * high); };
    const E = Array.from({ length: 257 }, (_, x) => (edge(x - 2) + edge(x - 1) + edge(x) + edge(x + 1) + edge(x + 2)) / 5);
    // a line `dy` below its edge, that runs into the edge here and there and leaves it again
    const trace = (dy, k = 0) => { g.beginPath(); for (let x = 0; x <= 256; x += 2) g.lineTo(x, E[x] + (k ? max(0, dy * (0.62 + 1.0 * round(x, dy, k, own))) : dy)); };
    // it catches the light in some places and not in others
    const lit = (col, a, own2) => { const [R, G, B] = [1, 3, 5].map((q) => parseInt(col.slice(q, q + 2), 16)), f = g.createLinearGradient(0, 0, w, 0); for (let q = 0; q <= 12; q++) f.addColorStop(q / 12, `rgba(${R},${G},${B},${a * (0.35 + 0.65 * smooth(-0.35, 0.4, round(q / 12 * w, own2, 2.4, own)))})`); return f; };
    const f = g.createLinearGradient(0, y0 - 12, 0, y0 + 18); f.addColorStop(0, sand); f.addColorStop(1, wet);
    g.globalAlpha = 1; trace(0); g.lineTo(w, y0 + 34); g.lineTo(0, y0 + 34); g.fillStyle = f; g.fill();
    for (const [dy, lw, col, a, k] of [[0.9, 2, sheen, 0.55, 0], [0, 0.62, foam, 1, 0], [3, 0.24, foam, 0.5, 2.6], [5.2, 0.24, sheen, 0.85, 3.2], [8, 0.22, sheen, 0.6, 3.8]]) { trace(dy, k); g.strokeStyle = lit(col, a, dy); g.lineWidth = lw; g.stroke(); }
    // foam left in beads along it
    g.fillStyle = foam;
    for (let i = 0; i < 46; i++) { const x = rnd() * w, y = E[Math.floor(x)] + rnd() * rnd() * 3, r = 0.14 + rnd() * 0.3; g.globalAlpha = 0.3 + 0.5 * rnd(); g.beginPath(); g.ellipse(x, y, r * squeeze(y), r, 0, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
}

export const hats = {
  nightray: { name: 'Night ray', build: nightray },
  pearlcrest: { name: 'Pearl crest', build: pearlcrest },
  heldpearls: { name: 'Held pearls', build: heldpearls },
  lastdark: { name: 'Last dark', build: lastdark },
};
export const patterns = {
  swalloweddawn: { name: 'Swallowed dawn', drift: 0.004, paint: swalloweddawn },
  ebbsand: { name: 'Ebb lines', paint: ebbsand },
};
