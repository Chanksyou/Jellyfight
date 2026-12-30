// What lives under the Paleshore's salt. The shore is a skin of salt over water that is still there, and that water is lived in. A part as shore.js `PARTS` has it.
//
//   Shoals   small fish in every pool of old brine and under the clear salt, 1.5 to 4 cm long and seen from above, seven to thirty together with one mind: they hang, turn as one (it runs
//            through them, and each rolls a pale side to the moon as it comes round), go slowly about their pool, draw off from the jelly, burst apart from what wades in and close up again.
//            Now and then one jumps, sooner with something small flying over the water
//   Motes    a loose string of small soft lights in the cracks between the plates, on its way from one pool to the next: it comes from outside the picture, hesitates where cracks meet and
//            chooses, goes along with the jelly for a while, round both sides of the plate it is on, gathers under a jelly that keeps still, and pours away from one that lands
//
// The cracks as a net of ways (`crackNet`) are worked out once, from the same plates and the same wander the ground's shader draws them by (shore-salt.js). The living springs' own water is
// left to what lives there (shore-pools.js, shore-reef.js), and nothing of it is drawn on the Stillclaw's pan. The lights are dim, separate and never cold: a cold light in the cracks is the tide, and they put themselves out before it.
//
// Costs: one draw of flat cards, two triangles each (a fish, its shade, a light), 350 triangles at the most; nothing allocated a frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { upload } from './batch.js';
import { CELL, HALF, N, PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { GRID, plateAt, platesNear } from './shore-land.js';
import { CRACK, SALT, wander } from './shore-salt.js';
import { SKY } from './shore-horizon.js';
import { BED, RAFT } from './shore-water.js';

const TAU = Math.PI * 2, FISH = 72, MOTES = 28, LEGS = 40;      // how many there are at the most; LEGS: how many cracks back the way they came is known
const STEP = 0.012;                                             // m from one known point of a crack to the next
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mid = (i) => (i + 0.5) * CELL - HALF, ease = (dt, k) => 1 - Math.exp(-dt * k);
const turn = (a, b) => { const d = (b - a) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };
const say = (what, x, y, z, hard) => bus.emit('shore_sound', { what, pos: new THREE.Vector3(x, y, z), hard });

// --- how they look. One card each. aAt: where, and half its length (a light: how far its glow reaches). aGo: which way, up or down, how far it has rolled, where its tail is in its beat.
// aIs: how it bends, how much its tail beats, what it is (0 a fish's shade, 1 a fish, 2 a light), a number of its own. aIn: how high the water over it stands (-9: none), how much of it is there, how much salt lies over it, its kind
const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
${SALT}
attribute vec4 aAt, aGo, aIs, aIn;
varying vec3 vW; varying vec2 vC; flat varying vec4 vGo, vIs, vIn; flat varying vec3 vWay; varying vec2 vAir;
void main() {
  float s = sin(aGo.x), c = cos(aGo.x), n = cos(aGo.y); vec3 go = vec3(s * n, sin(aGo.y), c * n), side = vec3(c, 0.0, -s);
  bool light = aIs.z > 1.5; vC = light ? position.xy : position.xy * vec2(1.28, 0.66);
  vW = aAt.xyz + (go * vC.x + side * vC.y) * aAt.w * step(0.004, aIn.y);
  vGo = aGo; vIs = aIs; vIn = aIn; vWay = vec3(s, c, aAt.w); vAir = vec2(0.0, awakeAt(aAt.xz));
  // (what lies on the ground is drawn a little nearer than it is, so the ground's own unevenness doesn't cut it)
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir.x = hazeAt(-mvPosition.z); mvPosition.xyz *= 1.0 - (light ? 0.02 : aIs.z < 0.5 ? 0.008 : 0.0) / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${RIPPLE}
${SKY}
${SALT}
${RAFT}
uniform sampler2D uLand;
${BED}
${CRACK}
uniform vec3 uBrine, uBack[3], uFlank[3], uMote[2]; uniform vec4 uSeen;      // uSeen: look.css --shore-under
varying vec3 vW; varying vec2 vC; flat varying vec4 vGo, vIs, vIn; flat varying vec3 vWay; varying vec2 vAir;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far; float look = max(0.25, v.y), px = max(length(dFdx(vW)), length(dFdy(vW)));
  // the water over it: seen through where this line of sight goes in, and bent there by the waves
  float over = 1.0, under = vIn.x > -8.0 ? vIn.x - vW.y : 0.0, wet = step(0.0005, under), through = 1.0, raft = 0.0; vec2 top = vW.xz + v.xz / look * max(0.0, under), bent = vec2(0.0);
  if (wet > 0.5) {
    vec4 c = texture2D(uNoise, top * 9.1); vec3 wave = rippleAt(top); float stain = smoothstep(0.2, 0.6, texture2D(uKind, onMap(top)).b);
    bent = (wave.xy * 0.9 + (texture2D(uNoise, top * 2.1 + uT * vec2(0.021, -0.017)).rg - 0.5) * 0.7) * (under + 0.004);
    through = exp(-under / look * mix(mix(uSeen.x, uSeen.x * 0.5, vAir.y), 75.0, stain)) * (0.82 - 0.6 * pow(1.0 - look, 3.0)); raft = raftAt(top, 0.02, min(1.0, length(wave.xy) * 1.3), c) * (1.0 - vAir.y) * (0.6 + 0.35 * c.r);
    over = smoothstep(0.0015, 0.006, vIn.x - bedAt(top + bent));      // (nothing in the water shows past its edge)
  }
  float cover = 0.0; vec3 col = vec3(0.0);
  if (vIs.z > 1.5) {
    // a light: a small soft body, drawn out a little behind it. Down in a crack it fills that, and touches the salt on either side; where there is none it only glimmers through
    vec2 q = vC; q.x *= q.x > 0.0 ? 1.35 : 0.8; q.y *= 1.35; float r = length(q); if (r > 1.0) discard;
    float glow = pow(1.0 - r, 2.6), core = smoothstep(0.2 + px / vWay.z, 0.03, r); vec3 crack = wet > 0.5 ? vec3(0.8, 0.3, 1.0) : crackAt(vW.xz, px * 0.6);
    float much = (core * mix(max(0.3, crack.z), crack.x, 0.5) + glow * max(0.16, crack.x * 0.8 + crack.y * 0.5)) * through * vIn.y * (1.0 - raft); if (much < 0.003) discard;
    col = mix(uMote[0], uMote[1], vIs.w) * uSeen.w * uEmit * much; cover = min(1.0, much * 0.85);
  } else {
    // --- a fish from above. u: along it, -1 where its tail goes in two .. 1 its nose; w: across, from a back that bends as it turns and beats toward its tail
    vec2 off = bent / vWay.z, q = vC + vec2(off.x * vWay.x + off.y * vWay.y, off.x * vWay.y - off.y * vWay.x);
    float u = q.x, late = clamp((0.75 - u) * 0.57, 0.0, 1.0), w = q.y - vIs.x * (u * u - 0.25) - vIs.y * late * sqrt(late) * sin(vGo.w - late * 2.6), roll = vGo.z, soft = px / vWay.z * 0.9 + 0.035 + under * 1.1 + 0.16 * vIn.z, shade = 1.0 - step(0.5, vIs.z); soft += 0.13 * shade;
    float plump = 0.2 + 0.05 * abs(sin(roll)), half_ = u > 0.3 ? plump * sqrt(max(0.0, 1.0 - pow((u - 0.3) / 0.68, 2.4))) : mix(0.03, plump, smoothstep(-0.8, 0.3, u)), a = abs(w);
    float body = smoothstep(soft, -soft * 0.6, a - half_) * smoothstep(-0.8 - soft, -0.8 + soft, u) * smoothstep(0.99 + soft * 0.3, 0.9 - soft * 0.3, u), fan = clamp((-0.6 - u) / 0.5, 0.0, 1.0);
    float tail = smoothstep(soft, -soft, a - (0.025 + 0.19 * fan)) * smoothstep(-soft, soft, a - 0.2 * smoothstep(-0.86, -1.1, u) + 0.04) * smoothstep(-0.58, -0.68, u) * smoothstep(-1.12 - soft, -1.12 + soft, u);
    // (its breast fins, swept back, spread wide when it hangs)
    float open_ = 1.0 - smoothstep(0.03, 0.12, vIs.y); vec2 f = vec2(u - 0.2 + 0.55 * (a - half_), a - 0.2 - 0.07 * open_); float fin = smoothstep(1.0 + soft * 6.0, 1.0 - soft * 6.0, length(f / vec2(0.085, 0.06 + 0.06 * open_)));
    float shape = max(body, max(tail * 0.6, fin * 0.42)); shape *= over; if (shape < 0.01) discard;
    if (shade > 0.5) cover = shape * uSeen.y * through * vIn.y * (1.0 - raft);
    else {
      int k = int(vIn.w + 0.5); vec3 side = vec3(vWay.y, 0.0, -vWay.x); float e = clamp(w / max(half_, 0.02), -1.0, 1.0), on = asin(e) + roll, flank = smoothstep(0.62, 1.12, abs(on)) * step(0.5, body + 0.5), sgn = sign(on);
      vec3 n = normalize(side * e + vec3(0.0, sqrt(max(0.05, 1.0 - e * e)), 0.0)); vec3 j = uJ + vec3(0.0, 0.05, 0.0) - vW; float dj = dot(j, j);
      vec3 light = mix(uUnder, uSky, 0.5 + 0.5 * n.y) * uNight + uMoon * (0.25 + 0.75 * max(0.0, dot(n, uMoonDir))) + uJellyColor * uJellyLight * 1.1 / (dj + 0.014);
      // dark down its back, paler along its sides, a line of its own between; its eye
      vec3 skin = mix(uBack[k], uFlank[k], flank); skin *= 1.0 - 0.3 * smoothstep(0.3, 0.05, abs(on)) * smoothstep(-0.75, -0.3, u); skin = mix(skin, uFlank[k] * 1.1, 0.5 * smoothstep(0.2, 0.05, abs(abs(on) - 0.62)) * smoothstep(-0.7, -0.4, u) * smoothstep(0.7, 0.45, u));
      skin *= 1.0 - 0.75 * smoothstep(0.075, 0.04, length(vec2(u - 0.7, (abs(on) - 0.95) * 0.16))); skin = mix(skin, uFlank[k] * 0.8, 1.0 - body);
      // a side turned up throws the moon back for a moment
      vec3 plate = normalize(side * cos(roll) + vec3(0.0, sin(roll), 0.0)) * sgn; float flash = flank * (pow(max(0.0, dot(plate, normalize(v + uMoonDir))), 9.0) * 1.3 + 0.5 * smoothstep(0.25, 0.8, sgn * roll)) * body * (0.7 + 0.3 * sin(u * 34.0 + vIs.w * 20.0));
      col = skin * light + uFlank[k] * uMoon * flash * uSeen.z;
      col = mix(col, uBrine * light * 0.8, wet * (1.0 - through) * 0.6); cover = shape * vIn.y * mix(1.0, sqrt(through), wet) * (1.0 - raft) * (1.0 - 0.5 * vIn.z);
    }
    float fog = clamp(mistAt(vW, 0.0, texture2D(uGlowMap, onMap(vW.xz)).a), 0.0, 1.0); cover *= 1.0 - 0.8 * fog;
    col = mix(col, hazeOf(-v), vAir.x) * (1.0 - shade); if (cover < 0.004) discard;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vIs.z > 1.5 ? vec4(gl_FragColor.rgb * (1.0 - vAir.x), cover * 0.6) : vec4(gl_FragColor.rgb * cover, cover);
}`;

// how much water stands at a spot of a pool at height y, as the brine is drawn there: its shader evens the ground out over the squares (shore-water.js `bedAt`), and on a steep bank that is up to 3 cm from where the ground itself comes up
const EVEN = 0.55 * CELL, waterAt = ({ at }, y, x, z) => y - Math.max(at(x, z), (at(x + EVEN, z + EVEN) + at(x - EVEN, z + EVEN) + at(x + EVEN, z - EVEN) + at(x - EVEN, z - EVEN)) / 4);
// --- the pools: { y, spots: [[x, z, how deep, how far in from the bank], ...] (where there is room to swim), room (how many), thin (whether clear salt lies over it: the land's own thin), long (how long its fish are, m), kind, many }
function poolsOf(land, stain, random) {
  const { W } = land, seen = new Uint8Array(N * N), out = [];
  for (let k0 = 0; k0 < N * N; k0++) {
    if (seen[k0] || W[k0] < -1) continue; const from = [k0], y = W[k0]; seen[k0] = 1;
    for (let q = 0; q < from.length; q++) for (const d of [1, -1, N, -N]) { const k = from[q] + d; if (!seen[k] && Math.abs(W[k] - y) < 1e-5) { seen[k] = 1; from.push(k); } }
    const at = from.map((k) => { const x = mid(k % N), z = mid((k / N) | 0); return [x, z, waterAt(land, y, x, z), Math.min(0.12, -land.shore(x, z))]; }), thin = land.thins.find((t) => at.some(([x, z]) => Math.hypot(x - t.x, z - t.z) < 0.04)), spots = at.filter((p) => p[2] > (thin ? 0.012 : 0.0145));
    if (spots.length < (thin ? 3 : 5) || at.filter(([x, z]) => land.springAt(x, z) > 0.35).length > at.length * 0.25 || land.springs.some((s) => at.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 0.08)) || stain(spots[0][0], spots[0][1]) > 0.35) continue;
    const big = smooth(8, 90, spots.length), herds = thin ? 1 : spots.length > 130 ? 3 : spots.length > 70 ? 2 : 1;      // (a wide one has two shoals or three, each with a stretch of its own)
    for (let h = 0; h < herds; h++) { const own = herds > 1 ? spots.filter((p) => p[0] * 0.8 + p[1] * 0.6 >= part(spots, h / herds) && p[0] * 0.8 + p[1] * 0.6 <= part(spots, (h + 1) / herds)) : spots; out.push({ y, spots: own, room: own.length, thin, kind: thin ? 1 : Math.floor(random() * 3), long: thin ? 0.026 : 0.031 + 0.005 * big * random(), many: thin ? 7 : Math.round(clamp(7 + own.length * 0.35 - 6 * big * random(), 8, 28)), own: random() }); }
  }
  return out;
}
const part = (spots, u) => { const all = spots.map((p) => p[0] * 0.8 + p[1] * 0.6).sort((a, b) => a - b); return all[Math.min(all.length - 1, Math.floor(u * all.length))]; };

class Shoals {
  constructor({ land, stain, seed, livelyAt }) {
    this.land = land; this.livelyAt = livelyAt; const R = this.random = rng(seed + 611); this.pools = poolsOf(land, stain, R);
    this.free = Array.from({ length: FISH }, () => ({ x: 0, z: 0, y: 0, a: 0, w: 0, v: 0, roll: 0, bend: 0, beat: 0, amp: 0, su: 0, sw: 0, deep: 0, ref: 0, own: 0, size: 1, fright: 0, fx: 0, fz: 0, show: 0, flip: 0, side: 1, air: -1, ax: 0, az: 0, up: 0 }));
    for (const s of this.pools) Object.assign(s, { on: false, fish: [], x: 0, z: 0, a: 0, frame: 0, pace: 0, want: 0, gx: 0, gz: 0, t: 0, wave: 9, wx: 0, wz: 0, tight: 0, hid: 0, press: 0, clear: 0, burst: 0, jump: 0, flip: 0, over: 0, thinned: 1 });
    this.slow = 0; this.told = 0; this.fresh = 1; this.jumps = 0;
    bus.on('land', ({ pos, drop }) => { if (drop > 0.03) for (const s of this.pools) if (s.on) { const d = Math.hypot(pos.x - s.x, pos.z - s.z); if (d < 0.6) this.startle(s, pos.x, pos.z, d < 0.26 ? 1 : 0.45); } });
  }
  depth(s, x, z) { return waterAt(this.land, s.y, x, z); }
  // how far the nearest bit of a pool is from a point
  off(s, x, z) { let d = 9; for (const p of s.spots) d = Math.min(d, (p[0] - x) ** 2 + (p[1] - z) ** 2); return Math.sqrt(d); }
  seen(s, view) { for (const p of s.spots) if (view.sees(p[0], s.y, p[1], 0.06)) return true; return false; }
  // the shoal of a pool that is about to come into the picture takes its place
  fill(s, view) {
    const { random: R } = this, many = Math.min(this.free.length, Math.max(thinMin(s), Math.round(s.many * this.livelyAt(s.spots[0][0], s.spots[0][1]) * (view.low ? 0.55 : 1)))); if (many < 4) return;
    const E = view.eye; let to = s.spots[0], best = -9; for (const p of s.spots) { const v = p[3] * 5 - Math.abs(Math.hypot(p[0] - E.x, p[1] - E.z) - 0.5) * 0.6 + 0.1 * R(); if (v > best) { best = v; to = p; } }
    s.on = true; s.x = s.gx = to[0]; s.z = s.gz = to[1]; s.a = s.frame = R() * TAU; s.pace = s.want = 0; s.t = 1 + 2 * R(); s.wave = 9; s.tight = s.hid = s.press = s.burst = 0; s.jump = 2 + 5 * R(); s.flip = R(); s.over = 0; s.thinned = 1;
    for (let i = 0; i < many; i++) {
      const f = this.free.pop(), a = i * 2.4 + R(), d = Math.sqrt((i + 0.5) / many); f.su = Math.cos(a) * d * 1.35; f.sw = Math.sin(a) * d * 0.85; f.own = R(); f.size = s.long * (0.78 + 0.4 * R()); f.deep = 0.007 + 0.016 * R() ** 1.4;
      f.x = s.x + f.su * 0.03; f.z = s.z + f.sw * 0.03; if (this.depth(s, f.x, f.z) < 0.012) { f.x = s.x; f.z = s.z; } f.y = s.y - f.deep; f.a = f.ref = s.a; f.w = f.v = f.roll = f.bend = f.fright = f.amp = f.flip = 0; f.beat = R() * TAU; f.show = 0; f.air = -1; s.fish.push(f);
    }
  }
  empty(s) { s.on = false; while (s.fish.length) this.free.push(s.fish.pop()); }
  reset() { for (const s of this.pools) if (s.on) this.empty(s); this.fresh = 1; this.slow = 0; }
  // off to somewhere else in its pool. (gone: away from what is at (x, z) before all; else about where the player looks, and not too far at once)
  choose(s, view, x, z, gone) {
    const { random: R } = this, E = view.eye, P = view.player.position; let best = -99, to = null; for (let i = 0; i < 14; i++) {
      const p = s.spots[Math.floor(R() * s.spots.length)], d = Math.hypot(p[0] - s.x, p[1] - s.z), side = d > 0.01 ? ((p[0] - s.x) * Math.sin(s.a) + (p[1] - s.z) * Math.cos(s.a)) / d : 0;
      const v = p[3] * 3 + 0.12 * R() - 0.8 * Math.max(0, Math.hypot(p[0] - E.x, p[1] - E.z) - 0.55 * E.r) + (gone ? 3 * Math.min(0.32, Math.hypot(p[0] - x, p[1] - z)) - 0.4 * d : 1.2 * Math.min(0.26, Math.hypot(p[0] - P.x, p[1] - P.z)) - 0.7 * Math.abs(d - 0.17) + 0.05 * side); if (v > best) { best = v; to = p; }
    }
    s.gx = to[0]; s.gz = to[1]; const a = Math.atan2(s.gx - s.x, s.gz - s.z); if (Math.hypot(s.gx - s.x, s.gz - s.z) > 0.02) this.turnTo(s, a, gone);
  }
  // they all come round together: it starts at one side and runs through them
  turnTo(s, a, fast) {
    const by = Math.abs(turn(s.a, a)); s.a = a; if (by < 0.5) return; s.wave = 0; s.wx = s.x + Math.sin(a) * 0.05; s.wz = s.z + Math.cos(a) * 0.05;
    if (by > 1.1 && this.told <= 0 && s.near < 0.8) { this.told = fast ? 1.5 : 4; say('under-turn', s.x, s.y, s.z, fast ? 0.8 : 0.35); }
  }
  // something has come down by them, or into them: they burst apart, and close up again
  startle(s, x, z, hard) {
    const { random: R } = this; s.burst = 1.6; s.tight = 0;
    for (const f of s.fish) if (f.air < 0) { const d = Math.hypot(f.x - x, f.z - z) || 1, a = Math.atan2(f.x - x, f.z - z) + (R() - 0.5) * 1.5 * hard; f.fright = hard * clamp(1.25 - d * 1.6, 0.3, 1) * (0.8 + 0.4 * R()); f.fx = Math.sin(a); f.fz = Math.cos(a); }
    s.pace = 0.05; s.want = 0.07; s.t = 1.2; this.startled = { s, x, z };
  }

  update(dt, view, alarm, ripples) {
    const { player, eye: E } = view, P = player.position, R = this.random; this.told -= dt; this.fresh = Math.max(0, this.fresh - dt);
    if ((this.slow -= dt) <= 0) {
      this.slow = 0.2; this.look(view);
      for (const s of this.pools) { const d = s.near = this.off(s, E.x, E.z); if (!s.on ? d < E.r + 0.4 && (this.fresh > 0.4 || !this.seen(s, view)) : d > E.r + 0.75 && !this.seen(s, view)) s.on ? this.empty(s) : this.fill(s, view); }
    }
    for (const s of this.pools) if (s.on) this.go(s, dt, view, alarm, ripples, P, R);
  }
  // is there something small in the air over a pool, that a fish would jump at?
  look(view) {
    for (const s of this.pools) s.over = Math.max(0, s.over - 0.2);
    for (const p of view.shore.parts) if (p.living && p !== this.self) p.living((kind, x, y, z, moving) => { if (moving) for (const s of this.pools) if (s.on && y > s.y + 0.015 && y < s.y + 0.4 && Math.hypot(x - s.x, z - s.z) < 0.16) s.over = 1; });
  }
  go(s, dt, view, alarm, ripples, P, R) {
    const { land } = this; s.t -= dt; s.wave += dt; s.burst -= dt;
    // --- what one mind does
    const dj = Math.hypot(P.x - s.x, P.z - s.z), high = P.y - s.y; let near = high < 0.4 ? dj : 9, tx = P.x, tz = P.z, wades = high < 0.02 && this.depth(s, P.x, P.z) > 0.01 && dj < 0.5;
    for (let i = 0; i < alarm.n; i++) { const b = alarm.list[i], d = Math.hypot(b.x - s.x, b.z - s.z); if (b.y - s.y < 0.3 && d < near) { near = d; tx = b.x; tz = b.z; wades = b.y < s.y + 0.07 && this.depth(s, b.x, b.z) > 0.008; } }
    const wide = Math.min(0.045 * Math.sqrt(s.room), s.long * 0.62 * Math.sqrt(s.fish.length)), scared = near < 0.17 + wide;
    if (scared && s.burst < 0 && wades && near < 0.1 + wide) { this.startle(s, tx, tz, 1); ripples.push(s.x, s.z, 0.03, 0.35); }
    if (scared && (s.want < 0.06 || s.t < 0)) { this.choose(s, view, tx, tz, true); s.want = wades ? 0.17 : 0.085; s.t = 0.8; }
    s.press = near < 0.12 ? s.press + dt : Math.max(0, s.press - dt * 0.5); s.clear = near > 0.26 ? s.clear + dt : 0;      // (with nowhere left to go they slip in under the salt, till it is quiet)
    const thin = s.thin && this.thins?.find((q) => q.x === s.thin.x), out = thin && (thin.load > 0.1 || !thin.whole && thin.back >= 0); if (thin) s.thinned += ((thin.whole ? 1 : 0) - s.thinned) * ease(dt, 4);
    if (s.press > 0.45 || out) s.hid = 1; else if (s.hid && s.clear > 1.6) s.hid = 0;
    if (!scared && s.t < 0) {
      if (s.want > 0.02) { s.want = 0.006; s.t = 1.4 + 3.4 * R() * R() + (s.over ? 1 : 0); }                // hang a while
      else { this.choose(s, view, 0, 0, false); s.want = 0.035 + 0.03 * R(); s.t = 9; }          // and on
    }
    const gone = Math.hypot(s.gx - s.x, s.gz - s.z); if (s.want > 0.02 && gone < 0.025 && !scared) s.t = Math.min(s.t, 0);
    s.pace += (s.want - s.pace) * ease(dt, s.want > s.pace ? 5 : 1.4); s.tight += ((scared || s.hid ? 1 : 0) - s.tight) * ease(dt, 3); s.frame += turn(s.frame, s.a) * ease(dt, 0.7);
    if (gone > 0.012) { const k = Math.min(1, s.pace * dt / gone), x = s.x + (s.gx - s.x) * k, z = s.z + (s.gz - s.z) * k; if (this.depth(s, x, z) > 0.012) { s.x = x; s.z = z; } else { s.gx = s.x; s.gz = s.z; } }
    // --- one rolls a side up to the moon; one jumps
    if ((s.flip -= dt) < 0) { s.flip = 0.35 + 1.5 * R(); const f = s.fish[Math.floor(R() * s.fish.length)]; if (f.flip <= 0) { f.flip = 1; f.side = R() < 0.5 ? -1 : 1; } }
    if ((s.jump -= dt * (s.over ? 5 : 1)) < 0 && !s.thin) { s.jump = 4 + 7 * R(); if (!scared && !s.hid && near > 0.22) this.leap(s, ripples, R); }
    // --- each
    const c = Math.cos(s.frame), sn = Math.sin(s.frame), hx = Math.sin(s.a), hz = Math.cos(s.a), breath = wide * (1 - 0.3 * s.tight + 0.09 * Math.sin(s.wave * 0.9 + s.own * 9)), list = s.fish;
    for (let i = 0; i < list.length; i++) {
      const f = list[i]; f.show += ((s.hid ? 0 : 1) - f.show) * ease(dt, s.hid ? 5 : 1.6); f.beat += dt * (3.4 + f.v * 170);
      if (f.air >= 0) { this.fly(s, f, dt, ripples); continue; }
      if (s.wave > Math.hypot(f.x - s.wx, f.z - s.wz) * 2.6) f.ref += turn(f.ref, s.a) * ease(dt, 9);
      const ux = s.x + (sn * f.su + c * f.sw) * breath - f.x, uz = s.z + (c * f.su - sn * f.sw) * breath - f.z; let wx = ux * 1.5 + hx * s.pace, wz = uz * 1.5 + hz * s.pace, most = 0.05 + s.pace * 1.5;
      for (let k = 0; k < list.length; k++) if (k !== i) { const o = list[k], x = f.x - o.x, z = f.z - o.z, d2 = x * x + z * z, r = (f.size + o.size) * 0.45; if (d2 < r * r) { const d = Math.sqrt(d2) + 1e-4, p = (r - d) / d * 1.4; wx += x * p; wz += z * p; } }
      // what is close by, each sees for itself
      const jx = f.x - P.x, jz = f.z - P.z, j2 = jx * jx + jz * jz; if (high < 0.35 && j2 < 0.026 && f.fright < 0.25) { const d = Math.sqrt(j2) + 1e-4, p = 0.55 * (0.161 - d) / d; wx += jx * p; wz += jz * p; most = 0.14; }
      for (let k = 0; k < alarm.n; k++) { const b = alarm.list[k], x = f.x - b.x, z = f.z - b.z, d2 = x * x + z * z; if (d2 < 0.0169 && b.y - s.y < 0.25) { const d = Math.sqrt(d2) + 1e-4; wx += x / d * (0.13 - d) * 1.6; wz += z / d * (0.13 - d) * 1.6; most = 0.2; } }
      if (f.fright > 0.02) { wx = wx * (1 - f.fright) + f.fx * 0.42 * f.fright; wz = wz * (1 - f.fright) + f.fz * 0.42 * f.fright; most = 0.06 + 0.4 * f.fright; f.fright *= Math.exp(-dt * 3.1); }
      // the bank: it turns along it
      const nose = f.size * 0.5, D = Math.min(this.depth(s, f.x, f.z), this.depth(s, f.x + Math.sin(f.a) * nose, f.z + Math.cos(f.a) * nose)); if (D < 0.017) { const gx = this.depth(s, f.x - 0.014, f.z) - this.depth(s, f.x + 0.014, f.z), gz = this.depth(s, f.x, f.z - 0.014) - this.depth(s, f.x, f.z + 0.014), l = Math.hypot(gx, gz) || 1, p = (0.017 - D) * 9; wx -= gx / l * p; wz -= gz / l * p; }
      let l = Math.hypot(wx, wz); if (l > most) { wx *= most / l; wz *= most / l; l = most; }
      const quick = f.fright > 0.15 || scared, idle = l < 0.016, to = idle ? f.ref + 0.22 * Math.sin(s.wave * 0.5 + f.own * 40 + this.clock * 0.7) : Math.atan2(wx, wz), by = turn(f.a, to), m = quick ? 15 : 3 + 3 * smooth(0.02, 0.06, l) + 3 * smooth(1, 0.2, s.wave);
      f.w += (clamp(by * 7, -m, m) - f.w) * ease(dt, 13); f.a += f.w * dt; const go = Math.max(0, wx * Math.sin(f.a) + wz * Math.cos(f.a)), push = idle ? go : go * (0.75 + 0.5 * Math.max(0, Math.sin(this.clock * 2.3 + f.own * 50)));      // (a few beats, and a glide)
      f.v += (push - f.v) * ease(dt, push > f.v ? 10 : 2.6);
      const x = f.x + Math.sin(f.a) * f.v * dt + wx * 0.25 * dt, z = f.z + Math.cos(f.a) * f.v * dt + wz * 0.25 * dt, E = this.depth(s, x, z); if (E > 0.0085 || E > this.depth(s, f.x, f.z)) { f.x = x; f.z = z; } else { f.v *= 0.5; f.a += 6 * dt * (by > 0 ? 1 : -1); }
      const at = this.depth(s, f.x, f.z), down = clamp(f.deep * (s.thin ? 0.6 : 1) + 0.006 * s.tight + 0.02 * s.hid, 0.005, Math.max(0.005, at - 0.004)); f.y = Math.max(f.y + (s.y - down - f.y) * ease(dt, 3), s.y - at + 0.002);
      if (f.flip > 0) f.flip -= dt * 1.5; const roll = clamp(f.w * 0.2, -1.05, 1.05) + f.side * 0.95 * Math.sin(Math.PI * clamp(f.flip, 0, 1)); f.roll += (roll - f.roll) * ease(dt, Math.abs(roll) > Math.abs(f.roll) ? 14 : 4.5);
      f.bend += (clamp(f.w * 0.045, -0.3, 0.3) - f.bend) * ease(dt, 12); f.amp += (clamp(0.028 + f.v * 1.1, 0, 0.2) - f.amp) * ease(dt, 8);
    }
  }
  // up out of the water, over, and in again
  leap(s, ripples, R) {
    const f = s.fish[Math.floor(R() * s.fish.length)], up = 0.42 + 0.16 * R(), long = 2 * up / 2.7; for (let k = 0; k < 6; k++) { const a = f.a + (R() - 0.5) * (0.6 + k), v = 0.12 + 0.08 * R(), x = f.x + Math.sin(a) * v * long, z = f.z + Math.cos(a) * v * long; if (this.depth(s, x, z) < 0.016 || this.depth(s, (f.x + x) / 2, (f.z + z) / 2) < 0.004) continue; f.air = 0; f.up = up; f.ax = Math.sin(a) * v; f.az = Math.cos(a) * v; f.a = a; f.y = s.y; f.flip = 1; ripples.push(f.x, f.z, 0.018, 0.55); this.jumps++; say('fry-jump', f.x, s.y, f.z, 0.5); return true; }
    return false;
  }
  fly(s, f, dt, ripples) {
    f.air += dt; f.x += f.ax * dt; f.z += f.az * dt; f.y = s.y + f.up * f.air - 1.35 * f.air * f.air; f.v = Math.hypot(f.ax, f.az); f.amp = 0.16; f.roll += (0.9 * f.side - f.roll) * ease(dt, 9); f.bend = 0.3 * Math.sin(f.air * 30);
    if (f.y < s.y - 0.002) { f.air = -1; f.fright = 0.35; f.fx = Math.sin(f.a); f.fz = Math.cos(f.a); ripples.push(f.x, f.z, 0.022, 0.8); }
  }
}
const thinMin = (s) => (s.thin ? 5 : 7);

// --- the cracks as a net. nodes: where three plates meet { x, z, y, out: [edges], plates: [3] }; edges: { a, b, long (m), at: [x, z, y, ...] every STEP or so, open (how much of a crack is seen there, 0..1) }; rings: by plate, the edges round it in order [[edge, whether it is
// gone along forward], ...]
export function crackNet(land, uniforms) {
  const P = land.plates, noise = uniforms.uNoise.value, kind = uniforms.uKind.value.image.data, nodes = [], edges = [], rings = new Map(), byKey = new Map(), byPair = new Map(), list = [], off = [0, 0], W = PLAY + 0.12;
  // where the crack is drawn that the plates put at (x, z)
  const drawn = (x, z) => { let a = x, b = z; for (let i = 0; i < 4; i++) { wander(noise, a, b, off); a = x - off[0]; b = z - off[1]; } return [a, b]; };
  const openAt = (x, z) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL); if (i < 0 || j < 0 || i >= N || j >= N) return 0; const k = (j * N + i) * 4; return (1 - 0.85 * smooth(0.35, 0.8, kind[k] / 255)) * (1 - smooth(0.45, 0.8, kind[k + 2] / 255)) * (1 - kind[k + 3] / 255) * smooth(0.2, 0.03, land.soft(x, z)) * smooth(1, 0.4, land.slope(x, z)) * Math.exp(-28 * land.water(x, z)) * smooth(0.66, 0.78, Math.hypot(x, z)); };
  const node = (o, p, q, x, z) => { const key = [o, p, q].sort((a, b) => a - b).join(); let n = byKey.get(key); if (n === undefined) { const [a, b] = drawn(x, z); n = nodes.push({ x: a, z: b, y: land.at(a, b), px: x, pz: z, out: [] }) - 1; byKey.set(key, n); } return n; };
  const edge = (o, p, a, b) => {
    const key = o < p ? `${o} ${p}` : `${p} ${o}`; let e = byPair.get(key); if (e !== undefined) return e; const A = nodes[a], B = nodes[b], many = Math.max(1, Math.round(Math.hypot(A.px - B.px, A.pz - B.pz) / STEP)), at = new Float32Array((many + 1) * 3); let open = 0, long = 0;
    for (let i = 0; i <= many; i++) { const u = i / many, [x, z] = drawn(A.px + (B.px - A.px) * u, A.pz + (B.pz - A.pz) * u); at[i * 3] = x; at[i * 3 + 1] = z; at[i * 3 + 2] = land.at(x, z); open += openAt(x, z) / (many + 1); if (i) long += Math.hypot(x - at[i * 3 - 3], z - at[i * 3 - 2]); }
    e = edges.push({ a, b, long: Math.max(0.002, long), at, open }) - 1; byPair.set(key, e); A.out.push(e); B.out.push(e); return e;
  };
  for (let o = 0; o < P.length; o += 6) {
    const x = P[o], z = P[o + 1]; if (Math.abs(x) > W || Math.abs(z) > W) continue; platesNear(P, Math.floor((x + HALF) / GRID) + 3, Math.floor((z + HALF) / GRID) + 3, list);
    let cell = [[x - 0.6, z - 0.6, -1], [x + 0.6, z - 0.6, -1], [x + 0.6, z + 0.6, -1], [x - 0.6, z + 0.6, -1]];      // [a corner, and which plate lies over the side that starts there]
    for (const p of list) if (p !== o) {
      const u = P[p] - x, v = P[p + 1] - z, c = (P[p] ** 2 + P[p + 1] ** 2 - x * x - z * z) / 2, side = (q) => c - q[0] * u - q[1] * v, next = [];
      cell.forEach((q, k) => { const r = cell[(k + 1) % cell.length], d = side(q), e = side(r), cut = () => { const t = d / (d - e); return [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]; }; if (d >= 0) { next.push(q); if (e < 0) next.push([...cut(), p]); } else if (e >= 0) next.push([...cut(), q[2]]); }); cell = next;
    }
    if (cell.length < 3 || cell.some((q) => q[2] < 0)) continue; const n = cell.length, at = cell.map((q, k) => node(o, q[2], cell[(k + n - 1) % n][2], q[0], q[1]));
    rings.set(o, cell.map((q, k) => { const e = edge(o, q[2], at[k], at[(k + 1) % n]); return [e, edges[e].a === at[k]]; }));
  }
  for (const n of nodes) n.open = Math.max(0, ...n.out.map((e) => edges[e].open));
  return { nodes, edges, rings };
}

class Motes {
  constructor({ land, uniforms, seed, livelyAt }) {
    this.land = land; this.livelyAt = livelyAt; this.random = rng(seed + 617); this.net = crackNet(land, uniforms); this.swell = uniforms.uSwell.value;
    this.all = Array.from({ length: MOTES }, () => ({ x: 0, z: 0, y: 0, a: 0, s: 0, v: 0, back: 0, side: 0, own: 0, size: 0, show: 0, bold: 0, seen: false, pour: 0, way: 0, wait: 0, lost: false }));
    this.legs = Array.from({ length: LEGS }, () => ({ s: 0, long: 0, A: [], B: [], la: 0, lb: 0 })); this.p = { x: 0, z: 0, y: 0, u: 0, w: 0, open: 0 }; this.vx = this.vz = 0; this.lx = this.lz = 0; this.told = 0; this.passes = 0;
    bus.on('land', ({ pos, drop }) => { if (drop > 0.05) this.pourFrom(pos); }); this.reset();
  }
  reset() { this.state = 'away'; this.many = 0; this.wait = 0.5; this.t = 0; this.still = 0; for (const m of this.all) m.show = 0; }
  // --- the way they have come: `first` .. `last` of `legs`, one after another. A leg goes along a few edges, or two ways round a plate at once (A and B)
  leg(k) { return this.legs[k % LEGS]; }
  begin(n) { this.first = 0; this.last = -1; this.end = 0; this.node = n; this.from = -1; this.ringed = null; }
  add(A, B) { const L = this.leg(++this.last), { edges } = this.net, sum = (l) => { let d = 0; for (let i = 0; i < l.length; i += 2) d += edges[l[i]].long; return d; }; this.first = Math.max(this.first, this.last - LEGS + 1); L.s = this.end; L.A.length = L.B.length = 0; for (const v of A) L.A.push(v); for (const v of B || []) L.B.push(v); L.la = sum(L.A); L.lb = B ? sum(L.B) : 0; L.long = B ? Math.max(L.la, L.lb) : L.la; this.end += L.long; return L; }
  place(s, side, p) {
    let k = this.last; while (k > this.first && this.leg(k).s > s) k--; const L = this.leg(k), { edges } = this.net, own = side && L.B.length ? L.B : L.A, long = own === L.B ? L.lb : L.la; let d = clamp((s - L.s) / L.long, 0, 1) * long, i = 0;
    while (i < own.length - 2 && d > edges[own[i]].long) { d -= edges[own[i]].long; i += 2; }
    const e = edges[own[i]], many = e.at.length / 3 - 1, on = clamp(d / e.long, 0, 1), f = (own[i + 1] ? on : 1 - on) * many, q = Math.min(many - 1, Math.floor(f)), t = f - q, o = q * 3, A = e.at, way = own[i + 1] ? 1 : -1;
    p.x = A[o] + (A[o + 3] - A[o]) * t; p.z = A[o + 1] + (A[o + 4] - A[o + 1]) * t; p.y = A[o + 2] + (A[o + 5] - A[o + 2]) * t; const u = (A[o + 3] - A[o]) * way, w = (A[o + 4] - A[o + 1]) * way, l = Math.hypot(u, w) || 1; p.u = u / l; p.w = w / l; p.open = e.open;
  }

  // a new string, from outside the picture, on its way to where the jelly will be
  come(view) {
    const { random: R, net: { nodes }, land } = this, E = view.eye, P = view.player.position, fast = Math.hypot(this.vx, this.vz); let start = -1, best = -9, open = 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i], d = Math.hypot(n.x - E.x, n.z - E.z); if (d > E.r + 0.7) continue; if (d < E.r * 0.8 && n.open > 0.35) open++; if (d < 0.45 || n.open < 0.12 || view.sees(n.x, n.y, n.z, 0.12)) continue;
      const ahead = fast > 0.05 ? ((n.x - P.x) * this.vx + (n.z - P.z) * this.vz) / (Math.hypot(n.x - P.x, n.z - P.z) + 0.01) / fast : 0, v = fast > 0.05 ? -0.7 * Math.abs(ahead - 0.55) - 0.4 * Math.abs(d - E.r * 0.95) : -1.2 * Math.abs(d - E.r * 0.95) + 0.3 * n.open + 0.35 * R(); if (v > best) { best = v; start = i; }
    }
    if (start < 0 || open < 6) return false;
    this.begin(start); this.state = 'come'; this.t = 0; this.head = 0; this.go = 0.3; this.hold = this.flees = 0; this.spread = 1; this.stop = -1; this.hue = R(); this.many = Math.max(8, Math.round(MOTES * (0.62 + 0.38 * R()) * Math.min(1, this.livelyAt(P.x, P.z) + 0.15) * (view.low ? 0.55 : 1)));
    let back = 0; for (let i = 0; i < this.many; i++) { const m = this.all[i]; back += i ? 0.012 + 0.034 * R() ** 1.6 : 0; Object.assign(m, { s: -back, back, v: 0, side: R() < 0.5 ? 1 : 0, own: R(), size: (i < 3 ? 0.027 : 0.02) * (0.8 + 0.45 * R()), show: 0, pour: 0, lost: false }); }
    this.next(view); return true;
  }
  // which way on, where cracks meet
  next(view) {
    const { net: { nodes, edges, rings }, random: R, land } = this, P = view.player.position, n = nodes[this.node], fast = Math.hypot(this.vx, this.vz), dj = Math.hypot(P.x - n.x, P.z - n.z); let gx, gz;
    const off = this.state === 'leave' || this.flees > 0; if (off) { gx = n.x - P.x; gz = n.z - P.z; } else if (fast > 0.06) { const ahead = this.state === 'come' ? 0.45 + 0.3 * dj : Math.max(0.7, 0.4 + dj); gx = P.x + this.vx / fast * ahead - n.x; gz = P.z + this.vz / fast * ahead - n.z; } else { gx = P.x - n.x; gz = P.z - n.z; if (dj < 0.2 && this.state !== 'gather') { gx = this.hx; gz = this.hz; } }
    const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
    // round the plate the jelly is on, both ways at once, if this is a corner of it
    if (!off && dj < 0.4) {
      const o = plateAt(land.plates, P.x + this.vx * 0.4, P.z + this.vz * 0.4), ring = o !== this.ringed && rings.get(o), k = ring ? ring.findIndex(([e, on]) => (on ? edges[e].a : edges[e].b) === this.node) : -1;
      if (k >= 0) {
        this.ringed = o; const m = ring.length, corner = (i) => { const [e, on] = ring[i % m]; return on ? edges[e].a : edges[e].b; }; let far = 1, best = -9; for (let i = 1; i < m; i++) { const q = nodes[corner(k + i)], x = q.x - n.x, z = q.z - n.z, v = fast > 0.06 && this.state !== 'gather' ? x * gx + z * gz : Math.hypot(x, z); if (v > best) { best = v; far = i; } }
        const A = [], B = []; for (let i = 0; i < far; i++) A.push(ring[(k + i) % m][0], ring[(k + i) % m][1]); for (let i = m - 1; i >= far; i--) B.push(ring[(k + i) % m][0], !ring[(k + i) % m][1]); const L = this.add(A, B); this.node = corner(k + far); this.from = A[A.length - 2]; this.hx = gx; this.hz = gz; if (this.state === 'gather') this.stop = L.s + L.long * 0.55; return;
      }
    }
    let best = -9, to = n.out[0]; for (const e of n.out) {
      const E = edges[e], b = nodes[E.a === this.node ? E.b : E.a], x = b.x - n.x, z = b.z - n.z, d = Math.hypot(x, z) || 1; if (e === this.from && n.out.length > 1) continue;
      // (how far the best way on from there gets them, for how far it is; how plain a crack; how straight on)
      let v = (x * gx + z * gz) / E.long; for (const f of b.out) if (f !== e) { const F = edges[f], c = nodes[F.a === (E.a === this.node ? E.b : E.a) ? F.b : F.a]; v = Math.max(v, ((c.x - n.x) * gx + (c.z - n.z) * gz) / (E.long + F.long)); }
      v += 0.7 * E.open + 0.15 * (this.from < 0 ? 0 : (x * this.hx + z * this.hz) / d) + (fast > 0.2 ? 0.1 : 0.3) * R(); const near = Math.hypot(b.x - P.x, b.z - P.z); if (near < 0.1) v -= 0.5; for (let i = 0; i < this.bugs.n; i++) { const q = this.bugs.list[i]; if (Math.hypot(q.x - b.x, q.z - b.z) < 0.16) v -= 0.8; } if (b.out.length < 2) v -= 2; if (v > best) { best = v; to = e; }
    }
    const E = edges[to], on = E.a === this.node, b = nodes[on ? E.b : E.a], d = Math.hypot(b.x - n.x, b.z - n.z) || 1; this.add(_leg(to, on), null); this.hx = (b.x - n.x) / d; this.hz = (b.z - n.z) / d; this.node = on ? E.b : E.a; this.from = to;
    if (n.out.length > 2 && !off && R() < 0.5) this.hold = (0.12 + 0.4 * R()) * (fast > 0.2 ? 0.5 : 1);      // (it hesitates)
  }
  // the jelly has come down by them: each runs, from where it is, along its crack
  pourFrom(pos) {
    if (this.state === 'away' || this.state === 'come' && this.t < 0.3) return; const { random: R } = this; let any = 0;
    for (let i = 0; i < this.many; i++) { const m = this.all[i], d = Math.hypot(m.x - pos.x, m.z - pos.z); if (d > 0.62 || m.show < 0.05 || m.s < 0) continue; any++; this.place(m.s, m.side, this.p); m.way = (m.x - pos.x) * this.p.u + (m.z - pos.z) * this.p.w > 0 ? 1 : -1; m.pour = 1.5; m.wait = d * 0.45; }
    if (any < 3) return; for (let i = 0; i < this.many; i++) if (!this.all[i].pour) { const m = this.all[i]; m.pour = 1.5; m.way = m.s < this.head - 0.3 ? -1 : 1; m.wait = 0.3; }
    this.state = R() < 0.35 ? 'leave' : 'along'; this.stay = 5 + 4 * R(); this.t = 0; this.stop = -1; this.hold = 0; this.flees = 1.1; say('under-pass', pos.x, pos.y, pos.z, 0.8);
  }

  update(dt, view, alarm) {
    const { random: R } = this, P = view.player.position, k = ease(dt, 4); this.bugs = alarm; this.told -= dt; this.vx += ((P.x - this.lx) / dt - this.vx) * k; this.vz += ((P.z - this.lz) / dt - this.vz) * k; if (Math.hypot(this.vx, this.vz) > 2) this.vx = this.vz = 0; this.lx = P.x; this.lz = P.z;
    const fast = Math.hypot(this.vx, this.vz); this.still = fast < 0.05 ? this.still + dt : 0; this.t += dt;
    if (this.state === 'away') { if ((this.wait -= dt) < 0) { if (!this.come(view)) this.wait = 0.4; } return; }
    this.place(Math.max(0, this.head), 0, this.p); const { x, z } = this.p, d = Math.hypot(P.x - x, P.z - z), ahead = fast > 0.05 ? ((x - P.x) * this.vx + (z - P.z) * this.vz) / fast : 0;
    // --- what the string does: comes, goes along with the jelly a while, gathers if it keeps still, and leaves
    if (this.state === 'come' && (d < 0.34 || ahead > 0.1 && ahead < 0.6 && d < 0.55)) { this.state = 'along'; this.t = 0; this.stay = 8 + 7 * R(); this.passes++; if (this.told <= 0) { this.told = 6; say('under-pass', x, this.p.y, z, 0.4); } }
    else if (this.state === 'come' && this.t > 10 || this.state === 'along' && (this.t > this.stay || d > 1.1) || this.state === 'gather' && (this.t > 9 + 4 * this.hue || fast > 0.09)) { this.state = this.state === 'gather' && fast > 0.09 ? 'along' : 'leave'; this.stay = 5; this.t = 0; this.stop = -1; }
    else if (this.state === 'along' && this.still > 1.1) { this.state = 'gather'; this.t = 0; this.ringed = null; }
    let go = this.state === 'come' ? 0.24 + 0.2 * smooth(0.4, 1, d) + 0.6 * fast : this.state === 'leave' ? 0.34 : this.state === 'gather' ? 0.13 : clamp(0.12 + fast * 1.15 - 1.6 * (ahead - 0.5) * smooth(0, 0.2, fast), 0.05, 1.2);
    if ((this.flees -= dt) > 0) go = 0.95; if ((this.hold -= dt) > 0) go *= 0.12 + 0.5 * smooth(0.1, 0.4, fast); if (this.stop >= 0) go = Math.min(go, Math.max(0, this.stop - this.head) * 2.5); this.go += (go - this.go) * ease(dt, 6); this.head += this.go * dt; this.spread += ((this.state === 'gather' ? 0.42 : this.state === 'leave' ? 1.25 : 1 - 0.35 * smooth(0.1, 0.35, fast)) - this.spread) * ease(dt, 0.9);
    // --- each light
    let left = 0, low = this.first <= this.last ? this.leg(this.first).s : 0; const swell = this.swell, p = this.p, pan = view.shore.rise?.pan;
    for (let i = 0; i < this.many; i++) {
      const m = this.all[i]; let want;
      if (m.pour > 0 && (m.wait -= dt) < 0) { m.pour -= dt; want = m.way * 0.85 * smooth(0, 0.7, m.pour); m.v += (want - m.v) * ease(dt, 11); if (m.way > 0 && m.s > this.head) this.head = m.s; m.pour = Math.max(0, m.pour); }
      else { want = clamp(this.go * (this.head > m.back ? 0.8 : 1) + (this.head - m.back * this.spread - m.s) * (2.2 + 2.6 * m.own), -0.05, 1.25) + (this.state === 'gather' ? 0.014 * Math.sin(this.t * (0.8 + m.own) + m.own * 40) : 0); m.v += (want - m.v) * ease(dt, 4 + 4 * m.own); }
      m.s = Math.max(low - 1, m.s + m.v * dt); while (m.s > this.end - 0.001 || this.head > this.end - 0.001) { this.next(view); low = this.leg(this.first).s; }      // (a crack more may push the oldest out of mind)
      // (left behind where the way is no longer known, it goes out where it is; and shows again once it has caught up)
      if (m.s < low && low > 0) m.lost = true; else if (m.show < 0.01) m.lost = false;
      this.place(Math.max(low, m.s), m.side, p); const o = 0.0028 * Math.sin(this.t * (2 + 2 * m.own) + m.own * 50), qx = p.x + p.w * o, qz = p.z - p.u * o, u = ease(dt, 26); if (m.show < 0.01) { m.x = qx; m.z = qz; m.y = p.y; m.a = Math.atan2(p.u, p.w); } else if (!m.lost) { m.x += (qx - m.x) * u; m.z += (qz - m.z) * u; m.y += (p.y - m.y) * u; m.a += turn(m.a, Math.atan2(p.u * Math.sign(m.v || 1), p.w * Math.sign(m.v || 1))) * ease(dt, 10); }
      // it shows where there is a crack to be seen, and goes dark under a bug, and before the tide
      let show = m.lost || m.s < low ? 0 : smooth(0.03, 0.25, p.open); for (let q = 0; q < alarm.n; q++) { const b = alarm.list[q]; if ((b.x - m.x) ** 2 + (b.z - m.z) ** 2 < 0.0196) show *= 0.12; } if (swell.y > 0.02 && Math.abs(Math.hypot(m.x, m.z) - swell.x - 0.1) < 0.5) show = 0;
      if (pan?.has(m.x, m.z)) { show = 0; m.show = 0; }
      m.show += (show - m.show) * ease(dt, show > m.show ? 3.5 : 6); m.open = p.open; m.lit = m.show * (0.72 + 0.28 * Math.sin(this.t * (1.1 + m.own) + m.own * 30)); if (m.show > 0.03 && view.sees(m.x, m.y, m.z, 0.06)) left++;
    }
    if (this.state === 'leave' && this.t > 0.6 && !left || this.state === 'leave' && this.t > 14 && (this.many = 0, true)) { this.state = 'away'; this.many = 0; this.wait = 0.8 + 2.4 * R(); }
  }
}
const _l = [0, true], _leg = (e, on) => { _l[0] = e; _l[1] = on; return _l; };

export function buildUnder(ctx) {
  const { root, uniforms, land } = ctx, shoals = new Shoals(ctx), motes = new Motes(ctx), moon = ctx.moonAt, flat = Math.hypot(moon.x, moon.z) || 1, three = (n, d) => ({ value: LOOK.list(n, d).map((c) => new THREE.Color(c).convertSRGBToLinear()) });
  const MOST = 2 * FISH + MOTES, g = new THREE.InstancedBufferGeometry(), each = {}, all = []; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  for (const n of ['aAt', 'aGo', 'aIs', 'aIn']) { each[n] = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); each[n].setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, each[n]); all.push(each[n]); }
  const own = { ...uniforms, uRipple: { value: null }, uSheet: { value: new THREE.Vector2(1e6, 1e6) }, uBack: three('shore-under-back', ['#93a184', '#a89c6c', '#a3b0ae']), uFlank: three('shore-under-flank', ['#e4ecc8', '#f0e2b0', '#f2f6ec']), uMote: three('shore-under-mote', ['#e0d2a0', '#b9c892']), uSeen: { value: new THREE.Vector4(...LOOK.nums('shore-under', [14, 0.6, 1.8, 1.7])) } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'under the salt', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: own, vertexShader: VERTEX, fragmentShader: FRAGMENT, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  m.name = 'under the salt'; m.frustumCulled = false; m.renderOrder = -0.5; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);      // (after the brine and the clear salt over it, before any Warning: it hides none)
  const { aAt, aGo, aIs, aIn } = each, alarm = { n: 0, list: Array.from({ length: 48 }, () => ({ x: 0, y: 0, z: 0 })) }; let n = 0, shore = null, slow = 0;
  const put = (x, y, z, long, a, nose, roll, beat, bend, amp, what, mine, level, show, salt, kind) => { const o = n++ * 4, A = aAt.array, B = aGo.array, C = aIs.array, D = aIn.array; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = long; B[o] = a % TAU; B[o + 1] = nose; B[o + 2] = roll; B[o + 3] = beat % TAU; C[o] = bend; C[o + 1] = amp; C[o + 2] = what; C[o + 3] = mine; D[o] = level; D[o + 1] = show; D[o + 2] = salt; D[o + 3] = kind; };
  const part = {
    shoals, motes, mesh: m, get drawn() { return n; },
    update(dt, view) {
      if (!shore) { shore = view.shore; own.uRipple.value = shore.ripples.texture; own.uSheet.value = shore.ripples.middle; shoals.thins = shore.parts.find((p) => p.thins)?.thins.list; shoals.self = part; }
      if (!(dt > 0)) return; const { eye: E } = view, pan = shore.rise?.pan; shoals.clock = shore.t;
      if ((slow -= dt) <= 0) { slow = 0.1; alarm.n = 0; for (const e of view.foes) if (alarm.n < alarm.list.length && Math.hypot(e.pos.x - E.x, e.pos.z - E.z) < E.r + 0.3) { const b = alarm.list[alarm.n++]; b.x = e.pos.x; b.y = e.pos.y; b.z = e.pos.z; } }
      shoals.update(dt, view, alarm, shore.ripples); motes.update(dt, view, alarm);
      n = 0; const bare = !view.low;
      if (bare) for (const s of shoals.pools) if (s.on) for (const f of s.fish) if (f.show > 0.02 && !pan?.has(f.x, f.z)) { const bed = land.at(f.x, f.z), h = f.y - bed, x = f.x - moon.x / flat * h * 0.95, z = f.z - moon.z / flat * h * 0.95; put(x, land.at(x, z) + 0.0015, z, f.size * 0.47, f.a, 0, 0, f.beat, f.bend, f.amp, 0, f.own, s.y, f.show, s.thinned && s.thin ? s.thinned : 0, s.kind); }
      for (const s of shoals.pools) if (s.on) for (const f of s.fish) if (f.show > 0.02 && !pan?.has(f.x, f.z)) put(f.x, f.y, f.z, f.size * 0.47, f.a, f.air >= 0 ? Math.atan2(f.up - 2.7 * f.air, 0.17) : 0, f.roll, f.beat, f.bend, f.amp, 1, f.own, s.y, f.show, s.thin ? s.thinned : 0, s.kind);
      for (let i = 0; i < motes.many; i++) { const q = motes.all[i]; if (q.show > 0.02) put(q.x, q.y + 0.002, q.z, q.size, q.a, 0, 0, 0, 0, 0, 2, clamp(motes.hue * 0.7 + 0.3 * q.own, 0, 1), land.level(q.x, q.z) > q.y ? land.level(q.x, q.z) : -9, q.lit, 0, 0); }
      g.instanceCount = n; for (const a of all) upload(a, n * 4);
    },
    living(add) {
      const pan = shore?.rise?.pan; for (const s of shoals.pools) if (s.on) for (const f of s.fish) if (f.show > 0.3 && !pan?.has(f.x, f.z)) add('shoal', f.x, f.y, f.z, f.v > 0.004 || f.air >= 0);
      for (let i = 0; i < motes.many; i++) { const q = motes.all[i]; if (q.show > 0.3 && q.open > 0.2) add('mote', q.x, q.y, q.z, Math.abs(q.v) > 0.004); }
    },
    reset() { shoals.reset(); motes.reset(); }, sleep() { shoals.reset(); motes.reset(); },
  };
  return part;
}
