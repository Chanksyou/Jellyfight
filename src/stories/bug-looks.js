// How bugs look apart from what they do: the glow that dims underneath and each bug's own size (enemies.js standOut, spawn)
import { LOOK } from '../look.js';
import * as THREE from 'three';
import { G, fresh, near, ok, spawn, step, story, tp } from './kit.js';
import { mats } from '../critters.js';
import { DIRS } from '../shadow-casts.js';
import { Solid } from '../elite-solid.js';

story('content/look-lists-take-commas', {
  about: 'A list in look.css may be split by spaces or commas (not those inside rgb(…)), and every list there that starts with a hex colour holds only hex colours and plain values: one that can\'t be read leaves a piece in the colour of the last thing that burst.',
  setup() {},
  play() {
    const read = (v) => LOOK.list.call({ vars: { v } }, 'v', null).join('|');
    const reads = read('#fff, #abc') === '#fff|#abc' && read('#fff #abc ,#123') === '#fff|#abc|#123' && read('rgb(1, 2, 3), #fff rgba(0,0,0,.5)') === 'rgb(1, 2, 3)|#fff|rgba(0,0,0,.5)' && LOOK.nums.call({ vars: { v: '1, 2 3' }, list: LOOK.list }, 'v', null).join() === '1,2,3';
    const bad = Object.keys(LOOK.vars).filter((k) => LOOK.vars[k].startsWith('#') && LOOK.list(k).some((c) => c[0] === '#' && !/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)));
    return ok(reads && !bad.length, { reads, bad });
  },
});

const glowOf = (root) => { const out = []; root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.userData.standOut) out.push(m); }); return out; };

story('bugs/glow-is-dimmer-underneath', {
  about: 'A bug\'s glow dims on faces turned down (look.css --bug-glow-ground) so it sits on the floor, and is scaled by --bug-glow-scale; an Elite\'s glow stays even, and so do the cartoon eyes bugs share with Elites. The dimming is a uniform, so both share one shader.',
  setup() { fresh({ bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const want = LOOK.num('bug-glow-ground', 1);
    const eliteMats = G().run.elites.list.flatMap((e) => glowOf(e.model.group)), shared = new Set(eliteMats.flatMap((m) => [m, m.userData.instancedTwin]));
    const bug = glowOf(spawn('roach', near(0.3, 0), { still: true }).mesh).filter((m) => !shared.has(m));   // its eyes are the Elites' (angryEyes)
    const sh = { uniforms: {}, fragmentShader: '#include <common>\n#include <emissivemap_fragment>', vertexShader: '' };
    bug[0].onBeforeCompile.call(bug[0], sh);
    const dims = sh.fragmentShader.includes('mix(1.0, soUp, uStandOut.w)') && sh.uniforms.uStandOut.value.w === want;
    return ok(want > 0 && bug.length > 0 && bug.every((m) => m.userData.standOut.ground === want && m.userData.standOut.base <= LOOK.num('bug-glow', 0.35) * LOOK.num('bug-glow-scale', 1) + 1e-6) && eliteMats.length > 0 && eliteMats.every((m) => !m.userData.standOut.ground) && dims,
      { bugMats: bug.length, eliteMats: eliteMats.length, want, dims });
  },
});

story('bugs/sizes-vary-but-hitboxes-do-not', {
  about: 'Twenty Cockroaches are drawn at different sizes, all within --bug-size-vary of their kind\'s size, while every one keeps the same hit radius.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const v = LOOK.num('bug-size-vary', 0.06), es = [];
    for (let i = 0; i < 20; i++) es.push(spawn('roach', near(0.3 + 0.05 * (i % 5), 0.1 * Math.floor(i / 5)), { still: true }));
    const k = es.map((e) => e.baseScale / e.model.value.size), lo = Math.min(...k), hi = Math.max(...k);
    return ok(lo >= 1 - v - 1e-6 && hi <= 1 + v + 1e-6 && hi - lo > v && es.every((e) => e.r === es[0].r), { lo: +lo.toFixed(3), hi: +hi.toFixed(3), r: es[0].r });
  },
});

story('bugs/finer-shapes-keep-their-paint', {
  about: 'The act 2 and 3 bugs\' sculpted parts (critter-kit.js sculpt) keep every painted uv of the sphere they came from, and take real shapes: the House spider\'s carapace is narrower at the head than across its middle, and its abdomen tapers to the spinnerets.',
  setup() {},
  async play() {
    const THREE = await import('three'), { sculpt } = await import('../critter-kit.js');
    const plain = new THREE.SphereGeometry(1, 12, 8), done = sculpt(new THREE.SphereGeometry(1, 12, 8), (p) => { p.y *= 0.5; });
    const sameUv = done.attributes.uv.array.every((v, i) => v === plain.attributes.uv.array[i]);
    const e = spawn('spider', G().player.position.clone().add(new THREE.Vector3(0.3, 0, 0)), { still: true });
    const cara = e.mesh.getObjectByName('carapace'), abd = e.mesh.getObjectByName('abdomen');
    const widthAt = (geo, z, tol) => { const p = geo.attributes.position; let w = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < tol) w = Math.max(w, Math.abs(p.getX(i))); return w; };
    cara.geometry.computeBoundingBox(); abd.geometry.computeBoundingBox();
    const cb = cara.geometry.boundingBox, ab = abd.geometry.boundingBox;
    const headW = widthAt(cara.geometry, cb.max.z - 0.1 * (cb.max.z - cb.min.z), 0.03), midW = widthAt(cara.geometry, (cb.max.z + cb.min.z) / 2, 0.03);
    const tipW = widthAt(abd.geometry, ab.min.z + 0.15 * (ab.max.z - ab.min.z), 0.04), fullW = widthAt(abd.geometry, (ab.max.z + ab.min.z) / 2 - 0.1, 0.04);
    return ok(sameUv && headW < midW * 0.75 && tipW < fullW * 0.7, { sameUv, headW: +headW.toFixed(3), midW: +midW.toFixed(3), tipW: +tipW.toFixed(3), fullW: +fullW.toFixed(3) });
  },
});

