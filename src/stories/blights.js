// Stories: what the corruption grows over each scheduled Treasure in the new world (src/blights.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { G, V, fresh, ok, step, story, stub, tp } from './kit.js';
import { CONTENT } from '../content.js';
import { STOPS } from '../first-run.js';
import { juice } from '../juice.js';
import { closeUp } from '../jungle-shader.js';
import { grit, loadScans } from '../jungle-textures.js';

const B = CONTENT.waves.blights, blight = () => G().run.blight, hit = (o = {}, amount = 1) => G().enemies.applyDamage(blight().entry, amount, '#fff', 'story', o);
const broken = () => { for (let i = 0; i < 4 && blight().active; i++) { hit(); step(Math.ceil(B.gap * 60) + 1); } };
const chests = () => G().run.roomTreasures.filter((c) => c.active), bugs = () => G().enemies.list.filter((e) => !e.dead && !e.proxy);
// one stands `off` m from the jelly (from a place of the land's own), due at run time t, the corruption closed over it already (`creeping`: only beginning to)
function grown(t, off = 2, creeping = false) {
  const { run, APT, player } = G(), P = player.position, s = run.spots.filter((p) => Math.hypot(p.at[0], p.at[2]) < 3)[0];
  tp(s.at[0] + off, APT.jungle.land.at(s.at[0] + off, s.at[2]) + 0.01, s.at[2], 0); run.t = t; run.treasureTimesLeft = [t]; run.sown = { spot: s, at: t }; run.scheduleTreasures(); if (!creeping) for (let i = 0; i < 240 && blight().born < 0; i++) step(1); return P;
}

for (const [world, act] of [['jungle', 1], ['mire', 2], ['shore', 3], ['coast', 4]]) {
  story(`${world}/the-corruption-holds-each-treasure`, {
    about: `A scheduled Treasure turns up inside a corrupted ${B.acts[act].name}, on the map in a mark of its own. It never fades, and no other comes while it stands. Four hits break it, however hard, several at once being one and a Burn none; then the Treasure waits there for good and this act's bugs come out, as content/waves.kdl lists them, one line for each in turn. The next comes ${B.rest} s later at the soonest.`,
    [world]: true,
    setup() { fresh({ bubbles: false, lash: false, elites: false, treasures: true }); stub(G().player, 'update', () => {}); },
    play() {
      const { run } = G(), b = blight(), night = run.duration, out = [], want = B.acts[act].out.map((o) => `${o.count} ${o.type}`); let fine = true;
      const check = (k, v) => { if (!v) { fine = false; out.push(k); } };
      grown(20); const slots = { ...run.scheduledTreasureSlots };
      check('stands', b.active && !chests().length && run.markers().some((m) => m.kind === 'blight') && !run.markers().some((m) => m.kind === 'treasure'));
      check('its words name it, not how many hits', [run.treasureLine?.say, STOPS.blight.text(true, b.name)].every((s) => s?.includes(b.name) && !/\d|four|times/i.test(s)));
      const skin = b.u.uSkin.value, worn = b.mesh.geometry.attributes.aSkin, kinds = new Set(); for (let i = 0; i < worn.count; i++) kinds.add(worn.getX(i));
      check('its skin is the land\'s own ground, close up', skin === (act < 3 ? closeUp() : grit(world)) && loadScans.has(act < 3 ? 'land' : world) && [...kinds].every((k) => k < skin.image.depth));
      const wide = [], lit = []; for (let i = 0; i < 90; i++) { step(1); wide.push(b.mesh.scale.x); lit.push(b.u.uPulse.value); }
      check('a heartbeat', Math.max(...wide) / Math.min(...wide) > 1.08 && Math.max(...lit) > 0.9 && Math.min(...lit) < 0.1);
      run.treasureTimesLeft = [25, 30]; for (let i = 0; i < 400; i++) { step(1); if (i % 4 === 0) run.t += 0.3; } const long = run.t;
      check('waits for good', b.active && run.treasureTimesLeft.length === 2 && long > 45);
      hit({ tick: true }, 999); hit({ dot: true }, 999); hit({ pass: 1 }, 999); check('no Burn', b.hp === 4);
      hit({}, 9999); hit({}, 9999); hit(); check('a burst is one', b.hp === 3); step(30); hit({}, 0.01); check('a small one counts', b.hp === 2); step(30); hit(); step(30);
      check('not yet', b.active && b.hp === 1 && !bugs().length); const kills = run.kills, xp = run.xpDrops.list.length; hit(); step(2);
      const c = chests()[0]; check('breaks', !b.active && chests().length === 1 && !c.timed && c.pos.distanceTo(b.position) < 0.01 && run.kills === kills && run.xpDrops.list.length === xp && run.markers().some((m) => m.kind === 'treasure'));
      const held = () => Object.entries(bugs().reduce((n, e) => ({ ...n, [e.type]: (n[e.type] || 0) + 1 }), {})).map(([k, n]) => `${n} ${k}`).join(), got = [held()];
      const at = run.t; step(Math.floor(B.rest * 60) - 90); check('a rest', !b.active); step(150); check('then the next', run.sown?.at || b.active); for (let i = 0; i < 1200 && !b.active; i++) step(1); const gap = run.t - at;
      for (let n = 1; n <= B.acts[act].out.length; n++) {      // ... and every one after it
        G().enemies.clear(); b.hide(); run.roomTreasures.forEach((t) => t.hide()); run.blightRest = 0; run.blightsOut = n; grown(100); broken(); got.push(held());
      }
      check('its bugs', got.join(' | ') === [...want, want.at(-1)].join(' | '));
      // with the Boss nearly here none turns up; one that stands is gone as it comes
      b.hide(); run.blightRest = 0; run.t = night - B.late + 1; run.treasureTimesLeft = [run.t]; run.scheduleTreasures(); check('too late', !b.active && !run.treasureTimesLeft.length);
      grown(night - B.late - 1); const stood = b.active; run.startBossIntro(); step(80); check('withers', stood && !b.active && !b.mesh.visible && !run.markers().length);
      return ok(fine, { out, got, want, gap: +gap.toFixed(1), slots });
    },
  });
}

