// Stories: the Prism Jelly (content/jellies.kdl "prism", docs/jelly-types/types/prism.md): its Light Beam (bubbles.js beam,
// the look in src/prism-beam.js), its Crit rays and its 12 Attack upgrades (content/upgrades.kdl), most of them the beam's
// own numbers (element-up "prism"), plus the words prism-node and next-crits. Shared helpers are in ./kit.js.
import * as THREE from 'three';
import { CONTENT } from '../content.js';
import { sfx } from '../sfx.js';
import { elementParams } from '../words.js';
import { G, asPlayer, dmgBy, fresh, holdJelly, near, ok, record, roachAt, setupFight, spy, step, story, stub } from './kit.js';

const setup = (types = 'prism') => { setupFight({ types, lash: false }); holdJelly(); };
const take = (...ids) => { const { run } = G(); run.upgrades.length = 0; void run.mods; for (const id of ids) run.upgrades.push(id); void run.mods; };
const onBug = (log, bug, source = 'bubble') => dmgBy(log, source).filter((d) => d.targetId === bug.id);
const quiet = () => { const { run } = G(); stub(run.bubbles, 'elementVolley', () => false); };   // no Light Beams of its own: the story fires them
const P = () => G().run.bubbles.mainParams('prism', G().run.mods);
// one Light Beam from the bell at `bug` for `dmg`, as the jelly's own (beam), with o's extras
const fire = (bug, dmg = 12, o = {}) => {
  const { run } = G(), B = run.bubbles;
  B.mods = run.mods;
  return B.beam(B.origin.clone(), bug, { size: 1, dmg, elems: ['prism'], tint: 'prism', ep: P(), pierce: 1, range: run.S.range, ...o });
};
const noCrit = () => { const { run } = G(); stub(run.mods.hits.bubbles, 'crit', null); };   // (after take: new upgrades compile new mods)
const critChance = () => G().run.mods.hits.bubbles.crit.chance;   // (before noCrit)
const Y = new THREE.Vector3(0, 1, 0);
const close = (a, b, d = 1e-6) => Math.abs(a - b) < d;

story('types/prism-plays', {
  about: 'A Prism Jelly fires a Light Beam at its Fire rate of 0.75: each hit is 12 (Attack damage 12 x hit 1) or a Crit, lands the same frame it fires (nothing flies: no shot is left in the air), and comes up to 10% harder further along its Range. It has 20 Health, 39 cm Range and 82% Move speed, and starts with 10% Crit chance.',
  setup: () => setup(),
  play() {
    const { run } = G(), B = run.bubbles;
    const log = record('damage_taken'), bug = roachAt(0, -0.15), home = bug.pos.clone();
    let landed = 0, shots = 0;
    stub(B, 'elementVolley', function (...a) { const n = log.length, r = Object.getPrototypeOf(B).elementVolley.apply(B, a); if (r) { shots++; if (log.length > n) landed++; } return r; });
    for (let i = 0; i < 60 * 5; i++) { step(1); bug.pos.copy(home); }
    const hits = onBug(log, bug), plain = hits.filter((d) => !d.feedback?.crit), flying = B.list.filter((b) => b.tint === 'prism').length;
    const S = run.S, C = run.mods.hits.bubbles.crit;
    const sane = plain.every((d) => d.amount >= 12 && d.amount <= 12 * 1.1 && d.feedback?.element === 'prism');
    return ok(shots >= 3 && shots <= 5 && landed === shots && hits.length === shots && sane && flying === 0 && S.health === 20 && close(S.range, 0.39) && close(S.moveSpeed, 0.82) && close(S.fireRate, 0.75) && close(C?.chance, 0.1) && C?.mult === 2,
      { shots, landed, hits: hits.map((d) => +d.amount.toFixed(2)), flying, health: S.health, range: S.range, crit: C });
  },
});

story('types/prism-farther-is-harder', {
  about: 'A Light Beam does 1x up close and up to 10% more at the end of its Range: a bug 6 cm off takes about 12.2 of a 12 hit, one 36 cm off about 13.1.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const log = record('damage_taken'), a = roachAt(-0.03, -0.06), b = roachAt(0.12, -0.34);
    fire(a); fire(b);
    const da = onBug(log, a)[0]?.amount, db = onBug(log, b)[0]?.amount;
    return ok(da > 12 && da < 12.35 && db > 12.9 && db <= 13.2 && db > da, { near: da, far: db });
  },
});

