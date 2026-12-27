// How the jelly leaves the shore, once the Stillclaw has shed (leaving.js): on the high ground that lies away from the bog, under the moon, it goes after the small crab. The tide comes in over the
// salt to meet them; the crab stops at the edge of it, looks back, and goes in, and the jelly and the few lights that stayed go in after it.
//
// The tide is a sheet of the shore's own water (shore-water.js Brine's shader, its `uTide` 1), one draw, only while this plays: high in the corner and lower toward the middle, so where it comes through
// the ground is its edge, and as it rises that edge runs in over the plates.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { PLAY, smooth } from './jungle-land.js';
import { WayOut } from './leaving.js';

const { sin, cos, max, min, abs, atan2, hypot, PI } = Math, mix = (a, b, k) => a + (b - a) * k, STEP = 0.04, V = () => new THREE.Vector3();
const SECS = LOOK.nums('shore-leaving-secs', [3.9, 1.6]), FAR = LOOK.num('shore-leaving-far', 1.15), EYE = LOOK.nums('shore-leaving-eye', [0.55, 0.18]);
const [DEEP, TILT] = LOOK.nums('shore-leaving-tide', [0.085, 0.055]);     // m it stands over the salt in the corner once it is in; how much lower a metre further from there
const FROM = 2.35, TO = 0.62, LIP = 0.62;     // m from the corner: where the way begins, and where it ends; and how much of the end of it is past the lip
const RINGS = 16, SPOKES = 24, WIDE = 2.1;    // the sheet: rings and spokes round the corner, and how far it reaches (m)
const AHEAD = 0.72, STOPS = [1.7, 2.5];        // m the crab is before the jelly; s it stands and looks back

