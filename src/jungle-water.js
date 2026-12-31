// The jungle's water: what the river (jungle-river.js) and the pools share, and the pools themselves.
//
//   Ripples   real waves on a small sheet of water that travels with the jelly. Anything can push it down (the jelly, a bug,
//             a Dartling's landing, a drip) and the waves run out, cross each other and come back off the banks
//   WATER     the shader for a water surface: its depth, the light bent on to its bed, the canopy and the jelly mirrored in it
//   Pools     water standing in hollows dug in the land. Each is a well of the jungle's light: Glimmers come down to it and give
//             theirs up, and when it is full it pays it out along the roots, to the Heartroots (jungle.js `update`)
//
// Costs: one pass over 9,216 squares and one 36 KB upload a frame, and only while something stirs the water near the jelly.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { livingMesh } from './jungle-plants.js';
import { hills } from './vfx.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, MANY = 96, STEP = 0.0125, SHEET = MANY * STEP;   // squares a side, a square's side (m), and the sheet's
const TICK = 1 / 60, PULL = 0.3, LOSS = 0.985, SOFT = 0.035;     // (waves run about 40 cm/s and are gone in a second or two)
const PADS = 4;                                     // the most floating leaves on one pool

export class Ripples {
  // wet(x, z): is there water here?
  constructor(wet) {
    const n = MANY * MANY;
    this.wetAt = wet; this.now = new Float32Array(n); this.next = new Float32Array(n); this.speed = new Float32Array(n); this.wet = new Uint8Array(n);
    this.data = new Uint8Array(n * 4).fill(128);
    this.texture = new THREE.DataTexture(this.data, MANY, MANY, THREE.RGBAFormat);   // slope in x, slope in z, height
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;                  // (the sheet travels by wrapping round: nothing is copied)
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter; this.texture.needsUpdate = true;
    this.middle = new THREE.Vector2(1e6, 1e6);
    this.i = this.j = null; this.left = 0; this.stirred = 0; this.calm = 0;
  }
  square(i, j) { return ((j % MANY) + MANY) % MANY * MANY + ((i % MANY) + MANY) % MANY; }
  // the sheet's middle goes to (x, z): what comes in at its edge is still
  move(x, z) {
    const i = Math.round(x / STEP), j = Math.round(z / STEP), half = MANY / 2;
    if (i === this.i && j === this.j) return;
    const far = this.i === null || Math.abs(i - this.i) >= MANY || Math.abs(j - this.j) >= MANY, fresh = (a, b) => { const k = this.square(a, b); this.now[k] = this.next[k] = this.speed[k] = 0; this.data[k * 4] = this.data[k * 4 + 1] = this.data[k * 4 + 2] = 128; this.wet[k] = this.wetAt((a + 0.5) * STEP, (b + 0.5) * STEP) ? 1 : 0; };
    for (let b = j - half; b < j + half; b++) {
      const same = !far && b >= this.j - half && b < this.j + half;
      if (!same) for (let a = i - half; a < i + half; a++) fresh(a, b);
      else if (i > this.i) for (let a = this.i + half; a < i + half; a++) fresh(a, b);
      else for (let a = i - half; a < this.i - half; a++) fresh(a, b);
    }
    this.i = i; this.j = j; this.middle.set(i * STEP, j * STEP);
  }
  // push the water down here, over this radius (m), this hard (1: a jelly dropping in)
  push(x, z, r, hard) {
    if (this.i === null || Math.max(Math.abs(x - this.middle.x), Math.abs(z - this.middle.y)) > SHEET / 2 - r - STEP) return;
    const ci = x / STEP - 0.5, cj = z / STEP - 0.5, q = Math.max(1.3, r / STEP);
    for (let j = Math.ceil(cj - q); j <= cj + q; j++) for (let i = Math.ceil(ci - q); i <= ci + q; i++) {
      const d2 = ((i - ci) ** 2 + (j - cj) ** 2) / (q * q), k = this.square(i, j);
      if (d2 < 1 && this.wet[k]) { this.now[k] -= hard * (1 - d2) * (1 - d2); this.stirred = 90; }
    }
  }
  // the slope of the water at a point, for what floats on it
  slope(x, z, out) {
    const k = this.i !== null && Math.max(Math.abs(x - this.middle.x), Math.abs(z - this.middle.y)) < SHEET / 2 - STEP ? this.square(Math.floor(x / STEP), Math.floor(z / STEP)) * 4 : -1;
    return out.set(k < 0 ? 0 : (this.data[k] - 128) / 127, k < 0 ? 0 : (this.data[k + 1] - 128) / 127);
  }
  update(dt) {
    if (this.stirred <= 0) return;       // still water costs nothing
    this.left = Math.min(this.left + dt, 3 * TICK);
    if (this.left < TICK) return;
    let most = 0;
    for (; this.left >= TICK; this.left -= TICK) most = this.step();
    this.stirred = most > 0.004 ? 30 : this.stirred - 1;
    this.texture.needsUpdate = true;
  }
  step() {
    const { now, next, speed, wet, data } = this, M = MANY;
    let most = 0;
    for (let a = 0; a < M; a++) { const k = this.square(this.i - M / 2, a), l = this.square(a, this.j - M / 2); now[k] = speed[k] = now[l] = speed[l] = 0; }   // (the sheet's own edge, so no wave runs out of one side and in at the other)
    for (let j = 0; j < M; j++) {
      const row = j * M, up = (j ? j - 1 : M - 1) * M, down = (j < M - 1 ? j + 1 : 0) * M;
      for (let i = 0; i < M; i++) {
        const k = row + i;
        if (!wet[k]) continue;
        const h = now[k], a = row + (i ? i - 1 : M - 1), b = row + (i < M - 1 ? i + 1 : 0), c = up + i, d = down + i;
        const w = wet[a] ? now[a] : h, e = wet[b] ? now[b] : h, n = wet[c] ? now[c] : h, s = wet[d] ? now[d] : h;   // (a bank throws a wave back)
        const lap = w + e + n + s - 4 * h, v = speed[k] = (speed[k] + PULL * lap) * LOSS, to = next[k] = (h + v + SOFT * lap) * 0.997;   // (SOFT: the small crooked ones go first)
        if (to > most) most = to; else if (-to > most) most = -to;
        const o = k * 4, sx = (e - w) * 420, sz = (s - n) * 420;
        data[o] = sx > 127 ? 255 : sx < -127 ? 1 : 128 + sx; data[o + 1] = sz > 127 ? 255 : sz < -127 ? 1 : 128 + sz; data[o + 2] = h > 0.5 ? 255 : h < -0.5 ? 1 : 128 + h * 254;
      }
    }
    this.now = next; this.next = now;
    return most;
  }
  clear() { this.now.fill(0); this.next.fill(0); this.speed.fill(0); this.data.fill(128); this.texture.needsUpdate = true; this.stirred = 0; }
}

