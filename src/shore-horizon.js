// The Paleshore's sky: a wide clear night with a great low moon, stars down to the ground, and the salt running out flat until the haze has it.
//
// Made as the bog's is (mire-horizon.js): one haze (`hazeOf(direction)`) that everything far off ends in, and `skyAt(direction)`, what is behind
// everything. The dome asks it, and so does all still water (shore-water.js, and the wet plates in shore-salt.js) along the way the light comes off
// it, so the moon, the stars and every far tower stand in the brine the right way round for nothing. The game looks down on the jelly: most of the sky
// anyone sees is what lies in the water, and the lowest few degrees over the edge of the world.
//
// Two pictures are in it, drawn here from the seed: the stars, the whole sky seen from below; and what stands along the edge of the world, in three
// layers with the haze lying between them (tables of rock a long way off, towers and dead trees before them, a few great ones nearer), and on one side
// the bog, a dark wall of drowned trees with lights going about in it. `uDawn` is a warm line that comes up along the edge as the shore wakes; asleep it
// lies just under the edge, as it has for an age (`uHeld`).
//
// What moves up there (`Heavens`): thin cloud, which takes a little of the moon's light off the whole land as it slides over it; the stars, round and round
// very slowly; a shooting star, a skein of birds a long way up, and lightning so far off that it has no sound, each every so often.
//
// And the Great one: about once a minute something vast and gentle goes over, high above. No one ever sees more of it than its shadow, long soft wings beating slowly as it
// slides over the land and over whatever stands there, and its likeness going by in the pools. It only ever darkens, so nothing that fights can be taken for it.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { noise, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { bus } from './events.js';

const TAU = Math.PI * 2, W = 4096, H = 384, UP = 0.62;   // the picture of the edge, and how far up the sky it reaches (as rise over run)
const STARS = 2048, BAND = 0.14;                                       // the picture of the stars; and how far off the top of the sky the pale band runs
const CLOUD = [0.05, 0.13, 0.14, 0.4];                                 // how big its thin cloud is, twice over: along the way it slides, and across

const HIGH = 3.2;                                                      // how high over the pools the Great one's likeness goes (m): the higher, the smaller

