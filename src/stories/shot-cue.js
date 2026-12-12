// The edge cue (src/shot-cue.js): a Shot flying at the jelly from off the screen shows as a crescent
// at the screen's edge on its side, in its source's colour, brighter as it nears; none for a miss or
// a Shot on the screen; gone the frame the Shot is. The Shots here are real ones (run.elites.shoot,
// stepped and hitting like an Elite's), fired slowly from open floor round the jelly.
import * as THREE from 'three';
import { juice } from '../juice.js';
import { hostile } from '../vfx.js';
import { G, V, holdJelly, ok, setupFight, step, story, stub } from './kit.js';

const _p = new THREE.Vector3();
const cue = () => G().run.fx.cue;
const middle = () => { const { player } = G(); return player.position.clone().add(V(0, player.cfg.height / 2, 0)); };
// a Shot from `off` (m from the jelly's middle) aimed at it, or `wide` m to its side (a miss)
function fire(off, source = 'controller', { speed = 0.12, wide = 0 } = {}) {
  const at = middle(), from = at.clone().add(off), to = at.clone().add(V(wide, 0, 0)).add(V(0, 0, wide));
  return G().run.elites.shoot(from, to, hostile(source), source, 1, { speed, life: 30 });
}
// where the Shot is on the screen: { on, x, y } with x right and y up from the middle (behind the lens: flipped)
function seen(s) { return seenAt(s.m.position); }
function seenAt(pos) {
  const { camera } = G().tpc;
  camera.updateMatrixWorld();
  _p.copy(pos).applyMatrix4(camera.matrixWorldInverse);
  const behind = _p.z >= 0, P = camera.projectionMatrix.elements, x = _p.x * P[0], y = _p.y * P[5];
  return { on: !behind && Math.abs(x / -_p.z) <= 1 && Math.abs(y / -_p.z) <= 1, x, y };
}
// the nearest offset along `dir` (from 0.6 m out) that is off the screen, plus 25 cm, whatever the window's shape
function offscreen(dir) { for (let d = 0.6; d < 1.2; d += 0.05) { const off = dir.clone().multiplyScalar(d); if (!seenAt(middle().add(off)).on) return off.setLength(d + 0.25); } return dir.clone().multiplyScalar(1.45); }   // (and a margin, so it stays off a few frames)
const mine = (s) => cue().shown().find((c) => c.shot === s);
function setup() { setupFight({ bubbles: false, lash: false }); holdJelly(); stub(juice, 'calm', false); stub(G().run.fx, 'reducedMotion', { matches: false }); step(2); }

story('shot-cue/turns-with-the-camera', {
  about: 'A slow Shot flies at the jelly from its side while the camera turns a full circle: whenever it is off the screen a crescent sits at the screen edge on the side it is on (left, right, or the bottom when behind), in its colour, and whenever it is on the screen there is none.',
  setup,
  play() {
    const { tpc } = G(), s = fire(V(0.9, 0, 0)), { w, h } = cue();
    let shown = 0, hidden = 0, wrongSide = 0, onScreenCue = 0, offNoCue = 0, left = 0, right = 0;
    for (let i = 0; i < 120; i++) {
      tpc.yaw += (Math.PI * 2) / 120; step(1);
      const v = seen(s), c = mine(s);
      if (v.on) { hidden++; if (c) onScreenCue++; continue; }
      if (!c) { offNoCue++; continue; }
      shown++;
      if (Math.abs(v.x) > Math.abs(v.y) * 0.3 && Math.sign(c.x - w / 2) !== Math.sign(v.x)) wrongSide++;
      if (c.x < w / 2) left++; else right++;
    }
    const color = mine(s)?.color ?? cue().shots.find((c) => c.s === s)?.color;
    return ok(!s.done && shown > 20 && hidden > 5 && !wrongSide && !onScreenCue && !offNoCue && left && right && color === '#' + hostile('controller').getHexString(),
      { shown, hidden, wrongSide, onScreenCue, offNoCue, left, right, color, w, h });
  },
});

