// Stories: Normal's 12 Attack upgrades (content/upgrades.kdl, docs/jelly-types phase P8n) and the words
// they brought: trap-on-hit, homing, wobble, focus-ramp, big-splash, travel-boost, wake-bubble, and new
// props on stat (no-penalty), rebound (walls-only) and echo-bubble (on="kill"). Popcorn says it with
// split-on-hit, which Split Blob brought (src/stories/poison.js).
import { bus } from '../events.js';
import { LOOK } from '../look.js';
import { sfx } from '../sfx.js';
import { juice } from '../juice.js';
import { CONTENT, compileMods, compileTreasures } from '../content.js';
import { parse } from '../kdl.js';
import { G, V, offs, ok, record, roachAt, setupFight, spy, step, story, stub, tp } from './kit.js';

const NORMAL_POOL = ['doubleBubble', 'popcorn', 'bubbleTrap', 'bigBubble', 'homing', 'wobble', 'bubbleChain', 'rapidPop', 'bigFinish', 'weeby', 'wakeBubbles', 'bubbleRing'];

// the run's combined effects become what it owns (and its jelly's own) plus these words, until the story ends
function withWords(src) {
  const { run } = G();
  const [t] = compileTreasures(parse(`treasure "p8n" name="P8n" icon="x" text="x" {\n${src}\n}`, 'p8n.kdl'), 'p8n.kdl');
  const m = compileMods(run.owned, run.evolved || [], run.upgrades || [], run.attack ? run.jelly : null);
  for (const fx of t.effects) fx(m, 0);
  Object.defineProperty(run, 'mods', { value: m, configurable: true, writable: true });
  offs.push(() => { delete run.mods; });
  G().enemies.mods = m;
  return m;
}
const mistake = (src) => { try { compileTreasures(parse(`treasure "x" name="X" icon="x" text="x" {\n${src}\n}`, 't.kdl'), 't.kdl'); return null; } catch (e) { return e.message; } };
// a Normal run whose jelly doesn't fire by itself (what a story blows by hand still flies)
const calm = () => { setupFight({ types: 'normal' }); stub(G().run.bubbles, 'volley', () => false); };
// the word `src`, or the Attack upgrades `ids`, as the run's effects (the upgrades list must change size to be seen: see Run.mods)
const give = (ids) => { G().run.upgrades = [...ids]; };

// ------------------------------------------------------------------ the scene
const bell = () => { const { player, run } = G(); return player.position.clone().setY(player.position.y + run.cfg.height * 0.75); };
// a bug standing still at a world point (its middle there)
function bugAt(at, hp = 9999) {
  const e = roachAt(0, 0, { still: true, hp });
  e.pos.set(at.x, at.y - e.r, at.z);
  return e;
}
// one plain bubble, full Attack damage, from the bell along `dir` (or at `target`); `o` overrides
const shoot = (o = {}) => { const { run } = G(); return run.bubbles.blow(o.from || bell(), o.target || null, { size: run.S.bubbleSize, dmg: run.S.bubbleDamage, pierce: 1, dir: V(0, 0, -1), ...o }); };
// a bubble that hangs where it is
const hang = (at, o = {}) => shoot({ from: at, speed: 0.001, ...o });
const clean = () => { G().enemies.clear(); G().run.bubbles.reset(); };
// a hit as the flight loop strikes it
const hit = (e, dmg = 6, o = {}) => G().run.bubbles.strike({ elems: new Set(), tint: null, dmg, pierce: 1, vel: V(0, 0, -0.3), hit: new Set(), r: 0.0065, ...o }, e, G().run.mods);
// every damage a bug took, in order: [amount, source]
const took = (log, e) => log.filter((d) => d.targetId === e.id).map((d) => [+d.amount.toFixed(4), d.source]);
// a horizontal direction from the bell with `free` metres of open air (or with a wall between `near` and `far`)
function open(free = 0.7) {
  const { world } = G(), at = bell();
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, d = V(Math.sin(a), 0, -Math.cos(a));
    if (!world.cast(at, d, free)) return d;
  }
  return null;
}
function wall(near = 0.08, far = 0.3) {
  const { world } = G(), at = bell();
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, d = V(Math.sin(a), 0, -Math.cos(a)), h = world.cast(at, d, far);
    if (h && h.distance > near && Math.abs(h.normal.y) < 0.2) return { dir: d, hit: h };
  }
  return null;
}
// follow a bubble until it is spent: every position it was at, and the one it popped at
function follow(b, frames = 700) {
  const path = [];
  let popped = null;
  step(frames, () => { path.push(b.m.position.clone()); if (b.done) { popped = b.m.position.clone(); return true; } return false; });
  return { path, popped };
}
const horizontal = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------------ the words
story('treasures/trap-on-hit', {
  about: 'trap-on-hit chance=1 time=1.5: a hit traps an ordinary bug in a bubble, standing still for 1.5 s, then the bubble bursts; a bug that dies bursts it too; Elites and the boss are never trapped, nor is a bug that the hit kills; chance=0 and time=0 are mistakes.',
  setup() { calm(); },
  play() {
    const { run, enemies } = G(), B = run.bubbles;
    withWords('trap-on-hit chance=1 time=1.5');
    const a = roachAt(0, -0.45, { hp: 9999 });
    hit(a);
    const held0 = a.trapT, bubble = B.traps.length === 1 && B.traps[0].m.visible;
    step(20);
    const p0 = a.pos.clone();
    step(60);
    const held = a.pos.distanceTo(p0) < 1e-4;
    step(40);
    const freed = !(a.trapT > 0) && B.traps.length === 0;
    const q = a.pos.clone();
    step(30);
    const walks = a.pos.distanceTo(q) > 0.002;
    // it can be trapped again, and dying bursts the bubble
    hit(a); hit(a);
    const once = B.traps.length === 1;
    enemies.kill(a, true);
    step(2);
    const burst = B.traps.length === 0;
    // an Elite and a bug the hit kills
    const elite = enemies.addProxy({ position: V(0, 0, 0), r: 0.03, damage() {} });
    const weak = roachAt(0.2, -0.3, { hp: 5 });
    hit(elite); hit(weak);
    return ok(bubble && held0 > 1.4 && held && freed && walks && once && burst && !elite.trapT && !B.traps.length && !weak.trapT && !!mistake('trap-on-hit chance=0') && !!mistake('trap-on-hit time=0'), { bubble, held0, held, freed, walks, once, burst, elite: elite.trapT, weak: weak.trapT });
  },
});

