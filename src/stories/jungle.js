// Stories: the test jungle (src/jungle.js), played on jungle number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { lightOpenAir } from '../jungle-shader.js';
import { shadePicture } from '../shore-salt.js';
import { fallsOf } from '../jungle-falls.js';
import { currentOf } from '../jungle-current.js';
import { Banks } from '../jungle-bank.js';
import * as THREE from 'three';
import { G, V, asPlayer, cameraOnHills, fresh, give, ok, poolGap, record, sim, restore, spawn, startCrane, startLamp, startLoom, step, story, stub, tp, toWorld, withElement, calmScenery, softLights } from './kit.js';
import { PLAYER, bus } from '../events.js';
import { stageBugs } from '../run.js';
import { LOOK } from '../look.js';
import { juice } from '../juice.js';
import { readExperiments } from '../experiments.js';
import { FOOTING, HALF, N, cliffs, cut, lost, makeLand, noise, rng, PLAY } from '../jungle-land.js';
import { SAVE_KEY, keepRun, keptRun } from '../stages.js';
import { rimRoots } from '../jungle-rim.js';
import { buildJungle } from '../jungle.js';
import { buildMire } from '../mire.js';
import { buildShore } from '../shore.js';
import { buildCoast } from '../coast.js';
import { STAGE1 } from '../stage1.js';
import { STAGE2 } from '../stage2.js';
import { STAGE3 } from '../stage3.js';
import { STAGE4 } from '../stage4.js';
import { FEET } from '../jungle-animals.js';
import { SHARED, SKINS, closeUp, wake } from '../jungle-shader.js';
import { gritUniforms, landDetail, loadScans } from '../jungle-textures.js';
import { PLANTS, RICH, RICH_PLANTS } from '../jungle-plants.js';
import { COMPANY } from '../jungle-company.js';
import { along } from '../jungle-trails.js';
import { BEDS, ONCE } from '../ambience.js';
import { CORRUPT_LOOKS } from '../enemies.js';
import { compileEnemies } from '../content.js';
import { parse } from '../kdl.js';
import { deathHint } from '../first-run.js';
import { TeleMaterial, corruption, hills, hostile } from '../vfx.js';
import { GRADE } from '../graphics.js';

const jungle = () => G().APT.jungle;
// put the jelly at (x, z) and let the last pulses die
const stand = (x, z) => { tp(x, jungle().land.at(x, z) + 0.01, z, 0); step(5); jungle().weave.clear(); jungle().blooms.length = 0; for (const h of jungle().hearts) h.full = h.ready = 0; };
story('jungle/soft-lights-draw-no-square', softLights('jungle', 'jungle glimmers'));
story('jungle/an-effect-ring-lies-on-the-slope', {
  jungle: true, about: 'A ring that spreads from a hit (Flash Bloom, a landing) lies along the slope of a hill, and rises over the bumps, so hardly any of it is buried at full size (under 15% over a spread of places; lying level it is over 40%); one up in the air stays level.',
  setup() { fresh(); stand(1.6, 0.4); },
  play() {
    const { fx } = G(), J = jungle(), up = (y) => { fx.ring(V(x, y, z), 0xffffff, 0.3, 5); return V(0, 1, 0).applyQuaternion(fx.rings.filter((r) => r.alive).at(-1).m.quaternion); };
    let x = 0, z = 0, dx = 0, dz = 0;   // the steepest of a spread of places
    for (let a = -2; a <= 2; a += 0.25) for (let b = -2; b <= 2; b += 0.25) {
      const u = J.land.at(a + 0.3, b) - J.land.at(a - 0.3, b), v = J.land.at(a, b + 0.3) - J.land.at(a, b - 0.3);
      if (Math.hypot(u, v) > Math.hypot(dx, dz)) { x = a; z = b; dx = u; dz = v; }
    }
    fx.rings.forEach((r) => { r.alive = false; });
    const n = up(J.land.at(x, z) + 0.003), high = up(J.land.at(x, z) + 0.5);
    let under = 0, all = 0, worst = 0;   // the outer edge at full size, over a spread of places
    for (let a = -1.5; a <= 1.5; a += 0.3) for (let b = -1.5; b <= 1.5; b += 0.3) {
      fx.rings.forEach((r) => { r.alive = false; }); x = a; z = b; up(J.land.at(a, b) + 0.003);
      const r = fx.rings.find((q) => q.alive); r.t = r.life * 0.999; fx.update(1e-6);
      r.m.updateMatrixWorld(true); let low = 0;
      for (let i = 0; i < 36; i++) { const p = V(Math.cos(i * Math.PI / 18), 0, Math.sin(i * Math.PI / 18)).applyMatrix4(r.m.matrixWorld); if (p.y < J.land.at(p.x, p.z)) low++; }
      under += low; all += 36; worst = Math.max(worst, low);
    }
    fx.rings.forEach((r) => { r.alive = false; r.m.visible = false; });
    return ok(under / all < 0.15 && n.y < 0.99 && n.x * dx + n.z * dz < 0 && high.y > 0.9999, { tilt: n.toArray(), slope: [dx, dz], high: high.y, under: under / all, worst });
  },
});
const glow = (x, z) => { const W = jungle().weave; return W.read(W.glow, x, z); };

story('acts/the-jungle-is-off-unless-asked', {
  about: 'Act 1 is the apartment: the test jungle is grown only when the address asks for it.',
  setup() { fresh(); },
  play() {
    const off = readExperiments('').jungle, on = readExperiments('?jungle=1').jungle, odd = readExperiments('?jungle=x').jungle;
    return ok(off === null && on === 1 && odd === null && !jungle() && !G().run.stage.test && !corruption.on, { off, on, odd });
  },
});

// the output pass's grade as drawn: its split tone and grain, and whether the grain moved from one frame to the next
const drawnGrade = () => {
  const { gfx, GAME } = G(); GAME.render();
  const u = gfx.composer.passes.at(-1).material.uniforms, seed = u.grainSeed.value; GAME.render();
  return { split: u.split.value, grain: u.grain.value, moves: u.grainSeed.value !== seed, dof: !!gfx.dof, far: GRADE.far };
};

story('acts/the-jungle-grade-stays-in-the-jungle', {
  about: 'Act 1\'s apartment keeps its own grade: no split tone, no grain, and High\'s focus blur from the jelly back as before (jungle/grade-is-its-own).',
  setup() { fresh({ elites: false }); },
  async play() {
    const { gfx } = G(), was = gfx.choice;
    try {
      gfx.setQuality('medium'); await gfx.ready;
      const got = drawnGrade();
      return ok(!jungle() && got.split === 0 && got.grain === 0 && got.far === 0, got);
    } finally { gfx.setQuality(was); await gfx.ready; }
  },
});

story('jungle/grade-is-its-own', {
  about: 'The jungle draws with a film\'s look on Medium and High: darks lean teal-blue and glows warm, a fine grain (a few percent) moves each frame, and only High softens what lies past --dof-far-jungle m beyond the jelly (sharp round every bug and Warning); Medium draws no blur.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  async play() {
    const { gfx } = G(), was = gfx.choice;
    try {
      gfx.setQuality('medium'); await gfx.ready;
      const got = { ...drawnGrade(), cool: GRADE.shadow.b > GRADE.shadow.r, warm: GRADE.highlight.r > GRADE.highlight.b };
      return ok(got.split > 0 && got.grain > 0 && got.grain <= 0.04 && got.moves && got.cool && got.warm && !got.dof && got.far >= 2.5, got);
    } finally { gfx.setQuality(was); await gfx.ready; }
  },
});

for (const land of ['jungle', 'mire', 'shore', 'coast']) story(land + '/drifts-and-ledges', {
  about: 'Small pieces gather in patches. The banks have one batch of buried ledges that cannot block a path.',
  [land]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const M = jungle(), rocks = M.root.children.filter(o => o.name === 'broken ledges'), ledge = rocks[0];
    if (rocks.length !== 1 || !ledge.userData.noCollide) return ok(false, { count: rocks.length });
    const p = ledge.geometry.attributes.position, ink = M.uniforms.uPaint.value.image, a = ink.getContext('2d').getImageData(0, 0, ink.width, ink.height).data;
    const pale = land === 'shore' || land === 'coast';   // nothing is painted there: it would read as a stain.
    let covered = 0, peak = -Infinity, buried = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] < 200) covered++;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) - M.land.at(p.getX(i), p.getZ(i));
      peak = Math.max(peak, y); if (y < 0) buried++;
    }
    const fraction = 4 * covered / a.length;
    return ok((pale ? !covered : fraction > 0.015 && fraction < 0.35) && p.count > 0 && p.count / 3 < 3700 && buried > p.count / 4 && peak < 0.055, { fraction, peak, buried, triangles: p.count / 3 });
  },
});

story('jungle/deep-darks-on-every-tier', {
  about: 'The jungle\'s contrast is in the tone mapping every quality level draws with: dark greys come out darker, middle greys brighter, white stays white, and no two change places (--grade-darks-jungle, --grade-mids-jungle).',
  jungle: true, readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const R = G().APT.renderer, was = R.getRenderTarget(), target = new THREE.WebGLRenderTarget(5, 1);
    const scene = new THREE.Scene(), plane = new THREE.PlaneGeometry(2, 2), pixels = new Uint8Array(20), greys = [0.01, 0.03, 0.1, 0.3, 50];
    // three's own tone curve for a grey, stored as its square root so that the darks fill more than a step or two of a byte
    const plain = greys.map((v) => { const x = v / 0.6; return 255 * Math.sqrt(Math.min(1, (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081))); });
    const mat = new THREE.ShaderMaterial({
      uniforms: { greys: { value: greys }, toneMappingExposure: { value: 1 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `#include <common>
        uniform float greys[5];
        #include <tonemapping_pars_fragment>
        void main() { gl_FragColor = vec4(sqrt(ACESFilmicToneMapping(vec3(greys[int(gl_FragCoord.x)]))), 1.0); }`,
    });
    scene.add(new THREE.Mesh(plane, mat));
    try {
      R.setRenderTarget(target); R.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); R.readRenderTargetPixels(target, 0, 0, 5, 1, pixels);
      const got = greys.map((_, i) => pixels[i * 4 + 1]);
      return ok(got.every((n, i) => !i || n > got[i - 1]) && got[0] < plain[0] * 0.9 && got[1] < plain[1] && got[3] > plain[3] * 1.05 && got[4] >= 253, { got, plain: plain.map(Math.round) });
    } finally { R.setRenderTarget(was); target.dispose(); mat.dispose(); plane.dispose(); }
  },
});

story('jungle/moonlight-has-a-bearing', {
  about: 'In one frame the air is cooler and brighter toward the moon, with a gradual transition across the view.',
  jungle: true, readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const R = G().APT.renderer, was = R.getRenderTarget(), target = new THREE.WebGLRenderTarget(5, 1);
    const scene = new THREE.Scene(), plane = new THREE.PlaneGeometry(2, 2), pixels = new Uint8Array(20);
    const mat = new THREE.ShaderMaterial({
      uniforms: jungle().uniforms,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `#include <common>
        ${SHARED}
        void main() {
          float x = (gl_FragCoord.x - 2.5) * 0.5;
          vec2 d = uForestWay * x + vec2(-uForestWay.y, uForestWay.x) * sqrt(max(0.0, 1.0 - x * x));
          gl_FragColor = vec4(forestAir(vec3(d.x, 0.0, d.y)), 1.0);
        }`,
    });
    scene.add(new THREE.Mesh(plane, mat));
    try {
      R.setRenderTarget(target); R.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); R.readRenderTargetPixels(target, 0, 0, 5, 1, pixels);
      const blue = [2, 6, 10, 14, 18].map(i => pixels[i]);
      return ok(blue.every((n, i) => !i || n > blue[i - 1]) && blue[4] > blue[0] * 2, { blue });
    } finally { R.setRenderTarget(was); target.dispose(); mat.dispose(); plane.dispose(); }
  },
});

story('jungle/moonlit-haze-follows-the-view', {
  about: 'Turning towards the moon brightens the air for the land and the bugs together. Turning back restores the same shade.',
  jungle: true,
  setup() { fresh({ elites: false }); step(1); },   // (a step: out of the Hollow, if the story before fought in it)
  play() {
    const J = jungle(), { uMoonDir, uHaze } = J.uniforms, fog = G().APT.scene.fog.color;
    const eye = new THREE.PerspectiveCamera(), moon = uMoonDir.value, saved = uHaze.value.clone(), old = fog.clone();
    const face = sign => {
      eye.lookAt(sign * moon.x, -0.5, sign * moon.z); eye.updateMatrixWorld();
      J.lightHaze(eye);
      return { blue: uHaze.value.b, shared: fog.equals(uHaze.value) };
    };
    try {
      const shade = face(-1), lit = face(1), back = face(-1);
      return ok(lit.blue > shade.blue * 2 && shade.blue === back.blue && shade.shared && lit.shared && back.shared, { shade, lit, back });
    } finally { uHaze.value.copy(saved); fog.copy(old); }
  },
});

for (const land of ['mire', 'shore', 'coast']) story(land + '/moonlit-haze-follows-the-view', {
  about: 'Leaves and actors share the horizon light as the camera turns. The sky keeps its own base colour.',
  [land]: true,
  setup() { fresh({ elites: false }); },
  play() {
    const J = jungle(), u = J.uniforms, fog = J.scene.fog.color, eye = new THREE.PerspectiveCamera();
    const dir = u.uSunWay?.value || u.uMoonDir.value, air = u.uViewHaze.value;
    const base = u.uHaze.value.clone(), old = fog.clone(), saved = air.clone();
    const face = sign => {
      eye.lookAt(sign * dir.x, -0.3, sign * (dir.z ?? dir.y)); eye.updateMatrixWorld();
      lightOpenAir(J, eye);
      return { red: air.r, shared: fog.equals(air) };
    };
    try {
      const shade = face(-1), lit = face(1), back = face(-1);
      return ok(lit.red > shade.red && shade.red === back.red && shade.shared && lit.shared && back.shared && base.equals(u.uHaze.value), { shade, lit, back });
    } finally { air.copy(saved); fog.copy(old); }
  },
});

for (const land of ['mire', 'shore', 'coast']) story(land + '/grade-fits-the-land', {
  about: 'The land draws its own colours and a fine grain on Medium, without turning on focus blur.',
  [land]: true,
  setup() { fresh({ elites: false }); },
  async play() {
    const { gfx } = G(), was = gfx.choice;
    try {
      gfx.setQuality('medium'); await gfx.ready;
      const got = drawnGrade(), tint = part => new THREE.Color(LOOK.color('grade-' + part + '-' + land, '#ffffff'));
      return ok(got.split > 0 && got.grain > 0 && got.grain <= 0.02 && got.moves && !got.dof &&
        GRADE.shadow.equals(tint('shadow')) && GRADE.highlight.equals(tint('highlight')), got);
    } finally { gfx.setQuality(was); await gfx.ready; }
  },
});

story('jungle/every-hill-can-be-walked', {
  about: 'Twelve jungles from twelve seeds: each has real hills, and every open square of each can be reached on foot without a jump, over ground broad enough for a crowd of bugs and gentler than the steepest the jelly can climb.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 12 }, (_, i) => { const L = makeLand(100 + i); return { shut: lost(L.H).length + cut(L.H).length, tall: +(L.high - L.low).toFixed(2) }; });
    const J = jungle(), shut = lost(J.land.H, J.solid).length + cut(J.land.H, J.solid).length;
    return ok(shut === 0 && FOOTING < G().player.cfg.maxSlope && maps.every((m) => m.shut === 0 && m.tall > 0.6) && new Set(maps.map((m) => m.tall)).size > 6, { shut, maps });
  },
});

story('jungle/cliffs-are-too-tall-to-jump', {
  about: 'Every jungle has metres of cliff. Swimming and jumping at the foot of five of them never gets the jelly to the top, though each top can be reached on foot (every-hill-can-be-walked).',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { player } = G(), J = jungle(), { at } = J.land, long = Array.from({ length: 8 }, (_, i) => +cliffs(makeLand(200 + i).H).toFixed(1)), tried = [];
    for (let x = -2.8; x <= 2.8 && tried.length < 5; x += 0.1) for (let z = -2.8; z <= 2.8 && tried.length < 5; z += 0.1) {
      const a = at(x + 0.05, z) - at(x - 0.05, z), b = at(x, z + 0.05) - at(x, z - 0.05), l = Math.hypot(a, b), ux = a / l, uz = b / l;
      const foot = [x - ux * 0.2, z - uz * 0.2], rise = at(x + ux * 0.12, z + uz * 0.12) - at(...foot);
      if (l < 0.28 || rise < 0.36 || J.taken(...foot, 0.1) || tried.some((t) => Math.hypot(t.x - x, t.z - z) < 0.7)) continue;
      tp(foot[0], at(...foot) + 0.01, foot[1], Math.atan2(-ux, -uz)); step(5);
      let top = -9; const top0 = at(...foot);
      sim(0.4, ['KeyW']); for (let i = 0; i < 4; i++) { sim(0.05, ['KeyW'], 1); for (let k = 0; k < 12; k++) { sim(0.05, ['KeyW']); if (player.grounded) top = Math.max(top, player.position.y - top0); } }
      tried.push({ x: +x.toFixed(1), z: +z.toFixed(1), rise: +rise.toFixed(2), got: +top.toFixed(2) });
    }
    return ok(long.every((m) => m > 5) && tried.length === 5 && tried.every((t) => t.got < t.rise - 0.07), { long, tried });
  },
});

story('jungle/steep-ground-stops-the-jelly', {
  about: 'Swum and jumped at from every side, head-on and at a slant, no ground past the limit lifts the jelly: it slides along the foot of it, or back down if it lands there. Gentler ground is swum up as ever.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { player } = G(), J = jungle(), { at } = J.land, max = player.cfg.maxSlope, steep = (x, z) => Math.hypot(at(x + 0.03, z) - at(x - 0.03, z), at(x, z + 0.03) - at(x, z - 0.03)) / 0.06;
    const tried = [], all = [];
    for (let x = -2.9; x <= 2.9; x += 0.1) for (let z = -2.9; z <= 2.9; z += 0.1) {
      const a = at(x + 0.05, z) - at(x - 0.05, z), b = at(x, z + 0.05) - at(x, z - 0.05), l = Math.hypot(a, b), ux = a / l, uz = b / l, foot = [x - ux * 0.2, z - uz * 0.2];
      if (l > 0.14 && at(x + ux * 0.12, z + uz * 0.12) - at(...foot) > 0.26 && !J.taken(...foot, 0.1) && all.every((t) => Math.hypot(t.x - x, t.z - z) > 0.5)) all.push({ x, z, foot, face: Math.atan2(-ux, -uz) });
    }
    for (const [i, t] of all.slice(0, 18).entries()) {
      tp(t.foot[0], at(...t.foot) + 0.01, t.foot[1], t.face + [0, 0.7, -0.7][i % 3]); step(5);
      let up = 0;
      for (let k = 0; k < 150; k++) {
        const p = player.position, y = p.y, stood = player.grounded;
        sim(1 / 60, ['KeyW'], i % 2 && k % 25 === 0 ? 1 : 0);
        if (stood && player.grounded && p.y > y && steep(p.x, p.z) > max * 1.1) up += p.y - y;
      }
      tried.push({ x: +t.x.toFixed(1), z: +t.z.toFixed(1), up: +up.toFixed(3) });
    }
    // a gentle hill, straight up
    let hill = null;
    for (let x = -2; x <= 2 && !hill; x += 0.1) for (let z = -2; z <= 2 && !hill; z += 0.1) {
      const a = at(x + 0.05, z) - at(x - 0.05, z), b = at(x, z + 0.05) - at(x, z - 0.05), l = Math.hypot(a, b);
      if (l > 0.035 && l < 0.06 && at(x + a / l * 0.3, z + b / l * 0.3) - at(x, z) > 0.1 && [0, 0.1, 0.2, 0.3].every((d) => { const X = x + a / l * d, Z = z + b / l * d; return steep(X, Z) < 0.65 && !J.taken(X, Z, 0.08); })) hill = { x, z, face: Math.atan2(-a, -b) };
    }
    tp(hill.x, at(hill.x, hill.z) + 0.01, hill.z, hill.face); step(5);
    const y0 = player.position.y; sim(0.7, ['KeyW']);
    const climbed = +(player.position.y - y0).toFixed(3);
    return ok(tried.length >= 12 && tried.every((t) => t.up < 0.03) && climbed > 0.05, { tried, climbed, hill });
  },
});

story('jungle/nothing-sticks-to-a-cliff', {
  about: 'Dropped on sixty steep faces, let go or pushing uphill, the jelly slides down to ground it can stand on every time, within three seconds.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { player } = G(), J = jungle(), { at, slope } = J.land, max = player.cfg.maxSlope, all = [], held = [];
    for (let x = -3.3; x <= 3.3; x += 0.07) for (let z = -3.3; z <= 3.3; z += 0.07) if (slope(x, z) > max * 1.2 && !J.taken(x, z, 0.08)) all.push([x, z]);
    let slowest = 0;
    for (let i = 0; i < 60; i++) {
      const [x, z] = all[Math.floor(i * all.length / 60)];
      tp(x, at(x, z) + 0.03, z, Math.atan2(at(x - 0.03, z) - at(x + 0.03, z), at(x, z - 0.03) - at(x, z + 0.03)));
      let n = 0;
      for (; n < 180; n++) { sim(1 / 60, i % 2 ? ['KeyW'] : []); if (player.grounded && slope(player.position.x, player.position.z) <= max) break; }
      slowest = Math.max(slowest, n);
      if (n === 180) held.push([+x.toFixed(2), +z.toFixed(2)]);
    }
    return ok(all.length > 300 && !held.length, { steep: all.length, held, slowest });
  },
});

