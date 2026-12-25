// The Underbell: the Sourmere's Boss (?mire=1, src/mire.js), a jelly as old as the Elderbell, fought first on her bell as she lies on her back, then
// round her once she has turned over. One rule: everything she lets out, she takes back.
import * as THREE from 'three';
import { bus } from './events.js';
import { CONTENT } from './content.js';

export class Underbell {
  static bugs = [];
  constructor(scene, enemies, fx, B) {
    this.scene = scene; this.enemies = enemies; this.fx = fx; this.B = B;
    this.kind = 'underbell'; this.def = CONTENT.bosses.underbell; this.hp = this.maxHp = this.def.hp;
    this.pos = new THREE.Vector3(0, B.mire.bell.y + 0.4, 0); this.r = 0.2; this.outro = 6000;
    this.camera = { distance: 1, pitch: 0.75, ahead: 0.25, wide: 0, rise: 0, blur: 0.25 };
    this.push = new THREE.Vector3();
  }
  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.pos.y + this.r; }
  get immune() { return !!this.dead; }
  damage(amount, color = '#fff', feedback = {}) {
    if (this.immune) return;
    this.hp -= amount; this.fx.number(this.pos.clone(), amount, color, 16, feedback);
    if (this.hp <= 0) { this.hp = 0; this.dead = true; }
  }
  update() {
    if (!this.dead) bus.emit('boss_health', { name: this.B.name, hp: Math.max(0, this.hp), maxHp: this.maxHp });
    return { push: this.push };
  }
  clearWarnings() {}
  warm() {}
  dispose() {}
}
