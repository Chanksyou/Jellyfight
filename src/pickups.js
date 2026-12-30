// Things you collect: XP and treasures (each waiting in the room as a golden chest).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batcher } from './batch.js';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { corruption } from './vfx.js';
import { paleGrub, sporeDrift, wildBody } from './wild-bodies.js';
import { cutGlass, XpShine } from './xp-shine.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const MAGNET = 0.09;          // meters: XP drifts to you from this far
const BIG = 5;                // XP a big drop is worth: every 5 XP comes as one big drop, easier to read

// double-terminated hexagonal crystal (24 tris, flat-shaded, still 1 instanced draw via Batcher)
function hexCrystalGeo(r, hScale) {
  const h = r * hScale;
  const pts = [[0, -h], [r, -h * 0.36], [r, h * 0.36], [0, h]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, 6);
  geo.parameters.radius = r;
  return geo;
}

// plump beveled heart for Health crumbs (still 1 instanced draw via Batcher)
function heartCrumbGeo(r) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.85);
  s.bezierCurveTo(-0.55, -0.45, -1.05, 0.1, -0.95, 0.55);
  s.bezierCurveTo(-0.85, 0.98, -0.25, 1.0, 0, 0.52);
  s.bezierCurveTo(0.25, 1.0, 0.85, 0.98, 0.95, 0.55);
  s.bezierCurveTo(1.05, 0.1, 0.55, -0.45, 0, -0.85);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.24, bevelSize: 0.18, bevelSegments: 2, curveSegments: 6 });
  geo.center();
  geo.scale(r, r, r);
  return geo;
}

const flat = (g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; };

