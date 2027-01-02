// Stories: the Tanglecrown (src/tanglecrown.js, src/tanglecrown-model.js), the test jungle's Boss, fought in its Hollow
// (src/jungle-hollow.js), on jungle number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER, bus } from '../events.js';
import { CONTENT } from '../content.js';
import { LOOK } from '../look.js';
import { juice } from '../juice.js';
import { sfx } from '../sfx.js';
import { tapR } from '../jungle-hollow.js';
import { HEAD, LIGHTS, SEG, girth } from '../tanglecrown-model.js';
import { DEATHS_KEY, remember } from '../deaths.js';
import { EVERY_ATTACK, G, NIGHT_ATTACKS, checkAttack, fresh, holdJelly, hop, ok, record, shownWarnings, startStrangle, startTangle, step, story, stub, swim, tangleFight, tangleHold, tp, uncoil } from './kit.js';

const SK = () => CONTENT.bosses.tanglecrown.skills;
const hits = (log, what) => log.filter((d) => d.targetId === PLAYER && d.source === 'boss' && (!what || d.from === 'tanglecrown-' + what));
const tcStory = (name, about, play, more = {}) => story('tanglecrown/' + name, { about, jungle: true, setup() {}, play, ...more });
const r3 = (v) => +v.toFixed(3);
// the point of a body (`s` numbers each, x y z first) that lies lowest: not its raised neck or tail, nor where it is wound round the taproot
function lowest(p, s) { let at = 0; for (let i = s; i < p.length; i += s) if (p[i + 1] < p[at + 1]) at = i; return at; }
// play its attack out, the jelly stepping `d` m out of each lane `lane` gives once it has stopped following it; how many it stepped out of
function sidestep(B, lane, d) {
  let out = 0, from = null;
  through(B, 60 * 14, () => {
    const L = lane(), P = G().player.position; if (!L || L.floor.material.progress < 0.9 || L.floor.material.progress >= 1 && from === L) { if (!L) from = null; return; }
    if (from === L) return; from = L; out++;
    const w = (P.x - L.from.x) * L.dir.z - (P.z - L.from.z) * L.dir.x < 0 ? -1 : 1, at = (k) => [P.x + L.dir.z * d * k, P.z - L.dir.x * d * k], inn = ([x, z]) => Math.hypot(x - B.C.x, z - B.C.z);
    const [x, z] = inn(at(w)) < 1.6 ? at(w) : at(-w); tp(x, B.floor + 0.05, z); G().player.velocity.set(0, 0, 0);
  });
  return out;
}
// play its attack to its end (back to watching)
function through(B, most = 60 * 8, each = () => {}) { let n = 0; for (; n < most; n++) { each(n); step(1); if (B.state === 'stalk' && n > 2) break; } return n; }

tcStory('arrives-when-the-night-ends', "At the night's end roots burst out of the ground round the jelly, wrap it and drag it under, the screen goes black, and it wakes in the Tanglecrown's Hollow: the jungle hidden, the Hollow shown, the Tanglecrown coiled round the taproot.", () => {
  fresh({ bubbles: false, lash: false, elites: false });
  const { run, player, APT } = G(), J = APT.jungle, from = player.position.clone();
  step(30); run.t = run.duration - 0.05;
  let roots = 0, sank = 0, black = 0, bg = '';
  step(60 * 5, () => {
    const m = APT.scene.getObjectByName('grabbing roots');
    if (m?.visible) roots++;
    if (run.phase === 'intro') { sank = Math.max(sank, from.y - player.position.y); black = Math.max(black, +run.fade.style.opacity); bg ||= run.fade.style.background; }
    return run.phase === 'boss';
  });
  const B = run.boss, P = player.position, H = J.hollow, ground = APT.scene.getObjectByName('jungle ground');
  const shown = { hollow: H.group.visible, jungleHidden: ground ? !ground.visible : true, inside: H.has(P.x, P.z), onFloor: r3(P.y - H.y) };
  return ok(roots > 20 && sank > 0.05 && black > 0.95 && /0, 0, 0|#000|black/.test(bg) && B?.kind === 'tanglecrown' && B.state === 'rise' && shown.hollow && shown.jungleHidden && shown.inside && Math.abs(shown.onFloor) < 0.06,
    { roots, sank: r3(sank), black, bg, kind: B?.kind, state: B?.state, ...shown });
});

tcStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together (the sap it spits is Shots), builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.jungle.tanglecrown)) { const r = out[name] = checkAttack('tanglecrown', name, a); if (!(r.shown && (a.is === 'shot' || r.filling) && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

tcStory('a-stranglehold-warns', "So does its Stranglehold, the attack it has on a Bad Night only.", () => { const r = checkAttack('tanglecrown', 'strangle', NIGHT_ATTACKS.tanglecrown.strangle); return ok(r.shown && r.filling && r.gone && r.newShaders === 0, r); });

tcStory('hits-where-it-marks', "What each of its attacks marks on the floor is where its body then goes: nothing that hurts comes down outside a mark, and the middle of every mark is gone through, where it has the room: on ground clear of its own coils (it goes up over those), and not jammed up against a wall or the taproot.", () => {
  const out = {}, bad = [], B = tangleFight(), m = B.model, p = m.points, n = p.length / 3;
  // the parts of it that hurt, at this moment of attack `name`
  const biting = (name) => {
    const T = B.tail, at = []; let a = 0, b = 0;
    if (B.sub !== (name === 'coil' || name === 'burrow' ? 2 : 1)) return at;
    if (name === 'coil') b = 95; else if (name === 'fell') { a = T.foot + Math.round((n - T.foot) * T.bends); b = n; } else if (name === 'sweep') { a = T.foot + 3; b = n; } else if (name === 'slam' && B.lane) b = Math.round((B.lane.len - HEAD) / SEG);
    if (!['coil', 'fell', 'sweep'].includes(name)) for (let k = 0; k <= 4; k++) at.push([0, 1, 2].map((c) => m.head.at.getComponent(c) + m.head.F.getComponent(c) * HEAD * 0.98 * k / 4).concat(0.05));
    for (let i = a; i < b; i++) at.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], B.r_[i]]);
    return at;
  };
  for (const name of ['strike', 'coil', 'fell', 'sweep', 'charge', 'slam', 'burrow']) {
    const D = G().player.cfg.radius, r = out[name] = { marks: 0, outside: 0, missed: 0 };
    for (let tries = 0; tries < 40 && !r.marks; tries++) {   // (again, if it had the room for none: a slam needed up to 12 goes in 48 measured)
      startTangle(name, B, name === 'strike', /strike|charge|slam/.test(name)); let shown = new Map(), gone = [], last = [], coils = [];
      // what of a mark's middle nothing has gone through, and how far outside it anything went
      const judge = (s, through) => {
        const inn = [], across = [Math.cos(s.yaw), -Math.sin(s.yaw)], on = [Math.sin(s.yaw), Math.cos(s.yaw)];
        if (s.coils && (s.len < 0.4 || s.coils.some(([x, z, g]) => { const dx = x - s.x, dz = z - s.z, u = dx * on[0] + dz * on[1]; return u > 0.2 && u < s.len + g && Math.abs(dx * across[0] + dz * across[1]) < s.w / 2 + g; }))) return;
        r.marks++;
        if (s.kind === 'lane') for (let u = 0.2; u < s.len - 0.03; u += 0.05) inn.push([s.x + on[0] * u, s.z + on[1] * u]);
        else if (s.kind === 'wedge') for (let w = -0.8; w < 0.81; w += 0.4) for (let d = 0.35; d < 0.9; d += 0.1) inn.push([s.x + Math.sin(s.yaw + Math.PI / 2 + w * s.half) * d * s.r, s.z + Math.cos(s.yaw + Math.PI / 2 + w * s.half) * d * s.r]);
        else if (name !== 'coil') inn.push([s.x, s.z]);
        else for (let w = 0; w < 6.2; w += 0.4) inn.push([s.x + Math.sin(w) * s.r * 0.75, s.z + Math.cos(w) * s.r * 0.75]);
        const inside = inn.filter(([x, z]) => Math.hypot(x - B.C.x, z - B.C.z) < 1.6);   // (nobody can stand in what of it lies past the Hollow's wall)
        const high = s.coils ? B.skill(name).height : 0.12, missed = inside.filter(([x, z]) => !through.some((v) => v[1] - v[3] - B.floor < high && Math.hypot(v[0] - x, v[2] - z) < v[3] + D)).length / Math.max(1, inside.length);
        r.missed = Math.max(r.missed, r3(missed));
        if (s.kind === 'lane') for (const v of through) if (v[1] - v[3] - B.floor < 0.12) { const dx = v[0] - s.x, dz = v[2] - s.z, u = dx * on[0] + dz * on[1]; if (u > 0) r.outside = Math.max(r.outside, r3(Math.max(Math.abs(dx * across[0] + dz * across[1]) - s.w / 2, u - s.len))); }
      };
      for (let f = 0, seen = []; f < 60 * 14 && B.state === name; f++) {
        step(1); if (B.sub === 0) { coils = []; for (let i = Math.ceil(B.neck / SEG) + 6; i < n; i++) if (p[i * 3 + 1] - B.floor < 0.2) coils.push([p[i * 3], p[i * 3 + 2], B.r_[i]]); }
        // everywhere it has been since the last frame, too: it goes a hand's width in one
        const now = biting(name), all = now.slice(); if (last.length === now.length) for (let i = 0; i < now.length; i++) for (let k = 1; k < 4; k++) all.push(now[i].map((v, c) => v + (last[i][c] - v) * k / 4)); last = now;
        const signs = new Map(B.signs.map((w) => { const o = w.floor, u = o.material; return [w, { kind: w === B.lane ? 'lane' : w === B.half ? 'wedge' : 'circle', x: o.position.x, z: o.position.z, yaw: o.rotation.y, r: o.scale.x, w: o.scale.x, len: o.scale.z, half: B.skill('sweep').half, coils: w === B.lane && name !== 'fell' ? coils : null, k: u.progress }]; }));
        if (all.length) seen.push(...all);
        for (const [w, s] of shown) if (!signs.has(w)) gone.push([s, f]);
        for (let i = gone.length - 1; i >= 0; i--) if (f - gone[i][1] >= (gone[i][0].kind === 'circle' ? 6 : 0)) { judge(gone[i][0], seen); gone.splice(i, 1); }   // (a body bursting up through a circle takes a moment to fill it)
        if (!all.length && !gone.length) seen = [];
        shown = signs;
      }
    }
    if (!r.marks || r.outside > 0.03 || r.missed > 0.25) bad.push(name);
    step(60 * 2);
  }
  return ok(!bad.length, { bad, ...out });
});

