// The jungle's small animals. None can be hurt and none can hurt: they live off the Weave (jungle-weave.js).
//
//   Lacewings   drift to where nectar lies, sip it, and carry it to the nearest Lantern bough
//   Glimmers    roost in the Lanterns, stream out when one opens, carry the light down to the nearest pool, and fall into step until they blink as one
//   Dartlings   sit tight until a pulse, a bug or the jelly comes close, then leap; the landing is a pulse of its own, and rings in water.
//               A Lacewing that comes down too near one is its supper
//   Mossbacks   graze where the Weave has glowed, and shut themselves up like stones near a bug. They walk as a tortoise does, a foot at a
//               time, and a foot that is down stays where it is while the body goes over it (FEET)
//   Siltlings   live in chimneys of mud on the river's gravel banks: down to the water for what it has washed up, and home with it to
//               the roots, which is a pulse. They stop and rear up at the jelly, and run for the hole when it or a bug touches them
//   the Skeins  long ribbons that sail between the Heartroots, two of them toward the last great pulse, dusting nectar under it
//
// Only what is near the jelly is worth moving, so an animal left far behind settles again out of sight ahead.
import * as THREE from 'three';
import { PLAY, smooth } from './jungle-land.js';
import { livingMesh, stem, pod } from './jungle-plants.js';
import { livingMaterial } from './jungle-shader.js';
import { loadScans } from './jungle-textures.js';
import { upload } from './batch.js';

const mix = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2, FAR = 2.3;        // m from the jelly: past this an animal is settled again
const wing = (S, side, len, wide, back) => S.sheet(3, 2, (u, v, k) => {
  // folded up over its back, or spread
  const a = k * 1.75 - 0.15, out = len * u, z = (v * 2 - 1) * wide * Math.sin(Math.PI * (0.18 + 0.72 * u)) + back * (0.3 + u);
  return [side * (0.0012 + out * Math.sin(a)), 0.002 + out * Math.cos(a), z];
}, () => [0.6, 1, 0.12]);

// a Mossback's feet where they rest (x, z; m), in the order it lifts them: hind, fore, then the other side. One full round takes it ROUND m,
// and each foot is in the air for LIFTED of it, so three or four are always down
const REACH = 0.035;   // m of rise or fall across a stride at full size, including a turn on a slope
export const FEET = [[0.0225, -0.0205], [0.0225, 0.0215], [-0.0225, -0.0205], [-0.0225, 0.0215]], ROUND = 0.017, LIFTED = 0.21;
const HASTE = 0.18;    // s: a step out of turn, by a foot the ground has left too far above or below the body
const KINDS = {
  lacewing: {
    many: 34, tint: ['#8d86ae', '#7fa3a8'], pale: '#4a5254', glow: '#b9d8e6', veins: [1, 0.8], sheen: 0.5, tall: 0.02,
    shape: (S) => {
      for (const side of [-1, 1]) { wing(S, side, 0.017, 0.0075, 0.003); wing(S, side, 0.012, 0.006, -0.0065); }
      pod(S, [0, 0, 0], { r: (u) => 0.0014 * Math.sin(Math.PI * u), tall: () => 0.004, nu: 3, sides: 5, tinted: 0 });
      S.sheet(3, 4, (u, v) => { const a = v * TAU, R = 0.0013 * Math.sin(Math.PI * (0.1 + 0.85 * u)); return [Math.cos(a) * R, 0.002 + Math.sin(a) * R, 0.008 - 0.02 * u]; }, () => [0.4, 0, 0]);
    },
  },
  dartling: {
    many: 22, tint: ['#7f9c5c', '#5c8f8a'], pale: '#e2c48a', glow: '#c6ec9c', veins: [0.4, 0.3], sheen: 1, tall: 0.02,
    shape: (S) => {
      // a smooth body, squat at rest and stretched in a leap, with eyes that shine
      S.sheet(6, 8, (u, v, k) => { const a = v * TAU, R = Math.sin(Math.PI * (0.06 + 0.9 * u)) * (k ? 0.0062 : 0.0084); return [Math.cos(a) * R, 0.007 + Math.sin(a) * R * 0.72 + (k ? 0.004 * u : 0), (u - 0.5) * (k ? 0.03 : 0.021)]; }, (u) => [0.5 + 0.5 * u, 1, 0]);
      for (const side of [-1, 1]) {
        pod(S, [side * 0.0045, 0.0098, 0.0062], { r: (u) => 0.0026 * Math.sin(Math.PI * (0.1 + 0.9 * u)), tall: () => 0.005, nu: 3, sides: 6, tinted: 0, glow: () => 0.8 });
        stem(S, (u, k) => k ? [side * (0.005 + 0.004 * u), 0.006 - 0.004 * u, -0.012 - 0.022 * u, 0.0016 * (1 - 0.6 * u)] : [side * (0.007 + 0.006 * Math.sin(u * 3)), 0.007 * (1 - u) + 0.006 * Math.sin(u * 3), -0.006 + 0.01 * u, 0.0018 * (1 - 0.5 * u)], { nu: 4, sides: 4 });
      }
    },
  },
  mossback: {
    many: 18, walks: true, tint: ['#5d6f42', '#6f7a48'], pale: '#b8935c', glow: '#a9e08f', veins: [0.3, 0.1], sheen: 0.35, tall: 0.03, skin: ['leaf', 'cap'], scan: ['shell', 'hide'], scanTint: ['#b7a468', '#c2a66a'],   // (horn: the leaf's green under a plated shell is lost in the moss)
   
    shape: (S, r) => {
      const scanned = loadScans.has('land');
      // a domed shell (low when shut), a garden growing on it, a head and four legs it draws in. The legs come out from under the shell, bent, to feet seen from above
      S.sheet(5, 12, (u, v, k) => { const a = v * TAU, R = 0.021 * Math.cos(u * Math.PI / 2) * (1 + 0.05 * Math.sin(a * 5)); return [Math.cos(a) * R, (k ? 0.006 : 0.0005) + 0.0155 * Math.sin(u * Math.PI / 2), Math.sin(a) * R * 1.2]; }, (u) => [scanned ? 0 : 0.4 + 0.6 * u, 1, 0], (u, v) => (scanned ? [(1 - u) * Math.cos(v * TAU), 0.5 + 0.5 * (1 - u) * Math.sin(v * TAU)] : [Math.abs(v * 12 % 2 - 1), u]));   // (its plates are laid out from above)
      for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * 0.014, h = 0.0155 * Math.sqrt(1 - (d / 0.021) ** 2), l = 0.006 + r() * 0.008, y = r() * TAU; S.sheet(1, 1, (u, v, k) => [Math.cos(a) * d + Math.cos(y) * (v - 0.5) * 0.003 * (1 - u * 0.8) + u * 0.002, (k ? 0.006 : 0.0005) + h + l * u * (k ? 1 : 0.5), Math.sin(a) * d * 1.2 + Math.sin(y) * (v - 0.5) * 0.003], (u) => [1, 1, 0.5 * u], scanned ? (u, v) => [0.45 + 0.14 * v, 0.3 + 0.12 * u] : undefined); }
      S.petal = [5, 0, 0];
      S.sheet(4, 6, (u, v, k) => { const a = v * TAU, R = 0.0055 * Math.sin(Math.PI * (0.08 + 0.87 * u)) * (k ? 1 : 0.6); return [Math.cos(a) * R, 0.008 + Math.sin(a) * R * 0.8, (k ? 0.022 : 0.012) + u * 0.013 * (k ? 1 : 0.4)]; }, () => [0.7, 0, 0]);
      FEET.forEach(([x, z], i) => {
        S.petal = [i + 1, 0, 0];
        S.sheet(2, 5, (u, v, k) => {
          const a = v * TAU, R = 0.0042 + 0.0006 * u, out = Math.min(1, u * 1.7), to = [mix(0.011 * Math.sign(x), x, out), mix(0.012 * Math.sign(z), z, out)];
          return k ? [to[0] + Math.cos(a) * R, 0.0105 * (1 - u ** 1.6), to[1] + Math.sin(a) * R * (1 + 0.25 * u)] : [Math.sign(x) * 0.01 + Math.cos(a) * R, 0.006 * (1 - u), Math.sign(z) * 0.01 + Math.sin(a) * R];
        }, (u) => [Math.min(1, u * 1.7), 0, 0]);
      });
      S.petal = [0, 0, 0];
    },
  },
};

