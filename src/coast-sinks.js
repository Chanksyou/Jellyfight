// Sinking sand: patches of low ground (`land.sinks`: coast-land.js) with water held in them. It shines like wet sand where all round is dry.
//
// It takes the jelly's feet: the longer it stays, the deeper it is in and the slower it goes, and once it is deep the sand's weight hurts, once a second. Swimming on does not
// get it out for long; a jump does, at once. Bugs that walk do not jump: well in, they are held, go down and are gone. An Elite is too strong for it, and what flies never knows.
//
// How a patch looks is the sand's own shader (coast-sand.js `swirlAt`): wet sand that turns slowly in to its middle inside a lip that crumbles. The ground picture's blue tells it where
// to look at all; no draw of its own.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';

// Every number of its rules. First guesses, to be judged by playing. The ones to change first: `takes`, `hurt`
export const SINK = {
  takes: 2.6, lets: 0.5,           // s until the jelly is in as deep as it goes, and until it is up again once it is out
  slow: [0.35, 0.9],               // the share of its speed it loses, from its first moment in to the deepest
  deep: 0.55, hurt: 2, every: 1,   // from this share of the way down on: Health (before the stage's `power`), and s between
  down: 0.045,                     // m the jelly's body stands lower when it is in deepest
  bug: 2.4, in: 0.8,               // s until a bug it holds is gone; how far in from the rim (share of the way to the middle) it is held
};
const BEAT = 0.1;

export class Sinks {
  constructor({ land, uniforms }) { this.land = land; this.swirl = uniforms.uSwirl; this.list = land.sinks; this.color = new THREE.Color(LOOK.color('coast-sink', '#6d6470')); this.bugs = []; this.depth = this.beat = this.pain = 0; this.told = false; }
  // whether p is on one, further in than `share` of the way from its middle to its rim
  in(p, share = 1) { for (const s of this.list) { const x = p.x - s.x, z = p.z - s.z, d = Math.hypot(x, z); if (d < s.r * 1.3 && d < s.edge(Math.atan2(z, x)) * share && Math.abs(p.y - this.land.at(p.x, p.z)) < 0.04) return true; } return false; }
  say(kind, p, size) { bus.emit('coast_sound', { kind, pos: { x: p.x, y: p.y, z: p.z }, size }); }

  sleep() { this.told = false; this.end(); }
  end() { this.depth = this.beat = this.pain = 0; for (const b of this.bugs) this.free(b); this.bugs.length = 0; }
  free(b) { b.e.mesh.position.y = b.y; }

  tick(run, dt) {
    const { player } = run, P = player.position, beat = (this.beat -= dt) <= 0; if (beat) this.beat = BEAT;
    const held = player.grounded && !(run.polypT > 0) && this.in(P);
    if (held) {
      if (!this.depth) this.say('sand-takes-foot', P, 0.4);
      this.depth = Math.min(1, this.depth + dt / SINK.takes);
      if (beat) bus.emit('status_applied', { targetId: PLAYER, status: 'slow', strength: SINK.slow[0] + (SINK.slow[1] - SINK.slow[0]) * this.depth, duration: BEAT * 2.5 });
      if (!this.told && this.depth > 0.25) { this.told = true; run.hud.toast('The sand has your feet. Jump out', 3200); }
      if (this.depth > SINK.deep && (this.pain -= dt) <= 0) { this.pain = SINK.every; bus.emit('damage_taken', { targetId: PLAYER, amount: SINK.hurt, source: 'sinking-sand', at: P.clone() }); }
    } else if (this.depth) {
      if (this.depth > 0.2 && !player.grounded) { this.say('sand-lets-go', P, this.depth); run.fx.burst(P, [this.color], Math.round(4 + 8 * this.depth), 0.004, 0.35, this.land.at(P.x, P.z)); this.depth = 0; }
      this.depth = Math.max(0, this.depth - dt / SINK.lets); this.pain = 0;
    }
    if (beat) for (const e of run.enemies.list) if (!e.dead && !e.proxy && !e.elite && !e.under && !e.T.fly && e.grounded !== false && !this.bugs.some((b) => b.e === e) && this.in(e.pos, SINK.in)) { this.bugs.push({ e, t: 0, y: e.mesh.position.y }); this.say('sand-takes-foot', e.pos, 0.25); }
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      const b = this.bugs[i], { e } = b;
      if (e.dead || (b.t < SINK.bug && !this.in(e.pos))) { if (e.dead && b.t >= SINK.bug && run.enemies.list.includes(e)) continue; this.free(b); this.bugs.splice(i, 1); continue; }      // (killed or knocked out of it. What has gone under stays there)
      b.t += dt; e.mesh.position.y = b.y - e.r * 2.4 * Math.min(1, b.t / SINK.bug) ** 1.3; if (!beat) continue;
      bus.emit('status_applied', { targetId: e.id, status: 'trap', duration: BEAT * 2.5 });
      if (b.t >= SINK.bug) bus.emit('damage_taken', { targetId: e.id, amount: e.maxHp ?? e.hp, color: this.color, source: 'sinking-sand', feedback: { tick: true, dot: true } });
    }
  }
  // the body stands lower the deeper it is in (its place, and what can hit it, stay where they were)
  // (and the sand goes on turning, but with Reduce effects. Round in 1000 s, where every picture of it in the shader has come round too)
  update(dt, view) { if (!juice.calm) this.swirl.value = (this.swirl.value + dt) % 1000; const p = view?.player; if (this.depth && p && !p.spin) p.mesh.position.y = p.position.y - SINK.down * this.depth; }
  // where they lie, in the ground picture's blue: soft, and ragged once the shader has torn it
  shade(q, px, m) {
    q.fillStyle = 'rgb(0,0,26)';
    for (const s of this.list) for (let k = 0; k < 10; k++) { q.beginPath(); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r = s.edge(a) * (1.3 - 0.06 * k); q.lineTo(px(s.x + Math.cos(a) * r), px(s.z + Math.sin(a) * r)); } q.fill(); }
  }
}
