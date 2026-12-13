// Stories: act 2: the hallway and bathroom (played in a page opened on act 2). Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { bus } from '../events.js';
import { STAGES } from '../stages.js';
import { isDeep, pitch } from '../sfx.js';
import { TeleMaterial, VolumeMaterial, hostile } from '../vfx.js';
import { G, JUMP_FEET, V, act2, balloonWarning, besideSoap, byDoor, feelSpy, fresh, hallClock, holdJelly, offs, ok, onBench, record, restore, sim, soapElite, startBalloon, startClock, startSoap, startPiping, step, story, stub, tp, warningsAt, whipper } from './kit.js';

// --- act 1 hands over to act 2
story('acts/act-1-leads-to-act-2', {
  about: 'Beating the act 1 boss, growing and taking a new element offers the way on to act 2, with the score so far.',
  setup() { fresh(); },
  play() {
    const { run, menus } = G();
    run.kills = 12;
    run.metamorph();
    document.querySelector('.jf-card')?.click();     // the evolution
    run.evolutionReveal.finish();                  // skip the transformation before the next reward
    document.querySelector('.jf-card')?.click();     // the boss's element reward
    const text = document.querySelector('.jf-modal, .jf-panel, #g-ui')?.innerText || document.body.innerText;
    const go = [...document.querySelectorAll('button')].some((b) => /On to act 2/.test(b.textContent));
    menus.close();
    return ok(go && /Act 1 complete/.test(text) && /Score so far/.test(text), { go, text: text.slice(0, 160) });
  },
});

// the shower curtain is cloth to look at, not to climb: no climb zone covers it, so holding jump beside it does not lift the jelly
story('act2/shower-curtain-cannot-be-climbed', {
  about: "Hold jump in the curtain's old climb box: the jelly isn't gripping fabric (no climb zone, no hint) and doesn't rise; the curtain is still drawn and still sways.",
  act: 2,
  setup() { fresh({ elites: false }); tp(0.45, 0.03, 7.13, 0); step(10); },
  play() {
    const { traversal, player, input, ambient } = G();
    const zone = traversal.query(player.position).climb, names = traversal.climbs.map((c) => c.name);
    input.keys = new Set(['Space']); step(30); input.keys = new Set();
    const swayed = (ambient?.hangs ?? []).some((h) => /curtain/i.test(h.mesh?.name || ''));
    return ok(!zone && !names.some((n) => /curtain/i.test(n)) && !player.climbing && player.position.y < 0.6 && !!G().APT.root.getObjectByName('Shower_curtain'), { zone: zone?.name, names, y: player.position.y, swayed });
  },
});

// a player said the hall and the bathroom looked unconnected on the minimap: each room is its own outline, with the wall between them
story('act2/minimap-opens-the-bathroom-doorway', {
  about: "On act 2's minimap the bathroom doorway is an opening between the hall and the bathroom: no outline across it, a jamb either side, and the wall outlines still drawn past it.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const { hud } = G(), c = hud.map, g = c.getContext('2d'), at = { x: 2.5, y: 0, z: 6.5 };
    hud.showMap(true);
    hud.mapAt = undefined;                // drawn now, not on the map's own clock
    hud.update(at, 0, Math.PI / 2, []);   // looking west, into the bathroom
    const W = c.width, R = W / 2, b = hud.bounds, s = W / Math.max(b.x1 - b.x0, b.z1 - b.z0), t = hud.mapTurn, d = g.getImageData(0, 0, W, W).data;
    // the brightest pixel along a line on the floor (outlines are the map's only bright ink there)
    const line = (x0, z0, x1, z1) => {
      let top = 0;
      for (let k = 0; k <= 200; k++) {
        const dx = (x0 + (x1 - x0) * k / 200 - at.x) * s, dz = (z0 + (z1 - z0) * k / 200 - at.z) * s;
        const i = (Math.round(R + dx * Math.sin(t) + dz * Math.cos(t)) * W + Math.round(R + dx * Math.cos(t) - dz * Math.sin(t))) * 4;
        top = Math.max(top, d[i]);
      }
      return top;
    };
    const doorway = line(1.45, 6.52, 1.9, 6.52), wall = line(1.45, 7.5, 1.9, 7.5), jamb = line(1.68, 6.7, 1.68, 7.1);
    return ok(doorway < 120 && wall > 160 && jamb > 160, { doorway, wall, jamb });
  },
});

// --- act 2: the hallway and the bathroom (stage2.js). These play in a page opened on act 2,
// carrying a level-6 run with a Candle (tests/run.mjs)
// Beat every elite in this act and walk (jumping now and then) to the chest it leaves, from an
// open spot 25 cm away: the chest must be on an open spot and touchable, never inside or under
// anything (the Kettle's once landed inside the kettle, the Controller's under an overhang)
export function eliteChestsReachable() {
  const { run } = G(), out = {};
  stub(run.ui, 'choose', () => {});
  stub(run.hud, 'toast', () => {});
  for (const E of [...run.elites.list]) {
    for (const t of run.roomTreasures) t.hide();
    E.dead = true;
    step(10);
    const t = run.roomTreasures.find((x) => x.active);
    if (!t) { out[E.kind] = 'no chest'; continue; }
    const p = t.pos.clone(), open = run.openSpot([p.x, p.y, p.z]).ok;
    let taken = false;
    for (let k = 0; k < 16 && !taken; k++) {
      const a = (k / 16) * Math.PI * 2, sx = p.x + Math.cos(a) * 0.25, sz = p.z + Math.sin(a) * 0.25;
      const o = run.openSpot([sx, p.y, sz]);
      if (!o.ok || Math.abs(o.y - p.y) > 0.15) continue;
      tp(sx, o.y + 0.02, sz, 0);
      for (let i = 0; i < 60 * 5 && t.active; i++) {
        const P = G().player.position;
        G().player.facing = Math.atan2(p.x - P.x, p.z - P.z); G().tpc.yaw = G().player.facing + Math.PI;
        G().input.keys = new Set(['KeyW']);
        if (i % 40 === 0) G().input.jumpQueued = true;
        G().GAME.step(1 / 60);
      }
      G().input.keys = new Set();
      taken = !t.active;
    }
    out[E.kind] = open && taken ? 'ok' : `open ${open}, taken ${taken}`;
  }
  restore();
  return ok(Object.keys(out).length > 0 && Object.values(out).every((v) => v === 'ok'), out);
}
story('elites/every-chest-reachable', {
  about: 'Every act 1 elite (Controller, Mug, Kettle) leaves its chest on an open spot the jelly can walk or jump to and touch: never inside the kettle or under the controllers.',
  setup() { fresh({ treasures: false }); },
  play: eliteChestsReachable,
});
act2('every-elite-chest-reachable', {
  about: 'Every act 2 elite (Soap Dispenser, Wall Clock, Cream Whipper) leaves its chest on an open spot the jelly can walk or jump to and touch.',
  setup() { fresh({ treasures: false }); },
  play: eliteChestsReachable,
});
for (const v of STAGES[1].vents) {
  act2(`vent-to-${v.to.replace('the ', '').replace(/ /g, '-')}`, {
    about: `Stepping on the ${v.name.toLowerCase()} flings you onto ${v.to}.`,
    setup() { fresh({ elites: false }); tp(v.at[0], 0.05, v.at[2], 0); },
    play() {
      const r = sim(3);
      const [x, y, z] = r.pos, [lx, ly, lz] = v.land;
      return ok(Math.hypot(x - lx, z - lz) < 0.08 && Math.abs(y - ly) < 0.06 && r.grounded, { end: r.pos, target: v.land });
    },
  });
}