export const SKY = /* glsl */`
uniform sampler2D uSkyline, uStars; uniform vec3 uAirLow, uAirHigh, uMoonAt, uMoonGlow, uDawnA, uDawnB, uBogAir; uniform vec2 uHomeWay, uDawnWay, uBandWay; uniform float uDawn, uHeld, uPales;
uniform vec4 uCloud;       // the way the thin cloud slides (x, z), how far it has, and how much it hides
uniform vec2 uTurn;        // how far round the stars have gone (cos, sin)
uniform vec4 uMeteor, uMeteorWay;   // a shooting star: where it is, how bright; and which way its streak trails, how long (rad)
uniform vec4 uSkein, uSkeinWay;     // far birds: the middle of them, how wide they fly (0: none); and which way
uniform vec3 uFlash;       // far lightning: which way (x, z), how bright
float dawnAt(vec2 l) { float k = max(0.0, 0.5 + 0.5 * dot(l, uDawnWay)); k *= k * k; return uDawn * (0.12 + 0.88 * k) + uHeld * k * k; }
// what far things sink into, looking this way: the haze, the moon in it, the bog's dark breath on its side, and the dawn
vec3 hazeOf(vec3 d) { vec2 l = normalize(d.xz + 1e-5); float m = dot(l, normalize(uMoonDir.xz)), n = max(0.0, m), dawn = dawnAt(l); return mix(uHaze * mix(vec3(0.94, 0.93, 1.1), vec3(1.02, 1.05, 1.0), 0.5 + 0.5 * m) * mix(vec3(1.0), vec3(1.05, 0.96, 0.7), dawn), uBogAir, 0.8 * pow(max(0.0, dot(l, uHomeWay)), 5.0)) + uMoonGlow * (0.02 * n * n + 0.05 * pow(n, 14.0)) + uDawnA * dawn * 0.06; }
// the stars this way (d: up), before anything stands in front of them; and the one that falls
vec3 starsAt(vec3 d) {
  vec2 l = d.xz / (1.0 + max(d.y, 0.0)); l = vec2(l.x * uTurn.x - l.y * uTurn.y, l.x * uTurn.y + l.y * uTurn.x);
  float s = texture2D(uStars, l * 0.498 + 0.5).r, own = texture2D(uNoise, l * 0.9).b, a = dot(l, uBandWay) - 0.14 + 0.3 * (texture2D(uNoise, l * 0.27).r - 0.5), dust = texture2D(uNoise, l * 0.8 + 0.3).g;
  vec3 col = (mix(vec3(0.7, 0.83, 1.0), vec3(1.0, 0.8, 0.6), smoothstep(0.6, 0.68, own)) * s * 2.4 + mix(vec3(0.3, 0.43, 0.64), vec3(0.5, 0.56, 0.5), exp(-a * a * 90.0) * 0.5) * exp(-a * a * 20.0) * smoothstep(0.3, 0.72, dust) * 0.2) * (1.0 - 0.6 * uDawn) * (1.0 - uPales);     // (uPales: how far the night has gone: they go out)
  if (uMeteor.w > 0.0) { float u = clamp(dot(d, uMeteorWay.xyz) / max(0.1, dot(d, uMeteor.xyz)) / uMeteorWay.w, 0.0, 1.0), off = length(d - normalize(uMeteor.xyz + uMeteorWay.xyz * uMeteorWay.w * u)), w = 0.003 * (1.0 - 0.6 * u); col += vec3(0.8, 0.95, 1.0) * uMeteor.w * (1.0 - u) * ((1.0 - u) * exp(-off * off / (w * w)) * 4.0 + 0.3 * exp(-off * 60.0)); }
  return col;
}
// thin high cloud, drawn out along the way it slides, 0..1 (Heavens has the same sum, for the moon)
float cloudAt(vec3 d) {
  vec2 q = d.xz / (max(d.y, 0.0) + 0.22); q = vec2(dot(q, uCloud.xy) - uCloud.z, dot(q, vec2(-uCloud.y, uCloud.x)));
  return smoothstep(0.44, 0.74, texture2D(uNoise, q * vec2(${CLOUD[0]}, ${CLOUD[1]})).r * 0.6 + texture2D(uNoise, q * vec2(${CLOUD[2]}, ${CLOUD[3]}) + 0.37).g * 0.4);
}
uniform vec4 uGreat;       // what goes over high above: the middle of its shadow (x, z), which way it goes (rad), and how much of it there is (0: none)
uniform vec4 uGreatHow;    // half as far as it is from one wing's tip to the other's (m), where its wings are in their beat (rad), and where its likeness lies in the sky (x, z)
// how far in it a spot is, 0..1. A blunt head, long wings swept back whose tips come after, a thin tail; soft (in lengths of a wing) at its edge
float greatAt(vec2 p, float soft) {
  float c = cos(uGreat.z), s = sin(uGreat.z), beat = uGreatHow.y; p = vec2(dot(p, vec2(c, s)), dot(p, vec2(-s, c))) / uGreatHow.x; if (dot(p, p) > 4.5) return 0.0;
  float w = abs(p.y) / (0.88 + 0.12 * cos(beat - 0.5)), x = p.x + 0.15 * w * w * sin(beat - 1.5 * w), tail = 0.07 * (p.x + 0.4) * sin(beat * 0.5 + p.x * 2.6);
  float lead = 0.4 - 0.66 * pow(w, 1.7), trail = -0.25 - 0.24 * exp(-w * w * 26.0) - 0.05 * sin(min(w, 1.0) * 3.1416);
  float body = min(min(lead - x, x - trail) * 1.25, (1.04 - w) * 0.55), thin_ = min(0.052 * smoothstep(-1.45, -0.4, p.x) + 0.35 * soft - abs(p.y - tail), min(p.x + 1.5, -0.3 - p.x));
  return max(smoothstep(-soft, soft, body), 0.8 * smoothstep(0.0, 0.7 * soft, thin_));
}
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.0), run = max(1e-3, length(d.xz)), rise = up / run, round_ = atan(d.z, d.x), m = max(0.0, dot(d, uMoonAt)); vec2 l = d.xz / run;
  vec3 air = hazeOf(d), ink = uAirHigh * 0.55; float home = pow(max(0.0, dot(l, uHomeWay)), 4.0), dawn = dawnAt(l); vec3 fire = mix(vec3(0.6, 0.55, 0.3), uDawnA, uDawn), over_ = mix(vec3(0.24, 0.3, 0.24), uDawnB * 0.55, uDawn);      // (as long as it is held it is only a straw-coloured paleness)
  vec4 line = texture2D(uSkyline, vec2(round_ * 0.1591549 + 0.5, rise * ${(1 / UP).toFixed(4)})); vec3 on = smoothstep(vec3(0.12), vec3(0.5), line.rgb), face = 1.0 - smoothstep(vec3(0.6), vec3(0.96), line.rgb);      // (near, further, furthest; and how much of the moon falls on it, which every edge has a hair of)
  float open_ = (1.0 - on.r) * (1.0 - on.g) * (1.0 - on.b);
  vec3 col = mix(uAirLow, uAirHigh, smoothstep(0.02, 0.62, up));
  if (open_ > 0.01) {
    float cloud = cloudAt(d) * uCloud.w * smoothstep(0.0, 0.05, up), disc = smoothstep(0.99512, 0.99556, m), halo = (m - 0.927) * 75.0;
    col += starsAt(d) * (1.0 - smoothstep(0.9, 0.995, m) * 0.9) * smoothstep(0.02, 0.2, up) * (1.0 - 0.8 * cloud);
    // the moon: a great pale disc, its seas on it, and its light in the air round it; and far out, a ring of it, where the cloud is ice
    if (disc > 0.0) { vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonAt)), over = cross(uMoonAt, side); vec2 at = vec2(dot(d, side), dot(d, over)) * 5.0; float seas = smoothstep(0.42, 0.62, texture2D(uNoise, at * 0.55 + 0.17).r * 0.7 + texture2D(uNoise, at * 1.9).g * 0.3), limb = 1.0 - 1.4 * dot(at, at); col = mix(col, uMoonGlow * (1.02 - 0.42 * seas) * limb, disc); }
    col += uMoonGlow * ((1.0 - disc) * (pow(m, 90.0) * 0.2 + pow(m, 14.0) * 0.07) + exp(-halo * halo) * (0.012 + 0.05 * cloud));
    // the dawn: a line of fire low down, going to salmon and to a green as thin as glass further up
    // (laid over the blue, not added to it: apricot and blue make pink, and pink is the corruption's)
    col = mix(col, over_, min(0.8, dawn * 1.4) * exp(-up * 6.0)); col = mix(col, fire, min(0.92, dawn * 1.7) * exp(-up * 17.0)); col += dawn * vec3(0.02, 0.09, 0.07) * exp(-pow((up - 0.3) * 5.0, 2.0));
    // the cloud: silver by the moon, lit from under by the dawn, and else no more than a paler dark
    col = mix(col, mix(air * 0.8 + uMoonGlow * (pow(m, 120.0) * 0.5 + pow(m, 12.0) * 0.12), mix(over_ * 1.5, fire, exp(-up * 6.0)), min(1.0, dawn * 1.3) * exp(-up * 2.6)), cloud);
    if (uSkein.w > 0.0) { vec3 o = d - uSkein.xyz; if (dot(o, o) < uSkein.w * uSkein.w) {      // (each a stroke either side of its body, beating; two lines of them, one behind another)
      vec2 p = vec2(dot(o, uSkeinWay.xyz), dot(o, cross(uSkeinWay.xyz, uSkein.xyz))) / uSkein.w; float bird = 0.0;
      for (int i = 0; i < 9; i++) { float k = float(i), n = floor(k * 0.5 + 0.5), s = mod(k, 2.0) * 2.0 - 1.0; vec2 b = p - vec2(0.62 - n * (s > 0.0 ? 0.26 : 0.2) + 0.03 * sin(uT * 0.4 + k * 2.0), s * n * 0.07 + 0.018 * sin(uT * 0.5 + k * 4.0)); float w = abs(b.x) / 0.062; bird = max(bird, smoothstep(0.022, 0.008, abs(b.y - w * (0.026 * sin(uT * 5.0 + k * 1.7) + 0.008)) + 0.006 * w) * step(w, 1.0)); }
      col = mix(col, ink, 0.85 * bird); } }
    if (uGreat.w > 0.0 && d.y > 0.2) col = mix(col, ink * 0.5, 0.88 * uGreat.w * greatAt(uGreatHow.zw + d.xz / d.y * ${HIGH.toFixed(1)}, 0.07));
    if (uFlash.z > 0.0) col += (uAirLow * 3.0 + 0.3) * uFlash.z * pow(max(0.0, dot(l, uFlash.xy)), 30.0) * exp(-up * 14.0) * (0.35 + 1.3 * texture2D(uNoise, vec2(round_ * 0.9, up * 2.2)).r);      // (far lightning, in the cloud it comes from)
  }
  // what stands along the edge, furthest first, each paler for the haze before it, with mist about its foot
  vec3 warm = uDawnA * dawn, shine = uMoonGlow + warm * 3.0, deep = 0.012 + 0.06 * smoothstep(0.3, 0.75, texture2D(uNoise, vec2(round_ * 0.31, 0.4 + uT * 0.0011)).r) * vec3(0.7, 0.85, 1.0), foot = 1.0 - smoothstep(vec3(0.0), deep, vec3(rise + 0.004));
  col = mix(col, mix(mix(air, ink, 0.34) + shine * face.b * 0.055 + warm * 0.1, air, 0.9 * foot.b), on.b);
  col = mix(col, mix(mix(air, ink, 0.6) + shine * face.g * 0.05 + warm * 0.04, air, 0.9 * foot.g), on.g);
  col = mix(col, mix(mix(air, ink, 0.82) + shine * face.r * 0.035, air, 0.92 * foot.r), on.r);
  if (home > 0.12) {      // lights going about in the bog, very slowly, each breathing in its own time
    float at = atan(l.x * uHomeWay.y - l.y * uHomeWay.x, dot(l, uHomeWay)), lamp = 0.0;
    for (int i = 0; i < 7; i++) { float k = float(i); vec2 b = vec2((k - 3.0) * 0.17 + 0.05 * sin(uT * 0.05 + k * 5.0), 0.034 + 0.018 * sin(k * 9.0) + 0.012 * sin(uT * 0.11 + k * 3.0)) - vec2(at, rise); float r = dot(b, b); lamp += (exp(-r * 52000.0) + 0.14 * exp(-r * 2600.0)) * (0.5 + 0.5 * sin(uT * 0.23 + k * 2.4)); }
    col += vec3(0.3, 0.8, 0.62) * lamp * 0.6;
  }
  return mix(air, col, smoothstep(-0.004, 0.028, up + 0.004 * sin(round_ * 5.0 + uT * 0.02) * sin(round_ * 3.0 + 1.0)));
}
`;

