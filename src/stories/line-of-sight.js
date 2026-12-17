// Stories: the jelly's auto-attacks only pick bugs in the open (enemies.js sees, used by combat.js inReach and bubbles.js inRange).
import * as THREE from 'three';
import { World } from '../collision.js';
import { G, holdJelly, near, offs, ok, roachAt, setupFight, step, story, stub } from './kit.js';

// a thin wall 12 cm in front of the jelly (towards -z), on real BVH scenery of its own
function wall() {
  const { enemies } = G(), group = new THREE.Group();
  group.position.copy(near(0, 0)); enemies.scene.add(group);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.004), new THREE.MeshBasicMaterial());
  m.position.set(0, 0, -0.12); group.add(m);
  const world = new World(group); world.focus(near(0, 0), 1);
  stub(enemies, 'world', world);
  offs.push(() => { group.removeFromParent(); m.geometry.dispose(); m.material.dispose(); });
}

story('combat/auto-attack-skips-bugs-behind-a-wall', {
  about: 'A bug 20 cm away behind a wall is not a target for the tentacles or the bubbles, even though it is inside the jelly\'s Range; the farther bug in the open (30 cm, beside the wall) is picked instead, and the walled one is picked again once the wall is gone.',
  setup() { setupFight(); holdJelly(); },
  play() {
    const { run, enemies } = G();
    const hidden = roachAt(0, -0.2), open = roachAt(0.25, -0.1), o = near(0, 0);
    wall();
    const lash = run.lash.inReach(o, 0.4, undefined, true), bub = run.bubbles.inRange(o, 0.4, undefined, true);
    const walled = !lash.includes(hidden) && !bub.includes(hidden) && lash[0] === open && bub[0] === open;
    enemies.world = null; hidden._los = null;   // no wall: the nearest is the hidden one again
    const free = run.bubbles.inRange(o, 0.4, undefined, true)[0] === hidden;
    return ok(walled && free, { lash: lash.length, bub: bub.length, free });
  },
});

story('combat/line-of-sight-is-cached', {
  about: 'Looking at a bug again within a quarter second, with neither end moved 4 cm, reuses the last answer instead of casting another ray.',
  setup() { setupFight(); holdJelly(); },
  play() {
    const { enemies } = G(), bug = roachAt(0, -0.2), o = near(0, 0);
    wall();
    let casts = 0; const real = enemies.world.cast.bind(enemies.world);
    enemies.world.cast = (...a) => { casts++; return real(...a); };
    const a = enemies.sees(o, bug), b = enemies.sees(o, bug), c = enemies.sees(o.clone().setX(o.x + 0.01), bug);
    return ok(a === false && b === false && c === false && casts === 1, { casts, a, b, c });
  },
});

story('combat/line-of-sight-cache-keeps-game-time', {
  about: 'The kept answer lasts a quarter second of game time, not of the wall clock: however slow or fast the frames run, the same play looks again at the same moments (a story stepping faster than real time once picked other targets on a fast machine).',
  setup() { setupFight(); holdJelly(); },
  play() {
    const { enemies } = G(), bug = roachAt(0, -0.2), o = near(0, 0), t = enemies.now ?? 0;
    wall();
    let casts = 0; const real = enemies.world.cast.bind(enemies.world);
    enemies.world.cast = (...a) => { casts++; return real(...a); };
    enemies.sees(o, bug);
    const until = performance.now() + 300; while (performance.now() < until) {}   // a slow frame: 0.3 s of wall clock, no game time
    enemies.sees(o, bug); const kept = casts;
    stub(enemies, 'now', t + 0.3); enemies.sees(o, bug);   // 0.3 s of game time
    return ok(kept === 1 && casts === 2, { kept, casts });
  },
});