// The fluted sideboard's flutes and dark body are one instanced mesh, which nothing collides with
// (so no camera ray finds it): when the camera sees through the sideboard, they fade with it
act2('camera-sees-through-the-sideboard', {
  about: 'In the hallway, whenever the camera looks through the fluted sideboard, its flutes and dark body fade too (not just its solid parts), with no shader built on the spot.',
  setup() { fresh({ elites: false }); },
  play() {
    const { tpc, APT } = G();
    // compile() builds hidden objects too (the layout editor's selection box, once it's been opened),
    // so build what's already in the scene first and count only what seeing through the sideboard needs
    G().GAME.compile();
    const programs = APT.renderer.info.programs.length;
    const parts = new Set(), flutes = [];
    APT.scene.getObjectByName('Fluted_sideboard').traverse((o) => { if (!o.isMesh) return; parts.add(o); if (o.isInstancedMesh) flutes.push(o); });
    let through = 0, missed = 0;
    for (const [x, y, z] of [[2.95, 0.05, 6.4], [2.95, 0.05, 6.75], [2.95, 0.05, 7.05], [3.27, 0.85, 6.8]]) {
      for (let k = 0; k < 16; k++) {
        tp(x, y, z, (k * Math.PI) / 8); step(20); G().batcher.sync(); G().GAME.compile();
        if (![...tpc.over].some((m) => parts.has(m))) continue;
        through++;
        if (!flutes.every((m) => tpc.over.has(m))) missed++;
      }
    }
    const newShaders = APT.renderer.info.programs.length - programs;
    return ok(flutes.length > 0 && through > 0 && missed === 0 && newShaders === 0, { flutes: flutes.length, through, missed, newShaders });
  },
});

act2('rugs-and-mats-stay-solid', {
  about: 'Bathroom floor rugs and mats (Duck rug, Round bath rug, Bath mat) stay solid and never fade for the camera.',
  setup() { fresh({ elites: false }); },
  play() {
    const { tpc, APT } = G(), parts = [];
    for (const name of ['Duck_rug', 'Round_bath_rug', 'Bath_mat']) {
      const g = APT.scene.getObjectByName(name);
      if (g) g.traverse((o) => { if (o.isMesh) parts.push(o); });
    }
    const mats = parts.map((m) => m.material);
    tpc.over.clear(); tpc.solid.clear();
    for (const m of parts) tpc.over.add(m);
    for (let i = 0; i < 60; i++) tpc.fade(1 / 60);
    const faded = parts.filter((m, i) => tpc._fades.has(m) || m.material !== mats[i]).length;
    tpc.over.clear();
    return ok(parts.length >= 3 && faded === 0, { parts: parts.length, faded });
  },
});