story('jungle/nothing-flickers-in-the-leaves', {
  about: 'With no bugs about, the jelly at rest and the Glimmers, Skeins, spores and small animals hidden (their eyes shine), nothing in the jungle flashes: away from the jelly, no speck of the picture jumps to near white from one of eight frames to the next (a Lantern swelling slowly may get there).',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); const J = jungle(), s = J.spots.tripling; let k = 0; while (Math.hypot(s[k], s[k + 2]) < 1.3 || Math.max(Math.abs(s[k]), Math.abs(s[k + 2])) > 2.6 || J.land.shore(s[k], s[k + 2]) < 1 || J.pools.some((q) => Math.hypot(q.x - s[k], q.z - s[k + 2]) < 1.2) || J.land.tops.some((q) => Math.hypot(q.x - s[k], q.z - s[k + 2]) < 2)) k += 8; stand(s[k], s[k + 2]); step(360); jungle().elder.beat = 0; step(190); J.weave.clear(); J.weave.pulse = () => {}; },   // (clear of the Elderbell, the Elites and open water, which are meant to shine, between two of its beats, and with no pulse running down a thread: a Lantern opening sends one)
  play() {
    const { gfx, batcher } = G(), gl = gfx.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), flashes = [];
    const lights = [...['glimmers', 'jungle air', 'skein'].map((n) => jungle().root.getObjectByName(n)), ...jungle().animals.herds.map((h) => h.mesh)], frames = [];
    try { for (let i = 0; i < 8; i++) {
      step(17); for (const l of lights) l.visible = false; batcher.sync(); gfx.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const seen = new Float32Array(Math.ceil(w / 4) * Math.ceil(h / 4)); let o = 0; frames.push(seen);
      for (let y = 0; y < h - 4; y += 4) for (let x = 0; x < w - 4; x += 4, o++) {
        if (Math.hypot(x - w / 2, y - h / 2) < h * 0.16) continue;   // (the jelly)
        let sum = 0;
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const k = ((y + b) * w + x + a) * 4; sum += px[k] + px[k + 1] + px[k + 2]; }
        seen[o] = sum / 48;
      }
    } } finally { for (const l of lights) l.visible = true; delete jungle().weave.pulse; }
    frames.forEach((f, i) => { const beside = frames[i ? i - 1 : 1]; let n = 0; f.forEach((v, k) => { if (v > 185 && beside[k] < 150) n++; }); flashes.push(n); });
    return ok(flashes.every((n) => n < 3), { flashes, w, h });
  },
});

story('jungle/worn-trails-can-be-followed', {
  about: 'At least ten worn trails cross the jungle, some hardly used and some busy. Each can be walked from end to end without a jump, one of them climbs, and next to nothing grows on them.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const J = jungle(), { at } = J.land, T = J.trails.map(({ line, wide }) => {
      let steep = 0, low = 9, high = -9, long = 0, was = null;
      along(line, 0.05, (x, z) => { const y = at(x, z); if (was !== null) steep = Math.max(steep, Math.abs(y - was) / 0.05); was = y; low = Math.min(low, y); high = Math.max(high, y); long += 0.05; });
      return { wide, long: +long.toFixed(1), steep: +steep.toFixed(2), climbs: +(high - low).toFixed(2) };
    });
    let on = 0, all = 0;
    for (const s of Object.values(J.spots)) for (let i = 0; i < s.length; i += 8) { all++; if (J.here(s[i], s[i + 2]).worn > 0.9) on++; }
    return ok(T.length >= 10 && new Set(T.map((t) => t.wide)).size > 2 && T.every((t) => t.steep < 1) && T.some((t) => t.climbs > 0.5) && on < all * 0.01, { T, on, all });
  },
});

// swim along a line of points, never jumping: how near the end it got
const follow = (line, seconds) => {
  const { player, tpc, input } = G(), P = player.position, far = (i) => Math.hypot(line[i][0] - P.x, line[i][1] - P.z), last = line.length - 1;
  let i = 0;
  input.keys = new Set(['KeyW']);
  step(seconds * 60, () => { while (i < last && far(i) < 0.12) i++; tpc.yaw = Math.atan2(P.x - line[i][0], P.z - line[i][1]); return i === last && far(i) < 0.12; });
  input.keys = new Set();
  return far(last);
};

story('jungle/an-elite-on-each-of-three-high-grounds', {
  about: 'Every jungle has three Elite grounds in three of its corners at varied, terrain-informed elevations (at least two tiers and at most one highland), level in the middle for combat, with an Elite on each. The Elderbell stands in the middle, and the terrain-aware road out to each can be swum from end to end without a jump.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { run, player } = G(), J = jungle(), { at, tops, roads } = J.land;
    const maps = Array.from({ length: 8 }, (_, i) => { const L = makeLand(300 + i), mid = L.at(0, 0); return L.tops.map((t) => { let off = 0; for (let a = -0.6; a <= 0.6; a += 0.1) for (let b = -0.6; b <= 0.6; b += 0.1) if (Math.hypot(a, b) < 0.6) off = Math.max(off, Math.abs(L.at(t.x + a, t.z + b) - t.y)); return { up: +(t.y - mid).toFixed(2), tier: t.tier, off: +off.toFixed(3), corner: `${t.sx},${t.sz}` }; }); });
    const elites = run.elites.list.map((e) => ({ kind: e.kind, off: Math.min(...tops.map((t) => Math.hypot(t.x - e.base.x, t.z - e.base.z, t.y - e.base.y))) }));
    run.elites.start([]);   // (they'd knock it off the road)
    const got = roads.map((r) => { tp(r[10][0], at(r[10][0], r[10][1]) + 0.01, r[10][1]); step(5); return +follow(r.slice(10), 30).toFixed(2); });
    const varied = (m) => new Set(m.map((t) => t.corner)).size === 3 && new Set(m.map((t) => t.tier)).size >= 2 && m.filter((t) => t.tier === 'high').length <= 1 && Math.max(...m.map((t) => t.up)) - Math.min(...m.map((t) => t.up)) > 0.12 && m.every((t) => t.off < 0.08);
    return ok(maps.every(varied) && elites.length === 3 && new Set(elites.map((e) => e.kind)).size === 3 && elites.every((e) => e.off < 0.02) && got.every((d) => d < 0.13) && Math.abs(player.position.y - tops[2].y) < 0.12, { maps, elites, got });
  },
});

story('jungle/a-beaten-elite-frees-its-root', {
  about: "Each Elite poisons the root of the Elderbell that ends at its high ground. Beaten, that root heals and the bell burns brighter; the other two stay sick.",
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { run } = G(), J = jungle(), E = J.elder;
    step(180);
    const sick = [...E.heal], dim = E.bloom, e = run.elites.list[1], i = J.stage.elites.findIndex((s) => s.kind === e.kind), at = J.land.roads[i][80], fear = J.weave.read(J.weave.fear, ...at);
    e.hp = 0; e.dead = true; step(60 * 4);
    const after = [...E.heal], left = J.weave.read(J.weave.fear, ...at);
    return ok(sick.every((h) => h === 0) && dim < 0.1 && fear > 0.2 && left < fear / 2 && after.every((h, k) => h === (k === i ? 1 : 0)) && E.bloom > 0.25 && E.beats > 0, { sick, after, dim, bright: E.bloom, fear, left });
  },
});

story('jungle/the-elderbell-is-soft-and-there', {
  about: 'The jelly springs off the Elderbell: up from its crown, out from its side, gently back down from underneath, and never through it. Light runs over the bell from the place and out along the roots. Under it, and over its roots, the jelly swims freely.',
  jungle: true,
  setup() { fresh({ bubbles: false }); step(180); },
  play() {
    const { player } = G(), J = jungle(), E = J.elder, P = player.position, v = player.velocity, top = E.y + 0.48, out = {};
    // dropped on its crown
    let low = Infinity, up = 0; const beats = E.beats;
    E.beat = 2.5; tp(0.05, top + 0.15, 0.03, 0); for (let i = 0; i < 60; i++) { step(1); low = Math.min(low, P.y); up = Math.max(up, v.y); }
    out.top = { low: +(low - top).toFixed(3), up: +up.toFixed(2), beat: E.beats > beats };
    // thrown at its side, in the air
    let near = Infinity, back = 0;
    tp(0.52, E.y + 0.3, 0, 0); for (let i = 0; i < 40; i++) { if (!i) { P.y = E.y + 0.24; player.grounded = false; v.set(-0.9, 0.35, 0); } step(1); if (P.y > E.y + 0.2) near = Math.min(near, P.x); back = Math.max(back, v.x); }
    out.side = { near: +near.toFixed(3), back: +back.toFixed(2) };
    // from underneath, off its feet
    let high = 0; const a = Math.atan2(J.land.roads[0][20][1], J.land.roads[0][20][0]) + 1;
    tp(Math.cos(a) * 0.32, E.y + 0.01, Math.sin(a) * 0.32, 0); step(5); for (let i = 0; i < 60; i++) { if (!i) { player.bounce(P.y, 0.3); v.y = 0.95; } step(1);   // (higher than a plain jump)
      high = Math.max(high, P.y + player.cfg.height); }
    out.under = { high: +(high - E.y).toFixed(3), out: +Math.hypot(P.x, P.z).toFixed(2) };
    // and straight over a root
    const n = E.touched, r = J.land.roads[0], [x, z] = r[24], [bx, bz] = r[28], l = Math.hypot(bx - x, bz - z), dx = -(bz - z) / l, dz = (bx - x) / l;
    tp(x - dx * 0.15, J.land.at(x - dx * 0.15, z - dz * 0.15) + 0.01, z - dz * 0.15, 0); let over = 0;
    for (let i = 0; i < 60; i++) { v.x = dx * 0.4; v.z = dz * 0.4; step(1); over = Math.max(over, (P.x - x) * dx + (P.z - z) * dz); }
    out.over = +over.toFixed(2);
    return ok(n >= 3 && E.touched === n && out.top.low > -0.03 && out.top.up > 0.4 && out.top.beat && near > 0.33 && back > 0.3 && out.under.high < 0.44 && out.under.high > 0.2 && over > 0.08, { ...out, touched: n });
  },
});

story('jungle/its-roots-lie-on-the-land', {
  about: 'On any map no root of the Elderbell cuts through the ground or hangs over it: the top of it is always out, its foot always in, all the way to the high ground, where it goes under. No river water stands out past its banks or the edge of a cliff.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), { at } = J.land, g = J.root.getObjectByName("the Elderbell's roots").geometry.attributes;
    let hung = 0, sunk = 0, n = 0;
    for (let k = 0; k + 11 <= g.position.count; k++) {
      if (g.aWay.getZ(k) !== 0 || g.aOwn.getY(k) < 0.013 || g.aWay.getX(k) < 0.8) continue;   // (a ring of the main root, past its foot)
      let hi = -9, lo = 9; for (let j = 0; j < 7 && g.aOwn.getX(k + j) === g.aOwn.getX(k); j++) { const h = g.position.getY(k + j) - at(g.position.getX(k + j), g.position.getZ(k + j)); hi = Math.max(hi, h); lo = Math.min(lo, h); }
      n++; if (hi < 0.002) sunk++; if (lo > 0.02) hung++;
    }
    const w = J.root.getObjectByName('jungle river').geometry.attributes; let out = 0;
    for (let k = 0; k < w.position.count; k++) if (w.aFlow.getZ(k) < 0.75 && w.aWater.getX(k) > 0.03 && Math.max(Math.abs(w.position.getX(k)), Math.abs(w.position.getZ(k))) < 3.4 && w.position.getY(k) - at(w.position.getX(k), w.position.getZ(k)) > 0.25) out++;
    return ok(n > 100 && sunk < n * 0.02 && hung < n * 0.05 && out === 0, { rings: n, sunk, hung, out });
  },
});

story('jungle/a-river-runs-through-it', {
  about: 'One river crosses every jungle from wall to wall. It never runs uphill, it falls at least once in the open where the ground drops away, it has deep pools and shallows between, and its water stands inside its banks.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const maps = Array.from({ length: 10 }, (_, i) => {
      const L = makeLand(400 + i), R = L.river, open = R.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < 3.4), wall = (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > 4;
      let up = 0, fall = 0, drop = 0;
      R.forEach((p, k) => { if (k) up = Math.max(up, p.y - R[k - 1].y); });
      open.forEach((p, k) => { if (k && p.fall > 1) { drop += open[k - 1].y - p.y; fall = Math.max(fall, drop); } else drop = 0; });
      const deep = open.map((p) => L.water(p.x, p.z));
      return { up, fall: +fall.toFixed(2), long: +R[R.length - 1].s.toFixed(1), walls: wall(R[0]) && wall(R[R.length - 1]), deep: +Math.max(...deep).toFixed(3), dry: deep.filter((d) => d < 0.008).length / deep.length };
    });
    return ok(maps.every((m) => m.up <= 0 && m.fall > 0.18 && m.long > 6 && m.walls && m.deep > 0.07 && m.dry < 0.06), { maps });
  },
});

story('jungle/the-river-flows-round-its-edges', {
  about: 'On every map the river\'s water goes the way its bed makes it: none runs through a bank, it is quicker in the narrows than in the pools and on the outside of a bend than on the inside, it curls back beside the foot of a fall, it parts round a stone and is slack behind it, and the foam of a fall thins as it drifts off.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, maps = Array.from({ length: 6 }, (_, n) => {
      const L = n ? makeLand(500 + n) : jungle().land, R = L.river, falls = fallsOf(R), half = R.map((p) => p.half), at = (C, i, off) => C.at(i, off), C = currentOf(R, { wide: half.map((h) => h + 0.05), half, falls });
      const level = R.map((p, i) => i).filter((i) => i > 12 && i < R.length - 12 && falls.every((f) => i < f.i - 8 || i > f.e + 22) && R[i].fall < 0.2), wide = level.slice().sort((a, b) => half[a] - half[b]), few = Math.ceil(level.length / 5), mid = (i) => Math.max(...[-0.4, 0, 0.4].map((u) => at(C, i, u * half[i]).along));
      const ashore = level.filter((_, k) => k % 6 === 0).flatMap((i) => [-0.9, -0.5, 0, 0.5, 0.9].map((u) => { let r = i, off = u * half[i], out = 0; for (let t = 0; t < 60 && r > 1 && r < R.length - 2; t++) { const q = at(C, r, off); r += q.along * 0.05 / 0.035; off += q.aside * 0.05; out = Math.max(out, Math.abs(off) - half[Math.round(Math.max(0, Math.min(R.length - 1, r)))]); } return out; })).filter((o) => o > 0.03).length, bends = level.filter((i) => Math.abs(C.row(i).turn) > 0.25), out = bends.map((i) => { const d = -Math.sign(C.row(i).turn) * 0.6 * half[i]; return at(C, i, d).along - at(C, i, -d).along; });
      const f = falls.slice().sort((a, b) => b.pool - a.pool)[0], below = (m) => Math.min(R.length - 1, f.e + Math.round(m / 0.035)), back = Math.min(...[0.1, 0.15, 0.2, 0.25].flatMap((m) => [-0.8, 0.8].map((u) => at(C, below(m), u * half[below(m)]).along)));
      const k = wide[wide.length >> 1], S = currentOf(R, { wide: half.map((h) => h + 0.05), half, falls, stones: [{ s: R[k].s, off: 0, r: 0.04 }] });
      return { ashore, narrow: mean(wide.slice(0, few).map(mid)), pool: mean(wide.slice(-few).map(mid)), bends: out.length, bend: out.length ? mean(out) : 0, back, foam: [at(C, below(0.1), 0).foam, at(C, below(0.9), 0).foam], free: at(C, k, 0).along, stone: at(S, k, 0).along, lee: at(S, k + 3, 0).along, beside: at(S, k, 0.055).along / at(C, k, 0.055).along };
    });
    return ok(jungle().root.getObjectByName('jungle river').material.uniforms.uCurrent.value.image.data.some((v) => v) && maps.every((m) => m.ashore === 0 && m.narrow > m.pool * 1.15 && (!m.bends || m.bend > 0.02) && maps.some((q) => q.bends) && m.back < -0.02 && m.foam[0] > 0.6 && m.foam[1] < m.foam[0] * 0.75 && m.stone < m.free * 0.3 && m.lee < m.free * 0.6 && m.beside > 1.1), { maps: maps.map((m) => JSON.stringify(m, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v))) });
  },
});

story('jungle/the-river-has-real-banks', {
  about: 'On every map the river lies down in its bed between banks it made itself: turf hanging over a hollow where it cuts into the outside of a bend, and gravel sloping into it on the inside. The jelly and the bugs can still get in and out of it: nothing is shut off, and no bank is steeper than the jelly can climb.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const J = jungle(), maps = Array.from({ length: 8 }, (_, i) => {
      const L = makeLand(500 + i), B = new Banks(L, i); let n = 0, hollow = 0, gravel = 0, bend = [0, 0], held = 0, steep = 0;
      for (const p of L.river) if (p.run) for (const s of [0, 1]) {
        const c = B.hollow(p, s), a = L.river[p.i - 9], b = L.river[p.i + 9], turn = a && b ? Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz) * (s ? -1 : 1) : 0;
        n++; if (c > 0.6) hollow++; if (p.cut[s] < 0.4) gravel++; if (p.top[s] > 0.005) held++;
        if (turn > 0.5) { bend[0] += p.cut[s]; bend[1]++; }
        if (L.slope(...B.beside(p, s, 0.03), 0.03) > 1.19) steep++;
      }
      return { hollow: hollow / n, gravel: gravel / n, outside: bend[0] / bend[1], held: held / n, steep: steep / n, shut: lost(L.H).length };
    });
    // the finer strip is drawn where the ground's own squares were left out, no higher or lower than what is stood on by more than a hand
    let far = 0; for (const p of J.land.river) if (p.run) for (const s of [0, 1]) for (const off of [0.03, 0.06, 0.09]) { const [x, z] = J.banks.beside(p, s, off); far = Math.max(far, Math.abs(J.banks.height(x, z) - J.land.at(x, z))); }
    return ok(maps.every((m) => m.hollow > 0.15 && m.gravel > 0.25 && !(m.outside < 0.6) && m.held === 1 && m.steep < 0.06 && !m.shut) && far < 0.03, { far, maps });
  },
});

story('jungle/mossback-at-a-drop', {
  about: "A Mossback turns away from a drop even with level ground beyond it. A foot over the brink cannot pull the shell down the wall, and is drawn in onto the ground under the shell, not into the air over it. A foot that is down never slides there: as the body climbs away from it over the top of a bank, it steps.",
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const A = Object.create(jungle().animals);
    A.land = { at: (x, z) => z > 0 && z < 0.12 ? -0.25 : 0 };
    const a = { ...A.byName.mossback.list[0], walk: new Float32Array(16), feet: null, stands: false,
      x: 0, y: 0, z: -0.06, tx: 0, tz: 0.2, yaw: 0, size: 1, pose: 1, wait: 10, go: 0.022, turn: 0, shut: 0 };
    A.weave = { read: () => 0 };
    let nearest = -1;
    for (let i = 0; i < 300; i++) {
      A.mossback(a, 1 / 60, { x: 1, z: 1 });
      nearest = Math.max(nearest, a.z);
    }
    const turn = Math.abs(a.yaw);
    a.z = -0.005; a.yaw = 0; a.stands = false; a.pose = 1;
    A.tread(a, 1 / 60);
    const reach = Math.max(...[1, 5, 9, 13].map(i => Math.abs(a.walk[i])));
    const y = a.y;
    // Under the shell there is a step before the drop. The foot drawn in from the drop stands on the step, or right under the shell where that is too low as well.
    const step = [-0.02, 0.02, -0.25].map(high => {
      A.land.at = (x, z) => z > 0.015 ? -0.25 : z > 0.003 ? high : 0;
      Object.assign(a, { z: 0, yaw: 0, stands: false, pose: 1 }); A.tread(a, 1 / 60);
      return Math.max(...a.feet.map(f => Math.abs(f.y - A.land.at(f.x, f.z))), ...a.feet.map(f => Math.abs(f.y) - 0.035));
    });
    // A diagonal hillside is still walkable. Leave each planted foot on the ground.
    A.land.at = (x, z) => 0.46 * (x + z);
    Object.assign(a, { z: 0, tz: 0.2, tx: 0, yaw: 0, turn: 0, go: 0.022, wait: 10, stands: false });
    let gap = 0;
    for (let i = 0; i < 300; i++) {
      A.mossback(a, 1 / 60, { x: 1, z: 1 });
      for (const f of a.feet) if (!f.up) gap = Math.max(gap, Math.abs(f.y - A.land.at(f.x, f.z)));
    }
    const z = a.z;
    // Over the top of a steep bank the body climbs away from the feet still on it. They step after it, one at a time.
    A.land.at = (x, z) => Math.min(0, 1.6 * z);
    let slip = 0, down = 4, over = 0;
    for (const tread of [0, 0.25, 0.5, 0.75]) {
      Object.assign(a, { x: 0, z: -0.02, tx: 0, tz: 0.2, yaw: 0, turn: 0, go: 0.022, wait: 10, pose: 1, tread, stands: false });
      let was = null;
      for (let i = 0; i < 240; i++) {
        A.mossback(a, 1 / 60, { x: 1, z: 1 });
        const now = a.feet.map(f => ({ ...f })), floor = A.land.at(a.x, a.z);
        down = Math.min(down, now.filter(f => !f.up).length);
        now.forEach((f, k) => { if (!f.up) over = Math.max(over, Math.abs(f.y - floor)); if (was && !f.up && !was[k].up) slip = Math.max(slip, Math.hypot(f.x - was[k].x, f.z - was[k].z)); });
        was = now;
      }
    }
    return ok(slip < 1e-9 && down >= 3 && over > 0.0351 && over < 0.045 && nearest < -0.025 && turn > 1 && reach < 0.04 && Math.abs(y) < 0.01 && Math.max(...step) < 0.0005 && gap < 0.0005 && z > 0.08, { slip, down, over, nearest, turn, reach, y, step, gap, z });
  },
});