story('bugs/each-bug-has-its-own-shade', {
  about: 'Every bug of a kind takes its own very subtle shade (look.css --bug-tint-light, --bug-tint-warm) on its body, drawn through the same instanced draws: twenty Cockroaches differ, every shade within the range, their eyes untouched, and no draw or shader is added.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { batcher, GAME } = G(), L = LOOK.num('bug-tint-light', 0.04), W = LOOK.num('bug-tint-warm', 0.02);
    const one = spawn('roach', near(0.3, 0), { still: true }); GAME.step(1 / 60); GAME.render();
    const groups = batcher.all.filter((g) => g.n).length, progs = G().APT.renderer.info.programs.length;
    const es = [one];
    for (let i = 1; i < 20; i++) es.push(spawn('roach', near(0.3 + 0.05 * (i % 5), 0.1 * Math.floor(i / 5)), { still: true }));
    GAME.step(1 / 60); GAME.render();
    const tints = es.map((e) => e.model.value.tint.clone()), lits = tints.map((c) => c.g);
    const inRange = tints.every((c) => Math.abs(c.g - 1) <= L + 1e-6 && Math.abs(c.r / c.g - 1) <= W + 1e-6 && Math.abs(c.b / c.g - 1) <= W + 1e-6);
    let bodyTinted = true, eyesPlain = true;
    one.mesh.traverse((o) => { if (!o.isMesh) return; if (o.material.userData.tint && o.userData.tint !== one.model.value.tint) bodyTinted = false; if (o.material === mats().compoundEye && o.material.userData.tint) eyesPlain = false; });
    const after = batcher.all.filter((g) => g.n).length, progs2 = G().APT.renderer.info.programs.length;
    return ok(inRange && Math.max(...lits) - Math.min(...lits) > L && bodyTinted && eyesPlain && after === groups && progs2 === progs,
      { spread: +(Math.max(...lits) - Math.min(...lits)).toFixed(3), inRange, bodyTinted, eyesPlain, groups: [groups, after], programs: [progs, progs2] });
  },
});

