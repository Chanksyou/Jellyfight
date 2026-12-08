// The looks of the Luck Treasures (gadgets.js owns one, as gadgets.luck). Looks only: no number, chance or
// timing is decided here.
//   Red Envelope (grow-on-kills look="envelope"): a red envelope pops up from the fallen Elite, flutters,
//     then flies into the jelly; "+4 🍀" in gold where it lands.
//   Pressed Clover (crit-per-luck): a small green leaf glow on each Crit while it is owned.
// Bodies are the kit's (GadgetLooks geometry + material: no draw or program of their own), built at load
// through the prop registry so the warm-up shows them. Reduce effects: no flutter, a straight glide; Low:
// no confetti or trail motes.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), FWD = new THREE.Vector3(0, 0, 1);
const backOut = (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;

export class LuckLooks {
  constructor(g) {
    this.g = g; this.fx = g.fx; this.looks = g.looks;
    const L = g.looks, part = (parent, geo, color) => {
      const m = new THREE.Mesh(geo, L.mat);
      m.userData.color = new THREE.Color(color); m.userData.opacity = 1;
      parent.add(m); return m;
    };
    // the envelope: a red face, a darker flap folded over its top half, a round gold seal
    const red = LOOK.color('treasure-redEnvelope', '#d81f3f'), flap = LOOK.color('treasure-redEnvelope-flap', '#9e1430');
    this.gold = new THREE.Color(LOOK.color('treasure-redEnvelope-gold', '#ffd45a'));
    this.envelopes = g.props.pool('red-envelope', 3, () => {
      const c = new THREE.Group(), s = LOOK.num('treasure-envelope-size', 0.034);
      c.userData.size = 1;
      const face = part(c, L.geo.tag, red); face.scale.set(s * 0.62, s, s * 0.6);
      const top = part(c, L.geo.tag, flap); top.scale.set(s * 0.44, s * 0.44, s * 0.6); top.rotation.z = Math.PI / 4; top.position.set(0, s * 0.3, s * 0.02);
      const seal = part(c, L.geo.stud, this.gold); seal.rotation.x = Math.PI / 2; seal.scale.set(s * 0.13, s * 0.05, s * 0.13); seal.position.set(0, s * 0.1, s * 0.05);
      c.userData.fly = { t: -1, from: new THREE.Vector3(), up: new THREE.Vector3(), to: null, h: 0, amount: 0, icon: '', avatar: null, spin: 0 };
      g.group.add(c); return c;
    });
    this.leaf = new THREE.Color(LOOK.color('treasure-pressedClover', '#7dff9a'));
    this.leafCore = new THREE.Color(LOOK.color('treasure-pressedClover-core', '#eaffd8'));
    this.leafGap = 0;
    this.reset();
  }

  reset() {
    for (const m of this.envelopes) { m.visible = false; m.userData.fly.t = -1; m.userData.fly.to = null; }
    this.leafGap = 0;
  }

  // Red Envelope: a run-long gain from an Elite kill at `at` flies to `player` (its position and avatar), h tall
  grew(look, at, amount, icon, player, h) {
    if (look !== 'envelope') return;
    const m = this.envelopes.find((x) => x.userData.fly.t < 0) || this.envelopes.reduce((a, b) => (a.userData.fly.t >= b.userData.fly.t ? a : b));
    const F = m.userData.fly;
    F.t = 0; F.from.copy(at); F.from.y += h * 0.6; F.to = player.position; F.h = h; F.amount = amount; F.icon = icon; F.avatar = player.avatar; F.spin = Math.random() * Math.PI * 2;
    F.up.copy(F.from); F.up.y += LOOK.num('treasure-envelope-rise', 0.09);
    m.position.copy(F.from); m.visible = true;
    if (!this.fx.low()) this.fx.burst(_a.copy(F.from), [this.gold, m.children[0].userData.color, '#fff4c0'], 10, 0.003, 0.3, at.y);
    sfx.envelopeFlick();
  }

  // Pressed Clover: a Crit landed at `pos` (a bug of radius r): a small green leaf glow, at most every --treasure-pressedClover-gap s
  clover(pos, r) {
    if (this.leafGap > 0) return;
    this.leafGap = LOOK.num('treasure-pressedClover-gap', 0.12);
    const s = Math.max(LOOK.num('treasure-pressedClover-size', 0.022), r * 2.5), up = this.looks.quiet ? 0 : s * 1.5;
    this.fx.glow.emit(_a.set(pos.x, pos.y + r, pos.z), this.leaf, s * 0.9, s * 0.3, 0.32, 1, _b.set(0, up, 0));
    this.fx.glow.emit(_a, this.leafCore, s * 0.35, s * 0.1, 0.18, 1);
    this.fx.number(_a.set(pos.x, pos.y + r * 2.5, pos.z), '☘️', LOOK.color('treasure-pressedClover', '#7dff9a'), 13);   // the leaf itself, beside the Crit's number
  }

  update(dt) {
    this.leafGap -= dt;
    const quiet = this.looks.quiet, rise = LOOK.num('treasure-envelope-pop', 0.35), fly = LOOK.num('treasure-envelope-fly', 0.45);
    for (const m of this.envelopes) {
      const F = m.userData.fly;
      if (F.t < 0) continue;
      F.t += dt;
      if (F.t < rise) {   // it pops up and flutters over the fallen Elite
        const u = F.t / rise;
        m.position.lerpVectors(F.from, F.up, quiet ? u : backOut(u));
        m.scale.setScalar(Math.max(0.001, Math.min(1, u * 3)));
        const rock = quiet ? 0 : Math.sin(F.t * 22 + F.spin) * 0.45 * (1 - u * 0.5);
        m.quaternion.copy(this.fx.camera.quaternion).multiply(_q.setFromAxisAngle(FWD, rock));
        continue;
      }
      const u = Math.min(1, (F.t - rise) / fly), e = u * u * (3 - 2 * u);
      _b.set(F.to.x, F.to.y + F.h * 0.6, F.to.z);
      m.position.lerpVectors(F.up, _b, e);
      m.position.y += Math.sin(u * Math.PI) * F.h * (quiet ? 0.4 : 1.2);   // a little arc over the floor between them
      m.scale.setScalar(Math.max(0.001, 1 - 0.6 * e));
      m.quaternion.copy(this.fx.camera.quaternion).multiply(_q.setFromAxisAngle(FWD, quiet ? 0 : (1 - u) * Math.sin(F.t * 14 + F.spin) * 0.3));
      if (!quiet && !this.fx.low() && Math.random() < dt * 30) this.fx.glow.emit(_a.copy(m.position), this.gold, F.h * 0.18, F.h * 0.04, 0.25, 0.8);
      if (u < 1) continue;
      // it lands in the jelly: a gold glow at the bell, the gain in gold, the bell a step above Lucky Cat's
      F.t = -1; m.visible = false;
      this.fx.glow.emit(_b, this.gold, F.h * 0.8, F.h * 0.2, 0.35, 1);
      this.fx.number(_a.copy(_b).setY(_b.y + F.h * 0.7), `+${F.amount} ${F.icon}`, LOOK.color('treasure-redEnvelope-gold', '#ffd45a'), 18);
      F.avatar?.pulse?.(0.3);
      sfx.envelopeBell();
    }
  }
}