story('jungle/small-walkers-plant-their-feet', {
  about: "A Mossback walks a foot at a time: at least three are down, a foot that is down stays on its spot of ground while the body goes over it, and its feet come out past the shell, where they are seen from above. It lies to the slope, turns slowly, and draws its legs in when it shuts. A Siltling's six legs step in threes, as fast as it runs.",
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), A = J.animals; stand(0, 0.9); A.reset(0, 0.9);
    // where foot i is drawn, from the numbers the shader is given: at its rest place under the body as that is turned, and as far from there as it is told
    const { data, walk } = A.byName.mossback, drawn = (a) => { for (let o = 0; o < data.array.length; o += 8) if (data.array[o] === Math.fround(a.x) && data.array[o + 2] === Math.fround(a.z)) return o; return -1; };
    const foot = (a, i) => { const [x, z] = FEET[i], o = drawn(a), t = data.array[o + 4], s = Math.sin(t), c = Math.cos(t), w = o * 2 + i * 4; return [a.x + (x * c + z * s) * a.size + walk.array[w], a.y + walk.array[w + 1], a.z + (z * c - x * s) * a.size + walk.array[w + 2]]; };
    let slip = 0, astray = 0, air = 0, sunk = 0, down = 4, steps = 0, spin = 0, slope = 0, level = 0, far = 0; const herd = A.byName.mossback.list.slice(0, 6), was = herd.map(() => null), from = herd.map((a) => [a.x, a.z]);
    step(90);
    step(60 * 8, () => {
      herd.forEach((a, n) => {
        if (a.pose < 0.999 || a.young < 1 ||   // (all the way up: a leg still 1% drawn in is drawn 0.1 to 0.4 mm off its footprint)
          Math.hypot(a.x, a.z - 0.9) > 1.9 || drawn(a) < 0) { was[n] = null; return; }
        const now = a.feet.map((f, i) => ({ at: foot(a, i), up: f.up })), b = was[n];
        down = Math.min(down, now.filter((f) => !f.up).length);
        now.forEach((f, i) => {
          const over = f.at[1] - J.land.at(f.at[0], f.at[2]);
          if (f.up) air = Math.max(air, over); else sunk = Math.max(sunk, Math.abs(over)), astray = Math.max(astray, Math.hypot(f.at[0] - a.feet[i].x, f.at[2] - a.feet[i].z));
          if (b && !f.up && !b.feet[i].up) slip = Math.max(slip, Math.hypot(...f.at.map((q, k) => q - b.feet[i].at[k])));
          if (b && f.up && !b.feet[i].up) steps++;
        });
        const s = Math.sin(a.yaw) * 0.02, c = Math.cos(a.yaw) * 0.02, even = [-1.5, 0, 1.5].every((k) => J.land.slope(a.x + s * k, a.z + c * k) < 0.5); if (even) level++; if (even) slope = Math.max(slope, Math.abs(a.walk[3] - Math.atan2(J.land.at(a.x + s, a.z + c) - J.land.at(a.x - s, a.z - c), 0.04)));
        if (b) spin = Math.max(spin, Math.abs(a.yaw - b.yaw) * 60);
        was[n] = { feet: now, yaw: a.yaw };
      });
    });
    herd.forEach((a, n) => { far = Math.max(far, Math.hypot(a.x - from[n][0], a.z - from[n][1])); });
    // seen from above, a foot is out past the shell
    const past = Math.min(...FEET.map(([x, z]) => Math.hypot(x / 0.021, z / 0.0252)));
    const a = herd[0]; a.shut = 9; step(60); const tucked = Math.max(...[0, 1, 2, 3].map((i) => Math.hypot(a.walk[i * 4], a.walk[i * 4 + 1], a.walk[i * 4 + 2]))), shut = a.pose;
    // a Siltling on its way: the three that stand go back under it as fast as it goes forward
    const b = A.byName.siltling.list[0], H = b.home, [x, z] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => [H.x + x * 0.4, H.z + z * 0.4]).find(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < 3.3); tp(x, J.land.at(x, z) + 0.01, z);
    b.wait = 0; let runs = 0, slid = 0, last = null;
    step(60 * 25, () => {
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw), now = b.does === 'out' ? { x: b.x, z: b.z, yaw: b.yaw, reach: [0, 1].map((g) => b.walk[g * 4] * s + b.walk[g * 4 + 2] * c), lift: [b.walk[1], b.walk[5]] } : null;
      if (now && last && Math.abs(now.yaw - last.yaw) < 0.002) for (let g = 0; g < 2; g++) if (!now.lift[g] && !last.lift[g]) { const went = Math.hypot(now.x - last.x, now.z - last.z); if (went > 2e-4) { runs++; slid = Math.max(slid, Math.abs(went + now.reach[g] - last.reach[g])); } }
      last = now; return runs > 60;
    });
    return ok(down >= 3 && astray < 1e-4 && slip < 2e-4 && steps > 60 && air > 0.003 && air < 0.012 && sunk < 0.0005 && spin < 1 && level > 300 && slope < 0.35 && far > 0.05 && past > 1.2 && tucked < 0.001 && shut < 0.05 && runs > 20 && slid < 2e-4,
      { down, astray, slip, steps, air, sunk, spin, slope, level, far, past, tucked, shut, runs, slid });
  },
});

story('jungle/siltlings-carry-the-rivers-gifts-home', {
  about: "Siltlings live in mud chimneys on the river's gravel. One climbs out of its hole, picks over the water's edge for a while, and carries what it washed in home, which sends a pulse through the roots there. The jelly passing by only makes it stop and rear up; touching it sends it running home. It is never seen to appear or vanish: it comes out of the hole and goes down it.",
  jungle: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const J = jungle(), A = J.animals, W = J.weave, herd = A.byName.siltling, a = herd.list[0], H = a.home, does = new Set(); let off = 0, wet = 9, glow = 0, out = 0, longest = 0, jump = 0, popped = 0, reared = 0;
    W.clear(); a.hide = 0;
    const calm = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => [H.x + x * 0.4, H.z + z * 0.4]).filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < 3.3).sort((p, q) => J.land.slope(...p) - J.land.slope(...q))[0];
    tp(calm[0], J.land.at(...calm) + 0.01, calm[1]); step(5);
    let was = null;
    const watch = () => {
      const seen = a.does !== 'in', top = a.y + Math.sin(Math.max(0, a.nose)) * 0.0195 * a.size * a.grown;   // (how high its claws reach)
      if (seen && was) jump = Math.max(jump, Math.hypot(a.x - was[0], a.y - was[1], a.z - was[2]));
      if (seen !== !!was) popped = Math.max(popped, (seen ? top : was[3]) - H.y);   // (as it is first and last drawn it must be down the hole)
      was = seen ? [a.x, a.y, a.z, top] : null; out = seen ? out + 1 : 0; longest = Math.max(longest, out); does.add(a.does);
    };
    const hauls = A.hauls; a.wait = 0;
    step(60 * 60, () => { watch(); off = Math.max(off, Math.hypot(a.x - H.x, a.z - H.z)); wet = Math.min(wet, J.land.shore(a.x, a.z)); glow = Math.max(glow, A.hauls > hauls ? W.read(W.glow, H.x, H.z) : 0); return A.hauls > hauls && glow > 0.2 && a.does === 'in'; });
    const hauled = A.hauls - hauls, trip = longest / 60;
    tp(calm[0], J.land.at(...calm) + 0.01, calm[1]); a.wait = 0; a.hide = 0; step(60 * 20, () => { watch(); return a.does === 'pick'; });
    // the jelly beside it, then on it
    const n = [a.x - H.x, a.z - H.z], l = Math.hypot(...n) || 1, x = a.x + n[0] / l * 0.17, z = a.z + n[1] / l * 0.17;
    W.clear(); a.hide = 0; tp(x, J.land.at(x, z) + 0.01, z); J.last.copy(G().player.position); a.bold = 0;   /* (it swam there: put down over 0.6 m off is a new run, and the animals start over) */ step(60, () => { watch(); reared = Math.max(reared, a.nose); }); const stays = a.does !== 'in' && a.does !== 'home' && a.hide <= 0;
    tp(a.x + n[0] / l * 0.05, J.land.at(a.x, a.z) + 0.01, a.z + n[1] / l * 0.05); step(60 * 4, () => { watch(); return a.does === 'in'; });
    return ok(herd.list.length >= 4 && hauled >= 1 && trip > 6 && off > 0.05 && wet < 0.06 && glow > 0.2 && jump < 0.008 && popped < 0.0195 && ['up', 'out', 'pick', 'home', 'down'].every((d) => does.has(d)) && reared > 0.3 && stays && a.does === 'in',
      { many: herd.list.length, hauled, trip, off, wet, glow, jump, popped, does: [...does], reared, stays, then: a.does });
  },
});

story('jungle/the-elderbell-lets-the-jelly-go', {
  about: "A run opens with a flight in over the jungle to the jelly hanging in the Elderbell's heart. The bell beats, once, and lets it go, and it drifts down, a ball of light that fades into the jelly on the way and is gone as it lands, on to clear ground under the bell. Until it lands the night's clock stands still, nothing comes, and the HUD is hidden; the view flows into the play camera without a jump. Then comes the opening pick, once. A key hurries it, the pause menu holds it. Every run opens so.",
  jungle: true,
  setup() { fresh(); },
  play() {
    const { run, player, menus, hud, APT, GAME } = G(), J = jungle(), B = J.opening, C = APT.camera, was = new THREE.Vector3(), P = player.position;
    const open = (hurry) => {
      menus.close(); run.start(); run.startPicked = false; GAME.step(1 / 60);
      const first = B.on && !menus.open, high = P.y - J.land.at(0, 0), far = Math.hypot(C.position.x, C.position.z); was.copy(C.position); let early = false;
      const clock = run.t; const ball = APT.scene.getObjectByName('ball of light'), lit = [ball.visible && ball.material.uniforms.uLit.value]; let jump = 0, n = 0, hidden = true, rose = 0, last = P.y; const beats = J.elder.beats;
      for (; n < 600 && B.on; n++) { if (hurry && n === 20) { dispatchEvent(new PointerEvent('pointerdown')); G().input.jumpQueued = true; }   // (a key would start the page's sound too, and the stories after this one would keep time by it)
          GAME.step(1 / 60); jump = Math.max(jump, C.position.distanceTo(was)); was.copy(C.position); if (B.on) { lit.push(ball.material.uniforms.uLit.value); hidden &&= hud.el.hidden; early ||= menus.open; } rose = Math.max(rose, P.y - last); last = P.y; }
      const held = run.t - clock, at = [P.x, P.z], off = Math.hypot(P.x - run.stage.start[0], P.z - run.stage.start[2]), low = Math.abs(P.y - J.land.at(P.x, P.z));
      step(1); const pick = first && !early && menus.open && !B.on; menus.close(); step(30); const once = !B.on && !menus.open;
      const fades = lit[0] === 1 && lit.every((k, i) => !i || k <= lit[i - 1]) && lit.some((k) => k > 0.3 && k < 0.7) && lit.at(-1) < 0.05 && !ball.visible;
      return { fades, pick, once, beats: J.elder.beats - beats, far, high: +high.toFixed(2), took: +(n / 60).toFixed(2), jump: +jump.toFixed(3), hidden, rose: +rose.toFixed(4), held: +held.toFixed(3), off, low, shown: !hud.el.hidden, goes: run.t - clock > 0.4, stays: Math.hypot(P.x - at[0], P.z - at[1]) < 0.01 && player.grounded };
    };
    const slow = open(false), fast = open(true);
    // the pause menu holds it where it is, and the press that closes the menu doesn't hurry it
    menus.close(); run.start(); run.startPicked = false; GAME.step(1 / 60); menus.close(); step(90);
    const cover = G().mainMenu.overlay, t0 = B.t;
    cover.hidden = false; step(20); dispatchEvent(new PointerEvent('pointerdown')); step(20);
    const paused = B.on && B.t === t0 && !B.hurried; cover.hidden = true; step(1);
    const on = B.t > t0 && B.t < t0 + 0.03; for (let i = 0; i < 600 && B.on; i++) step(1);
    const good = (r) => r.fades && r.pick && r.once && r.beats === 1 && r.far > 2 && r.high > 0.25 && r.hidden && r.jump < 0.2 && r.held < 0.02 && r.off < 0.01 && r.low < 0.02 && r.shown && r.goes && r.stays;
    return ok(good(slow) && good(fast) && slow.jump < 0.04 && slow.took > 8 && slow.took < 8.6 && fast.took < 2 && paused && on, { slow, fast, paused, on });
  },
});

story('jungle/the-river-slows-the-jelly', {
  about: 'Wading across the river or up it the jelly swims a quarter slower; down it, the current carries it a little faster than it swims on land. What lives in the water lights where it has been. Out of it, or over it in the air, it swims as ever.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { player, run } = G(), J = jungle(), R = J.land.river, calm = R.findIndex((p, i) => i > 40 && Math.max(Math.abs(p.x), Math.abs(p.z)) < 3 && R.slice(i, i + 18).every((q) => q.fall < 0.25 && J.land.water(q.x, q.z) > 0.02));
    const a = R[calm], b = R[calm + 17];
    const swim = (turn) => { const m = R[calm + 8]; tp(m.x, J.land.at(m.x, m.z) + 0.01, m.z, Math.atan2(a.x - b.x, a.z - b.z) + turn); step(5); sim(0.35, ['KeyW']); return Math.hypot(player.velocity.x, player.velocity.z); };
    const down = swim(0), up = swim(Math.PI), over = swim(Math.PI / 2);
    tp(a.x, J.land.at(a.x, a.z) + 0.01, a.z, Math.atan2(a.x - b.x, a.z - b.z)); step(5);
    const wet = J.stage.wading(player.position), high = J.stage.wading({ x: a.x, y: a.y + 0.05, z: a.z });
    sim(0.6, ['KeyW']); const lit = J.weave.read(J.weave.press, player.position.x, player.position.z), still = J.stage.wading(player.position);
    const s = run.stage.start; tp(s[0], s[1] + 0.01, s[2], 0.6); step(5); sim(0.6, ['KeyW']); const land = Math.hypot(player.velocity.x, player.velocity.z);
    return ok(calm > 0 && wet && still && !high && down / land > 1.07 && down / land < 1.17 && Math.abs(up / land - 0.75) < 0.03 && over / land < 0.9 && lit > 0.3, { calm, wet, high, down: down / land, up: up / land, over: over / land, land, lit });
  },
});

story('jungle/open-ground-grows-low', {
  about: 'Bugs stay in sight: out in the open next to nothing grows taller than a jelly, and the tall plants stand at the foot of cliffs, by the Heartroots and big stones, and outside the walls.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const J = jungle(); let open = 0, high = 0, edge = 0;
    for (const [name, s] of Object.entries(J.spots)) if (!PLANTS[name].hang) for (let i = 0; i < s.length; i += 8) {
      const tall = PLANTS[name].tall * s[i + 3] > 0.09, out = J.here(s[i], s[i + 2]).edge < 0.2;
      if (out) { open++; if (tall) high++; } else if (tall) edge++;
    }
    return ok(open > 10000 && high < open * 0.01 && edge > 100, { open, high, edge });
  },
});

story('jungle/bugs-carry-the-corruption', {
  about: "The jungle's bugs are built with red streaks of corruption. The plants and ground a bug walks over sicken behind it and heal within seconds of it falling.",
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false }); stand(0, 0); },
  play() {
    const J = jungle(), { enemies } = G(), W = J.weave, e = enemies.spawn('roach', V(0.9, J.land.at(0.9, 0.3) + 0.01, 0.3), 1000), keys = new Set();
    e.mesh.traverse((o) => { if (o.isMesh && o.material.userData.standOut) keys.add(o.material.customProgramCacheKey()); });
    step(20); const from = [e.pos.x, e.pos.z]; step(40);
    let here = 0; for (let k = 0; k < 10; k++) { step(1); here = Math.max(here, W.read(W.fear, e.pos.x, e.pos.z)); }   // (its strongest over a few frames: the ground is marked ten times a second)
    const gone = Math.hypot(e.pos.x - from[0], e.pos.z - from[1]), at = [e.pos.x, e.pos.z], behind = W.read(W.fear, ...from);
    enemies.kill(e); step(60 * 5);
    const after = W.read(W.fear, ...at);
    return ok(keys.size && [...keys].every((k) => k.includes('corrupt')) && here > 0.4 && gone > 0.08 && behind > 0.15 && after < 0.05, { keys: [...keys], here, gone, behind, after });
  },
});

// the jungle's bugs by their ids, as content/worlds/wild.kdl has them
const NATIVE = { roach: ['Tiger beetle', 'tigerbeetle'], ants: ['Leafcutter ant', 'leafcutter'], mosquito: ['Vampire moth', 'vampiremoth'], lanternfly: ['Peacock katydid', 'katydid'] };
story('jungle/its-own-bugs', {
  about: "The jungle has its own four bugs: a Tiger beetle, a Leafcutter ant, a Vampire moth and a Peacock katydid, each with its own body and name (the death hints say it too), and every number and word of the apartment's bug whose place it takes.",
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false }); stand(0, 0.9); },
  async play() {
    const J = jungle(), { enemies, GAME } = G(), more = LOOK.num('jungle-corrupt-size', 1), bad = [];
    const file = compileEnemies(parse(await (await fetch('/content/enemies.kdl')).text(), 'content/enemies.kdl')), told = ({ name, model, tip, r, ...rest }) => JSON.stringify(rest);   // everything else it is made of
    for (const [id, [name, model]] of Object.entries(NATIVE)) {
      const e = enemies.spawn(id, V(0.5, J.land.at(0.5, 1.2) + 0.05, 1.2)), was = file[id], T = e.T;
      if (T.name !== name || T.model !== model || enemies.looks[model] === enemies.looks[id]) bad.push(`${id}: ${T.name}, ${T.model}`);
      if (Math.abs(T.r / was.r - more) > 0.001) bad.push(`${id} r: ${T.r}`);
      if (told(T) !== told(was)) bad.push(`${id}: other numbers or words`);
      if (!!T.tip !== !!was.tip || (T.tip && T.tip === was.tip)) bad.push(`${id}: tip "${T.tip}"`);
      if (G().run.sourceName(id) !== name) bad.push(`${id}: named ${G().run.sourceName(id)}`);
    }
    const hints = Array.from({ length: 200 }, () => deathHint(true)); if (hints.some((h) => h.includes('Mosquito')) || !hints.some((h) => h.startsWith('Vampire moth'))) bad.push('the death hints');
    step(30); enemies.clear(); GAME.render();   // (rendered, so no later story counts these bugs in its draws)
    return ok(!bad.length, { bad });
  },
});

story('jungle/a-leafcutter-throws-a-leaf', {
  about: "A Leafcutter ant coils and throws as the Ant does (aim lock, dotted line, the same speed and damage), but what flies is the leaf from its jaws, level and spinning flat like a saw. Its outline is torn, holes are eaten through it and the corruption burns in it, no two kinds alike. One that misses sticks where it lands, then goes.",
  jungle: true,
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); stand(1.2, 0.4); },
  play() {
    const J = jungle(), { run, enemies, GAME } = G(), P = G().player.position, log = record('damage_taken'), x = 1.6, z = 0.4;   // (an open, even spot)
    const e = enemies.spawn('ants', V(x, J.land.at(x, z) + 0.01, z), 1000);
    run.iFrames = 0;
    const up = V(0, 0, 0), way = V(0, 0, 0); let tilt = 0, turned = 0, was = null, held = false, speed = 0, aimed = 0, mat = null, sheet = null;
    step(60 * 8, () => {
      if (e.aimT > 0) aimed = Math.max(aimed, e.aimMax);
      const s = enemies.shots.find((q) => q.roll);
      if (s) {
        up.set(0, 1, 0).applyQuaternion(s.m.quaternion); way.copy(s.v).normalize(); speed = s.v.length();
        tilt = Math.max(tilt, Math.abs(up.dot(way)));   // (its flat side never turns to face the way it flies)
        const face = V(0, 0, 1).applyQuaternion(s.m.quaternion); if (was) turned += face.angleTo(was); was = face;
        mat = s.m.material; sheet = s.m.geometry; held ||= !!e.root.getObjectByName('ant-leaf')?.getObjectByProperty('geometry', s.m.geometry);
      }
      return log.some((d) => d.source === 'pin');
    });
    const hit = log.find((d) => d.source === 'pin')?.amount;
    enemies.shots.forEach((s) => { s.t = 0; }); step(2);
    enemies.spit(e, V(P.x + 0.2, J.land.at(P.x + 0.2, P.z) - 0.1, P.z), { speed: 0.8, life: 1, dmg: 2, shot: 'pin', height: 0.5 });   // into the ground
    const s = enemies.shots.at(-1); let stuck = false; step(60, () => (stuck ||= s.stuckT > 0));
    step(60 * (LOOK.num('pin-stuck', 2) + 0.2), () => !enemies.shots.includes(s)); const gone = !enemies.shots.includes(s);
    enemies.clear(); GAME.render();
    if (!mat) return ok(false, { mat, aimed });
    // its picture: each kind in a square of its own. How much of the square is leaf, how much of that burns, how much is eaten out of the middle
    const kinds = LOOK.list('leaf-colors', []).length / 2, look = (map) => { const c = map.image, n = c.width / kinds; return Array.from({ length: kinds }, (_, i) => ({ n, d: c.getContext('2d').getImageData(i * n, 0, n, n).data })); };
    const sheets = [];
    const cut = look(mat.map), burn = look(mat.emissiveMap), leaves = cut.map(({ n, d }, i) => {
      let leaf = 0, lit = 0; for (let j = 3; j < d.length; j += 4) if (d[j] > 127) leaf++;
      for (let j = 0; j < burn[i].d.length; j += 4) if (burn[i].d[j] > 127) lit++;
      // holes: runs of nothing with leaf round them, seen from the row and the column alike
      const solid = (x, y) => d[(y * n + x) * 4 + 3] > 127, row = (y) => { let a = -1, b = -1; for (let x = 0; x < n; x++) if (solid(x, y)) { if (a < 0) a = x; b = x; } return [a, b]; };
      const rows = Array.from({ length: n }, (_, y) => row(y)), top = [], foot = []; for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (solid(x, y)) { top[x] ??= y; foot[x] = y; }
      let hole = 0; rows.forEach(([a, b], y) => { for (let x = a + 1; x < b; x++) if (a >= 0 && !solid(x, y) && y > top[x] && y < foot[x]) hole++; });
      sheets[i] = rows;
      return { hole: hole / n / n, leaf: leaf / n / n, lit: lit / burn[i].n ** 2 };
    });
    const eaten = leaves.every((l, i) => l.leaf > 0.25 && l.leaf < 0.6 && l.lit > 0.02 && l.lit < 0.25 && l.hole > 0.002 && leaves.every((o, j) => i === j || Math.abs(o.leaf - l.leaf) + Math.abs(o.lit - l.lit) > 0.01)) && mat.emissiveIntensity > 0;
    // the sheet it is painted on is a leaf too (a hit's flash draws it bare), and none of the picture falls outside it
    const uv = sheet.attributes.uv, k = Math.floor(uv.getX(4) * kinds), edge = (y) => { let at = 0; while (at < 13 && (at + 1) / 14 < y) at++; const q = y * 14 - at, side = (a) => ((uv.getX(at * 9 + a) * (1 - q) + uv.getX((at + 1) * 9 + a) * q) * kinds - k); return [side(0), side(8)]; };
    const span = sheets[k].length, within = sheets[k].every(([a, b], y) => { const [l, r] = edge((y + 0.5) / span); return a < 0 || (a / span > l - 0.005 && (b + 1) / span < r + 0.005); }), ends = Math.max(...[0.02, 0.98].map((y) => edge(y)[1] - edge(y)[0]));
    return ok(hit === 2 && Math.abs(speed - 0.8) < 0.01 && Math.abs(aimed - 0.7) < 0.01 && held && tilt < 0.05 && turned > 2 && stuck && gone && eaten && within && ends < 0.4, { within, ends, hit, speed, aimed, held, tilt, turned, stuck, gone, leaves });
  },
});

