// What the Stillclaw does to the pan, the light and the air (src/stillclaw.js makes one and drives it): the floor heaves and breaks where it strikes, the night closes in, salt storms round the edge.
export class Dread {
  constructor(scene, shore, boss) { this.scene = scene; this.shore = shore; this.boss = boss; }
  quake(x, z, power = 1) {}
  scar(x, z, r, yaw = 0, len = 0) {}
  spray(at, dir, power = 1) {}
  kick(dir, power = 1) {}
  dark(k, secs = 1) {}
  gust(k) {}
  beat(k) {}
  update(dt, P) {}
  warm() {}
  reset() {}
  dispose() {}
}