tcStory('strike-sticks-its-fangs', "Strike: a lane fills from its head to the jelly and it shoots down it, twice, aiming anew; held still, the jelly is hit by both; after the last its fangs stay stuck in the soil for `stuck` s, when it can be hurt. Out of the lane, a strike misses.", () => {
  const S = SK().strike, B = tangleFight(), a = record('damage_taken');
  startTangle('strike', B, true);
  let stuck = 0, hurt = 0;
  through(B, 60 * 8, () => { if (B.state === 'strike' && B.sub === 2) { stuck++; const hp = B.hp; B.damage(1); if (B.hp < hp) hurt++; } });
  const inLane = hits(a, 'strike').length;
  // aside: once it has stopped following, the jelly swims out of the lane
  const b = record('damage_taken'); startTangle('strike', B, true);
  const dodged = sidestep(B, () => B.lane, 0.2);
  const aside = hits(b, 'strike').length;
  return ok(inLane === S.times && aside === 0 && dodged === S.times && stuck >= S.stuck * 60 - 3 && hurt === stuck, { inLane, aside, dodged, stuckFrames: stuck, hurt });
});

tcStory('coil-squeezes-who-stays', "Coil: it races round the jelly and squeezes the ring shut, breathes in, and squeezes again. Stay inside and each squeeze hits; get out before it closes, or be up in a jump as it squeezes, and it misses.", () => {
  const S = SK().coil, B = tangleFight(), inside = record('damage_taken');
  startTangle('coil', B); through(B);
  const stayed = hits(inside, 'coil').length;
  // out of the ring as it closes
  const out = record('damage_taken'); startTangle('coil', B);
  let left = false;
  through(B, 60 * 8, () => { if (!left && B.sub === 1 && B.st > S.windup * 0.5) { left = true; const c = B.ringAt, P = G().player.position, a = Math.atan2(P.x - c.x, P.z - c.z) || 0; tp(c.x + Math.sin(a) * (S.radius + 0.2), B.floor + 0.05, c.z + Math.cos(a) * (S.radius + 0.2)); } });
  const escaped = hits(out, 'coil').length;
  // up in a jump as it squeezes
  const up = record('damage_taken'); startTangle('coil', B);
  through(B, 60 * 8, () => { if (B.sub === 2) G().player.position.y = B.floor + S.height + 0.02; });
  const jumped = hits(up, 'coil').length;
  return ok(stayed === S.times && escaped === 0 && jumped === 0, { stayed, escaped, jumped });
});

tcStory('its-tail-falls-like-a-tree', "Treefall: its tail stands up tall and comes down along a lane, `times` in a row, turning after the jelly; held still, the jelly is hit by each, and fig pods burst round it. Out of the lane, it misses. When it is done the tail stays where it fell, and never swings back.", () => {
  const S = SK().fell, B = tangleFight(), a = record('damage_taken'); startTangle('fell', B);
  let pods = 0, tall = 0, lay = null, moved = 0; const tip = () => { const p = B.model.points; return [p[110 * 3], p[110 * 3 + 2]]; };
  through(B, 60 * 12, () => { pods = Math.max(pods, B.pods.length); tall = Math.max(tall, B.model.points[125 * 3 + 1] - B.floor); if (B.sub === 3) { const [x, z] = tip(); lay ||= [x, z]; moved = Math.max(moved, Math.hypot(x - lay[0], z - lay[1])); } }); step(60 * 2);
  const felled = hits(a, 'fell').length, burst = hits(a, 'pod').length;
  const b = record('damage_taken'); startTangle('fell', B); const dodged = sidestep(B, () => B.lane, 0.17), aside = hits(b, 'fell').length;
  return ok(felled >= S.times - 1 && pods >= S.pods && burst >= 1 && tall > 0.7 && lay && moved < 0.1 && dodged >= 1 && aside === 0 && !B.pods.some((q) => q.t > S.podDelay + 1), { felled, pods, burst, tall: r3(tall), moved: r3(moved), dodged, aside });
});

tcStory('its-tail-sweeps-low', "Sweep: the tail goes low across the wedge it marked behind it: the jelly on the floor in it is hit as the tail gets to it, one up in a jump over it isn't; once it has shed, the tail comes back again, marked as long. A hand past either edge of the wedge nothing is hit.", () => {
  const B = tangleFight(), S = SK().sweep, a = record('damage_taken'); startTangle('sweep', B); let swings = 0, was = 0;
  const count = () => { if (B.sub === 1 && was !== 1) swings++; was = B.sub; };
  through(B, 60 * 8, count); const low = hits(a, 'sweep').length, once = swings;
  const b = record('damage_taken'); startTangle('sweep', B); B.shedDone = true; swings = was = 0; through(B, 60 * 8, () => { count(); if (B.sub === 1) { G().player.position.y = B.floor + 0.2; G().player.velocity.y = 0; } }); const over = hits(b, 'sweep').length;
  // just outside its two edges, and how long each wedge is shown
  const c = record('damage_taken'), P = G().player.position, shown = []; let half = null, D = G().player.cfg.radius + 0.02;
  for (const side of [-1, 1]) { startTangle('sweep', B); through(B, 60 * 8, () => { if (B.half !== half) { half = B.half; if (half) shown.push(0); } if (half) { shown[shown.length - 1]++; const d = B.sweepR * 0.7, w = B.tail.dir + side * (S.half + Math.asin(D / d)); tp(B.sweepAt.x + Math.sin(w) * d, B.floor + 0.01, B.sweepAt.z + Math.cos(w) * d); } }); }
  const past = hits(c, 'sweep').length, least = Math.min(...shown);
  return ok(low === 1 && once === S.times && over === 0 && swings === S.rawTimes && past === 0 && least > 28, { low, once, over, swings, past, least });
});