// (each land's own walker and flyer; the open spots are bubble-look.js's)
for (const [land, kinds] of Object.entries({ jungle: ['roach', 'mosquito'], mire: ['spider', 'ladybug'], shore: ['beetle', 'dragonfly'], coast: ['cicada', 'butterfly'] })) story(land + '/bugs-stand-on-dark-shadows', {
  about: `A bug's shadow darkens the ground in the ${land}, under a walker and under a flyer: it is not a patch of the corruption's colour, which lit the ground up (look.css --jungle-corrupt-shadow).`,
  [land]: true, readback: true,
  setup() { fresh({ elites: false, lash: false, bubbles: false }); },
  play() {
    const { APT, GAME, gfx, tpc, batcher, enemies, shadows: S } = G(), L = APT.jungle.land, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, was = S.bugDark, pitch = tpc.pitch, seen = {};
    const shot = (dark) => { S.bugDark = dark; GAME.step(1e-6); batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    try {
      tp(0, L.at(0, -1.1) + 0.01, -1.1, 0.4 + Math.PI); tpc.pitch = 0.6; step(20);
      const ahead = APT.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      for (const kind of kinds) {
        const at = G().player.position.clone().addScaledVector(ahead, -0.16); at.y = L.at(at.x, at.z) + 0.03;
        const e = spawn(kind, at, { still: true, hp: 1e5 }); step(30);
        shot(was); const on = shot(was), off = shot(0), c = e.pos.clone().project(APT.camera), X = Math.round((c.x + 1) / 2 * w), Y = Math.round((c.y + 1) / 2 * h), R = Math.round(h * 0.15); let darker = 0, lighter = 0;   // (the first picture after a spawn settles the land's own)
        for (let j = Math.max(0, Y - R); j < Math.min(h, Y + R); j++) for (let i = X - R; i < X + R; i++) { const k = (j * w + i) * 4, d = [0, 1, 2].map((n) => on[k + n] - off[k + n]); if (Math.max(...d) > 8) lighter++; else if (d[0] + d[1] + d[2] < -12) darker++; }   // (lighter: in any of its colours)
        seen[kind] = { darker: +(darker / R / R / 4).toFixed(4), lighter: +(lighter / R / R / 4).toFixed(4) }; enemies.kill(e, true); enemies.clear();
      }
    } finally { S.bugDark = was; tpc.pitch = pitch; }
    return ok(Object.values(seen).every((s) => s.darker > 0.01 && s.lighter < s.darker * 0.1), seen);
  },
});

for (const [land, kinds] of Object.entries({ jungle: ['roach', 'ants', 'lanternfly'], mire: ['spider', 'millipede'], shore: ['mantis', 'beetle', 'worm'], coast: ['firefly', 'butterfly', 'cicada'] })) story(land + '/bugs-cast-their-own-outline', {
  about: `A bug's shadow in the ${land} is the bug's own outline thrown along the land's light (shadow-casts.js): whichever way it faces, the ink lies where an exact projection of the bug as it stands would put it, better than where a light 20 degrees to either side would. As it turns, its shadow turns with it and never jumps from one of its pictures to the next.`,
  [land]: true, readback: true,
  setup() { fresh({ elites: false, lash: false, bubbles: false }); },
  play() {
    const { APT, shadows: S, enemies } = G(), L = APT.jungle.land, R = APT.renderer, C = S.casts, N = 96, seen = {}; if (!C) return ok(false, { casts: null });
    let jump = 0; const rt = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), cam = new THREE.OrthographicCamera(), way = { value: new THREE.Vector3() }, clear = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha();
    const exact = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { way }, vertexShader: 'uniform vec3 way; void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.xz += way.xz * max(0.0, w.y - way.y); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
    const alone = (thing, over) => {   // the picture of one thing from straight above: where there is ink
      const scene = new THREE.Scene(), home = thing.parent, was = R.getRenderTarget(); scene.overrideMaterial = over; scene.add(thing);
      try { R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, N, N, px); } finally { R.setRenderTarget(was); R.setClearColor(clear, alpha); home.add(thing); }
      return Uint8Array.from({ length: N * N }, (_, i) => px[i * 4 + 3] > (over ? 127 : 76));
    };
    const moon = APT.jungle.uniforms.uMoonDir.value, fall = Math.atan2(-moon.x, -moon.z);   // the way shadows fall, from the land's own light
    const same = (a, b) => { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; } return both / Math.max(1, any); };
    tp(0, L.at(0, -1.1) + 0.01, -1.1, 0); step(5);
    for (const kind of kinds) {
      const got = [0, 0, 0];
      for (const yaw of [0, 1.7, 3.4, 5.1]) {
        const e = spawn(kind, new THREE.Vector3(0.75, L.at(0.75, -1.1) + 0.01, -1.1), { still: true, hp: 1e5 }); e.root.rotation.y = yaw; step(12); S.update(0); e.root.updateMatrixWorld(true);
        const k = e.r * 3.2, { x, y, z } = e.pos, inked = []; cam.left = cam.bottom = -k; cam.right = cam.top = k; cam.near = 0.01; cam.far = 9; cam.position.set(x, y + 4, z); cam.up.set(0, 0, -1); cam.lookAt(x, y, z); cam.layers.enableAll(); cam.updateProjectionMatrix();
        const mine = alone(S.bugs, null), hid = []; e.root.traverse((o) => { if (!o.isMesh) return; const m = [o.material].flat()[0]; hid.push([o, o.visible, o.frustumCulled]); if (m.blending === THREE.AdditiveBlending || m.depthTest === false) o.visible = false; o.frustumCulled = false; });
        for (const off of [0, 0.35, -0.35]) { way.value.set(Math.sin(fall + off) * C.long, L.at(x, z), Math.cos(fall + off) * C.long); inked.push(same(mine, alone(e.root, exact))); }
        for (const [o, v, f] of hid) { o.visible = v; o.frustumCulled = f; }
        got.forEach((_, i) => { got[i] += inked[i] / 4; });
        if (yaw === 5.1) for (let i = 0; i < 6; i++) {   // a hair either side of where it takes its next picture (C.yaw + (i + half) of a side)
          const [a, b] = [-0.005, 0.005].map((d) => { e.root.rotation.y = C.yaw + (i * 5 + 0.5) * Math.PI * 2 / DIRS + d; S.update(0); alone(S.bugs, null); return Float32Array.from({ length: N * N }, (_, q) => px[q * 4 + 3]); }); let moved = 0, all = 0; for (let q = 0; q < a.length; q++) { moved += Math.abs(a[q] - b[q]); all += Math.max(a[q], b[q]); } jump = Math.max(jump, moved / all);
        }
        enemies.clear(); step(1);
      }
      seen[kind] = [...got, jump].map((v) => +v.toFixed(2)); jump = 0;
    }
    rt.dispose(); exact.dispose();
    const all = Object.values(seen), sum = (f) => all.reduce((n, v) => n + f(v), 0);
    return ok(all.every(([right, , , jumps]) => right > 0.45 && jumps < 0.2) && sum((v) => v[0]) > 1.04 * Math.max(sum((v) => v[1]), sum((v) => v[2])), seen);
  },
});

