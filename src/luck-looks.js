// The looks of the Luck Treasures (gadgets.js owns one, as gadgets.luck). Looks only: no number, chance or
// timing is decided here.
//   Red Envelope (grow-on-kills look="envelope"): a red envelope pops up from the fallen Elite, flutters,
//     then flies into the jelly; "+4 🍀" in gold where it lands.
//   Pressed Clover (crit-per-luck): a small green leaf glow on each Crit while it is owned.
//   Rabbit's Foot (lucky-save): the save itself: a short slow-down, a white-gold paw print flashing over the jelly,
//     a gold ring at its feet and "Lucky!"; one heartbeat thump, then the bell. Reduce effects: no slow-down or ring.
//   Twin Cherries (twin-copy): two cherries pop over the jelly with "×2 🍒" and a short win jingle.
// Bodies are the kit's (GadgetLooks geometry + material: no draw or program of their own), built at load
// through the prop registry so the warm-up shows them. Reduce effects: no flutter, a straight glide; Low:
// no confetti or trail motes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { paint } from './gadget-looks.js';
import { claimFeather } from './wild-bodies.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), FWD = new THREE.Vector3(0, 0, 1);
const backOut = (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;

// Red Envelope's body, 1 m tall, its face toward +z: paper 0.62 wide, the flap's point a third of the way down
function envelopeGeo(red, flap, gold) {
  const W = 0.62, T = 0.05, parts = [paint(new THREE.BoxGeometry(W, 1, T), red)];
  const strip = (w, h, x, y, z = T / 2 + 0.004) => parts.push(paint(new THREE.BoxGeometry(w, h, 0.008).translate(x, y, z), gold));
  // the printed gold border and two bands near the bottom
  strip(W - 0.08, 0.018, 0, -0.45); strip(0.018, 0.9, -(W / 2 - 0.04), 0); strip(0.018, 0.9, W / 2 - 0.04, 0);
  strip(W - 0.2, 0.012, 0, -0.33); strip(W - 0.2, 0.012, 0, -0.29);
  // the folded flap: a darker triangle from the top corners to a point, lifted off the face, with a gold edge
  const tip = 0.12, f = new THREE.Shape([new THREE.Vector2(-W / 2, 0.5), new THREE.Vector2(W / 2, 0.5), new THREE.Vector2(0, tip)]);
  parts.push(paint(new THREE.ExtrudeGeometry(f, { depth: 0.02, bevelEnabled: false }).translate(0, 0, T / 2), flap));
  for (const sx of [-1, 1]) {   // the flap's gold edge
    const dx = sx * W / 2, len = Math.hypot(dx, 0.5 - tip), ang = Math.atan2(0.5 - tip, dx);
    parts.push(paint(new THREE.BoxGeometry(len, 0.014, 0.006).rotateZ(ang).translate(dx / 2, (0.5 + tip) / 2, T / 2 + 0.023), gold));
  }
  // the seal at the flap's point: a gold coin with a raised ring and a red diamond on it
  parts.push(paint(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 20).rotateX(Math.PI / 2).translate(0, tip, T / 2 + 0.035), gold));
  parts.push(paint(new THREE.TorusGeometry(0.095, 0.012, 4, 20).translate(0, tip, T / 2 + 0.05), new THREE.Color(gold).multiplyScalar(0.8)));
  parts.push(paint(new THREE.BoxGeometry(0.075, 0.075, 0.01).rotateZ(Math.PI / 4).translate(0, tip, T / 2 + 0.053), red));
  for (const m of parts.splice(1)) parts.push(m, m.clone().rotateY(Math.PI));   // the same both sides: it turns as it flutters
  return mergeGeometries(parts);
}

export class LuckLooks {
  constructor(g) {
    this.g = g; this.fx = g.fx; this.looks = g.looks;
    const L = g.looks;
    // the envelope: a hongbao, one lit body (painted parts merged): a red paper face, a darker folded flap
    // over its top with a gold edge, a gold printed border and a round gold seal with a ring and a diamond
    const red = LOOK.color('treasure-redEnvelope', '#d81f3f'), flap = LOOK.color('treasure-redEnvelope-flap', '#9e1430');
    this.gold = new THREE.Color(LOOK.color('treasure-redEnvelope-gold', '#ffd45a'));
    const body = g.wild ? claimFeather() : envelopeGeo(red, flap, this.gold);   // (Claim Feather)
    this.paper = new THREE.Color(g.wild ? red : 0xffffff);   // what the burst throws besides gold
    this.envelopes = g.props.pool('red-envelope', 3, () => {
      const c = new THREE.Group(), s = g.wild ? LOOK.num('wild-feather-size', 0.05) : LOOK.num('treasure-envelope-size', 0.034);
      c.userData.size = 1;
      const m = new THREE.Mesh(body, L.solid); m.scale.setScalar(s); m.userData.color = new THREE.Color(1, 1, 1); m.userData.opacity = 1; c.add(m);
      c.userData.fly = { t: -1, from: new THREE.Vector3(), up: new THREE.Vector3(), to: null, h: 0, amount: 0, stat: '', avatar: null, spin: 0 };
      g.group.add(c); return c;
    });
    this.leaf = new THREE.Color(LOOK.color('treasure-pressedClover', '#7dff9a'));
    this.leafCore = new THREE.Color(LOOK.color('treasure-pressedClover-core', '#eaffd8'));
    this.leafGap = 0;
    this.paw = new THREE.Color(LOOK.color('treasure-rabbitFoot', '#fff2c4'));
    this.cherry = new THREE.Color(LOOK.color('treasure-twinCherries', '#ff5c8a'));
    this.stem = new THREE.Color(LOOK.color('treasure-twinCherries-stem', '#9dff8a'));
    this.reset();
  }