// a bubble flying past a bug 6 cm off its line: does it hit it, and how hard did it turn
function passBy() {
  clean();
  const at = bell(), e = bugAt(at.clone().add(V(0.06, 0, -0.15)));
  const log = record('damage_taken');
  const b = shoot(), turn = [];
  let last = b.vel.clone().normalize();
  step(60, () => { const v = b.vel.clone().normalize(); turn.push(v.angleTo(last) / (1 / 60)); last = v; return b.done; });
  return { hit: log.some((d) => d.targetId === e.id && d.source === 'bubble'), turn: Math.max(...turn), speed: +b.vel.length().toFixed(3) };
}
story('treasures/homing', {
  about: 'homing 4: a bubble flying past a bug 6 cm off its line curves in and hits it, turning no faster than 4 radians a second and keeping its speed; without the word it misses; turn=0 is a mistake.',
  setup() { calm(); },
  play() {
    const off = passBy();
    withWords('homing 4');
    const on = passBy();
    return ok(!off.hit && on.hit && on.turn <= 4.05 && on.turn > 1 && Math.abs(on.speed - 0.57) < 0.01 && !!mistake('homing 0'), { off, on });
  },
});

// how far a bubble flying straight swings off its line
function swing() {
  clean();
  const dir = open(0.6), b = shoot({ dir }), side = V(-dir.z, 0, dir.x), from = b.m.position.clone();
  let lo = 0, hi = 0;
  step(40, () => { const x = b.m.position.clone().sub(from).dot(side); lo = Math.min(lo, x); hi = Math.max(hi, x); return b.done; });
  return +(hi - lo).toFixed(4);
}
story('treasures/wobble', {
  about: 'wobble 0.02: a bubble swings from side to side as it flies, about 2 cm to either side of its line; without the word it flies dead straight; width=0 is a mistake.',
  setup() { calm(); },
  play() {
    const off = swing();
    withWords('wobble 0.02');
    const on = swing();
    return ok(off < 0.001 && on > 0.02 && on < 0.045 && !!mistake('wobble 0'), { off, on });
  },
});

story('treasures/focus-ramp', {
  about: 'focus-ramp 0.1 most=0.5: each hit in a row on the same bug does 10% more than the one before, up to +50%; a hit on another bug starts the count over; most below step is a mistake.',
  setup() { calm(); },
  play() {
    const { run } = G();
    withWords('focus-ramp 0.1 most=0.5');
    const a = roachAt(0, -0.2, { hp: 9999 }), b = roachAt(0.2, -0.2, { hp: 9999 });
    const log = record('enemy_hit');
    for (let i = 0; i < 8; i++) hit(a, 6, { main: true });   // (main: a volley's own bubble, whose first hit counts)
    hit(b, 6, { main: true }); hit(a, 6, { main: true });
    const seq = log.map((d) => +d.amount.toFixed(3));
    const want = [6, 6.6, 7.2, 7.8, 8.4, 9, 9, 9, 6, 6];
    return ok(seq.length === want.length && seq.every((x, i) => Math.abs(x - want[i]) < 0.01) && !!mistake('focus-ramp 0.1 most=0.05'), { seq });
  },
});

// a bubble blown at a bug, and a second bug `side` m to the side of it: what each bug took, and the splash's
function splashed(side = 0.05) {
  clean();
  const first = bell().add(V(0, 0, -0.1)), a = bugAt(first), c = bugAt(first.clone().add(V(side, 0, 0)));
  const log = record('damage_taken');
  follow(shoot({ target: a }));
  return took(log, c);
}
story('treasures/big-splash', {
  about: 'big-splash 0.05: a bubble that pops on a bug splashes every other bug within 5 cm for the whole hit (7), where a plain splash reaches 2.6 cm and does 0.4x; a bug 12 cm off takes nothing; reach=0 is a mistake.',
  setup() { calm(); },
  play() {
    const plain = splashed();
    withWords('big-splash 0.05');
    const on = splashed(), far = splashed(0.12);
    return ok(!plain.length && on.length === 1 && on[0][0] === 7 && on[0][1] === 'splash' && !far.length && !!mistake('big-splash 0'), { plain, on, far });
  },
});