export function skyUniforms(land, random, moon) {
  const c = (n, d) => ({ value: lit(n, d) }), l = Math.hypot(land.home.sx, land.home.sz), at = Math.atan2(moon.z, moon.x), dawn = at + (random() < 0.5 ? -1 : 1) * 0.95, band = random() * TAU, way = new THREE.Vector2(Math.cos(band), Math.sin(band)), v4 = (...a) => ({ value: new THREE.Vector4(...a) });
  return {
    uMoonAt: { value: moon.clone().setY(LOOK.num('shore-moon-hangs', 0.16)).normalize() }, uSkyline: { value: skyline(land, random, at) }, uStars: { value: stars(random, way) }, uPales: { value: 0 }, uBandWay: { value: way }, uAirLow: c('shore-air-low', '#3d5272'), uAirHigh: c('shore-air-high', '#070b18'), uMoonGlow: c('shore-moon-glow', '#e6ebf2'),
    uBogAir: c('shore-bog-air', '#0f1a18'), uDawn: { value: 0 }, uHeld: { value: LOOK.num('shore-air-dawn-held', 0.12) }, uDawnA: c('shore-dawn-a', '#ff9a52'), uDawnB: c('shore-dawn-b', '#d2567a'), uDawnWay: { value: new THREE.Vector2(Math.cos(dawn), Math.sin(dawn)) }, uHomeWay: { value: new THREE.Vector2(land.home.sx / l, land.home.sz / l) },
    uCloud: v4(-Math.sin(at), Math.cos(at), 0, LOOK.num('shore-air-cloud', 0.75)), uTurn: { value: new THREE.Vector2(1, 0) }, uMeteor: v4(0, 1, 0, 0), uMeteorWay: v4(1, 0, 0, 0.3), uSkein: v4(0, 1, 0, 0), uSkeinWay: v4(1, 0, 0, 0), uFlash: { value: new THREE.Vector3(1, 0, 0) }, uGreat: v4(0, 0, 0, 0), uGreatHow: v4(1, 0, 0, 0),
  };
}

