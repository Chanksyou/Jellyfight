// Stories: ?soon=1's rest of the warm-up is built only while the game stands still (warm-later.js), and
// a load builds only its own act's bugs and Elites (main.js warmUp, run.js stageBugs,
// elites.js warm), and nothing the act can send shows up without its shaders built. One story per
// page: act 1, act 2, act 3, act 4's night and act 4's arena.

import { CONTENT } from '../content.js';
import { TYPES } from '../enemies.js';
import { ENEMY_WORDS } from '../words.js';
import { BOSSES } from '../run.js';
import * as THREE from 'three';
import { readExperiments, splitSoon, SPLIT_KEY, EXPERIMENTS } from '../experiments.js';
import { G, act2, act3, act4, fresh, near, night4, ok, spawn, step, story, stub } from './kit.js';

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
  const stage = G().GAME.stage, { want, bossFile, missing, silent = [] } = await canSend(stage);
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

// A material no program exists for yet, on a stand-in as main.js warmUp shelves them
function unbuilt(tag) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x33ccaa });
  mat.customProgramCacheKey = () => tag;
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = `// ${tag}\n${sh.fragmentShader}`; };
  return new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), mat);
}
story('warm/soon-builds-the-rest-while-the-game-stands-still', {
  about: 'With ?soon=1 (experiments.js) Play works once what the title shows is built; the rest (warm-later.js) is built and drawn once while the game stands still (title, menus, pause), a run\'s first moving frame waits for it under "Getting ready…", then the run moves and that thing appearing in play builds no shader program; a build that never finishes holds the run at most --soon-hold-max. Off unless the page asks for it or the start split chose it.',
  setup() { fresh({ elites: false }); },
  play() {
    const { GAME, APT, run, hud, player } = G(), scene = APT.scene, later = GAME.later, R = APT.renderer, over = document.getElementById('g-over');
    const toast = () => (hud.$('.toast').classList.contains('on') ? hud.$('.toast').textContent : '');
    stub(window.pacing.pacer, 'due', () => true);
    let now = performance.now() + 1000;
    const frames = (n, until) => { for (let i = 0; i < n; i++) { GAME.frame(now += 16); if (until()) return i + 1; } return n; };
    const programs = () => R.info.programs.length, start = programs(), tag = `soon-${start}-${now | 0}`;
    // the title (the menu over the game): built while it shows, the run standing where it was
    const calm = unbuilt(`${tag}-calm`), t0 = run.t;
    later.start([calm]);
    over.hidden = false;
    const calmFrames = frames(300, () => !later.pending);
    over.hidden = true;
    const calmBuilt = programs() - start, calmDrawn = later.drawn.has(R.properties.get(calm.material).currentProgram), calmStill = run.t === t0;
    // in play: the run's first moving frame waits under a note, then moves
    const held = unbuilt(`${tag}-held`), t1 = run.t, notes = [];
    later.start([held]);
    const heldFrames = frames(300, () => { notes.push(toast()); return !later.pending; });
    const stoodStill = run.t === t1, waitNote = notes.includes('Getting ready…');
    frames(2, () => false);
    const moved = run.t > t1, noteGone = toast() !== 'Getting ready…';
    // both appear in play: drawing them builds nothing
    const before = programs(), shown = [calm, held].map((m) => { const o = new THREE.Mesh(m.geometry, m.material); o.position.copy(player.position); scene.add(o); return o; });
    GAME.render();
    const builtInPlay = programs() - before;
    shown.forEach((o) => scene.remove(o));
    // and a build that never finishes holds the run only up to --soon-hold-max
    const stuck = unbuilt(`${tag}-stuck`), t2 = run.t;
    later.start([stuck]);
    stub(later, 'tick', () => {});
    GAME.frame(now += 16);
    const stuckHeld = run.t === t2 && later.pending;
    GAME.frame(now += 25000); GAME.frame(now += 16);
    const letGo = !later.pending && run.t > t2;
    const offByDefault = readExperiments('').soon === null && readExperiments('?soon=1').soon === 1;
    later.stop();
    return ok(stuckHeld && letGo && offByDefault && calmBuilt === 1 && calmDrawn && calmStill && calmFrames < 300 && stoodStill && waitNote && heldFrames < 300 && moved && noteGone && builtInPlay === 0,
      { stuckHeld, letGo, offByDefault, calmBuilt, calmDrawn, calmStill, calmFrames, stoodStill, waitNote, heldFrames, moved, noteGone, builtInPlay });
  },
});

story('warm/start-split-keeps-each-browser-on-one-side', {
  setup() {},
  about: 'The start split (experiments.js splitSoon): a page that didn\'t choose ?soon gets it on or off by a coin, kept per browser, so the same browser stays on one side (and the visit row\'s load.soon says which); ?soon=0 or ?soon=1 in the link wins and saves nothing; story, bench and arena pages and browsers driven by a program (navigator.webdriver, as test pages are) never split; storage that throws leaves the game as shipped.',
  play() {
    const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
    const a = mem(), heads = splitSoon(readExperiments(''), '', a, () => 0.2), again = splitSoon(readExperiments(''), '', a, () => 0.9);
    const b = mem(), tails = splitSoon(readExperiments(''), '', b, () => 0.9);
    const kept = heads.soon === 1 && again.soon === 1 && a.m.get(SPLIT_KEY) === '1' && tails.soon === 0 && b.m.get(SPLIT_KEY) === '0';
    const c = mem(), asked = splitSoon(readExperiments('?soon=0'), '?soon=0', c, () => 0.2).soon === 0 && splitSoon(readExperiments('?soon=1'), '?soon=1', c, () => 0.9).soon === 1 && !c.m.size;
    const d = mem(), exempt = ['?story=x', '?stories', '?bench', '?arena=act4'].every((q) => splitSoon(readExperiments(q), q, d, () => 0.2).soon === null) && !d.m.size;
    const blocked = splitSoon(readExperiments(''), '', { getItem() { throw new Error('blocked'); } }, () => 0.2).soon === null;
    const e = mem(), driven = splitSoon(readExperiments(''), '', e, () => 0.2, true).soon === null && !e.m.size;
    const testsOff = EXPERIMENTS.soon !== 1;   // this page: a test page is driven by a program, so it stays as shipped
    return ok(kept && asked && exempt && blocked && driven && testsOff, { kept, asked, exempt, blocked, driven, testsOff, soon: EXPERIMENTS.soon });
  },
});