// swim `m` metres along x, a tenth of a metre a frame
function swim(m = 4.2) {
  const { player } = G(), x0 = player.position.x;
  for (let i = 1; i <= Math.round(m * 10); i++) { player.position.x = x0 + i * 0.1; step(1); }
}
story('treasures/wake-bubble', {
  about: 'wake-bubble: every 2 m you swim leaves a bubble floating where you were (4.2 m leaves 2, standing still none); the first bug to touch one pops it, and every bug within 6 cm, for 4x Attack damage (28); an untouched one is gone after 4 s; dmg=0 is a mistake.',
  setup() { calm(); },
  play() {
    const { run } = G(), B = run.bubbles, floating = () => B.list.filter((b) => b.life && !b.done);
    withWords('wake-bubble');
    step(30);
    const still = floating().length;
    swim();
    const left = floating(), at = left.map((b) => b.m.position.clone());
    step(30);
    const stayed = left.every((b, i) => b.m.position.distanceTo(at[i]) < 0.01);
    const e = bugAt(at[0]), side = bugAt(at[0].clone().add(V(0.05, 0, 0))), far = bugAt(at[0].clone().add(V(0.15, 0, 0))), log = record('damage_taken');
    step(6);
    const hurt = took(log, e).filter(([, src]) => src === 'bubble'), splashed = took(log, side), farHurt = took(log, far);
    step(60 * 5);
    return ok(still === 0 && left.length === 2 && stayed && hurt.length === 1 && hurt[0][0] === 28 && splashed.length === 1 && splashed[0][0] === 28 && !farHurt.length && !floating().length && !!mistake('wake-bubble dmg=0'), { still, left: left.length, stayed, hurt, splashed, farHurt, after: floating().length });
  },
});

// ------------------------------------------------------------------ the looks of Wake Bubbles, Homing, Bubble Ring and Big Finish (looks only: no damage, radius or timer moves)
story('looks/wake-bubble', {
  about: 'A Wake Bubble reads as a mine: flagged and tinted its own colour (not the giant look, which also changes a splash), a bloop and a ring of its blast size when left, a steady film until its last second then blinking, still blinking on Low graphics and fading steadily (no flashing) in Reduce effects, bursting with the big pop; its 28 for bugs within 6 cm is unchanged.',
  setup() { calm(); },
  play() {
    const { run } = G(), B = run.bubbles, fx = B.fx, floating = () => B.list.filter((b) => b.wake && !b.done);
    withWords('wake-bubble');
    const blows = spy(sfx, 'blow'), rings = spy(fx, 'ring');
    swim();
    const left = floating(), w = left[0], tint = B.tint.wake.getHex();
    const flagged = left.length === 2 && left.every((b) => b.wake && !b.big && b.m.userData.color === B.tint.wake);
    const dropRings = rings.filter((c) => c[1] === tint && Math.abs(c[2] - 0.06) < 1e-9).length;
    const blooped = blows.length >= 2;
    const calmFilm = []; step(20, () => { calmFilm.push(w.m.userData.opacity); return false; });
    const sample = () => { const o = []; step(40, () => { o.push(w.m.userData.opacity); return false; }); return o; };
    const steady = calmFilm.every((x) => x === 1);
    w.t = w.life - 0.9; const blinkOn = sample();                       // its last second: blinking
    const blinks = Math.min(...blinkOn) < 0.5 && Math.max(...blinkOn) > 0.9;
    w.t = w.life - 0.9; stub(fx, 'low', () => true); const blinkLow = sample();   // Low graphics keep the cue
    const lowBlinks = Math.min(...blinkLow) < 0.5 && Math.max(...blinkLow) > 0.9;
    w.t = w.life - 0.9; const was = juice.calm; juice.calm = true; offs.push(() => { juice.calm = was; }); const fade = sample();   // Reduce effects: it only fades, never flashes back up
    const fades = fade.every((x, i) => i === 0 || x <= fade[i - 1] + 1e-9) && fade.at(-1) < 0.6;
    juice.calm = was; w.t = 0.1;
    const e = bugAt(w.m.position), side = bugAt(w.m.position.clone().add(V(0.05, 0, 0))), log = record('damage_taken'), pops = spy(sfx, 'pop');
    step(6);
    const hurt = took(log, e).filter(([, src]) => src === 'bubble').map(([x]) => x), splash = took(log, side).map(([x]) => x);
    return ok(flagged && dropRings === 2 && blooped && steady && blinks && lowBlinks && fades && hurt.join() === '28' && splash.join() === '28' && pops.some((c) => c[0] === true),
      { flagged, dropRings, blooped, steady, blinks, lowBlinks, fades, hurt, splash, pops: pops.map((c) => c[0]) });
  },
});