// What moves in it. Once a frame; `eye`: which way the camera looks (rad, as `shore.yaw`), so that a star falls where someone may see it
export class Heavens {
  constructor(uniforms, random) {
    this.u = uniforms; this.random = random; this.full = uniforms.uMoon.value.clone(); this.dim = LOOK.num('shore-air-dim', 0.22);
    [this.stars, this.birds, this.bolts] = LOOK.nums('shore-air-sky-every', [34, 70, 60]); this.still();
  }
  still() { const u = this.u; u.uMeteor.value.w = u.uSkein.value.w = u.uFlash.value.z = 0; this.star = this.flock = this.bolt = null; this.next = [this.stars * 0.4, this.birds * 0.3, this.bolts * 0.6]; }
  // (how much cloud lies before the moon: the shader's cloudAt)
  veil() {
    const { uCloud: { value: C }, uMoonAt: { value: M }, uNoise } = this.u, { data, width: n } = uNoise.value.image, k = 1 / (M.y + 0.22), a = (M.x * C.x + M.z * C.y) * k - C.z, b = (M.z * C.x - M.x * C.y) * k;
    const read = (u, v, o) => { u = (u - Math.floor(u)) * n - 0.5; v = (v - Math.floor(v)) * n - 0.5; const i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, at = (x, y) => data[(((j + y + n) % n) * n + (i + x + n) % n) * 4 + o]; return ((at(0, 0) * (1 - p) + at(1, 0) * p) * (1 - q) + (at(0, 1) * (1 - p) + at(1, 1) * p) * q) / 255; };
    return smooth(0.44, 0.74, read(a * CLOUD[0], b * CLOUD[1], 0) * 0.6 + read(a * CLOUD[2] + 0.37, b * CLOUD[3] + 0.37, 1) * 0.4);
  }
  // a star falls: over there (rad round, rad up), and lies in the water below as it goes
  fall(round, up) {
    this.star = { t: 0, from: way(round, up), to: way(round + (this.random() < 0.5 ? -1 : 1) * (0.35 + 0.3 * this.random()), up - 0.12 - 0.22 * this.random()) };
  }
  update(dt, t, eye) {
    const { u, random, next } = this, turn = t * LOOK.num('shore-air-turn', 0.0016), C = u.uCloud.value;
    u.uTurn.value.set(Math.cos(turn), Math.sin(turn)); C.z = t * LOOK.num('shore-air-cloud-speed', 0.05);
    u.uMoon.value.copy(this.full).multiplyScalar(1 - this.dim * this.veil() * C.w);
    for (let i = 0; i < 3; i++) next[i] -= dt;
    if (next[0] <= 0) { next[0] = this.stars * (0.6 + 0.8 * random()); this.fall(eye + (random() - 0.5) * 0.8, 0.5 + 0.45 * random()); }
    if (this.star) { const s = this.star, k = (s.t += dt) / 0.95, M = u.uMeteor.value, go = Math.min(1, k * (1.5 - 0.5 * k)); const p = HEAD.copy(s.from).lerp(s.to, go).normalize(), l = TAIL.copy(s.from).sub(s.to).addScaledVector(p, -p.dot(TAIL)).normalize(); M.set(p.x, p.y, p.z, smooth(0, 0.12, k) * smooth(1, 0.55, k)); u.uMeteorWay.value.set(l.x, l.y, l.z, 0.02 + 0.3 * smooth(0, 0.45, k));      // (on the round of the sky, its tail lying back along it)
      if (k >= 1) { M.w = 0; this.star = null; } }
    // the birds go right over, from one side to the other, in most of a minute
    if (next[1] <= 0) { next[1] = this.birds * (0.7 + 0.6 * random()); const s = random() < 0.5 ? -1 : 1; this.flock = { t: 0, a: eye - s * 0.75, s, up: 0.1 + 0.3 * random() }; }
    if (this.flock) { const f = this.flock, k = (f.t += dt) / 45, S = u.uSkein.value, a = f.a + f.s * 1.5 * k, y = f.up + 0.05 * Math.sin(k * 3); S.set(Math.cos(y) * Math.sin(a), Math.sin(y), Math.cos(y) * Math.cos(a), 0.12 * smooth(0, 0.12, k) * smooth(1, 0.88, k)); u.uSkeinWay.value.set(f.s * Math.cos(a), 0, -f.s * Math.sin(a), 0); if (k >= 1) { S.w = 0; this.flock = null; } }
    // two or three slow breaths of light, one running into the next: never a flicker
    if (next[2] <= 0) { next[2] = this.bolts * (0.6 + 0.8 * random()); const a = eye + (random() - 0.5) * 1.6; this.bolt = { t: 0, on: [0, 0.35 + 0.2 * random(), 0.95 + 0.4 * random()] }; u.uFlash.value.set(Math.sin(a), Math.cos(a), 0); }
    if (this.bolt) { const b = this.bolt; b.t += dt; let k = 0; b.on.forEach((s, i) => { const v = b.t - s; if (v > 0) k = Math.max(k, [0.6, 1, 0.45][i] * smooth(0, 0.14, v) * smooth(0.75, 0.14, v)); }); u.uFlash.value.z = k; if (b.t > 2.2) this.bolt = null; }
  }
}

