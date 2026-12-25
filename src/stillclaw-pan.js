// The Stillclaw's pan (?shore=1): the round floor its fight is on, where the hill it slept as lay (stillclaw-rise.js opens it, stillclaw.js fights on it).
//
// It is the shore's own ground, moved: every square of the land within reach of the middle goes to a new height, `open(k)` of the way (0 the hill as it was,
// 1 the pan), in what is drawn, what is stood on and the picture of heights that the water, the plants and the Warnings read (vfx.js `hills`).
import * as THREE from 'three';
import { CELL, HALF, N, smooth } from './jungle-land.js';
import { hills } from './vfx.js';

export const PAN = 1.35;                    // m from the middle: how far out the floor is flat, and how far the jelly can go
const OUT = 1.85;                           // and where the shore is as it always was again
const RIM = 0.10;                           // how far the plates round it have been heaved up (m)
const mid = (i) => (i + 0.5) * CELL - HALF;

export class Pan {
  constructor(shore) {
    const { land, root } = shore; this.land = land; this.y = 0.062; this.k = 0; this.squares = [];
    const near = Math.ceil(OUT / CELL) + 1, c = N / 2;
    for (let j = c - near; j < c + near; j++) for (let i = c - near; i < c + near; i++) {
      const d = Math.hypot(mid(i), mid(j)); if (d >= OUT) continue;
      const k = j * N + i, was = land.H[k], up = smooth(PAN - 0.03, PAN + 0.10, d), back = smooth(PAN + 0.12, OUT, d);
      this.squares.push([k, was, (this.y + RIM * up) * (1 - back) + was * back]);
    }
    this.tiles = root.children.filter((m) => m.name === 'jungle ground').map((m) => {
      const p = m.geometry.attributes.position, at = []; for (let v = 0; v < p.count; v++) { const x = p.getX(v), z = p.getZ(v); if (Math.hypot(x, z) < OUT + CELL * 2) at.push(v, Math.round((z + HALF) / CELL - 0.5) * N + Math.round((x + HALF) / CELL - 0.5)); }
      return at.length && { g: m.geometry, at };
    }).filter(Boolean);
  }
  open(k) {
    if (k === this.k) return; this.k = k; const { H } = this.land, pic = hills.map.image.data;
    for (const [i, a, b] of this.squares) { H[i] = a + (b - a) * k; pic[i] = THREE.DataUtils.toHalfFloat(H[i]); } hills.map.needsUpdate = true;
    for (const { g, at } of this.tiles) {
      const { position: p, normal: n } = g.attributes;
      for (let v = 0; v < at.length; v += 2) { const q = at[v + 1], x = H[q - 1] - H[q + 1], z = H[q - N] - H[q + N], l = Math.hypot(x, 2 * CELL, z); p.setY(at[v], H[q]); n.setXYZ(at[v], x / l, 2 * CELL / l, z / l); }
      p.needsUpdate = n.needsUpdate = true; g.boundsTree?.refit();
    }
  }
  // is (x, z) on it, as far as it has opened?
  has(x, z) { return this.k > 0 && Math.hypot(x, z) < PAN; }
}