story('types/prism-crit-splits-into-rays', {
  about: 'On a Crit a Light Beam splits behind the bug it hit into 2 rays, 28 degrees either side, each hitting the first other bug within 18 cm for 45% of the hit (before the Crit), with a chime; a bug straight behind is not hit (one bug a beam), and a ray never splits again.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const { run, player } = G(), chimes = spy(sfx, 'prismCrit'), log = record('damage_taken');
    const front = roachAt(0, -0.12), O = run.bubbles.origin.clone(), dir = front.pos.clone().sub(O).setY(0).normalize();
    const at = (deg, d) => { const v = dir.clone().applyAxisAngle(Y, deg * Math.PI / 180); return roachAt(front.pos.x - player.position.x + v.x * d, front.pos.z - player.position.z + v.z * d); };
    const left = at(28, 0.12), right = at(-28, 0.12), behind = at(0, 0.16);
    run.bubbles.sureCrits = 1;
    fire(front);
    const f = onBug(log, front)[0], l = onBug(log, left)[0], r = onBug(log, right)[0], b = onBug(log, behind);
    const base = f.amount / 2;
    return ok(f.feedback?.crit && l && r && close(l.amount / base, 0.45, 0.05) && close(r.amount / base, 0.45, 0.05) && !b.length && chimes.length === 1,
      { front: f.amount, left: l?.amount, right: r?.amount, behind: b.length, chimes: chimes.length });
  },
});

story('types/prism-pierce-goes-through', {
  about: 'Pierce (Bobby Pin) lets a Light Beam go through more bugs in its line: with 1 more it hits the bug in front and the one behind it on the same frame; without, only the first.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const log = record('damage_taken'), a = roachAt(0, -0.1), b = roachAt(0, -0.2);
    fire(a, 12, { pierce: 1 });
    const one = [onBug(log, a).length, onBug(log, b).length];
    log.length = 0;
    fire(a, 12, { pierce: 2 });
    const two = [onBug(log, a).length, onBug(log, b).length];
    return ok(one.join() === '1,0' && two.join() === '1,1', { one, two });
  },
});

story('types/prism-look', {
  about: 'The Prism Jelly wears its facets (six crystals floating round over its bell) and its Light Beam is drawn as a white beam to the bug it hit, gone again within a fifth of a second; another jelly wears none, and it never changes the body the player made.',
  setup: () => setup(),
  play() {
    const { run } = G();
    step(5);
    const piece = () => run.adorn.pieces.facets, on = !!piece()?.group.visible, gems = piece()?.group.children.length;
    quiet(); noCrit();
    const bug = roachAt(0, -0.15);
    fire(bug);
    const drawn = run.bubbles.beams.live.length >= 1;
    step(15);
    const gone = run.bubbles.beams.live.length === 0;
    fresh({ types: 'fire' }); step(5);
    const off = !piece()?.group.visible;
    return ok(on && gems === 6 && drawn && gone && off, { on, gems, drawn, gone, off });
  },
});

story('types/prism-jelly-mould-and-polyps', {
  about: 'A Prism Jelly\'s little jelly (Jelly Mould) fires Light Beams too (its own, never your Treasures), landing at once for its share of the hit.',
  setup: () => setup(),
  play() {
    const { run } = G();
    quiet();
    const log = record('damage_taken'), bug = roachAt(0.2, -0.15);
    run.turrets.place(near(0.15, 0), { time: 30, health: 999, dmg: 0.4, most: 4 });
    step(60 * 4);
    const theirs = onBug(log, bug, 'turret'), flying = run.bubbles.list.filter((b) => b.turret).length;
    return ok(theirs.length >= 2 && flying === 0 && theirs.every((d) => d.feedback?.element === 'prism'), { theirs: theirs.map((d) => d.amount), flying });
  },
});