tcStory('charges-across-the-hollow', "Charge: it goes down a lane into the wall, the whole length of it after its jaws, `times` in a row, then lies dazed. In the lane the jelly is hit as its snout gets there; out of it, it isn't.", () => {
  const S = SK().charge, B = tangleFight(), a = record('damage_taken'); startTangle('charge', B, true); let ran = 0, dazed = 0, was = null;
  through(B, 60 * 10, () => { if (B.sub === 1) { if (was) ran += Math.hypot(B.lead.x - was.x, B.lead.z - was.z); was = B.lead.clone(); } else was = null; if (B.sub === 3) dazed++; });
  const caught = hits(a, 'charge').length, b = record('damage_taken'); startTangle('charge', B); const dodged = sidestep(B, () => B.lane, 0.22), aside = hits(b, 'charge').length;
  return ok(caught >= 1 && ran > 1.2 && dazed >= S.stuck * 60 - 3 && dodged === S.times && aside === 0, { caught, ran: r3(ran), dazed, dodged, aside });
});

tcStory('slam-rolls-a-shock-out', "Slam: it towers and falls along a lane, and a low ring rolls out from where its head lands. The jelly standing off to the side is hit by the ring as it gets there; up in a jump, it goes under it.", () => {
  const S = SK().slam, go = (jump) => {
    const B = startTangle('slam', tangleFight()), a = record('damage_taken'), P = G().player.position; let tall = 0, rings = 0;
    through(B, 60 * 10, () => { tall = Math.max(tall, B.hd.y - B.floor); if (B.sub === 1 && B.lane) { const d = B.lane.dir, w = 0.35, x = P.x, z = P.z; if (Math.abs((x - B.lane.from.x) * d.z - (z - B.lane.from.z) * d.x) < 0.3) { const g = Math.sign((B.C.x - x) * d.z - (B.C.z - z) * d.x) || 1; tp(x + d.z * w * g, B.floor + 0.05, z - d.x * w * g); } } rings = Math.max(rings, B.quakes.filter((q) => q.on).length); if (jump && B.sub === 2) { P.y = B.floor + S.ringHeight + 0.04; G().player.velocity.y = 0; } });
    return { tall: r3(tall), rings, slam: hits(a, 'slam').length, ring: hits(a, 'quake').length };
  };
  const stand = go(false), jump = go(true);
  return ok(stand.tall > 0.55 && stand.rings === S.rings && stand.ring === 1 && stand.slam === 0 && jump.ring === 0, { stand, jump });
});

tcStory('spits-fans-of-sap', "Sap spit: it rears high and spits `times` fans of burning sap at the jelly. Standing still, it is hit; none is left flying after.", () => {
  const S = SK().spit, B = tangleFight(), a = record('damage_taken'); startTangle('spit', B); let most = 0, fans = 0, was = 0;
  through(B, 60 * 10, () => { most = Math.max(most, B.shots.length); if (B.nth > was) fans++; was = B.nth; }); step(60 * 4);
  return ok(fans === S.times && most >= S.fan && hits(a, 'spit').length >= 1 && !B.shots.length, { fans, most, hit: hits(a, 'spit').length });
});

tcStory('bursts-up-under-the-jelly', "Burrow (once it has shed): all of it goes down a hole, a circle follows the jelly and stops, and it bursts up through it, over in a hoop and down again. While it is under the ground nothing can hurt it; stay in the circle and it hits, leave it and it doesn't.", () => {
  const S = SK().burrow, B = tangleFight(), a = record('damage_taken'); startTangle('burrow', B); let under = 0, safe = 0, high = 0;
  through(B, 60 * 16, () => { if (B.buried) { under++; const hp = B.hp; B.damage(5); if (B.hp === hp) safe++; } if (B.sub === 2) for (let i = 0; i < 128; i += 4) high = Math.max(high, B.model.points[i * 3 + 1] - B.floor); });
  const caught = hits(a, 'burrow').length, b = record('damage_taken'); startTangle('burrow', B);
  let left = 0, was = 0; through(B, 60 * 16, () => { if (B.sub === 2 && was !== 2 && B.ring2) { left++; const c = B.ringAt, l = B.landAt, x = c.x - l.x, z = c.z - l.z, d = Math.hypot(x, z); tp(c.x + (x + z) / d * 0.3, B.floor + 0.05, c.z + (z - x) / d * 0.3); G().player.velocity.set(0, 0, 0); } was = B.sub; });
  const away = hits(b, 'burrow').length;
  return ok(under > 20 && safe === under && high > 0.45 && caught >= 1 && left === S.rawTimes && away === 0, { under, safe, high: r3(high), caught, left, away });
});

