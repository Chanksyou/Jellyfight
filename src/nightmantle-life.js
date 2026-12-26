// The healed Nightmantle's days (src/nightmantle.js hands over here once it's well): a plain grey manta with a white belly, not afraid of the light any more.
//
// It glides about its dune, and out over the breakers and back; turns over and over itself in the air, as mantas do where there is something to eat; lies on the crest in the sun, a
// wingtip lifting; goes down into the sand and comes up somewhere else; and when turtles hatch at the foot of the dune it goes over them, slowly, so that they cross in its shadow. Come up
// to it and it goes once round you, one eye on you. The grass stands up where it has passed. Nothing runs on a loop: what comes next, where and how long is rolled anew each time,
// never one of the last two things.
//
// A new thing for it to do is one entry in ACTS: `odds`, and a `make(life, b)` that rolls its `secs` or its `way` (places to go by, from its spot), its `keys` (as in nightmantle.js), and
// what happens when (`cues`: [time, do]). It gives null where it can't be done now.
import { PLAY } from './jungle-land.js';
import { smooth } from './barrowback-model.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, PI, abs, exp, max, min } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), some = (n) => Math.floor(random() * n);
const PACE = 0.34, ROAM = 0.78;                 // m/s it glides at; how far from the middle of its ground it goes, but for the sea (m)
const LIES = { lie: [[0, 1]], y: [[0, 0.012]], amp: [[0, 0]], flap: [[0, 0]], pitch: [[0, 0]], arch: [[0, 0]], mouth: [[0, 0.04]], dawn: [[0, 0]], tl: [[0, 0]] };

export const ACTS = {
  // round its dune in long loose loops, a point or two of them off to the side
  loops: { odds: 3, make: (l, b) => ({ way: Array.from({ length: 3 + some(3) }, () => l.any(b, 0.35)), keys: { y: [[0, 0.18], [2.5, roll(0.14, 0.3)], [6, roll(0.16, 0.36)], [10, 0.2]] } }) },
  // out over the breakers and back, high over the beach, low over the water, its wingtips all but in it
  sea: { odds: 3, make(l, b) { const S = l.seas(b); if (!S.length) return null; const p = S[some(S.length)], q = S[some(S.length)], out = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }; return { free: true, pace: 1.35, way: [p, l.off(b, out), q, { x: b.mid.x, z: b.mid.z }], keys: { y: [[0, 0.18], [1.5, 0.3], [5, 0.13], [9, 0.13], [13, 0.26]], amp: [[0, 0.5]], rate: [[0, 0.5]] } }; } },
  // over and over itself, one turn after another, its mouth wide and its white belly to the sky
  roll_: { odds: 2, make(l, b) { if (b.near === false && b.far > 3.5) return null; const n = 1 + some(3), each = 2.1, secs = n * each + 0.8, K = [[0, 0]], hi = roll(0.34, 0.42); for (let i = 0; i < n; i++) K.push([0.4 + (i + 1) * each, TAU * (i + 1), 'lin']); return { secs, turns: n, pace: 0.5, keys: { pitch: [[0, 0], [0.4, 0], ...K.slice(1)], y: [[0, 0.2], [0.5, hi], [secs - 0.6, hi], [secs, 0.2]], mouth: [[0, 0.1], [0.8, 0.9], [secs - 0.8, 0.8], [secs, 0.1]], lobe: [[0, 0.3], [0.8, -0.3], [secs, 0.3]], arch: [[0, 0], [0.8, 1.6], [secs - 0.5, 1.6], [secs, 0]], amp: [[0, 0.4], [0.6, 0.18], [secs, 0.42]], flap: [[0, 0.1], [0.8, 0.35], [secs, 0.1]] } }; } },
  // flat on the crest, a wing lifting now and then
  bask: { odds: 2, make(l, b) {
    const secs = roll(6, 11), K = { ...LIES, lie: [[0, 0], [0.9, 1], [secs - 1, 1], [secs - 0.5, 0]], y: [[0, 0.16], [0.9, 0.014], [secs - 1, 0.014], [secs, 0.2]], flap: [[0, 0.4], [0.9, 0], [secs - 0.9, 0], [secs - 0.7, 0.8, 'out'], [secs - 0.3, -0.5], [secs, 0.1]], asym: [[0, 0], [1, 0]], right: [[0, 1], [1.5, 1], [2.2, 0.25]], left: [[0, 1], [1.7, 1], [2.4, 0.25]], ty: [[0, 0]] };
    for (let t = roll(1.5, 2.5); t < secs - 2.6; t += roll(1.6, 3)) { const s = side() * roll(0.12, 0.4); K.asym.push([t, 0], [t + 0.5, s, 'out'], [t + 1.2, 0]); K.ty.push([t, 0], [t + 0.7, -2 * s], [t + 1.4, 0]); } K.right.push([secs - 1.4, 0.25], [secs - 1, 1]); K.left.push([secs - 1.4, 0.25], [secs - 1, 1]);
    return { to: l.flat(b), secs, still: true, keys: K, cues: [[0.8, (m) => { m.sand.spray(m.x, m.z, 0.25, 10, 0.25, 0.25, 2); m.gust(0.5); }], [secs - 0.65, (m) => { m.say('out', m.x, m.z, 0.5); m.sand.spray(m.x, m.z, 0.2, 16, 0.5, 0.4, 2); m.gust(0.8); }]] };
  } },
  // down into the sand and up again somewhere else, as it did, only for the joy of it
  under: { odds: 1.6, make(l, b) { const secs = roll(3.4, 4.6); return { secs, under: true, pace: 1.3, way1: l.any(b, 0.5), keys: { y: [[0, 0.18], [0.25, 0.22, 'out'], [0.8, -0.13, 'in'], [secs - 1.2, -0.13], [secs - 0.5, 0.36, 'out'], [secs, 0.2]], pitch: [[0, 0.1], [0.25, 0.3], [0.6, -0.75], [1, 0], [secs - 1.3, 0], [secs - 0.95, 1.0, 'out'], [secs - 0.4, 0.1], [secs, 0]], flap: [[0, 0.1], [0.25, 0.7], [0.7, -0.2], [secs - 1.1, 0.4], [secs - 0.8, -0.6, 'out'], [secs, 0.1]], amp: [[0, 0.2], [0.3, 0], [secs - 0.4, 0], [secs, 0.42]] },
    cues: [[0.75, (m) => { m.say('under', m.x, m.z, 0.6); m.sand.spray(m.x, m.z, 0.16, 22, 0.5, 0.3, 3); m.gust(0.7); }], [secs - 1.15, (m) => { m.say('leaps', m.x, m.z, 0.6); m.sand.spray(m.x, m.z, 0.18, 40, 0.85, 0.4, 5); m.gust(1); m.pour = 1.4; }]] }; } },
  // turtles hatch at the foot of its dune, and it goes over them, slowly, so they have shade on the way down
  shade: { odds: 2, make(l, b) { const H = b.jungle.parts?.find((p) => p.hatchlings)?.hatchlings; return H?.nests.length ? { secs: roll(16, 24), brood: H, pace: 0.5, free: true, keys: { y: [[0, 0.2], [2, 0.3]], amp: [[0, 0.3]], rate: [[0, 0.42]] } } : null; } },
  // you came up to it: once round you, looking at you all the way, and a word
  greet: { odds: 0, make() { const secs = roll(4.5, 6); return { secs, round: side(), keys: { y: [[0, 0.18], [secs * 0.5, 0.22], [secs, 0.18]], amp: [[0, 0.3]], lobe: [[0, 0.3], [0.6, -0.1], [secs, 0.3]] }, cues: [[0.8, (m) => { m.say('well'); m.voice = 0; }]] }; } },
};