story('types/prism-pick-card-attacks', {
  about: 'On the pick screen, the Prism card wears its look (the facets piece) and, in the centre, its jelly fires real Light Beams at the three roaches: they are hit, die and come back.',
  setup() {},
  play() {
    const { GAME, mainMenu, picker } = G(), live = picker.live;
    const back = asPlayer(true);   // a returning player sees the pick screen, every jelly open
    try {
      fresh({ types: 'prism' }); mainMenu.home = true; picker.close(); GAME.startRun();
      stub(live, 'draw', () => {});
      stub(live.renderer, 'compileAsync', () => Promise.resolve());
      stub(picker, 'portrait', () => '');
      picker.tick(picker.last + 16);
      let beams = 0, kills = 0, dead = 0, list = live.P.enemies.list;
      for (let i = 0; i < 14 * 30; i++) {
        live.simulate(1 / 30);
        const now = live.P.enemies.list, n = now.filter((b) => b.dead).length;
        if (now !== list) { kills += 3 - dead; list = now; dead = 0; } else { kills += n - dead; dead = n; }
        beams = Math.max(beams, live.P.bubbles.beams.live.length);
      }
      const worn = !!live.P.worn.pieces.facets?.group.visible;
      return ok(picker.liveFor === 'prism' && beams >= 1 && kills >= 1 && worn, { live: picker.liveFor, beams, kills, worn });
    } finally {
      back();
      picker.close(); mainMenu.home = false;
    }
  },
});

// --- its Attack upgrades ---------------------------------------------------------------------------

story('types/prism-rear-beam-stays-straight', {
  about: 'A Light Beam fired straight behind you by rear-shot (Bubble Wand) is one line back: a Crit on it splits into no rays and a Backboard on it bounces nowhere, so a bug beside the line is not hit.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const { run } = G(), B = run.bubbles, log = record('damage_taken');
    const { player } = G(), front = roachAt(0, -0.12), dir = front.pos.clone().sub(B.origin).setY(0).normalize();
    const v = dir.clone().applyAxisAngle(Y, 28 * Math.PI / 180), side = roachAt(front.pos.x - player.position.x + v.x * 0.12, front.pos.z - player.position.z + v.z * 0.12);
    run.bubbles.sureCrits = 1;
    const home = [front, side].map((e) => e.pos.clone());
    fire(front, 12, { range: 0.4 });   // (the same beam, not a rear one, does split)
    const split = onBug(log, side).length;
    [front, side].forEach((e, i) => e.pos.copy(home[i]));   // (the first beam shoved them)
    run.bubbles.sureCrits = 1;
    fire(null, 12, { dir, rear: true, range: 0.4 });
    const rear = onBug(log, front).pop(), aside = onBug(log, side).length - split;
    return ok(!!rear?.feedback?.crit && split === 1 && aside === 0, { crit: !!rear?.feedback?.crit, aside, split });
  },
});

story('types/prism-backboard-bounces', {
  about: 'Backboard: a Light Beam goes on past the bug it hit to the wall behind and bounces off it at the nearest bug within 25 cm of where it landed, for 30% more damage, with a ricochet ping; without it, the beam stops at the bug.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const { run } = G(), B = run.bubbles, pings = spy(sfx, 'prismReflect'), log = record('damage_taken');
    const front = roachAt(0, -0.1), other = roachAt(0.12, -0.25);
    const wallAt = B.origin.clone().add({ x: 0, y: 0, z: -0.3, isVector3: true });
    stub(B.world, 'cast', (o, d) => (d.dot(wallAt.clone().sub(o)) > 0 ? { distance: wallAt.distanceTo(o), point: wallAt.clone(), normal: d.clone().negate() } : null));   // a wall 30 cm ahead
    fire(front, 12, { range: 0.39 });
    const off = onBug(log, other).length;
    take('backboard'); noCrit();
    fire(front, 12, { range: 0.39 });
    const back = onBug(log, other)[0];
    return ok(off === 0 && back && close(back.amount, 12 * 1.3 * 1.03, 0.7) && pings.length === 1 && P().bounce === 1, { off, back: back?.amount, pings: pings.length });
  },
});

