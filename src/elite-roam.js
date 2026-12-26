// Where a healed jungle Elite can walk on its own high ground (src/veilcrane-life.js, src/lampback-life.js): level
// ground inside its wake box, a way there that stays level and keeps out of the jelly's way, and a spot to go to next.
// `c` is the Elite's brain: home, x, z, yaw, px, pz (the jelly), e.spec.wake, model.ground(x, z).
const { sin, cos, hypot, PI, max, min } = Math;
const roll = (a, b) => a + (b - a) * Math.random(), wrap = (a) => Math.atan2(sin(a), cos(a));

// ground it can stand on: level, on its own high ground
export function level(c, x, z) {
  const W = c.e.spec.wake, X = c.home.x + x, Z = c.home.z + z;
  return X > W.min[0] + 0.12 && X < W.max[0] - 0.2 && Z > W.min[2] + 0.12 && Z < W.max[2] - 0.2 && Math.abs(c.model.ground(x, z)) < 0.06;
}
// is the way from here to there all level, and are you out of it (`room` m)? Standing off level ground, it may walk
// back on, by ground no further off than where it stands. `ok(c, x, z)`: other ground it can stand on
export function clear(c, x, z, room, ok = level) {
  const dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), n = Math.ceil(d / 0.02), off = (x, z) => Math.abs(c.model.ground(x, z)), most = max(0.06, off(c.x, c.z)) + 0.01; let on = ok(c, c.x, c.z);
  for (let i = 1; i <= n; i++) { const X = c.x + dx * i / n, Z = c.z + dz * i / n, fine = ok(c, X, Z); if (!fine && (on || i === n || off(X, Z) > most)) return false; on ||= fine; }
  const u = max(0, min(1, ((c.px - c.x) * dx + (c.pz - c.z) * dz) / (d * d || 1)));
  return hypot(c.x + dx * u - c.px, c.z + dz * u - c.pz) > room || hypot(c.px - c.x, c.pz - c.z) < room && (c.px - c.x) * dx + (c.pz - c.z) * dz < 0;
}
// somewhere else to be, `near` to `far` m off, rather ahead of it than behind; null when there's nowhere
export function spot(c, room, near, far, ok = level) {
  let best = null, most = -1;
  for (let i = 0; i < 24 || !best && i < 240; i++) {   // (from a corner of its ground few ways are clear: it keeps looking)
    const a = roll(-PI, PI), d = roll(near, far), x = c.x + sin(a) * d, z = c.z + cos(a) * d; if (!clear(c, x, z, room, ok)) continue;
    const v = Math.random() + 0.35 * cos(wrap(a - c.yaw)); if (v > most) { most = v; best = { x, z }; }
  }
  return best;
}
