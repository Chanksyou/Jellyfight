// Stories: the Wrackhound (src/wrackhound.js, its model, its dead and its life), the Paleshore's hyena, on shore number 7.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { sfx, unlock as unlockAudio, loadPack, cueLog, freeVoices } from '../sfx.js';
import { builds, flung, reach, EVERY_ATTACK, G, checkAttack, fresh, hound, houndSpot, ok, record, shownWarnings, offBeat, startHound, step, story, tp, noChests, stayNight } from './kit.js';

const SK = () => CONTENT.elites.wrackhound.skills, { sin, cos, abs, hypot, atan2, PI, max, min } = Math;
const hits = (log) => log.filter((d) => d.source === 'wrackhound' && d.targetId === PLAYER && !d.touch);
const say = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
const whStory = (name, about, play, more = {}) => story('shore/wrackhound-' + name, { about, shore: true, setup() { fresh({ bubbles: false, lash: false }); }, play, ...more });
const land = () => G().APT.jungle.land;
// put the held jelly at (x, z), in metres from the middle of its ground; or `d` m from it, `a` rad round from straight ahead of it
function put(e, x, z) { const P = G().player.position, H = e.brain.home; P.x = H.x + x; P.z = H.z + z; P.y = land().at(P.x, P.z) + 0.001; }
function around(e, d, a = 0) { const B = e.brain, y = B.yaw + a; put(e, B.x + sin(y) * d, B.z + cos(y) * d); }
// play one attack to its end (the slip included), and keep the next from starting; each(i) runs before every frame
function whole(e, each = () => {}, most = 900) {
  let began = false, n = 0;
  for (; n < most; n++) { each(n); step(1); began ||= e.state === 'windup'; if (began && e.state === 'idle') { e.cool = 1e9; if (e.brain.move !== 'slip') break; } }
  return n;
}
// how far to the side of a lane a point lies, and how far along it
const off = (L, x, z) => ({ side: abs((x - L.x) * L.dz - (z - L.z) * L.dx), along: (x - L.x) * L.dx + (z - L.z) * L.dz });

whStory('lives-on-the-mirror', "It's on the high ground made for it, the one with a mirror on top, moving its dead about; it puts down the one it's carrying when you come up onto its level ground, whichever side.", () => {
  const { APT } = G(), e = hound(), B = e.brain, T = APT.jungle.land.tops; let carried = null;
  const away = houndSpot(0, 2.4); tp(away.x, away.y, away.z); step(60 * 40, () => (carried = B.dead.carry) !== null); const asleep = B.move, was = { ...B.dead.list[carried ?? 0] };
  const P = houndSpot(0, 1); tp(P.x, P.y, P.z); step(200);          // (toward the middle its level ground goes on past a metre)
  return ok(T[e.spec.top].make === 'mirror' && asleep === 'alone' && carried !== null && B.met && B.dead.carry === null && !hits(record('damage_taken')).length, say({ make: T[e.spec.top].make, asleep, carried, was: [was.x, was.z], met: B.met, left: B.dead.carry }));
});

