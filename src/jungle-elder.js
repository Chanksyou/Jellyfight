// The Elderbell: a giant jelly that took root in the middle of every jungle, so long ago that the jungle grew out of it.
// Its bell still beats over the clearing. Three of its tentacles come down as living roots and run out along the three
// roads (jungle-land.js `roads`), lit, a pulse going out along each with every beat, to the three high grounds.
//
// An Elite on a high ground poisons the root that ends there: its last stretch is red and dark. Beaten, the root heals
// from that end inward (`heal`), and the bell burns brighter for each one freed.
//
// Drawing: three draws (the bell; the roots; the light they throw on the ground), no lamps. Everything moves in the shaders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { SHARED, lit } from './jungle-shader.js';
import { smooth } from './jungle-land.js';

const TAU = Math.PI * 2;
const BASE = 0.2, TALL = 0.25, WIDE = 0.37;   // m: how high its rim hangs, how tall the bell is, how far it reaches
export const FOOT = 0.4, THICK = 0.026;      // where a tentacle comes down (m from the middle), and half how thick it is there
export const BEAT = 6, FAST = 1.5;           // s between beats, and how fast a pulse runs along a root (m/s, as on the Weave)

// the way a tentacle comes down: towards where its road runs just past its foot
export const stepOut = (road) => road.find(([x, z]) => Math.hypot(x, z) > FOOT + 0.2);