for (const [act, world] of ['jungle', 'mire', 'shore', 'coast'].entries()) story(`${world}/the-corruption-stands-on-the-ground`, {
  about: 'Wherever one can turn up the ground is level as far as its foot reaches, with nothing in the way, and it is a place the land allows a Treasure (dry, clear of traps), and there are places enough; it stands lower where the ground falls away. While it is between the camera and the jelly it thins away, and comes back after.',
  [world]: true,
  setup() { fresh({ elites: false, treasures: true, bubbles: false, lash: false }); },
  play() {
    const { run, player, tpc } = G(), drops = run.spots.map((s) => run.footing([s.at[0], s.y, s.at[2]])), level = drops.every((d) => d < 0.035), barred = run.spots.filter((s) => !run.stage.open(s.at[0], s.at[2])).map((s) => s.label);
    const P = grown(20), b = blight(), clear = b.u.uVeil.value, eye = tpc.camera.position, d = Math.hypot(b.position.x - eye.x, b.position.z - eye.z);
    const sunk = Math.abs(b.sink - run.footing(b.position.toArray())) < 1e-6 && b.mesh.position.y <= b.position.y - b.sink + 1e-6;
    const way = V(b.position.x - eye.x, 0, b.position.z - eye.z).divideScalar(d), behind = { position: b.position.clone().addScaledVector(way, 0.2) }, beside = { position: b.position.clone().addScaledVector(way, -0.2) };
    for (let i = 0; i < 40; i++) b.update(1 / 60, behind, eye); const hid = b.u.uVeil.value; for (let i = 0; i < 60; i++) b.update(1 / 60, beside, eye); const back = b.u.uVeil.value;
    return ok(level && !barred.length && run.spots.length >= 24 && sunk && hid > 0.6 && back < 0.05, { act: act + 1, barred, spots: run.spots.length, rejects: run.spotRejects, worst: +Math.max(...drops).toFixed(3), sunk, clear, hid, back });
  },
});

story('jungle/every-jelly-breaks-the-corruption', {
  about: 'Every jelly type, standing by a corrupted stump with no Treasure and no upgrade, breaks it with its own attack in under 12 s; the jelly can\'t walk through it.',
  jungle: true,
  setup() { fresh({ elites: false, treasures: true }); },
  play() {
    const took = {}, slow = [];
    for (const id of Object.keys(CONTENT.jellies)) {
      fresh({ elites: false, treasures: true, types: id }); const P = grown(20, 0.2), { run } = G(); let n = 0; while (blight().active && n < 720) { step(1); n++; } took[id] = +(n / 60).toFixed(1); if (blight().active || n < 60) slow.push(id);
    }
    // solid: swimming at it, the jelly is held off its middle
    fresh({ elites: false, treasures: true, bubbles: false, lash: false }); const P = grown(20, 0.3), b = blight(), { player } = G(); let near = 9;
    for (let i = 0; i < 90; i++) { player.moveHorizontal(Math.sign(b.position.x - P.x) * 0.005, 0); step(1); near = Math.min(near, Math.hypot(P.x - b.position.x, P.z - b.position.z)); }
    return ok(!slow.length && near > 0.1 && near < 0.3, { took, slow, near: +near.toFixed(3) });
  },
});