story('jungle/corruption-looks-different-on-each-bug', {
  about: 'Twelve Cockroaches in a row take the six corruption looks in turn, each with its own turn of the pattern, through the same draws and shaders as one look. What they sicken stays within a hand of them.',
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false }); stand(0, 0.9); },
  play() {
    const J = jungle(), W = J.weave, { enemies, batcher, GAME, APT } = G(), at = (i) => { const x = 0.5 + (i % 4) * 0.12, z = 0.9 + Math.floor(i / 4) * 0.12; return V(x, J.land.at(x, z) + 0.01, z); };
    const count = () => { GAME.step(1 / 60); GAME.render(); return [batcher.all.filter((g) => g.n).length, APT.renderer.info.programs.length]; };
    const es = [enemies.spawn('roach', at(0), 1000)], one = count();
    for (let i = 1; i < 12; i++) es.push(enemies.spawn('roach', at(i), 1000));
    const all = count(), code = es.map((e) => (Math.fround(e.model.value.tint.r) * 256 % 1) * CORRUPT_LOOKS);   // as the shader reads it
    const dealt = es.every((e, i) => Math.floor(code[i]) === e.corrupt && (!i || e.corrupt === (es[i - 1].corrupt + 1) % CORRUPT_LOOKS)), own = new Set(code.map((c) => (c % 1).toFixed(3))).size;
    // one bug, off the threads: how far out the ground is sick
    enemies.clear(); GAME.render(); W.clear(); J.sick.fill(false);   // (rendered, so no later story counts these bugs in its draws)
    let bare = null; for (let x = -1.5; x <= 1.5; x += 0.1) for (let z = -1.5; z <= 1.5; z += 0.1) { let t = 0; for (let a = 0; a < 8; a++) for (const r of [0, 0.15, 0.3]) t = Math.max(t, W.read(W.thread, x + Math.cos(a) * r, z + Math.sin(a) * r)); if (!bare || t < bare.t) bare = { x, z, t }; }
    stand(bare.x + 0.8, bare.z);
    const e = enemies.spawn('roach', V(bare.x, J.land.at(bare.x, bare.z) + 0.01, bare.z), 1000); step(60, () => { e.pos.x = bare.x; e.pos.z = bare.z; });
    let near = W.read(W.fear, bare.x, bare.z), far = 0; for (let a = 0; a < 16; a++) far = Math.max(far, W.read(W.fear, bare.x + Math.cos(a * 0.393) * 0.12, bare.z + Math.sin(a * 0.393) * 0.12));
    return ok(dealt && own > 6 && one.join() === all.join() && near > 0.4 && far < 0.05, { looks: es.map((b) => b.corrupt), own, one, all, near, far });
  },
});

story('jungle/bugs-stand-out', {
  about: "The jungle's bugs are 25% bigger than the apartment's, drawn, hit and shadowed alike, with the Health and damage they have there. However its corruption's streaks lie, a bug burns bright enough to be told from the ground at a glance, on ground an Elite has reddened too.",
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false, lash: false }); stand(0, 0.9); },
  async play() {
    const J = jungle(), { enemies, gfx, APT, GAME } = G(), gl = APT.renderer.getContext(), more = LOOK.num('jungle-corrupt-size', 1), sized = {};
    const file = await (await fetch('/content/enemies.kdl')).text();
    for (const kind of ['roach', 'ants', 'mosquito', 'lanternfly']) {
      const was = file.match(new RegExp(`enemy "${kind}" [^{]*hp=(\\S+) r=(\\S+) dmg=(\\S+)`)).slice(1).map(Number), e = enemies.spawn(kind, V(0.5, J.land.at(0.5, 1.2) + 0.05, 1.2));
      sized[kind] = [e.r / was[1], e.maxHp / was[0], e.T.dmg / was[2]].map((v) => +v.toFixed(3));
    }
    enemies.clear();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, hot = {}, shot = () => { gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    for (const red of [false, true]) for (let i = 0; i < CORRUPT_LOOKS; i++) {
      // three side by side in the same look, their turns of it spread evenly (as enemies.js packs them): one alone may have a streak lie round its far side, and three rolled ones may all
      const at = [-0.13, 0, 0.13].map((x) => V(x, J.land.at(x, 0.7) + 0.002, 0.7)), es = at.map((p) => { enemies.dealt = i; return enemies.spawn('roach', p, 1000); }), [e] = es;
      es.forEach((o, j) => { const { tint } = o.model.value; tint.r = (Math.floor(tint.r * 256) + (i + [0.2, 0.5, 0.8][j]) / CORRUPT_LOOKS) / 256; });
      for (let k = 0; k < 30; k++) { es.forEach((o, j) => o.pos.copy(at[j])); if (red) J.weave.spot(J.weave.fear, 0, 0.7, 0.3, 0.9); GAME.step(1 / 60); }
      const show = (on) => { for (const o of es) o.root.visible = on; G().batcher.sync(); }; show(true); const a = shot(); show(false); const b = shot(); show(true);
      let body = 0, burns = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 60) { body++; if (a[k] > 150 && a[k] > b[k] + 60 && a[k] > a[k + 1] * 1.4) burns++; }
      (hot[red ? 'on red' : 'on green'] ||= [])[e.corrupt] = +(burns / Math.max(1, body)).toFixed(2); hot.least = Math.min(hot.least ?? 1e9, body);
      enemies.clear();
    }
    // over 12 rolls the looks as Chan approved them gave 0.41 to 0.42 all told, the faintest one 0.32; with the streaks half as bright, 0.34 to 0.35
    const all = [...hot['on red'], ...hot['on green']];
    return ok(more > 1.2 && Object.values(sized).every(([r, hp, dmg]) => Math.abs(r - more) < 0.01 && hp === 1 && dmg === 1) && hot.least > 300 && all.every((v) => v > 0.2) && all.reduce((q, v) => q + v / all.length, 0) > 0.38, { more, sized, ...hot });
  },
});

story('jungle/a-pulse-runs-along-the-threads', {
  about: 'A pulse lights a thread of the Weave a metre away, dies within a hand of bare ground, and a Puffcap it reaches lets go its nectar.',
  jungle: true,
  setup() { fresh(); stand(0, 0); },
  play() {
    const J = jungle(), W = J.weave, line = J.threads.filter((t) => t.main).sort((a, b) => b.line.length - a.line.length)[0].line;
    const from = line[4], far = line[4 + 29];
    for (const d of J.animals.byName.dartling.list) { d.air = 0; d.wait = 99; }   // (one landing here would set off a pulse of its own, in the way)
    W.pulse(...from, 1);
    let on = 0; step(90, () => { on = Math.max(on, glow(...far)); });
    // bare ground: the square farthest from any thread
    let bare = null;
    for (let x = -3; x <= 3; x += 0.1) for (let z = -3; z <= 3; z += 0.1) { let t = 0; for (let a = 0; a < 8; a++) for (const r of [0, 0.2, 0.4]) t = Math.max(t, W.read(W.thread, x + Math.cos(a) * r, z + Math.sin(a) * r)); if (!bare || t < bare.t) bare = { x, z, t }; }
    W.clear(); W.pulse(bare.x, bare.z, 1);
    let off = 0; step(90, () => { off = Math.max(off, glow(bare.x + 0.5, bare.z)); });
    const s = J.spots.puffcap, x = s[0], z = s[2], was = J.puffed;
    J.puffcaps[0].ready = 0;   // (rested: a story before this one may have just set it off)
    W.clear(); W.pulse(x, z, 1); step(20);
    const nectar = W.read(W.nectar, x + 0.05, z + 0.03);
    return ok(on > 0.3 && off < 0.05 && J.puffed > was && nectar > 0.2, { on, off, thread: bare.t, puffed: J.puffed - was, nectar });
  },
});

story('jungle/lacewings-feed-the-lanterns', {
  about: 'Nectar let go by the Puffcaps is carried off by Lacewings to a Lantern, which opens when it has had enough and lets its Glimmers out.',
  jungle: true,
  setup() { fresh({ bubbles: false }); const l = jungle().lanterns.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; stand(l.x + 0.3, l.z); },   // (by one: from the middle, none may be near enough for them)
  play() {
    const J = jungle(), A = J.animals, W = J.weave, was = { sips: A.sips, fed: A.fed, opened: J.opened };
    step(60 * 30, (i) => { if (i % 90 === 0) for (const l of A.byName.lacewing.list) W.spot(W.nectar, l.x, l.z, 0.15, 0.5); return J.opened > was.opened && A.fed > was.fed && A.sips > was.sips; });   // (one may come in carrying already)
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
  about: "The bugs' floor map covers the hills, and Cockroaches from all round a hilltop walk up to the jelly, up the cliffs where they must.",
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const J = jungle(), { enemies, player } = G(), N = enemies.nav, L = N.levels[0];
    let top = null;
    for (let x = -2; x <= 2; x += 0.05) for (let z = -2; z <= 2; z += 0.05) { const h = J.land.at(x, z); if (!J.taken(x, z, 0.12) && J.land.slope(x, z) < 0.2 && (!top || h > top.h)) top = { x, z, h }; }
    stand(top.x, top.z); step(30);
    let open = 0, reached = 0;
    for (let k = 0; k < L.n; k++) { const x = L.x0 + (k % L.nx + 0.5) * 0.05, z = L.z0 + (Math.floor(k / L.nx) + 0.5) * 0.05; if (Math.abs(x) > 3.4 || Math.abs(z) > 3.4 || J.taken(x, z, 0.09) || J.land.slope(x, z) > 0.7) continue; open++; if (L.dist[0][k] !== 65535) reached++; }
    const bugs = [], up = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = top.x + Math.cos(a) * 0.9, z = top.z + Math.sin(a) * 0.9; bugs.push(enemies.spawn('roach', V(x, J.land.at(x, z) + 0.01, z), 1000)); up.push(+(top.h - J.land.at(x, z)).toFixed(2)); }
    const near = bugs.map(() => 9);
    step(60 * 40, () => { bugs.forEach((e, i) => { near[i] = Math.min(near[i], Math.hypot(e.pos.x - player.position.x, e.pos.z - player.position.z)); }); return near.every((d) => d < 0.2); });
    return ok(reached / open > 0.95 && near.filter((d) => d < 0.2).length >= 5, { reached: reached / open, up, near: near.map((d) => +d.toFixed(2)) });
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

story('jungle/pools-lie-on-the-slope', {
  about: 'What the jelly\'s Treasures and attacks leave on a hillside lies on it, nowhere in the air or under the ground: the Rime Bloom\'s frost pool, a Ward Glow\'s light, a Geyser Pod\'s reach, an acid puddle, a healing pool, the glows that go along with you or a bug, a splash, a frost flower. A bug far up the slope skids on the ice there (a level 2 Rime Bloom), and is kept out of the Ward Glow\'s light.',
  jungle: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); give('iceCube', 'iceCube', 'bathBomb', 'nightLight', 'glowStick', 'discoBall', 'dampSponge'); },
  play() {
    const { run, enemies, player, fx } = G(), C = enemies.crawl, land = C.land, H = run.gadgets.house, st = record('status_applied'), S = { most: 0 };
    for (let x = -2.4; x < 2.4; x += 0.1) for (let z = -2.4; z < 2.4; z += 0.1) {   // the steepest hillside with nothing on it that isn't a cliff
      let lean = 0, over = 0, up = null, top = 0; const y = land(x, z);
      for (let k = 0; k < 16; k++) for (const r of [0.08, 0.16, 0.24]) { const u = x + Math.cos(k * 0.3927) * r, w = z + Math.sin(k * 0.3927) * r, h = land(u, w) - y; lean = Math.max(lean, Math.abs(h) / r); over = Math.max(over, C.rise(u, w)); if (r === 0.16 && h > top) { top = h; up = [u, w]; } }
      if (y > 0.02 && lean < 0.7 && over < 0.002 && top > S.most) Object.assign(S, { most: top, x, z, y, up });
    }
    tp(S.x, S.y + 0.002, S.z, 0); step(5);
    const at = player.position.clone(), ctx = { feet: at, center: at.clone(), facing: 0, power: 1, mods: run.mods }, ef = (kind) => run.mods.timed.flatMap((t) => t.effects).find((e) => e.kind === kind), out = {};
    H.fire(ef('puddle'), ctx); step(40); out.ice = poolGap(H.puddles[0].disc);
    const bug = spawn('roach', V(S.up[0], land(...S.up), S.up[1]), { hp: 9999, still: true }); step(5);
    const skid = st.some((s) => s.targetId === bug.id && s.status === 'stun'), above = +(bug.pos.y - at.y).toFixed(3);
    H.fire(ef('geyser'), ctx); step(60, () => H.bombs[0]?.disc.visible); out.geyser = poolGap(H.bombs[0].disc);
    run.gadgets.plugIn(at, { radius: 0.4, most: 3 }); out.lamp = poolGap(run.gadgets.lamps.at(-1).g.userData.pool);
    const g = run.gadgets; for (let i = 0; i < 40; i++) g.tickLights(1 / 60, run.mods, at);
    bug.pos.set(S.up[0], land(...S.up), S.up[1]); step(20); const kept = Math.hypot(bug.pos.x - at.x, bug.pos.z - at.z) > 0.35;
    bug.pos.set(S.up[0], land(...S.up), S.up[1]); g.t.spotlight = 0; g.update(1 / 60, { ...ctx, stillT: 99, moving: true, maxHealth: 100 });
    out.sponge = poolGap(g.healZone); out.aura = poolGap(g.aura); out.spot = H.spot && poolGap(H.spotPool);
    fx.ice.bloom(at, 0.05); const flower = V(0, 1, 0).applyQuaternion(fx.ice.blooms.find((f) => f.life).turn).y;
    withElement('acid'); run.bubbles.elementVolley('acid', run.mods.element.acid, at.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (let i = 0; i < 90 && !run.bubbles.puddles.length; i++) { run.bubbles.fly(1 / 60, run.S, run.mods); run.bubbles.effects(1 / 60, run.S); }
    for (let i = 0; i < 30; i++) run.bubbles.effects(1 / 60, run.S);
    out.acid = run.bubbles.puddles[0] && poolGap(run.bubbles.puddles[0].m);
    fx.splat(at.clone().setY(land(at.x, at.z)), null, 0.05); const m = fx.splats.find((s) => s.alive && s.r === 0.05).m, leans = V(0, 1, 0).applyQuaternion(m.quaternion).y;
    return ok(S.most > 0.08 && Object.values(out).every((o) => o?.gap < 0.006) && out.ice.rise > 0.15 && out.ice.most > 0.98 && skid && above > 0.05 && leans < 0.95 && flower < 0.95 && kept, { S, ...out, skid, kept, above, leans, flower });
  },
});

story('jungle/a-lanternfly-hops-onto-the-hill', {
  about: "With the jelly 30 cm up over a slope, a lanternfly's landing circle lies on the hill under it, and the lanternfly comes down on the hill.",
  jungle: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { enemies, player } = G(), J = jungle(), out = [];
    for (const [x, z] of [[0.025, 0.025], [1.525, -2.025], [-2.525, 1.025]]) {
      enemies.clear(); stand(x, z);
      const y = J.land.at(x, z), e = enemies.spawn('lanternfly', V(x, J.land.at(x, z + 0.25) + 0.01, z + 0.25));
      e.leapCd = 0;
      step(60 * 6, () => { player.position.set(x, y + 0.3, z); player.velocity.set(0, 0, 0); return e.state === 'rest'; });
      out.push({ state: e.state, mark: +(e.leapAt?.y - J.land.at(e.leapAt?.x, e.leapAt?.z)).toFixed(3), land: +(e.pos.y - J.land.at(e.pos.x, e.pos.z)).toFixed(3) });
    }
    return ok(out.every((o) => o.state === 'rest' && Math.abs(o.mark) < 0.05 && Math.abs(o.land) < 0.05), { out });   // (a Warning within 5 cm of the hill is drawn lying on it: vfx.js)
  },
});

story('jungle/its-night-and-what-is-in-it', {
  about: "A run in the jungle is a real one (wild/a-real-run-counts), unless Dev tools have a hand in it: three Elites, its own Boss when the clock runs out (the Tanglecrown: tanglecrown/*), a Treasure spot or more to find, and no apartment run kept.",
  jungle: true,
  setup() { fresh(); },
  play() {
    const { run } = G();
    step(30); run.t = run.duration + 1; step(120);
    const kept = localStorage.getItem('jellyrun.run');
    const real = !run.dev; run.devRun();
    return ok(real && run.dev && ['intro', 'boss'].includes(run.phase) && run.stage.boss.kind === 'tanglecrown' && run.stage.elites.length === 3 && run.stage.spots.length >= 8 && run.stage.exits.length >= 8 && kept === null, { real, dev: run.dev, phase: run.phase, spots: run.stage.spots.length, exits: run.stage.exits.length, kept });
  },
});