  reset() {
    for (const m of this.envelopes) { m.visible = false; m.userData.fly.t = -1; m.userData.fly.to = null; }
    this.leafGap = 0;
  }

  // Red Envelope: a run-long gain from an Elite kill at `at` flies to `player` (its position and avatar), h tall
  grew(look, at, amount, stat, player, h) {
    if (look !== 'envelope') return;
    const m = this.envelopes.find((x) => x.userData.fly.t < 0) || this.envelopes.reduce((a, b) => (a.userData.fly.t >= b.userData.fly.t ? a : b));
    const F = m.userData.fly;
    F.t = 0; F.from.copy(at); F.from.y += h * 0.6; F.to = player.position; F.h = h; F.amount = amount; F.stat = stat; F.avatar = player.avatar; F.spin = Math.random() * Math.PI * 2;
    F.up.copy(F.from); F.up.y += LOOK.num('treasure-envelope-rise', 0.09);
    m.position.copy(F.from); m.visible = true;
    if (!this.fx.low()) this.fx.burst(_a.copy(F.from), [this.gold, this.paper, '#fff4c0'], 10, 0.003, 0.3, at.y);
    sfx.envelopeFlick();
  }

  // Pressed Clover: a Crit landed at `pos` (a bug of radius r): a small green leaf glow, at most every --treasure-pressedClover-gap s
  clover(pos, r) {
    if (this.leafGap > 0) return;
    this.leafGap = LOOK.num('treasure-pressedClover-gap', 0.12);
    const s = Math.max(LOOK.num('treasure-pressedClover-size', 0.022), r * 2.5), up = this.looks.quiet ? 0 : s * 1.5;
    this.fx.glow.emit(_a.set(pos.x, pos.y + r, pos.z), this.leaf, s * 0.9, s * 0.3, 0.32, 1, _b.set(0, up, 0));
    this.fx.glow.emit(_a, this.leafCore, s * 0.35, s * 0.1, 0.18, 1);
    this.fx.number(_a.set(pos.x, pos.y + r * 2.5, pos.z), '', LOOK.color('treasure-pressedClover', '#7dff9a'), 17, { treasure: 'pressedClover' });   // the leaf itself, beside the Crit's number
  }

  // Rabbit's Foot: a lucky roll held `player` (its position and avatar), h tall, at 1 Health
  foot(player, h) {
    const P = player.position, quiet = this.looks.quiet, cam = this.fx.camera;
    if (!quiet) { juice.feel('save'); juice.slow(...LOOK.list('treasure-rabbitFoot-slow', [0.3, 0.35]).map(Number)); }
    // a paw print in the camera's plane over the bell: a pad and four toes
    const right = _a.set(1, 0, 0).applyQuaternion(cam.quaternion), up = _b.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const c = new THREE.Vector3(P.x, P.y + h * 1.5, P.z), k = h * LOOK.num('treasure-rabbitFoot-size', 0.55), life = LOOK.num('treasure-rabbitFoot-life', 0.7);
    this.fx.glow.emit(c.clone().addScaledVector(up, -k * 0.25), this.paw, k * 0.9, k * 0.6, life, 1);
    for (const [x, y] of [[-0.62, 0.35], [-0.22, 0.72], [0.22, 0.72], [0.62, 0.35]]) this.fx.glow.emit(c.clone().addScaledVector(right, x * k).addScaledVector(up, y * k), this.paw, k * 0.42, k * 0.28, life, 1);
    this.fx.glow.emit(c, this.gold, k * 2.2, k * 0.8, life * 0.6, 0.7);
    if (!quiet) this.fx.ring(new THREE.Vector3(P.x, P.y + 0.004, P.z), this.gold, h * 1.6, 0.6);
    if (!this.fx.low()) this.fx.burst(new THREE.Vector3(P.x, P.y + h * 0.6, P.z), [this.paw, this.gold, '#ffffff'], 14, 0.004, 0.4, P.y);
    this.fx.number(c.clone().addScaledVector(up, k * 1.3), 'Lucky!', LOOK.color('treasure-redEnvelope-gold', '#ffd45a'), 22);
    player.avatar?.pulse?.(0.6);
    sfx.rabbitFoot();
  }

  // Twin Cherries: one more copy of `t` came with the pick
  cherries(player, h, t) {
    const P = player.position, cam = this.fx.camera, right = _a.set(1, 0, 0).applyQuaternion(cam.quaternion), s = h * LOOK.num('treasure-twinCherries-size', 0.35);
    const c = new THREE.Vector3(P.x, P.y + h * 1.45, P.z), rise = _b.set(0, this.looks.quiet ? 0 : h * 0.6, 0);
    for (const x of [-0.55, 0.55]) this.fx.glow.emit(c.clone().addScaledVector(right, x * s), this.cherry, s * 0.8, s * 0.35, 0.8, 1, rise);
    this.fx.glow.emit(c.clone().setY(c.y + s * 0.9), this.stem, s * 0.35, s * 0.15, 0.8, 0.9, rise);
    this.fx.number(c.clone().setY(c.y + s * 1.6), '×2', LOOK.color('treasure-twinCherries', '#ff5c8a'), 20, { treasure: t.id });
    player.avatar?.pulse?.(0.35);
    sfx.twinCherries();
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
      this.fx.number(_a.copy(_b).setY(_b.y + F.h * 0.7), `+${F.amount}`, LOOK.color('treasure-redEnvelope-gold', '#ffd45a'), 18, { stat: F.stat });
      F.avatar?.pulse?.(0.3);
      sfx.envelopeBell();
    }
  }
}