story('types/prism-split-spectrum', {
  about: 'Split Spectrum: a Crit splits into 4 rays, not 2, each reaching 50% farther (27 cm, not 18 cm), and Crit chance is 15% higher.',
  setup: () => setup(),
  play() {
    const c0 = critChance();
    take('splitSpectrum');
    const p = P(), crit = critChance() - c0;
    return ok(close(crit, 0.15) && p.rays === 4 && close(p.rayReach, 0.27), { crit, rays: p.rays, reach: p.rayReach });
  },
});

story('types/prism-far-focus', {
  about: 'Far Focus: +25% Range (49 cm), Light Beams aim at the farthest bug in Range, an Elite or the Boss first, and do up to 60% more at the end of Range, not 10%.',
  setup: () => setup(),
  play() {
    const { run } = G(), B = run.bubbles;
    take('farFocus');
    const p = P(), log = record('damage_taken');
    const a = roachAt(0, -0.08), b = roachAt(0.2, -0.22);
    for (let i = 0; i < 60 * 2.5; i++) step(1);
    const first = onBug(log, b).length > 0 && onBug(log, a).length === 0;
    const pick = B.farthest([a, { elite: true, id: 'x' }, b]);
    return ok(close(run.S.range, 0.39 * 1.25) && p.farthest === 1 && close(p.far, 0.6) && first && pick.id === 'x', { range: run.S.range, far: p.far, first, pick: pick.id });
  },
});

story('types/prism-steady-lens', {
  about: 'Steady Lens: after 1 s standing still the next Light Beam is a Crit, 2x as wide, and goes through every bug in its line; it then charges again from none.',
  setup: () => setup(),
  play() {
    const { run } = G();
    take('steadyLens');
    noCrit();
    const log = record('damage_taken'), a = roachAt(0, -0.1), b = roachAt(0, -0.17), c = roachAt(0, -0.24);
    for (let i = 0; i < 60 * 2.5; i++) step(1);
    const crits = dmgBy(log, 'bubble').filter((d) => d.feedback?.crit), through = new Set(crits.map((d) => d.targetId));
    return ok(crits.length >= 3 && through.has(a.id) && through.has(b.id) && through.has(c.id), { crits: crits.length, charged: !!run.bubbles.charge });
  },
});

story('types/prism-shatter-light', {
  about: 'Shatter Light: a Crit that kills bursts into 4 more rays all round, each hitting a bug within 18 cm for 45% of the hit, and Crit chance is 15% higher.',
  setup: () => setup(),
  play() {
    const { run, player } = G();
    const c0 = critChance(); take('shatterLight'); const crit = critChance() - c0; quiet(); noCrit(); step(2);
    const log = record('damage_taken'), front = roachAt(0, -0.12, { still: true, hp: 1 }), O = run.bubbles.origin;
    const dir = front.pos.clone().sub(O).setY(0).normalize().applyAxisAngle(Y, 135 * Math.PI / 180);
    const behindMe = roachAt(front.pos.x - player.position.x + dir.x * 0.08, front.pos.z - player.position.z + dir.z * 0.08);   // back toward the jelly's side: only a ray all round reaches it
    run.bubbles.sureCrits = 1;
    fire(front);
    const hit = onBug(log, behindMe)[0];
    return ok(close(crit, 0.15) && front.dead && hit && close(hit.amount / 12, 0.45, 0.06) && P().killRays === 4, { crit, dead: front.dead, ray: hit?.amount });
  },
});

story('types/prism-ribbon-beam', {
  about: 'Ribbon Beam: a Light Beam hangs for 0.6 s and hits bugs that cross it for 0.8x the hit a second, five times a second; the bug it hit takes nothing more from it, and once it is gone nothing does.',
  setup: () => setup(),
  play() {
    const { run, enemies } = G();
    take('ribbonBeam'); quiet(); noCrit(); step(2);
    const log = record('damage_taken'), target = roachAt(0, -0.2), crosser = roachAt(0.5, -0.5);
    fire(target);
    crosser.pos.copy(run.bubbles.origin).lerp(enemies.center(target), 0.5).y -= crosser.r;   // its middle on the beam's line
    step(30);
    const cut = onBug(log, crosser, 'ribbon'), onTarget = onBug(log, target, 'ribbon').length;
    step(30);
    const after = onBug(log, crosser, 'ribbon').length;
    const sum = cut.reduce((s, d) => s + d.amount, 0);
    return ok(cut.length >= 2 && onTarget === 0 && after === cut.length && close(cut[0].amount, 12 * 0.8 * 0.2, 1e-3) && sum < 12 * 0.8 * 0.61, { cuts: cut.length, each: cut[0]?.amount, onTarget, after });
  },
});