// what a jelly that knows each attack does, frame by frame: stands till a lane has stopped turning, then steps off it; out of a ring; over what is low
export const KNOWS = (() => {
  const { abs, cos, hypot, sin } = Math, still = () => swim(0, 0);
  // whether its body lies in the way that way
  const into = (B, P, x, z) => { const p = B.model.points; for (let i = 0; i < p.length; i += 9) { const a = p[i] - P.x, b = p[i + 2] - P.z, d = hypot(a, b); if (d < 0.24 && p[i + 1] - B.floor < 0.12 && a * x + b * z > 0.3 * 0.42 * d) return true; } return false; };
  // off lane L, the nearer way there is floor to go
  const off = (B, P, S) => {
    const L = B.lane; if (B.state === 'noose' && !B.sub) return still(); const left = B.state === 'noose' ? B.bites[B.nth] - 0.13 - B.st : B.wind_ - B.st; if (!L || B.sub === 0 && left > S.lock || B.state === 'noose' && left > S.lock) { B.way_off = null; return still(); }
    const w = (P.x - L.from.x) * L.dir.z - (P.z - L.from.z) * L.dir.x, c = B.state === 'noose' ? B.ringAt : B.C;
    // (not into the taproot, out of the ring or into its body)
    if (!B.way_off) { const free = (s) => { const x = L.dir.z * s, z = -L.dir.x * s, d = hypot(P.x + x * 0.14 - B.C.x, P.z + z * 0.14 - B.C.z); return d > 0.24 && d < 1.55 && hypot(P.x + x * 0.14 - c.x, P.z + z * 0.14 - c.z) < (B.state === 'noose' ? 0.36 : 9) && !into(B, P, x * 0.42, z * 0.42); }, by = Math.sign(w) || 1; B.way_off = free(by) || !free(-by) ? by : -by; } else if (abs(w) > 0.08) B.way_off = Math.sign(w);
    if (abs(w) < S.width / 2 + 0.06) swim(L.dir.z * B.way_off, -L.dir.x * B.way_off); else still();
  };
  // the way to swim (or not) that keeps furthest from what `gap` tells the distance to, up to `enough` m
  const furthest = (P, enough, gap) => { let best = [0, 0], most = -1; for (let i = -1; i < 12; i++) { const x = i < 0 ? 0 : sin(i / 12 * 6.283) * 0.42, z = i < 0 ? 0 : cos(i / 12 * 6.283) * 0.42, d = Math.min(enough, gap(x, z)); if (d > most + 0.004) { most = d; best = [x, z]; } } swim(...best); };
  return {
    strike: off, charge: off, noose: off,
    // (and between two falls, out from among the pods they shake loose, but not up against the wall)
    fell: (B, P, S) => { off(B, P, S); if (!(B.lane && (B.sub === 1 || B.wind_ - B.st <= S.lock))) furthest(P, 0.14, (x, z) => (into(B, P, x, z) || hypot(P.x + x * 0.3 - B.C.x, P.z + z * 0.3 - B.C.z) > 1.5 ? 0.2 : 1) * Math.min(9, ...B.pods.map((p) => { const t = Math.max(0, S.podDelay - p.t - 0.06); return hypot(P.x + x * t - p.at.x, P.z + z * t - p.at.z); }))); },
    coil: (B, P, S) => { still(); if (B.sub === 1 && B.wind_ - B.st < 0.1 || B.sub === 3 && B.wind_ - B.st < 0.1) hop(); },
    sweep: (B, P, S) => { still(); if (B.sub === 0 && B.half && B.wind_ - B.st < 0.3) hop(); },
    slam: (B, P, S) => { if (B.sub < 2) off(B, P, S); else still(); if (B.sub === 0 && B.wind_ - B.st < 0.04 && hypot(P.x - B.lane.from.x - B.lane.dir.x * B.lane.len, P.z - B.lane.from.z - B.lane.dir.z * B.lane.len) < 0.4) hop(); for (const q of B.quakes) { const gap = hypot(P.x - q.at.x, P.z - q.at.z) - q.r; if (q.on && q.wait <= 0 && gap > 0 && gap / S.ringSpeed < 0.22) hop(); } },
    // between the drops
    spit: (B, P) => furthest(P, 0.09, (x, z) => { let d = 9; for (const s of B.shots) for (let t = 0.03; t < 0.6; t += 0.03) { const q = s.m.position, v = s.v, on = Math.max(0, t - 0.06); d = Math.min(d, hypot(q.x + v.x * t - P.x - x * on, q.z + v.z * t - P.z - z * on)); } return d; }),
    // out of the circle once it stops, across the way it will come over
    burrow: (B, P) => { const c = B.ring ? B.ringAt : null; if (B.sub === 2 && c && B.landAt) { const x = B.landAt.x - c.x, z = B.landAt.z - c.z, s = (P.x - c.x) * z - (P.z - c.z) * x < 0 ? -1 : 1; swim(z * s, -x * s); if (B.way_.out - B.way_.s < 0.9 && !B.hopped_) { B.hopped_ = true; hop(); } } else { still(); B.hopped_ = false; } },
  };
})();
tcStory('can-be-dodged', 'Every attack of its can be dodged by a jelly with +30% Move speed that knows it, whole and raw, with the real controls: it stands till a lane stops turning and steps off it, hops each squeeze, the tail and the shocks, slips between the drops and leaves the circle. Standing still, it is hit by every one.', () => {
  const out = {}, bad = [];
  const B = tangleFight(), P = G().player.position; stub(G().player.cfg, 'walkSpeed', G().player.cfg.walkSpeed * 1.3);
  stub(G().run, 'song', null);   // (its wind-ups end on the song's beat: a song another story left playing runs in real time, not the fight's)
  for (const raw of [false, true]) for (const [name, knows] of Object.entries(KNOWS)) {
    if (name === 'burrow' && !raw) continue; const r = out[name + (raw ? ' raw' : '')] = {};
    for (const how of ['knows', 'knows', 'knows', 'still', 'still', 'still']) {
      if (how === 'knows' ? r[how] === '' : r[how]) continue;   // (up to three goes at each: caught between its body and the taproot there is nowhere to go, and there a ring can come down beside a jelly that stands)
      if (how in r) { tp(2 * B.C.x - P.x, B.floor + 0.05, 2 * B.C.z - P.z); step(60); }   // (another go starts from the other side of the Hollow, not the same corner again)
      B.shedDone = raw; startTangle(name, B, true); delete G().player.update; B.way_off = null; const log = record('damage_taken');
      through(B, 60 * 16, () => { if (how === 'knows') knows(B, P, B.skill(name)); else swim(0, 0); }); swim(0, 0); r[how] = hits(log).map((d) => d.from.slice(12)).join(' ');
    }
    if (r.knows || !r.still) bad.push(name + (raw ? ' raw' : ''));
  }
  return ok(!bad.length, { bad, ...out });
});

