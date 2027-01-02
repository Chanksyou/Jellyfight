// A Blight: in the new world a Treasure turns up with the corruption grown over it, as something of that land (blight-looks.js). Four hits break it, however
// hard each one is; then it bursts, the Treasure is left standing where it was, and the bugs it held are thrown out at the jelly. It stands till it is broken: one
// at a time (run.js scheduleTreasures), and the Boss's arrival withers it. What comes out of each, its name and its numbers: content/waves.kdl `blights`.
//
// To the jelly's attacks it is a target like an Elite (enemies.js addProxy), so every jelly type and Treasure can hit it, but not a kill: no XP, no count.
// What counts as a hit: anything that lands. Not a Burn, Poison, Bleed or a trail (`tick`, `dot`), not a hit passed on (`pass`), and a burst that lands all at once is one (`gap`).
import * as THREE from 'three';
import { CONTENT } from './content.js';
import { HITS, SCALE, blightLook } from './blight-looks.js';
import { Creep } from './blight-creep.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const R = SCALE * 0.92, TALL = SCALE * 2.45, THROW = 0.4, _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), { min, max, sin, cos, exp, random, PI } = Math;
const LANDS = ['jungle', 'mire', 'shore', 'coast'];

// its heartbeat at `p` (0 to 1 through a beat): two knocks, the second softer, then a rest
const knock = (p, at, wide) => exp(-(((p - at) / wide) ** 2)), heart = (p) => knock(p, 0.16, 0.075) + 0.55 * knock(p, 0.4, 0.085);

export class Blight {
  // land: 1 to 4. send(type, at): a bug of this act let out there (run.js). freed(blight): it has broken, its Treasure is to be shown
  constructor(scene, enemies, fx, land, { send, freed, ground = null }) {
    Object.assign(this, { scene, enemies, fx, land, send, freed }); this.conf = CONTENT.waves.blights; this.def = this.conf.acts[land];
    this.hp = 0; this.maxHp = HITS; this.r = R; this.position = new THREE.Vector3(); this.active = false; this.away = 0; this.out = [];
    this.color = new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c')); this.gold = new THREE.Color(LOOK.color('blight-gold', '#ff9a1e')); this.chips = LOOK.list(`blight-chips-${LANDS[land - 1]}`, ['#8a6a4c', '#3c1a1c']);
    const look = blightLook(LANDS[land - 1]); this.u = look.u; this.mesh = this.holder = new THREE.Mesh(look.geo, look.mat); Object.assign(this.mesh, { name: 'blight', visible: false, frustumCulled: false }); Object.assign(this.mesh.userData, { noCollide: true, noCameraFade: true }); scene.add(this.mesh); this.creep = new Creep(scene, ground);
    // solid to the jelly, as an Elite's body is (elites.js fill)
    this.brain = { get hidden() { return !me.active || me.born < 0.3; }, model: { chest: this.position, solid: (S) => { const p = this.position; S.at(p.x, p.y, p.z, R); S.at(p.x, p.y + TALL * 0.7, p.z, R * 0.7); } } }; const me = this;
  }
  get immune() { return !this.active || this.asleep || this.born < 0; }   // (`born` below 0: the corruption is still creeping in over the light, and there is nothing yet to hit: blight-creep.js)
  get name() { return this.def.name; }
  // as a Treasure's chest answers, for its line on screen (run.js treasureLine)
  get opening() { return null; }
  get timed() { return false; }
  get pos() { return this.position; }
  center(out = new THREE.Vector3()) { return out.copy(this.position).setY(this.position.y + TALL * 0.45); }

  // n: how many have stood before it this act, from 0 (which bugs it holds)
  show(at, n, { slot = null, gift = false, hits = 0, sink = 0, quiet = false } = {}) {
    Object.assign(this, { n, slot, gift, sink, veil: 0, hp: HITS - hits, active: true, asleep: false, dead: false, born: quiet || juice.calm ? 9 : gift ? 0 : -this.creep.time, wither: 0, t: random() * 9, heart: random(), wait: 0, kick: 0, kickV: 0, dir: 0, turn: random() * PI * 2, pingT: 1.2, moteT: 0, nudge: 3 });
    this.position.copy(at); this.mesh.visible = true;
    const g = this.u.uGone.value; for (let i = 0; i < HITS; i++) g.setComponent(i, i < hits ? 9 : -1); this.u.uCrack.value = this.crack(); this.u.uFlash.value = this.u.uWither.value = 0; this.pose();
    this.entry = this.enemies.addProxy(this);
    this.creep.stop(); if (quiet) return;
    if (this.born < 0) { this.creep.start(at); sfx.blightCreep(this.creep.time); } else this.rises();      // (a first run's first, which a stop shows at once, and with Reduce effects: it is just there)
  }
  rises() { sfx.blightRise(); this.fx.impact(this.center(_a), this.color, 0.11, 22); this.fx.burst(_a, this.chips, 12, 0.009, 0.6, this.position.y); const say = this.closed; this.closed = null; say?.(); }
  crack() { return (HITS - this.hp) / HITS * 0.9; }
  drop() { this.active = false; if (this.entry) { this.entry.dead = true; this.enemies.byId.delete(this.entry.id); this.entry = null; } }
  // gone at once (a new run, the Boss's arena)
  hide() { this.drop(); this.away = 0; this.out.length = 0; this.mesh.visible = false; this.creep.stop(); this.closed = null; }
  // the Boss is coming: it shrivels where it stands, and what it held with it
  shrivel() { if (!this.active) return; this.drop(); this.closed = null; this.wither = 1e-3; this.away = 1.2; }

