// Stories: Treasures that got a body of their own so they stop looking like others (src/house-gadgets.js):
// the Fly Swatter, Bath Bomb geyser, Ice Cube puddle, Disco Ball spotlight, the Whale's spout on
// landing and the Night-Light's safe glow. Shared helpers are in ./kit.js.
import { bus } from '../events.js';
import { G, V, dmgBy, give, near, ok, poolGap, record, roachAt, setupFight, spawn, spy, step, story, tp, withElement } from './kit.js';

story('treasures/swatter', {
  about: 'swatter (Fly Swatter, every 6 s): the swatter slaps the nearest flying bug (a mosquito, though a roach is nearer) for 3x Attack damage and Stuns it 1 s; with no flyer close it swats the nearest bug for 2x. The swatter shows before the hit lands.',
  setup() { setupFight({ bubbles: false, lash: false }); give('flySwatter'); roachAt(0.06, 0); spawn('mosquito', near(-0.15, 0, 0.05), { still: true, hp: 9999 }); },
  play() {
    const { run, enemies } = G(), [roach, mosq] = enemies.list, log = record('damage_taken'), st = record('status_applied'), H = run.gadgets.house;
    let shown = false;
    step(60 * 7, () => { shown ||= H.swatters[0].visible && !dmgBy(log, 'swatter').length; return dmgBy(log, 'swatter').length > 0; });
    const first = dmgBy(log, 'swatter')[0], stun = st.find((s) => s.targetId === mosq.id && s.status === 'stun');
    mosq.hp = 0; mosq.dead = true;   // the flyer gone: the next swat takes the roach
    step(60 * 7, () => dmgBy(log, 'swatter').length > 1);
    const second = dmgBy(log, 'swatter')[1];
    return ok(shown && first?.targetId === mosq.id && Math.abs(first.amount - run.power * 3) < 1e-6 && stun?.duration === 1
      && second?.targetId === roach.id && Math.abs(second.amount - run.power * 2) < 1e-6,
      { shown, first: first && [first.targetId === mosq.id ? 'mosquito' : 'roach', first.amount], second: second && [second.targetId === roach.id ? 'roach' : '?', second.amount], power: run.power, stun });
  },
});

story('treasures/swatter-two-copies', {
  about: 'Two Fly Swatters whose timers fall on the same frame (as after an act change) both swing: on two bugs when there are two, on the one bug when it is alone; 6 hits in 18 s, not 3.',
  setup() { setupFight({ bubbles: false, lash: false }); give('flySwatter', 'flySwatter'); step(1); G().run.gadgets.reset(); roachAt(0.06, 0); roachAt(-0.1, 0); },
  play() {
    const { enemies, run } = G(), [a, b] = enemies.list, log = record('damage_taken'), H = run.gadgets.house, hits = (e) => dmgBy(log, 'swatter').filter((d) => d.targetId === e.id).length;
    let shown = 0;
    step(60 * 18, () => { shown = Math.max(shown, H.swatters.filter((m) => m.visible).length); });
    const both = [hits(a), hits(b)];
    enemies.clear(); run.gadgets.reset(); log.length = 0;
    const lone = roachAt(0.06, 0); step(60 * 18);
    return ok(both.join() === '3,3' && hits(lone) === 6 && shown === 2, { both, lone: hits(lone), shown });
  },
});

story('treasures/geyser', {
  about: 'geyser (Bath Bomb, every 6 s): a bath bomb is lobbed onto the biggest crowd (three bugs together, not the lone one nearer), fizzes for 0.6 s showing its reach, then erupts: each bug in it takes 3.6x Attack damage (2x power), is thrown up off the floor and Stunned until it lands; the lone bug is untouched.',
  setup() { setupFight({ bubbles: false, lash: false }); give('bathBomb'); roachAt(0.1, 0); for (const [x, z] of [[-0.25, 0], [-0.27, 0.03], [-0.23, -0.03]]) roachAt(x, z); },
  play() {
    const { run, enemies } = G(), [lone, ...crowd] = enemies.list, log = record('damage_taken'), H = run.gadgets.house;
    const floor = crowd[0].pos.y;
    let lobbed = 0, disc = false;
    step(60 * 8, () => { if (H.bombs.length) { lobbed = 1; disc ||= H.bombs[0].disc.visible; } return dmgBy(log, 'geyser').length > 0; });
    const hits = dmgBy(log, 'geyser'), ids = hits.map((d) => d.targetId);
    let peak = 0; step(20, () => { peak = Math.max(peak, crowd[0].pos.y - floor); });
    return ok(lobbed && disc && hits.length === 3 && crowd.every((e) => ids.includes(e.id)) && !ids.includes(lone.id) && hits.every((d) => Math.abs(d.amount - run.power * 2) < 1e-6) && peak > 0.02 && crowd[0].stunT > 0,
      { lobbed, disc, hits: hits.length, lone: ids.includes(lone.id), peak: +peak.toFixed(3), stun: crowd[0].stunT });
  },
});

