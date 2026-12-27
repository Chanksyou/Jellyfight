// The bodies the new world's Treasures put into play ("Again, Little Light"): a pod where the apartment drops a brick, a
// beetle where a wind-up mouse runs. Looks only: each stands in for an apartment body at the same size and the same
// place, and the code that owns the apartment's body (gadgets.js, house-gadgets.js, treasure-*.js, luck-looks.js,
// gadget-looks.js, pickups.js) moves it. `wildBody()` says which world it is; the names are content/worlds/wild.kdl's,
// the shapes follow the icons (assets/ui/wild/<id>.svg), the colours are --wild-body-<id> in content/look.css.
//
// Each is one mesh, coloured per vertex, for the kit's lit material (GadgetLooks.solid), so it adds no material or draw
// of its own. A colour past 1 glows: solid lights each body a little in its own colour.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { ball, blade, dice, noise, sculpt, smooth, stand, tube, v3 } from './wild-looks.js';

export const wildBody = () => !!CONTENT.world;

// a mesh of the kit's lit material that keeps its own paint
export function bodyMesh(geo, looks, size = 1) {
  const m = new THREE.Mesh(geo, looks.solid);
  Object.assign(m.userData, { color: new THREE.Color(1, 1, 1), opacity: 1, size });
  return m;
}

const { sin, cos, abs, max, min, PI, hypot, atan2 } = Math, TAU = PI * 2;
// a body's colours, in the order its builder names them
const colors = (id, fallback) => LOOK.list('wild-body-' + id, fallback).map((c) => new THREE.Color(c).convertSRGBToLinear());
const lit = (c, k) => c.clone().multiplyScalar(k);
const _c = new THREE.Color(), _p = new THREE.Vector3();
// Paint a shape: one colour, or (point, u, v, out) => fill `out`. Smooth normals are kept
function shade(geo, color) {
  if (geo.index) geo = geo.toNonIndexed();
  const p = geo.attributes.position, uv = geo.attributes.uv, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    if (color.isColor) _c.copy(color); else color(_p.fromBufferAttribute(p, i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, _c);
    _c.toArray(a, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute('uv');
  return geo;
}
// A leaf seen from both sides: the blade, and its back
function leaf(points, width, opts, color) {
  const top = blade(points, width, opts), under = top.clone(), ix = under.index.array, n = under.attributes.normal;
  for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return mergeGeometries([shade(top, color), shade(under, color)]);
}
const pointed = (w, k = 1) => (u) => w * sin(PI * min(1, u ** k * 0.97 + 0.03)) ** 0.8;   // a leaf's half width along it
const done = (name, parts) => { const g = parts.length > 1 ? mergeGeometries(parts) : parts[0]; g.name = 'wild-' + name; return g; };
// directions spread evenly over a ball
const spread = (n) => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return v3(cos(a) * r, y, sin(a) * r); });
const spike = (r, h) => new THREE.ConeGeometry(r, h, 5).translate(0, h / 2, 0);

