// Stories: keeping a crowded fight readable. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { bus } from '../events.js';
import { G, V, fresh, ok, spawn, step, story, tp } from './kit.js';
import { LOOK } from '../look.js';
import { TeleMaterial, VolumeMaterial, safeSpot } from '../vfx.js';

story('readability/steady-fire-blinks-not-stays-white', {
  about: 'A bug under steady fire (hit every other frame for 2 s) blinks with the hits instead of staying a solid white shape: it flashes several times, but is white for under half the time.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); spawn('roach', G().player.position.clone().add(V(0, 0, -0.15)), { still: true, hp: 1e9 }); },
  play() {
    const { enemies } = G(), e = enemies.list[0];
    let white = 0, flashes = 0, was = false;
    for (let f = 0; f < 120; f++) {
      if (f % 2 === 0) bus.emit('damage_taken', { targetId: e.id, amount: 1, source: 'bubble' });
      step(1);
      const on = e.flashT > 0;
      if (on) white++;
      if (on && !was) flashes++;
      was = on;
    }
    return ok(flashes >= 5 && white / 120 < 0.5, { flashes, whiteShare: +(white / 120).toFixed(2) });
  },
});

story('readability/crowd-ring-under-a-swarmed-jelly', {
  about: 'With five bugs pressed round the jelly, a soft cool ring fades in under it so you can find yourself in the swarm; with none near, it fades away.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run, player, enemies } = G(), P = player.position, R = run.crowdRing;
    step(20);
    const alone = R.visible;
    const bugs = [0, 1, 2, 3, 4].map((k) => spawn('roach', P.clone().add(V(Math.cos(k * 1.26) * 0.07, 0, Math.sin(k * 1.26) * 0.07)), { still: true, hp: 1e9 }));
    step(40);
    const crowded = R.visible && R.material.opacity > 0.3, under = Math.hypot(R.position.x - P.x, R.position.z - P.z) < 1e-6;
    bugs.forEach((e) => enemies.kill(e, true));
    step(60);
    return ok(!alone && crowded && under && !R.visible, { alone, crowded, opacity: +R.material.opacity.toFixed(2), under, after: R.visible });
  },
});

story('readability/new-effect-pieces-start-small', {
  about: 'The first hit of a run used to flash huge white circles: a brand-new puff or splat (a pooled piece, 1 m across) was drawn for a frame at full size before its first update. A new piece now starts at size 0, and a puff or splat is sized the moment it\'s spawned, whatever size its pooled piece was left at.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { fx, player } = G(), at = player.position.clone();
    // a brand-new pooled piece: size 0 (the unit geometry is 1 m across)
    const fresh = fx.piece(fx.puffGeo, fx.puffMat), newSize = fresh.scale.x;
    fresh.removeFromParent();
    // a puff and a splat spawned on a piece left at full size: sized at once, before any update
    const spawn = (list, go) => {
      const was = list.map((x) => x.alive);
      list.forEach((x) => { x.alive = true; });
      const free = list.find((x) => x.m) || null;
      if (!free) return null;
      free.alive = false; free.m.scale.setScalar(1);
      go();
      const size = +free.m.scale.x.toFixed(4);
      list.forEach((x, i) => { x.alive = was[i]; });
      free.alive = false; free.m.visible = false;
      return size;
    };
    fx.puff(at, 0xffffff, 0.02); fx.splat(at, null, 0.02);     // (so each pool has a piece)
    const puffSize = spawn(fx.puffs, () => fx.puff(at, 0xffffff, 0.02)), splatSize = spawn(fx.splats, () => fx.splat(at, null, 0.02));
    return ok(newSize === 0 && puffSize !== null && puffSize <= 0.02 && splatSize !== null && splatSize <= 0.02, { newSize, puffSize, splatSize });
  },
});

story('readability/floor-marks-have-shapes', {
  about: 'The harmless marks left on the floor are painted shapes, not flat discs: a splash, a scorch, an ink blot, dust and drying slime each show their own cell of one sheet painted at startup (one image for all, never read back: that stalls a page on a GPU canvas), an unknown shape falls back to the splash, and a reused mark takes its new shape.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { fx, player } = G(), at = player.position.clone(), seen = {};
    for (const k of ['splash', 'scorch', 'ink', 'dust', 'slime', 'nonsense']) { fx.splat(at, 0xffffff, 0.02, k); seen[k] = fx.splats.find((s) => s.alive && s.t === 0 && !Object.values(seen).includes(s)); }
    const mats = Object.values(fx.splatMats), image = mats[0].map.image;
    const shapes = ['splash', 'scorch', 'ink', 'dust', 'slime'].map((k) => seen[k].m.material === fx.splatMats[k]);
    fx.splats.forEach((s) => { s.alive = false; });   // the next mark reuses the first free piece: the splash
    fx.splat(at, 0xffffff, 0.02, 'ink');
    const reused = fx.splats.find((s) => s.alive) === fx.splats.find((s) => s.m.material === fx.splatMats.ink && s.alive) && fx.splats.find((s) => s.alive).m.material === fx.splatMats.ink;
    return ok(shapes.every(Boolean) && mats.every((m) => m.map.image === image) && new Set(mats.map((m) => m.map.offset.x + ',' + m.map.offset.y)).size === 5
      && seen.nonsense.m.material === fx.splatMats.splash && reused, { shapes });
  },
});