story('types/prism-focus-lock', {
  about: 'Focus Lock: each Light Beam in a row on the same bug does 15% more than the last, up to +120%; another bug starts over.',
  setup: () => setup(),
  play() {
    take('focusLock'); quiet(); noCrit(); step(2);
    const log = record('enemy_hit'), a = roachAt(0, -0.06), b = roachAt(0.1, -0.06);
    const home = a.pos.clone();
    for (let k = 0; k < 10; k++) { fire(a, 12, { main: true }); a.pos.copy(home); }   // (each hit shoves it: back where it was, so only the ramp changes; main: the volley's own beam)
    fire(b, 12, { main: true });
    const A = log.filter((d) => d.targetId === a.id && d.feedback?.element === 'prism').map((d) => d.amount);
    const B = log.find((d) => d.targetId === b.id && d.feedback?.element === 'prism')?.amount;
    return ok(close(A[1] / A[0], 1.15, 0.01) && close(A[9] / A[0], 2.2, 0.02) && close(B / A[0], 1, 0.03), { first: A[0], second: A[1], tenth: A[9], other: B });
  },
});

story('types/prism-burst-ray', {
  about: 'Burst Ray: every 3rd shot is 3 Light Beams 0.1 s apart, each for 60% of the hit; the other shots are one beam each.',
  setup: () => setup(),
  play() {
    const { run } = G();
    take('burstRay'); noCrit();
    const log = record('damage_taken'), bug = roachAt(0, -0.1), home = bug.pos.clone();
    for (let i = 0; i < 60 * 6; i++) { step(1); bug.pos.copy(home); }
    const hits = onBug(log, bug).map((d) => d.amount), small = hits.filter((a) => a < 12 * 0.7).length, full = hits.filter((a) => a >= 12).length;
    return ok(small >= 3 && small % 3 === 0 && full >= 2 && P().burstEvery === 3, { hits: hits.map((a) => +a.toFixed(1)), small, full, volleys: run.bubbles.beamVolleys });
  },
});

story('types/prism-dazzle', {
  about: 'Dazzle: a Crit Stuns the bug it hit and every bug within 8 cm of it for 0.8 s (an Elite or the Boss only for 0.1 s); a plain hit Stuns nothing. Crit chance is 15% higher.',
  setup: () => setup(),
  play() {
    const { run } = G();
    const c0 = critChance(); take('dazzle'); const crit = critChance() - c0; quiet(); noCrit(); step(2);
    const stuns = record('status_applied');
    const a = roachAt(0, -0.12), b = roachAt(0.05, -0.14), far = roachAt(0.3, -0.3);
    fire(a);
    const plain = stuns.filter((s) => s.status === 'stun').length;
    run.bubbles.sureCrits = 1;
    fire(a);
    const got = new Set(stuns.filter((s) => s.status === 'stun' && s.duration === 0.8).map((s) => s.targetId));
    return ok(close(crit, 0.15) && plain === 0 && got.has(a.id) && got.has(b.id) && !got.has(far.id), { crit, plain, stunned: [...got] });
  },
});

story('types/prism-afterimage', {
  about: 'Afterimage: every 4 s of moving leaves a light node; the next Light Beam also fires from it at the nearest bug within 39 cm for 70% of the hit, and the node is then gone.',
  setup: () => setup(),
  play() {
    const { run, player } = G(), B = run.bubbles;
    take('afterimage'); quiet(); noCrit();
    for (let i = 0; i < 60 * 4.2; i++) { player.position.x += 0.0005; step(1); }
    const down = B.nodes.length === 1;
    const log = record('damage_taken'), bug = roachAt(0, -0.15);
    stub(B, 'elementVolley', Object.getPrototypeOf(B).elementVolley);
    B.elTimers.prism = 1;
    step(1);
    const hits = onBug(log, bug).map((d) => d.amount).sort((x, y) => x - y);
    return ok(down && hits.length === 2 && close(hits[0] / hits[1], 0.7, 0.06) && B.nodes.length === 0, { down, hits, left: B.nodes.length });
  },
});

