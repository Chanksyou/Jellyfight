// Stories: how the jelly's body moves (swim.js, character.js update). The look at rest never
// changes (look/rest-pose-unchanged); these check the motion: a second push in each stroke, and a
// body with weight that tips back as it starts and rocks on past upright as it stops.
import * as THREE from 'three';
import { thrust, thrustPeak, holdOf, strokeAt, sinkOf, spring } from '../swim.js';
import { SPECIES, buildCharacter } from '../character.js';
import { juice } from '../juice.js';
import { bellFlex } from '../bell-flex.js';
import { ok, story } from './kit.js';

story('motion/second-surge', {
  about: 'Each stroke pushes twice: the big surge after the squeeze, and a second, about a third as big, late in the glide. Over a stroke the push still averages 1, so the move speed is unchanged.',
  setup() {},
  play() {
    const N = 2000, v = Array.from({ length: N }, (_, i) => thrust(i / N));
    const mean = v.reduce((a, b) => a + b, 0) / N;
    const peaks = [];
    for (let i = 1; i < N - 1; i++) if (v[i] > v[i - 1] && v[i] >= v[i + 1]) peaks.push({ at: +(i / N).toFixed(3), v: +v[i].toFixed(3) });
    const [first, second] = peaks;
    const ratio = second ? second.v / first.v : 0;
    return ok(peaks.length === 2 && ratio >= 0.2 && ratio <= 0.4 && second.at > 0.6 && Math.abs(mean - 1) < 0.01 && Math.abs(first.v - thrustPeak()) < 0.01,
      { peaks, ratio: +ratio.toFixed(2), mean: +mean.toFixed(3) });
  },
});

// Swim at the player's pace: the velocity chases the wish like player.js does (groundAccel 15),
// the bell held between strokes (swim 0.5: no surge), so only the body's weight tips it. Returns the lean every frame.
const WALK = 0.42;
function run(dt, stopAt, length) {
  const c = buildCharacter({ accent: '#ff00ff' }, 0.089);
  const vel = new THREE.Vector3(), out = [], pose = () => ({ speed: vel.length(), walkSpeed: WALK, grounded: true, vy: 0, swim: 0.5, vel });
  c.update(dt, pose());   // a frame at rest first, as every jelly has had
  for (let t = 0; t < length - 1e-9; t += dt) {
    vel.z += ((t < stopAt ? WALK : 0) - vel.z) * (1 - Math.exp(-15 * dt));
    c.update(dt, pose());
    out.push(c.lean.rotation.x);
  }
  c.dispose();
  return out;
}

story('motion/stop-follow-through', {
  about: 'Starting tips the jelly back, then forward into the swim; stopping rocks it on forward and through upright, far enough to see at play distance, and it settles inside 1.5 s. The same at 30 and 60 frames a second.',
  setup() {},
  play() {
    const a = run(1 / 30, 2, 4), b = run(1 / 60, 2, 4);
    const at = (l, from, to) => l.slice(Math.round(from * l.length / 4), Math.round(to * l.length / 4));   // seconds of a 4 s run
    const cruise = a[Math.round(1.95 * a.length / 4)];
    const start = at(a, 0, 0.6), after = at(a, 2, 2.8), rocked = Math.max(...after), through = Math.min(...after), settled = Math.abs(at(a, 3.5, 3.55)[0]);
    const ext = (l) => [Math.min(...at(l, 0, 0.6)), Math.max(...at(l, 2, 2.8)), Math.min(...at(l, 2, 2.8))];   // a frame's timing moves the curve a little, not how far it swings
    const peaks = Math.max(...ext(a).map((x, i) => Math.abs(x - ext(b)[i])));
    const apart = Math.max(...[...Array(39).keys()].map((i) => Math.abs(a[(i + 1) * 3 - 1] - b[(i + 1) * 6 - 1])));   // every 0.1 s
    return ok(Math.min(...start) < -0.1 && cruise > 0.2 && rocked > cruise + 0.15 && through < -0.05 && settled < 0.01 && apart < 0.1 && peaks < 0.02,
      { tipsBack: +Math.min(...start).toFixed(3), cruise: +cruise.toFixed(3), rocked: +rocked.toFixed(3), through: +through.toFixed(3), settled: +settled.toFixed(4), peaks: +peaks.toFixed(4), apart: +apart.toFixed(4) });
  },
});

