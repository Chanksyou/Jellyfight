// What the Stillclaw does to the pan, the light and the air round its fight (src/stillclaw.js makes one, moves it on after the crab, and drives it): the shore itself answers it.
//
//   quake(x, z, power)          the plates of the pan heave outward from there, one after another, light and salt coming up between them, and drop back exactly level. Only what is drawn:
//                               the height picture moves (stillclaw-pan.js), so the ground, the Warnings, the shade and the standing salt all go up together, and what is stood on does not
//   scar(x, z, r, yaw, len)     the floor broken there, a crater or a trench, for `LASTS` s; the oldest closes early when there are more than SCARS
//   spray(at, dir, power)       slabs thrown up along `dir`: they tumble, bounce and lie a while; and dust, low and fast along the floor
//   kick(dir, power)            the camera is knocked that way and comes back
//   dark(k, secs)               the night closes in, 0 the shore's own .. 1. The moon, its glow and the edge of the world stay, so the crab stands black against them
//   gust(k)                     a salt storm walls the pan in, 0..1, and now and then tears across it. It goes the way of the shore's one wind
//   beat(k)                     its seams, and the cracks under it, beat like a heart, 0..1: faster in each part of the fight
// Dark, gust and beat follow the parts of the fight (--stillclaw-dark, -gust, -beat, -heart-rate) until the fight sets one itself. Beaten, all of it lets go; `reset` puts the shore back as it was, to the last bit.
// Reduce effects: nothing heaves, beats or tears across. Costs: the slabs and the storm are a draw each, the rest is in what is drawn already; nothing is made in a frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { SCARS } from './stillclaw-pan.js';
import { slabs } from './stillclaw-salt.js';

const { sin, cos, hypot, max, min, exp, PI } = Math, TAU = PI * 2, V = () => new THREE.Vector3(), _a = V(), _b = V(), clamp = (x) => max(0, min(1, x));
let random = rng(97);                                                     // (dice of its own, thrown anew each fight: what is only seen never changes what the fight does next)
const WAVES = 6, FAST = 2.7, HIGH = 0.05, MOST = 0.045, ONE = 0.62;       // waves at once; m/s outward; m a plate lifts at the blow, and at most (over 5 cm a Warning on it would lie flat again: vfx.js); s from a plate's first stir to level
const LASTS = 8, CHUNKS = 64, RIM = 9;                                             // s a scar stays; slabs in the air and on the floor, and round a scar
const pulse = (x, at, wide) => exp(-(((x - at) / wide) ** 2));
// how far up a plate is, `a` s after the wave has come to it: thrown up, dropped, and once more a little; and how it leans, up on the side the blow is on, then on the other
const up = (a) => a < 0.09 ? smooth(0, 0.09, a) : a < 0.38 ? 1 - smooth(0.12, 0.38, a) : 0.16 * sin(PI * (a - 0.38) / (ONE - 0.38)), lean = (a) => sin(a / ONE * PI * 3) * (1 - a / ONE) ** 1.5;