story('looks/homing-trail', {
  about: 'A bubble that is steering toward a bug (b.seeking) leaves thin streaks in the trail colour, so the curve shows; a bubble with no Homing, and one on Low graphics or in Reduce effects, leaves none, and the hit is the same.',
  setup() { calm(); },
  play() {
    const { run } = G(), B = run.bubbles, L = run.gadgets.looks, col = B.homingCol;
    const streaks = () => spy(L, 'streak');
    const count = (log) => log.filter((c) => c[2] === col).length;
    const off = streaks(); const plain = passBy(); const offN = count(off);
    withWords('homing 4');
    const on = streaks(); const homed = passBy(); const onN = count(on);
    const seekedOnly = (() => { clean(); const b = shoot(); const log = streaks(); step(20); return count(log); })();   // nothing to steer toward: nothing drawn
    stub(B.fx, 'low', () => true); const lowLog = streaks(); passBy(); const lowN = count(lowLog);
    return ok(!plain.hit && homed.hit && offN === 0 && onN >= 3 && seekedOnly === 0 && lowN === 0, { offN, onN, seekedOnly, lowN });
  },
});

story('looks/bubble-ring', {
  about: 'The big bubble of Bubble Ring (a shot that goes through every bug) is tagged, glows its own colour and ripples the water behind it; a ring leaves the bell with it; ordinary bubbles do none of that, nor does it on Low graphics or in Reduce effects; the 4.9 it hits for is unchanged.',
  setup() { setupFight({ types: 'normal' }); },
  play() {
    const { run } = G(), B = run.bubbles, fx = B.fx, hex = B.ringCol.getHex();
    const ripples = (o) => { clean(); const log = spy(fx, 'ring'); const b = shoot(o); step(40); return log.filter((c) => c[1] === hex).length; };
    const plain = ripples({}), ring = ripples({ ring: true, big: true, size: 3, pierce: 99 });
    stub(fx, 'low', () => true); const low = ripples({ ring: true, big: true, size: 3, pierce: 99 });
    fx.low = () => false;
    const was = juice.calm; juice.calm = true; offs.push(() => { juice.calm = was; }); const quiet = ripples({ ring: true, big: true, size: 3, pierce: 99 }); juice.calm = was;
    // the volley: the 4th Attack is tagged and sends its ring from the bell; the others are not
    give(['bubbleRing']);
    clean(); roachAt(0, -0.1, { hp: 99999 });
    const blows = spy(B, 'blow'), rings = spy(fx, 'ring');
    step(60 * 6);
    const big = blows.filter((c) => c[2].big), launch = rings.filter((c) => c[1] === hex).length;
    return ok(plain === 0 && ring >= 4 && low === 0 && quiet === 0 && big.length >= 2 && big.every((c) => c[2].ring === true && Math.abs(c[2].dmg - 4.9) < 0.01) && blows.filter((c) => !c[2].big).every((c) => !c[2].ring) && launch >= big.length, { plain, ring, low, quiet, big: big.length, launch });
  },
});

story('looks/big-finish', {
  about: 'Big Finish: when its splash reaches another bug it adds a bright inner ring, a ring of droplets and a plink on top of the usual ring; a plain splash and a splash that reaches nobody show none of them, Low graphics drop only the droplets, and the 7 each bug takes is unchanged.',
  setup() { calm(); },
  play() {
    const { run } = G(), B = run.bubbles, fx = B.fx, core = B.finishCol.getHex();
    const run1 = (side, low = false) => {
      if (low) stub(fx, 'low', () => true);
      const rings = spy(fx, 'ring'), bursts = spy(fx, 'burst'), plinks = spy(sfx, 'bigFinish');
      const got = splashed(side);
      if (low) fx.low = () => false;
      return { got, inner: rings.filter((c) => c[1] === core).length, bursts: bursts.length, plinks: plinks.length };
    };
    const plain = run1(0.05);
    withWords('big-splash 0.05');
    const on = run1(0.05), far = run1(0.12), low = run1(0.05, true);
    return ok(!plain.inner && !plain.plinks && on.inner === 1 && on.plinks === 1 && on.bursts >= plain.bursts + 6 && on.got[0]?.[0] === 7 && !far.inner && !far.plinks && !far.got.length && low.inner === 1 && low.plinks === 1 && low.bursts < on.bursts && low.got[0]?.[0] === 7, { plain, on, far, low });
  },
});

story('treasures/travel-boost', {
  about: 'travel-boost 0.1: a hit does 10% more for every 2 cm its bubble flew before it landed: 6, 9 and 12 for a bubble that flew 0, 10 and 20 cm; step=0 is a mistake.',
  setup() { calm(); },
  play() {
    withWords('travel-boost 0.1');
    clean();
    const a = bugAt(bell().add(V(0, 0, -0.4))), log = record('enemy_hit');
    for (const travel of [0, 0.1, 0.2]) hit(a, 6, { travel });
    const seq = log.filter((d) => d.targetId === a.id).map((d) => +d.amount.toFixed(3));
    return ok(seq.join() === '6,9,12' && !!mistake('travel-boost 0'), { seq });
  },
});

