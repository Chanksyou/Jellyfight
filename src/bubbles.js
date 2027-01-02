// Bubbles: the jelly's main attack. It blows a steady stream of small bubbles at the nearest
// enemy (blows per second = fire rate). With more than one bubble, each blow is that many
// bubbles side by side, leaving at the same moment and flying parallel (every bubble a little
// weaker: stats.js bubbleShare). Bubbles drift toward their target (steering a
// little, so they mostly land), pop on the first enemy they touch for damage plus a small
// splash, and pop harmlessly on walls or when they run out of range. Treasures hook in here.
//
// Normal's Attack upgrades (content/upgrades.kdl, docs/jelly-types/types/normal.md) shape the bubble's flight:
// homing (seek), wobble, ricochet off walls, big-splash (splash),
// trap-on-hit (trapBug), focus-ramp (ramp), travel-boost (strike) and share's free Attacks (Double Bubble).
//
// Element treasures are attacks of their own (elementVolley): each element you own fires its own
// projectile on its own timer, at the nearest enemy, separate from the bubbles:
//   fire (Birthday Candle)   a fireball: sets enemies burning; burning enemies that die set their
//                            neighbors alight. Fire on a frozen enemy shatters it: 3x (a
//                            status-damage every run has: words.js SHATTER, enemies.js).
//   lightning (AA Battery)   ball lightning: each pop chains a bolt to 3 more enemies, stunning them.
//   ice (Freezer Pack)       an ice shard: chills and slows; repeated hits refresh the slow.
//   acid (Nail Polish)       an acid glob: leaves a bubbling puddle that eats at enemies and softens
//                            them (they take 30% more damage while in it).
//   wind (Paper Fan)         a fast crescent wind blade that hits across its whole width, pierces
//                            once more and blasts what it hits away.
//   glitter (Glitter)        a glitter bomb: a splash over twice as wide and much harder.
//   As the Glitter jelly type's main attack (types on) the bomb's burst is a sphere you can see, the
//   size of the real hit (glitterBurst), and its Attack upgrades hook in there.
//   poison (the Poison jelly type's attack only, in place of acid): a blob that hits the first bug,
//                            then bursts in a sphere that does no damage but adds a Poison stack to
//                            every bug in it (poisoned: stacks, each a share of Attack damage a second).
// Each element's numbers (rate, damage, burn, chain…) come from mods.element (ELEMENT_BASE in
// words.js, raised by its upgrade treasures), and scale with your stats: Attack damage, Fire rate,
// Range, Attack size and extra Attacks all apply to them as they do to bubbles.
// Effect damage scales with "power" (attack damage x 4.5); ELEMENT says each element's share of it.
import * as THREE from 'three';
import { sfx, attackSfx, heardAt } from './sfx.js';
import { soundOf } from './surfaces.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { bus } from './events.js';
import { batcher } from './batch.js';
import { drape, shell } from './ground-look.js';
import { FRIENDLY } from './vfx.js';
import { bubbleShare, BASE_STATS, knockFor } from './stats.js';
import { elementParams, newMods, ELEMENT_BASE } from './words.js';
import { BubbleLooks, WIND_ARC, AcidMaterial } from './bubble-looks.js';
import { bubbleFilm } from './bubble-film.js';
import { PrismBeams } from './prism-beam.js';

const SPEED = 0.57;          // m/s: faster than you swim (0.42), slow enough to see them in the air
const RADIUS = 0.0065;       // m, at attack size 1
const SPLASH = 0.026;        // m, splash radius at attack size 1

export const ELEMENTS = [
  { id: 'fire', color: 0xff8a3a, text: '#ffa65a' },
  { id: 'lightning', color: 0xfff06a, text: '#fff27a' },
  { id: 'ice', color: 0x9fe8ff, text: '#bff4ff' },
  { id: 'acid', color: 0x3cf094, text: '#8affc0' },
  { id: 'wind', color: 0xeef2ff, text: '#ffffff' },
  { id: 'glitter', color: 0xff9ae8, text: '#ffb0f0' },
  { id: 'poison', color: 0x4ff0a0, text: '#9dffc8' },   // a cool friendly green, never the Clog's violet acid
  // the Summoner Jelly's Signal Shot (content/look.css --signal-*): a cool cyan-violet, friendly
  { id: 'signal', color: new THREE.Color(LOOK.color('signal-color', '#7fe0ff')).getHex(), text: LOOK.color('signal-core', '#e6f8ff') },
  // the Prism Jelly's Light Beam (content/look.css --prism-*): white-hot and ice cyan, friendly, never the butterfly's hot rainbow
  { id: 'prism', color: new THREE.Color(LOOK.color('prism-color', '#a8f4ff')).getHex(), text: LOOK.color('prism-crit', '#e8ffff') },
  // the Plunder Jelly's Doubloon (content/look.css --plunder-*): sea teal with a pale gold rim, friendly
  { id: 'plunder', color: new THREE.Color(LOOK.color('plunder-color', '#4de0c8')).getHex(), text: LOOK.color('plunder-text', '#ffe680') },
];
const EL = Object.fromEntries(ELEMENTS.map((e) => [e.id, { ...e, glow: new THREE.Color(e.color) }]));
const GOLD = new THREE.Color(0xffd86a);
// random-status (Rainbow): the burst's colour for each status it rolls (red Burns, blue Chills, yellow Stuns)
const STATUS_TINT = { burning: 0xff6a3a, chilled: 0x7ad8ff, stunned: 0xfff06a, slowed: 0x9fe4ff };
const _sewAt = new THREE.Vector3(), _sewV = new THREE.Vector3();   // scratch: a Sewing Machine's spark, where and how it flies
const _down = new THREE.Vector3(0, -1, 0);
const _zero = new THREE.Vector3();
const _hs = new THREE.Vector3(), _fp = new THREE.Vector3();   // scratch: a homing streak's tail, Big Finish's ring spot
const _up = new THREE.Vector3(0, 0.1, 0);      // Poison Rain: blobs start this far above their bug
const _yAxis = new THREE.Vector3(0, 1, 0), _upDir = _yAxis;
const V3 = new THREE.Vector3();   // scratch: where a pop's splat lands
const _fd = new THREE.Vector3(), _ru = new THREE.Vector3(), _rw = new THREE.Vector3(), _rp = new THREE.Vector3(), _zAxis = new THREE.Vector3(0, 0, 1);   // scratch: flight direction, droplet ring axes and spots
const SCORCH = LOOK.color('lightning-scorch', '#2a2620');   // the mark lightning leaves on the floor
const STRIKE = LOOK.color('lightning-strike', '#fff27a');   // the ring where a charged strike lands
const ARC_STEP = 0.045;      // s between the sounds of a chain's arcs: each jump heard after the last, as a real chain runs
// share of power each element deals (see the top of the file)
export const ELEMENT = {
  burn: 0.17,       // fire: damage a second while burning (3 s)
  bolt: 0.09,       // lightning: each arc
  puddle: 0.012,    // acid: each tick of the puddle (every 0.5 s, halved)
  glitter: 0.4 / 4.5,    // glitter: the wide splash
  poison: 0.2 / 4.5,     // poison: each stack, a second (20% of Attack damage)
};

// where in an element's timer its energy starts gathering at the bell (the last fifth)
const GATHER = 0.8;
// your starting Fire rate: element attacks fire faster as yours goes up
const BASE_FIRE_RATE = BASE_STATS.fireRate;
const PLAIN = newMods();   // a run with no Treasures: what a Jelly Mould's jelly's shots fly and hit with

export class Bubbles {
  constructor(scene, enemies, fx, world) {
    Object.assign(this, { scene, enemies, fx, world });
    enemies.statuses.burning = (e) => { const f = this.burning.get(e); return f?.t > 0 ? f.n : 0; };   // its Burn stacks (status-damage & co.: words.js STATUSES)
    enemies.statuses.poisoned = (e) => { const f = this.poisoned.get(e); return f?.t > 0 ? f.n : 0; };  // its Poison stacks
    enemies.statusAge = { poisoned: (e) => { const f = this.poisoned.get(e); return f?.t > 0 ? f.age : 0; } };   // how long its Poison has run, a re-hit keeping it (status-damage after=)
    this.list = [];
    this.pool = [];
    this.statePool = [];
    this._dir = new THREE.Vector3();   // scratch for fly(): no garbage per bubble per frame
    this.grace = 0.03;                 // run.js: the jelly's radius
    this._c = new THREE.Vector3();
    this._ic = new THREE.Vector3();    // scratch for inRange(): its own, since callers pass it centers held in _c
    this._t = new THREE.Vector3();     // scratch for touches()
    this._s = new THREE.Vector3();     // scratch for seek()
    this.traps = [];                   // trap-on-hit: { e, m, t, age } the bubble round each trapped bug
    this.focusOn = null; this.focusN = 0;   // focus-ramp: the bug hit last, and how many hits in a row
    this.timer = 0;
    this.elTimers = {};               // each element attack's own firing timer
    this.volleys = 0;
    this.bolts = 0;                   // lightning shots fired (nth-attack bolt counts them)
    this.broadsides = 0;              // main-attack volleys fired (broadside counts them)
    this.goldShots = 0;               // Element volleys fired (golden-bubble counts them)
    this.charge = null;               // a charged-shot ready to spend (run.js sets it): { chain, strike, dmg }
    this.onCharged = null;            // called with it when the next lightning shot spends it
    this.hit = 1;                      // a jelly type's hit= (update): its attack's damage share
    this.main = null;                  // the Element a jelly type's main attack fires (update), else null
    this.pushMul = 1;                  // run.js: glide makes the gusts blown while you drift push this much further
    this.geo = new THREE.SphereGeometry(1, 16, 11);   // round at its drawn size
    this.mat = bubbleFilm();           // plain, golden and trap bubbles: one soap film, one draw (bubble-film.js)
    this.tint = { plain: new THREE.Color(LOOK.color('bubble-tint', '#dff6ff')), gold: new THREE.Color(LOOK.color('bubble-gold', '#ffb020')) };
    this.tint.wake = new THREE.Color(LOOK.color('bubble-wake-tint', '#9ef6ff'));   // a Wake Bubble's film: its own cool glow, so it reads as a mine
    this.ringCol = new THREE.Color(LOOK.color('bubble-ring-halo', '#b8f6ff'));      // a Bubble Ring's halo and ripples
    this.homingCol = new THREE.Color(LOOK.color('bubble-homing-trail', '#b8f2ff')); // the thin wake a homing bubble leaves while it steers
    this.finishCol = new THREE.Color(LOOK.color('bubble-finish-core', '#ffffff'));  // Big Finish's inner burst
    // the upgrade cues (looks only: nothing here moves a hit, a radius or a timer)
    this.upLook = {
      wakeBlink: LOOK.num('bubble-wake-blink', 1), wakeBlinkRate: LOOK.num('bubble-wake-blink-rate', 16), wakePulse: LOOK.num('bubble-wake-pulse', 4),
      wakeDim: LOOK.num('bubble-wake-dim', 0.35), wakeGlow: LOOK.num('bubble-wake-glow', 1.4), wakeRingLife: LOOK.num('bubble-wake-ring-life', 0.25),
      homingGap: LOOK.num('bubble-homing-gap', 0.045), homingLen: LOOK.num('bubble-homing-length', 0.06), homingWidth: LOOK.num('bubble-homing-width', 0.0008), homingLife: LOOK.num('bubble-homing-life', 0.14),
      ringGap: LOOK.num('bubble-ring-gap', 0.06), ringLaunch: LOOK.num('bubble-ring-launch', 2), ringLaunchLife: LOOK.num('bubble-ring-launch-life', 0.18),
      ringTrail: LOOK.num('bubble-ring-trail', 1.3), ringTrailLife: LOOK.num('bubble-ring-trail-life', 0.22), ringGlow: LOOK.num('bubble-ring-glow', 1.35),
      finishInner: LOOK.num('bubble-finish-inner', 0.55), finishLife: LOOK.num('bubble-finish-life', 0.15), finishDrops: LOOK.num('bubble-finish-drops', 0.8),
    };
    this.trapOpacity = LOOK.num('bubble-trap-opacity', 0.75);   // a bubble round a bug: thinner, so the bug shows through
    // drawn size only: b.r stays the hit size, splash and row gap (a bigger hit would be a balance change)
    this.draw = LOOK.num('bubble-draw', 2);
    this.drawBig = LOOK.num('bubble-draw-big', 1.4);   // a giant bubble (Reed Stick, nth-attack) is already 2.5x: this keeps it smaller than the jelly
    this.drawCap = LOOK.num('bubble-draw-cap', 0.036); this.drawCapBig = this.drawCap * LOOK.num('bubble-draw-cap-big', 1.45);
    // Weeby (travel-boost): the halo charges up with distance, a long hit lands with a glint
    this.weeby = { col: new THREE.Color(LOOK.color('bubble-weeby-glow', '#ffffff')), mix: new THREE.Color(), grow: LOOK.num('bubble-weeby-grow', 0.45), full: LOOK.num('bubble-weeby-full', 1.5),
      sparkAt: LOOK.num('bubble-weeby-spark-at', 0.4), sparkGap: LOOK.num('bubble-weeby-spark-gap', 0.06), popAt: LOOK.num('bubble-weeby-pop-at', 0.14) };
    this._wb = new THREE.Vector3();
    this.halo = LOOK.num('bubble-halo', 1.6);          // the soft glow round it, in drawn radii
    this.haloLight = LOOK.num('bubble-halo-light', 0.25);   // how bright that glow is
    // how it leaves the bell, rings in flight and tears open when it pops (looks only: b.r and the hit never move)
    this.launch = { time: LOOK.num('bubble-launch-time', 0.12), over: LOOK.num('bubble-launch-overshoot', 1.15), settle: LOOK.num('bubble-launch-settle', 0.12) };
    this.spring = { stretch: LOOK.num('bubble-spring-stretch', 0.12), w: LOOK.num('bubble-spring-rate', 25), zeta: LOOK.num('bubble-spring-damp', 0.35), turn: LOOK.num('bubble-spring-turn', 0.5), turnMin: LOOK.num('bubble-spring-turn-min', 0.04) };
    this.shellLook = { time: LOOK.num('bubble-pop-time', 0.08), grow: LOOK.num('bubble-pop-grow', 0.2), miss: LOOK.num('bubble-pop-miss', 0.6), gap: LOOK.num('bubble-chain-gap', 0.04), wobble: LOOK.num('bubble-trap-wobble', 0.06) };
    this.shells = []; this.shellPool = [];   // popped bubbles' films, tearing open for a moment before they go back to the pool
    this.looks = new BubbleLooks(scene, fx);   // the element projectiles
    this.beams = new PrismBeams(scene);        // the Prism Jelly's Light Beams (beam): one draw for all of them
    this.beamWidth = LOOK.num('prism-width', 0.0035);
    this.ribbons = [];                 // Ribbon Beam (linger): { a, b, t, dps, tick, skip, w } beams hanging in the air
    this.nodes = [];                   // prism-node: { at, t, m } light nodes on the floor
    this.nodeT = new Map();            // seconds moved since each prism-node's last node, by its key
    this.sureCrits = 0;                // next-crits: Light Beams still to come that are sure Crits
    this.beamVolleys = 0;              // Light Beam volleys fired (Burst Ray counts them)
    this.queued = [];                  // Burst Ray: { t, id, P } Light Beams still to fire, t s from now
    this.clock = 0;
    this.burning = new Map();          // enemy -> seconds of fire left
    this.frostbitten = new Map();      // enemy -> { dps, t }: Chill that hurts (element-up ice frostbite)
    this.poisoned = new Map();         // enemy -> its Poison: { t, n stacks, dps a stack, ep }
    this.dotT = 0;                     // the 0.5 s beat percent-dot and spread-in-range go on
    this.puddles = [];
    this.puddlePool = [];
    this.gilded = [];                  // gild (Midas Touch): { e, t, b } bugs turned to gold, bursting when t runs out
    this.next = null;                  // next-attack (Disco Bomb): the next main attack is bigger
    this.mods = null;                  // the mods update last ran with (splash reads them)
    this.puddleGeo = shell();
    this.acidMat = new AcidMaterial();   // each puddle a copy (its own uniforms, the same program: no shader to build in a fight)
    this.onBlow = null;       // () => void, e.g. the bell's squeeze
    this.windCharge = null;
    this.friendly = FRIENDLY();
    // the Summoner Jelly's Signal (ELEMENT_BASE.signal): the one bug its shot tagged, { e, t, more, pulse }; turrets.js shoots it first
    this.signalled = null;
    this.signalLook = { color: new THREE.Color(LOOK.color('signal-mark-color', '#9fe8ff')), ring: LOOK.num('signal-mark-radius', 2.4), every: LOOK.num('signal-mark-every', 0.6) };
    this.turrets = null;               // run.js: the little jellies (turret-relay reads where they stand)
  }