whStory('every-attack-warns', 'Each of its attacks shows a flat floor shape in its own colour that fills to the hit, builds no shader, and leaves nothing behind.', () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.shore.wrackhound)) { const r = out[name] = checkAttack('wrackhound', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

whStory('picks-by-where-you-stand', 'Far off, it runs; close in front, its pack runs abreast; close anywhere else, it shakes; but it never does the same of those two twice running; and every third attack it runs until it slips.', () => {
  const e = startHound(null), B = e.brain, out = [];
  for (const [d, a, last] of [[0.9, 0], [0.3, 0], [0.3, 0, 'abreast'], [0.3, PI], [0.3, PI, 'shake'], [0.5, PI / 2], [0.5, PI / 2, 'shake']]) { around(e, d, a); step(1); around(e, d, a); B.toward = B.yaw + a; B.far = d; B.count = 0; B.last = last; B.ran = 0; out.push(B.pick() + (B.last === 'forerun' ? B.many : '')); }
  B.count = 2; B.ran = 1; out.push(B.pick() + B.many);
  return ok(out.join() === 'forerun1,abreast,shake,shake,abreast,shake,forerun1,forerun2', { out });
});

whStory('its-reflection-runs-first', "Its reflection breaks loose and runs the lane, the Warning filling with it, while the body waits with nothing under its feet; only when it's full does the body come, down the same lane.", () => {
  const S = SK().forerun, e = startHound('forerun', { at: [0, 0.6] }), B = e.brain, M = B.model; B.ran = 2; let loose = null, body = null, own = 1, moved = 0, tied = 0, wide = 0, ahead = 0, L = null; const x = B.x, z = B.z;
  for (let n = 0; n < 240 && !L?.done; n++) {
    step(1); L = B.lanes[0] || L; if (!L) continue; const g = M.ghosts[0];
    if (L.loose && loose === null) loose = n; if (L.go && body === null) body = n;
    if (L.loose && !L.go) { own = min(own, 1 - M.own); moved = max(moved, hypot(B.x - x, B.z - z)); if (L.warn && L.f > 0.1) tied = max(tied, abs(L.warn[0].material.progress - off(L, g.x, g.z).along / L.len)); }
    if (L.go) { wide = max(wide, off(L, B.x, B.z).side); ahead = max(ahead, off(L, B.x, B.z).along); }
  }
  e.cool = 1e9;
  return ok(loose !== null && abs((body - loose) / 60 - S.ahead) < 0.06 && own === 1 && moved < 0.03 && tied < 0.05 && wide < 0.05 && ahead > 0.3, say({ loose, body, own, moved, tied, wide, ahead, len: L.len }));
});

whStory('its-reflection-keeps-to-the-water', "Its loose reflection shows only in the water, never on dry salt or in the air past the edge, and it only runs where there is water to run in: from your own view, all round its ground, you still see nearly all of it.", () => {
  const { APT, tpc } = G(), R = APT.renderer, W = 240, H = 136, to = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), px = new Float32Array(W * H * 4), out = []; let dry = 0, lit = 0, runs = 0, off = 0;
  for (let i = 0; i < 18; i++) {      // (the last six: you at the very edge, where a reflection running at you gets to the end of the water)
    const edge = i > 11, a = i / (edge ? 6 : 12) * PI * 2, d = edge ? 0.9 : 0.6, e = startHound('forerun', { at: [sin(a) * d, cos(a) * d], angry: i % 3 === 2 }), B = e.brain, M = B.model; B.ran = 2; let n = 0;
    // the same shapes, saying where in the water each pixel is, how much of it shows, and how high that water stands
    const probe = (m) => { const p = m.clone(); p.uniforms = m.uniforms; p.blending = THREE.NoBlending; p.depthTest = false; p.fragmentShader = p.fragmentShader.replace('if (seen < 0.02) discard;', '').replace(/}\s*$/, 'gl_FragColor = vec4(vGlass.x, vGlass.z, seen, vUnder.w + 10.0); }'); return p; };
    const probes = M.glass.map((g) => [g.skin, g.coat].map((o) => [o, probe(o.material)]));
    for (let k = 0; k < 400 && !B.lanes[0]?.done; k++) {
      step(1); const L = B.lanes.find((l) => l.loose && !l.out); if (!L || L.f < 0.3 || k % 5) continue;
      if (!n++) runs++; for (let d = 0; d <= L.len; d += 0.05) if (!B.wet(L.x + L.dx * d, L.z + L.dz * d)) off++;
      const j = M.ghosts.findIndex((g) => g.on && !g.fade) + 1; let all = 0, strong = 0;
      for (const [o, p] of probes[j]) {
        const own = o.material; o.material = p; R.setRenderTarget(to); R.setClearColor(0, 0); R.clear(); R.render(o, tpc.camera); o.material = own; R.readRenderTargetPixels(to, 0, 0, W, H, px);
        for (let q = 0; q < W * H; q++) if (px[q * 4 + 3] > 0.5) { all++; const s = px[q * 4 + 2], x = px[q * 4] - B.home.x, z = px[q * 4 + 1] - B.home.z, y = px[q * 4 + 3] - 10; if (s > 0.02) { lit++; if (![[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]].some(([u, v]) => B.wet(x + u, z + v) && abs(land().at(B.home.x + x + u, B.home.z + z + v) - y) < 0.035)) dry++; } if (s > 0.4) strong++; }
      }
      if (!edge) out.push(strong / all);
    }
    probes.flat().forEach(([, p]) => p.dispose());
  }
  R.setRenderTarget(null); to.dispose(); out.sort((a, b) => a - b); const low = out[Math.floor(out.length * 0.1)], mid = out[out.length >> 1];
  return ok(runs >= 13 && off === 0 && dry <= lit * 0.002 && mid > 0.9 && low > 0.65, say({ runs, off, lit, dry, looks: out.length, least: out[0], low, mid }));
}, { readback: true });

whStory('stand-in-the-lane-or-step-out', 'Stand in its lane and the body hits you once as it passes; step out after the reflection has gone and it misses; the reflection itself never hurts.', () => {
  const S = SK().forerun, out = {};
  for (const how of ['stand', 'step']) {
    const e = startHound('forerun', { at: [0, 0.6] }), B = e.brain, log = record('damage_taken'); B.ran = 2; let early = 0;
    whole(e, () => { const L = B.lanes[0]; if (L && !L.go) early = hits(log).length; if (how === 'step' && L?.loose && L.f > 0.5) { const P = G().player.position, H = B.home, q = off(L, P.x - H.x, P.z - H.z); if (q.side < S.width) put(e, L.x + L.dx * 0.5 + L.dz * 0.2, L.z + L.dz * 0.5 - L.dx * 0.2); } });
    out[how] = { hits: hits(log).map((d) => d.amount), early };
  }
  return ok(out.stand.hits.join() === String(S.dmg) && !out.step.hits.length && !out.stand.early, out);
});

whStory('third-run-slips', "Every third run its feet go from under it on the wet salt: it's down for the opening and starts nothing, and hits on it do their normal damage. Then it gets up.", () => {
  const S = SK().forerun, e = startHound('forerun', { at: [0, 0.6] }), B = e.brain; let runs = 0, was = 0, splay = 0, down = 0;
  for (let n = 0; n < 900; n++) { step(1); if (B.ran !== was) { runs++; was = B.ran; } if (B.move === 'slip') { down++; splay = max(splay, B.base.splay); if (down === 30) { const hp = e.hp; e.damage(10); down += abs(hp - e.hp - 10) > 0.01 ? 1e4 : 0; } if (e.state !== 'idle') down += 1e5; } else if (down) break; e.cool = B.move === 'slip' ? 1e9 : e.cool; }
  step(30);
  return ok(runs === 3 && splay > 0.9 && abs(down / 60 - S.slip) < 0.1 && B.move === 'stand', say({ runs, splay, down: down / 60, now: B.move }));
});

