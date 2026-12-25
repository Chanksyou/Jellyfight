// The Paleshore's one rule, and the clear salt its tide comes up through.
//
//   Crust   stand still and the salt grows on you: up from the feet and over the bell, plate by plate, and then it is whole. It takes half of the next hit and
//           flies to pieces; until then it slows whoever wears it. A jump or a dash shakes it off. It never hurts. It is the Stillclaw's offer in your hands:
//           you are safer if you stop. It grows on a bug that waits around, too: that bug is slow, and the next hit cracks it open and does more
//   Thins   here and there on the pan a skin of clear salt lies over a pocket of old brine (`land.thins`: shore-land.js digs them). It carries whoever swims on to it or
//           stands there, for as long as they like. Come down on it from a jump and it breaks: old brine that stings and slows until you are out. A heavy bug falls
//           through by itself and wades. And the tide held under the salt breaks it, from below (shore-tide.js). It grows back while the shore sleeps, and it melts for
//           good, with no burst, where the river has come
//
// What each does to a run is `tick`, how each looks is `update` (shore.js PARTS). Outside the shore none of it is ever built.
//
// Costs: one draw for the salt on the jelly, only while there is some; one for all the skins; and nothing for the salt on the bugs, which is a few lines more in
// the shader they are drawn with (`saltBugs`) and a number hidden in each one's shade, as its corruption is (enemies.js spawn).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { corruption } from './vfx.js';
import { SPECIES } from './character.js';
import { BEND } from './bell-flex.js';
import { HALF, rng, smooth } from './jungle-land.js';
import { SHARED } from './jungle-shader.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';
import { Tide } from './shore-tide.js';

// Every number of both. All guesses, to be judged by playing. The one to change first: `whole`
export const CRUST = {
  whole: 4,         // s of standing still before the crust is whole
  shows: 1.5,       // s before the first of it is seen
  drift: 0.03,      // m the jelly may drift and still be standing still. (Turning never counts as moving)
  melts: 6,         // how many times faster than it grew it goes again when the jelly moves on before it is whole
  softer: 0.5,      // how much of the next hit a whole one takes, once
  slower: 0.25,     // how much slower the jelly swims in it (no slower in brine than brine alone makes it)
  bug: { whole: 4, drift: 0.03, slower: 0.4, more: 0.5 },   // on a bug: the same two; how much slower it is, and how much more the hit that cracks it does
};
export const THIN = {
  on: true,         // the switch: false, and no pocket is dug and no skin grows
  lands: 0.07,      // m: coming down on it from higher than this breaks it (a full jump is 0.2); swimming on and standing never do
  hurt: 2,          // Health, before the stage's `power`, that the old brine under it takes when it does
  slow: 0.35,       // the share of its speed the jelly loses in a broken one, until it is out
  heavy: 0.044,     // m: a bug bigger than this falls through (a Praying mantis, a Stag beetle; not a House spider)
  stuck: 0.7,       // the share of its speed any bug loses down there
  back: 20,         // s it takes to grow back
};

const TAU = Math.PI * 2, LEAP = 0.25, REST = 0.15;   // LEAP: m/s upward that is a jump; REST: s in one place before the salt starts
const GONE = 1.5, STILL = 3, MOST = 9;               // s until the last piece of a broken crust is gone; s a broken skin lies open before it starts back; the most skins there are
const f = (x) => x.toFixed(5), flat = (a, b, c, d) => Math.hypot(a - c, b - d);
const _p = new THREE.Vector3();
const out = (run) => (run.phase === 'explore' || run.phase === 'boss') && !(run.polypT > 0);     // is there a jelly out there for the salt to grow on?
const say = (what, pos, hard) => bus.emit('shore_sound', { what, pos, hard });