// a tube along points [x, y, z, r], each corner knowing how far along it is (m), which root it is, and where round it
function tube(points, who, from, sides = 6) {
  const at = [], nor = [], way = [], ix = [], P = points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
  let s = from;
  points.forEach((p, i) => {
    if (i) s += P[i].distanceTo(P[i - 1]);
    dir.subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
    side.set(-dir.z, 0, dir.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize(); up.crossVectors(side, dir).normalize(); if (up.y < 0) up.negate();
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * TAU, c = Math.cos(a), d = Math.sin(a), n = [side.x * c + up.x * d, side.y * c + up.y * d, side.z * c + up.z * d];
      at.push(p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]); nor.push(...n); way.push(s, who, a);
      if (i && j) { const k = i * (sides + 1) + j; ix.push(k, k - 1, k - sides - 1, k - 1, k - sides - 2, k - sides - 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setIndex(ix);
  return g;
}

// what all three share: where a pulse is, how sick a root is, and staying out of the jelly's sight
const COMMON = /* glsl */`
uniform float uBeat, uBloom; uniform vec3 uHeal, uLong;
float healed(float who) { return who < 0.5 ? uHeal.x : who < 1.5 ? uHeal.y : uHeal.z; }
float longOf(float who) { return who < 0.5 ? uLong.x : who < 1.5 ? uLong.y : uLong.z; }
// sick towards an Elite's end; as it heals the sound part grows from that end inward
float sickAt(float s, float who) { float h = healed(who), end = longOf(who); return smoothstep(end - 1.9, end - 0.9, s) * smoothstep(end * (1.0 - h) + 0.02, end * (1.0 - h) - 0.25, s - 0.3 * step(h, 0.0)); }
float pulseAt(float s) { float d = uBeat * ${FAST.toFixed(1)} - s; return smoothstep(-0.05, 0.02, d) * exp(-max(0.0, d) * 3.2); }
// 0 where it would stand between the camera and the jelly, or right in front of the camera
float clearOf(vec3 at) {
  vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float k = clamp(dot(at - j, e) / dot(e, e), 0.0, 1.0);
  return smoothstep(0.07, 0.24, distance(at, j + e * k)) * smoothstep(0.1, 0.4, distance(at, cameraPosition));
}`;
const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', TAIL = '\n#include <logdepthbuf_vertex>\n}';
const PIXEL = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

export class Elder {
  // stones: where its feet stand, for jungle.js to make solid
  constructor(root, shared, land, random) {
    this.land = land; this.heal = land.roads.map(() => 1); this.bloom = 1; this.beat = 0; this.beats = 0;
    const y0 = this.y = land.at(0, 0);
    this.uniforms = { ...shared, uBeat: { value: 0 }, uBloom: { value: 1 }, uHeal: { value: new THREE.Vector3(1, 1, 1) }, uLong: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3(0, y0 + BASE, 0) }, uSick: { value: lit('jungle-corrupt', '#ff1a0c') }, uBell: { value: lit('jungle-elder', '#8fe6d6') }, uBellHeart: { value: lit('jungle-elder-heart', '#e6a9d8') }, uRootA: { value: lit('jungle-bark-a', '#2b211c') }, uRootB: { value: lit('jungle-elder-root', '#5d7a78') } };
    const roots = [], light = { at: [], way: [], ix: [] };
    land.roads.forEach((road, who) => {
      const [fx, fz] = stepOut(road), l = Math.hypot(fx, fz), ux = fx / l, uz = fz / l, under = [0.1, 0.2, 0.3, 0.4];
      // down from under the bell's rim in one long curve, out over its foot, and into the ground
      const arch = Array.from({ length: 22 }, (_, i) => { const u = i / 21, out = 0.12 + (FOOT + 0.1 - 0.12) * u + 0.06 * Math.sin(Math.PI * u) * (1 - u), y = y0 + (BASE + 0.05) * (1 - smooth(0, 1, u) * 0.6 - 0.4 * u ** 1.4); const wave = 0.03 * Math.sin(u * 5 + who * 2); const x = ux * out - uz * wave * (1 - u), z = uz * out + ux * wave * (1 - u), r = THICK * (0.62 + 0.45 * u * u); return [x, Math.max(y, land.at(x, z) + r * 0.3), z, r]; });
      roots.push(tube(arch, who, 0, 8));
      let from = 0; for (let i = 1; i < arch.length; i++) from += Math.hypot(arch[i][0] - arch[i - 1][0], arch[i][1] - arch[i - 1][1], arch[i][2] - arch[i - 1][2]);
      // then along the road: a few strands winding round each other, diving under and coming up again, fewer and finer the further they go
      const line = [], [ex, ez] = [arch[21][0], arch[21][2]];
      for (const [x, z] of road) if (Math.hypot(x, z) > FOOT + 0.2) line.push([x, z]);
      line.unshift([ex, ez]);
      const t = land.tops[who], last = line[line.length - 1];
      for (let i = 1; i <= 8; i++) line.push([last[0] + (t.x * 0.95 - last[0]) * i / 8, last[1] + (t.z * 0.95 - last[1]) * i / 8]);
      for (let g = 0; g < 12; g++) line.forEach((p, i) => { const a = line[i - 1], b = line[i + 1]; if (a && b) line[i] = [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
      const S = [0]; for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      const long = S[S.length - 1];
      this.uniforms.uLong.value.setComponent(who, from + long);
      for (let q = 0; q < 3; q++) {
        const end = q ? 0.55 + 0.45 * random() : 1, phase = random() * TAU, turns = 9 + random() * 6, big = q ? 0.5 + 0.25 * random() : 1, n = Math.floor(line.length * end), pts = [];
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1), [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], d = Math.hypot(bx - ax, bz - az) || 1;
          const off = (q ? 0.018 + 0.02 * smooth(0, 0.3, u) : 0.012) * Math.sin(phase + u * turns * TAU * 0.5) * smooth(0, 0.06, u), x = line[i][0] - (bz - az) / d * off, z = line[i][1] + (bx - ax) / d * off;
          const r = THICK * big * (1.05 - 0.6 * u) * (1 - 0.85 * smooth(0.9, 1, u));
          pts.push([x, land.at(x, z) + r * (q ? 0.1 + 0.45 * Math.sin(phase * 3 + u * turns * 3) : 0.3 + 0.2 * Math.sin(phase * 3 + u * turns * 4)), z, r]);
        }
        roots.push(tube(pts, who, from, q ? 5 : 6));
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
      vertexShader: `${HEAD}attribute vec3 aWay; varying vec3 vAt, vN, vWay; varying float vAir;
        ${SHARED}
        void main() { vAt = position; vN = normal; vWay = aWay; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = hazeAt(-mvPosition.z) * 0.6; gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}varying vec3 vAt, vN, vWay; varying float vAir; uniform vec3 uRootA, uRootB, uSick, uBell;
        ${SHARED}${COMMON}
        void main() {
        #include <logdepthbuf_fragment>
        if (clearOf(vAt) < 0.5 && vAt.y > uJ.y + 0.05) discard;
        vec3 n = normalize(vN); float s = vWay.x, sick = sickAt(s, vWay.y), p = pulseAt(s);
        float g = texture2D(uNoise, vec2(s * 1.6, vWay.z * 0.32)).g, line = abs(texture2D(uNoise, vec2(s * 1.5 + vWay.y * 0.3, vWay.z * 0.28 + s * 0.25)).r - 0.5);
        vec3 col = mix(uRootA, uRootB, g * 1.1) * mix(vec3(1.0), vec3(0.35, 0.22, 0.2), sick);
        vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j);
        col *= mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * canopy(vAt.xz) * max(0.0, dot(n, uMoonDir)) + uJellyColor * uJellyLight * 1.2 / (d2 + 0.004) * max(0.0, dot(j / sqrt(d2 + 1e-6), n));
        // the light inside: veins under the skin, and its edge, thin enough to see through
        float vein = smoothstep(0.075, 0.0, line), rim = 1.0 - abs(dot(n, normalize(cameraPosition - vAt)));
        vec3 glow = mix(uBell, uSick, sick);
        col += glow * uEmit * ((vein * 0.75 + rim * rim * 0.3) * (0.55 + 0.25 * uBloom) * (1.0 - 0.35 * sick * (0.5 + 0.5 * sin(uT * 3.0 - s * 9.0))) + p * (1.0 - 0.8 * sick) * (0.35 + 1.1 * vein + 0.5 * rim));
        gl_FragColor = vec4(mix(col, uHaze, vAir), 1.0);${OUT}`,
    }, 'the Elderbell\'s roots');

    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', new THREE.Float32BufferAttribute(light.at, 3)); strip.setAttribute('aWay', new THREE.Float32BufferAttribute(light.way, 3)); strip.setIndex(light.ix);
    put(strip, {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `${HEAD}attribute vec3 aWay; varying vec3 vWay; varying vec2 vAt; varying float vAir;
        ${SHARED}
        void main() { vWay = aWay; vAt = position.xz; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = 1.0 - hazeAt(-mvPosition.z) * 0.7; mvPosition.xyz *= 0.985; gl_Position = projectionMatrix * mvPosition;${TAIL}`,   // (drawn a hair nearer, so no bump of the ground cuts it)
      fragmentShader: `${PIXEL}varying vec3 vWay; varying vec2 vAt; varying float vAir; uniform vec3 uSick, uBell;
        ${SHARED}${COMMON}
        void main() {
        #include <logdepthbuf_fragment>
        float s = vWay.x, sick = sickAt(s, vWay.y), p = pulseAt(s), g = texture2D(uNoise, vAt * 1.9).g;
        // it soaks away into the ground at its end, further here and less there
        float soft = max(0.0, exp(-vWay.z * vWay.z * 4.5) - 0.012) * smoothstep(0.0, 0.25, s) * smoothstep(0.05, 0.75, longOf(vWay.y) - s - 0.35 * vWay.z * vWay.z - 0.5 * (g - 0.4));
        gl_FragColor = vec4(mix(uBell * (0.075 + 0.02 * uBloom + 0.26 * p), uSick * (0.09 + 0.03 * sin(uT * 3.0 - s * 9.0)), sick) * soft * (0.45 + 1.1 * g) * uEmit * vAir, 1.0);${OUT}`,
    }, 'the roots\' light', -1);

    put(this.bell(), {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `${HEAD}attribute vec3 aWay; varying vec3 vAt, vN, vWay; varying float vAir; uniform vec3 uMid;
        ${SHARED}${COMMON}
        void main() {
        // it beats: the rim draws in and the crown lifts, then it opens slowly; what hangs from it follows late
        float late = aWay.y > 1.5 ? aWay.x * 0.5 : 0.0, t = max(0.0, uBeat - late), beat = smoothstep(0.0, 0.35, t) * exp(-t * 1.1) * 2.0, down = aWay.y < 1.5 ? aWay.x : 1.0;
        vec3 p = position; p.xz *= 1.0 - 0.14 * beat * down * down; p.y += 0.035 * beat * (1.0 - down * 0.4) + 0.008 * sin(uT * 0.7);
        if (aWay.y > 1.5) { float k = aWay.x * aWay.x; p.x += k * (0.05 * sin(uT * 0.8 + aWay.z * 3.0) + 0.02 * sin(uT * 1.9 + aWay.x * 6.0 + aWay.z)); p.z += k * 0.05 * cos(uT * 0.7 + aWay.z * 2.0); }
        else p.xz *= 1.0 + 0.012 * sin(aWay.z * 5.0 + uT * 1.3) * down * down * down;
        vAt = uMid + p; vN = normal; vWay = aWay;
        vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); vAir = 1.0 - hazeAt(-mvPosition.z) * 0.55; gl_Position = projectionMatrix * mvPosition;${TAIL}`,
      fragmentShader: `${PIXEL}varying vec3 vAt, vN, vWay; varying float vAir; uniform vec3 uBell, uBellHeart;
        ${SHARED}${COMMON}
        void main() {
        #include <logdepthbuf_fragment>
        float see = clearOf(vAt); if (see < 0.02) discard;
        float u = vWay.x, a = vWay.z, rim = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vAt))), flow = pulseAt(u * 0.5) * 1.3, g = texture2D(uNoise, vec2(a * 0.32, u * 0.55)).g;
        vec3 c;
        if (vWay.y < 0.5) {                                          // the bell: glass, with canals running down it that branch near the rim, and a freckled crown
          float w = abs(fract(a * ${(16 / TAU).toFixed(4)}) - 0.5), split = abs(fract(a * ${(32 / TAU).toFixed(4)} + 0.25) - 0.5);
          float canal = smoothstep(0.09, 0.0, w) + smoothstep(0.09, 0.0, split) * smoothstep(0.45, 0.8, u) * 0.7, hem = smoothstep(0.9, 1.0, u);
          float freckle = smoothstep(0.62, 0.72, texture2D(uNoise, vec2(a * 0.95493, u * 1.3)).b) * smoothstep(0.7, 0.2, u);
          c = uBell * (0.03 + rim * rim * 0.55 + canal * (0.34 + 0.9 * flow) * (0.5 + g) + hem * 0.55) + uBellHeart * (freckle * 0.5 + 0.09 * (1.0 - u));
        } else if (vWay.y < 1.5) c = mix(uBellHeart, uBell, u * 0.4) * (0.05 + rim * rim * 0.45 + 0.35 * flow + 0.3 * g * g);      // its heart: four lobes
        else c = mix(uBellHeart, uBell, u) * (0.06 + 0.2 * g + 0.5 * pulseAt(u * 0.9)) * (1.0 - u * u) * (0.35 + rim);     // the frilled arms under it
        gl_FragColor = vec4(c * see * vAir * uEmit * (0.6 + 0.4 * uBloom), 1.0);${OUT}`,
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
      sheet(14, 2, (u, v) => { const s = (v * 2 - 1) * w * (1 - 0.7 * u) * (1 + 0.5 * Math.sin(u * 34 + q)), t = a + 0.5 * Math.sin(u * 5 + q); return [Math.cos(a) * R - Math.sin(t) * s, 0.03 - len * 0.62 * u, Math.sin(a) * R + Math.cos(t) * s, a]; }, 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setIndex(ix); g.computeVertexNormals();
    return g;
  }

  // sick: for each root, whether an Elite still stands at its end. True on the moment it beats
  update(dt, sick) {
    const U = this.uniforms;
    let sum = 0;
    this.heal.forEach((h, i) => { this.heal[i] = sick[i] ? 0 : Math.min(1, h + dt / 2.2); U.uHeal.value.setComponent(i, this.heal[i]); sum += this.heal[i]; });
    this.bloom += (sum / this.heal.length - this.bloom) * Math.min(1, dt * 1.5); U.uBloom.value = this.bloom;
    this.beat += dt;
    const now = this.beat >= BEAT;
    if (now) { this.beat = 0; this.beats++; }
    U.uBeat.value = this.beat;
    return now;
  }
}