story('shot-cue/several-attackers', {
  about: 'Shots from three sources at once from off the screen show three crescents, each in its own source\'s colour and on its own side; the nearer one is brighter; a fourth Shot that will fly wide of the jelly shows none.',
  setup,
  play() {
    const { tpc } = G(), camera = tpc.camera;
    tpc.yaw = 0; step(2);
    const back = middle().sub(camera.position).setY(0).normalize(), right = V(-back.z, 0, back.x);
    const a = fire(offscreen(right).multiplyScalar(1.1), 'controller');
    const b = fire(offscreen(right.clone().negate()), 'mug', { speed: 1 });
    const c = fire(back.clone().multiplyScalar(-0.9), 'kettle');
    const miss = fire(offscreen(right).multiplyScalar(1.15), 'soap', { wide: 0.3 });
    step(3);
    const ca = mine(a), cb = mine(b), cc = mine(c), cm = mine(miss);
    const colors = [ca, cb, cc].map((x) => x?.color), want = ['controller', 'mug', 'kettle'].map((k) => '#' + hostile(k).getHexString());
    const sides = ca && cb && Math.sign(ca.x - cue().w / 2) !== Math.sign(cb.x - cue().w / 2);
    return ok(ca && cb && cc && !cm && colors.every((x, i) => x === want[i]) && sides && cb.k > ca.k && cb.opacity > ca.opacity && !seen(a).on && !seen(miss).on && !miss.done,
      { cues: cue().shown().length, missOn: seen(miss).on, missDone: miss.done, colors, sides, k: [ca?.k, cb?.k, cc?.k], miss: !!cm });
  },
});

story('shot-cue/gone-with-the-shot', {
  about: 'A crescent goes the frame its Shot is gone: freed early (its Elite cleared), or ending on the jelly.',
  setup,
  play() {
    const { tpc, run } = G(), camera = tpc.camera;
    tpc.yaw = 0; step(2);
    const back = middle().sub(camera.position).setY(0).normalize(), right = V(-back.z, 0, back.x);
    const s = fire(offscreen(right)); step(2);
    const before = !!mine(s);
    run.elites.clear(); step(1);
    const afterClear = cue().shown().length;
    const t = fire(offscreen(right.clone().negate()), 'mug', { speed: 1.2 }); step(1);
    const flying = !!mine(t);
    step(150, () => t.done);
    step(1);
    return ok(before && afterClear === 0 && flying && t.done && cue().shown().length === 0 && cue().shots.length === 0,
      { before, afterClear, flying, done: t.done, left: cue().shown().length });
  },
});

story('shot-cue/coming-on-screen', {
  about: 'A Shot from behind the camera shows a crescent at the bottom edge, which goes once the Shot flies into view; under Reduce effects the crescent only fades in and brightens (it never grows), and --shot-cue 0 shows none.',
  setup,
  play() {
    const { tpc, run } = G(), camera = tpc.camera;
    tpc.yaw = 0; step(2);
    const out = camera.position.clone().sub(middle()), behind = out.clone().multiplyScalar(1 + 0.5 / out.length());
    const s = fire(behind, 'kettle', { speed: 0.25 }); step(2);
    const first = mine(s), bottom = first && first.y > cue().h * 0.7;
    let wasOff = !seen(s).on, cueWhileOn = 0, gotOn = false;
    for (let i = 0; i < 240 && !s.done; i++) { step(1); if (seen(s).on) { gotOn = true; if (mine(s)) cueWhileOn++; } }
    // Reduce effects: the same Shot again, only its opacity moves
    run.elites.clear(); stub(juice, 'calm', true);
    const q = fire(behind, 'kettle', { speed: 0.25 }); const scales = new Set(), ops = [];
    for (let i = 0; i < 20; i++) { step(1); const c = mine(q); if (c) { scales.add(/scale\(([\d.]+)\)/.exec(c.transform)[1]); ops.push(c.opacity); } }
    const calmOk = scales.size === 1 && +[...scales][0] === 1 && ops.length > 5 && ops[ops.length - 1] > ops[0];
    // the look switch
    run.elites.clear(); stub(cue(), 'on', false);
    const r = fire(behind, 'kettle', { speed: 0.25 }); step(3);
    const off = !mine(r) && cue().shown().length === 0;
    return ok(bottom && wasOff && gotOn && !cueWhileOn && calmOk && off, { bottom, y: first?.y, h: cue().h, wasOff, gotOn, cueWhileOn, scales: [...scales], ops: ops.slice(0, 3), off });
  },
});
