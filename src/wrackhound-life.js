// The healed Wrackhound's days (src/wrackhound.js hands over here once it's well): it wanders its high ground, and wherever it
// stops it does something else: rolls in the wet salt, lies down with its head on its paws, digs, fetches its driftwood and
// lays it somewhere better, noses the floor, looks about, stretches, whoops at nothing; and comes and sniffs you when you walk
// up to it, and changes its mind. Nothing runs on a loop: what comes next, where, how long and how often is rolled anew
// each time, never one of the last two things, and it always walks somewhere else first.
//
// A new thing for it to do is one entry in ACTS: `odds`, and a `make` that rolls its `secs`, its `keys` (as in
// wrackhound.js) and what happens when (`cues`: [time, do]); `lies`: its feet are not its own while it lasts.
import * as THREE from 'three';
import { smooth } from './wrackhound-model.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, atan2, PI, abs, min, max, floor } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), wrap = (a) => atan2(sin(a), cos(a));
const PACE = 0.12, ROOM = 0.24, ROAM = 0.5;                            // m/s it ambles at; how much room it leaves you; how far from its spot it goes (m)
const WELL = { look: [[0, 0]], ears: [[0, 0]], mane: [[0, 0.15]], jaw: [[0, 0.04]], tl: [[0, 0.05]] };   // how it carries itself when nothing says otherwise
const puff = (n, at = 0.2) => (b) => { const f = b.front(at); b.splash(f.x, f.z, n, 0.3); };