  damage(amount, color, feedback = {}) {
    if (this.immune || feedback.tick || feedback.dot || feedback.pass || this.wait > 0) return;
    this.wait = this.conf.gap; const i = HITS - this.hp, P = this.enemies.player?.position, c = this.center(_a); this.hp--;
    this.u.uGone.value.setComponent(i, 0); this.u.uCrack.value = this.crack(); this.u.uFlash.value = juice.calm ? 0.3 : 1; this.kickV = 9; if (P) this.dir = Math.atan2(c.x - P.x, c.z - P.z);
    this.fx.burst(c, this.chips, 7 + 3 * i, 0.009, 0.65, this.position.y); this.fx.impact(c, this.gold, 0.055 + 0.018 * i, 10 + 4 * i);
    if (this.hp > 0) { sfx.blightCrack(i); juice.feel('impact'); this.fx.number(c.setY(this.position.y + TALL * 0.8), `${this.hp} more`, LOOK.color('blight-count', '#ffe2a8'), 15); return; }
    this.dead = true; this.active = false; this.entry = null; this.away = 3;      // (its pieces fly and sink: blight-looks.js)
    sfx.blightBreak(); juice.feel('impact-big'); this.fx.impact(c, this.color, 0.19, 34); this.fx.burst(c, this.chips, 22, 0.012, 1, this.position.y);
    for (let k = 0; k < 14; k++) this.fx.glow.emit(c, k % 2 ? this.gold : this.color, 0.014, 0.003, 0.5 + 0.5 * random(), 1, _b.set(random() - 0.5, 0.35 + 0.5 * random(), random() - 0.5).multiplyScalar(0.5), 0.35);
    this.freed(this); this.release(P);
  }

  // its bugs, out of it all round and a little toward the jelly, each thrown clear before it turns on it
  release(P) {
    const held = this.def.out[min(this.n, this.def.out.length - 1)], toward = P ? Math.atan2(P.x - this.position.x, P.z - this.position.z) : 0;
    for (let k = 0; k < held.count; k++) {
      const a = toward + ((k + 0.5) / held.count - 0.5) * PI * 1.5, dir = new THREE.Vector3(sin(a), 0, cos(a)), e = this.send(held.type, _b.copy(this.position).addScaledVector(dir, 0.03).setY(this.position.y + 0.05));
      if (!e) continue;
      if (!e.T.fly) { e.vy = 0.55; e.grounded = false; e.thrown = true; }
      this.out.push({ e, dir, t: 0 });
    }
  }

  pose() {
    const b = max(0, min(1, this.born / 0.9)), up = b >= 1 ? 1 : this.born < 0 ? 1e-3 : 1 + 2.2 * (b - 1) ** 3 + 1.2 * (b - 1) ** 2, w = this.wither, beat = juice.calm || w ? 0 : LOOK.num('blight-pulse', 0.11) * heart(this.heart), k = this.kick;
    this.mesh.scale.set(SCALE * up * (1 + beat - k * 0.5), SCALE * up * (1 + beat * 0.45 + k) * (1 - 0.8 * w), SCALE * up * (1 + beat - k * 0.5));
    this.mesh.position.copy(this.position); this.mesh.position.y -= this.sink + 0.02 * (1 - up) + 0.04 * w; 
    this.mesh.quaternion.setFromAxisAngle(_b.set(cos(this.dir), 0, -sin(this.dir)), k * 0.5); this.mesh.quaternion.multiply(_q.setFromAxisAngle(UP, this.turn));
  }

  // is it between the camera and the jelly? (its middle line, against the line from one to the other)
  hides(eye, P) {
    const c = this.position, dx = P.x - eye.x, dz = P.z - eye.z, k = ((c.x - eye.x) * dx + (c.z - eye.z) * dz) / (dx * dx + dz * dz || 1);
    if (k <= 0 || k >= 1) return false;
    const y = eye.y + (P.y + 0.05 - eye.y) * k; return y < c.y + TALL * 1.1 && Math.hypot(eye.x + dx * k - c.x, eye.z + dz * k - c.z) < R * 1.3;
  }