story('types/prism-whiteout', {
  about: 'Whiteout: when hit, bugs within 15 cm are shoved 8 cm away and the next 2 Light Beams are Crits; 6 s cooldown.',
  setup: () => setup(),
  play() {
    const { run } = G();
    take('whiteout');
    const H = run.mods.onHurt.find((h) => h.effects.some((e) => e.kind === 'next-crits'));
    const ring = H?.effects.find((e) => e.kind === 'ring');
    return ok(H?.cooldown === 6 && ring?.radius === 0.15 && ring?.push === 0.08 && ring?.dmg === 0 && H.effects.find((e) => e.kind === 'next-crits').count === 2, { H: !!H, ring });
  },
});

story('types/prism-has-12-upgrades', {
  about: 'The Prism Jelly has its own 12 Attack upgrades, each one of a kind, and every one compiles.',
  setup() {},
  play() {
    const ups = CONTENT.upgrades.filter((u) => u.jelly === 'prism');
    return ok(ups.length === 12 && ups.every((u) => u.effects.length >= 1), { ids: ups.map((u) => u.id) });
  },
});

// --- the words ---------------------------------------------------------------------------------------

story('treasures/next-crits', {
  about: 'next-crits (Whiteout\'s block): the next N Light Beams are Crits for sure, then they roll as before; a little jelly\'s beam and a ray never use one up.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const { run } = G(), log = record('damage_taken'), bug = roachAt(0, -0.1);
    run.gadgets.fire({ kind: 'next-crits', count: 2 }, { feet: run.player.position, center: run.player.position, power: 1 });
    const queued = run.bubbles.sureCrits;
    fire(bug, 12, { turret: true });
    fire(bug); fire(bug); fire(bug);
    const own = onBug(log, bug).map((d) => !!d.feedback?.crit), turret = onBug(log, bug, 'turret')[0];
    return ok(queued === 2 && own.join() === 'true,true,false' && !turret?.feedback?.crit && run.bubbles.sureCrits === 0, { queued, own, turret: !!turret?.feedback?.crit });
  },
});

story('treasures/prism-node', {
  about: 'prism-node (Crystal Web): every 5 s of moving sets a light node down where you are, up to 3 at once, each for 15 s; standing still sets none. Every Light Beam you fire, each node fires one too at the nearest bug within 25 cm of it for 50% of the hit.',
  setup: () => setup(),
  play() {
    const { run, player } = G(), B = run.bubbles;
    take('crystalWeb'); quiet(); noCrit();
    step(60 * 6);
    const still = B.nodes.length;
    for (let i = 0; i < 60 * 16; i++) { player.position.x += 0.0003; step(1); }
    const most = B.nodes.length;
    const at = B.nodes[0].at, bug = roachAt(at.x - player.position.x, at.z - player.position.z - 0.1), log = record('damage_taken');
    stub(B, 'elementVolley', Object.getPrototypeOf(B).elementVolley);
    B.elTimers.prism = 1;
    step(1);
    const hits = onBug(log, bug).map((d) => d.amount);
    return ok(still === 0 && most === 3 && hits.length >= 2 && hits.some((a) => close(a / 12, 0.5, 0.08)), { still, most, hits });
  },
});

story('types/prism-crystals-outlast-a-new-pick', {
  about: 'Crystal Web\'s crystals stay down when the run takes something new (a Treasure, a level-up card, another upgrade: the run\'s effects are worked out afresh), and its 5 s of moving carries on where it was.',
  setup: () => setup(),
  play() {
    const { run, player } = G(), B = run.bubbles;
    take('crystalWeb'); quiet(); noCrit();
    for (let i = 0; i < 60 * 11; i++) { player.position.x += 0.0003; step(1); }
    const before = B.nodes.length, moved = [...B.nodeT.values()][0];
    take('crystalWeb', 'focusLock'); noCrit();
    step(1);
    const after = B.nodes.length, still = [...B.nodeT.values()][0];
    return ok(before === 2 && after === 2 && B.nodes.every((n) => run.mods.prismNodes.includes(n.N)) && still >= moved, { before, after, moved, still });
  },
});

