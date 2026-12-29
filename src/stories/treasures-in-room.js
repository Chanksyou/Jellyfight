// Stories: golden chests in the room. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { G, V, fresh, give, near, ok, r3, step, story, stub, tp } from './kit.js';

// --- treasures in the room: golden chests, on a schedule (each somewhere else, for a limited
// time) and where elites fall (for good)
const waiting = (timed) => G().run.roomTreasures.filter((t) => t.active && (timed === undefined || t.timed === timed));
story('treasures/wild-pod-contact', {
  about: 'A pod yields once on contact, keeps the jelly moving, then opens even after leaving it. A reused Elite pod has no timer.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run, player } = G(), feet = player.position, velocity = player.velocity;
    const p = run.placeTreasure(feet.clone().add(V(0.045, 0, 0)), 22);
    let hits = 0;
    const avatar = { land() { hits++; } }, start = feet.clone(), speed = velocity.clone();
    const far = feet.clone().add(V(1, 0, 0));
    p.update(0.4, 0, far, avatar);
    const shut = p.petals.visible && !p.chest.visible && p.ring.visible && p.opening === null;
    p.update(0.016, 1, feet, avatar);
    p.update(0.07, 1.07, feet, avatar);
    const yields = p.petals.position.x > 0 && feet.equals(start) && velocity.equals(speed);
    p.update(0.21, 1.28, far, avatar);
    const open = p.petals.morphTargetInfluences[0] === 1;
    const taken = p.update(0.4, 1.68, far, avatar);
    p.show(start);
    const reset = !p.ring.visible && p.opening === null && !p.petals.position.lengthSq();
    p.hide();
    return ok(shut && yields && hits === 1 && open && taken === 'taken' && reset, { shut, yields, hits, open, taken, reset });
  },
});

