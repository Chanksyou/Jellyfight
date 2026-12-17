// Elites you can't be hurt by can't be hurt by you; Elites whose close attacks can't reach you step up.
import { bus } from '../events.js';
import { G, act3, fresh, holdJelly, offs, ok, r3, step, story, tp } from './kit.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

for (const [kind, at] of [['kettle', [4.5, 0.96, 3.1]], ['controller', [2.0, 0.62, 4.55]]]) {
  story(`elites/${kind}-steps-up-to-a-far-jelly`, {
    about: `A jelly on the ${kind}'s own ground but out of its close attacks' reach can still hurt it (long Range), and it walks up (step= in elites.kdl) so its close attacks reach you; leave and it walks home.`,
    setup() { fresh({ bubbles: false, lash: false }); tp(...at, 0); holdJelly(); },
    play() {
      const { run, player } = G(), e = run.elites.list.find((x) => x.kind === kind), W = e.spec.wake;
      e.cool = 99;   // (no attack: only the walk)
      const before = flat(e.base, player.position), home = e.home.clone();
      step(1); const farHurts = !e.immune;
      step(60 * 5);
      const near = flat(e.base, player.position), inBox = e.base.x >= W.min[0] && e.base.x <= W.max[0] && e.base.z >= W.min[2] && e.base.z <= W.max[2];
      const moved = flat(e.base, home) > 0.1, level = Math.abs(e.base.y - home.y) < 0.09;
      player.position.y = W.min[1] - 0.3; step(60 * 10);   // off its ground: asleep, it walks back
      const back = flat(e.base, home) < 0.01;
      return ok(farHurts && before > e.def.step + 0.2 && near < before && inBox && moved && level && back, { farHurts, before: +before.toFixed(2), near: +near.toFixed(2), inBox, moved, level, back, at: r3(e.base) });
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

// The Controller's console has props on it (the cake stand with the frogs, the plant pot, the decor at
// the left end) taller than its eye: with a sight check they hid a jelly from it for good.
const CONSOLE_PROPS = { 'cake stand': [1.56, 4.64], 'past the cake stand': [1.74, 4.56], 'plant pot': [2.1, 4.64], 'behind the pot': [2.28, 4.64], 'left-end decor': [0.96, 4.68] };
story('elites/controller-attacks-a-jelly-behind-its-console-props', {
  about: 'A jelly on or behind a prop on the media console (the cake stand, the plant pot, the decor) is no safe spot: the Controller (sight=#false in elites.kdl) still starts its attacks there, and its Button combo hits a jelly standing still on the cake stand.',
  setup() { fresh({ bubbles: false, lash: false }); tp(...CONSOLE_PROPS['cake stand'].toSpliced(1, 0, 0.75), 0); holdJelly(); },
  play() {
    const { run, player } = G(), e = run.elites.list.find((x) => x.kind === 'controller'), started = {};
    for (const [spot, [x, z]] of Object.entries(CONSOLE_PROPS)) {
      tp(x, 0.75, z); holdJelly(); e.cool = 0; step(2);
      started[spot] = step(60 * 2, () => e.state !== 'idle') < 60 * 2;
      e.cool = 99; step(60 * 5, () => e.state === 'idle');   // (let it finish)
    }
    // the Button combo is placed round the jelly: standing still on the cake stand, it lands
    tp(...CONSOLE_PROPS['cake stand'].toSpliced(1, 0, 0.75)); holdJelly();
    const top = player.position.y, hits = [];
    offs.push(bus.on('damage_taken', (d) => { if (d.source === 'controller') hits.push(d); }));
    step(60 * 3, () => e.state === 'idle'); e.next = 0; e.cool = 0;
    step(60 * 6, () => hits.length > 0);
    const raised = top > 0.66;   // (on the stand, not the console top at 0.603)
    return ok(raised && Object.values(started).every(Boolean) && hits.length > 0, { raised: +top.toFixed(3), started, hits: hits.length });
  },
});
