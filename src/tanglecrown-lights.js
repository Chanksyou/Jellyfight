// The seven soldiers' lights caught in the Tanglecrown's flanks (src/tanglecrown.js drives them, tanglecrown-model.js draws them:
// one row of its small texture says where each is, so held, loose or flying home they are part of its body's one draw).
//
// Each is a small jelly, asleep. The first of them are the player's own dead (deaths.js `pastSelves`), in the colours they
// wore; the rest are nobody's. In each of its openings its side cracks over one of them (`offered`): touched, it comes
// loose, swims with the jelly (`with`) and takes the next hit for it, then goes out (`used`). One at a time.
// Beaten, it lets go of every light that is left, and they fly home up the hole (`home`).
import * as THREE from 'three';
import { LIGHTS, NB } from './tanglecrown-model.js';
import { pastSelves } from './deaths.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const { sin, cos, exp, max, min } = Math, V = () => new THREE.Vector3(), WHITE = new THREE.Color('#ffffff');
const clamp = (v) => max(0, min(1, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const _mid = V(), _to = V(), F = { p: V(), side: V(), up: V(), dir: V(), out: V() };
const ROUND = 0.78;                                        // how far round from its spine (rad) they are caught: seen from above on either side
const HOT = 0.07;                                          // a jelly's own colour this near the Boss's hue (of 1 round) is paled, so it never reads as hostile
const _hsl = {}, _hot = {};

export class Lights {
  constructor(B) {
    this.B = B; this.mate = null; this.shown = null; this.done = false;   // the one swimming with the jelly, the one its side is cracked over, and whether this opening has had its one
    const own = pastSelves('tanglecrown', 'jungle', LIGHTS), nobody = LOOK.color('tanglecrown-soul', '#9fe8ff');
    B.color.getHSL(_hot);
    const wear = (c) => { const q = new THREE.Color(c); q.getHSL(_hsl); const off = Math.abs(_hsl.h - _hot.h); return min(off, 1 - off) < HOT && _hsl.s > 0.4 ? q.lerp(WHITE, 0.5) : q; };
    this.list = Array.from({ length: LIGHTS }, (_, i) => {
      const d = own[i], color = wear(d ? d.look?.color || LOOK.color('type-' + d.jelly, nobody) : nobody), accent = d?.look?.accent ? wear(d.look.accent) : color;
      B.model.wear(i, color, accent);
      return { i, own: !!d, color, deep: color.clone().offsetHSL(0, 0.15, -0.14), at: V(), v: V(), axis: V().set(0, 1, 0), face: V().set(0, 0, 1), state: 'held', t: 0, size: 0, out: 0, wake: 0, used: false,
        point: Math.round((NB - 1) * (0.17 + 0.66 * i / (LIGHTS - 1))), round: Math.PI / 2 + (i % 2 ? 1 : -1) * ROUND };
    });
    this.size = LOOK.num('tanglecrown-light-size', 0.1); this.small = LOOK.num('tanglecrown-light-loose', 0.064); this.glow = LOOK.num('tanglecrown-light-glow', 1);
    this.friendly = new THREE.Color(LOOK.color('friendly', '#5ff0ff'));
  }
  set(L, state) { L.state = state; L.t = 0; }
  // how each was left, for the Farbell (run.js `selves`): one still swimming with the jelly flies home whole
  leaves() { return this.list.map((L) => (L.used ? 'used' : 'whole')); }

  // each frame, once its body lies where it will be drawn
  tick(dt, player) {
    const B = this.B, S = B.skill('lights'), P = player.position, mid = _mid.copy(P).setY(P.y + player.cfg.height * 0.5), O = this.shown;
    for (const L of this.list) { L.t += dt; this[L.state](L, dt, player); }
    if (!B.opening) this.done = false;
    else if (!this.done && !this.mate && !O) this.offer(mid, S);
    if (O && (B.dead || B.state === 'shed' || O.t > S.offer || O.at.y < B.floor)) { this.shown = null; this.set(O, 'held'); }
    else if (O && O.at.distanceTo(mid) < S.reach) this.free(O);
    B.model.crack(this.shown);
  }
  // its side cracks over one: the player's own dead first, the nearest of those that can be reached in time (one on the side turned away from the jelly counts as further)
  offer(mid, S) {
    const B = this.B, far = (L) => L.at.distanceTo(mid) + (_to.subVectors(mid, L.at).dot(L.face) < 0 ? 0.3 : 0), rank = (L) => (far(L) > S.near ? 2 : L.own ? 0 : 1);
    const L = this.list.filter((q) => q.state === 'held' && q.at.y > B.floor + 0.02 && q.at.y < B.floor + 0.3).sort((a, b) => rank(a) - rank(b) || far(a) - far(b))[0]; if (!L) return;
    this.done = true; this.shown = L; this.set(L, 'offered'); sfx.tangleLight('offer');
    B.fx.burst(L.at, LOOK.list('tanglecrown-husk-bits', ['#b7a684', '#6b5a44']), 6, 0.006, 0.35, B.floor);
  }
  // touched: out it comes
  free(L) {
    const B = this.B; this.shown = null; this.mate = L; L.v.copy(L.face).multiplyScalar(0.4).setY(0.5); this.set(L, 'with'); sfx.tangleLight('free');
    B.fx.impact(L.at, L.color, 0.03, 10); B.fx.burst(L.at, [L.color, '#ffffff'], 8, 0.004, 0.35, B.floor);
  }
  // the next hit on the jelly (run.js `hit`, through the jungle's `soften`): the light takes it and goes out. True if it did
  take() {
    const L = this.mate, B = this.B; if (!L || B.dead) return false;
    this.mate = null; L.used = true; this.set(L, 'spent'); sfx.tangleLight('guard');
    B.fx.impact(L.at, L.color, 0.06, 18); B.fx.puff(L.at, this.friendly, 0.05, 0.35, 0.7); B.fx.burst(L.at, [L.color, '#ffffff'], 14, 0.005, 0.5, B.floor);
    B.fx.number(_to.copy(L.at).setY(L.at.y + 0.06), 'SAVED', '#' + L.color.getHexString(), 18); juice.feel('impact');
    return true;
  }
  // beaten: every light it still has lets go, one after another (`st`: s into its end)
  letGo(st) { for (const L of this.list) if (!L.used && L.state !== 'home' && st > 1.4 + 0.12 * L.i) { this.mate = null; L.v.set(0, 0.15, 0); this.set(L, 'home'); this.B.fx.puff(L.at, L.color, 0.02, 0.5, 0.6); } }

  // ---------------------------------------------------------------- how each lies or swims
  // caught: flat on its flank, bell up, asleep; `out` m further out of it, `wake` awake
  held(L, dt, _, out = 0, wake = 0) {
    this.B.model.frame(L.point, F); const g = this.B.r_[L.point], w = L.round, k = 1 - exp(-10 * dt); F.out.copy(F.side).multiplyScalar(cos(w)).addScaledVector(F.up, sin(w));
    L.out += (out - L.out) * k; L.wake += (wake - L.wake) * k;
    L.at.copy(F.p).addScaledVector(F.out, g + 0.004 + L.out); L.face.copy(F.out);
    L.axis.copy(F.up).addScaledVector(F.out, -F.up.dot(F.out)).normalize().multiplyScalar(0.8).addScaledVector(F.dir, -0.45).normalize();
    this.show(L, this.size * (1 + 0.35 * L.wake), this.glow + L.wake * (0.35 + 0.15 * sin(L.t * 9))); this.halo(L, 0.15 + (0.17 + 0.03 * sin(L.t * 9)) * L.wake, 0.12 + 0.5 * L.wake);
  }
  offered(L, dt) { this.held(L, dt, null, 0.02, 1); }
  // swimming beside the jelly, ahead of its shoulder, looking back at it
  with(L, dt, player) {
    const P = player.position, a = player.facing, bob = 0.012 * sin(L.t * 2.6), rx = -cos(a), rz = sin(a);   // (its right: --facing 0 looks along +z)
    _to.set(P.x + rx * 0.075 + sin(a) * 0.035, P.y + 0.085 + bob, P.z + rz * 0.075 + cos(a) * 0.035);
    L.v.addScaledVector(_to.sub(L.at), 90 * dt).multiplyScalar(exp(-13 * dt)); L.at.addScaledVector(L.v, dt);
    const k = 1 - exp(-7 * dt); L.axis.lerp(_to.set(L.v.x * 0.5, 1, L.v.z * 0.5).normalize(), k).normalize();
    L.face.lerp(_to.set(P.x - L.at.x, 0, P.z - L.at.z).normalize(), k); L.wake = 1;
    this.show(L, L.size + (this.small - L.size) * k, this.glow + 0.2); this.halo(L, 0.12, 0.3);
  }
  // it took the hit: a flash of its own light, and it goes out as it sinks away
  spent(L, dt) {
    const k = L.t / 0.7; if (k >= 1) { this.show(L, 0, 0); return; }
    L.at.y -= 0.05 * dt; this.show(L, this.small * (1 + 0.7 * sin(Math.PI * min(1, k * 2.2)) * (1 - k)) * smooth(1, 0.6, k), k < 0.12 ? 2.4 : 0.9 * (1 - k)); this.halo(L, 0.16 * (1 - k), 0.8 * (1 - k));
  }
  // home, up through the hole
  home(L, dt) {
    const C = this.B.C, k = L.t / 1.4; if (k >= 1) { this.show(L, 0, 0); return; }
    L.v.y += 2.6 * dt; L.v.x += ((C.x - L.at.x) * 0.9 - L.v.x) * 2 * dt + 0.5 * sin(L.t * 5 + L.i * 2) * dt; L.v.z += ((C.z - L.at.z) * 0.9 - L.v.z) * 2 * dt + 0.5 * cos(L.t * 5 + L.i * 2) * dt;
    L.at.addScaledVector(L.v, dt); L.wake = 1; L.axis.lerp(_to.copy(L.v).normalize(), 1 - exp(-5 * dt)).normalize();
    this.show(L, (L.size + (this.small * 1.2 - L.size) * min(1, 3 * dt)), (this.glow + 0.6) * smooth(1, 0.75, k)); this.halo(L, 0.14, 0.45 * smooth(1, 0.7, k));
  }
  halo(L, size, k) { this.B.fx.glow?.hold(L.at, L.deep, size, k); }
  show(L, size, glow) { L.size = size; this.B.model.light(L.i, L.at, L.face, L.axis, size, glow, L.wake); }
}
