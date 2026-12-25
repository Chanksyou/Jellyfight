// The healed Wickmother's days (src/wickmother.js hands over here once she's well): she wanders her high ground, and
// wherever she stops she does something else: tends her eggs, basks, looks about, stretches, curls up asleep, and comes
// round to you when you come up to her. On some of her walks the ground lights a beat after she has passed, little cool
// flames along the line her tail drew: what she did in the fight, and what it was for. Nothing runs on a loop: what comes
// next, where, how long and how often is rolled anew each time, never the last two again, and she always walks first.
//
// A new thing for her to do is one entry in ACTS: `odds`, and a `make` that rolls its `secs`, its `keys` (as in
// wickmother.js) and what happens when (`cues`: [time, do]); `nose`: her tongue and head go to that egg while it lasts.
import { EGGS, smooth } from './wickmother-model.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, atan2, PI, abs, min, max, floor, ceil, exp } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), wrap = (a) => atan2(sin(a), cos(a));
const PACE = 0.085, ROOM = 0.24, ROAM = 0.4;                            // m/s she walks at; how much room she leaves you; how far from her spot she goes (m)
// how she carries herself when nothing says otherwise
const WELL = { look: [[0, 0]], hy: [[0, 0.01]], hp: [[0, 0.05]], gill: [[0, 0.5]], jaw: [[0, 0.01]] };