whStory('angry-its-pack-runs-first', 'Under 65% Health it calls, and its reflection comes apart into three that run round it. Then three reflections run three lanes, each from where the last one ended, overlapping, and the body runs them in that order and slips.', () => {
  const S = SK().forerun, c = startHound(null, { at: [0, 0.6] }), C = c.brain; c.hp = c.maxHp * 0.6; let ring = 0; step(60 * 4, () => { ring = max(ring, C.model.ghosts.filter((g) => g.on).length); return C.move === 'stand' && c.angry; });
  const e = startHound('forerun', { at: [0, 0.6], angry: true }), B = e.brain, order = []; let together = 0, gap = 0, lanes = 0;
  whole(e, () => { const live = B.lanes.filter((L) => L.x !== undefined); lanes = max(lanes, live.length); together = max(together, live.filter((L) => !L.done && L.loose).length); live.forEach((L, i) => { if (i) { const Q = live[i - 1]; gap = max(gap, hypot(L.x - Q.x - Q.dx * Q.len, L.z - Q.z - Q.dz * Q.len)); } if (L.go && !order.includes(i)) order.push(i); }); });
  return ok(ring === 3 && lanes === S.pack && order.join() === '0,1,2' && together >= 1 && gap < 0.12 && B.model.rage > 0.5, say({ ring, lanes, order, together, gap, rage: B.model.rage }));
});

whStory('hurt-while-down-it-calls-its-pack-next', 'Take it under 65% Health while it lies slipped: the opening lasts its full time, and calling its pack is the next thing it does.', () => {
  const S = SK().forerun, e = startHound('forerun', { at: [0, 0.6] }), B = e.brain; B.ran = 2; step(600, () => B.move === 'slip'); step(30); e.hp = e.maxHp * 0.6; let down = 30, next = null;
  step(300, () => { if (B.move === 'slip') down++; else next = B.move; return next; }); e.cool = 1e9;
  return ok(next === 'pack' && e.angry && down / 60 > S.slip - 0.15, say({ next, down: down / 60 }));
});

// how many hounds of its pack are drawn
const pack = (B) => { const { mesh } = B.model.pack; return mesh.visible ? mesh.geometry.instanceCount : 0; };
// the held jelly `o` m to the side of where it stood as the rows began, and `up` m off the ground
const across = (e, o, up = 0) => { const T = e.brain.track; put(e, T.x + T.dz * o, T.z - T.dx * o); G().player.position.y += up; };
// one go at `abreast`: `walk`, it goes for the gap of the row that comes next at a new jelly's own pace; else it stays, `up` m off the ground
function rowsAt(at, { angry = false, walk = false, up = 0 } = {}) {
  const e = startHound('abreast', { at, angry }), B = e.brain, S = SK().abreast, log = record('damage_taken'), pace = G().player.cfg.walkSpeed / 60, got = []; let o = 0, wolves = 0, late = 0, R = null, T = null;
  whole(e, () => {
    if (hits(log).length > got.length) { got.push(B.t - R.reduce((q, r) => (abs(r.cross - B.t) < abs(q.cross - B.t) ? r : q)).cross); late = max(late, offBeat()); }
    if (B.move !== 'abreast' || !B.rows) return; ({ rows: R, track: T } = B); wolves = max(wolves, pack(B));
    const next = R.find((r) => r.nose - S.depth < 0.04); if (walk && next) o += max(-pace, min(pace, T.lanes[next.gap].o - o)); across(e, o, up);
  });
  return { hits: got.length, dmg: hits(log).map((d) => d.amount), off: max(0, ...got.map(abs)) * 60, late, wolves, gaps: R.map((r) => Math.round(T.lanes[r.gap].o / S.lane)), every: (R[1].cross - R[0].cross) / B.Q, left: pack(B) };
}

whStory('its-pack-runs-abreast', "Its reflection comes up as a row of hounds right across its ground, one missing, and row after row runs over you, on the song's beat, the gap a lane over each time. Stand still and every row but the ones whose gap is on you hits, once each; a jump at the top of its height is hit just the same. Walk to each gap at a new jelly's own pace and none does. Angry, the gap skips a lane.", () => {
  const S = SK().abreast, out = {}, bad = [];
  for (const angry of [false, true]) {
    const k = angry ? 'angry ' : '', still = out[k + 'still'] = rowsAt([0, 0.42], { angry }), jump = out[k + 'jump'] = rowsAt([0, 0.42], { angry, up: 0.2 }), gaps = still.gaps, on = gaps.filter((g) => g).length;
    const steps = gaps.slice(1).map((g, i) => abs(g - gaps[i])); if (gaps.length !== (angry ? S.angryRows : S.rows) || !steps.every((d) => d === (angry ? S.angryStep : S.step)) || abs(still.every - (angry ? S.angryEvery : S.every)) > 1e-6) bad.push(k + 'gaps');
    if (still.hits !== on || !still.dmg.every((d) => d === S.dmg) || still.off > 1.05 || still.late > 1.5 || still.wolves < 8 || still.left) bad.push(k + 'still');
    if (jump.hits !== on) bad.push(k + 'jump');
    for (const at of [[0, 0.42], [0.35, 0.1], [-0.3, -0.25], [0.2, -0.4]]) { const w = out[k + 'walk ' + at] = rowsAt(at, { angry, walk: true }); if (w.hits) bad.push(k + 'walk ' + at); }
  }
  return ok(!bad.length, say({ bad, ...out }));
});

whStory('no-way-round-its-pack', "Its rows reach right across its level ground and the hounds stand far taller than a jelly jumps: all over that ground, each row has a hound's lane or its gap (but for a crumb of it cut off by a rise).", () => {
  const S = SK().abreast, J = land(), bare = []; let seen = 0;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2, e = startHound('abreast', { at: [sin(a) * 0.4, cos(a) * 0.4] }), B = e.brain; step(200, () => B.move === 'abreast'); const T = B.track;
    for (let x = -0.8; x <= 0.8; x += 0.1) for (let z = -0.8; z <= 0.8; z += 0.1) {
      if (hypot(x, z) > 0.8 || !B.firm(x, z, 0.12)) continue; seen++; const s = (x - T.x) * T.dx + (z - T.z) * T.dz, o = (x - T.x) * T.dz - (z - T.z) * T.dx;
      if (!T.lanes.some((l) => abs(l.o - o) <= S.lane / 2 + 1e-6 && s > l.a - 0.06 && s < l.b + 0.06)) bare.push([i, x, z, s, o]);
    }
    e.cool = 1e9; B.cancel(); e.clearTele(); e.state = 'idle';
  }
  return ok(seen > 200 && bare.length < seen * 0.003 && S.height > 0.35, say({ seen, bare: bare.length, at: bare.slice(0, 5) }));
});