story('treasures/appear-on-schedule', {
  about: 'Treasures turn up in the room at 0:15, 1:15, 2:15 and 3:20 (four a night), each somewhere else, and fade after 22 s if nobody takes them.',
  setup() { fresh({ elites: false, treasures: true }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run } = G(), seen = [], spots = new Set();
    let gone = 0;
    stub(run.hud, 'toast', (text) => { if (/faded/.test(text)) gone++; });
    const wasActive = { v: false };
    for (let i = 0; i < 60 * 240; i++) {
      G().GAME.step(1 / 60);
      const t = waiting(true)[0];
      if (t && !wasActive.v) { seen.push(Math.round(run.t)); spots.add(t.spot.label); }
      wasActive.v = !!t;
    }
    const want = [15, 75, 135, 200];
    return ok(seen.length === 4 && seen.every((t, k) => Math.abs(t - want[k]) <= 1) && gone >= 3 && spots.size >= 3, { seen, gone, spots: [...spots] });
  },
});
story('treasures/elite-chest-never-inside-furniture', {
  about: 'An elite bug beaten under furniture (a covered spot) leaves its chest on the nearest open spot instead: nothing over it or crowding it, easy to touch.',
  setup() { fresh({ treasures: false, elites: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run, enemies } = G();
    stub(run.hud, 'toast', () => {});
    // find a covered spot on the floor nearby (under a table, the sofa…)
    let at = null;
    for (let x = 1; x <= 5 && !at; x += 0.1) for (let z = 1.5; z <= 5 && !at; z += 0.1) {
      const r = run.openSpot([x, 0.02, z]);
      if (!r.ok && r.why === 'covered overhead') { const h = run.world.castAll(V(x, 0.15, z), V(0, -1, 0), 0.4); if (h && h.point.y < 0.02) at = V(x, h.point.y, z); }
    }
    const bug = enemies.spawn('roach', at, 1, true); bug.spawnT = 1; bug.hold = true;
    enemies.kill(bug);
    step(2);
    const t = waiting(false)[0], open = t && run.openSpot([t.pos.x, t.pos.y, t.pos.z]).ok, d = t && Math.hypot(t.pos.x - at.x, t.pos.z - at.z);
    return ok(!!at && open && d < 0.6, { at: at && r3(at), chest: t && r3(t.pos), open, moved: d && +d.toFixed(2) });
  },
});
story('treasures/touch-the-chest', {
  about: 'A treasure waits in the room as a small golden chest (no beam of light): touching it in time offers a treasure pick, and it goes away.',
  setup() { fresh({ elites: false, treasures: true }); tp(3.2, 0.05, 3.0, 0); G().run.t = 14.9; },
  play() {
    const { run } = G();
    step(30, () => waiting(true).length);
    const t = waiting(true)[0], p = t.pos.clone();
    const size = new THREE.Box3().setFromObject(t.chest).getSize(V(0, 0, 0));
    const small = size.y < 0.05 && size.x < 0.06;            // a chest, not a tall beam
    let offered = false, tiers = [];
    stub(run.ui, 'choose', (tt, s, list) => { offered = true; tiers = list.map((c) => c.rarity); });
    tp(p.x, p.y + 0.01, p.z);
    step(50, () => offered);   // the chest strains, pops and sits open (~0.6 s) before the pick
    const roomTiers = tiers.length === 3 && tiers.every((r) => ['common', 'rare', 'epic', 'legendary'].includes(r));
    return ok(offered && !t.active && small && roomTiers, { offered, small, tiers, size: r3(size), at: r3(p) });
  },
});
story('treasures/elites-leave-a-chest', {
  about: 'A beaten elite (an elite bug, or one on its high ground) leaves a golden chest near where it fell, on an open spot, with no pick right away and no bonus health; the chest waits for good, and touching it offers the pick.',
  setup() { fresh({ treasures: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run, enemies } = G();
    let picks = 0, tiers = [];
    stub(run.ui, 'choose', (t, s, list) => { picks++; tiers.push(...list.map((c) => c.rarity)); });
    stub(run.hud, 'toast', () => {});
    const h0 = run.health = 20;
    // an elite bug, 25 cm away
    const bug = enemies.spawn('roach', near(0.25, 0), 1, true); bug.spawnT = 1; bug.hold = true;
    enemies.kill(bug);
    step(2);
    // near where it fell, on an open spot (nothing over or around it)
    const open = (t) => run.openSpot([t.pos.x, t.pos.y, t.pos.z]).ok;
    const fromBug = waiting(false)[0], bugSpot = fromBug && Math.hypot(fromBug.pos.x - bug.pos.x, fromBug.pos.z - bug.pos.z) < 0.5 && open(fromBug);
    // a high-ground elite
    const E = run.elites.alive[0];
    run.eliteDefeated(E);
    const fromElite = waiting(false).find((t) => t !== fromBug), eliteSpot = fromElite && fromElite.pos.distanceTo(E.base) < 0.5 && open(fromElite);
    const noPickYet = picks === 0, noHeal = run.health === h0;
    step(60 * 60);                                          // a minute later, both still wait
    const stayed = waiting(false).length === 2;
    tp(fromBug.pos.x, fromBug.pos.y + 0.01, fromBug.pos.z); step(110, () => picks);   // an Elite's chest builds and sits open (~1.25 s) before its pick
    const eliteTiers = tiers.length === 3 && tiers.every((r) => ['common', 'rare', 'epic', 'legendary'].includes(r));
    return ok(bugSpot && eliteSpot && noPickYet && noHeal && stayed && picks === 1 && !fromBug.active && eliteTiers,
      { bugSpot, eliteSpot, noPickYet, noHeal, stayed, picks, tiers, health: run.health });
  },
});
story('treasures/chest-glow-is-neutral-until-opening', {
  about: 'Room and elite chests glow neutral gold, with a matching timer ring, because no minimum rarity is guaranteed.',
  setup() { fresh({ elites: false, treasures: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run } = G();
    const room = run.placeTreasure(V(3.0, 0.05, 2.6), 22);
    const elite = run.placeTreasure(V(3.4, 0.05, 3.4), Infinity);
    const hex = (c) => '#' + c.getHexString();
    return ok(hex(room.tierColor) === '#ffc93a' && hex(elite.tierColor) === '#ffc93a'
      && hex(room.ring.material.color) === '#ffc93a',
      { roomGlow: hex(room.tierColor), eliteGlow: hex(elite.tierColor), ring: hex(room.ring.material.color) });
  },
});
story('treasures/chest-opens-with-a-snap', {
  about: 'Touching a chest doesn\'t open it at once: it strains (shaking, squashing), its lid pops, and then it sits open and glowing for a beat before the pick is offered — without the beat the pick screen covers the pop\'s own frame. An Elite\'s chest builds for most of a second; a room chest is a quick snap.',
  setup() { fresh({ elites: false, treasures: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run } = G();
    let offered = 0;
    stub(run.ui, 'choose', () => { offered++; });
    const open = (stay) => {
      step(5);                                            // settle onto the floor first
      const P = run.player.position.clone();
      const t = run.placeTreasure(V(P.x, P.y, P.z), stay);
      tp(P.x, P.y + 0.01, P.z);
      let frames = 0, strained = false, lid = 0, lidAt = 0;
      while (!offered && frames < 140) {
        G().GAME.step(1 / 60); frames++;
        if (t.opening !== null) strained = true;
        lid = Math.min(lid, t.lidPivot.rotation.x);
        if (!lidAt && lid < -1.5) lidAt = frames;
      }
      const done = offered === 1 && !t.active; offered = 0;
      return { frames, strained, lid: +lid.toFixed(2), seenOpenFor: frames - lidAt, done };
    };
    const room = open(22);
    const elite = open(Infinity);
    return ok(room.done && elite.done && room.frames >= 30 && room.frames <= 46 && elite.frames >= 68 && elite.frames <= 88
      && room.lid < -1.2 && elite.lid < -1.2 && elite.strained && room.seenOpenFor >= 15 && elite.seenOpenFor >= 15, { room, elite });
  },
});

// Goodie Bag's second chest: every Elite chest, wherever it falls (spots beside walls too), gets a
// partner on open floor it can be reached from, never in a wall
for (const act of [1, 2, 3, 4]) story(`treasures/goodie-bag-second-chest-reachable-act-${act}`, {
  about: "With the Goodie Bag, the second chest an Elite leaves is always on an open spot (nothing crowding it, so the jelly can reach it), including beside walls.",
  act,
  setup() { fresh({ treasures: false, elites: false }); },
  play() {
    const { run } = G();
    stub(run.hud, 'toast', () => {});
    give('goodieBag');
    run.growCount.goodieBag = 1;   // the next Elite is the second: it leaves two
    let tried = 0, bad = [];
    for (const sp of run.spots || []) for (let dx = -0.5; dx <= 0.5; dx += 0.1) for (let dz = -0.5; dz <= 0.5; dz += 0.1) {
      const x = sp.at[0] + dx, z = sp.at[2] + dz;
      if (!run.openSpot([x, sp.y, z]).ok) continue;
      for (const t of run.roomTreasures) t.hide();
      run.growCount.goodieBag = 1;
      run.eliteTreasure(V(x, sp.y, z), '', 0);
      tried++;
      for (const t of run.roomTreasures) if (t.active && !run.openSpot([t.pos.x, t.pos.y, t.pos.z]).ok) bad.push(r3(t.pos));
    }
    return ok(tried > 20 && !bad.length, { tried, bad: bad.slice(0, 4) });
  },
});

story('treasures/chest-has-a-wide-hitbox', {
  about: 'A chest opens when the jelly is within about 8 cm of it, well clear of the chest itself, and not from 12 cm.',
  setup() { fresh({ elites: false, treasures: true }); tp(3.2, 0.05, 3.0, 0); G().run.t = 14.9; },
  play() {
    const { run } = G();
    step(30, () => waiting(true).length);
    const t = waiting(true)[0], p = t.pos.clone();
    stub(run.ui, 'choose', () => {});
    tp(p.x + 0.12, p.y + 0.005, p.z);
    step(5);
    const farOk = t.opening === null;
    tp(p.x + 0.07, p.y + 0.005, p.z);
    step(5);
    return ok(farOk && t.opening !== null, { farOk, opening: t.opening });
  },
});

// --- a scheduled Treasure's line, covered by a level-up, a pick, pause or a reload, comes back once
// on the first frame the jelly is in control, with the chest's real seconds left (run.treasureLineBack)
const LINE = /^(A Treasure appeared|Treasure: )/;
const lineSetup = (firstRun = false) => () => { fresh({ elites: false, treasures: true, levels: true, firstRun }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true; G().run.t = 14.99; };
// the Treasure lines shown from now on: { text, t (the act clock), left (the chest's seconds then) }
function lines() {
  const { run } = G(), out = [];
  stub(run.hud, 'toast', (text) => { if (LINE.test(text)) out.push({ text, t: run.t, left: waiting()[0]?.left }); });
  return out;
}
const pick = () => { for (let i = 0; i < 120 && G().menus.open; i++) { document.querySelector('.jf-modal .jf-card')?.click(); step(1); } };
story('treasures/line-back-after-a-level-up', {
  about: 'A Treasure and a level-up in the same second: once the card is picked, the Treasure\'s line comes back once with the chest\'s real seconds left, and the chest\'s 22 s ran only while the jelly could move (no time added). Read through, it stays gone.',
  setup: lineSetup(),
  play() {
    const { run, menus } = G(), seen = lines();
    run.pendingLevels = 1;
    step(1);
    const c = waiting(true)[0], covered = menus.open && seen.length === 1, t0 = run.t;
    step(90);
    const frozen = run.t === t0 && seen.length === 1;
    pick();
    step(2);
    const back = seen[1], want = c && `Treasure: ${c.spot.label}. ${Math.ceil(back?.left)} s left!`;
    const fair = c && Math.abs((c.stay - c.left) - (run.t - seen[0].t)) < 0.02;   // the chest's clock = the act clock since it appeared
    step(60 * 4);
    return ok(covered && frozen && back?.text === want && back.left > 20 && fair && seen.length === 2, { covered, frozen, seen, want, fair, left: c?.left });
  },
});
story('treasures/line-back-once-after-two-level-ups', {
  about: 'A Treasure with two level-ups back to back: its line comes back once, after the second card, not between them.',
  setup: lineSetup(),
  play() {
    const { run, menus } = G(), seen = lines();
    run.pendingLevels = 2;
    step(1);
    const one = () => { for (let i = 0; i < 120 && menus.open && run.choosingCard; i++) { document.querySelector('.jf-modal .jf-card')?.click(); step(1); } };
    one();
    step(60, () => run.choosingCard);   // the first card's outro, then the second level-up's cards
    const between = menus.open && run.choosingCard && seen.length === 1, info = { open: menus.open, choosing: run.choosingCard, pending: run.pendingLevels };
    one();
    step(60, () => !menus.open);
    step(2);
    const after = seen.length === 2 && /^Treasure: .* s left!$/.test(seen[1].text);
    step(60 * 4);
    return ok(between && after && seen.length === 2, { between, after, info, seen });
  },
});
story('treasures/read-line-not-back', {
  about: 'A Treasure line read for 2 s of play (under 1 s unread) does not come back after a level-up.',
  setup: lineSetup(),
  play() {
    const { run } = G(), seen = lines();
    step(60 * 2);
    run.pendingLevels = 1;
    step(1); pick(); step(60);
    return ok(seen.length === 1 && waiting(true).length === 1, { seen });
  },
});
story('treasures/line-not-back-for-a-chest-gone', {
  about: 'A Treasure whose line was covered by a level-up gets no line back if it is gone by then, or if the jelly is touching it on the first frame back.',
  setup: lineSetup(),
  play() {
    const { run } = G();
    let seen = lines();
    run.pendingLevels = 1;
    step(1);
    waiting(true)[0].hide();   // gone (as if it had faded) while the card was up
    pick(); step(60);
    const gone = seen.length === 1;
    lineSetup()(); seen = lines();
    run.pendingLevels = 1;
    step(1);
    const c = waiting(true)[0];
    stub(run.ui, 'choose', () => {});   // its own Treasure pick: not needed here
    tp(c.pos.x, c.pos.y + 0.005, c.pos.z);
    pick(); step(30);
    const touched = c.opening !== null || !c.active;
    return ok(gone && touched && seen.length === 1, { gone, touched, seen });
  },
});
story('treasures/line-back-after-pause-and-reload', {
  about: 'A Treasure line covered by pause comes back once on resume; after a reload (the act kept part way) it comes back once with the chest\'s seconds as they were kept.',
  setup: lineSetup(),
  play() {
    const { run } = G();
    let seen = lines();
    step(20);
    document.getElementById('g-over').hidden = false; step(60);
    document.getElementById('g-over').hidden = true; step(2);
    const paused = seen.length === 2 && /^Treasure: .* s left!$/.test(seen[1].text);
    step(60 * 4);
    const pausedOnce = seen.length === 2;
    lineSetup()(); step(20);
    const M = run.progress(), kept = M.chests[0]?.left, hasLine = !!M.chests[0]?.line;
    lineSetup()(); G().run.t = M.t; seen = lines();
    run.resumeAct(M);
    step(2);
    const reload = seen.length === 1 && seen[0].text === `Treasure: ${M.chests[0]?.line?.label}. ${Math.ceil(kept)} s left!`;
    step(60 * 4);
    return ok(paused && pausedOnce && hasLine && reload && seen.length === 1, { paused, pausedOnce, hasLine, reload, kept, seen });
  },
});