export const ACTS = {
  // over on its side in the wet, then the other, legs going; up, and a shake
  roll: { odds: 2.2, lies: true, make() {
    const s = side(), w = roll(2.5, 4.5), e = 0.9 + w, K = { lie: [[0, 0], [0.7, 1], [e, 1], [e + 0.7, 0]], roll: [[0, 0], [0.7, 0.15 * s]], neck: [[0, 0], [0.7, -0.2], [e, -0.2], [e + 0.7, 0]], hp: [[0.6, 0]], bend: [[0.6, 0]], jaw: [[0.6, 0.04], [1.2, 0.35], [e, 0.3], [e + 0.5, 0.04]], eye: [[0.6, 1], [1, 0.3], [e, 0.3], [e + 0.4, 1]], paddle: [[0.7, 0], [1.2, 0.9], [e - 0.2, 0.9], [e + 0.2, 0]] };
    const cues = [[0.7, (b) => { b.quake(b.x, b.z, 0.8); b.splash(b.x, b.z, 8, 0.35); if (b.near) sfx.wrackStep(1); }]]; let t = 1.0, q = s;
    while (t < e - 0.4) { K.roll.push([t + 0.35, 1.15 * q]); K.hp.push([t + 0.3, 0.35 * q]); K.bend.push([t + 0.35, 0.3 * q]); cues.push([t + 0.3, (b) => { b.splash(b.x, b.z, 4, 0.3); if (b.near) sfx.wrackChime(0.5); }]); q = -q; t += roll(0.45, 0.8); }
    K.roll.push([e + 0.4, 0]); K.hp.push([e, 0]); K.bend.push([e, 0]); K.shake = [[e + 0.9, 0], [e + 1.1, 0.8], [e + 1.7, 0.5], [e + 1.9, 0]]; cues.push([e + 1.0, (b) => { if (b.near) sfx.wrackChime(1); b.splash(b.x, b.z, 10, 0.4); }]);
    return { secs: e + 2.2, keys: K, cues };
  } },
  // down, head on its paws, watching: an ear turns now and then, and its eyes close
  rest: { odds: 2.6, lies: true, make() {
    const w = roll(6, 12), e = 1.2 + w, K = { lie: [[0, 0], [1.2, 1], [e, 1], [e + 0.9, 0]], neck: [[0, 0], [1.3, -0.3], [e, -0.3], [e + 0.9, 0]], hp: [[0, 0], [1.3, -0.12], [e, -0.12], [e + 0.9, 0]], hyaw: [[1.3, 0]], ears: [[0, 0]], eye: [[0, 1], [2.4, 0.75]], tl: [[0, 0.05], [1.2, 0], [e, 0]] };
    for (let t = 2.6; t < e - 1; t += roll(1.6, 3.2)) { const a = roll(-0.35, 0.35); K.hyaw.push([t, K.hyaw.at(-1)[1]], [t + 0.7, a]); K.ears.push([t, 0], [t + 0.15, 0.5], [t + 0.4, 0]); K.eye.push([t + 0.8, random() < 0.5 ? 0.12 : 0.8]); }
    K.hyaw.push([e + 0.6, 0]); K.eye.push([e, 1]);
    return { secs: e + 1.2, keys: K, cues: [[1.1, (b) => b.quake(b.x, b.z, 0.4)]] };
  } },
  // its den: head down, front paws throwing salt back under it; it looks in, and digs on
  dig: { odds: 2, make() {
    const n = 2 + floor(random() * 3), K = { neck: [[0, 0], [0.5, -0.35]], hp: [[0, 0], [0.5, -0.3]], pitch: [[0, 0], [0.5, -0.1]], ahead: [[0, 0]], tl: [[0, 0.05], [0.5, 0.5]], hyaw: [[0.5, 0]] }, cues = []; let t = 0.6;
    for (let i = 0; i < n; i++) { const m = 4 + floor(random() * 4); for (let q = 0; q < m; q++) { K.ahead.push([t, 0.012], [t + 0.09, -0.014, 'out']); cues.push([t - 0.02, (b) => b.paw(q % 2)], [t + 0.08, puff(3, 0.14)], ...(q % 2 ? [] : [[t + 0.05, (b) => { if (b.near) sfx.wrackScrabble(); }]])); t += 0.18; } K.hyaw.push([t, 0], [t + 0.3, roll(-0.3, 0.3)], [t + 0.8, 0]); t += roll(0.8, 1.4); }
    K.ahead.push([t, 0]); K.neck.push([t, -0.35], [t + 0.5, 0]); K.hp.push([t, -0.3], [t + 0.5, 0]); K.pitch.push([t, -0.1], [t + 0.4, 0]); K.tl.push([t, 0.5], [t + 0.5, 0.05]);
    return { secs: t + 0.7, keys: K, cues };
  } },
  // nose to the floor, here and there: something ran over it once
  nose: { odds: 2.4, make() {
    const K = { neck: [[0, 0], [0.5, -0.38]], hp: [[0, 0], [0.5, -0.2]], hyaw: [[0, 0]], nyaw: [[0, 0]], ears: [[0, 0.1]] }; let t = 0.6;
    for (let i = 0, n = 3 + floor(random() * 4); i < n; i++) { const a = roll(-0.45, 0.45); K.hyaw.push([t + 0.35, a]); K.nyaw.push([t + 0.45, a * 0.6]); K.hp.push([t + 0.2, -0.28], [t + 0.35, -0.16]); t += roll(0.4, 0.9); }
    for (const k in K) K[k].push([t, K[k].at(-1)[1]], [t + 0.6, 0]);
    return { secs: t + 0.8, keys: K };
  } },
  // looking about, each look held a different while, now and then at you
  look: { odds: 2.4, make() {
    const K = { nyaw: [[0, 0]], hyaw: [[0, 0]], htilt: [[0, 0]], look: [[0, 0]], neck: [[0, 0], [0.6, 0.3]] }; let t = 0.5;
    for (let i = 0, n = 2 + floor(random() * 3); i < n; i++) { const you = random() < 0.35 ? 1 : 0, a = you ? 0 : roll(0.3, 0.8) * side(), q = random() < 0.4 ? 0.25 * side() : 0, stay = roll(0.8, 2.2); K.nyaw.push([t + 0.5, a * 0.6], [t + 0.4 + stay, a * 0.6]); K.hyaw.push([t + 0.4, a * 0.7], [t + 0.4 + stay, a * 0.7]); K.look.push([t + 0.4, you], [t + 0.4 + stay, you]); K.htilt.push([t + 0.5, q], [t + 0.3 + stay, q]); t += 0.4 + stay; }
    for (const k of ['nyaw', 'hyaw', 'look', 'htilt']) K[k].push([t + 0.6, 0]); K.neck.push([t, 0.3], [t + 0.6, 0]);
    return { secs: t + 0.7, keys: K };
  } },
  // a long stretch, front down and hips up, and a yawn at the end of it
  stretch: { odds: 1.6, make() {
    const w = roll(0.9, 1.6), e = 0.8 + w;
    return { secs: e + 1.8, keys: { pitch: [[0, 0], [0.8, -0.22], [e, -0.24], [e + 0.6, 0]], y: [[0, 0], [0.8, -0.03], [e, -0.03], [e + 0.6, 0]], ahead: [[0, 0], [0.8, -0.03], [e, -0.03], [e + 0.6, 0]], arch: [[0, 0], [0.8, -0.35], [e, -0.4], [e + 0.6, 0.1], [e + 1.1, 0]], neck: [[0, 0], [0.8, 0.35], [e, 0.4], [e + 0.7, 0.1], [e + 1.5, 0]], hp: [[0, 0], [0.8, 0.3], [e, 0.35], [e + 1, 0]],
      jaw: [[0.6, 0.04], [e * 0.7 + 0.3, 0.95, 'out'], [e + 0.3, 0.9], [e + 0.7, 0.02, 'in']], eye: [[0.5, 1], [0.9, 0.1], [e + 0.4, 0.1], [e + 0.8, 1]], ears: [[0.5, 0], [0.9, 0.8], [e + 0.6, 0]], tl: [[0, 0.05], [0.8, 0.9], [e + 0.6, 0.05]] } };
  } },
  // its head thrown up, and a whoop out over the flats; it listens
  whoop: { odds: 1, make() { return { secs: 3.6, keys: { neck: [[0, 0], [0.5, -0.15], [0.95, 0.55, 'out'], [1.8, 0.5], [2.6, 0.25], [3.6, 0]], hp: [[0, 0], [0.95, 0.5, 'out'], [1.8, 0.45], [2.4, 0]], ears: [[0.6, 0], [0.95, 0.6], [1.8, 0.5], [2.1, 0]], htilt: [[2.2, 0], [2.6, 0.2 * side()], [3.4, 0]], pitch: [[0.5, 0], [0.95, 0.06], [1.8, 0.05], [2.3, 0]] }, cues: [[0.85, (b) => b.say('well')]] }; } },
  // its driftwood: it takes it up, or lays it down where it has carried it to
  wood: { odds: 0, make() { return { secs: 1.9, keys: { neck: [[0, 0], [0.7, -0.42], [1.1, -0.42], [1.9, 0.1]], hp: [[0, 0], [0.7, -0.15], [1.9, 0]], jaw: [[0, 0.1], [0.6, 0.5], [0.9, 0.18]] }, cues: [[0.9, (b) => { const L = b.life; L.holds = !L.holds; if (!L.holds) L.lay(b.model.mouth.x - b.home.x, b.model.mouth.z - b.home.z, b.yaw + PI / 2 + roll(-0.3, 0.3)); if (b.near) sfx.wrackSet(); }]] }; } },
  // you came up to it: it stretches out its neck and sniffs you, thinks better of it, and looks away
  greet: { odds: 0, faces: true, make() {
    const e = 1.7 + roll(0, 0.8), s = side(), K = { look: [[0, 0], [0.4, 1], [e, 1], [e + 0.4, 0]], neck: [[0, 0], [0.7, -0.12], [e, -0.1], [e + 0.5, 0.25], [e + 1.4, 0]], ahead: [[0, 0], [0.8, 0.04], [e, 0.035], [e + 0.4, -0.02], [e + 1.2, 0]], ears: [[0, 0], [e, 0], [e + 0.2, 0.7], [e + 1, 0]], htilt: [[0.8, 0], [1.2, 0.22 * s], [e, 0.1 * s], [e + 0.3, 0]], hyaw: [[e, 0], [e + 0.5, 0.7 * s], [e + 1.1, 0.6 * s], [e + 1.5, 0]], hp: [[0, 0], [0.8, 0.05]], tl: [[0, 0.05], [0.8, 0.35], [e + 1, 0.05]] };
    for (let t = 0.9; t < e - 0.1; t += 0.22) K.hp.push([t, 0.09], [t + 0.11, 0.0]); K.hp.push([e, 0.05], [e + 0.6, 0.1], [e + 1.4, 0]);
    return { secs: e + 1.6, keys: K, cues: [[e + 0.35, (b) => b.say('well')]] };
  } },
};