whStory('its-pack-hits-as-high-as-it-stands', "Its rows hit as high as their hounds are drawn, and no higher: held just over their heads, a jelly is let by.", () => {
  const S = SK().abreast, e = startHound('abreast', { at: [0, 0.42] }), B = e.brain, { mesh, M } = B.model.pack, { position: p, aBone: b, aWeight: w } = mesh.geometry.attributes, U = M.uBones.value; let tall = 0, low = 9;
  for (let n = 0; n < 40; n++) {
    step(n ? 2 : 400, () => (n ? false : B.rows?.[0].nose > -0.6)); let top = 0;
    for (let i = 0; i < p.count; i += 3) { let y = 0; for (let k = 0; k < 4; k++) { const r = U[b.getComponent(i, k) * 3 + 1]; y += w.getComponent(i, k) * (r.x * p.getX(i) + r.y * p.getY(i) + r.z * p.getZ(i) + r.w); } top = max(top, (y - M.uFrom.value.y) * M.uBig.value.y); }
    tall = max(tall, top); low = min(low, top);
  }
  const over = rowsAt([0, 0.42], { up: S.height + 0.02 });
  return ok(tall > 0.3 && abs(tall - S.height) < 0.04 && !over.hits, say({ tall, low, height: S.height, over: over.hits }));
});

whStory('its-pack-goes-when-it-stops', 'Leave its ground, beat it, or start a new run in the middle of its rows: the hounds, their Warnings and the white gap all go at once.', () => {
  const out = [], { APT } = G(), marks = () => APT.scene.children.filter((o) => o.visible && o.renderOrder === 3 && o.material?.uniforms).length; fresh({ bubbles: false, lash: false }); step(2); const none = marks();
  for (const how of ['leave', 'beat', 'again']) {
    let e = startHound('abreast', { at: [0, 0.42] }), B = e.brain; step(600, () => B.rows?.[1].nose > -0.3); const shown = [marks() - none, pack(B)];
    if (how === 'leave') { const P = houndSpot(0, 2.6); tp(P.x, P.y, P.z); step(60); } else if (how === 'beat') { e.damage(1e6); step(2); } else { fresh({ bubbles: false, lash: false }); step(2); ({ brain: B } = e = hound()); }
    const w = shownWarnings(); out.push({ how, shown, left: marks() - none, floor: w.floor.length + w.volume.length, pack: pack(B), rows: !!B.rows });
  }
  return ok(out.every((o) => o.shown[0] >= 2 && o.shown[1] > 4 && !o.left && !o.floor && !o.pack && !o.rows), { out });
});

whStory('shake-lands-outside-first', 'The salt it shakes off lands far out first, then close in: stand on the outer ring and the first hits; stand close and the second does; start close and step out as the first lands, and neither does. Angry, a third comes.', () => {
  const S = SK().shake, out = {}, spot = (e, ring, n, R) => { const B = e.brain, a = B.y1 + (ring % 2 ? PI / n : 0); put(e, B.x1 + sin(a) * R, B.z1 + cos(a) * R); };
  for (const how of ['far', 'close', 'step']) {
    const e = startHound('shake'), B = e.brain, log = record('damage_taken'), at = [];
    whole(e, () => { if (B.move !== 'shake') return; const far = how === 'far' || (how === 'step' && B.t > S.windup); if (far) spot(e, 0, S.outers, S.outer); else spot(e, 1, S.inners, S.inner); if (hits(log).length > at.length) at.push(B.t); });
    out[how] = at;
  }
  const e = startHound('shake', { angry: true }); let rings = 0, B = e.brain; whole(e, () => { if (B.move === 'shake') rings = max(rings, B.when.lands.length); });
  return ok(out.far.length === 1 && out.far[0] < S.windup + 0.1 && out.close.length === 1 && out.close[0] > S.windup + S.every - 0.05 && !out.step.length && rings === S.angryWaves, say({ ...out, rings }));
});

whStory('its-shake-runs-nose-to-tail', "For each ring it throws its coat once: the throw goes through its head first, then its shoulders, its hips and its tail; its mane stands right out as it passes; and the water leaves its own back, not the air over it.", () => {
  const S = SK().shake, e = startHound('shake'), B = e.brain, M = B.model, { at } = M, parts = { head: at.head, chest: at.chest, hips: at.pelvis, tail: at.tail0 + 2 }, sum = [], from = []; let mane = 0, rest = null;
  whole(e, () => {
    if (B.move !== 'shake') return; rest ??= M.uniforms.uMane.value; mane = max(mane, M.uniforms.uMane.value);
    const i = B.when.lands.findIndex((t) => B.t < t); if (i < 0) return; const w = sum[i] ||= Object.fromEntries(Object.keys(parts).map((k) => [k, { n: 0, t: 0 }]));
    for (const k in parts) { const v = abs(M.J[parts[k]].R[3]) ** 2, u = B.t - B.when.lands[i]; if (u > -0.42) { w[k].n += v; w[k].t += v * u; } }
    for (const f of B.flying) if (f.t >= 0 && f.t < 1 / 60) from.push(abs(f.from));
  });
  const when = sum.map((w) => Object.values(w).map(({ n, t }) => t / n));
  return ok(when.length === S.waves && when.every((w) => w[0] < w[1] && w[1] < w[2] && w[2] < w[3] && w[3] - w[0] > 0.08) && mane > 1.3 && from.length > 40 && max(...from) < 0.16, say({ when, mane, rest, drops: from.length, off: max(...from) }));
});