story('readability/warnings-glow-from-look-css', {
  about: 'Every Warning\'s brightness boost comes from content/look.css (--warning-floor-glow for the floor shape, --warning-volume-glow for the hex volume over it), kept calmer than before (floor under 1.7, volume under 1.5) so Elite Warnings do not glare, and still boosted (over 1) so they light up a dark surface.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const floor = new TeleMaterial('#ff3a3a').uniforms.uGlow.value, volume = new VolumeMaterial('#ff3a3a').uniforms.uGlow.value;
    const want = { floor: LOOK.num('warning-floor-glow', -1), volume: LOOK.num('warning-volume-glow', -1) };
    return ok(floor === want.floor && volume === want.volume && floor > 1 && floor < 1.7 && volume > 1 && volume < 1.5, { floor, volume, want });
  },
});

story('readability/warnings-are-an-outline', {
  about: "A plain Warning is a thin outline round a nearly clear inside: the floor shows through what has filled, the line at the edge is strong and equally thin on a big circle and a small one, the line that runs out to it still says when, a Warning kept quiet has an outline to read, one faded out is gone, and the white spot an attack spares is filled in far more strongly.",
  setup() {},
  readback: true,
  play() {
    // a circle from straight above, black behind it: how much light there is along its radius (1 mm to a pixel)
    const N = 512, R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }), gl = R.getContext(), scene = new THREE.Scene(), geo = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2);
    const cam = new THREE.OrthographicCamera(-N / 2000, N / 2000, N / 2000, -N / 2000, 0.1, 5); cam.position.y = 1; cam.lookAt(0, 0, 0); R.setPixelRatio(1); R.setSize(N, N, false);
    const across = (m, r, { progress = 0.5, opacity = 1 } = {}) => {
      const o = new THREE.Mesh(geo, m); o.scale.setScalar(r); scene.add(o); m.progress = progress; m.opacity = opacity; m.uniforms.uGlow.value = 1; R.render(scene, cam); scene.remove(o); m.dispose();
      const d = new Uint8Array(N * 4); gl.readPixels(0, N / 2, N, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); const line = Array.from({ length: N / 2 }, (_, i) => d[(N / 2 + i) * 4]), mm = r * 1000;
      return { inside: Math.max(...line.slice(0, Math.floor(mm * (progress - 0.1)))), front: Math.max(...line.slice(Math.floor(mm * (progress - 0.04)), Math.ceil(mm * (progress + 0.04)))), edge: Math.max(...line.slice(Math.floor(mm * 0.94))), wide: line.slice(Math.floor(mm * 0.9)).filter((v) => v > 128).length };
    };
    try {
      const plain = () => new TeleMaterial('#ff0000'), big = across(plain(), 0.24), small = across(plain(), 0.08), quiet = across(plain(), 0.24, { opacity: 0.3 }), gone = across(plain(), 0.24, { opacity: 0 }), safe = across(safeSpot(), 0.24, { progress: 1 });
      return ok(big.inside < 60 && big.front > big.inside * 1.8 && big.edge > 220 && big.wide >= 2 && big.wide <= 6 && Math.abs(big.wide - small.wide) <= 1 && small.edge > 220 && quiet.edge > 110 && gone.edge === 0 && safe.inside > big.inside * 2.5, { big, small, quiet, gone, safe });
    } finally { geo.dispose(); R.dispose(); R.forceContextLoss(); }
  },
});

story('readability/harmless-slime-is-dull-and-your-acid-is-cool', {
  about: "Colour says whose it is: the slime a horsehair worm bursts out of never hurts, so it is a dull, drying skin (its own floor mark, hardly any colour in it), and every colour of the jelly's own acid is a cool green, away from the lime the Clog and the Firefly hurt with.",
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { fx, enemies, player } = G(), hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace);
    spawn('roach', player.position.clone().add(V(0, 0, -0.4)), { still: true });
    enemies.burst(enemies.list.at(-1), { radius: 0.05, dmg: 0 });
    const slime = fx.splats.find((s) => s.alive && s.m.material === fx.splatMats.slime), gore = ['worm-gore', 'worm-gore-puff'].map((k) => hsl(LOOK.color(k)).s);
    const acid = ['deep', 'bright', 'drop', 'drop-glow', 'spot', 'fizz', 'goo'].map((k) => +hsl(LOOK.color('acid-' + k)).h.toFixed(3));
    return ok(!!slime && gore.every((x) => x < 0.25) && acid.every((h) => h > 0.38 && h < 0.5), { slime: !!slime, gore, acid });
  },
});
