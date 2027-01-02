// How the Tanglecrown meets the jelly (tanglecrown.js `rise`): in the dark. The roots have dragged the jelly under; it lies on the floor of the
// Hollow, the only light there is, and something very long slides by behind it, and round it, and by again. Then the head comes up over it, the
// crown opens, the Hollow's own light comes back, and only then is its name said (run.js `announce`) and the jelly let go.
//
// It is played as a `cut` (main.js stepBossCut): the run holds still and the camera is this file's own, low behind the jelly, turning after the head.
// A key or a touch hurries it. Reduce effects: it is shorter and less dark, and the view cuts to the head in place of swinging after it.
// Numbers: `--tanglecrown-comes…` in content/look.css.
import * as THREE from 'three';
import { smooth } from './tanglecrown-model.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { hurried } from './act-opening.js';

const { sin, cos, atan2, exp, PI } = Math, V = () => new THREE.Vector3(), mix = (a, b, k) => a + (b - a) * k, turn = (a) => atan2(sin(a), cos(a));
const SCENE = { on: false, moves: false, ran: 0, hurried: false }, pace = hurried(SCENE), HURRY = 5;      // (hurried: so many steps at a time, and no longer ones, or its body would fly apart)
const RING = 0.46;                                         // m from the jelly it goes round it

export const ARRIVAL = {
  comes(dt, P, player) {
    const t = this.st, U = this.model.uniforms, H = this.hollow, calm = juice.calm, [sets, rears, opens, ends] = this.comesAt ||= calm ? LOOK.nums('tanglecrown-comes-calm', [0.3, 1.2, 2, 2.8]) : LOOK.nums('tanglecrown-comes', [0.8, 3.9, 4.7, 5.7]), now = (at) => t >= at && t - dt < at;
    const S = this.scene_ ||= { eye: V(), look: V(), way: atan2(this.C.x - P.x, this.C.z - P.z), up: 0 };
    if (!this.cut) {
      this.cut = { t: 1, length: 1, from: S.eye, to: S.eye, look: S.look, yaw: 0, step: (dt) => {
        SCENE.moves = dt > 0; if (!dt) return true; pace(dt); for (let n = SCENE.hurried ? HURRY : 1; n > 0 && this.cut; n--) this.update(dt, player); return !!this.cut;
      } };
      Object.assign(SCENE, { on: true, ran: 0, hurried: false }); this.side = this.sideOf(P); this.neck = 0.6; U.uSlit.value = 0.1; U.uWhole.value = 1;
      if (player) { player.velocity.set(0, 0, 0); player.flight = null; player.spin = 0; }
    }
    if (now(sets)) sfx.tangleSlither(rears - sets + 0.4);
    const go = smooth(sets, sets + 0.9, t) * (1 - smooth(rears - 0.3, rears + 0.5, t)), up = smooth(rears, opens + 0.2, t);
    this.orbit(dt, P, RING, this.side, 1.35 * go, 0.03);
    if (go > 0.3 && (this.puff = (this.puff || 0) - dt) <= 0) { this.puff = 0.12; H.dust(_a.copy(this.lead).setY(this.floor + 0.02), 0.1, 1, 0.25); }
    // the head: low as it goes round, its jaws shut; then up over the jelly, and the crown open
    this.ease('neck', 0.55 + 0.35 * up, 4, dt); this.poise(dt, mix(0.13, 0.31, up), mix(0.88, 0.62, up), mix(6, 3.4, up));
    if (up > 0) this.face(dt, S.eye.x, S.eye.z, 3); else this.look += turn(this.yaw - this.look) * (1 - exp(-6 * dt));
    this.flare = smooth(opens, opens + 0.35, t); this.ease('jaw', t > opens ? 0.75 : 0.05, 9, dt); this.ease('pitch', t > opens ? 0.1 : -0.3 * up, 6, dt); this.ease('ruffle', 0.8 * this.flare, 6, dt);
    U.uSlit.value = mix(U.uSlit.value, up ? 0.7 : 0.1, 1 - exp(-dt * 1.5));
    if (now(rears)) sfx.tangleRise(); if (now(opens)) { sfx.tangleHiss(1); juice.shake(0.08); }
    H.dark = (calm ? 0.5 : 1) * mix(1, 0, 0.3 * smooth(sets, rears, t) + 0.7 * smooth(opens - 0.2, opens + 0.7, t));
    // the eye: low behind the jelly, looking over it after the head
    const h = this.pos0(), near = Math.hypot(h.x - P.x, h.z - P.z); if (calm) { if (now(rears)) S.way = atan2(h.x - P.x, h.z - P.z); } else if (t > 0.3) S.way += turn(atan2(h.x - P.x, h.z - P.z) - S.way) * (1 - exp(-2.1 * smooth(0.3, 1.6, t) * dt));
    S.up += (up - S.up) * (1 - exp(-3 * dt)); this.cut.yaw = S.way + PI;      // (main.js endBossCut: the play camera takes over looking the same way)
    const sx = sin(S.way), sz = cos(S.way);
    S.eye.set(P.x - sx * mix(0.29, 0.34, S.up), this.floor + mix(0.125, 0.045, S.up), P.z - sz * mix(0.29, 0.34, S.up)); S.look.set(P.x + sx * 0.3, this.floor + mix(0.08, 0.345, S.up), P.z + sz * 0.3);
    if (player) { player.facing += turn(S.way - player.facing) * (1 - exp(-4 * dt)); player.syncMesh(); }
    if (t >= ends || near !== near) { H.dark = U.uWhole.value = 0; this.cut = null; SCENE.on = false; this.came = t; this.announce?.(); }
  },
};
const _a = V();

// Healed (`passing`): the jungle's own flowers (jungle-hollow.js `flowers`) open along its back as the Elderbell's light runs up it, and go up with it
export const FLOWERING = {
  // the eye comes in close and low behind the jelly, turns to her tree, and looks up after her as she goes
  sees(dt, P) {
    const C = this.camera, up = smooth(3, 5.4, this.st); if (juice.calm) this.look_(dt, 1.1); else this.look_(dt, 0.3, mix(-0.3, -0.62, up), 0.1);
    C.toward = this.C; C.turn = LOOK.num('tanglecrown-outro-turn', 1.7);      // (camera.js: it comes round by itself, unless the player turns it)
  },
  flowers(heal) {
    const F = this.hollow.flowers, A = F.data.array, P = this.model.points, n = A.length / 8, last = P.length / 3 - 1;
    for (let i = 0; i < n; i++) {
      const own = (i * 0.618) % 1, at = Math.round(last * (0.05 + 0.85 * (i + own * 0.6) / n)), u = at / last, k = smooth(0, 0.35, heal - (1 - u) - 0.06 * own), g = this.r_[at], off = (own - 0.5) * 1.1, q = at * 3, b = Math.min(last, at + 2) * 3;
      const dx = P[b] - P[q], dz = P[b + 2] - P[q + 2], l = Math.hypot(dx, dz) || 1;
      const o = i * 8; A[o] = P[q] - dz / l * g * off; A[o + 1] = P[q + 1] + g * 0.95 * Math.sqrt(1 - off * off * 0.8); A[o + 2] = P[q + 2] + dx / l * g * off; A[o + 3] = k > 0 ? 1.1 + 0.8 * own : 0; A[o + 4] = own * 40; A[o + 5] = k; A[o + 6] = 0; A[o + 7] = own;
    }
    F.data.needsUpdate = true; F.mesh.geometry.instanceCount = heal > 0 ? n : 0; F.mesh.visible = heal > 0;
  },
};