  reset() {
    this.silenceAttacks();
    this.list.forEach((b) => this.release(b, true));
    this.list = [];
    this.burning.clear();
    this.frostbitten.clear();
    this.poisoned.clear();
    this.gilded = [];
    this.next = null;
    for (const T of this.traps) this.freeTrap(T);
    this.traps = [];
    for (const S of this.shells) { S.m.visible = false; this.pool.push(S.m); this.shellPool.push(S); }
    this.shells.length = 0;
    this.focusOn = null;
    this.looks.clearBolts();
    this.puddles.forEach((p) => { this.scene.remove(p.m); this.puddlePool.push(p.m); });
    this.puddles = [];
    this.signalled = null;
    this.broadsides = 0;
    this.beams.clear();
    for (const n of this.nodes) this.beams.unnode(n.m);
    this.ribbons.length = 0; this.nodes.length = 0; this.queued.length = 0; this.nodeT.clear(); this.sureCrits = 0; this.beamVolleys = 0;
    this.timer = 0;
    this.elTimers = {};
    this.volleys = 0;
    this.bolts = 0;
    this.goldShots = 0;
    this.charge = null;
  }

  cancelWind() {
    if (!this.windCharge) return;
    this.windCharge.stop?.(); this.windCharge = null; this.elTimers.wind = 1;
  }

  silenceAttacks() {
    this.cancelWind();
    attackSfx.stopFire();
    for (const b of this.list) { b.stopFireAudio?.(true); b.stopFireAudio = null; }
  }

  release(b, immediate = false) {
    b.stopFireAudio?.(immediate); b.stopFireAudio = null;
    if (b.m.userData.look) this.looks.release(b.m);
    else if (b.shell && !immediate) this.startShell(b.m, b.delay, b.quiet, b.r);
    else { b.m.visible = false; this.pool.push(b.m); }
    b.target = null; b.hit.clear(); b.elems.clear();
    if (this.statePool.length < 256) this.statePool.push(b);
  }

  // a plain bubble's mesh: `tint` its film's colour, `opacity` its fade (drawn instanced, batch.js perInstance)
  mesh(tint = this.tint.plain, opacity = 1) {
    let m = this.pool.pop();
    if (!m) { m = new THREE.Mesh(this.geo, this.mat); batcher.track(m); }
    if (!m.parent) this.scene.add(m);
    m.userData.color = tint; m.userData.opacity = opacity; m.userData.extra = 0;
    m.quaternion.identity();
    m.visible = true;
    return m;
  }

  // aimed: only bugs in the open (enemies.sees); a splash or chain from a bug leaves it off
  inRange(origin, range, exclude, aimed = false) {
    const E = this.enemies, c = this._ic, es = [], ds = [];
    for (const e of E.list) {
      if (e.dead || exclude?.has(e) || e.proxy?.immune || e.under) continue;   // a boss that can't be hurt right now (or a bug under the floor) isn't worth a bubble
      const d = E.center(e, c).distanceTo(origin) - e.r;
      if (d <= range && (!aimed || !E.sees || E.sees(origin, e))) { es.push(e); ds.push(d); }
    }
    // nearest first, but an armoured bug (a curled millipede: hits do 75% less) only once nothing
    // unarmoured is in range — same rule as the tentacles (combat.js inReach)
    return es.map((e, i) => i).sort((a, b) => (es[a].armor ? 1 : 0) - (es[b].armor ? 1 : 0) || ds[a] - ds[b]).map((i) => es[i]);
  }

  // origin: where bubbles leave the bell. mods: the combined effects of your treasures (words.js)
  // paused: a polyp (rebirth) doesn't shoot; what's already flying carries on
  // attack: a jelly type's one attack (jelly-types.js jellyAttack: { kind, hit }), or null for
  // today's run (bubbles and every Element owned). Bubbles blow only for kind 'bubble'; an Element
  // kind fires only that Element, as the main attack (mainParams); 'tentacle' fires nothing here.
  update(dt, origin, stats, mods, paused = false, attack = null) {
    this.origin = origin;              // where the polyps (adornments.js) circle
    this._stats = stats;               // (a Light Beam pops with them: beam)
    const main = attack && EL[attack.kind] ? attack.kind : null;
    this.hit = attack?.hit ?? 1;
    this.main = main;
    this.mods = mods;
    if (this.next && main && !paused) this.looks.gather(main, origin, 1, stats.bubbleSize);   // Disco Bomb: the bell glows while the big one waits
    const ids = attack ? (main ? [main] : []) : [];
    if (this.windCharge && !ids.includes('wind')) this.cancelWind();
    if (paused) { this.cancelWind(); this.fly(dt, stats, mods); this.effects(dt, stats, mods); return; }
    // one blow at a time: a faster fire rate = a faster stream
    if (!attack || attack.kind === 'bubble') this.timer += dt * stats.fireRate;
    if (this.timer >= 1) {
      if (this.volley(origin, stats, mods)) { this.timer -= 1; this.onAttack?.(); }   // on-attack (run.js)
      else this.timer = 1;            // ready, waiting for something in range
      this.timer = Math.min(this.timer, 1);
    }
    // each element you own fires on its own timer, at its own rate (scaled by your Fire rate)
    for (const id of ids) {
      const P = this.mainParams(id, mods);
      let t = (this.elTimers[id] ??= Math.random() * 0.5) + dt * P.rate * stats.fireRate / BASE_FIRE_RATE;
      if (id === 'wind') {
        if (!this.windCharge && t >= 1 && this.inRange(origin, stats.range * P.range, undefined, true).length) {
          const duration = Math.min(P.windup, 0.65 * BASE_FIRE_RATE / (P.rate * stats.fireRate));
          this.windCharge = { t: 0, duration, stop: attackSfx.windCharge(duration) };
          t -= 1;
        }
        if (this.windCharge) {
          const charge = this.windCharge;
          charge.t += dt;
          const progress = Math.min(1, charge.t / charge.duration);
          this.looks.windGather(origin, progress, stats.bubbleSize);
          this.onWindCharge?.(progress);
          if (progress >= 1) {
            charge.stop?.(); this.windCharge = null;
            if (this.elementVolley(id, P, origin, stats, mods)) {
              this.onAttack?.();
              this.onWindRelease?.(); attackSfx.windLaunch(); juice.feel('hit');
              this.looks.windRelease(origin, stats.bubbleSize, this.list[this.list.length - 1]?.vel);
            } else t = 1;
          }
        }
      } else {
        // anticipation: energy gathers at the bell over the last fifth of its timer, while it has
        // something to shoot at (no added delay: the shot leaves when the timer would fire it anyway)
        if (t >= GATHER && this.inRange(origin, stats.range * P.range, undefined, true).length) this.looks.gather(id, origin, Math.min(1, (t - GATHER) / (1 - GATHER)), stats.bubbleSize);
        if (t >= 1) { if (this.elementVolley(id, P, origin, stats, mods)) { t -= 1; this.onAttack?.(); } else t = 1; }
      }
      this.elTimers[id] = Math.min(t, 1);
    }
    if (main && EL[main] && this.mainParams(main, mods).beam) {
      this.tickNodes(dt, origin, mods.prismNodes);   // (a run with none clears what was down)
      for (let i = this.queued.length - 1; i >= 0; i--) {   // Burst Ray's beams still to fire
        const Q = this.queued[i];
        if ((Q.t -= dt) > 0) continue;
        this.queued.splice(i, 1);
        this.elementVolley(Q.id, Q.P, origin, stats, mods);
      }
    }
    this.fly(dt, stats, mods);
    this.effects(dt, stats, mods);
  }


  // An Element as a jelly type's main attack: its numbers (with any upgrades), but fired at your
  // full Fire rate (rate = BASE_FIRE_RATE, so the timer runs at stats.fireRate) and hitting for
  // the type's hit= share of Attack damage in place of its own dmg. Kept until the mods change.
  mainParams(id, mods) {
    const M = this._main;
    if (M?.id === id && M.mods === mods && M.hit === this.hit) return M.P;
    const P = { ...(mods.element[id] || elementParams(id)), rate: BASE_FIRE_RATE, dmg: this.hit, main: true };   // main: its splash is the type's (glitterBurst)
    this._main = { id, mods, hit: this.hit, P };
    return P;
  }

  volley(origin, stats, mods) {
    this.mods = mods;   // blow reads shot-speed from it
    const near = this.inRange(origin, stats.range, undefined, true);
    if (!near.length) return false;
    const target = near[0];
    this.volleys++;
    const n = this.volleys;
    const B = mods.bubbles;
    const golden = B.golden && n % B.golden.every === 0 ? B.golden.mult : 0;   // golden: its damage multiplier
    const size = stats.bubbleSize, elems = [], tint = null;   // bubbles are plain: elements fire their own shots
    // `bubbles` of them side by side, across the line to the target, all leaving now
    const AD = mods.attackScale?.dmg ?? 1;   // attack-scale (Metronome, Sewing Machine): the attack's own damage
    const count = Math.max(1, Math.round(stats.bubbles)), dmg = stats.bubbleDamage * this.share(count, mods) * this.hit * AD;   // hit: a jelly type's (Normal's 1)
    const spread = (Math.random() - 0.5) * 0.12, gap = Math.max(0.014, RADIUS * size * 2.6);
    const dir = this.enemies.center(target).sub(origin).setY(0);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
    const across = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const pierce = B.pierce + Math.round(stats.pierce || 0);
    const big = this.nth(mods, n);   // nth-attack: this blow is a big one instead
    for (let k = 0; k < count; k++) {
      const off = across.clone().multiplyScalar((k - (count - 1) / 2) * gap);
      this.blow(origin.clone().add(off), target, big ? { size: size * big.size, dmg: dmg * big.dmg, golden, elems, tint, pierce: pierce + big.pierce, speed: big.speed, spread, off, big: true, ring: big.pierce > 1, main: true }   // ring: a big bubble that goes through bugs (Bubble Ring's pierce=99) is drawn as a moving ring
        : { size, dmg, golden, elems, tint, pierce, spread, off, main: true });
    }
    if (big?.pierce > 1 && !this.fx.low() && !juice.calm) {   // a shot that goes through every bug (Bubble Ring): a ring leaves the bell with it
      this.fx.ring(origin, this.ringCol.getHex(), this.drawn({ r: RADIUS * size * big.size, big: true }) * this.upLook.ringLaunch, this.upLook.ringLaunchLife, 'water');
    }
    // rear-shot (Bubble Wand): more straight out behind you, each at full damage
    for (let k = 0; k < (B.rear || 0); k++) this.blow(origin.clone(), null, { size, dmg: stats.bubbleDamage * this.hit * AD, golden, elems, tint, pierce, dir: dir.clone().negate(), spread: (k - (B.rear - 1) / 2) * 0.15 });
    // polyps (Man o' War): each blows one of the same at the enemy nearest it
    this.forPolyps(mods, origin, stats.range, (from, t, k) => this.blow(from, t, { size: size * 0.75, dmg: dmg * k, golden, elems, tint, pierce }));
    // Reed Stick: every 6th bubble is a giant, slow one
    const G = B.giant;
    if (G && n % G.every === 0) this.blow(origin, target, { size: size * G.size, dmg: stats.bubbleDamage * G.dmg * AD, golden, elems, tint, pierce: 1, speed: G.speed, big: true });
    this.onBlow?.();
    this.volleyTouch(origin, mods.attackScale);
    return true;
  }

  // wake-bubble: a bubble left floating at `at` for W.life s, popping for W.dmg times Attack damage on the first bug that touches it
  leaveBubble(at, stats, W) {
    this.blow(at, null, { size: stats.bubbleSize, dmg: stats.bubbleDamage * W.dmg * this.hit, pierce: 1, dir: _down, speed: 0.001, life: W.life, blast: W.reach, wake: true });
    attackSfx.blow();   // a bloop as it is left; the ring is the size it will burst to
    this.fx.ring(at, this.tint.wake.getHex(), W.reach, this.upLook.wakeRingLife, 'water');
  }

  // each of `n` Attacks side by side does this share of Attack damage (stats.js bubbleShare), the free
  // ones (Double Bubble: stat bubbles … no-penalty) not counted
  share(n, mods) { return bubbleShare(Math.max(1, n - mods.freeAttacks)); }

  // nth-attack (words.js): what the n-th attack becomes, the words of `kind` (big, a bubble's; bolt, a
  // lightning shot's) of every nth-attack it falls on multiplied together; null for an ordinary one
  nth(mods, n, kind = 'big') {
    let out = null;
    for (const N of mods.nth) {
      if (N.random ? Math.random() >= 1 / N.every : n % N.every !== 0) continue;
      for (const ef of N.effects) {
        if (ef.kind !== kind) continue;   // sweep is a lash's
        out ||= { dmg: 1, size: 1, speed: 1, pierce: 0, reach: 1 };
        out.dmg *= ef.dmg; out.size *= ef.size; out.speed *= ef.speed ?? 1; out.pierce += ef.pierce ?? 0; out.reach *= ef.reach ?? 1;
      }
    }
    return out;
  }