whStory('it-leads-its-pack', "It runs with its own rows: as each one goes by it, it is in that row's gap, so the way through is where it is; between two rows it springs across on its feet. It stays on its ground, and never comes at you there. Only the lanes near you have their hounds up.", () => {
  const S = SK().abreast, out = {};
  for (const angry of [false, true]) {
    const r = out[angry ? 'angry' : 'calm'] = { off: 0, close: 9, bare: 0, fast: 0, most: 0, rows: 0, went: 0 }, e = startHound('abreast', { at: [0, 0.42], angry }), B = e.brain; let x = null, z = null;
    whole(e, () => {
      if (B.move !== 'abreast' || !B.rows || B.t < B.when.go) return; const T = B.track, dx = B.x - T.x, dz = B.z - T.z, o = dx * T.dz - dz * T.dx, along = dx * T.dx + dz * T.dz;
      for (const w of B.rows) if (B.t >= w.go && w.nose > along && w.nose - S.depth < along) { r.off = max(r.off, abs(o - T.lanes[w.gap].o)); r.rows++; }
      if (x !== null) { const d = hypot(B.x - x, B.z - z); r.fast = max(r.fast, d * 60); r.went += d; } ({ x, z } = B); r.close = min(r.close, hypot(dx, dz)); if (!B.firm(B.x, B.z, 0.1)) r.bare++; r.most = max(r.most, pack(B));
    });
  }
  return ok(Object.values(out).every((r) => r.rows > 60 && r.off < S.lane / 2 && r.close > 0.3 && !r.bare && r.fast < 1.2 && r.went > 0.6 && r.most > 5 && r.most < 14), say(out));
});

whStory('never-leaves-its-ground', "Its high ground ends in steps. Whichever way it runs, calm or angry, wherever you stand, all of its body keeps ground under it.", () => {
  let drop = 0, ran = 0, far = 0; const J = land();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * PI * 2, e = startHound('forerun', { at: [sin(a) * 0.6, cos(a) * 0.6], angry: i % 2 === 1 }), B = e.brain; let most = 0, went = false;
    whole(e, () => { went ||= B.lanes.some((L) => L.go); const X = B.home.x + B.x, Z = B.home.z + B.z, y = J.at(X, Z); most = max(most, hypot(B.x, B.z)); for (let k = 0; k < 8; k++) drop = max(drop, abs(J.at(X + sin(k * PI / 4) * 0.12, Z + cos(k * PI / 4) * 0.12) - y)); });
    if (went) ran++; far = max(far, most);
  }
  return ok(drop < 0.07 && ran === 12 && far > 0.4 && far < 1.3, say({ drop, ran, far }));
});

whStory('its-warnings-lie-on-the-ground', 'Its lanes, its rows and its rings of circles follow the salt under them: no part is hidden below it.', () => {
  const sunk = {}, look = (key, w) => {
    const m = w[0], p = m.geometry.attributes.position, ix = m.geometry.index.array, L = land(), v = m.position.clone(), c = v.clone(); let worst = 0; m.updateMatrixWorld();
    for (let t = 0; t < ix.length; t += 3) { let y = 0; c.set(0, 0, 0); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix[t + k]).applyMatrix4(m.matrixWorld); y += L.at(v.x, v.z) / 3; c.addScaledVector(v, 1 / 3); } worst = max(worst, L.at(c.x, c.z) - y); }
    sunk[key] = worst;
  };
  let B = startHound('forerun', { at: [0, 0.6] }).brain; step(300, () => B.lanes[0]?.loose); look('lane', B.lanes[0].warn);
  B = startHound('abreast').brain; step(300, () => B.rows?.[1].warn); look('row', B.rows[0].warn); look('gap', [B.rows[0].safe]);
  B = startHound('shake').brain; step(300, () => B.rings?.[0]); look('outer', B.rings[0]); step(300, () => B.rings?.[1]); look('inner', B.rings[1]);
  return ok(Object.entries(sunk).every(([k, s]) => s < (k === 'row' ? 0.025 : 0.012)), say(sunk));   // (a row lies over every bump of its ground)
});

whStory('walks-on-planted-feet', "Between attacks it goes round you at a walk, one foot after another: a foot on the ground stays where it was put, and never more than two are in the air.", () => {
  const e = startHound(null, { at: [0, 0.55] }), B = e.brain; let slid = 0, air = 0, steps = 0, gone = 0; const was = B.feet.map((f) => ({ x: f.x, z: f.z, t: f.t })); let x = B.x, z = B.z;
  for (let n = 0; n < 600; n++) { step(1); B.feet.forEach((f, i) => { if (f.t >= 1 && was[i].t >= 1) slid = max(slid, hypot(f.x - was[i].x, f.z - was[i].z)); if (f.t < 1 && was[i].t >= 1) steps++; Object.assign(was[i], { x: f.x, z: f.z, t: f.t }); }); air = max(air, B.feet.filter((f) => f.t < 1).length); gone += hypot(B.x - x, B.z - z); x = B.x; z = B.z; }
  return ok(slid < 1e-6 && air <= 2 && steps > 20 && gone > 0.4, say({ slid, air, steps, gone }));
});

// how it moves: how far a joint of it goes in one frame, and how much that changes from one frame to the next
const jointAt = (M, name) => { const j = M.J[M.at[name]].at; return [j[0], j[1], j[2]]; }, apart = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

