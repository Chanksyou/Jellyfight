// The new world's own look for what Treasures and Attack upgrades do: an area hit's wave over the ground, and the flames, bolts,
// soap bubbles, tufts, whirlwinds and flares that go with it. Looks only: reach, damage and timing stay with the code that calls.
// The apartment keeps its flat ring (fx.ring, fx.js): there `fx.wild` is null, and every caller falls back to it.
//
//   fx.ring(pos, colour, radius, life, kind)   with a `kind` (WAVES), in the new world, is a wave here. Without one (an enemy's) it is the plain ring
//   wave(pos, colour, radius, life, kind)      one wave, laid on the hills (ground-look.js), never past `radius`
//   sprite(kind, at, colour, width, life, o)   one piece (SPRITES). o: { go: m/s, drag, axis: it stretches from `at` along this (m), else it faces the eye,
//                                              grow: its size at the end, x its first, fall: m/s² down, alpha }
//   slam, flash, geyser, tufts, breath, skyBolt, spark, whirl, soap, crystals, spores   the whole look of one effect each
//
// Two draws in all: the waves are one instanced ground patch, the pieces one instanced quad whose shader works out where each is from its age.
// Colours and sizes: content/look.css (--wild-fx-*).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { Ground, groundMaterial } from './ground-look.js';
import { noiseTexture } from './billows.js';

export const WAVES = ['light', 'water', 'fire', 'frost', 'bolt', 'wind', 'goo', 'wet'];
export const SPRITES = ['flame', 'bubble', 'bolt', 'whirl', 'flare', 'beam', 'tuft'];
const TAU = Math.PI * 2, CAP = 320, N = 20, WAVE_CAP = 32;
const UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3();
const _p = new THREE.Vector3(), _w = new THREE.Vector3(), _v = new THREE.Vector3(), _x = new THREE.Vector3(), _side = new THREE.Vector3(), _q = new THREE.Quaternion();
const rnd = (a, b) => a + Math.random() * (b - a);

