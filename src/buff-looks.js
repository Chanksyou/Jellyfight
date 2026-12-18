// Signs for the Treasures that change numbers and nothing else (J5 of the Treasure juice plan).
// Every sign is read from what the run is doing, never from a Treasure id:
//   a live stack-buff (run.buffs): a wisp round the bell in its stat's colour, the shots glow in it (bubbles.js `buffTint`,
//     the lash trace in combat.js), a quick bell pulse for a Fire rate buff
//   a `while "airborne"` that holds: pale wisps and wind lines off the bell
//   the Shield full with shield-full-damage: shield.js brightens the rim and puffs when the first chip lands
//   a kill that heals (heal-on-kill): one green glow flies from the bug to the bell
//   `enemy_sliced` (execute): a slash across the bug and two halves sliding apart
//   `bonus_damage` (fresh, close, high, elite damage): a tell per kind (ring, glint cross, plunge streak, silver studs) and a thud
//   a `while "unhurt"` that holds (Hand Cream): creamy-mint wisps round the bell
//   a hit-less cut (hit-less): a silver fleck and a tink
//   `focus_ramp` (focus-ramp): a sight of glow dots round the bug being hit in a row, closing in and brightening
//     with each hit, a flash and BULLSEYE at the most; gone when the bug dies or another is hit
//   a `per "fire-rate"` of "burning-nearby" that counts (Fuel): amber wisps off the bell, one for each Burning bug within 30 cm (at most 3) and a quicker bell pulse; blue with Blue Flame
//   `bonus_damage` kind 'melt' (a Burning Elite or the Boss taking more, Melt): molten studs and a warm flash
//   a cut that bleeds (bleed-on-hit): a silver-crimson slash and a paper slice (combat.js drips its ticks crimson)
// Phone budget: no meshes, no lights, no material; glow points (one draw) and the gadget kit's pooled pieces. Low graphics
// drops the wisps and wind; Reduce effects keeps the shot tint and drops the pulses, drift and wind.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { drawScale } from './character.js';
import { bus } from './events.js';
import { sfx } from './sfx.js';
import { UNHURT } from './run.js';

const FLIES = 6;   // Baby Bottle: sips in the air at once
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const color = (key, fallback) => new THREE.Color(LOOK.color(key, fallback));

export class BuffLooks {
  constructor(run) {
    this.run = run;
    this.signs = [];          // the stats (and 'air') whose sign is on right now, for the stories
    this.tint = null;         // the Color the shots and the lash glow in while a buff is on
    this.cols = { air: color('buff-air', '#dff6ff'), fireRate: color('buff-fireRate', '#ffe2a8'), moveSpeed: color('buff-moveSpeed', '#b9ffd6'), other: color('buff-other', '#d8f3ff'), unhurt: color('buff-unhurt', '#d8ffe6'), fuel: color('fire-fuel-wisp', '#ffae42') };
    this.meltCol = color('fire-melt-color', '#ffbe4a');
    this.dough = color('buff-dough', '#ffe6a8'); this.glint = color('treasure-readingGlasses', '#e8f8ff'); this.scope = color('treasure-telescope', '#bfe8ff');
    this.heal = color('buff-heal', '#b8ffc8');
    this.silver = color('buff-silver', '#e4f0ff');
    this.half = color('buff-slice-half', '#e8d9c0');
    this.fangs = color('buff-fangs', '#ff7aa8');
    this.juice = color('buff-juice', '#a8ff8a');
    this.sock = color('buff-sock', '#d8ecff');
    this.flies = Array.from({ length: FLIES }, () => ({ t: -1, from: new THREE.Vector3(), col: this.heal.clone() }));
    this.wispT = this.windT = this.pulseT = 0;
    bus.on('enemy_sliced', ({ pos, r, color }) => this.slice(pos, r, color));
    bus.on('bonus_damage', ({ pos, r, kind }) => this.bonus(pos, r, kind));
    this.dart = color('treasure-dartboard', '#ff9cc4'); this.dartCore = color('treasure-dartboard-core', '#fff2cc'); this.blood = color('bleed', '#ff2a4a');
    this.focus = { e: null, hits: 0, max: false, kick: 0, spin: 0 };   // the Dartboard's sight
    bus.on('focus_ramp', (f) => this.aim(f));
    // the silent Legendaries: Laser Pointer, Lucky Cat, Pocket Watch (events), Humidifier, Pot Lid, Goodie Bag (called by run.js, shield.js)
    this.laserCol = color('treasure-laserPointer', '#ff5c8a'); this.luckyCol = color('treasure-luckyCat', '#ffe27a'); this.watchCol = color('treasure-pocketWatch', '#ffd978');
    this.mistCol = color('treasure-humidifier', '#ccf4ff'); this.lidCol = color('treasure-potLid', '#dfe6ee'); this.goodieCol = color('treasure-goodieBag', '#ffd45a');
    this.white = new THREE.Color(1, 1, 1);
    this.gap = { lucky: 0, watch: 0, mist: 0 };   // s until each sign may show again
    bus.on('crit_bonus', ({ pos, r }) => this.laser(pos, r));
    bus.on('lucky_roll', () => this.lucky());
    bus.on('tempo_fire', ({ pos }) => this.sweep(pos));
  }