whStory('it-never-stops-dead', "It runs, brakes over its last strides and carries on over its forefeet: from one frame to the next its body never loses more than half its speed, and while it waits, howls or lies slipped it is never quite still.", () => {
  const S = SK().forerun, e = startHound('forerun', { at: [0, 0.6] }), B = e.brain, M = B.model; let was = null, v = null, worst = 0, top = 0, still = 0, n = 0;
  const watch = () => { const p = jointAt(M, 'chest'); if (was) { const now = p.map((c, i) => c - was[i]), l = hypot(...now); top = max(top, l); if (v) worst = max(worst, apart(now, v)); if (l < 0.0001) still++; n++; v = now; } was = p; };
  for (let k = 0; k < 60 * 7; k++) { step(1); watch(); if (e.state === 'idle') e.cool = 1e9; if (k === 60 * 4.5) { e.hp = e.maxHp * 0.6; } }
  return ok(top > S.speed / 60 * 0.9 && worst < S.speed / 60 * 0.5 && still / n < 0.12, say({ top: top * 60, worst: worst * 60, still: still / n }));
});

whStory('its-hips-follow-its-chest', "Turned right round, its head goes first, then its chest, and its hips come after, so its back bends; then it stands straight again.", () => {
  const e = startHound(null, { at: [0, 0.5] }), B = e.brain, M = B.model; step(60); let bend = 0, first = null, last = null; const yaw = B.yaw, a = yaw + 2.6, P = M.pose;
  for (let k = 0; k < 150; k++) { put(e, B.x + sin(a) * 0.45, B.z + cos(a) * 0.45); step(1); bend = max(bend, abs(P.bend)); const chest = P.yaw + P.bend / 2 - yaw, hips = P.yaw - P.bend / 2 - yaw; if (first === null && abs(chest) > 1.3) first = k; if (last === null && abs(hips) > 1.3) last = k; }
  let rest = 0; e.cool = 1e9; for (let k = 0; k < 120; k++) { put(e, B.x + sin(B.yaw) * 0.9, B.z + cos(B.yaw) * 0.9); step(1); if (k > 90) rest = max(rest, abs(B.yaw - B.hip)); }
  return ok(bend > 0.4 && first !== null && last - first >= 4 && rest < 0.2, say({ bend, first, last, rest }));
});

whStory('it-calls-its-pack-on', "Before its rows it sinks, then rears, its forefeet off the floor and its mouth shut; it comes down on the beat they rise on, its head thrown up and its jaws wide; it barks each row on; and at the end it stands easy again.", () => {
  const e = startHound('abreast', { at: [0, 0.42] }), B = e.brain, M = B.model; let low = 0, high = 0, down = 0, shut = 1, head = -9, barks = 0, was = false, go = 0, rows = 0, end = null;
  whole(e, () => { if (B.move !== 'abreast') return; ({ go } = B.when); rows = B.rows?.length || rows; const t = B.t, jaw = M.pose.jaw; if (t < go * 0.6) low = min(low, B.base.y); if (t < go) { high = max(high, min(B.feet[0].up, B.feet[1].up)); if (t > go * 0.7) shut = min(shut, jaw); } else { if (t < go + 0.4) { head = max(head, B.base.neck); down = max(down, min(B.feet[0].up, B.feet[1].up)); } const wide = jaw > 0.5; if (wide && !was) barks++; was = wide; } });
  step(60); end = M.pose.jaw;
  return ok(low < -0.03 && high > 0.05 && down < 0.02 && shut < 0.15 && head > 0.35 && barks === rows && end < 0.4, say({ low, high, down, shut, head, barks, rows, end }));
});

whStory('it-flinches-and-breathes', "Hit, it throws its head away from you, shuts its eyes, bares its teeth and yelps, then settles; left alone it breathes, blinks and turns an ear.", () => {
  const e = startHound(null, { at: [0, 0.45] }), B = e.brain, M = B.model, P = M.pose; e.cool = 1e9; let low = 9, high = -9, blinks = 0, shut = false, ear = 0;
  step(60 * 9, () => { low = min(low, P.puff); high = max(high, P.puff); if (P.eye < 0.3 && !shut) blinks++; shut = P.eye < 0.3; ear = max(ear, abs(P.flick)); });
  const log = cueLog(() => 0), was = P.htilt; e.damage(6, { from: G().player.position }); let tilt = 0, eye = 9, snarl = 0; step(20, () => { tilt = max(tilt, abs(P.htilt - was)); eye = min(eye, P.eye); snarl = max(snarl, P.snarl); }); cueLog(null); const yelp = log.some((c) => c.cue === 'wrackHurt'); step(90); const after = abs(P.htilt - was);
  const fast = cueLog(() => 0); for (let i = 0; i < 20; i++) { e.damage(1, { from: G().player.position }); step(6); } cueLog(null); const yelps = fast.filter((c) => c.cue === 'wrackHurt').length;   // ten hits a second: a yelp now and then, not one long whine
  return ok(low < -0.3 && high > 0.3 && blinks >= 2 && ear > 0.5 && tilt > 0.12 && eye < 0.6 && snarl > 0.7 && yelp && after < tilt && yelps >= 2 && yelps <= 4, say({ low, high, blinks, ear, tilt, eye, snarl, yelp, yelps, after }));
});

