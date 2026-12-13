// Stories: the bell bends like a real jelly's (bell-flex.js). The crown stays nearly still while the
// rim squeezes in, and the bend runs down from the crown, so the rim's squeeze comes a moment later.
import * as THREE from 'three';
import { SPECIES, buildCharacter } from '../character.js';
import { bellFlex, freezeBell } from '../bell-flex.js';
import { freezeArm } from '../arms.js';
import { advanceStroke, holdOf, strokeRate, strokeStrength } from '../swim.js';
import { LOOK } from '../look.js';
import { ok, story } from './kit.js';

story('motion/rim-leads-crown', {
  about: 'Through a power stroke every species\' rim pulls in at least 3 times as far as its crown, and reaches its narrowest after the crown does.',
  setup() {},
  play() {
    const bad = [], seen = {}, f = { k: 1, dy: 0 };
    for (const body of Object.keys(SPECIES)) {
      const c = buildCharacter({ body }, 1);
      let rim = { k: 1, at: 0 }, crown = { k: 1, at: 0 };
      for (let i = 0; i <= 60; i++) {            // the power stroke (swim 0 to 0.3) and a little after
        const swim = i / 150;
        c.update(1 / 60, { speed: 0.35, walkSpeed: 0.35, grounded: true, vy: 0, swim });
        if (bellFlex(0, c.bend, f).k < rim.k) rim = { k: f.k, at: swim };
        if (bellFlex(c.crownH * 0.9, c.bend, f).k < crown.k) crown = { k: f.k, at: swim };
      }
      const ratio = (1 - rim.k) / Math.max(1e-6, 1 - crown.k);
      seen[body] = { ratio: +ratio.toFixed(1), rimAt: +rim.at.toFixed(3), crownAt: +crown.at.toFixed(3) };
      if (!(ratio >= 3 && rim.at > crown.at && rim.k < 0.85)) bad.push(body);
      c.dispose();
    }
    return ok(!bad.length, { bad, seen });
  },
});

story('motion/roots-hang-from-the-rim', {
  about: 'Through a power stroke every species\' tentacle roots pull in with the rim (within 0.08 of its radius scale) and drop with it, and a copy frozen mid-stroke keeps its bend.',
  setup() {},
  play() {
    const bad = [], seen = {}, f = { k: 1, dy: 0 };
    for (const body of Object.keys(SPECIES)) {
      const c = buildCharacter({ body }, 1), T = c.tentacles.list[0], r0 = Math.hypot(T.anchor.x, T.anchor.z);
      let low = 1, off = 0, drop = 0;
      for (let i = 0; i <= 60; i++) {
        c.update(1 / 60, { speed: 0.35, walkSpeed: 0.35, grounded: true, vy: 0, swim: i / 150 });
        const p = T.pts[0];
        low = Math.min(low, Math.hypot(p.x, p.z) / r0);
        off = Math.max(off, Math.abs(Math.hypot(p.x, p.z) / r0 - bellFlex(0, c.bend, f).k) * (i > 30 ? 0 : 1));   // (the roots follow the rim while it pulls in; later it lags back)
        drop = Math.max(drop, T.anchor.y - p.y);
      }
      seen[body] = { low: +low.toFixed(2), drop: +drop.toFixed(3) };
      // a Lash mid-stroke keeps its root on the rim
      c.tentacles.aim(0, c.root.localToWorld(new THREE.Vector3(0.3, 0.3, 0)), 0.8);
      c.update(1 / 60, { speed: 0.35, walkSpeed: 0.35, grounded: true, vy: 0, swim: 0.15 });
      const q = T.pts[0], rimK = bellFlex(0, c.bend, f).k, lash = Math.abs(Math.hypot(q.x, q.z) / r0 - rimK);
      c.tentacles.aim(0, null);
      if (lash > 0.08) bad.push(body + ' (lash root)');
      if (!(low < 0.85 && off < 0.08 && drop > 0.01)) bad.push(body);
      c.dispose();
    }
    return ok(!bad.length, { bad, seen });
  },
});