story('jungle/play-leaves-a-kept-run-alone', {
  about: 'With an apartment run kept from another visit, a new run in the jungle never asks about it, and it is still there once the jungle run is in play.',
  jungle: true,
  setup() { fresh(); },
  async play() {
    const { mainMenu, picker } = G(), over = document.getElementById('g-over'), sheet = over.querySelector('.menu-fresh'), back = asPlayer(true);
    try {
      keepRun(2, { level: 7, score: 900 });
      picker.close(); mainMenu.show(); over.hidden = false;
      over.querySelector('.play').click();
      const picking = picker.isOpen;
      picker.play(); await toWorld('wild');
      const asked = !sheet.hidden;
      return ok(!asked && picking && mainMenu.launching && keptRun()?.act === 2, { asked, picking, playing: mainMenu.launching, kept: keptRun() });
    } finally {
      localStorage.removeItem(SAVE_KEY);
      back(); picker.close();
      mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('jungle/scans-take-the-drawn-ground\'s-place', {
  about: 'The jungle\'s soil, rock and bark are photo scans: the same size of texture as the drawn ones they took the place of, as light on the whole, their slopes about as steep, and the moss\'s sprigs still the drawn ones; one more picture, of how the moss lies, comes after them. ?scans=0 shows the drawn ones.',
  jungle: true,
  setup() { fresh(); },
  async play() {
    const asked = [readExperiments('').scans, readExperiments('?jungle=1&scans=0').scans];
    const drawn = landDetail(null).image, scan = landDetail().image, worn = closeUp().image;   // (worn: what the page's own ground was given at load)
    const one = drawn.width * drawn.height * 4, seen = [0, 1, 2, 3].map((q) => {
      let same = true, light = 0, a = 0, b = 0; for (let k = q * one; k < (q + 1) * one; k += 4) { if (drawn.data[k] !== scan.data[k]) same = false; light += scan.data[k + 2]; a += (drawn.data[k + 1] - 128) ** 2; b += (scan.data[k + 1] - 128) ** 2; }
      return { same, light: Math.round(light * 4 / one), steep: +Math.sqrt(b / a).toFixed(2) };
    });
    const fits = scan.width === drawn.width && scan.data.length === one * 5 && drawn.data.length === one * 4, good = seen[0].same && seen.slice(1).every((s) => !s.same && Math.abs(s.light - 127) < 8 && s.steep > 0.5 && s.steep < 2);
    return ok(asked[0] === null && asked[1] === 0 && fits && good && worn.data.every((v, k) => v === scan.data[k]), { asked, fits, seen });
  },
});

story('jungle/a-scanned-skin-costs-no-shape', {
  about: 'The Puffcap and the Mossback wear photo-scanned skins: a cracked cap and a barky stalk, a plated shell and a scaly hide. They have as many triangles as before and share one picture with every other plant, in which each scanned skin, and the scanned leaf every plant with leaves wears, is about as light as the drawn ones and has slopes of its own; and no other plant or animal wears theirs. The Mossback\'s shell is at least half as light again as the moss it walks on, so it is not lost there.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const J = jungle(), one = (list, name) => list.find((k) => k.name === name), kinds = J.meadow.kinds, herds = J.animals.herds, worn = (k) => { const v = k.mesh.material.uniforms.uSkin.value; return [v.x, v.y]; };
    const cap = one(kinds, 'puffcap'), beast = one(herds, 'mossback'), P = cap.mesh.material.uniforms.uSkins.value, { data, width, height, depth } = P.image, size = width * height * 4;
    const skins = Array.from({ length: depth }, (_, q) => { let light = 0, slope = 0; for (let k = q * size; k < (q + 1) * size; k += 4) { light += data[k + 2]; slope += Math.abs(data[k] - 127.5) + Math.abs(data[k + 1] - 127.5); } return [Math.round(light * 4 / size), Math.round(slope * 4 / size)]; });
    const shared = beast.mesh.material.uniforms.uSkins.value === P, plain = [...kinds, ...herds].filter((k) => k !== cap && k !== beast).every((k) => worn(k).every((v) => v <= SKINS.moss));
    const light = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, shell = +(light(beast.mesh.material.uniforms.uTintA.value) / light(J.floor.moss.material.uniforms.uMossB.value)).toFixed(2);
    const triangles = [cap.shapes[0].index.count / 3, beast.triangles];
    return ok(depth === 8 && shared && plain && String(worn(cap)) === String([SKINS.puff, SKINS.stipe]) && String(worn(beast)) === String([SKINS.shell, SKINS.hide]) && triangles[0] <= 350 && triangles[1] <= 268 && [skins[0], ...skins.slice(4)].every(([l, s]) => l > 85 && l < 150 && s > 4) && shell > 1.5 && loadScans.has('jungle'),
      { depth, shared, plain, worn: [worn(cap), worn(beast)], triangles, skins, shell });
  },
});

story('jungle/the-moss-lies-in-clumps', {
  about: 'The jungle\'s moss lies in clumps with bare earth in the dips between them, read from a photo scan of a forest floor: from the play camera it changes a good part of the picture, is as light on the whole as without it, and adds no draw and no triangle. The ground and the moss round the jelly read the same picture, and that moss is drawn in four skins, not five, to pay for it.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); const J = jungle(), p = J.land.river[Math.floor(J.land.river.length * 0.4)]; stand(p.x, p.z + 0.35); step(55); },
  play() {
    const { gfx, APT } = G(), gl = APT.renderer.getContext(), J = jungle(), lies = J.uniforms.uLies.value, was = lies.x, { grain } = GRADE, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const moss = J.floor.moss.material.uniforms, one = moss.uLies.value === lies && moss.uDetail.value === closeUp(), skins = J.floor.moss.geometry.instanceCount;
    const shot = () => {
      gfx.render();
      const pixels = new Uint8Array(w * h * 4), { calls, triangles } = APT.renderer.info.render;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return { pixels, calls, triangles };
    };
    try {
      GRADE.grain = 0;
      const on = shot(); lies.x = 0; const off = shot();
      let other = 0, a = 0, b = 0;
      for (let i = 1; i < on.pixels.length; i += 4) { a += on.pixels[i]; b += off.pixels[i]; if (Math.abs(on.pixels[i] - off.pixels[i]) > 3) other++; }
      const seen = +(other / (w * h)).toFixed(3), light = +(a / b).toFixed(3);
      return ok(was === 1 && one && skins === 4 && seen > 0.05 && light > 0.85 && light < 1.15 && on.calls === off.calls && on.triangles === off.triangles, { was, one, skins, seen, light, draws: [on.calls, off.calls], triangles: [on.triangles, off.triangles] });
    } finally { lies.x = was; GRADE.grain = grain; }
  },
});

story('jungle/a-slow-network-does-not-hold-the-scans', {
  about: 'When the scans of a land\'s ground take too long to come, loading goes on without them: the ground is as light as it was, and flat, and nothing breaks.',
  jungle: true,
  setup() { fresh(); },
  async play() {
    const wait = loadScans.wait, had = loadScans.has('shore'); loadScans.wait = 0; try { await loadScans('shore'); } finally { loadScans.wait = wait; }
    const { data } = gritUniforms('shore').uGrit.value.image; let flat = true; for (let k = 0; k < data.length; k += 4) if (Math.abs(data[k] - 128) > 1 || Math.abs(data[k + 1] - 128) > 1 || Math.abs(data[k + 2] - 127) > 1) flat = false;
    return ok(wait >= 1000 && wait <= 8000 && !had && !loadScans.has('shore') && flat, { wait, had, flat });
  },
});

story('jungle/wet-ground-catches-the-sky', {
  about: 'Wet grain and the river edge change a visible part of the picture in rain without another draw or another triangle.',
  jungle: true, readback: true,
  setup() {
    fresh({ bubbles: false, lash: false, elites: false });
    const J = jungle(), p = J.land.river[Math.floor(J.land.river.length * 0.4)];
    stand(p.x, p.z + 0.1); step(55);
    J.rain.start(); J.rain.way.z = J.rain.along(p.x, p.z) + 9; J.rain.way.w = J.rain.way.z - 18; step(12);
  },
  play() {
    const { gfx, APT } = G(), gl = APT.renderer.getContext(), surface = jungle().uniforms.uSurface.value;
    const saved = surface.clone(), { grain } = GRADE, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const shot = () => {
      gfx.render();
      const pixels = new Uint8Array(w * h * 4), { calls, triangles } = APT.renderer.info.render;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return { pixels, calls, triangles };
    };
    try {
      GRADE.grain = 0;
      const on = shot(); surface.set(0, 0, 0); const off = shot();
      let brighter = 0;
      for (let i = 2; i < on.pixels.length; i += 4) if (on.pixels[i] > off.pixels[i] + 3) brighter++;
      return ok(brighter > w * h * 0.01 && on.calls === off.calls && on.triangles === off.triangles,
        { brighter, pixels: w * h, draws: [on.calls, off.calls], triangles: [on.triangles, off.triangles] });
    } finally { surface.copy(saved); GRADE.grain = grain; }
  },
});

story('jungle/a-phone-can-draw-it', {
  about: 'From the thickest places a jelly can stand, along the whole river too, the whole picture stays under 120 draws and 330,000 triangles with bugs about and a shower pouring down, and nothing is built while it plays.',
  jungle: true,
  setup() { fresh(); stand(0, 0); },
  play() {
    const { gfx, APT, GAME } = G(), J = jungle(), seen = []; let pours = true;
    J.wake(J.hearts[0]); step(30); GAME.render();
    const built = APT.renderer.info.programs.length;
    for (const p of [{ x: 0, z: 0 }, { x: J.hearts[0].x + 0.35, z: J.hearts[0].z + 0.2 }, { x: J.pools[0].x + 0.3, z: J.pools[0].z }, { x: 2.4, z: -2.4 }, ...[2, 3, 4, 5, 6].map((i) => J.land.river[Math.floor(J.land.river.length * i / 8)])]) {
      tp(p.x, J.land.at(p.x, p.z) + 0.01, p.z, 0); step(20);   // (long enough for bugs to be about)
      J.rain.start(); J.rain.way.z = J.rain.along(p.x, p.z) + 9; J.rain.way.w = J.rain.way.z - 18; step(1); pours &&= J.rain.mesh.visible && J.rain.here === 1; GAME.render();
      seen.push([gfx.frameInfo.calls, gfx.frameInfo.triangles, J.meadow.drawn]);
    }
    const more = APT.renderer.info.programs.length - built;
    return ok(seen.every(([d, t, n]) => d <= 120 && t < 330000 && n > 400) && more === 0 && pours, { seen, more, pours });
  },
});

story('jungle/a-phone-can-draw-the-corners', {
  about: "Right in the jungle's corners, where all of the map is in view, and beside them, looking all the way round in the rain with an Elite near: the picture stays under 140 draws and 330,000 triangles, because the plants take only what the rest of it leaves.",
  jungle: true,
  setup() { fresh(); },
  play() {
    const { gfx } = G(), J = jungle(), e = PLAY - 0.12, seen = []; let draws = 0;
    for (const [x, z] of [[e, e], [-e, e], [e, -e], [-e, -e], [2.5, e], [e, 2.5], [2.5, 2.5], [-2.5, 2.5]]) {
      fresh(); let most = 0;
      for (let k = 0; k < 8; k++) {
        tp(x, J.land.at(x, z) + 0.01, z, k * Math.PI / 4); step(k ? 4 : 20);
        J.rain.start(); J.rain.way.z = J.rain.along(x, z) + 9; J.rain.way.w = J.rain.way.z - 18;
        for (let q = 0; q < 6; q++) { step(8); gfx.render(); }   // (the plants give way as they learn what the rest took)
        most = Math.max(most, gfx.frameInfo.triangles); draws = Math.max(draws, gfx.frameInfo.calls);
      }
      seen.push([+x.toFixed(1), +z.toFixed(1), most]);
    }
    return ok(draws <= 140 && seen.every(([, , t]) => t < 330000), { draws, seen });
  },
});

story('jungle/the-far-ground-is-drawn-simply', {
  about: 'A plot of ground two metres from the camera is drawn as one mesh with well under half of the triangles, and without its litter, and is as solid as ever; the ones round the jelly never are, none is ever drawn twice or left out, and the simple one lies on the same land, with every Heartroot and stone on it.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { APT } = G(), J = jungle(), { plots } = J.afar, seen = []; let wrong = 0, off = 0, open = 0;
    for (const [x, z] of [[PLAY - 0.12, PLAY - 0.12], [0, 0], [-1, 2]]) {
      tp(x, J.land.at(x, z) + 0.01, z, Math.PI / 4); step(3); const C = APT.camera.position;
      for (const p of plots) { const d = Math.hypot(Math.max(0, Math.abs(p.x - C.x) - 1.1), Math.max(0, Math.abs(p.z - C.z) - 1.1)); if (p.far.visible === p.near.some((m) => m.layers.mask === 1) || (d < 1.8 && p.far.visible) || (d > 2.01 && !p.far.visible)) wrong++; }
      seen.push(plots.filter((p) => p.far.visible).length);
      for (let a = -3.4; a < 3.5; a += 0.4) for (let b = -3.4; b < 3.5; b += 0.4) if (!G().world.groundBelow(V(a, J.land.at(a, b) + 0.2, b), 0.6)) open++;
    }
    for (const { far } of plots) { const P = far.geometry.attributes.position; for (let i = 0; i < 22 * 22 * 6; i++) off = Math.max(off, Math.abs(P.getY(i) - J.land.at(P.getX(i), P.getZ(i)))); }
    // every Heartroot and stone is there from afar too, nearly as wide and tall as up close
    const box = (meshes, s) => { const b = new THREE.Box3(), v = V(0, 0, 0), r = s.r * 1.6; for (const m of meshes) { const P = m.geometry.attributes.position, from = m.name === 'the ground far off' ? 22 * 22 * 6 + 88 * 6 : 0; for (let i = from; i < P.count; i++) { v.fromBufferAttribute(P, i); if (Math.abs(v.x - s.x) < r && Math.abs(v.z - s.z) < r) b.expandByPoint(v); } } return b.getSize(V(0, 0, 0)); };
    const whole = J.root.children.filter((m) => m.name === 'Heartroots and stones'), least = Math.min(...[...J.hearts, ...J.stones].map((s) => { const a = box(whole, s), b = box(plots.map((p) => p.far), s); return Math.min(b.x / a.x, b.y / a.y, b.z / a.z); }));
    const count = (m) => (m.geometry.index || m.geometry.attributes.position).count / 3, fine = plots.reduce((n, p) => n + p.near.filter((m) => m.name === 'jungle ground').reduce((a, m) => a + count(m), 0), 0), simple = plots.reduce((n, p) => n + count(p.far), 0);
    return ok(!wrong && !open && least > 0.8 && seen[0] >= 12 && off < 0.001 && simple < fine * 0.4, { wrong, open, least, seen, off, fine, simple });
  },
});

story('jungle/the-far-grove-stands-past-the-edge', {
  about: 'The far trees stand outside the land all the way round (only their canopy goes over it, well above the highest ground), and only the part of them in view is drawn: whichever way you look, no part in sight is left out, and from near the middle never more than four fifths of them, or 9,500 triangles. Looking down at the ground, as play does, none of the canopy is drawn.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const over = G().APT.scene.getObjectByName('the canopy'), Q = over.geometry.attributes.position, m = G().APT.scene.getObjectByName('the far grove'), g = m.geometry, P = g.attributes.position, ix = g.index, once = ix.count / 2, cam = new THREE.PerspectiveCamera(60, 844 / 390, 0.01, 50), v = V(0, 0, 0), seen = new Uint8Array(P.count);
    let within = 0, most = 0, left = 0;
    for (let i = 0; i < P.count; i++) if ((Math.max(Math.abs(P.getX(i)), Math.abs(P.getZ(i))) < PLAY + 0.1) || !Number.isFinite(P.getY(i))) within++;
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2; cam.position.set(1.5 * Math.cos(k), 1.4, 1.5 * Math.sin(k)); cam.lookAt(cam.position.x + Math.cos(a), 1.4 - (k % 3) * 0.3, cam.position.z + Math.sin(a)); cam.updateMatrixWorld(); m.userData.inView(cam);
      const { start, count } = g.drawRange; seen.fill(0); for (let i = start; i < start + count; i++) seen[ix.getX(i)] = 1;
      for (let i = 0; i < P.count; i++) if (!seen[i]) { v.fromBufferAttribute(P, i).project(cam); if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1) left++; }
      most = Math.max(most, count / once);
    }
    let low = Infinity, down = 0, up = 0; for (let i = 0; i < Q.count; i++) low = Math.min(low, Q.getY(i));
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; cam.position.set(1.5 * Math.cos(k), 1.4, 1.5 * Math.sin(k)); for (const tilt of [-0.7, 0.7]) { cam.lookAt(cam.position.x + Math.cos(a), 1.4 + tilt, cam.position.z + Math.sin(a)); cam.updateMatrixWorld(); over.userData.inView(cam); const n = over.geometry.drawRange.count / 3; if (tilt < 0) down = Math.max(down, n); else up = Math.max(up, n); } }
    const room = low - jungle().land.high;
    return ok(room > 1 && !down && up > 1000 && up < 13000 && !within && !left && most > 0.2 && most < 0.8 && most * once / 3 < 9500, { room, down, up, within, left, most, triangles: once / 3 });
  },
});

story('jungle/leaves-close-over-the-land', {
  about: 'Wherever you look up from, all through the opening flight and from the corners of the land, there are trees or leaves: no hole over the map that shows the bare background. The leaves are above everything that is played on.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const { APT, GAME, run, menus } = G(), J = jungle(), all = ['the far grove', 'the canopy'].map((n) => APT.scene.getObjectByName(n)), P = all[1].geometry.attributes.position, way = all[1].geometry.attributes.aWay, eyes = [], open = [];
    menus.close(); run.start(); run.startPicked = false; GAME.step(1 / 60);
    for (let n = 0; n < 600 && J.opening.on; n++) { if (n % 40 === 0) eyes.push(APT.camera.position.clone()); GAME.step(1 / 60); }
    menus.close(); const flown = eyes.length;
    for (const [x, z] of [[3, 3], [-3, 3], [3, -3], [-3, -3]]) eyes.push(V(x, J.land.at(x, z) + 0.3, z));
    const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.01, 50), ray = new THREE.Raycaster(), d = V(0, 0, 0);
    for (const eye of eyes) for (let k = 0; k < 24; k++) {
      const up = (0.2 + 0.8 * (k + 0.5) / 24) * Math.PI / 2, a = k * 2.4; d.set(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
      cam.position.copy(eye); cam.lookAt(eye.x + d.x, eye.y + d.y, eye.z + d.z); cam.updateMatrixWorld(); for (const m of all) m.userData.inView(cam); ray.set(eye, d);
      if (!ray.intersectObjects(all, false).some((hit) => [3, 7].includes(hit.object.geometry.attributes.aWay.getZ(hit.face.a)))) open.push([k, ...eye.toArray().map((v) => +v.toFixed(1))]);   // (the last trees or the roof: the leaves in front of them have gaps)
    }
    let low = Infinity; for (let i = 0; i < P.count; i++) if (way.getZ(i) === 7) low = Math.min(low, P.getY(i));
    const room = low - J.land.high;
    return ok(flown > 5 && !open.length && room > 2, { flown, open: open.slice(0, 6), holes: open.length, room });
  },
});

story('jungle/a-phone-can-draw-an-elite-fight', {
  about: "On each of the three high grounds, facing its Elite in the rain, the picture stays under 140 draws and 330,000 triangles: the thicket in the corners is thinned as it is grown, so nothing is seen to go.",
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { gfx, player } = G(), J = jungle(), seen = {};
    for (const [name, start] of [['veilcrane', startCrane], ['loomwalker', startLoom], ['lampback', startLamp]]) {
      start(null, { bubbles: true }); const P = player.position;
      J.rain.start(); J.rain.way.z = J.rain.along(P.x, P.z) + 9; J.rain.way.w = J.rain.way.z - 18; step(20); gfx.render();
      seen[name] = [gfx.frameInfo.calls, gfx.frameInfo.triangles, +J.meadow.reach.toFixed(2)];
    }
    return ok(Object.values(seen).every(([d, t]) => d <= 140 && t < 330000), seen);
  },
});

story('jungle/no-one-plant-covers-the-ground', {
  about: 'The low growth is a mix: from four places at least ten kinds of plant are in view, and none makes up half of it. Dewcups near the jelly brim over with nectar, Lacewings drink there, and those that find nothing sleep under a Hushbell until something comes near.',
  jungle: true,
  setup() { fresh({ bubbles: false }); stand(0, 0); },
  play() {
    const J = jungle(), A = J.animals, seen = [];
    for (const [x, z] of [[0.6, 1.2], [2.4, -2.4], [-1.6, 0.8], [-2.2, -2]]) {
      tp(x, J.land.at(x, z) + 0.01, z, 0); step(10);
      const n = J.meadow.kinds.map((K) => K.mesh.geometry.instanceCount), all = n.reduce((a, b) => a + b, 0);
      seen.push([n.filter((q) => q > 3).length, +(Math.max(...n) / all).toFixed(2)]);
    }
    const was = [J.brimmed, A.sips, A.slept]; step(60 * 40, () => J.brimmed > was[0] + 2 && A.sips > was[1] && A.slept > was[2] + 60);
    const [brimmed, sips, slept] = [J.brimmed - was[0], A.sips - was[1], A.slept - was[2]];
    return ok(seen.every(([kinds, most]) => kinds >= 10 && most < 0.5) && brimmed > 2 && sips > 0 && slept > 60, { seen, brimmed, sips, slept });
  },
});

story('jungle/plants-keep-company', {
  about: 'Plants stand as they do in a real forest, not mixed evenly: nearly half of a plant\'s neighbours in its layer are its own kind, several times what chance would give; dewcups keep to water, moss to stone, Hushbells to Lantern boughs; the biggest stand among their own; nothing tall hangs over a trail; and as much grows as if each kind stood by itself.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), at = (name) => { const s = J.spots[name], out = []; for (let i = 0; i < s.length; i += 8) if (Math.max(Math.abs(s[i]), Math.abs(s[i + 2])) < PLAY) out.push({ name, x: s[i], z: s[i + 2], size: s[i + 3] }); return out; };
    const mean = (list, f) => list.reduce((sum, p) => sum + f(p), 0) / list.length, near = (list, r) => (p) => +list.some((q) => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < r), seen = {};
    for (const layer of ['middle', 'cover']) {
      const all = Object.keys(COMPANY).filter((n) => COMPANY[n].layer === layer && J.spots[n]).flatMap(at), R = layer === 'cover' ? 0.1 : 0.16, cells = new Map(), key = (x, z) => Math.floor(x / R) * 1000 + Math.floor(z / R);
      for (const p of all) { const k = key(p.x, p.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
      for (const p of all) { let own = 0, n = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of cells.get(key(p.x + a * R, p.z + b * R)) || []) if (q !== p && Math.hypot(q.x - p.x, q.z - p.z) < R) { n++; own += q.name === p.name; } p.own = n ? own / n : 0; }
      const count = {}; for (const p of all) count[p.name] = (count[p.name] || 0) + 1;
      const big = (p) => (p.size - PLANTS[p.name].size[0]) / (PLANTS[p.name].size[1] - PLANTS[p.name].size[0]), home = all.filter((p) => p.own > 0.7), away = all.filter((p) => p.own < 0.2);
      seen[layer] = { own: mean(all, (p) => p.own), chance: Object.values(count).reduce((sum, n) => sum + (n / all.length) ** 2, 0), older: mean(home, big) - mean(away, big) };
    }
    const cover = ['tripling', 'moongrass', 'fingerfan'].flatMap(at), wet = (p) => +(J.here(p.x, p.z).pool < 0.25), stone = near([...J.stones, ...J.hearts], 0.35), lit = near(at('lantern'), 0.4);
    seen.water = mean(at('dewcup'), wet) / mean(cover, wet); seen.stone = mean(at('mosscushion'), stone) / mean(cover, stone); seen.lantern = mean(at('hushbell'), lit) / mean(cover, lit);
    seen.over = ['skyfrond', 'sailleaf', 'lantern'].flatMap(at).filter((p) => [0, 1, 2, 3].some((q) => J.here(p.x + 0.1 * Math.cos(q * Math.PI / 2), p.z + 0.1 * Math.sin(q * Math.PI / 2)).worn > 0.7)).length;
    seen.many = Object.fromEntries(['tall', 'middle', 'cover'].map((layer) => [layer, Object.keys(COMPANY).reduce((sum, n) => sum + (COMPANY[n].layer === layer && J.spots[n] ? J.spots[n].length / 8 : 0), 0)]));
    const { middle: M, cover: C, many: N } = seen;
    return ok(M.own > 0.4 && M.own > M.chance * 3 && C.own > 0.4 && C.own > C.chance * 1.7 && M.older > 0.1 && C.older > 0.1 && seen.water > 1.5 && seen.stone > 1.2 && seen.lantern > 1.5 && seen.over === 0 && N.tall > 200 && N.middle > 4200 && N.cover > 17000, seen);
  },
});

story('jungle/high-on-a-computer-grows-more', {
  about: 'High on a computer grows more plants, more kinds of them and smoother ones, seen from farther off, out of shaders that were already built. Nothing of it is made until it is asked for, all of it goes away on another tier, and a computer that cannot keep up goes without.',
  jungle: true,
  setup() { fresh({ bubbles: false }); stand(-1.6, 0.8); step(5); },
  play() {
    const { APT, gfx, tpc } = G(), J = jungle(), M = J.meadow, C = APT.camera, programs = () => APT.renderer.info.programs.length;
    M.enrich(false); const made = M.kinds.filter((K) => K.extra).length, look = (on) => { M.enrich(on); for (let i = 0; i < 20; i++) M.update(C, 0.1, 1, on ? RICH.room : 172000); gfx.render(); return { plants: M.drawn, triangles: M.triangles, kinds: M.kinds.filter((K) => K.mesh.visible).length, all: gfx.frameInfo.triangles, draws: gfx.frameInfo.calls }; };
    const plain = look(false), before = programs(), rich = look(true), after = programs(), back = look(false);
    const tall = Math.max(...Object.values(RICH_PLANTS).map((k) => k.tall * k.size[1]));
    const go = (more) => J.update(1 / 60, { player: G().player, bugs: [], elites: [], camera: C, color: new THREE.Color(), renderer: APT.renderer, glow: { hold() {} }, ...more }), was = J.spare;
    J.t = Math.max(J.t, 6); J.spare = false; go({ high: true }); const grown = M.rich; go({ high: true, slow: true }); go({ high: true }); const spared = !M.rich; J.spare = was; M.enrich(false);
    return ok(made === 0 && rich.kinds >= plain.kinds + 6 && rich.plants > plain.plants * 1.6 && rich.all < 1e6 && after === before && back.kinds === plain.kinds && Math.abs(back.triangles / plain.triangles - 1) < 0.05 && tall < 0.09 && grown && spared, { made, plain, rich, back, before, after, tall, grown, spared });
  },
});

story('jungle/nothing-pops-up', {
  about: 'As the view moves over the jungle, no plant in it appears or goes at once: each has shrunk to nearly nothing by the time it is dropped, and none is dropped close to the jelly.',
  jungle: true,
  setup() { fresh({ bubbles: false }); stand(0, 0); },
  play() {
    const { APT } = G(), J = jungle(), M = J.meadow, C = APT.camera, late = [], at = new THREE.Vector3(), look = new THREE.Vector3();
    tp(-2.2, J.land.at(-2.2, -2) + 0.01, -2, -2); step(3);
    // (shapes and pictures alike: a picture's fifth number says which kind it is, a shape's how it is turned)
    const list = (data, n, kind) => Array.from({ length: n }, (_, i) => { const a = Array.from(data.array.subarray(i * 8, i * 8 + 8)), K = kind(a); a[4] = 0; return [K.name + a, [K, a]]; });
    const drawn = () => new Map([...M.kinds.flatMap((K) => list(K.data, K.mesh.geometry.instanceCount, () => K)), ...list(M.pictures.data, M.pictures.n, (a) => M.pictures.kinds[a[4]])]);
    const check = (now, then, how) => { for (const [id, [K, a]] of now) if (!then.has(id)) {
      at.set(a[0], a[1], a[2]); const d = at.distanceTo(C.position), gone = K.far.y + (K.far.x - K.far.y) * a[7], left = 1 - THREE.MathUtils.smoothstep(d, gone * 0.82, gone);
      const ahead = (at.x - C.position.x) * look.x + (at.y - C.position.y) * look.y + (at.z - C.position.z) * look.z;
      at.project(C); if (ahead > 0 && left > 0.12 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1) late.push([how, K.name, +d.toFixed(2), +left.toFixed(2)]);
    } };
    M.fill(C, 1);
    let before = drawn(), changed = 0; const dir = C.getWorldDirection(look).clone().setY(0).normalize();
    for (let i = 0; i < 40; i++) { C.position.addScaledVector(dir, 0.03); M.fill(C, 1); const now = drawn(); check(now, before, 'came'); check(before, now, 'went'); changed += [...now.keys()].filter((k) => !before.has(k)).length; before = now; }
    const thin = Math.min(...M.kinds.map((K) => K.far.x * 0.72));
    return ok(!late.length && changed > 100 && thin > 0.45, { late: late.slice(0, 6), changed, thin });
  },
});