const hash = (x, y, z) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); };
const wave = (x, y, z, f, o) => Math.sin(x * f + o) * Math.sin(y * f * 1.3 + o * 2) * Math.sin(z * f * 0.8 - o);   // smooth -1..1 lumps
// Dustpan's dust bunny: a soft clumpy tuft of grey fluff with short fibre wisps poking out, a few coloured lint
// threads and a stray hair or two. One fixed shape, coloured per vertex, so it is still 1 instanced draw.
function dustBunnyGeo(r, base) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos = [], nor = [], col = [], c = new THREE.Color(), grey = new THREE.Color(base);
  const light = grey.clone().lerp(new THREE.Color('#e4e2ea'), 0.5), dark = grey.clone().multiplyScalar(0.55);
  const lint = ['#5d7fd6', '#d0596a', '#d9c25a', '#6fb08a'].map((h) => new THREE.Color(h)), hair = new THREE.Color('#3a302a');
  const clump = (cx, cy, cz, s, detail, o) => {   // a lumpy, squashed puff with soft (radial) normals
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.16 * wave(x, y, z, 4, o) + 0.1 * wave(x, y, z, 9, o + 2) + 0.1 * wave(x, y, z, 23, o + 4);
      pos.push(cx + x * k * s * 1.15, cy + y * k * s * 0.8, cz + z * k * s);
      const j = 0.45;   // a little rough in the normals: fuzz, not plastic
      nor.push(x + (hash(x * 70, y * 70 + o, z * 70) - 0.5) * j, y + (hash(y * 70, z * 70, x * 70 + o) - 0.5) * j, z + (hash(z * 70 + o, x * 70, y * 70) - 0.5) * j);
      c.copy(grey).lerp(k > 1 ? light : dark, Math.min(1, Math.abs(k - 1) * 5)).lerp(dark, 0.4 * (0.5 + 0.5 * wave(x, y, z, 13, o + 6))).multiplyScalar(0.7 + 0.35 * hash(x * 40 + o, y * 40, z * 40));   // fuzzy grey, darker in the folds
      col.push(c.r, c.g, c.b);
    }
  };
  clump(0, 0, 0, r * 0.95, 2, 1);
  clump(r * 0.7, r * 0.12, r * 0.25, r * 0.55, 1, 3);
  clump(-r * 0.6, r * 0.08, -r * 0.35, r * 0.5, 1, 5);
  clump(-r * 0.2, r * 0.45, r * 0.3, r * 0.42, 1, 7);
  clump(r * 0.25, r * 0.38, -r * 0.4, r * 0.38, 1, 9);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
  const tri = (a, b, cc, rgb, soft) => {   // one triangle, lit flat, or along `soft` (a fibre lit like the fluff it grows from)
    if (soft) _n.copy(soft); else _n.subVectors(b, a).cross(_t.subVectors(cc, a)).normalize();
    for (const v of [a, b, cc]) { pos.push(v.x, v.y, v.z); nor.push(_n.x, _n.y, _n.z); col.push(rgb.r, rgb.g, rgb.b); }
  };
  const wisp = (from, dir, len, w, rgb, soft) => {   // a thin three-sided spike from `from` along `dir`
    _u.set(Math.abs(dir.y) < 0.9 ? 0 : 1, Math.abs(dir.y) < 0.9 ? 1 : 0, 0).cross(dir).normalize(); _t.crossVectors(dir, _u);
    const tip = _q.copy(from).addScaledVector(dir, len).clone(), ring = [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2; return from.clone().addScaledVector(_u, Math.cos(a) * w).addScaledVector(_t, Math.sin(a) * w);
    });
    for (let i = 0; i < 3; i++) tri(ring[i], ring[(i + 1) % 3], tip, rgb, soft);
  };
  const skin = pos.length / 3, up = new THREE.Vector3();
  for (let i = 0; i < 280; i++) {   // short fibres growing out of the fluff's own surface, every which way
    const v = Math.floor(rnd() * skin) * 3;
    _p.set(pos[v], pos[v + 1], pos[v + 2]); _d.set(nor[v], nor[v + 1], nor[v + 2]).normalize();
    _p.addScaledVector(_d, -r * 0.04);
    _a.copy(_d).add(_b.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(3)).normalize();
    const h = rnd();
    c.copy(grey).lerp(h > 0.5 ? light : dark, rnd() * 0.7);
    if (h > 0.96) c.copy(lint[i % 4]);
    wisp(_p, _a, r * (0.15 + 0.3 * rnd()), r * 0.03, c, up.copy(_d).setY(_d.y + 0.8).normalize());   // lit like the fluff, a touch from above
  }
  for (const [y0, turn] of [[0.2, 1], [-0.05, -1]]) {   // two long stray hairs curling across the tuft
    let a = new THREE.Vector3(-r * 1.2 * turn, r * y0, r * 0.3);
    for (let i = 0; i < 6; i++) {
      const ang = i * 0.55 * turn, b = a.clone().add(_d.set(Math.cos(ang) * turn, 0.25 - i * 0.08, Math.sin(ang) * 0.6).multiplyScalar(r * 0.5));
      _a.subVectors(b, a); const len = _a.length(); _a.normalize();
      wisp(a, _a, len * 1.1, r * 0.045, hair);
      a = b;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

// Leftover Meatball: a browned, lumpy ball with a crust, herb and onion flecks and a wavy cap of glossy sauce.
// One fixed shape, coloured per triangle (vertex colours), so it is still 1 instanced draw.
function meatballGeo(r, meat, sauce) {
  const ball = flat(new THREE.IcosahedronGeometry(1, 3)), p = ball.attributes.position, n = p.count;
  const dir = [];
  for (let i = 0; i < n; i++) {   // lumps (big and small) plus fine pitting, squashed a little like a real one
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.1 * wave(x, y, z, 5, 1) + 0.06 * wave(x, y, z, 11, 2) + 0.025 * wave(x, y, z, 29, 3);
    dir.push(k);
    p.setXYZ(i, x * k * 1.04, y * k * 0.92, z * k * 1.04);
  }
  ball.computeVertexNormals();   // flat per triangle: a rough crust
  ball.scale(r * 1.05, r * 1.05, r * 1.05);
  const col = new Float32Array(n * 3), c = new THREE.Color(), crust = new THREE.Color(meat), pale = crust.clone().lerp(new THREE.Color('#d8a56e'), 0.55), dark = crust.clone().multiplyScalar(0.55);
  const herb = new THREE.Color('#4d6a2a'), onion = new THREE.Color('#c4ad78'), sauceC = new THREE.Color(sauce);
  for (let t = 0; t < n; t += 3) {
    let x = 0, y = 0, z = 0, k = 0;
    for (let j = 0; j < 3; j++) { x += p.getX(t + j) / 3; y += p.getY(t + j) / 3; z += p.getZ(t + j) / 3; k += dir[t + j] / 3; }
    const len = Math.hypot(x, y, z), up = y / len, h = hash(x * 90, y * 90, z * 90);
    c.copy(crust).lerp(k < 1 ? dark : pale, Math.min(1, Math.abs(k - 1) * 6));   // low spots toasted dark, high ones lighter
    c.lerp(dark, 0.3 * (0.5 + 0.5 * wave(x * 40, y * 40, z * 40, 3, 5)));         // browned patches
    c.multiplyScalar(0.72 + 0.24 * h);
    if (h > 0.955) c.copy(herb).multiplyScalar(0.8 + h * 0.4 - 0.7);              // herb flecks
    else if (h < 0.025) c.copy(onion);                                              // onion bits
    if (up > 0.55 + 0.6 * wave(x * 50, y * 50, z * 50, 3, 7)) c.copy(sauceC).multiplyScalar(0.85 + 0.3 * h);   // sauce poured on top, wavy edge
    for (let j = 0; j < 3; j++) { col[(t + j) * 3] = c.r; col[(t + j) * 3 + 1] = c.g; col[(t + j) * 3 + 2] = c.b; }
  }
  ball.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return ball;
}

// ---------------------------------------------------------------- XP
// Health crumbs (the crumb-on-kill word) are the same pickups in another colour: `look` picks it
export class XpDrops {
  constructor(scene, world, look = null, life = 0) {   // life (s): a drop not picked up by then is gone (leave-on-kill)
    this.scene = scene;
    this.world = world;
    this.life = life;
    this.list = [];
    this.r = look?.startsWith('left-') ? LOOK.num('left-size', 0.007) : look ? 0.0035 : LOOK.num('xp-size', 0.007);   // XP crystals and leave-on-kill drops (a dust bunny, a meatball: things you swim to) are set in look.css; Health crumbs stay small
    const gem = (r) => hexCrystalGeo(r * LOOK.num('xp-gem-scale', 1.25), LOOK.num('xp-gem-height', 1.35));
    // in the new world XP is the corruption's own colour there (each land's: --jungle-corrupt and its like); in the apartment, gold
    const own = (part, gold) => (corruption.on ? LOOK.color('jungle-corrupt', '#ff1a0c') : LOOK.color(part, gold));
    const core = corruption.on ? LOOK.num('xp-core', 0.9) : 0;   // and a white core inside that colour, so it isn't taken for a corrupted bug's glow (never ripe XP: it stays amber)
    const dust = look === 'left-dust', meat = look === 'left-meatball';
    this.wobble = dust;   // the dust bunny rocks gently while it waits
    const wild = wildBody() && (dust || meat);   // the new world: a spore drift, a pale grub
    this.geo = wild ? (dust ? sporeDrift(this.r) : paleGrub(this.r)) : dust ? dustBunnyGeo(this.r, LOOK.color(look, '#a9a6b8')) : meat ? meatballGeo(this.r, LOOK.color(look, '#8a4a2c'), LOOK.color('left-sauce', '#5a1414')) : look ? heartCrumbGeo(this.r) : gem(this.r);
    this.mat = wild
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: LOOK.color('wild-' + look, '#ffe08a'), emissiveIntensity: 0.08, roughness: 0.6 })
      : dust
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: LOOK.color(look, '#a9a6b8'), emissiveIntensity: 0.1, roughness: 1 })
      : meat
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: LOOK.color(look, '#8a4a2c'), emissiveIntensity: 0.15, roughness: 0.35 })
      : look
      ? new THREE.MeshStandardMaterial({ color: LOOK.color(look, '#ffb47a'), emissive: LOOK.color(look, '#ffb47a'), emissiveIntensity: 0.35, roughness: 0.5 })
      : cutGlass(new THREE.MeshStandardMaterial({ color: own('xp-color', '#ffd25a'), emissive: own('xp-glow', '#e8a21b'), emissiveIntensity: LOOK.num('xp-bright', 0.9), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.95, flatShading: true }), core);
    // a big drop (worth BIG): about twice as wide and brighter, so a 5-XP drop reads as one thing
    this.bigGeo = gem(this.r * 1.9);
    this.bigMat = cutGlass(new THREE.MeshStandardMaterial({ color: own('xp-big-color', '#ffe27a'), emissive: own('xp-big-glow', '#ffc43a'), emissiveIntensity: LOOK.num('xp-big-bright', 1.05), roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.95, flatShading: true }), core);
    // ripe XP (ripen-xp, Cheese Wedge): the big drop's material in a riper gold, made here with the rest (the same shader, so no stall when one ripens)
    this.ripeMat = cutGlass(new THREE.MeshStandardMaterial({ color: LOOK.color('xp-ripe-color', '#ffb347'), emissive: LOOK.color('xp-ripe-glow', '#ff6a00'), emissiveIntensity: 1.25, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.95, flatShading: true }));
    this.ripeGot = 0;   // XP from ripe drops picked up on the last update
    this.magnetAll = false;
    this._to = new THREE.Vector3();
    this.xpLook = !look;
    this.shine = this.xpLook ? new XpShine(scene) : null;   // the glow and glint on each (not on Health crumbs or leave-on-kill drops)
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  }

  // `count` drops worth `value` each, paid out as big drops (worth BIG each) and small ones for the rest
  drop(pos, value, count = 1) {
    const total = value * count, bigs = Math.floor(total / BIG), smalls = total - bigs * BIG;
    for (let i = 0; i < bigs + smalls; i++) {
      const big = i < bigs, worth = big ? BIG : 1;
      if (this.list.length >= 220) {           // too many: fold into the nearest one (an unripe one if any, so fresh XP doesn't skip ripening)
        const nearest = (ripe) => this.list.reduce((a, d) => (d.ripe !== ripe ? a : !a || d.pos.distanceToSquared(pos) < a.pos.distanceToSquared(pos) ? d : a), null);
        const n = nearest(false) || nearest(true);
        n.value += worth;
        continue;
      }
      const m = batcher.track(new THREE.Mesh(big ? this.bigGeo : this.geo, big ? this.bigMat : this.mat));   // drawn instanced (batch.js)
      m.position.copy(pos);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2, s = 0.04 + Math.random() * 0.05;
      const hit = this.world.cast(new THREE.Vector3(pos.x, pos.y + 0.01, pos.z), DOWN, 3);
      this.list.push({ m, pos: pos.clone(), value: worth, big, vel: new THREE.Vector3(Math.cos(a) * s, 0.12, Math.sin(a) * s), floor: hit ? hit.point.y + this.r * (big ? 1.9 : 1) : pos.y, pull: false, pullT: 0, t: 0, ripe: false, ripeAt: 0, spin: Math.random() * 6.28 });
    }
  }

  // one big drop worth `value` (Jackpot), drawn half again as big; false if none could be made
  gem(pos, value) {
    const n = this.list.length;
    this.drop(pos, BIG);
    const d = this.list.length > n ? this.list[n] : null;
    if (d) { d.value = value; d.k = 1.6; }
    return !!d;   // false: too many on the floor, it folded into another
  }

  clear() {
    this.list.forEach((d) => this.scene.remove(d.m));
    this.list = [];
    this.shine?.update(this.list);
  }

  // returns XP collected this frame. ripen (ripen-xp): { time, bonus } a drop left that long on the floor ripens, and until
  // it has it ignores magnetMul (Fridge Magnet), unless `last`: no time left to ripen before the Boss
  update(dt, target, magnetMul = 1, ripen = null, last = false) {
    let got = 0;
    this.ripeGot = 0;
    const quiet = juice.calm || this.reducedMotion.matches;
    for (const d of this.list) {
      d.t += dt;
      const p = d.pos;
      const dist = p.distanceTo(target);
      // just ripened: a quick swell that settles (Reduce effects: only the glow that fades, run.js), then Fridge Magnet can have it
      const u = d.ripe ? (d.t - d.ripeAt) / LOOK.num('xp-ripe-pulse-time', 0.5) : 0;
      const k = (d.k || 1) * (d.ripe && u < 1 && !quiet ? 1 + LOOK.num('xp-ripe-pulse', 0.6) * Math.sin(Math.PI * Math.sqrt(u)) : 1);
      if (d.pull || dist < MAGNET * (ripen && u < 1 && !last ? 1 : magnetMul) || this.magnetAll) d.pull = true;
      if (d.pull) {
        d.pullT += dt;
        const sp = 0.25 + d.t * 0.4 + (this.magnetAll ? 1 : 0);
        p.addScaledVector(this._to.copy(target).sub(p).normalize(), Math.min(dist, sp * dt));
        if (dist < 0.012) { got += d.value; if (d.ripe) this.ripeGot += d.value; d.done = true; this.scene.remove(d.m); }
        // The bend and stretch are cosmetic; magnet range, speed and collection stay unchanged.
        d.m.position.copy(p);
        if (this.xpLook && !quiet) {
          const bend = Math.sin(d.pullT * Math.PI / 0.18) * Math.max(0, 1 - d.pullT / 0.18) * Math.min(1, dist / 0.04) * LOOK.num('xp-pull-bend', 0.008);
          d.m.position.x += this._to.z * bend; d.m.position.z -= this._to.x * bend;
          d.m.quaternion.setFromUnitVectors(UP, this._to);
          const stretch = LOOK.num('xp-pull-stretch', 0.8) * Math.min(1, d.pullT / 0.08);
          d.m.scale.set(1 / Math.sqrt(1 + stretch), 1 + stretch, 1 / Math.sqrt(1 + stretch)).multiplyScalar(k);
        } else d.m.scale.setScalar(k);
      } else {
        if (this.life && d.t > this.life) { d.done = true; this.scene.remove(d.m); continue; }
        if (ripen && !d.ripe && this.xpLook && d.t >= ripen.time) {   // ripe: worth more, a bit bigger, a riper gold
          d.ripe = true;
          d.ripeAt = d.t;
          d.value *= 1 + ripen.bonus;
          d.k = (d.k || 1) * LOOK.num('xp-ripe-scale', 1.28);
          d.m.material = this.ripeMat;
          this.onRipen?.(p);
        }
        // pop out, fall, settle
        d.vel.y -= 1.2 * dt;
        p.addScaledVector(d.vel, dt);
        if (p.y <= d.floor) { p.y = d.floor; d.vel.set(0, 0, 0); }
        if (this.xpLook && !quiet) d.m.rotation.y = d.t * LOOK.num('xp-spin', 2.2) + d.spin;   // the crystal turns slowly while it waits
        d.m.scale.setScalar(k * (1 + Math.sin(d.t * 5) * 0.08));
        if (this.wobble && !quiet) d.m.rotation.z = Math.sin(d.t * 3 + d.spin) * LOOK.num('left-dust-wobble', 0.14);
        d.m.position.copy(p);
      }
    }
    if (got || this.life || this.list.some((d) => d.done)) this.list = this.list.filter((d) => !d.done);
    this.magnetAll = false;
    this.shine?.update(this.list, quiet);
    return got;
  }
}

