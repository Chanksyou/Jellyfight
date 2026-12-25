// What lives on the Morrowstrand's sand (coast.js, PARTS): ghost crabs (coast-crabs.js), the runners (coast-runners.js) and, now and then, hatchlings (coast-hatchlings.js). What they
// share is in coast-walk.js. They harm nobody and nothing harms them; none is as big as the smallest bug, nor much brighter than the sand; and they all go by the swell's own clock, so
// what they run from is the wave that is seen. Each goes on with its life wherever the camera looks, and only what the camera has in view is sent to be drawn.
//
// Costs: 4 draws for all of it: the crabs, the birds, the hatchlings, and what lies on the sand (holes, shadows, tracks).
import * as THREE from 'three';
import { bus } from './events.js';
import { Ground, Marks } from './coast-walk.js';
import { Crabs } from './coast-crabs.js';
import { Runners } from './coast-runners.js';
import { Hatchlings } from './coast-hatchlings.js';

const LONGEST = 1 / 30, QUIET = 0.45;      // s: a longer frame than this is lived through in pieces; and the least between one sound of theirs and the next (a flock going up is always heard)
const _view = new THREE.Frustum(), _m = new THREE.Matrix4(), _ball = new THREE.Sphere(), NONE = [];

export function buildWalkers(ctx) {
  const ground = new Ground(ctx), marks = new Marks(ctx.root, ctx.uniforms, 330), { uDawn } = ctx.uniforms, { swell } = ctx; let quiet = 0;
  const say = (kind, { x, y, z }, size) => { if (quiet > 0 && size < 0.8) return; quiet = QUIET; bus.emit('coast_sound', { kind, pos: { x, y: y ?? ground.at(x, z), z }, size }); };
  const crabs = new Crabs(ctx, ground, marks, say), runners = new Runners(ctx, ground, marks, say), hatchlings = new Hatchlings(ctx, ground, marks, say, crabs.holes);
  const seen = (x, y, z, r) => { _ball.center.set(x, y, z); _ball.radius = r; return _view.intersectsSphere(_ball); };
  return {
    ground, marks, crabs, runners, hatchlings,
    update(dt, { player, bugs = NONE, camera }) {
      const J = player.position, dawn = uDawn.value, n = dt > 0 ? Math.min(8, Math.ceil(dt / LONGEST)) : 0, long = swell.uniforms.uLong.value, step = dt / (n || 1); quiet -= dt;
      for (let i = n - 1; i >= 0; i--) { swell.time -= i * step; long.x -= i * step; hatchlings.update(step, J, bugs, dawn); crabs.update(step, J, bugs, dawn, hatchlings.all); runners.update(step, J, bugs, dawn); swell.time += i * step; long.x += i * step; }
      _view.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      crabs.draw(seen); runners.draw(seen); hatchlings.draw(seen); marks.send();
    },
    sleep() { quiet = 0; crabs.sleep(); runners.sleep(); hatchlings.sleep(); },
  };
}