story('jungle/far-plants-are-pictures', {
  about: 'The plants a way off are flat pictures, all of them one draw, and those near are their own shapes: every plant in view is one or the other (both only while the one comes in over the other), and with the camera low, far over the land, the plants take under 70% of the triangles. Leaving out the plants beside the view changes no part of the picture. On High on a computer every plant keeps its shape.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { APT, tpc } = G(), { pitch } = tpc, J = jungle(), M = J.meadow, P = M.pictures, U = J.uniforms, C = APT.camera, R = APT.renderer, at = new THREE.Vector3(), seen = [], bad = { near: 0, far: 0, lost: 0, extra: 0 }; let edge = 0;
    const gl = R.getContext(), shot = () => { G().gfx.render(); const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const list = (data, n, kind) => Array.from({ length: n }, (_, i) => { const a = data.array.subarray(i * 8, i * 8 + 8), K = kind(a); return { K, id: K.name + a[0] + a[1] + a[2], past: K.picture ? at.set(a[0], a[1], a[2]).distanceTo(C.position) - P.from(K, a[7]) : 0 }; });
    const was = [U.uNight.value, U.uEmit.value, U.uHazeK.value]; P.draw(R); const kept = was.every((v, i) => v === [U.uNight.value, U.uEmit.value, U.uHazeK.value][i]);
    const blank = P.kinds.filter((K, i) => { const t = P.table[i * 3 + 2]; return !(t.x > 0.2 && t.z - t.y > 0.2 && t.z - t.y < 1); }).map((K) => K.name);   // (what is drawn on each, and the empty edge cut off it)
    const look = (on) => { M.pictured(on, R, C, 585); M.key = ''; M.fill(C, 1); return { shapes: M.kinds.flatMap((K) => list(K.data, K.mesh.geometry.instanceCount, () => K)), flat: list(P.data, P.n, (a) => P.kinds[a[4]]), triangles: M.triangles, draws: P.mesh.visible }; };
    M.enrich(false); tpc.pitch = 0.6;
    for (const [x, z] of [[0, 0], [-1.6, 0.8], [2.4, -2.4], [-2.2, -2]]) {
      tp(x, J.land.at(x, z) + 0.01, z, x); step(20);
      const all = look(false), on = look(true), ids = new Set([...on.shapes, ...on.flat].map((p) => p.id)), before = new Set(all.shapes.map((p) => p.id));
      bad.near += on.flat.filter((p) => p.past < -0.1).length; bad.far += on.shapes.filter((p) => p.past > 0.35).length;
      bad.lost += [...before].filter((id) => !ids.has(id)).length; bad.extra += [...ids].filter((id) => !before.has(id)).length + (all.flat.length || all.draws ? 1 : 0);
      seen.push([on.flat.length, on.shapes.length, +(on.triangles / all.triangles).toFixed(2)]);
      // what is left out beside the view was not in the picture: the same frame with nothing left out is no different
      const cut = shot(), wide = M.kinds.map((K) => K.wide); M.kinds.forEach((K) => { K.wide = Infinity; }); look(true); const whole = shot(); M.kinds.forEach((K, i) => { K.wide = wide[i]; });
      let off = 0; for (let i = 0; i < cut.length; i += 4) if (Math.abs(cut[i] - whole[i]) + Math.abs(cut[i + 1] - whole[i + 1]) + Math.abs(cut[i + 2] - whole[i + 2]) > 24) off++; edge = Math.max(edge, off);
    }
    tpc.pitch = pitch; const saved = seen.reduce((n, [, , k]) => n + k, 0) / seen.length;
    M.rich = true; look(true); const high = P.n; M.rich = false; look(true);   // (not `enrich`: what High grows is made once a page, and jungle/high-on-a-computer-grows-more is there to see that)
    return ok(kept && !blank.length && Object.values(bad).every((n) => n === 0) && seen.every(([n]) => n > 50) && saved < 0.7 && high === 0 && edge < 12, { seen, saved, edge, bad, blank, kept, high });
  },
});

story('jungle/plants-are-grown-before-you-reach-them', {
  about: 'Walking through the jungle, everything near the jelly already stands at its full size: plants only grow up well over a metre off, even where they stand thickest.',
  jungle: true,
  setup() { fresh({ waves: false, bubbles: false }); },
  play() {
    const { player, APT } = G(), J = jungle(), M = J.meadow, C = APT.camera, at = new THREE.Vector3(), near = [], seen = [];
    for (const [x, z] of [[2.4, -2.4], [-1.2, -1.3], [2.5, -2.2], [1.1, 1.2], [-1.7, 1.1], [0, 0.6]]) {
      tp(x, J.land.at(x, z) + 0.01, z, x); sim(0.8, ['KeyW']);
      let grown = 0;
      for (const K of M.kinds) for (let i = 0, a = K.data.array; i < K.mesh.geometry.instanceCount * 8; i += 8) {
        const d = at.set(a[i], a[i + 1], a[i + 2]).distanceTo(C.position), gone = K.far.y + (K.far.x - K.far.y) * a[i + 7], P = player.position, off = Math.hypot(a[i] - P.x, a[i + 1] - P.y, a[i + 2] - P.z);
        if (d > gone) continue;
        if (d < gone * 0.82) grown++; else { at.project(C); if (off < 1 && at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1) near.push([K.name, +off.toFixed(2)]); }
      }
      seen.push([grown, +M.reach.toFixed(2)]);
    }
    return ok(!near.length && seen.every(([n]) => n > 100), { near: near.slice(0, 6), seen });
  },
});

// One plant of a kind, alone, seen straight from above: which of 64 x 64 squares it covers. at: its 8 numbers (Meadow); half: half the width of the picture (m)
function fromAbove(name, at, half) {
  const { gfx } = G(), K = jungle().meadow.kinds.find((k) => k.name === name), R = gfx.renderer, n = 64, px = new Uint8Array(n * n * 4), target = new THREE.WebGLRenderTarget(n, n), was = R.getRenderTarget(), clear = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha();
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 3), only = new THREE.Scene(), home = K.mesh.parent, held = K.data.array.slice(0, 8), count = K.mesh.geometry.instanceCount, far = K.far.clone();
  cam.position.set(at[0], at[1] + 1.5, at[2]); cam.up.set(0, 0, -1); cam.lookAt(at[0], at[1], at[2]);
  only.add(K.mesh); K.mesh.visible = true; K.mesh.geometry.instanceCount = 1; K.far.set(9, 9);
  K.data.array.set(at); K.data.clearUpdateRanges(); K.data.needsUpdate = true;
  R.setRenderTarget(target); R.setClearColor(0, 0); R.clear(); R.render(only, cam); R.readRenderTargetPixels(target, 0, 0, n, n, px);
  R.setRenderTarget(was); R.setClearColor(clear, alpha); target.dispose();
  home.add(K.mesh); K.data.array.set(held); K.data.needsUpdate = true; K.mesh.geometry.instanceCount = count; K.far.copy(far); jungle().meadow.key = '';
  const on = []; for (let q = 0; q < n * n; q++) if (px[q * 4 + 3] > 100) on.push([at[0] + ((q % n + 0.5) / n * 2 - 1) * half, at[2] - ((Math.floor(q / n) + 0.5) / n * 2 - 1) * half]);
  return on;   // [x, z] of each square covered
}

story('jungle/no-two-plants-alike', {
  about: 'Plants of one kind differ as they do in nature: some have fewer leaves, and each leaf and petal is its own size and turned its own way. Drawn alone, a dozen clovers cover very different amounts of the picture.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), y = J.land.at(1.5, 1.5) + 0.2, cover = Array.from({ length: 12 }, (_, i) => fromAbove('tripling', [1.5, y, 1.5, 1, 0, 0, 0, (i + 0.5) / 12], 0.06).length);
    const parts = J.meadow.kinds.filter((k) => new Set(Array.from(k.mesh.geometry.attributes.aPart.array).filter((_, i) => i % 4 === 2)).size > 2).length, least = Math.min(...cover), most = Math.max(...cover);
    return ok(parts >= 10 && least > 60 && most > least * 1.5, { parts, cover });
  },
});

story('jungle/each-kind-sways-its-own-way', {
  about: 'With the jelly beside them, grass is swept over while the big leaves hardly stir, and no two kinds of plant answer it, or settle afterwards, in the same way.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), U = J.uniforms, was = U.uJ.value.clone(), y = J.land.at(1.5, 1.5) + 0.3, ways = Object.values(PLANTS).map((k) => `${k.sway} ${k.ring}`), moved = {};
    for (const name of ['moongrass', 'beadreed', 'skyfrond', 'sailleaf']) {   // how far its middle moves, for its size
      const half = PLANTS[name].tall * 1.5, middle = (x) => { U.uJ.value.set(x, y, 1.5); U.uWake.value.set(x, 1.5); let sum = 0; for (let i = 0; i < 6; i++) { const on = fromAbove(name, [1.5, y, 1.5, 1, 1, 0, 0, (i + 0.5) / 6], half); sum += on.reduce((a, q) => a + q[0], 0) / on.length / 6; } return sum; };
      moved[name] = +((middle(1.47) - middle(9)) / half).toFixed(3);
    }
    U.uJ.value.copy(was);
    return ok(new Set(ways).size === ways.length && moved.moongrass > 0.1 && moved.moongrass > moved.skyfrond * 2 && moved.moongrass > moved.sailleaf * 2 && moved.sailleaf > 0, moved);
  },
});

story('jungle/leaves-stay-out-of-the-rock', {
  about: 'Big plants at the foot of a cliff keep their leaves out of it, at rest and when the jelly brushes them toward it: seen from above, next to nothing of them is where the rock stands higher than they do.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), U = J.uniforms, was = U.uJ.value.clone(), map = U.uLand.value, { at } = J.land, out = {}, flat = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType);
    flat.image.data[0] = THREE.DataUtils.toHalfFloat(-9); flat.needsUpdate = true; U.uT.value = 0; J.wind.set(0);   // (one moment of the wind, whatever played before)
    const inRock = (land) => { let inside = 0, all = 0; U.uLand.value = land;
      for (const name of ['sailleaf', 'umbraleaf', 'skyfrond']) { const s = J.spots[name], reach = PLANTS[name].tall * 1.6;
        const beside = Array.from({ length: s.length / 8 }, (_, i) => { const p = [...s.subarray(i * 8, i * 8 + 8)], wall = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [Math.cos(q * Math.PI / 4), Math.sin(q * Math.PI / 4)]).map(([a, b]) => [a, b, at(p[0] + a * 0.12, p[2] + b * 0.12) - p[1]]).sort((a, b) => b[2] - a[2])[0]; return { p, wall }; }).filter(({ p }) => Math.max(Math.abs(p[0]), Math.abs(p[2])) < 3.3).sort((a, b) => b.wall[2] * b.p[3] - a.wall[2] * a.p[3]);
        for (const { p, wall } of beside.slice(0, 6)) {   // (the big ones by the tallest rock)
          for (const d of [0.05, 9]) { U.uJ.value.set(p[0] - wall[0] * d, p[1], p[2] - wall[1] * d); U.uWake.value.set(U.uJ.value.x, U.uJ.value.z); const on = fromAbove(name, p, reach * p[3]); all += on.length; inside += on.filter(([x, z]) => at(x, z) > p[1] + PLANTS[name].tall * p[3] + 0.02).length; }
        } }
      return +(inside / all).toFixed(3); };
    out.kept = inRock(map); out.without = inRock(flat);
    U.uLand.value = map; U.uJ.value.copy(was); U.uT.value = J.t; J.wind.set(J.t); flat.dispose();
    return ok(out.kept < 0.004 && out.without > 0.003 && out.without > out.kept * 3, out);
  },
});

story('jungle/gusts-roll-across', {
  about: 'One wind blows over the jungle: its gusts are patches of strong air that roll downwind at the set speed, so the strength seen along a line downwind two seconds later is the same pattern moved on by about 0.7 m; and the rustle in the sound bed hears the same gust as the plants.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), W = J.wind, [, speed] = LOOK.nums('jungle-wind-gusts', [0.5, 0.35]), t0 = 40, later = 2, n = 300;
    const line = (t) => { W.set(t0); const dx = W.x, dz = W.z; W.set(t); return Array.from({ length: n }, (_, i) => W.at((i - n / 2) * 0.02 * dx, (i - n / 2) * 0.02 * dz)); };
    const a = line(t0), b = line(t0 + later), heard = J.hears({ x: 0.3, z: -0.2 }).gust, here = W.at(0.3, -0.2);
    W.set(J.t);
    // how far the pattern moved: the shift (in 2 cm steps, either way) that best lines the two up
    let best = 0, err = Infinity;
    for (let k = -60; k <= 60; k++) { let e = 0, m = 0; for (let i = 60; i < n - 60; i++) { e += (b[i] - a[i - k]) ** 2; m++; } if (e / m < err) { err = e / m; best = k; } }
    const moved = +(best * 0.02).toFixed(2), most = +Math.max(...a).toFixed(2), least = +Math.min(...a).toFixed(2);
    return ok(most > 0.6 && least < 0.05 && Math.abs(moved - speed * later) < 0.1 && err < 0.01 && Math.abs(heard - here) < 1e-6, { moved, want: speed * later, err: +err.toFixed(4), most, least });
  },
});

story('jungle/plants-part-along-the-wake', {
  about: 'Once the jelly has swum past, the grass on each side of its path still leans away from that path. With no wake behind the jelly, it hardly does.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), W = J.wind, U = J.uniforms, was = U.uJ.value.clone(), wake = U.uWake.value.clone(), y = J.land.at(1.5, 1.5) + 0.3, half = PLANTS.moongrass.tall * 1.5;
    U.uT.value = 0; U.uWind.value.z = 0;
    // how far the grass's middle leans to +z, for its size: the jelly is 0.12 m further along +x, `off` m to that side of it, with a wake `tail` m long
    const lean = (off, tail) => { U.uJ.value.set(1.62, y, 1.5 + off); U.uWake.value.set(1.62 - tail, 1.5 + off); let sum = 0; for (let i = 0; i < 6; i++) { const on = fromAbove('moongrass', [1.5, y, 1.5, 1, 1, 0, 0, (i + 0.5) / 6], half); sum += on.reduce((a, q) => a + q[1] - 1.5, 0) / on.length / 6; } return sum / half; };
    const parts = (tail) => +((lean(-0.04, tail) - lean(0.04, tail)) / 2).toFixed(3), out = { wake: parts(0.35), none: parts(0) };
    W.set(J.t); U.uT.value = J.t; U.uJ.value.copy(was); U.uWake.value.copy(wake);
    return ok(out.wake > 0.1 && out.wake > out.none * 2, out);
  },
});

story('jungle/plants-bow-to-gusts', {
  about: 'Grass beside the jelly bows downwind much further while a gust goes over it than between gusts.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), W = J.wind, U = J.uniforms, was = U.uJ.value.clone(), wake = U.uWake.value.clone(), y = J.land.at(1.5, 1.5) + 0.3, half = PLANTS.moongrass.tall * 1.5, times = [];
    U.uT.value = 0;   // (the grass flutters by the night's clock too: the same moment of it whatever played before)
    for (let t = 0; t < 400; t += 0.25) { W.set(t); times.push([W.at(1.5, 1.5), t]); }
    times.sort((p, q) => p[0] - q[0]);
    const [calm, gust] = [times[0], times[times.length - 1]];
    U.uJ.value.set(1.56, y, 1.5); U.uWake.value.set(1.56, 1.5);   // (the jelly beside it, standing: no wake left over from the last story)
    // how far its middle moves downwind, against the same moment with the wind stilled (so the jelly's own push cancels out)
    const middle = () => { let sum = 0; for (let i = 0; i < 6; i++) { const on = fromAbove('moongrass', [1.5, y, 1.5, 1, 1, 0, 0, (i + 0.5) / 6], half); sum += on.reduce((s, q) => s + q[0] * W.x + q[1] * W.z, 0) / on.length / 6; } return sum; };
    const bow = ([, t]) => { W.set(t); const blown = middle(); U.uWind.value.z = 0; const still = middle(); W.set(t); return (blown - still) / half; };
    const out = { gust: +bow(gust).toFixed(3), calm: +bow(calm).toFixed(3), at: [+gust[0].toFixed(2), +calm[0].toFixed(2)] };
    W.set(J.t); U.uT.value = J.t; U.uJ.value.copy(was); U.uWake.value.copy(wake);
    return ok(gust[0] > 0.8 && calm[0] < 0.05 && out.gust > 0.05 && out.gust > out.calm * 3, out);
  },
});

story('jungle/skeins-fill-the-air', {
  about: 'Five Skeins sail over the jungle at their own heights. Wherever the jelly stays a while, one comes by every so often, and none is ever over the jelly itself.',
  jungle: true,
  setup() { fresh({ waves: false, bubbles: false }); },
  play() {
    const { player } = G(), J = jungle(), all = J.animals.skeins, high = new Set(all.map((S) => S.high.toFixed(2))), came = [], gaps = []; let near = 9;
    for (const h of J.hearts.slice(0, 3)) {
      tp(h.x + 0.5, J.land.at(h.x + 0.5, h.z) + 0.01, h.z, 0); let n = 0, since = 0;
      for (let i = 0; i < 60 * 8; i++) { G().GAME.step(1 / 8); const d = Math.min(...all.map((S) => Math.hypot(S.spine[0].x - player.position.x, S.spine[0].z - player.position.z))); if (i > 40) near = Math.min(near, d); if (d < 1.2) { n++; since = 0; } else gaps.push(++since / 8); }
      came.push(+(n / 480).toFixed(2));
    }
    return ok(all.length === 5 && high.size === 5 && came.every((n) => n > 0.15) && Math.max(...gaps) < 40 && near > 0.1, { came, longest: Math.max(...gaps), near: +near.toFixed(2) });
  },
});

story('jungle/each-corner-is-its-own', {
  about: 'Four regions share out the jungle, one to a corner: each corner has a colour of its own, and a mix of plants unlike the others.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), corners = [[-2, -2], [2, -2], [-2, 2], [2, 2]], cast = J.uniforms.uCast.value.image, names = Object.keys(J.spots);
    const mixes = corners.map(([X, Z]) => { const n = names.map((name) => { const s = J.spots[name]; let k = 0; for (let i = 0; i < s.length; i += 8) if (Math.max(Math.abs(s[i] - X), Math.abs(s[i + 2] - Z)) < 1.4) k++; return k / (s.length / 8); }), sum = n.reduce((a, b) => a + b, 0); return n.map((k) => k / sum); });
    const colours = corners.map(([X, Z]) => { const i = Math.floor((X / 9 + 0.5) * cast.width), j = Math.floor((Z / 9 + 0.5) * cast.height), k = (j * cast.width + i) * 4; return [...cast.data.slice(k, k + 3)]; });
    const apart = (list) => { let least = Infinity; for (let a = 0; a < 4; a++) for (let b = 0; b < a; b++) least = Math.min(least, list[a].reduce((s, v, i) => s + Math.abs(v - list[b][i]), 0)); return +least.toFixed(2); };
    return ok(corners.every(([x, z], i) => Math.max(...J.share(x, z)) > 0.6 && J.share(x, z)[i] > 0.6) && apart(mixes) > 0.3 && apart(colours) > 25, { mixes: apart(mixes), colours, share: corners.map(([x, z]) => J.share(x, z).map((w) => +w.toFixed(2))) });
  },
});

story('jungle/falling-water-has-a-body', {
  about: 'Wherever the river goes over an edge, on any map, the water leaves the lip in an arc, clear of the rock, and is thick from front to back; all the falls together are one draw.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), falls = fallsOf(J.land.river), meshes = [], P = J.root.getObjectByName('jungle falls').geometry.attributes, thick = [], arc = [];
    J.root.traverse((o) => { if (o.name === 'jungle falls') meshes.push(o); });
    for (const F of falls) {
      let near = Infinity, far = -Infinity;   // along the way it falls, at half height, in its middle
      for (let k = 0; k < P.position.count; k++) {
        if (P.aKind.getX(k) > 2 || Math.abs(P.aFlow.getW(k)) > 0.3 || Math.abs(P.position.getY(k) - (F.y + F.foot) / 2) > F.high * 0.12) continue;
        const x = P.position.getX(k) - F.x, z = P.position.getZ(k) - F.z, out = x * F.dir[0] + z * F.dir[1], side = Math.abs(z * F.dir[0] - x * F.dir[1]);
        if (side < F.half && out > 0 && out < F.reach + 0.15) { near = Math.min(near, out); far = Math.max(far, out); }
      }
      thick.push(+(far - near).toFixed(3)); arc.push(+((near + far) / 2 / F.reach).toFixed(2));
    }
    const maps = Array.from({ length: 6 }, (_, i) => fallsOf(makeLand(500 + i).river).length);
    return ok(falls.length > 0 && meshes.length === 1 && thick.every((t) => t > 0.04) && arc.every((a) => a > 0.6) && maps.every((n) => n > 0), { thick, arc, maps });
  },
});

story('jungle/water-bends-light-on-to-its-bed', {
  about: 'Beside a pool, the net of light the waves throw on its bed can be seen from the play camera: without it (--jungle-river-caustics at 0) over 2% of the picture is plainly darker, which the old faint 0.36 did not reach.',
  jungle: true, readback: true,
  setup() { fresh({ elites: false, bubbles: false }); const J = jungle(), p = J.pools.reduce((a, b) => (b.r > a.r ? b : a)); stand(p.x + p.r + 0.09, p.z); step(20); },
  play() {
    const { APT, gfx } = G(), gl = APT.renderer.getContext(), U = jungle().root.getObjectByName('jungle pools').material.uniforms.uBent, was = U.value, { grain } = GRADE;
    const shot = () => { gfx.render(); const a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    let on, off;
    try { GRADE.grain = 0; on = shot(); U.value = 0; off = shot(); } finally { U.value = was; GRADE.grain = grain; }
    let lit = 0; for (let i = 0; i < on.length; i += 4) if (on[i + 1] - off[i + 1] > 12) lit++;
    return ok(lit > on.length / 4 * 0.02, { caustics: was, lit, of: on.length / 4 });
  },
});

story('jungle/pools-are-hollows-full-of-water', {
  about: 'Every pool is a hollow dug in the ground, deepest in the middle, its water level inside its banks all the way round. A jelly dropping in sends waves across it that reach the far side, come back off the bank, rock the leaves floating there and die away.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), { at } = J.land, R = J.ripples, pools = J.pools.map((p) => { let bank = Infinity; for (let a = 0; a < 6.28; a += 0.2) bank = Math.min(bank, at(p.x + Math.cos(a) * (p.shore(a) + 0.04), p.z + Math.sin(a) * (p.shore(a) + 0.04)) - p.y); return { deep: +(p.y - at(p.x, p.z)).toFixed(3), bank: +bank.toFixed(3) }; });
    const p = [...J.pools].sort((a, b) => b.r - a.r)[0], far = J.water.pads.filter((l) => l.p === p), W = new THREE.Vector2();
    stand(p.x, p.z + p.r + 0.16); step(200); R.clear(); J.drip = 99; step(1);
    const still = R.slope(p.x, p.z, W).length(), tilt = () => Math.max(...far.map((l) => Math.abs(l.roll))), flat = tilt();
    R.push(p.x + p.r * 0.5, p.z, 0.04, 1);
    let reach = 0, rock = 0;
    for (let i = 0; i < 50; i++) { step(1); reach = Math.max(reach, R.slope(p.x - p.r * 0.5, p.z, W).length()); rock = Math.max(rock, tilt()); }
    step(240);
    return ok(pools.length >= 4 && pools.every((q) => q.deep > 0.02 && q.bank > -0.004) && still < 0.02 && reach > 0.08 && rock > flat + 0.01 && R.slope(p.x, p.z, W).length() < 0.08, { pools, still, reach, flat, rock, after: W.length() });
  },
});