// at 30 and 24 frames a second everything it does still ends where it does at 60 (springs and eased motion can run away)
whStory('holds-at-low-frame-rates', 'At 30 and 24 frames a second it fights, slips, heals and stays one animal of the same size.', () => {
  const { GAME } = G(), out = {};
  for (const fps of [30, 24]) {
    const e = startHound('forerun', { at: [0, 0.6] }), B = e.brain, M = B.model; let far = 0, bad = 0, slip = 0;
    for (let n = 0; n < fps * 14; n++) { GAME.step(1 / fps); if (B.move === 'slip') slip++; if (n === fps * 9) e.damage(1e6); for (const p of [M.headAt, M.mouth, M.backAt]) { const l = hypot(p.x - M.chest.x, p.y - M.chest.y, p.z - M.chest.z); if (!Number.isFinite(l)) bad++; else far = max(far, l); } }
    out[fps] = { far, bad, slip: slip / fps, healed: B.healed };
  }
  return ok(Object.values(out).every((o) => !o.bad && o.far < 0.45 && o.slip > 1.5 && o.healed), say(out));
});

// beat it, and wait till it's well and walking about
function healed(at = [0, 0.4]) { const e = startHound(null, { at }); e.damage(1e6); step(60 * 12, () => e.brain.healed && e.brain.move !== 'heal'); noChests(); return e; }

whStory('beaten-it-heals', "Beaten, it isn't broken: it lies down, the magenta goes out of it from tail to nose, its reflection comes home, it looks at you, and hurts nobody; and its river is let go.", () => {
  const { run } = G(), e = startHound(null, { angry: true }), B = e.brain, woke = record('shore_wakes'), log = record('damage_taken');
  e.damage(1e6); step(60); const lying = B.move, sick = B.model.sick, line = B.model.line; step(60); const later = B.model.line; step(60 * 9, () => B.move !== 'heal');
  return ok(lying === 'heal' && sick > 0.5 && later > line && B.model.sick === 0 && B.model.rage === 0 && B.model.own > 0.9 && !hits(log).length && !run.elites.alive.includes(e) && woke.length === 1 && woke[0].top === e.spec.top, say({ lying, sick, line, later, now: B.model.sick, own: B.model.own, woke }));
});

whStory('you-see-it-get-well', "The fight's view stays while it gets well and while you're up there with it; go down, and a second later the view is your own.", () => {
  const { run } = G(), e = startHound(null, {}), B = e.brain, kept = () => run.elites.view === B.camera; let lost = 0;
  e.damage(1e6); step(2); while (B.move === 'heal') { step(1); if (!kept()) lost++; } step(90); noChests(); const up = kept();
  const W = e.spec.wake; tp(W.max[0] + 0.3, W.min[1] - 0.1, B.home.z); step(30); const still = kept(); step(60); const off = !run.elites.view;
  return ok(!lost && up && still && off, say({ lost, up, still, off }));
});

whStory('its-dead-swim-away', 'Once it is well the salt round its dead thins, and one after another they leave.', () => {
  const e = healed(), D = e.brain.dead; step(60 * 55);
  return ok(D.thaw > 0.95, say({ thaw: D.thaw }));
});

whStory('well-it-never-does-the-same-thing-on-the-same-spot', "Well again, it wanders its high ground and does something else wherever it stops: never either of the last two things, never two in one place. It stays on its ground and hurts nobody.", () => {
  const J = land(), e = healed(), B = e.brain, away = houndSpot(0, 1.9), log = record('damage_taken'), did = [], bad = []; tp(away.x, away.y, away.z); let was = B.move, out = 0, broken = 0, jump = 0, x = B.x, z = B.z;
  // 150 s of it, and on (to 450 s) until it has shown enough: it rolls what comes next, so now and then that takes longer
  const enough = () => new Set(did.filter((d) => d.m !== 'greet' && d.m !== 'wood').map((d) => d.m)).size >= 5;
  for (let k = 0; k < 60 * 150 || k < 60 * 450 && !enough(); k++) {
    stayNight(); step(1); const m = B.move;
    if (m !== was && m !== 'stroll') did.push({ m, x: B.x, z: B.z }); was = m;
    jump = max(jump, hypot(B.x - x, B.z - z)); x = B.x; z = B.z;
    if (abs(J.at(B.home.x + B.x, B.home.z + B.z) - B.home.y) > 0.09) out++;
    const c = B.model.chest; if (!Number.isFinite(c.x + c.y + c.z)) broken++;
  }
  const acts = did.filter((d) => d.m !== 'greet' && d.m !== 'wood');
  acts.forEach((d, i) => { if (acts.slice(max(0, i - 2), i).some((p) => p.m === d.m)) bad.push('again: ' + d.m); const p = acts[i - 1]; if (p && hypot(d.x - p.x, d.z - p.z) < 0.1) bad.push('same spot: ' + d.m); });
  return ok(!bad.length && enough() && !out && !broken && jump < 0.01 && !hits(log).length, say({ bad, did: did.map((d) => d.m + ' ' + d.x.toFixed(2) + ',' + d.z.toFixed(2)), out, broken, jump }));
});

whStory('well-it-greets-you', "Come up to it after a while away and it stops, stretches out its neck and sniffs you.", () => {
  const e = healed(), B = e.brain; around(e, 0.95); step(60 * 5); let met = null;
  for (let k = 0; k < 60 * 40 && met === null; k++) { const a = atan2(G().player.position.x - B.home.x - B.x, G().player.position.z - B.home.z - B.z); put(e, B.x + sin(a) * 0.36, B.z + cos(a) * 0.36); step(1); if (B.move === 'greet') met = k / 60; }
  return ok(met !== null, { met });
});

whStory('it-gives-up-when-you-leave', 'Swim off its high ground in the middle of a run and it stops: its Warnings and its reflection go, and it returns to its dead.', () => {
  const e = startHound('forerun', { at: [0, 0.6] }), B = e.brain; step(30); const shown = shownWarnings().floor.length, P = houndSpot(0, 2.6); tp(P.x, P.y, P.z); step(60); const w = shownWarnings();
  step(60 * 4);
  return ok(shown === 1 && !w.floor.length && !B.model.ghosts.some((g) => g.on) && e.state === 'idle' && B.move === 'alone', say({ shown, left: w.floor.length, move: B.move }));
});