  get quiet() { return this.run.gadgets.looks.quiet; }
  get blue() { return this.run.bubbles.looks.isBlue(this.run.mods.element.fire); }   // Blue Flame: Fire's signs turn blue
  get low() { return this.run.fx.low(); }

  update(dt) {
    const run = this.run, P = run.player, signs = this.signs;
    signs.length = 0;
    const live = run.phase === 'explore' || run.phase === 'boss';
    if (live) {
      for (const b of run.mods.buffs) if (run.buffs[b.key]?.n && !signs.includes(b.stat)) signs.push(b.stat);
      if (!P.grounded && !P.climbing && run.mods.whiles.some((c) => c.when === 'airborne')) signs.push('air');
      if (run.burningNear > 0 && run.mods.per.some((c) => c.of === 'burning-nearby')) signs.push('fuel');   // Fuel: Burning bugs near feed the flame
      if (run.t - (run.hurtAt ?? 0) >= UNHURT && run.mods.whiles.some((c) => c.when === 'unhurt')) signs.push('unhurt');   // Hand Cream: soothing wisps while no hit has landed
    }
    const lit = signs.find((s) => s !== 'unhurt' && s !== 'fuel');   // creamy and amber wisps don't tint the shots (a Fire shot keeps its own flame)
    this.tint = lit ? this.cols[lit] || this.cols.other : null;
    run.bubbles.buffTint = run.lash.buffTint = this.tint;
    const quiet = this.quiet, size = run.cfg.height;
    if (signs.length && !this.low) {
      if ((this.wispT -= dt) <= 0) {
        this.wispT = LOOK.num('buff-wisp-gap', 0.16);
        for (const s of signs) {
          const fuel = s === 'fuel', n = fuel ? Math.min(3, run.burningNear) : 1, col = fuel && this.blue ? run.bubbles.looks.fireBlue.ember : this.cols[s] || this.cols.other;   // Fuel: a wisp for each Burning bug, so 1, 2 and 3 read apart
          for (let k = 0; k < n; k++) {
            const a = Math.random() * Math.PI * 2, r = run.cfg.radius * 0.8;
            _p.set(P.position.x + Math.cos(a) * r, P.position.y + size * (0.55 + Math.random() * 0.4), P.position.z + Math.sin(a) * r);
            _v.set(0, quiet ? 0 : size * 0.5, 0);
            run.fx.glow.emit(_p, col, size * (s === 'fuel' ? LOOK.num('fire-fuel-wisp-size', 0.6) : 0.4), size * 0.12, 0.6, 0.9, _v);
          }
        }
      }
      if (!quiet && signs.includes('air') && (this.windT -= dt) <= 0) {
        this.windT = LOOK.num('buff-wind-gap', 0.09);
        _p.set(P.position.x, P.position.y + size * 0.6, P.position.z);
        run.fx.wind.streaks(_p, _v.set(0, P.velocity.y > 0 ? -1 : 1, 0), 1, 0.5, size * 0.8);
      }
    }
    const fuel = signs.includes('fuel') ? Math.min(3, run.burningNear) : 0;   // Fuel's bell pulse quickens with each Burning bug near
    if (!quiet && (signs.includes('fireRate') || fuel) && (this.pulseT -= dt) <= 0) { this.pulseT = LOOK.num('buff-pulse-gap', 0.45) * (1 - LOOK.num('fire-fuel-quicken', 0.15) * Math.max(0, fuel - 1)); P.avatar?.pulse(0.12); }
    this.sight(dt);
    for (const k in this.gap) this.gap[k] -= dt;
    for (const f of this.flies) {
      if (f.t < 0) continue;
      f.t += dt;
      const u = f.t / LOOK.num('buff-sip-time', 0.25);
      if (u >= 1) {   // it lands: a small glow on the bell
        f.t = -1;
        if (!this.low) run.fx.glow.emit(_p.set(P.position.x, P.position.y + size * 0.6, P.position.z), f.col.clone(), size * 0.35, size * 0.08, 0.18, 0.8);   // a copy: the slot may take the next sip while this glow shows
        continue;
      }
      _p.set(P.position.x, P.position.y + size * 0.6, P.position.z).sub(f.from).multiplyScalar(u).add(f.from);
      run.fx.glow.hold(_p, f.col, size * 0.16, 0.9);
    }
  }

