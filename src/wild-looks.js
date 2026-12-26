// The new world's cosmetics ("Again, Little Light"): what they are made of. The pieces themselves are in
// wild-jungle.js, wild-bog.js, wild-shore.js and wild-coast.js, one file for each act; character.js wears them,
// cosmetics.js says what opens each.
//
// A hat is grown from parts (tubes, blades, sculpted shapes), each painted per vertex: its colour, how much it glows,
// how much mother-of-pearl it shows, how light catches its edge, and how freely it moves in the water. All of it is
// merged into one mesh (two, if some of it is see-through) with one shader, so a whole living wreath is one draw
// and nothing in it is moved by the CPU.
//
//   hats: { fernring: { name: 'Fern ring', build(k) { k.add(paint(tube([...], 0.01), { color: '#2f7a5a', sway: 0.4 })); } } }
//   patterns: { roots: { name: 'Rootlight', drift: 0.004, paint(g, w, h, c) { … } } }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';

// Seeded dice, so a piece always grows the same way
export function dice(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296;
}
// smooth noise in space, -1 to 1: what keeps a sculpted shape from looking turned on a lathe
const corner = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
  let s = 0;
  for (let i = 0; i < 8; i++) s += corner(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2)) * (i & 1 ? u : 1 - u) * (i & 2 ? v : 1 - v) * (i & 4 ? w : 1 - w);
  return s;
}
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const linear = (hex) => new THREE.Color(hex).convertSRGBToLinear();
// a colour part way along a list of them ('#…'), t 0 to 1
const ramps = new Map();
export function ramp(hexes, t) {
  const key = hexes.join();
  if (!ramps.has(key)) ramps.set(key, hexes.map(linear));
  const list = ramps.get(key), x = Math.min(0.9999, Math.max(0, t)) * (list.length - 1), i = Math.floor(x);
  return list[i].clone().lerp(list[i + 1] || list[i], x - i);
}

// --- Shapes ---------------------------------------------------------------
// A tube along points (or a curve), `r` its radius: a number or (u) => radius, u 0 root to 1 tip. uv.x runs along it. `flat` squashes it
export function tube(points, r, { seg = 24, sides = 8, flat = 1, bump = null } = {}) {
  const curve = points.getPointAt ? points : new THREE.CatmullRomCurve3(points), at = typeof r === 'function' ? r : () => r;
  const g = new THREE.TubeGeometry(curve, seg, 1, sides, false), p = g.attributes.position, uv = g.attributes.uv, c = v3(0, 0, 0);
  const F = curve.computeFrenetFrames(seg, false);
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), k = Math.round(u * seg);
    curve.getPointAt(Math.min(1, u), c);
    const d = v3(p.getX(i) - c.x, p.getY(i) - c.y, p.getZ(i) - c.z), a = d.dot(F.normals[k]), b = d.dot(F.binormals[k]), R = at(u) * (bump ? 1 + bump(u, uv.getY(i)) : 1);
    p.setXYZ(i, c.x + (F.normals[k].x * a + F.binormals[k].x * b * flat) * R, c.y + (F.normals[k].y * a + F.binormals[k].y * b * flat) * R, c.z + (F.normals[k].z * a + F.binormals[k].z * b * flat) * R);
  }
  g.computeVertexNormals();
  return g;
}
// A leaf, petal, feather or fin: a strip along points, `width` half its width: (u) => units. `face` is which way its
// upper side looks (a vector, or (u) => vector). fold: a crease down the middle (+ up at the sides); wave: ruffled
// edges [how many, how deep]. uv: x along it, y across it (0.5 the midrib)
export function blade(points, width, { seg = 16, across = 4, face = v3(0, 1, 0), fold = 0, wave = null, curl = 0 } = {}) {
  const curve = points.getPointAt ? points : new THREE.CatmullRomCurve3(points);
  const pos = [], uv = [], index = [], up = v3(0, 0, 0), side = v3(0, 0, 0), t = v3(0, 0, 0), c = v3(0, 0, 0);
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, w = width(u);
    curve.getPointAt(u, c); curve.getTangentAt(u, t);
    up.copy(typeof face === 'function' ? face(u) : face); up.addScaledVector(t, -up.dot(t)).normalize();
    side.crossVectors(t, up).normalize();
    for (let j = 0; j <= across; j++) {
      const s = (j / across) * 2 - 1, e = Math.abs(s);
      const lift = (fold * e + curl * e * e) * w + (wave ? Math.sin(u * wave[0] * Math.PI * 2 + (s > 0 ? 0 : 1.7)) * wave[1] * e * e : 0);
      pos.push(c.x + side.x * s * w + up.x * lift, c.y + side.y * s * w + up.y * lift, c.z + side.z * s * w + up.z * lift);
      uv.push(u, j / across);
      if (i < seg && j < across) { const a = i * (across + 1) + j, b = a + across + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
// Push every point of a shape: fn(point, u, v) moves it in place
export function sculpt(geo, fn) {
  const p = geo.attributes.position, uv = geo.attributes.uv, q = v3(0, 0, 0);
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); fn(q, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); p.setXYZ(i, q.x, q.y, q.z); }
  geo.computeVertexNormals();
  return geo;
}
// Stand a shape built along +y at `at`, pointing along `dir`
const UP = v3(0, 1, 0);
export const stand = (geo, at, dir, turn = 0) => geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, turn))).translate(at.x, at.y, at.z);

