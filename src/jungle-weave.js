// The Weave: the threads under the jungle's floor that join every living thing on it, as one small map.
//
// Each square of the map (SIZE x SIZE over the land) holds four things, 0..1:
//   glow    a pulse passing: it runs fast and far along the threads (roots), and dies within a hand's width off them
//   nectar  pollen come to rest: Puffcaps throw it, Lacewings carry it, Lanterns drink it
//   fear    a bug is close, or was a moment ago: its corruption blackens the leaves and reddens the threads, and small animals hide.
//           It runs on ahead of the bug down the threads, so what grows by them shuts before the bug is there (real roots pass warnings on so)
//   press   the jelly was here: leaves lie flat and come back up
// Everything in the jungle writes to it and reads it: the plants in their vertex shader (as a texture), the animals
// in jungle-animals.js. So nothing has to know about anything else for one thing to set off the next.
//
// Costs: typed arrays made once, one pass over 16,384 squares and one 64 KB upload every other frame. No allocation in play.
import * as THREE from 'three';
import { HALF } from './jungle-land.js';

export const SIZE = 128;
const SQUARE = 2 * HALF / SIZE;
const TICKS = 256, TICK = 1 / 60;        // the ring of moments a pulse on its way waits in
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const FAINT = 0.05;                      // a pulse weaker than this stops
const REST = 1.6;                        // s: a square a pulse has just crossed lets no other through (so pulses never run back on themselves)
const FAST = 1.5, SLOW = 0.45;           // m/s along a thread, and off it
const LOSS_ON = 0.28, LOSS_OFF = 2.6;    // of a pulse's strength lost per metre
const UP = 9;                            // how fast a square lights once a pulse reaches it (1/s)
const CAP = 12000;
const WARN = 0.8;                        // how much of a warning is left a square further on

