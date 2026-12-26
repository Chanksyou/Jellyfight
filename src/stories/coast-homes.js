// Stories: the lights far out at sea off the Morrowstrand, one for each time the Farbell was beaten (src/coast-homes.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story, stub } from './kit.js';
import { bus } from '../events.js';
import { EXPERIMENTS, readExperiments } from '../experiments.js';
import { moves } from '../move-progress.js';
import { HOMES_KEY, MOST, TEST_KEY, places } from '../coast-homes.js';
import { coast } from './coast.js';

const part = () => coast().parts.find((p) => p.name === 'homes'), shown = () => (part().mesh.visible ? part().mesh.geometry.instanceCount : 0), night = () => { fresh({ elites: false }); step(3); return shown(); };
// play with these tallies (null: none), then put back what was there
function tallied(test, real, play) {
  const keys = [TEST_KEY, HOMES_KEY], was = keys.map((k) => localStorage.getItem(k)), put = (all) => keys.forEach((k, i) => (all[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, all[i])));
  try { put([test, real]); return play(); } finally { put(was); }
}

story('coast/a-light-at-sea-for-each-win', {
  about: 'With no win there is no light out at sea, and nothing is drawn. Each win adds one and moves none of the others, up to 60; they lie on the open sea, well past the land. They show from the next night on, never change during one, and are all one draw with no lamp added. ?homes=12 shows twelve and saves nothing.',
  coast: true,
  setup() { fresh({ elites: false }); },
  play: () => tallied(null, null, () => {
    const none = night(), M = coast(), at = () => [...part().mesh.geometry.attributes.aHome.array].slice(0, 3 * shown()).join(), counts = [], spots = []; let draws = 0, lamps = 0;
    for (const n of [1, 2, 3, 25, 400]) { localStorage.setItem(TEST_KEY, String(n)); const before = shown(); step(30); const same = shown() === before; counts.push([night(), same]); spots.push(at()); }
    M.root.traverse((o) => { draws += o.name === 'coast homes'; }); part().mesh.traverse((o) => { lamps += !!o.isLight; });
    const steady = spots.every((s, i) => !i || s.startsWith(spots[i - 1])), far = places(M.land, M.start).every(([x, z]) => Math.hypot(x, z) >= 8);
    localStorage.removeItem(TEST_KEY); night(); stub(EXPERIMENTS, 'homes', 12); M.sleep(); step(2); const asked = shown(), kept = localStorage.getItem(TEST_KEY), read = ['?homes=12', '?homes=0', '?homes=x', ''].map((q) => readExperiments(q).homes);
    return ok(none === 0 && counts.map(([n]) => n).join() === `1,2,3,25,${MOST}` && counts.every(([, same]) => same) && steady && far && draws === 1 && !lamps && asked === 12 && kept === null && read.join() === '12,,,', { none, counts, steady, far, draws, lamps, asked, kept, read });
  }),
});

story('coast/a-win-here-counts-for-no-record', {
  about: 'Beating the Farbell in the test world counts once, in a tally of its own: every other thing saved in the browser is as it was, the real tally too, and no backup carries it. The new light is there the next night, in the same page, not during this one. A real win counts in the real tally, which the shore shows once it is no test world.',
  coast: true,
  setup() { fresh({ elites: false }); },
  play: () => tallied('2', '7', () => {
    const { run } = G(), rest = () => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== TEST_KEY).sort()), before = night();
    run.startBossFight(run.bossChoices().find((p) => p.world === 'coast')); step(60 * 14, () => run.phase === 'boss' && run.boss); const fight = shown(), was = rest();
    run.boss.dead = true; step(60); const won = [localStorage.getItem(TEST_KEY), run.bossWon, shown()]; run.won(); step(5); const same = rest() === was && localStorage.getItem(TEST_KEY) === '3', after = night();
    bus.emit('boss_beaten', { kind: 'farbell', dev: false }); bus.emit('boss_beaten', { kind: 'vacuum', dev: false }); const real = [localStorage.getItem(TEST_KEY), localStorage.getItem(HOMES_KEY)];
    stub(coast().stage, 'test', false); coast().sleep(); step(2); const act = shown();
    return ok(before === 2 && fight === 0 && won.join() === '3,true,0' && same && after === 3 && real.join() === '3,8' && act === 8 && !moves(TEST_KEY) && moves(HOMES_KEY), { before, fight, won, same, after, real, act });
  }),
});
