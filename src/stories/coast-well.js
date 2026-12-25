// Stories: the Morrowstrand's Well, the hole in the middle where the sea lets go of its light, and the mist that comes off it (src/coast-well.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story } from './kit.js';
import { WELL } from '../coast-land.js';
import { coast, r3, stand } from './coast.js';

story('coast/the-well-breathes-when-an-elite-lets-go', {
  about: 'The Well is water over sound ground, so nothing falls in: the jelly walks right across it. Its light lies on the sand round it. When an Elite lets go, one long breath of light comes up it, about 7 s, and it goes back to how it was; a new night stills it.',
  coast: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = coast(), { land } = M, { player, input } = G(), W = M.parts.find((p) => p.name === 'well'), U = M.uniforms, floor = [0, 0.1, 0.2, 0.3].every((d) => Math.abs(land.at(d, 0) - land.at(0, 0)) < 0.004);
    const map = new Uint8ClampedArray(64 * 64 * 4), lit = (x, z) => { const n = 64, i = Math.floor((x / 8.8 + 0.5) * n), j = Math.floor((z / 8.8 + 0.5) * n), o = (j * n + i) * 4; return map[o] + map[o + 1] + map[o + 2]; }; W.light(map, 64);
    stand(0, WELL + 0.2, 0); step(3); input.keys = new Set(['KeyW']); step(130); input.keys = new Set(); const over = player.position.z < -WELL * 0.5 && player.position.y > land.at(0, 0) - 0.01;
    M.sleep(); step(2); const calm = U.uBreath.value; M.wake(0); const breath = []; for (let i = 0; i < 9; i++) { step(60); breath.push(r3(U.uBreath.value)); } M.wake(1); step(30); const again = U.uBreath.value; M.sleep(); step(1);
    return ok(floor && over && lit(0, 0) > 30 && lit(2, 2) === 0 && calm === 0 && breath[0] > 0 && breath[5] > breath[0] && breath.at(-1) === 0 && again > 0 && U.uBreath.value === 0, { floor, over, at: player.position.toArray().map(r3), lit: [lit(0, 0), lit(2, 2)], breath, again });
  },
});