// --- shapes. Everything here is made of flat faces, each with its own normal: `out(points, more)` adds a triangle, `more` what its corners share (`round`: the way its light leans, so a plate is no cut stone)
function shell(names) {
  const at = { position: [], normal: [] }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (const [n] of names) at[n] = [];
  return {
    face(p, q, r, more) {
      a.fromArray(p); b.fromArray(q).sub(a); c.fromArray(r).sub(a); b.cross(c).normalize(); if (more.round) b.add(c.fromArray(more.round)).normalize();
      for (const [i, v] of [p, q, r].entries()) { at.position.push(...v.slice(0, 3)); at.normal.push(b.x, b.y, b.z); for (const [n] of names) { const m = more[n]; at[n].push(...(Array.isArray(m[0]) ? m[i] : m)); } }
    },
    done(into) { into.setAttribute('position', new THREE.Float32BufferAttribute(at.position, 3)); into.setAttribute('normal', new THREE.Float32BufferAttribute(at.normal, 3)); for (const [n, k] of names) into.setAttribute(n, new THREE.Float32BufferAttribute(at[n], k)); return into; },
  };
}
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// The salt that grows on this jelly, in its bell's own frame (character.js SPECIES: its outline). aMid: where each piece is held; aOut: the way it lies;
// aSalt: when it starts (0..1 of the crust), a number of its own, how far down in a crack (0 on top, 1 at the bell), and what it is (0 on the bell, 1 the film on it, 2 on the ground)
function grown(look, into) {
  const sp = SPECIES[look.body], { R, profile, sides: n, square } = sp, top = profile[profile.length - 1][1] * R, random = rng(83), G = shell([['aMid', 3], ['aOut', 3], ['aSalt', 4]]), R_ = (a, b) => a + (b - a) * random();
  // the bell's skin, this way round (0 the face) and this high
  const wide = (y) => { const v = y / R; let i = 1; while (i < profile.length - 1 && profile[i][1] < v) i++; const [r0, y0] = profile[i - 1], [r1, y1] = profile[i]; return R * Math.max(0, r0 + (r1 - r0) * Math.min(1, Math.max(0, (v - y0) / (y1 - y0)))); };
  const skin = (turn, y, k = 1) => { let r = wide(y) * k; if (square) r *= 0.8 / (Math.cos(turn) ** 4 + Math.sin(turn) ** 4) ** 0.25; else if (n) { const s = TAU / n, a = ((turn + s / 2) % s + s) % s - s / 2; r *= Math.cos(s / 2) / Math.cos(a); } return [Math.sin(turn) * r, y, Math.cos(turn) * r]; };
  const lies = (turn, y) => { const e = 0.02 * R, u = add(skin(turn + 0.05, y), skin(turn - 0.05, y), -1), v = add(skin(turn, Math.min(top, y + e)), skin(turn, y - e), -1); return y > top - e ? [0, 1, 0] : unit(cross(u, v)); };
  // (the face looks out through here, and no salt ever closes over it)
  const face = (p, more = 0) => p[2] > 0 && Math.abs(p[0]) < 0.8 * R + more && p[1] > 0.02 * top - more && p[1] < 0.93 * top + more;

  // plates of it, no two alike, a few big ones and small ones in what is left, close together with the bell's light coming up between them
  const spots = [];
  for (let t = 0; t < 2600; t++) {
    const y = top * (1 - random() ** 1.25 * 0.99), turn = random() * TAU, p = skin(turn, y), big = R * (t < 60 ? R_(0.3, 0.44) : t < 400 ? R_(0.17, 0.28) : R_(0.08, 0.16));
    if (random() * R > wide(y) + 0.12 * R || face(p, 0.05 * R) || spots.some((s) => Math.hypot(...add(p, s.p, -1)) < (big + s.big) * 0.82)) continue;
    spots.push({ p, big, n: lies(turn, y) });
  }
  for (const s of spots) {
    const { p, n: N } = s, u = unit(cross(Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), v = cross(N, u), many = 9 + Math.floor(random() * 3), thick = (0.025 * R + 0.13 * s.big) * R_(0.7, 1.3), a0 = random() * TAU, rim = [];
    for (let k = 0; k < many; k++) {
      const a = a0 + (k + R_(-0.3, 0.3)) / many * TAU, way = add(add([0, 0, 0], u, Math.cos(a)), v, Math.sin(a)); let l = s.big * R_(1.35, 1.6);
      for (const o of spots) if (o !== s) { const d = add(o.p, p, -1), q = dot(d, way); if (q > 0) l = Math.min(l, (dot(d, d) + s.big ** 2 - o.big ** 2) / 2 / q); }
      const point = (r) => add(add(p, way, r), N, -r * r / (1.9 * R));
      for (let q = 0; q < 6 && face(point(l)); q++) l *= 0.8;
      rim.push([point, Math.max(0.04 * R, l * R_(0.86, 1) - 0.022 * R)]);
    }
    const starts = Math.min(0.78, 0.08 + 0.58 * Math.max(0, p[1] / top) + 0.14 * random()), own = random(), ring = (r, h) => rim.map(([at, l]) => add(at(l * r), N, h()));
    const crown = add(p, N, thick * 1.12), one = ring(0.66, () => thick * R_(0.86, 1.2)), two = ring(1, () => thick * R_(0.3, 0.62)), three = ring(0.97, () => -0.03 * R), more = (a, b, c) => ({ round: c === 1 || b === 1 ? null : N, aMid: p, aOut: N, aSalt: [a, b, c].map((deep) => [starts, own, deep, 0]) });
    for (let k = 0; k < many; k++) { const j = (k + 1) % many; G.face(crown, one[k], one[j], more(0, 0, 0)); G.face(one[k], two[k], two[j], more(0, 0.3, 0.3)); G.face(one[k], two[j], one[j], more(0, 0.3, 0)); G.face(two[k], three[k], three[j], more(0.3, 1, 1)); G.face(two[k], three[j], two[j], more(0.3, 1, 0.3)); }
  }
  // a crystal: five uneven sides coming to a crooked point
  const crystal = (p, way, long, thick, starts, kind) => {
    const u = unit(cross(Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], way)), v = cross(way, u), own = random(), a0 = random() * TAU, tip = add(add(add(p, way, long), u, thick * R_(-0.5, 0.5)), v, thick * R_(-0.5, 0.5));
    const ring = (h, r) => Array.from({ length: 5 }, (_, k) => { const a = a0 + (k + 0.25 * Math.sin(own * 40 + k * 5)) / 5 * TAU; return add(add(add(p, way, h), u, Math.cos(a) * r), v, Math.sin(a) * r); }), one = ring(-0.12 * long, thick), two = ring(long * R_(0.5, 0.72), thick * R_(0.66, 0.9)), more = (...d) => ({ aMid: p, aOut: way, aSalt: d.map((deep) => [starts, own, deep, kind]) });
    for (let k = 0; k < 5; k++) { const j = (k + 1) % 5; G.face(one[k], one[j], two[j], more(1, 1, 0.25)); G.face(one[k], two[j], two[k], more(1, 0.25, 0.25)); G.face(two[k], two[j], tip, more(0.25, 0.25, 0)); }
  };
  // some stand up between the plates and break the bell's outline: most round the rim and the shoulders
  for (let k = 0, t = 0; k < 40 && t < 900; t++) {
    const y = top * (random() < 0.4 ? R_(-0.03, 0.14) : random() ** 0.8), turn = random() * TAU, p = skin(turn, y); if (face(p, 0.12 * R) || random() * R > wide(y) + 0.2 * R) continue;
    const N = lies(turn, y), way = unit(add(N, [R_(-0.5, 0.5), R_(-0.35, 0.5), R_(-0.5, 0.5)])); k++;
    crystal(add(p, N, 0.03 * R), way, R * (0.1 + 0.28 * random() ** 1.7), R * R_(0.028, 0.055), Math.min(0.76, 0.1 + 0.55 * Math.max(0, y / top) + 0.14 * random()), 0);
  }
  // and round its feet, in a few uneven heaps and never a ring: these stay on the ground when the jelly goes
  for (const [turn, away, many, size] of [[0.5, 0.2, 9, 1.15], [1.75, 0.31, 5, 0.75], [2.9, 0.17, 8, 1], [3.6, 0.36, 4, 0.6], [4.75, 0.24, 8, 1.25], [5.6, 0.33, 3, 0.7]]) {
    const x = Math.sin(turn) * away, z = Math.cos(turn) * away;
    for (let k = 0; k < many; k++) { const a = random() * TAU, d = 0.085 * size * Math.sqrt(random()), p = [x + Math.cos(a) * d, 0, z + Math.sin(a) * d], tall = size * R_(0.07, 0.2) * (1.15 - d / (0.13 * size)); crystal(p, unit([Math.cos(a) * d * 6 + R_(-0.2, 0.2), 1, Math.sin(a) * d * 6 + R_(-0.2, 0.2)]), tall, R_(0.014, 0.026) * size, 0.45 * random() * (0.4 + away * 2), 2); }
  }
  // the film under it all: the bell gone milky, from the rim up; when the crust breaks it flies off in flakes. (Last, so what lies on it is drawn over it)
  const rows = 9, round_ = n || 28, film = (i, j) => { const y = -0.04 * R + (top * 0.995 + 0.04 * R) * Math.sin(j / rows * Math.PI / 2); return add(skin(i / round_ * TAU, y, 1.02), [0, 1, 0], j / rows * 0.02 * R); };
  for (let j = 0; j < rows; j++) for (let i = 0; i < round_; i++) { const a = film(i, j), b = film(i + 1, j), c = film(i + 1, j + 1), d = film(i, j + 1), mid = add(a, c).map((v) => v / 2), turn = (i + 0.5) / round_ * TAU, more = { aMid: mid, aOut: [Math.sin(turn), 0.4, Math.cos(turn)], aSalt: [0, random(), 1, 1] }; G.face(a, b, c, more); if (j < rows - 1) G.face(a, c, d, more); }
  G.done(into); into.userData.top = top; into.userData.R = R;
  return into;
}

