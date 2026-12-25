// The Sourmere's hazards: what the bog does to whoever is careless in it, the jelly and the bugs alike. None is ever red, none fills like a
// Warning, each has a tell and hurts only by its own rule; they stand where they grew (mire-beds.js) and look like what they are (mire-traps.js).
//
//   sour water   stings from the first moment (sizzle, steam, its rim flares) and after `grace` eats at whoever stands in it. Over it, in a
//                jump or on something that floats, is safe. It never slows: only clean water does
//   Clasps       felt once, a Clasp twitches and its hairs light; felt again while they are lit, or stood in, it tenses and shuts
//   Swells       any hit bursts one, and so does walking into it: it throws and hurts everything near, sets off its neighbours, lights a Wisp
//   Dewhands     hold on: slow, never a hurt for the jelly. Its arms come over to what is near
//   Gulpers      stand there. A lid claps when something small flies by, a lump goes down, and sap runs out
//   Wisps        harmless: they drift where the gas is, back off from the jelly, and come round behind it
//   Marsh lights harmless too: a pale flame alone out over clean black water. It leans away from whoever comes, and goes on ahead of them, from
//                one dark water to the next, and then it goes under
//
// They feed one another, too: the light of a bug that falls near something that eats runs to it through the ground (`takes`).
//
// `update` (once a frame, mire.js) is how they look; `tick` (each step of play, run.js by `stage.tick`) is their rules. What they do goes out as
// events (damage_taken, knockback, status_applied), so a bug they finish off is worth its XP. Only what is near the jelly is worked out or drawn.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { PLAY, smooth } from './jungle-land.js';
import { BLAST } from './mire-beds.js';
import { ARM_LONG, Flames, Herd, Skins, Threads, armPoint, dropsOf } from './mire-traps.js';

// First guesses, all of them (Health is before the stage's `power`)
const SOUR = { grace: 1, drain: 3, bug: 10, beat: 0.5 };                    // s before it hurts, Health a second (the jelly, a bug), s between a bug's stings
const CLASP = { again: 6, stay: 0.8, bugStay: 0.3, tense: 0.17, snap: 0.12, hurt: 4, spit: 0.55, bug: 15, chew: 18, hold: 2.4, empty: 0.9, open: 5 };   // s it stays lit; s stood in it that count as a second touch; s it tenses, takes to shut; Health; m/s it spits the jelly out at; a bug's Health at once and a second; s it keeps a bug, or nothing; s to open
const SWELL = { blast: BLAST, hurt: 3, bug: 30, throw: 0.62, lift: 0.34, bugThrow: 0.09, back: 12, knit: 3.5 };   // m, Health, m/s and m/s up it throws the jelly, m it throws a bug, s torn, s to fill again
const DEW = { slow: 0.35, hold: 0.25, reach: 0.27, touch: 0.15, bug: 6 };    // the share of its speed the jelly loses, s that lasts, m it reaches for and holds (times its size), a bug's Health a second
const WISPS = 7, MARSH = 2, FAR = 2.5, NEAR = 1.9;                                      // how many Wisps, and Marsh lights; m from the jelly: past FAR nothing is drawn or worked out, by NEAR it stands at its full size

