// The jungle's ground where it is far off (?jungle=1). Up close it is drawn square by square, with everything that lies
// along the trails on it; from a corner the whole map is in view that way: 78 draws and 93,000 triangles, most of them
// hidden or a few pixels wide. So the land is parted into 4 x 4 plots, and one that is `AFAR` from the camera is drawn as
// one mesh: a quarter of the ground's triangles, the riverbanks' strips taken in, its Heartroots and stones made simpler,
// and no litter. What is stood on never changes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HIDDEN } from './batch.js';
import { CELL, HALF, N } from './jungle-land.js';

const PLOTS = 4, SIDE = 2 * HALF / PLOTS, SQUARES = N / PLOTS, SKIRT = 0.12;   // m: how far its edge hangs down, so no gap shows where it meets the finer ground
export const AFAR = 2;   // m: from the camera to the nearest of the plot
const plot = (v) => Math.max(0, Math.min(PLOTS - 1, Math.floor((v + HALF) / SIDE)));
export const plotOf = (x, z) => plot(x) + PLOTS * plot(z);

// parts a mesh that lies all over the map, triangle by triangle: one geometry (or none) for each plot
export function parted(g) {
  const from = g.attributes.position, lists = Array.from({ length: PLOTS * PLOTS }, () => []);
  for (let i = 0; i < from.count; i += 3) lists[plotOf((from.getX(i) + from.getX(i + 1) + from.getX(i + 2)) / 3, (from.getZ(i) + from.getZ(i + 1) + from.getZ(i + 2)) / 3)].push(i);
  return lists.map((list) => {
    if (!list.length) return null;
    const out = new THREE.BufferGeometry();
    for (const [name, { array, itemSize: k }] of Object.entries(g.attributes)) { const to = new Float32Array(list.length * 3 * k); list.forEach((i, q) => to.set(array.subarray(i * k, (i + 3) * k), q * 3 * k)); out.setAttribute(name, new THREE.BufferAttribute(to, k)); }
    return out;
  });
}

export class Afar {
  // near: the plots' own meshes, [[mesh, …], …]; upright: what stands on each and shows from afar too, [[geometry, …], …]
  constructor(root, H, material, near, upright) {
    this.plots = near.map((meshes, p) => {
      const a = p % PLOTS, b = (p / PLOTS) | 0, n = SQUARES / 2 + 1, pos = [], nor = [], ix = [], v = new THREE.Vector3();
      const corner = (i, j, down) => {
        const I = Math.min(N - 1, a * SQUARES + i * 2), J = Math.min(N - 1, b * SQUARES + j * 2);
        pos.push((I + 0.5) * CELL - HALF, H(I, J) - down, (J + 0.5) * CELL - HALF);
        v.set(H(I - 1, J) - H(I + 1, J), 2 * CELL, H(I, J - 1) - H(I, J + 1)).normalize(); nor.push(v.x, v.y, v.z);
      };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { corner(i, j, 0); if (i < n - 1 && j < n - 1) { const k = j * n + i; ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } }
      const round = []; for (let i = 0; i < n - 1; i++) round.push([i, 0]); for (let j = 0; j < n - 1; j++) round.push([n - 1, j]); for (let i = n - 1; i > 0; i--) round.push([i, n - 1]); for (let j = n - 1; j > 0; j--) round.push([0, j]);
      const foot = n * n; for (const [i, j] of round) corner(i, j, SKIRT);
      round.forEach(([i, j], q) => { const r = (q + 1) % round.length, k = j * n + i, l = round[r][1] * n + round[r][0]; ix.push(k, l, foot + q, l, foot + r, foot + q); });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aBark', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(ix);
      const far = new THREE.Mesh(mergeGeometries([g.toNonIndexed(), ...upright[p]]), material); far.name = 'the ground far off'; far.visible = false; far.userData.noCollide = far.userData.noCameraFade = true; root.add(far);
      return { x: (a + 0.5) * SIDE - HALF, z: (b + 0.5) * SIDE - HALF, off: false, near: meshes, far };
    });
  }
  // every frame, for the Hollow shows everything again as it is left (jungle-hollow.js)
  update({ x, z }) {
    for (const p of this.plots) {
      const d = Math.hypot(Math.max(0, Math.abs(p.x - x) - SIDE / 2), Math.max(0, Math.abs(p.z - z) - SIDE / 2));
      p.off = d > AFAR - (p.off ? 0.15 : 0); p.far.visible = p.off; for (const m of p.near) m.layers.set(p.off ? HIDDEN : 0);   // (a layer no camera draws: still solid, which `visible = false` would undo. 0.15: standing on the line, it doesn't go back and forth)
    }
  }
}