  // Baby Bottle, Plastic Fangs, Juice Box: a heal that really landed. `at` is where the bug was, `col` the orb's colour (none: green).
  sip(at, col = this.heal) {
    const f = this.flies.find((x) => x.t < 0);
    if (f) { f.t = 0; f.from.copy(at); f.col.copy(col); }
  }

  // Plastic Fangs: the orb, and a bite glint where the bug was hit
  bite(at) {
    this.sip(at, this.fangs);
    this.run.gadgets.looks.contact(at, this.fangs, LOOK.num('buff-bite-size', 0.012));
  }

  // Odd Sock: a pale streak along the floor behind a bug that slipped (`away` points off the jelly)
  skid(e, away) {
    _a.copy(e.pos); _b.copy(e.pos).addScaledVector(away, e.r * LOOK.num('buff-skid-length', 5));
    this.run.gadgets.looks.streak(_a, _b, this.sock, LOOK.num('buff-skid-width', 0.004), LOOK.num('buff-skid-life', 0.5));
  }

  // Pizza Cutter: a bright slash across the bug, and two halves sliding apart in its colour (`color`; none: a pale crust)
  slice(pos, r, color) {
    const L = this.run.gadgets.looks, fx = this.run.fx;
    _a.set(pos.x - r * 1.6, pos.y + r, pos.z); _b.set(pos.x + r * 1.6, pos.y - r, pos.z);
    L.streak(_a, _b, L.mist, LOOK.num('buff-slash-width', 0.002), 0.1);
    const slide = this.quiet ? 0 : r * 3;
    for (const k of [-1, 1]) fx.glow.emit(_p.set(pos.x, pos.y + k * r * 0.4, pos.z), color || this.half, r * 1.6, r * 1.1, 0.35, 0.8, _v.set(k * slide, k * slide * 0.3, 0));
  }

  // Rolling Pin / Reading Glasses / Toy Telescope / Step Stool / Can Opener: each its own tell where the extra damage landed
  bonus(pos, r, kind) {
    const L = this.run.gadgets.looks;
    if (kind === 'high') {   // a pale plunge from above
      L.streak(_a.set(pos.x, pos.y + LOOK.num('bonus-plunge', 0.035), pos.z), pos, this.cols.air, LOOK.num('bonus-plunge-width', 0.002), 0.16);
      L.contact(pos, this.cols.air, Math.max(0.014, r * 0.9));
    } else if (kind === 'close') {   // an optical glint cross
      const s = Math.max(0.01, r * LOOK.num('bonus-glint', 1.1));
      L.streak(_a.set(pos.x - s, pos.y, pos.z), _b.set(pos.x + s, pos.y, pos.z), this.glint, LOOK.num('bonus-glint-width', 0.0014), 0.14);
      L.streak(_a.set(pos.x, pos.y - s, pos.z), _b.set(pos.x, pos.y + s, pos.z), this.glint, LOOK.num('bonus-glint-width', 0.0014), 0.14);
      L.contact(pos, this.glint, Math.max(0.012, r * 0.6));
    } else if (kind === 'far') {   // a long-shot tracer: a thin line trailing back toward the jelly, and a small pale ring
      const P = this.run.player.position;
      _b.subVectors(P, pos).setY(0); const d = _b.length();
      if (d > 1e-4) L.streak(pos, _a.copy(pos).addScaledVector(_b, Math.min(d, LOOK.num('bonus-tracer', 0.08)) / d), this.scope, LOOK.num('bonus-tracer-width', 0.0016), 0.16);
      L.contact(pos, this.scope, Math.max(0.012, r * 0.7));
    } else if (kind === 'elite') {   // silver studs
      L.studs(pos, this.silver, 4);
      L.contact(pos, this.silver, Math.max(0.018, r));
    } else if (kind === 'melt') {   // molten studs and a warm flash: a Burning Elite or Boss it hit harder
      const col = this.blue ? this.run.bubbles.looks.fireBlue.flame : this.meltCol;
      L.studs(pos, col, 4);
      L.contact(pos, col, Math.max(0.024, r * 1.2));
    } else L.arc(_a.set(pos.x, pos.y + 0.003, pos.z), Math.max(0.018, r * LOOK.num('bonus-ring', 1.4)), this.dough, 0.18);   // a flat dough-gold ring
    sfx.bonusThud();
  }

