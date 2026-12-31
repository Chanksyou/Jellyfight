// The Paleshore's hazard: the sea that was sealed in under the salt. Every second breath of the sleeper under the hill (shore.js SLEEP) squeezes it, and a swell runs
// out from the hill under the whole shore. It is seen as cold light in the cracks (`uSwell`, shore-salt.js) and does nothing where the salt is thick. Where only
// thin salt lies over it (`land.thins`: shore-thin.js Thins) it comes up: the skin bulges, bubbles rush and cracks race for `bulge` s, and then a geyser of
// water stands on the whole of that patch, hurts whoever is there or over it, the jelly and the bugs alike, and throws them up. A third whose river has been let go holds nothing back any more.
//
// It is never a Warning: cold, no outline, nothing that fills. `tick` is its rules, `update` how it looks. One draw, only while a column stands.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { SHARED, standsOut } from './jungle-shader.js';
import { SALT } from './shore-salt.js';
import { rng } from './jungle-land.js';
import { SKY } from './shore-horizon.js';

// Every number of it. All guesses, to be judged by playing. The one to change first: `hurt`
export const TIDE = {
  every: 24, at: 3,    // s from one swell to the next: two breaths, and it goes when the sleeper is full of air (shore-salts.js)
  from: 0.75,          // m from the middle that it starts, under the hill's edge
  pace: 0.6,           // m/s it runs out at: over 4 s from the hill to the shore's edge
  bulge: 1.1,          // s a patch bulges before it bursts
  stands: 0.55,        // s the column hurts
  gone: 1.9,           // s until the last of it is down
  tall: 0.36,          // m
  hurt: 3, launch: 0.95, push: 0.12,       // Health (before the stage's `power`), m/s up (a full jump is 0.63) and to the side, that the jelly gets
  bug: 30, lift: 0.9, bugThrow: 0.05,      // a bug's Health, m/s up, m to the side
};
const FAR = 4.4, MOST = 9, TAU = Math.PI * 2, _d = new THREE.Vector3(), _c = new THREE.Vector3();   // FAR: m, past the shore's furthest corner
const say = (what, pos, hard) => bus.emit('shore_sound', { what, pos, hard });

// The water: every patch throws up the same few hundred soft bits, each on an arc of its own worked out from its age, so nothing is kept or moved here. What a bit
// is, is its `aBit.w`: 0 clots, torn lumps of water that make the body of it; 1 streaks, drawn out along the way they fly; 2 drops; 3 mist, which slows, spreads
// and drifts off with the wind; 4 the white water thrown out along the ground
const BITS = [150, 130, 200, 16, 44], PULL = 4;      // PULL: m/s2 it falls at (the shore is small: with the jelly's own pull it would hang there)
const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aAt; attribute vec3 aHow;      // where it stands, and s since it burst; how wide the patch is, a number of its own, how high it goes
attribute vec4 aBit; attribute vec2 aBit2;    // each bit: three numbers of its own, and what it is; two more
varying vec3 vW; varying vec2 vC; varying vec4 vBit; varying vec2 vOn;
void main() {
  float kind = aBit.w, own = aHow.y; vec3 s = fract(aBit.xyz + own * vec3(0.37, 0.71, 0.13)); vec2 s2 = fract(aBit2 + own * vec2(0.53, 0.29));
  bool clot = kind < 0.5, streak = kind > 0.5 && kind < 1.5, drop = kind > 1.5 && kind < 2.5, mist = kind > 2.5 && kind < 3.5, foot = kind > 3.5;
  // it all goes up in a rush, strongest at the first, and the jet sinks as it runs out
  float late = pow(s.x, 1.4) * ${(TIDE.stands * 0.95).toFixed(3)}, age = aAt.w - late, full = sqrt(${(2 * PULL).toFixed(1)} * aHow.z), a = s.y * 6.2831853, out_ = sqrt(s.z);
  float rise = full * (1.0 - 0.75 * late) * mix(clot ? 0.35 : 0.5, clot ? 1.0 : 1.12, pow(s2.x, 0.6)) * (1.0 - 0.25 * s.z), wide = (drop ? 0.34 : streak ? 0.16 : 0.1) * s.z + 0.03, big, long_ = 1.0, show = 1.0, life = 1.6;
  vec2 way = vec2(cos(a), sin(a)); vec3 at = vec3(way * out_ * aHow.x * (clot ? 0.5 : 0.42), 0.0), go; at = at.xzy;
  if (mist) { float k = 1.0 - exp(-age * 2.6); go = vec3(way.x * 0.05, rise * 0.8 * exp(-age * 2.6) - 0.03, way.y * 0.05); at += vec3(way.x * wide * k, rise * 0.31 * k - 0.05 * age * age, way.y * wide * k) + vec3(0.05, 0.0, 0.03) * age * age; big = aHow.x * (0.4 + 1.1 * k) * (0.7 + 0.6 * s2.y); life = 1.5; show = 0.28; }
  else if (foot) { float k = 1.0 - exp(-age * 5.0); go = vec3(way.x, 0.7, way.y); at = vec3(way.x, 0.0, way.y) * aHow.x * (0.55 + (0.35 + 0.35 * s2.x) * k); at.y = 0.012 + 0.07 * s2.y * sin(min(1.0, age * 2.6) * 3.1416); big = aHow.x * (0.16 + 0.22 * k); life = 0.85; show = 0.85; }
  else { go = vec3(way.x * wide, rise - ${PULL.toFixed(1)} * age, way.y * wide); at += vec3(go.x * age, rise * age - ${(PULL / 2).toFixed(1)} * age * age, go.z * age);
    big = clot ? aHow.x * mix(0.16, 0.4, s2.y) * (0.75 + 1.1 * age) : streak ? mix(0.0016, 0.007, s2.y * s2.y) : mix(0.0008, 0.0026, s2.y * s2.y); long_ = clot ? 1.9 : streak ? 2.5 + 8.0 * min(1.0, length(go)) : 1.0 + 1.6 * min(1.0, length(go)); }
  float on = step(0.0, age) * step(age, life) * smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(mist || foot ? 0.25 : 0.75, 1.0, age / life)) * smoothstep(-0.03, 0.0, at.y);
  if (clot) on *= 1.0 - smoothstep(0.3, 0.85, age);      // (a lump comes apart into drops and mist)
  vec3 mid = aAt.xyz + at; vec4 mvPosition = viewMatrix * vec4(mid, 1.0); vec2 along = (viewMatrix * vec4(go, 0.0)).xy; float fast = length(along); along = fast > 1e-4 ? along / fast : vec2(0.0, 1.0);
  if (mist || foot) { float turn = s.y * 6.2831853 + (s2.x - 0.5) * age; along = vec2(cos(turn), sin(turn)); }
  mvPosition.xy += (along * position.y * mix(1.0, long_, clamp(fast * 2.0 + float(mist || foot), 0.0, 1.0)) + vec2(along.y, -along.x) * position.x) * big * step(0.001, on);
  vW = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz; vC = position.xy; vBit = vec4(s2 * 3.7 + s.xy, kind, age); vOn = vec2(on * show, hazeAt(-mvPosition.z)); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uTide, uBrine;
