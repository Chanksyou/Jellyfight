// Stories: the Farbell's fight (src/farbell.js, -attacks.js, -last.js), the Morrowstrand's Boss, on coast number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { PLAYER, bus } from '../events.js';
import { CONTENT, withBadNight } from '../content.js';
import { ARENA } from '../farbell-tide.js';
import { TEST_KEY } from '../coast-homes.js';
import { EVERY_ATTACK, G, NIGHT_ATTACKS, beatBell, bellFight, checkAttack, fresh, holdJelly, ok, record, startBell, startTwo, step, story, stub, swim, tp, twoKnows, withDead } from './kit.js';

const SK = () => CONTENT.bosses.farbell.skills, r3 = (v) => +v.toFixed(3), { sin, cos, hypot, abs, max, min, atan2, PI } = Math, turn = (a) => atan2(sin(a), cos(a));
const hits = (log, what) => log.filter((d) => d.targetId === PLAYER && d.source === 'boss' && (!what || d.from.startsWith('farbell-' + what)));
const fbStory = (name, about, play, more = {}) => story('coast/farbell-' + name, { about, coast: true, setup() {}, play, ...more });
// its Health (of all it has, 0..1) with `k` of the bar of part `n` left
const barAt = (B, n, k) => B.left(n) + (B.left(n - 1) - B.left(n)) * k;
const through = (B, most = 60 * 16, each = () => {}) => { const name = B.state; return step(most, () => { each(); return B.state !== name; }); };
const at = (B, x, z, up = 0) => { tp(x, B.y0 + 0.01, z); const { player } = G(); player.position.y = B.y0 + up; return player.position; };
// is (x, z) inside what warning w marks (`by` m further out)?
const marked = (w, x, z, by = 0) => {
  const dx = x - w.x, dz = z - w.z, s = sin(w.yaw), c = cos(w.yaw), r = hypot(dx, dz);
  if (w.shape === 'strip') { const u = dx * s + dz * c; return u > -by && u < w.len + by && abs(dx * c - dz * s) < w.width / 2 + by; }
  if (w.shape === 'wedge') return r < w.r + by && abs(turn(atan2(dx, dz) - w.yaw)) * r < w.half * r + by;
  return r < w.r + by && r > w.inner - by;
};

// The jelly itself (its own code, its own speed), standing still till `react` s after a Warning shows: then it takes the shortest way out of all it sees, and keeps to it. Call it every frame; the keys are up again after `play`
const walker = (B, react = 0.25) => {
  const { player, input, tpc } = G(), P = player.position, seen = new Map(), R = 0.031; let way = null; delete player.update;
  return () => {
    for (const w of B.warn) if (!seen.has(w)) seen.set(w, B.t); const all = B.warn.filter((w) => B.t - seen.get(w) >= react), on = (x, z) => all.some((w) => marked(w, x, z, R + 0.015)); input.keys = new Set(); if (!on(P.x, P.z)) { way = null; return; }
    let least = 9, to = null; for (let j = way === null ? 0 : -1; j < 48; j++) { const a = j < 0 ? way : j / 24 * PI; let d = 0.03; for (; d < least; d += 0.03) { const t = d / player.cfg.walkSpeed, R0 = hypot(P.x, P.z) || 1, x = P.x + sin(a) * d - P.x / R0 * B.pull * t, z = P.z + cos(a) * d - P.z / R0 * B.pull * t, r = hypot(x, z); if (r > ARENA - R || (B.part > 2 && r < 0.24)) d = 9; else if (!on(x, z)) break; } if (d < least) { least = j < 0 ? d - 0.12 : d; to = a; } }
    if ((way = to) !== null) { tpc.yaw = way + PI; input.keys = new Set(['KeyW']); }
  };
};
// the same jelly, but it hops too: each ring as it comes by, and the next one as the Warning for it, or its arms going up, say it will; and it swims against what draws it in when nothing else is on its mind
const dancer = (B, react = 0.25) => {
  const { player, input, tpc } = G(), P = player.position, walk = walker(B, react); return () => { walk(); const d = hypot(P.x, P.z), far = (w) => hypot(P.x - w.x, P.z - w.z); if (B.pull > 0.05 && !input.keys.size && d < 1.2) { tpc.yaw = atan2(P.x, P.z) + PI; input.keys = new Set(['KeyW']); } const due = B.waves.all.filter((w) => far(w) > w.r && abs(turn(atan2(P.x - w.x, P.z - w.z) - w.yaw)) < w.half + 0.1).map((w) => (far(w) - w.r) / w.speed), S = SK()[B.state], says = B.state === 'toll' && B.A.w ? B.A.at.find((x) => x > B.st) : B.state === 'march' && B.st > B.A.last && B.A.ends > B.st ? B.A.ends : B.state === 'longwave' ? B.A.at.find((x) => x > B.st && x < B.st + 0.42) : 0; if (says) due.push(says - B.st + max(0, d - 0.25) / S.ringSpeed); if (B.state === 'drop' && B.A.w && B.A.hit > B.st) due.push(B.A.hit - B.st + max(0, hypot(P.x - B.A.x, P.z - B.A.z) - S.radius * 0.6) / S.ringSpeed); input.jumpQueued = player.grounded && due.some((s) => s < 0.45); };
};
// a jelly that has picked up some Move speed (two or three cards: the second part and the third are not made for one that has none)
const swift = (B) => { const { cfg } = G().player; stub(cfg, 'walkSpeed', cfg.walkSpeed * 1.3); return B; };
// how it comes through `name` from `n` places all the way round, `ds` m from the middle, with `bar` of the last bar of the bell left: how often anything hits it at all
const danced = (B, name, bar, ds = [0.6, 1.1, 1.6], n = 5) => { const out = { runs: 0, hits: 0, by: {} }, log = record('damage_taken'); for (const d of ds) for (let i = 0; i < n; i++) { const a = 0.3 + i / n * 2 * PI; B.hp = B.maxHp * barAt(B, 3, bar); B.howls = 2; B.marched = 1; startBell(name, { B, x: sin(a) * d, z: cos(a) * d }); log.length = 0; const go = dancer(B); through(B, 60 * 16, go); step(60, () => { go(); return !B.fallen.length && !B.waves.all.length; }); out.runs++; const got = hits(log); out.hits += got.length > 0; for (const h of got) out.by[h.from] = (out.by[h.from] || 0) + 1; } const { input } = G(); input.keys = new Set(); input.jumpQueued = false; return out; };
// what hits it on the way out (not the rings: those are hopped), from `n` places all the way round, `ds` m from the middle
const caught = (B, name, ds, n = 8, react) => { const out = { runs: 0, hit: [] }, log = record('damage_taken'); for (const d of ds) for (let i = 0; i < n; i++) { const a = 0.2 + i / n * 2 * PI; for (const s of B.selves.list) s.to = s.side = 0; startBell(name, { B, x: sin(a) * d, z: cos(a) * d, d: 0.6 }); log.length = 0; through(B, 60 * 12, walker(B, react)); out.runs++; if (hits(log).some((h) => !h.from.endsWith('-ring'))) out.hit.push([d, i].join(':')); } G().input.keys = new Set(); return out; };

// the same, and how often: for an attack that is many blows
const caughtOften = (B, name, ds, n, most) => { const out = { runs: 0, hits: 0, most: 0 }, log = record('damage_taken'); for (const d of ds) for (let i = 0; i < n; i++) { const a = 0.2 + i / n * 2 * PI; for (const s of B.selves.list) s.to = s.side = 0; startBell(name, { B, x: sin(a) * d, z: cos(a) * d, d: 0.6 }); log.length = 0; through(B, most, walker(B)); const h = hits(log, name).length; out.runs++; out.hits += h; out.most = max(out.most, h); } G().input.keys = new Set(); return out; };

fbStory('arrives', 'At the end of the night the sea goes out and stays out, one of the lights on its floor gets up and walks in, and the fight begins on the flat with the jelly where it can reach.', () => {
  const B = bellFight(), P = G().player.position, tide = B.tide; return ok(B.kind === 'farbell' && G().run.phase === 'boss' && hypot(P.x, P.z) < ARENA && abs(P.y - B.y0) < 0.02 && tide.y === B.y0, { at: P.toArray().map(r3), y0: r3(B.y0) });
});

fbStory('the-ride-is-one-smooth-look', 'From six places on the strand, by the cliffs, among the dunes and at the Well, the camera goes with the jelly over the land in one glide: never faster than 3.6 m/s, never in or under the ground, and nothing of the land between it and the jelly for more than a moment.', () => {
  const out = []; let fine = true;
  for (const [x, z] of [[2.78, -2.78], [0.8, 0.8], [-1.6, 1.6], [2.2, 1.5], [0.3, -2.6], [0.2, 0.4]]) {
    fresh({ bubbles: false, lash: false, elites: false }); const { run, player, tpc } = G(), { land } = G().APT.jungle, cam = tpc.camera.position; tp(x, land.at(x, z) + 0.01, z); step(30); run.t = run.duration - 0.2; const was = cam.clone(); let most = 0, low = 9, hid = 0, rode = 0;
    step(60 * 7, () => { most = max(most, cam.distanceTo(was)); was.copy(cam); if (run.phase !== 'intro') return; rode++; low = min(low, cam.y - land.at(cam.x, cam.z)); const P = player.position; for (let k = 0.15; k < 1; k += 0.05) if (land.at(P.x + (cam.x - P.x) * k, P.z + (cam.z - P.z) * k) > P.y + 0.06 + (cam.y - P.y - 0.06) * k) { hid++; break; } });
    fine &&= rode > 60 && most < 0.06 && low > 0.03 && hid < 20; out.push([r3(most), r3(low), hid, rode].join());
  }
  return ok(fine, { out });
});

fbStory('the-ride-out-of-an-elites-fight-is-smooth-too', "Each of the three Elites has its own fight view. When the night ends in the middle of its fight, the camera glides from that view to the ride's: it never jumps, and never swings round in one frame.", () => {
  const out = []; let fine = true;
  for (let i = 0; i < 3; i++) {
    fresh({ bubbles: false, lash: false, elites: true }); const { run, tpc } = G(), { land } = G().APT.jungle, cam = tpc.camera, e = run.elites.list.filter((o) => o.brain)[i], { x, z } = e.brain.home; e.cool = 1e9; tp(x, land.at(x, z + 0.45) + 0.01, z + 0.45); step(60 * 6, () => { e.cool = 1e9; return tpc.fight === e.brain.camera && tpc.fightK > 0.97; });
    const own = tpc.fight === e.brain.camera && tpc.fightK > 0.97, was = cam.position.clone(), way = cam.quaternion.clone(); run.t = run.duration - 0.2; let most = 0, turned = 0, rode = 0;
    step(60 * 7, () => { if (run.phase === 'intro') { rode++; most = max(most, cam.position.distanceTo(was)); turned = max(turned, cam.quaternion.angleTo(way)); } was.copy(cam.position); way.copy(cam.quaternion); });
    fine &&= own && rode > 60 && most < 0.075 && turned < 0.06;      // (the ride itself comes down off the high ground at 4 m/s)
    out.push({ e: e.kind, own, most: r3(most), turned: r3(turned), rode });
  }
  return ok(fine, { out });
});

fbStory('elites-are-out-of-it', 'When the sea goes out, the Elites on their high grounds stay where they are, and their Health bars go: on the ride and in the fight.', () => {
  fresh({ bubbles: false, lash: false, elites: true }); const { run } = G(), { elites } = run; run.t = run.duration - 0.2; step(6); const shown = () => elites.list.filter((e) => !e.dead && e.bar.visible).length, before = shown(); step(60); const ride = [run.phase, shown()]; step(60 * 14, () => run.phase === 'boss' && run.boss); step(60);
  return ok(before > 0 && ride[0] === 'intro' && !ride[1] && run.phase === 'boss' && !shown(), { before, ride, fight: shown(), elites: elites.list.length });
});

fbStory('fight-boss-goes-straight-to-it', 'The dev tools\' Fight boss, picked on the strand, starts a new run with the sea already going out.', () => {
  fresh({ elites: false }); const { run } = G(), pick = run.bossChoices().find((p) => p.world === 'coast'); if (!pick) return ok(false, { pick }); run.startBossFight(pick); const intro = run.phase; step(60 * 14, () => run.phase === 'boss' && run.boss); return ok(intro === 'intro' && run.boss?.kind === 'farbell' && run.boss.tide.on, { intro, boss: run.boss?.kind });
});

