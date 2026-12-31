// How bugs look apart from what they do: the glow that dims underneath and each bug's own size (enemies.js standOut, spawn)
import { LOOK } from '../look.js';
import * as THREE from 'three';
import { G, fresh, near, ok, spawn, step, story, tp } from './kit.js';
import { mats } from '../critters.js';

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
