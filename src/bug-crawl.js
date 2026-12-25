// Bugs on open hills (the jungle, whose ground is a height under every point: jungle-land.js). A walking bug there
// holds on to the surface whatever its angle, a slope or a sheer cliff or a stone, and walks its speed along it, so
// nothing is too steep and nothing in the ground can stop it. Its body lies flat to the surface (lean).
// A flier is carried up and over the ground instead of stopping against it.
// Enemies.move and moveGround (enemies.js) use it for every bug when `enemies.crawl` is set (main.js); the apartment
// has none. The floor map (bug-nav.js) reads it too: any slope is a way.
//
// What it crawls over (the ground, and meshes with userData.crawl) is left out of its body's sweep; walls and the like still stop it.
import * as THREE from 'three';

const FINE = 0.0125;      // m: the squares the stones' heights are kept in
const STRIDE = 0.01;      // m: a move is walked in steps this short, so it follows every bump
const GRIP = 0.031;       // m: a shove longer than this throws a bug off a face; a shorter one slides it along (just over 0.03, a force some Treasures push with)
const EASE = 14;          // how fast the body turns to a new slope (per second)
const UP = new THREE.Vector3(0, 1, 0);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

export class Crawl {
  // land: the ground's height at (x, z); meshes: what stands on it that a bug climbs; half: the land runs -half..half
  constructor(land, meshes, half) {
    this.land = land; this.half = half; this.n = Math.ceil(2 * half / FINE) + 1;
    this.over = new Float32Array(this.n * this.n);   // how far the top of a stone stands over the ground, at each corner
    this.x = this.z = this.gx = this.gz = 0;
    for (const m of meshes) this.lay(m);
  }

  // each triangle's height over the ground, at the corners under it
  lay(mesh) {
    mesh.updateMatrixWorld(true);
    const P = mesh.geometry.attributes.position, I = mesh.geometry.index, n = this.n, count = I ? I.count : P.count;
    const at = (out, k) => out.fromBufferAttribute(P, I ? I.getX(k) : k).applyMatrix4(mesh.matrixWorld);
    for (let t = 0; t < count; t += 3) {
      at(_a, t); at(_b, t + 1); at(_c, t + 2);
      const area = (_b.x - _a.x) * (_c.z - _a.z) - (_c.x - _a.x) * (_b.z - _a.z);
      if (Math.abs(area) < 1e-12) continue;
      const lo = (a, b, c) => Math.max(0, Math.ceil((Math.min(a, b, c) + this.half) / FINE)), hi = (a, b, c) => Math.min(n - 1, Math.floor((Math.max(a, b, c) + this.half) / FINE));
      for (let j = lo(_a.z, _b.z, _c.z); j <= hi(_a.z, _b.z, _c.z); j++) for (let i = lo(_a.x, _b.x, _c.x); i <= hi(_a.x, _b.x, _c.x); i++) {
        const x = i * FINE - this.half, z = j * FINE - this.half;
        const v = ((x - _a.x) * (_c.z - _a.z) - (_c.x - _a.x) * (z - _a.z)) / area, w = ((_b.x - _a.x) * (z - _a.z) - (x - _a.x) * (_b.z - _a.z)) / area;
        if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
        const k = j * n + i;
        this.over[k] = Math.max(this.over[k], _a.y + (_b.y - _a.y) * v + (_c.y - _a.y) * w - this.land(x, z));
      }
    }
  }

  // how far what stands at (x, z) rises over the ground (0: open ground)
  rise(x, z) {
    if (Math.abs(x) > this.half || Math.abs(z) > this.half) return 0;   // (off the land: a Boss's room, jungle-hollow.js)
    const n = this.n, u = Math.min(n - 1.001, Math.max(0, (x + this.half) / FINE)), v = Math.min(n - 1.001, Math.max(0, (z + this.half) / FINE));
    const i = u | 0, j = v | 0, k = j * n + i, O = this.over, a = u - i, b = v - j;
    return (O[k] * (1 - a) + O[k + 1] * a) * (1 - b) + (O[k + n] * (1 - a) + O[k + n + 1] * a) * b;
  }
  at(x, z) { return this.land(x, z) + this.rise(x, z); }