// extra = kind + how far through its life it is (0..1)
const waves = (stage) => {
  const m = groundMaterial({
  ragged: 0.02, level: 0.1, order: -2, uniforms: { uNoise: { value: noiseTexture() } }, pars: 'uniform sampler2D uNoise; float solid = 1.0;',   // solid: how much it covers what is under it (light only adds)
  look: /* glsl */`
    vec4 look(vec2 p, vec2 q, float into, float heat, float t) {
      float kind = floor(heat), k = fract(heat), r = length(p), turn = atan(p.y, p.x) / 6.2832, seed = q.x - p.x;
      float out1 = 1.0 - (1.0 - k) * (1.0 - k), f = 0.15 + 0.85 * out1, fade = 1.0 - k * k;
      vec3 c = vTint, white = mix(vTint, vec3(1.0), 0.75);
      #define TEX(a, b) texture2D(uNoise, vec2(a, b) + seed * 0.137).r
      if (kind > 6.5) {   // wet: what a burst bubble leaves. A thin film, a bright lip, beads flung round it; it dries from its edge in
        float edge = 0.62 + 0.3 * TEX(turn * 2.0, 0.3) - 0.45 * k * k, d = edge - r;
        float film = smoothstep(0.0, 0.03, d), lip = film * (1.0 - smoothstep(0.02, 0.13, d)), glint = smoothstep(0.72, 0.9, noise(q * 5.0 + 3.0)) * film;
        vec2 cell = floor(p * 7.0), at = fract(p * 7.0) - 0.5; float bead = step(0.72, hash(cell + seed)) * smoothstep(0.34, 0.2, length(at)) * step(edge + 0.06, r) * (1.0 - k);
        return vec4(mix(c * 0.35, white * 1.1, clamp(lip * 0.7 + glint * 0.8 + bead * 0.5, 0.0, 1.0)), (film * 0.16 + lip * 0.3 + glint * 0.35 + bead * 0.4) * smoothstep(1.0, 0.7, k));
      }
      float n = TEX(turn * 3.0, r * 0.5 - k * 0.3), fine = TEX(turn * 9.0, r * 0.35), d = f - r, a; vec3 col = c;
      if (kind < 0.5) {   // light: a bright lip, then thin rays trailing in behind it
        d -= 0.07 * TEX(turn * 1.0, 0.6) + 0.03;
        float lip = smoothstep(-0.05, 0.0, d) * exp(-max(d, 0.0) * 24.0) * (0.25 + 0.95 * smoothstep(0.25, 0.75, TEX(turn * 4.0, 0.15))), rays = smoothstep(0.42, 0.85, fine) * exp(-max(d, 0.0) * 5.0), haze = exp(-max(d, 0.0) * 9.0) * 0.16;
        col = mix(c, white, lip * 0.8); a = lip * 0.9 + smoothstep(-0.05, 0.03, d) * (rays * 0.24 + haze);
      } else if (kind < 1.5) {   // water: ripples, one inside the other, their crests broken
        d -= 0.05 * (n - 0.5); a = 0.0;
        for (int i = 0; i < 3; i++) { float e = d - 0.15 * float(i); a += (1.0 - 0.28 * float(i)) * exp(-abs(e - 0.03) * (e < 0.03 ? 60.0 : 32.0)) * (0.1 + 1.1 * smoothstep(0.3, 0.7, TEX(turn * 3.0, float(i) * 0.31))); }
        a += 0.07 * smoothstep(0.0, 0.05, d) * exp(-max(d, 0.0) * 4.0); a *= 0.8; col = mix(c, white, clamp(a, 0.0, 1.0));
      } else if (kind < 2.5) {   // fire: tongues blown outward, white-hot at the front, embers behind
        float lick = TEX(turn * 5.0, r * 1.3 - k * 1.6); d -= 0.16 * (lick - 0.4);
        float hot = smoothstep(-0.01, 0.03, d) * exp(-max(d, 0.0) * 6.5) * (0.45 + lick), ember = smoothstep(0.78, 0.9, fine * 0.5 + noise(q * 16.0) * 0.5) * step(0.0, d) * 0.8;
        col = mix(mix(c * vec3(0.9, 0.35, 0.3), c, smoothstep(0.1, 0.45, hot)), mix(c, vec3(1.0, 0.95, 0.75), 0.8) * 1.7, smoothstep(0.5, 0.95, hot)); a = smoothstep(0.08, 0.4, hot) * 0.95 + ember * (1.0 - k);
      } else if (kind < 3.5) {   // frost: feathers of ice grown out from the middle, staying a moment after the front has passed
        float cells = 9.0, at = turn * cells + 0.9 * (TEX(0.3, r * 0.35) - 0.5), id = mod(floor(at), cells), lean = hash(vec2(id, seed)) - 0.5, side = fract(at) - 0.5 - lean * 0.5, w = abs(side) * 6.2832 * r / cells;
        float len = 0.55 + 0.45 * hash(vec2(id + 3.0, seed)), grown = smoothstep(0.0, 0.05, f * len - r), wide = 0.26 * smoothstep(0.05, 0.35, r) * smoothstep(1.0, 0.45, r / len);
        float barb = abs(fract((r - w * 0.9) * 13.0) - 0.5) * 2.0, spine = smoothstep(0.02, 0.005, w), frond = smoothstep(0.45, 0.85, barb) * smoothstep(wide, wide * 0.6, w);
        float fern = TEX(p.x * 0.9, p.y * 0.9);
        d -= 0.14 * (TEX(turn * 4.0, 0.7) - 0.35); float lip = smoothstep(-0.015, 0.0, d) * exp(-max(d, 0.0) * 18.0) * smoothstep(0.3, 0.7, fine);
        col = mix(c, vec3(0.95, 1.0, 1.0), clamp(spine + frond * 0.5 + lip, 0.0, 1.0)); a = grown * (spine * 0.9 + frond * 0.65 + 0.28 * smoothstep(0.5, 0.75, fern)) * smoothstep(0.02, 0.15, r) + lip * 0.8;
      } else if (kind < 4.5) {   // bolt: crackling arcs running round the front, never in the same place twice
        float s = floor(k * 9.0); a = 0.0;
        for (int i = 0; i < 2; i++) { float j = float(i), e = abs(d - 0.05 - j * 0.16 - 0.16 * (TEX(turn * 6.0, s * 0.37 + j * 0.5) - 0.5) - 0.06 * (TEX(turn * 17.0, s * 0.21 + j) - 0.5)); a += (1.0 - 0.45 * j) * (smoothstep(0.014, 0.004, e) + 0.3 * exp(-e * 26.0)) * smoothstep(0.25, 0.45, TEX(turn * 2.0, s * 0.53 + j)); }
        col = mix(c, vec3(1.0), smoothstep(0.5, 1.0, a)) * 1.5;
      } else if (kind < 5.5) {   // wind: curved streaks of air, no edge
        float curl = TEX(turn * 3.0 + r * 0.9, r * 0.25), thin = TEX(turn * 11.0 + r * 3.0, r * 0.2);
        float body = smoothstep(-0.02, 0.1, d) * exp(-max(d, 0.0) * 4.0); col = mix(c, white, thin); a = body * (smoothstep(0.45, 0.75, thin) * 0.75 + smoothstep(0.5, 0.8, curl) * 0.3);
      } else {   // goo: a thick wet front with bubbles in it
        d -= 0.13 * (n - 0.5); float cells = noise(q * 11.0), body = smoothstep(0.0, 0.03, d) * exp(-max(d, 0.0) * 6.0);
        float lip = smoothstep(0.0, 0.02, d) * exp(-max(d, 0.0) * 30.0), holes = smoothstep(0.35, 0.5, cells);
        col = mix(c * 0.55, white, lip * 0.8 + smoothstep(0.62, 0.7, cells) * 0.4); a = body * (0.3 + 0.5 * holes) + lip * 0.6;
      }
      solid = kind < 0.5 || kind > 3.5 && kind < 4.5 ? 0.15 : kind < 1.5 || kind > 4.5 && kind < 5.5 ? 0.4 : 0.7;
      return vec4(col, clamp(a * fade * smoothstep(1.0, 0.94, r), 0.0, 1.0));
    }`,
  });
  m.fragmentShader = m.fragmentShader.replace('gl_FragColor.rgb *= gl_FragColor.a;', 'gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a *= solid;');
  m.vertexShader = m.vertexShader.replace('projectionMatrix * viewMatrix * w;', 'viewMatrix * w; gl_Position.xyz *= 0.988; gl_Position = projectionMatrix * gl_Position;');   // a little nearer the eye, on the same pixels: no bump pokes through it
  if (stage) delete m.defines.HILLS;   // the pick screen's floor is flat, wherever the land's hills are
  return m;
};