story('jungle/the-corruption-comes-back-with-the-run', {
  about: 'A run picked up again has its corrupted stump where it stood, with the hits it had taken and the bugs it held; broken already, its Treasure is there, still an ordinary one, and the next one\'s wait goes on.',
  jungle: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, treasures: true }); },
  play() {
    const { run } = G(), b = blight(), again = () => { const M = JSON.parse(JSON.stringify(run.progress())); fresh({ bubbles: false, lash: false, elites: false, treasures: true }); run.resumeAct(M); step(2); };
    grown(20); run.blightsOut = b.n = 2; b.slot = 1; hit(); step(30); hit(); step(30); const at = b.position.clone(); again();
    const back = b.active && b.hp === 2 && b.n === 2 && b.slot === 1 && run.blightsOut === 2 && b.position.distanceTo(at) < 1e-3; hit(); step(30); hit(); step(2);
    const out = bugs().map((e) => e.type).join() === 'mosquito,mosquito,mosquito,mosquito', rest = run.blightRest; again(); const c = chests()[0];
    return ok(back && out && !b.active && c?.freed && c.scheduledSlot === 1 && !c.timed && run.blightRest === rest && rest > run.t, { back, out, rest, t: run.t, chest: c && { freed: c.freed, slot: c.scheduledSlot } });
  },
});

for (const world of ['jungle', 'mire', 'shore', 'coast']) story(`${world}/the-corruption-closes-over-the-light`, {
  about: 'A scheduled Treasure\'s light lies gold on the ground for a moment; the corruption creeps in over it along the ground from all round and closes in about two seconds, and only then is there something to hit, solid, with its line on the screen. Far from the jelly two beats of dim red light come from that way, brightest right beside it, where any screen shows them. A Boss, a new run and a save in the middle of it each end well. So in every land. Broken, its strands sink away. With Reduce effects it is there at once.',
  [world]: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, treasures: true }); stub(G().player, 'update', () => {}); },
  play() {
    const { run, fx } = G(), b = blight(), C = b.creep, held = [], real = fx.glow.hold, out = {}; let on = true; stub(fx.glow, 'hold', function (at, color, ...more) { if (on) held.push([at.x, at.z, color, more[1], Math.hypot(at.x - G().player.position.x, at.z - G().player.position.z)]); return real.call(this, at, color, ...more); });
    const P = grown(20, 2.4, true); step(2); hit(); out.creeps = b.active && b.hp === 4 && !run.treasureLine && b.mesh.scale.x < 0.01 && C.mesh.visible && held.some((h) => h[2] === b.gold) && run.markers().some((m) => m.kind === 'blight');
    const a = C.geo.attributes.position; out.lies = Array.from({ length: a.count }, (_, i) => Math.abs(a.getY(i) - run.stage.ground(a.getX(i), a.getZ(i)))).every((d) => d < 0.03);
    let n = 2; held.length = 0; for (; n < 300 && b.born < 0; n++) step(1); out.secs = +(n / 60).toFixed(2); for (let i = 0; i < 150; i++) step(1);
    const red = held.filter((h) => h[2] === C.red), near = Math.min(...red.map((h) => Math.hypot(h[0] - P.x, h[1] - P.z))); out.way = red.length > 60 && near > 0.12 && red.reduce((a, h) => (h[3] > a[3] ? h : a))[4] < 0.32 && red.every((h) => (h[0] - P.x) * (b.position.x - P.x) + (h[1] - P.z) * (b.position.z - P.z) > 0);
    out.says = run.treasureLine?.say?.includes(b.name); hit(); out.hit = b.hp === 3; step(30); broken(); step(60); out.sinks = !b.active && !C.mesh.visible;
    run.roomTreasures.forEach((t) => t.hide()); held.length = 0; b.hide(); run.blightRest = 0; grown(60, 0.8, true); while (b.born < 0) step(1); step(150); out.close = !held.some((h) => h[2] === C.red);
    const again = () => { b.hide(); run.blightRest = 0; grown(20, 1, true); step(20); return b.born < 0; };
    out.boss = again() && (b.shrivel(), step(200), !b.active && !run.treasureLine && !C.mesh.visible);
    out.save = again(); const kept = JSON.parse(JSON.stringify(run.progress())); fresh({ bubbles: false, lash: false, elites: false, treasures: true }); out.hidden = !C.mesh.visible && !b.active; run.resumeAct(kept); step(30); out.save &&= b.active && b.born >= 0 && b.hp === 4;
    b.hide(); run.blightRest = 0; stub(juice, 'calm', true); grown(100, 1, true); out.calm = b.born >= 0 && !C.mesh.visible; on = false;
    return ok(out.creeps && out.lies && out.secs > 1.9 && out.secs < 2.6 && out.way && out.says && out.hit && out.sinks && out.close && out.calm && out.boss && out.save && out.hidden, out);
  },
});
