// The edge of the jungle: a wall of rock all the way round, with giant roots grown over it. Its face stands where the way ends
// (jungle-land.js PLAY), so what looks shut is shut: there is no ground to see past it, only the thicket along its top and the far
// grove. The great roots come over its lip out of the thicket, wander down along it, fork, cross and go into the ground, with hair
// roots hanging off them; one lies along its foot, so the line is plain; where the river comes in and goes out they hang close as bars.
// A thread of the Weave runs in them: touch the wall and a light runs off both ways, down in the cracks of their bark (jungle.js).
// Drawing: a mesh for each half of a side. Near the jelly every ring of a root is drawn, further off one in three, and no hair roots (`near`).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, PLAY, smooth } from './jungle-land.js';
import { SHARED, closeUp, lit } from './jungle-shader.js';

const TAU = Math.PI * 2, STEP = 0.045, SPAN = 0.45, HALVES = 9;   // m between a great root's rings; a stretch drawn finely or not (m), and how many of them to a half of a side
export const WALL = 0.5;                 // how tall it stands over the ground at its foot (m)

// The roots, a list for each side: points { x, y, z, r } from where it starts to where it ends, how many sides it has, and a number of its own
export function rimRoots(land, random, noise) {
  const R = (a, b) => a + (b - a) * random();
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([sx, sz]) => {
    // along the wall (l), out from its face (o)
    const put = (l, o) => (sx ? [sx * (PLAY + o), l] : [l, sz * (PLAY + o)]), high = (l, o) => land.at(...put(l, o));
    const foot = (l) => high(Math.max(-PLAY + 0.03, Math.min(PLAY - 0.03, l)), -0.03);
    // the foot, evened out: a root spans a gap rather than dipping into it
    const base = (l) => { let y = -9; for (let d = -0.35; d <= 0.36; d += 0.07) y = Math.max(y, foot(l + d) - Math.abs(d) * 0.25); return y; };
    // out along the ground from the foot to where the face stands this high, so a root lies on the rock and not in it
    const face = (l, y) => { let o = -0.02; while (o < 0.16 && high(l, o) < y) o += 0.01; return o; };
    const out = [], reach = PLAY + 0.2;
    const add = (P, sides) => {   // (its bends evened out)
      for (let go = 0; go < 3; go++) P = P.map((p, i) => { const a = P[i - 1], b = P[i + 1]; return a && b ? { ...p, x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4, z: (a.z + 2 * p.z + b.z) / 4 } : p; });
      out.push({ P, sides, own: random() * 40, side: [sx, sz] });
      return P;
    };
    // hair roots, let down off one of them
    const hairs = (P, many) => { for (let k = 0; k < many; k++) {
      const p = P[Math.floor(R(0.1, 0.9) * P.length)], long = Math.min(R(0.06, 0.26), p.y - land.at(p.x - sx * 0.05, p.z - sz * 0.05)), r = R(0.0012, 0.0028), sway = R(-0.09, 0.09), turn = R(0, 6);
      if (long > 0.04) add(Array.from({ length: 6 }, (_, i) => { const u = i / 5, a = sway * u * u + 0.02 * Math.sin(turn + u * 6) * u, b = p.r * 0.8 * Math.min(1, u * 5) + 0.014 * Math.sin(turn * 2 + u * 4) * u; return { x: p.x - sx * b + (sz ? a : 0), z: p.z - sz * b + (sx ? a : 0), y: p.y - p.r * 0.3 - long * u, r: r * (1.05 - 0.9 * u) }; }), 3);
    } };
    // one root, from (l, up over the foot) off along the wall (way: 1 or -1) for about `long`, then into the ground. from: it forks off another there, at that slope
    const grow = (l, up, way, thick, long, over, from) => {
      const own = R(0, 40), P = [];
      for (let s = 0, tilt; s < long + 1.5 && Math.abs(l) < reach; s += STEP) {
        tilt = -0.12 + 0.9 * noise(s / 0.42 + own, 3) - 1.25 * smooth(long * 0.7, long, s) + (from === undefined ? -1.1 : from) * Math.exp(-s / 0.16);
        if (up < 0.07 && s < long * 0.7) tilt = Math.max(tilt, 0.1);
        if (up > WALL && s > 0.2) tilt = Math.min(tilt, -0.3);
        const r = thick * (1 - 0.55 * Math.min(1, s / long)) * (1 + 0.5 * noise(s / 0.3 + own, 7) + 0.25 * noise(s / 0.11 + own, 9)) * (from === undefined ? 1 : 1 + 0.7 * Math.exp(-s / 0.05)), last = P[P.length - 1];
        // (never standing up over the wall's top; and where a cliff rises in its way it goes in under it rather than straight up)
        const lip = from === undefined ? Math.exp(-s / 0.09) : 0, y = Math.min(base(l) + up, high(l, 0.2) + r * 0.4, last ? last.y + 0.9 * STEP : 9), o = face(l, y) - r * 0.3 - over * smooth(0, 0.2, s) - 0.03 * smooth(0.07, 0, up) + 0.24 * lip, [x, z] = put(l, o);
        P.push({ x, z, y: lip > 0.05 ? Math.max(y, land.at(x, z) + r * 0.2) : y, r, l, up, s, tilt });
        if (y < foot(l) - r - 0.015) break;
        l += way * Math.cos(tilt) * STEP; up += Math.sin(tilt) * STEP;
      }
      P.slice(-5).forEach((p, i) => { p.r *= 0.9 - 0.19 * i; });   // (to a tip, wherever it gives out)
      return P.length > 5 ? P : null;
    };
    const flat = Array.from({ length: Math.ceil(2 * reach / 0.06) + 1 }, (_, i) => { const l = -reach + i * 0.06, r = 0.036 * (1 + 0.7 * noise(l / 0.6, 5 + sx * 7 + sz * 13) + 0.3 * noise(l / 0.17, 8 + sx)), [x, z] = put(l + 0.02 * noise(l / 0.3, 2), -0.012 - r * 0.4 + 0.03 * noise(l / 0.4, 11 + sz)); return { x, z, y: base(l) - 0.002 + 0.05 * noise(l / 0.35, 4 + sx + sz * 3), r }; });
    add(flat, 8);
    for (let k = 0, n = 9; k < n; k++) {
      const way = k % 2 ? 1 : -1, l = (k + R(0.1, 0.9)) / n * 2 * PLAY - PLAY - way * 0.5, thick = R(0.026, 0.046) * (k % 3 ? 1 : 1.35);
      const P = grow(Math.max(-PLAY, Math.min(PLAY, l)), WALL + R(0, 0.06), way, thick, R(1.3, 3), 0.008 * (k % 3));
      if (!P) continue;
      add(P, 10); hairs(P, 5);
      for (let f = 0, many = 2 + (random() * 2 | 0); f < many; f++) {   // it forks, each fork off its own way, and some of those again
        const at = P[Math.floor((f + R(0.3, 0.9)) / many * 0.8 * P.length)], C = at.up > 0.05 && grow(at.l, at.up, random() < 0.8 ? way : -way, at.r * R(0.45, 0.7), R(0.4, 1.3), 0.004, at.tilt + (random() < 0.5 ? -1 : 1) * R(0.5, 1));
        if (!C) continue;
        add(C, 6); hairs(C, 2);
        const p = C[C.length >> 1], D = p.up > 0.08 && grow(p.l, p.up, random() < 0.6 ? way : -way, p.r * 0.6, R(0.25, 0.6), 0, p.tilt + (random() < 0.5 ? -0.8 : 0.8));
        if (D) add(D, 4);
      }
    }
    // and where the river runs through, close together, to its bed
    for (let l = -PLAY + 0.1; l < PLAY - 0.05; l += R(0.05, 0.075)) {
      if (land.shore(...put(l, -0.02)) >= 0.04) continue;
      const lean = R(-0.04, 0.04), y0 = foot(l + lean) - 0.02, y1 = base(l) + WALL + 0.05, r = R(0.011, 0.024), turn = R(0, 6);
      add(Array.from({ length: 13 }, (_, i) => { const u = i / 12, [x, z] = put(l + lean * u * u + 0.016 * Math.sin(u * 7 + turn), 0.01 - r + 0.012 * Math.sin(u * 5 + turn * 2)); return { x, z, y: y1 + (y0 - y1) * u, r: r * (1.15 - 0.45 * u + 0.2 * Math.sin(u * 13 + turn) + 0.9 * smooth(0.8, 1, u)) }; }), 6);
    }
    return out;
  });
}

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSkin;     // along the root (m), round it (0..1), how often its bark repeats round it, a number of its own
attribute vec2 aDeep;     // how open it lies to the light (0 behind it, or under another), how thick it is (m)
varying vec3 vAt, vN;
varying vec4 vSkin;
varying vec2 vDeep;
void main() {
  vAt = position; vN = normal; vSkin = aSkin; vDeep = aDeep;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt, vN;
varying vec4 vSkin;
varying vec2 vDeep;
uniform vec3 uBarkA, uBarkB, uMossA, uMossB;
uniform float uSap;
uniform highp sampler2DArray uDetail;
${SHARED}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n0 = normalize(vN), eye = cameraPosition - vAt; float far = length(eye), s = vSkin.x, a = vSkin.y, own = vSkin.w, open = vDeep.x, thick = smoothstep(0.004, 0.022, vDeep.y);
  // its bark twice: great plates and the splits between them, which show from afar, and the fibres on them close up
  vec4 broad = texture2D(uNoise, vec2(a, s * 1.3 + own)), slow = texture2D(uNoise, vec2(a, s * 0.45 + own * 1.7));
  vec2 skin = vec2(s * 8.3333, a * vSkin.z + own) + (broad.rg - 0.5) * vec2(0.0, 0.35), wide = vec2(s * 3.1 + own, a + s * 0.35 + (slow.r - 0.5) * 0.5);
  vec4 plate = texture(uDetail, vec3(wide, 3.0)), fibre = texture(uDetail, vec3(skin, 3.0));
  float near = smoothstep(2.4, 0.7, far), high = plate.a * 0.65 + mix(0.5, fibre.a, near) * 0.35;
  // which way the pictures lie on it
  vec3 dx = dFdx(vAt), dy = dFdy(vAt), px = cross(dy, n0), py = cross(n0, dx); vec2 gx = dFdx(vSkin.xy), gy = dFdy(vSkin.xy);
  vec3 T = px * gx.x + py * gy.x, B = px * gx.y + py * gy.y; T /= max(length(T), 1e-9); B /= max(length(B), 1e-9);
  vec2 lie = (plate.xy * 2.0 - 1.0) * 1.5 * thick + (fibre.xy * 2.0 - 1.0) * near * 1.5;
  vec3 n = normalize(n0 + (T * lie.x + B * lie.y) * step(1e-12, dot(gx, gx) + dot(gy, gy)));
  float split = smoothstep(0.42, 0.12, high);                              // down in a crack
  vec3 col = mix(uBarkA, uBarkB, clamp(0.15 + 0.55 * broad.g + 0.75 * (plate.b - 0.35), 0.0, 1.0)) * mix(1.0, 0.1 + 1.75 * fibre.b, near) * (0.65 + 1.1 * plate.b) * (1.0 - 0.7 * split);
  col = mix(col, col * vec3(0.78, 1.0, 1.02), slow.g);                      // greener and greyer in stretches
  // lichen in pale crusts where the bark is dry, moss in ragged cushions on what faces up and down in the cracks beside it
  float crust = smoothstep(0.6, 0.68, texture2D(uNoise, vec2(a * 2.0, s * 3.7 + own)).b * 0.6 + slow.a * 0.5) * smoothstep(0.35, 0.6, high) * open;
  col = mix(col, vec3(0.2, 0.25, 0.2) * (0.5 + fibre.b), 0.5 * crust);
  vec4 tuft = texture(uDetail, vec3(vAt.xz * 9.0 + vAt.y * vec2(4.0, 6.0), 0.0));
  float moss = smoothstep(0.44, 0.6, n0.y * 0.5 + 0.55 * slow.b + 0.35 * (broad.b - 0.5) + 0.3 * (tuft.a - 0.5) - 0.18 * high) * thick;
  col = mix(col, mix(uMossA, uMossB, tuft.b * 0.8 + 0.5 * (broad.r - 0.4)) * (0.35 + 1.2 * tuft.a), moss);
  n = normalize(mix(n, n0 + vec3(tuft.x * 2.0 - 1.0, 0.0, tuft.y * 2.0 - 1.0) * 0.9 * near, moss));
  // the light on it, as on the ground (jungle-shader.js LAND)
  vec4 w = texture2D(uWeave, onMap(vAt.xz)), ground = texture2D(uGlowMap, onMap(vAt.xz));
  vec3 moon = uMoon * canopy(vAt.xz), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j), rained = wetAt(vAt.xz), damp = max(rained, 0.6 * (1.0 - moss) * smoothstep(0.75, 0.35, open));
  col *= 1.0 - 0.35 * damp;
  vec3 half_ = normalize(j * inversesqrt(d2 + 1e-6) + eye / far), light = uJellyColor * uJellyLight / (d2 + uJellySoft.x);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + moon * max(0.0, dot(n, uMoonDir)) + light * 1.25 * mix(uJellySoft.y * 0.6, 1.0, max(0.0, dot(j / sqrt(d2 + 1e-6), n))) + ground.rgb * 2.2 * uEmit;
  col *= L * open * (0.7 + 0.7 * high);
  col += (light * 0.16 + moon * 0.1) * open * (0.25 + 0.75 * damp) * (1.0 - 0.8 * moss) * high * pow(max(0.0, dot(n, half_)), 22.0);
  // the light is inside the wood: sap in a few long veins that come near the skin and sink away, seen down in the cracks, and the wood round
  // them warmed by it. It wells up as a pulse goes by along the thread
  float line = abs(texture2D(uNoise, vec2(a + (broad.b - 0.5) * 0.12 + (plate.a - 0.5) * 0.05, s * 0.55 + own)).r - 0.5), wells = smoothstep(0.34, 0.6, texture2D(uNoise, vec2(own * 0.37, s * 0.7)).g + 0.3 * (slow.a - 0.5));
  float sap = (smoothstep(0.035, 0.0, line) * (0.25 + 0.75 * smoothstep(0.7, 0.3, high)) + 0.2 * smoothstep(0.16, 0.0, line) * (0.4 + split) + 0.05 * split) * (0.12 + 0.88 * wells);
  sap *= thick * (1.0 - 0.8 * moss);
  float sick = w.b * w.b;
  col = mix(col, col * vec3(0.34, 0.24, 0.24), min(1.0, w.b * 1.3));
  col += mix(uPulse, uCorrupt, min(1.0, 1.5 * w.b)) * uEmit * uSap * sap * (0.8 + 0.15 * sin(uT * 0.8 - s * 2.5 + own) + 2.6 * w.r * (1.0 - 0.8 * w.b) + uBlight * sick);
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.3, ground.a) * 0.6);
  gl_FragColor = vec4(mix(col, uHaze, hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Rim {
  constructor(root, uniforms, land, random, noise) {
    const c = (n, d) => ({ value: lit(n, d) });
    const skin = new THREE.ShaderMaterial({ name: 'the wall\'s roots', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...uniforms, uDetail: { value: closeUp() }, uSap: { value: LOOK.num('jungle-rim-sap', 1) }, uBarkA: c('jungle-bark-a', '#2b211c'), uBarkB: c('jungle-bark-b', '#8a7058'), uMossA: c('jungle-moss-a', '#2b3a2c'), uMossB: c('jungle-moss-b', '#667654') } });
    this.meshes = rimRoots(land, random, noise).flatMap((side) => this.build(side, land)).map(({ g, spans }) => {
      const m = new THREE.Mesh(g, skin); m.name = skin.name; m.userData.structural = false; m.userData.noCollide = m.userData.noCameraFade = true; m.userData.spans = spans; root.add(m);
      return m;
    });
    this.near({ x: 0, z: 0 }, 1);
  }

  // a side's roots, as two meshes: corners, and for each stretch of the wall its triangles drawn finely and not
  build(side, land) {
    const halves = [0, 1].map(() => ({ at: [], nor: [], skin: [], deep: [], spans: Array.from({ length: HALVES }, () => ({ fine: [], far: [], x: 0, z: 0 })) }));
    const [sx, sz] = side[0].side, along = (p) => (sx ? p.z : p.x), out = new THREE.Vector3(sx, 0, sz), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Vector3();
    // every root's points by where they lie along the wall, to find what lies over what
    const bin = (v) => Math.round((v + HALF) / 0.08), bins = Array.from({ length: bin(HALF) + 2 }, () => []);
    side.forEach((root, k) => { if (root.sides > 3) for (const p of root.P) bins[Math.max(0, Math.min(bins.length - 1, bin(along(p))))].push({ ...p, k }); });
    side.forEach(({ P, sides, own }, k) => {
      const n = P.length, ring = sides + 1, grid = [], dirs = [], frames = [], S = [0], thick = Math.max(...P.map((p) => p.r)), repeats = Math.max(1, Math.round(TAU * thick * 0.8 / 0.12)), lobes = sides > 6 ? 1 : 0.5;
      for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; dirs.push(new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize()); if (i) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z)); }
      N.copy(out);   // carried back along it from its end, so it never spins
      for (let i = n - 1; i >= 0; i--) { N.addScaledVector(dirs[i], -N.dot(dirs[i])); if (N.lengthSq() < 1e-4) N.set(sz, 0, sx); N.normalize(); frames[i] = N.clone(); }
      for (let i = 0; i < n; i++) {
        B.crossVectors(dirs[i], frames[i]);
        for (let j = 0; j < sides; j++) {   // many fibres grown together, twisting as they go, with a knot here and there
          const A = j / sides * TAU, knot = Math.max(0, Math.sin(S[i] * 5.3 + own * 3) * Math.cos(A + own + S[i] * 2) - 0.55), R = P[i].r * (1 + lobes * (0.13 * Math.sin(2 * A + S[i] * 6 + own) + 0.1 * Math.sin(3 * A - S[i] * 9 + own * 2) + 0.9 * knot)), c = Math.cos(A) * R, d = Math.sin(A) * R, F = frames[i];
          grid.push([P[i].x + F.x * c + B.x * d, P[i].y + F.y * c + B.y * d, P[i].z + F.z * c + B.z * d]);
        }
      }
      const half = along(P[n >> 1]) > 0 ? 1 : 0, H = halves[half], from = H.at.length / 3, facing = [];
      for (let i = 0; i < n; i++) for (let j = 0; j <= sides; j++) {
        const J = j % sides, g = (a, b) => grid[Math.max(0, Math.min(n - 1, a)) * sides + (b + sides) % sides], at = g(i, J), a = g(i - 1, J), b = g(i + 1, J), l = g(i, J - 1), r = g(i, J + 1);
        T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); q.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]); q.cross(T).normalize();
        if (q.x * (at[0] - P[i].x) + q.y * (at[1] - P[i].y) + q.z * (at[2] - P[i].z) < 0) q.negate();
        const back = q.x * sx + q.z * sz; facing.push(back);
        let open = (1 - 0.7 * smooth(-0.3, 0.7, back)) * (0.3 + 0.7 * smooth(-0.015, 0.09, at[1] - land.at(at[0] - sx * 0.04, at[2] - sz * 0.04)));
        const here = bin(sx ? at[2] : at[0]); let shut = 0;
        if (sides > 3) for (let e = here - 1; e <= here + 1; e++) for (const p of bins[e] || []) if (p.k !== k) { const x = p.x - at[0], y = p.y - at[1], z = p.z - at[2], d = Math.hypot(x, y, z); if (d < p.r + 0.05 && (x * q.x + y * q.y + z * q.z) > 0) shut = Math.max(shut, 1 - Math.max(0, d - p.r) / 0.05); }
        open *= 1 - 0.7 * shut;
        H.at.push(...at); H.nor.push(q.x, q.y, q.z); H.skin.push(S[i], j / sides, repeats, own); H.deep.push(open, P[i].r);
      }
      const quad = (list, i, j, e, f) => {   // (what faces the rock is never seen)
        const a = i * ring + j, b = i * ring + j + f, c = (i + e) * ring + j, d = c + f;
        if (Math.min(facing[a], facing[b], facing[c], facing[d]) > 0.35) return;
        list.push(from + a, from + b, from + c, from + c, from + b, from + d);
      };
      for (let i = 0; i < n - 1; i++) {
        const span = H.spans[Math.max(0, Math.min(HALVES - 1, Math.floor((along(P[i]) + HALF - half * HALF) / HALF * HALVES)))];
        for (let j = 0; j < sides; j++) quad(span.fine, i, j, 1, 1);
        if (sides > 3 && i % 3 === 0) for (let j = 0; j < sides; j += 2) quad(span.far, i, j, Math.min(3, n - 1 - i), 2);
      }
    });
    return halves.map(({ at, nor, skin, deep, spans }, half) => {
      const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
      g.setAttribute('position', f(at, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('aSkin', f(skin, 4)); g.setAttribute('aDeep', f(deep, 2));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(spans.reduce((s, p) => s + Math.max(p.fine.length, p.far.length), 0)), 1).setUsage(THREE.DynamicDrawUsage));
      spans.forEach((p, i) => { const l = (i + 0.5) / HALVES * HALF - (half ? 0 : HALF); p.x = sx ? sx * PLAY : l; p.z = sz ? sz * PLAY : l; p.fine = Uint16Array.from(p.fine); p.far = Uint16Array.from(p.far); });
      g.computeBoundingSphere();
      return { g, spans };
    });
  }

  // draws finely what lies within `reach` of the jelly (P); its triangles are put together again only when that changes
  near(P, reach) {
    for (const m of this.meshes) {
      let key = 1; for (const p of m.userData.spans) key = key * 2 + (p.now = Math.hypot(p.x - P.x, p.z - P.z) < reach ? 1 : 0);
      if (key === m.userData.key) continue;
      m.userData.key = key; const ix = m.geometry.index; let k = 0;
      for (const p of m.userData.spans) { const list = p.now ? p.fine : p.far; ix.array.set(list, k); k += list.length; }
      ix.needsUpdate = true; m.geometry.setDrawRange(0, k);
    }
  }
}

// the thread that runs in it, as points [x, z] once round
export const rimLine = () => { const out = [], P = PLAY + 0.04, at = (a, b) => out.push([a, b]); for (let i = 0; i < 210; i++) { const l = -P + 2 * P * i / 210; at(l, -P); at(P, l); at(-l, P); at(-P, -l); } return out.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < HALF); };
