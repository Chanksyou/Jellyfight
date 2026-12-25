// The salt the Stillclaw leaves standing in its pan (stillclaw.js): walls and stumps of it, `most` at once. SKELETON: plain drawn, but it stands, stops the jelly and the bugs, slides and breaks.
//
// A piece is a line of points on the floor with salt standing along it: { pts: [{x, z}…] (1 to 6), r (half as thick, m), h (how high, m), k (how far it has grown, 0..1), on (it stands: it stops things), mid {x, z} }.
//   put(pts, more)       a new one; over `most`, the oldest crumbles
//   crumble(q, how)      it is gone, in bits. how: 'crumble' quietly, 'burst' hard (whoever calls it says what that does to the jelly)
//   shift(q, x, z)       moved so that its middle is at (x, z)
//   hit(ax, az, bx, bz, wide)   the first piece the line a..b runs into, { q, t (0..1 along it), x, z }, or null
//   near(x, z)           [the nearest piece, how far from its face (m, below 0 inside it)]
//   hold(P, r)           puts P outside every piece it stands in; true if it touched one
import * as THREE from 'three';
import { LOOK } from './look.js';

const { hypot, max, min } = Math, clamp = (x) => max(0, min(1, x)), _m = new THREE.Matrix4();
const EACH = 7, MANY = 12;                   // blocks to a piece; pieces drawn at most (standing, and going)
export class Salt {
  constructor(scene, shore, fight, most = 6) {
    this.scene = scene; this.shore = shore; this.fight = fight; this.most = most; this.list = []; this.spare = [];
    const m = this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#d5dee8', roughness: 0.6 }), EACH * MANY); m.name = 'salt the Stillclaw left'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; scene.add(m); m.count = 0;
  }
  put(pts, { r = 0.05, h = 0.24, grow = 0.18 } = {}) {
    const q = { pts: pts.map((p) => ({ x: p.x, z: p.z })), r, h, grow, k: 0, t: 0, on: true, odd: Math.random() * 9, mid: { x: 0, z: 0 } }; this.middle(q); this.list.push(q);
    while (this.standing.length > this.most) this.crumble(this.standing[0]); return q;
  }
  get standing() { return this.list.filter((q) => q.on); }
  middle(q) { q.mid.x = q.pts.reduce((a, p) => a + p.x, 0) / q.pts.length; q.mid.z = q.pts.reduce((a, p) => a + p.z, 0) / q.pts.length; }
  shift(q, x, z) { const dx = x - q.mid.x, dz = z - q.mid.z; for (const p of q.pts) { p.x += dx; p.z += dz; } q.mid.x = x; q.mid.z = z; }
  crumble(q, how = 'crumble') { if (!q.on) return; q.on = false; this.list.splice(this.list.indexOf(q), 1); const { fx } = this.fight, c = new THREE.Vector3(); for (const p of q.pts) fx.burst(c.set(p.x, this.y(p) + q.h * 0.5, p.z), LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']), how === 'burst' ? 9 : 4, 0.008, how === 'burst' ? 0.9 : 0.35, this.y(p)); }
  clear() { this.list.length = 0; }
  y(p) { return this.shore.land.at(p.x, p.z); }
  // how far (x, z) is from the line through a piece's points, and the nearest spot of it
  from(q, x, z, o = this.at_ ||= {}) {
    o.d = 9; const n = q.pts.length; for (let i = 0; i < max(1, n - 1); i++) { const a = q.pts[i], b = q.pts[min(n - 1, i + 1)], ux = b.x - a.x, uz = b.z - a.z, u = clamp(((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz + 1e-9)), px = a.x + ux * u, pz = a.z + uz * u, d = hypot(x - px, z - pz); if (d < o.d) { o.d = d; o.x = px; o.z = pz; } } return o;
  }
  near(x, z) { let best = null, d = 9; for (const q of this.list) if (q.on) { const l = this.from(q, x, z).d - q.r; if (l < d) { d = l; best = q; } } return [best, d]; }
  hit(ax, az, bx, bz, wide = 0) { const l = hypot(bx - ax, bz - az), n = Math.ceil(l / 0.02); for (let i = 1; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, [q, d] = this.near(x, z); if (q && d < wide) return { q, t, x, z }; } return null; }
  hold(P, r) {
    let on = false; for (const q of this.list) { if (!q.on || P.y > this.y(q.mid) + q.h * q.k) continue; const o = this.from(q, P.x, P.z), by = q.r + r - o.d; if (by <= 0) continue; on = true; const l = o.d || 1e-4; P.x += (o.d ? (P.x - o.x) / l : 1) * by; P.z += (P.z - o.z) / l * by; } return on;
  }
  update(dt) {
    let n = 0; for (const q of this.list) { q.t += dt; q.k = min(1, q.k + dt / q.grow); const m = q.pts.length; for (let i = 0; i < EACH; i++) { const u = i / (EACH - 1) * (m - 1), j = min(max(0, m - 2), u | 0), f = u - j, a = q.pts[j], b = q.pts[min(m - 1, j + 1)], x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, w = q.r * 2 * (0.8 + 0.3 * Math.sin(i * 5 + q.odd)); _m.makeRotationY(i * 1.7 + q.odd).scale(new THREE.Vector3(w, q.h * q.k * (0.75 + 0.25 * Math.sin(i * 3.1 + q.odd)), w)).setPosition(x, this.y({ x, z }) - 0.005, z); this.mesh.setMatrixAt(n++, _m); } }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
  warm() { this.put([{ x: 0, z: 0 }]); this.update(0); }
  dispose() { this.clear(); this.mesh.removeFromParent(); this.mesh.dispose(); }
}