// ---------------------------------------------------------------- treasure
// A treasure waiting in the room, shown as a small golden chest that glows softly and twinkles.
// Touch it for a treasure pick. One that turns up on the schedule (stage.treasures) waits `stay`
// seconds, with a thin gold ring on the floor that drains as its time runs out (blinking for the last
// few seconds); one an elite drops waits for good (stay = Infinity, no ring).
// The chest's materials and shapes are shared by every chest, so a second one needs no new shaders.
// Contents are unknown until opening: both sources use a neutral gold glow, ring and burst.
let CHEST = null;
function paintChest(geo, hex) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

function chestParts(fx) {
  if (CHEST) return CHEST;
  const gold = new THREE.Color(0xffc93a);
  // Single vertex-coloured material for both base and lid (cuts 8 draws/chest -> 2)
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: 0xffb830, emissiveIntensity: 0.42, roughness: 0.28, metalness: 0.65, toneMapped: false });
  const G = 0xffc83e, TRIM = 0x8a5010, DARK = 0x3b1f05, BRIGHT = 0xfff098;
  // Base: hollow walls so popping the lid reveals a glowing mound of coins, plus brass straps, corner brackets, rivets, side ring handles & keyhole lock
  const baseParts = [
    paintChest(new THREE.BoxGeometry(0.036, 0.005, 0.024).translate(0, 0.0025, 0), G),
    paintChest(new THREE.BoxGeometry(0.036, 0.013, 0.003).translate(0, 0.0115, 0.0105), G),
    paintChest(new THREE.BoxGeometry(0.036, 0.013, 0.003).translate(0, 0.0115, -0.0105), G),
    paintChest(new THREE.BoxGeometry(0.003, 0.013, 0.018).translate(-0.0165, 0.0115, 0), G),
    paintChest(new THREE.BoxGeometry(0.003, 0.013, 0.018).translate(0.0165, 0.0115, 0), G),
    paintChest(new THREE.BoxGeometry(0.031, 0.004, 0.019).translate(0, 0.007, 0), DARK),       // dark inner lining
    paintChest(new THREE.SphereGeometry(0.012, 10, 6).scale(1.1, 0.45, 0.68).translate(0, 0.0115, 0), BRIGHT),   // glowing gold mound inside
    paintChest(new THREE.BoxGeometry(0.0368, 0.0018, 0.0248).translate(0, 0.0178, 0), DARK),   // lid seam
    paintChest(new THREE.BoxGeometry(0.0085, 0.0095, 0.003).translate(0, 0.0155, 0.0126), TRIM),  // lock plate
    paintChest(new THREE.BoxGeometry(0.002, 0.0038, 0.0015).translate(0, 0.0148, 0.014), DARK),   // keyhole
  ];
  for (const x of [-0.012, 0.012]) {
    baseParts.push(paintChest(new THREE.BoxGeometry(0.0042, 0.0182, 0.025).translate(x, 0.0091, 0), TRIM));
    for (const z of [-0.0128, 0.0128]) for (const y of [0.004, 0.013])
      baseParts.push(paintChest(new THREE.BoxGeometry(0.0016, 0.0016, 0.0012).translate(x, y, z), BRIGHT));
  }
  for (const s of [-1, 1]) {
    baseParts.push(paintChest(new THREE.TorusGeometry(0.0032, 0.0009, 6, 12).rotateY(Math.PI / 2).translate(s * 0.0188, 0.0105, 0), TRIM));
  }
  // Lid (local to lidPivot at y=0.018, z=-0.012, so offset +0.012 in z)
  const lidParts = [
    paintChest(new THREE.CylinderGeometry(0.012, 0.012, 0.036, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, 0.012), G),
    paintChest(new THREE.BoxGeometry(0.006, 0.0045, 0.0026).translate(0, 0.001, 0.0245), TRIM),   // front clasp tongue
  ];
  for (const x of [-0.012, 0.012]) {
    lidParts.push(paintChest(new THREE.CylinderGeometry(0.0124, 0.0124, 0.0042, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, 0, 0.012), TRIM));
  }
  CHEST = {
    gold,
    mat,
    baseGeo: mergeGeometries(baseParts),
    lidGeo: mergeGeometries(lidParts),
    ringMat: new THREE.MeshBasicMaterial({ color: gold, transparent: true, depthWrite: false, toneMapped: false }),
  };
  return CHEST;
}