const VERT = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aFrom, aGo, aAxis, aHow, aCol;   // from + when; thrown + drag; axis + half width; life, kind, fall, seed; colour + how much it grows
  attribute vec2 aFade;
  uniform float uTime;
  varying vec2 vP; varying vec3 vCol; varying vec4 vHow;   // age 0..1, kind, seed, opacity
  void main() {
    float t = uTime - aFrom.w, u = t / max(aHow.x, 0.001);
    if (t < 0.0 || u >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    vec3 at = aFrom.xyz + aGo.xyz * (aGo.w > 0.0 ? (1.0 - exp(-aGo.w * t)) / aGo.w : t); at.y = max(at.y - 0.5 * aHow.z * t * t, aFade.y);
    float s = mix(1.0, aCol.a, 1.0 - (1.0 - u) * (1.0 - u)), w = aAxis.w * s;
    vec4 v = viewMatrix * vec4(at, 1.0); vP = position.xy;
    if (dot(aAxis.xyz, aAxis.xyz) > 0.0) {
      vec4 b = viewMatrix * vec4(at + aAxis.xyz * s, 1.0); vec2 along = b.xy - v.xy; along = length(along) > 1e-5 ? normalize(along) : vec2(0.0, 1.0);
      v = mix(v, b, position.y * 0.5 + 0.5); v.xy += vec2(along.y, -along.x) * position.x * w;
    } else v.xy += position.xy * w;
    v.xyz *= max(0.5, 1.0 - 0.9 * w / length(v.xyz));   // a little nearer the eye, on the same pixels: the ground doesn't cut it in half
    vCol = aCol.rgb; vHow = vec4(u, aHow.y, aHow.w, aFade.x);
    gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
  }`;
const FRAG = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D uNoise; uniform float uBoil;
  varying vec2 vP; varying vec3 vCol; varying vec4 vHow;
  float tex(vec2 p) { return texture2D(uNoise, p + vHow.z * vec2(17.0, 31.0)).r; }
  // how far across a jagged line is at v (0..1), pinned at both ends
  float jag(float v, float s) { return ((tex(vec2(v * 0.45, s)) - 0.5) * 1.5 + (tex(vec2(v * 1.7, s + 0.4)) - 0.5) * 0.5) * smoothstep(0.0, 0.12, v) * smoothstep(1.0, 0.88, v); }
  void main() {
    #include <logdepthbuf_fragment>
    float u = vHow.x, kind = vHow.y, d = length(vP), v = vP.y * 0.5 + 0.5, a = 0.0, solid = 0.5; vec3 c = vCol, col = c, white = mix(c, vec3(1.0), 0.8);
    if (kind < 0.5) {          // flame: fat at its root, torn at its tip, white-hot inside
      float x = vP.x + (tex(vec2(vP.x * 0.3, v * 0.5 - uBoil * 0.5)) - 0.5) * v, lick = tex(vec2(x * 0.5, v * 0.5 - uBoil * 0.8)) * 0.65 + tex(vec2(x * 1.2, v * 1.2 - uBoil * 1.25)) * 0.35;
      float f = (1.0 - v) * 1.2 - abs(x) * (1.1 - 0.4 * v) + (lick - 0.5) * 1.9 - 0.05 - u * u * 1.1;
      f *= smoothstep(0.0, 0.2, v) * smoothstep(1.0, 0.7, abs(vP.x)); a = smoothstep(0.0, 0.16, f);
      vec3 deep = c * vec3(0.55, 0.1, 0.06), mid = c * vec3(1.0, 0.5, 0.25); col = mix(mix(deep, mid, smoothstep(0.0, 0.25, f)), mix(c, vec3(1.0, 0.95, 0.75), 0.35), smoothstep(0.3, 0.9, f)); solid = 0.25;
    } else if (kind < 1.5) {   // bubble: a soap film, thick at its rim, colours sliding in it, a glint; it tears open at the end
      float open = smoothstep(0.88, 1.0, u), rim = smoothstep(0.62, 0.95, d) * smoothstep(1.0, 0.96, d), film = tex(vP * 0.2 + uBoil * 0.05);
      vec3 soap = 0.5 + 0.5 * cos(6.2832 * (film * 1.6 + d * 0.8 + vec3(0.0, 0.33, 0.67)));
      float glint = smoothstep(0.2, 0.08, length((vP - vec2(-0.36, 0.42)) * vec2(1.0, 1.4))) + 0.5 * smoothstep(0.12, 0.05, length(vP - vec2(0.4, -0.45)));
      col = mix(mix(c, soap, 0.45), vec3(1.0), glint) * (1.0 + 0.4 * rim); a = (rim * 0.85 + 0.14 * step(d, 0.97) + glint * 0.9) * (1.0 - open * step(film, 0.3 + 0.7 * open)) * (1.0 - open * 0.6); solid = 0.6;
    } else if (kind < 2.5) {   // bolt: a jagged channel that jumps to a new one a few times, a fork off it
      float s = floor(u * 4.0) * 0.37, e = abs(vP.x - jag(v, s)), g = abs(vP.x - jag(v, s) - (v - 0.45) * 1.5 * sign(vHow.z - 0.5) - 0.3 * (tex(vec2(v, s + 0.7)) - 0.5));
      float fork = step(0.45, v) * smoothstep(0.85, 0.5, v); a = smoothstep(0.1, 0.03, e) + 0.45 * exp(-e * 7.0) + fork * (0.7 * smoothstep(0.06, 0.015, g) + 0.18 * exp(-g * 11.0));
      a *= smoothstep(1.0, 0.8, abs(vP.x)) * (fract(u * 4.0) < 0.45 ? 1.0 : 0.6) * (1.0 - u * u); col = mix(c, vec3(1.0), smoothstep(0.6, 1.0, a)) * 1.7; solid = 0.25;
    } else if (kind < 3.5) {   // whirl: a funnel of turning air, narrow at its foot
      float wide = mix(0.3, 0.97, pow(v, 1.1)), x = (vP.x - 0.12 * sin(v * 5.0 - uBoil * 6.0) * v) / wide * (1.0 + 0.35 * (tex(vec2(v * 1.6 - uBoil * 0.4, 0.3)) - 0.3));
      if (abs(x) < 1.0) { float round1 = asin(x) / 3.1416; float band = tex(vec2(round1 * 0.3 - uBoil * 0.55, v * 1.5 - round1 * 0.35 - uBoil * 0.2)), back = tex(vec2(round1 * 0.3 + uBoil * 0.45, v * 1.3 + round1 * 0.35 + 0.5));
        a = (smoothstep(0.45, 0.75, band) * 0.75 + smoothstep(0.5, 0.8, back) * 0.25 + 0.22 * pow(abs(x), 3.0)) * smoothstep(1.0, 0.75, abs(x)) * smoothstep(0.0, 0.08, v) * smoothstep(1.0, 0.5, v); col = mix(c * 0.45, c, band); }
      a *= smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.8, u); solid = 0.6;
    } else if (kind < 4.5) {   // flare: a burst of light with uneven points
      float an = atan(vP.y, vP.x) / 6.2832, ray = pow(tex(vec2(an * 2.0, 0.2)), 3.0) * 2.2 + 0.25 * pow(abs(cos(an * 12.5664)), 40.0);
      a = (exp(-d * 9.0) * 1.3 + ray * exp(-d * 4.2)) * smoothstep(1.0, 0.7, d) * (1.0 - u); col = mix(c, vec3(1.0), exp(-d * 5.0)) * 1.5; solid = 0.1;
    } else if (kind < 5.5) {   // beam: soft light with motes drifting down it
      float e = abs(vP.x), m = tex(vec2(vP.x * 0.3, v * 0.6 + uBoil * 0.35)); a = (exp(-e * e * 5.0) * 0.4 + exp(-e * e * 60.0) * 0.5) * (0.6 + 0.7 * smoothstep(0.4, 0.8, m)) * smoothstep(0.0, 0.1, v) * smoothstep(1.0, 0.8, v) * smoothstep(1.0, 0.7, e) * sin(3.1416 * u);
      col = mix(c, vec3(1.0), exp(-e * e * 40.0) * 0.7) * 1.2; solid = 0.15;
    } else {                   // tuft: a clot of fluff, lit from above, its rim all fibres
      float an = atan(vP.y, vP.x) / 6.2832, thick = tex(vP * 0.17), hair = tex(vec2(an * 5.0, d * 0.12));
      float body = 1.0 - d * 1.15 + (thick - 0.5) * 0.7 + (hair - 0.5) * 0.5 - u * u * 0.9; a = smoothstep(0.0, 0.45, body) * smoothstep(1.0, 0.8, d);
      float lit = smoothstep(-0.7, 0.8, vP.y + (thick - 0.5) * 1.4); col = mix(c * 0.42, c * 1.12, lit); solid = 1.0;
    }
    a = clamp(a * vHow.w, 0.0, 1.0);
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= a; gl_FragColor.a *= solid;
  }`;

export class WildEffects {
  constructor(scene, fx) {
    this.scene = scene; this.fx = fx; this.live = [];
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * (N + 2)), N + 2).setUsage(THREE.DynamicDrawUsage);
    ['aFrom', 'aGo', 'aAxis', 'aHow', 'aCol', 'aFade'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, i < 5 ? 4 : 2, i * 4)));
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBoil: { value: 0 }, uNoise: { value: noiseTexture() } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.name = 'Wild effects'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.userData.noCollide = true;   // (seen until its first frame, so the warm-up builds its shader)
    scene.add(this.mesh);
    this.next = this.fresh = 0; this.until = -1;
    const col = (name, c) => new THREE.Color(LOOK.color('wild-fx-' + name, c));
    this.cols = { foam: col('foam', '#a9ece6'), fluff: col('fluff', '#e9e2f4'), dust: col('dust', '#7d7a63'), air: col('air', '#dffaf2'), bolt: col('bolt', '#ffe87a'), storm: col('storm', '#9fd6ff'), salt: col('salt', '#d9f4ff'), wet: col('wet', '#a8f0e6') };
  }
  // fewer pieces on Low graphics and with Reduce effects; the waves stay, for they are the reach
  few(n) { return this.fx.low() || juice.calm || this.fx.reducedMotion.matches ? Math.ceil(n / 3) : n; }
  get still() { return juice.calm || this.fx.reducedMotion.matches; }

  // built on the first use, once the land's height map exists (ground-look.js reads it)
  get ground() { return (this._ground ||= new Ground(this.scene, waves(this.fx.showcase))); }
  warm(at) { this.wave(at, 0xffffff, 0.02, 0.1, 'light'); this.sprite('flare', at, this.cols.air, 0.002, 0.1); }

  wave(pos, color, radius, life, kind = 'light') {
    if (this.live.length >= WAVE_CAP) this.end(0);
    const C = this.fx.crawl, y = C ? C.at(pos.x, pos.z) : pos.y;   // near the ground it lies on the ground; up on a stone or in the air it stays there
    const lies = Math.abs(y - pos.y) < 0.03, at = lies ? _w.set(pos.x, y, pos.z) : pos, yaw = Math.random() * TAU, m = this.ground.lay(at, radius, yaw);
    m.rotation.set(0, yaw, 0);
    if (C && lies && this.bumpy(at, radius)) { const lift = Math.max(0.012, this.fx.seat(at, radius, _q)); m.quaternion.premultiply(_q); m.position.y += lift; }   // a root or a ledge here, which the height map under it doesn't know: flat over the top of it, as the plain ring (0.012: past where ground-look.js takes it for lying on the land)
    m.userData.color.set(color);
    this.live.push({ m, t: 0, life, kind: WAVES.indexOf(kind) });
    m.userData.extra = WAVES.indexOf(kind); m.userData.opacity = 1;
    return m;
  }
  bumpy(at, r) {
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 8, d = i < 16 ? r : r * 0.5; if (this.fx.crawl.rise(at.x + Math.cos(a) * d, at.z + Math.sin(a) * d) > 0.006) return true; }
    return this.fx.crawl.rise(at.x, at.z) > 0.006;
  }
  end(i) { this.ground.lift(this.live[i].m); this.live.splice(i, 1); }

  sprite(kind, at, color, width, life, { go = ZERO, drag = 0, axis = ZERO, grow = 1, fall = 0, alpha = 1, floor = -1e3 } = {}) {
    const d = this.data.array, t = this.mat.uniforms.uTime.value; let o = this.next * (N + 2);
    d[o++] = at.x; d[o++] = at.y; d[o++] = at.z; d[o++] = t;
    d[o++] = go.x; d[o++] = go.y; d[o++] = go.z; d[o++] = drag;
    d[o++] = axis.x; d[o++] = axis.y; d[o++] = axis.z; d[o++] = width;
    d[o++] = life; d[o++] = SPRITES.indexOf(kind); d[o++] = fall; d[o++] = Math.random();
    d[o++] = color.r; d[o++] = color.g; d[o++] = color.b; d[o++] = grow;
    d[o++] = alpha; d[o] = floor;
    const G = this.mesh.geometry; G.instanceCount = Math.max(G.instanceCount, this.next + 1);
    this.next = (this.next + 1) % CAP; this.fresh++; this.until = Math.max(this.until, t + life);
  }

  // `n` pieces thrown out round `at`, evenly enough to have no gap and no pattern
  round(n, fn) { const a0 = Math.random() * TAU; n = this.few(n); for (let i = 0; i < n; i++) { const a = a0 + (i + rnd(-0.3, 0.3)) / n * TAU; fn(_x.set(Math.cos(a), 0, Math.sin(a)), i); } }

  // dust or fluff rolling outward along the ground to `radius`
  tufts(at, radius, color, { n = 12, size = 0.24, life = 0.5, rise = 0.05, alpha = 0.6 } = {}) {
    this.round(n, (out, i) => {
      const far = radius * rnd(0.55, 0.85), drag = 5, w = radius * size * rnd(0.7, 1.2);
      this.sprite('tuft', _p.copy(at).addScaledVector(out, radius * 0.1).setY(at.y + w * 0.5), color, w * 0.6, life * rnd(0.75, 1.2), { go: _v.copy(out).multiplyScalar(far * drag).setY(rise * (i % 3)), drag, grow: 1.7, alpha, floor: at.y + w * 0.4 });
    });
  }
  // Hunting Beetle: it strikes, the ground jumps
  slam(at, radius, color) {
    this.wave(at, color, radius, 0.5, 'light'); this.tufts(at, radius, this.cols.dust, { n: 14, size: 0.2 });
    this.sprite('flare', _p.copy(at).setY(at.y + 0.02), color, radius * 0.75, 0.22, { grow: 1.3 });
    this.round(9, (out) => this.sprite('beam', at, color, 0.004, rnd(0.2, 0.32), { axis: _v.copy(out).multiplyScalar(radius * rnd(0.5, 0.95)).setY(radius * rnd(0.15, 0.5)) }));
  }
  // Flash Bloom: one hard burst of light, gone at once
  flash(at, floor, radius, color) {
    this.wave(_p.copy(at).setY(floor), color, radius, 0.34, 'light');
    this.sprite('flare', at, color, radius * (this.still ? 0.35 : 1), 0.26, { grow: 1.15, alpha: this.still ? 0.4 : 1 });
    this.round(10, (out) => this.sprite('tuft', at, color, 0.006, rnd(0.5, 0.9), { go: _v.copy(out).multiplyScalar(radius * rnd(1, 2.4)).setY(rnd(0.05, 0.25)), drag: 3, fall: 0.12, alpha: 0.9 }));   // its pollen, thrown and drifting down
  }
  // Geyser Pod: water thrown up, foam boiling round its foot, bubbles carried up the outside (the bug in the middle stays in sight)
  geyser(at, radius) {
    const { foam, wet } = this.cols;
    this.wave(at, foam, radius * 1.1, 0.5, 'water'); this.wave(at, wet, radius, 1.8, 'wet');
    this.tufts(at, radius, foam, { n: 10, size: 0.3, life: 0.5, rise: 0.12, alpha: 0.75 });
    this.round(9, (out) => { const h = radius * rnd(1.6, 3); this.sprite('tuft', _p.copy(at).addScaledVector(out, radius * 0.3), foam, radius * rnd(0.12, 0.2), rnd(0.45, 0.7), { go: _v.copy(out).multiplyScalar(0.05).setY(Math.sqrt(2 * 1.6 * h)), fall: 1.6, grow: 1.6, alpha: 0.7, floor: at.y }); });
    this.round(16, (out) => this.sprite('bubble', _p.copy(at).addScaledVector(out, radius * rnd(0.3, 0.75)).setY(at.y + radius * rnd(0, 0.5)), foam, radius * rnd(0.06, 0.16), rnd(0.5, 1.1), { go: _v.copy(out).multiplyScalar(0.03).setY(radius * rnd(2, 4.5)), drag: 1.5, grow: 1.25 }));
  }
  // Fire Breath: a cone of flame, `half` its half angle; it fills what it hits and goes no further
  breath(from, dir, range, half, pal) {
    for (let i = 0, n = this.few(16); i < n; i++) {
      const a = rnd(-1, 1), s = i / n, far = range * rnd(0.8, 1), drag = 9;
      _v.copy(dir).applyAxisAngle(UP, a * half * 0.75);
      const long = far * rnd(0.4, 0.6);
      this.sprite('flame', _p.copy(from).addScaledVector(_v, far * 0.35 * s), i % 3 ? pal.flame : pal.edge, far * rnd(0.12, 0.18), rnd(0.28, 0.5), { axis: _side.copy(_v).multiplyScalar(long).setY(long * 0.2), go: _v.multiplyScalar((far - long) * (1 - 0.35 * s) * drag), drag, grow: 1.4, alpha: 0.6 });
    }
  }
  // a flare of fire standing up all over an area hit (Inferno)
  blaze(at, radius, pal, n = 22) {
    this.wave(at, pal.edge, radius, 0.5, 'fire');
    this.round(n, (out, i) => { const h = radius * rnd(0.5, 0.85); this.sprite('flame', _p.copy(at).addScaledVector(out, radius * (i % 3 ? rnd(0.5, 0.85) : rnd(0.1, 0.4))), i % 2 ? pal.flame : pal.edge, h * 0.42, rnd(0.35, 0.6), { axis: _v.copy(out).multiplyScalar(h * 0.3).setY(h), go: _side.copy(out).multiplyScalar(0.04), grow: 1.25 }); });
  }
  // Overload: lightning out of the sky onto one enemy
  skyBolt(at, floor, color = this.cols.bolt) {
    const h = LOOK.num('wild-fx-sky', 0.42), foot = _p.copy(at).setY(floor + 0.004);
    _v.set(rnd(-0.06, 0.06), h, rnd(-0.06, 0.06)); this.sprite('bolt', foot, color, 0.06, 0.34, { axis: _v, alpha: this.still ? 0.45 : 1 });
    _v.set(rnd(-0.1, 0.1), h * 0.9, rnd(-0.1, 0.1)); this.sprite('bolt', foot, color, 0.045, 0.2, { axis: _v, alpha: 0.7 });
    this.sprite('flare', foot, color, 0.1, 0.24, { grow: 1.3, alpha: this.still ? 0.4 : 1 });
    this.round(7, (out) => this.sprite('bolt', foot, color, 0.008, rnd(0.18, 0.34), { axis: _v.copy(out).multiplyScalar(rnd(0.03, 0.065)).setY(rnd(0.002, 0.02)) }));
    this.wave(foot, color, 0.08, 0.4, 'bolt');
  }
  // a crackle from a to b (Storm Seed, static jumping off a ball)
  spark(a, b, color, width = 0.012, life = 0.24) { this.sprite('bolt', a, color, width, life, { axis: _v.subVectors(b, a) }); }
  // Moonbeam Pearl, each burn: the shaft of light brightens, motes sinking down it
  moonbeam(at, r, color) { this.sprite('beam', at, color, Math.max(0.01, r * 0.9), 0.4, { axis: _v.set(0, LOOK.num('wild-fx-moonbeam', 0.3), 0), alpha: 0.4 }); }
  // Ball Lightning, once every few frames as it drifts on: its light, and arcs feeling about round it
  ball(at, dir, speed, reach, color = this.cols.bolt) {
    const go = _side.copy(dir).multiplyScalar(speed);
    this.sprite('flare', at, color, reach * 1.3, 0.22, { go });
    for (let i = 0, n = this.few(4); i < n; i++) this.sprite('bolt', at, color, 0.016, 0.16, { go, axis: _v.randomDirection().multiplyScalar(reach * rnd(0.7, 1)) });
  }
  // Cyclone: the whirlwind itself, for as long as it pulls
  whirl(at, radius, life) {
    this.wave(at, this.cols.air, radius, 0.5, 'wind');
    this.sprite('whirl', at, this.cols.air, radius, life, { axis: _v.set(0, Math.min(radius * 2.2, 0.24), 0), alpha: Math.max(0.35, 0.7 * Math.min(1, 0.09 / radius)) });
    this.tufts(at, radius * 0.7, this.cols.dust, { n: 8, size: 0.25, life: life * 0.6, rise: 0.03, alpha: 0.5 });
  }
  // Eightfold Bell: soap bubbles carried out with each of the eight shots
  soap(at, turn, count, speed, far) {
    const k = this.few(5);
    for (let i = 0; i < count; i++) for (let j = 0; j < k; j++) {
      const a = turn + i / count * TAU + rnd(-0.16, 0.16), go = _v.set(Math.cos(a), rnd(-0.03, 0.1), Math.sin(a)).multiplyScalar(speed * rnd(0.5, 1));
      this.sprite('bubble', at, this.cols.foam, rnd(0.005, 0.012), Math.min(1, far / speed) * rnd(0.7, 1.1), { go, drag: 0.8, grow: 1.5 });
    }
    this.wave(at, this.cols.foam, 0.07, 0.4, 'water');
  }
  // Rock Salt: a dead bug bursts into crystals
  crystals(at, radius, depth = 0) {
    const c = this.cols.salt; this.wave(at, c, radius, 0.45, 'light');
    this.sprite('flare', _p.copy(at).setY(at.y + 0.008), c, radius * (0.45 + 0.1 * depth), 0.18);
    this.round(6 + depth * 2, (out) => this.sprite('beam', at, c, 0.0035, rnd(0.18, 0.3), { axis: _v.copy(out).multiplyScalar(radius * rnd(0.4, 0.8)).setY(radius * rnd(0.2, 0.6)) }));
  }
  // Creeping Spores: a puff of them blown from one bug to the next
  spores(from, to, color) {
    _side.subVectors(to, from);
    for (let i = 0, n = this.few(16); i < n; i++) this.sprite('tuft', from, color, rnd(0.002, 0.005), 0.4 + i * 0.02, { go: _v.copy(_side).multiplyScalar(3.4 * rnd(0.75, 1)).setY(_side.y * 3 + rnd(0.05, 0.22)), drag: 3, fall: 0.35, grow: 2, alpha: 0.85 });
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const w = this.live[i]; w.t += dt;
      if (w.t >= w.life) { this.end(i); continue; }
      w.m.userData.extra = w.kind + Math.min(0.995, w.t / w.life);
    }
    const U = this.mat.uniforms; U.uTime.value += dt; if (!this.still) U.uBoil.value += dt;
    this.mesh.visible = U.uTime.value < this.until;
    if (!this.mesh.visible) { this.mesh.geometry.instanceCount = this.next = this.fresh = 0; return; }
    if (this.fresh) {
      const from = this.next - this.fresh, size = N + 2;
      this.data.addUpdateRange(from < 0 ? 0 : from * size, (from < 0 ? CAP : this.fresh) * size); this.data.needsUpdate = true; this.fresh = 0;
    }
  }
  clear() { while (this.live.length) this.end(0); this.until = -1; this.mesh.geometry.instanceCount = this.next = this.fresh = 0; this.mesh.visible = false; }
}