const CRUST_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec3 aMid, aOut; attribute vec4 aSalt;
uniform sampler2D uLand; uniform vec3 bellFlex;
uniform float uGrow, uPop, uGone, uHard, uFloor, uLeft, uTop;   // how much has grown (0..1); the moment it is whole (1..0); s since it broke (below 0: it hasn't) and how hard; the ground then; how far what stands on the ground has crumbled
uniform vec4 uFoot; uniform float uUnit;                        // where the jelly stood (y: over the land), how it was turned; m to a unit
varying vec3 vW, vN, vP; varying vec4 vSalt; varying float vAir;
vec3 dice3(float a) { return fract(sin(a * vec3(127.1, 311.7, 74.7) + 1.7) * 4375.85) - 0.5; }
vec3 turned(vec3 p, vec3 k, float a) { float s = sin(a), c = cos(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c); }
void main() {
  float own = aSalt.y, kind = aSalt.w, bud = smoothstep(aSalt.x, aSalt.x + 0.2, uGrow); vec3 n = normal, each = dice3(own * 7.0);
  vP = position; vSalt = aSalt;
  if (kind > 1.5) {                                                // on the ground, and it stays there
    float s = sin(uFoot.w), c = cos(uFoot.w), size = bud * (1.0 - smoothstep(own * 0.5, own * 0.5 + 0.5, uLeft)); vec3 p = aMid + (position - aMid) * size;
    p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz; vW = vec3(uFoot.x, 0.0, uFoot.z) + p * uUnit;
    vW.y += texture2D(uLand, onMap(vW.xz)).r + uFoot.y;
  } else {
    bool film = kind > 0.5; float size = film ? 1.0 : bud * (1.0 + 0.16 * uPop * (0.5 + own)); vec3 transformed = film && uGone < 0.0 ? position : aMid;
    ${BEND}
    vec3 mid = (modelMatrix * vec4(transformed, 1.0)).xyz, off = film && uGone < 0.0 ? vec3(0.0) : mat3(modelMatrix) * ((position - aMid) * size); n = mat3(modelMatrix) * n;
    if (uGone >= 0.0) {
      // it has broken: every piece flies its own way, tumbles, comes down, lies there a moment and is gone
      vec3 v = normalize(mat3(modelMatrix) * aOut) * mix(0.16, 0.5, uHard) * (0.55 + 0.9 * own) + each * mix(0.16, 0.4, uHard); v.y += mix(-0.1, 0.32, uHard) * (0.4 + each.x + 0.5);
      const float G = 2.1; float y = mid.y - uFloor, fall = (v.y + sqrt(max(0.0, v.y * v.y + 2.0 * G * y))) / G, t = min(uGone, fall), a = t * (9.0 + 16.0 * own) * sign(each.y); vec3 axis = normalize(each + 0.01);
      mid += vec3(v.x, v.y - 0.5 * G * t, v.z) * t; size = film ? 0.4 * step(own, 0.5) * (1.0 - smoothstep(0.1 + 0.6 * own, 0.3 + own, uGone)) : 1.0 - smoothstep(0.65 + 0.4 * own, 0.95 + 0.5 * own, uGone);
      off = turned(off, axis, a) * size; n = turned(n, axis, a);
    }
    vW = mid + off;
  }
  vN = n; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir = hazeAt(-mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const CRUST_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uSaltA, uSaltB; uniform vec4 uCrust; uniform float uGrow, uPop, uGone, uTop, uR;   // uCrust: look.css --shore-crust-look
varying vec3 vW, vN, vP; varying vec4 vSalt; varying float vAir;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vW, v = normalize(eye), n = normalize(vN); bool film = vSalt.w > 0.5 && vSalt.w < 1.5; float off = smoothstep(0.0, 0.25, uGone);
  if (!gl_FrontFacing) { if (uGone < 0.0) discard; n = -n; }      // (the far side of it is not seen through the bell, but every side of what flies is)
  vec4 a = texture2D(uNoise, (vP.xy + vP.zx * 0.7) * 1.9 + vSalt.y), b = texture2D(uNoise, (vP.xz - vP.yy * 0.8) * 6.3 + vSalt.y * 3.0);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * max(0.0, dot(n, uMoonDir)) * 1.1; float edge = 1.0 - abs(dot(n, v)), deep = vSalt.z, alpha = 1.0;
  vec3 salt = mix(uSaltA, uSaltB, clamp(0.5 + 1.1 * (a.g - 0.5) + 0.7 * (b.b - 0.5) + 0.3 * n.y, 0.0, 1.0)), col = salt * L * uCrust.x;
  // the jelly's own light comes up between the plates, and a little way through them
  vec3 teal = uJellyColor * uEmit * (1.0 - off);
  if (vSalt.w > 1.5) col += teal * uCrust.y * 0.3 * exp(-14.0 * distance(vW, uJ));
  else col = col * (1.0 - 0.55 * deep) + teal * (uCrust.y * deep * deep + uCrust.z * (0.35 + edge * edge));
  if (vSalt.w < 0.5) col += uSaltB * L * uCrust.x * 0.45 * smoothstep(0.08, 0.3, deep) * smoothstep(0.55, 0.3, deep);   // white where a plate is broken off
  col += uSaltB * (0.3 * pow(edge, 3.0) + 0.55 * step(0.62, b.g) * pow(max(0.0, dot(reflect(-v, n), normalize(uMoonDir + v * 0.4))), 6.0)) * uMoon;
  if (film && uGone < 0.0) {
    // the film: it climbs the bell in a ragged edge, speckled at first, and leaves the face clear
    float up = vP.y / uTop, front = smoothstep(0.0, 0.16, mix(-0.3, 1.25, smoothstep(0.0, 0.85, uGrow)) - up + 0.5 * (a.r - 0.5) + 0.3 * (b.g - 0.5)), clear_ = vP.z < 0.0 ? 0.0 : smoothstep(0.98, 0.72, abs(vP.x) / uR + 0.2 * (b.g - 0.5)) * smoothstep(1.02, 0.86, up);
    alpha = uCrust.w * front * (1.0 - clear_) * (0.35 + 0.9 * smoothstep(0.35, 0.65, b.g * 0.6 + a.b * 0.4)); col = salt * L * uCrust.x * 0.9 + teal * uCrust.z * 1.4; if (alpha < 0.02) discard;
  }
  // whole: for a moment a light runs up it
  float run = vP.y / uTop - 1.4 + 1.9 * uPop; col += (uSaltB * 0.9 + teal * 0.3) * uPop * exp(-run * run * 14.0) * step(vSalt.w, 1.5);
  gl_FragColor = vec4(mix(col, hazeOf(-v), vAir), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Crust {
  constructor(root, uniforms) {
    const U = this.U = { uGrow: { value: 0 }, uPop: { value: 0 }, uGone: { value: -1 }, uHard: { value: 0 }, uFloor: { value: 0 }, uLeft: { value: 0 }, uTop: { value: 1 }, uR: { value: 1 }, uUnit: { value: 0.12 }, uFoot: { value: new THREE.Vector4() }, bellFlex: { value: { x: 0, y: 0, z: 1 } }, uCrust: { value: new THREE.Vector4(...LOOK.nums('shore-crust-look', [1.9, 0.8, 0.2, 0.55])) } };
    // (corners with normals from the start: three.js builds another shader for a shape without, and the one it needs would then be built in play)
    const m = this.mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(9, 3)), new THREE.ShaderMaterial({ name: 'shore crust', transparent: true, uniforms: { ...uniforms, ...U }, vertexShader: CRUST_VERTEX, fragmentShader: CRUST_FRAGMENT, side: THREE.DoubleSide, forceSinglePass: true }));
    m.name = 'the crust on the jelly'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 2.5; m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);   // (after its bell, before its face)
    this.dust = [LOOK.color('shore-salt-b', '#a2a9b6'), LOOK.color('shore-rim', '#aab6c6'), LOOK.color('shore-salt-a', '#4a515f')];
    this.slow = { targetId: PLAYER, status: 'slow', duration: 0, strength: 0 }; this.on = { targetId: 0, status: 'crust', more: CRUST.bug.more, slow: CRUST.bug.slower };
    this.foot = new THREE.Vector3(); this.spot = new THREE.Vector3(); this.told = false; this.clear();
    bus.on('crust_cracked', ({ targetId, pos, r }) => { const { fx } = this.run; fx.burst(pos, this.dust, 6 + Math.round(r * 90), r * 0.16, 0.42, pos.y - r); say('crust-off', pos, 0.6); });
  }
  // as if it had never been
  clear() { this.still = this.t = this.shown = this.pop = this.shaken = this.hard = this.ground = 0; this.whole = false; this.gone = -1; this.left = 1; }

  // it is whole: all at once, or because the jelly has fallen in a pocket of brine
  harden(run) {
    if (this.whole) return;
    this.whole = true; this.t = CRUST.whole; this.pop = 1; this.gone = -1; run.player.avatar?.pulse(0.25);
    say('crust-on', this.foot.clone(), 0.6);
    if (!this.told) { this.told = true; run.hud.toast(`Salt crust: the next hit does ${CRUST.softer * 100}% less. You are ${CRUST.slower * 100}% slower. Jump to shake it off.`, 3200); }
  }
  // off it comes: `hard` 1, a hit has broken it; less, it has been shaken off
  off(run, hard) {
    const p = run.player.position, { fx, cfg } = run, whole = this.whole; _p.set(p.x, p.y + cfg.height * 0.6, p.z);
    if (whole || this.t > CRUST.shows) fx.burst(_p, this.dust, whole ? 8 + Math.round(12 * hard) : 4, cfg.radius * 0.1, 0.16 + 0.4 * hard, p.y);
    if (whole) {
      this.gone = 0; this.hard = hard;
      if (hard === 1) { fx.impact(_p.setY(p.y + cfg.height * 0.6), this.dust[1], 0.035, 10); juice.feel('impact'); }
      say('crust-off', p.clone(), hard);
    }
    this.whole = false; this.t = this.still = 0;
  }
  // a hit is landing (run.js): a whole crust takes some of it, and that is the end of it
  soften(run, amount) { if (!this.whole) return amount; this.off(run, 1); return amount * (1 - CRUST.softer); }

  tick(run, dt) {
    const P = run.player, p = P.position; this.run = run; if (P.grounded && this.gone < 0) this.ground = p.y;      // (what flies off it comes down where it last stood)
    if (!out(run)) return;
    if (run.dashT > 0 || (!P.grounded && P.velocity.y > LEAP)) { if (this.t > 0) this.off(run, 0.35); this.still = 0; }
    else if (!P.grounded || flat(p.x, p.z, this.spot.x, this.spot.z) > CRUST.drift) { this.spot.copy(p); this.still = 0; }
    else { this.still += dt; this.foot.copy(p); }
    if (!this.whole) {
      this.t = this.still >= REST ? Math.max(this.still, this.t + dt) : Math.max(0, this.t - CRUST.melts * dt);
      if (this.t >= CRUST.whole) this.harden(run);
    } else {
      this.slow.duration = dt; this.slow.strength = Math.max(0, 1 - (1 - CRUST.slower) / (1 - (run.stage.wading?.(p) ? run.cfg.wade : 0))); bus.emit('status_applied', this.slow);
      if (P.speed > 0.1 && (this.shaken += dt) > 0.22) { this.shaken = 0; run.fx.burst(_p.set(p.x, p.y + run.cfg.height * 0.55, p.z), this.dust, 1, run.cfg.radius * 0.06, 0.07, p.y); }   // (a grain or two falls off it on the way)
    }
    // the bugs that wait around
    const B = CRUST.bug;
    for (const e of run.enemies.list) {
      if (e.dead || e.proxy || e.elite) continue;
      const at = e.salt ||= { x: e.pos.x, z: e.pos.z, t: 0, k: 0 };
      if (e.T.rooted || e.under || e.T.fly || !e.grounded) at.t = 0;
      else if (flat(e.pos.x, e.pos.z, at.x, at.z) > B.drift) { at.x = e.pos.x; at.z = e.pos.z; at.t = 0; }
      else if (!e.crust && (at.t += dt) >= B.whole) this.crusted(e);
      const k = e.crust ? 1 : 0.7 * smooth(B.whole * 0.35, B.whole, at.t);
      if (Math.abs(k - at.k) < 0.004) continue;
      at.k += (k - at.k) * Math.min(1, dt * (k > at.k ? 9 : 30)); const C = e.model.value.tint; C.g = (Math.floor(C.g * 256) + 0.01 + 0.97 * at.k) / 256;
    }
  }
  crusted(e) { if (e.crust || e.dead || e.proxy || e.elite) return; this.on.targetId = e.id; bus.emit('status_applied', this.on); if (e.salt) e.salt.t = 0; say('crust-on', e.pos, 0.3); }

  update(dt, { player }) {
    const { U, mesh } = this, { avatar } = player; if (!avatar) return;
    if (this.run && !out(this.run)) this.clear();        // (here, not in `tick`: that stops with the jelly)
    if (avatar !== this.avatar) { this.avatar = avatar; const g = mesh.geometry; mesh.geometry = grown(avatar.look, new THREE.BufferGeometry()); g.dispose(); U.uTop.value = mesh.geometry.userData.top; U.uR.value = mesh.geometry.userData.R; U.bellFlex.value = avatar.bend; }
    const grow = this.whole ? 1 : Math.max(0, (this.t - CRUST.shows) / (CRUST.whole - CRUST.shows)) * 0.94;
    this.shown = grow > this.shown ? Math.min(grow, this.shown + dt * 7) : Math.max(grow, this.shown - dt * 7); this.pop = Math.max(0, this.pop - dt * 2.4);
    if (this.gone >= 0 && (this.gone += dt) > GONE) this.gone = -1;
    if (this.gone >= 0) this.shown = 1; else if (this.t === 0) this.shown = 0;
    // what grew round its feet stays where it stood, and crumbles once it has gone from there
    const away = flat(player.position.x, player.position.z, this.foot.x, this.foot.z) > CRUST.drift * 1.5 || this.gone >= 0 || !this.shown;
    if (!away && this.left > 0 && this.shown < 0.3) { this.left = 0; U.uFoot.value.set(this.foot.x, 0, this.foot.z, (this.foot.x * 37 + this.foot.z * 91) % TAU); }
    else if (away && this.left < 1) this.left = Math.min(1, this.left + dt * 1.6);
    mesh.visible = this.shown > 0 || this.left < 1; if (!mesh.visible) return;
    const lean = avatar.lean.matrixWorld;
    if (this.gone < 0) { mesh.matrix.copy(lean).multiply(BELL); U.uUnit.value = lean.getMaxScaleOnAxis(); }
    U.uGrow.value = this.shown; U.uPop.value = juice.calm ? this.pop * 0.4 : this.pop; U.uGone.value = this.gone; U.uHard.value = juice.calm ? this.hard * 0.4 : this.hard; U.uFloor.value = this.ground + 0.0015; U.uLeft.value = this.left;
  }
}
const BELL = new THREE.Matrix4().makeTranslation(0, 0.56, 0);   // the bell in the jelly's frame (character.js BELL_Y)