varying vec3 vW; varying vec2 vC; varying vec4 vBit; varying vec2 vOn;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vC), kind = vBit.z; if (r > 1.0 || vOn.x < 0.004) discard;
  // soft, and torn by noise that runs through it as it flies: no bit has an outline
  float soft = 1.0 - r * r, torn = texture2D(uNoise, vC * vec2(0.3, 0.13) + vBit.xy - vec2(0.0, vBit.w * 0.2)).r * 0.55 + texture2D(uNoise, vC * vec2(0.85, 0.32) + vBit.yx - vec2(0.0, vBit.w * 0.35)).g * 0.45, cover;
  if (kind < 0.5) cover = smoothstep(0.37, 0.56, torn - 0.2 * (1.0 - soft)) * smoothstep(0.0, 0.5, soft) * 0.72;
  else if (kind < 1.5) cover = soft * soft * smoothstep(0.3, 0.6, torn + 0.15 * soft) * 0.8;
  else if (kind < 2.5) cover = smoothstep(0.0, 0.5, soft) * 0.9;
  else cover = soft * soft * smoothstep(0.36, 0.7, torn + 0.12 * soft);
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW, v = normalize(cameraPosition - vW), m = normalize(uMoonDir);
  // lit as a cloud of drops is: from the moon's side and right through, bluer and darker where it is thick
  float thick = kind < 0.5 ? smoothstep(0.46, 0.66, torn) * (0.75 + 0.25 * vC.x) : 1.0, through = pow(max(0.0, dot(-v, m)), 4.0);
  vec3 light = uSky * 0.75 + uMoon * (0.55 + 0.9 * through) + uJellyColor * uJellyLight * 0.8 / (dot(to, to) + 0.03);
  vec3 col = mix(uBrine * 1.6 + uTide * vec3(0.12, 0.19, 0.22), uTide * (kind < 0.5 ? 1.05 : kind < 1.5 ? 1.15 : kind < 2.5 ? 0.7 : 0.45), thick) * light + uTide * 0.05 * uEmit;
  cover *= vOn.x * (1.0 - 0.6 * smoothstep(0.12, 0.04, length(cross(to, v))) * step(0.0, -dot(to, v)));      // (thinner before the jelly, so it hides no one)
  if (cover < 0.004) discard;
  gl_FragColor = vec4(mix(col, hazeOf(-v), vOn.y), cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Tide {
  constructor({ root, uniforms, awakeAt }, thins) {
    this.thins = thins; this.awakeAt = awakeAt; this.uT = uniforms.uT; this.uSwell = uniforms.uSwell; this.color = new THREE.Color(LOOK.color('shore-tide', '#dcecff'));
    const at = [], bit = [], bit2 = [], ix = [], own = rng(29); for (const kind of [3, 4, 0, 1, 2]) for (let i = 0; i < BITS[kind]; i++) { const k = at.length / 3, b = [own(), own(), own(), kind], c = [own(), own()]; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(x, y, 0); bit.push(...b); bit2.push(...c); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }      // (the mist first, so what flies through it stays sharp)
    const g = new THREE.InstancedBufferGeometry(); for (const [name, list, n] of [['position', at, 3], ['aBit', bit, 4], ['aBit2', bit2, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n)); g.setIndex(ix); g.instanceCount = 0;
    this.aAt = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.aHow = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3); g.setAttribute('aAt', this.aAt); g.setAttribute('aHow', this.aHow);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shore tide', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...uniforms, ...standsOut(), uTide: { value: this.color } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    m.name = 'the tide'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    bus.on('player_hurt', () => { this.landed = true; });
    this.columns = []; this.clear();
  }
  get turn() { return Math.floor((this.uT.value - TIDE.at) / TIDE.every); }
  clear() { this.front = -1; this.was = this.turn; this.columns.length = 0; this.uSwell.value.set(0, 0); for (const s of this.thins.list) if (s.whole) s.load = 0; }

  tick(run, dt) {
    if (run.phase !== 'explore') { if (this.front >= 0 || this.columns.length) this.clear(); return; }      // (once the Boss is up it is over)
    const turn = this.turn; if (turn !== this.was) { this.was = turn; this.start(); }
    if (this.front >= 0) {
      this.front += TIDE.pace * dt; let busy = false;
      for (const s of this.thins.list) {
        if (!s.whole || this.awakeAt(s.x, s.z) > 0.5 || this.front < Math.hypot(s.x, s.z) || this.done.has(s)) continue;
        busy = true; if (!s.load) { s.from.set(s.x, s.top, s.z); say('tide-rise', s.from.clone(), Math.min(1, s.r * 4)); }
        const was = s.load; s.load = Math.min(1, s.load + dt / TIDE.bulge); if (Math.floor(s.load * 5) > Math.floor(was * 5)) say('thin-crack', s.from.clone(), s.load);
        if (s.load >= 1) { this.done.add(s); this.burst(s, run); }
      }
      if (this.front > FAR && !busy) this.front = -1;
    }
    for (const c of this.columns) { c.t += dt; if (c.t < TIDE.stands) this.catch(c, run); }
    this.columns = this.columns.filter((c) => c.t < TIDE.gone);
  }
  start() { this.front = TIDE.from; this.done = new Set(); say('tide-swell', _c.set(0, 0.2, 0).clone(), 1); }
  burst(s, run) {
    const { player } = run, at = new THREE.Vector3(s.x, s.top, s.z), far = Math.hypot(player.position.x - s.x, player.position.z - s.z);
    this.thins.break(s, run, at); const c = { s, t: 0, hit: new Set(), own: Math.random() }; this.columns.push(c); this.catch(c, run);
    say('tide-burst', at, Math.min(1, s.r * 4));
    if (far < 0.8) juice.feel(far < 0.4 ? 'impact-big' : 'impact');
  }
  // whoever is on the patch, or over it no higher than the water goes: each of them once
  catch({ s, hit }, run) {
    const P = run.player.position, over = (p) => p.y > s.top - 0.08 && p.y < s.top + TIDE.tall && this.thins.holds(s, p), out = (p) => { _d.set(p.x - s.x, 0, p.z - s.z); return (_d.lengthSq() < 1e-8 ? _d.set(1, 0, 0) : _d.normalize()).clone(); };
    if (!hit.has(PLAYER) && !(run.polypT > 0) && over(P)) {
      hit.add(PLAYER); this.landed = false; bus.emit('damage_taken', { targetId: PLAYER, amount: TIDE.hurt, source: 'tide', knock: true, at: new THREE.Vector3(s.x, s.top, s.z) });
      if (this.landed) this.thins.thrown = true, bus.emit('knockback', { targetId: PLAYER, dir: out(P), force: TIDE.push, launch: TIDE.launch, slide: 0.16 });
    }
    for (const e of run.enemies.list) if (!e.dead && !e.under && !hit.has(e.id) && over(e.pos)) {
      hit.add(e.id); bus.emit('damage_taken', { targetId: e.id, amount: TIDE.bug, color: this.color, source: 'tide' });
      if (!e.dead && !e.proxy) bus.emit('knockback', { targetId: e.id, dir: out(e.pos), force: TIDE.bugThrow, lift: TIDE.lift });
    }
  }
  update() {
    const f = this.front, n = this.columns.length; this.uSwell.value.set(f, f < 0 ? 0 : Math.min(1, (f - TIDE.from) * 5, Math.max(0, FAR - f) * 2));
    this.mesh.geometry.instanceCount = n; if (!n) return;
    this.columns.forEach(({ s, t, own }, i) => { this.aAt.setXYZW(i, s.x, s.top, s.z, t); this.aHow.setXYZ(i, s.r, own * 7, TIDE.tall); }); this.aAt.needsUpdate = this.aHow.needsUpdate = true;
  }
}