  // every frame, whatever the run is doing: `player` is the jelly, `eye` where the camera is
  update(dt, player, eye) {
    for (let i = this.out.length - 1; i >= 0; i--) {      // the bugs it threw, still on their way out
      const o = this.out[i]; o.t += dt; if (o.t > THROW || o.e.dead) { this.out.splice(i, 1); continue; }
      this.enemies.move(o.e, o.dir, dt * 0.85 * (1 - o.t / THROW));
    }
    const P = player.position || player; this.creep.update(dt, this.active, P, this.fx.glow);
    if (!this.mesh.visible) return;
    const g = this.u.uGone.value; for (let i = 0; i < HITS; i++) { const v = g.getComponent(i); if (v >= 0) g.setComponent(i, v + dt); }
    this.t += dt; this.heart = (this.heart + dt * LOOK.num('blight-heart-rate', 0.85) * (1 + 0.3 * (HITS - this.hp))) % 1;      // (faster with every hit)
    const throb = this.active ? heart(this.heart) * (juice.calm ? 0.3 : 1) : 0; this.u.uPulse.value = throb * LOOK.num('blight-pulse-glow', 1.1); this.u.uFlash.value *= exp(-14 * dt);
    if (!juice.calm) { this.kickV += (-420 * this.kick - 16 * this.kickV) * min(dt, 1 / 40); this.kick = max(-0.25, min(0.25, this.kick + this.kickV * min(dt, 1 / 40))); }
    if (this.wither) this.u.uWither.value = this.wither = min(1, this.wither + dt);
    this.veil += ((eye && this.hides(eye, player.position || player) ? LOOK.num('blight-veil', 0.72) : 0) - this.veil) * (1 - exp(-9 * dt)); this.u.uVeil.value = this.veil;
    if (!this.active) { if ((this.away -= dt) <= 0) this.mesh.visible = false; if (this.wither) this.pose(); return; }
    const creeping = this.born < 0; this.born += dt; this.wait = max(0, this.wait - dt); this.pose();
    if (creeping) {      // the Treasure's light, still there to be seen, and less of it with every strand
      const k = 1 - this.creep.over; this.fx.glow.hold(_a.copy(this.position).setY(this.position.y + 0.035), this.gold, 0.1 + 0.12 * k * (0.7 + 0.55 * heart(this.heart)), 0.15 + 0.75 * k);
      if (this.born >= 0) this.rises(); return;
    }
    const hurt = (HITS - this.hp) / HITS, c = this.center(_a), breathe = 0.7 + 0.55 * throb;
    this.fx.glow.hold(c, this.color, LOOK.num('blight-halo', 0.16) * breathe, 0.35 * (1 - hurt)); if (hurt) this.fx.glow.hold(c, this.gold, 0.24 * breathe * (0.5 + hurt), 0.5 * hurt);
    if ((this.moteT -= dt) <= 0) {      // corruption smoking off it, and more and more gold as it opens
      this.moteT = 0.16 + 0.2 * random(); const a = random() * PI * 2;
      this.fx.glow.emit(_b.set(this.position.x + sin(a) * R, this.position.y + random() * TALL, this.position.z + cos(a) * R), random() < hurt ? this.gold : this.color, 0.009, 0.002, 1.1, 0.9, _v.set(sin(a) * 0.01, 0.05 + 0.04 * random(), cos(a) * 0.01), -0.02);
    }
    if (this.nudge > 0 && (this.pingT -= dt) <= 0) { this.nudge--; this.pingT = 2.4; sfx.treasurePing(0); }      // (a few pings as it turns up, and then it waits)
    for (const e of this.enemies.list) {      // bugs go round it
      if (e.dead || e.proxy || e.under || e.T.fly) continue;
      const x = e.pos.x - c.x, z = e.pos.z - c.z, d = Math.hypot(x, z), deep = R + e.r - d;
      if (deep > 0 && Math.abs(e.pos.y - this.position.y) < TALL) this.enemies.move(e, _b.set(x / (d || 1), 0, z / (d || 1)), min(deep, 0.5 * dt));
    }
  }

  // for a save (run.js progress), and back from it
  kept() { return this.active ? { at: this.position.toArray(), hits: HITS - this.hp, n: this.n, slot: this.slot, gift: this.gift, sink: this.sink } : null; }
  restore(k) { if (k) this.show(_a.fromArray(k.at), k.n, { ...k, quiet: true }); }
}
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