// What the bugs' shader needs besides (enemies.js standOut): salt over the whole of one, lumpy, from the ground up. Its streaks burn through it: they are the cracks
function saltBugs(uniforms) {
  return (sh) => {
    const put = (stage, a, b) => { if (!sh[stage].includes(a)) throw new Error(`shore-crust: a bug's shader has no ${a}`); sh[stage] = sh[stage].replace(a, b); };
    Object.assign(sh.uniforms, { uSaltA: uniforms.uSaltA, uSaltB: uniforms.uSaltB });
    put('vertexShader', '#include <common>', '#include <common>\nvarying float vSalted;');
    put('vertexShader', '#include <begin_vertex>', `#include <begin_vertex>
        vSalted = 0.0;
        #ifdef USE_INSTANCING_COLOR
        vSalted = clamp((fract(instanceColor.g * 256.0) - 0.01) / 0.97, 0.0, 1.0);
        transformed += objectNormal * vSalted * 0.07 * (0.6 + sin(position.x * 9.0 + 2.0 * position.y) * sin(position.z * 8.0 + 1.0) + 0.5 * sin(position.x * 23.0) * sin(position.z * 21.0));
        #endif`);
    put('fragmentShader', '#include <common>', '#include <common>\nvarying float vSalted; uniform vec3 uSaltA, uSaltB;');
    put('fragmentShader', '#include <lights_physical_fragment>', `if (vSalted > 0.004) {
          vec3 q = vCorrupt * 3.3 + own * 5.0; float lump = 0.5 + 0.25 * (sin(q.x * 1.7 + sin(q.z * 2.3)) + sin(q.z * 1.9 + sin(q.y * 2.1 + q.x))), grit = fract(sin(dot(floor(vCorrupt * 26.0), vec3(12.99, 78.23, 37.7))) * 4375.8);
          float over = smoothstep(0.0, 0.22, vSalted * 1.25 - lump * 0.75 - 0.18 * grit) * (1.0 - smoothstep(0.25, 0.7, streak));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(uSaltA, uSaltB, 0.45 + 0.5 * lump + 0.3 * (grit - 0.5)) * 1.15, over * 0.94);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, uSaltB * (0.1 + 0.3 * soRim), over * 0.94);
        }
        #include <lights_physical_fragment>`);
  };
}