export class Dread {
  constructor(scene, shore, boss) {
    random = rng(97); this.scene = scene; this.shore = shore; this.boss = boss; const pan = this.pan = shore.rise.pan, part = (key) => shore.parts.find((p) => p[key]), U = shore.uniforms; this.air = part('puff'); const F = this.F = pan.f;
    const n = (name, d) => LOOK.nums('stillclaw-' + name, d); this.by = { dark: n('dark', [0.35, 0.6, 0.88]), gust: n('gust', [0.35, 0.65, 1]), beat: n('beat', [0.35, 0.65, 1]) }; this.rate = n('heart-rate', [58, 84, 124]); this.night = n('night', [0.62, 0.74, 0.72, 0.5, 0.4, 0.35]);
    // the shore's own light, once and for all: what the dark is taken off, and what comes back
    this.day = shore.day ||= { night: U.uNight.value, haze: U.uHaze.value.clone(), mist: U.uMist.value.clone(), hazeK: U.uHazeK.value, low: U.uAirLow.value.clone(), high: U.uAirHigh.value.clone(), root: U.uRoot.value.clone(), jelly: U.uJellyLight.value, moon: this.air.sky.full.clone(), wind: shore.wind.k, lamps: shore.root.children.filter((o) => o.isLight).map((o) => [o, o.intensity]) };
    this.waves = Array.from({ length: WAVES }, () => ({ t: -1, x: 0, z: 0, p: 0 })); this.scars = Array.from({ length: SCARS }, () => ({ t: 99 }));
    this.plates = pan.own.map((T) => ({ x: T.x, z: T.z, on: false, k: Int32Array.from(T.squares, (s) => s.k), sx: Float32Array.from(T.squares, (s) => s.x), sz: Float32Array.from(T.squares, (s) => s.z), much: smooth(1.62, 1.38, hypot(T.x, T.z)) })).filter((T) => T.much > 0);
    this.bits = Array.from({ length: CHUNKS }, () => ({ t: 9, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tx: 0, tz: 0, a: 0, sx: 0, sz: 0, w: 0, h: 0, d: 0, own: 0, down: false })); this.next = 0; this.rims = Array.from({ length: SCARS * RIM }, () => ({ x: 0, z: 0, a: 0, lean: 0, w: 0, h: 0, own: 0 })); this.bit = LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']);
    this.chunks = slabs(shore, CHUNKS + SCARS * RIM, 'salt the Stillclaw threw up'); const C = this.chunks.material.uniforms; C.uPale = { value: lit('stillclaw-rubble-pale', '#a4abb6') }; C.uDeep = { value: lit('stillclaw-rubble-deep', '#333c48') }; scene.add(this.chunks); for (const m of [this.chunks, boss.salt?.mesh]) if (m) rides(m.material, pan.y);
    this.storm = storm(U, F.uStorm); scene.add(this.storm); this.reset();
  }