// The Stranglehold, as a jelly that knows it does it: half way between the coils and where the walls will stand next; off each lane once it stops turning; over the tail and the shock
export function strangleKnows(B, P, go = swim) {
  const S = B.skill('strangle'), N = S.lashes + 1, { hypot, abs, sin, cos, atan2, sign } = Math, x = P.x - B.C.x, z = P.z - B.C.z, d = hypot(x, z), T = B.model.points, { player } = G();
  const next = 1.7 - S.step * Math.min(S.squeezes, Math.floor(B.nth / N) + 1), mid = B.sub ? Math.max(0.64, next - 0.14) : 1.1; let vx = 0, vz = 0;
  const L = B.sub === 1 ? B.lane : null, left = B.beat0 + B.nth * B.Q - B.st;
  if (L && left < 0.13 + S.lock) {
    const w = (P.x - L.from.x) * L.dir.z - (P.z - L.from.z) * L.dir.x, side = B.way_off ||= hypot(x + L.dir.z * 0.15 * (sign(w) || 1), z - L.dir.x * 0.15 * (sign(w) || 1)) < next - 0.04 ? sign(w) || 1 : -(sign(w) || 1);
    if (abs(w) < S.width / 2 + 0.06) { vx = L.dir.z * side; vz = -L.dir.x * side; }
  } else { B.way_off = 0; if (d > mid + 0.03 || d < mid - 0.12 && B.sub !== 1) { const s = d > mid ? -1 : 1; vx = x / d * s; vz = z / d * s; } }
  go(vx, vz);
  if (B.sub === 3 && player.grounded) { const gap = ((atan2(x, z) - atan2(T[300] - B.C.x, T[302] - B.C.z)) * B.side) % 6.2832, t = (gap < 0 ? gap + 6.2832 : gap) / (6.2832 / (S.turn * B.Q)); if (t < 0.42) hop(); }
  for (const q of B.quakes) { const gap = hypot(P.x - q.at.x, P.z - q.at.z) - q.r; if (q.on && q.wait <= 0 && gap > 0 && gap / SK().slam.ringSpeed < 0.24) hop(); }
}
tcStory('strangles-the-hollow-in', "Stranglehold (a Bad Night only): it winds all of itself up the taproot and squeezes `squeezes` times, and each time, as its mark fills from nothing, the whole cage comes in by `step` m: the jelly past the line is hit and thrown in, the one inside it is not, and neither can swim out. Roaches come out of the walls where they stand. Then it lets go, and only on that blow do they spring back; so do they if it is beaten in the middle of it. Its blows land on the beat, and get back on it after a stun.", () => {
  const S = CONTENT.bosses.tanglecrown.badNight.strangle, out = {}, N = S.lashes + 1;
  stub(G().run, 'song', null);
  for (const where of ['past', 'inside', 'stunned']) {
    const B = startStrangle(), { run, enemies, player } = G(), P = player.position, C = B.C, H = B.hollow, log = record('damage_taken'), r = out[where] = { squeezes: 0, lashes: 0, off: 0, out: 0, wound: 0, starts: 0 }, id = enemies.list.find((e) => e.proxy === B).id; let nth = 0, far = 0, held = 0, ring = null;
    stub(run, 'song', null); B.bite = () => {}; let a = Math.atan2(P.x - C.x, P.z - C.z); delete player.update;
    step(60 * 18, (f) => {
      if (where === 'stunned' && f % 80 === 40) bus.emit('status_applied', { targetId: id, status: 'stun', duration: 1 });
      if (B.nth !== nth) { nth = B.nth; r[nth % N ? 'lashes' : 'squeezes']++; r.off = Math.max(r.off, Math.abs(run.beat - Math.round(run.beat)) * B.Q); r.mean = r3((r.mean || 0) + Math.abs(run.beat - Math.round(run.beat)) * B.Q / (S.squeezes * N)); far = 0; }
      if (B.ring !== ring && (ring = B.ring)) r.starts = Math.max(r.starts, ring.floor.material.progress);
      if (B.sub !== 1) return B.sub > 1; r.wound = Math.max(r.wound, B.along(B.neck, P.clone()).y - B.floor); const edge = 1.7 - S.step * (Math.floor(B.nth / N) + 1), left = B.beat0 + B.nth * B.Q - B.st;
      if (B.nth % N === S.lashes && left < 0.1 && left > 0.03) { const d = edge + (where === 'past' ? 0.05 : -0.05); tp(C.x + Math.sin(a) * d, B.floor + 0.02, C.z + Math.cos(a) * d); } else swim(P.x - C.x, P.z - C.z);   // (and all the rest of the time it tries to get out)
      if (far++ > 20) r.out = Math.max(r.out, Math.hypot(P.x - C.x, P.z - C.z) - H.edge);
    });
    r.hits = hits(log, 'strangle').map((d) => d.amount).join(); r.edge = r3(H.edge);
    if (where === 'past') { const was = enemies.list.length; B.swarm(4); step(60); r.roaches = enemies.list.slice(was).filter((e) => e.type === 'roach' && Math.hypot(e.pos.x - C.x, e.pos.z - C.z) < H.edge + 0.02).length; for (const e of enemies.list) if (!e.dead && !e.proxy) enemies.kill(e, true); const quake = B.quake; B.quake = function (...a) { held = H.shut; return quake.apply(this, a); }; step(60 * 12, () => B.state !== 'strangle'); r.held = r3(held); } else { B.hp = 1; B.damage(5); r.beaten = B.dead; step(90); }
    r.after = r3(H.shut); swim(0, 0);
  }
  const whole = (r) => r.squeezes === S.squeezes && r.lashes === S.squeezes * S.lashes && r.off < 0.03 && r.out < 0.03 && r.starts < 0.05 && r.wound > 0.35 && r.edge < 1.71 - S.step * S.squeezes && r.after === 0;
  return ok(whole(out.past) && whole(out.inside) && out.stunned.squeezes === S.squeezes && out.stunned.mean < 0.07 && out.past.held > S.step * S.squeezes - 0.02 && out.past.hits === Array(S.squeezes).fill(S.dmg).join() && out.inside.hits === '' && out.past.roaches === 4 && out.inside.beaten, out);
});
tcStory('a-stranglehold-can-be-dodged', 'The Stranglehold can be dodged, every blow of it, by a jelly with +30% Move speed that knows it, whole and raw: in from the line before each squeeze, off each lane once it stops turning, over the tail every time round and over the shock. Standing still it is hit by nearly all of them, and being fast is not enough: one at twice the Move speed that swims round and round and never jumps is hit by the tail every time round.', () => {
  const out = {}, S = CONTENT.bosses.tanglecrown.badNight.strangle, { player } = G(), base = player.cfg.walkSpeed;
  for (const raw of [false, true]) for (const how of ['knows', 'still', 'fast']) {
    const B = startStrangle(undefined, raw), P = player.position, C = B.C, log = record('damage_taken'); stub(G().run, 'song', null); stub(player.cfg, 'walkSpeed', base * (how === 'knows' ? 1.3 : how === 'fast' ? 2 : 1)); delete player.update;
    step(60 * 20, () => { if (how === 'knows') strangleKnows(B, P); else if (how === 'fast') { const x = P.x - C.x, z = P.z - C.z, d = Math.hypot(x, z), i = (0.72 - d) * 4; swim(z / d * -B.side + x / d * i, -x / d * -B.side + z / d * i); } else swim(0, 0); return B.state !== 'strangle'; }); swim(0, 0);
    out[how + (raw ? ' raw' : '')] = hits(log).map((d) => d.from.slice(12) + d.amount).join(' ');
  }
  const spun = (s) => s.split(' ').length, blows = S.squeezes * S.lashes;
  return ok(out.knows === '' && out['knows raw'] === '' && spun(out.still) >= blows && spun(out['still raw']) >= blows && out.fast !== '' && out['fast raw'] !== '', out);
});
tcStory('a-stranglehold-keeps-its-body-whole', "Through a Stranglehold, off the taproot again after it, and beaten in the middle of one, no part of its body goes through another or the taproot, its neck stands out from its top loop without a break, and a stun over and over breaks nothing: the attack goes on to its end.", () => {
  const worst = {}, done = [], start = (how) => startStrangle(undefined, how === 'raw');
  for (const how of ['whole', 'raw', 'beaten', 'stunned']) {
    const B = start(how), C = B.C, id = G().enemies.list.find((e) => e.proxy === B).id, w = worst[how] = { self: 0, tree: 0, stretch: 0, gap: 0, deep: 0, frames: 0 }; let after = 0;
    step(60 * 40, (f) => {
      const a = f * 0.011 + Math.sin(f * 0.02), d = 0.8 + 0.1 * Math.sin(f * 0.03); tp(C.x + Math.sin(a) * d, B.floor + 0.03, C.z + Math.cos(a) * d);
      if (how === 'stunned' && f % 120 === 0) bus.emit('status_applied', { targetId: id, status: 'stun', duration: 1 });
      if (how === 'beaten' && B.nth === 7 && !B.dead) { B.hp = 1; B.damage(5); }
      if (f % 4 === 0) { const g = inItself(B); w.self = Math.max(w.self, g.self); w.tree = Math.max(w.tree, g.tree); if (B.state === 'strangle' || B.dead) w.gap = Math.max(w.gap, g.gap); w.stretch = Math.max(w.stretch, Math.abs(g.long / ((B.model.points.length / 3 - 1) * SEG) - 1)); w.frames++; if (g.self > 0.3) { w.deep++; (w.at ||= {})[B.state + B.sub] = (w.at[B.state + B.sub] || 0) + 1; } }
      return (how === 'beaten' ? B.dead : B.state !== 'strangle') && ++after > 240;
    });
    if (B.state !== 'strangle') done.push(how); for (const k of ['self', 'tree', 'stretch', 'gap']) w[k] = r3(w[k]);
  }
  return ok(done.length === 4 && Object.values(worst).every((w) => w.deep / w.frames < 0.015 && w.tree < 0.35 && w.stretch < 0.25 && w.gap < 2), { done, worst });
});

tcStory('a-stun-breaks-nothing', 'Stunned as each of its attacks begins, the first it does in the fight, and over and over after that while the jelly stands still, it goes on: its body stays whole to the end of every one.', () => {
  const bad = [], done = [], ALL = Object.keys(EVERY_ATTACK.jungle.tanglecrown);
  for (const name of ALL) {
    const B = tangleFight(), id = G().enemies.list.find((e) => e.proxy === B).id; startTangle(name, B); holdJelly();
    const stun = () => bus.emit('status_applied', { targetId: id, status: 'stun', duration: 1 }); stun();
    step(60 * 14, () => { if (Math.floor(B.t) % 2 === 0) stun(); if (![B.hd.x, B.hd.y, B.hd.z, B.ran?.x ?? 0].every(Number.isFinite)) bad.push(name); return B.state !== name; }); if (B.state !== name) done.push(name);
  }
  return ok(!bad.length && done.length === ALL.length, { bad: [...new Set(bad)], done });
});

tcStory('fights-in-combos-on-the-beat', "It fights in the combos its content writes: an attack that isn't a combo's last runs straight on into the next, only the last leaves it open, and every bite, fall, squeeze and slam lands on a beat or half beat of the fight's own song.", () => {
  const out = {}, bad = [], { run, player } = G(), all = CONTENT.bosses.tanglecrown.combos;
  for (const raw of [false, true]) {
    const B = tangleFight(); stub(run, 'song', null);      // (the beats counted in the fight's own time: a song another story left playing runs in real time)
    const C = B.C, go = B.go, runs = []; let gap = 0, most = 0, off = 0, blows = 0, ended = 0, worst = '', open = 0; B.def = CONTENT.bosses.tanglecrown; B.swarms = 9; uncoil(B); B.shedDone = raw; B.go('stalk'); B.combo = [];
    B.go = function (s) { if (s !== 'stalk') { if (this.linking > 0) { runs.at(-1).push(s); most = Math.max(most, gap); } else runs.push([s]); } return go.call(this, s); };
    const { struck, slam } = B, beat = () => Math.abs(run.beat * 2 - Math.round(run.beat * 2)) / 2 * 60 / run.enemies.bpm; let was = 0, squeezed = 0; const by = {};
    const land = (what) => { const d = beat(); blows++; (by[what] ||= []).push(r3(d)); if (d > off) { off = d; worst = what; } };
    step(60 * 60, (f) => {
      const a = f / 60 * 0.6; tp(C.x + Math.sin(a) * 0.8, B.floor + 0.02, C.z + Math.cos(a) * 0.8); gap = B.state === 'stalk' ? gap + 1 : 0;
      if (B.state !== was) squeezed = 0; was = B.state; if (['strike', 'charge', 'noose', 'fell', 'coil', 'slam'].includes(B.state)) { const n = B.state === 'slam' ? +(B.sub === 2) : B.nth; if (n > squeezed && B.state !== 'charge') land(B.state); squeezed = n; }
    });
    B.go = go; const list = all[raw ? 'raw' : 'whole'].map((c) => c.map(([n]) => n)), fits = (c, l) => l.length === c.length && c.every((n, i) => l[i].split('/').includes(n)), odd = runs.slice(0, -1).filter((c) => !list.some((l) => l.length >= c.length && c.every((n, i) => l[i].split('/').includes(n)))), whole = runs.slice(0, -1).filter((c) => list.some((l) => fits(c, l))).length;
    const r = out[raw ? 'raw' : 'whole'] = { runs: runs.map((c) => c.join(' ')), odd, whole, blows, off: r3(off), worst, wait: r3(most / 60), by }; if (odd.length || whole < runs.length * 0.6 || off > 0.05 || blows < 12 || most > 96) bad.push(raw);
  }
  return ok(!bad.length, { bad, ...out });
});