whStory('real-bubbles-reach-it', "The jelly's own Bubbles find it and take its Health.", () => {
  const e = startHound(null, { at: [0, 0.4], bubbles: true }), hp = e.hp; step(60 * 4);
  return ok(e.hp < hp, { hp, after: e.hp });
});

whStory('its-sounds-are-recordings', 'Every sound role in its pack plays a real recording when its cue is called, and its fight calls the ones it needs.', async () => {
  unlockAudio(); const loaded = await loadPack('elite-wrackhound'), packs = await (await fetch('/assets/audio/packs.json')).json(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500); const missing = [];
  for (const [role, r] of Object.entries(packs['elite-wrackhound'].roles)) { freeVoices(); const log = cueLog(() => 0); sfx[r.cue[0]](...r.cue.slice(1)); cueLog(null); if (!log.some((c) => c.cue === role && c.recorded)) missing.push(role); await wait(350); }
  const log = cueLog(() => 0); whole(startHound('abreast')); whole(startHound('shake')); whole(startHound('forerun', { at: [0, 0.6] })); cueLog(null);
  const seen = new Set(log.map((c) => c.cue)), silent = Object.keys(packs['elite-wrackhound'].roles).filter((r) => !seen.has(r));
  return ok(loaded && !missing.length && seen.size >= 9, { loaded, missing, silent, seen: [...seen] });
});

whStory('it-is-cheap-to-draw', 'A whole fight, its pack and its healing build no shader, and it and its reflections are a handful of draws.', () => {
  const { APT, GAME } = G(), e = startHound(null, { at: [0, 0.5] }), M = e.brain.model; GAME.render(); const built = APT.renderer.info.programs.length;
  e.cool = 0; for (let k = 0; k < 60 * 16; k++) { step(1); if (k === 60 * 7) e.hp = e.maxHp * 0.6; if (k % 120 === 0) GAME.render(); }
  e.damage(1e6); for (let k = 0; k < 60 * 12; k++) { step(1); if (k % 240 === 0) GAME.render(); } GAME.render();
  return ok(APT.renderer.info.programs.length === built && M.holder.children.length <= 12, { built, now: APT.renderer.info.programs.length, parts: M.holder.children.length });
});

whStory('it-costs-little-from-far-off', 'Close by, it and its dead are drawn whole; from further off with fewer locks and lighter shapes, a quarter as much from 3 m; and not at all behind you. What it is drawn inside of moves with it, whatever it does.', () => {
  const { gfx, tpc: { camera } } = G(), e = startHound(null, { at: [0, 0.5] }), B = e.brain, M = B.model, H = B.home, a = atan2(-H.x, -H.z), parts = [M.holder, B.dead.holder];
  const count = () => { gfx.render(); return gfx.frameInfo.triangles; }, cost = (d, away = 1) => {
    camera.position.set(H.x + B.x + sin(a) * d, H.y + 0.3 * d + 0.1, H.z + B.z + cos(a) * d); camera.lookAt(H.x + B.x + sin(a) * d * (1 - away), H.y + 0.1, H.z + B.z + cos(a) * d * (1 - away)); camera.updateMatrixWorld(); count();
    const all = count(); for (const p of parts) p.visible = false; const rest = count(); for (const p of parts) p.visible = true; return all - rest;
  };
  const near = cost(0.8), mid = cost(3), far = cost(6), behind = cost(3, -1);
  let out = 0; e.cool = 0; for (let k = 0; k < 60 * 20; k++) { step(1); if (k === 60 * 8) e.hp = e.maxHp * 0.6; for (const o of [M.skin, M.coat]) for (const p of [M.headAt, M.mouth, M.backAt, M.J[M.at.pelvis].at, M.J[12].at, M.J[24].at]) if (hypot((p.x ?? p[0]) - o.boundingSphere.center.x, (p.y ?? p[1]) - o.boundingSphere.center.y, (p.z ?? p[2]) - o.boundingSphere.center.z) > o.boundingSphere.radius - 0.1) out++; }
  return ok(near < 155000 && mid < 45000 && far < 30000 && behind === 0 && !out, { near, mid, far, behind, out });
});

whStory('every-bead-bursts', 'Each bead of its Shake bursts where it comes down, every one of them: grains of salt out to the edge of its circle, and none past it.', () => {
  const S = SK().shake, e = startHound('shake'), B = e.brain, J = G().APT.jungle; let had = -1, got = null;
  step(900, () => { if (B.move === 'shake' && B.when && B.t < B.when.lands[0] - 1e-6) had = J.spray.thrown; else if (had >= 0 && !got) got = flung(had); return got; }); e.cool = 1e9;
  const beads = Array.from({ length: S.outers }, (_, k) => B.y1 + k * 2 * PI / S.outers).filter((a) => B.bead(a, S.outer)).map((a) => ({ x: B.home.x + B.x1 + sin(a) * S.outer, z: B.home.z + B.z1 + cos(a) * S.outer, n: 0, far: 0 })); let stray = 0;
  for (const p of got) { const b = beads.reduce((q, o) => (hypot(o.x - p.x, o.z - p.z) < hypot(q.x - p.x, q.z - p.z) ? o : q)), d = reach(p, b.x, b.z); if (d > S.radius * 1.0001) stray++; b.n++; b.far = max(b.far, d / S.radius); }
  G().GAME.render(); const built = builds('spray');
  return ok(built && beads.length > 4 && !stray && beads.every((b) => b.n > 8 && b.far > 0.8), say({ built, stray, beads: beads.map((b) => [b.n, b.far]) }));
});
