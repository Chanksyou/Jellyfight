// The Sourmere's dead wood: the drowned roots that hold its bank (bankRoots), and its snags, trees the water took long ago, still standing.
// They mark the edge of the bog, and a few stand out in its pools.
//
// No two are alike. There are four builds (WAYS), each with its own range of height, thickness, lean and twist: a tall spire, a fork whose stems wind
// round each other, one bowed right over the water, and a broad hollow stump. All have roots like stilts, and most a few crooked arms, drawn with the
// ground's bark and hung with beardlichen (mire-plants.js, which grows on them where `beards` says). Their picture in the black water is their
// own shape again, upside down, put where the water is.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAY, smooth } from './jungle-land.js';
import { SHARED, landMaterial } from './jungle-shader.js';
import { ASIDE, MIRE, SOAK } from './mire-water.js';
import { SKY } from './mire-horizon.js';

const TAU = Math.PI * 2;

// tall, thick: from, to (m) · lean: how far its top stands off its foot, against its height · twist: how wide it winds, against its height, and how often
const WAYS = {
  spire: { tall: [0.7, 1.75], thick: [0.022, 0.052], lean: [0.03, 0.3], twist: [0.02, 1.2] },
  fork: { tall: [0.5, 1.25], thick: [0.045, 0.08], lean: [0.02, 0.25], twist: [0.045, 1.5] },
  bowed: { tall: [0.34, 0.72], thick: [0.034, 0.066], lean: [0.8, 1.5], twist: [0.03, 0.8] },
  stump: { tall: [0.17, 0.4], thick: [0.06, 0.115], lean: [0, 0.25], twist: [0.03, 0.5] },
};

// Where they stand: [{ x, y, z, r: the ground each needs, way, tall, thick, lean, twist, a0: which way it leans }]. here, start: mire.js · rooted: what already grows there ([{ x, z, r }])
export function placeSnags({ at, here, start, rooted, random }) {
  const out = [], R = ([a, b]) => a + (b - a) * random(), far = (x, z, d) => out.every((p) => Math.hypot(p.x - x, p.z - z) > d);
  // (dealt from a hand that is only filled again once it is empty, so every bog has all four)
  let hand = []; const deal = () => { if (!hand.length) hand = ['spire', 'fork', 'bowed', 'stump', 'spire'].map((k) => [random(), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k); return hand.pop(); };
  const free = (x, z, d) => !rooted.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + d);
  const put = (x, z, size, a0 = random() * TAU, way = deal()) => { const W = WAYS[way], thick = R(W.thick) * (0.75 + 0.25 * size); out.push({ x, y: at(x, z), z, r: thick * 2.6, way, tall: R(W.tall) * size, thick, lean: R(W.lean), twist: [W.twist[0] * random(), W.twist[1] * (0.5 + random())], a0 }); };
  // the first of them, one on each side of the way in: where the jungle stops
  const l = Math.hypot(start.x, start.z), ux = -start.x / l, uz = -start.z / l, first = random() < 0.5 ? ['fork', 'bowed'] : ['bowed', 'fork'];
  for (const side of [-1, 1]) for (let t = 0, n = out.length; t < 300 && out.length === n; t++) {
    const u = 0.95 + 0.9 * random(), o = side * (0.42 + 0.5 * random()), x = start.x + ux * u - uz * o, z = start.z + uz * u + ux * o, S = here(x, z);
    if (S.way < 0.34 || S.slope > 0.7 || S.y > 0.3 || !far(x, z, 0.6) || !free(x, z, 0.12)) continue;
    put(x, z, 0.9, Math.atan2(z - start.z, x - start.x) + side * 0.8, first[(side + 1) / 2]);
  }
  // round the edge, on the foot of the bank and just out from it
  for (let t = 0, n = out.length; t < 900 && out.length < n + 15; t++) {
    const l = (random() * 2 - 1) * PLAY, o = PLAY - 0.02 - random() * 0.45, k = random() < 0.5 ? -1 : 1, [x, z] = random() < 0.5 ? [l, k * o] : [k * o, l], S = here(x, z);
    if (S.way < 0.4 || S.home > 0.3 || S.sour < 0.1 || S.y > 0.25 || Math.hypot(x - start.x, z - start.z) < 1 || !far(x, z, 0.62) || !free(x, z, 0.2)) continue;
    put(x, z, 1, Math.atan2(-z, -x) + (random() - 0.5) * 2.4);
  }
  // out in the water
  for (let t = 0, n = out.length; t < 1500 && out.length < n + 9; t++) {
    const x = (random() * 2 - 1) * (PLAY - 0.5), z = (random() * 2 - 1) * (PLAY - 0.5), S = here(x, z);
    if (S.y > -0.012 || S.way < 0.42 || S.her < 1.5 || S.sour < 0.1 || Math.hypot(x - start.x, z - start.z) < 1.2 || !far(x, z, 1.05) || !free(x, z, 0.16)) continue;
    put(x, z, 0.72);
  }
  return out;
}