tcStory('no-lane-goes-unseen', "Strike, Charge and Slam never go off unmarked: wherever the jelly swims, right behind it too, the lane is seen for a third of a second or more before it hits.", () => {
  const B = tangleFight(), C = B.C, P = G().player.position; uncoil(B); let least = 999, n = 0, seen = 0, went = null;
  for (let i = 0; i < 15; i++) {
    startTangle(['strike', 'charge', 'slam'][i % 3], B); let a = B.yaw + Math.PI * (0.6 + i * 0.37), way = i % 2 ? 1 : -1;
    for (let f = 0, was = 0; f < 60 * 8 && B.state !== 'stalk'; f++) {
      a += way * 0.012; tp(C.x + Math.sin(a) * (0.5 + 0.06 * i), B.floor + 0.02, C.z + Math.cos(a) * (0.5 + 0.06 * i)); step(1);
      if (B.sub === 0 && B.lane?.floor.visible) seen++; if (was === 0 && B.sub === 1) { n++; if (seen < least) { least = seen; went = [B.state, i]; } } if (B.sub) seen = 0; was = B.sub;
    }
  }
  return ok(n >= 20 && least >= 20, { n, least, went });
});

tcStory('never-the-same-round', "It picks what suits where the jelly is, never the same twice running, and uses all it has: over 60 picks from all over the Hollow, every attack comes up.", () => {
  const B = tangleFight(), C = B.C, got = {}; let twice = 0, last = ''; B.shedDone = true; uncoil(B);
  for (let i = 0; i < 60; i++) { const a = i * 2.4, d = 0.5 + (i * 0.618 % 1); let x = C.x + Math.sin(a) * d, z = C.z + Math.cos(a) * d; tp(x, B.floor + 0.05, z); step(12); const pick = B.choose(G().player.position); got[pick] = (got[pick] || 0) + 1; if (pick === last && pick !== 'spit') twice++; last = pick; }
  return ok(Object.keys(EVERY_ATTACK.jungle.tanglecrown).every((n) => got[n]) && !twice, { got, twice });
});

tcStory('presses-the-jelly', "It keeps coming: with each of its attacks played once and the wait before it, it strikes at the jelly at least 41 times a minute whole and 46 raw, every Shot fan and shock counted.", () => {
  const S = SK(), out = {}, B = tangleFight(), { mark, quake } = B; let blows = 0;
  B.mark = function (shape, ...a) { blows++; return mark.call(this, shape, ...a); }; B.quake = function (...a) { blows++; return quake.apply(this, a); };
  B.throwPod = () => {};                                    // (the pods come with the tail's own blows)
  for (const raw of [false, true]) {
    let n = 0; blows = 0; B.shedDone = raw;
    for (const name of Object.keys(EVERY_ATTACK.jungle.tanglecrown)) { if (name === 'burrow' && !raw) continue; startTangle(name, B); n += through(B, 60 * 14) + 60 * (raw ? S.stalk.angryTime : S.stalk.time); if (name === 'spit') blows += S.spit[raw ? 'rawTimes' : 'times']; }
    out[raw ? 'raw' : 'whole'] = r3(blows / (n / 3600));
  }
  return ok(out.whole >= 41 && out.raw >= 46, out);
});

tcStory('swarms-at-three-marks', "At 75, 50 and 25% of its Health the walls split and 8 roaches pour out of the gaps at the jelly: three swarms a fight, never a fourth.", () => {
  const B = tangleFight(), { enemies } = G(), count = () => enemies.list.filter((e) => !e.dead && !e.proxy && e.type === 'roach').length, got = [];
  for (const k of [0.74, 0.49, 0.24, 0.1]) { B.hp = B.maxHp * k; step(60); got.push(count()); for (const e of enemies.list) if (!e.dead && !e.proxy) enemies.kill(e, true); step(2); }
  const n = SK().swarm.roaches;
  return ok(got[0] === n && got[1] === n && got[2] === n && got[3] === 0 && B.swarms === 3, { got, swarms: B.swarms });
});

tcStory('sheds-at-half', "At half Health it sheds: it can't be hurt while it tears free, its husk stays where it lay and stops the jelly like its body does, and afterwards it is raw and strikes more in a row.", () => {
  const B = tangleFight(); uncoil(B); B.hp = B.maxHp * 0.49; step(2);
  const shedding = B.state === 'shed', hp = B.hp; B.damage(50); const immune = B.hp === hp;
  step(60 * (SK().shed.time + 0.3));
  const husk = !!B.husk && B.model.husk.visible, raw = B.angry && B.model.uniforms.uShed.value > 0.9;
  // the husk is solid
  const h = B.husk, at = lowest(h, 4), { player } = G(); tp(h[at] + 0.01, B.floor + 0.01, h[at + 2]); const push = B.solid(player).length();
  // more strikes in a row
  let strikes = 0, wasSub = -1; tangleHold(B, 0.45); B.go('strike');
  for (let i = 0; i < 60 * 10 && B.state === 'strike'; i++) { step(1); if (B.sub === 1 && wasSub !== 1) strikes++; wasSub = B.sub; }
  return ok(shedding && immune && husk && raw && push > 0.5 && strikes === SK().strike.rawTimes, { shedding, immune, husk, raw, push: r3(push), strikes });
});

tcStory('its-body-is-solid', "Its body stops the jelly: swimming into it pushes the jelly back out; up in a jump over it, nothing does.", () => {
  const B = tangleFight(), { player } = G(), p = B.model.points; uncoil(B); const i = 3 * 64;   // (the middle of it, lying on the floor)
  tp(p[i] + 0.01, B.floor + 0.01, p[i + 2]); const inSide = B.solid(player).length();
  player.position.y = p[i + 1] + 0.12; const above = B.solid(player).length();
  return ok(inSide > 0.3 && above === 0, { inSide: r3(inSide), above });
});