// the numbers a water surface's shader needs besides the jungle's own (one set, shared by the river and the pools)
export const waterUniforms = (shared, ripples) => ({ ...shared, uRipple: { value: ripples.texture }, uSheet: { value: ripples.middle }, uBent: { value: LOOK.num('jungle-river-caustics', 1) }, uShoal: { value: lit('jungle-river-shoal', '#4f9d96') }, uDeep: { value: lit('jungle-river-deep', '#0c2a3f') }, uFoam: { value: lit('jungle-river-foam', '#cfe9e4') }, uAlive: { value: lit('jungle-river-alive', '#62f0e0') } });

export const RIPPLE = /* glsl */`
uniform sampler2D uRipple; uniform vec2 uSheet;
// how the waves tilt the water here (x, z), and how high they stand
vec3 rippleAt(vec2 p) {
  vec2 off = abs(p - uSheet);
  return (texture2D(uRipple, p * ${(1 / SHEET).toFixed(6)}).rgb * 255.0 - 128.0) / 127.0 * smoothstep(${(SHEET * 0.49).toFixed(4)}, ${(SHEET * 0.38).toFixed(4)}, max(off.x, off.y));
}
`;
export const WATER = /* glsl */`${RIPPLE}
// The bank cuts off the sky. A broken sliver of sky catches the curved
// surface just outside it. Depth follows the actual shoreline, even on a bend.
vec3 bankLight(vec3 waterColor, float depth, float grain, float facing) {
  float edge = (1.0 - smoothstep(0.006, 0.036, depth)) * uSurface.y;
  float bead = 1.0 - smoothstep(0.0015, 0.007, abs(depth - 0.009));
  return waterColor * (1.0 - 0.48 * edge) + uSky * edge * bead * smoothstep(0.3, 0.68, grain) * (0.18 + 0.48 * (1.0 - facing));
}
uniform float uBent; uniform vec3 uShoal, uDeep, uFoam, uAlive;
// deep: m of water; n: its surface; wave: the ripples there; a, b: the drifting noise; foam: 0..1; alive: how much light lives in it.
// Gives what it throws back, and how much of the bed it hides
vec4 water(vec3 at, float deep, vec3 n, vec3 wave, vec4 a, vec4 b, float foam, float alive, float still) {
  vec3 v = normalize(cameraPosition - at), r = reflect(-v, n);
  float look = max(0.25, abs(v.y)), near = distance(at, uJ);
  // what it takes: the shallows are clear, deep water goes dark and blue
  float take = 1.0 - exp(-deep / look * 12.0);
  vec3 light = uSky * mix(uNight, 1.0, 0.3) * 0.55 + uMoon * canopy(at.xz) * 0.5 + uJellyColor * uJellyLight / (near * near + uJellySoft.x + 0.002);
  vec3 c = mix(uShoal * smoothstep(-0.01, 0.045, deep), uDeep, smoothstep(0.02, 0.1, deep)) * light * (0.75 + 0.5 * a.r) * take;
  // light bent on to the bed, seen where the bed is, not where the surface is
  vec2 bed = at.xz - v.xz / look * deep * 0.75 + n.xz * 0.012;
  float bent = max(0.0, 1.0 - abs(texture2D(uNoise, bed * 2.1 + vec2(uT * 0.013, 0.0)).g - texture2D(uNoise, bed * 2.3 - vec2(0.0, uT * 0.017)).g) * 7.0);
  c += light * uShoal * bent * (bent + max(0.0, wave.z) * 2.0) * uBent * exp(-deep * 14.0) * smoothstep(0.004, 0.02, deep) * still;
  // the canopy upside down: gaps of sky between dark leaves, bent by every wave
  float glance = 0.17 + 0.83 * pow(1.0 - max(0.0, dot(n, v)), 4.0);
  vec4 over = texture2D(uNoise, (at.xz + r.xz / max(0.3, r.y) * 0.9) * 0.42);
  c += uSky * mix(uNight, 1.0, 0.3) * glance * (0.08 + 1.55 * smoothstep(0.43, 0.59, over.r * 0.75 + over.g * 0.25));
  // the jelly in it: where the eye's ray comes off the water and passes close by its body, stretched and broken by the waves
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - at;
  float off = length(to - r * max(0.0, dot(to, r)));
  c += uJellyColor * (smoothstep(0.05, 0.012, off) * 0.34 + exp(-off * 26.0) * 0.16) * (0.35 + glance);
  // its light and the moon's, glinting along the waves that lean the right way; their far sides go dark
  float lean = dot(n, normalize(v + normalize(to))), moon = dot(n, normalize(v + uMoonDir));
  c *= 1.0 - 0.45 * smoothstep(0.0, 0.5, dot(wave.xy, normalize(at.xz - uJ.xz + 1e-4)));
  c += uJellyColor * pow(max(0.0, lean), 60.0) * min(1.0, length(wave.xy) * 4.0) * exp(-near * 3.5) * 0.5 + uMoon * pow(max(0.0, moon), 900.0) * (0.2 + canopy(at.xz)) * 0.9 * smoothstep(0.5, 0.62, b.b * 0.6 + a.b * 0.4);   // (broken up: a whole moon would be a white patch)
  c = bankLight(c, deep, b.g, clamp(dot(n, v), 0.0, 1.0));
  c = mix(c, uFoam * (light * 0.85 + 0.03), foam * 0.8);
  // what lives in it glows when it is stirred, and goes out where a bug fouls it
  vec4 w = texture2D(uWeave, onMap(at.xz));
  float specks = smoothstep(0.6, 0.74, b.b) + 0.35 * smoothstep(0.5, 0.62, a.b), moved = min(1.0, length(wave.xy) * 1.3);
  float stir = w.a * 0.25 + 0.3 * moved + w.r * 0.8 + 0.15 * exp(-near * 14.0) + alive;
  c += uAlive * uEmit * (1.0 - 0.8 * w.b) * (stir * (0.07 + 0.6 * specks) + foam * 0.04 + 0.05 * specks * smoothstep(0.03, 0.09, deep));
  c = mix(c, c * vec3(0.5, 0.25, 0.25), w.b) + uCorrupt * uBlight * w.b * w.b * (0.08 + 0.4 * specks);
  keeps = max(keeps, w.b * w.b * 1.6);
  return vec4(c, max(take, foam * 0.8));
}
`;