// ---- Dropped, rolled and thrown (gadgets.js) ---------------------------------------------
// Burst Pod: a ribbed seed pod lying on its side, split along the top by the light inside. 0.022 m long, its foot at y 0
export function burstPod() {
  const [husk, dark, glow] = colors('burstPod', ['#8a7440', '#3c3018', '#7dffe0']);
  const pod = sculpt(new THREE.SphereGeometry(1, 22, 14).rotateZ(PI / 2), (q) => {
    const a = atan2(q.z, q.y), r = 1 + 0.07 * cos(a * 7), point = 1 - 0.35 * q.x * q.x;
    q.set(q.x * 0.0115, 0.006 + q.y * 0.0062 * r * point, q.z * 0.0062 * r * point);
  });
  return done('burstPod', [
    shade(pod, (q, u, v, c) => {
      const a = atan2(q.z, q.y - 0.006), along = 1 - (q.x / 0.0115) ** 2;
      c.copy(husk).lerp(dark, 0.5 - 0.5 * cos(a * 7)).lerp(dark, 0.5 * (1 - along));
    }),
    shade(tube([-0.0098, -0.005, 0, 0.005, 0.0102].map((x) => v3(x, 0.006 + 0.0063 * Math.sqrt(1 - (x / 0.0115) ** 2) * (1 - 0.35 * (x / 0.0115) ** 2), 0)), (u) => 0.0017 * sin(PI * min(1, u * 0.96 + 0.02)), { seg: 20, sides: 6 }), lit(glow, 1.7)),
    shade(tube([v3(-0.011, 0.006, 0), v3(-0.014, 0.0075, 0.001), v3(-0.0165, 0.007, 0.003)], (u) => 0.0011 * (1 - 0.6 * u), { seg: 6, sides: 5 }), dark),
  ]);
}
// Rolling Geode: a rough round stone broken open on two sides, crystals alight in each. 0.007 m in radius
export function geode() {
  const [stone, rind, deep, crystal] = colors('geode', ['#7b8088', '#d8d0c0', '#0e4a52', '#6affd2']), R = 0.007, open = 0.6;
  const shell = sculpt(new THREE.SphereGeometry(1, 28, 20).rotateZ(PI / 2), (q) => {
    const k = 1 + 0.07 * noise(q.x * 3 + 5, q.y * 3, q.z * 3), side = Math.sign(q.x), r = hypot(q.y, q.z);
    if (abs(q.x) > open) { const f = r / Math.sqrt(1 - open * open); q.x = side * (open - 0.45 * (1 - f * f)); q.multiplyScalar(R); }
    else q.multiplyScalar(R * k);
  });
  const parts = [shade(shell, (q, u, v, c) => {
    const x = abs(q.x) / R, r = hypot(q.y, q.z) / R;
    if (r < 0.62 && x < open + 0.02) c.copy(deep); else if (x > open - 0.1) c.copy(rind);
    else c.copy(stone).multiplyScalar(0.75 + 0.35 * noise(q.x * 900, q.y * 900, q.z * 900));
  })], roll = dice(5);
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = i * 2.39996, r = 0.5 * Math.sqrt(i / 9), dir = v3(side, (roll() - 0.5) * 0.7, (roll() - 0.5) * 0.7);
    parts.push(shade(stand(new THREE.ConeGeometry(R * 0.13, R * (0.5 + 0.35 * roll()), 5).translate(0, R * 0.22, 0), v3(side * R * 0.2, cos(a) * r * R, sin(a) * r * R), dir), lit(crystal, 0.8 + 0.7 * roll())));
  }
  return done('geode', parts);
}
// Hunting Beetle: a green scarab running toward +z, the size of the wind-up mouse. Its parts move as the mouse's did:
// body, feelers (the nose), hind legs (the tail); wings whir over the bell just before one comes
export function beetle() {
  const [green, sheen, black, bell] = colors('beetle', ['#2f8f63', '#8dffcf', '#1b2026', '#c9a8ff']);
  const back = sculpt(new THREE.SphereGeometry(1, 24, 16), (q) => { const groove = q.y > 0 ? 0.08 * Math.exp(-((q.x / 0.07) ** 2)) : 0; q.set(q.x * 0.0068, q.y * (q.y > 0 ? 0.0066 : 0.003) * (1 - groove), q.z * 0.0098 - 0.0012); });
  const parts = [
    shade(back, (q, u, v, c) => {
      if (q.y < -0.0004) return c.copy(black);
      const stripe = 0.5 + 0.5 * sin(abs(q.x) * 3000);
      c.copy(green).lerp(sheen, 0.4 * stripe * (0.4 + q.y / 0.012)).multiplyScalar(abs(q.x) < 0.0004 ? 0.35 : 1);
      if (hypot(q.x, q.z + 0.001) < 0.0024 && q.z > -0.0016) c.copy(bell).multiplyScalar(1.5);   // the Elderbell's mark on its back
    }),
    shade(sculpt(ball(1, 14, 10), (q) => q.set(q.x * 0.0052, q.y * 0.0042, q.z * 0.0034 + 0.0092)), lit(green, 0.7)),
    shade(sculpt(ball(1, 12, 8), (q) => q.set(q.x * 0.003, q.y * 0.0026, q.z * 0.0028 + 0.0128)), black),
    ...[-1, 1].map((k) => shade(ball(0.0008, 8, 6).translate(k * 0.0022, 0.0012, 0.0142), lit(sheen, 1.6))),
  ];
  for (const k of [-1, 1]) for (const z of [0.0062, 0.0005]) parts.push(shade(tube([v3(k * 0.004, -0.001, z), v3(k * 0.0092, 0.0014, z + 0.002), v3(k * 0.0125, -0.0056, z + 0.0034)], (u) => 0.0008 * (1.2 - 0.7 * u), { seg: 8, sides: 5 }), black));
  const feelers = [-1, 1].map((k) => shade(tube([v3(0, 0, 0), v3(k * 0.002, 0.003, 0.003), v3(k * 0.0046, 0.0036, 0.0052)], (u) => 0.0004 + 0.0005 * smooth(0.75, 1, u), { seg: 8, sides: 5 }), black));
  const legs = [-1, 1].map((k) => shade(tube([v3(k * 0.003, 0.001, 0.0105), v3(k * 0.0092, 0.003, 0.0085), v3(k * 0.0118, -0.0036, 0.0035)], (u) => 0.0008 * (1.2 - 0.7 * u), { seg: 8, sides: 5 }), black));
  const wing = [-1, 1].map((k) => leaf([v3(0, 0, 0), v3(k * 0.005, 0.0012, 0), v3(k * 0.0105, 0, 0)], pointed(0.0032), { seg: 8, across: 2, face: v3(0, 0, 1) }, (q, u, v, c) => c.copy(sheen).multiplyScalar(0.7 + 0.5 * u)));
  return { back: done('beetle', parts), feelers: done('beetle-feelers', feelers), legs: done('beetle-legs', legs), wings: done('beetle-wings', wing) };
}
// Ward Glow: a lantern fruit in its papery husk, on its own dead leaves. The husk is the light, the leaves the foot
export function wardGlow() {
  const [husk, vein, heart, dry] = colors('wardGlow', ['#e8a14e', '#8a4a1e', '#fff0b8', '#5a4a34']), roll = dice(3);
  const fruit = sculpt(new THREE.SphereGeometry(1, 30, 16), (q) => {
    const a = atan2(q.z, q.x), t = (q.y + 1) / 2, r = hypot(q.x, q.z), rib = 1 + 0.09 * abs(cos(a * 3)), w = 0.0125 * r * rib * (1 - 0.35 * t * t);
    q.set(cos(a) * w, 0.003 + 0.027 * t ** 1.05 + 0.004 * smooth(0.9, 1, t), sin(a) * w);
  });
  const foot = Array.from({ length: 6 }, (_, i) => {
    const a = i / 6 * TAU + roll() * 0.5, l = 0.017 + roll() * 0.004, out = (r, y) => v3(cos(a) * r, y, sin(a) * r);
    return leaf([out(0.002, 0.004), out(l * 0.55, 0.0045), out(l, 0.0012)], pointed(0.0052), { seg: 6, across: 2, fold: 0.2 }, (q, u, v, c) => c.copy(dry).multiplyScalar(0.8 + 0.5 * abs(v - 0.5) + 0.3 * u));
  });
  return {
    husk: done('wardGlow', [shade(fruit, (q, u, v, c) => { const a = atan2(q.z, q.x), t = (q.y - 0.003) / 0.027; c.copy(heart).lerp(husk, smooth(0.05, 0.75, t)).lerp(vein, 0.75 * smooth(0.9, 0.99, abs(cos(a * 3))) + 0.6 * smooth(0.92, 1, t)); })]),
    foot: done('wardGlow-foot', foot),
  };
}
// Glimmer Swarm: a firefly flying toward +z, its lantern at the back (where the twinkling core sits)
export function firefly() {
  const [shell, wing, light] = colors('firefly', ['#2c3a34', '#bfeee4', '#c8ff6a']);
  return { light, body: done('firefly', [
    shade(sculpt(ball(1, 14, 12), (q) => q.set(q.x * 0.0034, q.y * 0.0031, q.z * 0.0052 - 0.0006)), (q, u, v, c) => c.copy(shell).lerp(light, 1 - smooth(-0.0034, -0.0012, q.z)).multiplyScalar(q.z < -0.0024 ? 2 : 1)),
    shade(ball(0.0024, 10, 8).translate(0, 0.0004, 0.0052), lit(shell, 0.7)),
    ...[-1, 1].map((k) => leaf([v3(k * 0.001, 0.0026, 0.002), v3(k * 0.0058, 0.0062, -0.001), v3(k * 0.0098, 0.0066, -0.0052)], pointed(0.0026), { seg: 8, across: 2 }, (q, u, v, c) => c.copy(wing).multiplyScalar(0.75 + 0.35 * u))),
    ...[-1, 1].map((k) => shade(tube([v3(k * 0.0008, 0.002, 0.0068), v3(k * 0.002, 0.004, 0.0088), v3(k * 0.0038, 0.0044, 0.0098)], 0.0003, { seg: 5, sides: 4 }), shell)),
  ]) };
}
// Moonbeam Pearl: a clam open toward +z with a pearl of moonlight in it. The lens's size: 1 unit is the lens's radius
export function moonPearl() {
  const [outside, inside, pearl] = colors('moonPearl', ['#3f7f8c', '#cfeef0', '#eafcff']);
  // a scalloped dish: its hinge at the origin, opening up +y, hollow toward +z
  const valve = () => {
    const g = new THREE.PlaneGeometry(1, 1, 22, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = (p.getX(i)) * 2.5, r = (p.getY(i) + 0.5), rib = 1 + 0.05 * abs(cos(a * 5)) * r, R = 1.75 * r * rib * (1 - 0.1 * a * a / 1.6);
      p.setXYZ(i, sin(a) * R, cos(a) * R, -0.75 * sin(PI * min(1, r * 0.92 + 0.04)) * (1 - 0.35 * abs(a)));
    }
    g.computeVertexNormals();
    const back = g.clone(), ix = back.index.array, n = back.attributes.normal;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    back.translate(0, 0, -0.05);
    const ribs = (u) => 0.75 + 0.35 * abs(cos((u - 0.5) * 12.5));
    return [shade(g, (q, u, v, c) => c.copy(inside).multiplyScalar(0.8 + 0.3 * v)), shade(back, (q, u, v, c) => c.copy(outside).multiplyScalar(ribs(u) * (0.8 + 0.2 * sin(v * 26))))];
  };
  const place = (gs, tilt) => gs.map((g) => g.rotateX(tilt).translate(0, -0.85, -0.35));
  return { pearl, shell: done('moonPearl', [
    ...place(valve(), -0.12), ...place(valve(), 1.75),
    shade(ball(0.5, 22, 16).translate(0, -0.15, 0.05), (q, u, v, c) => c.copy(pearl).multiplyScalar(1.35 + 0.35 * v)),
  ]) };
}
// Nettle Halo: a wreath of toothed nettle leaves, 1 across its radius, lying flat round the bell
export function nettleHalo() {
  const [green, vein, sting] = colors('nettleHalo', ['#3f9a4c', '#bfffa8', '#eaffd0']), parts = [], roll = dice(9);
  const stem = tube(new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return v3(cos(a), 0.05 * sin(a * 3), sin(a)); }), true), 0.035, { seg: 56, sides: 5 });
  parts.push(shade(stem, lit(green, 0.6)));
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU, out = i % 2 ? 1 : -1, l = 0.56 + roll() * 0.14, at = v3(cos(a), 0.03, sin(a)), dir = v3(cos(a + 0.9 * out) * out, 0.45, sin(a + 0.9 * out) * out).normalize();
    const saw = pointed(0.2, 0.7), pts = [0, 0.5, 1].map((u) => at.clone().addScaledVector(dir, l * u).add(v3(0, -0.16 * u * u, 0)));
    parts.push(leaf(pts, (u) => saw(u) * (0.78 + 0.34 * ((u * 5) % 1)), { seg: 15, across: 2, fold: 0.3 }, (q, u, v, c) => c.copy(green).lerp(vein, abs(v - 0.5) < 0.1 ? 0.7 : 0.25 * u)));
    parts.push(shade(ball(0.028, 6, 5).translate(pts[2].x, pts[2].y + 0.01, pts[2].z), lit(sting, 1.6)));
  }
  return done('nettleHalo', parts);
}
// Fuse Burr: a burr all hooks, in greys (the bomb's own colour, heating toward white, tints it). 0.0105 m in radius
export function fuseBurr() {
  const grey = (k) => new THREE.Color(k, k, k), parts = [shade(sculpt(new THREE.SphereGeometry(0.0062, 16, 12), (q) => q.multiplyScalar(1 + 0.08 * noise(q.x * 700, q.y * 700, q.z * 700))), (q, u, v, c) => c.copy(grey(0.45 + 0.2 * noise(q.x * 900, q.y * 900 + 4, q.z * 900))))];
  for (const [i, d] of spread(46).entries()) parts.push(shade(stand(spike(0.0011, 0.0048 + (i % 3) * 0.0006), d.clone().multiplyScalar(0.0056), d), (q, u, v, c) => c.copy(grey(0.5 + 0.7 * smooth(0.0065, 0.0105, q.length())))));
  return done('fuseBurr', parts);
}
// Seeker Pod: a seed pod with three papery vanes, its lit tip along +z (it flies that way). The rocket's length
export function seekerPod() {
  const [bark, dark, vane, tip] = colors('seekerPod', ['#b56a3c', '#5e2f1c', '#cfeff5', '#9ff4ff']);
  const pod = sculpt(new THREE.SphereGeometry(1, 18, 16).rotateX(PI / 2), (q) => { const a = atan2(q.y, q.x), t = (q.z + 1) / 2, r = hypot(q.x, q.y) * 0.0044 * (1.12 - 0.55 * t) * (1 + 0.06 * cos(a * 6)); q.set(cos(a) * r, sin(a) * r, -0.008 + 0.0225 * t); });
  return done('seekerPod', [
    shade(pod, (q, u, v, c) => { const a = atan2(q.y, q.x); c.copy(bark).lerp(dark, 0.5 - 0.5 * cos(a * 6)); if (q.z > 0.0105) c.copy(tip).multiplyScalar(1.7); }),
    ...[0, 1, 2].map((i) => { const a = i / 3 * TAU, out = (r, z) => v3(cos(a) * r, sin(a) * r, z); return leaf([out(0.0028, 0.002), out(0.0066, -0.005), out(0.0078, -0.0135)], pointed(0.0027, 1.3), { seg: 10, across: 2, face: v3(-sin(a), cos(a), 0) }, (q, u, v, c) => c.copy(vane).multiplyScalar(0.55 + 0.5 * abs(v - 0.5) + 0.3 * u)); }),
  ]);
}
// Sea Sponge: a tan lump of living sponge, water shining in its pores. The kitchen sponge's size, 0.65 by 0.28 by 0.45
export function seaSponge() {
  const [body, pore, water] = colors('seaSponge', ['#d2a468', '#6f4a2a', '#6effd8']), holes = spread(17).filter((d) => d.y > -0.35);
  const near = (d) => holes.reduce((m, h) => min(m, h.distanceTo(d)), 9);
  const lump = sculpt(new THREE.SphereGeometry(1, 44, 28), (q) => { const d = q.clone(), in_ = 1 - smooth(0.1, 0.3, near(d)), k = 1 + 0.16 * noise(d.x * 2.2, d.y * 2.2 + 3, d.z * 2.2) - 0.2 * in_; q.set(d.x * 0.62 * k, d.y * 0.46 * k, d.z * 0.47 * k); });
  return done('seaSponge', [shade(lump, (q, u, v, c) => {
    const d = _p.set(q.x / 0.62, q.y / 0.46, q.z / 0.47).normalize(), n = near(d);
    c.copy(body).multiplyScalar(0.85 + 0.2 * noise(d.x * 9, d.y * 9, d.z * 9));
    if (n < 0.19) c.copy(water).multiplyScalar(1.1); else if (n < 0.27) c.copy(pore);
  })]);
}