// how deep a part of its body is in another part of it (`self`), or in the taproot (`tree`), as shares of how thick they are there; and how long it is from end to end (m)
function inItself(B) {
  const p = B.model.points, n = p.length / 3, C = B.C, r = Float32Array.from({ length: n }, (_, i) => girth(i / (n - 1)) * B.model.fat[i]); let self = 0, tree = 0, long = 0, gap = 0;
  // (a bend squeezes what lies within 0.4 m of itself along it a little, so that may press 0.1 more)
  for (let i = 0; i < n; i++) {   // (what is down its burrow isn't looked at, unless it cuts into a part that isn't: nobody sees it)
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    if (y > B.floor) tree = Math.max(tree, (tapR(y - B.floor) + r[i] - Math.hypot(x - C.x, z - C.z)) / r[i]);
    if (i) { const l = Math.hypot(x - p[i * 3 - 3], y - p[i * 3 - 2], z - p[i * 3 - 1]); long += l; gap = Math.max(gap, l / SEG); }
    for (let j = i + 6; j < n; j++) { const R = r[i] + r[j]; if ((j - i) * SEG > R * 1.7 && (y > B.floor || p[j * 3 + 1] > B.floor)) self = Math.max(self, 1 - Math.hypot(x - p[j * 3], y - p[j * 3 + 1], z - p[j * 3 + 2]) / R - (j - i < 12 ? 0.1 : 0)); }
  }
  return { self, tree, long, gap };
}
tcStory('never-goes-through-itself', "Through a whole fight, unwinding from the taproot, every attack, the shed and the climb home, no part of its body is inside another part of it or the taproot, and it keeps its own length: it lies over itself where it crosses. Its tail swings round to each lane it falls down, and never snaps there.", () => {
  fresh({ bubbles: false, lash: false, elites: false, hurt: false });
  const { run, player } = G(); run.startBossIntro(); step(60 * 4, () => run.phase === 'boss' && run.boss);
  const B = run.boss, p = B.model.points, n = p.length / 3, C = B.C, seen = {}, worst = { self: 0, tree: 0, stretch: 0, high: 0, snap: 0 }, bad = {}, tip = [0, 0];
  let frames = 0, deep = 0, a = B.look;
  step(60 * 90, (f) => {
    // the jelly swims round it, now nearer, now further
    a += 0.006 + 0.012 * Math.sin(f * 0.004); const d = 0.95 + 0.4 * Math.sin(f * 0.0062); tp(C.x + Math.sin(a) * d, B.floor + 0.05, C.z + Math.cos(a) * d);
    if (!B.immune) { B.hp -= B.maxHp / (60 * 55); if (B.hp <= 0) B.damage(1); }
    seen[B.state] = (seen[B.state] || 0) + 1;
    const tx = p[n * 3 - 3], tz = p[n * 3 - 1]; if (B.state === 'fell' && B.sub === 0) worst.snap = Math.max(worst.snap, Math.hypot(tx - tip[0], tz - tip[1])); tip[0] = tx; tip[1] = tz;   // (m its tip goes in a frame)
    if (f % 3) return B.dead && B.st > 4;
    const { self, tree, long } = inItself(B); frames++; worst.high = Math.max(worst.high, B.lift.reduce((m, v, i) => (i > B.stood ? Math.max(m, v) : m), 0));   // (how far it is lifted over itself: a loop or two, never a heap)
    if (self > 0.3) { deep++; bad[B.state] = (bad[B.state] || 0) + 1; }
    worst.self = Math.max(worst.self, self); worst.tree = Math.max(worst.tree, tree); worst.stretch = Math.max(worst.stretch, Math.abs(long / ((n - 1) * SEG) - 1));
    return B.dead && B.st > 4;
  });
  const all = ['rise', 'stalk', 'shed', 'death'].every((s) => seen[s]) && Object.keys(seen).length >= 9;
  return ok(all && deep / frames < 0.015 && worst.tree < 0.35 && worst.stretch < 0.25 && worst.high < 0.65 && worst.snap < 0.6, { frames, deep, bad, selfWorst: r3(worst.self), treeWorst: r3(worst.tree), stretchWorst: r3(worst.stretch), highWorst: r3(worst.high), snapWorst: r3(worst.snap), seen });
});

// play with these deaths remembered ([what killed it, its jelly type, its colour], the last first), and put this browser's own back after
const withDeaths = (dead, play) => async () => {
  const was = localStorage.getItem(DEATHS_KEY); localStorage.removeItem(DEATHS_KEY);
  try { for (const [by, jelly, color] of dead.slice().reverse()) remember({ place: 'jungle', by, jelly, look: color ? { color } : null }); return await play(); }
  finally { if (was === null) localStorage.removeItem(DEATHS_KEY); else localStorage.setItem(DEATHS_KEY, was); }
};
const DEAD = [['roach', 'ice', '#8fb4ff'], ['tanglecrown', 'poison', '#8be36a'], ['tanglecrown', 'normal', null]];
// its fangs stuck, the jelly 0.4 m from the first of its lights and nothing having hit it on the way: the light its side is cracked over, if any
function openUp(B) { const { run } = G(); run.iFrames = 1e9; startTangle('strike', B, true); step(60 * 8, () => { if (B.sub === 1 && B.nth === B.times(SK().strike) - 1) { const { x, z } = B.lights.list[0].at, a = Math.atan2(B.C.x - x, B.C.z - z); tp(x + Math.sin(a) * 0.4, B.floor + 0.05, z + Math.cos(a) * 0.4); } return B.opening; }); run.iFrames = 0; return B.lights.shown; }
const touch = (L) => { tp(L.at.x, L.at.y - 0.045, L.at.z); step(1); };

tcStory('your-dead-are-its-lights', "The first of the seven lights in its flanks are the player's own dead in their own colours, those it killed first; the rest are nobody's, and with no deaths all seven are. They are part of its body's one draw.", withDeaths(DEAD, () => {
  const of = (B) => B.lights.list.map((L) => (L.own ? '#' + L.color.getHexString() : 'nobody')), B = tangleFight(), mine = of(B), U = B.model.uniforms, meshes = B.model.holder.children.length;
  const drawn = B.lights.list.every((L) => { const c = L.color.clone().convertSRGBToLinear(), k = U.uKin.value[L.i]; return Math.abs(c.r - k.x) + Math.abs(c.g - k.y) + Math.abs(c.b - k.z) < 1e-4 && k.w > 0.5 && L.size > 0.08; });
  localStorage.removeItem(DEATHS_KEY); const none = of(tangleFight());
  return ok(mine.slice(0, 3).join() === `#8be36a,${LOOK.color('type-normal', '')},#8fb4ff` && mine.slice(3).every((c) => c === 'nobody') && mine.length === LIGHTS && none.every((c) => c === 'nobody') && none.length === LIGHTS && drawn && meshes === 5, { mine, none, drawn, meshes });
}));

tcStory('a-freed-light-takes-a-hit', "In an opening its side cracks over one light, the player's own dead first, and shuts again after `offer` s. Touched, that one comes loose and swims with the jelly, and no other is offered meanwhile; it takes the next hit whole, shove and all, and is out for the fight. The hit after that costs Health.", withDeaths(DEAD, () => {
  const B = tangleFight({ hurt: true }), { run, player } = G(), A = B.lights, S = SK().lights, crack = B.model.uniforms.uCrack.value, out = (state) => A.list.filter((L) => L.state === state).length;
  const one = openUp(B); step(1); const offered = { own: one?.own, open: B.opening, cracked: crack.w > 0, many: out('offered') };
  run.iFrames = 1e9; const x = B.C.x - one.at.x, z = B.C.z - one.at.z, d = Math.hypot(x, z) || 1; tp(B.C.x + x / d, B.floor + 0.05, B.C.z + z / d); step(Math.ceil(S.offer * 60) + 2); const shut = !A.shown && !A.mate && one.state === 'held' && crack.w === 0;
  const L = openUp(B); touch(L); const loose = A.mate === L && !A.shown; run.iFrames = 1e9; step(60); const beside = L.at.distanceTo(player.position), again = !!openUp(B) || out('with') !== 1;
  run.health = run.S.health; run.shield.hp = 0;
  const hit = () => { const was = run.health, push = record('knockback'); run.iFrames = 0; B.struck(5, B.pos.clone(), 1, 'strike', player); return { cost: was - run.health, shoved: push.filter((k) => k.targetId === PLAYER).length }; };
  const first = hit(), left = B.leaves()[L.i], second = hit(); step(60);
  return ok(offered.own && offered.open && offered.cracked && offered.many === 1 && shut && loose && beside < 0.16 && !again && first.cost === 0 && first.shoved === 0 && left === 'used' && !A.mate && second.cost > 0 && second.shoved === 1 && L.size === 0, { offered, shut, loose, beside: r3(beside), again, first, left, second, size: L.size });
}));