story('jungle/the-camera-stays-out-of-the-ground', cameraOnHills('jungle'));

story('jungle/the-edge-is-a-wall', {
  about: 'All the way round, on any map, the ground stands up at least a third of a metre, too tall to jump, within a hand of where the jelly is stopped; roots cover it, closest where the river runs through; and swimming up against it sends a light along it both ways.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), P = 3.6, walls = (L) => { let least = Infinity; for (let l = -3.4; l <= 3.4; l += 0.1) for (const [x, z, X, Z] of [[P - 0.03, l, P + 0.16, l], [-P + 0.03, l, -P - 0.16, l], [l, P - 0.03, l, P + 0.16], [l, -P + 0.03, l, -P - 0.16]]) if (L.shore(x, z) > 0.25 && L.shore(X, Z) > 0.25) least = Math.min(least, L.at(X, Z) - L.at(x, z)); return +least.toFixed(2); };
    const maps = [J.land, ...Array.from({ length: 6 }, (_, i) => makeLand(700 + i))].map(walls), roots = []; J.root.traverse((o) => { if (o.name === "the wall's roots") roots.push(o); });
    const spot = [0, 0.4, 0.8, 1.2, 1.6, 2, -0.4, -0.8, -1.2, -1.6].find((z) => !J.taken(P - 0.1, z, 0.15) && J.land.slope(P - 0.1, z) < 0.5);
    stand(P - 0.25, spot); step(30); const was = J.touched, before = glow(P + 0.04, spot + 0.5) + glow(P + 0.04, spot - 0.5);
    tp(P - 0.07, J.land.at(P - 0.07, spot) + 0.01, spot, 0); let after = 0; for (let i = 0; i < 60; i++) { step(1); after = Math.max(after, Math.min(glow(P + 0.04, spot + 0.4), glow(P + 0.04, spot - 0.4))); }
    return ok(maps.every((m) => m > 0.3) && roots.length === 4 && J.touched > was && after > 0.15, { maps, roots: roots.length, spot, before, after });
  },
});

story('jungle/the-edge-roots-grow', {
  about: "The roots over the edge come down off its lip into the ground, fork, and never reach far in over the ground you play on; near the jelly they are drawn finely, further off with under a third of the triangles and no gap between, those out of view aren't drawn at all, and nothing is put together again while it stays put.",
  jungle: true,
  setup() { fresh({ bubbles: false }); step(1); },   // (as above: out of the Hollow)
  play() {
    const J = jungle(), sides = rimRoots(J.land, rng(5), noise(rng(6))), all = sides.flat(), great = all.filter((r) => r.sides === 10), forks = all.filter((r) => r.sides === 6);
    const inward = Math.max(...all.flatMap((r) => r.P.map((p) => PLAY - Math.max(Math.abs(p.x), Math.abs(p.z)) + p.r))), sound = all.every((r) => r.P.every((p) => Number.isFinite(p.x + p.y + p.z) && p.r > 0));
    const landed = great.filter((r) => { const a = r.P[0], b = r.P[r.P.length - 1]; return a.y - b.y > 0.25 && (b.y < J.land.at(b.x, b.z) + 0.03 || Math.min(Math.abs(b.x), Math.abs(b.z)) > PLAY - 0.1); }).length / great.length;   // (or it went on into the next side's rock)
    const drawn = () => J.rim.meshes.reduce((n, m) => n + m.geometry.drawRange.count / 3, 0), one = J.rim.meshes.find((m) => m.userData.spans.some((s) => s.x > 3 && s.z > 0));
    J.rim.near({ x: 0, z: 0 }, 0.9); const far = drawn(); J.rim.near({ x: 0, z: 0 }, 0.9, G().APT.camera); const seen = drawn(); J.rim.near({ x: PLAY - 0.2, z: 1 }, 0.9); const near = drawn(), was = one.geometry.index.version; J.rim.near({ x: PLAY - 0.19, z: 1 }, 0.9);
    const whole = J.rim.meshes.reduce((n, m) => n + m.userData.spans.reduce((k, s) => k + s.fine.length / 3, 0), 0);
    let split = 0; for (const m of J.rim.meshes) for (const s of m.userData.spans) { const fine = new Set(s.fine); for (let i = 0; i < s.far.length; i += 6) { if (!fine.has(s.far[i + 2]) && !fine.has(s.far[i + 5])) split++; } }   // (where a stretch drawn finely meets one that isn't, neither leaves rings out)
    return ok(sound && split === 0 && great.length > 24 && forks.length > great.length && landed > 0.8 && inward < 0.17 && far < whole / 3 && seen < far * 0.7 && near > far + 2000 && one.geometry.index.version === was, { sound, split, great: great.length, forks: forks.length, landed, inward, far, seen, near, whole });
  },
});

story('jungle/light-goes-round', {
  about: "The jungle's ring closes: a Lantern that opens sends its Glimmers down to the nearest pool, the light they give up fills it, and a full pool sends a pulse out along the roots. A bug beside a pool drains it instead.",
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), pool = J.pools.find((p) => J.lanterns.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < 1.4)), L = J.lanterns.filter((l) => J.water.nearest(l.x, l.z) === pool).sort((a, b) => Math.hypot(a.x - pool.x, a.z - pool.z) - Math.hypot(b.x - pool.x, b.z - pool.z))[0];
    stand(L.x + 0.3, L.z); J.animals.reset(L.x, L.z);
    J.animals.glimmers.slice(0, 12).forEach((g) => { g.x = g.hx = L.x; g.z = g.hz = L.z; }); pool.life = 0.5; const paid = J.water.paid;
    J.animals.release(L); step(60 * 9);
    const given = J.water.given, full = J.water.paid - paid;
    const give = J.water.give; J.water.give = () => {};                 // (the fouling alone: Glimmers still on their way would top it up)
    J.weave.clear(); pool.life = 0.9; for (let i = 0; i < 20; i++) { J.weave.spot(J.weave.fear, pool.x, pool.z, 0.2, 1); step(6); }
    J.water.give = give;
    return ok(given >= 5 && full >= 1 && pool.life < 0.6, { given, full, fouled: pool.life });
  },
});

story('jungle/roots-pass-a-warning-on', {
  about: 'Fear on a thread runs along it ahead of the bug, fainter as it goes: half a metre down the root it is felt, and as far off across bare ground it is not.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), W = J.weave, r = J.land.roads[0], step1 = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), k = Math.round(0.35 / step1), a = r[25], b = r[25 + k];
    stand(0, 0.9); J.sick.fill(false);
    for (let i = 0; i < 40; i++) { W.spot(W.fear, a[0], a[1], 0.12, 1, 0.9); step(1); }
    const along = W.read(W.fear, ...b), off = []; for (let q = 0; q < 24; q++) { const x = a[0] + Math.cos(q * 0.262) * 0.35, z = a[1] + Math.sin(q * 0.262) * 0.35; if (W.read(W.thread, x, z) < 0.1) off.push(W.read(W.fear, x, z)); }
    return ok(along > 0.13 && off.length > 0 && Math.max(...off) < along / 2, { along, off: Math.max(...off) });
  },
});

story('jungle/a-high-ground-heals', {
  about: "An Elite's high ground is sick all over while it stands. When it falls the ground clears and a ring of Afterblooms opens on it.",
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { run } = G(), J = jungle(), W = J.weave, e = run.elites.list[1], t = J.land.tops[J.stage.elites.findIndex((s) => s.kind === e.kind)], fear = () => { let n = 0; for (let q = 0; q < 8; q++) n += W.read(W.fear, t.x + Math.cos(q * 0.785) * 0.45, t.z + Math.sin(q * 0.785) * 0.45) / 8; return n; };
    step(120); const sick = fear(), was = J.blooms.length;
    e.hp = 0; e.dead = true; bus.emit('elite_defeated', { elite: e }); step(60 * 6);
    return ok(sick > 0.25 && fear() < sick / 4 && J.blooms.length >= was + 12, { sick, well: fear(), blooms: J.blooms.length });
  },
});

story('jungle/dartlings-hunt', {
  about: 'A Lacewing that drifts low past a hungry Dartling is caught in the air, the nectar it carried falls to the moss, and another comes in from out of sight.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), A = J.animals, spot = J.stage.spots[0].at; stand(spot[0] + 0.5, spot[2]);
    const d = A.byName.dartling.list[0], l = A.byName.lacewing.list[0], was = A.caught;
    for (let go = 0; go < 6 && A.caught === was; go++) {
      Object.assign(d, { x: spot[0], z: spot[2], y: spot[1], wait: 0, air: 0, hunger: 0 }); Object.assign(l, { x: spot[0] + 0.07, z: spot[2], y: spot[1] + 0.07, vx: 0, vz: 0, vy: 0, wait: 2, tx: spot[0] + 0.07, tz: spot[2], load: 0 });
      step(20);
    }
    return ok(A.caught > was, { caught: A.caught - was });
  },
});

story('jungle/it-has-its-own-sound', {
  about: 'The jungle plays its own bed, not the apartment\'s: the river is louder beside it than far off, and what sings falls silent when a bug is close and starts again after.',
  jungle: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const J = jungle(), { run, player } = G(), S = run.ambienceState(), q = J.land.river.find((p) => p.s > 2), W = J.weave;
    const bed = S.act === 'jungle' && !S.off && BEDS.jungle.length > 3 && !BEDS.jungle.some((l) => BEDS[1].includes(l)) && ONCE.jungle.length > 0;
    const by = J.hears({ x: q.x, z: q.z }).water, off = Math.min(...J.stage.spots.map((s) => J.hears({ x: s.at[0], z: s.at[2] }).water));
    stand(J.stage.start[0], J.stage.start[2]); const P = player.position; for (let i = 0; i < 200; i++) { J.t += 1 / 60; J.hears(P); } const calm = J.hears(P).calm;
    W.spot(W.fear, P.x, P.z, 0.5, 1); for (let i = 0; i < 200; i++) { J.t += 1 / 60; J.hears(P); } const hush = J.hears(P).calm;
    return ok(bed && by > 0.8 && off < by / 2 && calm > 0.8 && hush < 0.1, { bed, by, off, calm, hush });
  },
});

story('jungle/the-floor-goes-with-the-jelly', {
  about: 'The moss and what lies on it are drawn round the jelly and nowhere else; coming back to a spot, or seeing it from a step away, shows the same things in the same places; and it stays under 2 draws and 20,000 triangles, less where the plants stand thick.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); stand(0, 0); },
  play() {
    const { APT } = G(), J = jungle(), F = J.floor, R = APT.renderer, n = 128, T = new THREE.WebGLRenderTarget(n, n), scene = new THREE.Scene(), t = new THREE.Vector3(), was = J.uniforms.uJ.value.clone(), parent = F.moss.parent, clear = R.getClearAlpha();
    // looked at from straight above, 20 cm across, with the jelly's light and push out of the way
    const eye = new THREE.OrthographicCamera(-0.1, 0.1, 0.1, -0.1, 0.01, 2); eye.up.set(0, 0, -1);
    const camera = { position: new THREE.Vector3() }, P = new THREE.Vector3(), from = (x) => {
      P.set(t.x + x, t.y, t.z); camera.position.copy(P); F.update(9, P, camera, 1e6);
      R.setRenderTarget(T); R.setClearAlpha(0); R.clear(); R.render(scene, eye);
      const px = new Uint8Array(n * n * 4); R.readRenderTargetPixels(T, 0, 0, n, n, px); return px;
    }, apart = (a, b) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 24) k++; return k / (n * n); }, drawn = (a) => { let k = 0; for (let i = 3; i < a.length; i += 4) if (a[i]) k++; return k / (n * n); };
    scene.add(F.moss, F.things); J.uniforms.uJ.value.set(0, 9, 0);
    let here, gone, back, step;
    try {
      for (const s of J.stage.spots) { t.fromArray(s.at); eye.position.set(t.x, t.y + 1, t.z); eye.lookAt(t); eye.updateMatrixWorld(); here = from(0); if (drawn(here) > 0.2) break; }   // (the first place that is mossy, not a worn trail)
      gone = from(1.5); back = from(0); step = from(0.11); } finally { parent.add(F.moss, F.things); J.uniforms.uJ.value.copy(was); R.setRenderTarget(null); R.setClearAlpha(clear); T.dispose(); }
    const full = F.triangles; F.update(9, P, camera, 0); const least = F.triangles; F.update(9, P, camera, 1e6);
    const seen = { here: drawn(here), gone: drawn(gone), back: apart(here, back), step: apart(here, step), other: apart(here, gone), full, least };
    return ok(seen.here > 0.2 && seen.gone === 0 && seen.back === 0 && seen.step < 0.02 && seen.other > 0.1 && full <= 20000 && least < 14000, seen);
  },
});

story('jungle/the-mist-opens-without-a-circle', {
  about: 'The opening the jelly makes in the mist has no outline: it reaches much farther one way than another, trails behind a moving jelly, and is a different shape a few seconds later.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); stand(...Object.values(jungle().start)); step(30); },
  play() {
    const { APT } = G(), J = jungle(), U = J.uniforms, R = APT.renderer, n = 96, wide = 1.6, P = G().player.position, T = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), px = new Float32Array(n * n * 4);
    // mist lying evenly everywhere, seen from above, its thickness as a colour
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...U, uAt: { value: P } }, depthTest: false, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position, 1.0); }',
      fragmentShader: `${SHARED}\nuniform vec3 uAt; varying vec2 vAt; void main() { gl_FragColor = vec4(mistAt(uAt + vec3(vAt.x, 0.0, vAt.y) * ${(wide / 2).toFixed(2)}, 0.0, 1.0)); }` }));
    sheet.frustumCulled = false;
    const scene = new THREE.Scene().add(sheet), eye = new THREE.OrthographicCamera(), draw = () => { R.setRenderTarget(T); R.render(scene, eye); R.readRenderTargetPixels(T, 0, 0, n, n, px); R.setRenderTarget(null); return Float32Array.from({ length: n * n }, (_, i) => px[i * 4]); };
    // how far from the jelly it is still open, in 12 directions (m): half of what would lie there without it
    const reach = () => {
      const now = draw(), k = U.uMistK.value, was = U.uWake.value.x; U.uJ.value.x += 99; U.uWake.value.x += 99; const full = draw(); U.uJ.value.x -= 99; U.uWake.value.x = was;
      return Array.from({ length: 12 }, (_, a) => { let open = 0, all = 0; for (let r = 0.04; r < 0.76; r += 0.02) for (let b = -2; b <= 2; b++) { const w = (a + b / 5) * Math.PI / 6, i = Math.round((Math.cos(w) * r / wide + 0.5) * n - 0.5), j = Math.round((Math.sin(w) * r / wide + 0.5) * n - 0.5), f = full[j * n + i]; open += f - now[j * n + i]; all += k; } return open / all; });
    };
    const spread = (a) => Math.max(...a) / Math.max(0.001, Math.min(...a));
    try {
      const still = reach(); step(240); const later = reach();
      const x0 = P.x; for (let i = 0; i < 40; i++) { P.x += 0.008; U.uJ.value.copy(P); wake(U, P, 1 / 60); }
      const trail = U.uWake.value.x - P.x;
      const changed = later.reduce((s, v, i) => s + Math.abs(v - still[i]), 0) / still.reduce((s, v) => s + v, 0);
      const seen = { spread: +spread(still).toFixed(2), changed: +changed.toFixed(2), trail: +trail.toFixed(2), still: still.map((v) => +v.toFixed(2)) };
      return ok(spread(still) > 1.6 && spread(later) > 1.6 && changed > 0.1 && trail < -0.15, seen);
    } finally { T.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); }
  },
});

story('jungle/a-shower-passes-and-wakes-the-jungle', {
  about: 'A shower comes in on the wind, crosses the whole land and is gone: before it the ground is dry, under it rain falls and the insects hush, and after it the ground stays wet and dries slowly. Its first drops burst every Puffcap and fill the pools; as it leaves, the Heartroots have drunk their fill.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); stand(...Object.values(jungle().start)); step(5); },
  play() {
    const { APT } = G(), J = jungle(), { rain } = J, R = APT.renderer, P = G().player.position, T = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType }), px = new Float32Array(4);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...J.uniforms, uAt: { value: P } }, depthTest: false, vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
      fragmentShader: `${SHARED}\nuniform vec3 uAt; void main() { gl_FragColor = vec4(rainAt(uAt.xz), wetAt(uAt.xz), 0.0, 1.0); }` }));
    sheet.frustumCulled = false;
    const scene = new THREE.Scene().add(sheet), eye = new THREE.OrthographicCamera(), here = () => { R.setRenderTarget(T); R.render(scene, eye); R.readRenderTargetPixels(T, 0, 0, 1, 1, px); R.setRenderTarget(null); return { rain: px[0], wet: px[1], falls: rain.at(P.x, P.z), drawn: rain.mesh.visible }; };
    // the weather alone, a tenth of a second at a time, until its front (or its end) is `past` m beyond the jelly
    const blow = (end, past) => { for (let i = 0; i < 3000 && rain.way[end] - rain.along(P.x, P.z) < past; i++) rain.update(0.1, P, false, J); return here(); };
    try {
      const dry = here(), puffed = J.puffed; for (const p of J.puffcaps) p.ready = 0; for (const p of J.water.pools) p.life = 0.2;
      rain.wait = 0; rain.update(0.1, P, false, { showered() {} });
      const under = blow('z', 8), hush = J.hears(P).rain; step(30); const calm = J.hears(P).calm;
      const after = blow('w', 5), burst = J.puffed - puffed, pools = Math.min(...J.water.pools.map((p) => p.life));
      const drying = blow('w', 35); blow('w', 11); const drunk = J.hearts.every((h) => h.full === 1 || h.ready > J.t);
      for (let i = 0; i < 3000 && rain.way.z > -1000; i++) rain.update(0.1, P, false, { showered() {} });
      const gone = here(), waits = rain.wait;
      const seen = { dry, under, hush, calm, after, drying, gone, burst, puffcaps: J.puffcaps.length, pools, drunk, waits };
      return ok(dry.rain + dry.wet === 0 && !dry.drawn && under.rain > 0.95 && under.falls > 0.95 && under.wet > 0.95 && under.drawn && hush > 0.95 && calm < 0.8
        && after.rain < 0.05 && after.wet > 0.9 && drying.wet > 0.2 && drying.wet < 0.8 && gone.wet === 0 && !gone.drawn
        && burst >= J.puffcaps.length && J.puffcaps.every((p) => p.ready > 0) && pools >= 0.5 && drunk && waits > 60, seen);
    } finally { rain.clear(); rain.wait = Infinity; T.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); }
  },
});

story('jungle/a-shower-stays-out-of-the-fight', {
  about: 'In the thick of a shower the rain is a light drizzle that falls behind the fight: some of the picture brightens with it, but next to nothing round the jelly does.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); stand(...Object.values(jungle().start)); step(30); },
  play() {
    const { gfx, APT } = G(), { rain } = jungle(), gl = gfx.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, P = G().player.position, seen = [], grain = gfx.composer.passes.at(-1).material.uniforms.grain, had = grain?.value;
    const shot = () => { const px = new Uint8Array(w * h * 4); gfx.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    try {
      if (grain) grain.value = 0;
      rain.start(); rain.way.z = rain.along(P.x, P.z) + 9; rain.way.w = rain.way.z - 18;
      for (let i = 0; i < 4; i++) {
        step(11); const on = shot(), drawn = rain.mesh.visible; rain.mesh.visible = false; const off = shot(); rain.mesh.visible = true;
        const q = V(P.x, P.y + 0.04, P.z).project(APT.camera), cx = (q.x + 1) / 2 * w, cy = (q.y + 1) / 2 * h; let near = 0, all = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (on[k] + on[k + 1] + on[k + 2] - off[k] - off[k + 1] - off[k + 2] < 24) continue; all++; if (Math.abs(x - cx) < h * 0.2 && Math.abs(y - cy) < h * 0.2) near++; }
        seen.push({ drawn, near: +(near / (h * h * 0.16) * 100).toFixed(3), all: +(all / (w * h) * 100).toFixed(3) });   // (percent of the pixels there)
      }
    } finally { if (grain) grain.value = had; rain.clear(); }
    const near = +(seen.reduce((a, s) => a + s.near, 0) / seen.length).toFixed(3);   // (on average: a lone streak far behind the jelly is fine)
    return ok(near < 0.1 && seen.every((s) => s.drawn && s.all < 1) && seen.some((s) => s.all > 0.01), { near, seen });
  },
});

story('jungle/rain-barely-stirs-the-leaves', {
  about: 'Rain only makes the leaves nod, slowly and a little: with the wind the same, the picture changes from one moment to the next hardly more under a shower than just after it.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); stand(...Object.values(jungle().start)); step(30); },
  play() {
    const { gfx, APT } = G(), J = jungle(), { rain } = J, U = J.uniforms, gl = gfx.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, P = G().player.position, { grain } = GRADE;
    const shot = (t) => { const px = new Uint8Array(w * h * 4); U.uT.value = t; gfx.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    // how much of the picture changes in a tenth of a second (mean step of a colour, 0..255), with the shower's end this far past the jelly (the leaves are about as wet either way, so only the rain differs)
    const stir = (past) => {
      rain.way.set(1, 0, P.x + 40, P.x + past); let sum = 0;
      for (let i = 0; i < 4; i++) { const a = shot(J.t + i * 1.7), b = shot(J.t + i * 1.7 + 0.1); for (let k = 0; k < a.length; k++) sum += Math.abs(a[k] - b[k]); }
      return +(sum / (4 * w * h * 3)).toFixed(4);
    };
    const plants = new Set(J.meadow.kinds.map((k) => k.mesh)), hidden = [];
    try {
      GRADE.grain = 0;
      APT.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.visible && !plants.has(o) && !o.children.length) { o.visible = false; hidden.push(o); } });   // (only the plants)
      const pours = stir(-12), after = stir(12);
      return ok(after > 0 && pours < after * 1.25, { pours, after, times: +(pours / after).toFixed(2) });
    } finally { for (const o of hidden) o.visible = true; GRADE.grain = grain; U.uT.value = J.t; rain.clear(); }
  },
});