export const ACTS = {
  // round to her own back, along the eggs one after another; each burns up a little as her nose comes to it
  tend: { odds: 3, make() {
    const s = side(), n = 2 + floor(random() * 3), K = { hyaw: [[0, 0]], hp: [[0, 0.05]], hy: [[0, 0.01]], curl: [[0, 0], [0.8, 0.3 * -s]], eye: [[0, 1]], htilt: [[0, 0], [0.8, 0.18 * s]], gill: [[0, 0.5], [0.8, 0.15]], cl: [[0, 0], [0.8, 0.01]] }, cues = [];
    let t = 0.9; const near = (s > 0 ? [2, 4, 6] : [1, 3, 5]).slice(0, n);
    near.forEach((i, j) => {
      const w = roll(0.7, 1.5); K.hyaw.push([t, s * (1.05 + 0.16 * j)], [t + w, s * (1.05 + 0.16 * j)]); K.hp.push([t, 0.22], [t + w * 0.5, 0.1], [t + w, 0.2]); K.hy.push([t, 0.03], [t + w * 0.5, 0.022], [t + w, 0.03]); K.eye.push([t + 0.1, 0.55], [t + w - 0.1, 0.55]);
      cues.push([t + w * 0.45, (m) => { m.model.eggs[i].glad = 1; if (m.near) sfx.wickHatch(); }]); t += w + 0.3;
    });
    for (const [k, v] of [['hyaw', 0], ['hp', 0.05], ['hy', 0.01], ['eye', 1], ['htilt', 0], ['cl', 0], ['gill', 0.5], ['curl', 0]]) K[k].push([t - 0.2, read(K[k])], [t + 0.7, v]);
    return { secs: t + 0.8, keys: K, cues };
  } },
  // up on her front legs, nose to the sky and eyes shut, gills open, still for a long while
  bask: { odds: 2, make() {
    const w = roll(3.5, 7), e = 1.2 + w, s = side();
    return { secs: e + 1.2, keys: { cl: [[0, 0], [1.2, 0.026], [e, 0.024], [e + 1, 0]], hy: [[0, 0.01], [1.2, 0.024], [e, 0.024], [e + 1, 0.01]], hp: [[0, 0.05], [1.2, 0.5], [e, 0.55], [e + 1, 0.05]], htilt: [[0, 0], [1.4, 0.12 * s], [e, 0.08 * s], [e + 1, 0]],
      eye: [[0, 1], [1.4, 0.05], [e, 0.05], [e + 0.3, 1]], gill: [[0, 0.5], [1.6, 1.25], [e * 0.5, 1.05], [e - 0.3, 1.25], [e + 1, 0.5]], ts: [[1, 0], [e * 0.5, 0.5 * s], [e, -0.2 * s], [e + 1, 0]], lit: [[0, 1], [1.6, 1.25], [e, 1.2], [e + 1, 1]] } };
  } },
  // looking about, slowly, each look held a different while, now and then at you
  look: { odds: 3, make() {
    const K = { hyaw: [[0, 0]], htilt: [[0, 0]], look: [[0, 0]], hy: [[0, 0.01], [0.6, 0.024]], cl: [[0, 0], [0.6, 0.008]] };
    let t = 0.5;
    for (let i = 0, n = 2 + floor(random() * 3); i < n; i++) {
      const you = random() < 0.35 ? 1 : 0, a = you ? 0 : roll(0.25, 0.85) * side(), q = random() < 0.5 ? 0.25 * side() : 0, stay = roll(0.8, 2.2);
      K.hyaw.push([t + 0.4, a], [t + 0.4 + stay, a]); K.look.push([t + 0.4, you], [t + 0.4 + stay, you]); K.htilt.push([t + 0.5, q], [t + 0.3 + stay, q]); t += 0.4 + stay;
    }
    for (const k of ['hyaw', 'look', 'htilt']) K[k].push([t + 0.6, 0]); K.hy.push([t, 0.024], [t + 0.6, 0.01]); K.cl.push([t, 0.008], [t + 0.6, 0]);
    return { secs: t + 0.7, keys: K };
  } },
  // front down, hips up, a yawn as wide as her head, her tail curling up behind; then a shake all along her
  stretch: { odds: 1.5, make() {
    const w = roll(1, 1.8), e = w + 0.9;
    return { secs: e + 1.6, keys: { cl: [[0, 0], [0.7, -0.012], [e, -0.012], [e + 0.5, 0]], hl: [[0, 0], [0.7, 0.024], [e, 0.024], [e + 0.5, 0]], arch: [[0, 0], [0.7, -0.01], [e, -0.01], [e + 0.5, 0]], hp: [[0, 0.05], [0.7, 0.3], [e, 0.4], [e + 0.4, 0]], hy: [[0, 0.01], [0.7, 0.02], [e, 0.024], [e + 0.5, 0.01]],
      jaw: [[0, 0.01], [0.5, 0.08], [w * 0.6 + 0.6, 1, 'out'], [e, 0.95], [e + 0.3, 0, 'in']], eye: [[0, 1], [0.6, 0.1], [e + 0.1, 0.1], [e + 0.4, 1]], tl: [[0, 0], [0.8, 0.45], [e, 0.5], [e + 0.7, 0]], tc: [[0, 0], [0.8, 0.9], [e, 1.2], [e + 0.7, 0]], gill: [[0, 0.5], [0.8, 0], [e, 0.1], [e + 0.5, 1.2, 'back'], [e + 1.4, 0.5]],
      shake: [[e + 0.3, 0], [e + 0.5, 0.7], [e + 1.1, 0]] }, cues: [[0.8, (m) => { if (m.near) m.say('well'); }]] };
  } },
  // curled round with her chin by her tail, her flames low and slow; an eye opens now and then
  nap: { odds: 2, make() {
    const w = roll(7, 13), e = 1.6 + w, s = side(), p = roll(2.5, w - 2);
    return { secs: e + 1.5, keys: { curl: [[0, 0], [1.6, 0.82 * s], [e, 0.82 * s], [e + 1.4, 0]], y: [[0, 0.034], [1.6, 0.024], [e, 0.024], [e + 0.8, 0.034]], hy: [[0, 0.01], [1.6, -0.002], [e, -0.002], [e + 1, 0.01]], hp: [[0, 0.05], [1.6, -0.06], [e, -0.06], [e + 1, 0.05]], hyaw: [[0, 0], [1.6, -0.45 * s], [e, -0.45 * s], [e + 1, 0]],
      eye: [[0, 1], [1.4, 0.3], [1.9, 0.04], [p, 0.04], [p + 0.3, 0.7], [p + 1.1, 0.6], [p + 1.4, 0.04], [e, 0.04], [e + 0.5, 1]], gill: [[0, 0.5], [1.6, 0.1], [e, 0.1], [e + 1, 0.5]], lit: [[0, 1], [2, 0.45], [w * 0.5, 0.55], [e, 0.45], [e + 1.2, 1]], wide: [[0, 1], [1.6, 0.85], [e, 0.85], [e + 1, 1]], look: [[0, 0]] } };
  } },
  // you came up to her: her head comes round and tips, her gills open, and she gives you a low word
  greet: { odds: 0, faces: true, make() {
    const e = 1.6 + roll(0, 0.7), s = side();
    return { secs: e + 0.8, keys: { look: [[0, 0], [0.4, 1], [e, 1], [e + 0.8, 0.2]], hy: [[0, 0.01], [0.6, 0.026], [e, 0.022], [e + 0.8, 0.01]], cl: [[0, 0], [0.6, 0.014], [e, 0.01], [e + 0.8, 0]], htilt: [[0.4, 0], [0.7, 0.3 * s], [1.3, 0.25 * s], [1.6, 0]], hp: [[0, 0.05], [0.8, 0.25], [1.2, -0.1], [e, 0.05]],
      gill: [[0, 0.5], [0.7, 1.35, 'back'], [e, 1], [e + 0.8, 0.5]], eye: [[0, 1], [0.4, 1.2]], throat: [[0.5, 0], [0.75, 0.8], [1, 0.1], [1.25, 0.6], [1.6, 0]], lit: [[0, 1], [0.8, 1.5], [e + 0.8, 1]] },
      cues: [[0.75, (m) => m.say('well')]] };
  } },
};
const read = (k) => k[k.length - 1][1];