// Dig a pool's hollow: an uneven bowl with a level lip, so the water in it finds its own shoreline. n: noise
export function dig(H, p, N, CELL, n) {
  const reach = p.r * 1.7 + 0.12;
  p.shore = (a) => p.r * (1 + 0.42 * n(p.x * 3 + Math.cos(a) * 0.9, p.z * 3 + Math.sin(a) * 0.9) + 0.16 * Math.cos(a * 2 + p.x * 9));   // how far off its shore is this way
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = (i + 0.5) * CELL - HALF - p.x, dz = (j + 0.5) * CELL - HALF - p.z, d = Math.hypot(dx, dz);
    if (d > reach) continue;
    const R = p.shore(Math.atan2(dz, dx)), k = j * N + i, u = d / R;
    if (u < 1) H[k] = p.y + 0.004 - p.deep * smooth(1, 0.25, u);
    else { const lip = p.y + 0.006 + 0.04 * (d - R); H[k] = lip + (H[k] - lip) * smooth(0, 0.7 * p.r + 0.1, d - R); }
  }
}

// a floating leaf: a notched disc with a turned-up edge, and a bud that opens when light runs through the water
const PAD = {
  tall: 0.02, tint: ['#5c7a4e', '#4c7468'], pale: '#c9a9c4', glow: '#a8e6d2', veins: [0.7, 0.5], sheen: 0.9, posed: true,
  shape: (S) => {
    S.sheet(3, 14, (u, v, k) => { const a = 0.22 + v * (TAU - 0.44), R = 0.021 * u * (1 + 0.05 * Math.sin(a * 5)); return [Math.cos(a) * R, 0.0012 + 0.003 * Math.max(0, u - 0.7) / 0.3, Math.sin(a) * R]; }, () => [0, 1, 0], (u, v) => [Math.abs(v * 14 % 2 - 1) * 0.9, u]);
    for (let q = 0; q < 6; q++) S.sheet(3, 2, (u, v, k) => { const a = q / 6 * TAU, up = 1.45 - 0.95 * k, w = (v * 2 - 1) * 0.0035 * Math.sin(Math.PI * (0.15 + 0.8 * u)), l = 0.012 * u; return [0.004 + Math.cos(a) * l * Math.cos(up) - Math.sin(a) * w, 0.002 + l * Math.sin(up), Math.sin(a) * l * Math.cos(up) + Math.cos(a) * w]; }, (u) => [0, 0, 0.5 * u]);
  },
};
const _tilt = new THREE.Vector2();

