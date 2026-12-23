// Stories: the test jungle (src/jungle.js), played on jungle number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { G, V, asPlayer, fresh, ok, step, story, tp } from './kit.js';
import { readExperiments } from '../experiments.js';
import { lost, makeLand } from '../jungle-land.js';
import { SAVE_KEY, keepRun, keptRun } from '../stages.js';
import { TeleMaterial, hostile } from '../vfx.js';

const jungle = () => G().APT.jungle;
// put the jelly at (x, z) and let the last pulses die
const stand = (x, z) => { tp(x, jungle().land.at(x, z) + 0.01, z, 0); step(5); jungle().weave.clear(); };
const glow = (x, z) => { const W = jungle().weave; return W.read(W.glow, x, z); };

story('acts/the-jungle-is-off-unless-asked', {
  about: 'Act 1 is the apartment: the test jungle is grown only when the address asks for it.',
  setup() { fresh(); },
  play() {
    const off = readExperiments('').jungle, on = readExperiments('?jungle=1').jungle, odd = readExperiments('?jungle=x').jungle;
    return ok(off === null && on === 1 && odd === null && !jungle() && !G().run.stage.test, { off, on, odd });
  },
});

story('jungle/every-hill-can-be-walked', {
  about: 'Twelve jungles from twelve seeds: each has real hills, and every open square of each can be reached on foot, without a jump.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 12 }, (_, i) => { const L = makeLand(100 + i); return { shut: lost(L.H).length, tall: +(L.high - L.low).toFixed(2) }; });
    const J = jungle(), shut = lost(J.land.H, J.solid).length;
    return ok(shut === 0 && maps.every((m) => m.shut === 0 && m.tall > 0.6) && new Set(maps.map((m) => m.tall)).size > 6, { shut, maps });
  },
});

story('jungle/a-pulse-runs-along-the-threads', {
  about: 'A pulse lights a thread of the Weave a metre away, dies within a hand of bare ground, and a Puffcap it reaches lets go its nectar.',
  jungle: true,
  setup() { fresh(); stand(0, 0); },
  play() {
    const J = jungle(), W = J.weave, line = J.threads.filter((t) => t.main).sort((a, b) => b.line.length - a.line.length)[0].line;
    const from = line[4], far = line[4 + 29];
    W.pulse(...from, 1);
    let on = 0; step(90, () => { on = Math.max(on, glow(...far)); });
    // bare ground: the square farthest from any thread
    let bare = null;
    for (let x = -3; x <= 3; x += 0.1) for (let z = -3; z <= 3; z += 0.1) { let t = 0; for (let a = 0; a < 8; a++) for (const r of [0, 0.2, 0.4]) t = Math.max(t, W.read(W.thread, x + Math.cos(a) * r, z + Math.sin(a) * r)); if (!bare || t < bare.t) bare = { x, z, t }; }
    W.clear(); W.pulse(bare.x, bare.z, 1);
    let off = 0; step(90, () => { off = Math.max(off, glow(bare.x + 0.5, bare.z)); });
    const s = J.spots.puffcap, x = s[0], z = s[2], was = J.puffed;
    W.clear(); W.pulse(x, z, 1); step(20);
    const nectar = W.read(W.nectar, x + 0.05, z + 0.03);
    return ok(on > 0.3 && off < 0.05 && J.puffed > was && nectar > 0.2, { on, off, thread: bare.t, puffed: J.puffed - was, nectar });
  },
});

story('jungle/lacewings-feed-the-lanterns', {
  about: 'Nectar let go by the Puffcaps is carried off by Lacewings to a Lantern, which opens when it has had enough and lets its Glimmers out.',
  jungle: true,
  setup() { fresh({ bubbles: false }); stand(0, 0); },
  play() {
    const J = jungle(), A = J.animals, W = J.weave, was = { sips: A.sips, fed: A.fed, opened: J.opened };
    step(60 * 30, (i) => { if (i % 90 === 0) for (const l of A.byName.lacewing.list) W.spot(W.nectar, l.x, l.z, 0.15, 0.5); return J.opened > was.opened && A.fed > was.fed; });
    const got = { sips: A.sips - was.sips, fed: A.fed - was.fed, opened: J.opened - was.opened };
    return ok(got.sips > 0 && got.fed > 0 && got.opened > 0, got);
  },
});

story('jungle/a-full-heartroot-wakes', {
  about: 'A Heartroot takes in the pulses that reach it; when it has had enough it sends one great pulse out along every thread.',
  jungle: true,
  setup() { fresh(); stand(0, 0); },
  play() {
    const J = jungle(), h = J.hearts[0], was = J.woken;
    let n = 0;
    step(60 * 25, (i) => { if (i % 110 === 0) { n++; J.weave.pulse(h.x + h.r + 0.05, h.z, 1); } return J.woken > was; });
    const before = J.weave.pulses; step(60);
    return ok(J.woken > was && n > 1 && J.weave.pulses - before > 150, { woken: J.woken - was, n, squares: J.weave.pulses - before });
  },
});

story('jungle/a-fallen-bug-blooms', {
  about: 'Where a bug falls an Afterbloom grows and the ground lights; a bug taken away silently grows none. A bug that is close frightens the plants round it.',
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false }); stand(0, 0); },
  play() {
    const J = jungle(), { enemies } = G(), at = (x, z) => V(x, J.land.at(x, z) + 0.01, z), was = J.bloomed;
    enemies.kill(enemies.spawn('ants', at(0.5, 0.2)), true);
    const silent = J.bloomed - was;
    const e = enemies.spawn('ants', at(0.4, -0.4)); step(20);
    const fear = J.weave.read(J.weave.fear, e.pos.x, e.pos.z), x = e.pos.x, z = e.pos.z;
    enemies.kill(e); step(20);
    return ok(silent === 0 && fear > 0.2 && J.bloomed === was + 1 && J.blooms.length === 1 && glow(x, z) > 0.1, { silent, fear, bloomed: J.bloomed - was, glow: glow(x, z) });
  },
});