  // Dartboard: a hit on `target`, the `hits`-th in a row on it; `max` once the bonus is at its most
  aim({ target, hits, max }) {
    const F = this.focus, was = F.e === target && F.max;
    Object.assign(F, { e: target, hits, max, kick: 1 });
    if (hits < 2) return;
    sfx.dartHit(hits);
    if (max && !was) {
      const at = this.run.enemies.center(target, _a), fx = this.run.fx;
      fx.glow.emit(at, this.dartCore, target.r * 5, target.r * 1.5, 0.22, 1);
      fx.number(_b.copy(at).setY(at.y + target.r * 2.5), 'BULLSEYE', LOOK.color('treasure-dartboard-core', '#fff2cc'), 13);
      sfx.bullseye();
    }
  }
  // the sight itself: a ring of dots round the bug facing the camera, from 1.5x to 1x its size as the hits add up, and a core dot
  sight(dt) {
    const F = this.focus, e = F.e, run = this.run;
    if (!e) return;
    if (e.dead || !e.root?.parent || run.phase === 'pick' || run.bubbles.focusOn !== e) { F.e = null; return; }
    if (F.hits < 2) return;
    const most = LOOK.num('dart-sight-steps', 4), k = Math.min(1, (F.hits - 1) / most), quiet = this.quiet;
    F.kick = Math.max(0, F.kick - dt * 6);
    if (!quiet) F.spin += dt * (1 + 2 * k);
    const at = run.enemies.center(e, _a), cam = run.fx.camera, R = e.r * (1.5 - 0.5 * k) * (1 + 0.25 * F.kick) + 0.004;
    _v.set(1, 0, 0).applyQuaternion(cam.quaternion); _b.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const n = LOOK.num('dart-sight-dots', 8), size = LOOK.num('dart-sight-dot', 0.014), a0 = F.max ? 1 : 0.75 + 0.25 * k;
    for (let i = 0; i < n; i++) {
      const a = F.spin + (i / n) * Math.PI * 2;
      _p.copy(at).addScaledVector(_v, Math.cos(a) * R).addScaledVector(_b, Math.sin(a) * R);
      run.fx.glow.hold(_p, F.max ? this.dartCore : this.dart, size, a0);
    }
    run.fx.glow.hold(at, this.dartCore, size * (1.2 + k + F.kick), 0.6 + 0.4 * k);
  }

  // Letter Opener: a cut that bleeds, a quick silver-crimson slash across the bug
  cut(pos, r) {
    const L = this.run.gadgets.looks;
    _a.set(pos.x - r * 1.4, pos.y - r * 0.8, pos.z); _b.set(pos.x + r * 1.4, pos.y + r * 0.8, pos.z);
    L.streak(_a, _b, this.silver, LOOK.num('buff-slash-width', 0.002), 0.12);
    this.run.fx.glow.emit(pos, this.blood, r * 2.2, r * 0.6, 0.16, 0.8);
    sfx.letterSlice();
  }