// How close a timed Treasure is to fading, 0 (just turned up) to 1 (gone): the minimap's breathing and ping follow it
export const treasureUrgency = (left, stay) => (Number.isFinite(stay) && stay > 0 ? Math.min(1, Math.max(0, 1 - left / stay)) : 0);
// Seconds to the next ping: 5 s at first, quickening to --treasure-ping-fast as it nears fading
export const pingGap = (u) => LOOK.num('treasure-ping-slow', 5) + (LOOK.num('treasure-ping-fast', 0.7) - LOOK.num('treasure-ping-slow', 5)) * Math.pow(u, 1.3);

// One shared seven-petal mesh. The morph lifts the curled tips outwards,
// leaving the glowing seed visible even when the camera looks straight down.
let POD;
function podParts() {
  if (POD) return POD;
  const shut = [], bloom = [], colors = [], indices = [];
  const shell = new THREE.Color(LOOK.color('pod-shell', '#875331')), seam = new THREE.Color(LOOK.color('pod-seam', '#ffcc65'));
  for (let i = 0; i < 7; i++) {
    const a = i * 2 * Math.PI / 7, c = Math.cos(a), s = Math.sin(a);
    for (let j = 0; j <= 8; j++) for (let k = -2; k <= 2; k++) {
      const f = j / 8, arc = Math.sin(Math.PI * f), side = k / 2;
      const width = side * (0.001 + 0.008 * arc), ridge = (1 - side * side) * arc;
      const r = 0.005 + 0.009 * arc + 0.003 * f + 0.002 * ridge;
      const y = 0.001 + f * (0.029 + 0.002 * Math.cos(i * 4));
      shut.push(c * r - s * width, y, s * r + c * width);
      const open = r + f * 0.021;
      bloom.push(c * open - s * width, y * 0.55 - arc * 0.005 + ridge * 0.002, s * open + c * width);
      const edge = k === 0 || j === 8;
      const tint = shell.clone().lerp(seam, edge ? 0.96 : 0.04).multiplyScalar((0.3 + f) * (edge ? 1.7 : 0.9));
      colors.push(tint.r, tint.g, tint.b);
      const n = colors.length / 3 - 1;
      if (j && k > -2) indices.push(n - 6, n - 1, n, n - 6, n, n - 5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(shut, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.morphAttributes.position = [new THREE.Float32BufferAttribute(bloom, 3)];
  geo.computeVertexNormals();
  const amber = LOOK.color('pod-core', '#ffbd38');
  const light = cutGlass(new THREE.MeshStandardMaterial({ color: amber, emissive: amber,
    emissiveIntensity: LOOK.num('pod-bright', 1.65), roughness: 0.05, metalness: 0.1, flatShading: true }), 0.35);
  POD = { geo, mat: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    pearl: new THREE.SphereGeometry(0.0105, 12, 8), light };
  return POD;
}

export class RoomTreasure {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    const C = chestParts(fx);
    this.gold = C.gold;
    this.g = new THREE.Group();
    this.chest = new THREE.Group();
    this.chest.add(new THREE.Mesh(C.baseGeo, C.mat));
    // the lid and its bands ride on a hinge at the back edge, so opening can pop it
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, 0.018, -0.012);
    this.lidPivot.add(new THREE.Mesh(C.lidGeo, C.mat));
    this.chest.add(this.lidPivot);
    this.chest.scale.setScalar(1.5);
    // each chest's own timer: a thin gold arc that drains (its own geometry, so its draw range is its own).
    // Plain on purpose: the filled, flowing circle (vfx.js TeleMaterial) belongs to danger Warnings only
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), C.ringMat.clone());
    this.ring.scale.setScalar(0.055);
    this.ring.position.y = 0.002;
    this.ring.renderOrder = 3;
    this.g.add(this.chest, this.ring);
    this.g.visible = false;
    scene.add(this.g);
    this.active = false;
    this.spot = null;
    this.sparkT = 0;
    this.opening = null;          // seconds into the open sequence, once touched
    this.snapped = false;
    this.tierColor = C.gold;
  }

  get pos() { return this.g.position; }
  get timed() { return Number.isFinite(this.stay); }
  // at: { at: [x, y, z], y, label } (a spot) or a Vector3; stay: seconds, or Infinity
  // sown: a light ran here first (treasure-seed.js), and the pod grows where it ended, slower
  show(at, stay = Infinity, facing = 0, sown = false) {
    this.spot = at.isVector3 ? null : at;
    this.stay = stay;
    this.left = stay;
    this.active = true;
    this.tierColor = this.gold;   // unknown contents: the glow promises no minimum rarity
    this.ring.material.color.copy(this.tierColor);
    this.ring.geometry.setDrawRange(0, Infinity);
    this.opening = null;
    this.lidPivot.rotation.x = 0;
    this.chest.scale.setScalar(1.5);
    this.chest.position.set(0, 0, 0);
    if (at.isVector3) this.g.position.copy(at); else this.g.position.set(at.at[0], at.y, at.at[2]);
    this.wild = wildBody();
    if (this.wild && !this.petals) {
      const parts = podParts();
      this.petals = new THREE.Mesh(parts.geo, parts.mat);
      this.seed = new THREE.Mesh(parts.pearl, parts.light);
      this.g.add(this.petals, this.seed);
    }
    this.chest.visible = !this.wild;
    if (this.petals) this.petals.visible = this.seed.visible = this.wild;
    this.chest.rotation.y = facing;
    if (this.wild) {
      this.halo = LOOK.num('pod-halo', 0.118);
      this.petals.rotation.y = facing;
      this.seed.rotation.y = facing;
      this.pushX = this.pushZ = this.near = 0;
      this.posePod(0, juice.calm ? 1 : 0.05);
    }
    this.ring.visible = this.timed;
    this.g.visible = true;
    this.g.updateMatrixWorld(true);
    this.pingT = 1.2;             // the first ping a moment after it turns up
    this.appeared = 0; this.grow = sown ? LOOK.num('seed-pod-grow', 0.8) : 0.35;
    this.fx.impact(_v.copy(this.g.position).setY(this.g.position.y + 0.02), this.tierColor, 0.04, 16);
    if (this.timed) {             // a scheduled Treasure turning up: a shimmer, a bigger flash, rising motes, the chest popping in
      sfx.treasureAppear();
      this.fx.impact(_v.copy(this.g.position).setY(this.g.position.y + 0.03), this.tierColor, 0.07, 28);
      for (let k = 0; k < 10; k++) {   // a fountain of motes rising off it (no floor ring: those are for danger Warnings)
        _w.set((Math.random() - 0.5) * 0.03, 0.12 + Math.random() * 0.1, (Math.random() - 0.5) * 0.03);
        this.fx.glow.emit(_v.copy(this.g.position).setY(this.g.position.y + 0.02), this.tierColor, 0.008, 0.002, 0.9 + Math.random() * 0.4, 1, _w, -0.05);
      }
      this.fx.burst(_v.copy(this.g.position).setY(this.g.position.y + 0.02), [this.tierColor, 0xffffff], 12, 0.005, 0.5);
      if (!juice.calm) this.chest.scale.setScalar(0.01);
    }
  }

  hide() {
    this.active = false;
    this.g.visible = false;
    this.opening = null;
    this.lidPivot.rotation.x = 0;
    this.chest.scale.setScalar(1.5);
    this.chest.position.set(0, 0, 0);
  }

  // 'taken', 'gone' (its time ran out) or null
  posePod(open, size = 1, press = 0) {
    this.petals.morphTargetInfluences[0] = open;
    this.petals.scale.set(1.5 * size * (1 + press * 0.12), 1.5 * size * (1 - press * 0.3), 1.5 * size * (1 + press * 0.12));
    this.petals.position.set(this.pushX * press, 0, this.pushZ * press);
    this.seed.position.copy(this.petals.position);
    this.seed.position.y = (0.029 + open * 0.015 - press * 0.008) * size;
    this.seed.scale.setScalar(1.5 * size);
  }

  update(dt, t, feet, avatar) {
    if (!this.active) return null;
    const p = this.g.position;
    if (this.opening !== null) return this.stepOpening(dt);
    this.left -= dt;
    if (this.appeared < this.grow && !juice.calm) {   // pops in: up past full size, then settles
      this.appeared += dt;
      const k = Math.min(1, this.appeared / this.grow);
      this.chest.scale.setScalar(1.5 * (1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2));   // ease out back
    }
    if (this.timed && (this.pingT -= dt) <= 0) {   // a small ping, quicker as it runs out
      const u = treasureUrgency(this.left, this.stay);
      sfx.treasurePing(u);
      this.pingT = pingGap(u);
    }
    // blink for the last 4 seconds, faster as it goes
    const blink = this.timed && this.left < 4 ? (Math.sin(t * (10 + (4 - this.left) * 6)) > 0 ? 1 : 0.25) : 1;
    if (this.timed) { this.ring.geometry.setDrawRange(0, Math.ceil(48 * Math.max(0, this.left / this.stay)) * 6); this.ring.material.opacity = blink; }   // 6 indices per segment
    // a soft glow that breathes, in the chest's tier colour, and a twinkle now and then
    const breathe = 0.75 + 0.25 * Math.sin(t * 2.2);
    if (this.wild) {
      // Rotate the facets through the highlight without adding another light or draw.
      if (!juice.calm) this.seed.rotation.y += dt * 0.95;
      this.fx.glow.hold(_v.copy(p).add(this.seed.position), this.tierColor,
        this.halo * (juice.calm ? 0.9 : (0.6 + 0.4 * breathe) * (0.6 + 0.4 * blink)), 0.95);
    } else this.fx.glow.hold(_v.copy(p).setY(p.y + 0.018), this.tierColor, 0.09 * breathe * (0.6 + 0.4 * blink), 0.9);
    if ((this.sparkT -= dt) <= 0) {
      this.sparkT = 0.18 + Math.random() * 0.2;
      _w.set((Math.random() - 0.5) * 0.008, 0.01 + Math.random() * 0.012, (Math.random() - 0.5) * 0.008);
      this.fx.glow.emit(_v.set(p.x + (Math.random() - 0.5) * 0.04, p.y + 0.012 + Math.random() * 0.02, p.z + (Math.random() - 0.5) * 0.03), this.tierColor, 0.007, 0.001, 0.5, 1, _w, -0.02);
    }
    // touched: close to it, or right over it (standing on something beside it, up to 12 cm up).
    // Touching starts the open sequence; the pick is offered when the lid has popped (stepOpening)
    const flat = Math.hypot(feet.x - p.x, feet.z - p.z), up = feet.y - p.y, G = LOOK.num('chest-grab', 0.085);   // a wide hitbox: far wider than the chest, so a swim past or a rush under Warnings still takes it
    if (this.wild && !juice.calm) {
      const reach = Math.max(0, 1 - flat / (G * 3));
      this.near += (reach - this.near) * Math.min(1, dt * 9);
      const wilt = this.timed ? Math.max(0, 1 - this.left / 4) : 0;
      this.posePod(0.04 + 0.06 * breathe + this.near * 0.4 + wilt * 0.3,
        (1 - (1 - Math.min(1, this.appeared / this.grow)) ** 2) * (1 - wilt * 0.25));
    }
    if (_v.copy(p).setY(p.y + 0.015).distanceTo(feet) < G || p.distanceTo(feet) < G * 0.9 || (flat < G * 0.9 && up > -0.02 && up < 0.12)) {
      this.opening = 0;
      this.snapped = false;
      if (this.wild) {
        // The pod yields along the contact normal. Only the bell spring reacts on the player.
        const push = 0.009 / Math.max(flat, 0.001);
        this.pushX = (p.x - feet.x) * push;
        this.pushZ = (p.z - feet.z) * push;
        if (!juice.calm) avatar?.land?.(0.85);
        sfx.podTouch();
      } else sfx.chestCreak(this.timed ? 0 : 1);
      return null;
    }
    if (this.left <= 0) {
      this.fx.puff(_v.copy(p).setY(p.y + 0.015), 0xffe7a0, 0.04, 0.5);
      this.hide();
      return 'gone';
    }
    return null;
  }

  // The open itself: the chest strains first (trembling, squashing down, its glow swelling
  // in the tier colour), then the lid pops and the treasure bursts out in that colour, with
  // dust at its base and three sparks arcing out. Then a reveal beat: the chest sits open
  // and glowing before the pick is offered — without it the pick screen arrives on the
  // very frame of the pop and covers its own payoff, and nobody sees the chest open.
  // An Elite's chest builds for most of a second; a room chest is a quick snap, so a run
  // never waits on it. The timer is frozen while it opens: touching it in time was enough.
  stepOpening(dt) {
    const p = this.g.position, elite = !this.timed;
    const A = elite ? 0.45 : 0.10, S = elite ? 0.30 : 0.15, R = elite ? 0.5 : 0.35;
    this.opening += dt;
    const o = this.opening;
    if (this.wild) {
      const q = Math.min(1, Math.max(0, (o - A) / S));
      const press = Math.min(1, o / 0.065) * (1 - q) ** 2;
      const start = 0.1 + this.near * 0.4;
      this.posePod(juice.calm ? Number(o >= A) : 1 - (1 - start) * (1 - q) ** 3, 1, juice.calm ? 0 : press);
    }
    if (o < A) {
      const k = o / A;
      this.chest.position.set((Math.random() - 0.5) * 0.003 * k, 0, (Math.random() - 0.5) * 0.003 * k);
      this.chest.scale.set(1.5 * (1 + 0.07 * k * k), 1.5 * (1 - 0.16 * k * k), 1.5 * (1 + 0.07 * k * k));
      this.fx.glow.hold(_v.copy(p).setY(p.y + 0.02), this.tierColor, 0.09 + 0.09 * k, 0.95);
      return null;
    }
    if (!this.snapped) {
      this.snapped = true;
      this.chest.position.set(0, 0, 0);
      if (this.wild) sfx.bloom(2);
      else sfx.chestPop(elite ? 1 : 0);
      bus.emit('moment', 'chest');
      this.fx.impact(_v.copy(p).setY(p.y + 0.02), this.tierColor, elite ? 0.07 : 0.05, elite ? 36 : 24);
      this.fx.puff(_v.copy(p).setY(p.y + 0.01), 0xd8d2c6, 0.05, 0.5);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random() * 0.8;
        _w.set(Math.cos(a) * 0.05, 0.26, Math.sin(a) * 0.05);
        this.fx.glow.emit(_v.copy(p).setY(p.y + 0.03), this.tierColor, 0.011, 0.002, 0.6, 1, _w, 0.55);
      }
    }
    if (o < A + S) {
      const q = Math.min(1, (o - A) / S), e = 1 + 2.70158 * (q - 1) ** 3 + 1.70158 * (q - 1) ** 2;   // easeOutBack: the lid overshoots and settles
      this.lidPivot.rotation.x = -1.85 * e;
      const pop = 1 + 0.07 * (1 - q);
      this.chest.scale.set(1.5 * pop, 1.5 * pop, 1.5 * pop);
      this.fx.glow.hold(_v.copy(p).setY(p.y + 0.03), this.tierColor, (elite ? 0.17 : 0.12) * (1 - q * 0.6), 0.95);
      return null;
    }
    // the reveal beat: lid up, glow held, a spark drifting now and then — then the pick
    this.lidPivot.rotation.x = -1.85;
    this.chest.scale.setScalar(1.5);
    this.fx.glow.hold(_v.copy(p).setY(p.y + 0.03), this.tierColor, elite ? 0.15 : 0.11, 0.95);
    if ((this.sparkT -= dt) <= 0) {
      this.sparkT = 0.22 + Math.random() * 0.2;
      _w.set((Math.random() - 0.5) * 0.02, 0.05 + Math.random() * 0.03, (Math.random() - 0.5) * 0.02);
      this.fx.glow.emit(_v.copy(p).setY(p.y + 0.035), this.tierColor, 0.008, 0.001, 0.6, 1, _w, -0.01);
    }
    if (o >= A + S + R) { this.hide(); return 'taken'; }
    return null;
  }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