fbStory('every-attack-warns', 'Each of its attacks shows a floor shape with a volume over it, the two filling together (what it and the crowd throw is Shots), builds no shader, and leaves no Warning behind.', () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.coast.farbell)) { const r = out[name] = checkAttack('farbell', name, a); if (!(r.shown && (a.is === 'shot' || r.filling) && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

for (const [part, name, all] of [[1, 'duel', { skip: [0.4, 1.0], drop: [0.5, 1.2], lash: [0.3, 0.55, 0.85], grasp: [0.5, 1.2] }], [2, 'crowd', { rush: [0.5, 1.2], rank: [0.6, 1.2] }], [3, 'bell', { toll: [0.3, 0.9], march: [0.6, 1.2], drowned: [0.8, 1.4], undertow: [0.25, 0.9], longwave: [0.5, 1.2] }]]) fbStory(name + '-hits-where-it-marks', 'Wherever the jelly stands, what hits it was marked there first, and full; a ring that passes over the floor is the one thing that needs no mark. And in the middle of a full mark it is always hit.', () => {
  const out = {}, bad = [], R = 0.03, B = bellFight({ part }), log = record('damage_taken');
  for (const [name, places] of Object.entries(all)) {
    const r = out[name] = { hits: 0, unmarked: 0, early: 0, spared: 0 };
    for (const d of places) for (const a of [0.4, 2.6]) {
      startBell(name, { B, x: sin(a) * d, z: cos(a) * d, d: name === 'lash' ? 0 : 0.6 }); log.length = 0; const P = G().player.position, seen = []; let any = false; for (const s of B.selves.list) if (part === 2) s.to = s.side = 0;
      through(B, 60 * 14, () => {
        for (const w of B.warn) { const on = marked(w, P.x, P.z, R + 0.03); if (on) { const q = seen.find((s) => s.w === w) || (seen.push({ w, k: 0 }), seen.at(-1)); q.k = max(q.k, w.floor.material.progress); q.t = B.t; q.deep = marked(w, P.x, P.z, -0.05); } }
        for (const h of hits(log)) { any = true; if (h.from.endsWith('-ring')) continue; r.hits++; const near = seen.filter((s) => B.t - s.t < 1.2); if (!near.length) r.unmarked++; else if (max(...near.map((s) => s.k)) < 0.9) r.early++; } log.length = 0;
      });
      if (!any && seen.some((s) => s.deep && s.k > 0.98)) r.spared++;
    }
    if (r.unmarked || r.early || r.spared || !r.hits) bad.push(name);
  }
  return ok(!bad.length, { bad, ...out });
});

fbStory('stands-over-you-in-the-duel', 'In the first two parts it is `look big` times its own size, from the walk in to the last of them, and in a second fight too: across the Well from the jelly it stands taller on the screen than the jelly does, what is hit is its bell and the legs under it, down to what lies on the floor, and a plain jump is high enough to stomp it. Among the pale ones it is their size, and once its reflection stands it is its own.', () => {
  const out = {}, { player, APT } = G(), big = SK().look.big, V = player.position.constructor, seen = (p, h) => { const a = new V().copy(p).project(APT.camera), b = new V().copy(p).setY(p.y + h).project(APT.camera); return b.y - a.y; };
  let B = null, fine = big > 1; for (const go of ['first', 'second']) {
    B = bellFight(); const M = B.model; B.pick = () => 'rest'; B.goOn(); at(B, 0.42, 0.95); holdJelly(); step(120); const bell = M.points[0].p, top = bell.y + B.r - B.y0, wide = B.r / M.size;
    const o = out[go] = { big: r3(M.now.big), taller: r3(seen(B.at, top) / seen(player.position, M.unit0)), off: r3(bell.distanceTo(M.mid) / M.size), wide: r3(wide), brick: G().run.gadgets.near(new V(B.pos.x, B.y0 + 0.005, B.pos.z), 0.012).some((e) => e.proxy === B), bell: bell.distanceTo(B.pos) < B.r, stomp: r3(B.stompTop - B.y0) }; fine &&= abs(o.big - big) < 0.01 && o.taller > 1.2 && o.off < 0.2 && wide > 0.25 && wide < 0.3 && o.brick && o.bell && o.stomp < player.cfg.jumpHeight - 0.03;
  }
  B = bellFight({ part: 2 }); startBell('among', { B, part: 2 }); step(120); out.among = r3(B.model.size / B.model.unit0); B = bellFight({ part: 3 }); out.last = r3(B.model.want.big); return ok(fine && abs(out.among - 1) < 0.02 && out.last === 1, out);
});

fbStory('leaves-the-gap-in-the-rank-clear', 'It is wider than a place in the line, so it never walks next to the empty one, nor next to one the jelly\'s own holds open.', () => {
  const B = bellFight({ part: 2 }), next = [], places = []; for (let i = 0; i < 12; i++) { for (const s of B.selves.list) s.to = s.side = 0; if (i % 2) B.sideWith(B.up[i], 1); startBell('rank', { B, part: 2, x: sin(i) * 0.9, z: cos(i) * 0.9 }); step(2); const { places: p, gap } = B.A, own = p.findIndex((q) => q?.boss); places.push(own); if (own < 0 || abs(own - gap) < 2 || p[own - 1]?.holds || p[own + 1]?.holds) next.push(i); }
  return ok(!next.length, { next, places });
});

fbStory('mirrors-you', 'Between two attacks it is the jelly in a mirror: across the Well from it, on the move when it moves, still when it is still, and off the ground when it is.', () => {
  const B = bellFight(), P = at(B, 1.0, 0.2); B.pick = () => 'rest'; B.goOn(); const { player } = G(); player.update = () => {}; step(90); const out = { across: r3(hypot(B.at.x + P.x, B.at.z + P.z)) }, was = B.at.clone(); step(40); out.still = r3(B.at.distanceTo(was));
  let far = 0; step(120, (i) => { const a = 0.2 + i * 0.006; P.set(sin(a + 1.2) * 1.0, B.y0, cos(a + 1.2) * 1.0); if (i > 40) far = max(far, hypot(B.at.x + P.x, B.at.z + P.z)); }); out.behind = r3(far); P.y = B.y0 + 0.15; step(20); out.up = r3(B.at.y - B.y0); P.y = B.y0; step(30); out.down = r3(B.at.y - B.y0); delete player.update;
  return ok(out.across < 0.05 && out.still < 0.01 && out.behind < 0.2 && out.up > 0.12 && out.down < 0.005, out);
});

fbStory('stalks-you-while-its-arms-work', 'While its arms do the work, in the Volley and in the Grasp, it does not stand still: it goes round the jelly, off from one that is too near, and is never off the flat.', () => {
  const out = {}; for (const name of ['volley', 'grasp']) { const B = bellFight(), P = G().player.position, S = SK().rest, o = out[name] = {}; for (const [how, z, d] of [['far', 0.9, 0.7], ['near', 0.2, 0.15], ['edge', 0.3, 1.88]]) { startBell(name, { B, z, d }); const was = B.at.clone(); let went = 0, most = 0; step(66, () => { went += hypot(B.at.x - was.x, B.at.z - was.z); was.copy(B.at); most = max(most, hypot(B.at.x, B.at.z)); }); o[how] = { went: r3(went), off: r3(hypot(B.at.x - P.x, B.at.z - P.z)), most: r3(most) }; o.ok = (o.ok ?? true) && went > S.stalks * 0.6 && o[how].off > S.keeps * 0.85 && most <= ARENA + 1e-6; } }
  return ok(out.volley.ok && out.grasp.ok, out);
});

fbStory('keeps-coming', 'It gives no peace: over 40 seconds of its own choosing (80 where its dice weigh most), with the jelly on the move, at least so many blows a minute come down in the duel, among the pale ones, as the bell first stands and as it is nearly beaten, where most is asked of it.', () => {
  const out = {}, least = { duel: 56, crowd: 90, bell: 100, wild: 125 }; for (const [name, part, bar] of [['duel', 1, 0.5], ['crowd', 2, 0.5], ['bell', 3, 0.97], ['wild', 3, 0.03]]) {
    const B = bellFight({ part }), P = at(B, 0, 0.9), log = record('coast_sound'), { strike, shoot, fall, spokes, hurls } = B, beats = new Set(), secs = name === 'duel' || name === 'wild' ? 80 : 40; let n = 0, shot = -1, a = 0; G().player.update = () => {}; B.howls = 2;
    B.strike = function (kind, x, z, more) { if (!['hand', 'fling'].includes(kind) && !more.mate) n++; return strike.call(this, kind, x, z, more); }; B.shoot = function (...q) { if (this.t !== shot) n++; shot = this.t; return shoot.apply(this, q); }; B.fall = function (...q) { n++; return fall.apply(this, q); }; B.spokes = function (...q) { n++; return spokes.apply(this, q); }; const { send } = B.waves; B.waves.send = function (...q) { if (B.state === 'longwave' && q[2] === B.A.yaw) n++; return send.apply(this, q); }; B.hurls = function (q, ...more) { n++; beats.add(q); return hurls.call(this, q, ...more); };
    B.goOn(); step(60 * secs, () => { B.hp = B.maxHp * barAt(B, part, bar); if (B.state === 'among' && B.A.mixed && B.st > 6) B.damage(1); a += 0.42 / 0.9 / 60; P.set(sin(a) * 0.9, B.y0, cos(a) * 0.9); }); n += log.filter((e) => ['toll', 'wave', 'march', 'jaws'].includes(e.kind.slice(8)) || (e.kind === 'farbell-leap') || (e.kind === 'farbell-drop' && e.size === 1)).length - [...beats].filter((q) => q.said).length; delete G().player.update; out[name] = n * 60 / secs;
  }
  return ok(Object.entries(least).every(([k, v]) => out[k] >= v), out);
});

fbStory('meets-you-over-the-light', 'Jump over the Well and it jumps too. They meet over the light; it drops, and lies Stunned for 2 s, where every hit does more. It works only off the ground, and not again at once.', () => {
  const B = bellFight(), out = {}; B.pick = () => 'rest'; at(B, 0, 0.8); holdJelly(); B.goOn(); step(40); at(B, 0.05, 0.1); holdJelly(); step(30); out.walking = B.state; const P = at(B, 0.05, 0.1, 0.14); step(3); out.jumping = B.state; let near = 9, open = 0; const met = record('coast_farbell_met');
  through(B, 60 * 5, () => { near = min(near, B.at.distanceTo(P)); open += B.open / 60; if (B.open && !out.more) { const hp = B.hp; B.damage(10); out.more = r3((hp - B.hp) / 10); } }); out.near = r3(near); out.open = r3(open); out.met = met.length; step(20); out.again = B.state;
  return ok(out.walking === 'rest' && out.jumping === 'meet' && near < 0.045 + 0.075 * SK().look.big && abs(open - SK().meet.stun) < 0.15 && out.more > 1.4 && out.met === 1 && out.again === 'rest', out);
});

// what the arms are at the moment: how many, how much of them, and where each point of them is
const ARM = (B) => B.arms.all.filter((a) => a.on && a.out > 0);

fbStory('arms-cost-little', 'With all six of its great arms out, they, what the floor shows of them, the water they break and its drops are 4 draws and at most 9,000 triangles.', () => {
  const B = startBell('drop'); step(60 * 3, () => B.A.w); step(24); const { APT, gfx } = G(), of = (m) => (m.visible ? m.geometry.index.count / 3 * m.geometry.instanceCount : 0), all = B.arms.holder.children; gfx.render(); const bad = APT.renderer.info.programs.filter((p) => p.diagnostics && !p.diagnostics.runnable).map((p) => p.name), out = { arms: ARM(B).length, draws: all.length, now: all.reduce((n, m) => n + of(m), 0), six: (all[0].geometry.index.count + all[1].geometry.index.count) * 2, bad };
  return ok(out.arms >= 5 && out.draws === 4 && out.now <= 9000 && out.six <= 5500 && !bad.length, out);
});

fbStory('arms-stay-out-of-the-floor', 'An arm comes through the floor at one place and nowhere else, whatever it does; its root stands where its water broke, and no part of it is longer than it is.', () => {
  const out = {}, bad = []; for (const name of ['lash', 'skip', 'drop', 'grasp', 'volley']) { let low = 9, off = 0, torn = 0, seen = 0; const B = startBell(name); through(B, 60 * 9, () => { for (const a of ARM(B)) { if (a.back) continue; seen++; let up = false; for (let j = 1; j < a.x.length; j++) { const d = hypot(a.x[j] - a.x[j - 1], a.y[j] - a.y[j - 1], a.z[j] - a.z[j - 1]); torn = max(torn, d / (a.long / 15)); if (a.y[j] > B.y0 && a.y[j - 1] <= B.y0) off = max(off, up ? 9 : hypot(a.x[j] - a.at.x, a.z[j] - a.at.z)); if (a.y[j] > B.y0 + 0.02) up = true; if (up && j > 3) low = min(low, a.y[j] - B.y0); } } }); out[name] = { seen, low: r3(low), off: r3(off), torn: r3(torn) }; if (!seen || low < 0 || off > 0.1 || torn > 1.35) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

fbStory('arms-move-alike-at-any-frame-rate', 'An arm comes up, rears back and strikes across the same way at 24, 30 and 60 frames a second: the end of it is where it would be.', () => {
  const B = bellFight(), A = B.arms, run = (hz) => { A.clear(); const a = A.take(0, 0, 1), tips = []; a.t = 0; a.breaks(); for (let i = 1; i <= hz * 1.5; i++) { const t = i / hz; a.quick = t > 0.501 ? 46 : 24; a.pose(t > 0.501 ? 1.2 : -1.2, t > 0.501 ? 0.34 : 1.4, t > 0.501 ? -0.1 : 2, t > 0.501 ? -0.12 : 0.8); A.update(1 / hz, null); for (const k of [1 / 6, 1 / 3, 0.5, 2 / 3, 5 / 6, 1.5]) if (abs(t - k) < 1e-6) tips.push([a.x[15], a.y[15], a.z[15]]); } A.clear(); return tips; };
  const [p, q, r] = [60, 30, 24].map(run), apart = (m, n) => (m.length === n.length ? max(...m.map((v, i) => hypot(v[0] - n[i][0], v[1] - n[i][1], v[2] - n[i][2]))) : 99), out = { n: p.length, at30: r3(apart(p, q)), at24: r3(apart(p, r)) }; return ok(out.n === 6 && out.at30 < 0.05 && out.at24 < 0.06, out);
});

// On a Bad Night only: Two of You (src/farbell-two.js)
fbStory('two-of-you-warns', 'Two of You, the attack it has on a Bad Night only, shows its Warnings the same way, and the other you needs no new shader.', () => { const r = checkAttack('farbell', 'two', NIGHT_ATTACKS.farbell.two); return ok(r.shown && r.filling && r.gone && r.newShaders === 0, r); });

fbStory('makes-two-of-you', 'Two of You (a Bad Night only): it kneels to the side, and another you climbs out across from you and does what you do, turned round the middle. Ten blows come, each on a beat or half beat, as shown, and hardly less so when it is stunned over and over: the first two only over there, the rest on both of you; and whichever of you stands in a mark is hit. It starts well across from you wherever you are, and neither of you can leave the flat. What lands over there hurts here and throws you the other way. Then it lies spent, and the other you is gone. So it is too when its bar empties in the middle of it.', () => {
  const out = {}, bad = [], { player } = G();
  for (const [name, part, stuns, z] of [['one', 1, 0, 0.9], ['two', 2, 0, 0.9], ['stunned', 1, 1, 0.9], ['middle', 1, 0, 0.05], ['edge', 1, 0, 1.85]]) {
    const B = startTwo({ part, z }), S = B.skill('two'), { run } = G(), P = player.position, log = record('damage_taken'), r = out[name] = { here: 0, there: 0, offs: 0, off: 0, place: 0, aside: 0, open: 0, out: 0, across: 9 }, seen = new Set(); stub(run, 'song', null); const id = G().enemies.list.find((e) => e.proxy === B).id; let f = 0;
    for (const s of B.mine) s.to = 0;
    step(60 * 30, () => {
      if (B.state !== 'two') return true; const O = B.A.mid, D = B.double; f++; if (stuns && f % 80 === 0) bus.emit('status_applied', { targetId: id, status: 'stun', duration: 1 }); if (D.up > 0) { if (r.across > 8) r.across = hypot(D.pos.x - P.x, D.pos.z - P.z); r.out = max(r.out, hypot(D.pos.x, D.pos.z)); } if (D.up > 0) r.place = max(r.place, hypot(D.pos.x + P.x - 2 * O.x, D.pos.z + P.z - 2 * O.z)); if (B.brakes) r.open += 1 / 60;
      for (const q of B.strikes) { if (!seen.has(q)) { seen.add(q); const k = q.kind === 'slap' ? q.reach / 2 : 0, x = q.x + sin(q.yaw) * k, z = q.z + cos(q.yaw) * k; r[hypot(D.pos.x - x, D.pos.z - z) < hypot(P.x - x, P.z - z) ? 'there' : 'here']++; } if (q.t >= q.T && !q.told) { q.told = true; const at = run.beat * 2; r.offs++; r.off += abs(at - Math.round(at)) / 2 * 60 / B.enemies.bpm; } }
      r.aside = hypot(B.at.x - O.x, B.at.z - O.z);
    });
    r.off /= r.offs; r.hits = hits(log, 'two').length; step(40); r.gone = B.double.up; for (const k in r) r[k] = r3(r[k]);
    if (!(r.there === S.times && r.here === S.times - S.easy && r.off < (stuns ? 0.08 : 0.035) && r.place < 0.01 && r.across > S.apart - 0.02 && r.out < 1.87 && r.aside > 0.7 && r.open > 2 && r.hits >= S.times - 1 && r.gone === 0)) bad.push(name);
  }
  const B = startTwo({ part: 1 }); step(60 * 5); const up = B.double.up; B.hp = B.left(1) * B.maxHp + 1; B.damage(50); step(50); out.cut = { up, state: B.state, gone: B.double.up, strikes: B.strikes.length, warn: B.warn.length }; if (up !== 1 || B.state !== 'call' || B.double.up || B.strikes.length || B.warn.length) bad.push('cut');
  return ok(!bad.length, { bad, ...out });
});

fbStory('two-of-you-can-be-dodged', 'In Two of You a jelly that never moves is hit nearly every time, and one that only hops, runs, rolls the stick round, circles the other or sways every second or so at least three times. One with +30% Move speed that sees each blow 0.25 s late, and goes by the shortest way to where neither of the two is, is never hit, wherever it starts, in either part.', () => {
  const S = CONTENT.bosses.farbell.badNight.two, out = {}, bad = [];
  const blind = { runs: (P, l) => swim(P.z / l - P.x / l * 0.3 * (l - 0.7), -P.x / l - P.z / l * 0.3 * (l - 0.7)), rolls: (P, l, t) => swim(sin(2.5 * t), cos(2.5 * t)), quick: (P, l, t) => swim(sin(4 * t), cos(4 * t)), sways: (P, l, t) => swim(sin(3 * t) > 0 ? 1 : -1, 0), hops: () => { swim(0, 0); if (G().player.grounded) G().input.jumpQueued = true; },
    circles: (P, l, t, O = P) => { const x = P.x - O.x, z = P.z - O.z, d = hypot(x, z) || 1; swim(z / d - x / d * 6 * (d - 0.3), -x / d - z / d * 6 * (d - 0.3)); } };
  const fight = (how, at) => {
    const B = startTwo(at), { player } = G(), P = player.position, log = record('damage_taken'); let t = 0; delete player.update; stub(player.cfg, 'walkSpeed', player.cfg.walkSpeed * 1.3); for (const s of B.mine) s.to = 0;
    step(60 * 30, () => { if (B.state !== 'two') return true; t += 1 / 60; if (how === 'knows') twoKnows(B); else if (blind[how]) blind[how](P, hypot(P.x, P.z) || 1, t, B.A.mid); else swim(0, 0); }); swim(0, 0); return hits(log, 'two').length;
  };
  out.still = fight('still', {}); if (out.still < S.times - 2) bad.push('still'); for (const how in blind) { out[how] = fight(how, {}); if (out[how] < 3) bad.push(how); }
  for (const part of [1, 2]) for (const [x, z] of [[0, 0.9], [0.5, -0.2], [-1.2, 0.9], [0.2, 0.1], [1.7, 0]]) { const n = fight('knows', { part, x, z }); out[`knows ${part} ${x} ${z}`] = n; if (n) bad.push(`knows ${part} ${x} ${z}`); }
  return ok(!bad.length, { bad, ...out });
});

fbStory('grasp-goes-where-you-go', 'Arms come up one after another where the jelly is heading, each in its own small circle, and shut. One that stands still is hit by each, one that turns aside by none; and the last stays standing a while, to be gone round.', () => {
  const B = startBell('grasp'), log = record('damage_taken'), ways = new Set(); through(B, 60 * 8, () => { for (const q of B.strikes) ways.add(q); }); const stood = hits(log, 'grasp').length, last = B.arms.all.find((a) => a.solid > 0), P = G().player.position; let near = 9; if (last) { delete G().player.update; tp(last.at.x + 0.12, B.y0 + 0.01, last.at.z); step(20, () => { P.x -= 0.01; }); step(3); near = hypot(P.x - last.at.x, P.z - last.at.z); } const rooted = last?.long; step(60 * 9); const gone = !last?.solid;
  const C = startBell('grasp'), log2 = record('damage_taken'), P2 = G().player.position; let a = 0; through(C, 60 * 8, () => { a += 0.011; P2.set(sin(a) * 0.95, C.y0, cos(a) * 0.95); }); const moved = hits(log2, 'grasp').length;
  return ok(ways.size === SK().grasp.count && stood >= 2 && !moved && !!rooted && near > 0.06 && gone, { arms: ways.size, stood, moved, near: r3(near), gone });
});

fbStory('skip-ends-in-a-slap', 'Where the Skip stops, an arm comes up beside it and falls along a strip toward the jelly: one that stays where it was is hit, and one on the strip; beside it, none.', () => {
  const run = (off) => { const B = startBell('skip'), log = record('damage_taken'); step(60 * 5, () => B.strikes.find((q) => q.kind === 'slap')); const q = B.strikes.find((s) => s.kind === 'slap'); if (!q) return null; log.length = 0; const c = cos(q.yaw), s = sin(q.yaw); if (off !== null) at(B, q.x + s * 0.45 + c * off, q.z + c * 0.45 - s * off); holdJelly(); through(B); return hits(log, 'skip').length; }, out = { stays: run(null), on: run(0), beside: run(0.2) };
  return ok(out.stays === 1 && out.on === 1 && out.beside === 0, out);
});

fbStory('the-second-part-does-more', 'Once the others stand up the Skip is four dashes and one slap at the end of them, the Drop comes down twice and its ring runs over the whole flat, the Volley is four arms and two fans, the second between the Shots of the first, and three arms stand about at the edge.', () => {
  const S = SK(), B = bellFight({ part: 2 }), out = {}, count = (name, each) => { const went = []; const go = B.go; B.go = function (s) { went.push(s); return go.call(B, s); }; startBell(name, { B }); step(60 * 14, () => { each?.(); return B.state === 'wait'; }); delete B.go; return went.filter((s) => s === name).length; };
  const slaps = new Set(); out.skips = count('skip', () => { for (const q of B.strikes) if (q.kind === 'slap') slaps.add(q); }); out.slaps = slaps.size; let far = 0; const { wave } = B; B.wave = function (x, z, from, to, ...q) { far = max(far, to); return wave.call(B, x, z, from, to, ...q); }; holdJelly(); out.drops = count('drop', () => { if (B.A.w) at(B, 0, B.A.w.z > 0 ? -1.2 : 1.2); }); delete B.wave; out.far = far;
  const flings = new Set(); let shots = 0; const { shoot } = B; B.shoot = function (...q) { shots++; return shoot.apply(B, q); }; count('volley', () => { for (const q of B.strikes) if (q.kind === 'fling') flings.add(q); }); delete B.shoot; out.flings = flings.size; out.shots = shots; let idle = 0; at(B, 0, 1); step(60 * 9, () => { idle = max(idle, B.arms.all.filter((a) => a.on && a.idle && !a.going).length); }); out.idle = idle;
  return ok(out.skips === S.skip.more && out.slaps === 1 && out.drops === 2 && out.far >= 2 * ARENA - 0.4 && out.flings === S.volley.moreArms && out.shots === S.volley.moreArms + S.volley.more * S.volley.fans - 1 && out.idle === S.arms.crowd, out);
});

fbStory('lash-after-a-drop-has-its-arms', 'A Lash that comes straight after a Drop has all four of its arms, though the five that shut round the circle are still going down: each is up as its Warning is full, and the jelly before it is hit three times.', () => {
  const B = startBell('drop'), log = record('damage_taken'), known = new Set(), up = []; B.reach = () => 0; const wait = B.next; B.next = () => { B.next = wait; log.length = 0; B.at.set(0, B.y0, 0); at(B, 0, 0.5); holdJelly(); B.go('lash'); }; step(60 * 9, () => { for (const q of B.strikes) if (q.kind === 'sweep' && q.t >= q.T && !known.has(q)) { known.add(q); up.push(r3(q.arm.up ? q.arm.out : 0)); } return B.state === 'wait'; });
  const out = { up, hits: hits(log, 'lash').length }; return ok(up.length === 4 && min(...up) > 0.5 && out.hits === 3, out);
});

fbStory('a-mark-can-be-walked-out-of', 'A jelly that stands still when the Skip and the Drop show, and sees them 0.25 s later, walks out of each, wherever it stood: at its own plain speed in the first part, with +30% Move speed in the second, where they come in rows: there one row in six may catch it once.', () => {
  const out = {}, bad = []; for (const part of [1, 2]) { const B = bellFight({ part }); if (part > 1) swift(B); for (const name of ['skip', 'drop']) { const r = out[name + part] = caught(B, name, [0.45, 1.2], 6); if (r.hit.length > (part > 1 ? 2 : 0)) bad.push(name + part); } } return ok(!bad.length, { bad, ...out });
});

fbStory('one-attack-calls-the-next', 'In the first part some of its attacks come in pairs that belong together, with no rest between: a breath first, then the Skip that ends in a Lash, the Lash that a grasp follows. Up to three in a row, and never the same twice running.', () => {
  const B = bellFight(), seen = [], heard = record('coast_sound'), { go } = B; at(B, 0, 0.9); B.call = () => {}; B.go = function (s) { seen.push(s); return go.call(B, s); }; B.goOn(); let n = 0; step(60 * 70, () => { B.hp = B.maxHp; if (++n % 90 === 0) at(B, sin(n) * 0.9, cos(n) * 0.9); });
  const out = { attacks: 0, pairs: 0, twice: 0, long: 0 }; let last = null, run = 0; for (const s of seen) { if (s === 'rest' || s === 'meet') { run = 0; continue; } out.attacks++; if (run) out.pairs++; if (s === last) out.twice++; last = s; out.long = max(out.long, ++run); } out.breaths = heard.filter((h) => h.kind === 'farbell-rage').length;
  return ok(out.attacks >= 8 && out.pairs > 1 && !out.twice && out.breaths > 0 && out.long <= 3, out);
});

fbStory('throws-what-you-throw', "Its Shots take after the jelly's own Element: a Fire Jelly's bite on, an Ice Jelly's slow it down, and anyone else's only hit.", () => {
  const out = {}; for (const type of ['normal', 'fire', 'ice']) { const B = startBell('volley'), log = record('damage_taken'), chill = record('status_applied'); B.throws = type; through(B); step(150); out[type] = { shots: hits(log, 'volley').length, burns: hits(log, 'burn').length, slow: chill.filter((s) => s.status === 'slow' && s.targetId === PLAYER).length }; }
  return ok(out.normal.shots === 3 && !out.normal.burns && !out.normal.slow && out.fire.burns >= 3 && !out.fire.slow && out.ice.slow === 3 && !out.ice.burns, out);
});

fbStory('comes-down-on-its-reflection', 'It goes straight up out of sight, where nothing can hit it, and what the wet sand holds of it grows under the jelly till it lands there. Then a ring runs out: hop it.', () => {
  const B = startBell('drop'), log = record('damage_taken'), P = G().player.position; let high = 0, away = 0, small = 9, big = 0, w = null; through(B, 60 * 6, () => { high = max(high, B.at.y - B.y0); away = max(away, +B.away); if (B.A.w && B.warn.includes(B.A.w)) { w = B.A.w; small = min(small, B.model.likeness.size); big = max(big, B.model.likeness.size); } });
  const stood = hits(log, 'drop').length, off = w && hypot(w.x - P.x, w.z - P.z); const C = startBell('drop'), log2 = record('damage_taken'); step(60 * 4, () => C.A.w); const l = C.A.w; at(C, l.x + 0.42, l.z); holdJelly(); through(C); const beside = hits(log2).map((d) => d.from); const D = startBell('drop'), log3 = record('damage_taken'); step(60 * 4, () => D.A.w); at(D, D.A.w.x + 0.42, D.A.w.z, 0.1); holdJelly(); through(D);
  return ok(high > 2 && away && small < 2.5 && big > 3.2 && off < 0.1 && stood === 1 && beside.join() === 'farbell-drop-ring' && !hits(log3).length, { high: r3(high), small: r3(small), big: r3(big), off: r3(off), stood, beside, hopped: hits(log3).length });
});

fbStory('lash-is-jumped', 'A great arm three times, from the left, from the right, and one from each side; in the second part from the left and the right once more before that. A jelly in front of it is hit by each; one that hops as they come by, or is out of their reach, by none.', () => {
  const run = (d, up, part = 1) => { const B = startBell('lash', { z: d, d: 0, part }), log = record('damage_taken'); B.reach = () => 0; at(B, 0, d, up); holdJelly(); through(B); return hits(log, 'lash').length; }, out = { near: run(0.5, 0), over: run(0.5, 0.14), out: run(1.3, 0), second: run(0.5, 0, 2) };
  return ok(out.near === SK().lash.count && !out.over && !out.out && out.second === SK().lash.more, out);
});

fbStory('the-others-choose', 'When its first bar is empty the pale ones stand up. Those the run left whole come to the jelly, those it used up or broke go to the Boss; with no record nobody has chosen yet. One that stands with the jelly takes a hit for it, once.', () => {
  const out = {}; let B = bellFight(); B.goOn(); B.damage(B.maxHp * 0.6); out.state = B.state; out.hp = r3(B.hp / B.maxHp); const hp = B.hp; B.damage(50); out.safe = B.hp === hp; step(60 * 8, () => B.part === 2); step(5); out.up = B.up.length; out.none = [B.mine.length, B.its.length];
  B = bellFight(); B.record = ['whole', 'broken', 'used']; B.crowd(); B.pick = () => 'rest'; B.goOn(); B.damage(B.maxHp * 0.4); step(60 * 8, () => B.part === 2); step(40); out.kept = [B.mine.length, B.its.length]; const log = record('damage_taken'), P = G().player.position; B.struck(8, P.clone().setX(P.x + 0.2), 1, 'skip'); out.first = hits(log).length; step(60); B.struck(8, P.clone().setX(P.x + 0.2), 1, 'skip'); out.second = hits(log).length;
  return ok(out.state === 'call' && out.hp > 0.6 && out.safe && out.up === 14 && out.none.join() === '0,0' && out.kept.join() === '1,2' && !out.first && out.second === 1, out);
});

fbStory('the-others-are-your-dead', "The crowd is the player's own dead, as many as there are, spread among those that are nobody's, each in its own colours. While one has a side they give way: the light in it says whose it is. When it is over and they go free, their colours come up whole. For someone who never died they are as they always were.", () => {
  const list = (n) => Array.from({ length: n }, (_, i) => ['normal', i % 2 ? '#ff2020' : '#2060ff', '#ffe020']), out = {}, row = (B, s) => { const S = B.selves, o = S.order.indexOf(s.i); return [S.rows[6].getW(o), S.rows[7].getW(o)].map(r3); };
  for (const n of [14, 5, 0]) withDead(list(n), () => {
    const B = bellFight({ part: 2 }), L = B.selves.list, mine = L.filter((s) => s.own), r = out[n] = { mine: mine.length, reds: mine.filter((s) => s.own.skin.r > s.own.skin.b).length, free: L.every((s) => row(B, s).join() === (s.own ? '1,0' : '0,0')) };
    B.pick = () => 'rest'; B.sideWith(L[0], 1); B.sideWith(L[5], -1); step(60 * 4); r.sides = [L[0], L[5]].map((s) => [r3(s.side), ...row(B, s)].join(' ')); r.fits = [L[0], L[5]].every((s) => row(B, s)[0] < 0.05 && !row(B, s)[1]);
  });
  return ok(out[14].mine === 14 && out[5].mine === 5 && out[5].reds === 2 && !out[0].mine && [14, 5, 0].every((n) => out[n].free && out[n].fits), out);
});

fbStory('reads-how-the-run-left-them', "It reads how the Bosses before it left the ones they held: all whole, all broken, a run's worth, or no word at all. The whole ones go to the jelly, a few at most, the rest to it, and the second part plays with each.", () => {
  const out = {}, bad = []; { fresh({ bubbles: false, lash: false, elites: false, hurt: false }); const { run } = G(); run.selves = ['whole', 'broken']; run.t = run.duration - 0.001; step(60 * 14, () => run.phase === 'boss' && run.boss); if (run.boss.record.join() !== 'whole,broken') bad.push('the run told it'); }
  for (const [name, record, its] of [['whole', Array(14).fill('whole'), 0], ['broken', Array(14).fill('broken'), 14], ['run', ['used', 'broken', 'whole', 'whole', 'whole', 'whole', 'whole', 'broken', 'whole'], 3], ['none', [], 0]]) {
    const B = bellFight(); B.record = record; B.crowd(); B.pick = () => 'rest'; B.go('call'); step(60 * 12, () => B.part === 2 && B.state === 'wait'); step(30); const most = min(SK().call.most, record.filter((r) => r === 'whole').length), r = out[name] = { up: B.up.length, mine: B.mine.length, its: B.its.length };
    for (const a of ['rank', 'among']) { B.go(a); step(60 * 20, () => B.state !== a); r[a] = B.state; }
    if (r.up !== 14 || r.mine !== most || r.its !== its || r.rank === 'rank' || r.among === 'among') bad.push(name);
  }
  return ok(!bad.length, { bad, ...out });
});

fbStory('rank-has-a-gap', 'The line comes across the whole flat with one place empty: only there does it go by. Then it comes back, and another place is empty. They leave the ground when the jelly does, so there is no way over. Those of the crowd who stood beside that place see it come through and go over to it, and one of them then holds a second place open.', () => {
  const gaps = {}, place = (B, i) => { const A = B.A, gap = 2 * (ARENA + 0.12) / A.places.length, x = (i - (A.places.length - 1) / 2) * gap; return [A.side.x * x, A.side.z * x]; }, run = (where, up = 0) => { const B = startBell('rank'), log = record('damage_taken'); step(3); const i = where === 'gap' ? B.A.gap : B.A.gap + (B.A.gap > 6 ? -2 : 2); at(B, ...place(B, i), up); holdJelly(); let pass = 0; const beside = [B.A.gap - 1, B.A.gap + 1].filter((q) => B.A.places[q]?.s).length; const G_ = [B.A.gap]; through(B, 60 * 24, () => { if (B.state !== 'rank' || B.A.pass === pass) return; pass = B.A.pass; if (pass < B.A.last) { G_.push(B.A.gap); if (where === 'gap') { at(B, ...place(B, B.A.gap), up); holdJelly(); } } }); (gaps[where] ||= []).push(G_); step(30); return { hits: hits(log, 'rank').length, mine: B.mine.length, beside, B }; };
  const gap = run('gap'), line = run('line'), over = run('line', 0.16); const B = gap.B, out = { gap: [gap.hits, gap.mine, gap.beside], line: line.hits, over: over.hits, gaps };
  const C = startBell('rank'); C.A = {}; C.sideWith(C.selves.list[3], 1); step(30); C.go('rank'); step(3); out.holds = C.A.places.filter((q) => q?.holds).length; return ok(B && !gap.hits && gap.mine > 0 && Object.values(gaps).flat().every((g) => g.length === SK().rank.passes && g.every((v, i) => !i || [2, 3].includes(abs(v - g[i - 1])))) && line.hits && over.hits && out.holds === 1, out);
});

fbStory('rank-comes-back-for-you', 'Whoever goes to the empty place as it shows, 0.25 s after, with +30% Move speed, comes through the line each time it crosses: the first time, back, and with half of the bar gone once more. The Farbell never walks next to the place that is empty.', () => {
  const out = {}, B = swift(bellFight({ part: 2 })); let near = 0, most = 0; for (const [name, bar] of [['full', 0.9], ['late', 0.3]]) { B.hp = B.maxHp * barAt(B, 2, bar); const log = record('damage_taken'), o = out[name] = { runs: 0, hit: [] };
    for (const d of [0.5, 1.5]) for (let i = 0; i < 6; i++) { const a = 0.3 + i / 6 * 2 * PI; for (const s of B.selves.list) s.to = s.side = 0; startBell('rank', { B, x: sin(a) * d, z: cos(a) * d }); log.length = 0; let passes = 0; const go = walker(B); through(B, 60 * 24, () => { go(); if (B.state !== 'rank') return; passes = B.A.last; const own = B.A.places.findIndex((q) => q?.boss); if (abs(own - B.A.gap) < 2) near++; }); o.passes = passes; o.runs++; most = max(most, passes); if (hits(log, 'rank').length) o.hit.push([d, i].join(':')); } }
  G().input.keys = new Set(); const S = SK().rank; return ok(!near && out.full.passes === S.passes && out.late.passes === S.passes + 1 && !out.full.hit.length && !out.late.hit.length, { near, ...out });
});

fbStory('rush-is-a-beat-each', "They hurl themselves across the flat, each down a lane that shows first: one alone, then one a beat of the song, then two a beat, then after a breath a star of them at once, and the same star turned half a step, and again. Every one of them goes on the beat, or half way between two. One that stands with the jelly takes no part, and none is left lying about after.", () => {
  const B = startBell('rush'), S = SK().rush, E = B.enemies, went = [], off = [], sees = [], mineAt = []; B.sideWith(B.selves.list[2], 1); B.sideWith(B.selves.list[9], 1); B.go('rush'); const known = new Set(), shown = new Map(); let lanes = 0;
  through(B, 60 * 20, () => { for (const r of B.runs) { if (!shown.has(r)) shown.set(r, B.st); if (r.s.to > 0) mineAt.push(r.s.i); if (r.gone && !known.has(r)) { known.add(r); lanes++; if (r.q.star === undefined || !went.some((w) => w.q === r.q)) { const b = ((E.beat % 1) + 1) % 1; off.push(min(b, abs(b - 0.5), 1 - b)); } went.push({ q: r.q, at: B.st, star: r.q.star }); sees.push(B.st - shown.get(r)); } } }); step(60 * 3);
  const singles = went.filter((w) => w.star === undefined), stars = Array.from({ length: S.stars }, (_, i) => went.filter((w) => w.star === i).length), left = B.selves.list.filter((s) => !s.out && (s.go || s.shoots || hypot(s.at.x, s.at.z) < ARENA)).length, Q = 60 / E.bpm, beats = [...new Set(singles.map((w) => w.at))], apart = beats.slice(2).map((t, i) => (t - beats[i + 1]) / Q);
  const out = { singles: [beats.length, singles.length], stars, lanes, off: r3(max(...off)), sees: r3(min(...sees)), apart: [r3(min(...apart)), r3(max(...apart))], mineAt, left, warn: B.warn.length }; return ok(beats.length === S.count + 1 && singles.length === S.count + S.pairs + 1 && stars.every((n) => n === S.lanes) && out.off < 0.12 && out.sees > S.sees * Q * 0.9 && out.apart[0] > 0.85 && out.apart[1] < 1.15 && !mineAt.length && !left && !out.warn, out);
});

fbStory('rush-hits-in-its-lane', 'A jelly that stands still is hit again and again; one with +30% Move speed that sees each lane 0.25 s after it shows and walks out of it comes through nearly all of it untouched, wherever it began: about one blow a rush.', () => {
  const B = swift(bellFight({ part: 2 })), stood = [], log = record('damage_taken'); for (const d of [0.5, 1.3]) { startBell('rush', { B, z: d }); log.length = 0; through(B, 60 * 20); stood.push(hits(log, 'rush').length); } const w = caughtOften(B, 'rush', [0.4, 1.0, 1.6], 10, 60 * 20); return ok(stood[0] + stood[1] >= 8 && w.hits <= w.runs * 1.4 && w.most <= 4, { stood, ...w });
});

fbStory('reflection-grows-as-it-is-hurt', 'What the wet sand shows of it is its true reflection till it is hurt. Then the giant shows under it, no smaller than the body over it, and grows as the first bar runs out: whole in the second part, and no shader is built for it on the way.', () => {
  const B = bellFight(), M = B.model, { APT, GAME } = G(), built = () => APT.renderer.info.programs.length, out = {}; at(B, 0.42, 0.95); holdJelly(); GAME.render(); const was = built();
  const look = (k) => { B.hp = B.maxHp * barAt(B, 1, k); step(180); GAME.render(); return { size: r3(M.likeness.size), great: M.meshes.great.visible, own: M.meshes.likeness.visible, wide: r3(M.great.K / M.size) }; };
  for (const k of [1, 0.9, 0.5, 0.05]) out[k] = look(k); const C = bellFight({ part: 2 }); step(180); out.second = r3(C.model.likeness.size); out.built = built() - was;
  return ok(abs(out[1].size - 1) < 0.01 && out[1].own && !out[1].great && [0.9, 0.5, 0.05].every((k) => out[k].great && !out[k].own && out[k].wide > 1) && out[0.9].wide < out[0.5].wide && out[0.5].wide < out[0.05].wide && out[0.05].wide > 3 && abs(out.second - SK().look.size) < 0.05 && !out.built, out);
});

fbStory('one-reflection-is-wrong', 'It steps back into the crowd and looks like one of them; only its reflection is still far too big. Hit it, and the crowd steps back and it lies Stunned. Hit one of the others till it breaks, and one more goes over to the Boss.', () => {
  const B = startBell('among'), out = {}, log = record('damage_taken'); step(60 * 3, () => B.marks); step(20); out.marks = B.marks.length; out.pale = r3(B.model.want.pale); out.size = r3(B.model.likeness.size); out.wrong = B.up.filter((s) => s.wrong > 0).length; const m = B.marks.find((q) => !q.immune); m.damage(B.maxHp); step(30); out.broke = [m.s.out, B.its.length, B.state]; step(60 * 5, () => hits(log, 'among').length > 1); out.shots = hits(log, 'among').length;
  B.damage(5); out.state = B.state; out.left = B.marks; let open = 0; through(B, 60 * 5, () => { open += B.open / 60; }); out.open = r3(open);
  return ok(out.marks === SK().among.most && out.pale === 1 && out.size > 6 && !out.wrong && out.broke[0] && out.broke[1] === 1 && out.shots > 0 && out.state === 'found' && !out.left && abs(open - SK().among.stun) < 0.15, out);
});

fbStory('strike-the-wrong-one-and-an-arm-answers', 'In the crowd, a hit on one that is not it brings an arm up beside that one to swipe at the jelly, with a Warning; not again at once.', () => {
  const B = startBell('among'), log = record('damage_taken'); step(60 * 3, () => B.marks); step(10); const m = B.marks.find((q) => !q.immune); m.damage(0.1); m.damage(0.1); const n = B.strikes.length, w = !!step(5, () => B.warn.some((q) => q.shape === 'wedge')); step(60 * 2); return ok(n === 1 && B.angered > 0 && log.length > 0, { n, w, hits: log.length });
});

fbStory('reflection-stands-up', 'When its second bar is empty the pale ones run down the Well, it goes after them, and the sea climbs out as a bell with the small one for a heart. Whatever of it is nearest can be hit; its heart, when that hangs low, for more.', () => {
  const B = bellFight({ part: 3 }), out = { standing: r3(B.S3.x), seen: B.sea.holder.visible, heart: r3(B.heart(B.core.clone()).y - B.y0) }; at(B, 0, 1.3); holdJelly(); step(20); out.near = r3(hypot(B.pos.x, B.pos.z - 1.3)); let hp = B.hp; B.damage(10); out.plain = r3((hp - B.hp) / 10); B.go('undertow'); step(60 * 2.2); out.low = r3(B.pos.y - B.y0); hp = B.hp; B.damage(10); out.onHeart = r3((hp - B.hp) / 10);
  return ok(abs(out.standing - 1) < 0.1 && out.seen && out.heart > 0.7 && out.near < 0.9 && out.plain === 1 && out.low < 0.45 && out.onHeart === 1.5, out);
});

fbStory('undertow-pulls', 'The film runs to the Well and takes the jelly along; under the bell it crushes, and arms come down where the jelly is going. One that swims round it, and out of each circle as it shows, stays out.', () => {
  const B = startBell('undertow', { z: 1.2 }), log = record('damage_taken'), { player, input, tpc } = G(), P = player.position; delete player.update; input.keys = new Set(); const from = hypot(P.x, P.z); let crushed = 0; through(B, 60 * 8, () => { crushed = hits(log).length; }); const out = { from: r3(from), to: r3(hypot(P.x, P.z)), crushed };
  const C = swift(startBell('undertow', { z: 1.2 })), log2 = record('damage_taken'); delete player.update; let least = 9; const go = dancer(C); through(C, 60 * 8, () => { go(); if (!input.keys.size) { tpc.yaw = atan2(P.x, P.z) + PI / 2; input.keys = new Set(['KeyW']); } least = min(least, hypot(P.x, P.z)); }); input.keys = new Set(); out.round = r3(least); out.hitRound = hits(log2).length; return ok(out.to < out.from - 0.4 && out.round > 0.4 && !out.hitRound, out);
});

fbStory('long-wave-leaves-one-side', 'The walls come down over everything but the side that stays dark; there the jelly is dry, and has only the wash to hop, two rings of it.', () => {
  const run = (off, up = 0) => { const B = startBell('longwave'), log = record('damage_taken'); step(3); const y = B.A.yaw + off; at(B, sin(y) * 1.2, cos(y) * 1.2, up); holdJelly(); through(B); step(60); return hits(log).map((d) => d.from.slice(8)); }, out = { dark: run(0), hopped: run(0, 0.1), side: run(1.6), behind: run(PI) };
  return ok(out.dark.join() === 'longwave-ring,longwave-ring' && !out.hopped.length && out.side[0] === 'longwave' && out.behind[0] === 'longwave', out);
});

fbStory('long-wave-can-be-reached', 'The side that stays dark is never the one the jelly stands before, and there is time to get there: a jelly with +30% Move speed sees it after 0.25 s and walks, round the middle where it must, from anywhere on the flat, as the last part begins and near its end.', () => {
  const B = swift(bellFight({ part: 3 })), out = {}; let near = 0; for (const [name, bar] of [['calm', 0.97], ['wild', 0.03]]) { B.hp = B.maxHp * barAt(B, 3, bar); out[name] = caught(B, 'longwave', [0.4, 1.0, 1.7], 6); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; startBell('longwave', { B, x: sin(a), z: cos(a) }); step(2); near += abs(turn(a - B.A.yaw)) < SK().longwave.safe * 0.5; } out.near = near; return ok(!out.calm.hit.length && !out.wild.hit.length && !near, out);
});

fbStory('drowned-can-be-walked-out-of', 'The lights it lets fall, twelve or on a Bad Night fourteen, are walked out of one circle after another: a jelly with +30% Move speed that only walks, and only once it has seen each circle for 0.25 s, is hit by about one of them in ten, and no more often at the height of its fury.', () => {
  const B = swift(bellFight({ part: 3 })), out = {}, plain = B.def; B.hp = B.maxHp * barAt(B, 3, 0.97); for (const [name, def] of [['plain', plain], ['night', withBadNight(plain)], ['late', plain]]) { B.def = def; if (name === 'late') B.hp = B.maxHp * barAt(B, 3, 0.02); out[name] = caughtOften(B, 'drowned', [0.6, 1.2], 8); }
  out.all = out.plain.hits + out.night.hits + out.late.hits;      // (of all 48 runs: 19 to 38 over 24 rolls, and 165 to 179 for a jelly with no Move speed of its own. The worst single run tells the two apart not at all: up to 5, and 3 to 6)
  return ok(out.all <= 48, out);
});

fbStory('each-part-has-its-own-bar', 'Four bars, one for each part. A hit never takes more than what is left of the bar it is on: that part is over there and then, the next bar fills while it changes and nothing hurts it, and the next part begins with a full one. The score and the run log go by all four together, and that only ever goes down.', () => {
  const B = bellFight(), bar = record('boss_health'), out = [], all = []; B.pick = () => 'rest'; at(B, 0, 0.9); holdJelly(); B.goOn(); step(30); let fine = true;
  for (const [n, to] of [[1, 'call'], [2, 'stands'], [3, 'swallow']]) {
    const full = bar.at(-1); B.damage((B.left(n - 1) - B.left(n)) * B.maxHp * 0.5 / B.soft); step(1); const half = bar.at(-1).hp, was = B.hp; B.damage(B.maxHp * 9); const o = { n, full: [r3(full.hp), full.bars.join('/'), full.cells], half: r3(half), state: B.state, hp: r3(B.hp / B.maxHp) }; step(3); o.low = [r3(bar.at(-1).hp), bar.at(-1).bars.join('/'), bar.at(-1).shieldText]; const hp = B.hp; B.damage(500); o.safe = B.hp === hp && hp < was; all.push(hp); step(60 * 8, () => B.part === n + 1); step(3); out.push(o);
    fine &&= full.hp === 1 && full.bars[0] === n && !full.cells && half > 0.4 && half < 0.6 && o.state === to && abs(B.left(n) - o.hp) < 0.002 && o.low[0] < 0.05 && o.low[1] === (n + 1) + '/4' && o.low[2] === 'CHANGING' && o.safe;
  }
  const last = bar.at(-1), marks = [...document.querySelectorAll('.boss .bars i')].map((e) => e.className).join(); return ok(fine && last.hp > 0.999 && last.cells === SK().bars.hits && marks === 'gone,gone,gone,now' && all[0] > all[1] && all[1] > all[2] && all[2] > 0, { out, last: [last.hp, last.bars, last.cells], marks });
});

fbStory('last-part-is-so-many-hits', 'Inside it, its last bar is a count of hits: each takes one piece, however hard it is, throws the jelly back to the wall, and leaves it shut till the jelly is there. A second hit in the same moment, a Burn, or one from as far off as the wall takes nothing. The last hit is the end of it, and the run is won.', () => {
  const B = bellFight({ part: 4 }), { run } = G(), P = G().player.position, n = SK().bars.hits, bar = record('boss_health'), out = { hits: 0, thrown: 9, two: 0, early: 0, far: 0, burn: 0, lost: 0 }, pieces = () => Math.round(B.bar * n); step(60 * 2, () => B.open_); out.first = [pieces(), bar.at(-1).cells];
  for (let i = 0; i < n && !B.dead; i++) {
    step(60 * 2, () => B.open_); const was = pieces(); B.damage(1e6); out.far += was - pieces(); tp(0, B.y0 + 0.01, 0.35); step(2); B.damage(50, '#fff', { dot: true }); out.burn += was - pieces(); B.damage(i % 2 ? 1 : 1e6); out.hits++; if (was - pieces() !== 1) out.lost++; step(1); if (B.dead) break;
    B.damage(1e6); out.two += was - 1 - pieces(); step(6); tp(0, B.y0 + 0.01, 0.35); B.damage(1e6); out.early += was - 1 - pieces(); step(60, () => !B.thrown); out.thrown = min(out.thrown, hypot(P.x, P.z));
  }
  out.dead = !!B.dead; out.state = B.state; out.hp = B.hp; out.thrown = r3(out.thrown); step(60 * (SK().ends.time + 11), () => run.phase === 'won'); out.won = run.phase;
  return ok(out.first.join() === [n, n].join() && out.hits === n && out.dead && out.state === 'ends' && !out.hp && !out.two && !out.early && !out.far && !out.burn && !out.lost && out.thrown > SK().inside.touch * 2 && out.won === 'won', out);
});


fbStory('closes-in-around-you', 'In there the walls come in with every hit and take the jelly along. Hands reach out of them: each is seen, with its lane on the floor, for most of a second before it goes through; in the lane it hits, beside it or over it it does not. The first soldier hangs in the middle, low enough to hit from the floor, and looks at the jelly. Nothing of it is left after.', () => {
  const out = {}, P = G().player.position, T = SK().inside, enter = (gone = 0) => { const B = bellFight({ part: 4 }); log = record('damage_taken'); B.hp = B.left(3) * B.maxHp * (1 - gone); step(60 * 2, () => B.open_); return B; }, away = (B) => abs(turn(B.model.face - atan2(P.x - B.model.at.x, P.z - B.model.at.z)));
  let log, B = enter(); step(30); out.wide = r3(B.inner.near); out.high = r3(B.core.y - B.y0); out.stares = r3(away(B)); const first = {}; step(60 * 6, () => { const I = B.inner; for (const h of I.hands) if (h.on && h.w && first.at === undefined) first.at = B.st; out.real = (out.real ?? true) && I.uniforms.uFrom.value.every((q) => Number.isFinite(q.x + q.y + q.z + q.w)); return hits(log, 'hand').length > 0; }); out.seen = r3(B.st - first.at); out.struck = hits(log, 'hand').length;
  B = enter(0.9); at(B, 0, 1.85); step(60 * 3); out.shut = r3(B.inner.near); out.held = r3(hypot(P.x, P.z)); beatBell(B); step(60 * 2); out.left = [B.warn.length, B.inner.mesh.visible, B.inner.reach.visible, B.inner.hands.some((h) => h.on), B.model.want.big];
  const one = (x, y) => { B = enter(); at(B, 0, 1.1); holdJelly(); const I = B.inner, h = I.hands[0]; step(60 * 5, () => h.on && h.t > h.seen - T.lock + 0.02); const d = hypot(h.way.x, h.way.z); at(B, P.x + h.way.z / d * x, P.z - h.way.x / d * x, P.y - B.y0 + y); holdJelly(); log.length = 0; step(60 * (T.lock + T.strikes + 0.1), () => { for (const q of I.hands) if (q !== h) q.on = false; return false; }); return hits(log, 'hand').length; };
  out.lane = one(0, 0); out.beside = one(T.width / 2 + 0.06, 0); out.over = one(0, T.tall + 0.06);
  return ok(out.real && out.wide > 2.5 && out.high < 0.25 && out.shut < 2 && out.held < out.shut - 0.15 && out.stares < 0.35 && out.seen > 0.9 && out.struck > 0 && !out.left.slice(0, 4).some(Boolean) && out.left[4] === 1 && out.lane === 1 && !out.beside && !out.over, out);
});

// how many pieces of its last bar are gone
const inside = (gone) => { const B = bellFight({ part: 4 }), n = SK().bars.hits; B.hp = B.left(3) * B.maxHp * (n - gone) / n; return B; };

fbStory('inside-keeps-the-beat', 'In there it never stops, and every blow of it lands on a beat of the song (a hit-stop may hold one up for a moment): rings and hands at first, then great arms all round, by themselves the first time, and by the end arms twice in a round, the second time where it was safe the first. More comes down the nearer it is to its end, no hit takes more than 14 Health, and nothing hurts a jelly that is being thrown back.', () => {
  const out = {}, bad = [], blows = []; for (const [name, gone, secs] of [['first', 0, 12], ['middle', 4, 16], ['last', 9, 12]]) {
    const B = inside(gone), o = out[name] = { n: 0, off: 0, kinds: {} }, log = record('damage_taken'), { say } = B; step(60 * 2, () => B.open_); holdJelly(); let arms = 9; const asked = []; for (const w of ['pulse', 'pounds', 'again', 'drip', 'hand']) B['in_' + w] = function (P, T, S) { asked.push({ w, at: B.st, land: B.st + T }); return Object.getPrototypeOf(B)['in_' + w].call(B, P, T, S); }; const land = (w) => { if (!['toll', 'slam', 'swing', 'light'].includes(w)) return; const b = B.enemies.beat; if (w === 'slam' && !B.fans.length && B.inner.hands.some((h) => h.on && h.hit)) return; o.off = max(o.off, abs(b - Math.round(b))); const k = w + Math.round(b); if (!o.kinds[k]) { o.kinds[k] = 1; o.n++; } };
    B.say = function (w, ...a) { land(w); return say.call(this, w, ...a); }; step(60 * secs, () => { const up = B.strikes.filter((q) => q.kind === 'pound' && q.t < q.T && q.t > q.T - 0.1); if (up.length) arms = min(arms, new Set(up.map((q) => q.arm)).size); }); delete B.say; o.a = r3(o.n / secs * 60); o.off = r3(o.off); o.arms = arms; o.alone = asked[0].w === 'pounds' && asked[1].at >= asked[0].land - 0.05; o.most = max(...log.filter((d) => d.source === 'boss').map((d) => d.amount)); o.hits = log.length; delete o.kinds; blows.push(o.a); if (o.off > 0.2 || !o.hits || o.most > 14) bad.push(name);
    if (!gone) { B.throwsBack(G().player.position); out.thrown = B.struck(5, B.core.clone(), 1, 'hand'); }
  }
  return ok(!bad.length && blows[0] < blows[1] && blows[1] < blows[2] && out.middle.alone && out.middle.arms === 6 && out.last.arms === 6 && out.thrown === false, { bad, ...out });
});

fbStory('inside-can-be-danced', 'A player who sees a mark 0.25 s after it shows, walks out of it, hops the rings and goes up to the heart whenever nothing is in the way gets through the whole of it at the jelly\'s own speed in under a minute, hit now and then; one who minds nothing is hit three times as often.', () => {
  const play = (react) => {
    const B = bellFight({ part: 4 }), { player, input, tpc } = G(), P = player.position, seen = new Map(), log = record('damage_taken'); let t = 0, wait = 0, took = 0, hit = 0;
    step(60 * 90, () => {
      t += 1 / 60; for (const d of log) if (d.source === 'boss') { hit++; took += d.amount; } log.length = 0; if (B.state !== 'inside') return true; for (const w of B.warn) if (!seen.has(w)) seen.set(w, B.t);
      const all = B.warn.filter((w) => w.shape !== 'ring' && B.t - seen.get(w) >= react), on = (x, z) => all.some((w) => marked(w, x, z, 0.051)), r = hypot(P.x, P.z); input.keys = new Set(); if (react < 1 && player.grounded && B.waves.all.some((w) => { const l = r - (w.r ?? hypot(w.x, w.z)); return l > 0 && l < 0.28; })) input.jumpQueued = true;
      let best = 1e9, to = null; for (let j = 0; j < 24; j++) for (const d of [0.1, 0.25, 0.45]) { const a = j / 12 * PI, x = P.x + sin(a) * d, z = P.z + cos(a) * d, c = d * 0.3 + (on(P.x + sin(a) * d / 2, P.z + cos(a) * d / 2) ? 0.1 : 0) + abs(hypot(x, z) - 0.42) * (B.open_ ? 1 : 0.6); if (c < best && !on(x, z)) { best = c; to = a; } }
      if (to !== null && (on(P.x, P.z) || r > 0.44)) { tpc.yaw = to + PI; input.keys = new Set(['KeyW']); } if ((wait -= 1 / 60) <= 0 && B.reached()) { wait = 0.6; B.damage(20); }
    }); input.keys = new Set(); input.jumpQueued = false; return { state: B.state, secs: r3(t), hit, took };
  }, out = { minds: play(0.25), blind: play(9) };
  return ok(out.minds.state === 'ends' && out.minds.secs < 60 && out.minds.hit <= 7 && out.blind.hit >= out.minds.hit * 3 && out.blind.hit > 12, out);
});

fbStory('its-face-is-over-you', 'Standing, it bends its head down over the jelly: through every one of its attacks both its eyes are in the picture nearly all the time, and so is the jelly.', () => {
  const out = {}, B = bellFight({ part: 3 }), { tpc, player } = G(), v = B.at.clone(), seen = () => { v.project(tpc.camera); return abs(v.x) < 1 && abs(v.y) < 1 && v.z < 1; }, bad = [];
  for (const name of ['toll', 'march', 'drowned', 'undertow', 'longwave']) { startBell(name, { B, z: 1.1 }); tpc.yaw = 0; let n = 0, eyes = 0, jelly = 0, bend = 0; through(B, 60 * 9, () => { if (B.st < 0.6) return; n++; tpc.camera.updateMatrixWorld(true); const f = B.sea.uniforms.uFace.value; eyes += [-0.43, 0.43].every((a) => { B.sea.placed(0.6 * cos(f + a), 1.0, 0.6 * sin(f + a), v); return seen(); }); v.copy(player.position); jelly += seen(); bend += B.S3.bow; }); out[name] = { eyes: r3(eyes / n), jelly: r3(jelly / n), bend: r3(bend / n) }; if (eyes < n * 0.85 || jelly < n * 0.97 || bend < n * 0.2) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

fbStory('its-arms-strike-the-circles', 'After the Toll the circles on the floor are where its own great arms come down: when one hits, the end of an arm is in it.', () => {
  const B = startBell('toll', { z: 1.1 }), T = SK().toll, off = [], known = new Set(); let all = 0; const each = () => { for (const q of B.fallen) known.add(q); for (const q of known) if (q.t >= q.S.windup) { known.delete(q); all++; if (q.arm) { const f = B.sea.feet[q.arm.i]; off.push(r3(hypot(f.x - q.x, f.z - q.z, f.y))); } } }; through(B, 60 * 12, each); step(60, each);
  return ok(all >= T.falls && off.length >= T.falls * 0.6 && max(...off) < T.radius, { all, struck: off.length, off });
});

fbStory('wilder-as-it-loses', 'The less of its bar is left, the more it does in the same bar of the song: one more ring in the Toll and four more circles after it, more stamps in the March, with water falling between them and a ring at the end of it, but never the first time it does that, no breath between the lights it drops, an arm on every half beat of the Undertow, one more ring after the Long Wave. Twice on the way down it throws its head up and howls, and never a third time.', () => {
  const B = bellFight({ part: 3 }), out = {}, count = (name, bar, seen = 1) => { B.hp = B.maxHp * barAt(B, 3, bar); B.howls = 2; B.marched = seen; const { fall, wave, spokes, waves } = B, send = waves.send, n = { falls: 0, fans: 0, rings: 0 }; B.fall = function (...q) { n.falls++; return fall.apply(this, q); }; B.spokes = function (...q) { n.fans++; return spokes.apply(this, q); }; waves.send = function (...q) { n.rings++; return send.apply(this, q); }; startBell(name, { B, z: 1.1 }); let t = 0; const { Q } = B.onBeat(); step(60 * 20, () => { t = B.state === name ? B.st : t; return B.state !== name; }); delete B.fall; delete B.spokes; delete waves.send; step(90); return [n.falls, n.fans, n.rings / (name === 'longwave' ? 3 : 8), r3(t / Q)]; };
  for (const name of ['toll', 'march', 'drowned', 'undertow', 'longwave']) out[name] = [count(name, 0.97), count(name, 0.5), count(name, 0.03)]; out.new = count('march', 0.03, 0);
  const counts = []; B.howls = 0; B.hp = B.maxHp * barAt(B, 3, 0.8); holdJelly(); B.goOn(); for (const f of [0.2, 0.5, 0.85]) { const left = B.maxHp * barAt(B, 3, 1 - f); let was = null, n = 0; step(60 * 14, () => { B.hp = left; if (B.state !== was && B.state === 'howl') n++; was = B.state; return false; }); counts.push(n); } out.howls = counts;
  const S = SK(), is = (name, i) => out[name].map((r) => r[i]).join(); return ok(is('toll', 2) === '3,3,4' && is('toll', 0) === [0, 1, 1].map((n) => S.toll.falls + n * S.toll.more).join() && is('march', 1) === [0, 1, 2].map((n) => S.march.stamps + n * S.march.more).join() && is('march', 2) === '0,1,1' && out.new[1] === S.march.stamps && !out.new[2] && is('drowned', 0) === [1, 1, 1].map(() => S.drowned.count).join() && out.drowned[2][3] < out.drowned[0][3] - 0.8 && out.undertow[2][0] > out.undertow[0][0] && is('longwave', 2) === '2,3,3' && counts.join() === '0,1,1', out);
});

fbStory('keeps-the-beat', 'All it does as the great bell is on the song\'s beat: every ring, every stamp, every arm that comes down and every bite of the Undertow lands on a beat or half way between two, to within a twentieth of a second, as its bar begins and as it ends. And between them its feet come down on the beat.', () => {
  const B = bellFight({ part: 3 }), heard = record('coast_sound'), out = {}, kinds = ['toll', 'slam', 'jaws', 'wave', 'lands']; let fine = true, feet = [];
  for (const bar of [0.97, 0.03]) for (const name of ['toll', 'march', 'drowned', 'undertow', 'longwave']) {
    B.hp = B.maxHp * barAt(B, 3, bar); B.howls = 2; B.marched = 1; startBell(name, { B, z: 1.1 }); heard.length = 0; const off = [], Q = B.onBeat().Q, late = () => { const b = B.enemies.beat * 2; return abs(b - Math.round(b)) / 2 * Q; }; step(60 * 18, () => { for (const h of heard) { const k = h.kind.slice(8); if (kinds.includes(k)) off.push(late()); } heard.length = 0; return B.state !== name; }); step(60 * 2, () => { for (const h of heard) if (h.kind.slice(8) === 'slam' || h.kind.slice(8) === 'lands') off.push(late()); heard.length = 0; });
    out[name + (bar > 0.5 ? '' : '-late')] = [off.length, r3(max(...off))]; fine &&= off.length > 0 && max(...off) < 0.05;
  }
  B.go('wait'); at(B, 0, 1.1); let a = 0; const P = G().player.position; heard.length = 0; step(60 * 12, () => { a += 0.006; P.set(sin(a) * 1.1, B.y0, cos(a) * 1.1); const b = B.enemies.beat, Q = B.onBeat().Q; for (const h of heard) if (h.kind === 'farbell-foot') feet.push(abs(b - Math.round(b)) * Q); heard.length = 0; }); out.feet = [feet.length, r3(max(...feet))];
  return ok(fine && feet.length > 4 && max(...feet) < 0.06, out);
});

fbStory('march-is-danced', 'Nine wedges round it, then the nine between them, two beats apart: they leave no place where a jelly could stand still, wherever that is, and none can be hopped over. The next nine show faint before the last have landed. One that steps to the side in time, seeing each only when it shows, comes through: of thirty goes at it one may be hit, where two ways out are as short and a hair decides which it takes.', () => {
  const B = bellFight({ part: 3 }), log = record('damage_taken'), out = { stood: [], hopped: 0 }, S = SK().march; let least = 9; B.marched = 0;
  for (let i = 0; i < 12; i++) { startBell('march', { B, x: 0, z: 0.5 + i * 0.1 }); B.howls = 2; const P = G().player.position, a = i / 12 * 2 * PI / 9; step(2); P.set(sin(a) * (0.5 + i * 0.1), B.y0, cos(a) * (0.5 + i * 0.1)); log.length = 0; through(B, 60 * 12); out.stood.push(hits(log, 'march').length); least = min(least, out.stood.at(-1)); }
  startBell('march', { B, z: 1.1 }); at(B, 0, 1.1, 0.19); holdJelly(); log.length = 0; let one = null, most = 0; through(B, 60 * 12, () => { most = max(most, B.fans.length); if (B.fans.length > 1) one = B.fans.at(-1).w[0].floor.material.opacity; }); out.hopped = hits(log, 'march').length; out.faint = one; out.sets = most; out.calm = danced(B, 'march', 0.97); out.late = danced(B, 'march', 0.03);
  return ok(least >= 1 && out.hopped >= 1 && one < 0.5 && most === 2 && out.calm.hits + out.late.hits <= 1 && S.dmg <= 14, out);
});

// one frame of a jelly that minds everything: from an arm that sweeps it hops away, and it steps out of the way of Shots; the rest is `dance`
const minds = (B, dance) => {
  const { input, player, tpc } = G(), P = player.position;
  dance(); const by = atan2(P.x - B.at.x, P.z - B.at.z), sweeps = B.strikes.filter((q) => q.kind === 'sweep'); if (sweeps.length) { tpc.yaw = by + PI; input.keys = new Set(['KeyW']); input.jumpQueued = player.grounded && sweeps.some((q) => q.T - q.t < 0.22 && q.t < q.T + 0.1); }
  else for (const q of B.shots) {      // (out of the way of a Shot that would come by within 0.09 m in the next 0.5 s: across its way, to the side it is on)
    const vx = q.v.x, vz = q.v.z, x = P.x - q.m.position.x, z = P.z - q.m.position.z, t = (x * vx + z * vz) / (vx * vx + vz * vz), mx = x - vx * t, mz = z - vz * t; if (t < 0 || t > 0.5 || hypot(mx, mz) > 0.09) continue;
    const on = mx * vz - mz * vx < 0 ? -1 : 1; tpc.yaw = atan2(vz * on, -vx * on) + PI; input.keys = new Set(['KeyW']); break;
  }
};
// what it lays over what, in its combos
const LAID = (part) => [...new Set(CONTENT.bosses.farbell.combos[part > 2 ? 'third' : 'second'].flat().filter(([what]) => what !== 'limp').map((s) => s.join('+')))].map((s) => s.split('+'));
for (const [part, name, bars] of [[2, 'crowd', [0.5]], [3, 'bell', [0.97]], [3, 'wild-bell', [0.03]]]) fbStory(name + '-can-be-dodged', 'Every attack of its combos, also with another laid over it, has a way through for a jelly with +30% Move speed that minds each Warning a quarter of a second late, hops the rings and the arms and steps out of the way of Shots: it is hit a third as often as one that stands there, or less.', () => {
  const B = swift(bellFight({ part })), { input } = G(), log = record('damage_taken'), out = {}, bad = [];
  for (const bar of bars) for (const [what, over] of LAID(part)) {
    const r = out[what + (over ? '+' + over : '')] = {}, tries = { minds: [[0.6, 0.3], [0.9, 2.4], [1.2, 4.5], [0.8, 5.6]], stands: [[0.9, 0.3]] }, off = () => r.minds > r.stands / 3 + 0.25;
    for (const how of ['minds', 'stands', 'again']) { if (how === 'again') { if (!off()) break; tries.stands = [[0.9, 0.3], [0.9, 2.4], [0.9, 4.5], [0.9, 5.6]]; }      // (one that stands there is hit 4 to 7 times by the same attack, as it rolls: where one try leaves it in doubt, four settle it)
     const as = how === 'again' ? 'stands' : how; let n = 0, runs = 0; for (const [d, a] of tries[as]) {
      for (const s of B.selves.list) s.to = s.side = 0; B.hp = B.maxHp * barAt(B, part, bar); B.howls = 2; B.marched = 1; startBell(what, { B, x: sin(a) * d, z: cos(a) * d }); B.lays(over); log.length = 0; const dance = dancer(B);
      const go = as === 'stands' ? () => {} : () => minds(B, dance);
      through(B, 60 * 20, go); step(50, go); n += hits(log).length; runs++; input.keys = new Set(); input.jumpQueued = false;
    } r[as] = r3(n / runs); } if (off() || !r.stands) bad.push(what + (over ? '+' + over : ''));
  }
  return ok(!bad.length, { bad, ...out });
});

fbStory('whole-combos-can-be-dodged', 'The same jelly also comes through its combos as they are played, one attack running on into the next: over 40 seconds of the second part and 40 of the third it is hit a third as often as one that stands there, or less.', () => {
  const out = {}, bad = []; for (const part of [2, 3]) {
    const r = out[part] = {}; for (const how of ['minds', 'stands']) { const B = swift(bellFight({ part })), { input } = G(), log = record('damage_taken'), dance = dancer(B); at(B, 0, 0.9); B.howls = 2; B.goOn(); step(60 * 40, () => { B.hp = B.maxHp * barAt(B, part, 0.6); if (how === 'minds') minds(B, dance); }); r[how] = hits(log).length; input.keys = new Set(); input.jumpQueued = false; }
    if (r.minds > r.stands / 3) bad.push(part);
  }
  return ok(!bad.length, { bad, ...out });
});

fbStory('none-is-left-on-the-flat', 'However the second part ends, also with one of the pale ones on its way across the flat, all of them run into the Well: none is left standing when the bell has stood up.', () => {
  const B = bellFight({ part: 2 }), out = {}; at(B, 0, 1.2); holdJelly(); startBell('skip', { B, z: 1.2 }); B.lays('rush'); out.ran = step(60 * 6, () => B.runs.some((r) => r.gone)) && B.runs.length; B.damage(B.maxHp); step(60 * 12, () => B.state !== 'skip'); out.state = B.state; step(60 * 12, () => { if (B.state === 'stands') out.left = B.selves.list.filter((s) => !s.out && s.show > 0.5).length; return B.part === 3; });
  return ok(out.ran > 0 && out.state === 'stands' && B.part === 3 && out.left === 0, out);
});

fbStory('a-stun-does-not-begin-it-twice', 'A mini-stun on the very frame an attack begins holds it, and no more: it does not show its Warnings and arms again for every frame of the stun.', () => {
  const out = {}, bad = []; for (const [what, part] of [['volley', 2], ['lash', 2], ['grasp', 2], ['march', 3]]) {
    const most = [false, true].map((stun) => { const B = bellFight({ part }); at(B, 0, 0.9); holdJelly(); startBell(what, { B, z: 0.9 }); if (stun) { const { timeScale } = B.enemies; let n = 6; stub(B.enemies, 'timeScale', function (e) { return e === B && n > 0 ? 0 : timeScale.call(this, e); }); for (; n > 0; n--) step(1); } let k = 0; step(90, () => { k = max(k, B.warn.length + B.strikes.length); }); return k; }); out[what] = most; if (most[1] > most[0] * 1.5 || !most[0]) bad.push(what);
  }
  return ok(!bad.length, { bad, ...out });
});

fbStory('fights-in-combos-on-the-beat', 'In its second part and its third it plays its combos in the order they are written, each attack running straight on into the next, some with another laid over it, and lies open after the last: a hit does more then, and the great bell lets its heart hang low. What it strikes with in the second part lands on a beat or half beat of its song.', () => {
  const out = {}, bad = []; for (const part of [2, 3]) {
    const B = bellFight({ part }), P = at(B, 0, 0.9), seen = [], { next } = Object.getPrototypeOf(B), want = CONTENT.bosses.farbell.combos[part > 2 ? 'third' : 'second'].slice(0, 4).flatMap((c) => c.map((s) => s.join('+'))); let a = 0, late = 0, blows = 0, soft = 9, low = 0, open = 0, known = new Set(); holdJelly(); B.howls = 2; const { rest } = B; B.rest = function (dt, q) { if (this.st > 0.5) late++; return rest.call(this, dt, q); };
    B.goOn(); B.next = function () { next.call(this); if (this.state !== 'rest') seen.push(this.state + (this.laid ? '+' + this.laid.what : '')); }; let off = 0; const Q = B.beatLong;
    step(60 * 100, () => { B.hp = B.maxHp * barAt(B, part, 0.97); a += 0.42 / 0.9 / 60; P.set(sin(a) * 0.9, B.y0, cos(a) * 0.9); if (part < 3) for (const q of B.strikes) if (!known.has(q) && q.t >= q.T && ['sweep', 'grab', 'hand', 'fling'].includes(q.kind) && B.song) { known.add(q); blows++; const b = B.enemies.beat * 2; off += abs(b - Math.round(b)) / 2 * Q; } if (B.state === 'limp' && B.st > 0.6 && B.st < 1) { open++; soft = min(soft, B.soft); low = max(low, B.onHeart); } return seen.length > want.length; });
    off /= blows || 1; const r = out[part] = { played: seen.slice(0, want.length).join(' '), blows, off: r3(off), soft: r3(soft), low, open, late }; if (r.played !== want.join(' ') || late || !open || soft < 1.29 || (part < 3 ? !blows || off > 0.025 : !low)) bad.push(part);
  }
  return ok(!bad.length, { bad, ...out });
});

fbStory('bell-costs-on-a-phone', 'At its wildest every attack of the great bell stays under 160 draws and 330,000 triangles; the nine wedges of a stamp are one draw.', () => {
  const B = bellFight({ part: 3 }), { GAME } = window, out = {}; let calls = 0, tris = 0, fans = 0; for (const name of ['toll', 'march', 'drowned', 'undertow', 'longwave']) { B.hp = B.maxHp * barAt(B, 3, 0.03); B.howls = 2; B.marched = 1; startBell(name, { B, z: 1.1 }); let c = 0; through(B, 60 * 16, () => { if (name === 'march') fans = max(fans, new Set(B.warn.map((w) => w.floor)).size); if (Math.floor(B.st * 60) % 20 === 0) { GAME.render(); c = max(c, G().gfx.frameInfo.calls); tris = max(tris, G().gfx.frameInfo.triangles); } }); out[name] = c; calls = max(calls, c); } return ok(calls > 40 && calls < 160 && tris < 330000 && fans <= 4, { ...out, tris, fans });
});

fbStory('crowd-and-inside-cost-on-a-phone', 'What only the crowd does, and the last part at its wildest with all its arms up, stay under 160 draws and 330,000 triangles too.', () => {
  const { GAME } = window, out = {}; let tris = 0, calls = 0; const look = (name, B, frames, over) => { let c = 0, i = 0; step(frames, () => { if (i++ % 20 === 0) { GAME.render(); c = max(c, G().gfx.frameInfo.calls); tris = max(tris, G().gfx.frameInfo.triangles); } return over(); }); out[name] = c; calls = max(calls, c); };
  for (const name of ['rush', 'rank', 'among']) { const B = startBell(name); look(name, B, 60 * 14, () => B.state !== name); } const B = inside(10); holdJelly(); look('inside', B, 60 * 9, () => B.state !== 'inside'); return ok(calls > 40 && calls < 160 && tris < 330000, { ...out, tris });
});

fbStory('toll-is-hop-hop-hop', 'The Toll sends out a ring on the beat, one two beats after it and one three beats after that. A jelly that stands is hit by each; one that jumps at the first and again as it lands clears the two that are close, and has a breath before the third.', () => {
  const B = startBell('toll', { z: 1.1 }), log = record('damage_taken'), heard = record('coast_sound'), Q = B.onBeat().Q, on = []; through(B, 60 * 12, () => { for (const h of heard) if (h.kind === 'farbell-toll') on.push(B.st); heard.length = 0; }); const gaps = on.slice(1).map((t, i) => r3((t - on[i]) / Q)), stood = hits(log, 'toll-ring').length;
  const C = startBell('toll', { z: 1.1 }), log2 = record('damage_taken'), { player, input } = G(); delete player.update; let jumps = 0, was = false; through(C, 60 * 12, () => { const next = C.A.at?.find((x) => x + 0.63 > C.st); input.jumpQueued = player.grounded && next !== undefined && next + 0.63 - C.st < 0.5; if (was && !player.grounded && C.st < C.A.last + 1) jumps++; was = player.grounded; }); input.jumpQueued = false;
  const rings = hits(log2, 'toll-ring').length; return ok(on.length === 3 && abs(gaps[0] - 2) < 0.1 && abs(gaps[1] - 3) < 0.1 && stood === 3 && !rings && jumps === 3, { gaps, stood, rings, jumps });
});

fbStory('stands-alike-at-any-frame-rate', 'It rears, comes down and settles the same way at 24, 30 and 60 frames a second.', () => {
  const B = bellFight({ part: 3 }), keys = ['x', 'bow', 'gape', 'rear', 'lx', 'lz'], run = (hz) => { at(B, 0, 1.1); B.t = 0; B.legs = null; Object.assign(B.S3, { x: 1, v: 0, face: PI / 2 }); const tips = []; for (let i = 1; i <= hz * 2; i++) { const t = i / hz, up = t < 1.001; B.t = t; Object.assign(B.to3, up ? { x: 1.2, bow: 0.3, gape: 1, rear: 1, lean: 0, w: 7 } : { x: 0.86, bow: 0.95, gape: 0, rear: 0, lean: 0.4, w: 15 }); B.bell(1 / hz); for (const k of [0.5, 1, 1 + 1 / 6, 1.5, 2]) if (abs(t - k) < 1e-6) tips.push(keys.map((n) => B.S3[n])); } return tips; };
  const [p, q, r] = [60, 30, 24].map(run), apart = (m, n) => (m.length === n.length ? max(...m.flatMap((v, i) => v.map((x, j) => abs(x - n[i][j])))) : 99), out = { n: p.length, at30: r3(apart(p, q)), at24: r3(apart(p, r)) }; return ok(out.n === 5 && out.at30 < 0.06 && out.at24 < 0.08, out);
});

fbStory('ends-in-daylight', 'When its heart is hit it is small again, and it is quiet. The lights it held come up out of the Well and go out over the sea, away from the land; the first soldier looks at the jelly, looks back once at the land, and goes after them, the last. The sun comes up. A new night begins in the dark again.', () => {
  const B = bellFight({ part: 3 }), { run } = G(), U = B.coast.uniforms, night = U.uNight.value, low = U.uAirLow.value.clone(), T = SK().ends, out = {}, P = at(B, 0, 1), { toDawn: D } = B.tide, along = (p) => p.x * D.x + p.z * D.z, log = record('coast_sound'), hurt = record('damage_taken'); run.later = () => {}; B.go('swallow'); step(60 * 4, () => B.inside_); beatBell(B);
  step(60 * (T.loose - 0.2)); const from = B.selves.list.map((s) => along(s.at)); out.before = [B.sea.holder.visible, B.model.at.distanceTo(P) < 1.6, r3(U.uNight.value / night)]; step(60 * (T.leaves - T.loose)); out.lights = B.sea.meshes.lights.visible && !B.sea.meshes.bell.visible; out.waits = B.model.at.y - B.y0 < 0.02; out.calls = log.filter((e) => e.kind === 'farbell-calls').length; const stood = along(B.model.at);
  step(60 * (T.time - T.leaves - 0.1)); const far = B.selves.list.map((s, i) => along(s.at) - from[i]); out.out = r3(min(...far)); out.last = r3(along(B.model.at) - stood); out.up = r3(B.model.at.y - B.y0); out.day = r3(U.uNight.value / night); out.sun = r3(U.uMorning.value.y); out.hurt = hurt.filter((d) => d.targetId === PLAYER).length; delete run.later; fresh(); step(5); out.dark = U.uNight.value === night && U.uAirLow.value.equals(low);
  return ok(!out.before[0] && out.before[1] && out.lights && out.waits && out.calls >= 1 && out.out > 0.4 && out.last > 0.4 && out.last < max(...far) && out.up > 0.4 && out.day > 1.3 && out.sun > 0.05 && !out.hurt && out.dark, out);
});

// the swim out (src/farbell-home.js), from the hit on its heart: `axes` is what the player pushes, `each` runs every frame of it
const swimOut = (B, axes, { owed = 0, each = () => {} } = {}) => {
  const { run, input, player } = G(), P = player.position, out = { secs: 0, jump: 0, sunk: 0, hud: false }, later = run.later, log = record('coast_sound'); run.later = () => {}; B.go('swallow'); step(60 * 4, () => B.inside_); beatBell(B); step(60 * (SK().ends.time - 0.2)); run.later = later;
  run.pendingLevels += owed; step(60); out.held = !B.home; out.asked = !!run.ui.open; run.pendingLevels = 0; if (owed) { run.ui.close?.(); document.querySelectorAll('.overlay').forEach((o) => { o.hidden = true; }); }
  step(60 * 3, () => B.home); if (!B.home) return { ...out, never: true }; out.from = [P.x, P.z]; out.long = B.home.way.long; input.touchMove = axes; let was = P.clone(), lx = 0, lz = 0; const land = B.coast.land; log.length = 0;
  step(60 * 14, () => { if (B.home) { out.secs += 1 / 60; const d = hypot(P.x - was.x, P.z - was.z); out.jump = max(out.jump, d); was.copy(P); lx = P.x; lz = P.z; if (max(abs(P.x), abs(P.z)) < 4.4) out.sunk = max(out.sunk, land.at(P.x, P.z) - P.y); out.hud ||= !G().hud?.el.hidden && B.home.t > 0.1; each(B.home, P); } return run.phase === 'won'; });
  input.touchMove = null; const { toDawn: D } = B.tide; out.out = lx * D.x + lz * D.z; out.edge = max(abs(lx), abs(lz)); out.calls = log.filter((e) => e.kind === 'farbell-calls').map((e) => e.size); out.phase = run.phase; return out;
};
const swam = (o) => !o.never && o.phase === 'won' && o.jump < 0.06 && o.sunk < 0.02 && o.edge > 5 && o.out > 3;

fbStory('swim-out', 'Then the jelly itself swims out, and all the player does is push on: about seven seconds through the open bay and out to the open sea, to one leap, and the run is won. The Elderbell is heard twice more, each time fainter. Pushing to the side gets it there too; and if nobody pushes the sea takes it, in under ten seconds.', () => {
  const out = {}; for (const [name, axes] of [['on', { x: 0, y: 1 }], ['side', { x: 1, y: 0 }], ['back', { x: 0, y: -1 }], ['none', { x: 0, y: 0 }]]) { const o = out[name] = swimOut(bellFight({ part: 3 }), axes); for (const k of ['secs', 'jump', 'sunk', 'out', 'edge', 'long']) o[k] = r3(o[k] ?? 0); }
  return ok(Object.values(out).every((o) => swam(o) && o.secs < 10 && o.calls.length === 2 && o.calls[1] < o.calls[0] / 2) && out.on.secs > 5 && out.on.secs < 7.5, out);
});

fbStory('the-win-stays-in-the-sea', 'The run won, nothing takes the sea away: the jelly comes up again and swims on toward the sun while the eye stays behind, no panel and no other water; then "You are free", the one line and the run\'s numbers come over it, with the rest behind Run details and back. A new night clears it.', () => {
  const B = bellFight({ part: 3 }), { run } = G(), P = G().player.position, c = run.tpc.camera, saw = swam(swimOut(B, { x: 0, y: 1 })), q = (s) => document.querySelector(s), press = (t) => [...document.querySelectorAll('.jf-pulse button, .jf-end button')].find((b) => b.textContent.includes(t))?.click();
  step(60); const eye = c.position.clone(), far = eye.distanceTo(P), out = { early: !!q('.jf-pulse'), other: !!q('.jf-victory'), sea: run.victory.boss === B && document.body.classList.contains('dawn') && run.fade.style.opacity !== '1' }; step(60 * 2.5); const tide = B.coast.t; step(30); out.moves = run.ui.open && B.coast.t > tide + 0.4;
  Object.assign(out, { on: r3(c.position.distanceTo(P) - far), stays: eye.distanceTo(c.position) < 0.1, up: P.y > B.coast.land.at(0, 0) - 1, title: q('.jf-pulse h2')?.textContent, line: q('.jf-pulse .jf-said')?.textContent, place: q('.jf-pulse .jf-place')?.textContent, first: q('.jf-memory span')?.textContent });
  press('Run details'); out.more = !!q('.jf-stats') && !q('.jf-pulse'); press('Back'); out.back = !!q('.jf-pulse'); run.ui.close(); fresh(); step(2); out.clear = !document.body.classList.contains('dawn') && !run.victory.active && !c.view?.enabled;
  return ok(saw && out.moves && !out.early && !out.other && out.sea && out.on > 0.3 && out.stays && out.title === 'You are free' && out.line === 'You are home, little light.' && out.place && out.first.startsWith('Time') && out.more && out.back && out.clear, out);
});

fbStory('swim-out-is-never-broken-into', 'A level still owed is picked before the swim begins, and nothing opens over it once it is on its way. Left in the middle, a new night begins as every night does.', () => {
  let opened = 0; const B = bellFight({ part: 3 }), { run } = G(), out = swimOut(B, { x: 0, y: 1 }, { owed: 1, each: () => { if (run.ui.open) opened++; } });
  const C = bellFight({ part: 3 }); C.go('ends'); C.st = SK().ends.time; step(60, () => C.home); step(60); const mid = !!C.home, body = document.body.classList; out.scene = [mid, body.contains('in-scene')]; fresh(); step(5); out.after = [body.contains('in-scene'), run.fade.style.opacity, run.phase]; out.opened = opened;
  return ok(swam(out) && out.held && !opened && mid && out.scene[1] && !out.after[0] && +out.after[1] === 0 && out.after[2] === 'explore', out);
});

fbStory('swim-out-says-one-line-a-win', 'On the way out the Elderbell says one line, the next one at each win, all ten in their order; from the eleventh win on it says nothing, and the swim is the same. The line is gone when the run is won. The lights of the wins before are out there ahead.', () => {
  const kept = localStorage.getItem(TEST_KEY), told = [], lights = []; let left = 0, won = 0, wide = 0; const homes = bellFight().coast.parts.find((p) => p.name === 'homes');
  try { for (const n of [0, 1, 9, 10]) { localStorage.setItem(TEST_KEY, String(n)); let said = null, lit = false; const B = bellFight({ part: 3 }), { run } = G(), later = run.later; run.later = () => {}; B.go('swallow'); step(60 * 4, () => B.inside_); beatBell(B); step(5); B.st = SK().ends.time; run.later = later; step(60 * 11, () => { const e = document.querySelector('.farewell.on'); if (e) { said = e.textContent; wide = max(wide, e.scrollWidth - innerWidth); } if (B.home?.t > 1.5) lit ||= homes.mesh.visible; return run.phase === 'won'; }); told.push(said); lights.push(lit); won += run.phase === 'won'; left += document.querySelectorAll('.farewell').length; } } finally { if (kept === null) localStorage.removeItem(TEST_KEY); else localStorage.setItem(TEST_KEY, kept); }
  const F = CONTENT.bosses.farbell.farewell; return ok(F.length === 10 && told[0] === F[0] && told[1] === F[1] && told[2] === F[9] && told[3] === null && !left && won === 4 && wide <= 0 && lights.join() === 'false,true,true,true', { told, lights, left, won, wide });
});

fbStory('swim-out-costs-on-a-phone', 'All the way out the picture stays under 160 draws and 330,000 triangles.', () => {
  const { APT, GAME } = window, seen = []; let n = 0; const B = bellFight({ part: 3 }), o = swimOut(B, { x: 0, y: 1 }, { each: () => { if (n++ % 20 === 0) { GAME.render(); const i = APT.renderer.info.render; seen.push([i.calls, i.triangles]); } } }), calls = max(...seen.map((s) => s[0])), tris = max(...seen.map((s) => s[1])); return ok(swam(o) && seen.length > 15 && calls < 160 && tris < 330000, { calls, tris, n: seen.length });
});

fbStory('never-twice-running', 'It never does the same twice running, and in a long fight every one of its attacks comes up in its own part.', () => {
  const B = bellFight(), P = at(B, 0, 0.9), got = {}, out = { twice: 0 }; for (const part of [1, 2, 3]) { B.part = part; let last = null; for (let i = 0; i < 300; i++) for (const w of part < 2 ? [B.pick(P)] : B.strings().map((s) => s[0])) { if (w === 'limp') continue; if (part > 1) B.note(w); if (w === last) out.twice++; (got[part] ||= {})[w] = (got[part][w] || 0) + 1; last = w; } } B.part = 1;
  const want = { 1: 'volley skip drop lash grasp', 2: 'volley skip drop lash grasp rush rank among', 3: 'toll march drowned undertow longwave' }; out.missing = Object.entries(want).flatMap(([p, all]) => all.split(' ').filter((n) => !got[p][n])); return ok(!out.twice && !out.missing.length, { ...out, got });
});

fbStory('a-ring-throws-you-outward', 'Whichever side of the flat the jelly stands on, the ring the bell sends out throws it away from the middle.', () => {
  const B = bellFight({ part: 3 }), out = {};
  for (const [side, x, z] of [['near', 0, 1], ['far', 0, -1], ['left', -1, 0], ['right', 1, 0]]) { startBell('toll', { x, z, B }); const log = record('knockback'); step(60 * 6, () => log.some((k) => k.targetId === PLAYER)); const k = log.find((q) => q.targetId === PLAYER); out[side] = k ? r3(k.dir.x * x + k.dir.z * z) : null; }
  return ok(Object.values(out).every((v) => v > 0.95), out);
});

fbStory('a-burn-does-not-find-it', 'A Burn it took with it into the crowd goes out, and one that spreads there says nothing: only a real hit finds the right one.', () => {
  const B = startBell('among'), { enemies, run } = G(), was = B.entry; run.bubbles.ignite(was, 5, { burnTime: 30 }); step(60 * 3, () => B.marks); step(20); const hp = B.hp, now = B.entry, out = { new: now !== was && was.dead && now.boss === true && enemies.byId.get(now.id) === now && !enemies.byId.has(was.id) };
  for (const feedback of [{ dot: true }, { tick: true }]) enemies.applyDamage(now, 3, '#fff', undefined, feedback); step(5); out.kept = [B.state, r3(hp - B.hp)]; enemies.applyDamage(now, 3); out.hit = [B.state, B.hp < hp];
  return ok(out.new && out.kept[0] === 'among' && out.kept[1] === 0 && out.hit[0] === 'found' && out.hit[1], out);
});

fbStory('leaves-nothing-behind', 'A new night begins on the strand as it was: no floor, no bell, no pale ones, no Warnings.', () => {
  const B = bellFight({ part: 2 }); B.go('volley'); step(50); fresh(); step(30); const out = { boss: !!G().run.boss, floor: B.tide.on, warnings: B.warn.length, shots: B.shots.length, bell: B.sea.holder.visible, pale: B.selves.list.filter((s) => s.show).length }; return ok(Object.values(out).every((v) => !v), out);
});