  // true (and the sign's gap restarts) when `key`'s sign may show now
  ready(key, look) {
    if (this.gap[key] > 0) return false;
    this.gap[key] = LOOK.num(look, 0.3);
    return true;
  }

  // Laser Pointer: a red dot with a white core and a 4-point star of two crossed lines (a plus, turned with the camera) on the bug it Crit
  laser(pos, r) {
    const L = this.run.gadgets.looks, fx = this.run.fx, cam = fx.camera, s = Math.max(0.008, r * 1.6), life = LOOK.num('treasure-laserPointer-gap', 0.16);
    fx.glow.emit(pos, this.laserCol, s * 0.5, s * 0.25, life, 1);
    fx.glow.emit(pos, this.white, s * 0.22, s * 0.1, life, 1);
    _v.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(s); _b.set(0, 1, 0).applyQuaternion(cam.quaternion).multiplyScalar(s);
    for (const d of [_v, _b]) L.streak(_a.copy(pos).sub(d), _p.copy(pos).add(d), this.laserCol, LOOK.num('buff-slash-width', 0.002), life);
  }

  // Lucky Cat: a gold charm glint over the bell (run.js already shows the paw and rings the bell)
  lucky() {
    if (!this.ready('lucky', 'treasure-luckyCat-gap')) return;
    const P = this.run.player.position, h = this.run.cfg.height * drawScale();
    this.run.fx.glow.emit(_p.set(P.x, P.y + h * 1.15, P.z), this.luckyCol, h * 0.65, h * 0.15, 0.26, 1);
  }

  // Pocket Watch: a timed Treasure fired early; a gold clock hand sweeps round the bell (still when Reduce effects is on)
  sweep(at) {
    if (!this.ready('watch', 'treasure-pocketWatch-gap')) return;
    const L = this.run.gadgets.looks, h = this.run.cfg.height * 0.45, a = this.quiet ? 0 : (this.run.t * 9) % (Math.PI * 2);
    _v.set(1, 0, 0).applyQuaternion(this.run.fx.camera.quaternion); _b.set(0, 1, 0).applyQuaternion(this.run.fx.camera.quaternion);
    _a.copy(_v).multiplyScalar(Math.cos(a) * h).addScaledVector(_b, Math.sin(a) * h).add(at);
    L.streak(at, _a, this.watchCol, LOOK.num('buff-slash-width', 0.002), LOOK.num('treasure-pocketWatch-gap', 0.14));
    this.run.fx.glow.emit(at, this.watchCol, h * 0.3, h * 0.1, 0.14, 0.9);
  }

  // Humidifier: a soft cool mist puff round the jelly as it heals
  mist() {
    if (this.low || !this.ready('mist', 'treasure-humidifier-gap')) return;
    const P = this.run.player.position, h = this.run.cfg.height * drawScale();
    this.run.fx.puff(_p.set(P.x, P.y + h * 0.6, P.z), this.mistCol, h * 0.45, 0.5, 0.35);
  }

  // Pot Lid: the Shield soaked a hit; silver sparks and a clang
  clang(at) {
    this.run.gadgets.looks.studs(at, this.lidCol, 5);
    sfx.potLidClang();
  }

  // Goodie Bag: gold confetti arcs from the first chest to the bonus one, and a ring where it lands
  goodie(from, to) {
    const fx = this.run.fx, n = this.low ? 4 : 9, lift = 0.08;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      _p.lerpVectors(from, to, u).y += 0.02 + Math.sin(u * Math.PI) * lift;
      fx.glow.emit(_p, this.goodieCol, 0.022, 0.006, 0.35 + u * 0.5, 1);
    }
    fx.burst(_p.copy(to).setY(to.y + 0.02), [this.goodieCol, this.white], this.low ? 6 : 14, 0.003, 0.3, to.y);
    fx.ring(_p.copy(to).setY(to.y + 0.004), this.goodieCol, 0.06, 0.5);
    sfx.luckyBell();
  }

  // Thimble: it soaked part of a hit
  tink() {
    const P = this.run.player.position;
    this.run.gadgets.looks.studs(_p.set(P.x, P.y + this.run.cfg.height * drawScale() * 0.7, P.z), this.silver, 3);
    sfx.thimbleTink();
  }
}