const TAU = Math.PI * 2, _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _view = new THREE.Frustum(), _ball = new THREE.Sphere(), flat = (ax, az, bx, bz) => Math.sqrt((ax - bx) ** 2 + (az - bz) ** 2);
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Hazards {
  constructor(mire) {
    this.mire = mire;
    const { root, uniforms, beds, random, land } = mire, own = () => random();
    this.sour = LOOK.color('mire-sour', '#c9f227'); this.honey = LOOK.color('mire-honey', '#ffae3d'); this.cold = new THREE.Color(LOOK.color('mire-wisp', '#a8f0e0')); this.alive = new THREE.Color(LOOK.color('jungle-pulse', '#63cdb9')); this.sourC = new THREE.Color(this.sour); this.scraps = LOOK.list('mire-swell-scraps', ['#a39a5c', '#6f6a3c', '#d6e07a']);
    // (a Clasp lies as the ground does: turned to the way it rises, and leaning by as much)
    this.clasps = beds.clasps.map((p) => { const e = 0.07, gx = (land.at(p.x + e, p.z) - land.at(p.x - e, p.z)) / (2 * e), gz = (land.at(p.x, p.z + e) - land.at(p.x, p.z - e)) / (2 * e), up = Math.hypot(gx, gz); return { ...p, seed: own(), yaw: up > 0.06 ? Math.atan2(gz, gx) : p.yaw, lean: Math.atan(up) }; });
    this.swells = beds.swells.map((p) => ({ ...p, seed: own(), pool: this.poolBy(p.x, p.z) }));
    this.dews = beds.dewhands.map((p) => {
      const n = 6 + Math.floor(own() * 3), seed = own();
      return { ...p, seed, arms: Array.from({ length: n }, (_, i) => { const yaw = p.yaw + (i + 0.6 * (own() - 0.5)) / n * TAU; return { x: p.x + Math.cos(yaw) * 0.01, y: p.y - 0.004, z: p.z + Math.sin(yaw) * 0.01, yaw, home: yaw, size: p.size * (i % 3 === 1 ? 0.72 : 1) * (0.88 + 0.24 * own()), seed: own(), curl: 0, v: 0, thread: null }; }) };
    });
    this.gulpers = beds.gulpers.map((p) => ({ ...p, seed: 0.45 + 0.3 * own() }));
    const kind = (name, most) => new Herd(root, uniforms, name, Math.max(1, most), random);
    this.herds = { clasp: kind('clasp', this.clasps.length), dewhand: kind('dewhand', this.dews.reduce((n, d) => n + d.arms.length, 0)), gulper: kind('gulper', this.gulpers.length) };
    this.skins = new Skins(root, uniforms, Math.max(1, this.swells.length * 2), random); this.clouds = [];
    this.drops = dropsOf(root, uniforms, this.herds.dewhand, mire.scale); this.threads = new Threads(root, uniforms, 14); this.flames = new Flames(root, uniforms, WISPS + MARSH);
    this.pulls = Array.from({ length: 10 }, () => ({ arm: null, on: false, side: 0, up: 0, t: 0, snap: 0, x: 0, y: 0, z: 0 }));
    this.wisps = Array.from({ length: WISPS + MARSH }, (_, i) => ({ marsh: i >= WISPS, x: 0, y: 0, z: 0, vx: 0, vz: 0, k: 0, life: 0, pool: null, seed: own(), flare: 0, follow: 0, tx: 0, tz: 0, steps: 0, low: 1 }));
    this.runs = Array.from({ length: 3 }, () => ({ to: null, kind: '', x: 0, z: 0, at: 0, long: 1, bow: 0, next: 0 }));
    // Gulpers are solid (main.js adds `solids` to the collision world)
    for (const g of this.gulpers) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * g.size, 0.034 * g.size, 0.3 * g.size, 10), mire.solids[0].material); m.name = 'a Gulper'; m.position.set(g.x, g.y + 0.13 * g.size, g.z); m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); mire.solids.push(m); }
    bus.on('land', ({ pos, drop }) => { if (drop > 0.03) this.shake(pos.x, pos.z, 0.34, drop); this.knock(pos.x, pos.y, pos.z, 0.012, 'landed on'); });
    bus.on('impact', ({ pos, size }) => { this.shake(pos.x, pos.z, 0.3, 0.1); if (this.busy !== true) this.knock(pos.x, pos.y, pos.z, size, 'hit'); });
    bus.on('enemy_killed', ({ pos, r }) => { if (!this.busy) this.knock(pos.x, pos.y, pos.z, r, 'hit'); for (const c of this.clasps) if (c.prey && c.prey.dead) c.fed = 1; this.takes(pos.x, pos.z); });
    bus.on('player_hurt', () => { this.landed = true; });
    this.reset();
  }

  reset() {
    for (const c of this.clasps) Object.assign(c, { pose: 1, felt: 0, inside: false, stood: 0, tense: 0, shut: 0, hold: 0, prey: null, half: 0, twitch: 0, fed: 0, chewT: 0 });
    for (const s of this.swells) Object.assign(s, { full: 1, torn: 0, burst: 0, cloud: 0, fuse: 0, light: 0.6, press: 0 });
    for (const d of this.dews) { Object.assign(d, { fed: 0, glow: 0.7, beat: 0 }); for (const a of d.arms) { a.curl = a.v = 0; a.yaw = a.home; } }
    for (const g of this.gulpers) Object.assign(g, { pose: 0.9, v: 0, clap: 0, gulp: 0, wait: 2 + 6 * g.seed, glow: 1 });
    for (const p of this.pulls) { p.arm = null; p.snap = 0; }
    for (const w of this.wisps) { w.life = w.k = 0; w.out = true; }
    for (const r of this.runs) r.to = null;
    this.t = 0; this.burn = 0; this.slowT = 0; this.sting = 0; this.dryK = 0; this.wispT = 1; this.marshT = 2; this.runWait = 0; this.led = 0; this.fedBy = 0; this.told = {}; this.beat = 0; this.runT = 0; this.busy = false; this.popped = 0; this.shutTimes = 0;
  }

  poolBy(x, z) { let best = null, d = 1e9; for (const p of this.mire.land.sours) { const q = flat(p.x, p.z, x, z) - p.r; if (q < d) { d = q; best = p; } } return best; }
  // is anything of theirs within r of here? (nothing else should be put there: mire.js)
  near(x, z, r) { for (const k of ['clasps', 'swells', 'dews', 'gulpers']) for (const p of this[k]) if (flat(p.x, p.z, x, z) < p.r + r) return true; return false; }
  // where the floor's bugs won't go: in a Sourpool (stage.shun, bug-nav.js)
  shun(x, z) { const L = this.mire.land; return L.sour(x, z) > 0.3 && L.at(x, z) < 0.02; }
  tell(run, what, text, ms = 2600) { if (!this.told[what]) { this.told[what] = true; run.hud.toast(text, ms); } }
  sap(x, z, much) { const W = this.mire.weave; W.spot(W.nectar, x, z, 0.14, much); for (let i = 0; i < 5; i++) this.mire.spark(x, this.mire.land.at(x, z) + 0.03, z, 0.03, 0); }

  // something small has flown into one of them at (x, z): a Gulper swallows it, a Dewhand folds over it (mire-animals.js)
  feed(x, z) { for (const g of this.gulpers) if (flat(g.x, g.z, x, z) < 0.12) return this.swallow(g); for (const d of this.dews) if (flat(d.x, d.z, x, z) < 0.12) { d.fed = 1; this.sap(d.x, d.z, 0.4); return; } }

  // A bug has fallen here: what light it had runs through the ground to the nearest thing that eats, and that takes it in
  takes(x, z) {
    if (this.runWait > 0) return;
    let best = 1.5, to = null, kind = '';
    for (const k of ['gulpers', 'dews', 'clasps']) for (const p of this[k]) { const d = flat(p.x, p.z, x, z); if (d < best && d > 0.1 && !p.shut && !(p.gulp > 0)) { best = d; to = p; kind = k; } }
    const r = to && this.runs.find((o) => !o.to); if (!r) return;
    this.runWait = 2; Object.assign(r, { to, kind, x, z, at: 0, long: best, bow: (Math.random() - 0.5) * 0.5 * best, next: 0 });
  }
  pass(dt, glow) {
    const M = this.mire, W = M.weave; this.runWait -= dt;
    for (const r of this.runs) {
      if (!r.to) continue;
      r.at += dt * 1.15; const u = Math.min(1, r.at / r.long), b = r.bow * Math.sin(Math.PI * u), dx = r.to.x - r.x, dz = r.to.z - r.z, x = r.x + dx * u - dz / r.long * b, z = r.z + dz * u + dx / r.long * b;
      W.spot(W.lit, x, z, 0.06, 1);
      const y = Math.max(M.land.at(x, z), M.level(x, z)) + 0.012; glow.hold(_p.set(x, y, z), this.alive, 0.07, 0.75); glow.hold(_p, this.alive, 0.022, 1.2);
      if (r.at > r.next) { r.next += 0.03; M.spark(x, y, z, 0.006, 3); }
      if (u < 1) continue;
      const p = r.to; r.to = null; this.fedBy++;
      if (r.kind === 'gulpers') this.swallow(p); else { p.fed = 1; if (r.kind === 'clasps') p.twitch = 0.45; this.sap(p.x, p.z, 0.4); }
      W.pulse(p.x, p.z, 0.45);
    }
  }

  // --- the rules ------------------------------------------------------------------------
  tick(run, dt) {
    if (run.t < this.runT) this.reset();       // a new night
    this.runT = run.t; this.run = run;
    const M = this.mire, P = run.player.position, on = run.phase === 'explore' && !(run.polypT > 0), bugs = run.enemies.list, foot = P.y - M.land.at(P.x, P.z);
    this.burning(run, dt, P, on, bugs);
    for (const c of this.clasps) this.clasp(c, run, dt, P, on, bugs);
    this.hits(run);
    for (const s of this.swells) this.swell(s, run, dt, P, on, bugs);
    this.sticky(run, dt, P, on && foot < 0.2, bugs);
  }

  burning(run, dt, P, on, bugs) {
    const M = this.mire, level = M.level(P.x, P.z), bad = on && P.y < level + 0.004 ? M.sour(P.x, P.z) : 0, was = this.burn, av = run.player.avatar;
    if (bad > 0.5) {
      _p.set(P.x, P.y + run.cfg.height * 0.9, P.z);
      if (!was) { sfx.sunIn(); run.gadgets.looks.steam(_p); for (let i = 0; i < 6; i++) M.spark(P.x, level + 0.005, P.z, 0.04, 1); this.sting = 0.25; this.tell(run, 'sour', 'Sour water: it eats you, get out'); }
      this.burn += dt;
      if (this.burn > SOUR.grace) { bus.emit('damage_taken', { targetId: PLAYER, amount: SOUR.drain * dt, source: 'sour', drain: true }); if (this.burn - dt <= SOUR.grace) { juice.feel('sun'); this.bite = 1; } }
      if ((this.sting -= dt) <= 0) {       // it fizzes round the bell, harder once it bites
        const k = this.burn > SOUR.grace; this.sting = k ? 0.3 : 0.4; sfx.sourSizzle(); run.gadgets.looks.steam(_p); M.ripples.push(P.x, P.z, 0.05, 0.6);
        for (let i = 0; i < (k ? 4 : 2); i++) M.spark(P.x, level + 0.004, P.z, 0.035, 1);
        if (k && (this.bite = (this.bite || 0) + 1) % 3 === 0) juice.feel('sun');
      }
    } else this.burn = 0;
    // the bell clouds as it is eaten, and clears again on dry ground (character.js `dry`)
    const dry = Math.max(0, Math.min(1, this.dryK + (this.burn > SOUR.grace * 0.4 ? dt / 1.6 : -dt / 2)));
    if (dry !== this.dryK || av !== this.avatar) { this.dryK = dry; this.avatar = av; av?.dry?.(dry); }
    if ((this.beat -= dt) <= 0) { this.beat = SOUR.beat; for (const e of bugs) if (!e.dead && !e.proxy && !e.under && !e.T.fly && e.pos.y < M.level(e.pos.x, e.pos.z) + 0.004 && M.sour(e.pos.x, e.pos.z) > 0.5) { bus.emit('damage_taken', { targetId: e.id, amount: SOUR.bug * SOUR.beat, color: this.sour, source: 'sour', feedback: { tick: true, dot: true } }); M.spark(e.pos.x, e.pos.y + 0.01, e.pos.z, e.r, 1); } }
  }

  // felt once it lights; felt again, or stood in, it shuts
  clasp(c, run, dt, P, on, bugs) {
    const far = flat(c.x, c.z, P.x, P.z), r = 0.054 * c.size; if (far > FAR) { if (c.pose < 1 || c.felt) Object.assign(c, { pose: 1, felt: 0, shut: 0, tense: 0, prey: null }); return; }
    const jelly = on && far < r + 0.014 && P.y > c.y - 0.03 && P.y < c.y + 0.045; let bug = null;
    for (const e of bugs) if (!e.dead && !e.proxy && !e.under && !e.elite && Math.abs(e.pos.y - c.y) < 0.05) { const d = flat(e.pos.x, e.pos.z, c.x, c.z); if (d < r + e.r * 0.3) bug = e; else if (d < r + e.r + 0.05 && c.half <= 0 && !c.shut) c.half = 0.5; }
    c.felt = Math.max(0, c.felt - dt); c.half = Math.max(0, c.half - dt); c.twitch = Math.max(0, c.twitch - dt);
    if (c.shut > 0) {                          // it has hold of something, or of nothing
      c.shut += dt;
      if (c.prey) {
        if (c.prey.dead) { c.prey = null; c.hold = Math.max(c.hold, c.shut + 0.8); this.sap(c.x, c.z, 0.5); }
        else { c.prey.pos.x += (c.x - c.prey.pos.x) * Math.min(1, dt * 9); c.prey.pos.z += (c.z - c.prey.pos.z) * Math.min(1, dt * 9); if ((c.chewT -= dt) <= 0) { c.chewT = 0.4; bus.emit('status_applied', { targetId: c.prey.id, status: 'trap', duration: 0.5 }); bus.emit('damage_taken', { targetId: c.prey.id, amount: CLASP.chew * 0.4, color: this.honey, source: 'clasp', feedback: { tick: true } }); } }
      }
      if (c.shut > c.hold) { c.shut = 0; c.prey = null; c.opening = 1; }
      return;
    }
    if (c.tense > 0) { if ((c.tense -= dt) <= 0) this.snap(c, run, P, far, bugs, r); return; }
    if (c.pose < 0.9) return;                  // still opening: it can't shut again yet
    const inside = jelly || !!bug;
    c.stood = inside ? c.stood + dt : 0;
    if (inside && ((!c.inside && c.felt > 0) || c.stood > (jelly ? CLASP.stay : CLASP.bugStay))) { c.tense = CLASP.tense; c.felt = CLASP.again; if (far < 1) sfx.claspTense(); }
    else if (inside && !c.inside) { c.felt = CLASP.again; c.twitch = 0.45; if (far < 1) sfx.claspTwitch(); this.mire.weave.pulse(c.x, c.z, 0.35); }
    c.inside = inside;
  }
  snap(c, run, P, far, bugs, r) {
    this.shutTimes++; c.shut = 1e-3; c.felt = 0; c.stood = 0; c.inside = false; c.hold = CLASP.empty; c.chewT = 0.4; _c.set(c.x, c.y + 0.035, c.z);
    for (const e of bugs) if (!e.dead && !e.proxy && !e.under && flat(e.pos.x, e.pos.z, c.x, c.z) < r + e.r * 0.5 && Math.abs(e.pos.y - c.y) < 0.06) {
      bus.emit('damage_taken', { targetId: e.id, amount: CLASP.bug, color: this.honey, source: 'clasp' });
      if (!e.dead && !e.elite && !c.prey) { c.prey = e; bus.emit('status_applied', { targetId: e.id, status: 'trap', duration: 0.6 }); } c.hold = CLASP.hold;
    }
    const caught = run.phase === 'explore' && !(run.polypT > 0) && far < r + 0.018 && P.y < c.y + 0.05;
    if (caught) { c.hold = CLASP.empty; this.strike(run, c, CLASP.hurt, 'clasp', _c.clone(), CLASP.spit, 0.3, 0.12); }
    if (far < 1.4) { sfx.claspSnap(); run.fx.impact(_c, this.honey, caught || c.prey ? 0.03 : 0.014, caught || c.prey ? 12 : 5); if (far < 0.5) juice.feel(caught ? 'impact-big' : 'hit-big'); }
    this.mire.weave.spot(this.mire.weave.press, c.x, c.z, 0.16, 0.9);
  }
  // Hurts the jelly, and throws it away from `it` if the hit lands: not one that was dodged, or that came in the moment after another
  strike({ player }, it, amount, source, at, force, launch, slide) {
    this.landed = false; bus.emit('damage_taken', { targetId: PLAYER, amount, source, knock: true, at }); if (!this.landed) return;
    const dir = new THREE.Vector3(player.position.x - it.x, 0, player.position.z - it.z); if (dir.lengthSq() < 1e-5) dir.set(-Math.sin(player.facing), 0, -Math.cos(player.facing));
    bus.emit('knockback', { targetId: PLAYER, dir: dir.normalize(), force, launch, slide });
  }
  // the ground shakes: Clasps near half shut
  shake(x, z, r, hard) { for (const c of this.clasps) if (!c.shut && c.half < 0.3 && flat(c.x, c.z, x, z) < r) c.half = 0.7 + Math.min(0.6, hard * 2); }

  // whatever flies through a Swell bursts it
  hits(run) {
    for (const b of run.bubbles.list) if (!b.done) this.knock(b.m.position.x, b.m.position.y, b.m.position.z, b.r, 'hit');
    for (const s of run.lash.strikes) this.knock(s.tip.x, s.tip.y, s.tip.z, 0.006, 'hit');
    for (const s of run.enemies.shots) if (!s.done) this.knock(s.m.position.x, s.m.position.y, s.m.position.z, 0.006, 'hit');
  }
  knock(x, y, z, r, how) {
    for (const s of this.swells) if (!s.torn && !s.fuse && s.full > 0.55) { const R = 0.045 * s.size * s.full + r, dx = s.x - x, dz = s.z - z, dy = s.base + 0.02 * s.size - y; if (dx * dx + dz * dz + dy * dy * 0.7 < R * R) s.fuse = 1e-4; }
  }
  swell(s, run, dt, P, on, bugs) {
    s.base = Math.max(s.y, this.mire.level(s.x, s.z) - 0.004);
    if (s.torn > 0) { if ((s.torn -= dt) <= 0) { s.torn = 0; s.full = 0; } return; }
    s.full = Math.min(1, s.full + dt / SWELL.knit);
    if (s.fuse > 0) { if ((s.fuse -= dt) <= 0) this.pop(s, run, P, on, bugs); return; }
    if (s.full < 0.55) return;
    const R = 0.045 * s.size * s.full, d = flat(s.x, s.z, P.x, P.z), low = P.y - s.base;
    s.press = on && low < 0.12 ? smooth(0.2, 0.06, d - R) : 0;
    if (on && d < R * 0.75 + run.cfg.radius * 0.7 && low < R * 1.1 && low > -0.05) s.fuse = 1e-4;
    else if (d < FAR) for (const e of bugs) if (!e.dead && !e.proxy && !e.under && Math.abs(e.pos.y - s.base) < R + (e.T.fly ? 0 : 0.03) && flat(e.pos.x, e.pos.z, s.x, s.z) < R * 0.7 + e.r * 0.6) { s.fuse = 1e-4; break; }
    if (s.fuse > 0) this.pop(s, run, P, on, bugs);
  }
  pop(s, run, P, on, bugs) {
    const M = this.mire, far = flat(s.x, s.z, P.x, P.z), big = s.size; s.fuse = 0; s.torn = SWELL.back; s.burst = 0.16; s.cloud = 1; s.press = 0; this.popped++;
    _c.set(s.x, s.base + 0.03 * big, s.z); const at = _c.clone(); this.busy = true;       // (its own bang is not one more hit)
    for (const e of bugs) if (!e.dead && !e.under) {
      const c = run.enemies.center(e, _q), d = c.distanceTo(at); if (d > SWELL.blast + e.r) continue;
      _d.set(e.pos.x - s.x, 0, e.pos.z - s.z); if (_d.lengthSq() < 1e-8) _d.set(1, 0, 0);
      bus.emit('damage_taken', { targetId: e.id, amount: SWELL.bug * big * (1 - 0.5 * d / SWELL.blast), color: this.sour, source: 'swell' });
      if (!e.dead && !e.proxy) bus.emit('knockback', { targetId: e.id, dir: _d.normalize().clone(), force: SWELL.bugThrow * (1.2 - d / SWELL.blast), lift: 0.4 });
    }
    if (on && far < SWELL.blast + run.cfg.radius && Math.abs(P.y + 0.03 - at.y) < SWELL.blast) {
      const k = 1.15 - 0.6 * far / SWELL.blast; this.strike(run, s, SWELL.hurt, 'swell', at, SWELL.throw * k, SWELL.lift * k, 0.16);
    }
    if (far < 3) {
      run.fx.impact(at, this.sour, 0.034 * big, 14); run.fx.ring(_p.set(s.x, s.base + 0.004, s.z), this.sour, SWELL.blast, 0.34);
      run.fx.glow.emit(at, this.sourC, 0.3 * big, 0.62 * big, 0.28, juice.calm ? 0.3 : 0.6); run.fx.burst(at, this.scraps, 7, 0.0042 * big, 0.34, s.base);
      sfx.swellPop(); if (far < 0.7) juice.feel(far < 0.3 ? 'impact' : 'hit-big');
    }
    for (let i = 0; i < 16; i++) M.spark(s.x, s.base + 0.02, s.z, 0.03 + 0.02 * (i % 3), 1);
    M.ripples.push(s.x, s.z, 0.07, 1.6); M.weave.pulse(s.x, s.z, 0.7); M.weave.spot(M.weave.press, s.x, s.z, 0.22, 1); this.shake(s.x, s.z, 0.4, 0.2);
    if (s.pool) s.pool.gas = Math.max(0, s.pool.gas - 0.12);
    this.light(s.x, s.base + 0.05, s.z, s.pool);
    for (const o of this.swells) if (o !== s && !o.torn && !o.fuse && o.full > 0.4) { const d = flat(o.x, o.z, s.x, s.z); if (d < 0.2 + 0.03 * (o.size + big)) o.fuse = 0.07 + 0.42 * d; }
    this.busy = false;
  }

  // glue: the jelly is slowed while an arm has it (no more than it already is by water); bugs are held harder, and digested
  sticky(run, dt, P, on, bugs) {
    this.slowT -= dt;
    for (const d of this.dews) {
      const far = flat(d.x, d.z, P.x, P.z); if (far > FAR) continue;
      d.has = on && far < DEW.touch * d.size && Math.abs(P.y - d.y) < 0.2;
      if (d.has && !this.burn && this.slowT <= 0) {
        const wade = run.stage.wading?.(P) ? run.cfg.wade : 0; this.slowT = 0.1;
        bus.emit('status_applied', { targetId: PLAYER, status: 'slow', strength: Math.max(0, 1 - (1 - DEW.slow) / (1 - wade)), duration: DEW.hold });
        if (!d.held) { d.held = true; sfx.dewStick(); }
      }
      if (!d.has) d.held = false;
      if ((d.beat -= dt) <= 0) {
        d.beat = 0.4; d.prey = null;
        for (const e of bugs) if (!e.dead && !e.proxy && !e.under && e.pos.y - d.y < 0.24 && flat(e.pos.x, e.pos.z, d.x, d.z) < DEW.touch * d.size + e.r * 0.4) { d.prey = e; bus.emit('status_applied', { targetId: e.id, status: 'slow', duration: 0.6 }); bus.emit('damage_taken', { targetId: e.id, amount: DEW.bug * 0.4, color: this.honey, source: 'dewhand', feedback: { tick: true, soft: true } }); if (e.dead) { d.fed = 1; this.sap(d.x, d.z, 0.45); } }
      }
    }
  }

  // --- how they look ----------------------------------------------------------------------
  update(dt, ctx) {
    const { P, camera } = ctx; this.t += dt; this.eye = camera.position; this.jelly = P; _view.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.pass(dt, ctx.glow); this.drawClasps(dt); this.drawSwells(dt); this.drawDews(dt, ctx); this.drawGulpers(dt, ctx); this.drawWisps(dt, ctx);
  }

  // how grown a plant with reach r is drawn: 0 past FAR of the camera, and wherever it can't be seen (0.12: the camera has moved since)
  fade(p, r) { _ball.center.set(p.x, p.y + r * 0.5, p.z); _ball.radius = r + 0.12; return _view.intersectsSphere(_ball) ? smooth(FAR, NEAR, flat(p.x, p.z, this.eye.x, this.eye.z)) : 0; }

  drawClasps(dt) {
    const H = this.herds.clasp, t = this.t;
    for (const c of this.clasps) {
      const k = this.fade(c, 0.16);
      if (!c.shut && c.half < 0.2 && this.mire.sigh.at(c.x, c.z) > 0.5) c.half = 0.6;      // (her deep breath goes over it: it flinches)
      let want = 1 + 0.03 * Math.sin(t * 0.9 + c.seed * 30), fast = 5;
      if (c.shut > 0) { fast = 0; const s = c.shut; c.pose = s < CLASP.snap ? 1.14 * (1 - (s / CLASP.snap) ** 1.7) : 0.055 * Math.exp(-(s - CLASP.snap) * 7) * Math.sin((s - CLASP.snap) * 46) - (c.prey ? 0.02 + 0.03 * Math.sin(t * 9) : 0.012); }
      else if (c.tense > 0) { want = 1.14; fast = 26; }
      else if (c.opening) { fast = 0; c.pose += dt / CLASP.open * (0.35 + 1.3 * Math.sin(Math.PI * Math.min(1, Math.max(0.05, c.pose)))); if (c.pose >= 0.98) c.opening = 0; }
      else if (c.twitch > 0) { fast = 0; const u = 1 - c.twitch / 0.45; c.pose = 1 - 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u) + 0.05 * Math.sin(u * 40) * (1 - u); }
      else if (c.half > 0) { want = 0.62; fast = 11; }
      if (fast) c.pose += (want - c.pose) * (1 - Math.exp(-fast * dt));
      c.fed = Math.max(0, c.fed - dt * 0.25);
      const on = c.tense > 0 ? 3.4 : c.felt > 0 ? (1.7 + 0.7 * Math.sin(t * 7)) * smooth(0, 1, c.felt) + 0.35 : 0.35, inner = 1 + 0.9 * c.fed + (c.prey ? 0.8 + 0.5 * Math.sin(t * 9) : 0) + (c.tense > 0 ? 1.2 : 0) + (c.felt > 0 ? 0.35 * smooth(0, 1, c.felt) : 0);
      if (k > 0) H.put(c.x, c.y - 0.003, c.z, c.size * k, c.yaw, c.pose, c.lean, c.seed, inner, on);
    }
    H.send();
  }

  drawSwells(dt) {
    const M = this.mire, t = this.t;
    for (const s of this.swells) {
      const k = this.fade(s, 0.12);
      const base = Math.max(s.y, M.level(s.x, s.z) - 0.004), gas = s.pool ? s.pool.gas : 0.6, her = Math.sin(M.t / 7.5 * TAU - flat(s.x, s.z, 0, 0)), slow = Math.sin(t * 0.55 + s.seed * 40);
      s.base = base; s.burst = Math.max(0, s.burst - dt);
      const swollen = s.torn > 0 ? (s.burst > 0.12 ? 1.16 : smooth(0, 0.12, s.burst)) : s.full * (0.8 + 0.16 * gas + 0.05 * her + 0.05 * slow + 0.16 * M.sigh.at(s.x, s.z)) + 0.12 * s.press * (1 + 0.5 * Math.sin(t * 24 + s.seed * 9)) + (s.fuse > 0 ? 0.25 : 0);
      const want = s.torn > 0 ? 0 : s.fuse > 0 ? 2.4 : 0.6 + 0.5 * gas + 0.2 * her + 1.2 * s.press; s.light += (want - s.light) * (1 - Math.exp(-dt * (s.fuse > 0 ? 40 : 5)));
      if (k <= 0) { s.cloud = 0; continue; }
      this.skins.put(s.x, base - 0.002, s.z, s.size * k, s.yaw, swollen, s.light, s.seed);
      if (s.cloud > 0) { this.clouds.push(s); }
      if (s.press > 0.4 && Math.random() < dt * 5) M.spark(s.x, base + 0.05, s.z, 0.02, 1);
    }
    for (const s of this.clouds) { this.skins.put(s.x, s.base, s.z, s.size, s.yaw + 1, 10 + 1 - s.cloud, 0, s.seed); s.cloud = Math.max(0, s.cloud - dt / 1.1); }     // (after the skins: they lie over them)
    this.clouds.length = 0; this.skins.send();
  }

  drawDews(dt, ctx) {
    const H = this.herds.dewhand, P = ctx.P, M = this.mire, t = this.t;
    for (const d of this.dews) {
      const k = this.fade(d, 0.34); if (k <= 0) continue;
      // what it reaches for: the jelly, or a bug
      let tx = P.x, tz = P.z, prox = Math.abs(P.y - d.y) < 0.24 ? smooth(DEW.reach * d.size + 0.05, 0.1, flat(P.x, P.z, d.x, d.z)) : 0;
      for (const e of ctx.bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.y - d.y) < 0.24) { const q = smooth(DEW.reach * d.size, 0.08, flat(e.pos.x, e.pos.z, d.x, d.z)); if (q > prox) { prox = q; tx = e.pos.x; tz = e.pos.z; } }
      const way = Math.atan2(tz - d.z, tx - d.x); d.fed = Math.max(0, d.fed - dt * 0.12); d.glow += (0.7 + 1.1 * prox + 1.2 * d.fed - d.glow) * (1 - Math.exp(-2.5 * dt));
      for (const a of d.arms) {
        const off = turnTo(a.home, way), near = Math.abs(off), want = prox * smooth(1.7, 0.4, near) * (0.94 + 0.06 * Math.sin(t * 1.7 + a.seed * 9)) + d.fed * 0.25, turned = a.home + off * prox * smooth(1.9, 0.5, near) * 0.7;
        a.v += ((want - a.curl) * 13 - a.v * 5.4) * dt; a.curl += a.v * dt; a.yaw += turnTo(a.yaw, turned) * (1 - Math.exp(-2.2 * dt));
        H.put(a.x, a.y, a.z, a.size * k, a.yaw, a.curl, 0, a.seed, d.glow + 0.6 * Math.max(0, a.curl));
      }
      if (d.has) this.stick(d, P);
    }
    const n = H.send(); this.drops.geometry.instanceCount = n; this.drops.visible = n > 0;
    // threads of glue from the arms that have it, drawn out as it pulls away, till each snaps
    for (const p of this.pulls) {
      if (!p.arm) continue;
      armPoint(p.arm, p.at * ARM_LONG, M.t, _p);
      if (p.snap > 0) {                         // the two ends spring back
        if ((p.snap -= dt) <= 0) { p.arm = null; continue; }
        const u = 1 - p.snap / 0.28, e = 1 - (1 - u) ** 3; _q.set(p.x, p.y, p.z);
        this.threads.put(_p.x, _p.y, _p.z, _p.x + (_q.x - _p.x) * 0.5 * (1 - e), _p.y + (_q.y - _p.y) * 0.5 * (1 - e) - 0.02 * e, _p.z + (_q.z - _p.z) * 0.5 * (1 - e), 0.01 * e, 0.0022);
        this.threads.put(p.x + (_p.x - p.x) * 0.4 * (1 - e), p.y + (_p.y - p.y) * 0.4 * (1 - e), p.z + (_p.z - p.z) * 0.4 * (1 - e), p.x, p.y, p.z, 0.004, 0.0018 * (1 - e));
        continue;
      }
      const b = Math.atan2(_p.z - P.z, _p.x - P.x) + p.side; p.x = P.x + Math.cos(b) * 0.026; p.z = P.z + Math.sin(b) * 0.026; p.y = P.y + p.up; p.t += dt;
      const l = Math.hypot(p.x - _p.x, p.y - _p.y, p.z - _p.z), most = 0.125;
      if (l > most || p.t > 6) { p.snap = 0.28; sfx.dewSnap(); for (let i = 0; i < 3; i++) M.spark((p.x + _p.x) / 2, (p.y + _p.y) / 2, (p.z + _p.z) / 2, 0.012, 0); }
      this.threads.put(_p.x, _p.y, _p.z, p.x, p.y, p.z, 0.016 * (1 - l / most), 0.0034 - 0.0016 * l / most);
    }
    this.threads.send();
  }
  stick(d, P) {
    for (const a of d.arms) {
      if (a.curl < 0.45 || Math.random() > 0.12) continue;
      const at = 0.62 + 0.36 * Math.random(); armPoint(a, at * ARM_LONG, this.mire.t, _p);
      if (_q.set(P.x, P.y + 0.05, P.z).distanceTo(_p) > 0.075 || this.pulls.filter((p) => p.arm === a).length > 2) continue;
      const p = this.pulls.find((p) => !p.arm); if (!p) return;
      Object.assign(p, { arm: a, at, side: (Math.random() - 0.5) * 1.2, up: 0.03 + 0.035 * Math.random(), t: 0, snap: 0 });
    }
  }

  drawGulpers(dt, ctx) {
    const H = this.herds.gulper, t = this.t;
    for (const g of this.gulpers) {
      const d = flat(g.x, g.z, this.eye.x, this.eye.z); if (d > 6.5) continue;
      if (g.clap <= 0) for (const e of ctx.bugs) if (!e.dead && !e.proxy && flat(e.pos.x, e.pos.z, g.x, g.z) < 0.17 + 0.05 * g.size && (!e.T.fly || e.pos.y < g.y + 0.45)) { g.clap = 0.9; break; }
      if (g.clap <= 0 && (g.wait -= dt) <= 0) { g.wait = 7 + 9 * Math.random(); g.clap = 0.55; if (Math.random() < 0.6) this.swallow(g); }   // (now and then something too small to see)
      g.clap = Math.max(0, g.clap - dt); const want = g.clap > 0.45 ? 0.04 : 0.86 + 0.1 * Math.sin(t * 0.8 + g.seed * 30);
      const hard = g.clap > 0.45 ? 420 : 26; g.v += ((want - g.pose) * hard - g.v * (g.clap > 0.45 ? 22 : 6)) * Math.min(dt, 0.03); g.pose += g.v * Math.min(dt, 0.03);
      if (g.pose < 0) { g.pose = 0; g.v = -0.25 * g.v; }
      if (g.gulp > 0 && (g.gulp -= dt * 0.42) <= 0.12) { g.gulp = 0; this.sap(g.x + 0.08 * Math.cos(g.yaw), g.z + 0.08 * Math.sin(g.yaw), 0.6); this.mire.weave.pulse(g.x, g.z, 0.5); }
      g.glow += ((g.gulp > 0 ? 1.8 : 1) - g.glow) * (1 - Math.exp(-3 * dt));
      _ball.center.set(g.x, g.y + 0.2, g.z); _ball.radius = 0.4 * g.size + 0.12; if (_view.intersectsSphere(_ball)) H.put(g.x, g.y, g.z, g.size, g.yaw, g.pose, 0, g.seed, g.glow * (1 + 0.12 * Math.sin(t * 1.3 + g.seed * 20)), 1, g.gulp);
    }
    H.send();
  }
  swallow(g) { if (g.gulp <= 0) { g.gulp = 0.78; g.clap = Math.max(g.clap, 0.75); g.meals = (g.meals || 0) + 1; if (this.jelly && flat(g.x, g.z, this.jelly.x, this.jelly.z) < 1) sfx.gulp(); } }

  // --- Wisps ------------------------------------------------------------------------------
  light(x, y, z, pool) {
    const own = this.wisps.slice(0, WISPS); let w = own.find((o) => o.life <= 0); if (!w) { w = own.reduce((a, b) => (a.life < b.life ? a : b)); if (w.life > 25) return; }
    Object.assign(w, { x, y, z, vx: 0, vz: 0, k: 0, life: 30 + 25 * Math.random(), out: false, pool, flare: 1, follow: 0, tx: x, tz: z, wait: 1.5 });
  }
  // a Marsh light: one more, out on clean water some way ahead of the jelly
  marsh(P, camera) {
    const w = this.wisps.find((o) => o.marsh && o.life <= 0), A = this.mire.animals, e = camera.matrixWorld.elements, W = this.mire.weave; if (!w || !A) return;
    let best = -9, at = null;
    for (let i = 0; i < 12; i++) {
      const p = A.pick(A.deeps, P.x, P.z, 1, 1.9); if (!p) return; const d = flat(p.x, p.z, P.x, P.z), s = -((p.x - P.x) * e[8] + (p.z - P.z) * e[10]) / d + 0.4 * Math.random();
      if (d > 0.9 && d < 2.2 && s > best && W.read(W.fear, p.x, p.z) < 0.1 && !this.wisps.some((o) => o.life > 0 && flat(o.x, o.z, p.x, p.z) < 0.9)) { best = s; at = p; }
    }
    if (at) Object.assign(w, { x: at.x, y: 0.02, z: at.z, vx: 0, vz: 0, k: 0, life: 50 + 30 * Math.random(), out: false, pool: null, flare: 0, follow: 0, tx: at.x, tz: at.z, wait: 0, steps: 0 });
  }
  // on to the next dark water, away from the jelly; false when there is nowhere left to lead
  onward(w, P) {
    const j = flat(w.x, w.z, P.x, P.z), ax = (w.x - P.x) / j, az = (w.z - P.z) / j; let best = -9, at = null;
    for (const p of this.mire.animals.deeps) {
      const dx = p.x - w.x, dz = p.z - w.z, d = Math.sqrt(dx * dx + dz * dz); if (d < 0.28 || d > 1.1 || p.x * p.x + p.z * p.z < 0.9) continue;
      const s = (dx * ax + dz * az) / d - 0.35 * d + 0.3 * Math.random(); if (s > 0.1 && s > best) { best = s; at = p; }
    }
    if (at) { w.tx = at.x; w.tz = at.z; w.steps++; this.led++; }
    return !!at;
  }
  drawWisps(dt, ctx) {
    const { P, player, glow } = ctx, M = this.mire, t = this.t;
    if ((this.wispT -= dt) <= 0 && !M.hush.on) {              // a full pool near the jelly lights one by itself
      this.wispT = 2.5 + 3 * Math.random();
      const p = M.land.sours[Math.floor(Math.random() * M.land.sours.length)], d = p ? flat(p.x, p.z, P.x, P.z) : 9;
      if (d > 0.5 && d < 2.4 && p.gas > 0.45 && this.wisps.filter((w) => w.life > 0 && !w.marsh).length < 4) { const a = Math.random() * TAU, r = p.r * 0.6 * Math.random(); this.light(p.x + Math.cos(a) * r, 0.05, p.z + Math.sin(a) * r, p); p.gas -= 0.1; }
    }
    if ((this.marshT -= dt) <= 0 && !M.hush.on) { this.marshT = 3 + 5 * Math.random(); this.marsh(P, ctx.camera); }
    for (const w of this.wisps) {
      if (w.life <= 0) { w.out = true; continue; }
      w.life -= dt; w.wait -= dt; if (M.hush.k > 0.4) w.life = Math.min(w.life, 1.2); const jx = w.x - P.x, jz = w.z - P.z, j = Math.hypot(jx, jz) + 1e-5;
      if (j > 3.6) w.life = 0;
      if (w.marsh) {      // near it, it goes on ahead; caught up with, led to its end, or with a bug about, it goes under
        const over = j < 0.2 || M.weave.read(M.weave.fear, w.x, w.z) > 0.3 || (j < 0.75 && w.wait <= 0 && flat(w.x, w.z, w.tx, w.tz) < 0.12 && (w.steps > 5 || !this.onward(w, P)));
        if (over && w.life > 1.2) { w.life = 1.2; M.ripples.push(w.x, w.z, 0.03, 0.7); for (let i = 0; i < 4; i++) M.spark(w.x, w.y, w.z, 0.015, 3); }
      } else if (j < 0.34) w.follow = 5 + 3 * w.seed;     // come too near and it backs off, then falls in behind
      w.follow = Math.max(0, w.follow - dt);
      let gx, gz;
      if (w.follow > 0) { const f = player.facing || 0, a = f + (w.seed - 0.5) * 1.6 + 0.5 * Math.sin(t * 0.6 + w.seed * 9); gx = P.x - Math.sin(a) * 0.42 - w.x; gz = P.z - Math.cos(a) * 0.42 - w.z; }
      else { if (w.wait <= 0 && !w.marsh) { w.wait = 2 + 3 * Math.random(); const p = w.pool; if (p) { const a = Math.random() * TAU, r = p.r * 0.9 * Math.sqrt(Math.random()); w.tx = p.x + Math.cos(a) * r; w.tz = p.z + Math.sin(a) * r; } } gx = w.tx - w.x; gz = w.tz - w.z; }
      const l = Math.hypot(gx, gz) + 1e-5, go = Math.min(1, l * 4) * (w.follow > 0 || w.steps ? 0.3 : 0.075), shy = smooth(0.42, 0.14, j) * 0.5, round = shy * 0.8 * (w.seed > 0.5 ? 1 : -1), k = 1 - Math.exp(-2.6 * dt), far = Math.hypot(w.x, w.z) + 1e-5, blow = M.sigh.at(w.x, w.z);
      const to = M.hush.lean, bows = (w.marsh ? 1.5 * smooth(0.95, 0.35, j) : 0) * (1 - Math.min(1, to)), bx = jx / j * bows + w.x / far * (blow * 1.6 - to * 1.7), bz = jz / j * bows + w.z / far * (blow * 1.6 - to * 1.7);      // (it leans away from the jelly, and before her deep breath; late in the night, to her)
      w.vx += (gx / l * go + jx / j * shy - jz / j * round + w.x / far * (blow * 0.12 - to * to * 0.3) + 0.03 * Math.sin(t * 1.3 + w.seed * 50) - w.vx) * k; w.vz += (gz / l * go + jz / j * shy + jx / j * round + w.z / far * (blow * 0.12 - to * to * 0.3) + 0.03 * Math.cos(t * 1.1 + w.seed * 37) - w.vz) * k;
      w.x = Math.max(-PLAY, Math.min(PLAY, w.x + w.vx * dt)); w.z = Math.max(-PLAY, Math.min(PLAY, w.z + w.vz * dt));
      const low = Math.max(M.land.at(w.x, w.z), M.level(w.x, w.z)); w.y += (low + 0.055 + 0.016 * Math.sin(t * 1.7 + w.seed * 20) - w.y) * (1 - Math.exp(-3 * dt));
      // over a pool that is full of gas it flares
      if (w.flare < 0.05 && w.pool && w.pool.gas > 0.8 && flat(w.x, w.z, w.pool.x, w.pool.z) < w.pool.r) { w.flare = 1; w.pool.gas *= 0.55; for (let i = 0; i < 8; i++) M.spark(w.x, low + 0.01, w.z, 0.05, 1); M.ripples.push(w.x, w.z, 0.05, 0.8); }
      w.flare *= Math.exp(-1.6 * dt); w.k += ((w.life > 1.2 ? 1 : 0) - w.k) * (1 - Math.exp(-2.5 * dt));
      w.low += ((M.animals?.hush(w.x, w.z) ? 0.12 : 1 - 0.55 * blow) - w.low) * (1 - Math.exp(-4 * dt));      // (they go down low as the Lull goes by under them)
      const s = w.k * ((w.marsh ? 0.021 : 0.0155) + 0.004 * w.seed) * (1 + 0.7 * w.flare) * (0.5 + 0.5 * w.low), on = w.k * w.low * (1 + 0.8 * w.flare) * (0.92 + 0.08 * Math.sin(t * 11 + w.seed * 60));
      this.flames.put(w.x, w.y, w.z, s, on, w.seed, bx - w.vx * 4 * (1 - 0.7 * Math.min(1, bows)), bz - w.vz * 4 * (1 - 0.7 * Math.min(1, bows)), low);
      glow.hold(_p.set(w.x, w.y, w.z), this.cold, 0.13 * w.k * (1 + 0.8 * w.flare), 0.2 * on);
      if ((w.lamp = (w.lamp || 0) - dt) <= 0) { w.lamp = 0.12; const W = M.weave; W.spot(W.lit, w.x, w.z, 0.13, 0.1, 0.4); }   // (what grows under it wakes a little)
    }
    this.flames.send();
  }
}