  // One shot of an element attack: `count` of its projectiles side by side (your extra Attacks
  // plus its own), at the nearest enemy in its range
  elementVolley(id, P, origin, stats, mods) {
    this.mods = mods;   // blow reads shot-speed from it
    const near = this.inRange(origin, stats.range * P.range, undefined, true);
    if (!near.length) return false;
    const target = P.farthest ? this.farthest(near) : near[0];   // Far Focus: a Light Beam's aims at the farthest
    const n = Math.max(1, Math.round(stats.bubbles)), count = n + Math.round(P.count);
    const AD = mods.attackScale?.dmg ?? 1;   // attack-scale (Metronome, Sewing Machine): the attack's own damage
    P = { ...P, lasting: mods.attackScale?.rate ?? 1 };   // and what its Burn, Poison and Frostbite multiply it by, so they follow damage a second, not the hit's size
    let each = stats.bubbleDamage * this.share(n, mods) * AD;
    const dir = this.enemies.center(target).sub(origin).setY(0);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
    const across = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), gap = Math.max(0.016, RADIUS * stats.bubbleSize * 3);
    const spread = (Math.random() - 0.5) * 0.12;
    // a lightning shot can be a big bolt (nth-attack) and can spend a charge (charged-shot): it arcs
    // harder, farther or to more bugs, or strikes everything round where it lands
    let ep = P, size = stats.bubbleSize, big = null, strike = null, speed = P.speed, charged = false;
    if (id === 'lightning') {
      big = this.nth(mods, ++this.bolts, 'bolt');
      const C = this.charge;
      if (big || C) {
        ep = { ...P, bolt: P.bolt * (big?.dmg ?? 1), chainRange: P.chainRange * (big?.reach ?? 1), chain: P.chain + (C?.chain ?? 0) };
        size *= big?.size ?? 1;
      }
      if (C) { if (C.strike) strike = { strike: C.strike, dmg: C.dmg }; this.charge = null; this.onCharged?.(C); }   // (a copy: run.js reuses C)
    } else if (P.main) {
      // a Light Beam can spend a charge (charged-shot: Steady Lens) and every Nth can be a burst (Burst Ray), not a burst's followers
      if (P.beam && !P.burstOf) {
        if (this.charge) { charged = true; this.onCharged?.(this.charge); this.charge = null; }
        if (P.burstEvery > 0 && ++this.beamVolleys % P.burstEvery === 0 && P.burst > 1) {
          const Q = { ...P, dmg: P.dmg * (P.burstDmg ?? 1), burstOf: true };
          each *= P.burstDmg ?? 1;
          for (let k = 1; k < P.burst; k++) this.queued.push({ t: k * (P.burstGap ?? 0.1), id, P: Q });
        }
      }
      // another main attack's big ones: nth-attack big (Party Popper) and next-attack (Disco Bomb)
      const N = this.nth(mods, ++this.volleys), X = this.next;
      if (N) { each *= N.dmg; size *= N.size; speed *= N.speed; big = N; }
      if (X) { each *= X.dmg; size *= X.size; if (X.width !== 1 && P.width) ep = { ...P, width: P.width * X.width }; this.next = null; big ||= X; }
    }
    const Gd = mods.bubbles.golden, golden = Gd && ++this.goldShots % Gd.every === 0 ? Gd.mult : 0;   // golden-bubble: every Nth Element volley too
    // a jelly type's main attack goes through its Pierce more bugs too (the Wind jelly's +1), and Bobby Pin's
    const pierce = 1 + P.pierce + (this.main ? Math.round(stats.pierce || 0) + mods.bubbles.pierce - 1 : 0);
    // an angle (Crosswind): the shots past the first fire off to the side, 1 angle left, 1 right, 2 left…, and fly straight
    const angle = P.angle > 0 ? P.angle * Math.PI / 180 : 0;
    for (let k = 0; k < count; k++) {
      if (angle && k > 0) {
        const turn = Math.ceil(k / 2) * angle * (k % 2 ? 1 : -1);
        this.shoot(origin.clone(), target, { size, dmg: each * P.dmg, pw: each * 4.5, elems: [id], tint: id, ep, pierce, speed, range: stats.range * P.range, spread: spread + turn, straight: true, big: !!big, strike, golden, charged, main: !!P.main });
        continue;
      }
      const off = across.clone().multiplyScalar((k - (count - 1) / 2) * (angle ? 0 : gap));
      this.shoot(origin.clone().add(off), target, { size, dmg: each * P.dmg, pw: each * 4.5, elems: [id], tint: id, ep, pierce, speed, range: stats.range * P.range, spread, off, big: !!big, strike, golden, charged, main: !!P.main });
    }
    // broadside (the Plunder Jelly's): every Nth volley of the main attack, one more shot per Epic or Legendary owned, fanned out
    const Bs = P.main && !P.burstOf && mods.broadside;
    if (Bs && ++this.broadsides % Bs.every === 0) {
      const n = Math.min(Bs.most, this.hoard?.() || 0), fan = Bs.spread * Math.PI / 180;
      for (let k = 0; k < n; k++) this.shoot(origin.clone(), target, { size, dmg: each * P.dmg, pw: each * 4.5, elems: [id], tint: id, ep, pierce, speed, range: stats.range * P.range, spread: spread + (n > 1 ? (k / (n - 1) - 0.5) * fan : fan / 2), straight: true, golden });
      if (n) this.onBroadside?.(n);
    }
    const rear = mods.bubbles.rear || 0;   // rear-shot (Bubble Wand): more straight out behind you, each at full damage
    for (let k = 0; k < rear; k++) this.shoot(origin.clone(), null, { size, dmg: stats.bubbleDamage * P.dmg * AD, pw: stats.bubbleDamage * 4.5 * AD, elems: [id], tint: id, ep, pierce, speed, range: stats.range * P.range, dir: dir.clone().negate(), spread: (k - (rear - 1) / 2) * 0.15, straight: true, golden, rear: true });
    this.forPolyps(mods, origin, stats.range * P.range, (from, t, k) => this.shoot(from, t, { size: stats.bubbleSize * 0.75, dmg: each * P.dmg * k, pw: each * 4.5 * k, elems: [id], tint: id, ep: P, pierce: 1 + P.pierce, speed: P.speed, range: stats.range * P.range }));
    if (P.beam && this.nodes.length) this.fromNodes({ size, dmg: each * P.dmg, pw: each * 4.5, elems: [id], tint: id, ep, pierce: 1, golden: 0 });   // light nodes fire too (prism-node)
    // release, on the frame the shots leave: the bell squeezes and a flash and launch sound in the
    // element's look (fire's own launch is per fireball, in blow; wind has its own windup and release)
    if (id !== 'wind') {
      this.onElementRelease?.(id);
      if (id !== 'fire') { this.looks.launch(id, origin, stats.bubbleSize); attackSfx.elementLaunch(id); }
    }
    this.volleyTouch(origin, mods.attackScale);
    return true;
  }

  // attack-scale's look on a volley's release: a Metronome's big slow shot is heavy (the bell recoils, a gold-white ring at the mouth),
  // a Sewing Machine's rapid one throws crisp sparks
  volleyTouch(origin, AS) {
    if (AS.rate < 0.75) {
      this.onRecoil?.(0.35);
      this.treasureLooks?.arc(origin, LOOK.num('metronome-ring', 0.04), LOOK.color('metronome-flash', '#fff6d0'), 0.2);
    } else if (AS.rate > 1.5 && !this.fx.low()) {
      const col = this._sewCol ||= new THREE.Color(LOOK.color('sewing-spark', '#e8fbff'));
      for (let i = 0; i < 3; i++) this.fx.glow.emit(_sewAt.copy(origin), col, 0.006, 0.002, 0.12, 0.95, _sewV.set((Math.random() - 0.5) * 0.12, 0.05 + Math.random() * 0.05, (Math.random() - 0.5) * 0.12));
    }
  }

  // Where polyp i of n circles (polyps word): around the bell, a little above it
  polypPos(i, n, origin, out = new THREE.Vector3()) {
    const a = this.clock * 1.8 + (i / n) * Math.PI * 2;
    return out.set(origin.x + Math.cos(a) * 0.055, origin.y + 0.012 + Math.sin(this.clock * 3 + i) * 0.004, origin.z + Math.sin(a) * 0.055);
  }
  // each polyp, with the enemy nearest it in `range` and its share of the damage
  forPolyps(mods, origin, range, shoot) {
    const Pl = mods.polyps;
    if (!Pl) return;
    for (let i = 0; i < Pl.count; i++) {
      const from = this.polypPos(i, Pl.count, origin), t = this.inRange(from, range, undefined, true)[0];
      if (t) shoot(from, t, Pl.dmg);
    }
  }

  // bubble-ring: `count` bubbles at once, evenly around you, flying straight out
  ring(origin, count, dmg, stats, mods) {
    const a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const a = a0 + (k / count) * Math.PI * 2;
      const dir=new THREE.Vector3(Math.cos(a),0,Math.sin(a));
      this.blow(origin, null, { size: stats.bubbleSize, dmg, pierce: mods.bubbles.pierce, dir });
      this.treasureLooks?.streak(origin,origin.clone().addScaledVector(dir,.035),this.treasureLooks.color,.0009,.16);
    }
    if (this.fx.wild) this.fx.wild.soap(origin, a0, count, SPEED, stats.range);
    else this.treasureLooks?.arc(origin,.035,this.treasureLooks.color,.22);
    attackSfx.gadgetBath();
    this.onBlow?.();
  }

  // A Jelly Mould's jelly (turrets.js) fires one shot of `kind` (the jelly type's own attack: 'bubble' or an
  // Element) from `origin` at the nearest bug in your Range, for `k` of your Attack damage: its Element's
  // starting numbers and none of your Treasures (fly hits it with PLAIN), but for attack-scale (Metronome, Sewing Machine:
  // `stats` and `k` carry it), never counted as one of your attacks.
  // The bug it aimed at, or null when nothing is in range.
  // `lasting`: attack-scale's Fire rate, as elementVolley's.
  // `prefer`: a bug it shoots first while it is in range (the Signalled one); `crit`: { chance, mult } its shots roll (turret-up)
  turretShot(origin, kind, stats, k, prefer = null, crit = null, lasting = 1) {
    const id = EL[kind] ? kind : null, P = id ? { ...elementParams(id), rate: BASE_FIRE_RATE, dmg: this.hit, main: true, lasting } : null;
    const range = stats.range * (P?.range ?? 1), near = this.inRange(origin, range, undefined, true), target = prefer && near.includes(prefer) ? prefer : near[0];
    if (!target) return null;
    const keep = this.mods; this.mods = PLAIN;   // blow reads shot-speed from it
    const each = stats.bubbleDamage * k, size = stats.bubbleSize;
    const b = id ? this.shoot(origin, target, { size, dmg: each * P.dmg, pw: each * 4.5, elems: [id], tint: id, ep: P, pierce: 1 + P.pierce, speed: P.speed, range, turret: true, crit })
      : this.blow(origin, target, { size, dmg: each * this.hit, pierce: 1 });
    this.mods = keep;
    b.turret = true; b.pushMul = 1; b.crit = crit;
    if (id === 'wind') attackSfx.windLaunch();
    else if (id && id !== 'fire') { this.looks.launch(id, origin, size * 0.6); attackSfx.elementLaunch(id); }
    else if (!id) attackSfx.blow();
    return target;
  }

  // An Element shot leaving `origin`: a projectile that flies (blow), or a Light Beam that lands at once (beam: the
  // Prism Jelly's, an Element whose numbers have beam=1)
  shoot(origin, target, o) { return o.ep?.beam ? this.beam(origin, target, o) : this.blow(origin, target, o); }

  // The Prism Jelly's Light Beam (docs/jelly-types/types/prism.md): no flight. A ray from `origin` at the target (or
  // along o.dir), out to its Range or the first wall, hits the bugs it passes through, nearest first, `o.pierce` of
  // them. Each hit is an ordinary hit (strike: Crits, Marks, statuses and every on-hit Treasure) for up to `ep.far`
  // more the further along its Range it lands. A Crit (not a ray's) splits into `ep.rays` rays fanned `ep.rayAngle`
  // degrees either side of the beam from that bug, each hitting the first other bug within `ep.rayReach` m for
  // `ep.rayDmg` of the hit. The last bug hit is where it pops (pop: the splash and on-pop Treasures). It returns a
  // shot's state (never in this.list: it is done once it returns), so callers can treat it like blow's.
  // Its Attack upgrades are more of its numbers (element-up "prism"): bounce (off a wall at the nearest bug within
  // bounceReach, bounceMore harder), killRays (a Crit kill bursts into that many rays all round), linger and
  // lingerDps (the beam hangs and hits bugs crossing it), dazzle and dazzleStun (a Crit Stuns bugs round the one hit);
  // a rear-shot beam (o.rear) is only the straight line back: no rays, kill rays or bounce; o.charged (charged-shot) and sureCrits (next-crits) make it a sure Crit, and charged goes through every bug, 2x wide
  beam(origin, target, o) {
    const E = this.enemies, ep = o.ep, c = this._c, mods = this.mods;
    const dir = o.dir ? o.dir.clone().normalize() : E.center(target).add(o.off || _zero).sub(origin).normalize();
    if (o.spread) dir.applyAxisAngle(_yAxis, o.spread);
    const range = o.range || BASE_STATS.range, size = o.size || 1;
    let len = range;
    const wall = this.world.cast(V3.copy(origin).addScaledVector(dir, this.grace), dir, range);   // walls from the edge of the jelly's body, as a shot's
    if (wall) len = Math.min(range, this.grace + wall.distance);
    const sure = !o.ray && !o.turret && (!!o.charged || (this.sureCrits > 0 && this.sureCrits-- > 0));
    const b = {
      m: { position: new THREE.Vector3().copy(origin), userData: {} }, vel: dir.clone().multiplyScalar(SPEED), target, r: RADIUS * size,
      dmg: o.dmg, pw: o.pw ?? o.dmg * 4.5, golden: o.golden, ep, range, pierce: o.charged ? 99 : o.pierce ?? 1, hit: new Set(o.skip || []), elems: new Set(o.elems || []), tint: o.tint,
      splashed: false, travel: 0, t: 0, big: !!o.big, child: false, strike: o.strike || null, off: null, done: false, free: 0, side: 0,
      turret: !!o.turret, crit: o.crit || null, relayed: null, split: !!o.split, small: false, pushMul: this.pushMul, speed: SPEED, beam: true, sure, ray: !!o.ray, main: !!o.main,
    };
    const skip = b.hit.size;   // (a split's or a ray's: the bugs already hit)
    // what it passes through: each bug whose ball the ray crosses, nearest first
    const along = [];
    for (const e of E.list) {
      if (e.dead || e.under || e.proxy?.immune || b.hit.has(e)) continue;
      const t = E.center(e, c).sub(origin).dot(dir), R = (e.hitR || e.r) + b.r * (o.charged ? 2 : 1);
      if (t < 0 || t > len + R) continue;
      if (c.lengthSq() - t * t <= R * R) along.push({ e, t });
    }
    along.sort((x, y) => x.t - y.t);
    const W = this.beamWidth * Math.sqrt(size) * (o.big ? 1.6 : 1) * (o.charged ? 2 : 1) * (o.ray ? LOOK.num('prism-ray-width', 0.65) : 1);
    const color = o.golden ? this.beams.colors.gold : o.ray ? this.beams.colors.edge : sure ? this.beams.colors.crit : this.beams.colors.beam;
    const ringR = LOOK.num('prism-ring-radius', 0.026) * Math.sqrt(size) * (o.charged ? 1.5 : 1);
    const sparkCols = [this.beams.colors.crit, this.beams.colors.beam, this.beams.colors.violet];
    let end = len, last = null, anyCrit = false;
    for (const { e, t } of along) {
      if (b.hit.size - skip - b.free >= b.pierce) break;
      const base = o.dmg * (1 + (ep.far || 0) * Math.min(1, Math.max(0, t / range)));   // further along its Range, harder
      b.dmg = base;
      b.m.position.copy(origin).addScaledVector(dir, t);
      b.hit.add(e);
      const crit = this.strike(b, e, mods);
      if (crit) anyCrit = true;
      last = e; end = t;
      if (crit && ep.dazzle > 0) this.dazzle(e, ep);
      if (crit && !o.ray && !o.rear && ep.rays > 0) this.refract(b, e, dir, base, o, Math.round(ep.rays));
      if (crit && !o.ray && !o.rear && e.dead && ep.killRays > 0) this.refract(b, e, dir, base, o, Math.round(ep.killRays), true);
      const hitAt = E.center(e, c);
      this.beams.star(hitAt, e.r * (crit ? 1.65 : 1.05), dir, crit ? this.beams.colors.crit : color);
      if (!o.ray) {
        this.beams.ring(hitAt, Math.max(ringR, e.r * (crit ? 1.85 : 1.3)), dir, crit ? this.beams.colors.crit : color);
        if (crit) this.beams.ring(hitAt, Math.max(ringR * 1.35, e.r * 2.3), dir, this.beams.colors.violet, this.beams.life * 0.95);
        this.fx.burst(hitAt, sparkCols, crit ? 7 : 4, Math.max(0.0022, e.r * 0.14), crit ? 0.55 : 0.36, e.pos.y);
      }
    }
    const spent = b.hit.size - skip - b.free >= b.pierce;
    // Backboard (bounce): it goes on past the bugs it hit to the wall behind; otherwise it ends at the last bug it could hit
    const bounce = !o.ray && !o.rear && (ep.bounce || 0) > (o.bounces || 0) && wall && wall.distance + this.grace < range;
    if (last && spent && !bounce) end = Math.min(end, len); else end = len;
    const to = V3.copy(origin).addScaledVector(dir, end).clone();
    const beamLife = !o.ray && ep.linger > 0 && last ? ep.linger : undefined;
    if (o.ray) this.beams.add(origin, to, W, color, beamLife);
    else {
      this.beams.addLayered(origin, to, W, anyCrit ? this.beams.colors.crit : color, beamLife, anyCrit || sure || o.charged);
      if (!o.bounces && !o.fromNode) {
        this.beams.ring(V3.copy(origin).addScaledVector(dir, 0.012), ringR * (anyCrit || sure || o.charged ? 1.35 : 1), dir, anyCrit || sure ? this.beams.colors.crit : color);
        if (!o.turret) this.onPrismFire?.(dir, anyCrit || sure || o.charged);
      }
    }
    if (!o.ray && ep.linger > 0 && last) this.ribbons.push({ a: origin.clone(), b: to.clone(), t: ep.linger, dps: o.dmg * (ep.lingerDps || 0), every: ep.lingerTick || 0.2, tick: 0, skip: new Set(b.hit), w: W * 2 });
    if (wall && end >= len - 1e-4 && len < range) {
      this.fx.glow.emit(to, EL.prism.glow, b.r * 2.8, b.r * 0.6, 0.14, 0.9);   // it lands on a wall: a crisp optical flare
      if (!o.ray) this.beams.ring(to, ringR * 1.1, dir, bounce ? this.beams.colors.violet : color, this.beams.life * 0.65);
      if (bounce) {
        const at = to.clone().addScaledVector(dir, -b.r * 2), next = this.inRange(at, ep.bounceReach ?? 0.25, b.hit)[0];
        if (next) {
          attackSfx.prismReflect(o.bounces || 0);
          this.beam(at, next, { ...o, dir: null, off: null, spread: 0, dmg: o.dmg * (1 + (ep.bounceMore || 0)), pw: (o.pw ?? o.dmg * 4.5) * (1 + (ep.bounceMore || 0)), bounces: (o.bounces || 0) + 1, skip: b.hit, range: (ep.bounceReach ?? 0.25) * 1.5, charged: false });
        }
      }
    }
    if (last && !o.ray) {   // (a ray only hits: no splash, nothing on a pop)
      b.dmg = o.dmg;
      b.m.position.copy(E.center(last, c));
      this.pop(b, last, this._stats || BASE_STATS, mods);
    }
    b.done = true;
    return b;
  }

  // a Crit Light Beam splits: `n` rays fanned either side of it from the bug it hit (beam); `round`: all the way round (killRays)
  refract(b, e, dir, base, o, n, round = false) {
    const ep = b.ep, flat = dir.clone().setY(0).normalize(), ang = (ep.rayAngle ?? 28) * Math.PI / 180;   // rays run level, on to the bugs on the same floor
    const from = this.enemies.center(e).addScaledVector(flat, round ? 0 : e.r);
    for (let k = 0; k < n; k++) {
      const side = k % 2 ? -1 : 1, step = Math.floor(k / 2) + 1;
      const turn = round ? (k + 0.5) / n * Math.PI * 2 : side * ang * step / Math.max(1, Math.ceil(n / 2));
      this.beam(from, null, { ...o, dir: flat.clone().applyAxisAngle(_yAxis, turn), dmg: base * ep.rayDmg, pw: (o.pw ?? o.dmg * 4.5) * ep.rayDmg, range: ep.rayReach, pierce: 1, ray: true, skip: b.hit, off: null, spread: 0, golden: 0, big: false, split: true, charged: false });
    }
    attackSfx.prismCrit();
  }

  // dazzle: a Crit's flash Stuns every bug within ep.dazzle of the one it hit (an Elite or the Boss: their own short stun, enemies.js)
  dazzle(e, ep) {
    const E = this.enemies, at = E.center(e).clone(), c = this._ic;
    this.fx.glow.emit(at, this.beams.colors.crit, ep.dazzle, ep.dazzle * 0.4, 0.12, 1.1);
    if (!juice.calm) this.fx.ring(at, EL.prism.color, ep.dazzle, 0.2, 'light');
    for (const n of E.list) if (!n.dead && E.center(n, c).distanceTo(at) < ep.dazzle + n.r) bus.emit('status_applied', { targetId: n.id, status: 'stun', duration: ep.dazzleStun ?? 0.8 });
    attackSfx.prismDazzle();
  }

  // Ribbon Beam (linger): each hanging beam hits every bug crossing it but the ones it hit, 5 times a second
  tickRibbons(dt) {
    const E = this.enemies, c = this._ic, ab = this._t;
    for (let i = this.ribbons.length - 1; i >= 0; i--) {
      const R = this.ribbons[i];
      R.t -= dt; R.tick -= dt;
      if (R.t <= 0) { this.ribbons[i] = this.ribbons[this.ribbons.length - 1]; this.ribbons.pop(); continue; }
      if (R.tick > 0) continue;
      R.tick = R.every;
      ab.copy(R.b).sub(R.a);
      const L2 = Math.max(1e-8, ab.lengthSq());
      for (const e of E.list) {
        if (e.dead || e.under || e.proxy?.immune || R.skip.has(e)) continue;
        E.center(e, c).sub(R.a);
        const u = Math.max(0, Math.min(1, c.dot(ab) / L2));
        if (c.addScaledVector(ab, -u).length() > e.r + R.w) continue;
        bus.emit('damage_taken', { targetId: e.id, amount: R.dps * R.every, color: EL.prism.text, source: 'ribbon', feedback: { soft: true, element: 'prism' } });
      }
    }
  }

  // light nodes (prism-node: Crystal Web, Afterimage): each kind sets one down where you are every `every` s you keep
  // moving, up to `most` of it at once; when you fire a Light Beam each fires one of its own at the nearest bug within
  // its range (a `once` node is then gone)
  tickNodes(dt, origin, kinds) {
    const L = this._lastAt, moved = !!L && (L.x - origin.x) ** 2 + (L.z - origin.z) ** 2 > 1e-8;   // across the floor (not the bell's bob)
    (this._lastAt ||= new THREE.Vector3()).copy(origin);
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      const N = kinds.find((K) => K.key === n.N.key);   // (fresh mods make fresh kinds: match by key)
      if ((n.t -= dt) <= 0 || !N) { this.beams.unnode(n.m); this.nodes.splice(i, 1); continue; }
      n.N = N;
      this.beams.spin(n.m, dt, n.t);
    }
    for (const N of kinds) {
      const t = (this.nodeT.get(N.key) || 0) + (moved ? dt : 0);
      this.nodeT.set(N.key, t);
      if (t < N.every) continue;
      this.nodeT.set(N.key, 0);
      const mine = this.nodes.filter((n) => n.N === N);
      if (mine.length >= N.most) { const old = mine[0]; this.beams.unnode(old.m); this.nodes.splice(this.nodes.indexOf(old), 1); }
      const at = origin.clone();
      this.nodes.push({ at, t: N.time, N, m: this.beams.node(at, !!N.once) });
      attackSfx.prismNode();
    }
  }
  fromNodes(o) {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i], N = n.N, t = this.inRange(n.at, N.range, undefined, true)[0];
      if (!t) continue;
      const aim = this.enemies.center(t, this._ic).sub(n.at).normalize();
      this.beams.kickNode(n.m, aim);
      this.beam(n.at, t, { ...o, dmg: o.dmg * N.dmg, pw: (o.pw ?? o.dmg * 4.5) * N.dmg, off: null, spread: 0, dir: null, range: N.range + 0.05, charged: false, fromNode: true });
      if (N.once) { this.beams.unnode(n.m); this.nodes.splice(i, 1); }
    }
  }

  // the farthest bug in range (Far Focus, ep.farthest): an Elite or the Boss first
  farthest(near) {
    const big = near.filter((e) => e.elite || e.proxy);
    return (big.length ? big : near.filter((e) => !e.armor).length ? near.filter((e) => !e.armor) : near).at(-1);
  }

  blow(origin, target, o) {
    const m = o.tint ? this.looks.get(o.tint === 'fire' && this.looks.isBlue(o.ep) ? 'fireBlue' : o.tint) : this.mesh(o.golden ? this.tint.gold : o.wake ? this.tint.wake : this.tint.plain);   // a golden Element shot keeps its look, with a gold glow
    m.position.copy(origin);
    const dir = o.dir ? o.dir.clone().normalize() : this.enemies.center(target).add(o.off || _zero).sub(origin).normalize();
    if (o.spread) dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), o.spread);
    const b = this.statePool.pop() || {};
    const hit = b.hit || new Set(), elems = b.elems || new Set();
    for (const el of o.elems || []) elems.add(el);
    b.m = m; b.target = target; b.r = RADIUS * o.size; b.dmg = o.dmg; b.pw = o.pw ?? o.dmg * 4.5;
    b.golden = o.golden; b.ep = o.ep || null; b.range = o.range || 0; b.pierce = o.pierce; b.main = !!o.main;   // main: one of the volley's own shots (not a polyp's, a split, a rear or broadside shot…): focus-ramp counts its first hit
    b.hit = hit; b.splashed = false; b.procced = false; b.travel = 0; b.t = 0; b.big = !!o.big; b.child = !!o.child;
    b.wake = !!o.wake; b.ringShot = !!o.ring; b.homingT = 0; b.ringT = 0;   // looks only: a Wake Bubble's mine look, a Bubble Ring's ripples, a homing bubble's wake
    b.wobble = Math.random() * 6; b.strike = o.strike || null; b.elems = elems; b.tint = o.tint;
    b.off = o.off || null;               // its place beside the others in its blow: it aims that far to the side of the target
    b.done = false; b.rebound = undefined; b.returning = false; b.life = o.life || 0; b.blast = o.blast || 0;   // life: s a bubble that hangs in the air lasts (wake-bubble)
    b.seeking = false; b.seekT = 0; b.bounces = 0; b.free = false;
    b.split = false; b.splitDone = false; b.small = false; b.turret = false; b.crit = null; b.relayed = null;
    b.shell = false; b.quiet = false; b.delay = 0;       // its film tears open after it pops (startShell)
    b.sq = this.spring.stretch; b.sv = 0; b.pdOk = false; b.pd ||= new THREE.Vector3();   // its flight stretch and spring, and the way it last flew
    b.echoTrailT = 0; b.weebyT = 0; b.fireWeight = 0; b.stopFireAudio = null;
    // a wind blade (bubble-looks.js) hits across its whole arc: this far to each side of its middle
    b.side = o.tint === 'wind' ? b.r * 1.3 * WIND_ARC : 0;
    b.speed = SPEED * (o.speed || 1) * (this.mods?.bubbles.speed || 1);   // shot-speed (Drinking Straw)
    b.vel = dir.multiplyScalar(b.speed);
    b.homing = !o.straight;              // a shot fired off to the side flies straight on
    b.pushMul = this.pushMul;            // glide: how far this gust pushes (its own, from the moment it was blown)
    m.scale.setScalar(0.001);
    this.list.push(b);
    if(!o.tint&&(o.golden||o.big)){
      attackSfx.gadgetBubble(o.big?'giant':'gold');
    }
    if (o.tint === 'fire') {
      b.fireWeight = Math.min(1.6, Math.sqrt(o.size) * (1 + Math.max(0, (o.ep?.burn ?? 1) - 1) * 0.2 + Math.min(3, o.ep?.count ?? 0) * 0.12));
      this.looks.fireLaunch(origin, b.r, this.looks.isBlue(o.ep)); b.stopFireAudio = attackSfx.fireLaunch(b.fireWeight);
    }
    return b;
  }

  fly(dt, stats, mods) {
    this.clock += dt;
    if (!juice.calm) this.mat.uniforms.uTime.value += dt;   // the film's bands drift (held still in Reduce effects)
    this.looks.frame();
    this.beams.update(dt);
    if (this.shells.length) this.tickShells(dt);
    const E = this.enemies, c = this._c;
    const maxTravel = stats.range * 1.4;
    for (const b of this.list) {
      const M = b.turret ? PLAIN : mods;   // a Jelly Mould's jelly's shot: none of your Treasures (turretShot)
      this.mods = M;
      if (b.done) continue;   // popped already:
      b.t += dt;
      if (b.life && b.t > b.life) { this.end(b, stats, M); continue; }
      if (b.rebound === undefined) b.rebound = !!M.rebound && !b.tint;
      if (b.rebound && b.returning && this.origin) {
        const d = c.copy(this.origin).sub(b.m.position), distance = d.length();
        if (distance < b.r + b.speed * dt) { this.fx.puff(b.m.position, this.friendly, b.r, 0.15); b.done = true; continue; }
        b.vel.copy(d).setLength(b.speed);
      }
      // steer gently toward the target while it lives, until the bubble has hit it (a piercing
      // bubble then flies straight on instead of turning back to it). Once it reaches its aim point
      // or flies past it, it stops steering and carries straight on: an outside bubble aims to the
      // side of the target, and circling back to that point it used to slow to a stop and hang
      // there for good. Steering only turns it: it keeps its speed.
      if (b.homing && b.target && !b.target.dead && !b.hit.has(b.target)) {
        E.center(b.target, c);
        if (b.off) c.add(b.off);                                       // side by side: keep its lane
        const to = c.sub(b.m.position), d = to.length();
        if (d < b.r * 2 || to.dot(b.vel) <= 0) b.homing = false;
        else b.vel.lerp(to.multiplyScalar(b.speed / d), 1 - Math.exp(-3 * dt)).setLength(b.speed);
      }
      if (M.homing && !b.returning) this.seek(b, M.homing, dt);
      const step = b.vel.length() * dt;
      // walls only count once the bubble has left the jelly's own body: blown from the top of the
      // bell while you're pressed under or against something, it would otherwise pop at once
      const wall = b.travel > this.grace && this.world.cast(b.m.position, this._dir.copy(b.vel).normalize(), step + b.r);
      if (wall || (b.travel > this.grace && this.blocked(b.m.position, this._dir, step + b.r, b.r))) {
        if (wall?.normal && !b.tint && (b.bounces || 0) < M.ricochet) this.ricochet(b, wall);   // rebound walls-only: off the wall, flying on (before Rebound turns it home)
        else if (b.rebound && !b.returning) { this.turn(b); continue; }
        else { this.pop(b, null, stats, M); continue; }
      }
      b.m.position.addScaledVector(b.vel, dt);
      if (M.wobble) this.wobble(b, M.wobble, dt);
      b.m.position.y += Math.sin(b.t * 9 + b.wobble) * 0.004 * dt * 10;
      b.travel += step;
      if (M.turretRelay && !b.turret && !b.relayed) this.relay(b, M.turretRelay);
      if (b.relayed && b.m.userData.look) this.fx.glow.hold(b.m.position, EL[b.relayed].glow, b.r * 4, 0.4);   // it carries the Element's glow
      if (M.swat) E.swatShots(b.m.position, b.r + M.swat.reach);   // Badminton Racket: knocks a bug's Shot back
      if(b.child&&this.treasureLooks&&(b.echoTrailT=(b.echoTrailT??0)-dt)<=0){
        b.echoTrailT=LOOK.num('gadget-echo-trail-gap',.055);
        if(!this.treasureLooks.quiet)this.treasureLooks.streak(b.m.position.clone().addScaledVector(b.vel,-.045),b.m.position,this.treasureLooks.disco,.0008,.14);
      }
      if (b.m.userData.look) { this.looks.update(b, dt, this.clock); if (b.golden) this.fx.glow.hold(b.m.position, GOLD, b.r * 5, 0.55); }   // an element projectile: its own look and particles
      else {
        // friendly fire glows cool (vfx.js): a soft halo in the bubble's colour, never an enemy's
        const R = this.drawn(b);   // its drawn radius
        if (b.wake) this.wakeCue(b, R);
        else if (b.ringShot) { this.fx.glow.hold(b.m.position, this.ringCol, R * this.halo * this.upLook.ringGlow, 0.4); this.ringTrail(b, R, dt); }
        else if (M.travelBoost && !b.golden && !this.buffTint) this.weebyGlow(b, R, M.travelBoost, dt);
        else this.fx.glow.hold(b.m.position, b.golden ? GOLD : this.buffTint || this.friendly, R * this.halo * (this.buffTint ? 1.25 : 1), b.golden ? Math.max(0.45, this.haloLight) : this.haloLight);   // buffTint: a live buff's colour (buff-looks.js)
        if (b.seeking && !b.wake) this.homingTrail(b, dt);   // only while it is steering (a hanging Wake Bubble never flies)
        if (juice.calm) b.m.scale.setScalar(R);   // Reduce effects: it just appears at its size
        else this.shape(b, R, dt);
      }
      // touching an enemy?
      for (const e of E.list) {
        if (b.rebound && b.hit.size >= b.pierce) break;
        if (e.dead || e.under || b.hit.has(e)) continue;   // (a bug under the floor: shots fly over its mound)
        if (this.touches(b, E.center(e, c), e.hitR || e.r)) {   // hitR: a millipede's ball
          b.hit.add(e);
          const chilled = b.ep?.chillPierce && e.chillT > 0;   // Icicle Lance: a shard flies through a bug that was already Chilled
          this.strike(b, e, M);
          if (chilled) b.free = (b.free || 0) + 1;
          if (b.ep?.grow) b.r *= 1 + b.ep.grow;                // Snowball
          if (b.rebound) { this.pop(b, e, stats, M, true); b.splitDone = true; continue; }   // (Popcorn: a rebounding bubble splits at its first hit only, not every hit of both legs)
          if (b.hit.size - (b.free || 0) >= b.pierce) { this.pop(b, e, stats, M); break; }
          if (b.hit.size === 1) { this.splash(b); this.procs(b, M); b.procced = true; }   // a piercing shot splashes, arcs and snaps static where it first hits, then flies on
          if (b.hit.size === 1 && M.split && !b.split) { this.split(b, M.split); b.splitDone = true; }   // …and splits there too (Popcorn): it would not split at all if it ends short of its last bug
        }
      }
      const reach = b.range ? b.range * 1.4 : maxTravel;
      if (!b.done && b.rebound && !b.returning && b.travel > reach) this.turn(b);
      if (!b.done && (b.rebound ? b.t > reach / b.speed * 3 + 1 : b.travel > reach || b.t > reach / b.speed + 0.5)) this.end(b, stats, M);
    }
    this.mods = mods;
    this.looks.tickBolts(dt);
    this.looks.endFrame();
    const done = this.list.filter((b) => b.done);
    done.forEach((b) => this.release(b));
    if (done.length) this.list = this.list.filter((b) => !b.done);
  }

  // a Wake Bubble hangs there glowing in its own tint, pulsing; in its last wakeBlink s the film and glow blink faster (Reduce
  // effects: a steady fade instead), so the player sees it is about to go. Low graphics keep all of this (it is the readable part)
  wakeCue(b, R) {
    const L = this.upLook, left = Math.max(0, b.life - b.t), blinking = left < L.wakeBlink;
    const s = juice.calm ? 0.5 : 0.5 + 0.5 * Math.sin(b.t * (blinking ? L.wakeBlinkRate : L.wakePulse));
    b.m.userData.opacity = blinking ? L.wakeDim + (1 - L.wakeDim) * (juice.calm ? left / L.wakeBlink : s) : 1;
    this.fx.glow.hold(b.m.position, this.tint.wake, R * this.halo * L.wakeGlow, 0.55 + 0.4 * s);
  }

  // a Bubble Ring's trail: a ripple on the water every ringGap s (decorative: not on Low or in Reduce effects)
  ringTrail(b, R, dt) {
    if (this.fx.low() || juice.calm || (b.ringT -= dt) > 0) return;
    b.ringT = this.upLook.ringGap;
    // fx.ring's pool is shared with hostile floor Warnings: ripples are decoration, so leave it room
    let alive = 0; for (const r of this.fx.rings) if (r.alive) alive++;
    if (alive > LOOK.num('bubble-ring-trail-most', 6)) return;
    this.fx.ring(b.m.position, this.ringCol.getHex(), R * this.upLook.ringTrail, this.upLook.ringTrailLife, 'water');
  }

  // a homing bubble that is steering toward a bug (b.seeking) draws a thin streak behind it, so the curve shows
  homingTrail(b, dt) {
    const L = this.treasureLooks;
    if (!L || L.quiet || this.fx.low() || (b.homingT -= dt) > 0) return;
    b.homingT = this.upLook.homingGap;
    L.streak(_hs.copy(b.m.position).addScaledVector(b.vel, -this.upLook.homingLen), b.m.position, this.homingCol, this.upLook.homingWidth, this.upLook.homingLife);
  }

  // a plain bubble's drawn radius: --bubble-draw x its hit size, but no more than --bubble-draw-cap (Big Bubble's
  // giant Attack size would fill a phone's screen) and never less than its real hit size
  drawn(b) { return Math.max(b.r, Math.min(b.big ? this.drawCapBig : this.drawCap, b.r * (b.big ? this.drawBig : this.draw))); }

  // travel-boost (Weeby): the further it has flown, the harder it hits, so its halo brightens toward white and grows,
  // and once well charged it sheds a sparkle behind it now and then
  weebyGlow(b, R, T, dt) {
    const W = this.weeby, k = Math.min(1, T.step * ((b.returning ? b.outTravel : b.travel) || 0) / T.per / W.full);
    this.fx.glow.hold(b.m.position, W.mix.copy(this.friendly).lerp(W.col, k), R * this.halo * (1 + W.grow * k), this.haloLight + 0.4 * k);   // (hold copies the colour)
    if (k * W.full >= W.sparkAt && !this.fx.low() && !juice.calm && (b.weebyT = (b.weebyT ?? 0) - dt) <= 0) {
      b.weebyT = W.sparkGap;
      this.fx.glow.emit(this._wb.copy(b.m.position).addScaledVector(b.vel, -0.02), W.col, R * 0.5, 0, 0.18, 0.8);
    }
  }

  // how big a bubble is `t` seconds after it left the bell: swells out, overshoots, settles (1 once done)
  swell(t) {
    const L = this.launch;
    if (t < L.time) return L.over * Math.sin(t / L.time * Math.PI / 2);
    if (t >= L.time + L.settle) return 1;
    const u = (t - L.time) / L.settle;
    return 1 + (L.over - 1) * (1 - u * u * (3 - 2 * u));
  }

  // its drawn shape in flight: it faces the way it flies, stretched along that by a damped spring (squashed across, same
  // volume) that starts stretched at the bell and gets a kick from a turn; the real position and hit size never change
  shape(b, R, dt) {
    const S = this.spring, len = b.vel.length(), s = this.swell(b.t);
    if (len > 1e-6) {
      _fd.copy(b.vel).divideScalar(len);
      if (b.pdOk) {   // a turn since last frame (homing, ricochet, rebound) rings the spring; steady steering is under turnMin
        const turned = Math.acos(Math.max(-1, Math.min(1, _fd.dot(b.pd))));
        if (turned > S.turnMin) b.sv += S.turn * S.w * Math.min(turned, 1.5) / 1.5;
      }
      b.pd.copy(_fd); b.pdOk = true;
      b.m.quaternion.setFromUnitVectors(_zAxis, _fd);
    }
    const h = Math.min(dt, 1 / 30);
    b.sv += (-S.w * S.w * b.sq - 2 * S.zeta * S.w * b.sv) * h;
    b.sq = Math.max(-0.25, Math.min(0.35, b.sq + b.sv * h));
    const along = 1 + b.sq, across = 1 / Math.sqrt(along);
    b.m.scale.set(R * s * across, R * s * across, R * s * along);
  }

  // a popped bubble's shell stays a moment: its film tears open from the front (userData.extra 0..1, bubble-film.js) and it swells a little.
  // `delay`: Pop Chain's ripple, the seconds its picture waits (its puff and pop sound too); `quiet`: a miss, a thinner shell
  startShell(m, delay = 0, quiet = false, r = 0) {
    const S = this.shellPool.pop() || {};
    S.m = m; S.t = -delay; S.late = delay > 0; S.r = r; S.x = m.scale.x; S.y = m.scale.y; S.z = m.scale.z;
    S.op = quiet ? this.shellLook.miss : 1;
    m.userData.opacity = S.op; m.userData.extra = 0;
    this.shells.push(S);
  }

  tickShells(dt) {
    const L = this.shellLook;
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const S = this.shells[i], m = S.m, was = S.t;
      S.t += dt;
      if (S.late && was < 0 && S.t >= 0) { this.fx.puff(m.position, m.userData.color === this.tint.gold ? 0xffe8a0 : 0xdff4ff, S.r * 2.2, 0.25, LOOK.num('bubble-pop-puff', 0.2)); attackSfx.pop(false); }   // the ripple's turn: the same mostly clear puff as a hit's
      if (S.t < 0) continue;
      const u = Math.min(1, S.t / L.time);
      if (juice.calm) m.userData.opacity = S.op * (1 - u);   // Reduce effects: a quick fade, no tearing motion
      else { const g = 1 + L.grow * u; m.userData.extra = u; m.scale.set(S.x * g, S.y * g, S.z * g); }
      if (u >= 1) {
        m.visible = false; m.userData.extra = 0;
        this.pool.push(m); this.shellPool.push(S);
        this.shells[i] = this.shells[this.shells.length - 1]; this.shells.pop();
      }
    }
  }

  turn(b) {
    b.returning = true; b.homing = false; b.hit.clear();
    b.outTravel = b.travel;   // travel-boost (Weeby) counts the way out only
    b.vel.negate();
    attackSfx.rebound();
  }

  // wobble: a sideways swing off its line, the slope of a sine so the path is `width` m either side
  wobble(b, W, dt) {
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if (sp < 1e-6) return;
    const k = Math.cos(b.t * W.rate + b.wobble) * W.width * W.rate * dt / sp;
    b.m.position.x -= b.vel.z * k; b.m.position.z += b.vel.x * k;
  }

  // homing: every 0.1 s it picks the nearest bug it hasn't hit within `reach`, and turns toward it
  // at up to `turn` radians a second (keeping its speed)
  seek(b, H, dt) {
    if ((b.seekT = (b.seekT ?? 0) - dt) <= 0) { b.seekT = 0.1; b.seeking = this.nearest(b.m.position, H.reach, b.hit); }
    const e = b.seeking;
    if (!e || e.dead || b.hit.has(e)) { b.seeking = null; return; }
    const to = this.enemies.center(e, this._s).sub(b.m.position), ang = b.vel.angleTo(to);
    if (ang < 1e-3) return;
    b.vel.lerp(to.setLength(b.speed), Math.min(1, H.turn * dt / ang)).setLength(b.speed);
  }

  // the nearest bug within `reach` of a point (edge to edge) that isn't in `exclude`
  nearest(at, reach, exclude) {
    const E = this.enemies, c = this._ic;
    let best = null, bd = reach;
    for (const e of E.list) {
      if (e.dead || exclude.has(e) || e.proxy?.immune || e.under) continue;
      const d = E.center(e, c).distanceTo(at) - e.r;
      if (d <= bd) { bd = d; best = e; }
    }
    return best;
  }

  // rebound walls-only: it glances off the wall and flies on with what is left of its Range
  ricochet(b, wall) {
    const n = wall.normal;
    if (n.dot(b.vel) > 0) n.negate();
    b.vel.reflect(n);
    b.m.position.addScaledVector(n, b.r);   // off the wall, so the next look along its way is clear of it
    b.homing = false; b.seeking = null; b.bounces = (b.bounces || 0) + 1;
    this.fx.puff(wall.point, this.friendly, b.r * 1.6, 0.15);
    attackSfx.pop(false, false, soundOf(wall.mesh), b.r);
  }

  // a bubble that ran out of Range or time: it pops
  end(b, stats, mods) {
    this.pop(b, null, stats, mods);
  }

  // Something that isn't the room's but stops bubbles all the same: a boss's body that can't be
  // hurt, whatever has a blocks(pos, dir, len, r)
  blocked(pos, dir, len, r) {
    for (const e of this.enemies.list) if (!e.dead && e.proxy?.blocks?.(pos, dir, len, r)) return true;
    return false;
  }

  // A plain bubble is a ball; a wind blade hits across b.side on either side of its middle.
  touches(b, c, er) {
    const p = b.m.position;
    if (!b.side) return c.distanceTo(p) < er + b.r;
    const d = this._t.copy(c).sub(p), v = b.vel, s = v.length();
    const along = (d.x * v.x + d.y * v.y + d.z * v.z) / s;
    const across = Math.sqrt(Math.max(0, d.lengthSq() - along * along));
    return Math.abs(along) < er + b.r && across < er + b.side;
  }

  // mark-on-hit (Sticky Note): a hit of kind H (mods.hits) leaves its Mark, just before its damage
  mark(e, H) { if (H?.mark) bus.emit('status_applied', { targetId: e.id, status: 'mark', duration: H.mark, more: H.markMore }); }

  // damage one enemy
  strike(b, e, mods) {
    if(!b.tint&&b.pierce>1){
      const L=this.treasureLooks,at=this.enemies.center(e);
      L?.streak(at.clone().addScaledVector(b.vel,-.025),at.clone().addScaledVector(b.vel,.025),L.silver,.001,.16,'needle');
      attackSfx.gadgetBubble('pierce');
    }
    const H = mods.hits.bubbles, C = b.crit || H.crit;   // b.crit: a little jelly's own (turret-up crit=)
    let dmg = b.dmg * (b.golden || 1), color = b.golden ? '#ffd23a' : '#bfe8ff', crit = false;
    if (b.ep?.falloff > 0 && b.hit.size > 3) dmg *= (1 - Math.min(0.9, b.ep.falloff)) ** (b.hit.size - 3);   // Gale: past the 3 a Wind jelly's gust hits anyway, each takes less
    if (b.turret && this.signalled?.e === e) dmg *= 1 + this.signalled.more;   // a little jelly's shot on the Signalled bug
    if ((!b.ray && C && Math.random() < C.chance) || b.sure) {   // b.sure: a Light Beam that is a Crit for sure (beam); a Crit's ray never Crits
      dmg *= (C?.mult ?? 2) + (mods.critBonus || 0); color = '#e6fbff';
      crit = true;
      this.fx.crit(this.enemies.center(e), e.r); attackSfx.crit();
      if (mods.critBonus > 0) bus.emit('crit_bonus', { pos: this.enemies.center(e), r: e.r });   // crit-damage (Laser Pointer): a laser glint on the target
      if (H.pin) bus.emit('status_applied', { targetId: e.id, status: 'pin', duration: H.pin });   // pin-on-crit
    }
    let bonus = 0;
    if (mods.focusRamp) bonus += this.ramp(e, mods.focusRamp, b.main && !b.returning && b.hit.size <= 1);
    if (mods.travelBoost) {   // travel-boost (Weeby); a long hit lands with a glint and a thud
      const far = (b.returning ? b.outTravel : b.travel) || 0;   // (a Rebound bubble's way back adds nothing)
      bonus += mods.travelBoost.step * far / mods.travelBoost.per;
      if (far >= this.weeby.popAt) { this.treasureLooks?.contact(this.enemies.center(e, this._wb), this.weeby.col, Math.max(0.014, e.r * 0.8)); attackSfx.bonusThud(); }
    }
    let lucky = null;
    if (mods.rollDamage && !b.turret && b.ep?.main) {   // roll-damage (Cursed Doubloon): your own main attack's hits roll high or low
      lucky = Math.random() < mods.rollDamage.chance;
      dmg *= lucky ? mods.rollDamage.high : mods.rollDamage.low;
      if (!crit) color = lucky ? EL.plunder.text : '#8fa6a0';
      attackSfx.plunderRoll?.(lucky);
    }
    this.mark(e, H);
    const el = b.elems, c = this.enemies.center(e), dir = b.vel.clone().setY(0).normalize();
    if (el.has('signal') && !b.turret && b.ep?.signal) this.signal(e, b.ep);   // the Summoner's own shot (never a little jelly's) Signals what it hits
    const slide = mods.slideOnHit.find((S) => this.enemies.statuses[S.status](e));   // Avalanche: a hit on a bug that has the status sends it sliding
    if (el.has('fire')) {
      const was = this.burning.get(e)?.t > 0;
      this.ignite(e, b.pw, b.ep);
      if (was && mods.refreshAll.includes('burning')) this.refreshBurns(e);   // refresh-all (Flare Up)
      if (!was) this.enemies.freshBurn = e;   // this hit lit it: status-damage doesn't count it as a hit on a Burning bug
      b.stopFireAudio?.();
      this.looks.fireHit(c, b.r, b.vel, this.fx.showcase ? this.enemies.floorBelow(c, c.y - e.r) : undefined, this.looks.isBlue(b.ep));
      heardAt(c, () => attackSfx.fire(b.fireWeight));
    }
    if (el.has('ice')) {   // (an Elite or Boss takes only the light Chill: enemies.js; Permafrost never Freezes it)
      this.fx.puff(c, 0xdff8ff, e.r * 1.6, 0.4);
      const t = b.ep?.chill ?? 2;
      if (e.slowT > 0) dmg *= b.ep?.slowedMul ?? 1;      // Freezer Burn rewards follow-up hits
      const was = e.chillT > 0;
      bus.emit('status_applied', { targetId: e.id, status: 'chill', duration: t });
      if (b.ep?.chillSpread) for (const n of this.inRange(c, b.ep.chillSpread, new Set([e]))) {   // Hoarfrost
        bus.emit('status_applied', { targetId: n.id, status: 'chill', duration: t });
        this.fx.puff(this.enemies.center(n, this._t), 0xdff8ff, n.r * 1.2, 0.3);
      }
      if (b.ep?.frostbite) { const had = this.frostbitten.get(e); this.frostbitten.set(e, { dps: Math.max(dmg * b.ep.frostbite * (b.ep.lasting ?? 1), had?.t > 0 ? had.dps : 0), t: Math.max(t + 0.01, had?.t ?? 0), tick: had?.tick ?? 0.5 }); }   // Frostbite (a re-hit keeps the beat running, and the stronger share)
      const F = e.proxy ? null : mods.chillFreeze;                         // Permafrost: hits in a row on a Chilled bug freeze it
      if (F) {
        e.chillHits = (was ? e.chillHits || 0 : 0) + 1;
        if (e.chillHits >= F.hits) {
          e.chillHits = 0;
          bus.emit('status_applied', { targetId: e.id, status: 'freeze', duration: F.time });
          bus.emit('enemy_frozen', { targetId: e.id, pos: c.clone(), r: e.r });
        }
      }
    }
    if (el.has('wind') && !e.proxy) {
      heardAt(c, () => attackSfx.wind());
      // the gust buffets it: air streaming past, a little whirlwind round it, dust blown off its feet
      const W = this.fx.wind;
      W.streaks(c, dir, 5, 1.1, e.r * 3.5);
      W.swirl(c.clone().setY(c.y - e.r * 0.7), e.r * 1.6);
      if (!e.T.fly) W.debris(c.clone().setY(e.pos.y + 0.002), dir, 5, 0.3, e.pos.y);
    }
    if (b.tint && color === '#bfe8ff') color = el.has('fire') && this.looks.isBlue(b.ep) ? this.looks.fireBlue.text : EL[b.tint].text;   // Blue Flame: blue numbers
    // a shove in the direction the bubble was going: the harder the hit, the further
    if (!e.T.fly && !el.has('wind')) bus.emit('knockback', { targetId: e.id, dir, force: knockFor(dmg * (this.enemies.statusMore(e, b.tint || 'bubble') + bonus)) });   // status-damage lands harder, shoves further
    bus.emit('damage_taken', { targetId: e.id, amount: dmg, color, source: b.turret ? 'turret' : 'bubble', sound: el.has('fire') ? 'fireball' : undefined, feedback: { crit, element: b.tint, dir, golden: !!b.golden, lucky: lucky === true, dull: lucky === false, ...(bonus ? { bonus } : {}) } });
    this.enemies.freshBurn = null;
    if (mods.trap && !e.dead && !e.proxy && Math.random() < mods.trap.chance) this.trapBug(e, mods.trap.time);   // trap-on-hit
    if (slide && !e.dead && !e.proxy) this.slide(e, dir, slide);
    if (el.has('wind') && !e.proxy && !e.dead) bus.emit('knockback', {
      targetId: e.id, dir, force: (0.07 * (b.ep?.push ?? 1) + (!e.T.fly ? knockFor(dmg) : 0)) * (b.pushMul || 1),
      collisionDamage: dmg * (b.ep?.collision ?? 1), pushHits: mods.pushedHits ? dmg : 0,
    });
    return crit;
  }

  // The Summoner Jelly's Signal: one bug at a time. A hit on another bug moves it there, a hit on the same bug
  // starts its time again; the lock-on chime only when it moves
  signal(e, ep) {
    const S = this.signalled, fresh = S?.e !== e;
    this.signalled = { e, t: ep.signal, more: ep.signalMore ?? 0, pulse: fresh ? 0 : S.pulse };
    if (fresh) attackSfx.signalMark();
  }
  // its look while it holds: a cool glow round the bug and a ring pulsing out from it (still in Reduce effects)
  signalTick(dt) {
    const S = this.signalled;
    if (!S) return;
    if (S.e.dead || (S.t -= dt) <= 0) { this.signalled = null; return; }
    const E = this.enemies, L = this.signalLook, c = E.center(S.e, this._c), r = S.e.r;
    this.fx.glow.hold(c, L.color, r * L.ring, 0.3);
    if ((S.pulse -= dt) <= 0) {
      S.pulse = L.every;
      if (!juice.calm) this.fx.ring(V3.set(c.x, S.e.T?.fly ? c.y - r : S.e.pos.y + 0.003, c.z), L.color.getHex(), r * L.ring, L.every * 0.9, 'light');
    }
  }

  // turret-relay: a shot of yours passing a little jelly that fires an Element takes it once: that Element's
  // numbers and on-hit (Burn, Chill, arcs, Poison, shove, splash) on top of its own, and `R.dmg` more damage
  relay(b, R) {
    const p = b.m.position;
    for (const T of this.turrets?.list || []) {
      if (!T.element || T.health <= 0 || T.center.distanceTo(p) > R.radius + b.r) continue;
      b.relayed = T.element;
      b.dmg *= 1 + R.dmg; b.pw *= 1 + R.dmg;
      b.elems.add(T.element);
      b.ep = { ...b.ep, ...elementParams(T.element), signal: b.ep?.signal, signalMore: b.ep?.signalMore, main: false };
      this.looks.launch(T.element, p, 0.8);
      attackSfx.elementLaunch(T.element);
      return;
    }
  }

  // focus-ramp: how much more this hit does, by how many hits in a row the same bug has had before it
  ramp(e, F, counts = true) {
    if (!counts) return 0;   // only a main shot's first hit counts: an extra one (pierce, a split, a polyp, a ray) neither adds nor resets, and gets no bonus
    const n = this.focusOn === e ? this.focusN : 0;
    this.focusOn = e; this.focusN = n + 1;
    const more = Math.min(F.most, F.step * n);
    bus.emit('focus_ramp', { target: e, hits: n + 1, max: more >= F.most - 1e-6 });   // the Dartboard's sight (buff-looks.js)
    return more;
  }

  // trap-on-hit: a bubble round the bug that holds it still for `time` s, then bursts (a second trap on
  // it only restarts the time)
  trapBug(e, time) {
    bus.emit('status_applied', { targetId: e.id, status: 'trap', duration: time });
    const had = this.traps.find((T) => T.e === e);
    if (had) { had.t = time; return; }
    this.traps.push({ e, m: this.mesh(this.tint.plain, this.trapOpacity), t: time, age: 0 });
    attackSfx.pop(true);
  }

  freeTrap(T, burst = false) {   // a burst trap's shell tears open like a popped bubble
    if (burst) this.startShell(T.m);
    else { T.m.visible = false; this.pool.push(T.m); }
    T.m = null;
  }

  // each trap bubble rides its bug, bobbing; it bursts when the time is up or the bug dies
  tickTraps(dt) {
    const E = this.enemies, c = this._c;
    for (const T of this.traps) {
      T.t -= dt; T.age += dt;
      const e = T.e;
      E.center(e, c);
      if (e.dead || T.t <= 0) {
        this.fx.burst(c, ['#dff4ff', '#9fd8ff', '#ffffff'], 8, e.r * 0.4, 0.3, c.y - e.r);
        this.fx.puff(c, 0xdff4ff, e.r * 2.2, 0.25, LOOK.num('bubble-pop-puff', 0.2) * 1.5);
        attackSfx.pop(false);
        this.freeTrap(T, true);
        continue;
      }
      const grow = (juice.calm ? 1 : this.swell(T.age)) * e.r * 1.4, W = juice.calm ? 0 : this.shellLook.wobble, a = T.age * 7;
      T.m.position.copy(c).y += e.r * 0.15 + Math.sin(T.age * 4) * e.r * 0.08;
      T.m.scale.set(grow * (1 + Math.sin(a) * W), grow * (1 + Math.sin(a + 2.1) * W), grow * (1 + Math.sin(a + 4.2) * W));   // the shell wobbles round the bug
    }
    this.traps = this.traps.filter((T) => T.m);
  }

  // slide-on-hit: the bug is shoved `distance` along the hit; whatever it slides into is Chilled
  slide(e, dir, S) {
    const E = this.enemies, from = e.pos.clone();
    E.push(e, dir, S.distance);
    const to = e.pos, seg = to.clone().sub(from).setY(0), len2 = seg.lengthSq();
    this.fx.ice.bloom(from, e.r * 3, 0.5);
    attackSfx.iceShatter(false);
    if (len2 < 1e-10) return;
    for (const n of E.list) {
      if (n === e || n.dead || n.proxy || Math.abs(n.pos.y - e.pos.y) > e.r + n.r) continue;
      const u = Math.max(0, Math.min(1, ((n.pos.x - from.x) * seg.x + (n.pos.z - from.z) * seg.z) / len2));
      if (Math.hypot(n.pos.x - (from.x + seg.x * u), n.pos.z - (from.z + seg.z * u)) > n.r + e.r) continue;
      bus.emit('status_applied', { targetId: n.id, status: 'chill', duration: S.chill });
      this.fx.puff(E.center(n), 0xdff8ff, n.r * 1.6, 0.4);
    }
  }

  // refresh-all: every Burn back to its full time, a flare on each one but the bug just hit
  refreshBurns(hit) {
    const c = this._t;
    let others = 0;
    for (const [e, f] of this.burning) {
      if (e.dead || f.t <= 0) continue;
      f.t = Math.max(f.t, f.ep?.burnTime ?? 3);
      if (e === hit) continue;
      // each one flares up: a burst of flame round it and a tall lick off its top
      const blue = this.looks.isBlue(f.ep);
      this.enemies.center(e, c);
      this.looks.fireLaunch(c, e.r * LOOK.num('fire-flare-size', 1.1), blue);
      this.looks.fireBurn(c.setY(c.y + e.r * 0.5), e.r * LOOK.num('fire-flare-lick', 1.4), { blue, stacks: f.n });
      others++;
    }
    if (others) attackSfx.fireFlare(0.85);
  }

  // Burning enemies, lightning arcs and acid puddles
  effects(dt, stats, mods) {
    const E = this.enemies, c = this._c;
    if (this.signalled) this.signalTick(dt);
    if (this.ribbons.length) this.tickRibbons(dt);
    if (this.traps.length) this.tickTraps(dt);
    for (const [e, f] of this.frostbitten) {   // Frostbite: a Chilled bug takes a share of the hit that chilled it, every half second
      if (e.dead) { this.frostbitten.delete(e); continue; }
      if ((f.tick -= dt) <= 0) { f.tick = 0.5; bus.emit('damage_taken', { targetId: e.id, amount: f.dps * 0.5, color: '#bff4ff', source: 'ice', feedback: { tick: true } }); }
      if ((f.t -= dt) <= 0) this.frostbitten.delete(e);
    }
    const R = mods?.burnRamp, rich = !this.fx.low();
    for (const [e, f] of this.burning) {
      const blue = this.looks.isBlue(f.ep);
      if (e.dead) {
        // burning things that die set their neighbors alight
        this.burning.delete(e);
        if (f.t > 0 && !e.fireDeathSilent) {
          this.looks.fireDeath(E.center(e, c), e.r, blue);
          attackSfx.fireDeath(true);
        }
        if (!e.proxy) this.spreadFire(e, f, blue);
        continue;
      }
      f.t -= dt;
      f.age += dt;
      f.tick = (f.tick || 0) - dt;
      f.flame = (f.flame || 0) - dt;
      // burn-ramp (Stoke): how far up it this Burn is (0-1) shows as a bigger, hotter flame, and one flare when it tops out
      const ramp = R ? 1 + Math.min(R.most, R.step * f.age) : 1, rampK = R ? (ramp - 1) / R.most : 0;
      if (rampK >= 0.999 && !f.stoked) { f.stoked = true; this.looks.fireLaunch(E.center(e, c), e.r * 0.9, blue); }
      if (f.flame <= 0) {                 // licking flames: more Burn stacks, faster and bigger (Slow Burn)
        f.flame = this.looks.fire.burnInterval / Math.sqrt(f.n);
        E.center(e, c);
        this.looks.fireBurn(c.add(this._t.set(0, e.r * 0.4, 0)), e.r, { blue, stacks: f.n, ramp: rampK });
      }
      // each Burn stack past the first: an ember circling the bug, so 3 (ready for Inferno) reads at a glance
      if (f.n > 1 && rich && !juice.calm) this.stackEmbers(e, f, blue);
      if (f.tick <= 0) {
        // each stack burns; Burn damage (stat) and burn-ramp (how long it has burned) on top
        f.tick = 0.5; attackSfx.fireBurn();
        bus.emit('damage_taken', { targetId: e.id, amount: f.dps * f.n * (stats?.burnDamage ?? 1) * ramp * 0.5, color: blue ? this.looks.fireBlue.text : '#ffa65a', source: 'fire', feedback: { dot: true } });
      }
      if (f.t <= 0) this.burning.delete(e);
    }
    if (this.fx.showcase) this.looks.burnShow(this.burning, E, this.clock);   // (the pick screen's stage: real flames on a burning bug)
    this.poisonTick(dt, mods);
    if (this.gilded.length) this.gildTick(dt);
    for (const p of this.puddles) {
      p.t -= dt;
      // it splats in (overshooting, then settling), then for its last 0.6 s shrinks, darkens and dries up
      const age = p.life - p.t, U = p.m.material.uniforms, spread = age < 0.25 ? Math.sin(Math.min(1, age / 0.18) * Math.PI / 2) * (1 + 0.15 * Math.sin(Math.min(1, age / 0.25) * Math.PI)) : 1;
      p.m.scale.set(p.r * Math.max(0.05, spread), p.r, p.r * Math.max(0.05, spread));   // (its heights stay: it lies on the ground)
      U.uTime.value += dt;
      U.uDry.value = Math.max(0, 1 - p.t / 0.6);
      U.uFade.value = Math.min(1, age * 8, p.t * 2.5);
      p.tick -= dt;
      this.looks.puddleLive(p.m.position, p.r * spread, dt, 1 - U.uDry.value * 0.8);   // blisters popping, fumes rising
      if (p.tick <= 0) {
        p.tick = 0.5;
        for (const e of E.list) {
          if (e.dead) continue;
          E.center(e, c);
          if (Math.hypot(c.x - p.m.position.x, c.z - p.m.position.z) < p.r + e.r && Math.abs(c.y - e.r - p.m.position.y) < e.r + 0.03) {
            if (!e.proxy) bus.emit('status_applied', { targetId: e.id, status: 'mark', duration: 0.6, more: 0.3 });   // softened: +30% damage from everything
            bus.emit('damage_taken', { targetId: e.id, amount: p.dmg * 0.5, color: '#8affc0', source: 'acid', feedback: { dot: true } });
            this.looks.acidBite(this._t.copy(c).setY(c.y - e.r * 0.6), e.r); attackSfx.acidSizzle();
          }
        }
      }
      if (p.t <= 0) { this.scene.remove(p.m); this.puddlePool.push(p.m); }
    }
    this.puddles = this.puddles.filter((p) => p.t > 0);
  }

  // a bug that died Burning sets the bugs within its Burn's spread alight (more: spreadMore). Its reach shows: a
  // ring out to it when the spread is raised (Wildfire) or it lit anything, and a streak of flame to each bug it lit
  spreadFire(e, f, blue) {
    const E = this.enemies, c = E.center(e, this._c), reach = f.ep?.spread ?? 0.06, F = this.looks.firePalette(blue);
    let lit = 0;
    for (const n of this.inRange(c, reach)) {
      if (this.burning.has(n)) continue;
      this.ignite(n, f.pw, f.ep, f.ep?.spreadMore ?? 1);
      E.center(n, this._t);
      if (!juice.calm && !this.fx.low()) this.treasureLooks?.streak(c, this._t, F.flame, LOOK.num('fire-spread-streak', 0.0018), LOOK.num('fire-spread-streak-life', 0.16));
      this.looks.fireLaunch(this._t, n.r * 0.6, blue);
      lit++;
    }
    if (!juice.calm && (lit || reach > ELEMENT_BASE.fire.spread * 1.1)) this.fx.ring(this._s.set(c.x, E.floorBelow(c, c.y - e.r) + 0.003, c.z), F.edge.getHex(), reach, LOOK.num('fire-spread-ring-life', 0.26), 'fire');
  }

  // Slow Burn's stacks: f.n - 1 embers circling a burning bug at its middle, bigger and brighter at 3
  stackEmbers(e, f, blue) {
    const c = this.enemies.center(e, this._s), F = this.looks.firePalette(blue), spin = juice.calm ? 0 : this.clock * LOOK.num('fire-stack-spin', 4);
    const most = Math.max(2, f.most ?? Math.round(f.ep?.burnStacks ?? 1)), full = f.n >= most, size = LOOK.num('fire-stack-ember', 0.0045) * (full ? LOOK.num('fire-stack-full', 1.5) : 1), orbit = LOOK.num('fire-stack-orbit', 1.25);
    for (let k = 1; k < f.n; k++) {
      const a = spin + k * Math.PI * 2 / (f.n - 1);
      this._t.set(c.x + Math.cos(a) * e.r * orbit, c.y + e.r * 0.2, c.z + Math.sin(a) * e.r * orbit);
      this.fx.glow.hold(this._t, full ? F.core : F.ember, size, 1);
      this.fx.glow.hold(this._t, F.flame, size * (full ? 3 : 2), full ? 0.6 : 0.4);
    }
  }

  // Poisoned bugs: each stack ticks every 0.5 s; they bubble and drip green while it lasts. On the same
  // 0.5 s beat, percent-dot (Waste Away) and spread-in-range (Contagion)
  poisonTick(dt, mods) {
    const E = this.enemies, c = this._c, every = this.looks.pz.every;
    for (const [e, f] of this.poisoned) {
      if (e.dead || (f.t -= dt) <= 0) { this.poisoned.delete(e); continue; }
      f.age += dt;
      if ((f.tick -= dt) <= 0) {
        f.tick = 0.5; attackSfx.acidSizzle();
        bus.emit('damage_taken', { targetId: e.id, amount: f.dps * f.n * 0.5, color: '#9dffc8', source: 'poison', feedback: { dot: true } });
      }
      if ((f.drip -= dt) <= 0) { f.drip = every / Math.sqrt(f.n); E.center(e, c); this.looks.poisoned(c, e.r, e.T?.fly ? c.y - e.r * 4 : e.pos.y); }
    }
    if ((this.dotT -= dt) > 0) return;
    this.dotT = 0.5;
    for (const D of mods?.percentDots || []) for (const e of E.list) {
      if (e.dead || (e.proxy && e.boss && !D.boss) || !E.statuses[D.status](e)) continue;
      const max = e.proxy ? e.proxy.maxHp : e.maxHp;
      if (max > 0) bus.emit('damage_taken', { targetId: e.id, amount: max * D.share * 0.5, color: '#9dffc8', source: 'poison', feedback: { dot: true } });
    }
    for (const S of mods?.spreadInRange || []) {
      const fresh = [];
      for (const [e, f] of this.poisoned) {
        const at = E.center(e, this._t);
        for (const n of E.list) if (!n.dead && n !== e && !this.poisoned.has(n) && !fresh.includes(n) && E.center(n, c).distanceTo(at) - e.r - n.r < S.radius) fresh.push(n, f);
      }
      for (let i = 0; i < fresh.length; i += 2) { this.poison(fresh[i], fresh[i + 1].pw, fresh[i + 1].ep); this.looks.poisonBurst(E.center(fresh[i], c), fresh[i].r * 1.4); }
    }
  }

  // set an enemy burning: pw the power it was lit with, ep the fire attack's numbers. A re-hit
  // restarts the time and, up to ep.burnStacks, adds a stack (each burns as hard); age is how
  // long it has kept burning (burn-ramp), from when it was first lit. A re-hit keeps the stronger
  // Burn, stack cap and time, so a weaker one (a polyp's, a little jelly's) never waters yours down
  // over: stacks past the limit this one may add (landing-burn); the limit for other hits stays
  ignite(e, pw, ep = null, more = 1, over = 0) {
    const had = this.burning.get(e), lit = had?.t > 0;
    let dps = pw * ELEMENT.burn * (ep?.burn ?? 1) * (ep?.lasting ?? 1) * more, t = ep?.burnTime ?? 3, most = Math.max(1, Math.round(ep?.burnStacks ?? 1));
    if (lit) { most = Math.max(most, had.most ?? 1); t = Math.max(t, had.t); if (had.dps > dps) ({ dps, pw, ep } = had); }
    this.burning.set(e, { t, dps, pw, ep, most, tick: had?.tick ?? 0.25, flame: 0, n: lit ? Math.max(had.n, Math.min(most + over, had.n + 1)) : 1, age: lit ? had.age : 0, stoked: lit && had.stoked });
  }

  // spread-statuses (Domino): `to` takes `from`'s Burn, Poison and Frostbite as they stand (stacks, power, time left);
  // true if it had any
  copyStatuses(from, to) {
    let any = false;
    for (const M of [this.burning, this.poisoned, this.frostbitten]) {
      const S = M.get(from);
      if (!(S?.t > 0)) continue;
      const had = M.get(to);
      M.set(to, { ...S, tick: had?.tick ?? S.tick, n: Math.max(S.n ?? 0, had?.n ?? 0) || undefined, t: Math.max(S.t, had?.t ?? 0) });
      any = true;
    }
    return any;
  }

  // a charged lightning shot lands: a ring out to `S.strike` and a bolt to every bug inside it
  // (except `skip`), `S.dmg` times the shot's damage each; H, golden: what an arc carries (procs)
  strikeAround(p, S, dmg, skip, H, golden) {
    const E = this.enemies, c = this._c;
    this.fx.ring(V3.set(p.x, E.floorBelow(p, p.y - 0.03), p.z), STRIKE, S.strike, 0.35, 'bolt');
    juice.feel('hit-big'); attackSfx.lightningBig(true);
    let k = 0;
    for (const e of this.inRange(p, S.strike, skip)) {
      this.zap(p, E.center(e, c), k++);
      this.mark(e, H);
      bus.emit('damage_taken', { targetId: e.id, amount: dmg * S.dmg, color: '#fff27a', source: 'lightning', feedback: { golden } });
    }
  }

  // a bolt jumping from one thing to the next (a chain's k-th jump: each one higher-pitched; its sound `delay` s later)
  zap(from, to, k = 0, delay = 0) {
    this.looks.strike(from, to);
    heardAt(to, () => attackSfx.chainZap(k, delay));
    this.fx.puff(to, 0xfff6a0, 0.012, 0.15);
  }

  // splash: a share of the damage to everything close by (Glitter: twice as wide, harder). Once a
  // bubble: where it pops, or where a piercing one first hits
  // wide: a multiple of the usual radius (big-splash); flat: every bug takes this many times the bubble's damage in place of the usual share
  splash(b, wide = 1, flat = 0) {
    b.splashed = true;
    if (b.blast) { wide = b.blast / (SPLASH * (b.r / RADIUS)); flat = 1; }   // wake-bubble: a fixed-size splash for the whole hit
    const BS = !b.tint && !flat && this.mods?.bigSplash;   // big-splash (Big Finish): a wider splash for the whole hit
    if (BS) { wide *= BS.reach / SPLASH; flat = BS.dmg; }
    if (b.elems.has('poison')) { this.poisonBurst(b); return; }
    const p = b.m.position, glitter = b.elems.has('glitter');
    const splash = SPLASH * (b.r / RADIUS) * (glitter ? b.ep?.width ?? 2.2 : 1) * wide, E = this.enemies, c = this._c;
    if (glitter && b.ep?.main) { this.glitterBurst(b, splash); return; }
    let kills = 0, caught = 0;
    if (glitter) {
      // the bomb goes off: real glitter flakes thrown out to the splash's edge, fluttering down and
      // lying on the floor glinting, a bright pop at its heart and a second, wider ring of sparkle
      const floor = this.enemies.floorBelow(p, p.y - 0.03);
      this.fx.glitter.burst(p, Math.round(LOOK.num('glitter-burst-flakes', 46) * Math.min(2, splash / 0.05)), splash, floor);
      this.looks.glitterPop(p, splash);
      juice.feel('hit-big');
    }
    this.fx.ring(p.clone().setY(p.y - b.r), glitter ? 0xff9ae8 : b.tint ? EL[b.tint].color : b.wake ? this.tint.wake.getHex() : 0xbfe8ff, splash, 0.22, glitter ? 'light' : 'water');
    for (const e of E.list) {
      if (e.dead || b.hit.has(e)) continue;
      if (E.center(e, c).distanceTo(p) >= splash + e.r) continue;
      if (glitter) this.looks.glittered(E.center(e, c), e.r);                                                               // sparkles stuck on everything it hits
      if (glitter && b.ep?.slow) bus.emit('status_applied', { targetId: e.id, status: 'slow', duration: b.ep.slow });          // Glitter Glue
      if (b.ep?.frost && !e.proxy) bus.emit('status_applied', { targetId: e.id, status: 'chill', duration: b.ep.chill });     // Snow Globe
      bus.emit('damage_taken', { targetId: e.id, amount: glitter ? b.pw * ELEMENT.glitter * (b.ep?.splash ?? 1) : b.dmg * (flat || (b.big ? 0.8 : 0.4)), color: glitter ? '#ffb0f0' : '#bfe8ff', source: 'splash', feedback: { element: b.tint, golden: !!b.golden } });
      if (e.dead) kills++;
      caught++;
    }
    if (BS && caught) this.finishLook(b, p, splash);
    if (kills) bus.emit('splash_kill', { pos: p, kills });   // stack-buff's splash-kill
  }

  // Big Finish reached another bug: a bright inner ring, a ring of droplets thrown to its edge and a sparkle, so the whole-hit splash
  // out-punches a plain one (the droplets are decorative: not on Low or in Reduce effects)
  finishLook(b, p, splash) {
    const L = this.upLook;
    this.fx.ring(_fp.copy(p).setY(p.y - b.r), this.finishCol.getHex(), splash * L.finishInner, L.finishLife, 'water');
    if (!this.fx.low() && !juice.calm) this.dropletRing(b, p, splash * L.finishDrops, true);
    attackSfx.bigFinish();
  }

  // the Poison blob bursts: a sphere round where it popped (flying bugs too) that does no damage but
  // gives every bug in it, the one it hit too, a Poison stack
  poisonBurst(b) {
    const p = b.m.position, E = this.enemies, c = this._c, r = SPLASH * (b.r / RADIUS) * (b.ep?.width ?? 1);
    this.poisonPw = b.pw * (b.ep?.lasting ?? 1);   // what a stack from Toxic Cloud or Burst Sac is worth: the blob's own (its share with more Attacks)
    this.looks.poisonBurst(p, r);
    E.swatShots(p, r);   // Badminton Racket
    for (const e of E.list) {
      if (e.dead || E.center(e, c).distanceTo(p) >= r + e.r) continue;
      this.poison(e, b.pw, b.ep);
    }
  }

  // The Glitter jelly's bomb going off (types on): a ball of sparkle exactly the size of the hit (a
  // sphere: flying bugs inside are hit too), the bomb's flakes and pop, 40% of the bomb's power to
  // every other bug inside. Its Attack upgrades hook in here: crit by="splash" (Lucky Sparkle),
  // random-status (Rainbow), gild (Midas Touch), splash-reflect (Mirror Glitter), splash-shots and
  // echo-bubble from="splash" (Star Burst, Prism), and the big-splash / wish count.
  glitterBurst(b, r) {
    const p = b.m.position, E = this.enemies, c = this._c, M = this.mods, H = M?.hits.splash;
    const C = H?.crit, crit = !!C && Math.random() < C.chance;
    const R = M?.randomStatus, roll = R ? R.statuses[(Math.random() * R.statuses.length) | 0] : null;
    const floor = E.floorBelow(p, p.y - 0.03);
    this.looks.sparkleCloud(p, r, floor, roll ? STATUS_TINT[roll] : null, crit);
    this.looks.glitterPop(p, r);
    E.swatShots(p, r);   // Badminton Racket
    if (crit) { this.fx.crit(p, Math.min(0.02, r * 0.3)); attackSfx.crit(); }
    else juice.feel('hit-big');
    const amount = b.pw * ELEMENT.glitter * (b.ep?.splash ?? 1) * (crit ? C.mult + (M.critBonus || 0) : 1);
    const inside = [];
    let kills = 0, struck = 0;
    for (const e of E.list) {
      if (e.dead || E.center(e, c).distanceTo(p) >= r + e.r) continue;
      inside.push(e);
      if (roll) this.colour(e, roll, R.time, b);
      if (b.hit.has(e)) continue;                                          // the bug the bomb hit took the hit itself
      this.looks.glittered(c, e.r);
      if (b.ep?.slow) bus.emit('status_applied', { targetId: e.id, status: 'slow', duration: b.ep.slow });
      if (crit && H.pin) bus.emit('status_applied', { targetId: e.id, status: 'pin', duration: H.pin });   // pin-on-crit (Thumbtack)
      this.mark(e, H);
      bus.emit('damage_taken', { targetId: e.id, amount, color: crit ? '#e6fbff' : '#ffb0f0', source: 'splash', feedback: { element: 'glitter', crit, golden: !!b.golden, sameRoll: struck++ > 0 } });   // sameRoll: the splash rolled one Crit, so "on a Crit" (run.js) counts its first bug only
      if (e.dead) kills++;
      else if (M?.gild && !b.small && !e.proxy && !this.gilded.some((g) => g.e === e) && Math.random() < M.gild.chance) this.gild(e, M.gild, b);
    }
    if (kills) bus.emit('splash_kill', { pos: p, kills });   // stack-buff's splash-kill, wish
    // splash-shots (Star Burst: one at each bug inside) and echo-bubble from="splash" (Prism: the nearest)
    for (const S of M?.splashShots || []) {
      if (S.min && inside.length < S.min) continue;
      const to = S.min ? inside.filter((e) => !e.dead) : this.inRange(p, 0.2);
      for (const e of to.slice(0, S.count || to.length)) {
        const k = this.blow(p, e, { size: b.r / RADIUS * 0.5, dmg: b.dmg * S.dmg, golden: b.golden, pierce: 1, speed: 1.6 });
        k.child = true; k.splashed = true;   // a little shot: its own pop, no splash of its own
      }
      if (to.length) attackSfx.gadgetEcho();
    }
    // splash-reflect (Mirror Glitter): the burst reaches a wall, so it goes off again, thrown back off it
    if (M?.splashReflect && !b.mirrored) {
      let best = null;
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2, d = this._dir.set(Math.cos(a), 0, Math.sin(a)), h = this.world.cast(p, d, r);
        if (h && (!best || h.distance < best.distance)) best = { distance: h.distance, dir: d.clone() };
      }
      if (best) {
        const m = { position: p.clone().addScaledVector(best.dir, best.distance - r) };
        this.glitterBurst({ ...b, m, hit: new Set([...b.hit, ...inside]), mirrored: true }, r);
      }
    }
  }

  // random-status (Rainbow): one bug the burst reached gets the bomb's colour
  colour(e, status, time, b) {
    if (status === 'burning') { this.ignite(e, b.pw, { burnTime: time, lasting: b.ep?.lasting }); return; }
    bus.emit('status_applied', { targetId: e.id, status: status === 'chilled' ? 'chill' : status === 'stunned' ? 'stun' : 'slow', duration: time });
  }

  // gild (Midas Touch): the bug turns to gold, held still, then bursts into small bombs
  gild(e, G, b) {
    this.gilded.push({ e, t: G.time, bombs: G.bombs, b: { r: b.r * 0.6, dmg: b.dmg * 0.5, pw: b.pw * 0.5, ep: b.ep, golden: b.golden } });
    bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: G.time });
    attackSfx.gadgetBubble('gold');
  }
  gildTick(dt) {
    const E = this.enemies, c = this._c;
    for (const g of this.gilded) {
      const at = E.center(g.e, c);
      if (!g.e.dead && (g.t -= dt) > 0) { this.fx.glow.hold(at, GOLD, g.e.r * 3.2, 0.75 + Math.sin(this.clock * 12) * 0.15); if (Math.random() < dt * 12) this.looks.glittered(at, g.e.r); continue; }
      g.t = 0;
      // it bursts: a gold flash, and small bombs at the bugs nearest it
      this.fx.impact(at, GOLD, g.e.r * 2.5, 14);
      const from = at.clone(), B = g.b;
      for (const e of this.inRange(from, 0.2, new Set([g.e])).slice(0, g.bombs)) {
        this.blow(from, e, { size: B.r / RADIUS, dmg: B.dmg, pw: B.pw, golden: B.golden, elems: ['glitter'], tint: 'glitter', ep: B.ep, pierce: 1, speed: B.ep?.speed, range: 0.2 }).small = true;   // a gold bomb never gilds again
      }
      attackSfx.elementLaunch('glitter');
    }
    this.gilded = this.gilded.filter((g) => g.t > 0);
  }

  // splash (Confetti Pop): a glitter burst at `at` for `k` times the attack's usual damage
  confetti(at, k, stats, mods) {
    const P = this.mainParams('glitter', mods), n = Math.max(1, Math.round(stats.bubbles)), each = stats.bubbleDamage * bubbleShare(n) * k;
    const b = { m: { position: at.clone() }, r: RADIUS * stats.bubbleSize, dmg: each * P.dmg, pw: each * 4.5, ep: P, elems: new Set(['glitter']), hit: new Set() };
    this.glitterBurst(b, SPLASH * stats.bubbleSize * (P.width ?? 2.2));
  }

  // give a bug `n` Poison stacks (up to ep.poisonStacks; each new one restarts the time). pw: the power it was
  // given with (Attack damage x 4.5), ep: the Poison attack's numbers. Like a Burn, a re-hit keeps the
  // stronger Poison, stack cap and time
  poison(e, pw, ep = null, n = 1) {
    const had = this.poisoned.get(e), live = had?.t > 0;
    let dps = pw * ELEMENT.poison * (ep?.poison ?? 1) * (ep?.lasting ?? 1), t = ep?.poisonTime ?? 5, most = Math.max(1, Math.round(ep?.poisonStacks ?? 5));
    if (live) { most = Math.max(most, had.most ?? 1); t = Math.max(t, had.t); if (had.dps > dps) ({ dps, pw, ep } = had); }
    this.poisoned.set(e, { t, n: Math.min(most, (live ? had.n : 0) + n), dps, pw, ep, most, tick: had?.tick ?? 0.25, drip: had?.drip ?? 0, age: live ? had.age : 0 });
  }

  // Poison Rain (the blob word): `count` of your Poison blobs fall from above on as many bugs within `range` of you
  rain(origin, count, range, stats, mods) {
    const P = this.mainParams('poison', mods), n = Math.max(1, Math.round(stats.bubbles)), each = stats.bubbleDamage * this.share(n, mods);
    const bugs = this.inRange(origin, range, undefined, true).slice(0, count);
    for (const e of bugs) {
      // from 10 cm above it, or under the furniture over it (a blob starting inside it would pop on it unburst)
      const c = this.enemies.center(e), hit = this.world.cast(c, _upDir, _up.y), r = RADIUS * stats.bubbleSize;
      const at = c.clone().setY(c.y + (hit ? Math.max(r * 2, hit.distance - r * 2) : _up.y));
      this.blow(at, e, { size: stats.bubbleSize, dmg: each * P.dmg, pw: each * 4.5, elems: ['poison'], tint: 'poison', ep: P, pierce: 1, speed: P.speed, range: 0.3 });
    }
    if (bugs.length) { this.looks.launch('poison', origin, stats.bubbleSize); attackSfx.elementLaunch('poison'); this.onElementRelease?.('poison'); }
    return bugs.length;
  }

  // split-on-hit: a shot that hit splits into smaller ones fanned out ahead, missing the bug it hit
  split(b, S) {
    const dir = this._dir.copy(b.vel).normalize(), rad = S.angle * Math.PI / 180, ways = [];
    for (let k = 0; k < S.count; k++) {
      const a = S.count > 1 ? (k / (S.count - 1) - 0.5) * rad : 0;
      const half = this.shoot(b.m.position, null, { size: b.r / RADIUS * 0.75, dmg: b.dmg * S.dmg, pw: b.pw, golden: b.golden, elems: [...b.elems], tint: b.tint, ep: b.ep, pierce: 1, speed: b.speed / SPEED, range: b.range, dir: dir.clone().applyAxisAngle(_yAxis, a), split: true, skip: b.hit });   // (a beam's halves land at once: split and skip say so first)
      half.split = true; half.homing = false; ways.push(half.vel.clone().normalize());
      for (const e of b.hit) half.hit.add(e);
      half.pierce += b.hit.size;
    }
    if (b.tint === 'poison') this.looks.splitBurst(b.m.position, ways, b.r);   // Split Blob: it bursts into two
  }

  // six droplets thrown from a ring round the pop, across the way it flew (twice that on the pick screen's stage)
  // (`flat`: lying on the water, out to `R`, for Big Finish)
  dropletRing(b, p, R = this.drawn(b) * 0.8, flat = false) {
    const n = this.fx.showcase ? 12 : 6;
    if (flat) { _ru.set(1, 0, 0); _rw.set(0, 0, 1); }
    else {
      if (b.vel.lengthSq() > 1e-10) _fd.copy(b.vel).normalize(); else _fd.set(0, 0, 1);
      _ru.crossVectors(_fd, _yAxis); if (_ru.lengthSq() < 1e-4) _ru.set(1, 0, 0);
      _ru.normalize(); _rw.crossVectors(_fd, _ru);
    }
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2;
      _rp.copy(p).addScaledVector(_ru, Math.cos(a) * R).addScaledVector(_rw, Math.sin(a) * R);
      this.fx.burst(_rp, ['#dff4ff', '#9fd8ff', '#ffffff'], 1, b.r * 0.35, 0.25, p.y - 0.03);
    }
  }

  // what a shot sets off where it lands: Lightning's arcs and charged strike, and zap-on-pop. Where it pops, or where a
  // piercing one first hits (fly), since that one may never pop on a bug
  procs(b, mods) {
    const p = b.m.position, E = this.enemies, c = this._c;
    // Lightning: a bolt chains to 3 more enemies, stunning each
    if (b.elems.has('lightning')) {
      const ep = b.ep, range = ep?.chainRange ?? 0.16, skip = new Set(b.hit), hit = new Set(b.hit), H = mods.hits.bubbles, golden = !!b.golden;   // each arc carries the shot's Mark and gold
      let from = p.clone(), last = null, jumps = 0;
      this.fx.splat(V3.set(p.x, this.enemies.floorBelow(p, p.y - 0.03), p.z), SCORCH, b.r * 2.2, 'scorch');   // a scorch where it struck (harmless, fades)
      for (let k = 0, n = ep?.chain ?? 3; k < n; k++) {
        if (ep?.revisit && last) { skip.clear(); skip.add(last); }   // revisit: back to a bug already hit, just not the one it's on
        const near = this.inRange(from, range, ep?.revisit ? skip : hit);
        const e = (ep?.stunFirst && near.find((x) => x.stunT > 0)) || near[0];
        if (!e) break;
        hit.add(e); last = e; jumps++;
        const to = E.center(e, c).clone();
        this.zap(from, to, k, (k + 1) * ARC_STEP);
        this.mark(e, H);
        bus.emit('damage_taken', { targetId: e.id, amount: b.pw * ELEMENT.bolt * (ep?.bolt ?? 1) * (e.proxy ? ep?.eliteBolt ?? 1 : 1), color: '#fff27a', source: 'lightning', feedback: { golden } });
        bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: ep?.stun ?? 0.5 });
        from = to;
      }
      if (jumps >= 2) { juice.feel('hit-big'); heardAt(p, () => attackSfx.lightningBig(true)); }      // a chain that really jumps lands harder
      // a charged shot (charged-shot): everything within its strike range is struck too
      if (b.strike) this.strikeAround(p, b.strike, b.dmg, b.hit, H, golden);
    }
    // zap-on-pop: now and then the pop snaps static to enemies close by, stunning them
    const Z = mods.popZap;
    if (Z && Math.random() < Z.chance) {
      for (const e of this.inRange(p, Z.range, b.hit).slice(0, Z.count)) {
        E.center(e,c);
        if(this.treasureLooks){this.treasureLooks.signal(p,c,true);attackSfx.gadgetStatic();}else this.zap(p,c);
        bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: Z.stun });
        if (Z.dmg) bus.emit('damage_taken', { targetId: e.id, amount: b.pw * Z.dmg, color: '#cfe8ff', source: 'static' });
      }
    }
  }

  pop(b, hitEnemy, stats, mods, keep = false) {
    if (b.done) return;
    b.done = !keep;
    if (!keep && !b.tint) { b.shell = true; b.quiet = !hitEnemy; }   // a plain bubble's film tears open (startShell); a miss is quieter
    const p = b.m.position;
    const fire = b.tint === 'fire', heavy = b.big || b.wake;   // heavy: a giant bubble or a Wake Bubble pops with the bigger flash, droplets and sound (looks only: b.big alone changes a splash's share)
    if (!fire) this.fx.puff(p, b.golden ? 0xffe8a0 : 0xdff4ff, b.r * 2.2, 0.25, b.tint ? 0.55 : LOOK.num('bubble-pop-puff', 0.2));   // a plain pop is mostly clear water, not a grey ball
    if (!hitEnemy) return;
    if (!fire) {
      this.fx.impact(p, b.golden ? GOLD : b.tint ? EL[b.tint].glow : this.friendly, b.r * (heavy ? 2.6 : 1.8), heavy ? 12 : 6);   // a cool flash and sparks
      // pop: a splash of droplets, a plip, a tiny kick
      if (b.tint || heavy) this.fx.burst(p, b.tint ? ['#ffffff', '#' + EL[b.tint].color.toString(16).padStart(6, '0')] : ['#dff4ff', '#9fd8ff', '#ffffff'], (heavy ? 10 : 4) * (!b.tint && this.fx.showcase ? 2 : 1), b.r * 0.35, 0.25, p.y - 0.03);
      else this.dropletRing(b, p);
      if (!b.tint && this.fx.showcase) this.fx.ring(p, b.golden ? GOLD : 0xdff4ff, b.r * (heavy ? 4 : 3), 0.3);   // the film bursting outward (the pick screen's stage only)
      if (b.tint && b.tint !== 'wind') {   // each element lands its own way (ice: its shards skip off the floor under it)
        const floor = b.tint === 'ice' || b.tint === 'acid' || b.tint === 'poison' ? this.world.castAll(p.clone(), _down, 0.5)?.point.y ?? p.y - 0.05 : undefined;
        this.looks.contact(b.tint, p, b.r, floor); heardAt(p, () => attackSfx.elementHit(b.tint));
      }
      else if (!b.elems.has('wind')) heardAt(p, () => attackSfx.pop(heavy, false, null, b.r));
      // the wet mark it leaves on the floor, fading (only a plain bubble's: an Element's colour
      // on the floor would look like an acid puddle)
      if (!b.tint) this.fx.wet(V3.set(p.x, this.enemies.floorBelow(p, p.y - 0.03), p.z), b.golden ? 0xffe8a0 : null, b.r * (heavy ? 2.2 : 1.6));
    }
    juice.feel(heavy ? 'hit-big' : 'hit');
    const el = b.elems;
    if (!b.splashed) this.splash(b);
    if (!b.procced) { this.procs(b, mods); b.procced = true; }   // once a shot: a piercing one's went off at its first hit, a returning one (Rebound) pops on every bug it hits
    // Acid: leave a puddle that eats at anything standing in it
    if (b.elems.has('acid') && this.puddles.length < (b.ep?.puddles ?? 6)) {
      const h = this.world.castAll(p.clone(), new THREE.Vector3(0, -1, 0), 3);   // (from a high flier it drips to the floor)
      const m = this.puddlePool.pop() || new THREE.Mesh(this.puddleGeo.clone(), this.acidMat.clone());   // pooled: a puddle's mesh and uniforms are reused
      m.material.uniforms.uTime.value = 0;
      m.material.uniforms.uSeed.value = Math.random() * 100;
      m.position.copy(h ? h.point : p);
      m.renderOrder = 2;
      this.scene.add(m);
      const life = b.ep?.puddleTime ?? 3.5, r = 0.05 * (b.r / RADIUS) * (b.ep?.puddleSize ?? 1);
      drape(m, this.world, r);
      this.puddles.push(Object.assign(m.userData.puddleState ||= {}, { m, t: life, life, r, dmg: b.pw * ELEMENT.puddle * (b.ep?.puddleDmg ?? 1), tick: 0.25 }));
      this.looks.puddleSplat(m.position, r);
      this.fx.puff(p, LOOK.color('acid-spot', '#1ce58a'), b.r * 2.5, 0.3);
    }
    if (mods.split && !b.split && !b.splitDone) this.split(b, mods.split);   // split-on-hit (Split Blob, Popcorn); a piercing bubble already split at its first hit
    if(b.child){this.treasureLooks?.echo(p,b.r);attackSfx.gadgetEcho(true);}
    // echo-bubble: the pop fires again at the next enemy close by (once), at a share of its damage
    // (it starts inside the enemy it popped on: it skips the ones its parent already hit)
    const echo = mods.bubbles.echo;
    if (echo && (!b.child || echo.onKill) && (!echo.onKill || hitEnemy.dead)) {   // on="kill": only a bubble that killed, and what it fires goes on the same way
      const next = this.inRange(p, 0.2, b.hit)[0];
      if (next) { const k = this.blow(p, next, { size: b.r / RADIUS, dmg: b.dmg * echo.dmg, golden: b.golden, pierce: 1 }); k.child = true; k.hit = new Set(b.hit); k.pierce += b.hit.size;this.treasureLooks?.echo(p,b.r);attackSfx.gadgetEcho(); }
    }
  }
}