story('treasures/puddle', {
  about: 'puddle (Ice Cube, every 6 s): an ice cube melts into a puddle at your feet; a bug walking onto it skids, takes 1.8x Attack damage and is Stunned 0.5 s (once a puddle); you swim 25% faster while on it (while "wet") and not off it. No frost, no slow.',
  setup() { setupFight({ bubbles: false, lash: false }); give('iceCube'); },
  play() {
    const { run, enemies, player } = G(), H = run.gadgets.house, st = record('status_applied'), speed0 = run.S.moveSpeed;
    step(60 * 6, () => H.puddles.length > 0);
    step(30);   // spread out
    const wet = H.wetNow, wetSpeed = run.S.moveSpeed, dmg = record('damage_taken');
    const bug = spawn('roach', near(0.05, 0), { hp: 9999 });   // a walker on the puddle
    step(10);
    const stuns = st.filter((s) => s.targetId === bug.id && s.status === 'stun');
    step(60);
    const once = st.filter((s) => s.targetId === bug.id && s.status === 'stun').length;
    player.position.x += 0.5; step(2);
    const hurt = dmg.filter((d) => d.targetId === bug.id && d.source === 'puddle'), hurtOk = hurt.length === 1 && Math.abs(hurt[0].amount - run.power) < 1e-6;
    const dry = !H.wetNow && Math.abs(run.S.moveSpeed - speed0) < 1e-6;
    const frosty = st.some((s) => s.status === 'slow' || s.status === 'chill');
    return ok(wet && Math.abs(wetSpeed - speed0 * 1.25) < 1e-6 && stuns.length === 1 && stuns[0].duration === 0.5 && once === 1 && hurtOk && dry && !frosty && enemies.list.length === 1,
      { wet, speed0, wetSpeed, hurt: hurt.map((d) => d.amount), power: run.power, stuns: stuns.length, once, dry, frosty });
  },
});