export class ShoreLeaving extends WayOut {
  constructor(shore) {
    const { land } = shore, { home } = land, c = { x: -home.sx * PLAY, z: -home.sz * PLAY }, mid = atan2(home.sz, home.sx), spot = (a, r) => ({ x: c.x + cos(a) * r, z: c.z + sin(a) * r });
    // the clearest straight way over it: nothing standing there, and the ground level
    let best = null; for (let i = -5; i <= 5; i++) for (let j = -3; j <= 3; j++) {
      const a = spot(mid + i * 0.09, FROM), b = spot(mid + j * 0.16, TO), n = Math.ceil(hypot(b.x - a.x, b.z - a.z) / STEP), line = []; let cost = 0.12 * abs(i) + 0.12 * abs(j), y = 0;
      for (let k = 0; k <= n; k++) { const x = mix(a.x, b.x, k / n), z = mix(a.z, b.z, k / n), h = land.at(x, z); if (k) cost += 9 * max(0, abs(h - y) - 0.006); y = h; if (shore.taken?.(x, z, 0.09)) cost += 1; if (shore.taken?.(x, z, 0.2)) cost += 0.2; line.push({ x, y: h + 0.004, z, s: k * STEP }); }
      if (!best || cost < best.cost) best = { cost, line };
    }
    const { line } = best, long = line[line.length - 1].s; super(shore, { line, lip: long - LIP, secs: SECS, far: FAR, eye: EYE, up: 0.09 });
    this.clear = best.cost; this.corner = c; this.floor = line.slice(line.length >> 1).reduce((a, p) => a + p.y, 0) / (line.length - (line.length >> 1)); this.crab = V(); this.spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }; this.p = V(); this.light = new THREE.Color(LOOK.color('stillclaw-soul', '#c9d6f2'));
    // (the sheet ends in the ground all round: where the high ground falls away it goes under, or it would hang there in the air)
    const falls = ({ x, z }) => { for (let i = 0; i < 9; i++) if (land.at(x + (i && 0.14 * cos(i * PI / 4)), z + (i && 0.14 * sin(i * PI / 4))) < this.floor - 0.07) return true; return false; }, at = [], ix = []; this.low = []; this.off = [];
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s <= SPOKES; s++) { const d = r / RINGS * WIDE, p = spot(mid + (s / SPOKES - 0.5) * (PI / 2 + 0.3), d); at.push(p.x, -9, p.z); this.off.push(d); this.low.push(r === RINGS || s === 0 || s === SPOKES || falls(p) ? land.at(p.x, p.z) - 0.02 : 9); if (r && s) { const k = r * (SPOKES + 1) + s, u = k - SPOKES - 1; ix.push(u - 1, k - 1, u, u, k - 1, k); } }
    const g = this.shape = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
    if (!shore.brine) return;
    const water = shore.brine.mesh.material.clone(); water.uniforms = { ...shore.brine.mesh.material.uniforms, uTide: { value: 1 } };      // (the same shader, so nothing is built for it, and all it shares still shared)
    const m = this.sheet = new THREE.Mesh(g, water); m.name = 'the tide coming in'; m.visible = false; m.frustumCulled = false; m.renderOrder = -1; m.userData.noCollide = m.userData.noCameraFade = true; shore.root.add(m);
  }

  // how high the tide stands `d` m from the corner, t s into it
  tide(d, t) { const k = t / (this.ride + this.secs[1]); return this.floor + DEEP - TILT * d - 0.09 * (1 - smooth(0.05, 0.95, k)) + 0.0025 * sin(t * 1.9 - d * 3); }
  flows(t) { const A = this.shape.attributes.position; for (let i = 0; i < A.count; i++) A.array[i * 3 + 1] = min(this.low[i], this.tide(this.off[i], t)); A.needsUpdate = true; }
  level(x, z) { return this.tide(hypot(x - this.corner.x, z - this.corner.z), this.t); }
  wet(P) { return this.level(P.x, P.z) - this.world.land.at(P.x, P.z) > 0.004; }

  enters() {
    const M = this.world.rise.crab; this.woke = !M.holder.visible; if (this.woke) { M.awake(); M.holder.visible = true; }
    M.small.stood = false; M.small.show = 1; this.ahead = this.stirs = 0; if (this.sheet) this.sheet.visible = true;
  }
  ends() { if (this.sheet) this.sheet.visible = false; const M = this.world.rise.crab; if (this.woke) M.sleep(); else M.small.show = 0; }

  // the jelly is lifted a little by water deep enough, and goes under at the last
  carried() { const P = this.at, deep = max(0, this.level(P.x, P.z) - P.y), out = max(0, this.t - this.ride) / this.secs[1]; return min(deep, 0.03) * 0.5 * (1 - out) - 0.05 * smooth(0.3, 1, out); }

  moved(dt) {
    const { world, t, spot } = this, { land } = world, M = world.rise.crab, s = M.small, P = this.player.position;
    this.flows(t);
    // the small crab: before the jelly all the way, but where it stands and looks back; then on in, and under
    const stands = this.calm ? 0 : smooth(STOPS[0] - 0.3, STOPS[0], t) * smooth(STOPS[1] + 0.3, STOPS[1], t), end = this.line[this.line.length - 1].s, was = this.ahead; let to = min(end, this.gone(t) + AHEAD);
    if (stands > 0.05) to = min(to, was + 0.1 * dt * (1 - stands)); this.ahead = was ? was + min(max(0, to - was), 0.62 * dt) : to; this.along(this.ahead, spot);
    const under = smooth(end - 0.35, end, this.ahead); s.at.set(spot.x, land.at(spot.x, spot.z) - 0.14 * under, spot.z); s.face = atan2(spot.dx, spot.dz) + 0.9 * stands; s.want.tall = 0.45 + 0.4 * stands; s.want.lids = 1.45;
    s.want.look = stands > 0.3 ? this.crab.set(P.x, P.y + 0.05, P.z) : this.crab.set(spot.x + spot.dx, s.at.y + 0.1, spot.z + spot.dz); M.update(dt);
    if (this.wet(s.at) && (this.stirs -= dt) <= 0) { this.stirs = 0.12; world.ripples.push(s.at.x, s.at.z, 0.03, 0.5); }
    // and the lights that did not go home
    const glow = world.rise.run?.fx?.glow; if (glow) for (let k = 0; k < 3; k++) { const b = 0.16 + 0.12 * k, o = 0.09 * (k - 1) + 0.03 * sin(t * 2 + k * 2); glow.hold(this.p.set(spot.x - spot.dx * b - spot.dz * o, s.at.y + 0.2 + 0.05 * k + 0.02 * sin(t * 3 + k), spot.z - spot.dz * b + spot.dx * o), this.light, 0.035, 0.6); }
  }
}