act2('soap-dispenser-stands-in', {
  about: 'The soap dispenser by the tap comes alive as an elite (the real one hides while it fights), and the pink soap inside drains as it\'s hurt.',
  setup() { fresh(); besideSoap(); },
  play() {
    const e = soapElite();
    if (!e) return ok(false, { elite: 'missing' });
    step(10);
    const full = e.model.liquid.scale.y;
    G().enemies.applyDamage(e.entry, e.maxHp * 0.6);
    step(60);
    const drained = e.model.liquid.scale.y < full * 0.5;
    return ok(e.hidden && !e.hidden.visible && e.name === 'The Soap Dispenser' && drained, { hidden: !!e.hidden, realShown: e.hidden?.visible, full: +full.toFixed(3), now: +e.model.liquid.scale.y.toFixed(3) });
  },
});
act2('soap-bubble-trap', {
  about: "Bubble trap: it pumps up a big bubble and lets it go; the bubble drifts after the jelly (slower than it swims) with a pink circle under it filling. One that reaches the jelly holds it and carries it toward the Dispenser, then pops on it: 4, and a slick that makes it slip. One that is shot pops harmlessly, and is something the jelly's attacks can aim at.",
  setup() { startSoap(0); },
  play() {
    const out = {};
    for (const shoot of [false, true]) {
      const e = startSoap(0), { run, enemies } = G(), player = holdJelly(), log = soapHits('soap'), T = e.def.skills.trap;
      let trap = null, warned = false, held = false, slipped = false, pull = 0, aimed = false;
      step(60 * 8, () => {
        trap ||= run.elites.traps.find((B) => B.loose);
        if (trap && !trap.held && trap.warn.parent && trap.warn.material.progress > 0) warned = true;
        if (trap) aimed = aimed || enemies.list.includes(trap.entry);
        if (shoot && trap && trap.loose && !trap.dead) enemies.applyDamage(trap.entry, 5);
        if (trap?.held) { held = true; if (run.elites.pull) pull = Math.max(pull, run.elites.pull.length()); }
        if (run.slipT > 0) slipped = true;
        return trap?.gone && e.state === 'idle';
      });
      out[shoot ? 'shot' : 'caught'] = { warned, aimed, held, pull: +pull.toFixed(2), slipped, hits: log.map((d) => d.amount), left: run.elites.traps.length, entryDead: !!trap?.entry.dead };
    }
    const { caught: c, shot: s } = out;
    return ok(c.warned && c.aimed && c.held && c.slipped && c.hits[0] === 4 && !c.left && c.entryDead && s.aimed && !s.held && !s.hits.length && s.entryDead, out);
  },
});
act2('soap-dispenser-bubble-ring', {
  about: 'Bubble ring: it foams up while a pink ring fills round it, then lets go three rings of soap bubbles drifting outward, each with one gap to slip through. They all pop before long.',
  setup() { fresh({ hurt: true }); besideSoap(); const e = soapElite(); e.cool = 0; e.next = 1; },
  play() {
    const { run } = G(), e = soapElite(), dirs = [], bub = run.elites.bubble.bind(run.elites);
    stub(run.elites, 'bubble', (from, dir, ...rest) => { dirs.push(Math.atan2(dir.x, dir.z)); return bub(from, dir, ...rest); });
    let warned = false;
    step(60 * 6, () => { if (e.state === 'windup' && e.tele.length) warned = true; });
    if (!dirs.length) return ok(false, { warned, bubbles: 'none' });
    const angles = dirs.slice(0, 16).sort((a, b) => a - b);   // the first ring's bubbles
    // the widest gap between neighbouring bubbles (going round) is the way through
    const gaps = angles.map((a, i) => (i ? a - angles[i - 1] : a + Math.PI * 2 - angles.at(-1)));
    const widest = Math.max(...gaps) * 180 / Math.PI;
    return ok(warned && dirs.length === 48 && angles.length === 16 && widest > 50 && run.elites.soapBubbles.length === 0, { warned, count: dirs.length, widest: Math.round(widest), left: run.elites.soapBubbles.length });
  },
});
act2('soap-dispenser-angry', {
  about: 'Under its angry threshold the Soap Dispenser blows two bubble traps instead of one, and lets go five bubble rings instead of three, of 16 foam columns each.',
  setup() { fresh({ hurt: true }); besideSoap(); const e = soapElite(); e.hp = e.maxHp * 0.4; e.cool = 0; e.next = 0; },
  play() {
    const { run } = G(), e = soapElite();
    holdJelly();   // counting its attacks: the globs' pushback can carry the jelly out of its reach
    let traps = 0, bubbles = 0;
    const trap = run.elites.trapBubble.bind(run.elites), bub = run.elites.bubble.bind(run.elites);
    stub(run.elites, 'trapBubble', (...a) => { traps++; return trap(...a); });
    stub(run.elites, 'bubble', (...a) => { bubbles++; return bub(...a); });
    step(60 * 4, (i) => i > 10 && e.state === 'idle');          // the bubble traps, to their end
    e.cool = 0; e.next = 1;
    step(60 * 3, (i) => i > 10 && e.state === 'idle');          // then the bubble rings
    return ok(traps === 2 && bubbles === 80, { traps, bubbles });
  },
});
function soapHits(source = 'soap') { const s = []; offs.push(bus.on('damage_taken', (d) => { if (d.source === source) s.push(d); })); return s; }
// let a ring go, then put the jelly 20 cm out in the path of one of its bubbles, grounded or jumping
function bubbleVsJelly(jump) {
  const { run } = G(), e = soapElite(), player = holdJelly(), hits = soapHits('soap-bubble');
  const floor = e.base.y, toYou = Math.atan2(player.position.x - e.base.x, player.position.z - e.base.z);
  player.position.set(e.base.x + Math.sin(toYou) * 0.12, floor, e.base.z + Math.cos(toYou) * 0.12); player.grounded = true;
  e.next = 1; e.cool = 0;
  step(400, () => run.elites.soapBubbles.length > 0);
  // the bubble drifting nearest the open vanity (where you stood)
  const off = (b) => Math.abs(Math.atan2(Math.sin(Math.atan2(b.v.x, b.v.z) - toYou), Math.cos(Math.atan2(b.v.x, b.v.z) - toYou)));
  const b = [...run.elites.soapBubbles].sort((x, y) => off(x) - off(y))[0];
  // test this one bubble without another ring crossing the jelly during the measurement
  e.state = 'idle'; e.cool = 99; e.rings = 0; e.clearTele();
  for (const other of run.elites.soapBubbles) if (other !== b) run.elites.scene.remove(other.m);
  run.elites.soapBubbles = [b];
  const dir = b.v.clone().normalize();
  player.position.set(e.base.x + dir.x * 0.2, floor + (jump ? JUMP_FEET : 0), e.base.z + dir.z * 0.2); player.grounded = !jump;
  const h0 = hits.length;
  step(150, () => hits.length > h0 || !run.elites.soapBubbles.includes(b));
  return hits.length - h0;
}
act2('soap-bubble-ring-full-height', {
  about: "A bubble ring's bubbles are columns of foam from near the vanity to above a jump: one hits a grounded jelly and a jumping one alike, so the ring's gap is the only way through.",
  setup() { startSoap(1); },
  play() {
    const grounded = bubbleVsJelly(false);
    startSoap(1);
    const jumping = bubbleVsJelly(true);
    return ok(grounded === 1 && jumping === 1, { grounded, jumping });
  },
});
act2('soap-attacks-build-no-shader', {
  about: "Starting the Soap Dispenser's bubble trap and bubble ring builds no new shader: their Warnings (floor circles) and bubbles were built behind Play.",
  setup() { startSoap(0); },
  play() {
    const { APT, batcher, run } = G(), programs = APT.renderer.info.programs.length, e = soapElite();
    holdJelly();
    step(400, () => run.elites.traps.some((B) => B.loose));
    const shown = run.elites.traps.some((B) => B.warn.parent);
    batcher.sync(); G().GAME.compile();
    step(600, () => e.state === 'idle' && !run.elites.traps.length);
    e.next = 1; e.cool = 0;
    step(400, () => e.state === 'windup' && e.tele.length > 0);   // the ring's Warning shown
    batcher.sync(); G().GAME.compile();
    step(400, () => run.elites.soapBubbles.length > 0);            // and its bubbles
    batcher.sync(); G().GAME.compile();
    const newShaders = APT.renderer.info.programs.length - programs;
    return ok(shown && newShaders === 0, { newShaders, shown });
  },
});
act2('one-on-one-soap-dispenser', {
  about: 'The 1 on 1 (dev) picker puts you on the vanity beside the Soap Dispenser, alone with it.',
  setup() { fresh(); },
  play() {
    const { run, player } = G();
    const pick = run.duelChoices().find((p) => p.name === 'The Soap Dispenser (elite, act 2)');
    if (!pick) return ok(false, { pick: 'missing' });
    run.startDuel(pick);
    step(30);
    const e = soapElite(), d = e ? Math.hypot(player.position.x - e.base.x, player.position.z - e.base.z) : 9;
    return ok(run.elites.alive.length === 1 && e && d < 0.5 && player.position.y > 0.8, { elites: run.elites.alive.length, near: +d.toFixed(2), y: +player.position.y.toFixed(2) });
  },
});
act2('dev-fight-boss-starts-the-clog', {
  about: 'On an act 2 page, the Fight boss pick for this act starts the Clog\'s intro in place.',
  setup() { fresh(); },
  play() {
    const { run } = G();
    const pick = run.bossChoices().find((p) => p.name === 'The Clog (boss, act 2)');
    if (!pick) return ok(false, { pick: 'missing' });
    run.startBossFight(pick);
    const intro = run.phase === 'intro';
    // the Clog takes its time rising: wait for the boss itself (clicking through any cards, as clogFight does)
    for (let i = 0; i < 360 && !run.boss; i++) { document.querySelector('.jf-card')?.click(); step(1); }
    return ok(intro && !!run.boss, { intro, boss: !!run.boss, phase: run.phase });
  },
});
const oldClockShown = () => { let shown = false; G().APT.root.traverse((o) => { if (/^Ornate_wall_clock/.test(o.name) && o.isMesh && o.visible) shown = true; }); return shown; };
act2('clock-hangs-on-the-wall', {
  about: 'The detailed wall clock hangs over the cubby bench in place of the apartment\'s simple one, its hands showing the real time.',
  setup() { fresh(); tp(2.75, 0.05, 6.6, 0); },
  play() {
    const e = hallClock();
    if (!e) return ok(false, { clock: 'missing' });
    step(120);
    const d = new Date(), want = -(d.getMinutes() + d.getSeconds() / 60) / 60 * Math.PI * 2, got = e.model.minuteHand.rotation.z;
    const off = Math.abs(Math.atan2(Math.sin(want - got), Math.cos(want - got)));
    return ok(!oldClockShown() && Math.abs(e.holder.position.y - 1.12) < 0.01 && off < 0.1, { oldShown: oldClockShown(), y: +e.holder.position.y.toFixed(3), handOff: +off.toFixed(3) });
  },
});
act2('clock-comes-down-to-fight', {
  about: 'Land on the cubby bench and the clock comes alive: it slides down the wall to fight you there, and goes back up once you leave.',
  setup() { fresh(); onBench(); },
  play() {
    const e = hallClock();
    step(90);
    const down = e.holder.position.y, ready = e.ready;
    e.cool = 99;
    tp(2.75, 0.05, 6.6, 0);
    step(60 * 4);
    const up = e.holder.position.y;
    return ok(down < 0.5 && ready && up > 1.1, { down: +down.toFixed(3), ready, up: +up.toFixed(3) });
  },
});
act2('clock-can-be-hit', {
  about: 'Down on the bench, the clock\'s mask is in reach: your bubbles hurt it.',
  setup() { fresh(); onBench(1.9, 7.42); G().run.hurt = () => {}; const e = hallClock(); e.cool = 99; },
  play() {
    const e = hallClock();
    step(60 * 5);
    return ok(e.hp < e.maxHp, { hp: Math.round(e.hp), max: e.maxHp });
  },
});
act2('clock-sweeping-hands', {
  about: 'Sweeping hands: a half circle fills on the bench while the hands whirl, then a golden hand sweeps across it for 4. In a far front corner of the bench it can\'t reach you.',
  setup() { fresh({ hurt: true, bubbles: false, lash: false }); onBench(); },
  play() {
    const sweep = (x, z) => {
      fresh({ hurt: true, bubbles: false, lash: false }); onBench(x, z);
      const e = hallClock(), log = record('damage_taken');
      step(90); e.cool = 0; e.next = 0;
      let warned = false, swept = false;
      step(60 * 3, () => { if (e.state === 'windup' && e.tele.length) warned = true; if (e.beam) swept = true; return swept && e.state === 'idle'; });
      return { warned, swept, hits: log.filter((d) => d.source === 'clock').map((d) => d.amount) };
    };
    const mid = sweep(2.0, 7.42), corner = sweep(2.14, 7.08);
    return ok(mid.warned && mid.swept && mid.hits[0] === 4 && corner.swept && !corner.hits.length, { mid, corner });
  },
});
act2('clock-wreath-boomerang', {
  about: 'Victory\'s wreath: a line on the bench shows where she\'ll throw it, then the wreath flies out along it and comes back to her hand: 4 if it catches you.',
  setup() { fresh({ hurt: true, bubbles: false, lash: false }); onBench(); },
  play() {
    const { run } = G(), e = hallClock(), log = record('damage_taken');
    step(90); e.cool = 0; e.next = 1;
    let warned = false, flew = false;
    step(60 * 6, () => { if (e.state === 'windup' && e.tele.length) warned = true; if (run.elites.thrown.length) flew = true; return flew && e.state === 'idle' && e.model.wreath.visible; });   // 6 s: at Elite pace recover 1.2 the rest before it plus its 0.5 s-each-way flight outlast the old 4
    const hits = log.filter((d) => d.source === 'clock-wreath').map((d) => d.amount);
    return ok(warned && flew && hits[0] === 4 && e.model.wreath.visible && !run.elites.thrown.length, { warned, flew, hits, back: e.model.wreath.visible });
  },
});
// put the jelly on the bench 20 cm out from the clock, `hours` from twelve on its face (Telling the time)
function onTheHour(e, player, bench, hours) {
  const b = e.holder.rotation.y - hours * Math.PI / 6;
  player.position.set(e.base.x + Math.sin(b) * 0.2, bench, e.base.z + Math.cos(b) * 0.2); player.grounded = true;
}
act2('clock-tells-the-time', {
  about: 'Under its angry threshold the clock also tells the time: three times its hands snap to a time and a wedge Warning (a floor wedge with the cone over it) fills on the bench under each hand; on the chime both strike: 4 to a jelly in one, nothing to one standing between them. Its attacks then go round three ways.',
  setup() { startClock(2, { angry: true }); },
  play() {
    const { e, player, bench } = startClock(2, { angry: true }), log = record('damage_taken');
    let round = null, rounds = 0, pointing = true, wedges = 0;
    const plan = ['in', 'between', 'in'], perRound = [];
    step(60 * 6, () => {
      if (e.round != null && e.round >= 0 && e.round !== round) {
        round = e.round; rounds++; perRound.push(log.filter((d) => d.source === 'clock-chime').length);
        const [h, m] = e.hours, free = [-3, -2, -1, 0, 1, 2, 3].sort((x, y) => Math.min(Math.abs(y - h), Math.abs(y - m)) - Math.min(Math.abs(x - h), Math.abs(x - m)))[0];
        onTheHour(e, player, bench, plan[round] === 'in' ? h : free);
        wedges = Math.max(wedges, e.tele.filter((t) => t.material.shape === 'wedge' || t.material.kind === 'cone').length);
      }
      if (e.hours && e.stateT % 1 > 0.7) pointing = pointing && Math.abs(e.model.hourHand.rotation.z + e.hours[0] * Math.PI / 6) < 0.1;
      return rounds && e.state === 'idle';
    });
    perRound.push(log.filter((d) => d.source === 'clock-chime').length);
    const each = perRound.slice(1).map((n, i) => n - perRound[i]);
    const order = [0, 1, 2, 3].map(() => e.next++ % (e.hp < e.maxHp * e.def.angry ? 3 : 2));
    return ok(rounds === 3 && wedges === 4 && pointing && each.join() === '1,0,1' && log.find((d) => d.source === 'clock-chime')?.amount === 4 && order.includes(2), { rounds, wedges, pointing, each, order });
  },
});
act2('clock-beaten-hangs-again', {
  about: 'Beat the clock and it goes back up its wall as a plain clock (no face, no health bar), still keeping time; its treasure lands on the bench below, in reach.',
  setup() { fresh(); onBench(); },
  play() {
    const { run, enemies, menus } = G(), e = hallClock(), log = record('elite_defeated');
    step(90);
    enemies.applyDamage(e.entry, e.maxHp + 1);
    step(10);
    const chest = run.roomTreasures.find((t) => t.active && !t.timed), picked = !!chest && chest.pos.y < 0.8 && !menus.open;
    step(60 * 3);
    return ok(log.length === 1 && e.decor && !e.model.face.visible && !e.bar.visible && e.holder.position.y > 1.1 && run.elites.decor.includes(e) && picked, { chestY: chest && +chest.pos.y.toFixed(2), defeated: log.length, decor: !!e.decor, y: +e.holder.position.y.toFixed(3), picked });
  },
});
function clockHits(source) { const c = []; offs.push(bus.on('damage_taken', (d) => { if (d.source === source) c.push(d); })); return c; }
// the clock's Warning, as the scene holds it: its floor shapes and volumes
function clockWarning(e) {
  const kids = G().APT.scene.children, mine = (o) => e.tele.includes(o);
  return { floor: kids.filter((o) => mine(o) && o.material instanceof TeleMaterial), volume: kids.filter((o) => mine(o) && o.material instanceof VolumeMaterial) };
}
act2('clock-sweep-warning-has-volume', {
  about: "The sweeping hands' Warning is the half circle on the bench with a low volume over it (2 cm), filling together; both go after the sweep.",
  setup() { startClock(0); },
  play() {
    const e = hallClock();
    step(200, () => clockWarning(e).floor.length);
    step(10);
    const w1 = clockWarning(e), p1 = [w1.floor[0]?.material.progress, w1.volume[0]?.material.progress];
    step(10);
    const w2 = clockWarning(e), p2 = [w2.floor[0]?.material.progress, w2.volume[0]?.material.progress];
    const filling = !!(w1.floor[0] && w1.volume[0]) && Math.abs(p1[0] - p1[1]) < 1e-6 && Math.abs(p2[0] - p2[1]) < 1e-6 && p2[1] > p1[1];
    let shape = {};
    if (w1.volume[0]) {
      const f = new THREE.Box3().setFromObject(w1.floor[0]), v = new THREE.Box3().setFromObject(w1.volume[0]), same = (a, b) => Math.abs(a - b) < 0.01;
      shape = { tall: +(v.max.y - e.base.y).toFixed(3), onBench: Math.abs(v.min.y - e.base.y) < 0.005, over: same(f.min.x, v.min.x) && same(f.max.x, v.max.x) && same(f.min.z, v.min.z) && same(f.max.z, v.max.z), color: w1.volume[0].material.uniforms.uColor.value.getHex() === hostile('clock').getHex() };
      shape.ok = Math.abs(shape.tall - 0.02) < 0.004 && shape.onBench && shape.over && shape.color;
    }
    step(200, () => e.state === 'idle');
    const w3 = clockWarning(e), gone = !w3.floor.length && !w3.volume.length;
    return ok(filling && shape.ok && gone, { p1, p2, shape, gone });
  },
});
act2('clock-sweep-jumped-clear', {
  about: "A jelly standing in the sweeping hand's path is hit (4), and so is one barely off the bench (feet 1 cm up, still in its 2 cm volume); one in the air over it (feet 5 cm up) isn't.",
  setup() { startClock(0); },
  play() {
    const out = {};
    for (const [name, up] of [['standing', 0], ['hopping', 0.01], ['jumping', 0.05]]) {
      const { e, player, bench } = startClock(0), hits = clockHits('clock');
      if (up) { player.position.y = bench + up; player.grounded = false; }
      let swept = false;
      step(60 * 3, () => { if (e.beam) swept = true; return swept && e.state === 'idle'; });
      out[name] = { swept, hits: hits.map((h) => h.amount) };
    }
    const { standing: s, hopping: h, jumping: j } = out;
    return ok(s.swept && s.hits[0] === 4 && h.swept && h.hits[0] === 4 && j.swept && !j.hits.length, out);
  },
});
act2('clock-wreath-flies-at-jump-height', {
  about: "Victory's wreath is a Shot aimed at the jelly's middle where it is, mid-jump included: its line tilts from her hand to that height and the wreath hits a jelly held mid-jump (4 going out and 4 coming back); if that jelly drops to the bench after the aim locks, the wreath flies through where its middle was, over it.",
  setup() { startClock(1); },
  play() {
    const out = {};
    for (const drop of [false, true]) {
      const { e, player, bench } = startClock(1), hits = clockHits('clock-wreath'), run = G().run;
      player.position.y = bench + JUMP_FEET; player.grounded = false;   // feet 12 cm up: middle at about 16.5 cm
      const mid = bench + JUMP_FEET + CONFIG.player.height * 0.5;
      step(200, () => e.state === 'windup' && e.stateT > 0.6);           // the aim has locked (halfway)
      const line = clockWarning(e).floor.find((m) => (m.updateMatrixWorld(), Math.abs(m.localToWorld(V(0, 0, 1)).y - m.position.y) > 0.01));
      const end = line && line.localToWorld(V(0, 0, 1));
      if (drop) { player.position.y = bench; player.grounded = true; }
      let peak = null;
      step(60 * 3, () => {
        const w = run.elites.thrown[0];
        if (w) { const d = w.m.position.distanceTo(V(player.position.x, mid, player.position.z)); if (!peak || d < peak.d) peak = { d, y: w.m.position.y }; }
        return e.state === 'idle' && !run.elites.thrown.length;
      });
      out[drop ? 'dropped' : 'midJump'] = { line: end ? +(end.y - bench).toFixed(3) : null, closest: peak && +peak.d.toFixed(3), atY: peak && +(peak.y - bench).toFixed(3), hits: hits.map((h) => h.amount), back: e.model.wreath.visible };
    }
    const m = out.midJump, d = out.dropped, high = (y) => y != null && Math.abs(y - (JUMP_FEET + CONFIG.player.height * 0.5)) < 0.01;
    return ok(high(m.line) && m.hits.length === 2 && m.hits.every((h) => h === 4) && m.back && high(d.line) && d.closest < 0.01 && !d.hits.length && d.back, out);
  },
});
act2('clock-wreath-hits-going-out-and-coming-back', {
  about: "Victory's wreath hits a jelly that stays where she threw it twice, 4 each: once going out and once coming back, never twice on the same leg.",
  setup() { startClock(1); },
  play() {
    const e = hallClock(), run = G().run, hits = [];
    offs.push(bus.on('damage_taken', (d) => { if (d.source === 'clock-wreath') hits.push({ amount: d.amount, way: run.elites.thrown.find((w) => w.owner === e)?.out ? 'out' : 'back' }); }));
    let flew = false;
    step(60 * 4, () => { if (run.elites.thrown.length) flew = true; return flew && e.state === 'idle' && !run.elites.thrown.length; });
    const out = hits.filter((h) => h.way === 'out'), back = hits.filter((h) => h.way === 'back');
    return ok(flew && out.length === 1 && back.length === 1 && hits.every((h) => h.amount === 4), { hits });
  },
});
act2('whipper-balloon-bursts-on-time', {
  about: 'The Cream Whipper blows a balloon up on its nozzle and lets it go; it drifts after you with its Warning (a floor circle) filling, and bursts 4 s after it\'s let go: 4, and all the sound goes deep.',
  setup() { fresh({ hurt: true, bubbles: false, lash: false }); byDoor(); const e = whipper(); e.cool = 0; e.next = 0; },
  play() {
    const { run } = G(), log = record('damage_taken');
    let loose = -1, burst = -1, followed = false, d0 = null, first = null;
    step(60 * 6, (i) => {
      const B = first || run.elites.balloons[0];
      if (B && loose < 0) { loose = i; first = B; d0 = B.m.position.distanceTo(G().player.position); }
      if (B && B.t > 1.5 && B.m.position.distanceTo(G().player.position) < d0 - 0.03) followed = true;
      if (first && burst < 0 && !run.elites.balloons.includes(first)) burst = i;
      return burst >= 0;
    });
    const fuse = (burst - loose) / 60, hits = log.filter((d) => d.source === 'balloon');
    return ok(loose >= 0 && Math.abs(fuse - 4) < 0.1 && followed && hits[0]?.amount === 4 && isDeep(), { fuse: +fuse.toFixed(2), followed, hits: hits.map((d) => d.amount), deep: isDeep() });
  },
});
act2('whipper-deep-sound-recovers', {
  about: 'Caught in a burst, the sound stays deep for 5 s, then eases back to normal over the next few seconds.',
  setup() { fresh(); },
  play() {
    let fake = performance.now();
    stub(performance, 'now', () => fake);
    G().run.elites.balloons.length = 0;
    return import('../sfx.js').then(({ deepen }) => {
      deepen(5, 3);
      const at = (s) => { fake += s * 1000; return pitch(); };
      const p1 = at(1), p4 = at(3.5), p6 = at(2), p7 = at(1), p9 = at(2);
      return ok(p1 < 0.65 && p4 < 0.65 && p6 > p4 && p6 < p7 && p7 < 1 && p9 === 1, { p1, p4: +p4.toFixed(2), p6: +p6.toFixed(2), p7: +p7.toFixed(2), p9 });
    });
  },
});
act2('whipper-burst-misses-outside', {
  about: 'Outside the burst sphere, the balloon pops harmlessly and your hearing is fine.',
  setup() { fresh({ hurt: true, bubbles: false, lash: false }); byDoor(); },
  play() {
    const { run } = G(), log = record('damage_taken');
    const e = whipper(); e.cool = 0; e.next = 0;
    let gone = false;
    step(60 * 6, () => {
      const B = run.elites.balloons[0];
      if (B && B.t > 2.6 && !gone) { gone = true; tp(2.3, 0.02, 7.0, 0); }   // dash away just before it bursts
      return gone && !run.elites.balloons.length;
    });
    return ok(gone && !log.some((d) => d.source === 'balloon') && !isDeep(), { gone, hits: log.map((d) => d.source), deep: isDeep() });
  },
});
act2('whipper-angry-balloons', {
  about: 'Under its angry threshold the Cream Whipper blows three balloons each time, each with its own floor circle (and no volume).',
  setup() { fresh({ hurt: true, bubbles: false, lash: false }); byDoor(); const e = whipper(); e.hp = e.maxHp * 0.4; e.cool = 0; e.next = 0; },
  play() {
    const { run } = G();
    let most = 0, warned = 0;
    step(60 * 3.5, () => {
      most = Math.max(most, run.elites.balloons.length);
      warned = Math.max(warned, run.elites.balloons.filter((B) => { const w = balloonWarning(B); return w.floor && !w.volume; }).length);
    });
    return ok(most === 3 && warned === 3, { most, warned });
  },
});

