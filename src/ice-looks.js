// The ice Element's own effects (Freezer Pack), pooled: no lights, two instanced draws in all.
//   shatter(pos, n, size, speed, floor, tints, dir)  real 3D ice shards burst out, tumbling, glinting; they skip
//                                        off the floor and melt away (a hit, and a chilled bug's death; the
//                                        Prism Jelly's kills borrow them in its own tints, thrown along `dir`)
//   bloom(pos, r, life)                  a frost flower spreads on the floor where it struck and fades
// Colours and sizes in content/look.css (--ice-*).
import * as THREE from 'three';
import { LOOK } from './look.js';

const SHARDS = 160, FLOWERS = 24;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();

// a six-armed frost crystal, drawn once, white on clear (tinted per flower): a faceted hexagonal plate
// in the middle and six dendrite arms, each a ridge lit on one side and dim on the other, branching at
// the ice's own 60 degrees and branching again, on a soft cold glow (one canvas, so it costs nothing)
function frostTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = S * 0.47;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // one arm along -y, `len` long, `w` wide at its root; it branches `depth` more times
  const arm = (len, w, depth) => {
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.moveTo(-w, 0); g.lineTo(0, -len); g.lineTo(0, 0); g.fill();   // the lit face
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.moveTo(w, 0); g.lineTo(0, -len); g.lineTo(0, 0); g.fill();    // the dim face
    if (!depth) return;
    const n = depth > 1 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const at = 0.22 + (i / n) * 0.66 + rnd() * 0.05, l = len * (1 - at) * (0.45 + rnd() * 0.2);
      for (const side of [-1, 1]) {
        g.save(); g.translate(0, -len * at); g.rotate(side * Math.PI / 3);
        arm(l, w * (1 - at) * 0.9, depth - 1);
        g.restore();
      }
    }
  };
  const draw = () => {
    for (let a = 0; a < 6; a++) { g.save(); g.rotate(a * Math.PI / 3); arm(R, S * 0.04, 2); g.restore(); }
    // the plate: six facets, alternately lit and dim
    for (let a = 0; a < 6; a++) {
      const p = (k) => [Math.cos(k * Math.PI / 3 + Math.PI / 6) * S * 0.08, Math.sin(k * Math.PI / 3 + Math.PI / 6) * S * 0.08];
      g.fillStyle = `rgba(255,255,255,${a % 2 ? 0.55 : 0.9})`;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(...p(a)); g.lineTo(...p(a + 1)); g.fill();
    }
  };
  g.translate(S / 2, S / 2);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, S / 2);
  glow.addColorStop(0, 'rgba(255,255,255,0.4)'); glow.addColorStop(0.3, 'rgba(255,255,255,0.08)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(-S / 2, -S / 2, S, S);
  g.save(); g.filter = 'blur(5px)'; g.globalAlpha = 0.6; draw(); g.restore();   // a soft halo round the crystal (where the browser can blur)
  seed = 7; draw();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class IceLooks {
  constructor(scene) {
    // shards: a long thin crystal (an octahedron drawn out to a point at each end)
    const geo = new THREE.OctahedronGeometry(1, 0); geo.scale(0.45, 1.6, 0.45);
    this.shards = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
      color: LOOK.color('ice-shard', '#cfefff'), emissive: LOOK.color('ice-shard-glow', '#3aa8ff'), emissiveIntensity: 0.9,
      roughness: 0.05, metalness: 0.35, flatShading: true,   // solid (not see-through or added on), so they stay ice under bloom
    }), SHARDS);
    this.shards.name = 'Ice shards'; this.shards.frustumCulled = false; this.shards.userData.noCollide = true;
    this.list = Array.from({ length: SHARDS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), rot: new THREE.Euler(), size: 0, t: 0, life: 0, floor: 0 }));
    // frost flowers: flat on the floor, additive
    this.flowers = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: frostTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }), FLOWERS);
    this.flowers.name = 'Frost flowers'; this.flowers.frustumCulled = false; this.flowers.userData.noCollide = true; this.flowers.renderOrder = 2;
    this.blooms = Array.from({ length: FLOWERS }, () => ({ p: new THREE.Vector3(), r: 0, t: 0, life: 0, turn: new THREE.Quaternion() }));
    this.crawl = null;   // open hills: a frost flower lies on their slope (main.js: bug-crawl.js)
    this.frost = new THREE.Color(LOOK.color('ice-frost', '#9fe4ff'));
    for (let i = 0; i < SHARDS; i++) { this.shards.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.shards.setColorAt(i, _c.set(0xffffff)); }
    for (let i = 0; i < FLOWERS; i++) { this.flowers.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.flowers.setColorAt(i, _c.set(0)); }
    this.nextShard = this.nextFlower = 0; this.busy = false;
    scene.add(this.shards, this.flowers);
  }

  // n shards from pos, `size` m long-ish, out at about `speed` m/s (up and away), landing on `floor`
  shatter(pos, n, size, speed, floor = pos.y - 0.05, tints = LOOK.list('ice-shard-tints', ['#ffffff', '#cfefff', '#8fd8ff']), dir = null) {
    for (let k = 0; k < n; k++) {
      const s = this.list[this.nextShard], i = this.nextShard; this.nextShard = (this.nextShard + 1) % SHARDS;
      s.p.copy(pos); s.v.randomDirection(); s.v.y = Math.abs(s.v.y) * 0.9 + 0.25; if (dir) s.v.addScaledVector(dir, 0.9); s.v.normalize().multiplyScalar(speed * (0.45 + Math.random() * 0.75));
      s.spin.set((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24);
      s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      s.size = size * (0.45 + Math.random() * 0.75); s.t = 0; s.life = 0.6 + Math.random() * 0.6; s.floor = floor;
      this.shards.setColorAt(i, _c.set(tints[k % tints.length]));
    }
    this.shards.instanceColor.needsUpdate = true;
    this.busy = true;
  }

  // a frost flower `r` m across on the floor at pos, spreading fast and fading over `life` s
  bloom(pos, r, life = 1.6) {
    const f = this.blooms[this.nextFlower]; this.nextFlower = (this.nextFlower + 1) % FLOWERS;
    f.p.copy(pos); f.p.y += 0.0015; f.r = r; f.t = 0; f.life = life; f.turn.setFromEuler(_e.set(0, Math.random() * Math.PI, 0));
    const C = this.crawl; if (C && Math.abs(pos.y - C.at(pos.x, pos.z)) < 0.03) f.turn.premultiply(C.flat(pos.x, pos.z, r));
    this.busy = true;
  }

  update(dt) {
    if (!this.busy) { this.shards.visible = this.flowers.visible = false; return; }
    let anyS = false, anyF = false, dirtyS = false, dirtyF = false;
    this.list.forEach((s, i) => {
      if (!s.life) return;
      dirtyS = true;
      s.t += dt;
      if (s.t >= s.life) { s.life = 0; this.shards.setMatrixAt(i, _m.makeScale(0, 0, 0)); return; }
      anyS = true;
      s.v.y -= 2.2 * dt; s.p.addScaledVector(s.v, dt);
      if (s.p.y < s.floor + s.size * 0.3 && s.v.y < 0) { s.p.y = s.floor + s.size * 0.3; s.v.y *= -0.3; s.v.x *= 0.5; s.v.z *= 0.5; s.spin.multiplyScalar(0.5); }   // skips off the floor
      s.rot.x += s.spin.x * dt; s.rot.y += s.spin.y * dt; s.rot.z += s.spin.z * dt;
      const k = s.t / s.life, melt = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;   // whole, then melting away
      this.shards.setMatrixAt(i, _m.compose(s.p, _q.setFromEuler(s.rot), _s.setScalar(s.size * melt)));
    });
    this.blooms.forEach((f, i) => {
      if (!f.life) return;
      dirtyF = true;
      f.t += dt;
      if (f.t >= f.life) { f.life = 0; this.flowers.setMatrixAt(i, _m.makeScale(0, 0, 0)); return; }
      anyF = true;
      const k = f.t / f.life, grow = 1 - (1 - Math.min(1, f.t / 0.18)) ** 3;   // spreads in a blink, then fades
      this.flowers.setMatrixAt(i, _m.compose(f.p, f.turn, _s.setScalar(f.r * grow)));
      this.flowers.setColorAt(i, _c.copy(this.frost).multiplyScalar(1.4 * (1 - k) ** 1.5));
    });
    this.shards.visible = anyS;
    this.flowers.visible = anyF;
    if (dirtyS) this.shards.instanceMatrix.needsUpdate = true;
    if (dirtyF) { this.flowers.instanceMatrix.needsUpdate = true; this.flowers.instanceColor.needsUpdate = true; }
    this.busy = anyS || anyF;
  }

  // how many shards and flowers are showing (stories)
  get live() { return this.list.filter((s) => s.life).length + this.blooms.filter((f) => f.life).length; }

  clear() {
    for (const s of this.list) s.life = 0;
    for (const f of this.blooms) f.life = 0;
    for (let i = 0; i < SHARDS; i++) this.shards.setMatrixAt(i, _m.makeScale(0, 0, 0));
    for (let i = 0; i < FLOWERS; i++) this.flowers.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.shards.instanceMatrix.needsUpdate = this.flowers.instanceMatrix.needsUpdate = true;
    this.busy = false;
  }
}