story('looks/weeby-charge', {
  about: 'Weeby: a bubble\'s halo grows and brightens toward white the further it has flown (looks only), and a hit from 14 cm or more lands with a glint and a thud while one up close has neither; the hits are still 6, 9 and 12 for 0, 10 and 20 cm.',
  setup() { calm(); },
  play() {
    const { run } = G(), B = run.bubbles, W = B.weeby;
    withWords('travel-boost 0.1');
    clean();
    const a = bugAt(bell().add(V(0, 0, -0.4))), log = record('enemy_hit');
    let glints = 0, thuds = 0;
    B.treasureLooks ||= { contact() {} };
    stub(B.treasureLooks, 'contact', (at, col) => { if (col === W.col) glints++; }); stub(sfx, 'bonusThud', () => { thuds++; });
    hit(a, 6, { travel: 0 }); const near = glints + thuds;
    hit(a, 6, { travel: 0.1 }); const mid = glints + thuds;
    hit(a, 6, { travel: 0.2 }); const far = glints === 1 && thuds === 1;
    const seq = log.filter((d) => d.targetId === a.id).map((d) => +d.amount.toFixed(3)).join();
    const holds = spy(B.fx.glow, 'hold'), b = shoot({ dir: V(1, 0, 0) });
    b.travel = 0; B.weebyGlow(b, 0.013, run.mods.travelBoost, 1 / 60); const [, c0, s0, a0] = holds.at(-1);
    b.travel = 0.3; B.weebyGlow(b, 0.013, run.mods.travelBoost, 1 / 60); const [, c1, s1, a1] = holds.at(-1);
    const charged = s1 > s0 * 1.4 && a1 > a0 + 0.3 && c1.b > 0.99 && c1.r > 0.99;   // grown, brighter, white
    clean();
    return ok(seq === '6,9,12' && near === 0 && mid === 0 && far && charged, { seq, near, mid, far, s0, s1, a0, a1 });
  },
});

story('looks/big-bubble-drawn-size', {
  about: 'Big Bubble (+300% Attack size): a bubble is drawn no bigger than --bubble-draw-cap (a giant one --bubble-draw-cap-big x it) so it never fills a phone\'s screen, but never smaller than its real hit size; an ordinary bubble is drawn exactly as before; hit size and splash don\'t change.',
  setup() { calm(); },
  play() {
    const { run } = G(), B = run.bubbles, cap = LOOK.num('bubble-draw-cap', 0.036);
    const at = (size, big = false) => { const b = { r: 0.0065 * size, big }; return B.drawn(b); };
    const plain = Math.abs(at(1) - 0.0065 * B.draw) < 1e-12, bigger = Math.abs(at(1.5) - 0.0065 * 1.5 * B.draw) < 1e-12;
    const huge = at(4), giant = at(12, true);
    clean();
    const b = shoot({ size: 4 }), hitR = b.r;
    step(30);
    const drawnScale = Math.max(b.m.scale.x, b.m.scale.y, b.m.scale.z);
    clean();
    return ok(plain && bigger && Math.abs(huge - cap) < 1e-12 && giant >= 0.0065 * 12 && giant <= Math.max(0.0065 * 12, cap * 1.45) + 1e-12 && Math.abs(hitR - 0.026) < 1e-12 && drawnScale < cap * 1.4,
      { huge, giant, hitR, drawnScale });
  },
});

// a bubble at a wall: does it ricochet, and which way does it go
function glance() {
  clean();
  tp(4.0, 0.05, 4.2, 0);   // a wall 15 cm off, to the +z side
  const w = wall(0.1, 0.3);
  if (!w) return null;
  const b = shoot({ dir: w.dir });
  step(120, () => b.bounces || b.done);
  const turned = Math.sign(b.vel.dot(w.hit.normal)) === -Math.sign(w.dir.dot(w.hit.normal));   // it now heads away from the wall's face it came at
  const out = { bounces: b.bounces || 0, alive: !b.done, turned };
  step(10);
  out.stillFlying = !b.done;
  return out;
}
story('treasures/rebound-walls-only', {
  about: 'rebound walls-only=#true: a bubble that hits a wall glances off it, flying on away from the wall with what is left of its Range, instead of popping; nothing comes back to you (plain rebound still does); times=0 is a mistake.',
  setup() { calm(); },
  play() {
    const { run } = G();
    const off = glance();
    const plain = withWords('rebound');
    const returns = plain.rebound && !plain.ricochet;
    withWords('rebound walls-only=#true times=1');
    const m = run.mods, on = glance();
    return ok(off && !off.bounces && !off.alive && returns && m.ricochet === 1 && !m.rebound && on && on.bounces === 1 && on.alive && on.turned && on.stillFlying && !!mistake('rebound walls-only=#true times=0'), { off, returns, on, ricochet: m.ricochet });
  },
});

story('treasures/rebound-then-ricochet', {
  about: 'Ricochet with Rebound Jelly: a bubble that hits a wall on its way out glances off it first (Ricochet), and Rebound still brings it home after; Rebound no longer swallows Ricochet.',
  setup() { calm(); },
  play() {
    withWords('rebound\nrebound walls-only=#true times=1');
    const m = G().run.mods, on = glance();
    return ok(m.rebound && m.ricochet === 1 && on && on.bounces === 1, { on });
  },
});

// three bugs in a line, the bubble at the first: how many were hit by a bubble
function ladder(hp1) {
  clean();
  const at = bell(), r1 = bugAt(at.clone().add(V(0, 0, -0.12)), hp1), r2 = bugAt(at.clone().add(V(0, 0, -0.2)), 5), r3 = bugAt(at.clone().add(V(0, 0, -0.28)));
  const log = record('damage_taken');
  shoot({ target: r1 });
  step(200);
  return [r1, r2, r3].map((e) => took(log, e).filter(([, src]) => src === 'bubble').length).join('');
}
story('treasures/echo-bubble-on-kill', {
  about: 'echo-bubble on="kill": a bubble that kills its bug flies on to the next bug within 20 cm, and that one, if it kills too, to the next; a bubble that does not kill fires nothing; plain echo-bubble fires once and stops; on="hit" and on="kill" with by="tentacles" are handled.',
  setup() { calm(); },
  play() {
    const none = ladder(5);
    withWords('echo-bubble');
    const plain = ladder(5);
    withWords('echo-bubble on="kill"');
    const kill = ladder(5), noKill = ladder(9999);
    return ok(none === '100' && plain === '110' && kill === '111' && noKill === '100' && !!mistake('echo-bubble on="sometimes"') && !!mistake('echo-bubble on="kill" by="tentacles"'), { none, plain, kill, noKill });
  },
});

