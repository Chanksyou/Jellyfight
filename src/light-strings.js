// The sea firefly's string of lights (the light-string word): it hangs one light after another in the air behind it as it flies past you, joined by a
// thread of glow. They hang still a moment, then a spark runs down the thread the way it flew, and each light it reaches swells and bursts: a small
// Blast round where it hangs. Nothing is marked on the ground and nothing stays behind. One string can hurt you once.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, blastHits } from './vfx.js';

const _p = new THREE.Vector3(), _v = new THREE.Vector3(), { sin, cos, min, max, PI } = Math;
const SWELL = 1.5;   // lights ahead of the spark that one starts to swell

export class LightStrings {
  constructor(scene, fx) { Object.assign(this, { scene, fx, list: [] }); }   // list: { e, id, p, source, lights: [{ m (fx.orb), at, done }], t, fuse (s since the last was hung, null while it draws), hit }
  // e begins a string (p: the word's props); hang() adds a light at `at`
  start(e, p) { const s = { e, id: e.id, p, source: e.type, lights: [], t: 0, fuse: null, down: 0, hit: false }; this.list.push(s); return s; }
  hang(s, at) {
    const m = this.fx.orb(hostile(s.source), LOOK.num('sea-light-size', 0.012)); m.position.copy(at);
    s.lights.push({ m, at: at.clone(), done: false });
    this.fx.glow.emit(at, hostile(s.source), 0.05, 0.02, 0.25, 0.9);
    sfx.seaHang(s.lights.length - 1);
  }
  update(dt, player) {
    if (!this.list.length) return;
    const glow = this.fx.glow, size = LOOK.num('sea-light-size', 0.012);
    for (const s of this.list) {
      s.t += dt;
      const { lights, p } = s, col = hostile(s.source), n = lights.length;
      if (s.fuse === null && (s.e.dead || s.e.id !== s.id || s.e.state !== 'string')) s.fuse = 0; else if (s.fuse !== null) s.fuse += dt;   // it has flown the whole of it (or was stopped): what hangs there goes off
      const spark = s.fuse === null ? -9 : (s.fuse - p.hold) / p.apart;   // which light it has got to
      for (let i = 0; i < n; i++) {
        const L = lights[i]; if (L.done) continue;
        const near = max(0, min(1, 1 - (i - spark) / SWELL)), beat = 1 + 0.12 * sin(s.t * 9 - i * 0.8), k = beat * (1 + 1.6 * near * near);
        L.m.position.y = L.at.y + 0.004 * sin(s.t * 4 + i); L.m.scale.setScalar(size * k);
        glow.hold(L.m.position, col, size * 5.5 * k, 0.75);
        if (i + 1 < n) for (const u of [0.33, 0.67]) glow.hold(_p.lerpVectors(L.at, lights[i + 1].at, u).setY(_p.y - 0.006), col, size * 1.3, 0.5);   // the thread, hanging a little between them
        if (spark >= i) this.burst(s, L, player);
      }
      if (spark > -SWELL && spark < n - 1) {   // the spark: a fat ball of light that comes along the thread
        const at = max(0, spark), i = min(n - 1, at | 0), q = spark < 0 ? 1 + spark / SWELL : 1;
        glow.hold(_p.lerpVectors(lights[i].at, lights[min(n - 1, i + 1)].at, at - i), this.pale, size * 7 * q * (1 + 0.2 * sin(s.t * 40)), 1);
      }
      if (s.fuse !== null && lights.every((L) => L.done)) s.done = true;
    }
    if (this.list.some((s) => s.done)) this.list = this.list.filter((s) => !s.done);
  }
  get pale() { return this._pale ||= new THREE.Color(LOOK.color('sea-light-spark', '#fff6c8')); }
  burst(s, L, player) {
    const { radius: R, dmg } = s.p, { at } = L, col = hostile(s.source), hurt = !s.hit && blastHits(at, R, player.position, player);
    L.done = true; this.fx.free(L.m); if (hurt) s.hit = true;
    this.fx.impact(at, col, R * 0.45, 6);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + s.down, up = i % 2 ? 0.5 : -0.35; this.fx.glow.emit(_p.copy(at), col, 0.013, 0.003, 0.22, 1, _v.set(cos(a), up, sin(a)).normalize().multiplyScalar(R / 0.17), 0.3); }   // a ball of sparks, out as far as it hurts
    this.fx.puff(at, LOOK.color('sea-light-mist', '#c8d060'), R * 0.6, 0.5, 0.35);
    sfx.seaBurst(s.down++, hurt);
    if (!hurt) return;
    juice.feel('impact');
    bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: s.source, from: s.id, at: at.clone() });
  }
  clear() { for (const s of this.list) for (const L of s.lights) if (!L.done) this.fx.free(L.m); this.list = []; }
}
