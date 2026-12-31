// The Long Wave: now and then a wave comes to the Morrowstrand that is longer than all the others.
//
// It is told by the sea itself. First that goes quiet and draws off: the creeks run dry toward it, wet sand shines, and the hoppers that live there run uphill. Some 4 s
// later all of it comes back as one wave, up the beach and up the creeks, with a torn white front. What that hits it hurts and carries along, the jelly and the bugs alike;
// where the water is shallow a jump clears it, and anyone a little way up the sand never meets it: its shape, and so how far it gets, is `LONG` in coast-swell.js, the same for the shaders, the feet and
// the rules here. Then it runs off again.
//
// What the water's own surface can't show is the front's thrown water: some hundreds of soft bits along everywhere it will come, each with the moment it goes by there. So
// nothing is moved or uploaded here, only a clock. One draw, only while a wave runs.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { CELL, HALF, N, PLAY, rng } from './jungle-land.js';
import { SHARED, lit, standsOut } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { LONG, SWELL } from './coast-swell.js';

// Every number of its rules. First guesses, to be judged by playing; how high it comes and how fast is LONG. The ones to change first: `hurt`, `every`
export const WAVE = {
  first: 26, every: [50, 80],      // s into the night the first one leaves the open sea, and from one to the next
  from: -0.1, till: 0.36,          // s round the moment its front is there in which it hits
  deep: 0.02,                      // m of water over the ground under which it only wets the feet
  hurt: 3, push: 0.8, lift: 0.3, slide: 0.75,          // Health (before the stage's `power`), m/s along with it and up, and s without grip, that the jelly gets
  bug: 36, carry: 0.9, step: 0.05, drag: 0.03,           // a bug's Health; then for `carry` s, every `step` s, `drag` m along with it
  hears: 3.5,                      // m from the jelly that it is still heard
};
const BITS = { mist: 80, lip: 640, drop: 560, hopper: 90 }, KINDS = Object.keys(BITS), _d = new THREE.Vector3(), _a = new THREE.Vector3();
const mid = (i) => (i + 0.5) * CELL - HALF;

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
${SWELL}
uniform highp sampler2D uLand;
attribute vec4 aAt, aBit;      // where (x, z), when the front is there on the wave's clock (s), what it is; which way the wave goes there and how fast (x, z), two numbers of its own
varying vec3 vW; varying vec2 vC; varying vec4 vBit; varying vec3 vOn;
void main() {
  bool mist = aAt.w < 0.5, lip = aAt.w > 0.5 && aAt.w < 1.5, drop = aAt.w > 1.5 && aAt.w < 2.5, hopper = aAt.w > 2.5;
  vec2 way = normalize(aBit.xy), s = aBit.zw, p = aAt.xy; float age = uLong.x - aAt.z, fast_ = length(aBit.xy), life = 1.0, big = 0.0, show = 1.0, foot = -9.0; vec3 up = vec3(0.0, 1.0, 0.0), side = vec3(-way.y, 0.0, way.x), go = vec3(0.0);
  swellAt(p); float much = uLong.y * smoothstep(0.1, 0.5, surge.y);
  if (hopper) { age += 7.6 - 3.0 * s.x; life = 1.6 + 1.6 * s.y; }                // (they go while the sea does, each when it notices)
  else if (lip) { age += 0.12 - 0.16 * s.x; life = min(1.1, 0.42 / fast_) * (0.75 + 0.25 * s.y); }      // (they go along with the front)
  else if (drop) { age += 0.08 - 0.3 * s.x; life = 0.7; }
  else { age -= 0.3 * s.x; life = 1.7; }
  float k = age / life, on = step(0.0, age) * step(k, 1.0) * much; vec3 at = vec3(p.x, 0.0, p.y);
  if (on > 0.0) {
    if (hopper) { at.xz += way * 0.42 * age + side.xz * 0.05 * sin(age * 3.0 + s.y * 40.0); at.y = texture2D(uLand, onMap(at.xz)).r + 0.003 + 0.02 * abs(sin(age * (9.0 + 4.0 * s.x) + s.y * 9.0)); big = 0.0034 * smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.88, k); }
    else {
      float run = lip ? fast_ * 0.95 * age : drop ? (0.5 + 0.55 * s.y) * age : 0.26 * (1.0 - exp(-age * 2.2)); at.xz += way * run + (drop ? side.xz * (fract(s.x * 7.3) - 0.5) * 0.3 * age : vec2(0.0));
      float bed = texture2D(uLand, onMap(at.xz)).r, sea_ = seaAt(swellAt(at.xz)), top; if (!drop) on *= smoothstep(0.0, 0.012, sea_ - bed); sea_ = max(bed, sea_);      // (white water is on water)
      if (lip) { top = 0.03 * (0.4 + s.x) * sin(min(1.0, k * 1.15) * 3.1416); at.y = sea_ + top * 0.55; foot = sea_; big = 0.014 + 0.022 * s.y * s.y + 0.02 * k; show = smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.45, k); }
      else if (drop) { float rise = 0.34 + 0.5 * s.x * s.x; go = vec3(way.x * 0.7, rise - 3.4 * age, way.y * 0.7); at.y = max(bed, 0.045) + rise * age - 1.7 * age * age; show = step(bed, at.y) * smoothstep(1.0, 0.8, k); big = mix(0.0007, 0.0021, s.y * s.y); }
      else { foot = sea_; at.y = sea_ + 0.02 + 0.05 * k; big = 0.07 + 0.13 * k; show = 0.2 * smoothstep(0.0, 0.2, k) * smoothstep(1.0, 0.3, k); }
    }
  }
  on *= smoothstep(0.15, 0.6, distance(cameraPosition, at));
  // a lip lies along the front and stands up out of it; a drop is drawn out along its way; the rest face the eye
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); vec2 a = vec2(1.0, 0.0), b = vec2(0.0, 1.0); float wide = 1.0;
  if (lip) { a = (viewMatrix * vec4(side, 0.0)).xy; a = normalize(a + vec2(1e-4)) * (0.45 + 0.55 * length(a)); wide = 1.9; b *= 0.8 + 0.5 * s.x; }
  else if (drop) { vec2 l = (viewMatrix * vec4(go, 0.0)).xy; float fast = length(l); b = l / (fast + 1e-4); a = vec2(b.y, -b.x); b *= 1.0 + 3.0 * min(1.0, fast); }
  mvPosition.xy += (a * position.x * wide + b * position.y) * big * step(0.001, on);
  vW = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz; vC = position.xy; vBit = vec4(s * 3.7 + p, aAt.w, clamp(k, 0.0, 1.0)); vOn = vec3(on * show, hazeAt(-mvPosition.z), foot); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uFoam, uFire, uHopper;