story('treasures/stat-no-penalty', {
  about: 'stat bubbles 1 no-penalty=#true: the extra Attack costs the others nothing, so 2 side by side each do 7, where plain `stat bubbles 1` has them do 5.25 each; two free Attacks make 3 do 7 each; it goes with a positive amount of bubbles only.',
  setup() { setupFight({ types: 'normal' }); },
  play() {
    const { run } = G(), B = run.bubbles;
    roachAt(0, -0.1);
    const volleys = () => { const blows = spy(B, 'blow'); step(60 * 3); return [...new Set(blows.map((c) => +c[2].dmg.toFixed(2)))].join(); };
    withWords('stat bubbles 1');
    const plain = volleys();
    withWords('stat bubbles 1 no-penalty=#true');
    const free = volleys();
    withWords('stat bubbles 2 no-penalty=#true');
    const two = volleys();
    return ok(plain === '5.25' && free === '7' && two === '7' && !!mistake('stat range 1 no-penalty=#true') && !!mistake('stat bubbles -1 no-penalty=#true'), { plain, free, two });
  },
});

// ------------------------------------------------------------------ the upgrades
const SAYS = {
  doubleBubble: (m) => m.freeAttacks === 0 && m.stats.add.bubbles === 1,
  popcorn: (m) => m.split?.count === 3 && m.split.dmg === 0.4,
  bubbleTrap: (m) => m.trap?.chance === 0.5 && m.trap.time === 1.5,
  bigBubble: (m) => m.stats.pct.bubbleSize === 300,
  homing: (m) => m.homing?.turn === 5 && m.stats.pct.bubbleDamage === 30,
  wobble: (m) => m.wobble?.width === 0.03 && m.bubbles.pierce === 3,
  bubbleChain: (m) => m.bubbles.echo?.onKill === true && m.bubbles.echo.dmg === 1,
  rapidPop: (m) => m.focusRamp?.step === 0.15 && m.focusRamp.most === 1.2,
  bigFinish: (m) => m.bigSplash?.reach === 0.05 && m.bigSplash.dmg === 1,
  wakeBubbles: (m) => m.wakeBubble?.dmg === 4 && m.wakeBubble.reach === 0.06 && m.wakeBubble.every === 2 && m.wakeBubble.life === 4,
  bubbleRing: (m) => m.nth.some((n) => n.every === 4 && n.effects[0]?.size === 3 && n.effects[0].pierce === 99 && n.effects[0].dmg === 0.7),
  weeby: (m) => m.travelBoost?.step === 0.1 && m.travelBoost.per === 0.02,
};
story('upgrades/normal-pool', {
  about: 'Normal has exactly 12 Attack upgrades, each setting what its text says (Double Bubble\'s extra Attack, Popcorn\'s 3 splits, Weeby, Wake Bubbles, …) and nothing before it is taken; a Normal run is offered only those, all 12 of them, and a Fire run none of them.',
  setup() { setupFight({ types: 'normal' }); },
  play() {
    const { run } = G(), wrong = [], pool = CONTENT.upgrades.filter((u) => u.jelly === 'normal').map((u) => u.id);
    for (const id of NORMAL_POOL) {
      run.upgrades = [];
      let before; try { before = SAYS[id](run.mods); } catch { before = false; }
      run.upgrades = [id];
      if (before || !SAYS[id](run.mods)) wrong.push(id);
    }
    run.upgrades = [];
    const offered = new Set();
    stub(run.ui, 'choose', (title, sub, choices) => choices.forEach((c) => offered.add(c.id)));
    for (let i = 0; i < 60; i++) run.pickUpgrade({ id: 2 }, () => {});
    const own = [...offered].every((id) => NORMAL_POOL.includes(id)) && offered.size === 12;
    setupFight({ types: 'fire' });
    const fireOffered = new Set();
    stub(G().run.ui, 'choose', (title, sub, choices) => choices.forEach((c) => fireOffered.add(c.id)));
    for (let i = 0; i < 40; i++) G().run.pickUpgrade({ id: 2 }, () => {});
    const clean2 = [...fireOffered].every((id) => !NORMAL_POOL.includes(id));
    return ok(!wrong.length && pool.length === 12 && pool.every((id) => NORMAL_POOL.includes(id)) && own && clean2, { wrong, pool: pool.length, own, offered: offered.size, clean: clean2 });
  },
});

// each upgrade in a real Normal run
const upgrade = (id, about, setup, play) => story('upgrades/' + id, { about, setup, play });
const live = () => setupFight({ types: 'normal' });

