// Stories: the Morrowstrand's plants (src/coast-plants.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, fresh, ok, step, story } from './kit.js';
import { coast, r3, stand } from './coast.js';
import { spotter } from '../coast.js';
import { COAST_PLANTS, placed, settled } from '../coast-plants.js';
import { makeCoast } from '../coast-land.js';
import { Swell } from '../coast-swell.js';
import { PLAY, rng } from '../jungle-land.js';
import { Weave } from '../jungle-weave.js';
import { grow } from '../jungle-plants.js';

// f(kind's name, x, z, size) for every plant
const each = (spots, f) => { for (const [name, s] of Object.entries(spots)) for (let i = 0; i < s.length; i += 8) f(name, s[i], s[i + 2], s[i + 3]); };
// what grows on coast number `seed`, as buildCoast grows it, but with no rocks on it
const grown = (seed) => {
  const land = makeCoast(seed), swell = new Swell(land), start = { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, ways = [...land.roads, land.wayIn], random = rng(seed * 7919 + 57);
  const taken = (x, z, r) => Math.hypot(start.x - x, start.z - z) < 0.2 + r || land.sinks.some((p) => Math.hypot(p.x - x, p.z - z) < p.r * 1.2 + r), here = spotter({ land, swell, weave: new Weave(), seed, ways, taken });
  return { land, start, ways, here, spots: settled(grow(random, here, land.at, taken, { near: () => 0, add() {} }, placed(here, random)), { land, swell, here, taken }) };
};
const dry = (L, S) => L.at(S.x, S.z) > 0.065 && L.water(S.x, S.z) < 0.001 && S.black < 0.4, wet = (deep) => (L, S) => L.water(S.x, S.z) > deep, reef = (L, S) => S.black > 0.4, stone = (L, S) => Math.max(S.stone, S.black) > 0.25 && L.water(S.x, S.z) < 0.001;
const GROUND = { kelp: wet(0.07), eelgrass: wet(0.015), seapen: wet(0.02), fanworm: wet(0.015), tubestar: wet(0.02), beadlet: reef, wrackweed: reef, reefcrust: reef, marram: dry, seaoats: dry, goatsfoot: dry, holly: dry, thrift: stone, samphire: stone, glasswort: (L, S) => L.water(S.x, S.z) < 0.001 };

story('coast/every-plant-keeps-to-its-ground', {
  about: 'On six coasts every kind of plant grows, and only where it could: kelp in deep water, eelgrass and what feeds on the swell under shallow, weed and crust on the black reef, marram and its company on dry sand above the waves, thrift and samphire on stone. None stands on a trail, at the start or in sinking sand, nothing tall where an Elite fights, and hardly any by itself.',
  coast: true,
  setup() { fresh(); },
  play() {
    const maps = [1, 2, 3, 4, 5, 6].map((seed) => {
      const { land, start, ways, here, spots } = grown(seed), road = ways.flat(), n = {}, wrong = {}, bad = { road: 0, start: 0, sinks: 0, tall: 0 }, all = []; each(spots, (name, x, z) => all.push([x, z, name])); let alone = 0;
      each(spots, (name, x, z, size) => {
        n[name] = (n[name] || 0) + 1; const inPlay = Math.max(Math.abs(x), Math.abs(z)) < PLAY;
        if ((inPlay || COAST_PLANTS[name].wades) && !GROUND[name](land, here(x, z))) wrong[name] = (wrong[name] || 0) + 1;
        if (road.some(([a, b]) => Math.hypot(a - x, b - z) < 0.06)) bad.road++;
        if (Math.hypot(start.x - x, start.z - z) < 0.2) bad.start++;
        if (land.sinks.some((s) => Math.hypot(s.x - x, s.z - z) < s.r)) bad.sinks++;
        if (COAST_PLANTS[name].tall * size > 0.075 && land.tops.some((t) => Math.hypot(t.x - x, t.z - z) < 0.6)) bad.tall++;
        if (name !== 'kelp' && all.filter((p) => Math.abs(p[0] - x) < 0.16 && Math.hypot(p[0] - x, p[1] - z) < 0.16).length < 3) alone++;
      });
      return { seed, all: all.length, fewest: Object.keys(COAST_PLANTS).map((k) => [k, n[k] || 0]).sort((a, b) => a[1] - b[1])[0], wrong, ...bad, alone: r3(alone / all.length) };
    });
    return ok(Object.keys(GROUND).length === Object.keys(COAST_PLANTS).length && maps.every((m) => m.fewest[1] > 2 && !Object.keys(m.wrong).length && !m.road && !m.start && !m.sinks && !m.tall && m.alone < 0.03), { maps });
  },
});

story('coast/no-plant-in-a-rock-or-the-way', {
  about: 'On the coast that is up, with all its rocks, no plant stands on a trail, at the start, in sinking sand or in anything else that stands there.',
  coast: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const M = coast(), road = [...M.land.roads, M.land.wayIn].flat(), bad = { road: 0, taken: 0 }; let n = 0;
    for (const K of M.meadow.kinds) for (let i = 0; i < K.sorted.length; i += 8) { const x = K.sorted[i], z = K.sorted[i + 2]; n++; if (road.some(([a, b]) => Math.hypot(a - x, b - z) < 0.06)) bad.road++; if (M.taken(x, z, 0)) bad.taken++; }
    return ok(n > 900 && !bad.road && !bad.taken, { n, ...bad });
  },
});