// a Siltling: a flat shell, a fan of a tail, six quick legs (three step while three stand), and two claws. Pose 1 holds up what it carries
const SILTLING = {
  walks: true, tint: ['#8a7a5c', '#6c7f74'], pale: '#c98f62', glow: '#ffd9a0', veins: [0.3, 0.2], sheen: 0.9, tall: 0.02,
  shape: (S) => {
    S.sheet(6, 7, (u, v) => { const a = v * TAU, R = 0.0052 * Math.sin(Math.PI * (0.1 + 0.82 * u)) ** 0.7 * (1 - 0.25 * u); return [Math.cos(a) * R, 0.0045 + Math.sin(a) * R * 0.62, 0.009 - 0.02 * u]; }, (u) => [0.4, 1, 0], (u, v) => [Math.abs(v * 8 % 2 - 1), u * 3]);
    S.sheet(1, 4, (u, v) => [(v - 0.5) * (0.004 + 0.008 * u), 0.004 - 0.0015 * u, -0.0105 - 0.005 * u * (1 - 1.2 * (v - 0.5) ** 2)], () => [0.4, 0, 0]);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) S.petal = [(i + (side > 0)) % 2 + 1, 0, 0], stem(S, (u) => [side * (0.004 + 0.0075 * u), 0.0045 + 0.004 * Math.sin(u * 2.6) - 0.004 * u, 0.004 - 0.0045 * i + (1 - i) * 0.003 * u, 0.0007 * (1 - 0.5 * u)], { nu: 2, sides: 3, tinted: 0 });
      S.petal = [0, 0, 0];
      stem(S, (u, k) => [side * mix(0.004 + 0.004 * Math.sin(u * 2.4), 0.004 + 0.0045 * Math.sin(u * 2.9), k), 0.005 + mix(0.001, 0.0095, k) * u, 0.008 + mix(0.0115, 0.007, k) * u, 0.0009 + 0.0017 * smooth(0.45, 0.8, u) * (1.25 - u)], { nu: 5, sides: 4, tinted: 0 });
      pod(S, [side * 0.0022, 0.0066, 0.0084], { r: (u) => 0.001 * Math.sin(Math.PI * (0.1 + 0.9 * u)), tall: () => 0.0022, nu: 2, sides: 4, tinted: 0, glow: () => 0.5 });
    }
    pod(S, [0, 0.0125, 0.0155], { r: (u, k) => 0.0034 * k * Math.sin(Math.PI * (0.06 + 0.88 * u)), tall: (k) => 0.0002 + 0.0066 * k, nu: 3, sides: 5, tinted: 0, glow: () => 0.9 });
  },
};

const GLIMMERS = 120, SKEINS = 5, RIBBON = 26;   // RIBBON: joints in a Skein

export class Animals {
  // ground: jungle-land.js; lanterns: [{ x, y, z }]; hearts: the Heartroots; open(x, z): nothing solid there; wind: jungle-wind.js
  constructor(root, shared, { land, weave, random, lanterns, hearts, open, water, homes, banks, bells, wind }) {
    Object.assign(this, { land, weave, random, lanterns, hearts, open, water, homes, banks, bells, wind });
    this.t = 0; this.leaps = 0; this.sips = 0; this.fed = 0; this.caught = 0; this.hauls = 0; this.slept = 0;   // (stories count these)
    this.herds = Object.entries({ ...KINDS, siltling: { ...SILTLING, many: homes.length } }).filter(([, k]) => k.many).map(([name, k]) => {
      const M = livingMesh({ ...k, posed: true, bend: 0 }, shared, k.many, random);
      if (k.walks) { M.walk = new THREE.InstancedBufferAttribute(new Float32Array(k.many * 16), 16).setUsage(THREE.DynamicDrawUsage); M.mesh.geometry.setAttribute('aWalk', M.walk); }
      M.mesh.name = name; root.add(M.mesh);
      const list = Array.from({ length: k.many }, () => ({ name, x: 0, y: 0, z: 0, yaw: random() * TAU, pose: 0, roll: 0, size: (name === 'siltling' ? 1.15 : 0.85) + random() * 0.4, seed: random(), vx: 0, vy: 0, vz: 0, wait: random() * 2, load: 0, tx: 0, tz: 0, up: 0, air: 0, lamp: null, shut: 0, tread: random(), ...(k.walks && { walk: new Float32Array(16) }) }));
      return { name, list, ...M };
    });
    this.byName = Object.fromEntries(this.herds.map((h) => [h.name, h]));
    this.makeGlimmers(root, shared);
    this.makeSkeins(root, shared);
    this.reset(0, 0);
  }