// --- how act 2's Elite attacks land (docs/agents/attack-feel.md): each story catches the jelly with
// one attack and checks its feedback fires on the real hit: the flash where it leaves, the flash on
// the jelly where it lands, the shake step, the harmless leftover splat, the layered sound
const middle = (p) => p.clone().setY(p.y + CONFIG.player.height * 0.5);
function caught(source) { const out = []; offs.push(bus.on('damage_taken', (d) => { if (d.source === source) out.push(d); })); return out; }
act2('feel-soap-bubble-trap', {
  about: 'A bubble trap lets go with a flash at the nozzle, a small shake (hit) and the bubbles sound; when it pops on a held jelly a flash goes off on it with the impact shake and a slick spreads under it; shot down, it bursts with suds and a pop.',
  setup() { startSoap(0); },
  play() {
    const { run } = G(), spy = feelSpy(), hits = caught('soap');
    holdJelly();
    step(60 * 8, () => run.elites.traps.length === 0 && soapElite().state === 'idle' && hits.length);
    const out = { hit: hits.length, release: spy.impacts.length > 0, feels: [...new Set(spy.feels)], sounds: [...new Set(spy.sounds)], slicks: run.elites.slicks.length };
    return ok(out.hit === 1 && out.release && ['hit', 'impact'].every((k) => out.feels.includes(k)) && ['soapPump', 'soapBubbles', 'bubblePop'].every((k) => out.sounds.includes(k)) && out.slicks >= 1, out);
  },
});
act2('feel-soap-bubble-ring', {
  about: 'A bubble ring lets go with a flash at the nozzle and a small shake (hit); a bubble that bursts on the jelly flashes there and leaves pale suds on the vanity under it (harmless, they fade), with the pop.',
  setup() { startSoap(1); },
  play() {
    const { run } = G(), e = soapElite(), player = holdJelly(), spy = feelSpy(), hits = caught('soap-bubble');
    step(400, () => run.elites.soapBubbles.length > 0);
    const released = spy.feels.includes('hit') && spy.sounds.includes('soapBubbles') && spy.impacts.length > 0;
    // one bubble alone, the jelly standing in its way
    e.state = 'idle'; e.cool = 99; e.rings = 0; e.clearTele();
    const b = run.elites.soapBubbles[0];
    for (const q of run.elites.soapBubbles) if (q !== b) run.elites.scene.remove(q.m);
    run.elites.soapBubbles = [b];
    const dir = b.v.clone().normalize();
    player.position.set(e.base.x + dir.x * 0.2, e.base.y, e.base.z + dir.z * 0.2); player.grounded = true;
    const i0 = spy.impacts.length, s0 = spy.splats.length;
    step(150, () => !run.elites.soapBubbles.includes(b));
    const out = { released, hit: hits.length, flash: spy.near(b.m.position, 0.01, i0), suds: spy.splats.length - s0, popped: spy.sounds.includes('bubblePop') };
    return ok(released && out.hit === 1 && out.flash && out.suds >= 1 && out.popped, out);
  },
});
act2('feel-clock-sweep', {
  about: 'The sweeping hand lets go with a flash at its pivot and a small shake (hit); catching the jelly, it flashes on it, throws off gilt glints, leaves a scuff under it, clangs and shakes the screen (impact); it clacks into its stop at the far side (a flash and a scuff there).',
  setup() { startClock(0); },
  play() {
    const { e, player } = startClock(0), spy = feelSpy(), hits = caught('clock');
    let swept = false;
    step(60 * 3, () => { if (e.beam) swept = true; return swept && e.state === 'idle'; });
    const out = { hit: hits.map((h) => h.amount), onJelly: spy.near(middle(player.position), 0.01), splats: spy.splats.length, feels: [...new Set(spy.feels)], sounds: [...new Set(spy.sounds)] };
    return ok(out.hit[0] === 4 && out.onJelly && out.splats >= 2 && ['hit', 'impact'].every((k) => out.feels.includes(k)) && ['clockSweep', 'clockStrike'].every((k) => out.sounds.includes(k)), out);
  },
});
act2('feel-clock-wreath', {
  about: "Victory's wreath leaves her hand with a flash, a small shake (hit) and a throw's shing; each time it catches the jelly it flashes on it, throws gilt glints, scuffs the bench under it, clangs and shakes (impact); back in her hand it clinks.",
  setup() { startClock(1); },
  play() {
    const { e, player } = startClock(1), run = G().run, spy = feelSpy(), hits = caught('clock-wreath');
    let flew = false;
    step(60 * 4, () => { if (run.elites.thrown.length) flew = true; return flew && e.state === 'idle' && !run.elites.thrown.length; });
    const out = { hits: hits.length, onJelly: spy.near(middle(player.position), 0.01), splats: spy.splats.length, feels: [...new Set(spy.feels)], sounds: [...new Set(spy.sounds)] };
    return ok(out.hits === 2 && out.onJelly && out.splats >= 2 && ['hit', 'impact'].every((k) => out.feels.includes(k)) && ['wreathWhirr', 'clockStrike', 'wreathCatch'].every((k) => out.sounds.includes(k)), out);
  },
});
act2('feel-clock-hour', {
  about: 'Each chime of Telling the time flashes at the clock and at each wedge with a small shake (hit); a wedge that catches the jelly flashes on it, scuffs the bench, clangs and shakes (impact).',
  setup() { startClock(2, { angry: true }); },
  play() {
    const { e, player, bench } = startClock(2, { angry: true }), spy = feelSpy(), hits = caught('clock-chime');
    let round = null;
    step(60 * 6, () => { if (e.round != null && e.round >= 0 && e.round !== round) { round = e.round; onTheHour(e, player, bench, e.hours[0]); } return round != null && e.state === 'idle'; });
    const out = { hits: hits.length, onJelly: spy.near(middle(player.position), 0.01), splats: spy.splats.length, feels: [...new Set(spy.feels)], sounds: [...new Set(spy.sounds)] };
    return ok(out.hits === 3 && out.onJelly && out.splats >= 1 && ['hit', 'impact'].every((k) => out.feels.includes(k)) && ['clockChime', 'clockStrike'].every((k) => out.sounds.includes(k)), out);
  },
});
act2('feel-whipper-balloon', {
  about: 'The balloon is let go with a flash at the nozzle and a squeak; its burst catching the jelly flashes on it too, shakes (impact), and leaves its limp scrap of rubber on the floor (harmless, it fades).',
  setup() { startBalloon(); },
  play() {
    const { run } = G(), player = holdJelly(), spy = feelSpy(), hits = caught('balloon');
    let first = null;
    step(60 * 6, () => { first ||= run.elites.balloons[0]; return first && !run.elites.balloons.includes(first); });
    const out = { hit: hits.length, onJelly: spy.near(middle(player.position), 0.01), impacts: spy.impacts.length, splats: spy.splats.length, feels: [...new Set(spy.feels)], sounds: [...new Set(spy.sounds)] };
    return ok(out.hit >= 1 && out.onJelly && out.impacts >= 3 && out.splats >= 1 && out.feels.includes('impact') && ['balloonLoose', 'balloonPop'].every((k) => out.sounds.includes(k)), out);
  },
});
act2('feel-whipper-piping', {
  about: 'The piping opens with a flash at the nozzle, a small shake (hit) and a pssht; the stream reaching a still jelly flashes on it, splashes cream off it, shakes (impact) and splats cream under it.',
  setup() { startPiping(); },
  play() {
    const e = whipper(), player = holdJelly(), spy = feelSpy(), hits = caught('cream');
    step(60 * 6, () => e.state === 'idle' && hits.length);
    const out = { hit: hits.length, nozzle: spy.impacts.length >= 2, onJelly: spy.near(middle(player.position), 0.01), splats: spy.splats.length, feels: [...new Set(spy.feels)], sounds: [...new Set(spy.sounds)] };
    return ok(out.hit === 1 && out.nozzle && out.onJelly && out.splats >= 1 && ['hit', 'impact'].every((k) => out.feels.includes(k)) && ['balloonFill', 'creamSpray', 'creamSplat'].every((k) => out.sounds.includes(k)), out);
  },
});