story('jungle/bugs-find-you-over-the-hills', {
  about: "The bugs' floor map covers the hills, and Cockroaches from all round a hilltop walk up to the jelly.",
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const J = jungle(), { enemies, player } = G(), N = enemies.nav, L = N.levels[0];
    let top = null;
    for (let x = -2; x <= 2; x += 0.05) for (let z = -2; z <= 2; z += 0.05) { const h = J.land.at(x, z); if (!J.taken(x, z, 0.12) && J.land.slope(x, z) < 0.2 && (!top || h > top.h)) top = { x, z, h }; }
    stand(top.x, top.z); step(30);
    let open = 0, reached = 0;
    for (let k = 0; k < L.n; k++) { const x = L.x0 + (k % L.nx + 0.5) * 0.05, z = L.z0 + (Math.floor(k / L.nx) + 0.5) * 0.05; if (Math.abs(x) > 3.4 || Math.abs(z) > 3.4 || J.taken(x, z, 0.09)) continue; open++; if (L.dist[0][k] !== 65535) reached++; }
    const bugs = [], up = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = top.x + Math.cos(a) * 0.9, z = top.z + Math.sin(a) * 0.9; bugs.push(enemies.spawn('roach', V(x, J.land.at(x, z) + 0.01, z), 1000)); up.push(+(top.h - J.land.at(x, z)).toFixed(2)); }
    const near = bugs.map(() => 9);
    step(60 * 14, () => { bugs.forEach((e, i) => { near[i] = Math.min(near[i], Math.hypot(e.pos.x - player.position.x, e.pos.z - player.position.z)); }); return near.every((d) => d < 0.2); });
    return ok(reached / open > 0.9 && near.filter((d) => d < 0.2).length >= 5, { reached: reached / open, up, near: near.map((d) => +d.toFixed(2)) });
  },
});

story('jungle/warnings-lie-on-the-slope', {
  about: "A floor Warning is made to follow the ground, and the picture of the ground it follows is the ground the jelly stands on.",
  jungle: true,
  setup() { fresh(); },
  play() {
    const m = new TeleMaterial(hostile('leap')), J = jungle(), map = m.uniforms.uHills?.value, { width: n } = map.image;
    const at = (x, z) => THREE.DataUtils.fromHalfFloat(map.image.data[Math.floor((z / 8.8 + 0.5) * n) * n + Math.floor((x / 8.8 + 0.5) * n)]);
    let off = 0;
    for (const [x, z] of [[0.025, 0.025], [1.525, -2.025], [-2.525, 1.025], [2.025, 2.525]]) off = Math.max(off, Math.abs(at(x, z) - J.land.at(x, z)));
    return ok(m.defines.HILLS && off < 0.003, { off });
  },
});

story('jungle/a-run-there-counts-for-nothing', {
  about: "A run in the test jungle is a dev run: no Elites, no Boss when the clock runs out, a Treasure spot or more to find, and no kept run left behind.",
  jungle: true,
  setup() { fresh(); },
  play() {
    const { run } = G();
    step(30); run.t = run.duration + 1; step(120);
    const kept = localStorage.getItem('jellyrun.run');
    return ok(run.dev && run.phase === 'explore' && !run.stage.elites.length && run.stage.spots.length >= 8 && run.stage.exits.length >= 8 && kept === null, { dev: run.dev, phase: run.phase, spots: run.stage.spots.length, exits: run.stage.exits.length, kept });
  },
});

story('jungle/play-leaves-a-kept-run-alone', {
  about: 'With an apartment run kept from another visit, Play in the test jungle goes straight to the jelly pick, and the kept run is still there once the jungle run is in play.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const { mainMenu, picker } = G(), over = document.getElementById('g-over'), sheet = over.querySelector('.menu-fresh'), back = asPlayer(true);
    try {
      keepRun(2, { level: 7, score: 900 });
      picker.close(); mainMenu.show(); over.hidden = false;
      over.querySelector('.play').click();
      const asked = !sheet.hidden, picking = picker.isOpen;
      picker.play();
      return ok(!asked && picking && mainMenu.launching && keptRun()?.act === 2, { asked, picking, playing: mainMenu.launching, kept: keptRun() });
    } finally {
      localStorage.removeItem(SAVE_KEY);
      back(); picker.close();
      mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('jungle/a-phone-can-draw-it', {
  about: 'From four places, one of them the thickest, the whole picture stays under 110 draws and 330,000 triangles, and nothing is built while it plays.',
  jungle: true,
  setup() { fresh(); stand(0, 0); },
  play() {
    const { gfx, APT } = G(), J = jungle(), seen = [];
    J.wake(J.hearts[0]); step(30); gfx.render();
    const built = APT.renderer.info.programs.length;
    for (const p of [{ x: 0, z: 0 }, { x: J.hearts[0].x + 0.35, z: J.hearts[0].z + 0.2 }, { x: J.pools[0].x + 0.3, z: J.pools[0].z }, { x: 2.4, z: -2.4 }]) {
      tp(p.x, J.land.at(p.x, p.z) + 0.01, p.z, 0); step(3); gfx.render();
      seen.push([gfx.frameInfo.calls, gfx.frameInfo.triangles, J.meadow.drawn]);
    }
    const more = APT.renderer.info.programs.length - built;
    return ok(seen.every(([d, t, n]) => d <= 110 && t < 330000 && n > 400) && more === 0, { seen, more });
  },
});