// --- Paint ----------------------------------------------------------------
// What each point of a shape is like. Each is a value, or a function of (point, u, v):
//   color '#rrggbb' (or a THREE.Color, already linear: ramp()), glow its own light (1 = as bright as its colour),
//   nacre 0-1 mother-of-pearl, rim how light catches its edge, sway how far it moves in the water (units: 0.02 is a lot
//   for a leaf's tip, 0 at its root), phase (radians) so that neighbours don't move together, beat how much its glow
//   breathes (0-1), lift how far it slowly rises and falls along its own normal (a wing), matte 0-1 no shine on it (only in a
//   solid part). Only in a see-through part: alpha, film (true: a thin clear wall, denser where you look along it),
//   halo (true: a soft light, gone at its edge; for a ball)
export function paint(geo, { color = '#ffffff', glow = 0, nacre = 0, rim = 0, sway = 0, phase = 0, beat = 0, alpha = 1, lift = 0, matte = 0, film = false, halo = false } = {}) {
  if (geo.index) { const g = geo.toNonIndexed(); geo.dispose(); geo = g; }   // (keeps its smooth normals)
  const p = geo.attributes.position, uv = geo.attributes.uv, n = p.count, q = v3(0, 0, 0);
  const col = new Float32Array(n * 4), fx = new Float32Array(n * 4), at = new Float32Array(n * 3), flat = typeof color === 'string' ? linear(color) : color;
  const val = (f, u, v) => (typeof f === 'function' ? f(q, u, v) : f);
  for (let i = 0; i < n; i++) {
    q.fromBufferAttribute(p, i);
    const u = uv ? uv.getX(i) : 0, v = uv ? uv.getY(i) : 0;
    let c = typeof flat === 'function' ? flat(q, u, v) : flat;
    if (typeof c === 'string') c = ramp([c, c], 0);
    // (a see-through part's alpha says more: below 0 a film, above 1 a halo)
    col.set([c.r, c.g, c.b, val(alpha, u, v) * (film ? -1 : 1) * (1 - val(matte, u, v)) + (halo ? 2 : 0)], i * 4);
    fx.set([val(glow, u, v), val(nacre, u, v), val(rim, u, v), val(sway, u, v)], i * 4);
    at.set([val(phase, u, v), val(beat, u, v), val(lift, u, v)], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('wildFx', new THREE.BufferAttribute(fx, 4));
  geo.setAttribute('wildAt', new THREE.BufferAttribute(at, 3));
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color', 'wildFx', 'wildAt'].includes(k)) geo.deleteAttribute(k);
  return geo;
}

// Mother-of-pearl, the same in a hat and on a bell: colours that turn with the angle you see it from
export const NACRE = /* glsl */`
  vec3 nacre(float nv, vec3 p) {
    float t = 0.9 * nv + 0.25 * sin(p.y * 21.0 + 3.0 * sin(p.x * 9.0)) + 0.2 * sin(p.z * 17.0 + p.x * 11.0);
    return vec3(0.80, 0.82, 0.86) + vec3(0.24, 0.17, 0.20) * cos(6.28318 * (t + vec3(0.0, 0.36, 0.70)));
  }`;
function compile(shader) {
  Object.assign(shader.uniforms, this.userData.wild);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec4 wildFx; attribute vec3 wildAt; uniform float wildT; uniform vec3 wildDrift;
      varying vec4 vWild; varying vec3 vWildP;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vWildP = position;
      { float a = wildAt.x, s = wildFx.w;
        transformed += s * (vec3(sin(wildT * 1.3 + a + position.y * 7.0), 0.45 * sin(wildT * 1.7 + a * 1.7), cos(wildT * 1.1 + a * 1.3 + position.x * 7.0)) + wildDrift) + normal * wildAt.z * sin(wildT * 0.9 + a); }
      vWild = vec4(wildFx.x * (1.0 - wildAt.y * (0.5 + 0.5 * sin(wildT * 1.5 + wildAt.x * 2.0))), wildFx.yz, 1.0);`);
  if (!this.userData.clear) shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(1.0, roughnessFactor, vColor.a); diffuseColor.a = opacity;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vWild; varying vec3 vWildP;' + NACRE)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float nv = saturate(abs(dot(normal, normalize(vViewPosition)))), edge = pow(1.0 - nv, 3.0);
        float vis = diffuseColor.a / max(opacity, 0.0001);   // (as paint() wrote it, however far a Mirage has faded the hat)
        if (vis < 0.0) vis = mix(-vis, 0.92, pow(1.0 - nv, 2.2));
        if (vis > 1.5) vis = (vis - 2.0) * nv * nv * nv;
        diffuseColor.a = vis * opacity;
        vec3 own = diffuseColor.rgb, pearl = nacre(nv, vWildP);
        diffuseColor.rgb = mix(own, own * pearl, vWild.y);
        totalEmissiveRadiance += own * vWild.x + own * (pearl * 0.35 + edge * 0.5) * vWild.y + (own * 0.8 + 0.2 * dot(own, vec3(0.33))) * edge * vWild.z; }`);
}
const material = (clear, wild) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide, transparent: clear, depthWrite: !clear, forceSinglePass: true });
  m.userData.wild = wild; m.userData.clear = clear;      // (a Mirage makes a solid one see-through too: matte is not how solid it is)
  m.onBeforeCompile = compile; m.customProgramCacheKey = () => (clear ? 'wild-clear' : 'wild');
  return m;
};