act2('bugs-stay-outside-sideboard', {
  about: 'Ground bugs cannot move through the hollow hallway cabinet body.',
  setup() { fresh({ elites: false }); },
  play() {
    const { enemies } = G(), results = [];
    for (const [at, delta, axis, limit, sign] of [
      [[2.95, 0.02, 6.6], [0.5, 0, 0], 'x', 3.131, 1],
      [[3.3, 0.02, 6.15], [0, 0, 0.6], 'z', 6.354, 1],
      [[3.3, 0.02, 7.6], [0, 0, -0.6], 'z', 7.399, -1],
    ]) {
      const e = enemies.spawn('roach', V(...at));
      enemies.move(e, V(...delta));
      results.push(sign * (e.pos[axis] - limit) <= -e.r + 0.001);
    }
    return ok(results.every(Boolean), { results });
  },
});

act2('spawns-check-body-clearance', {
  about: 'A spawn with a clear center ray is still rejected when its body clips scenery.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, world } = G(); let checks = 0;
    stub(world, 'castAll', () => null);
    stub(world, 'cast', () => ({ point: V(2.75, G().player.position.y, 6.6) }));
    stub(world, 'sweepSphere', () => { checks++; return true; });
    const point = run.spawnPoint('roach');
    restore();
    return ok(point === null && checks > 0, { point, checks });
  },
});