story('treasures/spotlight', {
  about: 'spotlight (Disco Ball): the spotlight picks the toughest bug close by (the 500-Health one, not the nearer 50) and for 4 s everything you do hurts it twice as much; the other bug takes plain damage. Once the tough one is out of range the next pick is the other bug, and the first takes plain damage again.',
  setup() { setupFight({ bubbles: false, lash: false }); give('discoBall'); roachAt(0.06, 0, { still: true, hp: 50 }); roachAt(-0.2, 0, { still: true, hp: 500 }); },
  play() {
    const { run, enemies } = G(), [weak, tough] = enemies.list, H = run.gadgets.house;
    step(60, () => !!H.spot);
    const picked = H.spot?.e === tough, cone = H.cone.visible;
    const hit = (e) => { const hp = e.hp; bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' }); return hp - e.hp; };
    const lit = hit(tough), plain = hit(weak);
    tough.pos.x += 1;   // out of the spotlight's reach
    step(60 * 4.2);
    const after = hit(tough);
    const next = H.spot?.e === weak;
    return ok(picked && cone && next && Math.abs(lit - 20) < 1e-6 && Math.abs(plain - 10) < 1e-6 && Math.abs(after - 10) < 1e-6, { picked, cone, next, lit, plain, after });
  },
});

story('treasures/land-heal', {
  about: 'land-heal (Whale Bath Toy): landing from a jump spouts water and gives back 1.5 Health, at most once every 4 s; standing still heals nothing.',
  setup() { setupFight({ bubbles: false, lash: false }); give('whale'); G().run.health = 10; },
  play() {
    const { run, player } = G(), spouts = spy(run.gadgets.looks, 'spout');
    step(60 * 3);
    const still = run.health;
    player.onLand(0.1); const one = run.health;
    player.onLand(0.1); const soon = run.health;
    step(60 * 4.1); player.onLand(0.1); const later = run.health;
    player.onLand(0.01);   // a step down, not a jump
    return ok(still === 10 && one === 11.5 && soon === 11.5 && later === 13 && spouts.length === 2, { still, one, soon, later, spouts: spouts.length });
  },
});

story('treasures/night-light-safe', {
  about: 'night-light safe=#true (Night-Light): a Level-up plugs in a night-light; a roach chasing you stops at the edge of its glow and doesn\'t come in, and you get no stat from standing in it.',
  setup() { setupFight({ lash: false, bubbles: false, levels: true }); give('nightLight'); },
  play() {
    const { run, player } = G(), rate0 = run.S.fireRate, regen0 = run.S.regen;
    run.pendingLevels = 1; run.levelUp(); run.ui.close();
    step(2);
    const lamp = run.gadgets.lamps[0].g.position, r = run.gadgets.lamps[0].r;
    const bug = spawn('roach', near(0.6, 0), { hp: 9999 });
    let closest = 9;
    step(60 * 5, () => { closest = Math.min(closest, Math.hypot(bug.pos.x - lamp.x, bug.pos.z - lamp.z)); });
    return ok(closest >= r + bug.r - 0.005 && closest < r + bug.r + 0.03 && run.S.fireRate === rate0 && run.S.regen === regen0 && run.gadgets.lit,
      { closest: +closest.toFixed(3), r, rate: run.S.fireRate, rate0, player: player.position.x });
  },
});

story('treasures/night-light-pushes-bugs-out', {
  about: 'A Night-Light plugged in among bugs opens over 0.4 s, sliding the bugs inside out to its edge: none of them jumps there in a frame, and all are out within half a second.',
  setup() {},
  play() {
    const out = {};
    for (const kind of ['roach', 'mosquito', 'housefly', 'spider']) {
      setupFight({ lash: false, bubbles: false }); give('nightLight');   // no lamp from the last bug
      const { run, player } = G(), bug = spawn(kind, near(0.12, 0), { hp: 9999 });
      step(30);
      run.gadgets.plugIn(player.position, run.mods.nightLight);
      const L = run.gadgets.lamps.at(-1), at = L.g.position; let most = 0;
      for (let i = 0; i < 30; i++) { const p = bug.pos.clone(); step(1); most = Math.max(most, bug.pos.distanceTo(p)); }
      out[kind] = { most: +most.toFixed(3), clear: Math.hypot(bug.pos.x - at.x, bug.pos.z - at.z) >= L.r };
    }
    return ok(Object.values(out).every((o) => o.most < 0.08 && o.clear), out);
  },
});

// ---- what a Treasure sets down from the air falls to the floor (or a furniture top) and stays there
const UP = 0.25;   // 25 cm up: a jump
function airborne() { const { player, run } = G(), P = player.position.clone().setY(player.position.y + UP); return { feet: P, center: P.clone().setY(P.y + 0.02), facing: 0, power: run.power, mods: run.mods, floor: player.position.y }; }
const fire = (kind) => G().run.mods.timed.flatMap((t) => t.effects).find((e) => e.kind === kind);

story('treasures/marble-falls-to-the-floor', {
  about: 'A marble launched in a jump falls to the floor below and rolls on it (it does not roll along in the air).',
  setup() { setupFight({ bubbles: false, lash: false }); give('marble'); },
  play() {
    const { run } = G(), g = run.gadgets, c = airborne(), ef = fire('marble');
    g.fire(ef, c);
    const mb = g.marbles[0], R = 0.007 * ef.size, high = mb.m.position.y > c.floor + UP - 0.01;
    for (let i = 0; i < 90; i++) g.update(1 / 60, c);
    const y = mb.m.position.y - c.floor;
    return ok(high && Math.abs(y - R) < 0.003 && mb.vy === 0, { high, restedAt: +y.toFixed(4), R });
  },
});

story('treasures/puddle-drops-to-the-floor', {
  about: 'An Ice Cube thrown from a jump falls to the floor, and only then melts into the puddle: no puddle hangs in the air.',
  setup() { setupFight({ bubbles: false, lash: false }); give('iceCube'); },
  play() {
    const { run } = G(), H = run.gadgets.house, c = airborne();
    H.fire(fire('puddle'), c);
    const p = H.puddles[0], midair = p.cube.position.y > c.floor + 0.1 && !p.disc.visible;
    for (let i = 0; i < 60; i++) H.update(1 / 60, c);
    const landed = Math.abs(p.disc.position.y - c.floor) < 0.01 && p.disc.visible;
    return ok(midair && landed, { midair, landed, discY: +(p.disc.position.y - c.floor).toFixed(4) });
  },
});

story('treasures/puddle-stops-at-the-edge', {
  about: 'An Ice Cube puddle on a furniture top ends at its edge: no part of it hangs in the air, and a roach on the floor below does not skid on it.',
  setup() { setupFight({ bubbles: false, lash: false }); give('iceCube'); },
  play() {
    const { run, player } = G(), H = run.gadgets.house, { x: x0, y: y0, z: z0 } = player.position; tp(2.28, 0.611, 4.56, 0); step(5);   // the media console's end
    const c = airborne(), st = record('status_applied'); c.feet.y = player.position.y; H.fire(fire('puddle'), c); step(40);
    const p = H.puddles[0], out = poolGap(p.disc), below = run.world.castAll(V(2.44, 0.5, 4.56), V(0, -1, 0), 1);
    const bug = spawn('roach', V(2.44, below?.point.y ?? 0, 4.56), { hp: 9999, still: true }); step(20);
    const skids = st.filter((s) => s.targetId === bug.id && s.status === 'stun').length; tp(x0, y0, z0, 0);
    return ok(player && p.land > 0.5 && out.gap < 0.006 && out.least < 0.8 && out.most > 0.98 && !skids, { land: p.land, ...out, skids });
  },
});

story('treasures/glows-stay-on-the-floor', {
  about: 'A Glow Stick\'s glow ends at a table\'s edge and stays on the floor when you jump; a Disco Ball\'s spot lies on the floor under a flying bug; an acid bubble that pops high up leaves its puddle on the floor.',
  setup() { setupFight({ bubbles: false, lash: false }); give('glowStick', 'discoBall'); },
  play() {
    const { run, player } = G(), g = run.gadgets, H = g.house, { x: x0, y: y0, z: z0 } = player.position, c = { ...airborne(), moving: true };
    const jump = (g.update(1 / 60, c), g.aura.position.y - c.floor), full = (() => { for (let i = 0; i < 200; i++) g.update(1 / 60, c); return g.aura.scale.x * g.aura.material.uniforms.uGrow.value; })();
    const fly = spawn('mosquito', V(x0 + 0.1, y0 + 0.3, z0), { hp: 9999, still: true }); fly.pos.y = y0 + 0.3; g.t.spotlight = 0; g.update(1 / 60, c);
    const spot = { on: H.spot?.e === fly, y: H.spotPool.position.y - y0, ...poolGap(H.spotPool) };
    withElement('acid'); const B = run.bubbles; B.elementVolley('acid', run.mods.element.acid, V(x0, y0 + 0.2, z0), run.S, run.mods);
    const b = B.list.find((q) => q.elems.has('acid')); b.m.position.set(x0, y0 + 0.7, z0); B.pop(b, fly, run.S, run.mods);
    const acid = B.puddles[0] && { y: B.puddles[0].m.position.y - y0, ...poolGap(B.puddles[0].m) };
    let lays = 0; const P = g.aura.geometry.attributes.position, w = { ...c, feet: V(x0, y0, z0) };   // 24 cm of swimming: it is laid again only now and then
    for (let i = 0; i < 60; i++) { const was = P.version; w.feet.x += 0.004; g.update(1 / 60, w); lays += P.version - was; }
    tp(2.28, 0.611, 4.56, 0); step(5); const e = { ...airborne(), moving: true }; e.feet.y = player.position.y; g.update(1 / 60, e);
    const edge = poolGap(g.aura);
    tp(x0, y0, z0, 0);
    return ok(Math.abs(jump) < 0.01 && Math.abs(full - 0.22) < 0.002 && spot.on && Math.abs(spot.y) < 0.01 && spot.gap < 0.006 && acid && Math.abs(acid.y) < 0.01 && acid.gap < 0.006 && edge.gap < 0.006 && edge.least < 0.8 && lays > 1 && lays < 8, { jump, full, spot, acid, edge, lays });
  },
});

story('treasures/night-light-plugs-in-on-the-floor', {
  about: 'A Night-Light taken in a jump is plugged in on the floor below, not in the air.',
  setup() { setupFight({ bubbles: false, lash: false }); give('nightLight'); },
  play() {
    const { run } = G(), c = airborne();
    run.gadgets.plugIn(c.feet, run.mods.nightLight);
    const y = run.gadgets.lamps.at(-1).g.position.y - c.floor;
    return ok(Math.abs(y) < 0.01, { y });
  },
});

story('treasures/flier-kill-pays-out-on-the-floor', {
  about: 'A flying bug killed in the air passes the floor under it, not its height, to what it leaves (Wanted, a dropped Treasure, on-kill puddles).',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run, enemies, player } = G(), bug = spawn('dragonfly', near(0.1, 0, 0.3), { still: true, hp: 9999 });
    const seen = []; const real = run.wantedKill; run.wantedKill = (c, r, floor) => { seen.push(floor); };
    run.gadgets.wantedId = bug.id;
    const air = bug.pos.y - player.position.y;
    enemies.kill(bug);
    run.wantedKill = real;
    return ok(air > 0.1 && seen.length === 1 && Math.abs(seen[0] - player.position.y) < 0.02, { air, seen });
  },
});
