// How bugs look apart from what they do: the glow that dims underneath and each bug's own size (enemies.js standOut, spawn)
import { LOOK } from '../look.js';
import { G, fresh, near, ok, spawn, story, tp } from './kit.js';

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
  about: 'The act 2 bugs\' sculpted parts (critter-kit.js sculpt) keep every painted uv of the sphere they came from, and take real shapes: the House spider\'s carapace is narrower at the head than across its middle, and its abdomen tapers to the spinnerets.',
  setup() {},
  async play() {
    const THREE = await import('three'), { sculpt } = await import('../critter-kit.js');
    const plain = new THREE.SphereGeometry(1, 12, 8), done = sculpt(new THREE.SphereGeometry(1, 12, 8), (p) => { p.y *= 0.5; });
    const sameUv = done.attributes.uv.array.every((v, i) => v === plain.attributes.uv.array[i]);
    const e = spawn('spider', G().player.position.clone().add(new THREE.Vector3(0.3, 0, 0)), { still: true });
    let cara = null, abd = null;
    e.mesh.traverse((o) => { if (o.isMesh && o.material.map && !cara) cara = o; else if (o.isMesh && o.material.map && cara && !abd) abd = o; });
    const widthAt = (geo, z, tol) => { const p = geo.attributes.position; let w = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < tol) w = Math.max(w, Math.abs(p.getX(i))); return w; };
    cara.geometry.computeBoundingBox(); abd.geometry.computeBoundingBox();
    const cb = cara.geometry.boundingBox, ab = abd.geometry.boundingBox;
    const headW = widthAt(cara.geometry, cb.max.z - 0.1 * (cb.max.z - cb.min.z), 0.03), midW = widthAt(cara.geometry, (cb.max.z + cb.min.z) / 2, 0.03);
    const tipW = widthAt(abd.geometry, ab.min.z + 0.15 * (ab.max.z - ab.min.z), 0.04), fullW = widthAt(abd.geometry, (ab.max.z + ab.min.z) / 2 - 0.1, 0.04);
    return ok(sameUv && headW < midW * 0.75 && tipW < fullW * 0.7, { sameUv, headW: +headW.toFixed(3), midW: +midW.toFixed(3), tipW: +tipW.toFixed(3), fullW: +fullW.toFixed(3) });
  },
});