  // the slope at (x, z) across `w` m each way, into gx, gz
  slope(x, z, w) {
    this.gx = (this.at(x + w, z) - this.at(x - w, z)) / (2 * w);
    this.gz = (this.at(x, z + w) - this.at(x, z - w)) / (2 * w);
  }

  // the lowest a bug's place can be at (x, z): on the surface, or for a flier its body clear of it
  low(e, x, z) {
    if (!e.T.fly) return this.at(x, z);
    const r = e.r;
    return r + Math.max(this.at(x, z), this.at(x - r, z), this.at(x + r, z), this.at(x, z - r), this.at(x, z + r));
  }

  // whether the ground falls away a step from the bug that way (a cliff's edge)
  drops(e, dir) { const p = e.pos; return p.y - this.at(p.x + dir.x * 0.05, p.z + dir.z * 0.05) > 0.05; }

  // Before a move's sweep: whether the bug keeps its hold through it (`walk`: it is walking, not shoved), and `delta` made the flat
  // part of the way it gets: up a face (and, holding on, down one) its length is spent along the surface
  begin(e, delta, walk) {
    const p = e.pos, len = Math.sqrt(delta.x * delta.x + delta.z * delta.z), held = !e.T.fly && e.grounded && !e.airborne && !(e.vy > 0) && !(delta.y > 0) && (walk || len <= GRIP);
    this.dy = delta.y;
    let x = p.x, z = p.z, y = held ? this.at(x, z) : p.y + Math.max(0, delta.y);
    if (len > 1e-9) {
      const n = Math.max(1, Math.ceil(len / STRIDE)), h = len / n, ux = delta.x / len, uz = delta.z / len;
      for (let i = 0; i < n; i++) {
        const g = this.low(e, x + ux * h, z + uz * h) - y, k = held || g > 0 ? h / Math.sqrt(h * h + g * g) : 1;
        x += ux * h * k; z += uz * h * k;
        y = held ? this.at(x, z) : Math.max(y, this.low(e, x, z));
      }
    }
    delta.set(x - p.x, 0, z - p.z);
    return held;
  }

  // After it: on the surface if it kept its hold or came down on it, else in the air (moveGround's gravity brings it down)
  end(e, held) {
    const p = e.pos, g = this.low(e, p.x, p.z);
    p.y += this.dy;
    if (e.T.fly) { p.y = Math.max(p.y, g); return; }
    if (held || p.y <= g) { p.y = g; if (!(this.dy > 0 || e.vy > 0)) { e.grounded = !e.airborne; e.vy = 0; } }
    else if (p.y > g + 0.004) e.grounded = false;
  }

  // the turn of a body flat to a surface whose normal is `up`, its nose keeping the heading `yaw` over the ground: pitched along the slope that way, then rolled
  lie(up, yaw) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    return _e.set(Math.atan2(up.x * s + up.z * c, up.y), yaw, -Math.asin(Math.max(-1, Math.min(1, up.x * c - up.z * s))), 'YXZ');
  }

  // the turn of something lying flat on the surface at (x, z)
  flat(x, z, w) {
    this.slope(x, z, w); _v.set(-this.gx, 1, -this.gz).normalize();
    return _q.setFromEuler(this.lie(_v, 0));
  }

  // Once a frame: the body eases flat to the surface under it (upright in the air). e.up is the way its back points; e.tread is how far
  // it has walked along the surface, laid out flat, which its feet are planted on (bug-gait.js)
  lean(e, dt) {
    const p = e.pos, R = e.root, up = e.up ||= new THREE.Vector3(0, 1, 0), last = e.leant ||= p.clone(), T = e.tread ||= p.clone();
    e.crawl = this;   // (a body that bends reads the ground itself: the Giant millipede's)
    if (e.grounded && !e.airborne) { this.slope(p.x, p.z, e.r * 0.8); _v.set(-this.gx, 1, -this.gz).normalize(); } else _v.copy(UP);
    up.lerp(_v, 1 - Math.exp(-EASE * dt)).normalize();
    const a = R.rotation.y, s = Math.sin(a), c = Math.cos(a);
    if (e.anim?.hugs) R.rotation.x = R.rotation.z = 0; else R.rotation.copy(this.lie(up, a));
    _v.subVectors(p, last).applyQuaternion(_q.copy(R.quaternion).conjugate());
    T.x += _v.x * c + _v.z * s; T.z += _v.z * c - _v.x * s;
    last.copy(p);
  }
}