varying vec3 vW; varying vec2 vC; varying vec4 vBit; varying vec3 vOn;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vC), kind = vBit.z, k = vBit.w; if (r > 1.0 || vOn.x < 0.004) discard;
  // soft, and eaten away by noise as it falls: no bit has an outline
  float soft = 1.0 - r * r, torn = texture2D(uNoise, vC * vec2(0.34, 0.16) + vBit.xy - vec2(0.0, k * 0.12)).r * 0.55 + texture2D(uNoise, vC * vec2(0.9, 0.45) + vBit.yx - vec2(0.0, k * 0.2)).g * 0.45, cover;
  if (kind < 0.5) cover = soft * soft * smoothstep(0.34, 0.7, torn + 0.12 * soft);
  else if (kind < 1.5) cover = smoothstep(0.4 + 0.16 * k, 0.56 + 0.12 * k, torn + 0.14 * soft - 0.1 * vC.y) * smoothstep(0.0, 0.45, soft);
  else cover = smoothstep(0.0, 0.5, soft) * 0.85;
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW, v = normalize(cameraPosition - vW), light = uSky * 0.66 + uMoon * (0.36 + 0.7 * pow(max(0.0, dot(-v, uMoonDir)), 4.0)) + uJellyColor * uJellyLight * 0.8 / (dot(to, to) + 0.03), col;
  if (kind > 2.5) col = uHopper * light;
  else { float thick = smoothstep(0.44, 0.66, torn), sparks = smoothstep(0.5, 0.68, texture2D(uNoise, vC * 0.8 + vBit.yx).b);
    col = uFoam * (kind < 0.5 ? 0.5 : kind < 1.5 ? 0.45 + 0.5 * thick : 0.55) * light + uFire * uEmit * (kind < 0.5 ? 0.14 : kind < 1.5 ? 0.14 + 0.8 * sparks * (0.6 - 0.4 * vC.y) : 0.4) * (1.0 - 0.6 * k); }      // (the sea-fire in it, brightest low down and as it breaks)
  cover *= smoothstep(0.0, 0.016, vW.y - vOn.z + 0.012 * (torn - 0.5)) * vOn.x * (1.0 - 0.6 * smoothstep(0.12, 0.04, length(cross(to, v))) * step(0.0, -dot(to, v)));      // (thinner before the jelly, so it hides no one)
  if (cover < 0.004) discard;
  gl_FragColor = vec4(mix(col, hazeOf(-v), vOn.y), cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// What the wave and the slip (coast-slip.js) do to whoever they catch: each once, hurt, and carried along. `n`: their table's numbers
export class Grip {
  constructor(n, source, color) { this.n = n; this.source = source; this.color = new THREE.Color(color); this.hit = new Set(); this.carried = []; bus.on('player_hurt', () => { this.landed = true; }); }
  has(id) { return this.hit.has(id); }
  clear() { this.hit.clear(); this.carried.length = 0; }
  // from: where it comes from; dir: which way it goes
  jelly(from, dir, launch) {
    const { n, source } = this; this.hit.add(PLAYER); this.landed = false; bus.emit('damage_taken', { targetId: PLAYER, amount: n.hurt, source, knock: true, at: from.clone() });
    if (this.landed) bus.emit('knockback', { targetId: PLAYER, dir: dir.clone(), force: n.push, launch, slide: n.slide });
  }
  // way(p, out): which way it goes at p, or null. More at once than `drag` would throw a bug off its feet (bug-crawl.js GRIP)
  bug(e, way) { this.hit.add(e.id); bus.emit('damage_taken', { targetId: e.id, amount: this.n.bug, color: this.color, source: this.source }); if (!e.dead && !e.proxy) this.carried.push({ e, way, t: 0, next: 0 }); }
  tick(dt) {
    const { n, carried } = this;
    for (let i = carried.length - 1; i >= 0; i--) {
      const c = carried[i], { e } = c; if (e.dead || (c.t += dt) > n.carry) { carried.splice(i, 1); continue; }
      if (c.t >= c.next && c.way(e.pos, _d)) { c.next += n.step; bus.emit('knockback', { targetId: e.id, dir: _d, force: n.drag * (1 - 0.5 * c.t / n.carry) }); }
    }
  }
}

export class LongWave {
  constructor({ root, uniforms, swell, land, seed }) {
    this.swell = swell; this.land = land; this.long = swell.uniforms.uLong.value; this.grip = new Grip(WAVE, 'long-wave', LOOK.color('coast-wave', '#cfe0f2')); this.along = (p, out) => this.way(p.x, p.z, out);
    // where its front is thrown up: everywhere it comes, more of it by the water's edge
    const random = rng(seed + 401), spots = [], at = [], bit = [];
    for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0), h = land.H[k], edge = land.shoreMap[k]; if (Math.max(Math.abs(x), Math.abs(z)) < PLAY + 0.1 && h > -0.16 && land.W[k] < 0.001 && LONG.high * swell.longShare(x, z) > h + 0.008) spots.push([x, z, Math.abs(edge) < 0.3 ? 1 : 0.3, h]); }
    for (const kind of KINDS) for (let n = 0, tries = 0; n < BITS[kind] && tries < 60000; tries++) {
      const [x0, z0, like, h] = spots[Math.floor(random() * spots.length)], x = x0 + (random() - 0.5) * CELL, z = z0 + (random() - 0.5) * CELL; if (random() > like || (kind === 'hopper' && h < -0.03)) continue;
      const way = this.way(x, z, _d); if (!way) continue; at.push(x, z, swell.longTime(x, z), KINDS.indexOf(kind)); bit.push(way.x * this.fast, way.z * this.fast, random(), random()); n++;
    }
    this.at = at;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = at.length / 4;
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aBit', new THREE.InstancedBufferAttribute(new Float32Array(bit), 4));
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'coast wave', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...uniforms, ...standsOut(), uHopper: { value: lit('coast-hopper', '#8f8a80') } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    m.name = 'the long wave'; m.visible = false; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    this.sleep();
  }
  // which way it goes here: to where it gets later; and how fast (m/s, `fast`). null where it goes nowhere
  way(x, z, out) { const e = 0.07, { swell } = this, a = swell.longTime(x + e, z) - swell.longTime(x - e, z), b = swell.longTime(x, z + e) - swell.longTime(x, z - e), l = Math.hypot(a, b); this.fast = Math.min(0.75, Math.max(0.2, 2 * e / l)); return l < 1e-4 ? null : out.set(a / l, 0, b / l); }
  get running() { return this.long.y > 0; }
  sleep() { this.end(); this.wait = WAVE.first; this.told = false; }
  end() { this.long.set(-1e3, 0); this.grip.clear(); this.heard = 0; this.mesh.visible = false; }
  start() { this.end(); this.long.set(LONG.begins, 1); this.wait = WAVE.every[0] + (WAVE.every[1] - WAVE.every[0]) * Math.random(); this.mesh.visible = true; this.listen = 0; }

  tick(run, dt) {
    if ((this.wait -= dt) <= 0 && !this.running && !(run.duration - run.t < LONG.ends - LONG.begins + 12)) this.start();      // (none so late that the night's end would cut it short)
    if (!this.running) return;
    if ((this.long.x += dt) > LONG.ends) { this.end(); return; }
    this.hear(run, dt);
    const { grip } = this, P = run.player.position;
    if (!(run.polypT > 0) && !grip.has(PLAYER) && this.reaches(P) && this.way(P.x, P.z, _d)) grip.jelly(_a.copy(P).addScaledVector(_d, -0.1), _d, WAVE.lift);
    for (const e of run.enemies.list) if (!e.dead && !e.under && !grip.has(e.id) && this.reaches(e.pos)) grip.bug(e, this.along);
    grip.tick(dt);
  }
  // whether its front has whoever is at p: it is going by here, deep enough to take hold, and they are not over it
  reaches(p) {
    const { swell, land } = this, s = this.long.x - swell.longTime(p.x, p.z); if (s < WAVE.from || s > WAVE.till || swell.longShare(p.x, p.z) < 0.3) return false;
    const y = swell.level(p.x, p.z); return y - land.at(p.x, p.z) > WAVE.deep && p.y < y + 0.004;
  }
  // it is heard from where it is nearest the jelly: as the sea goes, as the wave comes, and as it lands
  hear(run, dt) {
    if (this.heard > 2 || (this.listen -= dt) > 0) return; this.listen = 0.1;
    const P = run.player.position, { at } = this; let best = -1, near = 1e9; for (let i = 0; i < at.length; i += 4) { const d = (at[i] - P.x) ** 2 + (at[i + 1] - P.z) ** 2; if (d < near) { near = d; best = i; } }
    const s = this.long.x - at[best + 2], size = Math.max(0.15, 1 - Math.sqrt(near) / WAVE.hears), now = s > 0 ? 3 : s > -2.6 ? 2 : s > -LONG.quiet + 0.6 ? 1 : 0; if (now <= this.heard) return;
    this.heard = now; bus.emit('coast_sound', { kind: ['sea-draws-off', 'long-wave-comes', 'long-wave-lands'][now - 1], pos: { x: at[best], y: 0.03, z: at[best + 1] }, size });
    if (now === 1 && near < 0.5 && !this.told) { this.told = true; run.hud.toast('The sea draws off. Get up the sand', 3600); }      // (once a night, and only to one who stands where it will come)
    if (now === 3 && near < 0.8) juice.shake(0.25);
  }
}