// ---- House gadgets and bursts (house-gadgets.js, treasure-bursts.js) ----------------------
// Snapjaw Leaf: a flytrap on its stalk, lying along +z like the swatter: the jaw's hinge 0.092 m out, each lobe built to
// the side of it (x), its pink mouth down, so it can close on the bug under it
export function snapjaw() {
  const [green, mouth, tooth] = colors('snapjaw', ['#4fae4a', '#ff5f8f', '#f4ffd8']);
  const stalk = [
    shade(tube([v3(0, 0, 0), v3(0, 0.004, 0.03), v3(0, 0, 0.074)], (u) => 0.0022 + 0.0008 * u, { seg: 14, sides: 6 }), lit(green, 0.75)),
    ...[-1, 1].map((k) => leaf([v3(0, 0.002, 0.018), v3(k * 0.012, 0.007, 0.026), v3(k * 0.023, 0.002, 0.039)], pointed(0.0055), { seg: 8, across: 2, fold: 0.25 }, (q, u, v, c) => c.copy(green).multiplyScalar(0.75 + 0.4 * u))),
  ];
  const lobe = (k) => {
    const parts = [], N = 9;
    const half = sculpt(new THREE.SphereGeometry(1, 20, 12), (q) => { const x = (q.x + 1) / 2; q.set(k * x * 0.0225, (0.0016 * q.y) + 0.0052 * sin(x * PI) , q.z * 0.021 * (1 - 0.15 * x)); });
    if (k < 0) { const ix = half.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; half.computeVertexNormals(); }
    parts.push(shade(half, (q, u, v, c) => { const x = abs(q.x) / 0.0225, under = q.y < 0.0052 * sin(x * PI); if (under) c.copy(mouth).multiplyScalar(1.15 - 0.45 * x); else c.copy(green).multiplyScalar(0.8 + 0.3 * x); }));
    for (let i = 0; i < N; i++) { const a = (i / (N - 1) - 0.5) * 2.3, at = v3(k * (0.0112 + 0.0105 * cos(a)), 0.0006, 0.0195 * sin(a)); parts.push(shade(stand(spike(0.0009, 0.0082), at, v3(k * (0.5 + 0.8 * cos(a)), -0.55, sin(a) * 0.9)), lit(tooth, 1.1))); }
    return done('snapjaw-lobe', parts);
  };
  return { stalk: done('snapjaw', stalk), lobes: [lobe(-1), lobe(1)] };
}
// Geyser Pod: a round water pod with a split crown. 0.007 m in radius
export function geyserPod() {
  const [skin, dark, water] = colors('geyserPod', ['#2f8f96', '#123f4a', '#a8f4ff']), R = 0.007;
  const pod = sculpt(new THREE.SphereGeometry(R, 24, 16), (q) => { const a = atan2(q.z, q.x), rib = 1 + 0.06 * cos(a * 8); q.x *= rib; q.z *= rib; q.y *= 0.92; });
  return done('geyserPod', [
    shade(pod, (q, u, v, c) => { const a = atan2(q.z, q.x); c.copy(skin).lerp(dark, 0.45 - 0.45 * cos(a * 8)); if (q.y > R * 0.72) c.copy(water).multiplyScalar(1.7); }),
    ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU, out = (r, y) => v3(cos(a) * r * R, y * R, sin(a) * r * R); return leaf([out(0.72, 0.42), out(0.72, 0.9), out(0.95, 1.3)], pointed(R * 0.3, 0.7), { seg: 6, across: 2, face: v3(cos(a), 0.3, sin(a)) }, (q, u, v, c) => c.copy(skin).lerp(water, 0.7 * u)); }),
  ]);
}
// Rime Bloom: a flower of ice, its foot at y 0, that sinks as its frost pool spreads
export function rimeBloom() {
  const [ice, edge, heart] = colors('rimeBloom', ['#8fd0f5', '#f2fcff', '#d8f6ff']), parts = [];
  for (const [n, l, up, w, turn] of [[8, 0.015, 0.0035, 0.0036, 0], [7, 0.0105, 0.0095, 0.003, 0.3], [4, 0.0045, 0.013, 0.0022, 0.1]]) for (let i = 0; i < n; i++) {
    const a = i / n * TAU + turn, out = (r, y) => v3(cos(a) * r, y, sin(a) * r);
    parts.push(leaf([out(0.0006, 0.001), out(l * 0.55, up * 0.75 + 0.001), out(l, up)], pointed(w, 1.2), { seg: 7, across: 2, fold: 0.5, face: v3(-cos(a) * 0.4, 1, -sin(a) * 0.4) }, (q, u, v, c) => c.copy(ice).lerp(edge, max(smooth(0.3, 0.5, abs(v - 0.5)), u * 0.6)).multiplyScalar(1.1)));
  }
  parts.push(shade(ball(0.0021, 10, 8).translate(0, 0.0042, 0), lit(heart, 1.7)));
  return done('rimeBloom', parts);
}
// Elder's Gaze: a small bell with one great eye under its rim, looking along +z. R is the mirror ball's radius
export function elderGaze(R = 0.009) {
  const [bell, rim, iris, white] = colors('elderGaze', ['#8a5fe0', '#dcc4ff', '#ffc24a', '#f6f0ff']), eye = v3(0, 0.12, 0.58), roll = dice(4);
  const cap = sculpt(new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, PI * 0.56), (q) => { const a = atan2(q.x, q.z), low = 1 - smooth(-0.15, 0.35, q.y); q.multiplyScalar(1 + 0.06 * low * cos(a * 9)); q.y = q.y * 0.85 + 0.12; });
  const under = cap.clone(), ix = under.index.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
  under.computeVertexNormals();
  const parts = [
    shade(cap, (q, u, v, c) => c.copy(rim).lerp(bell, smooth(0, 0.3, q.y)).lerp(rim, 0.35 * smooth(0.75, 1, q.y))), shade(under, lit(bell, 0.45)),
    shade(ball(0.6, 22, 16).translate(eye.x, eye.y, eye.z), white),
    shade(ball(0.4, 20, 12).scale(1, 1, 0.42).translate(eye.x, eye.y, eye.z + 0.46), lit(iris, 1.3)),
    shade(ball(0.3, 16, 10).scale(0.42, 1, 0.42).translate(eye.x, eye.y, eye.z + 0.53), new THREE.Color(0.006, 0.003, 0.012)),
  ];
  for (let i = 0; i < 8; i++) { const a = PI * 0.35 + i / 7 * PI * 1.3, x = sin(a) * 0.8, z = cos(a) * 0.8, l = 0.7 + roll() * 0.5; parts.push(shade(tube([v3(x, 0.05, z), v3(x * 1.05, -l * 0.6, z * 1.05), v3(x * 0.85, -l * 1.2, z * 0.85)], (u) => 0.055 * (1 - 0.8 * u), { seg: 8, sides: 5 }), rim)); }
  return done('elderGaze', parts.map((g) => g.scale(R, R, R)));
}
// Thornpuff: a living burr that swells when it is struck. 1 in radius, thorns to 1.45
export function thornpuff() {
  const [skin, dark, thorn, spot] = colors('thornpuff', ['#7fb04a', '#3f6a30', '#f2e6a8', '#a8ffe0']), spots = spread(30).filter((d, i) => i % 3 === 1);
  const parts = [shade(new THREE.SphereGeometry(1, 24, 16), (q, u, v, c) => c.copy(dark).lerp(skin, 0.55 + 0.45 * q.y)), ...spots.map((d) => shade(ball(0.11, 8, 6).translate(d.x * 0.95, d.y * 0.95, d.z * 0.95), lit(spot, 1.6)))];
  for (const [i, d] of spread(38).entries()) parts.push(shade(stand(spike(0.13, 0.42 + (i % 3) * 0.05), d.clone().multiplyScalar(0.94), d), (q, u, v, c) => c.copy(skin).lerp(thorn, smooth(1, 1.25, q.length()))));
  return done('thornpuff', parts);
}
// Thrumming Shell: a coiled shell in the xy plane, about 2 across, its lit mouth open to the side
export function thrumShell() {
  const [shell, band, mouth] = colors('thrumShell', ['#e8d2a8', '#a8703c', '#e0c8ff']), turns = 2.7, pts = [], rad = [], N = 72;
  for (let i = 0; i <= N; i++) { const t = i / N, a = -t * turns * TAU + 0.2, r = 0.68 * 1.95 ** ((t - 1) * turns); pts.push(v3(cos(a) * r, sin(a) * r, 0)); rad.push(r * 0.4); }   // each coil 1.95 times the one inside it, just touching it
  const curve = new THREE.CatmullRomCurve3(pts), at = (u) => { const x = u * N, i = min(N - 1, Math.floor(x)); return rad[i] + (rad[i + 1] - rad[i]) * (x - i); };
  curve.getPointAt = curve.getPoint;   // (the coil's own steps: finer at its heart, where it turns tightest)
  const body = tube(curve, at, { seg: 100, sides: 12 });
  const end = pts[N], way = end.clone().sub(pts[N - 1]).normalize();
  return done('thrumShell', [
    shade(body, (q, u, v, c) => c.copy(shell).lerp(band, 0.75 * smooth(0.2, 0.9, sin(u * 85)))),
    shade(ball(0.13, 10, 8), shell),
    shade(stand(sculpt(ball(0.265, 18, 10), (q) => { q.y *= 0.35; }), end, way), lit(mouth, 1.6)),
  ]);
}
// Swatting Frond: one broad leaf on its stalk, its face toward +z, held by the stalk's end as the racket was (1 m tall)
export function frond() {
  const [green, vein, stalk] = colors('frond', ['#3f9a55', '#d4ffb0', '#8a6a3c']);
  return done('frond', [
    leaf([v3(0, -0.16, 0), v3(0.02, 0.25, 0.05), v3(0, 0.66, -0.02)], (u) => 0.31 * sin(PI * min(1, u ** 0.72 * 0.97 + 0.03)) ** 0.7, { seg: 26, across: 10, face: v3(0, 0, 1), fold: -0.12, wave: [5, 0.018] },
      (q, u, v, c) => { const s = abs(v - 0.5) * 2, rib = abs(((u * 9 - s * 2.2) % 1 + 1) % 1 - 0.5); c.copy(green).multiplyScalar(0.8 + 0.35 * u).lerp(vein, s < 0.12 ? 0.9 : rib < 0.09 ? 0.45 : 0); }),
    shade(tube([v3(0, -0.54, 0), v3(-0.02, -0.34, 0.01), v3(0, -0.14, 0)], (u) => 0.03 - 0.008 * u, { seg: 8, sides: 6 }), stalk),
  ]);
}