  quake(x, z, power = 1) { if (juice.calm || !(power > 0)) return; let w = this.waves[0]; for (const o of this.waves) if (o.t < 0) { w = o; break; } else if (o.t > w.t) w = o; w.t = 0; w.x = x; w.z = z; w.p = min(1.5, power); }
  scar(x, z, r, yaw = 0, len = 0) {
    let i = 0; for (let k = 0; k < SCARS; k++) if (this.scars[k].t > this.scars[i].t) i = k; this.scars[i].t = 0;
    this.F.uScar.value[i].set(x, z, r, 0); const s = sin(yaw), c = cos(yaw); this.F.uScarWay.value[i].set(s, c, len, random());
    // its lips: slabs of the floor pushed up and out, all the way round
    for (let k = 0; k < RIM; k++) { const b = this.rims[i * RIM + k], a = (k + 0.7 * random()) / RIM * TAU, u = sin(a), v = cos(a), l = len * (0.5 + 0.5 * v) * (len ? 1 : 0), o = r * (0.92 + 0.25 * random()); b.x = x + s * (v * o + l) + c * u * o; b.z = z + c * (v * o + l) - s * u * o; b.a = Math.atan2(s * v + c * u, c * v - s * u); b.lean = 0.75 + 0.45 * random(); b.w = 0.035 + 0.035 * random(); b.h = 0.022 + 0.020 * random(); b.own = random() * 60; }
  }
  spray(at, dir, power = 1) {
    const y = this.pan.y, n = Math.round(5 + 9 * min(1.5, power)), l = hypot(dir.x, dir.z) || 1, dx = dir.x / l, dz = dir.z / l, some = min(1, hypot(dir.x, dir.z)), { air } = this;
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next = (this.next + 1) % CHUNKS], a = random() * TAU, big = random() ** 2, v = (0.25 + 0.75 * random()) * (0.6 + 0.6 * power), side = 0.55 + 0.45 * (1 - some);
      b.t = 0; b.life = 2.2 + 2 * random(); b.down = false; b.x = at.x + sin(a) * 0.04; b.y = y + 0.02; b.z = at.z + cos(a) * 0.04; b.vx = dx * v * some + sin(a) * v * side; b.vz = dz * v * some + cos(a) * v * side; b.vy = (0.9 + 1.5 * random()) * (0.55 + 0.45 * power) * (1 - 0.35 * big);
      b.tx = random() * 6; b.tz = random() * 6; b.a = random() * TAU; b.sx = (random() - 0.5) * 26; b.sz = (random() - 0.5) * 26; b.w = 0.014 + 0.034 * big; b.h = 0.022 + 0.05 * big; b.d = 0.012 + 0.024 * big; b.own = random() * 60;
    }
    // the dust: a sheet of it low along the floor, faster than anything runs, and a gout of it standing where the blow fell
    for (let i = 0, m = Math.round(7 + 6 * power); i < m; i++) { const a = (i + random()) / m * TAU, u = (0.9 + 0.9 * random()) * (0.6 + 0.5 * power), X = sin(a) + dx * some * 0.9, Z = cos(a) + dz * some * 0.9; air.puff(0, at.x + sin(a) * 0.05, y + 0.02, at.z + cos(a) * 0.05, X * u, 0.02, Z * u, 0.05, 0.15 + 0.08 * random() * power, 0.7 + 0.5 * random(), 0.30); }
    for (let i = 0; i < 3 + 2 * power; i++) air.puff(0, at.x + (random() - 0.5) * 0.08, y + 0.03, at.z + (random() - 0.5) * 0.08, dx * some * 0.3 + (random() - 0.5) * 0.3, 0.5 + 0.8 * random() * power, dz * some * 0.3 + (random() - 0.5) * 0.3, 0.02, 0.09 + 0.05 * random(), 0.8 + 0.5 * random(), 0.5);
  }
  kick(dir, power = 1) { juice.punch(dir, 1.3 * power); juice.fovKick(-1.6 * power); }
  dark(k, secs = 1) { this.told.dark = true; this.ease('dark', k, secs); }
  gust(k, secs = 1.5) { this.told.gust = true; this.ease('gust', k, secs); }
  beat(k, secs = 1) { this.told.beat = true; this.ease('beat', k, secs); }
  ease(name, k, secs) { const e = this.on[name]; e.from = e.k; e.to = clamp(k); e.t = 0; e.secs = max(1e-3, secs); }

  update(dt, P) {
    const { boss, on, F, day, shore } = this, U = shore.uniforms, calm = juice.calm;
    if (boss.dead ? this.part !== 0 : this.part !== boss.part) { this.part = boss.dead ? 0 : boss.part; for (const n in on) if (!this.part) this.ease(n, 0, n === 'dark' ? 4.5 : 1.6); else if (!this.told[n]) this.ease(n, this.by[n][this.part - 1], n === 'dark' ? 3.5 : 2.5); }
    for (const n in on) { const e = on[n]; if (e.t < e.secs) { e.t += dt; e.k = e.t >= e.secs ? e.to : e.from + (e.to - e.from) * smooth(0, 1, e.t / e.secs); } }

    // its heart: lub, dub, and a wait. What its seams and the cracks under it have of it
    const M = boss.model, S = M.skin.uniforms, was = this.phase, rate = this.rate[max(0, this.part - 1)] / 60; this.phase = (this.phase + dt * rate) % 1; if (this.phase < was && on.beat.k > 0.02) sfx.stillHeart?.(on.beat.k);
    const x = this.phase, heart = on.beat.k * (calm ? 0.35 : pulse(x, 0.08, 0.055) + 0.75 * pulse(x, 0.32, 0.075)); S.uCracks.value *= 1 - 0.45 * on.beat.k; S.uCracks.value += 0.9 * heart; S.uSick.value = 1 + 0.7 * heart - 0.25 * on.beat.k;
    F.uBeat.value.x = M.at.x; F.uBeat.value.y = M.at.z; F.uBeat.value.z = heart;

    // the storm: hard, and now and then harder, right across
    if ((this.wait -= dt) <= 0 && on.gust.k > 0.3 && !calm) { this.wait = 5 + 5 * random() - 2 * on.gust.k; this.surge = 0; }
    this.surge += dt; const tears = on.gust.k * smooth(0, 0.5, this.surge) * smooth(2.4, 1.4, this.surge), W = shore.wind; W.k = day.wind * (1 + 0.5 * on.gust.k + 0.7 * tears); this.slid += dt * (0.9 + 1.5 * on.gust.k + 1.4 * tears);
    this.storm.visible = on.gust.k > 0.01; F.uStorm.value.set(on.gust.k, tears, this.slid);
    if (tears > 0.3 && (this.spit -= dt) <= 0 && this.air.live < 44) { this.spit = 0.05; const s = (random() - 0.5) * 2.2, b = 0.2 + 0.9 * random(); this.air.puff(0, -W.x * b - W.z * s, this.pan.y + 0.03 + 0.10 * random(), -W.z * b + W.x * s, W.x * 2.6, 0.03, W.z * 2.6, 0.05, 0.17, 0.9, 0.3 * tears); }
    this.paint(on.dark.k, on.gust.k); this.heave(dt, P); this.close(dt); this.tumble(dt); this.breathe(dt);
  }

  // the light of the shore at `k` dark, in a storm of `g`
  paint(k, g) {
    if (k === this.was.k && g === this.was.g) return; this.was.k = k; this.was.g = g; const U = this.shore.uniforms, D = this.day, [sky, moon, haze, air, root, lamp] = this.night;
    U.uNight.value = D.night * (1 - sky * k); this.air.sky.full.copy(D.moon).multiplyScalar(1 - moon * k); U.uMoon.value.copy(this.air.sky.full); U.uHaze.value.copy(D.haze).multiplyScalar(1 - haze * k); U.uMist.value.copy(D.mist).multiplyScalar(1 - haze * k); U.uHazeK.value = D.hazeK * (1 + 0.25 * k + 0.45 * g); U.uAirLow.value.copy(D.low).multiplyScalar(1 - air * k); U.uAirHigh.value.copy(D.high).multiplyScalar(1 - air * k);
    U.uRoot.value.copy(D.root).multiplyScalar(1 - root * k); U.uJellyLight.value = D.jelly * (1 + 0.8 * k); for (const [o, v] of D.lamps) o.intensity = v * (1 - lamp * k);
  }

  // the waves in the floor. The ground never comes up over the jelly's feet: round it the plates give way
  heave(dt, P) {
    let any = false; for (const w of this.waves) if (w.t >= 0) { w.t += dt; if (w.t > 2.9 / FAST + ONE) w.t = -1; else any = true; } if (!any && !this.heaving) return;
    const { H } = this.pan.land, pic = this.shore.uniforms.uLand.value, D = pic.image.data, half = THREE.DataUtils.toHalfFloat, air = max(0, P.y - this.pan.y);
    for (const T of this.plates) {
      let y = 0, gx = 0, gz = 0; for (const w of this.waves) {
        if (w.t < 0) continue; const dx = T.x - w.x, dz = T.z - w.z, d = hypot(dx, dz), a = w.t - max(0, d - 0.08) / FAST; if (a <= 0 || a >= ONE) continue;
        const h = w.p * HIGH * T.much / (1 + 1.5 * d), s = -h * 5 * lean(a) / max(0.06, d); y += h * up(a); gx += dx * s; gz += dz * s;
        if (a - dt <= 0 && h > 0.012 && random() < 0.5) this.boss.fx.burst(_a.set(T.x - dx / max(0.06, d) * 0.1, this.pan.y + 0.015, T.z - dz / max(0.06, d) * 0.1), this.bit, 2, 0.004, 0.55 * w.p, this.pan.y);
      }
      const moves = y !== 0 || gx !== 0 || gz !== 0; if (!moves && !T.on) continue; T.on = moves; const { k, sx, sz } = T;
      for (let i = 0; i < k.length; i++) { const q = k[i]; if (!moves) { D[q * 2] = half(H[q]); continue; } const feet = air + 0.4 * max(0, hypot(sx[i] - P.x, sz[i] - P.z) - 0.05); D[q * 2] = half(H[q] + max(-0.02, min(MOST, feet, y + (sx[i] - T.x) * gx + (sz[i] - T.z) * gz))); }
    }
    pic.needsUpdate = true; this.heaving = any; this.F.uBeat.value.w = any ? 1 : 0;
  }
  close(dt) { for (let i = 0; i < SCARS; i++) { const s = this.scars[i], v = this.F.uScar.value[i]; if (s.t > LASTS) { v.w = 0; continue; } s.t += dt; v.w = smooth(0, 0.05, s.t) * smooth(LASTS, LASTS - 2.5, s.t); } }

  tumble(dt) {
    const m = this.chunks, { land } = this.pan; let n = 0;
    for (const b of this.bits) {
      if (b.t >= b.life) continue; b.t += dt;
      if (!b.down) {
        b.vy -= 5.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.tx += b.sx * dt; b.tz += b.sz * dt;
        const floor = land.at(b.x, b.z) + b.d * 0.4; if (b.y < floor && b.vy < 0) { b.y = floor; if (b.vy > -0.55) { b.down = true; b.tx = 1.45 * Math.sign(b.sx || 1); b.tz = 0.2 * sin(b.own); } else { b.vy *= -0.38; b.vx *= 0.6; b.vz *= 0.6; b.sx *= 0.6; b.sz *= 0.6; } }
      }
      const k = 1 - smooth(b.life - 0.6, b.life, b.t); m.lay(n++, _b.set(b.x, b.y - (1 - k) * 0.01, b.z), b.tx, b.a, b.tz, b.w * k, b.h * k, b.d * k, b.own, 0, 0, 0);
    }
    for (let i = 0; i < SCARS; i++) { const k = this.F.uScar.value[i].w; if (k > 0) for (let j = i * RIM; j < (i + 1) * RIM; j++) { const b = this.rims[j]; m.lay(n++, _b.set(b.x, this.pan.y - 0.006 - 0.02 * (1 - k), b.z), b.lean * k, b.a, 0, b.w, b.h, b.w * 0.5, b.own, 0, 0, 0); } }
    m.send(n);
  }

  // steam, out of its mouth: hard when it roars, slow when it rests
  breathe(dt) {
    const M = this.boss.model, open = max(M.want.roar || 0, M.now.mouth || 0), rests = this.boss.state === 'rest' || this.boss.open; if (this.boss.dead || (this.puffs -= dt) > 0 || !(open > 0.45 || rests) || this.air.live > 50) return;
    const hard = open > 0.45 ? open : 0; this.exhale = (this.exhale + 1) % 6; this.puffs = hard ? 0.05 : this.exhale ? 0.06 : 1.5; M.out((random() - 0.5) * 0.05, -0.02, 0.25, _a); const v = hard ? 0.7 + 0.8 * hard : 0.28, s = hard ? 0.35 : 0.08, { ahead } = M;
    this.air.puff(0, _a.x, _a.y, _a.z, ahead.x * v + (random() - 0.5) * s, ahead.y * v + 0.05 + (random() - 0.5) * s, ahead.z * v + (random() - 0.5) * s, 0.018, hard ? 0.12 : 0.07, 0.8 + 0.4 * random(), hard ? 0.42 : 0.3);
  }

  warm() { this.storm.visible = true; this.chunks.lay(0, _b.set(0, this.pan.y, 0.4), 0, 0, 0, 0.02, 0.02, 0.02, 0, 0, 0, 0); this.chunks.send(1); }
  // all of it as it was
  reset() {
    const { F, shore } = this; this.on = { dark: { k: 0, from: 0, to: 0, t: 1, secs: 1 }, gust: { k: 0, from: 0, to: 0, t: 1, secs: 1 }, beat: { k: 0, from: 0, to: 0, t: 1, secs: 1 } }; this.told = {}; this.part = -1; this.phase = 0; this.wait = 4; this.surge = 9; this.slid = this.spit = this.puffs = this.exhale = 0; this.was = { k: -1, g: -1 };
    for (const w of this.waves) w.t = -1; for (const T of this.plates) if (T.on) this.heaving = true; if (this.heaving) this.heave(0, _a.set(0, 9, 0)); for (const s of this.scars) s.t = 99; this.close(0); for (const b of this.bits) b.t = b.life = 0; this.tumble(0);
    this.paint(0, 0); shore.wind.k = this.day.wind; F.uBeat.value.set(0, 0, 0, 0); F.uStorm.value.set(0, 0, 0); this.boss.model.skin.uniforms.uSick.value = 1; this.storm.visible = false;
  }
  dispose() { this.reset(); for (const m of [this.storm, this.chunks]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); } }
}