upgrade('doubleBubble', 'Double Bubble: the Normal jelly blows 2 bubbles side by side and each does 25% less Attack damage (5.25, not 7); the Attacks stat reads 2.', live, () => {
  const { run } = G(), B = run.bubbles;
  give(['doubleBubble']);
  roachAt(0, -0.1);
  const blows = spy(B, 'blow');
  step(60 * 3);
  const dmg = [...new Set(blows.map((c) => +c[2].dmg.toFixed(2)))];
  return ok(run.S.bubbles === 2 && dmg.join() === '5.25' && blows.length >= 4 && blows.length % 2 === 0, { bubbles: run.S.bubbles, dmg, blows: blows.length });
});

upgrade('popcorn', 'Popcorn: every bubble that pops on a bug splits into 3 small ones for 40% of its damage each, which fly on and never split again.', live, () => {
  const { run } = G();
  give(['popcorn']);
  const a = roachAt(0, -0.08), log = record('damage_taken'), blows = spy(run.bubbles, 'blow');
  step(60 * 2);
  const full = run.S.bubbleDamage, parents = log.filter((d) => d.targetId === a.id && d.source === 'bubble' && Math.abs(d.amount - full) < 1e-9).length;
  const halves = blows.filter((c) => Math.abs(c[2].dmg - full * 0.4) < 1e-9).length;
  return ok(parents >= 2 && halves === 3 * parents, { parents, halves });
});

upgrade('popcorn-bobby-pin', 'Popcorn with a Bobby Pin: a bubble that goes on through the bug it hit still splits into 3 at that first hit (40% each), once, not only if it pops on its last bug; the 3 never split again.', live, () => {
  const { run } = G();
  give(['popcorn']); run.owned.add('bobbyPin');
  const a = roachAt(0, -0.08), log = record('damage_taken'), blows = spy(run.bubbles, 'blow');
  step(60 * 2);
  const full = run.S.bubbleDamage, parents = log.filter((d) => d.targetId === a.id && d.source === 'bubble' && Math.abs(d.amount - full) < 1e-9).length;
  const halves = blows.filter((c) => Math.abs(c[2].dmg - full * 0.4) < 1e-9).length;
  return ok(run.mods.bubbles.pierce >= 4 && parents >= 2 && halves === 3 * parents, { pierce: run.mods.bubbles.pierce, parents, halves });
});

upgrade('bubbleTrap', 'Bubble Trap: about 1 hit in 2 traps the bug in a bubble for 1.5 s (it stands still); 160 hits trap somewhere between 60 and 100 bugs.', calm, () => {
  const { run } = G(), B = run.bubbles;
  give(['bubbleTrap']);
  const a = roachAt(0, -0.4, { hp: 9999 }), traps = spy(B, 'trapBug');
  for (let i = 0; i < 160; i++) { hit(a); step(1); }
  const times = new Set(traps.map((c) => c[1]));
  return ok(traps.length >= 60 && traps.length <= 100 && times.size === 1 && times.has(1.5), { traps: traps.length });
});

upgrade('bigBubble', 'Big Bubble: Attack size is 300% bigger, so each bubble is 4 times as wide (and its splash with it).', live, () => {
  const { run } = G(), B = run.bubbles, RADIUS = 0.0065;
  const before = run.S.bubbleSize;
  give(['bigBubble']);
  roachAt(0, -0.1);
  let b = null;
  step(120, () => { b = B.list.find((x) => !x.done) || b; return !!b; });
  return ok(before === 1 && Math.abs(run.S.bubbleSize - 4) < 1e-9 && b && Math.abs(b.r - RADIUS * 4) < 1e-6, { before, size: run.S.bubbleSize, r: b?.r });
});

upgrade('homing', 'Homing: a bubble flying past a bug 6 cm off its line curves in and hits it, where it missed before; it keeps its speed; Attack damage is 30% higher (9.1, not 7).', calm, () => {
  const { run } = G(), off = passBy(), before = run.S.bubbleDamage;
  give(['homing']);
  const on = passBy();
  return ok(!off.hit && on.hit && Math.abs(on.speed - 0.57) < 0.01 && before === 7 && Math.abs(run.S.bubbleDamage - 9.1) < 1e-9, { off, on, before, now: run.S.bubbleDamage });
});

upgrade('wobble', 'Wobble: bubbles swing about 3 cm to either side of their line as they fly, and one bubble pops on up to 3 bugs.', calm, () => {
  const off = swing();
  give(['wobble']);
  const on = swing();
  return ok(off < 0.001 && on > 0.03 && on < 0.068 && G().run.mods.bubbles.pierce === 3, { off, on });
});

upgrade('bubbleChain', 'Bubble Chain: a bubble that kills its bug flies on to the next one within 20 cm, and so on down a line; one that does not kill fires nothing.', calm, () => {
  const off = ladder(5);
  give(['bubbleChain']);
  const kill = ladder(5), noKill = ladder(9999);
  return ok(off === '100' && kill === '111' && noKill === '100', { off, kill, noKill });
});

upgrade('rapidPop', 'Rapid Pop: each hit in a row on the same bug does 15% more, up to +120%: 7, 8.05, 9.1, 10.15, then 15.4 a hit from the 9th.', live, () => {
  const { run } = G();
  give(['rapidPop']);
  const a = roachAt(0, -0.1), log = record('enemy_hit');
  step(60 * 8);
  const seq = log.filter((d) => d.targetId === a.id && d.feedback?.dir).map((d) => +d.amount.toFixed(3)), want = Array.from({ length: 12 }, (_, i) => 7 * (1 + Math.min(1.2, 0.15 * i)));
  return ok(seq.length > 11 && want.every((x, i) => Math.abs(seq[i] - x) < 0.01) && run.S.bubbleDamage === 7, { seq });
});

