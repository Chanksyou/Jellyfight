// The Paleshore's hazard: the sea that was sealed in under the salt. Every second breath of the sleeper under the hill (shore.js SLEEP) squeezes it, and a swell runs
// out from the hill under the whole shore. It is seen as cold light in the cracks (`uSwell`, shore-salt.js) and does nothing where the salt is thick. Where only
// thin salt lies over it (`land.thins`: shore-crust.js Thins) it comes up: the skin bulges, bubbles rush and cracks race for `bulge` s, and then a column of
// water stands on the whole of that patch, hurts whoever is there or over it, the jelly and the bugs alike, and throws them up. A third whose river has been let go holds nothing back any more.
//
// It is never a Warning: cold, no outline, nothing that fills. `tick` is its rules, `update` how it looks. One draw, only while a column stands.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { SHARED } from './jungle-shader.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';

// Every number of it. All guesses, to be judged by playing. The one to change first: `hurt`
export const TIDE = {
  every: 24, at: 3,    // s from one swell to the next: two breaths, and it goes when the sleeper is full of air (shore-salts.js)
  from: 0.75,          // m from the middle that it starts, under the hill's edge
  pace: 0.6,           // m/s it runs out at: over 4 s from the hill to the shore's edge
  bulge: 1.1,          // s a patch bulges before it bursts
  stands: 0.55,        // s the column hurts
  gone: 1.3,           // s until the last of it is down
  tall: 0.36,          // m
  hurt: 3, launch: 0.95, push: 0.12,       // Health (before the stage's `power`), m/s up (a full jump is 0.63) and to the side, that the jelly gets
  bug: 30, lift: 0.9, bugThrow: 0.05,      // a bug's Health, m/s up, m to the side
};
const FAR = 4.4, MOST = 9, TAU = Math.PI * 2, _d = new THREE.Vector3(), _c = new THREE.Vector3();   // FAR: m, past the shore's furthest corner
const say = (what, pos, hard) => bus.emit('shore_sound', { what, pos, hard });

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aAt; attribute vec3 aHow;      // where it stands, and s since it burst; how wide the patch is, a number of its own, how high it goes
varying vec3 vW; varying vec4 vOf; varying float vAir;
void main() {
  float h = position.y, a = position.x * 6.2831853, t = aAt.w, up = 1.0 - pow(1.0 - min(1.0, t / 0.2), 3.0), down = smoothstep(${TIDE.stands.toFixed(2)} * 0.8, ${TIDE.gone.toFixed(2)}, t);
  float lump = texture2D(uNoise, vec2(position.x + aHow.y, h * 0.5 - t * 1.6)).g - 0.5, high = aHow.z * up * (1.0 - down * down);
  // wide where it breaks through, narrower as it climbs, and a round head that spreads and spills over
  float r = aHow.x * (0.95 - 0.38 * smoothstep(0.0, 0.45, h) + (0.2 + 0.3 * t) * smoothstep(0.45, 0.9, h)) * sqrt(max(0.0, 1.0 - pow(h, 7.0))) * mix(0.75, 1.0, up) * (1.0 + 0.55 * lump);
  vW = vec3(aAt.x + cos(a) * r, aAt.y - 0.01 + high * h * (1.0 + 0.45 * (texture2D(uNoise, vec2(position.x * 3.0 + aHow.y, t * 0.8)).r - 0.5) * h), aAt.z + sin(a) * r);
  vOf = vec4(position.x, h, t, aHow.y);
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uTide, uBrine;
varying vec3 vW; varying vec4 vOf; varying float vAir;
void main() {
  #include <logdepthbuf_fragment>
  float h = vOf.y, t = vOf.z; vec2 q = vec2(vOf.x * 2.0 + vOf.w, h * 0.16 - t * 0.55);      // long ropes of water, sliding up
  vec4 a = texture2D(uNoise, q), b = texture2D(uNoise, q * vec2(2.0, 1.7) + 0.3), f = texture2D(uNoise, vec2(vOf.x * 5.0 + vOf.w, h * 0.7 - t * 1.5)); float ropes = a.r * 0.3 + b.r * 0.35 + f.g * 0.35, spray = smoothstep(0.55, 1.0, h), old = smoothstep(0.45, ${TIDE.gone.toFixed(2)}, t);
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW, v = normalize(cameraPosition - vW), n = normalize(cross(dFdx(vW), dFdy(vW))), light = uSky * 0.7 + uMoon * 0.8 + uJellyColor * uJellyLight / (dot(to, to) + 0.02); float rim = 1.0 - abs(dot(n, v));
  // whole at the foot, going to rags at the head and as it falls; white where it is torn up, clear cold water between; and thinner before the jelly, so it hides no one
  float whole = smoothstep(-0.1 + 0.4 * spray + 0.75 * old, 0.25 + 0.4 * spray + 0.75 * old, ropes) * (1.0 - 0.6 * old), foam = clamp(smoothstep(0.47, 0.66, ropes + 0.1 * spray + 0.22 * smoothstep(0.16, 0.0, h)) + 0.3 * rim * rim * rim, 0.0, 1.0);
  whole *= mix(1.0, smoothstep(0.42, 0.56, f.g), smoothstep(0.55, 0.95, rim));      // (its edge is spray)
  whole *= 1.0 - 0.6 * smoothstep(0.12, 0.04, length(cross(to, v))) * step(0.0, -dot(to, v));
  vec3 col = mix(uBrine * 2.0 + uTide * vec3(0.05, 0.14, 0.165), uTide * 0.8, foam) * light + uTide * (vec3(0.03, 0.06, 0.08) + 0.26 * foam) * uEmit;
  float cover = whole * (0.62 + 0.33 * foam); if (cover < 0.01) discard;
  gl_FragColor = vec4(mix(col, hazeOf(-v), vAir), cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Tide {
  constructor({ root, uniforms, awakeAt }, thins) {
    this.thins = thins; this.awakeAt = awakeAt; this.uT = uniforms.uT; this.uSwell = uniforms.uSwell; this.color = new THREE.Color(LOOK.color('shore-tide', '#dcecff')); this.drops = LOOK.list('shore-tide-drops', ['#f4faff', '#cfe4f4', '#8fb6d0']);
    const around = 32, up = 18, at = [], ix = []; for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) { at.push(i / around, j / up, 0); if (i < around && j < up) { const k = j * (around + 1) + i; ix.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.instanceCount = 0;
    this.aAt = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.aHow = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3); g.setAttribute('aAt', this.aAt); g.setAttribute('aHow', this.aHow);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shore tide', transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { ...uniforms, uTide: { value: this.color } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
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
    const { fx, player } = run, at = new THREE.Vector3(s.x, s.top, s.z), far = Math.hypot(player.position.x - s.x, player.position.z - s.z);
    this.thins.break(s, run, at); const c = { s, t: 0, hit: new Set(), own: Math.random() }; this.columns.push(c); this.catch(c, run);
    say('tide-burst', at, Math.min(1, s.r * 4));
    if (far < 3) { fx.impact(at, this.color, 0.03, 10); for (const [n, size, speed] of [[12, 0.007, 0.95], [10, 0.0045, 0.6]]) fx.burst(_c.set(s.x, s.top + 0.03, s.z), this.drops, n, size, speed, s.top - 0.02); }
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