story('motion/frozen-copy-keeps-its-bend', {
  about: 'A copy of the jelly made mid-stroke (the victory scene, the death splay) keeps its bell\'s bend and its oral arms\' bend while the live jelly moves on.',
  setup() {},
  play() {
    const c = buildCharacter({ body: 'nettle' }, 1);
    for (let i = 0; i < 20; i++) c.update(1 / 60, { speed: 0.35, walkSpeed: 0.35, grounded: true, vy: 0, swim: i / 150 });
    const live = [];
    c.root.traverse((o) => { if (o.isMesh && o.material.customProgramCacheKey?.() === 'bell-flex') live.push(o.material); });
    if (!live.length) return ok(false, { why: 'no patched bell material' });
    const copy = freezeBell(live[0], live[0].clone()), before = bellFlex(0, c.bend, { k: 1, dy: 0 }).k;
    const A = c.arms.list[0], armCopy = freezeArm(A.mat), armThen = A.bend[4].clone();
    for (let i = 20; i < 60; i++) c.update(1 / 60, { speed: 0.35, walkSpeed: 0.35, grounded: true, vy: 0, swim: i / 150 });
    const moved = bellFlex(0, c.bend, { k: 1, dy: 0 }).k;
    const dummy = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>' };
    copy.onBeforeCompile(dummy);
    const kept = dummy.uniforms.bellFlex.value;
    const armDummy = { uniforms: {}, vertexShader: dummy.vertexShader };
    armCopy.onBeforeCompile(armDummy);
    const armKept = armDummy.uniforms.armBend.value[4], armMoved = A.bend[4].distanceTo(armThen);
    c.dispose();
    const armOk = armCopy !== A.mat && armMoved > 1e-4 && armKept.distanceTo(armThen) < 1e-9;
    return ok(Math.abs(moved - before) > 0.02 && Math.abs(kept.x - c.bend.x) > 0.01 && armOk, { before, moved, kept: kept.toArray(), armMoved, armKept: armKept.toArray() });
  },
});

story('motion/bell-light-follows-the-bend', {
  about: 'The glossy shell uses the live bend for both its normal and its position, including after a return to rest.',
  setup() {},
  play() {
    const c = buildCharacter({ body: 'moon' }, 1);
    let shell;
    c.root.traverse(o => { if (o.material?.isMeshPhysicalMaterial && o.material.customProgramCacheKey() === 'bell-flex') shell = o.material; });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader };
    shell.onBeforeCompile(shader);
    c.update(1 / 60, { speed: 1, walkSpeed: 1, grounded: true, swim: 0.21 });
    const u = shader.uniforms.bellFlex.value, peak = u.y;
    c.restPose();
    const v = shader.vertexShader, normal = v.indexOf('objectNormal.y ='), vertex = v.indexOf('bellSection(transformed.y)');
    c.dispose();
    return ok(peak > 0.99 && !u.x && !u.y && normal > 0 && normal < v.indexOf('#include <defaultnormal_vertex>') && vertex > normal, { peak, normal, vertex });
  },
});

story('motion/stroke-stays-forward', {
  about: 'Accelerating out of idle never rewinds the drawn stroke, including the delayed rim crossing its own wrap.',
  setup() {},
  play() {
    for (const fps of [30, 60, 120]) for (let i = 0; i < 1000; i++) {
      const clock = { p: 0, at: 0 };
      for (let frame = 0; frame <= fps / 2; frame++) {
        const p = (i / 1000 + frame * strokeRate(1) / fps) % 1;
        const before = clock.at, wrap = p < clock.p;
        const at = advanceStroke(clock, p, holdOf(Math.exp(-15 * frame / fps)));
        if (!(at >= 0 && at <= 1 && (wrap ? at < 0.11 : at >= before))) return ok(false, { fps, i, frame, before, at });
      }
    }
    return ok(true, {});
  },
});

story('motion/stroke-variety', {
  about: 'The optional strength variation is bounded, repeatable and exactly neutral when off.',
  setup() {},
  play() {
    const values = Array.from({ length: 100 }, (_, i) => strokeStrength(i, 0.04));
    const low = Math.min(...values), high = Math.max(...values);
    return ok(low >= 0.96 && low < 0.98 && high > 1.02 && high <= 1.04 &&
      values.every((v, i) => v === strokeStrength(i, 0.04) && strokeStrength(i, 0) === 1), { low, high });
  },
});

story('motion/inside-rim-leads', {
  about: 'Opposite turns mirror the rim shift, the crown stays put and returning to rest clears the shift.',
  setup() {},
  play() {
    const saved = LOOK.vars;
    try {
      LOOK.vars = { ...saved, 'jelly-motion-turn': '0.14' };
      for (const body of Object.keys(SPECIES)) {
        const c = buildCharacter({ body }, 1);
        const shift = x => {
          c.update(1 / 60, { speed: 1, walkSpeed: 1, grounded: true, swim: 0.1, vel: new THREE.Vector3(x, 0, 0) });
          return bellFlex(0, c.bend).dx;
        };
        const left = shift(-1), right = shift(1), crown = bellFlex(c.crownH, c.bend).dx;
        c.restPose();
        const rest = c.bend.w;
        c.dispose();
        if (!(left > 0 && left === -right && crown === 0 && rest === 0)) return ok(false, { body, left, right, crown, rest });
      }
      return ok(true, {});
    } finally { LOOK.vars = saved; }
  },
});