// ---- Legends, luck and what kills leave (treasure-legends.js, luck-looks.js, gadget-looks.js, pickups.js) ------------
// Rebirth Seed: the seed under the Elderbell's small bell, 1 in radius, and the sprout that wakes in it
export function rebirthSeed() {
  const [seed, dark, bell, green] = colors('rebirthSeed', ['#ffc45a', '#a8622a', '#b89aff', '#8dff9a']);
  const kernel = sculpt(new THREE.SphereGeometry(1, 24, 18), (q) => { const a = atan2(q.x, q.z), t = (q.y + 1) / 2, k = (1 + 0.05 * cos(a * 6)) * (1 - 0.3 * t * t); q.set(q.x * 0.72 * k, q.y * 0.72 - 0.55, q.z * 0.6 * k); });
  const cap = sculpt(new THREE.SphereGeometry(1, 28, 10, 0, TAU, 0, PI * 0.45), (q) => { const a = atan2(q.x, q.z), low = 1 - smooth(0.15, 0.5, q.y); q.multiplyScalar(1 + 0.05 * low * cos(a * 8)); q.y = q.y * 0.62 + 0.98; });
  const under = cap.clone(), ix = under.index.array;
  for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
  under.computeVertexNormals();
  return {
    seed: done('rebirthSeed', [
      shade(kernel, (q, u, v, c) => { const a = atan2(q.x, q.z); c.copy(seed).lerp(dark, 0.4 - 0.4 * cos(a * 6)).multiplyScalar(1.1 + 0.5 * smooth(-0.6, 0.1, q.y)); }),
      shade(cap, (q, u, v, c) => c.copy(lit(bell, 1.25)).lerp(bell, smooth(1.05, 1.35, q.y))), shade(under, lit(bell, 0.6)),
      ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU, x = sin(a) * 0.9, z = cos(a) * 0.9, l = 0.55 + 0.25 * (i % 3); return shade(tube([v3(x, 1.06, z), v3(x * 1.04, 1.06 - l * 0.5, z * 1.04), v3(x * 0.92, 1.06 - l, z * 0.92)], (u) => 0.035 * (1 - 0.7 * u), { seg: 6, sides: 4 }), lit(bell, 1.1)); }),
    ]),
    sprout: done('rebirthSeed-sprout', [
      shade(tube([v3(0, 0, 0), v3(0.03, 0.25, 0), v3(0, 0.45, 0)], 0.05, { seg: 6, sides: 5 }), green),
      ...[-1, 1].map((k) => leaf([v3(0, 0.42, 0), v3(k * 0.26, 0.66, 0.06), v3(k * 0.58, 0.6, 0.1)], pointed(0.16), { seg: 8, across: 2, fold: 0.2, face: v3(0, 0.6, 1) }, (q, u, v, c) => c.copy(green).multiplyScalar(0.9 + 0.5 * u))),
    ]),
  };
}
// Skipping Stone: a flat river stone with one pale vein. 1 in radius
export function skipStone() {
  const [stone, vein] = colors('skipStone', ['#6a6488', '#d8ccff']);
  return done('skipStone', [shade(sculpt(new THREE.SphereGeometry(1, 40, 24), (q) => { const k = 1 + 0.1 * noise(q.x * 1.6 + 2, q.y * 1.6, q.z * 1.6); q.set(q.x * 1.25 * k, q.y * 0.62 * k, q.z * 1.02 * k); }),
    (q, u, v, c) => { const d = abs(q.z * 0.8 + 0.25 * sin(q.x * 3.4) - 0.1); c.copy(stone).multiplyScalar(0.85 + 0.25 * noise(q.x * 6, q.y * 6, q.z * 6)); c.lerp(vein, 1.3 * (1 - smooth(0.03, 0.14, d))); })]);
}
// Claim Feather: a red feather with a gold bead at its quill, 1 m tall, its face toward +z
export function claimFeather() {
  const [red, dark, gold] = colors('claimFeather', ['#e0453a', '#7a1626', '#ffd45a']);
  return done('claimFeather', [
    leaf([v3(-0.04, -0.3, 0), v3(0.05, 0.1, 0.03), v3(-0.03, 0.5, 0)], (u) => 0.2 * sin(PI * min(1, u ** 0.8 * 0.95 + 0.05)) ** 0.6 * (1 - 0.18 * smooth(0.8, 1, (u * 6) % 1)), { seg: 36, across: 6, face: v3(0, 0, 1), fold: 0.12 },
      (q, u, v, c) => { const s = abs(v - 0.5) * 2, barb = 0.5 + 0.5 * sin((u * 14 - s * 1.6) * TAU); c.copy(red).lerp(dark, 0.35 * barb + 0.55 * smooth(0.72, 1, u)); }),
    shade(tube([v3(-0.06, -0.46, 0), v3(-0.04, -0.3, 0), v3(0.05, 0.1, 0.03), v3(-0.02, 0.44, 0)], (u) => 0.018 * (1.1 - 0.8 * u), { seg: 20, sides: 5 }), lit(gold, 0.9)),
    shade(ball(0.075, 14, 10).translate(-0.06, -0.44, 0), lit(gold, 1.4)),
  ]);
}
// Creeping Spores: a small toadstool, 1 tall with its foot at y 0, in pale greys: the status it carries tints it
export function sporeCap() {
  const g = (k) => new THREE.Color(k, k, k), dots = spread(22).filter((d) => d.y > 0.1);
  return done('sporeCap', [
    shade(sculpt(new THREE.SphereGeometry(1, 44, 20, 0, TAU, 0, PI * 0.55), (q) => q.set(q.x * 0.5, q.y * 0.42 + 0.58, q.z * 0.5)), (q, u, v, c) => { const d = _p.set(q.x / 0.5, (q.y - 0.58) / 0.42, q.z / 0.5), n = dots.reduce((m, s) => min(m, s.distanceTo(d)), 9); c.copy(g(n < 0.2 ? 1.8 : 0.16 + 0.12 * d.y)); }),
    shade(new THREE.CylinderGeometry(0.5, 0.12, 0.1, 18, 1).translate(0, 0.51, 0), g(0.3)),
    shade(new THREE.CylinderGeometry(0.11, 0.16, 0.55, 9).translate(0, 0.275, 0), g(0.95)),
  ]);
}
// Spore Drift: a toadstool letting its spores go, to swim through. r is the dust bunny's radius
export function sporeDrift(r) {
  const [cap, pale, stem, spore] = colors('sporeDrift', ['#b0604a', '#f0c8a0', '#efe2c8', '#ffe08a']), roll = dice(12), dots = spread(14).filter((d) => d.y > 0.05);
  const parts = [
    shade(sculpt(new THREE.SphereGeometry(1, 22, 10, 0, TAU, 0, PI * 0.55), (q) => q.set(q.x * 0.85, q.y * 0.6 + 0.05, q.z * 0.85)), (q, u, v, c) => { const d = _p.set(q.x / 0.85, (q.y - 0.05) / 0.6, q.z / 0.85), n = dots.reduce((m, s) => min(m, s.distanceTo(d)), 9); c.copy(n < 0.2 ? pale : cap).multiplyScalar(0.8 + 0.3 * max(0, d.y)); }),
    shade(new THREE.CylinderGeometry(0.84, 0.24, 0.16, 20, 1).translate(0, -0.12, 0), lit(pale, 0.7)),
    shade(new THREE.CylinderGeometry(0.2, 0.28, 0.75, 10).translate(0, -0.48, 0), stem),
  ];
  for (let i = 0; i < 16; i++) { const a = i * 2.39996, d = 0.7 + roll() * 0.5, y = -0.45 + roll() * 1.35; parts.push(shade(ball(0.05 + roll() * 0.05, 7, 5).translate(cos(a) * d, y, sin(a) * d), lit(spore, 1.6))); }
  return done('sporeDrift', parts.map((g) => g.scale(r, r, r)));
}
// Pale Grub: a fat curled grub, lying on its side. r is the meatball's radius
export function paleGrub(r) {
  const [skin, fold, head] = colors('paleGrub', ['#f2e2c4', '#b08a68', '#a85a2c']), pts = Array.from({ length: 12 }, (_, i) => { const a = -0.5 + i / 11 * 4.1; return v3(cos(a) * 0.62, -0.34 + 0.12 * sin(i / 11 * PI), sin(a) * 0.62); });
  return done('paleGrub', [
    shade(tube(pts, (u) => 0.42 * (0.55 + 0.45 * sin(PI * min(1, u * 0.8 + 0.14))) * (0.84 + 0.16 * abs(sin(u * PI * 8))), { seg: 64, sides: 12 }), (q, u, v, c) => c.copy(fold).lerp(skin, smooth(0.1, 0.6, abs(sin(u * PI * 8)))).multiplyScalar(1.05)),
    shade(ball(0.25, 14, 10).translate(pts[11].x, pts[11].y, pts[11].z), fold),
    shade(ball(0.27, 14, 10).translate(pts[0].x, pts[0].y + 0.02, pts[0].z - 0.08), head),
    ...[-1, 1].map((k) => shade(ball(0.05, 7, 5).translate(pts[0].x + k * 0.1, pts[0].y + 0.17, pts[0].z - 0.26), lit(head, 0.15))),
  ].map((g) => g.scale(r, r, r)));
}