// A vent ride sweeps the jelly up through the whole vanity in a second. The camera's see-through
// fades held still for it: the ride started 30+ see-through copies at once, which dropped frames on a phone.
act2('vent-ride-starts-no-see-through', {
  about: 'Riding the vanity vent turns nothing new see-through; the jelly still lands on the vanity.',
  setup() {
    fresh({ elites: false, bubbles: false, lash: false });
    const v = G().traversal.vents.find((x) => x.to === 'the vanity'), yaw = Math.PI / 2;   // from the side: the angle that faded the most
    tp(v.x + Math.sin(yaw) * 0.12, v.y + 0.01, v.z + Math.cos(yaw) * 0.12, yaw);
    step(60);
    G().player.position.set(v.x, v.y + 0.005, v.z);
  },
  play() {
    const { player, tpc } = G(), v = G().traversal.vents.find((x) => x.to === 'the vanity');
    const before = new Set(tpc._fades.keys());
    let flew = 0, started = 0;
    step(240, () => {
      if (player.flight) { flew++; for (const m of tpc._fades.keys()) if (!before.has(m)) { started++; before.add(m); } }
      return flew && !player.flight;
    });
    const [lx, ly, lz] = v.land, p = player.position;
    return ok(flew > 20 && started === 0 && Math.hypot(p.x - lx, p.z - lz) < 0.08 && Math.abs(p.y - ly) < 0.06, { flew, started, end: [p.x, p.y, p.z], land: v.land });
  },
});

// The open bathroom door stands in the room like a counter: the camera looks over it, not through a pinched dolly at floor height.
act2('camera-looks-over-the-open-bathroom-door', {
  about: 'With the camera behind the open bathroom door, the view tilts steeper and the lens stays higher; in the open it is the player\'s own tilt again.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { tpc } = G(), base = tpc.pitch;
    tp(1.3, 0.05, 7.2, Math.PI);   // the door leaf lies between this jelly and a camera swung north
    step(60);
    const tilted = tpc.lift > 0.9 && tpc.viewPitch > base + 0.15, high = tpc.camera.position.y > 0.45;
    tp(1.0, 0.05, 6.3, 0);
    step(60);
    const back = tpc.lift === 0 && Math.abs(tpc.viewPitch - base) < 1e-6;
    return ok(tilted && high && back, { tilted, high, back, lift: +tpc.lift.toFixed(2), y: +tpc.camera.position.y.toFixed(2) });
  },
});
