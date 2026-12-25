// The dead jellies the Stillclaw wears: three of a pool of six, drawn anew each fight (stillclaw.js). SKELETON.
export const POOL = ['wind', 'lightning', 'fire', 'ice', 'poison', 'prism'];
export class Worn {
  constructor(scene, shore, fight) { this.scene = scene; this.shore = shore; this.fight = fight; this.three = this.draw(); this.lit = false; }
  draw() { const l = [...POOL]; return [0, 1, 2].map(() => l.splice(Math.floor(Math.random() * l.length), 1)[0]); }
  light() { this.lit = true; }
  update() {}
  dispose() {}
}
