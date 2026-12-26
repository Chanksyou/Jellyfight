// One wind for the test jungle. It blows one way, turning slowly, and its strength is the noise picture's broad soft noise
// (r of uNoise in jungle-shader.js) sliding downwind, so a gust is a patch of strong air you can watch roll across the ground.
// The plants (LIVING_VERTEX), the spores and puffs (jungle.js), the mist (mistAt) read it in their shaders through `wind(p)`;
// the Glimmers and the Skeins (jungle-animals.js) and the rustle in the sound bed read the same numbers here with `at(x, z)`.
// How hard, how big and fast its gusts, how fast it turns: --jungle-wind, --jungle-wind-gusts, --jungle-wind-turn in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';

const FROM = 0.7;                 // which way it blows at first (radians from +x toward +z)
const CALM = 0.5, GUST = 0.72;    // where in the noise (0..1) a gust starts, and where it is at its strongest

// a vertex shader's wind; needs uNoise declared before it
export const WIND = /* glsl */`
uniform vec4 uWind;     // which way it blows (x, z), how hard, and 1 / (8 x a gust's size)
uniform vec2 uWindAt;   // how far the gusts have slid (m)
// how strong it blows at p, 0..1 (the picture is read back and forth, mirrored, so it has no seam)
float wind(vec2 p) { vec2 m = 1.0 - abs(1.0 - mod((p - uWindAt) * uWind.w, 2.0)); return uWind.z * smoothstep(${CALM}, ${GUST}, texture2D(uNoise, (0.5 + 127.0 * m) / 128.0).r); }
uniform vec2 uSigh;     // a breath let go in the middle of the land, rolling out over it (the bog's Underbell: mire-air.js): how far it has come (m), how strong (0: none; below 0: drawn in, everything leans the other way)
// how strongly that breath blows at p, 0..1: its front is ragged, and it trails off behind
float sighAt(vec2 p) {
  if (uSigh.y == 0.0) return 0.0;
  float d = length(p) - uSigh.x + 0.9 * (texture2D(uNoise, p * 0.11).r - 0.5);
  return uSigh.y * smoothstep(0.25, -0.1, d) * smoothstep(-1.5, -0.2, d);
}
`;

const mirrored = (v) => 127 * (1 - Math.abs(1 - (v - 2 * Math.floor(v / 2))));   // (the picture is read back and forth)

export class Wind {
  // noise: the 128 x 128 noise picture (a DataTexture)
  // from, turn: which way it blows at first (radians), and how fast it turns, where a land has its own (the coast's sea wind)
  constructor(noise, from = FROM, turn = LOOK.num('jungle-wind-turn', 0.03)) {
    const [size, speed] = LOOK.nums('jungle-wind-gusts', [0.5, 0.35]);
    this.data = noise.image.data; this.k = LOOK.num('jungle-wind', 1); this.lull = 1; this.speed = speed; this.from = from; this.turn = turn;
    this.w = 1 / (8 * size); this.x = 0; this.z = 0; this.ox = 0; this.oz = 0;
    this.uniforms = { uWind: { value: new THREE.Vector4(0, 0, this.k, this.w) }, uWindAt: { value: new THREE.Vector2() }, uSigh: { value: new THREE.Vector2() } };
    this.set(0);
  }
  // the wind at time t (s): its way (x, z) and how far its gusts have slid, for everything at once
  set(t) {
    const a = this.from + this.turn * t, s = this.speed;
    this.x = Math.cos(a); this.z = Math.sin(a);
    // (the way the gusts have slid is the sum of its ways so far: worked out, not added up, so any t gives the same answer)
    const ox = this.turn ? s / this.turn * (Math.sin(a) - Math.sin(this.from)) : s * t * this.x, oz = this.turn ? s / this.turn * (Math.cos(this.from) - Math.cos(a)) : s * t * this.z;
    this.ox = ox; this.oz = oz;   // (turning, it never gets far: within 2 x speed / turn)
    this.uniforms.uWind.value.set(this.x, this.z, this.k * this.lull, this.w); this.uniforms.uWindAt.value.set(this.ox, this.oz);      // (lull: how much of its strength it has just now, 0..1, for a place whose gusts come and go: src/shore-air.js)
  }
  // how strong it blows at (x, z), 0..1: the shader's wind(), read from the same picture the same way
  at(x, z) {
    const D = this.data, X = mirrored((x - this.ox) * this.w), Y = mirrored((z - this.oz) * this.w), i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, i1 = Math.min(127, i + 1), j1 = Math.min(127, j + 1);
    const r = ((D[(j * 128 + i) * 4] * (1 - u) + D[(j * 128 + i1) * 4] * u) * (1 - v) + (D[(j1 * 128 + i) * 4] * (1 - u) + D[(j1 * 128 + i1) * 4] * u) * v) / 255;
    const k = Math.min(1, Math.max(0, (r - CALM) / (GUST - CALM)));
    return this.k * this.lull * k * k * (3 - 2 * k);
  }
}
