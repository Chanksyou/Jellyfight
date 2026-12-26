// The Elderbell: a giant jelly that took root in the middle of every jungle, so long ago that the jungle grew out of it.
// Its bell still beats over the clearing. Three of its tentacles come down as living roots and run out along the three
// roads (jungle-land.js `roads`), lit, a pulse going out along each with every beat, to the three high grounds.
//
// An Elite on a high ground poisons the root that ends there: its last stretch is red and dark. Beaten, the root heals
// from that end inward (`heal`), and the bell burns brighter for each one freed.
//
// It is soft, but it is there: the jelly springs off its bell, from above, beside or underneath (`meet`), a ring of light runs out
// over the bell from the place, and it beats at the touch. Its roots only lie on the ground: nothing is stopped by them.
//
// Drawing: three draws (the bell; the roots; the light they throw on the ground), no lamps. Everything moves in the shaders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { SHARED, closeUp, lit } from './jungle-shader.js';
import { bus } from './events.js';
import { smooth } from './jungle-land.js';

const TAU = Math.PI * 2;
export const BASE = 0.2;
const TALL = 0.25, WIDE = 0.37;   // m: how high its rim hangs, how tall the bell is, how far it reaches
export const FOOT = 0.4, THICK = 0.026;      // where a tentacle comes down (m from the middle), and half how thick it is there
export const BEAT = 6, FAST = 1.5;           // s between beats, and how fast a pulse runs along a root (m/s, as on the Weave)

// the way a tentacle comes down: towards where its road runs just past its foot
export const stepOut = (road) => road.find(([x, z]) => Math.hypot(x, z) > FOOT + 0.2);

// a root along points { x, y, z, r, s }, each corner knowing how far along the road it is (m), which road's it is, and where round it.
// `lobes`: how far it is from round, for it is many fibres grown together, twisting as they go
export function tube(points, who, seed, sides, lobes = 0) {
  const at = [], nor = [], way = [], own = [], ix = [], side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    dir.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    side.set(-dir.z, 0, dir.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize(); up.crossVectors(side, dir).normalize(); if (up.y < 0) up.negate();
    for (let j = 0; j <= sides; j++) {
      const A = j / sides * TAU, t = 3 * A + p.s * 7 + seed, q = 5 * A - p.s * 11 + seed * 3, R = p.r * (1 + lobes * (Math.sin(t) + 0.5 * Math.sin(q))), tilt = lobes * (3 * Math.cos(t) + 2.5 * Math.cos(q)), c = Math.cos(A), d = Math.sin(A);
      const n = [0, 1, 2].map((k) => { const X = side.getComponent(k), Y = up.getComponent(k); return X * (c + tilt * d) + Y * (d - tilt * c); }), l = Math.hypot(...n);
      at.push(p.x + (side.x * c + up.x * d) * R, p.y + (side.y * c + up.y * d) * R, p.z + (side.z * c + up.z * d) * R); nor.push(n[0] / l, n[1] / l, n[2] / l); way.push(p.s, who, A); own.push(seed, p.r);
      if (i && j) { const k = i * (sides + 1) + j; ix.push(k, k - sides - 1, k - 1, k - 1, k - sides - 1, k - sides - 2); }
    }
  });
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f(at, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('aWay', f(way, 3)); g.setAttribute('aOwn', f(own, 2)); g.setIndex(ix);
  return g;
}

// what all three share: where a pulse is, how sick a root is, and staying out of the jelly's sight
const COMMON = /* glsl */`
uniform float uBeat, uBloom; uniform vec3 uHeal, uLong; uniform vec4 uTouch, uEgg; uniform float uShow;
float healed(float who) { return who < 0.5 ? uHeal.x : who < 1.5 ? uHeal.y : uHeal.z; }
float longOf(float who) { return who < 0.5 ? uLong.x : who < 1.5 ? uLong.y : uLong.z; }
// sick towards an Elite's end; as it heals the sound part grows from that end inward
float sickAt(float s, float who) { float h = healed(who), end = longOf(who); return smoothstep(end - 1.9, end - 0.9, s) * smoothstep(end * (1.0 - h) + 0.02, end * (1.0 - h) - 0.25, s - 0.3 * step(h, 0.0)); }
float pulseAt(float s) { float d = uBeat * ${FAST.toFixed(1)} - s; return smoothstep(-0.05, 0.02, d) * exp(-max(0.0, d) * 3.2); }
// 0 where it would stand between the camera and the jelly, or right in front of the camera
float clearOf(vec3 at) {
  vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float k = clamp(dot(at - j, e) / dot(e, e), 0.0, 1.0);
  return max(uShow, smoothstep(0.07, 0.24, distance(at, j + e * k)) * smoothstep(0.1, 0.4, distance(at, cameraPosition)));
}`;
const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', TAIL = '\n#include <logdepthbuf_vertex>\n}';
const PIXEL = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