// Swim flat out, then turn the other way at 1 s, facing round like player.js does. Every frame: the lean and the rim's
// swing along the old way (+z in the room), how far the body is turned, and how long it is along its way.
function reverse(dt, body, calm = false) {
  const c = buildCharacter({ body }, 0.089), g = new THREE.Group(), vel = new THREE.Vector3(), out = [], was = juice.calm;
  g.add(c.root); juice.calm = calm;
  const up = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  for (let t = 0, face = 0; t < 3 - 1e-9; t += dt) {
    vel.z += ((t < 1 ? WALK : -WALK) - vel.z) * (1 - Math.exp(-15 * dt));
    if (Math.abs(vel.z) > 0.02) { const to = vel.z > 0 ? 0 : Math.PI; face += (to - face) * (1 - Math.exp(-12 * dt)); }
    g.rotation.y = face;
    c.update(dt, { speed: vel.length(), walkSpeed: WALK, grounded: true, vy: 0, swim: 0.5, vel });
    g.updateMatrixWorld(true);
    c.lean.matrixWorld.extractBasis(x, y, z);
    out.push({ lean: up.copy(y).normalize().z, swing: z.normalize().z * c.sway.y + x.normalize().z * c.sway.x, turned: Math.acos(THREE.MathUtils.clamp(z.z, -1, 1)), over: Math.sin(face) * z.z - Math.cos(face) * z.x, long: c.squash.scale.z });
  }
  c.dispose(); juice.calm = was;
  return out;
}

story('motion/turning-back-carries-its-weight', {
  about: 'Swimming one way and then the other, the body goes on leaning the old way while it brakes, bunches up, and its rim swings on ahead of it; it comes round after the way it faces and a little past it, draws out as it speeds up again, and settles into the new way. Every species, much alike at 30 and 60 frames a second, and about half as much or less with Reduce effects.',
  setup() {},
  play() {
    const bad = [], seen = {};
    const sum = (l) => {
      const at = (from, to) => l.slice(Math.round(from * l.length / 3), Math.round(to * l.length / 3)), before = at(0.95, 1)[0], turn = at(1, 1.6), end = l.at(-1);
      return { on: Math.max(...turn.map((f) => f.lean)) - before.lean, swing: Math.max(...turn.map((f) => f.swing)), bunched: 1 - Math.min(...turn.map((f) => f.long)), drawn: Math.max(...turn.map((f) => f.long)) - 1,
        late: Math.max(...turn.map((f) => Math.abs(f.over))), past: Math.min(Math.max(...at(1, 2.2).map((f) => f.over)), Math.max(...at(1, 2.2).map((f) => -f.over))), end: end.lean + before.lean, turned: end.turned };
    };
    for (const body of Object.keys(SPECIES)) {
      const a = sum(reverse(1 / 30, body)), b = sum(reverse(1 / 60, body));
      seen[body] = a;
      if (!(a.on > 0.05 && a.swing > 0.06 && a.bunched > 0.06 && a.drawn > 0.06 && a.late > 0.5 && a.past > 0.01 && Math.abs(a.end) < 0.05 && a.turned > 2.7)
        || ['on', 'swing', 'bunched', 'drawn'].some((k) => Math.abs(a[k] - b[k]) > 0.35 * Math.max(a[k], b[k]))) { bad.push(body); seen[body + ' at 60'] = b; }
    }
    const calm = sum(reverse(1 / 60, 'nettle', true)), full = sum(reverse(1 / 60, 'nettle'));
    return ok(!bad.length && calm.swing < full.swing * 0.55 && calm.bunched < full.bunched * 0.55, { bad, calm, full, ...(bad.length ? seen : {}) });
  },
});

story('motion/a-somersault-turns-nothing-else', {
  about: 'Thrown head over heels at a steady speed, the body never swings round or tips on its own as it passes upside down; and put down somewhere else, it brings none of its lean or swing along.',
  setup() {},
  play() {
    const c = buildCharacter({ body: 'nettle' }, 0.089), g = new THREE.Group(), vel = new THREE.Vector3(0.2, 0, 0.3), was = new THREE.Vector3();
    g.add(c.root); g.rotation.order = 'YXZ'; g.rotation.y = 0.6;
    const step = () => c.update(1 / 60, { speed: vel.length(), walkSpeed: WALK, grounded: false, vy: 0, swim: 0.5, vel });
    for (let i = 0; i < 90; i++) step();   // settled into its swim
    let most = 0;
    for (let i = 1; i <= 36; i++) {
      was.set(c.lean.rotation.x, c.lean.rotation.y, c.lean.rotation.z);
      g.rotation.x = i / 36 * Math.PI * 2; step();
      most = Math.max(most, Math.abs(c.lean.rotation.x - was.x), Math.abs(c.lean.rotation.y - was.y), Math.abs(c.lean.rotation.z - was.z));
    }
    vel.set(0, 0, -0.42); g.rotation.set(0, 0, 0); step(); step();
    const swung = c.sway.length();
    c.settle(); vel.set(0, 0, 0); step();
    const kept = Math.max(c.sway.length(), Math.abs(c.lean.rotation.y), Math.abs(c.lean.rotation.z), Math.abs(c.lean.rotation.x));
    c.dispose();
    return ok(most < 0.1 && swung > 0.02 && kept < 0.02, { most, swung, kept });
  },
});

