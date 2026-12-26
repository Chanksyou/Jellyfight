// Stories: is the Paleshore alive where the player looks? The first minute of a normal run, its rivers asleep and its bugs coming (src/shore.js `living`; each part's own `living`)
import { G, fresh, ok, step, story } from './kit.js';

const shore = () => G().APT.jungle;
// The jelly goes along the roads by itself: in along the nearest, over the middle and out along the next. `go()` is one step of the game
export function walker() {
  const { player, tpc, input, run } = G(), P = player.position, off = (p) => Math.hypot(p[0] - P.x, p[1] - P.z), out = (l) => (Math.hypot(...l[0]) > Math.hypot(...l.at(-1)) ? l : l.slice().reverse());
  const roads = shore().land.roads.map(out).sort((a, b) => Math.min(...a.map(off)) - Math.min(...b.map(off))), line = [...roads[0], ...roads[1].slice().reverse(), ...roads[2]]; let i = roads[0].reduce((m, p, k) => (off(p) < off(roads[0][m]) ? k : m), 0), n = 0, was = P.clone(), held = 0;
  return () => {
    while (i < line.length - 1 && off(line[i]) < 0.3) i++; let d = Math.atan2(line[i][0] - P.x, line[i][1] - P.z) + Math.PI - tpc.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); tpc.yaw += Math.sign(d) * Math.min(Math.abs(d) * 0.03, 0.022); input.keys = new Set(['KeyW']); run.health = run.maxHealth;
    if (++n % 30 === 0) { held = P.distanceTo(was) < 0.05 ? held + 1 : 0; was.copy(P); if (held) input.jumpQueued = true; if (held > 3) { i = Math.min(line.length - 1, i + 2); held = 0; } }
    step(1);
  };
}