upgrade('bigFinish', 'Big Finish: a bubble that pops on a bug splashes the other bugs within 5 cm for the whole hit (7), where a plain splash reached 2.6 cm for 0.4x.', calm, () => {
  const off = splashed();
  give(['bigFinish']);
  const on = splashed();
  return ok(!off.length && on.length === 1 && on[0][0] === 7, { off, on });
});

upgrade('wakeBubbles', 'Wake Bubbles: swimming 4.2 m leaves 2 bubbles behind that float for 4 s; the first bug to touch one takes 28, and bugs within 6 cm of it too.', calm, () => {
  const { run } = G(), B = run.bubbles;
  swim();
  const off = B.list.filter((b) => b.life).length;
  give(['wakeBubbles']);
  swim();
  const left = B.list.filter((b) => b.life && !b.done), e = bugAt(left[0]?.m.position ?? bell()), log = record('damage_taken');
  step(6);
  const hurt = took(log, e).filter(([, src]) => src === 'bubble').map(([x]) => x);
  return ok(off === 0 && left.length === 2 && hurt.join() === '28', { off, left: left.length, hurt });
});

upgrade('bubbleRing', 'Bubble Ring: every 4th bubble is 3 times as big, goes through every bug and does 70% of the hit (4.9) to each; the rest are ordinary (7).', live, () => {
  const { run } = G();
  give(['bubbleRing']);
  roachAt(0, -0.1, { hp: 99999 });
  const blows = spy(run.bubbles, 'blow');
  step(60 * 6);
  const big = blows.filter((c) => c[2].big), plain = blows.filter((c) => !c[2].big);
  return ok(blows.length >= 8 && big.length === Math.floor(blows.length / 4) && big.every((c) => Math.abs(c[2].dmg - 4.9) < 0.01 && c[2].size === 3 && c[2].pierce >= 99) && plain.every((c) => Math.abs(c[2].dmg - 7) < 0.01), { blows: blows.length, big: big.length });
});

upgrade('weeby', 'Weeby: a bubble that flew 17 cm before it hit does about 70% more than one that flew 2 cm; Attack damage itself stays 7.', calm, () => {
  const { run } = G();
  const flightHit = (z) => {
    clean();
    const e = bugAt(bell().add(V(0, 0, z))), log = record('enemy_hit');
    follow(shoot({ target: e }));
    return log.filter((d) => d.targetId === e.id && d.feedback?.dir).map((d) => d.amount)[0];
  };
  const offNear = flightHit(-0.04), offFar = flightHit(-0.2);
  give(['weeby']);
  const near = flightHit(-0.04), far = flightHit(-0.2);
  return ok(offNear === 7 && offFar === 7 && near > 7 && near < 8.5 && far > 11 && far < 14 && run.S.bubbleDamage === 7, { offNear, offFar, near, far });
});

story('treasures/flight-combos', {
  about: 'The words that share the flight loop work together: Rebound (bubbles coming home), and rebound walls-only with homing, leave no bubble flying after 15 s.',
  setup() { calm(); },
  play() {
    const { run } = G(), B = run.bubbles;
    withWords('rebound');
    const out = shoot({ dir: open(0.7) });
    step(70);
    out.t = 1e3;   // it has been out far too long (stuck on its way home): the timed-out path
    step(60 * 15);
    const home = !B.list.length && !!out;
    clean();
    withWords('rebound walls-only=#true times=1\nhoming 4');
    const w = (tp(4.0, 0.05, 4.2, 0), wall(0.1, 0.3));
    shoot({ dir: w.dir }); shoot({ dir: open(0.7) });
    step(60 * 15);
    return ok(home && !B.list.length, { home, left: B.list.length });
  },
});

story('treasures/plain-pop-looks', {
  about: 'A plain bubble popping on a bug shows a ring and twice the droplets (12, not 6) only on the pick screen\'s stage (fx.showcase), and in play adds nothing: the same droplets, no extra ring; its soft puff is mostly clear (--bubble-pop-puff).',
  setup() { calm(); },
  play() {
    const { run, fx } = G(), B = run.bubbles, at = bell().add(V(0, 0, -0.15));
    const pop = (showcase) => {
      clean(); fx.showcase = showcase;
      const rings = spy(fx, 'ring'), bursts = spy(fx, 'burst'), puffs = spy(fx, 'puff');
      try {
      B.pop(hang(at), bugAt(at.clone().add(V(-0.05, 0, 0))), run.S, run.mods);
      } finally { fx.showcase = false; }
      return { rings: rings.length, drops: bursts.reduce((n, c) => n + c[2], 0), puff: puffs[0]?.[4] };
    };
    const play = pop(false), stage = pop(true);
    return ok(stage.rings === play.rings + 1 && stage.drops === play.drops * 2 && play.puff === LOOK.num('bubble-pop-puff', 0.2) && B.mat.uniforms.uCore.value === LOOK.num('bubble-film-core', 0.05), { play, stage });
  },
});