for (const land of ['jungle', 'mire', 'shore', 'coast']) story(land + '/elites-cast-their-own-outline', {
  about: `An awake Elite in the ${land} throws its real outline along the land's light (elite-casts.js), as it stands: where the balls and limbs that make it solid would put their shadows there is ink, and not where a light from the other side would. What is under the ground throws nothing. Every part's ink is built at load, never in a fight. One picture is drawn a frame, however many are awake.`,
  [land]: true, readback: true,
  setup() { fresh({ elites: true, lash: false, bubbles: false }); },
  play() {
    const { APT, run, shadows: S } = G(), E = S.elites, L = APT.jungle.land, R = APT.renderer, N = 128, moon = APT.jungle.uniforms.uMoonDir.value, fall = Math.atan2(-moon.x, -moon.z), seen = {}; if (!E) return ok(false, { elites: null });
    const rt = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 9), clear = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha(), body = new Solid(), at = new THREE.Vector3(); cam.up.set(0, 0, -1);
    let most = 0, built = true;
    for (const e of [...run.elites.alive]) for (const { q } of E.parts(e.brain.model, R)) built &&= !!R.properties.get(q.material).currentProgram;
    for (const e of [...run.elites.alive]) {
      const h = e.holder.position; tp(h.x + 0.45, L.at(h.x + 0.45, h.z) + 0.01, h.z, 0); e.wake?.(); step(60); const before = E.renders; step(1); most = Math.max(most, E.renders - before);   // (a second: left alone out of sight, its arms settle as you come up)
      const s = E.slots.find((q) => q.who === e.brain.model); if (!s) { seen[e.kind] = null; continue; }
      const { x, y, z } = h, scene = new THREE.Scene(), home = s.m.parent, was = R.getRenderTarget(); cam.position.set(x, y + 4, z); cam.lookAt(x, y, z); cam.updateMatrixWorld(); E.draw(R, s); scene.add(s.m);
      try { R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, N, N, px); } finally { R.setRenderTarget(was); R.setClearColor(clear, alpha); home.add(s.m); }
      body.clear(); e.brain.model.solid(body); const floor = s.m.material.uniforms.mid.value.y, open = s.m.material.uniforms.onHills.value;
      seen[e.kind] = [0, Math.PI].map((off) => { let hit = 0, all = 0; for (let i = 0; i < body.n; i++) { const [bx, by, bz, br] = body.p.subarray(i * 4, i * 4 + 4); if (br < 0.012) continue;   // (a leg as thin as a hair throws next to nothing)
        let g = floor, gx = bx, gz = bz; for (let k = 0; k < 6; k++) { const out = Math.max(0, by - g) * S.casts.long; gx = bx + Math.sin(fall + off) * out; gz = bz + Math.cos(fall + off) * out; if (open) g = L.at(gx, gz); } if (by - g < 0.02) continue; at.set(gx, g, gz).project(cam); const u = Math.floor((at.x + 1) / 2 * N), v = Math.floor((at.y + 1) / 2 * N); if (u < 0 || v < 0 || u >= N || v >= N) continue; all++; hit += +(px[(v * N + u) * 4 + 3] > 30); } return +(hit / Math.max(1, all)).toFixed(2); }); 
      const U = s.m.material.uniforms, ink = new Uint8Array(256 * 256 * 4), y1 = U.mid.value.y; U.mid.value.y += 2; U.onHills.value = 0; E.draw(R, s); R.readRenderTargetPixels(s.rt, 0, 0, 256, 256, ink); seen[e.kind].push(ink.reduce((n, v, i) => n + +(i % 4 === 0 && v > 0), 0)); U.mid.value.y = y1; U.onHills.value = open;   // as if the ground were over its head
    }
    rt.dispose(); const all = Object.values(seen);
    return ok(all.length === 3 && all.every((v) => v && v[0] > 0.8 && v[0] > v[1] + 0.2 && v[2] === 0) && most <= 1 && built, { ...seen, most, built });
  },
});

