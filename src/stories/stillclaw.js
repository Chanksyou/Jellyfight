// Stories: the Stillclaw's fight (src/stillclaw.js), the Paleshore's Boss, on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, ok, step, stillFight, story } from './kit.js';

const scStory = (name, about, play, more = {}) => story('shore/stillclaw-' + name, { about, shore: true, setup() {}, play, ...more });

scStory('arrives', 'At the end of the night the hill in the middle stands up, and the fight with it begins in the pan where it lay.', () => {
  const B = stillFight(), P = G().player.position; return ok(B.kind === 'stillclaw' && Math.hypot(P.x, P.z) < 1.35 && G().run.phase === 'boss', { at: P.toArray() });
});
