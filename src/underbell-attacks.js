// The Underbell's attacks (src/underbell.js: her body, her breath, and how she picks among these). Mixed into her class.
//
// Each goes out on her breath out and comes home on the breath in. What is marked is where it hits, and it hits as it gets there:
//
//   fall     four arms go up, light running to their tips, and fall like trees, one, two-three, four, by turns where the jelly is and where it is going; the last drags home, a wide low sweep: hop it
//   drum     her arms beat her like a drum, four on her middle, four on her rim, turn about, always to the same rhythm: step out, step in, on the beat. No hop clears it
//   toll     her bell rings: a low wave rolls out from her middle, meets her rim, and rolls back a little faster. Jump, and jump again
//   sting    a cloud of slow hot seeds goes out from her lamps and hangs at the edge; then all of it streams home, twisting
//   close    the air goes right out of her, the jelly with it; then one huge breath in and she shuts like a purse. Her middle is safe. Then she lies open
//   spokes   (Turn) four arms planted like the spokes of a wheel lurch round on every beat, on, on, back, on, on, then all the way home. Walk in a gap, or hop one
//   drop     she pulls herself up and her bell comes down: its rim hits, under it is safe. Then it lifts, and every arm snaps together in the middle. Then she hangs open
//   reach    arm after arm stabs down, three on the half beat and a breath, by turns where the jelly is and where it is going, and stays; then out they come in the same order, and each hole bursts
//   pulse    two hearts: a wave out from her middle and one in from her rim meet on every second beat, nearer or further out each time. Stand where they meet, and one hop clears both
//   keep     (the Kept, underbell-kept.js) pale jellies swim the way the jelly has just come, burning it; and back again
//   hold     (the Held breath) all still, her lamps going out, everything she threw hanging at the edge; then all of it at once, and the strongest pull. Then she lies open
import * as THREE from 'three';
import { ARMS, HANGS, LIES, NODES, clamp, mix, smooth } from './underbell-body.js';
import { LOOK } from './look.js';
import { arcHits, blastHits, floorShapeHits, hills, laneHits, ringHits } from './vfx.js';
import { halfBeat } from './on-beat.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const TAU = Math.PI * 2, { sin, cos, atan2, hypot, max, min, abs, exp, PI } = Math;
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _s = V(), _w = V(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const turn = (a) => atan2(sin(a), cos(a));                  // an angle, -PI..PI
const way = (a, out) => out.set(sin(a), 0, cos(a));         // along a bearing, as rotation.y goes

export const ATTACKS = {
  // ---------------------------------------------------------------- her arms
  // arm A's goal as `h` asks (`at`: what kind; the rest its own)
  place(A, h) {
    const M = this.model; M.foot(A.k, _a, _x);
    if (h.at === 'tree') {                                   // straight, `tilt` rad over from upright along bearing `a`, `len` m
      way(h.a, _w); const s = sin(h.tilt), c = cos(h.tilt), y = this.floorAt(0, 0) + 0.02; _d.set(_w.x * s * h.len, y + max(0.02, c * h.len), _w.z * s * h.len); _b.copy(_a).addScaledVector(_x, 0.07).addScaledVector(_w, 0.16 * s).addScaledVector(UP, 0.12 * c); _c.lerpVectors(_b, _d, 0.55).addScaledVector(UP, 0.05 * s * (1 - s));
    } else if (h.at === 'lie') {                             // out over the ground along bearing `a`, from `from` m to `to` m
      way(h.a, _w); const y = this.floorAt(_w.x * h.to, _w.z * h.to); _d.copy(_w).multiplyScalar(h.to).setY(y + 0.02 + (h.up || 0)); const near = this.floorAt(_w.x * h.from, _w.z * h.from) + 0.03 + (h.up || 0);
      A.trace((t, p) => { const k = 0.52, bend = 0.10; if (t < k) { const u = t / k, e = u * u * (3 - 2 * u); p.lerpVectors(_a, _c.copy(_w).multiplyScalar(h.from).setY(near), u); p.addScaledVector(_w, bend * sin(PI * u)); p.y = mix(_a.y, near, 0.35 * u + 0.65 * (1 - (1 - u) ** 2.2)); } else { const u = (t - k) / (1 - k); p.copy(_w).multiplyScalar(mix(h.from, h.to, u)); p.y = this.floorAt(p.x, p.z) + 0.03 * (1 - u * 0.4) + (h.up || 0); } }); return;
    } else if (h.at === 'stab') {                            // its tip at `p`, coming down on it steeply
      const y = h.p.y; _d.copy(h.p); _b.copy(_a).addScaledVector(_x, 0.2); _c.set(mix(_a.x, h.p.x, 0.82), mix(y, _a.y, 0.45), mix(_a.z, h.p.z, 0.82));
    } else if (h.at === 'snap') {                            // all their tips together over the middle, `up` m off the ground, bowed out round it by `bow`
      const a = M.way(A.k), c = cos(a), s = sin(a), y = this.y0; _d.set(c * h.end, y + h.up, s * h.end); _b.copy(_a).addScaledVector(_x, 0.2).add(_w.set(c * h.bow * 0.6, 0, s * h.bow * 0.6)); _c.set(c * h.bow, y + h.up + 0.22, s * h.bow);
    } else if (h.at === 'coiled') {                          // drawn up under her, out of the way
      const a = M.way(A.k) + 0.4, r = 0.28; _b.copy(_a).addScaledVector(_x, 0.22); _c.set(cos(a) * r, _a.y - 0.42, sin(a) * r); _d.set(cos(a + 1.5) * r * 0.9, _a.y - 0.24, sin(a + 1.5) * r * 0.9);
    }
    A.curve(_a, _b, _c, _d);
  },
  // the free arm whose foot stands nearest bearing `a`
  armFor(a) { let best = 9, at = 0; for (let k = 0; k < ARMS; k++) { if (this.hand[k]) continue; const w = this.model.way(k), d = abs(turn(atan2(cos(w), sin(w)) - a)); if (d < best) { best = d; at = k; } } return at; },
  bearing(P) { return atan2(P.x, P.z); },
  // s into this attack (just begun) of the first half beat of the fight's song at least `least` s off; `Q`: s in a beat
  beat(least) { const { Q, at } = halfBeat(this.enemies, least); this.Q = Q; this.song = { beat: this.enemies.beat, t: 0 }; return at; },
  // where blow `i` of a string aims, `left` s before it lands: at the jelly, or (every other one) where it will be by then
  aim(P, i, left, out) { const v = this.ran, s = i % 2 ? left : 0; return out.set(P.x + v.x * s, 0, P.z + v.z * s); },
  // the eye comes round behind the jelly, to look over it at her: only while there is nothing to dodge
  look(P, dt, rate) { const eye = this.mire.hush?.run?.tpc; if (eye) eye.yaw += turn(this.bearing(P) - eye.yaw) * (1 - exp(-rate * dt)); },
  mid(y = 0.0) { return _s.set(0, this.floorAt(0, 0) + y, 0); },

  // ---------------------------------------------------------------- Fall
  fall(dt, P) {
    const S = this.skill('fall'), n = S.times; if (this.was === 0) { this.falls = []; sfx.underRise(1); this.wide = null; const on = this.beat(S.windup); this.at_ = []; for (let i = 0, t = 0; i < n; i++, t += (i % 2 ? S.next : S.quick) * this.Q) this.at_.push(on + t); }
    const last = this.at_[n - 1], drag = last + S.rest;
    this.air = this.st < drag ? 0.55 : -0.8;
    for (let i = 0; i < n; i++) {
      const hit = this.at_[i], up = i * 0.1; let F = this.falls[i];
      if (!F) { if (this.st < up) continue; const a = this.bearing(P) + (i - 1.5) * 0.4, k = this.armFor(a); F = this.falls[i] = { k, a, hand: this.hand[k] = { at: 'tree', a, tilt: -0.1, len: S.reach, w: 7, lag: 0.55, hot: 0, run: 0, light: 1 }, mark: null }; if (i) sfx.underRise(0.75); }
      const H = F.hand, left = hit - this.st;
      if (left > S.lock) { const to = this.bearing(this.aim(P, i, left, _s)); F.a += clamp(turn(to - F.a), -S.turn * dt, S.turn * dt); H.a = F.a; }
      if (left <= S.falls && left + dt > S.falls) sfx.underFall(max(0.02, left));
      if (left > 0) {
        H.tilt = left > S.falls ? mix(-0.05, -0.26, smooth(0.6, S.falls, left)) : -0.26 + (PI / 2 + 0.24) * (1 - left / S.falls) ** 2; H.w = left > S.falls ? 7 : 60; H.lag = left > S.falls ? 0.55 : 0.25; H.hot = smooth(1.0, 0.25, left); H.run = clamp(1.15 - left / 0.9, 0, 2);
        if (left < S.shown && !F.mark) F.mark = this.sign('strip', 0, 0, { width: S.width, len: S.reach, yaw: F.a, height: S.height }); F.mark?.turn(F.a); F.mark?.set(1 - left / S.shown); continue;
      }
      if (!F.down) {
        F.down = true; this.threw('lane', { a: F.a }); this.kick = 1; F.mark = this.unsign(F.mark); H.tilt = PI / 2; juice.shake(LOOK.num('underbell-fall-shake', 0.16)); way(F.a, _d);
        for (const r of [0.3, 0.58, 0.86]) this.thud(_b.copy(_d).multiplyScalar(r), 0.8); if (laneHits(this.mid(-0.01), _d, S.reach, S.width, S.height + 0.02, P, this.body)) this.struck(S.dmg, _b.copy(_d).multiplyScalar(max(0.1, hypot(P.x, P.z) - 0.1)).setY(P.y), S.knock, 'fall', P, 0.06, 0.4);
      }
      H.w = 26; H.hot = max(0.25, 1 - (this.st - hit) * 2); if (i < n - 1 && this.st > hit + 0.25) this.hand[F.k] = null;      // (up again at once: lying there it would fence the jelly in under the next)
    }
    // the last one, home the long way round
    const F = this.falls[n - 1]; if (!F?.down) return; const H = F.hand, W = this.wide;
    if (!W && this.st >= last + 0.2) { const s = turn(this.bearing(P) - F.a) < 0 ? -1 : 1; this.wide = { s, m: this.sign('wedge', 0, 0, { r: S.reach, half: S.sweep / 2, yaw: F.a + s * S.sweep / 2, height: S.low }) }; sfx.underDrag(S.time); return; }
    if (!W) return; const go = drag - this.st;
    if (go > 0) { W.m.set(1 - go / (S.rest - 0.2)); H.hot = 1; H.run = 2; H.a = F.a - W.s * 0.10 * smooth(0.4, 0, go); return; }
    const u = min(1, -go / S.time), was = W.at ?? 0, k = W.at = u * u * (3 - 2 * u); H.a = F.a + W.s * S.sweep * k; H.w = 40; H.lag = 0.35; H.hot = 1;
    if (u < 1) { if (arcHits(this.mid(0), 0.1, S.reach, F.a + W.s * S.sweep * was, H.a, S.low + max(0, P.y - this.body.height - 9), _x.copy(P).setY(P.y - this.floorAt(P.x, P.z) + this.floorAt(0, 0)), this.body)) this.struck(S.dragDmg, _b.copy(way(H.a - W.s * 0.3, _d)).multiplyScalar(hypot(P.x, P.z)).setY(P.y), S.knock * 0.8, 'drag', P); way(H.a, _d); if ((this.scrape = (this.scrape || 0) - dt) < 0) { this.scrape = 0.05; this.fx.puff(_b.copy(_d).multiplyScalar(0.4 + 0.5 * Math.random()).setY(this.floorAt(0, 0.6) + 0.02), LOOK.color('underbell-mist', '#8d7a9c'), 0.05, 0.4, 0.3); } }
    else { if (W.m) W.m = this.unsign(W.m); if (-go > S.time + 0.1) this.next(); }
  },

  // ---------------------------------------------------------------- Toll
  toll(dt) {
    const S = this.skill('toll'), n = this.breaths > 3 ? S.more : S.times; if (this.was === 0) { this.ring_ = null; this.on = this.beat(S.windup); } const out = this.on + (n - 1) * S.apart * this.Q;
    this.air = this.st < this.on + S.reach / S.speed ? 0.5 : -0.6; this.ringUp(this.st, this.on, n);
    if (this.st >= out + 1.1 && !this.waves.some((w) => w.on)) this.next();
  },
  // her bell draws in, a disc filling at her middle, and lets a wave go (`times` of them, `apart` beats between)
  ringUp(t, wind, times = 1) {
    const S = this.skill('toll'), W = this.want, k = clamp(t / wind);
    if (t < wind) { this.ring_ ||= this.sign('disc', 0, 0, { r: S.from, height: S.height }); this.ring_.set(k); if (this.part === 1) W.curl += 0.25 * k; else W.clench = -0.3 * k; }
    for (let i = 0; i < times; i++) if (this.now(wind + i * S.apart * this.Q)) { this.ring_ = this.unsign(this.ring_); this.threw('wave'); this.wave(S.from * 0.8, S.reach, S.speed, 1); sfx.underToll(); this.kick = 1; juice.shake(0.06); this.thud(_b.set(0, 0, 0), 1); }
    if (t > wind && t < wind + 0.3) { if (this.part > 1) W.clench = 0.7; }
  },
  // a low wave from `r` m out, going to `far` and (`home`) back
  wave(r, far, speed, dir, home = true) {
    let w = this.waves.find((q) => !q.on); if (!w) { const m = new THREE.Mesh(this.waveGeo ||= waveShape(), waveMaterial(this.color)); m.renderOrder = 3; m.frustumCulled = false; m.name = 'the wave she rings'; m.userData.noCollide = m.userData.noCameraFade = true; this.scene.add(m); w = { m }; this.waves.push(w); }
    Object.assign(w, { on: true, r, far, speed, dir, home, was: r, hit: false, sung: false, t: 0, back: 0 }); const U = w.m.material.uniforms, one = this.part === 1 && !this.off; U.uHills.value = one ? this.floorMap : hills.map; U.uHillsMap.value.set(one ? 0.5 / this.floorWide : hills.scale, one ? 0.5 : hills.offset); w.m.visible = true; return w;
  },
  // ---------------------------------------------------------------- Sting
  sting(dt) {
    const S = this.skill('sting'), end = this.breath; this.air = this.st < end * 0.5 ? 0.6 : -0.8; this.sow(this.st, S.windup, S.count, end * 0.52);
    if (this.st >= end) this.next();
  },
  // lamps swelling for `wind` s; the seeds let go, and at `home` s called back
  sow(t, wind, count, home) {
    const S = this.skill('sting'), W = this.want; if (t < wind) { W.lamps = 0.7 + 0.8 * t / wind; for (const A of this.model.arms) if (!this.hand[A.k]) A.hot = max(A.hot, 0.8 * smooth(0.2, 1, t / wind)); }
    const at = (x) => t >= x && t - this.dt < x;
    if (at(wind)) this.scatter(count, S.edge); if (at(home)) this.recall(S.twist * (Math.random() < 0.5 ? -1 : 1), S.home);
  },
  scatter(count, edge, gaps = null) {
    const S = this.skill('sting'); sfx.underSeeds(); const from = Math.random() * TAU;
    for (let i = 0; i < count; i++) {
      const a = from + (i + 0.35 * (Math.random() - 0.5)) / count * TAU; if (gaps?.some((g) => abs(turn(a - g)) < S.gap)) continue;
      const A = this.model.arms[i % ARMS], m = this.fx.orb(this.color, S.size); A.point(NODES - 1, m.position); this.seeds.push({ m, a, r: hypot(m.position.x, m.position.z), y0: m.position.y, t: 0, own: Math.random(), edge: edge * (0.94 + 0.12 * Math.random()), home: false, spin: 0, v: 0 });
    }
  },
  recall(twist, speed) { if (!this.seeds.length) return; sfx.underSeedsBack(1.4); for (const s of this.seeds) if (!s.home) { s.home = true; s.spin = twist; s.t = 0; s.speed = speed; s.wait = 0.35 + 0.12 * s.own; s.from = s.r; } },
  dropSeeds() { for (const s of this.seeds) this.fx.free(s.m); this.seeds.length = 0; },

  // ---------------------------------------------------------------- Drum
  drum(dt, P) {
    const S = this.skill('drum'), t = this.st;
    if (this.was === 0) {
      const on = this.beat(S.windup), first = this.breaths > 3 && Math.random() < 0.5 ? 1 : 0; let at = 0; sfx.underRise(1);      // (later on the rim may come first)
      this.blows = [0, ...S.gaps].map((g, i) => ({ at: on + (at += g) * this.Q, shown: i ? min(S.shown, g) * this.Q : on, rim: (i + first) % 2, m: null }));      // (marked once the blow before it has landed: only one half is ever lit)
      for (let k = 0; k < ARMS; k++) { const a = this.model.way(k), r = k % 2 ? 0.74 : 0.27; this.hand[k] = { at: 'stab', p: V().set(cos(a) * r, this.floorAt(cos(a) * r, sin(a) * r) + S.up, sin(a) * r), low: this.floorAt(cos(a) * r, sin(a) * r), w: 9, lag: 0.45, hot: 0, run: 0, light: 1 }; }
      return;
    }
    const last = this.blows.at(-1), ahead = S.shown * this.Q; this.air = 0;
    for (let k = 0; k < ARMS; k++) { const h = this.hand[k], rim = k % 2; if (!h) continue;      // the four that come next rise as they heat, and drop on the beat; the others are up out of the way
      const b = this.blows.find((q) => q.rim === rim && q.at >= t), hit = this.blows.findLast((q) => q.rim === rim && q.at < t), left = b ? b.at - t : 9, since = hit ? t - hit.at : 9, fall = smooth(0.12, 0, left);
      h.p.y = h.low + S.up * (since < 0.1 ? 0 : smooth(0.1, 0.24, since)) * (1 + 0.35 * smooth(0.4, 0.12, left)) * (1 - fall) - 0.01; h.w = left < 0.12 || since < 0.1 ? 60 : 20; h.lag = left < 0.12 || since < 0.1 ? 0.1 : 0.4; h.hot = max(1 - since * 4, smooth(ahead, 0.05, left)); h.run = clamp(1.3 - left / ahead, 0, 2);
    }
    for (const b of this.blows) {
      const left = b.at - t, long = b.shown; if (b.done || left > long) continue;
      b.m ||= b.rim ? this.sign('ring', 0, 0, { r: S.reach, inner: S.split, height: S.height }) : this.sign('disc', 0, 0, { r: S.split, height: S.height, kind: 'disc' }); b.m.set(1 - left / long);
      if (left <= 0.12 && !b.sung) { b.sung = true; if (!b.rim) sfx.underFall(max(0.02, left)); }
      if (left > 0) continue;
      b.done = true; this.threw(b.rim ? 'rim' : 'mid'); b.m = this.unsign(b.m); this.kick = 1; this.ripple = { r: b.rim ? 0.9 : 0.05, way: b.rim ? -1 : 1, t: 0 }; if (b.rim) sfx.underStab(1); juice.shake(0.09); const d = hypot(P.x, P.z);      // (its middle decides: half beats leave no time for its edges)
      for (const h of this.hand.filter((x, k) => x && k % 2 === b.rim)) this.thud(_b.copy(h.p), 0.8);
      if ((b.rim ? d > S.split - 0.004 : d < S.split + 0.004) && P.y - this.floorAt(P.x, P.z) < S.height) this.struck(S.dmg, _b.set(P.x * (b.rim ? 1.4 : 0.6), P.y, P.z * (b.rim ? 1.4 : 0.6)), S.knock, 'drum', P, 0.05, 0.2);
    }
    if (t >= last.at + 0.12) this.next();
  },

  // ---------------------------------------------------------------- Close
  close(dt, P) {
    const S = this.skill('close'), W = this.want; if (this.was === 0) this.on = this.beat(S.out + S.windup); const shut = this.on, out = shut - S.windup;
    if (this.was === 0) { sfx.underOut(out); this.shutHit = false; }
    if (this.st < out) { this.air = 1; this.gust = S.gust; W.curl = mix(0.1, -0.12, smooth(0, out, this.st)); W.lamps = 0.35; if (this.st > out - S.early && !this.edge) this.edge = this.sign('ring', 0, 0, { r: S.reach, inner: S.safe, height: S.height }); }
    else if (this.st < shut) { const k = (this.st - out) / S.windup; if (this.now(out)) sfx.underIn(S.windup); this.air = -1; this.gust = 1.1; W.curl = 0.25 + 1.0 * k; W.lamps = 0.35 + 0.9 * k; W.y = this.rest.y + 0.02 * k; if (k > 0.72) { W.shut = 1; W.shutRate = 9; } }
    if (this.edge) this.refloor(this.edge);
    this.edge?.set((this.st - out + S.early) / (S.windup + S.early));
    if (this.now(shut)) { this.edge = this.unsign(this.edge); this.floorMap.image.data.set(this.flat); this.floorMap.needsUpdate = true; sfx.underClose(); juice.shake(LOOK.num('underbell-close-shake', 0.3)); const d = hypot(P.x, P.z); if (d + this.body.radius > S.safe && P.y - this.floorAt(P.x, P.z) < S.height) { if (this.struck(S.dmg, _b.set(P.x * 1.4, P.y, P.z * 1.4), S.knock, 'close', P)) this.model.uniforms.uState.value.z = 0.3; } for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; this.fx.glow.emit(_b.set(cos(a) * 0.3, this.y0 + 0.45, sin(a) * 0.3), this.mote || new THREE.Color('#a9e4dc'), 0.02, 0.004, 0.6, 0.8, _c.set(cos(a) * 0.1, 0.4, sin(a) * 0.1)); } }
    if (this.st >= shut) { W.shut = this.st < shut + S.stay ? 1 : 0; W.shutRate = this.st < shut + S.stay ? 14 : 2.6; W.lamps = 0.5; if (this.st > shut + S.stay + 0.45) this.go('limp'); }
    W.arms = W.shut ? 'short' : null;
  },

  // ---------------------------------------------------------------- 65%: she tears loose, tips the jelly off, and turns over
  tear(dt, P) {
    const S = this.skill('turnover'), M = this.model, W = this.want, t = this.st, pull = S.tears, tip = pull + S.tip, all = tip + S.roll;
    if (this.was === 0) { this.clearAll(); this.tore = this.heardTear = 0; this.rolled = this.rang = false; sfx.underIn(pull); }
    W.lamps = 1; W.view_distance = 2.2; W.view_pitch = 0.25; W.view_ahead = 0.85; this.look(P, dt, 2.2);
    if (t < pull) {                                          // a long breath in, everything drawn tight; and one after another the roots let go
      const k = t / pull, n = Math.floor((t - 0.5) / S.next) + 1; for (; this.heardTear < min(4, Math.floor(t / S.next) + 1); this.heardTear++) sfx.underTear(this.heardTear); this.air = -0.5; W.curl = 0.4 + 0.7 * k; W.rate = 14; W.y = this.rest.y + 0.05 * k + 0.006 * sin(this.t * 41) * k;
      for (; this.tore < min(4, n); this.tore++) { const A = M.roots[this.tore]; A.w = 16; A.going = 1; juice.shake(0.12); A.point(9, _b); this.thud(_b, 1.2); }
    }
    for (const A of M.roots) if (A.going) A.loose = min(1, A.loose + dt * 5);
    if (t >= pull && !this.taken) { this.taken = { a: atan2(P.z, P.x), r: hypot(P.x, P.z), side: 0 }; for (const A of M.roots) { A.loose = max(A.loose, 0.5); A.going = 1; } this.thud(_b.set(0, 0, 0), 1.5); sfx.underRoll(S.tip + S.roll); }
    const U = M.uniforms.uState.value; U.y = max(0, U.y - dt * 0.7);
    if (this.taken) {
      const T = this.taken, u = clamp((t - pull) / S.tip), v = clamp((t - tip) / S.roll), lean = 0.95 * smooth(0, 1, u) ** 1.25, a = lean + (PI - 0.95) * smooth(0, 0.86, v), high = this.y0 + LIES, wide = M.skin.wide;
      // over she goes about the way she tips: her low side stays just clear of the ground, then she swims up and over, and settles
      _x.set(sin(T.a), 0, -cos(T.a)); M.q.setFromAxisAngle(_x, a); const clear = this.y0 + 0.09 + max(0, wide * sin(min(a, PI / 2)) - 0.03), swim = this.y0 + HANGS + 0.22 * sin(PI * smooth(0.05, 1, v)); M.at.y += (mix(max(high, clear), swim, smooth(0.0, 0.42, v)) - M.at.y) * (1 - exp(-14 * dt));
      const K = M.skin; W.rate = 4; W.dome = v > 0.05 ? 1 : 0; W.curl = mix(0.6, 0.2, u); W.clench = v > 0 ? 1.1 * sin(PI * smooth(0.0, 0.42, v)) ** 2 + 0.8 * sin(PI * smooth(0.55, 0.95, v)) ** 2 : 0; this.swimming = true;
      if (v > 0.16 && !this.rang) { this.rang = true; sfx.underSnap(); juice.shake(0.2); for (let i = 0; i < 8; i++) this.thud(_b.set(cos(i / 8 * TAU) * 0.8, 0, sin(i / 8 * TAU) * 0.8), 0.7); this.wash(1.2); }
      // the jelly slides down her as she tips, and is on the mud when she goes over
      if (v < 0.12) { const s = u * u, r = mix(T.r, 1.13, smooth(0.12, 1, u)); if (!T.sled) { T.sled = true; this.off = true; this.solid_.position.y = -60; this.solid_.updateMatrixWorld(true); } M.floorOn(T.a, min(r, wide - 0.01), _d); const g = this.mire.land.at(cos(T.a) * r, sin(T.a) * r) + 0.002; const fall = T.y === undefined ? 9 : T.y - (T.fast = (T.fast || 0) + 3 * dt) * dt, floor = max(g, r < wide ? _d.y + 0.004 : g); if (fall <= floor) T.fast = 0; P.set(cos(T.a) * r, T.y === undefined ? floor : max(floor, fall), sin(T.a) * r); T.y = P.y; this.player.velocity.set(0, 0, 0); this.player.syncMesh?.(); }
      else if (!T.free) { T.free = true; }
      if (t > pull + S.tip * 0.6 && (this.mudT = (this.mudT || 0) - dt) < 0 && v < 0.5) { this.mudT = 0.03; const w = T.a + (Math.random() - 0.5) * 2.4; M.floorOn(w, wide * (0.75 + 0.25 * Math.random()), _b); this.fx.burst(_b, LOOK.list('underbell-mud-bits', ['#2a211a', '#4a3a2c', '#14100d']), 2, 0.009, 0.25, this.y0); }
    }
    if (t < all) return;
    this.part = 2; this.breaths = 0; this.combo = null; this.rest.y = this.y0 + HANGS; M.q.set(sin(PI / 2) * sin(this.taken.a), 0, -cos(this.taken.a), 0).normalize(); this.q0 = M.q.clone(); this.taken = null; this.swimming = false; for (const A of M.roots) A.going = 0; this.wake8(); this.go('hang');
  },
  // what comes off her as she goes: mud, wet, light
  wash(big) { for (let i = 0; i < 26 * big; i++) { const a = Math.random() * TAU, r = 0.5 + 0.5 * Math.random(); this.fx.glow.emit(_b.set(cos(a) * r, this.y0 + 0.3 + 0.5 * Math.random(), sin(a) * r), this.mote ||= new THREE.Color(LOOK.color('underbell-mote', '#a9e4dc')), 0.012, 0.003, 0.9, 0.8, _c.set(cos(a) * 0.2, -0.1, sin(a) * 0.2), 0.8); } },
  hang(dt) { for (const A of this.model.roots) A.loose = max(0, A.loose - dt * 1.4); this.air = 0.5 * sin(min(1, this.st / 1.4) * TAU); if (this.st > 1.4) this.next(); },

  // ---------------------------------------------------------------- Turn
  spokes(dt, P) {
    const S = this.skill('spokes'), W = this.want, t = this.st, n = S.arms;
    if (this.was === 0) {
      this.on = this.beat(S.windup); this.way_ = Math.random() < 0.5 ? 1 : -1; this.by = 0; const a0 = this.bearing(P) + PI / n; let from = 0; sfx.underRise(0.8);
      this.lurches = S.turns.map((k, i, all) => { const by = k * S.step * this.way_, l = { at: this.on + (i + 1) * this.Q, by, from, time: i < all.length - 1 ? S.time : this.Q * 0.9, m: null }; from += by; return l; });
      this.set = Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU, k = this.armFor(a), h = this.hand[k] = { at: 'lie', a, from: S.from, to: S.reach, up: 0.3, w: 9, lag: 0.4, hot: 0, run: 0, light: 1 }; return { a, h, m: this.sign('strip', sin(a) * S.from * 0.8, cos(a) * S.from * 0.8, { width: S.width, len: S.reach - S.from * 0.8, yaw: a, height: S.height }) }; }); for (let k = 0; k < ARMS; k++) this.hand[k] ||= { at: 'coiled', w: 6 }; return;
    }
    if (!this.set) return;
    const L = this.lurches, end = L.at(-1).at + L.at(-1).time, live = t < end, was = this.by; let by = 0, moving = 0;
    // each lurch is drawn back a little before it goes, and shown: the wedge every arm is about to cross
    for (const l of L) {
      const u = (t - l.at) / l.time, near = l.at - t; by += u > 0 ? l.by * ease(u) : near < 0.2 ? -Math.sign(l.by) * 0.05 * smooth(0.2, 0.04, near) : 0; if (u > 0 && u < 1) moving = Math.sign(l.by);
      if (near < S.shown && u < 1) { l.m ||= this.set.map((s) => this.sign('wedge', 0, 0, { r: S.reach, half: abs(l.by) / 2, yaw: s.a + l.from + l.by / 2, height: S.height })); for (const m of l.m) { m.set(1 - near / S.shown); m.fade(u > 0 ? 1 - u : 1); } } else if (l.m) { for (const m of l.m) this.unsign(m); l.m = null; }
      if (this.now(l.at)) { this.threw('cross', { a: this.set[0].a + l.from + l.by }); this.kick = 0.6; if (l !== L.at(-1)) sfx.underStab(0.8); else sfx.underDrag(l.time); }
    }
    this.by = by; W.y = this.rest.y - S.low * smooth(0, this.on, t) * smooth(end + 0.4, end, t); this.air = t < L[2].at ? 0.5 : -0.5; W.twist = by;
    for (const s of this.set) {
      const h = s.h, k = t / this.on; if (t < this.on) { h.up = 0.30 * smooth(1, 0.82, k) + 0.02; h.w = k > 0.8 ? 34 : 9; h.hot = smooth(0.3, 1, k); h.run = k * 1.3; s.m.set(k); continue; }
      if (!s.down) { s.down = true; s.m.set(1); way(s.a, _d); this.thud(_b.copy(_d).multiplyScalar(0.8), 1); if (laneHits(_c.copy(_d).multiplyScalar(S.from * 0.8).setY(this.floorAt(P.x, P.z)), _d, S.reach - S.from * 0.8, S.width, S.height, P, this.body)) this.struck(S.dmg, _b.copy(P).setY(P.y), S.knock, 'spokes', P); }
      const a = s.a + by; h.a = a; h.up = 0; h.w = 34; h.lag = 0.3; h.hot = moving ? 1 : 0.6; h.run = 2; if (live) { for (const o of [s.m.floor, s.m.vol]) o.position.set(sin(a) * S.from * 0.8, o.position.y, cos(a) * S.from * 0.8); s.m.turn(a); s.m.fade(0.55); }
      if (live && arcHits(_c.set(0, this.floorAt(P.x, P.z), 0), S.from * 0.7, S.reach, s.a + was, a, S.height, P, this.body)) this.struck(S.dmg, _b.copy(way(a - moving * 0.3, _d)).multiplyScalar(hypot(P.x, P.z)).setY(P.y), S.knock, 'spokes', P);
      if (!live) { if (s.m) s.m = this.unsign(s.m); h.up = 0.3; h.hot = 0; h.w = 6; }
    }
    if (this.now(this.on)) { juice.shake(0.14); this.kick = 1; } if (this.now(this.on - 0.05)) sfx.underStab(1);
    if (t >= end + 0.12) { this.set = null; this.next(); }
  },

  // ---------------------------------------------------------------- Drop
  drop(dt, P) {
    const S = this.skill('drop'), W = this.want, t = this.st; if (this.was === 0) { this.on = this.beat(S.windup); this.snap = this.on + Math.ceil((S.stay + S.lift) / this.Q * 2) / 2 * this.Q; } const down = this.on, lift = down + S.stay, snap = this.snap; W.level = true;
    if (this.was === 0) { this.edge = this.sign('ring', 0, 0, { r: S.reach, inner: S.inner, height: S.height }); this.mid_ = null; sfx.underIn(down * 0.8); }
    if (t < down) { const k = t / down, fall = smooth(0, 1, (t - down + S.falls) / S.falls); this.air = -0.6; this.edge?.set(k); W.rate = 5; W.y = this.rest.y + 0.30 * smooth(0, 0.7, k); W.clench = 0.75 * smooth(0, 0.75, k); if (fall > 0) { W.drop = true; const f = (t - down + S.falls) / S.falls; W.y = mix(this.rest.y + 0.30, this.y0 + S.under, f * f); W.clench = -0.2; } else W.drop = false; for (let k_ = 0; k_ < ARMS; k_++) (this.hand[k_] ||= { at: 'coiled', w: 9 }); return; }
    W.drop = t < down + 0.06; W.rate = 6;
    if (this.now(down)) { this.edge = this.unsign(this.edge); sfx.underDrop(); juice.shake(LOOK.num('underbell-drop-shake', 0.34)); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; this.thud(_b.set(cos(a) * 0.79, 0, sin(a) * 0.79), 0.9); } if (this.inRing(P, S.inner, S.reach, S.height)) this.struck(S.dmg, _b.set(P.x * 0.8, P.y, P.z * 0.8), S.knock, 'drop', P); }
    if (t < lift) { W.y = this.y0 + S.under; W.clench = -0.25; }
    if (t >= down + 0.15 && t < snap) { this.mid_ ||= this.sign('disc', 0, 0, { r: S.middle, height: S.tall }); this.mid_.set((t - down - 0.15) / (snap - down - 0.15)); }
    if (t >= lift && t < snap) { const k = (t - lift) / (snap - lift); W.y = this.rest.y; this.air = -0.6; for (let i = 0; i < ARMS; i++) { const h = this.hand[i]; h.at = 'snap'; h.bow = mix(0.45, 0.62, k); h.end = mix(0.45, 0.6, k); h.up = mix(0.35, 0.10, k); h.w = 11; h.hot = k; h.run = 2 * k; h.light = 1; } }
    if (this.now(snap - 0.1)) sfx.underSnap();
    if (t >= snap) {
      for (const h of this.hand) if (h) { h.bow = 0.10; h.end = 0.05; h.up = 0.02; h.w = 45; h.lag = 0.2; h.hot = max(0, 1 - (t - snap) * 2); }
      if (this.now(snap)) { this.mid_ = this.unsign(this.mid_); juice.shake(0.2); this.thud(_b.set(0, 0, 0), 2); if (floorShapeHits('circle', _c.set(0, this.floorAt(P.x, P.z), 0), S.middle, S.tall, P, this.body)) this.struck(S.snapDmg, _b.set(P.x * 0.3, P.y, P.z * 0.3), S.knock, 'snap', P); }
      if (t > snap + 0.45) this.go('limp');
    }
  },
  inRing(P, inner, outer, height) { const d = hypot(P.x, P.z), R = this.body.radius; return d + R > inner && d - R < outer && P.y - this.floorAt(P.x, P.z) < height; },

  // ---------------------------------------------------------------- Reach
  reach(dt, P) {
    const S = this.skill('reach'), t = this.st, n = min(ARMS, S.times + (this.breaths > 3 ? S.more : 0)), W = this.want; if (this.was === 0) { this.stabs = []; sfx.underRise(1); this.on = this.beat(S.windup); this.at_ = []; for (let i = 0, at = this.on; i < n; at += S.next[i++ % S.next.length] * this.Q) this.at_.push(at); }
    const Q = this.Q, back = S.pull * Q, fuse = S.fuse * Q, out = this.on + Math.ceil((this.at_[n - 1] - this.on + S.rest) / Q * 2) / 2 * Q; W.y = this.rest.y - 0.06; this.air = t < out ? 0.4 : -0.7;
    for (let i = 0; i < n; i++) {
      const hit = this.at_[i], left = hit - t; let s = this.stabs[i];
      if (!s) { if (left > S.shown) continue; const p = this.aim(P, i, left, V()); if (hypot(p.x, p.z) > 1.2) p.multiplyScalar(1.2 / hypot(p.x, p.z)); const k = this.armFor(atan2(p.x, p.z)), h = this.hand[k] = { at: 'stab', p: p.clone(), w: 9, lag: 0.45, hot: 0, run: 0, light: 1 }; s = this.stabs[i] = { p, k, h, m: this.sign('disc', p.x, p.z, { r: S.radius }) }; }
      const { p, h } = s;
      if (left > 0) {
        if (left > S.lock) { this.aim(P, i, left, _b); p.x += clamp(_b.x - p.x, -S.follow * dt, S.follow * dt); p.z += clamp(_b.z - p.z, -S.follow * dt, S.follow * dt); s.m.move(p.x, p.z); }
        const k = 1 - left / S.shown, y = this.floorAt(p.x, p.z), strike = smooth(0.13, 0, left); s.m.set(k); h.p.set(p.x, y + mix(0.42 + 0.1 * k, -0.01, strike), p.z); h.w = left < 0.13 ? 60 : 9; h.lag = left < 0.13 ? 0.1 : 0.45; h.hot = smooth(0, 0.7, k); h.run = k * 1.3; continue;
      }
      if (!s.down) { s.down = true; this.threw('disc', { x: p.x, z: p.z }); this.kick = 0.7; this.tilt?.(p.x, p.z, 0.13); s.m = this.unsign(s.m); h.p.y = this.floorAt(p.x, p.z) - 0.015; h.w = 40; sfx.underStab(0.7 + 0.3 * i / n); juice.shake(0.07); this.thud(_b.copy(p), 0.9); if (blastHits(_c.set(p.x, this.floorAt(p.x, p.z), p.z), S.radius, P, this.body)) this.struck(S.dmg, _c, S.knock, 'reach', P, 0.06, 0.3); }
      h.hot = max(0.15, h.hot - dt * 2);
      // and out again in the order they went in, the hole they leave filling
      const pull = out + i * back, go = pull + fuse;
      if (t >= pull && !s.out) { s.out = true; this.hand[s.k] = null; s.m = this.sign('disc', p.x, p.z, { r: S.burst }); this.fx.puff(_b.copy(p).setY(this.floorAt(p.x, p.z) + 0.02), LOOK.color('underbell-mist', '#8d7a9c'), 0.05, 0.4, 0.4); }
      if (s.out && t < go) s.m?.set((t - pull) / fuse);
      if (t >= go && !s.gone) { s.gone = true; s.m = this.unsign(s.m); sfx.underBurst(); this.thud(_b.copy(p), 1.1); this.fx.burst(_b.copy(p).setY(this.floorAt(p.x, p.z) + 0.01), LOOK.list('underbell-mud-bits', ['#2a211a', '#4a3a2c', '#14100d']), 10, 0.008, 0.8, this.y0); if (blastHits(_c.set(p.x, this.floorAt(p.x, p.z), p.z), S.burst, P, this.body)) this.struck(S.burstDmg, _c, S.knock * 0.7, 'burst', P, 0.09, 0.35); }
    }
    if (t >= out + (n - 1) * back + fuse + 0.1) this.next();
  },

  // ---------------------------------------------------------------- 30%: her bell comes down over the jelly
  settle() {
    const S = this.skill('settle'), W = this.want, t = this.st, k = t / S.time; if (this.was === 0) { this.clearAll(); sfx.underIn(S.time * 0.5); }
    W.rate = 2.2; W.level = true; W.spread = mix(1, S.spread, smooth(0.2, 0.7, k)); W.lamps = mix(0.7, 1, k); this.air = -1; this.gust = 1.5; W.clench = 0.6 * smooth(0, 0.3, k) * smooth(0.5, 0.35, k); W.y = k < 0.42 ? this.rest.y + 0.22 : this.y0 + S.high; W.arms = 'short'; W.view_distance = k < 0.5 ? 1.45 : undefined;
    this.dim(smooth(0.35, 0.95, k)); this.model.uniforms.uInside.value = smooth(0.45, 0.8, k); if (this.now(S.time * 0.62)) { sfx.underDrop(); juice.shake(0.12); this.wash(1); }
    if (k < 1) return; this.part = 3; this.breaths = 0; this.combo = null; this.rest.y = this.y0 + S.high; this.wake8(); this.next();
  },
  // the moon goes out under her (0 as it was .. 1)
  dim(k) {
    const U = this.mire.uniforms, L = this.light0 ||= { sky: U.uSky.value.clone(), moon: U.uMoon.value.clone(), under: U.uUnder.value.clone() }, n = LOOK.num('underbell-dark', 0.62); if (k === this.dimmed) return; this.dimmed = k;
    U.uSky.value.copy(L.sky).multiplyScalar(1 - n * k); U.uMoon.value.copy(L.moon).multiplyScalar(1 - 0.92 * k); U.uUnder.value.copy(L.under).multiplyScalar(1 - 0.3 * k);
  },

  // ---------------------------------------------------------------- Pulse
  pulse(dt, P) {
    const S = this.skill('pulse'), T = this.skill('toll'), W = this.want, t = this.st, n = this.breaths > 3 ? S.more : S.times, in0 = T.from * 0.8; W.arms = 'short';
    if (this.was === 0) { const on = this.beat(S.windup); this.pairs = Array.from({ length: n }, (_, i) => { const m = S.meet[i % S.meet.length], at = on + i * 2 * this.Q; return { at, out: at - (m - in0) / S.speed, in: at - (S.far - m) / S.speed }; }); }
    this.air = 0; let beat = 0;
    for (const p of this.pairs) {
      for (const [way_, go] of [['out', p.out], ['in', p.in]]) {
        const left = go - t, key = 'm_' + way_; if (left > 0 && left < 0.5) { p[key] ||= way_ === 'out' ? this.sign('disc', 0, 0, { r: T.from, height: T.height }) : this.sign('ring', 0, 0, { r: S.far, inner: S.far - 0.1, height: T.height }); p[key].set(1 - left / 0.5); }
        if (left <= 0 && !p[way_ + '_']) { p[way_ + '_'] = true; if (p[key]) this.unsign(p[key]); if (way_ === 'out') { this.threw('wave'); this.wave(in0, S.far, S.speed, 1, false); sfx.underToll(); this.kick = 1; } else { this.wave(S.far, 0, S.speed, -1, false); sfx.underStab(0.8); } }
      }
      const by = p.at - t; if (abs(by) < 0.3) beat = max(beat, 1 - abs(by) / 0.3); if (this.now(p.at)) { juice.shake(0.06); this.kick = 1; }
    }
    W.clench = -0.25 + 0.9 * beat; W.lamps = 0.6 + 0.7 * beat;
    if (t >= this.pairs.at(-1).at + 0.35) this.next();
  },

  // ---------------------------------------------------------------- the Kept
  keep(dt, P) {
    const S = this.skill('kept'), t = this.st, W = this.want, n = min(S.most, this.breaths < 3 ? 1 : this.breaths < 6 ? 2 : 3), end = this.breath; W.arms = 'short';
    if (this.was === 0) { this.kept.call(n, S); sfx.underKept(); for (const k of this.kept.list.slice(0, n)) for (let j = 5; j < 48; j += 9) this.threw('disc', { x: k.way[j * 3], z: k.way[j * 3 + 2] }); } this.air = t < end * 0.5 ? 0.5 : -0.7; if (this.now(end * 0.55)) this.kept.back(S);
    if (this.kept.tick(dt, P, S, this.body)) this.struck(S.dmg, _b.copy(this.kept.where), S.knock, 'kept', P);
    if (t >= end && !this.kept.busy) this.next();
  },

  // ---------------------------------------------------------------- the Held breath
  hold(dt, P) {
    const S = this.skill('held'), W = this.want, t = this.st, hush = S.hush, all = hush + S.time; W.arms = 'short';
    if (this.was === 0) { this.clearAll(); this.snuffed = 0; sfx.underHold(hush); this.scatter(S.count, S.edge, this.model.roots.filter((A) => A.lives).map((A) => { A.point(11, _b); return atan2(_b.z, _b.x); })); this.kept.stand(S.kept, S.wide); }
    if (t < hush) {                                          // nothing moves but her lamps, going out
      this.air = 0; W.clench = 0.35 + 0.1 * sin(t * 2); const k = Math.floor(t / hush * (ARMS + 0.5)); for (; this.snuffed < min(k, ARMS); this.snuffed++) { sfx.underLampOff(this.snuffed); }
      for (let i = 0; i < ARMS; i++) this.hand[i] = i < this.snuffed ? { at: 'coiled', w: 3, light: 0.02 } : null; if (t > hush - S.shown) { this.mid_ ||= this.sign('disc', 0, 0, { r: S.middle, height: 0.4 }); this.mid_.set((t - hush + S.shown) / (S.shown + S.time * 0.8)); this.kept.shown((t - hush + S.shown) / S.shown); }
      this.kept.tick(dt, P, S, this.body); return;
    }
    if (this.now(hush)) { sfx.underIn(S.time); this.recall(0, S.home); this.wave(S.edge + 0.05, 0.2, S.speed, -1, false); juice.shake(0.25); this.kept.rush(); }
    if (t < all) { this.air = -1; this.gust = S.pull; W.clench = -0.3; W.lamps = 1.4 * (t - hush) / S.time; if (this.now(hush + 0.05)) this.hand.fill(null); this.mid_?.set((t - hush + S.shown) / (S.shown + S.time * 0.8)); }
    if (this.kept.tick(dt, P, S, this.body)) this.struck(S.keptDmg, _b.copy(this.kept.where), S.knock, 'kept', P);
    if (this.now(hush + S.time * 0.8 - 0.1)) sfx.underSnap();
    if (this.now(hush + S.time * 0.8)) { this.mid_ = this.unsign(this.mid_); juice.shake(0.3); this.thud(_b.set(0, 0, 0), 2); if (floorShapeHits('circle', _c.set(0, this.floorAt(P.x, P.z), 0), S.middle, 0.4, P, this.body)) this.struck(S.dmg, _b.set(P.x * 0.3, P.y, P.z * 0.3), S.knock, 'held', P); }
    if (t >= all) { this.dropSeeds(); this.kept.away(); this.go('limp'); }
  },

  // ---------------------------------------------------------------- what she has let go of, whatever she is doing now
  tick(dt, P) {
    const T = this.skill('toll'), S = this.skill('sting');
    if (this.over && this.st > this.late) { const t = this.st - this.late; if (this.over === 'toll') this.ringUp_(t); else this.sow(t, S.windup, S.fewer, this.breath * 0.45); }
    let best = null;
    for (const w of this.waves) if (w.on) {
      w.t += dt; w.was = w.r; w.r += w.dir * w.speed * dt * (w.back ? T.faster : 1); const U = w.m.material.uniforms, in_ = smooth(0, 0.2, w.t);
      if (w.dir > 0 && w.r >= w.far) { w.r = w.far; if (!w.home) w.on = false; else { w.dir = -1; w.back = 1; w.hit = false; w.t = 0.2; } }
      if (w.home && !w.sung && (w.back ? 0 : (w.far - w.r) / w.speed) + ((w.back ? w.r : w.far) - 0.16) / (w.speed * T.faster) < 1.6) { w.sung = true; sfx.underTollBack(); }
      if (w.dir < 0 && w.r <= 0.16) w.on = false; w.m.visible = w.on; const high = T.height * in_ * smooth(0.12, 0.26, w.r); U.uR.value = w.r; U.uHigh.value = high; U.uDir.value = w.dir; U.uGlow.value = LOOK.num('warning-floor-glow', 1.45); if (!best || w.r > best.r) best = w; best.high = high * 0.7;
      if (w.on && !w.hit && high > T.height * 0.5 && ringHits(_c.set(0, this.floorAt(P.x, P.z), 0), min(w.was, w.r) - 0.015, max(w.was, w.r) + 0.015, T.height, P, this.body)) { w.hit = true; this.struck(T.dmg, _b.set(P.x * (w.dir > 0 ? 0.5 : 1.5), P.y, P.z * (w.dir > 0 ? 0.5 : 1.5)), T.knock, 'toll', P, 0.05, 0.3); }
    }
    const q = this.ripple; if (q) { q.t += dt; q.r += q.way * 2.6 * dt; if (q.t > 0.35) this.ripple = null; }      // (each blow of Drum runs through her)
    this.swell = this.part === 1 ? best || (q && { r: max(0.02, q.r), high: 0.014 * (1 - q.t / 0.35) }) : null;
    for (let i = this.seeds.length - 1; i >= 0; i--) {
      const s = this.seeds[i], p = s.m.position; s.t += dt;
      if (!s.home) { s.r += (s.edge - s.r) * (1 - exp(-S.out * dt)); if (this.state !== 'hold') s.a += 0.05 * dt * (s.own - 0.5); } else if (s.t > s.wait) { s.v = min(s.speed, s.v + 1.6 * dt * s.speed); s.r -= s.v * dt; s.a += s.spin * dt * s.v / max(0.25, s.r) * 0.5; } else s.r += 0.05 * dt;
      const x = cos(s.a) * s.r, z = sin(s.a) * s.r, y = this.floorAt(x, z) + S.high + 0.008 * sin(this.t * 3 + s.own * 9); s.y0 += (y - s.y0) * (1 - exp(-3.5 * dt)); p.set(x, s.y0, z); this.fx.orbTick(s.m, dt, s.home && s.t < s.wait ? 1.5 : 1);
      if (blastHits(p, S.size, P, this.body)) { this.struck(S.dmg, _b.copy(p), S.knock, 'sting', P, 0.03, 0.25); this.fx.impact(p, this.color, 0.02, 8); s.r = -1; }
      if (s.r <= 0.12) { this.fx.free(s.m); this.seeds.splice(i, 1); }
    }
  },
  ringUp_(t) { const S = this.skill('toll'), wind = S.windup; if (t < wind) { this.ring_ ||= this.sign('disc', 0, 0, { r: S.from, height: S.height }); this.ring_.set(t / wind); } else if (this.ring_) { this.ring_ = this.unsign(this.ring_); this.threw('wave'); this.wave(S.from * 0.8, S.reachDown, S.speed, 1); sfx.underToll(); this.thud(_b.set(0, 0, 0), 1); } },
  clearAll() { this.clearWarnings(); this.signs.length = 0; this.dropSeeds(); for (const w of this.waves) { w.on = false; w.m.visible = false; } this.kept.away(); this.edge = this.ring_ = this.mid_ = this.set = this.wide = this.over = this.combo = this.home_ = null; this.thrown.length = 0; this.hand.fill(null); },

  // ---------------------------------------------------------------- beaten
  die() {
    if (this.dead) return; this.dead = true; this.open = false; this.clearAll(); this.queue.length = 0; this.held = 0; this.model.uniforms.uWave.value.y = 0; sfx.underFree(); this.go('home'); this.air = 0; this.from = { y: this.model.at.y, part: this.part, q: this.model.q.clone() };
  },
  home(dt, P) {                                              // she stops in the middle of a breath; the Elderbell's beat comes down the great root, and she takes it up
    const M = this.model, W = this.want, t = this.st, U = M.uniforms.uState.value, S = this.skill('home'), F = this.from; this.air = this.flow = 0; W.level = true; W.lamps = t < S.still ? 0.12 : 1.1 * smooth(S.still, S.still + 2, t); W.clench = 0.2;
    if (t < S.still) { W.y = F.y; W.dome = F.part === 1 && !this.off ? 0 : 1; W.spread = M.skin.wide_; return; }
    this.look(P, dt, 1.6); const on = t - S.still, k = on / S.beat, near = k % 1, beat = exp(-near * 5) * smooth(0, 0.04, near); if (Math.floor(k) !== this.beats) { if (this.beats = Math.floor(k)) sfx.underBeat(); this.mire.weave?.pulse(0, 0, 1); }
    M.roots[3].hot = max(M.roots[3].hot, 1); U.x = 1.3 * smooth(0.6, 3.6, on); U.w = 1 - smooth(0.4, 3.0, on); U.y = max(0, U.y - dt); W.clench = 0.7 * beat; M.uniforms.uInside.value *= exp(-2 * dt); this.dim(this.dimmed ? max(0, this.dimmed - dt * 0.6) : 0); this.mire.refill?.(smooth(1.5, 5.5, on));
    // up and over, back onto her back, open like a flower
    if (F.part > 1 || this.off) { const v = smooth(1.0, 3.6, on), a = PI * (1 - v); this.axis ||= new THREE.Vector3(F.q.x, F.q.y, F.q.z).normalize(); (this.q0 ||= new THREE.Quaternion()).setFromAxisAngle(this.axis, a); W.drop = true; W.dome = on > 2.0 ? 0 : 1; W.rate = 2; W.spread = 1; W.y = mix(F.y, this.y0 + LIES, smooth(0.2, 3.9, on)) + 0.62 * sin(PI * smooth(0.0, 3.9, on)); W.arms = on < 2.4 ? 'short' : null; if (on > 2.3 && this.part > 1) this.part = 1, this.off = true, this.rest.y = this.y0 + LIES; W.curl = 0.32 + 0.3 * beat; }
    else W.curl = 0.32 + 0.3 * beat;
    for (const A of M.roots) A.loose = max(0, A.loose - dt * 0.8);
    // the jelly is let down gently beside her
    const d = hypot(P.x, P.z) || 1e-3, room = 1.16; if (d < room && on > 0.4 && (F.part > 1 || this.off)) { const go = min(room - d, 0.55 * dt); P.x += P.x / d * go; P.z += P.z / d * go; }
    // and the lights of the ones she kept rise and go home along the great root; one stops by the jelly
    if (on > 2.6 && on < 6.6 && (this.soulT = (this.soulT || 0) - dt) < 0) { this.soulT = 0.16; this.kept.soul(this.souls = (this.souls || 0) + 1); sfx.underSoul(this.souls % 5); }
    if (on > 3.4 && !this.bloomed) { this.bloomed = true; sfx.underBloom(5); this.wash(1.6); } this.kept.drift(dt, P, on);
    W.view_distance = 1.5 - 0.35 * smooth(3, 7, on); W.view_pitch = 0.5 - 0.08 * smooth(3, 7, on); W.view_ahead = 0.45;   // (and nearer, once she is herself)
  },
};
const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };

