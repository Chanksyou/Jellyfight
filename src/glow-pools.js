// The firefly's glow (the lob word): a glowing Shot thrown from its tail in a slow, high arc; while
// it flies, a Warning (floor circle + dome) fills where it will land; it lands as a Blast and lies
// there as a glowing pool that drains the jelly's Health while it stands in it (overlapping pools
// add up; a jump over one is safe). Pools are one instanced draw (batch.js perInstance), lit by
// bloom alone (no lights), at most `most` at once: the oldest fades first. Nothing allocates per frame.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { batcher } from './batch.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, TeleMaterial, blastHits } from './vfx.js';
import { ground, groundMaterial } from './ground-look.js';

const LEVEL = 0.02;   // m: how far above or below a pool feet can stand and still burn
const FADE = 0.4;   // s a pool takes to fade out (at the end of its time, or retired early by a newer one)
const COOL = 0.7;   // s it takes to cool after the splash
const _v = new THREE.Vector3(), _p = new THREE.Vector3();

// the pool: burning venom. A dark liquid that churns, hot veins tearing open in it, blisters that swell and
// pop, and a ragged hot rim whose tips are where it stops hurting. It covers the floor (a Warning only tints it), so the
// two can't be mistaken for each other. Tint and fade come per pool; extra is its heat, 1 at the splash and 0 once it has cooled.
const venom = () => groundMaterial({
  level: LEVEL, blisters: true,
  uniforms: { uCrust: { value: new THREE.Color(LOOK.color('firefly-pool-crust', '#1c1203')) }, uBurn: { value: new THREE.Color(LOOK.color('firefly-pool-burn', '#e85200')) } },
  look: /* glsl */`
    uniform vec3 uCrust, uBurn;
    vec4 look(vec2 p, vec2 q, float into, float heat0, float t) {
      // it churns: slow liquid folding over itself, hot veins opening and closing where the dark skin on it tears
      vec2 way = p / max(length(p), 1e-5), fold = vec2(noise(q * 2.6 + t * 0.22), noise(q * 2.6 + 9.0 - t * 0.19));
      float body = noise(q * 3.4 + fold * 2.6 - t * 0.12), fine = noise(q * 9.0 + fold * 4.0 + t * 0.3);
      float vein = pow(1.0 - abs(2.0 * mix(body, fine, 0.25) - 1.0), 7.0) * (0.35 + 0.65 * smoothstep(0.35, 0.75, fold.x));
      vec3 b = blister(p); vein *= 1.0 - b.y * 0.8;
      float beat = 0.8 + 0.2 * sin(t * 3.0 + q.x - p.x);
      float rim = (1.0 - smoothstep(0.012, 0.05, into)) * (0.6 + 0.4 * noise(way * 7.0 - t * 0.6)), scald = 1.0 - smoothstep(0.0, 0.28, into);
      float heat = clamp(vein * beat + scald * 0.45 + body * 0.22 + b.x * 0.5 + heat0 * (0.5 + 0.5 * fine), 0.0, 1.0);
      vec3 col = mix(uCrust, uBurn, smoothstep(0.1, 0.6, heat));                          // dark, then ember,
      col = mix(col, vTint, clamp(smoothstep(0.5, 0.95, heat) + rim + b.x * 0.55, 0.0, 1.0));   // then the firefly's own yellow
      return vec4(col + vec3(0.7) * b.z, (0.88 + 0.12 * heat) * smoothstep(0.0, 0.012, into));
    }`,
});

