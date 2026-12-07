// Stories: a load builds only its own act's bugs and Elites (main.js warmUp, run.js stageBugs,
// elites.js warm), and nothing the act can send shows up without its shaders built. One story per
// page: act 1, act 2, act 3, act 4's night and act 4's arena.

import { CONTENT } from '../content.js';
import { TYPES } from '../enemies.js';
import { ENEMY_WORDS } from '../words.js';
import { BOSSES } from '../run.js';
import { currentStage } from '../stages.js';
import { G, act2, act3, act4, fresh, near, night4, ok, spawn, step, story } from './kit.js';

// Every kind the act can send, found again from where each comes from: its night's waves, its wasp
// nests, what its boss's own file spawns (when the boss is in this page), and what those bring.
async function canSend(stage) {
  const want = new Set(stage.duration ? CONTENT.waves.bugs.filter((b) => b.act === stage.id).map((b) => b.id) : []);
  if (stage.nests) want.add('nest');
  const Boss = !stage.stageDoor && BOSSES[stage.boss?.kind];   // past a stage door the boss is in the next page
  let bossFile = null;
  if (Boss) {
    bossFile = `src/${Boss.name.toLowerCase()}.js`;
    const res = await fetch(bossFile);
    if (!res.ok) return { want, bossFile, missing: true };
    for (const [, k] of (await res.text()).matchAll(/\.spawn\('([a-z]+)'/g)) want.add(k);
  }
  // a word that spawns a bug says which (its `calls`), so the load can build it too
  const silent = [];
  for (const k of want) {
    const T = TYPES[k];
    T.words.forEach((w, i) => {
      const name = T.vocabulary[i];
      if (ENEMY_WORDS[name]?.make.toString().includes('.spawn(') && !w.calls) silent.push(`${k} ${name}`);
      if (w.calls) want.add(w.calls);
    });
  }
  return { want, bossFile, silent };
}

async function comesWarm() {
  const { run, enemies, APT, batcher, GAME } = G();
  const stage = currentStage(), { want, bossFile, missing, silent = [] } = await canSend(stage);
  const warmed = new Set(enemies.warmed), cold = [...want].filter((k) => !warmed.has(k));
  const extra = [...warmed].filter((k) => !want.has(k));   // built for nothing
  const elites = [...(stage.elites || []), ...(stage.decor || [])].map((s) => s.kind);
  const coldElites = elites.filter((k) => !run.elites.warmed?.includes(k));
  // and in play: each of them, and the act's Elites built afresh, add no shader program
  fresh({ bubbles: false, lash: false });
  batcher.sync(); GAME.compile();
  const programs = APT.renderer.info.programs.length;
  const bugs = [...want].map((k, i) => spawn(k, near(Math.cos(i) * 0.3, Math.sin(i) * 0.3), { still: true }));
  step(3);
  batcher.sync(); GAME.compile();
  const newShaders = APT.renderer.info.programs.length - programs;
  bugs.forEach((e) => enemies.kill(e, true));
  return ok(!missing && !cold.length && !extra.length && !silent.length && !coldElites.length && newShaders === 0,
    { act: stage.id, scene: stage.scene || 1, want: [...want], warmed: [...warmed], cold, extra, silent, bossFile, missing, elites, coldElites, newShaders });
}

const about = (where) => `${where} warms exactly the bugs it can send (its waves, nests, its boss's helpers and what they hatch) and its own Elites; spawning each of them adds no shader program.`;
story('warm/every-bug-and-elite-comes-warm', { about: about('Act 1'), setup() { fresh(); }, play: comesWarm });
act2('warm/every-bug-and-elite-comes-warm', { about: about('Act 2'), setup() { fresh(); }, play: comesWarm });
act3('warm/every-bug-and-elite-comes-warm', { about: about('Act 3'), setup() { fresh(); }, play: comesWarm });
night4('warm/every-bug-and-elite-comes-warm', { about: about('Act 4\'s living room'), setup() { fresh(); }, play: comesWarm });
act4('warm/every-bug-and-elite-comes-warm', { about: about('Act 4\'s arena'), setup() { fresh(); }, play: comesWarm });