// --- Wearing them -----------------------------------------------------------
// Grow hat `spec` on a jelly's crown. `k`: what character.js knows of the bell it stands on (see there). Returns
// what moves it: update(dt, vel) with the jelly's own speed in units, so it streams back as the jelly swims
export function growHat(spec, k) {
  const solid = [], clear = [], wild = { wildT: { value: 0 }, wildDrift: { value: v3(0, 0, 0) } }, made = [];
  spec.build({ ...k, add: (...geos) => solid.push(...geos.flat()), addClear: (...geos) => clear.push(...geos.flat()) });
  for (const [list, see] of [[solid, false], [clear, true]]) {
    if (!list.length) continue;
    const geo = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    const m = new THREE.Mesh(geo, material(see, wild));
    if (see) m.renderOrder = 4;
    k.top.add(m); made.push(m);
  }
  const drift = wild.wildDrift.value, limit = LOOK.num('wild-drift-max', 2.2), lag = LOOK.num('wild-drift', 0.55);
  const back = (x) => Math.max(-limit, Math.min(limit, -x * lag));   // how far it streams back from that much speed
  return {
    made,
    update(dt, vel, rest) {
      if (rest) { wild.wildT.value = 0; drift.set(0, 0, 0); return; }
      if (juice.calm) { drift.set(0, 0, 0); return; }   // Reduce effects: it holds still
      wild.wildT.value += dt;
      const e = 1 - Math.exp(-dt * 5);
      drift.x += (back(vel.x) - drift.x) * e; drift.y += (back(vel.y) - drift.y) * e; drift.z += (back(vel.z) - drift.z) * e;
    },
  };
}