story('coast/the-feeders-shut-and-open-again', {
  about: 'In the lagoon the sea pens, fan worms and tube anemones stand open. They shut when the jelly is by them, and when a corrupted bug is, and once it has gone they open again.',
  coast: true, readback: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { APT, gfx } = G(), M = coast(), { uJ, uJellyLight } = M.uniforms, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, cam = APT.camera;
    const feeders = M.meadow.kinds.filter((K) => ['seapen', 'fanworm', 'tubestar'].includes(K.name)), all = feeders.flatMap((K) => Array.from({ length: K.sorted.length / 8 }, (_, i) => [K.sorted[i * 8], K.sorted[i * 8 + 1], K.sorted[i * 8 + 2]]));
    const by = ([x, , z]) => all.filter((q) => Math.hypot(q[0] - x, q[2] - z) < 0.12).length, at = all.reduce((a, b) => (by(b) > by(a) ? b : a));
    stand(M.stage.start[0], M.stage.start[2]); step(5);
    // only them, against white, from beside the thickest of them: how much of the middle of the picture they cover, whatever their colour
    const scene = M.root.parent, sky = scene.background; scene.background = new THREE.Color(1, 1, 1);
    const hidden = []; M.root.traverse((o) => { if ((o.isMesh || o.isPoints) && o.visible && !feeders.some((K) => K.mesh === o)) { o.visible = false; hidden.push(o); } });
    cam.position.set(at[0] + 0.32, at[1] + 0.18, at[2]); cam.lookAt(at[0], at[1] + 0.015, at[2]); cam.updateMatrixWorld(); M.meadow.update(cam, 0, 1, 1e6); for (const K of M.meadow.kinds) if (!feeders.includes(K)) K.mesh.visible = false;
    const shot = () => { gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }, shown = feeders.map((K) => K.mesh.visible), show = (on) => feeders.forEach((K, i) => { K.mesh.visible = on && shown[i]; });
    const light = uJellyLight.value, was = uJ.value.clone(); uJellyLight.value = 0;
    show(false); const none = shot(); show(true); const cover = () => { const px = shot(); let n = 0; for (let y = h * 0.25 | 0; y < h * 0.75; y++) for (let x = w * 0.35 | 0; x < w * 0.65; x++) { const i = (y * w + x) * 4; if (Math.abs(px[i] - none[i]) + Math.abs(px[i + 1] - none[i + 1]) + Math.abs(px[i + 2] - none[i + 2]) > 40) n++; } return r3(n / (w * h * 0.15) * 100); };
    const open = cover(); uJ.value.set(at[0], at[1] + 0.05, at[2]); const jelly = cover(); uJ.value.copy(was); const again = cover();
    const { weave } = M; weave.spot(weave.fear, at[0], at[2], 0.4, 1); weave.update(1e-3); weave.texture.needsUpdate = true; const bug = cover(); weave.fear.fill(0); weave.update(1); weave.update(1e-3); weave.texture.needsUpdate = true; const after = cover();
    uJellyLight.value = light; scene.background = sky; for (const o of hidden) o.visible = true; M.meadow.key = '';
    return ok(open > 2 && jelly < open * 0.8 && bug < open * 0.8 && again > open * 0.95 && after > open * 0.95, { near: by(at), open, jelly, again, bug, after });
  },
});

story('coast/the-plants-are-a-small-share', {
  about: 'From every place, high ground and trail, looking in and out, the plants are never more than 14 draws and 80,000 triangles, before the dawn and after it; and there is always something growing in sight.',
  coast: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const M = coast(), L = M.land, seen = [], spots = [[M.stage.start[0], M.stage.start[2]], ...L.places.map((p) => [p.x * 0.8, p.z * 0.8]), ...L.tops.map((t) => [t.x, t.z]), ...L.roads.map((r) => r[r.length >> 1])];
    for (const dawn of [0, 1]) { if (dawn) for (const i of [0, 1, 2]) M.wake(i, 1); for (const [x, z] of spots) for (const out of [0, Math.PI]) { stand(x, z, Math.atan2(x, z) + out); step(8); const up = M.meadow.kinds.filter((K) => K.mesh.visible); seen.push([up.length, up.reduce((n, K) => n + K.mesh.geometry.instanceCount * K.triangles, 0), up.map((K) => `${K.name} ${K.mesh.geometry.instanceCount}x${K.triangles}`).join(', ')]); } }
    M.sleep(); const draws = Math.max(...seen.map((s) => s[0])), triangles = Math.max(...seen.map((s) => s[1])), least = Math.min(...seen.map((s) => s[0])), most = seen.find((s) => s[1] === triangles)[2];
    return ok(draws <= 14 && triangles <= 80000 && least > 0, { draws, triangles, least, most });
  },
});