tcStory('comes-out-of-the-dark', "The jelly wakes in the dark with its own light and the Tanglecrown goes round it: nothing on the screen, the jelly held, the Hollow near black. Its head comes up over the jelly, its crown opens, the light comes back; only then is its name said, once, with its sound, and the jelly let go.", () => {
  fresh({ bubbles: false, lash: false, elites: false });
  const { run, player, APT: { renderer } } = G(), bright = renderer.toneMappingExposure, cards = [], off = bus.on('title_card', (c) => cards.push(c.title)); let sounds = 0; stub(sfx, 'bossEntrance', () => { sounds++; });
  run.startBossIntro(); step(60 * 4, () => run.phase === 'boss' && run.boss);
  const B = run.boss, P = player.position, from = P.clone(); let round = 0, was = null, near = 9, dark = 1, early = 0, moved = 0, frames = 0, flare = 0, up = 0;
  step(60 * 8, () => {
    if (!B.cut && frames) return true; if (!B.cut) return false; frames++;
    const a = Math.atan2(B.lead.x - P.x, B.lead.z - P.z); if (was !== null) round += Math.abs(Math.atan2(Math.sin(a - was), Math.cos(a - was))); was = a;
    near = Math.min(near, Math.hypot(B.lead.x - P.x, B.lead.z - P.z)); dark = Math.min(dark, renderer.toneMappingExposure / bright); if (cards.length || sounds) early++;
    moved = Math.max(moved, P.distanceTo(from)); flare = Math.max(flare, B.flare); up = Math.max(up, B.hd.y - B.floor);
  });
  const inView = () => { const C = G().APT.camera, v = B.hd.clone(); C.updateMatrixWorld(); v.project(C); return v.z < 1 && Math.abs(v.x) < 1; };
  step(1); const faced = inView(); off(); const said = cards.join() === 'THE TANGLECROWN' && sounds === 1, back = renderer.toneMappingExposure === bright && !B.model.uniforms.uWhole.value;
  return ok(frames > 240 && frames < 420 && round > 3 && near > 0.25 && dark < 0.15 && !early && moved < 0.05 && flare > 0.9 && up > 0.22 && said && back && faced && !B.cut, { faced, frames, round: r3(round), near: r3(near), dark: r3(dark), early, moved: r3(moved), flare: r3(flare), up: r3(up), cards, sounds, back });
});

tcStory('its-coming-can-be-hurried-and-left', "A press hurries it along, and is no hop after it. A run begun again in the middle of it has its light back, and with Reduce effects it is short, and not so dark.", () => {
  for (const name of ['AudioContext', 'webkitAudioContext']) stub(window, name, undefined);
  const { run, input, player, hud, APT: { renderer } } = G(), full = renderer.toneMappingExposure, begin = (calm = false) => { fresh({ bubbles: false, lash: false, elites: false }); stub(juice, 'calm', calm); run.startBossIntro(); step(60 * 4, () => run.boss?.cut); }, long = () => { let n = 0, dark = 1; for (; n < 500 && run.boss.cut; n++) { step(1); dark = Math.min(dark, renderer.toneMappingExposure / full); } return { n, dark: r3(dark) }; };
  begin(); step(30); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })); input.jumpQueued = true; const quick = long(), y = player.position.y; step(12); const hop = player.position.y - y;
  begin(); step(60); const mid = renderer.toneMappingExposure / full; fresh(); step(3); const back = renderer.toneMappingExposure === full && !hud.el.hidden;
  begin(true); const calm = long();
  return ok(quick.n < 120 && hop < 0.02 && mid < 0.5 && back && calm.n < 200 && calm.dark > 0.4, { quick, hop: r3(hop), mid: r3(mid), back, calm });
});

tcStory('flowers-open-along-it', "Healed, the jungle's own flowers open along its back as the light runs up it, and it takes them with it up the taproot, out of sight, before the scene is over.", () => {
  const B = tangleFight(), F = B.hollow.flowers, before = F.mesh.visible, open = () => { let n = 0; for (let i = 5; i < F.data.array.length; i += 8) if (F.data.array[i] > 0.9) n++; return n; };
  const { player, tpc, APT } = G(); tpc.yaw = Math.atan2(player.position.x - B.C.x, player.position.z - B.C.z) + Math.PI;      // (the last hit, its back to the tree)
  B.damage(B.hp + 10); step(60); const early = open(); step(60 * 2.6); const v = B.C.clone().setY(B.floor + 0.2); APT.camera.updateMatrixWorld(); v.project(APT.camera); const seen = v.z < 1 && Math.abs(v.x) < 0.8; const all = open(); let off = 0; const p = B.model.points, A = F.data.array;
  for (let i = 0; i < A.length; i += 8) { let d = 9; for (let j = 0; j < p.length; j += 3) d = Math.min(d, Math.hypot(A[i] - p[j], A[i + 1] - p[j + 1], A[i + 2] - p[j + 2])); off = Math.max(off, d); }
  step(Math.round(60 * (B.outro / 1000 - 3.6 - 0.3))); let low = 9; for (let j = 1; j < p.length; j += 3) low = Math.min(low, p[j] - B.floor);
  tangleFight(); const gone = !F.mesh.visible;
  return ok(seen && !before && early < all && all === A.length / 8 && off < 0.25 && low > 1 && gone, { seen, before, early, all, of: A.length / 8, off: r3(off), low: r3(low), gone });
});

tcStory('its-lights-fly-home', "Beaten, only the lights it still has fly home, the one swimming with the jelly too: `leaves()` calls those whole and the one that took a hit used, and the run keeps that. They are gone before its climb is over, and the next fight begins with all seven.", withDeaths(DEAD, () => {
  const B = tangleFight(), A = B.lights, free = () => { const L = openUp(B); touch(L); return L; }, spent = free(); A.take(); const mate = free();
  B.damage(B.hp + 10); step(2); const left = B.leaves(), told = G().run.selves.slice(-LIGHTS).join() === left.join(), up = A.list.map(() => 0);
  step(60 * 3.7, () => { for (const L of A.list) if (L.state === 'home' && L.size > 0) up[L.i] = Math.max(up[L.i], L.at.y - B.floor); });
  const gone = A.list.every((L) => L.size === 0), flew = A.list.every((L) => (L === spent ? up[L.i] === 0 : up[L.i] > 1)), next = tangleFight();
  return ok(spent !== mate && left.length === LIGHTS && left.filter((v) => v === 'used').length === 1 && left[spent.i] === 'used' && left[mate.i] === 'whole' && told && gone && flew && next !== B && next.leaves().every((v) => v === 'whole') && !next.lights.mate, { left, told, gone, up: up.map(r3) });
}));

tcStory('beaten-climbs-the-taproot', "Beaten, the fight ends at once; it climbs the Elderbell's taproot and coils round it, the Elderbell's light running up it from the tail, and no Warning is left. Only then does the run go on: a Legendary Treasure for act 2.", async () => {
  const B = tangleFight(), { run } = G(); tangleHold(B, 0.45); B.go('strike'); step(20);
  B.outro = 400; B.damage(B.hp + 10); step(60 * 3);
  const U = B.model.uniforms, lead = B.lead, H = G().APT.jungle.hollow, near = Math.hypot(lead.x - H.center.x, lead.z - H.center.z);
  const climbed = B.dead && run.bossWon && U.uHeal.value > 0.3 && near < 0.35 && !shownWarnings().floor.length, info = { dead: B.dead, won: run.bossWon, heal: r3(U.uHeal.value), near: r3(near), up: r3(lead.y - H.y) };
  // past the hand-off (its `outro`)
  for (let i = 0; i < 60 && run.phase === 'boss'; i++) { run.pendingLevels = 0; run.ui.close(); step(30); await new Promise((r) => setTimeout(r, 100)); }   // (the hand-off waits in real time, and for the level its XP gave; then the way out of the jungle plays: jungle-leaving.js)
  const stayed = run.stage.test === true && run.phase === 'metamorph' && /the Acidic Bog/.test(run.ui.modal?.innerText || '') && localStorage.getItem('jellyrun.run') === null; run.ui.close();
  return ok(climbed && stayed, { ...info, stayed, phase: run.phase, stage: run.stage.id });
});