// one that stands between the camera and the jelly, or right against the camera, thins out to a fine sieve (`also`: or for a reason of its land's own, 0..1)
const clear = (also) => /* glsl */`
  {
    vec3 to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, from = vAt - cameraPosition; float t = clamp(dot(from, to) / dot(to, to), 0.0, 1.0);
    float thin = max(smoothstep(0.17, 0.07, distance(from, to * t)) * step(t, 0.93), max(smoothstep(0.5, 0.3, length(from)), ${also})); ivec2 c = ivec2(gl_FragCoord.xy) & 1;
    if (thin * 0.9 > (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard;
  }`;
export const CLEAR = clear('0.0');
const CLEAR_HER = clear('1.0 - aside(vAt)');   // (in her fight, what stands before the Underbell too)

export class Snags {
  // likenesses: other tall things the water should show ([{ x, y, z, size }]: Gulpers)
  constructor(root, uniforms, snags, likenesses, solids, random) {
    const quarters = [[], [], [], []], all = [], material = landMaterial(uniforms, { ...SOAK, head: SOAK.head + ASIDE, last: CLEAR_HER + SOAK.last }); this.beards = [];
    for (const s of snags) {
      const parts = this.tree(s, random);
      quarters[(s.x > 0) + 2 * (s.z > 0)].push(...parts); all.push(...parts.filter((g) => g.big));   // (the water shows no twigs)
      const m = new THREE.Mesh(new THREE.CylinderGeometry(s.thick * 0.75, s.thick * 1.25, s.way === 'bowed' ? 0.2 : 0.6, 9), solids[0].material); m.name = 'a snag'; m.position.set(s.x, s.y + (s.way === 'bowed' ? 0.09 : 0.29), s.z); m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); solids.push(m);
    }
    for (const some of quarters) if (some.length) { const m = new THREE.Mesh(mergeGeometries(some), material); m.name = 'snags'; m.userData.structural = false; m.userData.branches = true; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); }
    // (a Gulper's likeness is only its outline)
    for (const g of likenesses) all.push(bark(new THREE.LatheGeometry([[0.012, 0], [0.036, 0.06], [0.05, 0.13], [0.042, 0.22], [0.034, 0.27], [0.05, 0.3]].map(([x, y]) => new THREE.Vector2(x * g.size, y * g.size)), 9).translate(g.x, g.y, g.z), 2));
    this.mirror(root, uniforms, mergeGeometries(all.map((g) => g.rough?.() ?? g)));
  }

  tree({ x, y, z, way, tall, thick, lean, twist: [wind, turns], a0 }, random) {
    const R = (a, b) => a + (b - a) * random(), parts = [], big = (g) => parts.push(Object.assign(g, { big: true })), own = R(0, 9), way_ = [Math.cos(a0), Math.sin(a0)];
    // the way a trunk goes, u: 0 foot to 1 top. A bowed one rises, goes over, and hangs its head
    const over = way === 'bowed', P = (u) => {
      const o = lean * tall * (over ? 0.22 * u + 0.78 * u * u : u * u), h = over ? Math.sin(u * 2.05) / Math.sin(1.5707) : u, w = wind * tall * Math.min(1, u * 3), b = own + turns * TAU * u;
      return { x: x + way_[0] * o + Math.cos(b) * w - Math.cos(own) * w * 0.2, y: y - 0.02 + (tall + 0.02) * h, z: z + way_[1] * o + Math.sin(b) * w - Math.sin(own) * w * 0.2 };
    };
    // how thick: wide at the foot, with knots in it
    const knot = [R(0.2, 0.5), R(0.55, 0.85)], wide = (u) => thick * (1 - (over ? 0.8 : 0.66) * u) * (1 + 0.55 * Math.exp(-u * 16) + 0.22 * Math.exp(-(((u - knot[0]) / 0.05) ** 2)) + 0.16 * Math.exp(-(((u - knot[1]) / 0.04) ** 2)));
    // a trunk along P from u0 to 1, off to the side by `aside(u)`, snapped: it ends in a splinter on one side
    const trunk = (u0, k, aside, rows = 9, sides = 8) => {
      const spot = (u) => { const p = P(u), [ox, oz] = aside(u); return { x: p.x + ox, y: p.y, z: p.z + oz, r: wide(u) * k * (1 + 0.1 * Math.sin(u * 21 + own)) }; };
      const line = Array.from({ length: rows + 1 }, (_, i) => spot(u0 + (1 - u0) * i / rows)), top = line[rows], was = line[rows - 1], l = Math.hypot(top.x - was.x, top.y - was.y, top.z - was.z), on = (d, s) => ({ x: top.x + (top.x - was.x) / l * d + Math.cos(own) * s, y: top.y + (top.y - was.y) / l * d, z: top.z + (top.z - was.z) / l * d + Math.sin(own) * s });
      line.push({ ...on(thick * 1.1, thick * 0.4 * k), r: top.r * 0.45 }, { ...on(thick * 2, thick * 0.6 * k), r: 0.0006 });
      big(tube(line, Math.round(rows * 1.7), sides));
      return spot;
    };
    // a crooked arm from `from` on a trunk, long m, the way `a`, lifting by `up`; twigs and lichen on it
    const arm = (from, a, long, up, r) => {
      const c = Math.cos(a), d = Math.sin(a), jog = R(-0.35, 0.35), B = (t) => ({ x: from.x + (c * t - d * jog * Math.sin(t * 3)) * long, y: from.y + long * (up * t - 0.35 * t * t + 0.07 * Math.sin(t * 7 + own)), z: from.z + (d * t + c * jog * Math.sin(t * 3)) * long, r: Math.max(0.0008, r * (1 - 0.88 * t)) });
      big(tube([0, 0.25, 0.5, 0.75, 1].map(B), 7, 4));
      for (let k = 0; k < 2; k++) { const t = R(0.4, 0.85), q = B(t), e = a + R(0.5, 1.2) * (k ? 1 : -1), l = long * R(0.25, 0.45); parts.push(tube([q, { x: q.x + Math.cos(e) * l * 0.5, y: q.y + l * R(0, 0.4), z: q.z + Math.sin(e) * l * 0.5, r: q.r * 0.6 }, { x: q.x + Math.cos(e) * l, y: q.y + l * R(-0.2, 0.6), z: q.z + Math.sin(e) * l, r: 0.0007 }], 3, 3)); }
      for (let k = 0, m = 2 + (random() * 2 | 0); k < m; k++) { const q = B(R(0.25, 0.95)); this.beards.push(q.x, q.y - q.r * 0.6, q.z, R(0.6, 1.25), a + R(-0.3, 0.3), 0, 0, random()); }
    };
    const arms = (spot, n, from, long) => { for (let i = 0; i < n; i++) { const u = R(from, 0.95), q = spot(u); arm(q, own * 3 + i * 2.4 + R(-0.4, 0.4), long * R(0.16, 0.34) * (1.25 - u * 0.6), R(0.15, 0.75), q.r * R(0.32, 0.5)); } }, none = () => [0, 0];

    if (way === 'spire') arms(trunk(0, 1, none), 3 + (random() * 3 | 0), 0.42, tall);
    if (way === 'fork') {   // one foot, two or three stems winding round one another and then apart
      const split = R(0.16, 0.36), n = random() < 0.4 ? 3 : 2, foot = P(split), spread = R(0.1, 0.24) * tall;
      big(tube([0, 0.33, 0.66, 1, 1.12].map((k) => { const p = P(split * k); return { ...p, r: wide(split * k) * (k > 1 ? 0.5 : 1) }; }), 6, 9));
      for (let k = 0; k < n; k++) { const b = own + k / n * TAU, w = [0.78, 0.62, 0.48][k]; arms(trunk(split * 0.7, w, (u) => { const v = Math.max(0, u - split * 0.8) / (1 - split * 0.8), a = b + v * turns * 2.4, o = thick * 0.42 * Math.min(1, v * 9) + spread * v ** 1.6; return [Math.cos(a) * o, Math.sin(a) * o]; }, k ? 6 : 8, 6), 2, 0.5, (tall - foot.y + y) * 0.9); }
    }
    if (way === 'bowed') {   // its arms stood straight up once it had fallen, and what hangs, hangs from under it
      const spot = trunk(0, 1, none, 10);
      for (let i = 0, n = 3 + (random() * 3 | 0); i < n; i++) { const u = R(0.35, 0.92), q = spot(u); arm(q, a0 + R(-0.9, 0.9), tall * R(0.28, 0.6) * (1.2 - 0.5 * u), R(1.1, 1.9), q.r * R(0.35, 0.55)); }
      for (let i = 0; i < 5; i++) { const q = spot(R(0.45, 0.98)); this.beards.push(q.x, q.y - q.r * 0.8, q.z, R(0.8, 1.4), a0 + R(-0.4, 0.4), 0, 0, random()); }
    }
    if (way === 'stump') {   // hollow, its rim all splinters
      const teeth = 3 + (random() * 3 | 0), jag = (a) => 0.72 + 0.2 * Math.sin(a * 2 + own) + 0.2 * Math.abs(Math.sin(a * teeth * 0.5 + own * 2)) ** 3;
      const wall = (nu, nv) => { const g = new THREE.PlaneGeometry(1, 1, nv, nu), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const u = 1.4 * (0.5 + A.getY(i)), a = -(A.getX(i) + 0.5) * TAU, h = u < 1 ? u : 1 - (u - 1) * 1.6, p = P(h * jag(a)), r = thick * (1 + 0.5 * Math.exp(-h * 7) - 0.16 * h) * (1 + 0.09 * Math.sin(a * 3 + own + h * 2) + 0.05 * Math.sin(a * 7 + own)) * (u > 1 ? 0.8 - (u - 1) * 0.5 : 1); A.setXYZ(i, p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r); g.attributes.uv.setXY(i, u / 1.4, (i % (nv + 1)) / nv); } return Object.assign(bark(g, 1, tall * 1.4, 0.12 * Math.max(1, Math.round(TAU * thick / 0.12))), { rough: () => wall(5, 9) }); };   // (the grain runs up it)
      big(wall(14, 16));
      if (random() < 0.7) arm({ ...P(0.5), r: thick }, own * 2, R(0.12, 0.24), R(0.2, 0.9), thick * R(0.16, 0.28));
      for (let i = 0; i < 4; i++) { const a = own + i * 1.7, p = P(0.8 * jag(-a)); this.beards.push(p.x + Math.cos(a) * thick * 0.95, p.y, p.z + Math.sin(a) * thick * 0.95, R(0.5, 0.9), a + 1.57, 0, 0, random()); }
    }
    // roots like stilts, down into the mud
    for (let i = 0, n = 5 + (random() * 2 | 0); i < n; i++) {
      const a = own + (i + R(-0.25, 0.25)) / n * TAU, h = Math.min(tall * 0.4, R(0.045, 0.12)), out = Math.min(0.17, thick * R(1.9, 3.1)), s = P(h / tall * 0.8), c = Math.cos(a), d = Math.sin(a), q = thick * R(0.32, 0.5);
      big(tube([[0.3, h, 0.9], [0.95, h * 0.72, 1], [0.8 + 0.45, h * 0.34, 0.85], [1.75, 0, 0.7], [2.3, -0.035, 0.45]].map(([o, up, w], j) => ({ x: s.x + c * out * (o / 2.3) + d * 0.004 * j, y: y + up, z: s.z + d * out * (o / 2.3) - c * 0.004 * j, r: q * w })), 6, 5));
    }
    return parts;
  }

  // The same shapes in the water. Each corner is put on screen where its reflection goes but at the depth of the water's surface there, so
  // the ground and whatever stands in the water cover it as they cover the water (as the Underbell's: mire-underbell.js)
  mirror(root, uniforms, g) {
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'snags in the water', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...uniforms }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aBark; varying vec3 vAt, vOn; varying vec2 vOver;
        ${SHARED}${MIRE}
        vec3 meets(vec3 q, float level) { return cameraPosition + (q - cameraPosition) * clamp((cameraPosition.y - level) / max(1e-4, cameraPosition.y - q.y), 0.0, 1.0); }
        void main() {
        float level = tide(length(position.xz)); vec3 p = position; vOver = vec2(p.y - level, aBark.x);
        p.y = 2.0 * level - p.y;
        vec3 on = meets(p, level); float sway = max(0.0, level - p.y); p.x += sway * (0.035 * sin(on.z * 34.0 + uT * 1.3) + 0.02 * sin(on.z * 71.0 - uT * 2.1 + on.x * 20.0)); p.z += sway * 0.03 * sin(on.x * 31.0 - uT * 1.1);
        on = meets(p, level); vOn = on; vAt = p;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition; vec4 flat_ = projectionMatrix * viewMatrix * vec4(on, 1.0);
        #include <logdepthbuf_vertex>
        gl_Position.z = flat_.z / flat_.w * gl_Position.w;
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vAt, vOn; varying vec2 vOver;
        ${SHARED}${SKY}${MIRE}
        void main() {
        #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
          gl_FragDepth = log2(1.0 + dot(vOn - cameraPosition, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]))) * logDepthBufFC * 0.5;
        #endif
        if (vOver.x < 0.0) discard;
        vec3 eye = normalize(cameraPosition - vOn); float slip = texture2D(uNoise, vOn.xz * vec2(2.1, 5.0) + uT * vec2(0.03, 0.05)).g, whole = 1.0 - smoothstep(0.5, 0.66, slip + 0.12 * min(1.0, vOver.x * 2.0));
        float show = clamp(0.3 + 1.1 * pow(1.0 - abs(eye.y), 2.0), 0.0, 0.92) * mix(0.35, 1.0, whole) * (1.0 - hazeAt(distance(cameraPosition, vOn))) * (1.0 - 1.1 * clamp(mistAt(vOn, 0.0, texture2D(uGlowMap, onMap(vOn.xz)).a), 0.0, 1.0)) * (1.0 - 0.9 * sourAt(waysAt(vOn.xz).b));   // (sour water is too thick to mirror a trunk: on it the shape read as a hard dark patch)
        vec3 col = mix(vec3(0.42, 0.38, 0.31), vec3(0.75, 0.42, 0.14), step(1.5, vOver.y)) * (uSky * 0.16 + uMoon * 0.05) * clamp(0.3 + 2.0 * vOver.x, 0.0, 1.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= show; }`,
    }));
    m.name = 'snags in the water'; m.renderOrder = -1; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  }
}

// What holds the bank at the bog's edge together, a list of tubes for each side: long drowned roots lying in it one over another, the thickest
// along its foot so the line where the way ends is plain, and short ones feeling their way down out of it into the water
export function bankRoots(land, random, noise) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([sx, sz]) => {
    const put = (l, o) => (sx ? [sx * (PLAY + o), l] : [l, sz * (PLAY + o)]), key = sx * 7 + sz * 13, reach = PLAY + 0.2, lay = (l, o) => { const [x, z] = put(Math.max(-reach, Math.min(reach, l)), o); return land.at(x, z); }, out = [];
    for (let q = 0; q < 5; q++) {
      const own = random() * 40, r = [0.05, 0.036, 0.027, 0.034, 0.02][q], o = [-0.005, 0.05, 0.08, 0.14, 0.1][q], roam = [0.012, 0.06, 0.09, 0.07, 0.12][q];
      out.push(Array.from({ length: 31 }, (_, i) => {
        const l = -reach + 2 * reach * i / 30, off = o + roam * noise(l / 0.62 + own, key) * 1.6, R = r * (1 + 0.9 * noise(l / 0.7 + own, key + 9)), [x, z] = put(l, off);
        // (it lies in the bank, and goes under it and comes up again)
        let y = -9; for (let d = -0.16; d <= 0.17; d += 0.04) y = Math.max(y, lay(l + d, off) - Math.abs(d) * 0.5);
        return { x, z, y: Math.max(y, 0) + R * 0.15 - (q ? 0.055 * smooth(0.05, 0.4, noise(l / 0.45 + own, key + 5)) : 0), r: R };
      }));
    }
    for (let l = -PLAY + 0.15; l < PLAY - 0.1; l += 0.16 + random() * 0.6) {
      const lean = (random() < 0.5 ? -1 : 1) * (0.1 + 0.45 * random()), long = 0.1 + 0.24 * random() ** 2, r = 0.007 + 0.014 * random() ** 2;
      out.push(Array.from({ length: 6 }, (_, i) => { const u = i / 5, a = l + lean * u * u + 0.03 * Math.sin(u * 6 + l * 9), o = 0.14 - (0.14 + long) * u, [x, z] = put(a, o); return { x, z, y: lay(a, o) + r * (0.9 - 1.5 * u * u) + 0.02 * Math.sin(u * 3.1), r: r * (1.25 - u) }; }));
    }
    return out;
  });
}

// a tube along points { x, y, z, r }, as the land's shader wants it (jungle.js has its own)
export function tube(path, nu = 22, nv = 7, is = 1) {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(p.x, p.y, p.z))), g = new THREE.TubeGeometry(curve, nu, 1, nv), P = g.attributes.position, last = path.length - 1;
  for (let i = 0; i <= nu; i++) { const c = curve.getPointAt(i / nu), s = i / nu * last, q = path[Math.min(last - 1, Math.floor(s))], n = path[Math.min(last, Math.floor(s) + 1)], r = q.r + (n.r - q.r) * (s % 1); for (let j = 0; j <= nv; j++) { const k = i * (nv + 1) + j; P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); } }
  // (`rough`: the same with fewer sides, for the water)
  return Object.assign(bark(g, is, curve.getLength(), 0.12 * Math.max(1, Math.round(TAU * Math.max(...path.map((p) => p.r)) / 0.12))), { rough: () => tube(path, Math.ceil(nu * 0.6), Math.max(3, Math.ceil(nv / 2)), is) });
}
// is: 0 stone, 1 bark · long, round: how far its uvs run along it and round it (m)
export function bark(g, is, long = 0, round = 0) {
  const uv = (g.index ? g.toNonIndexed() : g).attributes.uv;
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5); g.computeVertexNormals(); g = g.toNonIndexed();
  const way = new Float32Array(uv.count * 3);
  for (let k = 0; k < uv.count; k++) way.set([is, uv.getX(k) * long, uv.getY(k) * round], k * 3);
  g.setAttribute('aBark', new THREE.BufferAttribute(way, 3));
  return g;
}