story('motion/idle-hold-and-sink', {
  about: 'A still jelly pulses, then holds the last third of its cycle sinking a little, and the next pulse lifts it; a swimming jelly never holds. The spring closes the gap it should.',
  setup() {},
  play() {
    const hold = holdOf(1), N = 100, sink = Array.from({ length: N }, (_, i) => sinkOf(i / N, hold));
    const moving = Array.from({ length: N }, (_, i) => sinkOf(i / N, holdOf(0)) + (strokeAt(i / N, holdOf(0)) - i / N));
    const s = { x: 1, v: 0 }; spring(s, 0, 0.15, 0, 0.15);   // critically damped: a halflife closes about 40% of the gap (half by ~1.2 halflives)
    return ok(hold > 0.2 && strokeAt(1 - hold, hold) === 1 && strokeAt(0.5, 0) === 0.5
      && sink[40] === 0 && sink[N - 1] > sink[70] && sink[70] > 0 && sink[N - 1] <= 0.03 && Math.max(...moving.map(Math.abs)) === 0
      && s.x > 0.5 && s.x < 0.7,
    { hold, end: sink[N - 1], spring: +s.x.toFixed(3) });
  },
});

// Jump as player.js does, off something `drop` m high. Every frame: how long it has been coming down, and how far up the rim is
function fall(dt, body, drop, calm = false) {
  const c = buildCharacter({ body }, 0.089), out = [], f = { k: 1, dy: 0 }, was = juice.calm;
  juice.calm = calm;
  let y = drop, vy = Math.sqrt(0.4), land = null;
  for (let t = 0; t < 5 && (land === null || t < land + 1); t += dt) {
    if (land === null) { vy = Math.max(-1.1, vy - (vy < 0 ? 2.5 : 1) * dt); y += vy * dt; if (y <= 0) { land = t; vy = 0; c.land(1.1); } }
    c.update(dt, { speed: 0, walkSpeed: WALK, grounded: land !== null, vy, swim: 0.3 });   // (0.3: between the squeeze and the glide, so the bend is the fall's)
    out.push({ t, lift: c.lift.x, root: bellFlex(0, c.bend, f, c.lift.x).dy / c.crownH });
  }
  c.dispose(); juice.calm = was;
  const at = (s) => out.find((o) => o.t >= land + s - 1e-9).lift;
  return { most: Math.max(...out.map((o) => o.lift)), root: Math.max(...out.map((o) => o.root)), after: at(0.25), under: Math.min(...out.map((o) => o.lift)), settled: at(0.9) };
}

story('motion/a-long-fall-lifts-the-rim', {
  about: 'A long fall lifts the rim of every species\' bell, the further the longer it falls, where a plain hop barely shows it; a landing snaps it down past its rest and it settles inside a second. The same at 30 and 60 frames a second, and much less with Reduce effects on.',
  setup() {},
  play() {
    const bad = [], seen = {};
    for (const body of Object.keys(SPECIES)) {
      const hop = fall(1 / 60, body, 0), high = fall(1 / 60, body, 0.35), long = fall(1 / 60, body, 1), slow = fall(1 / 30, body, 1);
      if (!(hop.most < 0.1 && high.most > hop.most + 0.15 && long.most > high.most + 0.15 && long.most > 0.9 && long.root > 0.1
        && long.after < 0.2 && long.under < -0.02 && Math.abs(long.settled) < 0.01 && Math.abs(slow.most - long.most) < 0.05)) bad.push(body);
      seen[body] = [hop, high, long].map((o) => +o.most.toFixed(2)); seen.long = long;
    }
    const calm = fall(1 / 60, 'nettle', 1, true).most;
    return ok(!bad.length && calm < 0.5, { bad, calm, seen });
  },
});
