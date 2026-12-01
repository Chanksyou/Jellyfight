// Elites you can't be hurt by can't be hurt by you; Elites whose close attacks can't reach you step up.
import { G, act3, fresh, holdJelly, ok, r3, step, story, tp } from './kit.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

for (const [kind, at] of [['kettle', [4.5, 0.96, 3.1]], ['controller', [2.0, 0.62, 4.55]]]) {
  story(`elites/${kind}-steps-up-to-a-far-jelly`, {
    about: `A jelly on the ${kind}'s own ground but out of its close attacks' reach can't hurt it, and it walks up (step= in elites.kdl) until it can (or something on the way stops it: then you still can't); leave and it walks home.`,
    setup() { fresh({ bubbles: false, lash: false }); tp(...at, 0); holdJelly(); },
    play() {
      const { run, player } = G(), e = run.elites.list.find((x) => x.kind === kind), W = e.spec.wake;
      e.cool = 99;   // (no attack: only the walk)
      const before = flat(e.base, player.position), home = e.home.clone();
      step(1); const farImmune = e.immune && e.outOfReach;
      step(60 * 5);
      const near = flat(e.base, player.position), inBox = e.base.x >= W.min[0] && e.base.x <= W.max[0] && e.base.z >= W.min[2] && e.base.z <= W.max[2];
      const reachable = near <= e.def.step + 0.25 ? !e.immune : e.immune, moved = flat(e.base, home) > 0.1, level = Math.abs(e.base.y - home.y) < 0.09;
      player.position.y = W.min[1] - 0.3; step(60 * 10);   // off its ground: asleep, it walks back
      const back = flat(e.base, home) < 0.01;
      return ok(farImmune && before > e.def.step + 0.2 && reachable && inBox && moved && level && back, { reachable, farImmune, before: +before.toFixed(2), near: +near.toFixed(2), inBox, moved, level, back, at: r3(e.base) });
    },
  });
}

act3('bull-and-coffer-are-hit-only-while-awake', {
  about: 'An Elite that is asleep (the jelly is off its ground) takes no damage and is no target; once the jelly is on its ground and in aggro it takes hits.',
  setup() { fresh({ bubbles: false, lash: false }); tp(-0.2, 0.05, 8.9, 0); holdJelly(); },
  play() {
    const { run, player, enemies } = G(), bull = run.elites.list.find((x) => x.kind === 'bull');
    step(30);
    const asleep = !bull.awake && bull.immune, hp0 = bull.hp;
    enemies.applyDamage(bull.entry, 25); step(2);
    const untouched = bull.hp === hp0;
    tp(-0.5, 1.2, 8.36, 0); holdJelly(); step(30);
    const woke = bull.awake && !bull.immune;
    enemies.applyDamage(bull.entry, 25);
    return ok(asleep && untouched && woke && bull.hp === hp0 - 25, { asleep, untouched, woke, hp: [hp0, bull.hp] });
  },
});