  reset(x, z) {
    for (const h of this.herds) h.list.forEach((a, i) => (h.name === 'siltling' ? this.indoors(a, i) : this.settle(a, x, z, 0.35)));
    for (const g of this.glimmers) this.roost(g, x, z);
    this.skeins.forEach((S, s) => {
      const goal = s % Math.max(1, this.hearts.length), H = this.hearts[goal] || { x: 1, z: 1 };
      S.spine.forEach((p, i) => p.set(H.x + 0.02 * i, this.land.at(H.x, H.z) + S.high, H.z));
      S.goal = goal; S.yaw = S.beat; S.call = null; S.round = false;
    });
  }

  // down its hole
  indoors(a, i) { const H = a.home = this.homes[i]; a.x = H.x; a.z = H.z; a.y = H.y - 0.015; a.does = 'in'; a.wait = 1.5 + this.random() * 4; a.hide = a.pose = a.bold = a.rear = a.go = a.nose = a.load = 0; a.yaw = H.yaw; }

  // somewhere open round (x, z), `near` to FAR away
  settle(a, x, z, near) {
    for (let i = 0; i < 12; i++) {
      const b = this.random() * TAU, d = near + Math.sqrt(this.random()) * (FAR - 0.2 - near);
      a.x = x + Math.cos(b) * d; a.z = z + Math.sin(b) * d;
      if (Math.abs(a.x) < PLAY && Math.abs(a.z) < PLAY && this.open(a.x, a.z) &&
          (a.name !== 'mossback' || this.land.slope(a.x, a.z, 0.04 * a.size) < 0.8)) break;
    }
    a.x = Math.max(-PLAY, Math.min(PLAY, a.x)); a.z = Math.max(-PLAY, Math.min(PLAY, a.z));
    a.y = this.land.at(a.x, a.z) + (a.name === 'lacewing' ? 0.1 : 0);
    a.vx = a.vy = a.vz = 0; a.air = 0; a.tx = a.x; a.tz = a.z; a.load = 0; a.shut = 0; a.lamp = null; a.young = 0; a.go = a.turn = 0; a.stands = false;
  }

  lanternBy(x, z) { let best = null, d = 1e9; for (const L of this.lanterns) { const q = (L.x - x) ** 2 + (L.z - z) ** 2; if (q < d) { d = q; best = L; } } return best; }