export class Life {
  constructor(mother) { this.m = mother; this.reset(); }
  reset() { this.last = []; this.act = null; this.to = null; this.shy = 4; this.apart = true; this.held = 0; this.pace = 0; this.trace = false; this.at = null; }
  start() { this.stroll(); }
  // ground she can stand on: near her spot, not falling away, out of the bog's bad places
  level(x, z) { const m = this.m; return m.fits(x, z, ROAM) && !m.jungle.hazards?.near?.(m.home.x + x, m.home.z + z, 0.1); }
  // is the way from here to there all good ground, and are you out of it?
  clear(x, z) {
    const m = this.m, dx = x - m.x, dz = z - m.z, d = hypot(dx, dz), n = ceil(d / 0.05);
    for (let i = 1; i <= n; i++) if (!this.level(m.x + dx * i / n, m.z + dz * i / n)) return false;
    const u = max(0, min(1, ((m.px - m.x) * dx + (m.pz - m.z) * dz) / (d * d || 1)));
    return hypot(m.x + dx * u - m.px, m.z + dz * u - m.pz) > ROOM;
  }
  // somewhere else to be, rather ahead of her than behind; with nowhere to go she does something where she is
  stroll() {
    const m = this.m; let best = null, most = -1;
    for (let i = 0; i < 24; i++) {
      const a = roll(-PI, PI), d = roll(0.16, 0.5), x = m.x + sin(a) * d, z = m.z + cos(a) * d; if (!this.clear(x, z)) continue;
      const v = random() + 0.5 * cos(wrap(a - m.yaw)); if (v > most) { most = v; best = { x, z }; }
    }
    if (!best) { this.some(); return; }
    this.to = best; this.held = 0; this.act = null; this.trace = random() < 0.5; this.at = null; m.play('stroll', 9e9, { ...WELL }); m.fade = 0.6;
  }
  begin(name) {
    const m = this.m, A = ACTS[name].make(); this.act = A; if (!ACTS[name].faces) this.last = [name, this.last[0]];
    m.play(name, A.secs, { ...WELL, ...A.keys }); m.fade = 0.45;
  }
  // any of her acts but the last two, the likelier ones more often
  some() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.begin(can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]);
  }
  // a little cool flame where her tail has just been, a beat later
  light() {
    const m = this.m, T = m.model.tailTip, x = T.x - m.home.x, z = T.z - m.home.z;
    if (this.at && hypot(this.at.x - x, this.at.z - z) < 0.055) return;
    this.at = { x, z }; m.flame(x + roll(-0.015, 0.015), z + roll(-0.015, 0.015), roll(0.006, 0.0095), roll(3, 5.5), 0.9);
  }
  // every frame once she's well
  update(dt, you) {
    const m = this.m, E = m.model.eggs; this.shy -= dt;
    for (let i = 0; i < EGGS; i++) { const e = E[i]; e.glad = max(0, (e.glad || 0) - dt / 1.6); e.lit = 1 + 1.1 * smooth(0, 0.4, e.glad); }
    if (m.move === 'stroll') {
      const dx = this.to.x - m.x, dz = this.to.z - m.z, d = hypot(dx, dz), a = atan2(dx, dz), off = abs(wrap(a - m.yaw)), ahead = m.far < ROOM && cos(you - a) > 0.3;
      if (this.meets()) return;
      if (d < 0.025) { this.some(); return; }
      if ((ahead || m.speed < 0.01) && (this.held += dt) > 1.6) { this.stroll(); return; }   // (you're in her way, or something is: she goes somewhere else)
      this.pace += ((ahead ? 0 : PACE * max(0.35, smooth(1.6, 0.4, off))) - this.pace) * (1 - exp(-4 * dt));
      m.go(a, this.pace, 0.5 + 0.9 * smooth(0.3, 0.05, d), dt, ROAM + 0.05); if (this.trace) this.light(); return;
    }
    this.pace = 0; m.halt(dt, 5);
    if (ACTS[m.move]?.faces) m.turnTo(you, 2, dt, 1);
    const cues = this.act?.cues; if (cues) for (const c of cues) if (m.now(c[0])) c[1](m);
    if (m.move !== 'greet' && m.move !== 'nap' && this.meets()) return;
    if (m.t >= m.secs) this.stroll();
  }
  // you've come up to her, and she hasn't greeted you for a while
  meets() {
    const m = this.m; if (m.far > 0.6) this.apart = true;
    if (!this.apart || this.shy > 0 || m.far > 0.38) return false;
    this.apart = false; this.shy = roll(14, 26); this.begin('greet'); return true;
  }
}