export class Life {
  constructor(hound) {
    this.b = hound;
    // a forked branch of driftwood, silver with salt: it lies at the edge of its ground from the start
    const P = [[-0.11, 0.004, 0.012], [-0.05, 0, 0], [0.02, 0.003, -0.006], [0.12, 0.012, 0.008]].map((p) => new THREE.Vector3(...p)), v = new THREE.Vector3(), N = 14, R = 8, pos = [], nor = [], col = [], ix = [];
    // (a tube, worn thin toward its ends, knuckled, its grain running along it dark and light)
    const one = (pts, r, ends) => { const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, N, r, R), at = pos.length / 3, p = g.attributes.position; for (let k = 0; k < p.count; k++) { const q = Math.floor(k / (R + 1)), a = k % (R + 1) % R, u = q / N, w = min(1, 0.25 + 4 * min(u + ends, 1 - u)) * (0.86 + 0.2 * sin(q * 2.3 + a * 1.9) * cos(q * 0.9)); c.getPointAt(u, v); pos.push(v.x + (p.getX(k) - v.x) * w, v.y + (p.getY(k) - v.y) * w, v.z + (p.getZ(k) - v.z) * w); const s = (a % 2 ? 0.55 : 1) * (0.8 + 0.2 * sin(q * 1.7 + a * 2.6)); col.push(s, s * 0.97, s * 0.92); } nor.push(...g.attributes.normal.array); for (const k of g.index.array) ix.push(k + at); };
    one(P, 0.0075, 0); one([P[2], new THREE.Vector3(0.05, 0.022, -0.03), new THREE.Vector3(0.062, 0.045, -0.052)], 0.005, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix);
    this.stick = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: LOOK.color('wrackhound-wood', '#7d7264'), roughness: 0.95, vertexColors: true })); this.stick.userData.noCollide = this.stick.userData.noCameraFade = true; this.stick.name = 'wrackhound driftwood'; hound.jungle.root.add(this.stick);
    this.reset();
  }
  reset() { this.last = []; this.did = { x: 9, z: 9 };   // (did: where it did the last of them)
    this.act = null; this.to = null; this.shy = 4; this.apart = true; this.wait = 0; this.pace = 0; this.holds = false; this.fetch = null; const b = this.b; for (let q = 0; q < 24; q++) { const a = b.face + 2.2 + q * 0.6, r = 0.62 - q * 0.012; if (this.level(sin(a) * r, cos(a) * r, 0.7)) { this.lay(sin(a) * r, cos(a) * r, a); return; } } this.lay(0.3, 0.3, 0); }
  lay(x, z, yaw) { const b = this.b, X = b.home.x + x, Z = b.home.z + z; this.wood = { x, z }; this.stick.position.set(X, b.jungle.land.at(X, Z) + 0.007, Z); this.stick.rotation.set(0, yaw, 0); }
  start() { this.stroll(); }
  level(x, z, roam = ROAM) { return hypot(x, z) < roam && this.b.firm(x, z, 0.13); }
  // is the way from here to there all good ground, and are you out of it?
  clear(x, z) {
    const b = this.b, dx = x - b.x, dz = z - b.z, d = hypot(dx, dz), n = Math.ceil(d / 0.05), out = hypot(b.x, b.z);
    for (let i = 1; i <= n; i++) if (!this.level(b.x + dx * i / n, b.z + dz * i / n, max(ROAM, out + 0.01))) return false;
    const u = max(0, min(1, ((b.px - b.x) * dx + (b.pz - b.z) * dz) / (d * d || 1)));
    return hypot(b.x + dx * u - b.px, b.z + dz * u - b.pz) > ROOM;
  }
  // somewhere else to be, rather ahead of it than behind (or to its driftwood), and not back where it last did something; with nowhere to go it does something where it is
  stroll() {
    const b = this.b; let best = null, most = -1; this.fetch = null;
    if (!this.holds && random() < 0.28) { const W = this.wood, d = hypot(W.x - b.x, W.z - b.z) || 1, k = max(0, d - 0.25) / d, x = b.x + (W.x - b.x) * k, z = b.z + (W.z - b.z) * k; if (this.clear(x, z)) { best = { x, z }; this.fetch = atan2(W.x - x, W.z - z); } }
    for (let i = 0; i < 24 && this.fetch === null; i++) {
      const a = roll(-PI, PI), d = roll(0.2, 0.65), x = b.x + sin(a) * d, z = b.z + cos(a) * d; if (hypot(x - this.did.x, z - this.did.z) < 0.18 || !this.clear(x, z)) continue;
      const v = random() + 0.5 * cos(wrap(a - b.yaw)); if (v > most) { most = v; best = { x, z }; }
    }
    if (!best) { this.some(); return; }
    this.to = best; this.wait = 0; this.act = null; b.play('stroll', 9e9, { ...WELL, ...(this.holds && { neck: [[0, 0.15]], jaw: [[0, 0.18]] }) }); b.fade = 0.5;
  }
  begin(name) {
    const b = this.b, A = ACTS[name].make(); this.act = A; if (!ACTS[name].faces && name !== 'wood') { this.last = [name, this.last[0]]; this.did.x = b.x; this.did.z = b.z; }
    b.play(name, A.secs, { ...WELL, ...(this.holds && { jaw: [[0, 0.18]] }), ...A.keys }); b.fade = 0.4;
  }
  // any of its acts but the last two, the likelier ones more often
  some() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.begin(can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]);
  }
  next() { if (this.b.move !== 'stroll') this.stroll(); else if (this.holds || this.fetch !== null) this.begin('wood'); else this.some(); }
  // every frame once it's well; true while its feet may step by themselves
  update(dt, you) {
    const b = this.b; this.shy -= dt; this.carry();
    if (b.move === 'stroll') {
      const dx = this.to.x - b.x, dz = this.to.z - b.z, d = hypot(dx, dz), a = d < 0.02 && this.fetch !== null ? this.fetch : atan2(dx, dz), off = abs(wrap(a - b.yaw)), ahead = b.far < ROOM + 0.05 && cos(you - a) > 0.3;
      if (this.meets()) return true;
      if (d < 0.02 && (this.fetch === null || off < 0.12)) { this.next(); return true; }
      if (ahead && (this.wait += dt) > 1) { this.stroll(); return true; }   // (you're in its way: it goes somewhere else)
      b.turnTo(a, 2.6, dt, 1.3);
      this.pace += ((ahead || d < 0.02 ? 0 : PACE * smooth(1.1, 0.3, off) * min(1, 0.3 + d / 0.1)) - this.pace) * (1 - Math.exp(-4 * dt)); b.speed = this.pace;
      const k = min(d, this.pace * dt) / (d || 1); b.x += dx * k; b.z += dz * k; return true;
    }
    this.pace = 0; const A = ACTS[b.move];
    if (A?.faces && b.t < 1.6) b.turnTo(you, 2, dt, 1.2);
    const cues = this.act?.cues; if (cues) for (const [at, go] of cues) if (b.now(at)) go(b);
    if (b.move !== 'greet' && !A?.lies && this.meets()) return true;
    if (b.t >= b.secs) this.next();
    return !A?.lies;
  }
  // its driftwood, across its jaws
  carry() { if (!this.holds) return; const M = this.b.model, D = M.muzzleDir; this.stick.position.copy(M.mouth); this.stick.rotation.set(0, atan2(D.x, D.z), 0); }
  // you've come up to it, and it hasn't sniffed you for a while
  meets() {
    const b = this.b; if (b.far > 0.7) this.apart = true;
    if (!this.apart || this.shy > 0 || b.far > 0.42 || this.holds) return false;
    this.apart = false; this.shy = roll(14, 26); this.begin('greet'); return true;
  }
}