  // --- one step each ---
  lacewing(a, dt, J, speed) {
    const W = this.weave, ground = this.land.at(a.x, a.z), jx = a.x - J.x, jz = a.z - J.z, near = Math.hypot(jx, jz, a.y - J.y - 0.05);
    const scare = Math.max(near < 0.2 ? (0.2 - near) * 5 * (0.35 + speed) : 0, W.read(W.fear, a.x, a.z) > 0.35 ? 0.5 : 0);
    a.wait -= dt;
    const gone = Math.hypot(a.tx - a.x, a.tz - a.z);
    if (a.wait <= 0 || (gone < 0.03 && a.wait > 1.5 && !a.bell)) {
      a.wait = 0.8 + this.random() * 1.2;
      if (a.load) {                       // to a Lantern, and pour
        a.lamp ||= this.lanternBy(a.x, a.z);
        if (a.lamp && Math.hypot(a.lamp.x - a.x, a.lamp.z - a.z) < 0.1) { W.spot(W.nectar, a.lamp.x, a.lamp.z, 0.12, 0.34); a.load = 0; a.lamp = null; this.fed++; }
        else if (a.lamp) { a.tx = a.lamp.x + (this.random() - 0.5) * 0.06; a.tz = a.lamp.z + (this.random() - 0.5) * 0.06; }
      } else if (gone < 0.05 && W.read(W.nectar, a.x, a.z) > 0.15) { a.load = 1; a.wait = 1.2; this.sips++; }   // it sips a while
      else {                              // off to the richest of a few spots it can smell
        let best = -1;
        for (let i = 0; i < 6; i++) { const b = this.random() * TAU, d = 0.1 + this.random() * 0.7, x = a.x + Math.cos(b) * d, z = a.z + Math.sin(b) * d, s = W.read(W.nectar, x, z) * 3 - W.read(W.fear, x, z) + this.random() * 0.25 - (Math.hypot(x - J.x, z - J.z) < 0.15 ? 0.6 : 0); if (s > best && Math.abs(x) < PLAY && Math.abs(z) < PLAY) { best = s; a.tx = x; a.tz = z; } }
        a.bell = 0;
        if (best < 0.4 && !scare) for (let i = 0; i < 60; i++) {     // nothing to drink: under a Hushbell near by, to sleep
          const o = (this.random() * this.bells.length / 8 | 0) * 8, B = this.bells;
          if ((B[o] - a.x) ** 2 + (B[o + 2] - a.z) ** 2 < 0.36 && Math.hypot(B[o] - J.x, B[o + 2] - J.z) > 0.25) { a.tx = B[o]; a.tz = B[o + 2]; a.bell = 0.05 * B[o + 3]; a.wait = 5 + 4 * this.random(); break; }
        }
      }
    }
    if (a.bell && scare) { a.bell = 0; a.wait = 0; }
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz) + 1e-6, sleeps = a.bell && d < 0.03, go = Math.min(1, d * 6) * 0.3;
    const flit = this.t * 7 + a.seed * 50, k = 1 - Math.exp(-4 * dt), stray = sleeps ? 0 : 0.09;
    a.vx += ((dx / d) * go + Math.sin(flit) * stray + jx / (near + 0.01) * scare - a.vx) * k;
    a.vz += ((dz / d) * go + Math.cos(flit * 0.83) * stray + jz / (near + 0.01) * scare - a.vz) * k;
    const rest = sleeps || (a.load && a.wait > 0.2 && !a.lamp && gone < 0.06);
    const want = ground + (sleeps ? a.bell : rest ? 0.045 : 0.1 + 0.05 * a.seed + Math.sin(flit * 0.31) * 0.02 + scare * 0.12);
    a.vy += ((want - a.y) * 5 - a.vy) * k;
    a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    if (!sleeps) a.yaw = Math.atan2(a.vx, a.vz); else this.slept++;
    a.pose = rest ? 0.12 + 0.1 * Math.sin(this.t * 3 + a.seed * 9) : 0.5 + 0.5 * Math.sin(this.t * (22 + 8 * a.seed + scare * 10) + a.seed * 40);
  }

  dartling(a, dt, J) {
    const W = this.weave;
    if (a.air > 0) {
      a.air -= dt; a.vy -= 1.7 * dt;
      a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
      const g = this.land.at(a.x, a.z);
      a.pose = Math.min(1, a.pose + dt * 12);
      if ((a.vy < 0 && a.y <= g) || a.air <= 0) { a.y = g; a.air = 0; a.wait = 0.5 + this.random() * 1.5; W.pulse(a.x, a.z, 0.34); W.spot(W.press, a.x, a.z, 0.06, 0.6); this.water.ripples.push(a.x, a.z, 0.02, 0.5); this.leaps++; a.prey = null; }
      const L = a.prey;
      if (L && Math.hypot(L.x - a.x, L.y - a.y, L.z - a.z) < 0.035) { a.prey = null; this.caught++; W.spot(W.nectar, a.x, a.z, 0.1, L.load ? 0.5 : 0.15); this.settle(L, J.x, J.z, 1.2); }
      return;
    }
    a.pose = Math.max(0, a.pose - dt * 8);
    a.y = this.land.at(a.x, a.z);
    a.wait -= dt;
    const jx = a.x - J.x, jz = a.z - J.z, d = Math.hypot(jx, jz);
    // one flies by, low and close: it springs to where the Lacewing will be
    if (a.wait <= 0 && d > 0.25 && (a.hunger = (a.hunger ?? a.seed * 12) - dt) <= 0) {
      a.hunger = 0.4;
      for (const L of this.byName.lacewing.list) {
        const time = 0.16, x = L.x + L.vx * time, z = L.z + L.vz * time, up = L.y + L.vy * time - a.y, far = Math.hypot(x - a.x, z - a.z);
        if (far > 0.17 || up > 0.17 || up < 0.02 || !this.open(x, z)) continue;
        a.hunger = 9 + this.random() * 12; a.prey = L; a.vx = (x - a.x) / time; a.vz = (z - a.z) / time; a.vy = up / time + 0.85 * time; a.air = 1; a.yaw = Math.atan2(a.vx, a.vz);
        return;
      }
    }
    const startled = (d < 0.17 && Math.abs(a.y - J.y) < 0.15) || W.read(W.fear, a.x, a.z) > 0.3 || W.read(W.glow, a.x, a.z) > 0.32;
    if (a.wait > 0 || !(startled || this.random() < dt * 0.05)) return;
    // away from what startled it, onto open ground
    const from = d < 0.4 ? Math.atan2(jz, jx) : this.random() * TAU;
    for (let i = 0; i < 6; i++) {
      const b = from + (this.random() - 0.5) * (0.8 + i * 0.7), r = 0.14 + this.random() * 0.16, x = a.x + Math.cos(b) * r, z = a.z + Math.sin(b) * r;
      if (Math.abs(x) > PLAY || Math.abs(z) > PLAY || !this.open(x, z)) continue;
      const up = Math.max(0, this.land.at(x, z) - a.y), vy = Math.sqrt(3.4 * (up + 0.05 + this.random() * 0.05)), time = vy / 1.7 + Math.sqrt(Math.max(0, 2 * ((vy * vy) / 3.4 - (this.land.at(x, z) - a.y)) / 1.7));
      a.vy = vy; a.vx = (x - a.x) / time; a.vz = (z - a.z) / time; a.air = time + 0.05; a.yaw = Math.atan2(a.vx, a.vz);
      return;
    }
    a.wait = 0.5;
  }

  mossback(a, dt, J) {
    const W = this.weave, d = Math.hypot(a.x - J.x, a.z - J.z);
    if (d < 0.09 || W.read(W.fear, a.x, a.z) > 0.2) a.shut = 2.2;
    a.shut = Math.max(0, a.shut - dt);
    const out = a.shut > 0 ? 0 : 1;
    a.pose += (out - a.pose) * (1 - Math.exp(-(out ? 2.5 : 14) * dt));
    a.wait -= dt;
    if (a.wait <= 0) {   // toward where the Weave glows, or it wanders
      a.wait = 2 + this.random() * 3;
      let best = -1;
      for (let i = 0; i < 5; i++) { const b = this.random() * TAU, r = 0.12 + this.random() * 0.3, x = a.x + Math.cos(b) * r, z = a.z + Math.sin(b) * r, s = W.read(W.glow, x, z) * 2 + W.read(W.thread, x, z) * 0.4 + this.random() * 0.4; if (s > best && Math.abs(x) < PLAY && Math.abs(z) < PLAY && this.open(x, z) && this.land.slope(x, z) < 0.8) { best = s; a.tx = x; a.tz = z; } }
    }
    // Check both sides of the next stride. A clear grazing spot can lie across a sheer bank.
    const floor = this.land.at(a.x, a.z), s = Math.sin(a.yaw), c = Math.cos(a.yaw);
    const front = 0.044 * a.size, side = 0.023 * a.size;
    const blocked = Math.abs(this.land.at(a.x + front * s + side * c, a.z + front * c - side * s) - floor) > REACH * a.size ||
      Math.abs(this.land.at(a.x + front * s - side * c, a.z + front * c + side * s) - floor) > REACH * a.size;
    if (blocked && (a.tx - a.x) * s + (a.tz - a.z) * c >= 0) {
      a.tx = a.x - 0.12 * s; a.tz = a.z - 0.12 * c; a.wait = 5;
    }
    // it turns slowly, on its feet, and gets going once it is all the way out
    const dx = a.tx - a.x, dz = a.tz - a.z, off = Math.atan2(dx, dz) - a.yaw, turn = Math.atan2(Math.sin(off), Math.cos(off)), on = Math.hypot(dx, dz) > 0.01 ? smooth(0.7, 0.95, a.pose) : 0, ease = 1 - Math.exp(-6 * dt);
    a.go += (0.022 * on * Math.max(0.2, Math.cos(turn)) - a.go) * ease;
    a.turn += (Math.max(-0.8, Math.min(0.8, turn * 2)) * on - a.turn) * ease;
    if (blocked) a.go = 0;
    const v = a.go * (1 + 0.3 * Math.sin(a.tread * TAU * 4));   // (it heaves itself along, a little with each step)
    a.yaw += a.turn * dt; a.x += Math.sin(a.yaw) * v * dt; a.z += Math.cos(a.yaw) * v * dt;
    this.tread(a, dt);
  }

  // a Mossback's feet go down where the body will be, and stay; the body rides on them, so it lies to the slope
  tread(a, dt) {
    const feet = a.feet ||= FEET.map(() => ({ x: 0, y: 0, z: 0, fx: 0, fz: 0, out: 1, lift: 0, up: false })), w = a.walk, new_ = !a.stands || a.pose < 0.1;
    let pace = (a.go + Math.abs(a.turn) * 0.03) / (ROUND * a.size);                  // rounds a second
    if (pace < 0.7 && feet.some((f) => f.up)) pace = 0.7;                             // (it never stops with a foot in the air)
    const floor = this.land.at(a.x, a.z), reach = REACH * a.size, far = (y) => Math.abs(y - floor) > reach;
    // On a steep bank the body can walk away from the height of a foot that is down. That foot steps back in, out of turn: once no other foot is up, and the rest wait for it.
    if (new_) a.hasty = null; else if (!a.hasty && !feet.some((f) => f.up)) { a.hasty = feet.find((f) => far(f.y)); a.haste = 0; }
    if (a.hasty) a.haste = Math.min(1, a.haste + dt / HASTE); else a.tread = (a.tread + pace * dt) % 1;
    for (let i = 0; i < 4; i++) {
      const f = feet[i], own = f === a.hasty, q = own ? a.haste * LIFTED : (a.tread + 1 - i / 4) % 1;
      if (!new_ && !f.up && (a.hasty ? !own : q >= LIFTED)) continue;
      const k = new_ ? 1 : Math.min(1, q >= LIFTED ? 1 : q / LIFTED), ahead = new_ || own || pace < 0.01 ? 0 : ((1 - k) * LIFTED + (1 - LIFTED) / 2) / pace;   // (s: to the middle of its next time down)
      const yaw = a.yaw + a.turn * ahead, s = Math.sin(yaw), c = Math.cos(yaw), X = FEET[i][0] * a.size, Z = FEET[i][1] * a.size + a.go * ahead;
      const ox = X * c + Z * s, oz = Z * c - X * s, e = k * k * (3 - 2 * k);
      // as it lifts it picks how far out from under the shell it comes down: nearer where the ground there is too high or low, and at last right under it
      if (!f.up || new_) { f.out = [1, 0.45, 0.2, 0].find((o) => !far(this.land.at(a.x + ox * o, a.z + oz * o))); f.up = !new_; f.fx = f.x; f.fz = f.z; }
      f.x = mix(f.fx, a.x + ox * f.out, e); f.z = mix(f.fz, a.z + oz * f.out, e); f.y = this.land.at(f.x, f.z);
      f.lift = 0.0055 * a.size * Math.sin(Math.PI * k); if (k === 1) { f.up = false; f.lift = 0; if (own) a.hasty = null; }
    }
    const [hl, fl, hr, fr] = feet, steps = Math.min(1, a.go / 0.022 + Math.abs(a.turn)), side = Math.sin(a.tread * TAU), k = new_ ? 1 : 1 - Math.exp(-12 * dt);
    const y = Math.max((hl.y + fl.y + hr.y + fr.y) / 4, floor) + 0.0007 * steps * Math.sin(a.tread * TAU * 4);
    a.y += (y - a.y) * k;
    a.y = Math.max(floor - reach, Math.min(floor + reach, a.y));
    w[3] += (Math.atan2(fl.y + fr.y - hl.y - hr.y, 0.084 * a.size) - w[3]) * k;
    w[7] += (Math.atan2(hl.y + fl.y - hr.y - fr.y, 0.09 * a.size) + 0.07 * steps * side - w[7]) * k;   // (over onto the side that stands)
    w[11] = (0.5 * a.turn - 0.13 * steps * side + 0.35 * (1 - steps) * Math.sin(this.t * 0.7 + a.seed * 40)) * a.pose;   // it looks where it turns, and about when it stands
    w[15] = 0.0022 * steps * Math.sin(a.tread * TAU * 2) * a.pose;
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw);
    feet.forEach((f, i) => { const X = FEET[i][0] * a.size, Z = FEET[i][1] * a.size; w[i * 4] = (f.x - a.x - X * c - Z * s) * a.pose; w[i * 4 + 1] = (f.y + f.lift - a.y) * a.pose; w[i * 4 + 2] = (f.z - a.z + X * s - Z * c) * a.pose; });
    a.stands = true;
  }

  // up out of its chimney nose first (way 1), or down it head first (way -1). e: 0 out of sight in the hole, 0.5 its eyes over the rim, 1 on top
  den(a, e, way) {
    const H = a.home, v = smooth(0, 0.5, e), u = smooth(0.5, 1, e), out = way * mix(0.0035, 0.011, u);
    a.x = H.x + Math.sin(a.yaw) * out; a.z = H.z + Math.cos(a.yaw) * out; a.y = H.y + mix(mix(-0.012, 0.015, v), 0.02, u);
    a.nose = way * 1.45 * (1 - u); a.grown = mix(0.6, 1, u); a.roll = 0.1 * Math.sin(this.t * 7 + a.seed * 9) * v * (1 - u);
  }

  // where it goes next: the water's edge, a little along the gravel
  forage(a) {
    const H = a.home, i = a.step = Math.max(H.run[0], Math.min(H.run[1], Math.max(H.at - 7, Math.min(H.at + 7, (a.step ?? H.at) + Math.round((this.random() - 0.5) * 7))))), p = this.land.river[i];
    [a.tx, a.tz] = this.banks.beside(p, H.side, this.banks.wander(p, H.side) + 0.02 * this.random() - 0.006);
  }

  siltling(a, dt, J) {
    const W = this.weave, H = a.home, away = Math.hypot(a.x - J.x, a.z - J.z), over = Math.hypot(H.x - J.x, H.z - J.z) < 0.1;
    if (away < 0.08 || W.read(W.fear, a.x, a.z) > 0.2) a.hide = 2.5;
    a.hide -= dt; a.wait -= dt; a.bold -= dt;
    if (a.does === 'in') {
      if (a.wait > 0 || a.hide > 0 || over) return;
      a.step = H.at; this.forage(a); a.yaw = Math.atan2(a.tx - H.x, a.tz - H.z); a.stops = 2 + (this.random() * 3 | 0); a.does = 'up'; a.e = 0; a.look = 0.8 + this.random();
    }
    // up to its eyes, a look round, and out
    if (a.does === 'up') {
      if (a.hide > 0 || over) { a.e -= dt * 1.6; a.look = Math.max(a.look, 0.6); if (a.e <= 0) { this.indoors(a, this.homes.indexOf(H)); return; } }
      else if (a.e < 0.5 || (a.look -= dt) <= 0) a.e = Math.min(1, a.e < 0.5 ? Math.min(0.5, a.e + dt * 0.7) : a.e + dt * 0.8);
      this.den(a, a.e, 1);
      if (a.e >= 1) a.does = 'out';
      return;
    }
    if (a.does === 'down') {
      a.e -= dt * (a.hide > 0 ? 2.6 : 1);
      this.den(a, Math.max(0, a.e), -1); a.pose = a.load * smooth(0.4, 0.8, a.e);
      if (a.e > 0) return;
      if (a.load) { this.hauls++; W.pulse(H.x, H.z, 0.6); W.spot(W.nectar, H.x, H.z, 0.1, 0.3); }   // what the river brought goes down to the roots
      const hid = a.hide; this.indoors(a, this.homes.indexOf(H)); a.hide = hid;
      return;
    }
    if (a.hide > 0 && a.does !== 'home') { a.does = 'home'; a.load = 0; }                  // it drops what it had and runs
    // the jelly near: it stops, turns to it and rears up, then gets used to it
    if (away < 0.28 && a.hide <= 0 && a.bold <= 0) { a.bold = 5 + 3 * this.random(); a.rear = 1.3; }
    a.rear = a.hide > 0 ? 0 : Math.max(0, a.rear - dt);
    if (a.does === 'pick' && a.wait <= 0 && !a.rear) { if (--a.stops > 0) { this.forage(a); a.does = 'out'; } else { a.load = 1; a.does = 'home'; } }
    if (a.does === 'home') { a.tx = H.x; a.tz = H.z; }
    if (a.hide > 0 && over) { a.tx = a.x + (a.x - J.x); a.tz = a.z + (a.z - J.z); }          // (the jelly sits on its hole: just away)
    const dx = a.tx - a.x, dz = a.tz - a.z, l = Math.hypot(dx, dz), still = a.rear > 0 || a.does === 'pick';
    // in fits and starts, and flat out when it is scared
    a.go += ((still ? 0 : a.hide > 0 ? 0.2 : 0.055 * smooth(-0.5, 0.1, Math.sin(this.t * 2.3 + a.seed * 20))) - a.go) * (1 - Math.exp(-9 * dt));
    a.pose += (a.load - a.pose) * (1 - Math.exp(-6 * dt));
    const home = a.does === 'home' && !(a.hide > 0 && over);
    if (home && l < 0.0115 && a.y > H.y + 0.017) { a.yaw = Math.atan2(dx, dz); a.does = 'down'; a.e = 1; return; }
    if (a.does === 'out' && l < 0.005) { a.does = 'pick'; a.wait = 1 + this.random() * 1.8; }
    const faced = a.yaw, face = a.rear > 0 ? Math.atan2(J.x - a.x, J.z - a.z) : a.does === 'pick' ? a.yaw + 0.6 * Math.sin(this.t * 1.7 + a.seed * 9) * dt * 9 : Math.atan2(dx, dz);
    let turn = face - a.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); a.yaw += turn * (1 - Math.exp(-(a.hide > 0 ? 14 : 7) * dt));
    const v = Math.min(home ? Math.max(0, l - 0.0112) : l, a.go * dt), was = a.y;
    if (l > 1e-5) { a.x += dx / l * v; a.z += dz / l * v; }
