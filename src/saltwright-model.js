// (a stand-in, till its body is in)
import * as THREE from 'three';
export const REST = { x: 0, z: 0, yaw: 0, y: 0.045, pitch: 0, roll: 0, squash: 0, shake: 0, rear: 0.35, bend: 0, curl: 0, fan: 0.35, hyaw: 0, hp: 0, htilt: 0, cl: 0, cr: 0, wide: 0, fuss: 0.2, scan: 0.6, feel: 0.3, hot: 0 };
export const STANDING = REST.y, FRONT = 0.15, REACH = 0.3;
export const STANCE = [[0.12, 0.06], [-0.12, 0.06], [0.13, 0.01], [-0.13, 0.01], [0.12, -0.045], [-0.12, -0.045]];
export class SaltwrightModel {
  constructor(world, home) {
    this.home = home.clone(); this.land = world.land; this.pose = { ...REST }; this.feet = STANCE.map(() => ({ x: 0, z: 0, up: 0 })); this.hits = [{ x: 0, z: 0, y: 0 }, { x: 0, z: 0, y: 0 }];
    this.look = new THREE.Vector3(); this.sick = 1; this.line = -1; this.hope = this.rage = 0; this.salt = 1;
    this.headAt = new THREE.Vector3(); this.chest = new THREE.Vector3(); this.backAt = new THREE.Vector3(); this.fists = [new THREE.Vector3(), new THREE.Vector3()];
    this.uniforms = { uFlash: { value: 0 }, uGround: { value: 0 } };
    this.holder = new THREE.Group(); this.holder.name = 'saltwright';
    this.body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.5).translate(0, 0.045, -0.12), new THREE.MeshBasicMaterial({ color: '#5a3020' })); this.body.userData.noCollide = this.body.userData.noCameraFade = true;
    this.balls = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.03), new THREE.MeshBasicMaterial({ color: '#d8cbb6' })); m.userData.noCollide = m.userData.noCameraFade = true; return m; });
    this.holder.add(this.body, ...this.balls);
  }
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z) - this.home.y; }
  reset() { this.update(0); }
  dispose() { this.holder.removeFromParent(); }
  update() {
    const o = this.pose, h = this.home, y = h.y + this.ground(o.x, o.z) + o.y, f = (k, up, to) => to.set(h.x + o.x + Math.sin(o.yaw) * k, y + up, h.z + o.z + Math.cos(o.yaw) * k);
    f(0, 0, this.body.position); this.body.rotation.y = o.yaw; f(0.12, 0.12, this.headAt); f(0.05, 0.05, this.chest); f(-0.15, 0.09, this.backAt);
    this.fists.forEach((p, i) => { const k = Math.max(0, i ? o.cr : o.cl), H = this.hits[i], s = i ? -1 : 1; f(0.16, 0.05, p); p.x += Math.cos(o.yaw) * 0.05 * s; p.z -= Math.sin(o.yaw) * 0.05 * s; p.lerp(new THREE.Vector3(h.x + H.x, h.y + this.ground(H.x, H.z) + H.y, h.z + H.z), k); this.balls[i].position.copy(p); });
  }
}