// light only: added to the picture, whose own alpha it leaves be (High reads it for its corner shadows, and would show the sheet's edges)
const LIGHT = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true };

export class Elder {
  // stones: where its feet stand, for jungle.js to make solid
  constructor(root, shared, land, random) {
    this.land = land; this.heal = land.roads.map(() => 1); this.bloom = 1; this.beat = 0; this.beats = 0; this.touched = 0; this.since = 9; this.inside = false;
    const y0 = this.y = land.at(0, 0);
    this.uniforms = { ...shared, uBeat: { value: 0 }, uTouch: { value: new THREE.Vector4(0, 0, 0, 9) }, uEgg: { value: new THREE.Vector4() }, uShow: { value: 0 }, uGive: { value: new THREE.Vector3() }, uDetail: { value: closeUp() }, uMossA: { value: lit('jungle-moss-a', '#2b3a2c') }, uMossB: { value: lit('jungle-moss-b', '#667654') }, uBloom: { value: 1 }, uHeal: { value: new THREE.Vector3(1, 1, 1) }, uLong: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3(0, y0 + BASE, 0) }, uSick: { value: lit('jungle-corrupt', '#ff1a0c') }, uBell: { value: lit('jungle-elder', '#8fe6d6') }, uBellHeart: { value: lit('jungle-elder-heart', '#e6a9d8') }, uRootA: { value: lit('jungle-bark-a', '#2b211c') }, uRootB: { value: lit('jungle-elder-root', '#8f8370') } };
    const roots = [], light = { at: [], way: [], ix: [] };
    land.roads.forEach((road, who) => {
      const [fx, fz] = stepOut(road), l = Math.hypot(fx, fz), ux = fx / l, uz = fz / l, under = [0.1, 0.2, 0.3, 0.4];
      // down from under its heart in one long curve, out over its foot, and into the ground
      const arch = Array.from({ length: 22 }, (_, i) => { const u = i / 21, out = 0.06 + (FOOT + 0.04) * u + 0.09 * Math.sin(Math.PI * u) * (1 - u), wave = 0.03 * Math.sin(u * 5 + who * 2) * (1 - u), x = ux * out - uz * wave, z = uz * out + ux * wave; return { x, z, y: y0 + (BASE + 0.08) * (1 - smooth(0, 1, u) * 0.6 - 0.4 * u ** 1.4), r: THICK * smooth(-0.02, 0.16, u) * (0.6 + 0.5 * u * u) }; });
      let from = 0; for (let i = 1; i < arch.length; i++) from += Math.hypot(arch[i].x - arch[i - 1].x, arch[i].y - arch[i - 1].y, arch[i].z - arch[i - 1].z);
      const line = [], { x: ex, z: ez } = arch[21];
      // then along the road, to the middle of the high ground
      for (const [x, z] of road) if (Math.hypot(x, z) > FOOT + 0.2) line.push([x, z]);
      line.unshift([ex, ez]);
      const t = land.tops[who], last = line[line.length - 1];
      for (let i = 1; i <= 8; i++) line.push([last[0] + (t.x * 0.95 - last[0]) * i / 8, last[1] + (t.z * 0.95 - last[1]) * i / 8]);
      for (let g = 0; g < 12; g++) line.forEach((p, i) => { const a = line[i - 1], b = line[i + 1]; if (a && b) line[i] = [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
      const S = [0]; for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      const long = S[S.length - 1];
      this.uniforms.uLong.value.setComponent(who, from + long);
      // one root all the way, thinner as it goes, knotted, lying half in the ground and over every bump of it, and gone into it at its end
      const lie = (x, z, r) => { let y = land.at(x, z); for (let k = 0; k < 6; k++) y = Math.max(y, land.at(x + Math.cos(k * TAU / 6) * r, z + Math.sin(k * TAU / 6) * r)); return y; };
      const settle = (P, up) => { P.forEach((p) => { p.low = lie(p.x, p.z, p.r) + p.r * up; p.y = Math.max(p.low, p.y ?? p.low); }); for (let g = 0; g < 3; g++) P.forEach((p, i) => { if (i && i < P.length - 1) p.y = Math.max(p.low, (P[i - 1].y + 2 * p.y + P[i + 1].y) / 4); }); return P; };
      const spot = (s) => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const u = Math.min(1, (s - S[i - 1]) / (S[i] - S[i - 1])), [ax, az] = line[Math.max(0, i - 2)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], d = Math.hypot(bx - ax, bz - az) || 1; return { x: line[i - 1][0] + (line[i][0] - line[i - 1][0]) * u, z: line[i - 1][1] + (line[i][1] - line[i - 1][1]) * u, dx: (bx - ax) / d, dz: (bz - az) / d }; };
      const own = random() * TAU, n = Math.ceil(long / 0.05), road3 = [];
      let gone = 0; for (const [i, p] of arch.entries()) { if (i) gone += Math.hypot(p.x - arch[i - 1].x, p.y - arch[i - 1].y, p.z - arch[i - 1].z); p.s = gone; }
      for (let i = 1; i <= n; i++) {
        const s = long * i / n, u = i / n, p = spot(s), off = (0.045 * Math.sin(own + s * 3.1) + 0.02 * Math.sin(own * 2 + s * 7.3)) * smooth(0, 0.3, s), end = smooth(0, 0.5, long - s);
        road3.push({ x: p.x - p.dz * off, z: p.z + p.dx * off, dx: p.dx, dz: p.dz, s: from + s, r: 0.001 + THICK * (0.8 - 0.25 * u + 0.3 * smooth(0.35, 0, s)) * (1 + 0.13 * Math.sin(own + s * 8.3) + 0.09 * Math.sin(s * 19 + own * 3)) * end });
      }
      const main = settle([...arch, ...road3], -0.2);
      roots.push(tube(main, who, own, 10, 0.1));
      // two more part from it above its foot, and wind about it, crossing it from side to side; each gives out somewhere along the way
      for (let q = 0; q < 2; q++) {
        const hand = q ? 1 : -1, first = 12 + q * 2, last = Math.floor(main.length * (0.6 + 0.35 * random())), phase = random() * TAU;
        roots.push(tube(settle(main.slice(first, last).map((p, i, P) => {
          const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1, open = smooth(0, 9, i), u = i / (last - first - 1);
          const off = open * (hand * 0.018 * (1 - smooth(6, 14, i)) + smooth(4, 14, i) * hand * (0.034 * Math.sin(phase + p.s * (4.1 + q * 1.3)) + 0.03 * Math.max(0, Math.sin(phase * 2 + p.s * 1.7)))), x = p.x - (b.z - a.z) / d * off, z = p.z + (b.x - a.x) / d * off;
          return { x, z, s: p.s, y: p.y + (land.at(x, z) - p.y) * open, r: 0.0008 + THICK * (0.5 - 0.2 * u) * smooth(-1, 3, i) * smooth(1, 0.75, u) * (1 + 0.15 * Math.sin(phase + p.s * 13)) };
        }), 0.1), who, phase, 6, 0.06));
      }
      // and rootlets, feeling out into the soil on both sides
      for (let q = 0; q < 14; q++) {
        const p = main[arch.length + Math.floor((q + random()) / 14 * (road3.length - 12))], hand = q % 2 ? 1 : -1, far = 0.07 + 0.11 * random(), bend = (random() - 0.5) * 1.4, way = Math.atan2(p.dz, p.dx) + hand * (0.6 + 0.5 * random());
        let x = p.x, z = p.z;
        roots.push(tube(settle(Array.from({ length: 6 }, (_, i) => { if (i) { const a = way + bend * i / 5 + 0.16 * Math.sin(q + i * 1.7); x += Math.cos(a) * far / 5; z += Math.sin(a) * far / 5; } return { x, z, s: p.s + i * 0.02, r: 0.0075 * (1 - i / 5) + 0.0006 }; }), 0.1), who, q * 1.7, 5));
      }
      // the light they throw: a soft strip lying on the ground
      const base = light.at.length / 3, W = 0.2;
      line.unshift(...under.map((r) => [ux * r, uz * r])); S.unshift(...under.map((r) => r - from - 0.1));   // (it starts out of sight under the bell)
      line.forEach(([x, z], i) => {
        const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], d = Math.hypot(bx - ax, bz - az) || 1;
        for (let j = 0; j <= 6; j++) { const v = j / 3 - 1, X = x - (bz - az) / d * v * W, Z = z + (bx - ax) / d * v * W; light.at.push(X, land.at(X, Z) + 0.004, Z); light.way.push(from + S[i], who, v); if (i && j) { const k = base + i * 7 + j; light.ix.push(k, k - 7, k - 1, k - 1, k - 7, k - 8); } }
      });
    });
    const put = (g, m, name, order) => { const M = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: this.uniforms, ...m })); M.name = name; M.frustumCulled = false; M.userData.noCollide = M.userData.noCameraFade = true; if (order) M.renderOrder = order; root.add(M); return M; };

    put(mergeGeometries(roots), {
      vertexShader: `${HEAD}attribute vec3 aWay; attribute vec2 aOwn; varying vec3 vAt, vN, vWay; varying vec2 vOwn; varying float vAir;
        ${SHARED}
        void main() { vAt = position; vN = normal; vWay = aWay; vOwn = aOwn; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = hazeAt(-mvPosition.z) * 0.6; gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}varying vec3 vAt, vN, vWay; varying vec2 vOwn; varying float vAir; uniform vec3 uRootA, uRootB, uSick, uBell, uMossA, uMossB; uniform highp sampler2DArray uDetail;
        ${SHARED}${COMMON}
        void main() {
        #include <logdepthbuf_fragment>
        if (vWay.x < 0.7 && clearOf(vAt) < 0.5 && vAt.y > uJ.y + 0.05) discard;   // (only where it hangs in the air)
        vec3 n = normalize(vN), eye = cameraPosition - vAt; float s = vWay.x, a = vWay.z, sick = sickAt(s, vWay.y), p = pulseAt(s), far = length(eye);
        // its bark: ridges that run along it and part round knots, dark and damp between
        vec2 skin = vec2(s * 6.0 + vOwn.x, a * ${(2 / TAU).toFixed(5)}), wind = texture2D(uNoise, vec2(a * ${(1 / TAU).toFixed(5)}, s * 0.9 + vOwn.x)).rg - 0.5;
        vec4 bark = texture(uDetail, vec3(skin + vec2(0.0, wind.x * 0.5), 3.0)), broad = texture2D(uNoise, vec2(a * ${(1 / TAU).toFixed(5)}, s * 1.7 + vOwn.x * 0.3));
        vec3 dx = dFdx(vAt), dy = dFdy(vAt), px = cross(dy, n), py = cross(n, dx); vec2 gx = dFdx(skin), gy = dFdy(skin);
        vec3 T = px * gx.x + py * gy.x, B = px * gx.y + py * gy.y; float close = smoothstep(2.6, 0.8, far);
        n = normalize(n + (T * (bark.x * 2.0 - 1.0) + B * (bark.y * 2.0 - 1.0)) * inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)) * 1.5 * close);
        float deep = 1.0 - bark.a;                       // how far down between the ridges
        vec3 col = mix(uRootA * 1.6, uRootB, clamp(broad.g * 1.1 + 0.6 * bark.b - 0.2, 0.0, 1.0)) * (0.45 + 2.3 * bark.b * bark.b + 0.4 * bark.a);
        float moss = smoothstep(0.5, 0.75, n.y * 0.6 + broad.b * 0.5 + 0.25 * bark.a - 0.12) * smoothstep(0.55, 1.1, s);
        col = mix(col, mix(uMossA, uMossB, bark.b * broad.g * 1.6) * (0.6 + 0.8 * bark.a), moss * 0.85);
        col = mix(col, col * vec3(0.4, 0.24, 0.22), sick);
        vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j);
        col *= mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * canopy(vAt.xz) * max(0.0, dot(n, uMoonDir)) + uJellyColor * uJellyLight * 1.2 / (d2 + uJellySoft.x) * max(0.0, dot(j / sqrt(d2 + 1e-6), n));
        // the light is inside it: it wells up between the ridges, along a few sap veins that come near the skin and sink away again
        float line = abs(texture2D(uNoise, vec2(a * ${(1 / TAU).toFixed(5)} + wind.y * 0.25, s * 0.55 + vOwn.x)).r - 0.5), up = smoothstep(0.3, 0.62, texture2D(uNoise, vec2(vOwn.x * 0.37, s * 0.8)).g + 0.25 * broad.r);
        float sap = smoothstep(0.17, 0.0, line), crack = smoothstep(0.35, 0.85, deep + 0.35 * sap), rim = 1.0 - max(0.0, dot(normalize(vN), eye / far));
        float glow = (sap * sap * (0.06 + 0.5 * crack * crack) + 0.035 * crack) * (0.12 + 0.88 * up * up) + 0.035 * rim * rim * rim;
        glow *= (1.0 - 0.75 * moss) * (0.2 + 0.8 * smoothstep(0.006, 0.022, vOwn.y));   // (a thin one holds little)
        col += mix(uBell, uSick, sick) * uEmit * glow * ((0.6 + 0.3 * uBloom) * (1.0 - 0.3 * sick * (0.5 + 0.5 * sin(uT * 3.0 - s * 9.0))) + p * (1.0 - 0.8 * sick) * 2.0);
        gl_FragColor = vec4(mix(col, uHaze, vAir), 1.0);${OUT}`,
    }, 'the Elderbell\'s roots');

    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', new THREE.Float32BufferAttribute(light.at, 3)); strip.setAttribute('aWay', new THREE.Float32BufferAttribute(light.way, 3)); strip.setIndex(light.ix);
    put(strip, {
      ...LIGHT, side: THREE.DoubleSide,
      vertexShader: `${HEAD}attribute vec3 aWay; varying vec3 vWay; varying vec2 vAt; varying float vAir;
        ${SHARED}
        void main() { vWay = aWay; vAt = position.xz; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = 1.0 - hazeAt(-mvPosition.z) * 0.7; mvPosition.xyz *= 1.0 - 0.006 / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;${TAIL}`,   // (drawn a hair nearer, so no bump of the ground cuts it; but under the roots)
      fragmentShader: `${PIXEL}varying vec3 vWay; varying vec2 vAt; varying float vAir; uniform vec3 uSick, uBell;
        ${SHARED}${COMMON}
        void main() {
        #include <logdepthbuf_fragment>
        float s = vWay.x, sick = sickAt(s, vWay.y), p = pulseAt(s), g = texture2D(uNoise, vAt * 1.9).g;
        // it soaks away into the ground at its end, further here and less there
        float soft = max(0.0, exp(-vWay.z * vWay.z * 4.5) - 0.012) * smoothstep(0.0, 0.25, s) * smoothstep(0.05, 0.75, longOf(vWay.y) - s - 0.35 * vWay.z * vWay.z - 0.5 * (g - 0.4));
        gl_FragColor = vec4(mix(uBell * (0.075 + 0.02 * uBloom + 0.26 * p), uSick * (0.09 + 0.03 * sin(uT * 3.0 - s * 9.0)), sick) * soft * (0.45 + 1.1 * g) * uEmit * vAir, 0.0);${OUT}`,
    }, 'the roots\' light', -1);

    put(this.bell(), {
      ...LIGHT, side: THREE.DoubleSide,
      vertexShader: `${HEAD}attribute vec3 aWay; varying vec3 vAt, vN, vWay; varying float vAir; uniform vec3 uMid, uGive;
        ${SHARED}${COMMON}
        void main() {
        // it beats: the rim draws in and the crown lifts, then it opens slowly; what hangs from it follows late
        float late = aWay.y > 1.5 ? aWay.x * 0.5 : 0.0, t = max(0.0, uBeat - late), beat = smoothstep(0.0, 0.35, t) * exp(-t * 1.1) * 2.0, down = aWay.y < 1.5 ? aWay.x : 1.0;
        vec3 p = position; p.xz *= 1.0 - 0.14 * beat * down * down; p.y += 0.035 * beat * (1.0 - down * 0.4) + 0.008 * sin(uT * 0.7);
        if (aWay.y > 1.5) { float k = aWay.x * aWay.x; p.x += k * (0.05 * sin(uT * 0.8 + aWay.z * 3.0) + 0.02 * sin(uT * 1.9 + aWay.x * 6.0 + aWay.z)); p.z += k * 0.05 * cos(uT * 0.7 + aWay.z * 2.0); }
        else p.xz *= 1.0 + 0.012 * sin(aWay.z * 5.0 + uT * 1.3) * down * down * down;
        // where the jelly runs into it, it gives, and quivers
        vec3 off = uMid + p - uTouch.xyz; p += uGive * exp(-dot(off, off) * 70.0 - uTouch.w * 4.0) * cos(uTouch.w * 15.0);
        vAt = uMid + p; vN = normal; vWay = aWay;
        vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = 1.0 - hazeAt(-mvPosition.z) * 0.55; gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}varying vec3 vAt, vN, vWay; varying float vAir; uniform vec3 uBell, uBellHeart;
        ${SHARED}${COMMON}
        void main() {
        #include <logdepthbuf_fragment>
        float see = clearOf(vAt); if (see < 0.02) discard;
        float u = vWay.x, a = vWay.z, rim = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vAt))), flow = pulseAt(u * 0.5) * (1.3 - 0.8 * uShow), g = texture2D(uNoise, vec2(a * 0.32, u * 0.55)).g;
        vec3 c;
        if (vWay.y < 0.5) {                                          // the bell: glass, with canals running down it that branch near the rim, and a freckled crown
          float w = abs(fract(a * ${(16 / TAU).toFixed(4)}) - 0.5), split = abs(fract(a * ${(32 / TAU).toFixed(4)} + 0.25) - 0.5);
          float canal = smoothstep(0.09, 0.0, w) + smoothstep(0.09, 0.0, split) * smoothstep(0.45, 0.8, u) * 0.7, hem = smoothstep(0.9, 1.0, u);
          float freckle = smoothstep(0.62, 0.72, texture2D(uNoise, vec2(a * 0.95493, u * 1.3)).b) * smoothstep(0.7, 0.2, u);
          c = uBell * (0.03 + rim * rim * 0.55 + canal * (0.34 + 0.9 * flow) * (0.5 + g) + hem * 0.55) + uBellHeart * (freckle * 0.5 + 0.09 * (1.0 - u));
        } else if (vWay.y < 1.5) c = mix(uBellHeart, uBell, u * 0.4) * (0.05 + rim * rim * 0.45 + 0.35 * flow + 0.3 * g * g) * (1.0 + 0.35 * uEgg.w * smoothstep(0.13, 0.03, distance(vAt, uEgg.xyz + vec3(0.0, 0.03, 0.0))));      // its heart: four lobes, one of them alight while it holds the jelly (jungle-birth.js)
        else c = mix(uBellHeart, uBell, u) * (0.06 + 0.2 * g + 0.5 * pulseAt(u * 0.9)) * (1.0 - u * u) * (0.35 + rim);     // the frilled arms under it
        // and light runs out over it from there, as over water
        float to = distance(vAt, uTouch.xyz), ring = (to - uTouch.w * 0.5) / 0.035, second = (to - uTouch.w * 0.5 + 0.11) / 0.03;
        c += mix(uBellHeart, uBell, 0.5) * ((exp(-ring * ring) + 0.5 * exp(-second * second)) * (0.55 + 0.6 * g) + 0.7 * exp(-to * to * 140.0 - uTouch.w * 3.0)) * exp(-uTouch.w * 2.0) * step(uTouch.w, 3.0);
        gl_FragColor = vec4(c * see * vAir * uEmit * (0.6 + 0.4 * uBloom), 0.0);${OUT}`,
    }, 'the Elderbell', 2);
  }

  // aWay: (how far down or along 0..1, 0 the bell · 1 its heart · 2 an arm, the angle round it)
  bell() {
    const at = [], way = [], ix = [];
    const sheet = (nu, nv, f, kind) => { const from = at.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = f(u, v); at.push(p[0], p[1], p[2]); way.push(u, kind, p[3]); if (i && j) { const k = from + i * (nv + 1) + j; ix.push(k, k - 1, k - nv - 1, k - 1, k - nv - 2, k - nv - 1); } } };
    const dome = (R, H, low, folds) => (u, v) => { const a = v * TAU, q = u * 1.72, r = R * Math.sin(Math.min(q, 1.5708 + (q - 1.5708) * 0.6)) * (1 + folds * u ** 6 * Math.sin(a * 8)); return [Math.cos(a) * r, low + H * Math.cos(q), Math.sin(a) * r, a]; };
    sheet(18, 96, dome(WIDE, TALL, 0.03, 0.035), 0);
    for (let q = 0; q < 4; q++) { const c = dome(0.085, 0.1, 0.1, 0), a = q * TAU / 4 + 0.4; sheet(7, 12, (u, v) => { const p = c(u, v); return [p[0] + Math.cos(a) * 0.1, p[1], p[2] + Math.sin(a) * 0.1, p[3]]; }, 1); }
    for (let q = 0; q < 9; q++) {
      const a = q * TAU / 9 + 0.2, R = q % 3 ? 0.36 : 0.13, len = q % 3 ? 0.22 + 0.05 * (q % 4) : 0.3, w = q % 3 ? 0.008 : 0.03;
      sheet(34, 2, (u, v) => { const s = (v * 2 - 1) * w * (1 - u) ** 0.7 * (1 + 0.35 * Math.sin(u * 17 + q) + 0.15 * Math.sin(u * 31 + q * 2)), t = a + 0.9 * Math.sin(u * 5 + q); return [Math.cos(a) * (R + 0.012 * Math.sin(u * 7 + q)) - Math.sin(t) * s, 0.03 - len * 0.62 * u, Math.sin(a) * (R + 0.012 * Math.cos(u * 6 + q)) + Math.cos(t) * s, a]; }, 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setIndex(ix); g.computeVertexNormals();
    return g;
  }

  // the jelly against its bell: a soft shell, a dome over the clearing with nothing below its rim. It springs off, whichever side it came from
  meet(player) {
    const P = player.position, h = player.cfg.height / 2, x = P.x, z = P.z, y = P.y + h - (this.y + BASE + 0.03), flat = Math.hypot(x, z) / WIDE;
    if (player.flight || flat > 1.4 || y > TALL * 1.5) { this.inside = false; return; }
    if (y < -0.05) { this.inside = flat < 1; return; }       // (under the rim: free to come and go)
    const up = Math.max(0, y) / TALL, e = Math.hypot(flat, up);
    if (e < 0.4) { this.inside = true; return; }
    let nx = x / WIDE ** 2, ny = Math.max(0, y) / TALL ** 2, nz = z / WIDE ** 2; const l = Math.hypot(nx, ny, nz), off = (e - 1) * e / l;   // off: how far outside its skin the jelly's middle is (m)
    nx /= l; ny /= l; nz /= l;
    const body = player.cfg.radius + (h - player.cfg.radius) * ny, side = this.inside ? -1 : 1, deep = body - side * off;
    if (Math.abs(off) > body) this.inside = off < 0;
    if (deep <= 0 || deep > body * 2) return;
    const hit = player.spring(nx * side, ny * side, nz * side, deep, side > 0 ? 0.45 : 0.12);
    if (hit < 0.05 || this.since < 0.2) return;
    this.since = 0; this.touched++;
    const U = this.uniforms, much = Math.min(1, 0.45 + hit);
    U.uTouch.value.set(x - nx * off, this.y + BASE + 0.03 + y - ny * off, z - nz * off, 0); U.uGive.value.set(nx, ny, nz).multiplyScalar(-side * 0.05 * much);
    if (this.beat > 2) this.beat = BEAT;                     // (it beats at the touch, and the light goes out along its roots)
    bus.emit('elder_touched', { pos: P, much });
  }

  // while a lobe of its heart holds the jelly (jungle-birth.js): where, and how brightly. Below 1 its glass clears from the camera's way again
  cradle(at, much) { this.uniforms.uEgg.value.set(at.x, at.y, at.z, much); this.uniforms.uShow.value = Math.min(this.uniforms.uShow.value, much > 0 ? 1 : 0); }
  // and it lets go: a beat, a ring of light over the bell from there, and the glass gives downward
  let(at) { const U = this.uniforms; this.since = 0; this.beat = BEAT; U.uTouch.value.set(at.x, at.y - 0.02, at.z, 0); U.uGive.value.set(0, -0.03, 0); }

  // sick: for each root, whether an Elite still stands at its end. True on the moment it beats
  update(dt, sick) {
    const U = this.uniforms;
    let sum = 0;
    this.heal.forEach((h, i) => { this.heal[i] = sick[i] ? 0 : Math.min(1, h + dt / 2.2); U.uHeal.value.setComponent(i, this.heal[i]); sum += this.heal[i]; });
    this.bloom += (sum / this.heal.length - this.bloom) * Math.min(1, dt * 1.5); U.uBloom.value = this.bloom;
    this.beat += dt; this.since += dt; U.uTouch.value.w = this.since;
    const now = this.beat >= BEAT;
    if (now) { this.beat = 0; this.beats++; }
    U.uBeat.value = this.beat;
    return now;
  }
}