export class Pools {
  constructor(root, uniforms, { pools, ripples, land, random }) {
    this.pools = pools; this.ripples = ripples; this.given = 0; this.paid = 0;   // (stories count these)
    const at = [], of = [], ix = [], ROUND = 32, g = new THREE.BufferGeometry();
    pools.forEach((p, i) => {   // a sheet of its own shape, reaching just in under its banks
      p.life = 0.2 + 0.4 * random();
      const k = at.length / 3; at.push(p.x, p.y, p.z); of.push(i);
      for (let q = 0; q < ROUND; q++) { const a = q / ROUND * TAU, r = p.shore(a) + 0.025; at.push(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r); of.push(i); ix.push(k, k + 1 + (q + 1) % ROUND, k + 1 + q); }
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aPool', new THREE.Float32BufferAttribute(of, 1)); g.setIndex(ix);
    this.life = new Float32Array(Math.max(1, pools.length)).fill(0.3);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle pool', transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // what it throws back is added, what it swallows is taken from the bed
      uniforms: { ...uniforms, uLand: { value: hills.map }, uLife: { value: this.life } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        ${SHARED}
        attribute float aPool; uniform float uLife[${this.life.length}]; varying vec3 vW; varying float vAir, vLife;
        void main() { vW = position; vLife = uLife[int(aPool + 0.5)]; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vW; varying float vAir, vLife; uniform sampler2D uLand;
        ${SHARED}
        ${WATER}
        void main() {
        #include <logdepthbuf_fragment>
        vec4 a = texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * vW.xz * 1.1 + vec2(uT * 0.011, uT * 0.004)), b = texture2D(uNoise, mat2(0.6, -0.8, 0.8, 0.6) * vW.xz * 1.4 - vec2(uT * 0.006, uT * 0.013));
        float deep = vW.y - texture2D(uLand, onMap(vW.xz)).r + 0.004 * (texture2D(uNoise, vW.xz * 4.7).g - 0.5);   // (its shore is where the land comes up through it)
        if (deep < 0.0) discard;
        vec3 wave = rippleAt(vW.xz), n = normalize(vec3((a.r - b.r) * 0.14 - wave.x * 0.42, 1.0, (a.g - b.g) * 0.12 - wave.y * 0.42));
        float lace = smoothstep(0.004, 0.0, deep) * smoothstep(0.5, 0.66, b.g) * 0.14;
        vec4 c = water(vW, deep, n, wave, a, b, lace, vLife * vLife * 0.3, 1.0);
        c.rgb = mix(c.rgb, forestAir(vW - cameraPosition) * c.a, vAir);
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= smoothstep(0.0, 0.005, deep);
        }`,
    }));
    m.name = 'jungle pools'; m.frustumCulled = false; m.renderOrder = -2; m.userData.noCollide = m.userData.noCameraFade = true;
    root.add(m);
    // what floats on them
    this.pads = pools.flatMap((p) => Array.from({ length: p.r > 0.13 ? 2 + (random() * (PADS - 1) | 0) : 1 }, () => { const a = random() * TAU, d = p.r * 0.55 * Math.sqrt(random()); return { p, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, vx: 0, vz: 0, yaw: a * 3, size: 0.7 + random() * 0.8, seed: random(), open: 0, roll: 0 }; }));
    this.leaves = livingMesh(PAD, uniforms, this.pads.length, random);
    this.leaves.mesh.name = 'floating leaves'; this.leaves.mesh.geometry.instanceCount = this.pads.length; root.add(this.leaves.mesh);
    this.land = land;
  }
  nearest(x, z) { let best = null, d = 1e9; for (const p of this.pools) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d) { d = q; best = p; } } return best; }
  // a Glimmer gives its light up to this pool
  give(p, much) { p.life = Math.min(1, p.life + much); this.given++; this.ripples.push(p.x, p.z, 0.02, 0.25); }
  update(dt, weave) {
    this.pools.forEach((p, i) => { this.life[i] += (p.life - this.life[i]) * Math.min(1, dt * 3); });
    const o = this.leaves.data.array;
    this.pads.forEach((l, i) => {   // each rides the waves, is pushed along by them, and keeps off the shore
      const s = this.ripples.slope(l.x, l.z, _tilt), dx = l.p.x - l.x, dz = l.p.z - l.z, d = Math.hypot(dx, dz), back = Math.max(0, d - l.p.r * 0.5) * 3;
      l.vx += (-s.x * 0.5 + dx / (d + 1e-4) * back - l.vx * 1.6) * dt; l.vz += (-s.y * 0.5 + dz / (d + 1e-4) * back - l.vz * 1.6) * dt;
      l.x += l.vx * dt; l.z += l.vz * dt; l.yaw += (l.vx - l.vz) * dt * 6; l.roll += (s.x * 0.45 - l.roll) * Math.min(1, dt * 14);
      l.open += (Math.min(1, l.p.life * 0.8 + weave.read(weave.glow, l.x, l.z)) * (1 - weave.read(weave.fear, l.x, l.z)) - l.open) * Math.min(1, dt * 2);
      o.set([l.x, l.p.y, l.z, l.size, l.yaw, l.open, l.roll, l.seed], i * 8);
    });
    upload(this.leaves.data, this.pads.length * 8);
  }
}