// The Great one's shadow. It is laid over the whole picture once all the scenery is in it, and takes the same share of the light from everything it falls on, near and far, whatever that is
// made of: so for each spot of the picture the ground behind it is found first (a few steps down the way the eye looks, by the land's own height), and the shadow bends over a ledge as the land does.
// What makes its own light (a Warning, a shot, the jelly, the glimmers) is drawn after it, and shines out of it. One draw of two triangles, and only while it goes over.
const SOFT = 0.13, LOW = 0.5;      // how soft its edge is (in lengths of a wing); and how far to a side a metre of height throws it
export class Great {
  // now: { x, z, on }, for whoever looks up (ctx.great)
  constructor(root, uniforms, random, now) {
    this.u = uniforms; this.random = random; this.now = now; [this.from, this.to, this.wide, this.dark, this.over] = LOOK.nums('shore-great', [40, 70, 1.8, 0.34, 13]); this.go = null; this.off = new THREE.Vector2(); this.passes = this.y = 0; this.still();
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'shore great shadow', transparent: true, depthWrite: false, depthTest: false, uniforms: { ...uniforms, uDark: { value: this.dark } }, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `varying vec3 vWay; void main() { vec4 far = inverse(projectionMatrix * viewMatrix) * vec4(position.xy, 1.0, 1.0); vWay = far.xyz / far.w - cameraPosition; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `#include <common>
        varying vec3 vWay; uniform highp sampler2D uLand; uniform float uDark;
        ${SHARED}
        ${SKY}
        void main() {
          vec3 d = normalize(vWay); if (d.y > -0.06) discard;
          float y = uJ.y; vec2 p; for (int i = 0; i < 4; i++) { p = cameraPosition.xz + d.xz * (cameraPosition.y - y) / -d.y; y = mix(y, texture2D(uLand, onMap(p)).r, i < 2 ? 0.8 : 0.5); }
          p -= uMoonDir.xz * y * ${LOW.toFixed(1)};
          // (the jelly's own light fills it in close by; and what little is left of the light in it is the sky's, which is blue)
          float k = uGreat.w * greatAt(p - uGreat.xy, ${SOFT}) * (1.0 - 0.45 * smoothstep(0.24, 0.04, distance(p, uJ.xz))) * smoothstep(-0.06, -0.3, d.y); if (k < 0.004) discard;
          gl_FragColor = vec4(1.0 - k * uDark * vec3(1.75, 1.6, 1.32), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    m.name = 'shore great shadow'; m.frustumCulled = false; m.renderOrder = 0.35; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
  }
  still() { this.go = null; this.next = 11 + 8 * this.random(); this.now.on = 0; this.u.uGreat.value.w = 0; if (this.g) this.g.instanceCount = 0; }
  // it comes: down the picture or up it, a little across, so that its wings lie along the picture's wide way and all of it is seen, over whatever lies in the middle. eye: that spot; yaw: which way the camera looks
  come(eye, yaw, y) {
    const { random } = this, a = Math.atan2(Math.cos(yaw), Math.sin(yaw)) + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 1.3, half = this.wide * (0.9 + 0.2 * random()) / 2, reach = eye.r, by = (random() - 0.5) * 0.3;
    this.go = { t: 0, long: this.over * (0.93 + 0.14 * random()), a, reach, half, x: eye.x - Math.sin(a) * by, z: eye.z + Math.cos(a) * by, ex: eye.x, ez: eye.z, beat: random() * 6, came: false, calls: this.passes++ % 2 === 0, called: false }; this.off.set(0, 0); this.y = y;
  }
  update(dt, eye, yaw, camera, P, held) {
    const { now, go: G } = this, u = this.u.uGreat.value, how = this.u.uGreatHow.value, M = this.u.uMoonDir.value; if (!G) { if ((this.next -= dt) <= 0 && !held) this.come(eye, yaw, P.y); return; }
    // (it goes at its own pace, but keeps by the jelly: how far that has run since is made up slowly, so it is never left behind nor seen to turn)
    G.t += dt; const e = 1 - Math.exp(-dt * 0.9), k = G.t / G.long, d = -G.reach - 0.55 * G.half + k * (2 * G.reach + 2 * G.half), c = Math.cos(G.a), s = Math.sin(G.a); this.off.x += (eye.x - G.ex - this.off.x) * e; this.off.y += (eye.z - G.ez - this.off.y) * e; this.y += (P.y - this.y) * e;
    const x = G.x + this.off.x + c * d, z = G.z + this.off.y + s * d, w = smooth(0, 0.08, k) * smooth(1.08, 0.98, k); G.beat += dt * 15 / this.over; u.set(x - M.x * LOW * this.y, z - M.z * LOW * this.y, G.a + 0.07 * Math.sin(k * 5), w); how.x = G.half; how.y = G.beat; now.x = x; now.z = z; now.on = w; this.g.instanceCount = w > 0 ? 1 : 0;
    // its likeness: where the water in the middle of the picture shows the sky, the one goes by as the other does
    const m = camera.matrixWorld.elements, up = Math.max(0.35, m[9]); how.z = eye.x - x + m[8] / up * HIGH; how.w = eye.z - z + m[10] / up * HIGH;
    if (!G.came && k > 0.1) { G.came = true; bus.emit('shore_sound', { what: 'great-shadow', pos: new THREE.Vector3(x, P.y + 1, z), hard: 1 }); }
    if (G.calls && !G.called && k > 0.52) { G.called = true; bus.emit('shore_sound', { what: 'great-call', pos: new THREE.Vector3(x, P.y + 2, z), hard: 1 }); }
    if (k >= 1.08) { this.still(); this.next = this.from + (this.to - this.from) * this.random() - G.long; }
  }
}
const HEAD = new THREE.Vector3(), TAIL = new THREE.Vector3(), way = (round, up) => new THREE.Vector3(Math.cos(up) * Math.sin(round), Math.sin(up), Math.cos(up) * Math.cos(round));

// the moon hangs low over the far side of the shore: from the way in it stands behind the sleeping hill, and its road of light runs up to the jelly
export function moonOver(land, random) {
  const a = Math.atan2(-land.home.sz, -land.home.sx) + (random() < 0.5 ? -1 : 1) * (0.2 + 0.2 * random()), up = LOOK.num('shore-moon-up', 0.42);
  return new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize();
}

// the stars: the whole sky laid flat, straight up in the middle and the horizon round the edge, thickest along the pale band (`way`: skyUniforms)
function stars(random, way) {
  const c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }), n = STARS; c.width = c.height = n; q.fillStyle = '#000'; q.fillRect(0, 0, n, n); q.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4200; i++) {
    const x = random() * 2 - 1, y = random() * 2 - 1, a = x * way.x + y * way.y - BAND; if (x * x + y * y > 1 || random() > 0.4 + 0.6 * Math.exp(-a * a * 16)) continue;
    const bright = random() ** 9, r = 1.1 + 2.1 * bright, X = (x + 1) / 2 * n, Y = (y + 1) / 2 * n, k = Math.round(255 * (0.25 + 0.75 * bright)), g = q.createRadialGradient(X, Y, 0, X, Y, r);
    g.addColorStop(0, `rgb(${k},0,0)`); g.addColorStop(0.3, `rgba(${k},0,0,0.7)`); g.addColorStop(1, `rgba(${k},0,0,0)`); q.fillStyle = g; q.fillRect(X - 4, Y - 4, 8, 8);
  }
  const from = q.getImageData(0, 0, n, n).data, d = new Uint8Array(n * n); for (let k = 0; k < d.length; k++) d[k] = from[k * 4];
  c.width = c.height = 1;                       // (its memory given back at once)
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// What stands along the edge of the world, three layers of it. red: near, green: further off, blue: furthest. How bright says how the moon falls on it: all is
// in its own shade, a little over half full in the light (so what is dark has a hair of light round it, not what is lit a dark line). x: round the horizon, y: up. moon: which way it is (rad)
function skyline(land, random, moon) {
  const canvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, W, H); return [c, q]; };
  const [c, main] = canvas(), [layer, q] = canvas(), R = (a, b) => a + (b - a) * random(), hill = noise(random); main.globalCompositeOperation = 'lighter';
  const wrap = (x, draw) => { for (const o of [-W, 0, W]) if (x + o > -900 && x + o < W + 900) { q.save(); q.translate(x + o, 0); draw(); q.restore(); } };
  const home = (Math.atan2(land.home.sz, land.home.sx) / TAU + 0.5) * W, off = (x) => { const d = Math.abs(x - home) % W; return Math.min(d, W - d); };
  const grey = (v) => { const k = Math.round(255 * Math.max(0.58, Math.min(1, 1.58 - v))); return `rgb(${k},${k},${k})`; }, round = (x) => (x / W - 0.5) * TAU - moon;
  // (what stands under the moon is dark against it; what stands across from it is lit full; and off to a side, one flank is)
  const front = (x) => 0.6 + 0.24 * (0.5 - 0.5 * Math.cos(round(x))), side = (x) => -Math.sign(Math.sin(round(x)));
  const lay = (colour) => { q.globalCompositeOperation = 'multiply'; q.fillStyle = colour; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'source-over'; main.drawImage(layer, 0, 0); q.fillStyle = '#000'; q.fillRect(0, 0, W, H); };
  const ridge = (y) => { q.beginPath(); q.moveTo(0, H); for (let x = 0; x <= W; x += 4) { const a = x / W * TAU; q.lineTo(x, H - y(Math.cos(a), Math.sin(a))); } q.lineTo(W, H); q.fill(); };
  const limb = (x, y, a, l, t, bend, each) => {
    const n = 9, left = [], right = [];
    for (let i = 0; i <= n; i++) { const u = i / n, w = t * (1 - 0.92 * u) / 2; left.push([x - Math.sin(a) * w, y - Math.cos(a) * w]); right.push([x + Math.sin(a) * w, y + Math.cos(a) * w]); each?.(x, y, a, u); a += (bend + 0.9 * (random() - 0.5)) / n; x += Math.cos(a) * l / n; y -= Math.sin(a) * l / n; }
    q.beginPath(); for (const [X, Y] of [...left, ...right.reverse()]) q.lineTo(X, Y); q.fill();
  };
  // a dead tree of the pan: short in the trunk, and flung wide in a few bare arms
  const tree = (x, tall) => wrap(x, () => {
    q.fillStyle = grey(front(x) - 0.04); const lean = R(-0.3, 0.3), t = tall * R(0.075, 0.11);
    limb(0, H + 2, Math.PI / 2 + lean, tall * 0.5, t, R(-0.4, 0.4), (X, Y, a, u) => { if (u > 0.55 && random() < 0.62) { const s = random() < 0.5 ? -1 : 1; limb(X, Y, a + s * R(0.35, 1.0), tall * R(0.3, 0.6), t * 0.5, -s * R(-0.2, 0.9), (P, Q, b, v) => { if (v > 0.3 && random() < 0.4) limb(P, Q, b + R(-1, 1), tall * R(0.1, 0.26), t * 0.2, R(-0.7, 0.7)); }); } });
  });
  // a tower the salt has built: lumps heaped on lumps, narrower going up
  const tower = (x, tall) => wrap(x, () => { const s = side(x), f = front(x); let y = H + 4, w = tall * R(0.2, 0.34), X = 0; while (y > H - tall) { const a = w * R(0.85, 1.15), b = w * R(0.6, 0.95); q.beginPath(); q.ellipse(X, y, a, b, 0, 0, TAU); const g = q.createLinearGradient(X - s * a * 0.25, 0, X + s * a, 0); g.addColorStop(0, grey(f)); g.addColorStop(1, grey(f + 0.26)); q.fillStyle = g; q.fill(); y -= w * R(0.35, 0.6); w = Math.max(tall * 0.05, w * R(0.84, 1)); X += R(-1, 1) * w * 0.16; } });
  // a table of rock a long way off: a flat top in a step or two, a sheer face of flutes under it, and its own rubble sloping out from its foot
  const table = (x, wide, tall) => wrap(x, () => {
    const s = side(x), f = front(x), n = Math.max(6, Math.round(wide / 9)), top = [], step = R(0.25, 0.75), low = R(0.68, 0.9), first = random() < 0.5;
    for (let i = 0; i <= n; i++) { const u = i / n; top.push([(u - 0.5) * wide + R(-2, 2), H - tall * ((first ? u < step : u > step) ? low : 1) * (1 + 0.05 * (random() - 0.5))]); }
    q.fillStyle = grey(f); q.beginPath(); q.moveTo(-wide * 0.5 - tall * R(0.7, 1.5), H); q.lineTo(-wide * 0.5 - tall * 0.12, H - tall * 0.42); for (const p of top) q.lineTo(...p); q.lineTo(wide * 0.5 + tall * 0.12, H - tall * 0.42); q.lineTo(wide * 0.5 + tall * R(0.7, 1.5), H); q.fill();
    for (let i = 0; i < n; i++) { const [X, Y] = top[i], u = (i / n - 0.5) * 2 * s; q.fillStyle = grey(f + 0.1 * R(-0.6, 1) + 0.16 * smooth(0.1, 1, u)); q.fillRect(X, Y + 1.5, R(3, 8), tall * R(0.3, 0.52)); }      // (the flutes)
    q.fillStyle = grey(f + 0.2); q.beginPath(); q.moveTo(s * wide * 0.5, H - tall * low * 0.96); q.lineTo(s * (wide * 0.5 + tall * 0.12), H - tall * 0.42); q.lineTo(s * (wide * 0.5 + tall * 0.7), H); q.lineTo(s * wide * 0.42, H); q.fill();
  });
  const many = (n, clear, draw) => { for (let i = 0; i < n; i++) { const x = (i + R(-0.4, 0.4)) / n * W; if (off(x) > clear) draw((x + W) % W); } };
  // the furthest: mountains lower than the haze, tables, and one or two burnt-out cones
  q.fillStyle = grey(0.6); ridge((X, Z) => 7 + 16 * Math.max(0, hill(X * 2.4 + 11, Z * 2.4) + 0.15) + 5 * hill(X * 9, Z * 9 + 3));
  many(13, 420, (x) => (random() < 0.75 ? table(x, R(60, 330), R(20, 52)) : table(x, R(18, 40), R(34, 66))));
  for (let i = 0; i < 2; i++) { const x = R(0, W), tall = R(60, 96), wide = R(200, 380); if (off(x) > 500) wrap(x, () => { const s = side(x), f = front(x); q.fillStyle = grey(f); q.beginPath(); q.moveTo(-wide, H); q.quadraticCurveTo(-wide * 0.3, H - tall * 0.4, -wide * 0.1, H - tall); q.lineTo(-wide * 0.02, H - tall * 0.93); q.lineTo(wide * 0.09, H - tall * 0.99); q.quadraticCurveTo(wide * 0.3, H - tall * 0.4, wide, H); q.fill(); q.fillStyle = grey(f + 0.16); q.beginPath(); q.moveTo(s * wide * 0.07, H - tall * 0.96); q.quadraticCurveTo(s * wide * 0.3, H - tall * 0.4, s * wide, H); q.lineTo(s * wide * 0.16, H); q.fill(); }); }
  lay('#0000ff');
  // before them: a low swell of the pan, and what stands on it
  q.fillStyle = grey(0.62); ridge((X, Z) => 3 + 9 * Math.max(0, hill(X * 6 + 5, Z * 6 + 21) + 0.1));
  many(30, 520, (x) => (random() < 0.55 ? tree(x, R(26, 78)) : tower(x, R(20, 84)))); many(9, 560, (x) => { for (let i = 0; i < 3; i++) tower((x + R(-60, 60) + W) % W, R(12, 40)); });
  // the bog it has come out of: drowned trunks close together in their own dark, a wall of them, with moss hanging in it
  const bog = (n, wide, a, b, tone) => { for (let i = 0; i < n; i++) { const s = R(-1, 1), x = home + s * wide; wrap(x, () => { q.fillStyle = grey(tone); const tall = R(a, b) * (1 - 0.6 * s * s); limb(0, H + 2, Math.PI / 2 + R(-0.1, 0.1), tall, R(4, 12), R(-0.25, 0.25), (X, Y, d, u) => { if (u > 0.4 && random() < 0.45) limb(X, Y, d + R(-1.1, 1.1), tall * R(0.12, 0.28), 3, R(-0.6, 0.2), (P, Q, e, v) => { if (v > 0.2 && random() < 0.4) { const r = R(1.2, 3), l = tall * R(0.05, 0.16); q.beginPath(); q.moveTo(P - r, Q); q.quadraticCurveTo(P - r * 0.4, Q + l * 0.5, P + R(-2, 2), Q + l); q.quadraticCurveTo(P + r * 0.6, Q + l * 0.4, P + r, Q); q.fill(); } }); }); }); } };
  const wall = (wide, tall, seed) => { for (let x = -wide; x <= wide; x += 7) { const u = x / wide; wrap(home + x, () => { q.beginPath(); q.ellipse(0, H, 13 + 9 * random(), tall * (1 - u * u) * (0.6 + 0.8 * Math.max(0, 0.5 + hill(x / 60 + seed, seed))) + 4 * random(), 0, 0, TAU); q.fill(); }); } };
  q.fillStyle = grey(0.56); wall(760, 58, 4); bog(46, 760, 70, 200, 0.58);
  lay('#00ff00');
  // and near: slabs heaved up along the edge, and a few great dead things
  q.fillStyle = grey(0.62); ridge((X, Z) => 4 + 7 * Math.max(0, hill(X * 14, Z * 14 + 40)) + 11 * Math.max(0, hill(X * 5 + 9, Z * 5 + 40)));
  many(15, 640, (x) => (random() < 0.62 ? tree : tower)(x, R(70, 190)));
  q.fillStyle = grey(0.56); wall(560, 34, 9); bog(44, 600, 90, 270, 0.56);
  lay('#ff0000'); layer.width = layer.height = 1;
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}