// --- the skins. aAt: which one, a number of the piece's own, m from the skin's rim, m from the piece's edge; aMid: the piece's middle (x, z), how far that is from the rim
function skins(thins, random) {
  const G = shell([['aAt', 4], ['aMid', 3]]);
  thins.forEach((s, i) => {
    const from = (x, z) => s.edge(Math.atan2(z - s.z, x - s.x)) - flat(x, z, s.x, s.z), rim = Array.from({ length: 30 }, (_, k) => { const a = k / 30 * TAU, r = s.edge(a) * 1.06; return [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r]; }), mids = [];
    for (let t = 0; t < 1400; t++) { const x = s.x + (random() * 2 - 1) * s.r * 1.3, z = s.z + (random() * 2 - 1) * s.r * 1.3; const big = 0.011 + 0.034 * random() ** 1.4; if (from(x, z) > 0.004 && mids.every((m) => flat(m[0], m[1], x, z) > big + m[2])) mids.push([x, z, big]); }
    for (const [x, z, big] of mids) {
      let cell = rim;      // cut down to what lies nearer to this middle than to any other
      for (const [a, b, wide] of mids) if (a !== x || b !== z) { const u = a - x, v = b - z, c = (a * a + b * b - x * x - z * z + big * big - wide * wide) / 2, side = (p) => c - p[0] * u - p[1] * v, next = []; cell.forEach((p, k) => { const q = cell[(k + 1) % cell.length], d = side(p), e = side(q); if (d >= 0) next.push(p); if (d * e < 0) next.push([p[0] + (q[0] - p[0]) * d / (d - e), p[1] + (q[1] - p[1]) * d / (d - e)]); }); cell = next; }
      if (cell.length < 3) continue;
      const own = random(), at = (p, edge) => [i, own, from(p[0], p[1]), edge], mid = [x, z, from(x, z)], near = Math.min(...cell.map((p, k) => { const q = cell[(k + 1) % cell.length], l = flat(...p, ...q) || 1; return Math.abs((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])) / l; }));
      // no edge is straight: each breaks to one side and the other, and the piece beyond breaks with it
      cell = cell.flatMap((p, k) => { const q = cell[(k + 1) % cell.length], l = flat(...p, ...q), way = p[0] < q[0] ? 1 : -1, bent = (t, turn) => { const o = 0.13 * way * Math.sin((p[0] + q[0]) * 2300 + (p[1] + q[1]) * 1700 + (way > 0 ? t : 1 - t) * turn); return [p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) * o, p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) * o]; }; return l < 0.012 ? [p] : l < 0.03 ? [p, bent(0.5, 5)] : [p, bent(0.3, 9), bent(0.7, 9)]; });
      cell.forEach((p, k) => { const q = cell[(k + 1) % cell.length]; G.face([x, s.top, z], [q[0], s.top, q[1]], [p[0], s.top, p[1]], { aAt: [at([x, z], near), at(q, 0), at(p, 0)], aMid: mid }); });
    }
  });
  return G.done(new THREE.BufferGeometry());
}
const THIN_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aAt; attribute vec3 aMid;
uniform vec4 uThin[${MOST}], uFrom[${MOST}];   // each skin: how far it has given (0..1), how much has grown back (1 whole), s since it broke, its size; where it first gave (x, z) and its middle
varying vec3 vW, vN; varying vec4 vAt; flat varying vec4 vThin, vFrom; varying float vShow, vAir;
void main() {
  int i = int(aAt.x + 0.5); vThin = uThin[i]; vFrom = uFrom[i]; vAt = aAt; vW = position; vN = vec3(0.0, 1.0, 0.0); vShow = 1.0;
  float own = aAt.y, t = vThin.z; vec3 off = position - vec3(aMid.x, position.y, aMid.y);
  vW.y += 0.012 * vThin.x * smoothstep(0.0, 0.6 * vThin.w, vAt.z) * step(1.0, vThin.y);        // the swell under it: it bulges
  if (vThin.y < 1.0) {
    // broken. What was under it goes first, the pieces tip and slide under; round the rim some are left leaning, till it grows back over them
    float stays = step(aMid.z, 0.3 * vThin.w) * step(own, 0.6), go = smoothstep(0.0, 0.3, t - distance(aMid.xy, vFrom.xy) * 1.1), a = own * 40.0, back = smoothstep(0.0, 0.12, vThin.y);
    vec2 way = normalize(mix(vec2(cos(a), sin(a)), (vFrom.zw - aMid.xy) / (distance(vFrom.zw, aMid.xy) + 1e-4), 0.6 * stays + 0.2)); float tip = go * mix(0.35 + 0.5 * own, 0.3, stays) * (1.0 - back);
    if (stays < 0.5 && t > 1.9) { go = 0.0; tip = 0.0; }           // (what grows back is drawn on the same pieces, lying flat again)
    off.y -= dot(off.xz, way) * tan(tip); vN = normalize(vec3(way.x * tip, 1.0, way.y * tip));
    vW = vec3(aMid.x, position.y, aMid.y) + off; vW.y -= stays > 0.5 ? 0.004 * tip : go * (0.006 + 0.03 * smoothstep(0.15, 1.6, t));
    vShow = stays > 0.5 ? smoothstep(-1.0, -0.1, vThin.y) : t > 1.9 ? 0.0 : 1.0 - smoothstep(0.5 + 0.6 * own, 1.1 + 0.7 * own, t);
  }
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const THIN_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
${SALT}
uniform sampler2D uLand; uniform vec3 uSaltA, uSaltB, uBrine, uSwellLit; uniform vec4 uGlass;   // uGlass: look.css --shore-thin
varying vec3 vW, vN; varying vec4 vAt; flat varying vec4 vThin, vFrom; varying float vShow, vAir;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// hairlines out from a point: each bends its own way and ends where it likes
float star(vec2 q, float many, float reach, float seed, float wide, float px) {
  float r = length(q), a = atan(q.y, q.x) / 6.2831853 * many + seed + 0.9 * (texture2D(uNoise, vec2(r * 4.0 + seed, seed * 3.1)).g - 0.5) + 0.12 * (texture2D(uNoise, q * 7.0 + seed).g - 0.5), ray = floor(a + 0.5), l = reach * (0.45 + 0.55 * dice(vec2(mod(ray, many), seed)));
  return smoothstep(wide + px, wide * 0.4, abs(a - ray) * 6.2831853 / many * r) * smoothstep(l, l * 0.7, r) * min(1.0, (wide + 0.25 * px) / (0.5 * px + 1e-5));
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; vec3 eye = cameraPosition - vW, v = normalize(eye); float far = length(eye), px = max(length(dFdx(vW)), length(dFdy(vW)));
  vec4 a = texture2D(uNoise, p * 1.7 + vAt.x * 0.31), b = texture2D(uNoise, p * 7.1), c = texture2D(uNoise, p * 21.0); float size = vThin.w, load = vThin.x, in_ = vAt.z;
  const float e = ${f(0.5 / 176)}; vec2 m = p * ${f(1 / (2 * HALF))} + 0.5; float bed = (texture2D(uLand, m + vec2(e, e)).r + texture2D(uLand, m + vec2(-e, e)).r + texture2D(uLand, m + vec2(e, -e)).r + texture2D(uLand, m - vec2(e, e)).r) * 0.25, deep = vW.y - bed;
  // where it lies on the rim it is thick and white, further in clear and dark
  float there = smoothstep(0.0, 0.004, deep + 0.004 * (b.g - 0.5) + 0.003 * (c.g - 0.5)) * smoothstep(-0.006, 0.002, in_ + 0.02 * (b.a - 0.5)), white = smoothstep(0.02, 0.0, deep + 0.012 * (b.g - 0.5) + 0.01 * (a.g - 0.5)), alpha = uGlass.x, thin = 0.0;
  alpha = mix(alpha, uGlass.w, awakeAt(p));       // (what lives in the brine shows through it)
  if (vThin.y < 1.0 && vShow < 0.5) {
    // growing back, from the rim in: feathers of it, clear, with a white edge that is still wet
    float to = vThin.y * size * 1.15, ragged = 0.32 * size * (b.g - 0.5) + 0.3 * size * (a.g - 0.5), on = to - in_ + ragged * smoothstep(0.0, 0.1, vThin.y); if (on < 0.0 || vThin.y <= 0.0) discard;
    thin = 1.0 - vThin.y; there *= smoothstep(0.0, 0.006, on); white = max(white, 0.75 * smoothstep(0.016, 0.0, on)); alpha *= 0.55 + 0.45 * vThin.y;
  } else alpha *= vShow;
  vec3 n = normalize(vN + vec3(b.g - 0.5, 0.0, b.a - 0.5) * 0.09 + vec3(c.g - 0.5, 0.0, c.b - 0.5) * 0.05), r = reflect(-v, n); r.y = abs(r.y);
  vec3 j = uJ + vec3(0.0, 0.05, 0.0) - vW; float near = dot(j, j); vec3 light = uSky * 0.6 + uMoon * max(0.0, dot(n, uMoonDir)) * 0.9 + uJellyColor * uJellyLight * 1.2 / (near + 0.008);
  vec3 col = mix(uBrine * (0.55 + 0.5 * a.r), uSaltA * 0.55, 0.35 * smoothstep(0.4, 0.75, a.g * 0.6 + b.r * 0.4)) * light;
  // old air is frozen under it: strings of small flat bubbles, a little way down
  vec2 under = p - v.xz / max(0.35, v.y) * 0.007;
  for (int i = 0; i < 2; i++) { float cell = i == 0 ? 0.0135 : 0.0075; vec2 g = floor(under / cell), q = fract(under / cell) - 0.5; float own = dice(g + vAt.x * 7.0), w = 0.12 + 0.24 * dice(g + 3.0), d = length(q - 0.4 * (vec2(dice(g + 11.0), dice(g + 23.0)) - 0.5)), s = px / cell, on = step(0.66, own) * smoothstep(0.5, 0.64, texture2D(uNoise, under * 2.6 + 0.37).g); col += uSaltB * light * on * uGlass.z * (smoothstep(w + s, w, d) * 0.35 + smoothstep(0.08 + s, 0.02, abs(d - w)) * 0.65) * (1.0 - white) * min(1.0, 1.3 * w / s); }
  // the tide coming up under it: cold light from below, and bubbles in a rush, growing as they rise
  if (load > 0.0 && vThin.y >= 1.0) {
    float rush = 0.0; for (int i = 0; i < 3; i++) { float cell = 0.03 - 0.007 * float(i); vec2 g = floor(under / cell + float(i) * 3.7), q = fract(under / cell + float(i) * 3.7) - 0.5; float own = dice(g + 5.0 * float(i)), u = fract(uT * (1.6 + own) + own * 9.0), d = length(q - 0.4 * (vec2(dice(g + 11.0), dice(g + 23.0)) - 0.5)), w = 0.06 + 0.26 * u; rush += (smoothstep(w, w * 0.7, d) * 0.4 + smoothstep(0.09, 0.02, abs(d - w))) * smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.8, u) * step(1.0 - load, dice(g + 41.0)); }
    col += uSwellLit * uEmit * load * (0.05 + 0.1 * load + 0.24 * rush) * (1.0 - 0.6 * white);
  }
  // a few old hairlines in it, and the new ones: from under the feet first, then along the edges it will break by
  vec2 w1 = vFrom.zw + size * 0.5 * vec2(sin(vAt.x * 2.4), cos(vAt.x * 2.4)), w2 = vFrom.zw - size * 0.42 * vec2(sin(vAt.x * 2.4 + 0.9), cos(vAt.x * 2.4 + 0.9));
  float old = max(star(p - w1, 7.0, size * 0.55, vAt.x + 0.2, 0.0004, px), star(p - w2, 5.0, size * 0.4, vAt.x + 3.7, 0.0004, px)), reach = size * 2.2 * load, fresh_ = 0.0;
  if (load > 0.02) { float d = distance(p, vFrom.xy); fresh_ = max(star(p - vFrom.xy, 9.0, reach * 1.2, vAt.x + 9.1, 0.0007, px), smoothstep(0.0006 + px * 0.6, 0.0001, vAt.w) * smoothstep(reach, reach * 0.6, d + 0.05 * (b.g - 0.5)) * smoothstep(0.12, 0.4, load) * (0.2 + 0.8 * smoothstep(0.4, 0.6, b.r + 0.6 * load - 0.3))); }
  col = mix(col, uSaltB * light * 1.25, max(old * 0.5, fresh_ * 0.95) * (1.0 - thin));
  col = mix(col, uSaltB * light * (0.6 + 0.5 * c.g), white * 0.85);
  // glassier than any plate, and duller than brine
  float glance = 0.12 + 0.88 * pow(1.0 - max(0.0, dot(n, v)), 3.0); col += skyAt(r) * glance * uGlass.y * (1.0 - 0.7 * white) + uSaltB * uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 90.0) * 0.5;
  float miss = length(j - r * max(0.0, dot(j, r))); col += uJellyColor * exp(-miss * 26.0) * 0.16 * (0.4 + glance);
  col = mix(col, mistLit(vec3(0.0)), mistAt(vW, 0.0, texture2D(uGlowMap, m).a));
  float a_ = there * mix(alpha, 1.0, white * 0.6); if (a_ < 0.01) discard;
  gl_FragColor = vec4(mix(col, hazeOf(-v), vAir), a_);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Thins {
  constructor({ root, land, uniforms, seed, awakeAt }, crust) {
    this.crust = crust; this.land = land; this.awakeAt = awakeAt;
    const alive = (p) => (land.springs || []).some((q) => flat(p.x, p.z, q.x, q.z) < q.r + p.r * 1.4);      // (nothing grows over a living spring)
    this.list = land.thins.filter((p) => !alive(p)).map((p) => ({ ...p, top: p.y - 0.002, whole: true, laid: false, load: 0, seen: 0, told: 0, back: 1, since: 0, from: new THREE.Vector3(p.x, p.y, p.z) }));
    this.solids = []; if (!this.list.length) return;
    const V = (v) => Array.from({ length: MOST }, v), U = this.U = { uThin: { value: V(() => new THREE.Vector4(0, 1, 0, 1)) }, uFrom: { value: V(() => new THREE.Vector4()) }, uGlass: { value: new THREE.Vector4(...LOOK.nums('shore-thin', [0.88, 0.8, 0.45, 0.6])) } };
    const m = this.mesh = new THREE.Mesh(skins(this.list, rng(seed + 97)), new THREE.ShaderMaterial({ name: 'shore thin salt', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...uniforms, ...U }, vertexShader: THIN_VERTEX, fragmentShader: THIN_FRAGMENT }));
    m.name = 'thin salt'; m.frustumCulled = false; m.renderOrder = -1; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);   // (after the brine, before any Warning: it hides none)
    // what the jelly stands on: a flat sheet no one sees
    const none = new THREE.MeshBasicMaterial({ visible: false });
    for (const s of this.list) {
      const at = [0, 0, 0], ix = []; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, r = s.edge(a) * 1.02; at.push(Math.cos(a) * r, 0, Math.sin(a) * r); ix.push(0, 1 + (k + 1) % 24, 1 + k); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
      const o = s.solid = new THREE.Mesh(g, none); o.name = 'thin salt'; o.position.set(s.x, s.top, s.z); o.userData.noCollide = o.userData.noCameraFade = true; root.add(o); this.solids.push(o);
    }
    this.beat = 0; this.heavy = THIN.heavy * (corruption.on ? LOOK.num('jungle-corrupt-size', 1) : 1);
    // (`thrown`: the tide has just thrown the jelly, and where that comes down is not its doing: shore-tide.js)
    bus.on('land', ({ pos, drop }) => { if (!this.thrown && drop > THIN.lands) this.fell = this.list.find((s) => s.whole && !s.load && this.holds(s, pos)); this.thrown = false; });
  }
  holds(s, p) { const d = flat(p.x, p.z, s.x, s.z); return d < s.r * 1.4 && d < s.edge(Math.atan2(p.z - s.z, p.x - s.x)); }
  // whole, it carries whoever comes: the jelly on its sheet, the bugs because the ground they crawl on (bug-crawl.js `over`) is that much higher there
  lay(s, crawl, on) {
    s.laid = on; s.solid.visible = on; if (!crawl) return;
    const step = 2 * crawl.half / (crawl.n - 1), q = Math.ceil(s.r * 1.4 / step), i0 = Math.round((s.x + crawl.half) / step), j0 = Math.round((s.z + crawl.half) / step);
    for (let j = j0 - q; j <= j0 + q; j++) for (let i = i0 - q; i <= i0 + q; i++) { _p.set(i * step - crawl.half, 0, j * step - crawl.half); if (this.holds(s, _p)) crawl.over[j * crawl.n + i] = on ? Math.max(0, s.top - this.land.at(_p.x, _p.z)) : 0; }
  }

  tick(run, dt) {
    const { crawl, list } = run.enemies, P = run.player.position, { fell } = this, beat = (this.beat -= dt) <= 0; this.fell = null; if (beat) this.beat = 0.1;
    const bugs = beat ? list.filter((e) => !e.dead && !e.proxy && !e.under && !e.T.fly) : [];
    for (const s of this.list) {
      const wet = (p) => p.y < s.top - 0.008 && this.holds(s, p);
      if (!s.whole) {
        this.mend(s, run, dt); if (!beat) continue;
        if (wet(P)) bus.emit('status_applied', { targetId: PLAYER, status: 'slow', strength: THIN.slow, duration: 0.25 });
        for (const e of bugs) if (wet(e.pos)) bus.emit('status_applied', { targetId: e.id, status: 'wade', more: THIN.stuck, duration: 0.25 });
        continue;
      }
      if (!s.laid) this.lay(s, crawl, true);       // (from the first moment of play on, so the bugs' map of the floor, made before, leads them over it: bug-nav.js)
      if (this.awakeAt(s.x, s.z) > 0.5) { this.break(s, run, s.from.set(s.x, s.top, s.z)); continue; }      // the river has come, and it melts from under
      if (run.phase !== 'explore') continue;      // (in a Boss fight it carries anyone)
      // swimming on to it, it creaks: it holds, but only just
      const on = Math.abs(P.y - s.top) < 0.02 && this.holds(s, P); if (on && !s.on) say('thin-crack', P.clone(), 0.3); s.on = on;
      if (s === fell) {
        this.break(s, run, P); juice.feel('impact');
        bus.emit('damage_taken', { targetId: PLAYER, amount: THIN.hurt, source: 'thin-salt', at: new THREE.Vector3(s.x, s.top - 0.03, s.z) });
      } else if (!s.load) { const e = bugs.find((e) => e.r > this.heavy && e.grounded && Math.abs(e.pos.y - s.top) < 0.03 && flat(e.pos.x, e.pos.z, s.x, s.z) < s.r * 0.6); if (e) this.break(s, run, e.pos); }
    }
  }
  break(s, run, at) {
    const { fx, enemies } = run;
    s.whole = false; s.load = 1; s.back = s.since = 0; s.from.copy(at); this.lay(s, enemies.crawl, false);
    for (const e of enemies.list) if (!e.dead && !e.under && e.grounded && this.holds(s, e.pos)) if (!e.proxy) e.grounded = false;   // (it falls in, as anything does)
    _p.set(at.x, s.top + 0.005, at.z); fx.burst(_p, this.crust.dust, 14, 0.0055, 0.42, s.top - 0.02);
    this.shore?.ripples.push(at.x, at.z, 0.07, 1.6); say('thin-break', s.from.clone(), Math.min(1, 0.5 + s.r * 2));
  }
  mend(s, run, dt) {
    s.since += dt; s.load = Math.max(0, s.load - dt);
    if (this.awakeAt(s.x, s.z) > 0.5) { s.back = Math.max(-1, s.back - dt / 5); return; }       // the river has come: what little had grown goes again, and then (below 0) what was left leaning in it, for good
    if (s.since < STILL || this.holds(s, run.player.position) || run.enemies.list.some((e) => !e.dead && !e.proxy && !e.T.fly && this.holds(s, e.pos))) return;   // (it never closes over anyone)
    if ((s.back += dt / (THIN.back - STILL)) >= 1) this.heal(s);
  }
  heal(s) { s.whole = true; s.back = 1; s.load = s.seen = s.told = s.since = 0; }
  sleep() { this.list.forEach((s) => this.heal(s)); this.thrown = false; this.fell = null; }

  update(dt, { shore }) {
    this.shore = shore;
    this.list.forEach((s, i) => { s.seen += (s.load - s.seen) * Math.min(1, dt * 16); this.U.uThin.value[i].set(s.seen, s.back, s.since, s.r); this.U.uFrom.value[i].set(s.from.x, s.from.z, s.x, s.z); });
  }
}

export function buildCrust(ctx) {
  corruption.salt = saltBugs(ctx.uniforms);
  const crust = new Crust(ctx.root, ctx.uniforms), thins = new Thins(ctx, crust), tide = new Tide(ctx, thins);
  return {
    crust, thins, tide, solids: thins.solids,
    tick(run, dt) { crust.tick(run, dt); thins.tick(run, dt); tide.tick(run, dt); },
    soften: (run, amount) => crust.soften(run, amount),
    update(dt, view) { crust.update(dt, view); thins.update(dt, view); tide.update(); },
    reset() { crust.clear(); },
    sleep() { crust.clear(); crust.told = false; thins.sleep(); tide.clear(); },
  };
}