// slabs of salt that go up with the plate they stand on (y0: the pan's own height)
function rides(m, y0) {
  const at = 'vW = (modelMatrix * w).xyz;'; if (!m.vertexShader.includes(at)) throw new Error('stillclaw-dread: the salt has no ' + at); if (m.uniforms.uLand0) return;
  m.uniforms.uLand0 = { value: y0 }; m.vertexShader = `uniform highp sampler2D uLand; uniform float uLand0;\n${m.vertexShader.replace(at, () => `${at} vW.y += max(0.0, texture2D(uLand, instanceMatrix[3].xz * ${(0.5 / HALF).toFixed(6)} + 0.5).r - uLand0) * step(length(instanceMatrix[3].xz), 1.34);`)}`;
}

// the storm: two skins of blown salt round the pan, on the far side of it only (nothing is drawn of what is near the eye). Where they run along the wind they tear past in streaks, and where they stand across it they roll up in billows
function storm(shared, storms) {
  const g = new THREE.BufferGeometry(), at = [], ix = [], nu = 72, nv = 5; for (const skin of [1, 0]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = at.length / 3; at.push(i / nu, j / nv, skin); if (i && j) ix.push(k - nu - 2, k - nu - 1, k, k - nu - 2, k, k - 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'the Stillclaw\'s storm', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...shared, uStorm: storms, uDust: { value: lit('stillclaw-storm', '#8d94a3') }, uThick: { value: LOOK.num('stillclaw-storm-thick', 0.8) } },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform highp sampler2D uLand; uniform vec3 uStorm;      // how hard it blows, how hard it tears across just now, how far it has slid (m)
varying vec3 vP; varying vec4 vOn;
${SHARED}
void main() {
  float a = position.x * 6.2831853, skin = position.z; vec2 way = vec2(cos(a), sin(a)), p = way * (mix(1.78, 2.5, skin) + 0.5 * (texture2D(uNoise, way * 0.31 + uT * 0.006).r - 0.5));
  float tall = mix(0.36, 0.66, skin) * (0.35 + 0.65 * uStorm.x) * (0.55 + 0.9 * texture2D(uNoise, way * 0.23 + uT * 0.011 + skin * 0.4).g) * (1.0 + 0.35 * uStorm.y);
  vec3 at = vec3(p.x, texture2D(uLand, onMap(p)).r - 0.04 + position.y * tall, p.y); at.xz += uWind.xy * position.y * position.y * 0.22; vP = at;
  float near = smoothstep(1.15, 1.75, distance(at, cameraPosition)); vOn = vec4(position.y, skin, near * uStorm.x, abs(dot(way, vec2(-uWind.y, uWind.x))));
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition; if (near <= 0.0) gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uStorm, uDust, uMoonGlow; uniform float uThick; varying vec3 vP; varying vec4 vOn;
${SHARED}
void main() {
  #include <logdepthbuf_fragment>
  float along = dot(vP.xz, uWind.xy) - uStorm.z * mix(1.0, 0.7, vOn.y), across = dot(vP.xz, vec2(-uWind.y, uWind.x)), own = vOn.y * 0.37, side = smoothstep(0.2, 0.65, vOn.w);
  float streaks = texture2D(uNoise, vec2(along * 0.16, vP.y * 1.5 + own)).r * 0.55 + texture2D(uNoise, vec2(along * 0.42 + 0.3, vP.y * 4.2 + own)).g * 0.45, rolls = texture2D(uNoise, vec2(across * 0.34 + own, vP.y * 0.8 - uStorm.z * 0.16)).r * 0.6 + texture2D(uNoise, vec2(across * 0.9, vP.y * 2.1 - uStorm.z * 0.34 + own)).g * 0.4, n = mix(rolls, streaks, side);
  float a = smoothstep(0.30, 0.55, n + 0.34 * (0.5 - vOn.x)) * smoothstep(1.0, 0.25, vOn.x + 0.9 * (n - 0.5)) * smoothstep(0.0, 0.10, vOn.x) * vOn.z * uThick;
  vec3 v = normalize(vP - cameraPosition), col = uDust * (uSky * uNight * 0.9 + uMoon * 0.9 + uMoonGlow * (0.10 + 0.8 * pow(max(0.0, dot(normalize(v.xz), normalize(uMoonDir.xz))), 7.0))) * (0.25 + 1.5 * n * n);
  gl_FragColor = vec4(mix(col, uHaze, hazeAt(distance(vP, cameraPosition)) * 0.4), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}` })); m.name = 'the Stillclaw\'s storm'; m.frustumCulled = false; m.renderOrder = -0.6; m.userData.noCollide = m.userData.noCameraFade = true; return m;
}