export class Weave {
  constructor() {
    const n = SIZE * SIZE, f = () => new Float32Array(n);
    this.glow = f(); this.nectar = f(); this.fear = f(); this.press = f();
    this.lit = f();                      // what glow is on its way up to
    this.rest = f().fill(-9);
    this.thread = f();                   // 0..1: how much of a thread runs through a square (jungle.js lays them)
    this.t = 0; this.tick = 0; this.since = 0; this.odd = false;
    this.heads = new Int32Array(TICKS).fill(-1);   // the pulses due each tick, as linked lists in one pool
    this.next = new Int32Array(CAP); this.at = new Int32Array(CAP); this.power = new Float32Array(CAP);
    for (let i = 0; i < CAP; i++) this.next[i] = i + 1 < CAP ? i + 1 : -1;
    this.free = 0;
    this.nodes = new Map();              // square -> what lives there that answers a pulse: [f(strength)]
    this.data = new Uint8Array(n * 4);
    this.texture = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RGBAFormat);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.pulses = 0;                     // (stories) squares pulses have crossed
  }

  square(x, z) {
    const i = Math.floor((x + HALF) / SQUARE), j = Math.floor((z + HALF) / SQUARE);
    return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : j * SIZE + i;
  }
  read(map, x, z) { const k = this.square(x, z); return k < 0 ? 0 : map[k]; }

  // something that lives at (x, z) answers each pulse that reaches it
  listen(x, z, f) {
    const k = this.square(x, z);
    if (k < 0) return;
    if (!this.nodes.has(k)) this.nodes.set(k, []);
    this.nodes.get(k).push(f);
  }

  // add to a map in a soft round spot
  spot(map, x, z, r, amount, most = 1) {
    const ci = (x + HALF) / SQUARE - 0.5, cj = (z + HALF) / SQUARE - 0.5, q = Math.max(0.75, r / SQUARE);
    for (let j = Math.max(0, Math.ceil(cj - q)); j <= Math.min(SIZE - 1, cj + q); j++) for (let i = Math.max(0, Math.ceil(ci - q)); i <= Math.min(SIZE - 1, ci + q); i++) {
      const d2 = ((i - ci) ** 2 + (j - cj) ** 2) / (q * q);
      if (d2 < 1) { const k = j * SIZE + i; map[k] = Math.max(map[k], Math.min(most, map[k] + amount * (1 - d2))); }
    }
  }

  // a pulse sets off from here. Strength 1 crosses about a third of a metre of bare ground, or runs most of a thread
  pulse(x, z, strength) { const k = this.square(x, z); if (k >= 0) this.send(k, 0, strength); }
  send(k, wait, strength) {
    const i = this.free;
    if (i < 0) return;                   // (the pool is far bigger than one pulse of every square: a full one drops the rest)
    this.free = this.next[i];
    const b = (this.tick + 1 + Math.min(TICKS - 2, Math.round(wait / TICK))) % TICKS;
    this.at[i] = k; this.power[i] = strength; this.next[i] = this.heads[b]; this.heads[b] = i;
  }

  cross(k, strength) {
    if (this.t - this.rest[k] < REST) return;
    this.rest[k] = this.t;
    strength *= 1 - 0.75 * this.fear[k];   // a pulse goes dim where bugs are
    this.lit[k] = Math.max(this.lit[k], Math.min(1, strength));
    this.pulses++;
    const here = this.nodes.get(k);
    if (here) for (const f of here) f(strength);
    const i = k % SIZE, j = (k / SIZE) | 0;
    for (let m = 0; m < 8; m++) {
      const a = i + AROUND[m][0], b = j + AROUND[m][1];
      if (a < 0 || b < 0 || a >= SIZE || b >= SIZE) continue;
      const t = b * SIZE + a, on = Math.min(this.thread[k], this.thread[t]), d = SQUARE * (m < 4 ? 1 : Math.SQRT2);
      const left = strength - d * (LOSS_OFF + (LOSS_ON - LOSS_OFF) * on);
      if (left > FAINT && this.t - this.rest[t] >= REST) this.send(t, d / (SLOW + (FAST - SLOW) * on), left);
    }
  }

  update(dt) {
    this.t += dt;
    for (let due = Math.floor(this.t / TICK); this.tick < due;) {
      const b = ++this.tick % TICKS;
      let i = this.heads[b];
      this.heads[b] = -1;
      while (i >= 0) {
        const next = this.next[i];
        this.next[i] = this.free; this.free = i;
        this.cross(this.at[i], this.power[i]);
        i = next;
      }
    }
    this.since += dt;
    if ((this.odd = !this.odd)) return;
    dt = this.since; this.since = 0;
    const { glow, lit, nectar, fear, press, data } = this, n = SIZE * SIZE;
    const rise = 1 - Math.exp(-UP * dt), dim = Math.exp(-1.15 * dt), drink = Math.exp(-0.07 * dt), calm = Math.exp(-0.8 * dt), lift = Math.exp(-0.75 * dt);
    // a warning runs down the threads, fainter as it goes
    this.wires ||= Int32Array.from({ length: n }, (_, k) => k).filter((k) => this.thread[k] > 0.35 && k > SIZE && k < n - SIZE && k % SIZE && k % SIZE < SIZE - 1);
    for (const k of this.wires) { const most = Math.max(fear[k - 1], fear[k + 1], fear[k - SIZE], fear[k + SIZE]) * WARN; if (most > 0.12 && most > fear[k]) fear[k] += (most - fear[k]) * Math.min(1, 14 * dt); }
    for (let k = 0, o = 0; k < n; k++, o += 4) {
      lit[k] *= dim; glow[k] += (lit[k] - glow[k]) * rise;
      nectar[k] *= drink; fear[k] *= calm; press[k] *= lift;
      data[o] = glow[k] * 255; data[o + 1] = nectar[k] * 255; data[o + 2] = fear[k] * 255; data[o + 3] = press[k] * 255;
    }
    this.texture.needsUpdate = true;
  }

  // a new run: everything asleep again
  clear() {
    for (const m of [this.glow, this.lit, this.nectar, this.fear, this.press]) m.fill(0);
    this.rest.fill(-9); this.odd = false; this.since = 0;   // (its every-other-frame fade starts in step, whatever ran before)
    for (let b = 0; b < TICKS; b++) { let i = this.heads[b]; this.heads[b] = -1; while (i >= 0) { const next = this.next[i]; this.next[i] = this.free; this.free = i; i = next; } }
  }
}
