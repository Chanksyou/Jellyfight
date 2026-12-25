// Stories: the Paleshore itself (src/shore.js, its land, salt, brine and the river's coming), played on shore number 7. Its parts have files of their own (./shore-*.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story, tp } from './kit.js';
import { readExperiments } from '../experiments.js';

const shore = () => G().APT.jungle;
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };

story('shore/off-unless-asked', {
  about: 'The Paleshore is there only when the address asks for it, and a run on it is a dev run: Treasure spots to find, no Boss when the clock runs out, and no kept run left behind.',
  shore: true,
  setup() { fresh(); },
  play() {
    const { run } = G(), read = ['', '?shore=1', '?shore=x', '?mire=1'].map((q) => readExperiments(q).shore);
    step(30); run.t = run.duration + 1; step(120);
    const kept = localStorage.getItem('jellyrun.run');
    return ok(read[0] === null && read[1] === 1 && read[2] === null && read[3] === null && run.dev && run.phase === 'explore' && run.stage.spots.length >= 8 && kept === null, { read, dev: run.dev, phase: run.phase, spots: run.stage.spots.length, kept });
  },
});
