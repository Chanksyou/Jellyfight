// How the jelly leaves the bog, once the Underbell is beaten and has taken up the Elderbell's beat (leaving.js): that light goes on out along the root of hers that lies away from the jungle, and the
// jelly goes with it, up over the high ground and the roots that hold the bank, toward the pale light over the shore.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, PLAY } from './jungle-land.js';
import { STEP } from './mire-underbell.js';
import { WayOut } from './leaving.js';

const { max, min, abs, hypot } = Math;
const SECS = LOOK.nums('mire-leaving-secs', [3.8, 1.7]), FAR = LOOK.num('mire-leaving-far', 1.9), EYE = LOOK.nums('mire-leaving-eye', [0.5, 0.26]), OVER = LOOK.num('mire-leaving-over', 0.1);
const LEFT = 0.8, ON = FAR * 1.55 * SECS[1] / SECS[0];      // m short of the top of the bank: where the camera stays; and how far the jelly goes on from there
const DOWN = new THREE.Vector3(0, -1, 0);

export class MireLeaving extends WayOut {
  constructor(mire) {
    const { land, bell } = mire, { home } = land, who = land.tops.findIndex((t) => t.sx === -home.sx && t.sz === -home.sz), L = bell.lines[who], n = L.x.length, line = [];
    for (let i = 0; i < n; i++) line.push({ x: L.x[i], z: L.z[i] });
    // on from where it goes into the ground: out over the corner, smoothed across the join so the camera turns without a jerk
    const end = line[n - 1], x1 = -home.sx * (HALF - 0.1), z1 = -home.sz * (HALF - 0.1), many = Math.round(hypot(x1 - end.x, z1 - end.z) / STEP); for (let i = 1; i <= many; i++) line.push({ x: end.x + (x1 - end.x) * i / many, z: end.z + (z1 - end.z) * i / many });
    for (let g = 0; g < 16; g++) for (let i = 1; i < line.length - 1; i++) { line[i].x = (line[i - 1].x + 2 * line[i].x + line[i + 1].x) / 4; line[i].z = (line[i - 1].z + 2 * line[i].z + line[i + 1].z) / 4; }
    // how high: on the root's back, and clear of what is woven along the bank
    const woven = mire.root?.children.filter((m) => m.name === 'the bank\'s roots') || [], ray = new THREE.Raycaster(), from = new THREE.Vector3();
    let y = line.map(({ x, z }) => { let on = land.at(x, z) + 0.03; if (woven.length && max(abs(x), abs(z)) > PLAY - 0.5) { const hit = ray.set(from.set(x, on + 1, z), DOWN) || ray.intersectObjects(woven, false)[0]; if (hit) on = max(on, hit.point.y); on += OVER; } return on; });
    y = y.map((_, i) => max(...y.slice(max(0, i - 4), i + 5))); for (let g = 0; g < 40; g++) y = y.map((v, i) => (y[max(0, i - 1)] + 2 * v + y[min(y.length - 1, i + 1)]) / 4);
    let s = 0; line.forEach((p, i) => { if (i) s += hypot(p.x - line[i - 1].x, p.z - line[i - 1].z); p.y = y[i]; p.s = s; }); const top = line.reduce((a, p) => (p.y > a.y ? p : a)); const last = line[line.length - 1].s;
    super(mire, { line, lip: min(top.s - LEFT, last - ON), secs: SECS, far: FAR, eye: EYE, up: 0.06 }); this.who = who; this.top = top;
  }
  // the light goes a little before it
  moved() { this.world.bell.uniforms.uOut.value.set(this.who, this.gone(this.t) + 0.4); }
  ends() { this.world.bell.uniforms.uOut.value.set(-9, 0); }
}