story('types/prism-element-numbers', {
  about: 'The Light Beam\'s own numbers (ELEMENT_BASE.prism): a beam, 10% more at the end of Range, 2 rays at 45% of the hit reaching 18 cm, 28 degrees off the beam, and none of its upgrades\' numbers switched on.',
  setup() {},
  play() {
    const p = elementParams('prism');
    return ok(p.beam === 1 && p.far === 0.1 && p.rays === 2 && p.rayDmg === 0.45 && p.rayReach === 0.18 && p.rayAngle === 28 && !p.bounce && !p.linger && !p.dazzle && !p.burst && !p.killRays && !p.farthest, p);
  },
});

story('types/prism-kill-shatters', {
  about: 'A bug a Light Beam kills shatters into crystal shards in the beam\'s tints (white through cyan to violet), thrown on along the beam, with a glassy crack and chord; it leaves no ordinary puff. A Crit kill throws 1.5x the shards. A bug killed by anything else dies as before.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const { fx } = G(), kills = record('enemy_killed'), shards = spy(fx.ice, 'shatter'), chord = spy(sfx, 'prismDeath'), puffs = spy(fx, 'puff');
    const a = roachAt(0, -0.12, { still: true, hp: 1 });
    fire(a, 12); step(1);
    const plain = shards[0], tints = plain?.[5] || [], way = plain?.[6];
    G().run.bubbles.sureCrits = 1;
    const b = roachAt(0.1, -0.12, { still: true, hp: 1 });
    fire(b, 12); step(1);
    const critN = shards[1]?.[1];
    const fine = a.dead && b.dead && shards.length === 2 && tints.includes('#b69cff') && way && Math.abs(way.length() - 1) < 1e-6 && critN > plain[1] && chord.length >= 1 && chord[1]?.[1] === true;
    return ok(fine && puffs.every((p) => p[1] !== 0xe6ded0), { kills: kills.map((k) => [k.element, k.silent, k.crit]), dead: [a.dead, b.dead], shards: shards.map((s) => s[1]), tints, chord: chord.map((c) => c[1]), puffs: puffs.length });
  },
});

story('types/prism-recoil-and-unique-crystals', {
  about: 'A Prism Light Beam draws a layered core + sheath with directional iris rings, kicks the jelly back along its firing axis (resetting cleanly in restPose), and Crystal Web / Afterimage nodes are distinct multi-part faceted crystals with halo rings that kick when they fire.',
  setup: () => setup(),
  play() {
    quiet(); noCrit(); step(2);
    const { run, player } = G(), B = run.bubbles;
    const bug = roachAt(0, -0.18);
    player.avatar.restPose();   // from still (no lean left by an earlier story)
    fire(bug);
    const beamsNow = B.beams.live.length, ringsNow = B.beams.rings.length;
    step(2);
    for (let i = 0; i < 2; i++) player.avatar.update(1 / 60, { speed: 0, walkSpeed: 1, grounded: true, vy: 0 });   // (the held jelly's own update doesn't run)
    const recOffset = Math.hypot(player.avatar.lean.position.x, player.avatar.lean.position.z);
    player.avatar.restPose();
    const restZero = player.avatar.lean.position.x === 0 && player.avatar.lean.position.z === 0;
    const webNode = B.beams.node(player.position, false);
    const onceNode = B.beams.node(player.position, true);
    const webParts = webNode.children.length, onceParts = onceNode.children.length;
    const hasColors = !!webNode.userData.parts?.spire?.geometry?.attributes?.color;
    B.beams.kickNode(webNode, new THREE.Vector3(0, 0, -1));
    const kicked = webNode.userData.kick === 1;
    B.beams.unnode(webNode); B.beams.unnode(onceNode);
    return ok(beamsNow >= 5 && ringsNow >= 2 && recOffset > 0.005 && restZero && webParts === 5 && onceParts === 3 && hasColors && kicked,
      { beamsNow, ringsNow, recOffset: +recOffset.toFixed(4), restZero, webParts, onceParts, hasColors, kicked });
  },
});