export function buildSky(root, uniforms) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), new THREE.ShaderMaterial({
    name: 'shore sky', side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWay;
      void main() { vWay = position; vec4 mvPosition = viewMatrix * vec4(cameraPosition + position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vWay; uniform vec3 uSaltA, uSaltB;
      ${SHARED}
      ${SKY}
      void main() {
      #include <logdepthbuf_fragment>
      vec3 d = normalize(vWay), col = skyAt(vec3(d.x, abs(d.y), d.z));
      // below the edge, past where the land is built: the pan goes on, out and out, bare salt and standing water by turns, with the sky in the water
      if (d.y < 0.0) {
        float far = min(max(0.0, cameraPosition.y - 0.05) / max(-d.y, 1e-4), 600.0), m = max(0.0, dot(normalize(d.xz), normalize(uMoonAt.xz))); vec2 p = cameraPosition.xz + d.xz * far; vec4 a = texture2D(uNoise, p * 0.017), b = texture2D(uNoise, p * 0.09); vec3 air = hazeOf(d);
        vec3 salt = mix(uSaltA, uSaltB, clamp(0.35 + 0.7 * (b.g - 0.5) + 1.1 * (a.a - 0.5), 0.0, 1.0)) * (uSky * 0.5 + uMoon * 0.45 + uMoonGlow * (pow(m, 40.0) * 0.5 + pow(m, 400.0) * 0.8) * (0.3 + b.r)); float water = smoothstep(0.6, 0.615, a.r + 0.05 * (b.r - 0.5));
        col = mix(mix(salt, col * 0.85, water), air, max(hazeAt(min(far, 5.0)), 1.0 - 0.4 * exp((5.0 - far) * 0.016)));
      }
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  m.name = 'shore sky'; m.frustumCulled = false; m.renderOrder = 9; m.userData.noCollide = m.userData.noCameraFade = true;      // (after all that is solid, so that what the ground hides is never worked out)
  root.add(m);
  return m;
}