export class GlowPools {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.lobs = [];     // in flight: { m (fx.orb), from, to, t, T, peak, r, dmg, drain, last, most, mark, from id }
    this.pools = [];    // on the floor: { m, at, r, t, last, drain, live }
    this.marks = [];    // pooled Warnings: { floor, vol, busy }
    this.geo = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
    this.ground = ground(scene, 'venom', venom);
    this.mat = this.ground.mat;
    this.color = new THREE.Color();
    this.sizzleT = 0;
  }

  // a pooled Warning: the floor circle and the dome over it, in the firefly's colour
  mark() {
    let M = this.marks.find((x) => !x.busy);
    if (!M) {
      const floor = new THREE.Mesh(this.geo, new TeleMaterial(hostile('firefly'), 'circle'));
      floor.renderOrder = 3;
      M = { floor, vol: this.fx.volume(hostile('firefly'), 'dome', _v.set(0, 0, 0), 1) };
      // All domes here use the same colour. Progress and fade travel per instance.
      M.vol.batchMaterial = this.domeMaterial ||= M.vol.material;
      Object.assign(this.domeMaterial.userData, { perInstance: true, extra: true, renderOrder: 4 });
      this.marks.push(M);
    }
    M.busy = true;
    this.scene.add(M.floor, M.vol);
    batcher.track(M.vol);
    return M;
  }
  unmark(M) { M.busy = false; this.scene.remove(M.floor, M.vol); }

  // the Shot leaves its tail at `from`, for the floor at `to` (p: the lob word's props, from: the bug's id). row: it is one of a sea firefly's
  // puffs, { late: s it lands after the first, hit: has one of them hurt you }, shared by the row but for `late`
  throw(from, to, p, id, source, row = null, late = 0) {
    const color = hostile(source), mark = this.mark();
    mark.floor.position.copy(to).setY(to.y + 0.003); mark.floor.scale.setScalar(p.radius);
    mark.vol.position.copy(to); mark.vol.scale.setScalar(p.radius);
    mark.floor.material.progress = mark.vol.material.progress = 0;
    const m = this.fx.orb(color, LOOK.num('firefly-lob-size', 0.007) * (row ? LOOK.num('sea-puff-size', 1.5) : 1));
    m.position.copy(from);
    this.lobs.push({ m, from: from.clone(), to: to.clone(), t: 0, T: p.flight + late, peak: p.peak, r: p.radius, row, seed: Math.random() * 6, cloudT: 0, dmg: p.dmg, drain: p.drain, last: p.last, most: p.most, mark, id, source, color, dripT: 0 });
    this.fx.impact(from, color, 0.012, 6);                                     // the release: a flash at its tail
    if (row) sfx.seaPuff(row.n++); else sfx.glowLob(p.flight);
  }

  update(dt, player, t) {
    if (!this.lobs.length && !this.pools.length) return;
    const glow = this.fx.glow, P = player.position;
    // in flight: across steadily, up and down in an arc `peak` over the line, Warning filling
    for (const L of this.lobs) {
      L.t += dt;
      const f = Math.min(1, L.t / L.T);
      L.m.position.lerpVectors(L.from, L.to, f);
      L.m.position.y += 4 * L.peak * f * (1 - f);
      this.fx.orbTick(L.m, dt, 1.3);
      if ((L.dripT -= dt) <= 0) { L.dripT = 0.07; glow.emit(L.m.position, L.color, 0.012, 0.003, 0.5, 0.9, _v.set(0, -0.06, 0), 0.6); }   // glow dripping off it as it goes
      if (L.row) this.cloud(L, dt, t, f);
      const k = 0.85 + 0.15 * Math.abs(Math.sin(t * (f > 0.7 ? 22 : 12)));
      L.mark.floor.material.progress = L.mark.vol.material.progress = f;
      L.mark.floor.material.opacity = k * LOOK.num('firefly-warning-opacity', 0.32);
      L.mark.vol.material.opacity = k * LOOK.num('firefly-dome-opacity', 0.26);
      if (f >= 1) this.land(L, player);
    }
    if (this.lobs.some((L) => L.done)) this.lobs = this.lobs.filter((L) => !L.done);

    // on the floor: each one drains while the jelly stands in it (feet on its surface); they add up
    const base = LOOK.num('firefly-pool-opacity', 1);
    this.ground.tick(dt);
    this.color.copy(hostile('firefly')).multiplyScalar(LOOK.num('firefly-pool-glow', 1.15));
    let drain = 0, from = null;
    for (const D of this.pools) {
      D.t -= dt;
      const fade = Math.min(1, Math.max(0, D.t) / FADE);   // full size from the splash: where it shows is where it hurts
      D.m.userData.color.copy(this.color);
      D.m.userData.opacity = base * fade;
      D.m.userData.extra = Math.max(0, 1 - (D.last - D.t) / COOL) ** 2;                  // white-hot as it splashes, then it cools dark
      if (D.live && D.t > FADE && player.grounded && Math.abs(P.y - D.at.y) < LEVEL && Math.hypot(P.x - D.at.x, P.z - D.at.z) < D.r) { drain += D.drain; from = D; }
      if (D.live && !juice.calm && Math.random() < dt * 5) this.spit(D);
      if (D.t <= 0) { this.ground.lift(D.m); D.done = true; }
    }
    if (this.pools.some((D) => D.done)) this.pools = this.pools.filter((D) => !D.done);
    if (drain > 0) {
      bus.emit('damage_taken', { targetId: PLAYER, amount: drain * dt, source: from.source, drain: true });
      if ((this.sizzleT -= dt) <= 0) { this.sizzleT = 0.25; this.fx.impact(_p.copy(P).setY(P.y + 0.01), this.color, 0.008, 3); sfx.glowSizzle(); }   // the jelly answers: it fizzes where it stands
    } else this.sizzleT = 0;
  }

  // a sea firefly's puff is no ball: beads of light rolling round each other in a cloud that spreads as it goes, and hangs in the air behind it
  cloud(L, dt, t, f) {
    const at = L.m.position, size = LOOK.num('firefly-lob-size', 0.007) * LOOK.num('sea-puff-size', 1.5) * (1 + 0.7 * f);
    for (let i = 0; i < 4; i++) { const a = t * (5 + i) + i * 1.7 + L.seed, b = t * 3.1 + i * 2.3; this.fx.glow.hold(_p.set(at.x + Math.cos(a) * Math.cos(b) * size * 1.7, at.y + Math.sin(b) * size * 1.4, at.z + Math.sin(a) * Math.cos(b) * size * 1.7), L.color, size * (3 - 0.35 * i), 0.7); }
    if ((L.cloudT -= dt) > 0) return;
    L.cloudT = 0.07; this.fx.puff(at, this.mist, size * 1.9, 0.7, 0.4);
  }
  get mist() { return LOOK.color('sea-puff-mist', '#c8d060'); }

  // a blister pops somewhere on it: a hot bead jumps up and falls back, and a mote of its glow drifts off
  spit(D) {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * D.r * 0.85, glow = this.fx.glow;
    _p.set(D.at.x + Math.cos(a) * d, D.at.y + 0.004, D.at.z + Math.sin(a) * d);
    glow.emit(_p, this.color, 0.009, 0.003, 0.4, 1, _v.set((Math.random() - 0.5) * 0.08, 0.22 + Math.random() * 0.12, (Math.random() - 0.5) * 0.08), 1.4);
    glow.emit(_p, this.mat.uniforms.uBurn.value, 0.014, 0.004, 0.9, 0.5, _v.set(0, 0.05, 0), 0);
  }

  // it lands: a Blast where it comes down, then the pool (the oldest goes if there are too many)
  land(L, player) {
    L.done = true;
    this.fx.free(L.m);
    this.unmark(L.mark);
    const at = L.to, R = L.r, hurt = !L.row?.hit && blastHits(at, R, player.position, player);
    if (hurt && L.row) L.row.hit = true;
    this.fx.impact(_p.copy(at).setY(at.y + 0.01), L.color, R * 0.3, 14);
    this.fx.ring(_p.copy(at).setY(at.y + 0.003), L.color, R, 0.35);          // the Blast's real reach
    for (let k = 0; k < 10; k++) {                                             // glow splashed up and falling back
      const a = k * 0.63 + Math.random() * 0.4, life = 0.5 + Math.random() * 0.3, vy = 0.3 + Math.random() * 0.2;
      if (this.pools.length >= 6 && k % 2) continue;   // thin only the extra spray, keeping the random sequence
      this.fx.glow.emit(_p.copy(at).setY(at.y + 0.005), L.color, 0.012, 0.003, life, 1, _v.set(Math.cos(a) * 0.25, vy, Math.sin(a) * 0.25), 1.6);
    }
    if (L.row) { sfx.seaBurst(L.row.down++, hurt); for (let i = 0; i < 5; i++) this.fx.puff(_p.set(at.x + Math.cos(i * 1.26 + L.seed) * R * 0.45, at.y + 0.015, at.z + Math.sin(i * 1.26 + L.seed) * R * 0.45), this.mist, R * 0.5, 0.6 + 0.06 * i, 0.4); }
    else sfx.glowLand(hurt);
    juice.feel(hurt ? 'impact' : 'hit');
    if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: L.dmg, source: L.source, from: L.id, at: at.clone() });
    const live = this.pools.filter((D) => D.live);
    for (let i = 0; i <= live.length - L.most; i++) { live[i].live = false; live[i].t = Math.min(live[i].t, FADE); }   // the oldest fade first
    const m = this.ground.lay(at, R); m.userData.extra = 1;
    this.pools.push({ m, at: at.clone(), r: R, t: L.last, last: L.last, drain: L.drain, live: true, source: L.source });
  }

  // the jelly's pools still drain this much a second where it stands (stories)
  drainAt(pos) { return this.pools.reduce((s, D) => s + (D.live && D.t > FADE && Math.hypot(pos.x - D.at.x, pos.z - D.at.z) < D.r ? D.drain : 0), 0); }

  // shown once while the game builds its shaders (main.js warmUp), so the first lob doesn't stall a phone
  warm(on, at) {
    if (!on) { this.clear(); return; }
    const M = this.mark(), m = this.ground.lay(at, 0.05);
    M.floor.position.copy(at); M.vol.position.copy(at); M.vol.scale.setScalar(0.05);
    m.userData.color.set(1, 1, 1); m.userData.opacity = 1;
    this.pools.push({ m, at: at.clone(), r: 0.05, t: 0, drain: 0, live: false, last: 0 });
  }

  clear() {
    for (const L of this.lobs) { this.fx.free(L.m); this.unmark(L.mark); }
    for (const M of this.marks) if (M.busy) this.unmark(M);
    for (const D of this.pools) this.ground.lift(D.m);
    this.lobs = []; this.pools = [];
  }
}