// a low wave: a ring with a rounded back and a curling face, lying on whatever is under it
function waveShape() {
  const at = [], ix = [], n = 128, m = 8; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { at.push(i / n * TAU, j / m, 0); if (i && j) { const k = i * (m + 1) + j; ix.push(k - m - 2, k - 1, k, k - m - 2, k, k - m - 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); return g;
}
function waveMaterial(color) {
  return new THREE.ShaderMaterial({
    name: 'the wave she rings', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uColor: { value: new THREE.Color(color) }, uR: { value: 0.2 }, uHigh: { value: 0.05 }, uDir: { value: 1 }, uGlow: { value: 1.4 }, uHills: { value: null }, uHillsMap: { value: new THREE.Vector2() } },
    vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform sampler2D uHills; uniform vec2 uHillsMap; uniform float uR, uHigh, uDir; varying vec2 vOn; varying vec3 vN, vAt;
      void main() { float a = position.x, u = position.y, up = sin(u * 3.14159) , lean = uDir * (u - 0.5) * 0.085 + uDir * up * up * 0.018; float r = uR + lean; vec2 p = vec2(cos(a), sin(a)) * r; float y = texture2D(uHills, p * uHillsMap.x + uHillsMap.y).r;
        vAt = vec3(p.x, y + 0.004 + uHigh * up * (1.0 + 0.08 * sin(a * 11.0 + uR * 20.0)), p.y); vN = normalize(vec3(cos(a) * cos(u * 3.14159) * -uDir, sin(u * 3.14159) + 0.2, sin(a) * cos(u * 3.14159) * -uDir)); vOn = vec2(a, u); vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 uColor; uniform float uGlow; varying vec2 vOn; varying vec3 vN, vAt;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 eye = normalize(cameraPosition - vAt); float rim = 1.0 - abs(dot(normalize(vN), eye)), crest = smoothstep(0.45, 0.62, vOn.y) * smoothstep(0.82, 0.66, vOn.y), foot = smoothstep(0.0, 0.18, vOn.y) * smoothstep(1.0, 0.86, vOn.y), line = smoothstep(0.80, 0.9, vOn.y) * smoothstep(1.0, 0.93, vOn.y);
        float a = foot * (0.20 + 0.35 * rim) + 0.5 * crest; gl_FragColor = vec4(uColor * uGlow * (foot * (0.14 + 0.5 * rim * rim) + 0.95 * crest + 0.8 * line) + vec3(0.9, 0.95, 1.0) * crest * 0.35, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a = min(0.85, a);
      }`,
  });
}