story('jungle/mist-takes-the-light-beneath-it', {
  about: 'Mist over something that glows takes its colour: over the brightest spot on the ground it is lit well above the mist where nothing glows, and leans the way that light does.',
  jungle: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const { APT } = G(), U = jungle().uniforms, R = APT.renderer, M = U.uGlowMap.value.image, T = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType }), px = new Float32Array(4), at = new THREE.Vector2();
    let best = 0, most = -1, dark = 0, least = 1e9; for (let k = 0; k < M.width * M.height; k++) { const v = M.data[k * 4] + M.data[k * 4 + 1] + M.data[k * 4 + 2]; if (v > most) { most = v; best = k; } if (v < least) { least = v; dark = k; } }
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...U, uAt: { value: at } }, depthTest: false, vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }', fragmentShader: `${SHARED}\nuniform vec2 uAt; void main() { gl_FragColor = vec4(mistLit(texture2D(uGlowMap, uAt).rgb * 3.0 * uEmit), 1.0); }` })); sheet.frustumCulled = false;
    const scene = new THREE.Scene().add(sheet), eye = new THREE.OrthographicCamera(), mist = (k) => { at.set((k % M.width + 0.5) / M.width, (Math.floor(k / M.width) + 0.5) / M.height); R.setRenderTarget(T); R.render(scene, eye); R.readRenderTargetPixels(T, 0, 0, 1, 1, px); R.setRenderTarget(null); return [px[0], px[1], px[2]]; };
    try {
      const lit = mist(best), plain = mist(dark), sum = (a) => a[0] + a[1] + a[2], added = lit.map((v, i) => v - plain[i]), glow = [0, 1, 2].map((i) => M.data[best * 4 + i]);
      const top = (a) => a.indexOf(Math.max(...a));
      return ok(sum(lit) > sum(plain) * 1.5 && top(added) === top(glow), { lit, plain, added, glow });
    } finally { T.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); }
  },
});

story('jungle/night-has-pools-of-light', {
  about: 'The jungle is a dark night lit in pools: seen from above, the ground right round the jelly is far brighter (over 1.7 times, softened as the scenery is) than open ground two metres off with nothing glowing on it, and even that dark ground is not black.',
  jungle: true, readback: true,
  setup() {
    fresh({ bubbles: false });
    const J = jungle(), G = J.uniforms.uGlowMap.value.image, glowAt = (x, z) => { const i = Math.round((x / (2 * HALF) + 0.5) * G.width - 0.5), j = Math.round((z / (2 * HALF) + 0.5) * G.height - 0.5), k = (j * G.width + i) * 4; return G.data[k] + G.data[k + 1] + G.data[k + 2]; };
    this.glowAt = glowAt;
    // a flat dry spot with nothing glowing within half a metre (the pool is the jelly's own)
    let spot = null;
    for (let r = 0; r < 2.4 && !spot; r += 0.2) for (let a = 0; a < 12 && !spot; a++) {
      const x = Math.cos(a * 0.52) * r, z = Math.sin(a * 0.52) * r;
      if (J.land.water(x, z) > 0.002 || J.land.slope(x, z) > 0.3) continue;
      let lit = 0; for (let b = 0; b < 8; b++) for (const d of [0.15, 0.3, 0.5]) lit = Math.max(lit, glowAt(x + Math.cos(b * 0.785) * d, z + Math.sin(b * 0.785) * d));
      if (lit < 3) spot = [x, z];
    }
    this.spot = spot; stand(...spot); step(30);
  },
  play() {
    const { APT } = G(), J = jungle(), R = APT.renderer, n = 160, wide = 5.2, [x0, z0] = this.spot, y0 = J.land.at(x0, z0);
    const T = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), scene = new THREE.Scene(), ground = J.root.children.filter((o) => ['jungle ground', 'the ground far off', 'what lies along the trails'].includes(o.name)), haze = J.uniforms.uHazeK.value;
    const eye = new THREE.OrthographicCamera(-wide / 2, wide / 2, wide / 2, -wide / 2, 0.01, 4); eye.position.set(x0, y0 + 0.6, z0); eye.up.set(0, 0, -1); eye.lookAt(x0, y0, z0); eye.updateMatrixWorld();
    const px = new Float32Array(n * n * 4);
    scene.add(...ground); J.uniforms.uHazeK.value = 0;   // (the light on the ground, not the far haze)
    try { R.setRenderTarget(T); R.clear(); R.render(scene, eye); R.readRenderTargetPixels(T, 0, 0, n, n, px); } finally { J.root.add(...ground); J.uniforms.uHazeK.value = haze; R.setRenderTarget(null); T.dispose(); }
    const near = [], far = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const dx = ((i + 0.5) / n - 0.5) * wide, dz = -((j + 0.5) / n - 0.5) * wide, r = Math.hypot(dx, dz), k = (j * n + i) * 4, L = 0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2];
      if (r > 0.06 && r < 0.22) near.push(L);
      else if (r > 1.6 && r < 2.5 && this.glowAt(x0 + dx, z0 + dz) < 2 && J.land.water(x0 + dx, z0 + dz) < 0.002) far.push(L);
    }
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length; far.sort((a, b) => a - b);
    const seen = { spot: this.spot.map((v) => +v.toFixed(2)), near: +mean(near).toFixed(4), far: +mean(far).toFixed(4), darkest: +far[Math.floor(far.length * 0.05)].toFixed(4), farPixels: far.length };
    seen.ratio = +(seen.near / seen.far).toFixed(2);
    return ok(far.length > 2000 && seen.ratio > 1.7 && seen.darkest > 0.004, seen);
  },
});

story('jungle/a-cliff-feathers-the-moonlight', {
  about: 'A raised shelf stops a shaft. Its cast shadow tapers across the ground without bleeding into trails or soil.',
  jungle: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = jungle().beams, m = jungle().uniforms.uMoonDir.value;
    // A half-metre step across the moon's path, with a straight side to measure.
    const shelf = (x, z) => x * m.x + z * m.z > 0.45 ? 0.5 : 0;
    const land = B.land;
    let reach;
    try { B.land = { at: shelf }; reach = B.clearLength(0, 0, 0); } finally { B.land = land; }
    const canvas = document.createElement('canvas'), n = 2 * N;
    canvas.width = canvas.height = n;
    const q = canvas.getContext('2d');
    shadePicture({ at: (x, z) => x > 0 && z > 0 ? 0.5 : 0 }, V(1, 0.5, 0), q, n);
    const strip = q.getImageData(n / 2 - 15, n / 2 - 5, 1, 10).data, shade = [];
    for (let i = 0; i < strip.length; i += 4) shade.push(strip[i + 1]);
    const clean = strip.every((v, i) => i % 2 || !v);
    return ok(reach > 0.35 && reach < 0.55 && clean && shade[0] === 0 && shade[9] > 150 &&
      shade.slice(1).every((v, i) => v >= shade[i] && v - shade[i] < 90), { reach, shade, clean });
  },
});

story('jungle/moon-beams-fall-on-moonlit-ground', {
  about: 'One or two broad, faint shafts of moonlight slant down to the brightest moonlit patches near the jelly, none on dim ground, well apart, and thin out before a hillside can cut them off. Low has none, and all of them, dust and all, cost one draw.',
  jungle: true,
  setup() { fresh({ bubbles: false }); stand(0.6, 0.9); for (const s of jungle().beams.slots) s.want = s.k = 0; },   // (a beam the story before left standing stays as long as it is in view, however far off)
  play() {
    const { gfx, player, APT } = G(), J = jungle(), B = J.beams, P = player.position;
    step(420);
    const on = B.slots.filter((s) => s.want && s.k > 0.5), lit = on.map((s) => +B.canopy(s.x, s.z).toFixed(2));
    let all = 0, n = 0; for (let x = -1; x <= 1; x += 0.1) for (let z = -1; z <= 1; z += 0.1) { all += B.canopy(P.x + x, P.z + z); n++; }
    const near = on.every((s) => Math.hypot(s.x - P.x, s.z - P.z) < 2.6 && s.y > J.land.at(s.x, s.z) - 0.01);
    const U = B.mesh.material.uniforms, ends = on.map((s) => {
      const reach = U.uReach.value[B.slots.indexOf(s)], d = J.uniforms.uMoonDir.value;
      for (let t = 0.1; t < reach - 0.001; t += 0.05) if (J.land.at(s.x + d.x * t, s.z + d.z * t) >= s.y + d.y * t) return true;
      return reach < 0.44;
    }),
      apart = on.length < 2 ? 9 : +Math.hypot(on[0].x - on[1].x, on[0].z - on[1].z).toFixed(2);
    gfx.render(); const drawn = gfx.frameInfo.calls; B.mesh.visible = false; gfx.render(); const more = drawn - gfx.frameInfo.calls;
    const was = gfx.quality; let low;
    try { gfx.quality = 'low'; step(1); low = B.mesh.visible; } finally { gfx.quality = was; }
    step(1);
    return ok(on.length >= 1 && on.length <= 2 && U.uLand === J.uniforms.uLand && !ends.some(Boolean) && apart > 1 && U.uWidth.value > 0.2 && lit.every((c) => c > 0.65 && c > all / n) && lit.reduce((a, c) => a + c, 0) / lit.length > all / n + 0.2 && near && more === 1 && B.mesh.visible && !low , { beams: on.length, lit, ground: +(all / n).toFixed(2), near, ends, apart, more, low });
  },
});

story('jungle/its-noise-has-no-edge', {
  about: 'The noise that the mist, the moss and the water are drawn from repeats without a seam: across its edge it changes no more than anywhere else, so no straight line shows on the ground.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const { data, width: n } = G().APT.jungle.uniforms.uNoise.value.image, seams = [];
    for (let c = 0; c < 4; c++) for (const [along, over] of [[1, n], [n, 1]]) {
      const step = (k) => { let sum = 0; for (let i = 0; i < n; i++) sum += Math.abs(data[(i * over + ((k + 1) % n) * along) * 4 + c] - data[(i * over + k * along) * 4 + c]); return sum / n; };
      let all = 0; for (let k = 0; k < n; k++) all += step(k) / n; seams.push(+(step(n - 1) / all).toFixed(2));
    }
    return ok(seams.every((s) => s < 1.6), { seams });
  },
});

// each new act is as long as its apartment act, and fills up at its pace
for (const [world, A, night] of [['jungle', STAGE1, 260], ['mire', STAGE2, 260], ['shore', STAGE3, 260], ['coast', STAGE4, 180]]) story(`${world}/timed-like-act-${A.id}`, {
  about: `Its Boss comes after ${night} s, as in the apartment's act ${A.id} (there the stage door opens, in act 4), and not before; its clock, its Treasures' times, how many bugs come and the XP they drop are that act's too. (Its Treasures come inside a Blight and wait for good: src/stories/blights.js.)`,
  [world]: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, treasures: true }); },
  play() {
    const { run } = G(), S = run.stage, same = ['duration', 'clock', 'bugs', 'xpMult'].filter((k) => JSON.stringify(S[k]) !== JSON.stringify(A[k]));
    const timed = JSON.stringify(S.treasures) === JSON.stringify({ at: A.treasures.at, stay: 22, beyond: 1.8, within: 5.4 });
    run.treasureTimesLeft = [];
    run.t = night - 1; step(30); const before = run.phase; step(60);
    return ok(!same.length && timed && S.duration === night && before === 'explore' && run.phase === 'intro', { differs: same, treasures: S.treasures, night: S.duration, before, after: run.phase });
  },
});

// a Treasure is a trip, never on top of you and never right across the map: from the middle, the sides and the corners it turns up 1.8 to 5.4 m away
const BUILD = { jungle: buildJungle, mire: buildMire, shore: buildShore, coast: buildCoast };
for (const world of Object.keys(BUILD)) story(`${world}/treasures-turn-up-within-reach`, {
  about: 'From the middle, each side and each corner, a new Treasure is a quarter to three quarters of the map from the jelly (1.8 m or more in a straight line, 5.4 m or less on foot), about half the map on average, with at least three places to choose from and never the last one again; two more maps, from other seeds, have as many.',
  [world]: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    const { run, player, enemies, APT } = G(), at = [-3.3, 0, 3.3].flatMap((x) => [-3.3, 0, 3.3].map((z) => [x, z])), bad = [], few = {}, twice = []; let far = 0, least = 9, sum = 0, n = 0;
    for (const [x, z] of at) {
      tp(x, APT.jungle.land.at(x, z) + 0.01, z, 0); for (let i = 0; i < 400; i++) enemies.nav.update(1 / 30, player.position);   // (the floor map, flooded from here)
      run.lastTreasureSpot = null; run.recentTreasureSpots = []; const seen = new Set();
      for (let i = 0; i < 60; i++) {
        const s = run.nextTreasureSpot(); if (s === run.lastTreasureSpot) twice.push([x, z]); const P = player.position, line = Math.hypot(s.at[0] - P.x, s.at[2] - P.z), walk = enemies.nav.distAt(s.at[0], s.y, s.at[2], 0.069), d = walk < Infinity ? Math.max(line, walk) : line;
        sum += d; n++; if (d > 5.4 || line < 1.8) bad.push([x, z, +d.toFixed(2)]);
        far = Math.max(far, d); least = Math.min(least, line); seen.add(s); if (i % 2) { run.lastTreasureSpot = s; run.recentTreasureSpots = [s.label]; }
      }
      if (seen.size < 3) few[`7: ${x}, ${z}`] = seen.size;
    }
    stub(bus, 'on', () => () => {}); const kept = [{ ...hills }, { ...corruption }];   // (built out of sight, as in shore-plants.js)
    for (const seed of [3, 12]) { const { spots } = BUILD[world](new THREE.Scene(), seed).stage; for (const [x, z] of at) { const n = spots.filter((s) => { const d = Math.hypot(s.at[0] - x, s.at[2] - z); return d > 1.8 && d < 5.4; }).length; if (n < 3) few[`${seed}: ${x}, ${z}`] = n; } }
    Object.assign(hills, kept[0]); Object.assign(corruption, kept[1]);
    const mean = +(sum / n).toFixed(2);
    return ok(!bad.length && !twice.length && !Object.keys(few).length && mean > 3 && mean < 4.2, { mean, bad: bad.slice(0, 5), twice: twice.slice(0, 5), few, far: +far.toFixed(2), least: +least.toFixed(2), spots: run.spots.length });
  },
});

// a light from the Elderbell runs ahead of each, and gets there as it is due
for (const world of ['jungle', 'mire', 'shore', 'coast']) story(`${world}/a-light-leads-to-each-treasure`, {
  about: 'Before a scheduled Treasure one ball of gold light leaves the Elderbell (after the jungle: comes in along its root, 7 m of the way at most) and passes within half a metre of the jelly, on to where the pod opens as it ends, on time to the frame from every corner, at 0.5 to 0.65 m/s however far. The teal lights dim as it goes and come back. A first run\'s first Treasure, and one never reached before the Boss, send none or take it back.',
  [world]: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, treasures: true }); },
  play() {
    const { run, player, APT } = G(), J = APT.jungle, S = J.sower, bad = [], secs = [], teal = J.uniforms.uPulse.value.clone(), active = () => (run.blight.active ? run.blight : null); let dim = 1, head = V(0, 0, 0);
    for (const [x, z] of [[-3.3, -3.3], [3.3, 0.4], [0.4, 3.3], [3.2, 3.2], [0.9, 0.5]]) {
      run.blight.hide(); run.unsow(); run.t = 51; run.treasureTimesLeft = [66]; tp(x, J.land.at(x, z) + 0.01, z, 0);
      let near = 9, from = null, pod = null, sent = S.sent;
      for (let i = 0; i < 940 && !pod; i++) { step(1); if (S.sent > sent && S.on) { S.head(head); from ??= [run.t, Math.hypot(head.x, head.z), Math.min(...S.roads[0].line.map(([a, b]) => Math.hypot(a - head.x, b - head.z)))]; near = Math.min(near, Math.hypot(head.x - player.position.x, head.z - player.position.z)); dim = Math.min(dim, J.uniforms.uPulse.value.g / teal.g); } pod = active(); }
      const late = pod ? run.t - 66 : 9, gap = pod ? Math.hypot(head.x - pod.pos.x, head.z - pod.pos.z) : 9, pace = S.long / S.secs; secs.push(+S.secs.toFixed(2));
      if (!pod || !from || Math.abs(late) > 0.05 || gap > 0.06 || near > 0.5 || (world === 'jungle' ? from[1] > 0.75 : S.long < 6.5 && from[2] > 0.1) || pace < 0.5 || pace > 0.65) bad.push({ at: [x, z], late, gap, near, from, pace, long: S.long });
    }
    const back = () => Math.abs(J.uniforms.uPulse.value.g - teal.g) < 1e-6; step(480); const over = !S.on && back();
    // the Boss comes while one is on its way: it is gone, and the teal is back
    run.blight.hide(); run.treasureTimesLeft = [run.t + 1]; step(20); const out = S.on; run.unsow(); const gone = !S.on && !run.sown && back(); run.treasureTimesLeft = [];
    // a first run's first one is right by the jelly
    run.firstRun.giftGiven = false; run.treasureTimesLeft = [run.t + 1]; const was = S.sent; step(90); const gift = S.sent === was; run.firstRun.giftGiven = true;
    return ok(!bad.length && dim < 0.5 && over && out && gone && gift, { bad, secs, dim: +dim.toFixed(2), over, out, gone, gift });
  },
});

// ... and its bugs are that act's: the same kinds, Health, nests and hits. A Boss's hit there takes just its number; what else hurts (Elites, the ground) keeps its own
for (const [world, A] of [['jungle', STAGE1], ['mire', STAGE2], ['shore', STAGE3], ['coast', STAGE4]]) story(`${world}/bugs-are-act-${A.id}s`, {
  about: `The bugs that come out at night are the apartment's act ${A.id}'s, with the Health they have there, as many Wasp nests, and hits that do what they do there. The Boss's take just their number, and an Elite's hit does not change with either.`,
  [world]: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); },
  play() {
    restore();   // (fresh() has every hit do 1 x its number: here they do what they do in play)
    const { run } = G(), S = run.stage, night = (T) => stageBugs({ ...T, boss: null }).sort(), kinds = night(S), hits = [], same = ['toughness', 'bugs', 'xpMult'].filter((k) => (S[k] ?? 1) !== (A[k] ?? 1)); stub(run, 'hit', (n) => hits.push(+n.toFixed(3)));
    const e = spawn(kinds[0], V(...S.start).add(V(0, 0.3, 0)));
    for (const by of [{ source: kinds[0], from: e.id }, { source: 'missile', unit: kinds[0] }, { source: 'boss' }, { source: S.elites[0].kind }]) bus.emit('damage_taken', { targetId: PLAYER, amount: 10, ...by });
    const others = world === 'coast' ? 1 : STAGE1.power, boss = 1;
    return ok(kinds.join() === night(A).join() && !same.length && S.nests?.count === A.nests?.count && S.nests?.from === A.nests?.from && hits.join() === [10 * A.power, 10 * A.power, 10 * boss, 10 * others].join(), { kinds, differs: same, hits, bugs: A.power, boss, others });
  },
});

story('jungle/its-colours-sit-back-from-a-fight', calmScenery('jungle', [[2.15, 1.47, 0.6], [-2.35, 1.11, 2.7]]));

story('jungle/its-last-minute-says-what-is-coming', {
  about: 'In the jungle\'s last minute what sings falls quiet one kind at a time and stays quiet; three times roots come up round the jelly, tighter each time, and sink again; twice something very long goes by through the undergrowth, never out of the soil within a third of a metre of the jelly, and it is seen: seconds of it are on the screen. With Reduce effects there is only the quiet. None of it hurts or holds the jelly, and a new night begins without it.',
  jungle: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { run, player, APT } = G(), J = APT.jungle, L = J.lastMinute, P = player.position, order = [], tight = []; tp(1.3, J.land.at(1.3, 1.6) + 0.02, 1.6);
    const from = P.clone(), health = run.health, roots = J.grab.mesh, body = L.passing.mesh; let shown = 0, was = false, went = 0, seen = false, near = 9, over = 9; step(2); const before = Object.values(J.hears(P).still).join() === '0,0,0,0' && !roots.visible && !body.visible;
    run.t = run.duration - 57;
    step(60 * 56, () => {
      for (const [k, v] of Object.entries(J.hears(P).still)) if (v >= 1 && !order.includes(k)) order.push(k);
      if (roots.visible) { let r = 9; const p = roots.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 30) r = Math.min(r, Math.hypot(p[i] - P.x, p[i + 2] - P.z)); if (!was) tight.push(9); tight[tight.length - 1] = Math.min(tight[tight.length - 1], r); } was = roots.visible;
      if (body.visible) { const C = APT.camera, q = body.geometry.attributes.position.array; let on = false; C.updateMatrixWorld(); for (let i = 0; i < q.length && !on; i += 24) if (q[i + 1] > J.land.at(q[i], q[i + 2]) + 0.01) { const v = V(q[i], q[i + 1], q[i + 2]).project(C); on = v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95; } if (on) shown++; }
      if (body.visible) { if (!seen) went++; const p = body.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 9) { const d = Math.hypot(p[i] - P.x, p[i + 2] - P.z); if (p[i + 1] > J.land.at(p[i], p[i + 2]) + 0.01) { near = Math.min(near, d); over = Math.min(over, d); } } } seen = body.visible;
      return run.phase !== 'explore';
    });
    const still = run.phase === 'explore' && P.distanceTo(from) < 0.05 && run.health === health; fresh({ elites: false, bubbles: false, lash: false }); step(2); const after = Object.values(J.hears(P).still).join() === '0,0,0,0' && !roots.visible && !body.visible;
    stub(juice, 'calm', true); run.t = run.duration - 50; let calm = 0; step(60 * 49, () => { if (roots.visible || body.visible) calm++; return run.phase !== 'explore'; }); const quiet = J.hears(P).still.low > 0.9;
    return ok(before && shown > 300 && !calm && quiet && order.join() === 'far,peep,high,low' && tight.length === 3 && tight[0] > tight[1] && tight[1] > tight[2] && tight[2] > 0.05 && went === 2 && near > 0.33 && near < 3 && still && after, { before, shown, calm, quiet, order, tight: tight.map((v) => +v.toFixed(3)), went, near: +near.toFixed(3), still, after });
  },
});