for (const land of ['jungle', 'mire', 'shore', 'coast']) story(land + '/jelly-casts-its-own-outline', {
  about: `On the ground in the ${land} the jelly's own shadow falls away from the land's light, like every bug's. In a jump it comes in under the jelly, where it will land, and never fades below --jelly-shadow-floor.`,
  [land]: true, readback: true,
  setup() { fresh({ elites: false, lash: false, bubbles: false }); },
  play() {
    const { APT, player, shadows: S } = G(), R = APT.renderer, L = APT.jungle.land, N = 96, half = 0.3, rt = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 9), clear = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha(), moon = APT.jungle.uniforms.uMoonDir.value, flat = Math.hypot(moon.x, moon.z), P = player.position;
    tp(0, L.at(0, -1.1) + 0.01, -1.1, 0); step(20); const y0 = P.y; cam.up.set(0, 0, -1); cam.layers.enableAll();
    const middle = (up) => {   // where the middle of its shadow is from the jelly (m): along the way the light falls, and across it; and its darkest
      P.y = y0 + up; S.update(0); P.y = y0; cam.position.set(P.x, y0 + 4, P.z); cam.lookAt(P.x, y0, P.z); const scene = new THREE.Scene(), home = S.bugs.parent, was = R.getRenderTarget(); scene.add(S.bugs);
      try { R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, N, N, px); } finally { R.setRenderTarget(was); R.setClearColor(clear, alpha); home.add(S.bugs); }
      let sum = 0, x = 0, z = 0, dark = 0; for (let i = 0; i < N * N; i++) { const a = px[i * 4 + 3] / 255; sum += a; x += a * ((i % N + 0.5) / N * 2 - 1) * half; z -= a * ((Math.floor(i / N) + 0.5) / N * 2 - 1) * half; dark = Math.max(dark, a); }
      x /= sum; z /= sum; return [-(x * moon.x + z * moon.z) / flat, (x * moon.z - z * moon.x) / flat, dark].map((v) => +v.toFixed(3));
    };
    const ground = middle(0), jump = middle(0.15); rt.dispose(); S.update(0);
    return ok(ground[0] > 0.015 && Math.abs(ground[1]) < 0.015 && ground[2] > 0.4 && Math.hypot(jump[0], jump[1]) < ground[0] * 0.6 && jump[2] >= S.blobFloor * 0.8, { ground, jump });
  },
});