export class Life {
  constructor(manta) { this.b = manta; this.reset(); }
  reset() { this.last = []; this.act = null; this.way = []; this.shy = 5; this.apart = true; this.sea = null; this.name = null; }
  start() { this.wander(); }
  any(b, least = 0.3) { let p; for (let i = 0; i < 30; i++) { const a = roll(-PI, PI), d = ROAM * Math.sqrt(random()); p = { x: b.mid.x + sin(a) * d, z: b.mid.z + cos(a) * d }; if (hypot(p.x - b.x, p.z - b.z) > least && hypot(p.x - b.px, p.z - b.pz) > 0.25) break; } return p; }
  // somewhere it can lie flat, not on top of you
  flat(b) { let best = null, low = 9; for (let i = 0; i < 24; i++) { const p = this.any(b, 0.15), q = b.drops(p.x, p.z, 0.3) + 0.2 * smooth(0.5, 0.3, hypot(p.x - b.px, p.z - b.pz)); if (q < low) { low = q; best = p; } } return best; }
  // the open water nearest its dune, a few places of it: looked up once
  seas(b) {
    if (this.sea) return this.sea; const all = [], J = b.jungle, E = PLAY + 0.25; for (let x = -E; x <= E; x += 0.2) for (let z = -E; z <= E; z += 0.2) if (J.land.level(x, z) < 0.001 && J.land.at(x, z) < -0.03 && J.land.shore(x, z) < 1) { const u = x - b.home.x, v = z - b.home.z, d = hypot(u, v); if (d > 0.8 && d < 3) all.push({ x: u, z: v, d }); }
    all.sort((p, q) => p.d - q.d); this.sea = []; for (const p of all) if (this.sea.length < 5 && !this.sea.some((q) => hypot(q.x - p.x, q.z - p.z) < 0.6)) this.sea.push(p); return this.sea;
  }
  // from p a little further out, away from the middle of the map
  off(b, p) { const x = p.x + b.home.x, z = p.z + b.home.z, l = hypot(x, z) || 1; return { x: p.x + x / l * 0.45, z: p.z + z / l * 0.45 }; }
  // what next: any act but the last two, the likelier ones more often
  wander(name) {
    const b = this.b, can = name ? [name] : Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); let sum = 0; for (const k of can) sum += ACTS[k].odds; let r = random() * sum; const next = can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0], A = ACTS[next].make(this, b);
    if (!A) { this.last = [next, this.last[0]]; if (!name) this.wander('loops'); return; } A.name = this.name = next; if (ACTS[next].odds) this.last = [next, this.last[0]]; this.act = A; this.way = A.way || []; this.leg = 0;
    if (A.brood && A.brood.all.every((q) => q.gone)) { A.brood.all = []; A.brood.hatch(0); }
    if (A.to) { this.way = [A.to]; b.play('swim', 9e9, { y: [[0, b.base.y], [1.5, 0.18]] }, 0.5); } else b.play(next === 'greet' ? 'greet' : 'swim', A.secs || 9e9, A.keys, 0.6);
    if (A.round) this.round = atan2(b.x - b.px, b.z - b.pz);
  }
  // on along its way: it turns to where it is going and glides there, round you and not through you
  go(p, pace, dt, free) {
    const b = this.b, dx = p.x - b.x, dz = p.z - b.z, d = hypot(dx, dz); let want = atan2(dx, dz); const to = atan2(b.px - b.x, b.pz - b.z), off = Math.atan2(sin(want - to), cos(want - to)); if (b.far < 0.4 && abs(off) < 1.1) want = to + (off < 0 ? -1.3 : 1.3);
    b.turnTo(want, 1.9, dt, 1.7); b.sp += (pace * (0.85 + 0.3 * sin(b.phase + 2.4)) * smooth(-0.6, 0.6, cos(want - b.yaw) + 0.4) - b.sp) * (1 - exp(-1.6 * dt)); this.on(dt, free); return d;
  }
  on(dt, free) { const b = this.b, x = b.x + sin(b.yaw) * b.sp * dt, z = b.z + cos(b.yaw) * b.sp * dt; if (free || hypot(b.x - b.mid.x, b.z - b.mid.z) > ROAM + 0.1) { b.x = x; b.z = z; } else b.glide(dt); }
  // every frame once it's well
  update(dt, you) {
    const b = this.b, A = this.act; this.shy -= dt; if (this.meets()) return; if (!A) return this.wander(); const pace = PACE * (A.pace || 1); let free = A.free || hypot(b.x - b.mid.x, b.z - b.mid.z) > ROAM + 0.15;
    if (this.way.length) {
      const p = this.way[0], d = this.go(p, pace, dt, free); this.leg += dt; if (d < 0.16 || this.leg > 14 || (d < 0.4 && this.leg > 7)) { this.way.shift(); this.leg = 0; if (!this.way.length && A.to) b.play('act', A.secs, A.keys, 0.4); else if (!this.way.length) return this.wander(); }
      return;
    }
    if (A.round) { const s = A.round, r = 0.36, want = atan2(b.x - b.px, b.z - b.pz) + s * (PI / 2 + max(-1, min(1, (b.far - r) * 5))); b.turnTo(want, 3, dt, 2.6); b.sp += (0.42 - b.sp) * (1 - exp(-2 * dt)); this.on(dt, false); }
    else if (A.still) { b.sp *= exp(-4 * dt); this.on(dt, false); }
    else if (A.brood) { let n = 0, x = 0, z = 0; for (const a of A.brood.all) if (!a.gone) { x += a.x; z += a.z; n++; } if (!n || b.t >= b.secs) { A.brood = null; this.way = [{ x: b.mid.x, z: b.mid.z }]; this.leg = 0; return; } const c = b.clock * 0.7; this.go({ x: x / n - b.home.x + sin(c) * 0.22, z: z / n - b.home.z + cos(c) * 0.22 }, this.away > 0.6 ? PACE * 1.6 : pace, dt, true); this.away = hypot(x / n - b.home.x - b.x, z / n - b.home.z - b.z); }
    else if (A.under) { if (b.pose.y < 0.02) { b.sand.lay(b.x, b.z, b.yaw, 0.42, 0.42); b.mound(0.8); } else b.sand.uniforms.uMound.value.z *= exp(-9 * dt); this.go(A.way1, pace, dt, false); }
    else { b.turnTo(b.yaw + 0.3, 1, dt); b.sp += (pace * 0.4 - b.sp) * (1 - exp(-2 * dt)); this.on(dt, free); }
    if (A.cues) for (const [at, act] of A.cues) if (b.now(at)) act(b);
    if (b.t >= b.secs) { if (A.turns) b.unwind(A.turns); this.wander(); }
  }
  // you've come up to it, and it hasn't greeted you for a while
  meets() { const b = this.b; if (b.far > 0.8) this.apart = true; if (!this.apart || this.shy > 0 || b.far > 0.5 || (this.act && (this.act.turns || this.act.under || this.act.still || this.act.brood)) || b.move === 'greet') return false; this.apart = false; this.shy = roll(18, 34); this.wander('greet'); return true; }
}