const top = smooth(0.026, 0.011, Math.hypot(a.x - H.x, a.z - H.z));
    const up = (mix(this.banks.height(a.x, a.z), H.y + 0.02, top) - a.y) * (1 - Math.exp(-20 * dt)), most = 0.25 * dt;   // (over its chimney)
    a.y += Math.max(-most, Math.min(most, up));   // (it climbs the lip of a cut bank, and isn't put on top of it)
    const slope = v > 1e-5 ? Math.max(-1, Math.min(1, Math.atan2(a.y - was, v))) : a.nose;
    a.nose += ((a.rear > 0 ? 0.5 + 0.08 * Math.sin(this.t * 9 + a.seed * 9) : a.does === 'pick' ? -0.22 + 0.12 * Math.sin(this.t * 8 + a.seed * 9) : slope) - a.nose) * (1 - Math.exp(-10 * dt));
    a.grown = 1;
    // its feet go back under it just as fast as it goes forward, three at a time, while the other three reach ahead
    a.tread = (a.tread + (v + Math.abs(a.yaw - faced) * 0.008) / (0.012 * a.size)) % 1; a.roll = Math.min(1, a.go / 0.04) * 0.08 * Math.sin(a.tread * TAU);
    for (let g = 0; g < 2; g++) {
      const q = (a.tread + g / 2) % 1, down = q < 0.5, reach = (down ? 1.5 - 6 * q : 6 * q - 4.5) * 0.002 * a.size, o = g * 4;
      a.walk[o] = Math.sin(a.yaw) * reach; a.walk[o + 1] = down ? 0 : 0.0022 * a.size * Math.sin((q - 0.5) * TAU); a.walk[o + 2] = Math.cos(a.yaw) * reach;
    }
  }

  update(dt, J, speed) {
    this.t += dt;
    for (const h of this.herds) {
      const step = this[h.name], arr = h.data.array; let n = 0;
      for (let i = 0; i < h.list.length; i++) {
        const a = h.list[i];
        if (!a.home && (a.x - J.x) ** 2 + (a.z - J.z) ** 2 > FAR * FAR) this.settle(a, J.x, J.z, 1.5);
        step.call(this, a, dt, J, speed);
        const far = Math.hypot(a.x - J.x, a.z - J.z), whole = smooth(FAR, FAR - 0.3, far) * (a.home ? a.grown : a.young = Math.min(1, a.young + dt * 1.2));   // (none pops in or out: it is small at first, and again far off)
        if (whole <= 0 || a.does === 'in') continue;   // (down its hole, or too far off to see)
        if (a.walk) for (let k = 0; k < 16; k++) h.walk.array[n * 16 + k] = a.walk[k] * (k % 4 < 3 ? whole : 1);
        const o = n++ * 8;
        arr[o] = a.x; arr[o + 1] = a.y; arr[o + 2] = a.z; arr[o + 3] = a.size * whole; arr[o + 4] = a.yaw; arr[o + 5] = a.pose; arr[o + 6] = a.roll + TAU * Math.round((a.nose || 0) * 50); arr[o + 7] = a.seed;
      }
      h.mesh.geometry.instanceCount = n; h.mesh.visible = n > 0;
      if (n) { upload(h.data, n * 8); if (h.walk) upload(h.walk, n * 16); }
    }
    this.updateGlimmers(dt, J);
    this.skeins.forEach((S, s) => this.updateSkein(S, s, dt, J));
    this.sAt.needsUpdate = this.sN.needsUpdate = true;
  }

  // --- Glimmers ---
  makeGlimmers(root, shared) {
    const g = new THREE.BufferGeometry();
    this.gAt = new THREE.BufferAttribute(new Float32Array(GLIMMERS * 4), 4).setUsage(THREE.DynamicDrawUsage);   // where, and how bright
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GLIMMERS * 3), 3)); g.setAttribute('aAt', this.gAt);
    const m = new THREE.ShaderMaterial({
      name: 'jungle glimmers', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms: { ...shared, uScale: this.scale = { value: 400 } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float uScale; attribute vec4 aAt; varying float vOn;
        void main() { vOn = aAt.w; vec4 mvPosition = viewMatrix * vec4(aAt.xyz, 1.0); gl_Position = projectionMatrix * mvPosition; gl_PointSize = 0.02 * uScale / -mvPosition.z;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uNectar; uniform float uEmit; varying float vOn;
        void main() {
        #include <logdepthbuf_fragment>
        float d = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, exp(-d * d * 5.0) - 0.007);   // (its alpha is only how much of High's corner shadow it hides: 1 all over drew its square)
        gl_FragColor = vec4(mix(uNectar, vec3(1.0, 0.9, 0.6), smoothstep(0.35, 0.0, d)) * vOn * (a + smoothstep(0.24, 0.05, d) * 1.6) * uEmit, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const p = new THREE.Points(g, m);
    p.name = 'glimmers'; p.frustumCulled = false; root.add(p);
    this.glimmers = Array.from({ length: GLIMMERS }, () => ({ x: 0, y: 0, z: 0, hx: 0, hy: 0, hz: 0, phase: this.random() * TAU, rate: 1.7 + this.random() * 0.5, seed: this.random(), out: 0 }));
  }
  // home to one of the Lanterns near (x, z)
  roost(g, x, z) {
    let L = null;
    for (let i = 0; i < 14; i++) { const q = this.lanterns[(this.random() * this.lanterns.length) | 0]; if (q && Math.hypot(q.x - x, q.z - z) < FAR) { L = q; break; } }
    L ||= this.lanternBy(x, z) || { x, z, y: this.land.at(x, z) };
    const b = this.random() * TAU, d = 0.04 + this.random() * 0.3;
    g.hx = g.x = L.x + Math.cos(b) * d; g.hz = g.z = L.z + Math.sin(b) * d; g.hy = g.y = this.land.at(g.x, g.z) + 0.07 + this.random() * 0.2; g.out = 0; g.pool = null;
  }
  // a Lantern opened: the Glimmers that live nearest stream out of it, all lit at once
  release(L) {
    let n = 0, pool = this.water.nearest(L.x, L.z);
    if (pool && Math.hypot(pool.x - L.x, pool.z - L.z) > 2) pool = null;
    for (const g of this.glimmers) if (n < 14 && Math.hypot(g.hx - L.x, g.hz - L.z) < 0.6) { g.x = L.x + (g.seed - 0.5) * 0.06; g.z = L.z + (this.random() - 0.5) * 0.06; g.y = L.y + 0.13; g.phase = 0; g.out = 4 + g.seed * 2; g.pool = pool; n++; }
  }
  updateGlimmers(dt, J) {
    const arr = this.gAt.array, G = this.glimmers;
    for (let i = 0; i < G.length; i++) {
      const g = G[i];
      if ((g.hx - J.x) ** 2 + (g.hz - J.z) ** 2 > FAR * FAR) this.roost(g, J.x, J.z);
      // it hurries or holds its blink to match two others close by: soon a whole bank blinks together
      let pull = 0;
      for (let n = 1; n <= 2; n++) { const o = G[(i + n * 7 + (this.t * 10 | 0)) % G.length]; if ((o.x - g.x) ** 2 + (o.z - g.z) ** 2 < 0.35) pull += Math.sin(o.phase - g.phase); }
      g.phase = (g.phase + (g.rate + pull * 1.4) * dt) % TAU;
      g.out = Math.max(0, g.out - dt);
      const w = this.t * (0.5 + g.seed) + g.seed * 90, wide = g.out > 0 ? 0.16 : 0.05;
      const gust = this.wind.at(g.x, g.z) * 0.12;   // (a gust blows them downwind of their roost, and they find their way back after it)
      let tx = g.hx + Math.sin(w) * wide + this.wind.x * gust, ty = g.hy + Math.sin(w * 1.7) * wide * 0.5 + (g.out > 0 ? 0.08 : 0), tz = g.hz + Math.cos(w * 0.9) * wide + this.wind.z * gust;
      if (g.pool && g.out < 3.6) {   // down to the pool, dip, and home without its light
        const p = g.pool; g.out = Math.max(g.out, 0.5);
        tx = p.x + (g.seed - 0.5) * p.r; tz = p.z + Math.sin(g.seed * 40) * p.r * 0.5; ty = p.y + 0.004 + Math.min(0.12, Math.hypot(tx - g.x, tz - g.z) * 0.5);
        if (Math.hypot(tx - g.x, tz - g.z) < 0.03 && g.y < p.y + 0.03) { this.water.give(p, 0.13); g.pool = null; g.out = 0; }
      }
      const dx = g.x - J.x, dy = g.y - J.y - 0.04, dz = g.z - J.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4;
      if (d < 0.2) { const k = (0.2 - d) / d; tx += dx * k; ty += dy * k; tz += dz * k; }
      const k = 1 - Math.exp(-(g.out > 0 ? 1.6 : 2.6) * dt);
      g.x += (tx - g.x) * k; g.y += (ty - g.y) * k; g.z += (tz - g.z) * k;
      const blink = Math.max(0, Math.cos(g.phase)), o = i * 4;
      arr[o] = g.x; arr[o + 1] = g.y; arr[o + 2] = g.z; arr[o + 3] = 0.1 + 0.9 * blink * blink * blink + (g.out > 0 ? 0.35 : 0);
    }
    this.gAt.needsUpdate = true;
  }

  // --- the Skeins --- one draw for all of them
  makeSkeins(root, shared) {
    const each = RIBBON * 3, n = SKEINS * each, g = new THREE.BufferGeometry(), f = (k) => new THREE.BufferAttribute(new Float32Array(n * k), k), moving = () => f(3).setUsage(THREE.DynamicDrawUsage);
    this.sAt = moving(); this.sN = moving();
    const uv = f(2), mat = f(3), at = f(4), turn = f(4), ix = [];
    // size: how long and wide; high: how far over the ground it sails (m)
    this.skeins = Array.from({ length: SKEINS }, (_, s) => ({ spine: Array.from({ length: RIBBON }, () => new THREE.Vector3()), size: 0.7 + 0.6 * this.random(), high: 0.2 + 0.05 * s, beat: this.random() * TAU, goal: 0, yaw: 0, call: null, dust: 0 }));
    for (let s = 0; s < SKEINS; s++) for (let i = 0; i < RIBBON; i++) for (let j = 0; j < 3; j++) {
      const k = s * each + i * 3 + j; uv.setXY(k, j - 1, i / RIBBON); mat.setXYZ(k, 0.6, 1, 0.14); at.setXYZW(k, 0, 0, 0, 1); turn.setXYZW(k, 0, 0, 0, (s + 0.5) / SKEINS);   // (its number: its colour)
      if (i < RIBBON - 1 && j < 2) ix.push(k, k + 1, k + 3, k + 1, k + 4, k + 3);
    }
    g.setAttribute('position', this.sAt); g.setAttribute('aOpen', this.sAt); g.setAttribute('normal', this.sN); g.setAttribute('aUv', uv); g.setAttribute('aMat', mat); g.setAttribute('aRoot', at); g.setAttribute('aTurn', turn); g.setIndex(ix);
    const m = new THREE.Mesh(g, livingMaterial(shared, { tint: ['#5f8f94', '#86739a'], glow: '#a8e4e0', veins: [1, 1.1], tall: 0.02, posed: true, bend: 0, sheen: 0.9 }));
    m.name = 'skein'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true;
    root.add(m);
  }
  // a great pulse: the nearest two Skeins come to see
  call(x, z) {
    const far = (S) => Math.hypot(S.spine[0].x - x, S.spine[0].z - z);
    for (const S of [...this.skeins].sort((a, b) => far(a) - far(b)).slice(0, 2)) S.call = { x, z, t: 9 };
  }
  // where it sails next: every other time to the Heartroot nearest the jelly, so there is mostly one in the air near by
  next(S, J) {
    const n = this.hearts.length, was = S.goal;
    if (S.round = !S.round) this.hearts.forEach((h, i) => { if (Math.hypot(h.x - J.x, h.z - J.z) < Math.hypot(this.hearts[S.goal].x - J.x, this.hearts[S.goal].z - J.z)) S.goal = i; });
    if (S.goal === was) S.goal = (was + 1 + Math.floor(this.random() * (n - 1))) % n;
  }
  updateSkein(S, s, dt, J) {
    const head = S.spine[0], H = this.hearts[S.goal], t = this.t + S.beat;
    if (!H) return;
    if (S.call && (S.call.t -= dt) <= 0) S.call = null;
    const to = S.call || H;
    if (!S.call && Math.hypot(H.x - head.x, H.z - head.z) < 0.3) this.next(S, J);
    let want = Math.atan2(to.x - head.x, to.z - head.z) + 0.6 * Math.sin(t * 0.9);
    const jx = head.x - J.x, jz = head.z - J.z, d = Math.hypot(jx, jz);
    if (d < 0.46) want = Math.atan2(jx, jz) + 1.1;   // round the jelly, never over it
    let turn = want - S.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    S.yaw += Math.max(-1, Math.min(1, turn)) * (d < 0.46 ? 3.5 : 1.5) * dt;
    const v = S.call ? 0.34 : 0.2;
    const gust = this.wind.at(head.x, head.z) * 0.12 * dt;   // (a gust carries it downwind, and it tacks back)
    head.x += Math.sin(S.yaw) * v * dt + this.wind.x * gust; head.z += Math.cos(S.yaw) * v * dt + this.wind.z * gust;
    head.y += (this.land.at(head.x, head.z) + S.high + 0.05 * Math.sin(t * 1.3) - head.y) * (1 - Math.exp(-2 * dt));
    if ((S.dust -= dt) <= 0) { S.dust = 0.5 * SKEINS; this.weave.spot(this.weave.nectar, head.x, head.z, 0.14, 0.22); }   // (all together as much nectar as one alone would let fall)
    const at = this.sAt, N = this.sN, first = s * RIBBON * 3;
    for (let i = 0; i < RIBBON; i++) {
      const p = S.spine[i], q = S.spine[Math.max(0, i - 1)];
      if (i) { const dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, k = 0.021 * S.size / l; p.set(q.x + dx * k, q.y + dy * k, q.z + dz * k); }
      const o = S.spine[Math.min(RIBBON - 1, i + 1)], fx = q.x - o.x, fz = q.z - o.z, l = Math.hypot(fx, fz) || 1, u = i / (RIBBON - 1);
      const w = 0.017 * S.size * Math.pow(Math.sin(Math.PI * (0.12 + 0.86 * u)), 0.7), roll = 0.7 * Math.sin(t * 2.4 - i * 0.42), sx = fz / l, sz = -fx / l, lift = 0.012 * Math.sin(t * 3.1 - i * 0.5);
      for (let j = 0; j < 3; j++) { const e = j - 1, k = first + i * 3 + j; at.setXYZ(k, p.x + sx * e * w * Math.cos(roll), p.y + lift + e * w * Math.sin(roll) + (e ? 0.003 : 0), p.z + sz * e * w * Math.cos(roll)); N.setXYZ(k, -sx * Math.sin(roll) + sx * e * 0.4, Math.cos(roll), -sz * Math.sin(roll) + sz * e * 0.4); }
    }
  }
}
