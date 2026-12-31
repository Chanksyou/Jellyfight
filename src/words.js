// The game's vocabulary: every behaviour word the content files (content/*.kdl) can use,
// each defined exactly once. A word has a one-line `doc`, its positional `args`, its named
// `props` (with defaults), and `make`, which returns what the word does.
//
// Enemy words run every frame for every bug that uses them, in the order the bug lists them.
// A word's tick gets the bug `e`, the frame `c` and the Enemies system `en`:
//   c.dt, c.t           frame time, seconds into the night
//   c.pc                the jelly's middle (Vector3); c.foot where it stands
//   c.toP, c.dist       from the bug to the jelly, and how far
//   c.flatDir, c.flat   the same, flat on the floor (unit vector, meters)
//   c.slow              1 normally, 0.55 slowed, 0 frozen or stunned
//   c.speed, c.dir      ground bugs: set these and the bug walks that way (collision included)
//   c.beat              the song's beat now (run.js keepTime); c.wait: an attack can't start this frame (the attack gap, or on-beat): start one through go(c)
// Flying words move the bug themselves and set `fly`.
//
// To teach the game a new behaviour: add a word here (small, one job), use it in a .kdl file,
// and add a story (src/stories/<area>.js) that proves it.
import * as THREE from 'three';
import { hitSpot } from './collision.js';
import { LOOK } from './look.js';
import { STYLES, TIERS, knobs } from './attack-motion.js';
import { CONTENT } from './content.js';   // bad-night checks the Boss has a Bad Night (read when a Pressure compiles, after the Bosses)
const WALL_HIT = hitSpot();   // a dive's or bite's wall ahead, cast every frame (World.cast `out`: no hit allocated)

const _away = new THREE.Vector3(), _spot = new THREE.Vector3(), _want = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), _lead = new THREE.Vector3(), LEAD_PROBE = [0.12, 0.25, 0.4];   // (the Mantis's lead: how far along it the floor map must reach)
const RHYTHM_FROM = () => LOOK.num('bug-rhythm-from', 0.5), SIDE_AFTER = 3;   // rhythms only farther out than this (m); a ranged bug side-steps after holding this long (s)
const FILE_PULL = 3, FAN_SPEED = 0.6;   // how hard a file's leader pulls a bug round, and how fast a fan slides (of its speed)
// Where a rotor flung now should go: you, led by `lead` of the way you will move before it arrives (its flight time, found in two steps, no more than WHIRL_LEAD_MAX)
function aimAhead(e, c, en, p) {
  e.whirlAt.copy(c.pc);
  const v = p.lead ? en.player?.velocity : null;
  if (!v || v.x * v.x + v.z * v.z < 1e-4) return;
  let t = 0;
  for (let i = 0; i < 2; i++) t = Math.min(WHIRL_LEAD_MAX, Math.hypot(c.pc.x + v.x * t - e.pos.x, c.pc.z + v.z * t - e.pos.z) / p.speed);
  e.whirlAt.x += v.x * t * p.lead; e.whirlAt.z += v.z * t * p.lead;
}
const WHIRL_LEAD_MAX = 1.5;
// turns a bug on the spot toward `yaw`, at most `most` radians a second
function swing(e, yaw, most, dt) {
  const d = yaw - e.root.rotation.y;
  e.root.rotation.y += THREE.MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-12 * dt)), -most * dt, most * dt);
}
const LEAD_NEAR = 0.1, SWAP_LEAD = 0.3, JERK_SHARE = 0.2;   // the part of each `jerk` run the bug spends turning
const FLIT_SNAP = 16, FLIT_ACCEL = 9, _flitV = new THREE.Vector3();   // the flit word: its spring (radians a second), how quickly a mosquito answers each swerve and dart; and the most its speed changes (m/s a second), so a dart eases in
const STEER_EASE = 8;   // how fast a walking bug's heading follows the floor map's way (per second): no jitter between squares
// An attack word starts its attack only through go(c): false while c.wait (the attack gap, or on-beat off the beat), and a start
// or a wait held by the gap is noted for enemies.js (c.start, c.want), so two bugs never start their attacks together
const go = (c) => { if (!c.wait) return (c.start = true); if (c.gapped) c.want = true; return false; };
const broodCount = (en, e) => { let n = 0; for (const x of en.list) if (!x.dead && x.motherId === e.id) n++; return n; };   // a nest's live brood (the brood word)

export const ENEMY_WORDS = {
  'death-motion': {
    doc: 'On death, leaves a harmless body that `style` animates (crumple, flutter, shell, belly-up, pop-shell, eye-pop, bead-scatter, curl-pop, lantern-pop, skin-shed, paper-crush, unravel) with optional `weight` (light, mid, heavy). Rewards and removal from combat are immediate.',
    args: ['style'],
    props: { weight: 'mid' },
    make: ([style], p) => {
      const styles = ['crumple', 'flutter', 'shell', 'belly-up', 'pop-shell', 'eye-pop', 'bead-scatter', 'curl-pop', 'lantern-pop', 'skin-shed', 'paper-crush', 'unravel'];
      if (!styles.includes(style)) throw new Error(`death-motion style must be one of ${styles.join(', ')}`);
      if (!['light', 'mid', 'heavy'].includes(p.weight)) throw new Error('death-motion weight must be light, mid or heavy');
      return { init(e) { e.deathMotion = style; e.deathWeight = p.weight; } };
    },
  },
  'hard-shell': {
    doc: 'Its body is a hard shell (chitin): a direct hit on it adds a soft crisp tick over the hit sound (sound only: never the damage).',
    make: () => ({ init(e) { e.hardShell = true; } }),
  },
  'attack-motion': {
    doc: 'Its attack moves in `style` (lunge, throw, pounce, swipe, roll or nip: a bug that only touches you, with no attack word), with juice as big as its `tier` (fodder, light, mid or heavy): src/attack-motion.js, numbers in content/look.css (--bug-attack-*). Only how it looks: never when or where it hits.',
    args: ['style'],
    props: { tier: 'light' },
    make: ([style], p) => {
      if (!STYLES.includes(style)) throw new Error(`attack-motion style must be ${STYLES.join(', ')}`);
      if (!TIERS.includes(p.tier)) throw new Error(`attack-motion tier must be ${TIERS.join(', ')}`);
      return { attackMotion: { style, tier: p.tier } };
    },
  },
  chase: {
    doc: 'Walks at you at `speed` m/s, round the furniture by the floor map and spreading round other bugs (straight at you where the map has nothing). With `stop` (m), a ranged bug keeps its distance: it stops that far from you and backs away (at `back` times its speed) when you come closer than 3/4 of it. With `weave` (radians), it snakes from side to side as it comes, `rate` swings a second. With `turn` (radians a second), it can only turn that fast, so it swings round in arcs instead of pivoting. Rhythm, each bug out of step with the rest, and only while it is farther than --bug-rhythm-from from you (closer in it walks as ever): with `bursts` (s) it walks in bursts, going for `go` of each burst at 1/`go` of its speed and standing dead still the rest, so its average speed is `speed`; with `rush` (m) it walks a straight line at `stalk` times its speed while its body rocks `sway` radians (the model draws it; the path stays straight) until that close, then `rushx` times; with `side` (m/s) a ranged bug that has held at `stop` for a while side-steps instead of standing; with `hug` it keeps to the edges of furniture and walls while far from you. With `lead` (s) it cuts you off: it heads for where you will be, your position plus your velocity times the time it would take to reach you (no more than `lead`), until it is within its attack range, then straight at you. A file: with `file` (m) it follows the nearest bug of its own kind ahead of it (nearer you) within that distance, and with `fan` (m) a ranged bug holding at `stop` side-steps away from its own kind closer than that, so they stand in a line, not a stack.',
    args: ['speed'],
    props: { stop: 0, back: 0.6, weave: 0, rate: 2.5, turn: 0, bursts: 0, go: 0.85, rush: 0, stalk: 1, rushx: 1.5, sway: 0, side: 0, hug: 0, file: 0, fan: 0, lead: 0 },
    make: ([speed], p) => ({
      ground: true,
      sway: p.sway,   // (stories: the angle its body rocks)
      tick(e, c, en) {
        // where it heads for: you, or (lead) where you will be, till it is in attack range
        let toward = c.flatDir;
        const v = p.lead && !c.lured ? en.player?.velocity : null;
        if (v && v.x * v.x + v.z * v.z > 1e-4 && c.flat > e.T.reach + e.r + LEAD_NEAR) {
          const t = Math.min(p.lead, c.flat / Math.max(speed * (p.rush && c.flat > p.rush ? p.stalk : 1), 0.05));   // Reynolds' pursuit: the time it would take to get there, capped
          toward = _lead.set(c.pc.x + v.x * t - e.pos.x, 0, c.pc.z + v.z * t - e.pos.z);
          if (toward.lengthSq() > 1e-8) toward.normalize(); else toward = c.flatDir;
          // never into furniture or a wall: the floor map must reach three points along the way (else it chases where you are)
          const N = en.nav;
          if (toward !== c.flatDir && N) for (let i = 0; i < LEAD_PROBE.length; i++) if (N.distAt(e.pos.x + toward.x * LEAD_PROBE[i], e.pos.y, e.pos.z + toward.z * LEAD_PROBE[i], e.r) === Infinity) { toward = c.flatDir; break; }
        }
        // round the furniture by the floor map (bug-nav.js), easing from the way it was going; straight at a decoy, or where the map has nothing
        if (!c.lured && en.nav?.steer(e, en.list, toward, c.dir, p.hug)) {
          const h = (e.navDir ||= c.dir.clone());
          h.lerp(c.dir, 1 - Math.exp(-STEER_EASE * c.dt));
          if (h.lengthSq() < 1e-6) h.copy(c.dir);
          c.dir.copy(h.normalize());
        } else { c.dir.copy(toward); e.navDir?.copy(toward); }
        if (p.weave) c.dir.applyAxisAngle(UP, Math.sin(c.t * p.rate * Math.PI + e.phase) * p.weave);
        if (p.turn) {
          // its heading swings toward where it wants to go, no faster than `turn`
          const h = (e.heading ||= c.dir.clone()), cur = Math.atan2(h.x, h.z);
          let d = Math.atan2(c.dir.x, c.dir.z) - cur;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          const a = cur + THREE.MathUtils.clamp(d, -p.turn * c.dt, p.turn * c.dt);
          c.dir.copy(h.set(Math.sin(a), 0, Math.cos(a)));
        }
        if (p.file && c.flat > (p.stop || 0) * 1.5) {   // a file: head for the nearest of its own kind that is nearer you, within `file`
          let best = p.file * p.file, bx = 0, bz = 0;
          for (let n = 0; n < en.list.length; n++) {
            const o = en.list[n];
            if (o === e || o.dead || o.type !== e.type || o.under) continue;
            const dx = o.pos.x - e.pos.x, dz = o.pos.z - e.pos.z, d2 = dx * dx + dz * dz;
            if (d2 >= best || d2 < 1e-8 || (o.pos.x - c.pc.x) ** 2 + (o.pos.z - c.pc.z) ** 2 >= c.flat * c.flat) continue;
            best = d2; bx = dx; bz = dz;
          }
          if (best < p.file * p.file) { const l = Math.sqrt(best); c.dir.x += bx / l * FILE_PULL; c.dir.z += bz / l * FILE_PULL; c.dir.normalize(); }
        }
        c.speed = speed * c.slow; e.walkSpeed = speed;   // (climbs walks it to a side at this)
        e.backing = e.resting = false;
        const far = c.flat > RHYTHM_FROM();
        e.rock = p.sway && far && c.flat > p.rush ? p.sway : 0;   // the body rocks in place (critters.js), the path doesn't bend
        if (p.bursts && far) {   // go for `go` of each burst, faster by the same share, stand the rest: the same distance in the end
          const on = (c.t / p.bursts + e.phase * 0.159) % 1 < p.go;
          c.speed *= on ? 1 / p.go : 0; e.resting = !on;
        }
        if (p.rush && far) c.speed *= c.flat < p.rush ? p.rushx : p.stalk;
        if (!p.stop || c.flat > p.stop || (en.crawl && !c.lured && !en.sees(c.pc, e))) return;   // (on open hills it keeps coming till it has you in sight: no use standing under a cliff)
        if (c.flat < p.stop * 0.75) e.holdT = 0;
        if (c.flat < p.stop * 0.75) { c.dir.negate(); c.speed *= en.crawl?.drops(e, c.dir) ? 0 : p.back; e.backing = true; }   // too close: back off (and still faces you), though not over a cliff's edge
        else {                                                                  // in range: hold, or side-step slowly once it has held a while
          c.speed = 0; e.resting = false; e.holdT = (e.holdT || 0) + c.dt;
          if (p.fan) {   // a neighbour of its own kind too close: slide along the ring round you, away from it
            let best = p.fan * p.fan, side = 0;
            for (let n = 0; n < en.list.length; n++) {
              const o = en.list[n];
              if (o === e || o.dead || o.type !== e.type || o.under) continue;
              const dx = o.pos.x - e.pos.x, dz = o.pos.z - e.pos.z, d2 = dx * dx + dz * dz;
              if (d2 >= best) continue;
              best = d2; side = -(dx * -c.flatDir.z + dz * c.flatDir.x) || e.phase - 5;   // (exactly on top of each other: either way, by its own phase)
            }
            if (side) { c.dir.set(-c.flatDir.z, 0, c.flatDir.x).multiplyScalar(side > 0 ? 1 : -1); c.speed = speed * FAN_SPEED * c.slow; e.backing = true; }
          }
          if (p.side && e.holdT > SIDE_AFTER) { c.dir.set(-c.flatDir.z, 0, c.flatDir.x).multiplyScalar(Math.sin(c.t * 0.5 + e.phase) > 0 ? 1 : -1); c.speed = p.side * c.slow; e.backing = true; }
        }
      },
    }),
  },

  climbs: {
    doc: 'Climbs after you: while you are up on furniture it walks to a side it can climb (the floor map\'s climb links, src/bug-climb.js) and goes straight up it at `speed` m/s, its body flat to the side and its legs walking, then over onto the top. While climbing it can be hit and still hurts to touch, but can\'t start an attack; knocked off the side it falls. List it after the walking word and before its attack word. With `wall` (0 to 1), that share of its arrivals (content/waves.kdl arrive) come down a wall instead, in view: it starts 30 to 50 cm up a wall near the floor spot it would have come to, goes head-down at this speed (2 to 3 s), can be hit and hurts to touch, but starts no attack until it is on the floor. With `drop` (0 to 1), that share instead lower on a silk thread: it starts out of view up in the air above a floor spot and slides down the thread at the look value spider-drop-speed, hurting to touch and open to hits, starting no attack until it lands, when it lets go and walks.',
    args: ['speed'],
    props: { wall: 0, drop: 0 },
    make: ([speed], p) => ({
      dropShare: p.drop,   // the share of its arrivals that lower on a thread (run.js arriveFrom)
      wallShare: p.wall,   // the share of its arrivals that come down a wall (run.js arriveFrom)
      tick(e, c, en) {
        const K = e.climb, C = en.crawl ? null : en.nav?.climb;   // (on open hills it just walks up things: bug-crawl.js)
        if (K) {
          c.wait = true; c.gapped = false; c.speed = 0;   // no attack starts on a side (and it holds no place in the attack gap)
          const off = Math.hypot(e.pos.x - K.x, e.pos.z - K.z) > 0.012;   // knocked off the side
          if (off) { en.letGo(e); return; }
          const s = speed * c.slow * c.dt;
          e.vel.set(K.dx * speed * c.slow * (K.down ? -1 : 1), 0, K.dz * speed * c.slow * (K.down ? -1 : 1)); e.vy = 0;   // (its legs walk at the climbing speed)
          if (K.drop) {   // a thread arrival: down the silk to the floor, body upright, then it lets go and walks
            e.pos.y = Math.max(K.floor, e.pos.y - LOOK.num('spider-drop-speed', 0.35) * c.slow * c.dt); e.vy = 0;
            if (e.pos.y <= K.floor) en.letGo(e, true);
          } else if (K.down) {   // a wall arrival: head down the face to the floor, then it walks
            e.pos.y = Math.max(K.floor, e.pos.y - s);
            e.climbK = Math.min(1, e.climbK + c.dt * 6);
            if (e.pos.y <= K.floor) en.letGo(e, true);
          } else if (K.up) {
            e.pos.y = Math.min(K.top, e.pos.y + s);
            e.climbK = Math.min(1, e.climbK + c.dt * 6);
            if (e.pos.y >= K.top) K.up = false;
          } else {
            const dx = K.tx - e.pos.x, dz = K.tz - e.pos.z, d = Math.hypot(dx, dz);
            e.climbK = Math.max(0, e.climbK - c.dt * 6);
            if (d <= s) { e.pos.x = K.tx; e.pos.z = K.tz; en.letGo(e, true); return; }
            e.pos.x += dx / d * s; e.pos.z += dz / d * s;
            K.x = e.pos.x; K.z = e.pos.z;
          }
          return;
        }
        if (C && e.grounded && c.speed > 0 && C.onTop(e.pos.x, e.pos.y, e.pos.z) && C.onTop((c.realFoot || c.foot).x, e.pos.y, (c.realFoot || c.foot).z)) {   // up top with you: it doesn't walk (or back) off the edge (once you've gone, it walks off and drops)
          const a = e.r + 0.02;
          if (!C.onTop(e.pos.x + c.dir.x * a, e.pos.y, e.pos.z + c.dir.z * a)) c.speed = 0;
        }
        if (!C || c.lured || !e.grounded || e.state !== 'approach' || e.aimT > 0) return;
        if (c.realFoot.y - e.pos.y < 0.1) return;   // you aren't up above it
        const way = C.step(e, _want);
        if (way === 1) { c.dir.copy(_want); c.speed = (e.walkSpeed || speed) * c.slow; return; }
        if (way !== 2) return;
        en.startClimb(e, _want, C.ly, C.lx, C.lz);
        c.wait = true; c.gapped = false; c.speed = 0;
      },
    }),
  },

  leap: {
    doc: 'Up close (within `range` m) every `every` s or so, crouches for `windup` s while a ring marks where it will land, on the floor or furniture top under you even if you are in the air (the spot locks halfway through), then leaps `height` m high and comes down there `time` s later: you take `dmg` if you are within `radius` m of the landing. Then it rests `rest` s. List it after the walking word.',
    phases: { crouch: 'build', leap: 'swing', rest: 'recoil' }, lock: { crouch: 0.5 },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.3, windup: 0.55, height: 0.2, time: 0.75, radius: 0.075, dmg: 3, rest: 0.9, every: 1.5 },
    make: (_, p) => {
      const target = (e, c, en) => {
        // the ground under you, however high you are, but no farther than it can jump
        const t = (e.leapAt ||= new THREE.Vector3()).copy(c.foot), d = _away.copy(t).sub(e.pos).setY(0), max = p.range * 1.5;
        if (d.length() > max) t.copy(e.pos).addScaledVector(d.normalize(), max).setY(Math.max(c.foot.y, e.pos.y));   // (looks down from the higher of you two: it may stop short on a slope)
        t.y = en.groundUnder(t) ?? e.pos.y;
      };
      return {
        leapRadius: p.radius,
        init(e) { e.leapCd = 1 + Math.random() * 1.5; },
        tick(e, c, en) {
          const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it holds whatever shape it's in
          e.stateT -= c.dt * live;
          e.leapCd -= c.dt;
          if (e.state === 'approach') {
            if (c.flat < p.range && e.grounded && e.leapCd <= 0 && live && go(c)) { e.state = 'crouch'; e.stateT = p.windup; target(e, c, en); }
          } else if (e.state === 'crouch') {
            c.speed = 0;
            e.leapK = 1 - Math.max(0, e.stateT) / p.windup;
            if (e.stateT > p.windup * 0.5) target(e, c, en);
            if (e.stateT <= 0) { e.state = 'leap'; e.stateT = p.time; e.leapK = 0; (e.leapFrom ||= new THREE.Vector3()).copy(e.pos); e.airborne = true; en.leapGo(e); }
          } else if (e.state === 'leap') {
            // a ballistic arc from where it crouched onto the marked spot (it flies itself: no walking, no gravity)
            c.speed = 0;
            e.vel.set(0, 0, 0);
            const u = Math.min(1, 1 - e.stateT / p.time);
            e.leapK = u;
            _spot.lerpVectors(e.leapFrom, e.leapAt, u);
            _spot.y += 4 * p.height * u * (1 - u);
            en.moveTo(e, _spot);
            if (u >= 1) { e.airborne = false; e.grounded = false; e.state = 'rest'; e.stateT = p.rest; e.leapCd = p.every; en.slam(e, c, p.radius, p.dmg); }
          } else if (e.state === 'rest') {
            c.speed *= 0.2;
            if (e.stateT <= 0) e.state = 'approach';
          }
        },
      };
    },
  },

  hover: {
    doc: 'Flies `distance` m from you and `above` m higher, circling round you at `circle` radians a second, at up to `speed` m/s. With `bob` (m) it bobs that far up and down as it goes; with `pause` (0 to 1) it hangs still that share of the time, in short spells (a firefly drifting). With `swap` (s) each bug, after its first change (a few `swap` in), picks its own way round you and changes it about that often, so a crowd circles both ways; with `jerk` (s) it flies straight and turns in sudden quick swings, one a `jerk`, at the same turn rate overall (a fly-style turn). After its first change a bug with `swap` really orbits you, at `circle` radians a second or as fast as its `speed` allows.',
    args: ['distance'],
    props: { above: 0.07, speed: 0.33, circle: 0.4, bob: 0, pause: 0, swap: 0, jerk: 0 },
    make: ([distance], p) => {
      const still = Math.sin(Math.PI * (p.pause - 0.5));   // under this, the slow wave below means hang still: `pause` of the time
      return {
      fly: true,
      tick(e, c, en) {
        if (e.flyHeld) return;              // another word is holding it still (a poke)
        const s = p.speed * c.slow * (p.pause > 0 && Math.sin(c.t * 1.3 + e.phase) < still ? 0 : 1);
        const away = _away.copy(e.pos).sub(c.pc).setY(0);
        if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
        let turn = c.dt * p.circle * (s > 0 ? 1 : 0);
        if (p.swap) {   // the way it circles, as it always has until its first change, then its own (e.phase seeds them)
          if (e.swapT === undefined) { e.swapT = p.swap * (1.25 + 0.75 * ((e.phase * 0.37) % 1)); e.swapDir = 1; e.swaps = 0; }
          if ((e.swapT -= c.dt) <= 0) { e.swapT = p.swap * (0.7 + (e.phase * 7.3 + e.swaps) % 0.6); e.swapDir = Math.sin(e.phase * 12.9898 + e.swaps * 78.233) > 0 ? 1 : -1; e.swaps++; }
          turn = e.swaps ? p.circle * SWAP_LEAD * e.swapDir * (s > 0 ? 1 : 0) : turn * e.swapDir;   // after the first change it really circles: its mark is that many seconds ahead of it round you
        }
        if (p.jerk && e.swaps) turn *= ((c.t / p.jerk + e.phase * 0.159) % 1 < JERK_SHARE ? 1 / JERK_SHARE : 0);   // after its first change: all the turning in a quick swing at the start of each run
        away.normalize().applyAxisAngle(UP, turn);
        const to = _spot.copy(c.pc).addScaledVector(away, distance).setY(c.pc.y + p.above + p.bob * Math.sin(c.t * 2.1 + e.phase * 3)).sub(e.pos);
        e.vel.lerp(to.clampLength(0, 1).multiplyScalar(s * 6).clampLength(0, s), 1 - Math.exp(-3 * c.dt));
        en.move(e, e.vel, c.dt);
      },
      };
    },
  },

  sortie: {
    doc: 'A flier that lands to shoot: it flies round you `circle` m out and `height` m up at up to `speed` m/s (with `wobble`, 0 to 1, its ring breathes in and out and its speed rises and falls by about that share, a clumsy flier) for about `fly` s, then lands on the floor `land` m from you, raises its carapace and locks on for `aim` s (a reticle closes in round you, beeping faster), and fires a homing missile: `rocket` m/s, turning `turn` radians a second, hunting you for `fuel` s (then it sputters out and falls), `dmg` if it hits. It closes up, rests `rest` s and takes off again.',
    phases: { land: 'build', raise: 'build', aim: 'build', close: 'fire', rest: 'recoil' }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { circle: 0.3, height: 0.12, speed: 0.4, wobble: 0, fly: 3, land: 0.35, aim: 0.9, rest: 0.7, rocket: 0.36, turn: 2.4, fuel: 4, dmg: 3 },
    make: (_, p) => ({
      fly: true,
      init(e) {
        e.state = 'approach'; e.stateT = p.fly * (0.6 + Math.random() * 0.6);
        e.flyK = 1; e.wingK = 1; e.shellK = 0.35; e.loaded = true;
        e.orbit = Math.random() * Math.PI * 2; e.orbitDir = Math.random() < 0.5 ? 1 : -1;
      },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;
        e.stateT -= c.dt * live;
        if (e.firedT > 0) e.firedT -= c.dt;
        if (e.state === 'approach') {
          // circling you, bobbing, wings a blur
          e.flyK = 1; e.wingK = 1; e.shellK = 0.35;
          const wob = p.wobble;   // a clumsy flier: its ring breathes in and out and its speed rises and falls (when it lands is its `fly` time, unchanged)
          e.orbit += c.dt * e.orbitDir * 1.2 * c.slow * (1 + wob * 1.2 * Math.sin(c.t * 2.3 + e.phase));
          const ring = p.circle * (1 + wob * Math.sin(c.t * 1.7 + e.phase * 1.7));
          const to = _spot.set(c.foot.x + Math.cos(e.orbit) * ring, c.foot.y + p.height + Math.sin(c.t * 2 + e.phase) * 0.03, c.foot.z + Math.sin(e.orbit) * ring).sub(e.pos);
          const s = p.speed * c.slow * (1 + wob * 0.6 * Math.sin(c.t * 3.1 + e.phase));
          e.vel.lerp(to.clampLength(0, 1).multiplyScalar(s * 6).clampLength(0, s), 1 - Math.exp(-3 * c.dt));
          en.move(e, e.vel, c.dt);
          if (e.stateT <= 0 && go(c)) {
            // land on the floor between it and you, `land` from you
            const away = _away.copy(e.pos).sub(c.foot).setY(0);
            if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
            const spot = c.foot.clone().addScaledVector(away.normalize(), p.land);
            const floor = en.world.groundBelow(_spot.copy(spot).setY(spot.y + 0.3)) ?? c.foot.y;   // (however high you are)
            (e.landFrom ||= new THREE.Vector3()).copy(e.pos);
            (e.landAt ||= new THREE.Vector3()).set(spot.x, floor + 0.76 * e.r, spot.z);
            e.state = 'land'; e.stateT = e.landMax = 0.8;
          }
        } else if (e.state === 'land') {
          const u = THREE.MathUtils.smoothstep(1 - Math.max(0, e.stateT) / e.landMax, 0, 1);
          _spot.lerpVectors(e.landFrom, e.landAt, u);
          _spot.y += Math.sin(u * Math.PI) * 0.03;
          en.moveTo(e, _spot);
          e.vel.set(0, 0, 0);
          e.flyK = 1 - u * 0.6;
          if (e.stateT <= 0) { e.state = 'raise'; e.stateT = 0.45; e.flyK = 0; e.wingK = 0; en.ladyLand(e); }
        } else if (e.state === 'raise') {
          e.vel.set(0, 0, 0); e.shellK = 1;
          if (e.stateT <= 0) { e.state = 'aim'; e.stateT = e.aimMax = p.aim; e.beepT = 0; }
        } else if (e.state === 'aim') {
          // locking on: the reticle tracks you and closes in, the beeps quicken
          e.vel.set(0, 0, 0);
          (e.lockAt ||= new THREE.Vector3()).copy(c.foot);
          const k = 1 - Math.max(0, e.stateT) / e.aimMax;
          const firstBeep = e.beepT === 0;
          if ((e.beepT -= c.dt) <= 0) { e.beepT = 0.26 - 0.2 * k; en.lockBeep(firstBeep ? 0 : k, e); }
          if (e.stateT <= 0) { en.launchMissile(e, p); e.loaded = false; e.firedT = 0.35; e.state = 'close'; e.stateT = 0.5; }
        } else if (e.state === 'close') {
          e.vel.set(0, 0, 0);
          if (e.stateT < 0.3) e.shellK = 0;
          if (e.stateT <= 0) { e.state = 'rest'; e.stateT = p.rest; }
        } else if (e.state === 'rest') {
          e.vel.set(0, 0, 0);
          e.stepK = 1;
          if (e.stateT <= 0 && live) {
            e.state = 'approach'; e.stateT = p.fly * (0.7 + Math.random() * 0.6);
            e.loaded = true; e.stepK = 0; e.flyK = 1; e.wingK = 1; e.vel.set(0, 0.35, 0);
            en.ladyTakeoff(e);
          }
        }
      },
    }),
  },

  'ball-charge': {
    doc: 'Up close (within `range` m) every `every` s or so, curls into an armoured ball over `curl` s (hits on it do 75% less while it is curled up), spins up in place for `spin` s while a line on the floor shows where it will go (the aim locks halfway through), then rolls along it at `speed` m/s for `time` s, hitting for `dmg`. It uncurls over `uncurl` s and rests `rest` s. With `mud` it ploughs: clods fly, it leaves a furrow, and it is stuck with its armour off from the moment it stops. List it after the walking word.',
    phases: { curl: 'build', spin: 'build', dash: 'swing', uncurl: 'recoil', rest: 'recoil' }, lock: { spin: 0.5 },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.4, curl: 0.45, spin: 0.9, speed: 0.95, time: 0.7, dmg: 4, uncurl: 0.5, rest: 0.8, every: 2.5, mud: false },
    make: (_, p) => ({
      rollDmg: p.dmg,                     // touching you mid-roll hits this hard (Run.contactDamage)
      chargeLen: p.speed * p.time,
      init(e) { e.ballCd = 1 + Math.random() * 1.5; e.curlK = 0; e.spinA = 0; e.spinV = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it holds whatever shape it's in
        e.stateT -= c.dt * live;
        e.ballCd -= c.dt;
        if (e.state === 'rest' && e.curlK > 0) { e.state = 'uncurl'; e.stateT = p.uncurl; if (p.mud) en.heap(e); }   // rolled into a wall (Enemies.moveGround)
        if (e.state === 'approach') {
          if (c.flat < p.range && e.grounded && e.ballCd <= 0 && live && go(c)) { e.state = 'curl'; e.stateT = p.curl; en.ballCurl(e); }
        } else if (e.state === 'curl') {
          c.speed = 0;
          e.curlK = 1 - Math.max(0, e.stateT) / p.curl;
          if (e.stateT <= 0) { e.state = 'spin'; e.stateT = e.spinMax = p.spin; e.curlK = 1; en.ballRev(e, p.spin); }
        } else if (e.state === 'spin') {
          c.speed = 0;
          const u = 1 - Math.max(0, e.stateT) / p.spin;
          e.spinV = 26 * u * u;                                   // revving up
          if (u < 0.5) {                                          // aiming (locks halfway)
            e.dashDir.copy(c.flatDir);
            e.faceLock = true;
            e.root.rotation.y = Math.atan2(c.flatDir.x, c.flatDir.z);
            e.chargeFloor = e.pos.y;
          }
          if (u > 0.3 && live) en.ballDust(e);
          if (e.stateT <= 0) { e.state = 'dash'; e.stateT = p.time; en.ballGo(e, p.time); }
        } else if (e.state === 'dash') {
          c.speed = p.speed * c.slow;
          c.dir.copy(e.dashDir);
          e.spinV = 26;
          if (p.mud) en.plough(e);
          if (e.stateT <= 0) { e.state = 'uncurl'; e.stateT = p.uncurl; if (p.mud) en.heap(e); }
          e.heading?.copy(e.dashDir);                            // it carries on the way it rolled
        } else if (e.state === 'uncurl') {
          c.speed = 0;
          e.spinV *= Math.exp(-6 * c.dt);
          e.curlK = Math.max(0, e.stateT) / p.uncurl;
          if (e.stateT <= 0) { e.state = 'rest'; e.stateT = p.rest; e.curlK = 0; e.spinV = 0; e.faceLock = false; e.ballCd = p.every; }
        } else if (e.state === 'rest') {
          c.speed *= 0.3;
          if (e.stateT <= 0) e.state = 'approach';
        }
        e.spinA += e.spinV * c.dt * live;
        e.armor = e.curlK > 0.5 && !(p.mud && e.state === 'uncurl') ? 0.75 : 0;                       // curled up: armoured, hits do 75% less
        e.hitR = e.armor && e.ballR ? e.ballR : 0;               // and as big as its ball
      },
    }),
  },

  poke: {
    doc: 'Up close (within `range` m) every `every` s or so, hangs beside you rubbing its front legs for `windup` s while a short line on the floor shows where it will strike (the aim locks halfway through), then shoots its straw of a mouth out up to `reach` m in `time` s: you take `dmg` if you are at the end of it. With `dart` it strikes with its body: it flies down that line itself, stopping `dart` of its own radii short of the end (how far out its sting is), and stings nothing if something stops it on the way. It holds it out `hold` s, pulls it back and rests `rest` s. List it after the flying word.',
    phases: { windup: 'build', poke: 'swing', retract: 'recoil', rest: 'recoil' }, lock: { windup: 0.5 },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.14, windup: 0.5, reach: 0.15, dmg: 3, time: 0.08, hold: 0.15, rest: 0.7, every: 1.4, dart: 0 },
    make: (_, p) => {
      // aim at your middle (no farther than it reaches); how long the straw must get, and its tilt
      const lock = (e, c) => {
        const d = Math.min(p.reach, e.pos.distanceTo(c.pc) + 0.02);
        (e.pokeAt ||= new THREE.Vector3()).copy(c.pc).sub(e.pos).normalize().multiplyScalar(d).add(e.pos);
        e.pokeFloor = c.foot.y;
        e.pokeLen = Math.max(0.3, d / e.r - 0.7);                       // radius units, from under its head
        e.pokePitch = Math.atan2(e.pos.y - e.pokeAt.y, Math.hypot(e.pokeAt.x - e.pos.x, e.pokeAt.z - e.pos.z) + 1e-6);
      };
      return {
        init(e) { e.pokeCd = 0.6 + Math.random(); e.pokeK = 0; },
        tick(e, c, en) {
          const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it stays put
          e.stateT -= c.dt * live;
          e.pokeCd -= c.dt;
          if (e.state === 'approach') {
            if (c.dist < p.range && e.pokeCd <= 0 && live && go(c)) { e.state = 'windup'; e.stateT = e.pokeMax = p.windup; e.flyHeld = true; lock(e, c); en.pokeWind(e, p.windup); }
          } else if (e.state === 'windup') {
            e.vel.multiplyScalar(Math.exp(-10 * c.dt));
            en.move(e, e.vel, c.dt * live);
            if (e.stateT > p.windup * 0.5) lock(e, c);
            else e.faceLock = true;                                     // locked on: it stops turning after you
            if (e.stateT <= 0) { e.state = 'poke'; e.stateT = p.time + p.hold; e.pokeHit = false; if (p.dart) (e.pokeFrom ||= new THREE.Vector3()).copy(e.pos); }
          } else if (e.state === 'poke') {
            e.pokeK = Math.min(1, (p.time + p.hold - e.stateT) / p.time);
            if (p.dart && !e.pokeHit) {   // (accelerating all the way in)
              const far = e.pokeFrom.distanceTo(e.pokeAt), go = Math.max(0, far - p.dart * e.r) / Math.max(far, 1e-6);
              e.vel.set(0, 0, 0); en.moveTo(e, _spot.lerpVectors(e.pokeFrom, e.pokeAt, go * e.pokeK * e.pokeK));
            }
            if (e.pokeK >= 1 && !e.pokeHit) { e.pokeHit = true; en.poke(e, c, p.dmg, p.dart > 0 && e.pos.distanceTo(e.pokeAt) > p.dart * e.r + 0.03); }
            if (e.stateT <= 0) { e.state = 'retract'; e.stateT = p.time * 2; }
          } else if (e.state === 'retract') {
            e.pokeK = Math.max(0, e.stateT / (p.time * 2));
            if (e.stateT <= 0) { e.state = 'rest'; e.stateT = p.rest; e.flyHeld = false; e.faceLock = false; e.pokeCd = p.every; e.pokeK = 0; }
          } else if (e.state === 'rest' && e.stateT <= 0) e.state = 'approach';
        },
      };
    },
  },

  spit: {
    doc: 'Every `every` s, if you are within `reach` m, shoots at you: `count` shots fanned across `spread` degrees (`speed` m/s, last `life` s, `dmg` damage each), from `height` radii above its middle. `shot` is "web" (a ball of silk) or "pin" (a pushpin spinning on its long axis, once its aim locks, a dotted line of glow shows where it will fly; it sticks where it hits the scenery). `still` stands still while it aims and throws. `arc` (m/s²) lobs it so it falls onto where you were; `slow` s of slowed swimming when it hits you. For `aim` s first it winds up; the aim locks halfway through, so moving off the line dodges.',
    phases: 'shot', lock: { aim: 0.5 }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { every: 2.4, reach: 0.45, speed: 0.48, life: 1.47, dmg: 1, aim: 0.35, count: 1, spread: 0, shot: 'web', height: 0, arc: 0, slow: 0, still: false },
    make: (_, p, where) => {
      if (!['web', 'pin'].includes(p.shot)) throw new Error(`${where}: shot= must be "web" or "pin", not "${p.shot}"`);
      return {
      init(e) { e.shootT = 1 + Math.random() * 1.5; e.aimT = 0; },
      tick(e, c, en) {
        e.shootT -= c.dt * (c.slow > 0 ? 1 : 0);
        e.aimT = Math.max(0, e.aimT - c.dt);
        if (e.shootT <= p.aim && e.aimT <= 0 && e.shootT > 0 && c.dist < p.reach) { if (go(c)) e.aimT = e.aimMax = p.aim; else e.shootT = p.aim; }   // (held by the gap: it winds up the moment it may)
        // the aim locks on half way through the warning, so the line shows where it will really go
        if (e.aimT > p.aim * 0.5) (e.aimAt ||= new THREE.Vector3()).copy(c.pc);
        if (p.shot === 'pin' && e.aimAt && e.aimT > 0 && e.aimT <= p.aim * 0.5) en.pinLine(e, e.aimAt, 1 - e.aimT / (p.aim * 0.5), p.speed * p.life);
        if (e.shootT <= 0 && c.dist < p.reach && !e.aimAt && !go(c)) e.shootT = p.aim;   // it came into reach with no wind-up: it takes the gap too
        else if (e.shootT <= 0 && c.dist < p.reach) { e.shootT = p.every; en.spit(e, e.aimAt || c.pc, p); e.aimAt = null; e.aimT = 0; e.firedT = 0.65; }
        else if (e.shootT <= 0) e.shootT = 0.5;
        if (e.firedT > 0) e.firedT -= c.dt;
        if (p.still && (e.aimT > 0 || e.firedT > 0)) c.speed = 0;
      },
      };
    },
  },

  bell: {
    doc: 'Every `every` s, if you are within `reach` m, stands still for `aim` s while a bell of dark gas swells on its back (the aim locks halfway through), then throws it in a high arc (rising `peak` m) at the ground where you were. A Warning circle fills there for the `flight` s it is in the air; it bursts as a Blast `radius` m wide each way for `dmg` and slows you for `slow` s. List it after the walking word.',
    phases: 'shot', lock: { aim: 0.5 }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { every: 2.4, reach: 1, aim: 0.7, flight: 0.9, peak: 0.25, radius: 0.1, dmg: 3, slow: 2 },
    make: (_, p) => ({
      init(e) { e.shootT = 1 + Math.random() * 1.5; e.aimT = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it holds
        if (e.firedT > 0) e.firedT -= c.dt;
        if (e.aimT > 0) {
          e.aimT -= c.dt * live; c.speed = 0;
          if (e.aimT > p.aim * 0.5) e.aimAt.copy(c.foot);
          if (e.aimT <= 0) { e.aimT = 0; e.shootT = p.every - p.aim; e.firedT = 0.65; en.bell(e, e.aimAt, p); }
        } else if ((e.shootT -= c.dt * live) <= 0) {
          if (c.dist < p.reach && live && go(c)) { e.aimT = e.aimMax = p.aim; (e.aimAt ||= new THREE.Vector3()).copy(c.foot); en.bellWind(e, p.aim); }
        }
        if (e.firedT > 0) c.speed = 0;
      },
    }),
  },

  cage: {
    doc: 'Within `range` m every `every` s or so, drifts in over your head, `height` m up, for `loom` s, its legs opening round you while a ring `radius` m wide each way fills on the ground under it. It keeps over you at up to `follow` m/s until it locks (`lock` of the way through), then drops in `time` s and stabs all its feet down round that ring: a Blast for `dmg`. If it caught you it lets go after `hold` s; if not its feet are stuck in the ground for `stick` s, low and still. List it after the flying word.',
    phases: { loom: 'build', stab: 'swing', stuck: 'recoil' }, lock: { loom: (p) => p.lock },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.35, loom: 1.1, lock: 0.6, height: 0.17, follow: 0.55, radius: 0.13, dmg: 5, time: 0.1, hold: 0.45, stick: 1.3, every: 3 },
    make: (_, p) => ({
      init(e) { e.cageCd = 1 + Math.random() * 2; e.cageR = p.radius; e.loomK = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it holds
        if (e.state === 'approach') {
          if ((e.cageCd -= c.dt) <= 0 && live && !e.flyHeld && c.flat < p.range && go(c)) { e.state = 'loom'; e.stateT = p.loom; e.loomK = 0; e.flyHeld = e.airborne = true; (e.cageAt ||= new THREE.Vector3()).copy(c.foot); en.cageWind(e, p.loom); }
          else return;
        }
        e.stateT -= c.dt * live;
        if (e.state === 'loom') {
          e.loomK = 1 - Math.max(0, e.stateT) / p.loom;
          if (!e.faceLock) {   // what it will strike is what is under it
            _spot.set(e.pos.x, c.foot.y, e.pos.z);
            e.cageAt.set(e.pos.x, en.floorBelow(_spot, c.foot.y, 0.6, 0.1), e.pos.z);
            if (e.loomK >= p.lock) { e.faceLock = true; en.cageLock(e, p.radius); }
          }
          const over = e.faceLock ? e.cageAt : c.foot;
          _spot.set(over.x, e.cageAt.y + p.height, over.z).sub(e.pos);
          const flat = Math.hypot(_spot.x, _spot.z), s = Math.min(1, p.follow * c.dt * live / Math.max(flat, 1e-6));
          e.vel.set(_spot.x * s, _spot.y * (1 - Math.exp(-6 * c.dt * live)), _spot.z * s);
          en.move(e, e.vel); e.vel.multiplyScalar(c.dt > 0 ? 1 / c.dt : 0);
          if (e.stateT <= 0) { e.state = 'stab'; e.stateT = p.time; e.vel.set(0, 0, 0); (e.cageFrom ||= new THREE.Vector3()).copy(e.pos); }
        } else if (e.state === 'stab') {
          const u = 1 - Math.max(0, e.stateT) / p.time;
          en.moveTo(e, _spot.copy(e.cageAt).setY(e.cageAt.y + e.r * 1.9).lerp(e.cageFrom, 1 - u * u));
          if (e.stateT <= 0) { const caught = en.cage(e, c, p); e.state = 'stuck'; e.stateT = caught ? p.hold : p.stick; e.airborne = caught; }   // (airborne: over you and holding you, its body never hurts by touch: the stab does)
        } else if (e.state === 'stuck') {
          e.vel.set(0, 0, 0);
          if (e.stateT <= 0) { e.state = 'approach'; e.flyHeld = e.faceLock = e.airborne = false; e.cageCd = p.every; en.cageFree(e); }
        }
      },
    }),
  },

  zip: {
    doc: 'Flies like a dragonfly: hangs in the air for about `pause` s, then darts `length` m in a straight line at `speed` m/s, stopping dead. Each dart goes off in a new direction (sideways, up, down, back), only leaning toward a spot `distance` m from you and `above` m higher, so it closes in by zigzags, never straight at you.',
    props: { distance: 0.3, above: 0.06, speed: 1.4, length: 0.14, pause: 0.35 },
    make: (_, p) => ({
      fly: true,
      init(e) { e.zipT = Math.random() * p.pause; e.zipLeft = 0; e.zipDir = new THREE.Vector3(); },
      tick(e, c, en) {
        if (e.flyHeld) { e.zipLeft = 0; return; }   // another word is holding it still (a charge, a dodge)
        if (e.zipLeft > 0) {
          // darting: full speed, then stopping dead at the end
          const step = Math.min(e.zipLeft, p.speed * c.slow * c.dt);
          e.vel.copy(e.zipDir).multiplyScalar(c.dt > 0 ? step / c.dt : 0);
          en.move(e, e.zipDir, step);
          e.zipLeft -= step;
          if (e.zipLeft <= 1e-4 || c.slow === 0) { e.zipLeft = 0; e.zipT = p.pause * (0.6 + Math.random() * 0.8); e.vel.multiplyScalar(0.05); }   // and stops dead
          return;
        }
        // hanging in the air: it drifts to a stop
        e.vel.multiplyScalar(Math.exp(-12 * c.dt));
        en.move(e, e.vel, c.dt);
        if ((e.zipT -= c.dt * (c.slow > 0 ? 1 : 0)) > 0) return;
        // the next dart: any way at all, leaning toward its spot near you
        const away = _away.copy(e.pos).sub(c.pc).setY(0);
        if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
        away.normalize().applyAxisAngle(UP, (Math.random() - 0.5) * 2.4);
        const want = _spot.copy(c.pc).addScaledVector(away, p.distance).setY(c.pc.y + p.above).sub(e.pos);
        const pull = Math.min(1, want.length() / (p.length * 2));
        const dir = _want.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.7, Math.random() - 0.5).normalize();
        dir.addScaledVector(want.normalize(), 0.9 * pull).normalize();
        // no lower than just off the floor, no higher than a little over you: a dart that would leave
        // that band turns back into it, and one that starts outside it (you've jumped off the bed it
        // was over, or flown up) heads back in, steeply (flipping it there only drove it further away)
        const low = c.foot.y + 0.03, high = c.pc.y + p.above + 0.12, to = e.pos.y + dir.y * p.length;
        if (e.pos.y > high || e.pos.y < low) dir.copy(want).setY(e.pos.y > high ? -0.7 : 0.7).normalize();   // straight back toward its spot near you
        else if (to < low || to > high) dir.y = -dir.y * 0.3;
        dir.normalize();
        // stop short of a wall or furniture; blocked (diving onto a bed it's over), try it level, so
        // it slips out past the edge and drops from there
        let hit = en.world.cast(e.pos, dir, p.length + e.r);
        if (hit && hit.distance - e.r < 0.02 && dir.y < 0) { dir.copy(want).setY(0).normalize(); hit = en.world.cast(e.pos, dir, p.length + e.r); }
        e.zipDir.copy(dir);
        e.zipLeft = hit ? Math.max(0, hit.distance - e.r) : p.length;
        if (e.zipLeft < 0.02) { e.zipLeft = 0; e.zipT = 0.05; }   // boxed in: try another way next frame
        else en.zip(e);
      },
    }),
  },

  flit: {
    doc: 'Flies like a mosquito, never still and never stopping dead: it hangs about a spot `distance` m from you and `above` m higher, swerving from side to side round it (`zag` m each way, a new swerve every `swerve` s or so), and every `every` s or so darts to a new spot round you at up to `speed` m/s, easing into and out of each dart. From afar it weaves in the same way.',
    props: { distance: 0.15, above: 0.05, speed: 0.9, zag: 0.025, swerve: 0.14, every: 0.8 },
    make: (_, p) => ({
      fly: true,
      init(e) { e.flitA = null; e.flitD = p.distance; e.flitH = 0; e.flitT = 0; e.zagT = 0; e.zagSide = 1; e.flitZag = new THREE.Vector3(); },
      tick(e, c, en) {
        if (e.flyHeld) return;   // another word is holding it (its bite)
        const live = c.slow > 0 ? 1 : 0;
        if (e.flitA === null) e.flitA = Math.atan2(e.pos.x - c.pc.x, e.pos.z - c.pc.z);   // first, the side of you it came from
        // a dart: a new spot round you, a little nearer or farther, higher or lower; kept out of furniture between you and it
        if ((e.flitT -= c.dt * live) <= 0) {
          e.flitT = p.every * (0.5 + Math.random());
          e.flitA += (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random());
          const dir = _away.set(Math.sin(e.flitA), 0, Math.cos(e.flitA));
          const hit = en.world.cast(c.pc, dir, p.distance * 1.3 + e.r);
          e.flitD = Math.min(p.distance * (0.7 + Math.random() * 0.6), hit ? Math.max(0.04, hit.distance - e.r) : Infinity);
          e.flitH = (Math.random() - 0.5) * 0.06;
        }
        // a swerve: to the other side of its spot, a little up or down, nearer or farther
        if ((e.zagT -= c.dt * live) <= 0) {
          e.zagT = p.swerve * (0.6 + Math.random() * 0.8);
          e.zagSide = -e.zagSide;
          const k = p.zag * (0.5 + Math.random() * 0.5);
          e.flitZag.set(Math.cos(e.flitA) * e.zagSide * k, (Math.random() - 0.5) * p.zag * 0.8, -Math.sin(e.flitA) * e.zagSide * k)
            .addScaledVector(_away.set(Math.sin(e.flitA), 0, Math.cos(e.flitA)), (Math.random() - 0.5) * p.zag * 0.6);
          if (live) en.zip(e);
        }
        // where it wants to be now: the spot follows you; no lower than its body clears your floor, no higher than a little over you
        const to = _spot.set(c.pc.x + Math.sin(e.flitA) * e.flitD, c.pc.y + p.above + e.flitH, c.pc.z + Math.cos(e.flitA) * e.flitD).add(e.flitZag);
        to.y = THREE.MathUtils.clamp(to.y, c.foot.y + e.r * 1.05, c.pc.y + p.above + 0.12);
        to.sub(e.pos);
        // pulled there by a stiff spring that damps itself, no faster than `speed`, its speed changing no faster than
        // FLIT_ACCEL: it eases into and out of every dart and swerve, the same at any frame rate
        const w = FLIT_SNAP, dt = Math.min(c.dt, 0.05), was = _flitV.copy(e.vel);
        e.vel.addScaledVector(to, w * w * dt).multiplyScalar(Math.exp(-2 * 0.75 * w * dt)).clampLength(0, p.speed * c.slow);
        e.vel.sub(was).clampLength(0, FLIT_ACCEL * dt).add(was);
        if (!live) e.vel.set(0, 0, 0);   // frozen or stunned: it stops where it is
        en.move(e, e.vel, c.dt);
      },
    }),
  },

  evade: {
    doc: 'When you hit it, it darts away `distance` m in a random direction at `speed` m/s (breaking off a charge), at most once every `every` s.',
    props: { every: 5, distance: 0.25, speed: 2.2 },
    make: (_, p) => ({
      init(e) { e.evadeCd = 0; e.seenHits = 0; e.dodgeLeft = 0; e.dodgeDir = new THREE.Vector3(); },
      tick(e, c, en) {
        e.evadeCd -= c.dt;
        const hit = (e.hits || 0) > e.seenHits;
        e.seenHits = e.hits || 0;
        if (hit && e.evadeCd <= 0 && c.slow > 0 && e.dodgeLeft <= 0) {
          const dir = _want.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).normalize();
          if (e.pos.y + dir.y * p.distance < c.foot.y + 0.03) dir.y = Math.abs(dir.y);
          const wall = en.world.cast(e.pos, dir, p.distance + e.r);
          e.dodgeDir.copy(dir);
          e.dodgeLeft = wall ? Math.max(0.03, wall.distance - e.r) : p.distance;
          e.evadeCd = p.every;
          e.flyHeld = true;
          en.evade(e);
        }
        if (e.dodgeLeft > 0) {
          const step = Math.min(e.dodgeLeft, p.speed * c.dt);
          en.move(e, e.dodgeDir, step);
          e.vel.copy(e.dodgeDir).multiplyScalar(p.speed);
          e.dodgeLeft -= step;
          if (e.dodgeLeft <= 1e-4) { e.dodgeLeft = 0; e.flyHeld = false; e.vel.multiplyScalar(0.2); }
        }
      },
    }),
  },

  whirlwind: {
    doc: 'Within `range` m every `every` s or so, holds still while its wings whip up a spinning rotor of four blades in front of it for `windup` s (the blades grow and blur, air drawn into them, a rising whirr; the aim locks `lock` of the way through), then flings it at your middle: a Shot `size` m in radius at `speed` m/s for up to `life` s. With `lead` (0 to 1: 0 aims at where you are, 1 at where you will be when it arrives, no more than 1.5 s ahead), a moving jelly is led while the aim still tracks; once it locks, the line is fixed as ever. `count` rotors fly in a row along that line, `gap` s apart. Touching one: `dmg`. It rests `rest` s after the last. Freezing, stunning or a dodge breaks it off. List it after the flying word.',
    phases: { whirl: 'build', 'whirl-rest': 'fire' }, thrown: true, lock: { whirl: (p) => p.lock }, timer: { whirl: 'whirlT', 'whirl-rest': 'whirlT' },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.6, every: 4, windup: 0.7, lock: 0.6, speed: 0.45, size: 0.061, life: 2.2, count: 3, gap: 0.3, dmg: 2, rest: 0.5, lead: 0 },
    make: (_, p) => ({
      init(e) { e.whirlCd = 4 + Math.random() * 2; e.whirlAt = new THREE.Vector3(); e.whirlK = 0; e.whirlKick = 0; e.whirlT = 0; e.whirlVol = 0; e.whirlGap = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;
        e.whirlCd -= c.dt;
        if (e.whirlKick > 0) e.whirlKick -= c.dt;
        if (e.state === 'whirl') {
          if (!live || e.dodgeLeft > 0) {                     // frozen, stunned or dodging: the whirlwind falls apart
            en.breakWhirl(e);
            e.state = 'approach'; e.faceLock = false; e.whirlCd = 1.5;
            if (!live) e.flyHeld = false;                     // (a dodge holds it itself)
            return;
          }
          e.vel.set(0, 0, 0);
          e.whirlT -= c.dt;
          e.whirlK = Math.min(1, 1 - e.whirlT / p.windup);
          if (e.whirlK < p.lock) { aimAhead(e, c, en, p); e.root.rotation.y = Math.atan2(c.toP.x, c.toP.z); }
          if (e.whirlT <= 0) { en.whirlFling(e, e.whirlAt, p); e.whirlK = 0; e.whirlKick = 0.2; e.state = 'whirl-rest'; e.whirlT = p.rest; e.whirlVol = p.count - 1; e.whirlGap = p.gap; }
        } else if (e.state === 'whirl-rest') {
          if (e.whirlVol > 0) {                               // the rest of the volley, along the same line
            if ((e.whirlGap -= c.dt * live) <= 0) { en.whirlCharge(e, p, true); en.whirlFling(e, e.whirlAt, p); e.whirlKick = 0.2; e.whirlVol--; e.whirlGap = p.gap; }
            return;
          }
          e.whirlT -= c.dt * live;
          if (e.whirlT <= 0) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.whirlCd = p.every; }
        } else if (e.state === 'approach' && live && !e.flyHeld && e.whirlCd <= 0 && c.dist < p.range && go(c)) {
          e.state = 'whirl'; e.whirlT = p.windup; e.whirlK = 0; e.flyHeld = true; e.faceLock = true;   // its own timer: other attack words run stateT down too
          e.vel.set(0, 0, 0);
          aimAhead(e, c, en, p);
          en.whirlCharge(e, p);
        }
      },
    }),
  },

  stitch: {
    doc: 'Within `range` m every `every` s or so, stops dead level with you and points its nose at you for `windup` s, its aim following you until the last `lock` s, then darts `length` m straight that way at `speed` m/s, through where you were: `dmg` if it runs into you. Then round again, `times` darts in all, each after `next` s. Nothing shows on the ground: its nose is the sign, and each dart comes on the same count. Then it rests `rest` s. List it after the flying word.',
    phases: { aim: 'build', dash: 'swing', rest: 'recoil' }, span: { dash: (p) => p.length / p.speed },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.55, every: 4, windup: 1, next: 0.5, lock: 0.26, times: 3, length: 0.66, speed: 1.65, dmg: 2, rest: 0.9 },
    make: (_, p) => ({
      rollDmg: p.dmg,   // running into you in a dart hits this hard (Run.contactDamage)
      init(e) { e.stitchCd = 1.5 + Math.random() * 2; e.stitchDir = new THREE.Vector3(); e.stitchN = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;
        e.stitchCd -= c.dt;
        const off = (cd) => { e.state = 'approach'; e.faceLock = false; e.stitchCd = cd; };
        if (e.state === 'aim' || e.state === 'dash') { if (!live) { off(1.5); e.flyHeld = false; return; } if (e.dodgeLeft > 0) return off(1.5); }   // frozen, stunned or dodging: broken off (a dodge holds it itself)
        if (e.state === 'approach') {
          if (live && !e.flyHeld && e.stitchCd <= 0 && c.dist < p.range && go(c)) { e.state = 'aim'; e.stateT = p.windup; e.stitchN = 0; e.stitchLock = false; e.flyHeld = e.faceLock = true; e.stitchDir.copy(c.flatDir); en.stitchWind(p.windup); }
        } else if (e.state === 'aim') {
          e.stateT -= c.dt;
          e.stitchLock = e.stateT <= p.lock;
          if (!e.stitchLock) { e.stitchDir.copy(c.flatDir); swing(e, Math.atan2(c.flatDir.x, c.flatDir.z), 14, c.dt); }
          else e.root.rotation.y = Math.atan2(e.stitchDir.x, e.stitchDir.z);
          const y = Math.max(c.pc.y, en.landAt(e.pos.x, e.pos.z, e.pos.y) + e.r * 1.1);   // down (or up) level with your middle
          e.vel.set(0, e.stitchLock ? 0 : Math.max(-0.6, Math.min(0.6, (y - e.pos.y) * 9)), 0); en.move(e, e.vel, c.dt);
          if (e.stateT <= 0) { e.state = 'dash'; e.stitchLeft = p.length; e.stitchN++; en.stitchGo(e); }
        } else if (e.state === 'dash') {
          const step = Math.min(e.stitchLeft, p.speed * c.dt), x = e.pos.x, z = e.pos.z, low = en.landAt(x, z, e.pos.y) + e.r * 0.9;
          e.vel.copy(e.stitchDir).multiplyScalar(p.speed).setY(e.pos.y < low ? 0.5 : 0);   // over whatever rises under it
          en.move(e, e.vel, step / p.speed); en.stitchTrail(e);
          e.stitchLeft -= step;
          if (e.stitchLeft > 1e-4 && Math.hypot(e.pos.x - x, e.pos.z - z) > step * 0.3) return;   // (else it is there, or something is in its way)
          e.vel.multiplyScalar(0.1);
          e.stitchLock = false;
          if (e.stitchN < p.times) { e.state = 'aim'; e.stateT = p.next; en.stitchWind(p.next); } else { e.state = 'rest'; e.stateT = p.rest; }
        } else if (e.state === 'rest') {
          e.vel.multiplyScalar(Math.exp(-6 * c.dt)); en.move(e, e.vel, c.dt * live);
          if ((e.stateT -= c.dt * live) <= 0) { off(p.every); e.flyHeld = false; }
        }
      },
    }),
  },

  shadow: {
    doc: 'Runs in your shadow: within `near` m of you it keeps `behind` m behind you as you swim, at up to `speed` m/s, and holds back the swat listed after it. Stand still for `still` s with it there and it strikes. Swim on for `run` s and it sprints round you, over `round` s, to `ahead` m in front, and strikes at whatever swims into it. Nothing shows on the ground: where it runs, and its rearing up, are the signs. List it after the walking word and before swat (whose own `every` then counts only while it goes for a decoy).',
    props: { near: 0.7, behind: 0.17, speed: 0.62, still: 0.25, run: 2.6, round: 0.5, ahead: 0.5 },
    make: (_, p) => ({
      init(e) { e.trail = new THREE.Vector3(0, 0, 1); e.trailT = e.stillT = e.roundT = 0; e.roundWay = Math.random() < 0.5 ? -1 : 1; },
      tick(e, c, en) {
        const v = en.player?.velocity, fast = v ? Math.hypot(v.x, v.z) : 0;
        if (e.state !== 'approach' || !e.grounded || c.lured || c.flat > p.near) { e.trailT = e.stillT = e.roundT = 0; if (e.state === 'approach' && !(c.lured && c.flat < p.behind + 0.08)) e.swatCd = Math.max(e.swatCd, 0.1); return; }   // (after a decoy, it bites once it is there)
        const live = c.slow > 0 ? c.dt : 0;
        if (fast > 0.1) { e.trail.lerp(_want.set(v.x / fast, 0, v.z / fast), 1 - Math.exp(-7 * live)); e.stillT = 0; } else e.stillT += live;
        const h = Math.atan2(e.trail.x, e.trail.z);
        let a = h + Math.PI, r = p.behind, most = p.speed, there = false;
        if (e.roundT > 0) {   // sprinting round: from behind you to in front, a little wider
          e.roundT = Math.max(1e-6, e.roundT - live); const k = 1 - e.roundT / p.round;
          a += e.roundWay * Math.PI * k; r += (p.ahead - p.behind) * k; most = p.speed * 4; there = k > 0.99; if (!there) en.shadowDust(e);
        } else {
          e.trailT += live;
          if (e.trailT > p.run) { e.roundT = p.round; e.roundWay = -e.roundWay; en.shadowGo(e); }
        }
        _spot.set(c.foot.x + Math.sin(a) * r - e.pos.x, 0, c.foot.z + Math.cos(a) * r - e.pos.z);
        const far = _spot.length();
        if (there ? far < 0.07 : e.stillT > p.still && c.flat < p.behind + 0.08) { e.swatCd = 0; e.vel.multiplyScalar(0.4); } else e.swatCd = 0.1;   // in place: it digs its feet in and swat takes over
        if (far < 0.004) { c.speed = 0; return; }
        c.dir.copy(_spot.divideScalar(far)); c.speed = Math.min(most, far * 14) * c.slow; e.navDir?.copy(c.dir);
      },
    }),
  },

  swat: {
    doc: 'Up close (within `range` m) every `every` s or so, rears up with its forelegs raised and opened for `windup` s (nothing shows on the floor: the rearing up is the warning; the aim locks halfway through), then lunges and snaps them shut, sweeping `arc` degrees across and `reach` m out: `dmg` if you are in that wedge. It rests `rest` s.',
    phases: { windup: 'build', swat: 'swing', rest: 'recoil' }, lock: { windup: 0.5 },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.16, windup: 0.55, reach: 0.19, arc: 80, dmg: 3, rest: 0.8, every: 1.6 },
    make: (_, p) => ({
      init(e) { e.swatCd = 0.8 + Math.random(); e.swatDir = new THREE.Vector3(0, 0, 1); },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;
        e.stateT -= c.dt * live;
        e.swatCd -= c.dt;
        if (e.state === 'approach') {
          if (c.flat < p.range && Math.abs((c.realFoot || c.foot).y - e.pos.y) < 0.12 && e.grounded && e.swatCd <= 0 && live && go(c)) { e.state = 'windup'; e.stateT = e.swatMax = p.windup; e.swatDir.copy(c.flatDir); en.swatWind(e, p.windup); }
        } else if (e.state === 'windup') {
          c.speed = 0;
          if (e.stateT > p.windup * 0.5) { e.swatDir.copy(c.flatDir); e.root.rotation.y = Math.atan2(c.flatDir.x, c.flatDir.z); }
          e.faceLock = true;
          if (e.stateT <= 0) { e.state = 'swat'; e.stateT = 0.18; en.swat(e, c, p); }
        } else if (e.state === 'swat') {
          c.speed = 0;
          if (e.stateT <= 0) { e.state = 'rest'; e.stateT = p.rest; e.faceLock = false; e.swatCd = p.every; }
        } else if (e.state === 'rest') {
          c.speed *= 0.3;
          if (e.stateT <= 0) e.state = 'approach';
        }
      },
    }),
  },

  burrow: {
    doc: 'Within `range` m every `every` s or so, digs in for `dig` beats, then goes under: a mound trails after you at `speed` m/s for `follow` beats of the act\'s song (under, it can\'t be hit, touched, frozen or stunned), then locks where it is: a Warning circle and dome `radius` m round fill over the next `warn` beats. On that beat it bursts up as a Blast: you take `dmg`, a `knock` shove away from it and a toss `launch` up, and for `tumble` beats you tumble: almost no grip, so the stick can\'t cancel the throw (0: none). It stands dazed for `daze` beats (the time to hit it), then goes back to walking. List it after the walking word; with `on-beat` it starts on the bar. With `heaves` it shows no Warning: over those `warn` beats its heap heaves that many times, higher each time, and it bursts up on the next. With `bubble` its punch leaves a bubble standing there that swells until it is as wide as it will hurt and snaps that many beats after the burst: a Blast `wide` m round, `pop` damage.',
    phases: { dig: 'build', under: 'build', dazed: 'fire' },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.55, every: 6, dig: 1, follow: 4, warn: 2, speed: 0.22, radius: 0.1, dmg: 4, knock: 0.5, launch: 0.5, tumble: 0, daze: 4, heaves: 0, bubble: 0, wide: 0.2, pop: 2 },
    make: (_, p) => ({
      burrowRadius: p.heaves ? 0 : p.radius,   // (0: no Warning)
      init(e) { e.burrowCd = 1 + Math.random() * 2; e.burrowAt = new THREE.Vector3(); e.burrowK = 0; e.digK = 0; e.under = false; e.burstT = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;
        if (e.state === 'approach') {
          e.burrowCd -= c.dt;   // (only while it walks: a Cicada just out of the floor doesn't dive straight back in)
          if (c.dist < p.range && e.burrowCd <= 0 && live && e.grounded && go(c)) { e.state = 'dig'; e.stateT = p.dig * c.spb; e.vel.set(0, 0, 0); en.burrowDig(e); }
        } else if (e.state === 'dig') {
          c.speed = 0;
          e.stateT -= c.dt * live;
          e.digK = 1 - Math.max(0, e.stateT) / (p.dig * c.spb);
          if (e.stateT <= 0) { e.state = 'under'; e.under = true; e.burrowLocked = false; e.burrowSwell = false; e.burrowBeats = 0; e.burrowBeatN = 0; e.beatSeen = c.beat; en.burrowGo(e); }
        } else if (e.state === 'under') {
          c.speed = 0;
          if (!e.burrowLocked) en.burrowRumble(e.burrowBeats / p.follow, e);   // the hush: it cuts out
          e.burrowBeats += THREE.MathUtils.clamp(c.beat - e.beatSeen, 0, 0.5);   // a song handing over (the beat jumping) can't strand it down there
          e.beatSeen = c.beat;
          if (!e.burrowLocked && e.burrowBeats >= p.follow) { e.burrowLocked = true; e.burrowAt.copy(e.pos); e.vel.set(0, 0, 0); e.burrowBeatN = -1; en.burrowLock?.(e, p.heaves ? 0 : p.radius); }
          else if (e.burrowLocked && !p.heaves && e.burrowBeats >= p.follow + p.warn / 2 && !e.burrowSwell) { e.burrowSwell = true; en.burrowSwell?.(e, p.radius, p.warn / 2 * c.spb); }   // the Warning's last half: the floor swells
          else if (!e.burrowLocked && Math.floor(e.burrowBeats) > e.burrowBeatN) { e.burrowBeatN = Math.floor(e.burrowBeats); en.burrowHeave?.(e, e.burrowBeats / p.follow); }   // the mound heaves on each beat
          if (!e.burrowLocked) { c.dir.copy(c.flatDir); c.speed = p.speed; }     // the mound trails after you
          else {
            e.burrowK = THREE.MathUtils.clamp((e.burrowBeats - p.follow) / p.warn, 0, 1);
            const n = Math.floor(e.burrowK * p.heaves); if (n < p.heaves && n > e.burrowBeatN) { e.burrowBeatN = n; en.burrowCount(e, n, p); }   // one, two, three
            if (e.burrowBeats >= p.follow + p.warn) { e.under = false; e.pos.copy(e.burrowAt); e.digK = 0; e.burrowK = 0; e.state = 'dazed'; e.stateT = p.daze * c.spb; e.burstT = 0; e.vel.set(0, 0, 0); en.burrowBurst(e, c, p); }
          }
        } else if (e.state === 'dazed') {
          c.speed = 0;
          e.stateT -= c.dt; e.burstT += c.dt;   // (burstT: its pose's clock from the burst, critters.js)
          if (e.stateT <= 0) { e.state = 'approach'; e.burrowCd = p.every; }
        }
      },
    }),
  },

  'digs-out': {
    doc: 'A wave bug arrives by digging out of the floor, which may be in view (open floor in the arrive band, no cover or vent): for `beats` beats of the song a mound rises and humps where it will come up, then it climbs out of it. Until it is out it is under the floor (it can\'t be hit, touched, frozen or stunned, and it starts no attack). Bugs placed any other way (the fallback with no floor map too) start out as ever. List it after the walking word.',
    props: { beats: 4 },
    make: (_, p, where) => {
      if (!(Number.isInteger(p.beats) && p.beats >= 1)) throw new Error(`${where}: digs-out beats= must be a whole number of beats, 1 or more`);
      return {
        digsOut: true,
        arrive(e) { e.state = 'dig-out'; e.under = true; e.spawnT = 1; e.digOutBeats = 0; e.digOutK = 0; e.digOutClimb = false; e.digOutN = -1; e.beatSeen = null; },   // (run.js spawnWaves)
        tick(e, c, en) {
          if (e.state !== 'dig-out') return;
          c.speed = 0; e.vel.set(0, 0, 0);
          if (e.beatSeen === null) { e.beatSeen = c.beat; e.digOutBeats = c.beat - Math.ceil(c.beat); }   // its count starts on the song's next beat (negative till then), so every hump and the climb land on the music
          e.digOutBeats += THREE.MathUtils.clamp(c.beat - e.beatSeen, 0, 0.5);   // a song handing over can't keep it down
          e.beatSeen = c.beat;
          e.digOutK = Math.min(1, Math.max(0, e.digOutBeats) / p.beats);
          if (!e.digOutClimb && e.digOutK >= LOOK.num('dig-out-climb', 0.5)) { e.digOutClimb = true; en.burrowDig(e); }   // it breaks the surface: the dig's scrape and dirt
          else if (!e.digOutClimb && Math.floor(e.digOutBeats) > e.digOutN) { e.digOutN = Math.floor(e.digOutBeats); en.burrowHeave?.(e, e.digOutK); }   // the floor humps where it will come up, higher on each beat
          if (e.digOutK >= 1) { e.state = 'approach'; e.under = false; e.digOutK = 0; en.burrowGo(e); }
        },
      };
    },
  },

  'charge-shot': {
    doc: 'Within `range` m every `every` s or so, stops, turns to you and charges a ball between its jaws for `charge` s (it grows, crackling; the aim locks `lock` of the way through, so stepping aside after that dodges), then fires it at your middle: a Shot `size` m across at `speed` m/s for up to `life` s. It explodes on whatever it meets (you, furniture, the floor, or the end of its flight): a Blast `blast` m round, `dmg` and a `knock` shove to anything of you inside it. It rests `rest` s. Freezing or stunning it breaks the charge off. List it after the walking word.',
    phases: { charge: 'build', rest: 'fire' }, lock: { charge: (p) => p.lock }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { range: 0.6, charge: 1, lock: 0.6, speed: 1.2, dmg: 3, size: 0.011, blast: 0.05, knock: 0.5, life: 1.2, rest: 0.7, every: 3.5 },
    make: (_, p) => ({
      init(e) { e.shotCd = 1 + Math.random() * 1.5; e.shotDir = new THREE.Vector3(0, 0, 1); e.shotAt = new THREE.Vector3(); e.ballK = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;
        e.shotCd -= c.dt;
        if (e.state === 'charge' && !live) { en.breakSpark(e); e.state = 'approach'; e.faceLock = false; e.ballK = 0; e.shotCd = 1.5; }
        if (e.state === 'approach') {
          if (c.dist < p.range && e.shotCd <= 0 && live && go(c)) {
            e.state = 'charge'; e.stateT = p.charge; e.aimLocked = false; e.ballK = 0; e.faceLock = true;
            e.vel.set(0, 0, 0);
            en.sparkCharge(e, p.charge);
          }
        } else if (e.state === 'charge') {
          c.speed = 0;
          e.vel.set(0, 0, 0);
          e.stateT -= c.dt;
          e.ballK = Math.min(1, 1 - e.stateT / p.charge);
          if (!e.aimLocked) {                                        // it turns after you until its aim locks
            e.shotDir.copy(c.flatDir);
            e.shotAt.copy(c.pc);
            swing(e, Math.atan2(c.flatDir.x, c.flatDir.z), 5, c.dt);
            if (e.ballK >= p.lock) e.aimLocked = true;
          }
          if (e.stateT <= 0) { en.sparkShot(e, e.shotAt, p); e.state = 'rest'; e.stateT = p.rest; e.ballK = 0; e.firedT = 0.3; }
        } else if (e.state === 'rest') {
          c.speed = 0;
          e.stateT -= c.dt * live;
          if (e.stateT <= 0) { e.state = 'approach'; e.faceLock = false; e.shotCd = p.every; }
        }
        if (e.firedT > 0) e.firedT -= c.dt;
      },
    }),
  },

  hose: {
    doc: 'Within `range` m every `every` s or so, turns its back on you and swings its tail out to one side of you over `windup` s, heating, then hoses `shots` Shots out of it, one every `gap` s at `speed` m/s for `life` s, sweeping at an even pace from `wide` radians on that side of you to `wide` on the other. Each bursts on what it meets; one hose hurts you once, for `dmg`, with a shove (`knock`). Stand on a rock and it lobs them over the edge on to its top. Nothing shows on the ground: its tail is the sign. Then it stands spent for `rest` s.',
    phases: { charge: 'build', hose: 'swing', rest: 'recoil' }, lock: { charge: 0.3 }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { range: 0.6, every: 3.5, windup: 1.15, shots: 9, gap: 0.15, wide: 0.92, speed: 0.95, life: 0.75, size: 0.028, dmg: 5, knock: 0.6, rest: 1.2 },
    make: (_, p, where) => {
      if (!(Number.isInteger(p.shots) && p.shots >= 2)) throw new Error(`${where}: hose shots= must be a whole number, 2 or more`);
      return {
        init(e) { e.hoseCd = 1 + Math.random() * 1.5; e.hoseMid = 0; e.hoseWay = Math.random() < 0.5 ? -1 : 1; e.ballK = 0; e.hoseN = 0; },
        tick(e, c, en) {
          const live = c.slow > 0 ? 1 : 0;
          e.hoseCd -= c.dt;
          if ((e.state === 'charge' || e.state === 'hose') && !live) { e.state = 'approach'; e.faceLock = false; e.ballK = 0; e.hoseCd = 1.5; return; }   // frozen or stunned: it goes off the boil
          const tail = (a) => { e.root.rotation.y = a + Math.PI; };
          if (e.state === 'approach') {
            if (c.dist < p.range && e.hoseCd <= 0 && live && go(c)) { e.state = 'charge'; e.stateT = p.windup; e.ballK = 0; e.faceLock = true; e.vel.set(0, 0, 0); e.hoseFrom = e.root.rotation.y - Math.PI; e.hoseWay = -e.hoseWay; }
          } else if (e.state === 'charge') {
            c.speed = 0; e.vel.set(0, 0, 0);
            e.stateT -= c.dt; const k = e.ballK = Math.min(1, 1 - e.stateT / p.windup);
            if (k < 0.3) { e.hoseMid = Math.atan2(c.flatDir.x, c.flatDir.z); e.hoseUp = en.hoseUp(e, c); }   // where you are as its back comes round: that is the middle of the sweep
            const to = e.hoseMid - e.hoseWay * p.wide, u = Math.min(1, k / 0.7), d = to - e.hoseFrom;
            tail(e.hoseFrom + Math.atan2(Math.sin(d), Math.cos(d)) * u * u * (3 - 2 * u));
            if (e.stateT <= 0) { e.state = 'hose'; e.stateT = p.gap * (p.shots - 1) + 0.05; e.hoseN = 0; e.hoseHit = { hurt: false }; }
          } else if (e.state === 'hose') {
            c.speed = 0; e.vel.set(0, 0, 0); e.ballK = 0;
            e.stateT -= c.dt; const t = p.gap * (p.shots - 1) + 0.05 - e.stateT, at = (i) => e.hoseMid + e.hoseWay * p.wide * (2 * Math.min(1, i / (p.shots - 1)) - 1);
            tail(at(t / p.gap));
            if (e.hoseN < p.shots && t >= e.hoseN * p.gap) { en.hoseShot(e, at(e.hoseN), p); e.hoseN++; e.hoseT = 0; }
            e.hoseT += c.dt;
            if (e.stateT <= 0) { e.state = 'rest'; e.stateT = p.rest; e.firedT = p.rest * 0.7; }
          } else if (e.state === 'rest') {
            c.speed = 0; e.stateT -= c.dt * live;
            if (live && e.stateT < p.rest * 0.4) swing(e, Math.atan2(c.flatDir.x, c.flatDir.z), 9, c.dt);   // and round again to look
            if (e.stateT <= 0) { e.state = 'approach'; e.faceLock = false; e.hoseCd = p.every; }
          }
          if (e.firedT > 0) e.firedT -= c.dt;
        },
      };
    },
  },

  hatch: {
    doc: 'When it dies, the bug named `what` takes its place: where it fell, facing the way it faced, as tough as it was (a parasite bursting out of its body).',
    args: ['what'],
    make: ([what]) => ({
      calls: what,                          // (main.js warmUp builds what an act's bugs bring: run.js stageBugs)
      died(e, en) {
        const w = en.spawn(what, e.pos.clone(), e.maxHp / e.T.hp);
        w.root.rotation.y = e.root.rotation.y;
        w.spawnT = 1;                       // it's already there (in the body), no growing in
      },
    }),
  },

  burst: {
    doc: 'It starts hidden inside: for `delay` s the body twitches while a circle `radius` m round where it will come out fills, then it bursts out there, hitting anything of you within `radius` m (a Blast) for `dmg`. Until then its other words wait.',
    props: { delay: 0.9, radius: 0.1, dmg: 2 },
    make: (_, p) => ({
      burstRadius: p.radius,
      init(e) { e.state = 'emerge'; e.stateT = e.emergeMax = p.delay; },
      tick(e, c, en) {
        if (e.state !== 'emerge') return;
        e.stateT -= c.dt * (c.slow > 0 ? 1 : 0);   // frozen or stunned: it stays under until it can move again
        if (e.stateT <= 0) { e.state = 'approach'; e.stateT = 0; en.burst(e, p); }
      },
    }),
  },

  perch: {
    doc: 'After its whirlwind volley it flies to the nearest top edge (a bed frame, a desk) within `reach` m, 2 to 35 cm below it, lands with its feet on the edge and sits for `time` s, then takes off again. It starts no attack while it sits, and a hit makes it take off at once. Nothing near to land on: it carries on as ever. A look-and-feel rule: no speed, reach or damage changes. List it after the whirlwind word.',
    props: { time: 1.5, reach: 0.8, speed: 0.8 },
    make: (_, p) => ({
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0, C = en.nav?.climb;
        if (e.state === 'perch-go' || e.state === 'perch') {
          const hurt = e.hp < e.perchHp;
          e.perchHp = e.hp;
          const d = _want.copy(e.perchAt).sub(e.pos), len = d.length(), step = Math.min(len, p.speed * c.slow * c.dt);
          if (e.state === 'perch-go') e.vel.copy(d).normalize().multiplyScalar(p.speed * c.slow);
          if (len > 1e-4) en.move(e, d.normalize(), step);   // (sitting, it settles the last 2 cm onto its spot, so its feet are where the floor was read)
          if (e.state === 'perch-go') {
            e.perchGoT -= c.dt * live;
            if (len < 0.02) { e.state = 'perch'; e.perchT = p.time; e.perched = true; e.vel.set(0, 0, 0); }
            else if (e.perchGoT <= 0) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; }   // it couldn't get there: it never perches in mid-air
          } else {
            e.vel.set(0, 0, 0);
            e.perchT -= c.dt * live;
          }
          if (hurt || (e.state === 'perch' && e.perchT <= 0)) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.perched = false; e.vel.set(0, 0.35, 0); }
          e.perchPrev = e.state;
          return;
        }
        // its volley has just ended: look for a top edge near it
        if (e.state === 'approach' && e.perchPrev === 'whirl-rest' && !e.flyHeld && C && c.pc === c.realPc && C.perchSpot(e.pos.x, e.pos.y, e.pos.z, p.reach, _spot)) {
          e.perchAt = (e.perchAt || new THREE.Vector3()).copy(_spot).setY(_spot.y + e.r * 1.1);   // (its hit sphere just clears the top)
          // the top under each of its claws (anim.feet.claws: model units round its middle, the way it faces, which it now
          // holds while it perches): its model stands them on the highest, so none sinks in
          const F = e.anim?.feet, s = e.baseScale, a = e.root.rotation.y, ca = Math.cos(a), sa = Math.sin(a);
          e.perchFloor = NaN;
          if (F) {
            e.faceLock = true;
            for (const [x, z] of F.claws) {
              const h = en.world.cast(_away.set(_spot.x + (x * ca + z * sa) * s, _spot.y + 0.05, _spot.z + (z * ca - x * sa) * s), DOWN, 0.1);
              if (h && !(h.point.y <= e.perchFloor)) e.perchFloor = h.point.y;
            }
          }
          const d = _want.copy(e.perchAt).sub(e.pos);
          if (!en.world.cast(e.pos, d.clone().normalize(), d.length())) { e.state = 'perch-go'; e.flyHeld = true; e.perchGoT = 2; e.perchHp = e.hp; }
          else e.faceLock = false;
        }
        e.perchPrev = e.state;
      },
    }),
  },

  'head-up': {
    doc: 'While it notices you (the `notice` time after it comes out, content/waves.kdl) its nose lifts `lift` radians, then eases down as it starts to move. A look only: it changes no speed, attack or timing.',
    args: ['lift'],
    make: ([lift]) => ({ headUp: lift }),
  },

  rooted: {
    doc: 'Can\'t move at all: not walking, not turning, not knocked back.',
    make: () => ({
      ground: true,
      rooted: true,
      init(e) { e.faceLock = true; },
      tick(e, c) { c.speed = 0; e.faceLock = true; },
    }),
  },

  whip: {
    doc: 'Within `range` m every `every` s or so, rears up and back for `windup` s while a line on the floor shows where it will strike (`reach` m long; the aim locks halfway through), then cracks down along it: `dmg` if you are within `width` m of the line and not in the air above it. It lies there `down` s, then rests `rest` s.',
    phases: { windup: 'build', lash: 'swing', down: 'swing', rest: 'recoil' }, lock: { windup: 0.5 },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.26, windup: 0.7, reach: 0.28, width: 0.012, dmg: 3, down: 0.35, rest: 1, every: 1.4 },
    make: (_, p) => ({
      init(e) { e.whipCd = 0.6 + Math.random() * 0.6; e.whipDir = new THREE.Vector3(0, 0, 1); e.whipReach = p.reach; },
      tick(e, c, en) {
        if (e.state === 'emerge') return;
        const live = c.slow > 0 ? 1 : 0;
        e.stateT -= c.dt * live;
        e.whipCd -= c.dt;
        const from = e.emergeAt || e.pos, flat = Math.hypot(c.foot.x - from.x, c.foot.z - from.z);
        const aim = () => { if (flat > 1e-4) e.whipDir.set(c.foot.x - from.x, 0, c.foot.z - from.z).normalize(); e.whipFloor = c.foot.y; };
        if (e.state === 'approach') {
          if (flat < p.range && e.whipCd <= 0 && live && go(c)) { e.state = 'windup'; e.stateT = e.whipMax = p.windup; aim(); }
        } else if (e.state === 'windup') {
          if (e.stateT > p.windup * 0.5) aim();
          if (e.stateT <= 0) { e.state = 'lash'; e.stateT = 0.12; en.whipLash(e); }
        } else if (e.state === 'lash') {
          if (e.stateT <= 0) { e.state = 'down'; e.stateT = p.down; en.whip(e, c, p); }
        } else if (e.state === 'down') {
          if (e.stateT <= 0) { e.state = 'rest'; e.stateT = p.rest; e.whipCd = p.every; }
        } else if (e.state === 'rest' && e.stateT <= 0) e.state = 'approach';
      },
    }),
  },

  metronome: {
    doc: 'Within `range` m every `every` s or so, lays itself down to one side of you for `windup` s, then swings low over the ground from side to side like a metronome, `times` swings of `swing` s, one every `beat` s, each `half` radians either side of where you were: `dmg` if a swing meets you on the ground (it goes over a hop). The first reaches `reach` m, each one after that `grow` m further. Between swings it lifts its tip and waits. Nothing shows on the ground: the count is the sign. Then it sags for `rest` s. Its model lies where e.whipDir, e.whipReach and e.sweep say (critters.js buildWorm).',
    phases: { coil: 'build', tick: 'swing', tock: 'swing', rest: 'recoil' },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.4, every: 1.2, windup: 1, beat: 0.82, swing: 0.36, times: 5, reach: 0.17, grow: 0.06, half: 1.15, width: 0.014, high: 0.02, dmg: 2, rest: 1 },
    make: (_, p) => ({
      init(e) { e.tickCd = 0.6 + Math.random() * 0.6; e.whipDir = new THREE.Vector3(0, 0, 1); e.whipReach = p.reach; e.sweep = { lie: 0, lag: 0, tip: 0, drop: 0 }; e.tickN = 0; e.tickMid = 0; e.tickWay = 1; },
      tick(e, c, en) {
        if (e.state === 'emerge') return;
        const live = c.slow > 0 ? 1 : 0, W = e.sweep, from = e.emergeAt || e.pos, ease = (u) => (u = Math.max(0, Math.min(1, u)), u * u * (3 - 2 * u));
        const lay = (a, len) => { e.tickA = a; e.whipReach = len; e.whipDir.set(Math.sin(a), 0, Math.cos(a)); W.drop = (en.landAt(from.x + e.whipDir.x * len, from.z + e.whipDir.z * len, e.pos.y) - e.pos.y) / e.r; };
        e.tickCd -= c.dt; if (e.state !== 'approach') e.stateT -= c.dt * live;
        const side = e.tickWay * (e.tickN % 2 ? 1 : -1), reach = p.reach + p.grow * e.tickN;   // (the side this swing starts from)
        if (e.state === 'approach') {
          W.lie = W.lag = W.tip = 0;
          if (Math.hypot(c.foot.x - from.x, c.foot.z - from.z) < p.range && e.tickCd <= 0 && live && go(c)) { e.state = 'coil'; e.stateT = p.windup; e.tickN = 0; e.tickWay = -e.tickWay; e.tickMid = Math.atan2(c.foot.x - from.x, c.foot.z - from.z); en.tickWind(p.windup); }
        } else if (e.state === 'coil') {
          const k = 1 - e.stateT / p.windup;
          if (k < 0.5) e.tickMid = Math.atan2(c.foot.x - from.x, c.foot.z - from.z);
          W.lie = ease(k / 0.6); W.tip = 0.9 * W.lie * (k > 0.88 ? ease((1 - k) / 0.12) : 1); lay(e.tickMid + side * p.half * (1 + 0.12 * W.lie), p.reach * (0.5 + 0.5 * ease(k)));
          if (e.stateT <= 0) { e.state = 'tick'; e.stateT = p.swing; e.tickHit = false; en.tickGo(e, p); }
        } else if (e.state === 'tick') {
          const was = e.tickA, k = 1 - Math.max(0, e.stateT) / p.swing; W.lie = 1; W.tip = 0;
          lay(e.tickMid + side * p.half * (1 - 2 * ease(k)), reach); W.lag = -side * Math.sin(Math.PI * k) * 0.75;   // (its tip trails the swing)
          if (live && en.tickSweep(e, c, p, was, e.tickHit)) e.tickHit = true;
          if (e.stateT <= 0) { if (++e.tickN < p.times) { e.state = 'tock'; e.stateT = p.beat - p.swing; } else { e.state = 'rest'; e.stateT = p.rest; e.tickCd = p.every + p.rest; } }
        } else if (e.state === 'tock') {
          const k = 1 - Math.max(0, e.stateT) / (p.beat - p.swing);
          W.lag = side * 0.35 * Math.exp(-7 * k) * Math.cos(k * 11); W.tip = 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.12)) ** 0.7 || 0;   // overruns, lifts its tip, longer, and lays it down as the next begins
          lay(e.tickMid + side * p.half * (1 + 0.12 * Math.sin(Math.PI * k)), reach - p.grow * (1 - ease(k)));
          if (e.stateT <= 0) { e.state = 'tick'; e.stateT = p.swing; e.tickHit = false; en.tickGo(e, p); }
        } else if (e.state === 'rest') {
          W.lie = ease(e.stateT / p.rest * 1.6 - 0.2); W.tip = 0; W.lag *= Math.exp(-6 * c.dt);
          if (e.stateT <= 0) e.state = 'approach';
        }
      },
    }),
  },

  hangs: {
    doc: 'Hangs where it was put (stuck to a wall or the side of furniture): it never moves, turns, falls or gets knocked back. Hits land anywhere within `size` m of its middle.',
    props: { size: 0.1 },
    make: (_, p) => ({
      fly: true,                          // nothing pulls it down
      rooted: true,
      init(e) { e.faceLock = true; e.hitR = p.size; },
      tick(e) { e.vel.set(0, 0, 0); e.faceLock = true; },
    }),
  },

  brood: {
    doc: 'Every `every` s a `what` crawls out of it (where its model says things come out), as tough as it is; it stops while `max` of its own are still alive.',
    args: ['what'],
    props: { every: 5, max: 6 },
    make: ([what], p) => ({
      calls: what,
      init(e) { e.broodT = p.every; },
      tick(e, c, en) {
        if (c.slow === 0) return;           // frozen or stunned: nothing comes out
        if ((e.broodT -= c.dt) > 0) {
          if (e.broodT < knobs().nest.lead + 0.2) e.broodFull = broodCount(en, e) >= p.max;   // (its model squeezes only before a wasp that will come: --bug-attack-nest-lead)
          return;
        }
        e.broodT = p.every;
        if (broodCount(en, e) >= p.max) return;
        const child = en.spawn(what, (e.emergeAt || e.pos).clone(), e.maxHp / e.T.hp);
        child.motherId = e.id;
        e.hatchedT = 1;
        en.hatch(e, child);
      },
    }),
  },

  defend: {
    doc: 'When it is hit, the things it hatched (brood) that are alive dive at once for `time` s: they skip the wait between dives, and start one from `range` times their usual dive range. Real wasps defend a nest like this. A look-and-feel rule: no dive changes speed, reach or damage.',
    props: { time: 4, range: 2.5 },
    make: (_, p) => ({
      tick(e, c, en) {
        if (e.defendHp !== undefined && e.hp < e.defendHp) for (const o of en.list) if (o.motherId === e.id && !o.dead) { o.provokedT = p.time; o.provokedRange = p.range; }
        e.defendHp = e.hp;
      },
    }),
  },

  sentry: {
    doc: 'Of a nest\'s brood, the first `count` out stay by its entrance as sentries, hovering `circle` m out from it at up to `speed` m/s and starting no attack; a sentry joins the rest (the flying word takes over) once you come within `range` m of it, it is hurt, its nest is hit (defend) or its nest dies. A wasp coming out while fewer than `count` sentries are left takes the place of one that left or died. List it before the flying word.',
    args: ['count'],
    props: { range: 0.35, circle: 0.07, speed: 0.15 },
    make: ([count], p) => ({
      tick(e, c, en) {
        if (e.onSentry === undefined) {     // its first frame out: is its nest short of sentries?
          e.onSentry = false;
          if (e.motherId == null) return;
          let n = 0, mother = null;
          for (const o of en.list) if (o.id === e.motherId) mother = o; else if (!o.dead && o.onSentry && o.motherId === e.motherId) n++;
          if (!mother || mother.dead || n >= count) return;
          const ry = mother.root.rotation.y;   // its entrance, `circle` out from the wall it hangs on
          e.sentryAt = (mother.emergeAt || mother.pos).clone().add(_want.set(Math.sin(ry), -0.4, Math.cos(ry)).multiplyScalar(p.circle));
          e.sentryOf = mother; e.onSentry = true; e.flyHeld = true;
        }
        if (!e.onSentry) return;
        if (c.dist < p.range || e.provokedT > 0 || e.sentryOf.dead || e.hp < e.maxHp) { e.onSentry = false; e.flyHeld = false; return; }   // it goes for you
        const a = c.t * 0.9 + e.phase * 6, s = p.speed * c.slow;
        const to = _spot.set(e.sentryAt.x + Math.cos(a) * p.circle, e.sentryAt.y + Math.sin(c.t * 2.3 + e.phase) * p.circle * 0.3, e.sentryAt.z + Math.sin(a) * p.circle).sub(e.pos);
        e.vel.lerp(to.clampLength(0, 1).multiplyScalar(s * 6).clampLength(0, s), 1 - Math.exp(-3 * c.dt));
        en.move(e, e.vel, c.dt);
      },
    }),
  },

  dive: {
    doc: 'Within `range` m every `every` s or so, stops and rears for `windup` s (a rising buzz), then nosedives at where you were when it set off, at `speed` m/s for up to `reach` m: if it reaches you it stings for `dmg` and dies doing it. If it misses or hits a wall, it pulls up, rests `rest` s and goes back to circling. List it after the flying word.',
    phases: { windup: 'build', dive: 'swing', rest: 'recoil' }, span: { dive: (p) => p.reach / p.speed },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.35, every: 3, windup: 0.5, speed: 1.4, reach: 0.6, dmg: 6, rest: 0.6 },
    make: (_, p) => ({
      init(e) { e.diveCd = 1 + Math.random() * 1.5; e.diveDir = new THREE.Vector3(); },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;
        e.stateT -= c.dt * live;
        e.diveCd -= c.dt;
        if (e.provokedT > 0) { e.provokedT -= c.dt * live; e.diveCd = Math.min(e.diveCd, 0); }   // its nest was hit (the defend word)
        if (e.state === 'approach') {
          if (c.dist < (e.provokedT > 0 ? p.range * e.provokedRange : p.range) && e.diveCd <= 0 && live && !e.flyHeld && go(c)) { e.state = 'windup'; e.stateT = p.windup; e.flyHeld = true; e.faceLock = true; en.diveWind(e, p.windup); }
        } else if (e.state === 'windup') {
          e.vel.multiplyScalar(Math.exp(-10 * c.dt));
          en.move(e, e.vel, c.dt * live);
          e.root.rotation.y = Math.atan2(c.toP.x, c.toP.z);
          if (e.stateT <= 0) { e.state = 'dive'; e.diveLeft = p.reach; e.diveDir.copy(c.toP).normalize(); en.diveGo(e); }   // it aims where you are now, and doesn't turn again
        } else if (e.state === 'dive') {
          if (!live) return;
          const step = Math.min(e.diveLeft, p.speed * c.dt);
          const wall = en.world.cast(e.pos, e.diveDir, step + e.r * 0.5, null, false, WALL_HIT);
          const blocked = en.move(e, e.diveDir, wall ? Math.max(0, wall.distance - e.r * 0.5) : step, false);
          e.vel.copy(e.diveDir).multiplyScalar(p.speed);
          e.diveLeft -= step;
          if (e.pos.distanceTo(c.realPc || c.pc) < (en.playerRadius || 0.03) + (e.hitR || e.r)) { en.sting(e, c, p); return; }   // stung you (as soon as it touches, so its touch can't land first): it dies
          if (wall || blocked || e.diveLeft <= 0) { e.state = 'rest'; e.stateT = p.rest; e.vel.set(0, 0.3, 0); }   // missed: it pulls up
        } else if (e.state === 'rest') {
          e.vel.multiplyScalar(Math.exp(-4 * c.dt));
          en.move(e, e.vel, c.dt * live);
          if (e.stateT <= 0) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.diveCd = p.every; }
        }
      },
    }),
  },

  prism: {
    doc: 'Within `range` m every `every` s or so, stops, faces you and winds up for `windup` s (a ball of hot rainbow light grows between its forelegs), then lobs it in a slow arc (rising `peak` m over the straight line) at the floor under where you are, landing `beats` beats later; while it flies, a Warning circle and dome `radius` m round fill there. The ball spins as it goes: on every beat it fires a burst of bolts out every way, up, down and all round (`rows` rows between the two poles, `count` round its middle and fewer toward the poles; `speed` m/s, gone after `life` s or at the floor, a wall or furniture, `dmg` each; each burst turned half a gap from the last, so the gaps spiral). It lands as a Blast (`burst`) with a last burst. At most `most` balls fly at once. List it after on-beat so it throws on a beat.',
    phases: { windup: 'build', rest: 'fire' }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { range: 0.6, every: 6, windup: 0.6, beats: 4, peak: 0.18, radius: 0.12, count: 12, rows: 5, speed: 0.35, life: 1.2, dmg: 2, burst: 3, most: 3, rest: 0.6 },
    make: (_, p, where) => {
      if (!(Number.isInteger(p.beats) && p.beats >= 1)) throw new Error(`${where}: prism beats= must be a whole number of beats, 1 or more`);
      return {
      init(e) { e.prismCd = 1 + Math.random() * 3; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it stays put
        e.prismCd -= c.dt;
        if (e.firedT > 0) e.firedT -= c.dt;
        if (e.state === 'windup' && !live) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.prismCd = 1.5; }   // broken off
        if (e.state === 'approach') {
          if (c.dist < p.range && e.prismCd <= 0 && live && !e.flyHeld && en.prismBalls.flying() < p.most && go(c)) { e.state = 'windup'; e.stateT = p.windup; e.flyHeld = true; e.faceLock = true; e.vel.set(0, 0, 0); en.prismWind(e, p.windup); }
        } else if (e.state === 'windup') {
          let d = Math.atan2(c.flatDir.x, c.flatDir.z) - e.root.rotation.y;   // turns to face you
          d = Math.atan2(Math.sin(d), Math.cos(d));
          e.root.rotation.y += d * (1 - Math.exp(-12 * c.dt));
          if ((e.stateT -= c.dt) <= 0) { en.prism(e, c, p); e.state = 'rest'; e.stateT = p.rest; e.firedT = 0.3; }
        } else if (e.state === 'rest') {
          if ((e.stateT -= c.dt * live) <= 0) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.prismCd = p.every; }
        }
      },
      };
    },
  },

  'sand-devil': {
    doc: 'Within `range` m every `every` s or so, stops, faces you and winds up for `windup` s, then whips a sand devil up out of the ground in front of it (at most `most` at once). For `wait` s it stands and leans the way it will go, turning with you until the last `lock` s; then it runs straight at `speed` m/s to `past` m beyond where you were. There it stops for `turn` s and leans toward its owner, who has flown round to have you between them, and runs back to it (a sixth faster), where it falls apart. Whatever it runs through within `radius` m, on the ground or up to its own height, takes `dmg`, once on the way out and once on the way back. Kill its owner and it falls apart at the turn. No Warning: the lean is the sign. List it after the flying word.',
    phases: { windup: 'build', rest: 'fire' }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { range: 0.8, every: 5, windup: 0.6, wait: 0.9, lock: 0.3, speed: 0.72, past: 0.3, turn: 0.6, radius: 0.045, dmg: 3, most: 3, rest: 0.6 },
    make: (_, p) => ({
      init(e) { e.devilCd = 1 + Math.random() * 3; e.devil = null; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it stays put
        e.devilCd -= c.dt;
        if (e.firedT > 0) e.firedT -= c.dt;
        if (e.state === 'windup' && !live) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.devilCd = 1.5; }   // broken off
        if (e.state === 'approach' && e.devil) {   // its devil is out: it flies round to have you between them, and waits for it
          const D = e.devil; if (D.done) { e.flyHeld = false; e.devil = null; e.devilCd = p.every; return; }
          if (D.st === 'back') { e.vel.multiplyScalar(Math.exp(-6 * c.dt)); en.move(e, e.vel, c.dt * live); return; }
          _away.set(c.pc.x - D.end.x, 0, c.pc.z - D.end.z); if (_away.lengthSq() < 1e-6) _away.copy(D.dir).negate();
          const to = _spot.copy(c.pc).addScaledVector(_away.normalize(), 0.42).setY(c.pc.y + 0.24).sub(e.pos).multiplyScalar(4).clampLength(0, 0.55 * live);
          e.vel.lerp(to, 1 - Math.exp(-6 * c.dt)); en.move(e, e.vel, c.dt * live);
        } else if (e.state === 'approach') {
          if (c.dist < p.range && e.devilCd <= 0 && live && !e.flyHeld && en.sandDevils.list.length < p.most && go(c)) { e.state = 'windup'; e.stateT = p.windup; e.flyHeld = true; e.faceLock = true; e.vel.set(0, 0, 0); en.devilWind(e, p.windup); }
        } else if (e.state === 'windup') {
          let d = Math.atan2(c.flatDir.x, c.flatDir.z) - e.root.rotation.y;   // turns to face you
          d = Math.atan2(Math.sin(d), Math.cos(d));
          e.root.rotation.y += d * (1 - Math.exp(-12 * c.dt));
          if ((e.stateT -= c.dt) <= 0) { e.devil = en.whipDevil(e, c, p); e.state = 'rest'; e.stateT = p.rest; e.firedT = 0.3; }
        } else if (e.state === 'rest') {
          if ((e.stateT -= c.dt * live) <= 0) { e.state = 'approach'; e.faceLock = false; if (!e.devil) { e.flyHeld = false; e.devilCd = p.every; } }
        }
      },
    }),
  },

  bite: {
    doc: 'Up close (within `range` m) every `every` s or so, stops and draws back for `windup` s (its whine climbing; the aim locks halfway through), then darts at you at `speed` m/s for up to `reach` m: if it reaches you it bites for `dmg` and bounces off. Hit or miss, it backs off, rests `rest` s and goes back to flying. List it after the flying word.',
    phases: { windup: 'build', dart: 'swing', rest: 'recoil' }, lock: { windup: 0.5 }, span: { dart: (p) => p.reach / p.speed },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.25, every: 1.6, windup: 0.35, speed: 1.6, reach: 0.4, dmg: 1, rest: 0.5 },
    make: (_, p) => ({
      init(e) { e.biteCd = 0.8 + Math.random(); e.biteDir = new THREE.Vector3(); e.biteK = 0; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it stays put
        e.stateT -= c.dt * live;
        e.biteCd -= c.dt;
        if (e.state === 'approach') {
          if (c.dist < p.range && e.biteCd <= 0 && live && !e.flyHeld && go(c)) { e.state = 'windup'; e.stateT = p.windup; e.flyHeld = true; en.biteWind(e, p.windup); }
        } else if (e.state === 'windup') {
          if (e.stateT > p.windup * 0.5) { e.biteDir.copy(c.toP); e.biteDir.y += Math.max(0, c.foot.y + e.r * 1.05 - c.pc.y); e.biteDir.normalize(); }   // tracks you (no lower than its body clears your floor, so the floor never stops the dart), then locks on
          else e.faceLock = true;
          e.biteK = 1 - Math.max(0, e.stateT) / p.windup;
          e.vel.copy(e.biteDir).multiplyScalar(-0.12 * live);                // drawing back
          en.move(e, e.vel, c.dt * live);
          e.root.rotation.y = Math.atan2(e.biteDir.x, e.biteDir.z);
          if (e.stateT <= 0) { e.state = 'dart'; e.biteLeft = p.reach; e.biteK = 0; en.biteGo(e); }
        } else if (e.state === 'dart') {
          if (!live) return;
          const step = Math.min(e.biteLeft, p.speed * c.dt);
          const wall = en.world.cast(e.pos, e.biteDir, step + e.r * 0.5, null, false, WALL_HIT);
          const blocked = en.move(e, e.biteDir, wall ? Math.max(0, wall.distance - e.r * 0.5) : step, false);
          e.vel.copy(e.biteDir).multiplyScalar(p.speed);
          e.biteLeft -= step;
          const hit = e.pos.distanceTo(c.realPc || c.pc) < (en.playerRadius || 0.03) + e.r * 0.6;
          if (hit) en.bite(e, c, p.dmg);
          if (hit || wall || blocked || e.biteLeft <= 0) { e.state = 'rest'; e.stateT = p.rest; e.vel.copy(e.biteDir).multiplyScalar(hit ? -0.6 : -0.15).setY(0.15); }   // bounces off you (or pulls up)
        } else if (e.state === 'rest') {
          e.vel.multiplyScalar(Math.exp(-4 * c.dt));
          en.move(e, e.vel, c.dt * live);
          if (e.stateT <= 0) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.biteCd = p.every; }
        }
      },
    }),
  },

  lob: {
    doc: 'Within `range` m every `every` s or so, stops, turns its tail to you and lifts it for `windup` s (its lamp held lit), then lobs a glowing Shot from its tail in a slow, high arc (rising `peak` m over the straight line) that lands `flight` s later where you were when it threw; while it flies, a Warning circle and dome `radius` m round fill there. It lands as a Blast (`dmg`), then lies there as a glowing pool as big for `last` s, draining `drain` Health a second while you stand in it (jump it; overlapping pools add up; at most `most` at once, the oldest fades first). It rests `rest` s. Freezing or stunning it breaks the throw off. List it after the flying word.',
    phases: { windup: 'build', rest: 'fire' }, thrown: true,   // how its attack moves (src/attack-motion.js)
    props: { range: 0.6, every: 8, windup: 0.45, flight: 1.2, peak: 0.2, radius: 0.14, dmg: 2, drain: 1, last: 10, most: 12, rest: 0.6 },
    make: (_, p) => ({
      init(e) { e.lobCd = 1 + Math.random() * 3; },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it stays put
        e.lobCd -= c.dt;
        if (e.firedT > 0) e.firedT -= c.dt;
        if (e.state === 'windup' && !live) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.lobCd = 1.5; }   // broken off
        if (e.state === 'approach') {
          if (c.dist < p.range && e.lobCd <= 0 && live && !e.flyHeld && go(c)) { e.state = 'windup'; e.stateT = p.windup; e.flyHeld = true; e.faceLock = true; e.vel.set(0, 0, 0); en.lobWind(e, p.windup); }
        } else if (e.state === 'windup') {
          let d = Math.atan2(-c.flatDir.x, -c.flatDir.z) - e.root.rotation.y;   // its tail to you
          d = Math.atan2(Math.sin(d), Math.cos(d));
          e.root.rotation.y += d * (1 - Math.exp(-12 * c.dt));
          if ((e.stateT -= c.dt) <= 0) { en.lob(e, c, p); e.state = 'rest'; e.stateT = p.rest; e.firedT = 0.3; }
        } else if (e.state === 'rest') {
          if ((e.stateT -= c.dt * live) <= 0) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.lobCd = p.every; }
        }
      },
    }),
  },

  'light-string': {
    doc: 'Within `range` m every `every` s or so, faces you and draws back to `before` m from you over `windup` s, its light swelling, then flies straight through where you were at `speed` m/s for `length` m, hanging `lights` lights evenly in the air behind it, `high` m over the ground (or over the top of the rock you stand on). They hang for `hold` s after the last; then a spark runs down them the way it flew and each bursts in turn, `apart` s after the one before: a Blast `radius` m round where it hangs, `dmg`. One string can hurt you only once. No Warning: the lights are the sign. It rests `rest` s. A wall, or being frozen, stunned or killed, cuts the string short: what hangs there still goes off. List it after the flying word.',
    phases: { windup: 'build', string: 'swing', rest: 'recoil' }, span: { string: (p) => p.length / p.speed },   // how its attack moves (src/attack-motion.js)
    props: { range: 0.8, every: 4, windup: 0.5, before: 0.42, length: 0.84, speed: 0.76, lights: 8, high: 0.05, hold: 0.55, apart: 0.11, radius: 0.062, dmg: 3, rest: 0.6 },
    make: (_, p, where) => {
      if (!(Number.isInteger(p.lights) && p.lights >= 2)) throw new Error(`${where}: light-string lights= must be a whole number, 2 or more`);
      return {
      init(e) { e.stringCd = 1 + Math.random() * 3; e.stringDir = new THREE.Vector3(); },
      tick(e, c, en) {
        const live = c.slow > 0 ? 1 : 0;   // frozen or stunned: it stays put
        e.stringCd -= c.dt;
        if (e.state === 'windup' && !live) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.stringCd = 1.5; }   // broken off
        if (e.state === 'approach') {
          if (c.dist < p.range && e.stringCd <= 0 && live && !e.flyHeld && go(c)) { e.state = 'windup'; e.stateT = p.windup; e.flyHeld = true; e.faceLock = true; en.stringWind(e, p.windup); }
        } else if (e.state === 'windup') {
          let d = Math.atan2(c.flatDir.x, c.flatDir.z) - e.root.rotation.y;   // faces you
          d = Math.atan2(Math.sin(d), Math.cos(d));
          e.root.rotation.y += d * (1 - Math.exp(-12 * c.dt));
          e.vel.lerp(_spot.copy(c.flatDir).multiplyScalar(Math.max(-0.7, Math.min(0.7, (c.flat - p.before) * 6))), 1 - Math.exp(-10 * c.dt));
          en.move(e, e.vel, c.dt);
          if ((e.stateT -= c.dt) <= 0) { e.state = 'string'; e.stringDir.copy(c.flatDir); e.stringLeft = p.length; e.stringN = 0; e.string = en.lightStrings.start(e, p); en.stringGo(e); const top = en.groundUnder(c.pc), low = en.landAt(c.pc.x, c.pc.z, c.pc.y); e.stringTop = top !== null && top > low + 0.05 ? top : -Infinity; }   // it goes where you are now, and doesn't turn again. Up on a rock, the whole string hangs level with its top
        } else if (e.state === 'string') {
          const step = Math.min(e.stringLeft, p.speed * c.dt), y = Math.max(en.landAt(e.pos.x, e.pos.z, e.pos.y), e.stringTop);
          e.vel.copy(e.stringDir).multiplyScalar(p.speed).setY(Math.max(-0.5, Math.min(0.5, (y + p.high + 0.12 - e.pos.y) * 5)));
          const x = e.pos.x, z = e.pos.z; if (live) en.move(e, e.vel, step / p.speed);
          e.stringLeft -= step;
          if (e.stringN < p.lights && p.length - e.stringLeft >= (e.stringN + 0.5) * p.length / p.lights) { e.stringN++; en.lightStrings.hang(e.string, _spot.set(e.pos.x, y + p.high, e.pos.z)); }
          if (!live || e.stringLeft <= 0 || Math.hypot(e.pos.x - x, e.pos.z - z) < step * 0.3) { e.state = 'rest'; e.stateT = p.rest; e.string = null; }   // done, or something is in its way
        } else if (e.state === 'rest') {
          e.vel.multiplyScalar(Math.exp(-4 * c.dt)); en.move(e, e.vel, c.dt * live);
          if ((e.stateT -= c.dt * live) <= 0) { e.state = 'approach'; e.flyHeld = false; e.faceLock = false; e.stringCd = p.every; }
        }
      },
      };
    },
  },

  bleeds: {
    doc: 'Its hits that land (past i-frames, dodges and shields) make you bleed: you lose `dps` Health a second for `seconds` s. Every hit adds its own bleed, so they stack.',
    args: ['seconds'],
    props: { dps: 1 },
    make: ([seconds], p) => ({ init(e) { e.bleeds = { seconds, dps: p.dps }; } }),
  },

  rolls: {
    doc: 'Its body rolls along the floor as it moves (no animation of its own).',
    make: () => ({ rolls: true }),
  },

  'on-beat': {
    doc: 'Keeps time with the song: it pulses on every beat, and the attack words listed after it that wind up (leap, ball-charge, poke, whirlwind, swat, charge-shot, whip, dive, bite, lob, light-string, prism, sand-devil, stitch, hose, metronome, burrow) only start on every `every`th beat (4: on the bar), so its attacks go off with the music.',
    props: { every: 1 },
    make: (_, p, where) => {
      if (!(Number.isInteger(p.every) && p.every >= 1)) throw new Error(`${where}: on-beat every= must be a whole number of beats, 1 or more`);
      return {
        init(e) { e.beatN = null; e.beatPulse = 0; },
        tick(e, c) {
          const n = Math.floor(c.beat), on = e.beatN !== null && n !== e.beatN;   // a new beat this frame
          e.beatN = n; e.beatAt = c.beat;                                         // (a firefly's lamp keeps time with it)
          e.beatPulse = on ? 1 : Math.max(0, e.beatPulse - c.dt * 4);           // its model (or the size pulse) shows it
          c.wait = !(on && n % p.every === 0); c.gapped = false;   // the music keeps its time: the attack gap doesn't hold it
        },
      };
    },
  },

};

// Check one word use from a content file and build it. Throws a message that names the file
// and line, so a typo in a .kdl file says exactly what's wrong.
export function makeWord(registry, node, where) {
  const def = registry[node.name];
  if (!def) throw new Error(`${where}: unknown word "${node.name}". Known words: ${Object.keys(registry).join(', ')}`);
  const want = def.args || [];
  if (node.args.length !== want.length) throw new Error(`${where}: "${node.name}" takes ${want.length ? want.join(', ') : 'no arguments'}, got ${node.args.length}`);
  for (const k of Object.keys(node.props)) if (!(def.props && k in def.props)) throw new Error(`${where}: "${node.name}" has no setting "${k}"${def.props ? ` (it has: ${Object.keys(def.props).join(', ')})` : ''}`);
  // a block word (every N { … }) builds its children from its own little vocabulary
  if (def.block && !node.children.length) throw new Error(`${where}: "${node.name}" needs a { block } of effects (${Object.keys(def.block).join(', ')})`);
  if (!def.block && node.children.length) throw new Error(`${where}: "${node.name}" doesn't take a { block }`);
  const children = def.block ? node.children.map((c) => makeWord(def.block, c, where.replace(/:\d+$/, ':' + c.line))) : null;
  try {
    return def.make(node.args, { ...def.props, ...node.props }, where, children);
  } catch (e) {
    throw new Error(e.message.startsWith(where) ? e.message : `${where}: ${e.message}`);
  }
}

// ------------------------------------------------------------------ treasure words
// A treasure (content/treasures.kdl) is a few of these. Each one adds its effect to the run's
// combined effects, `mods` (see newMods): the systems read mods, never treasure ids. Damage
// numbers are multiples of the run's power (attack damage x 1.8) unless the doc says otherwise.

// What a run has with no treasures
export function newMods() {
  return {
    bubbles: { pierce: 1, echo: null, golden: null, giant: null },
    element: {},                     // element -> its attack's numbers (ELEMENT_BASE, raised by element-up)
    hits: { bubbles: { mark: 0, markMore: 0, crit: null, pin: 0 }, splash: { mark: 0, markMore: 0, crit: null, pin: 0 }, tentacles: { mark: 0, markMore: 0, crit: null, pin: 0, venom: null, echo: null, edge: null, coil: null } },
    popZap: null,
    mouse: null,                     // toy-mouse: { every, dmg, speed, size, splash, push }
    reflect: null,                   // reflect: { every, invuln, dmg }
    deathSave: null,                 // death-save: { health } (a share of max Health)                    // zap-on-pop: { chance, count, range, stun, dmg }
    stats: { add: {}, pct: {}, times: {}, dodge: [] },     // stat bonuses: added, and % of the starting value; times: what a Range cost leaves of the whole (Run.S); dodge: each Dodge, closing that share of the gap to the cap (Run.S)
    landingShockwave: null, landingBurn: null, extraJumps: 0,
    dodgeCap: 0,                     // dodge-cap: added to the usual 60% most Dodge (Run.S)
    xpReach: 1, xpMult: 1, healOnKill: 0, healOnHit: null, damageTaken: 1,
    growth: [], bugSpeed: 1, moreBugs: 1, cardChoices: 0,
    luckySave: null,                 // lucky-save: { most, health, invuln } (run.js hurt)
    twinCopy: null,                  // twin-copy: { share, most } (run.js offer)
    endSweep: null,                  // end-sweep: { bonus } (run.js sweepXp)
    luckCrit: null,                  // crit-per-luck: { every, most, scopes, given } Crit chance from Luck, kept live by run.js S
    squeaks: [], onHurt: [], onAttack: [], landHeal: null, spotlight: null, burstOnKill: null, cardRarity: 0,
    crumbs: null,                    // crumb-on-kill: { chance, health }
    leaves: [],                      // leave-on-kill: { chance or every, last, health, look, event } (run.js)
    whiles: [],                      // conditionals: { when, stat, amount, percent } (Run.S)
    per: [],                         // converters: { stat, amount, every, of, percent } (Run.S)
    timed: [], orbit: null, beam: null, aura: null,
    eliteBonus: null,                // elite-bonus: { every } every `every`th Elite beaten leaves a second treasure
    swat: null,                      // swat: { back, reach } an attack of yours in flight (or a burst, or a lash) knocks a bug's Shot back at it (enemies.js swatShots)
    stomp: null,                     // stomp: { dmg, step, most, safe, reach, drop } falling onto a bug stomps it (run.js stomp)
    moreTreasures: 0,                // more-treasures: chance each scheduled room treasure brings another
    polyps: null,                    // polyps: { count, dmg } little helpers that shoot with you
    rebirth: null,                   // rebirth: { time } once an act, a killing blow makes you a polyp for a while
    shield: { faster: 0, sooner: 0, fullDamage: 0, bursts: [], fromHealth: false, near: [], invuln: 0 },   // the Shield stat's treasures (src/shield.js)
    rebound: false, decoy: null, fireTrail: null,
    wake: null,                      // wake: { time, radius, slow, dmg, blast, ignite, cooldown } a slowing trail a jump sets off (src/wake.js)
    tether: null,                    // tether: { every, time, range, dps, tick, width } a beam to a hit bug that cuts what it touches (src/tether.js)
    noRegen: false,                  // no-regen: Health regen does nothing (true), or only once rebirth has saved you ('revived')
    touch: null,                     // touch-sting: { dmg, every, reach }
    touchZap: null,                  // touch-zap: { dmg, stun, each, reach } (gadgets.js)
    overkill: null,                  // overkill: { reach, passes, least } (enemies.js)
    charged: [],                     // charged-shot: { when, time, strike, chain, dmg, key } (run.js builds the charge, bubbles.js spends it)
    adorn: [],                       // adorn: extra pieces on the jelly (src/adornments.js)
    owners: {},                      // which treasure/evolution set mouse, reflect, deathSave, rebirth (the HUD's timer faces)
    eliteDamage: 1,                  // elite-damage: hits on Elites and the boss do this much
    statusDamage: [SHATTER],         // status-damage: { status, more, by, elites, perStack, after, thaw } (enemies.js)
    statusTaken: [],                 // status-taken: { status, less } (run.js)
    killsOf: [],                     // on-kill-of: { status, by, effects } (run.js onKill)
    nth: [],                         // nth-attack: { every, random, effects } (bubbles.js volley, combat.js fire)
    stingCount: [],                  // sting-count: { every, effects } (combat.js fire)
    buffs: [],                       // stack-buff: { event, stat, amount, percent, time, stacks, key } (run.js)
    burnRamp: null,                  // burn-ramp: { step, most } Burn grows the longer a bug burns (bubbles.js)
    refreshAll: [],                  // refresh-all: statuses a hit on a bug that has it refreshes on every bug (bubbles.js)
    chillFreeze: null,               // chill-to-freeze: { hits, time } (bubbles.js strike)
    healOnCrit: 0,                   // heal-on-crit: Health gained on each Crit (run.js)
    healOnTreasure: 0,               // heal-on-treasure: share of max Health given back on each Treasure you take (run.js gain)
    critBonus: 0,                    // crit-damage: added to Crit multiplier (bubbles.js, combat.js)
    regenMult: 1,                    // regen-mult: multiplies Health healing, Health regen and Shield refill (run.js, shield.js)
    firstTreasureBonus: 0,           // first-treasure-bonus: extra Treasure picks on the first Treasure opened each act (run.js)
    eliteJump: null,                 // elite-jump: { jumps, time } extra mid-air jumps after killing an Elite (run.js)
    stillHeal: null,                 // still-heal: { health, wait, radius } (gadgets.js, run.js)
    bombOnHit: null,                 // bomb-on-hit: { every, dmg, fuse, radius } (run.js -> gadgets)
    missileOnHit: null,              // missile-on-hit: { every, dmg, speed, turn, life } (run.js -> gadgets)
    cooldownScale: 1,                // cooldown-scale: multiplies Treasure cooldowns and timer periods (0.75 = 25% shorter)
    slideOnHit: [],                  // slide-on-hit: { status, distance } (bubbles.js strike)
    percentDots: [],                 // percent-dot: { status, share, boss } (bubbles.js effects)
    spreadInRange: [],               // spread-in-range: { status, radius } a bug passes its status on to bugs within radius (bubbles.js effects)
    split: null,                     // split-on-hit: { count, dmg, angle } (bubbles.js pop)
    splashShots: [],                 // splash-shots, echo-bubble from="splash": { min, count, dmg } (bubbles.js glitterBurst)
    randomStatus: null,              // random-status: { statuses, time } each glitter bomb rolls one (bubbles.js glitterBurst)
    gild: null,                      // gild: { chance, time, bombs } (bubbles.js glitterBurst, gildTick)
    splashReflect: false,            // splash-reflect: a burst near a wall goes off again, thrown back off it (bubbles.js)
    wish: null,                      // wish: { kills } once an act, a splash that kills that many gives a level-up (run.js)
    jackpot: null,                   // crumb-on-kill drop="level": { chance } a kill drops XP worth a whole level (run.js onKill)
    pushedHits: false,               // pushed-hits: a bug a gust shoves knocks into the bugs on its way (enemies.js push)
    glide: null,                     // glide: { fall, push } hold jump in the air to drift down (player.js), gusts blown then push further (bubbles.js)
    freeAttacks: 0,                  // stat bubbles … no-penalty=#true: Attacks that cost the others no damage (bubbles.js share)
    ricochet: 0,                     // rebound walls-only=#true: wall ricochets a bubble gets (bubbles.js fly)
    trap: null,                      // trap-on-hit: { chance, time } (bubbles.js strike)
    homing: null,                    // homing: { turn, reach } (bubbles.js fly)
    wobble: null,                    // wobble: { width, rate } (bubbles.js fly)
    focusRamp: null,                 // focus-ramp: { step, most } (bubbles.js strike)
    bigSplash: null,                 // big-splash: { reach, dmg } (bubbles.js splash)
    travelBoost: null,               // travel-boost: { step, per } (bubbles.js strike)
    execute: null,                   // execute: { under, elites } (enemies.js applyDamage)
    freshMore: 0, freshAbove: 0.9,   // fresh-damage: hits on a bug above freshAbove of its Health do this much more (enemies.js)
    closeMore: 0, closeRange: 0,     // close-damage: hits whose edge is within closeRange m do this much more (enemies.js)
    farMore: 0, farRange: 0,         // far-damage: hits whose edge is beyond farRange m do this much more (enemies.js)
    bleedOnHit: null,                // bleed-on-hit: { chance, dmg, time, stacks } (run.js -> combat.bleed)
    hitLess: 0, hitLeast: 0.5, hitShare: 0.25,   // hit-less: each hit on you takes this much less, never below hitLeast or hitShare of the hit (run.js hit)
    bossLevels: 0,                   // boss-levels: Treasures that level up when an act's boss falls (run.js onBossDead)
    nightLight: null,                // night-light: { radius, most } (gadgets.js; while "lit")
    bounty: null,                    // bounty: { every, stat, far, amount, cap } (gadgets.js marks, run.js onKill pays)
    distanceXp: { xp: 0, every: 2 }, // distance-xp: XP for every `every` m swum (run.js)
    wakeBubble: null,                // wake-bubble: { dmg, every, life, reach } (run.js pedometer, bubbles.js leaveBubble)
    drain: { dps: 0, least: 1, share: 0 },     // health-drain: Health lost a second, never below least or share of max Health (run.js)
    ghosts: null,                    // ghosts: { chance, time, dmg, speed, rest, most } (gadgets.js)
    // the little jellies (Jelly Mould, src/turrets.js) and the Summoner Jelly's Attack upgrades
    turretElements: [],              // turret-element: the Elements they fire, taken in turn by each one set down
    turretOn: [],                    // turret-on: { when, every, effects } what goes off where one stands
    turretUp: { rate: 1, most: 0, health: 1, time: 1, perElement: 0, crit: 0, critMult: 2, addTime: 0 },   // turret-up (several: multiply, add)
    turretRelay: null,               // turret-relay: { radius, dmg } your shots passing one take its Element
    prismNodes: [],                  // prism-node: { every, time, most, range, dmg, once } light nodes that fire with your Light Beam (bubbles.js)
    // the Plunder Jelly's Treasure picks and hoard (docs/jelly-types/types/plunder.md; run.js dealTreasures, ui.js choose)
    treasureRespin: { count: 0, luck: 0 },   // treasure-respin: Re-spins each Treasure pick, and the Luck each one adds
    spinMatch: 3,                    // spin-match: how many of one rarity on a Treasure Spin upgrade one of them (stats.js threeOfAKindTreasures)
    spinOptions: {},                 // spin-option: { trade: { count }, gamble: { takes, speed, damage } } buttons on Treasure picks
    chestRarityMult: {},             // chest-rarity-mult: rarity -> how much likelier in Treasure picks (run.js rollChest, spin.js tierOdds)
    onTreasureLevel: [],             // on-treasure-level: { stat, amount, percent } for the run each time a Treasure levels up (run.js addLevel)
    onTreasure: [],                  // on-treasure: { effects } done round you as you touch a Treasure in the room (run.js treasureOpened)
    onTreasureStats: null,           // on-treasure-stats: { health, shield, shieldMost } for the act on each Treasure touched (run.js treasureOpened)
    treasureSave: null,              // treasure-save: { health } once an act, a Treasure given up holds the last of your Health (run.js hurt)
    wanted: null,                    // wanted: { every, pull, rate, time } a bug Wanted now and then (gadgets.js tickWanted, run.js wantedKill)
    wantedUp: { every: 1, vuln: 0, elites: false, eliteDrop: 0, cooldown: 0 },   // wanted-up: every multiplies, the rest add (elites: any)
    rollDamage: null,                // roll-damage: { chance, high, low } each hit of your main attack rolls high or low (bubbles.js strike)
    broadside: null,                 // broadside: { every, most, spread } every Nth volley fires more, one per Epic or Legendary owned (bubbles.js elementVolley)
    // the one-of-a-kind Epic Treasures (Feather, Step Stool, Cheese Wedge...)
    fallScale: 1,                    // fall-slow (Feather): your falling speed is this share of usual (player.js)
    highDamage: null,                // high-damage (Step Stool): { step, per, most } hits do more the higher you are above the bug (enemies.js)
    ripenXp: null,                   // ripen-xp (Cheese Wedge): { time, bonus } XP left on the floor that long is worth more (pickups.js)
    attackScale: { rate: 1, dmg: 1, size: 1 },   // attack-scale (Metronome, Sewing Machine): Fire rate and Attack size multipliers (Run.S), and your attacks' own damage (bubbles.js volleys, Run.tentacleStats)
    idleFlash: null,                 // idle-flash (Camera Flash): { charge, radius, dmg, stun } (run.js flashCharge, cameraFlash)
    spreadStatuses: null,            // spread-statuses (Domino): { count, range } (run.js domino)
    skipTreasure: null,              // skip-treasure (Price Tag): { dmg, rate, health } what each skipped Treasure pick gives (run.js skipTreasurePick)
    treasureReroll: false,           // treasure-reroll (Receipt): your rerolls work on Treasure picks too (run.js offer)
    extraRerolls: 0,                 // extra-rerolls (Cassette Tape), treasure-reroll (Receipt): more rerolls each act
    // the Deep End's Pressures (content/pressures.kdl, PRESSURE_WORDS): the run's chosen hardness
    bugHealth: 1, eliteHealth: 1, bossHealth: 1,   // bug-health, elite-health, boss-health: Health multipliers (run.js)
    fewerRerolls: 0,                 // fewer-rerolls: level-up rerolls taken off each act's (run.js start)
    badNight: [],                    // bad-night: the Bosses (content/bosses.kdl ids) that fight their Bad Night (run.js boss start)
    bugGuards: 0,                    // bug-guard: direct hits each night bug shrugs off before it takes damage (enemies.js guard)
    wallSpring: null,                // wall-spring (Doorstop): { speed, time, invuln, cooldown } bumping a wall springs you off it (player.js, run.js)
  };
}

const BY = ['bubbles', 'tentacles', 'splash', 'all'];   // splash: a glitter bomb's burst (types on); all is all three
const scopes = (by, where) => {
  if (!BY.includes(by)) throw new Error(`${where}: by= must be one of ${BY.join(', ')}`);
  return by === 'all' ? ['bubbles', 'tentacles', 'splash'] : [by];
};
const ELEMENT_IDS = ['fire', 'lightning', 'ice', 'acid', 'wind', 'glitter', 'poison', 'signal', 'prism', 'plunder'];   // poison: the Poison jelly type's attack only (it replaces acid there); signal: the Summoner Jelly's; prism: the Prism Jelly's Light Beam; plunder: the Plunder Jelly's Doubloon
const TURRET_ELEMENTS = ['fire', 'lightning', 'ice', 'poison', 'wind', 'glitter'];   // what turret-element can give a little jelly

// The statuses a bug can have, as status-damage, status-taken and on-kill-of name them. Each has a
// reader in Enemies.statuses (bubbles.js adds burning, combat.js bleeding) giving its stacks, 0 for none.
export const STATUSES = ['frozen', 'chilled', 'slowed', 'stunned', 'marked', 'burning', 'bleeding', 'poisoned'];
const RANDOM_STATUSES = ['burning', 'chilled', 'stunned', 'slowed'];   // what random-status can roll (bubbles.js colour)
// What dealt a hit, as `by=` names it: a plain bubble, a tentacle, a splash, or an Element's shot
// (its burn, arcs and puddles go by the Element's name too)
export const HIT_BY = ['all', 'bubble', 'tentacle', 'splash', ...ELEMENT_IDS];
export const hitBy = (source, element) => (source === 'bubble' && element) || source;
const status = (name, word) => { if (!STATUSES.includes(name)) throw new Error(`${word}: status must be one of ${STATUSES.join(', ')}, not "${name}"`); return name; };
const by = (name, word) => { if (!HIT_BY.includes(name)) throw new Error(`${word}: by= must be one of ${HIT_BY.join(', ')}, not "${name}"`); return name; };
// Shatter: Fire on a frozen bug does 3x and thaws it. Every run has it (a status-damage)
const SHATTER = Object.freeze({ status: 'frozen', more: 2, by: 'fire', elites: false, bugs: true, perStack: 0, thaw: true, blast: 0, blastDmg: 0 });

// Each element is its own attack (bubbles.js): a projectile it fires on its own timer, separate
// from the bubbles. Its numbers start here; upgrade treasures (element-up) raise them. Every
// element has the common ones; `rate` shots a second and `dmg` x attack damage per hit are at your
// starting Fire rate and Attack damage, and scale with them (and Range, Attack size and extra
// Bubbles count too).
export const ELEMENT_BASE = {
  common: { rate: 0.75, dmg: 0.6, count: 0, pierce: 0, speed: 1, range: 1 },
  fire: { burn: 1, burnTime: 3, spread: 0.06, burnStacks: 1, spreadMore: 1 },        // burn dps x, seconds, how far a death spreads it, Burns one bug can hold at once, burn dps x on the bugs a death spreads it to
  lightning: { chain: 3, bolt: 1, stun: 0.5, chainRange: 0.16, rate: 1.1, revisit: 0, stunFirst: 0, eliteBolt: 1 },   // arcs, arc damage x, stun s, arc reach m, arcs may return to a bug already hit (1), arcs go to Stunned bugs first (1), arc damage x on Elites and the boss
  ice: { chill: 2, frost: 0, slowedMul: 1, rate: 1, dmg: 2, speed: 0.5, frostbite: 0, chillPierce: 0, grow: 0, chillSpread: 0 },   // chill s, frost: chills the whole splash, slowed enemies take x, frostbite: Chill hurts for this share of the hit a second, chillPierce: shards fly through bugs already Chilled, grow: a shard grows this much with each bug it hits, chillSpread: a hit Chills enemies this far (m) off too
  acid: { puddleDmg: 1, puddleSize: 1, puddleTime: 3.5, puddles: 6, rate: 1.05 },   // puddle damage x, size x, seconds, most at once
  wind: { push: 0.6, pierce: 1, speed: 1.6 / 0.57, rate: 0.88, dmg: 1.5, windup: 0.28, collision: 1, falloff: 0, angle: 0 }, // half base bubble rate; windup s, scenery collision damage x; falloff: damage lost per bug a gust goes through past the 3rd, angle: degrees a second gust fires off to the side
  glitter: { width: 0.08 / 0.026, splash: 1, slow: 0, rate: 1.05, speed: 0.4 / 0.57 },            // splash width x, splash damage x, slow s
  // the Poison jelly's blob (docs/jelly-types/types/poison.md): its burst, a 5 cm sphere (width, as glitter's), does no
  // damage but adds a Poison stack; each stack does `poison` x 20% of Attack damage a second for poisonTime s, up to poisonStacks
  poison: { poison: 1, poisonTime: 5, poisonStacks: 5, width: 0.05 / 0.026 },
  // the Summoner Jelly's Signal Shot (docs/jelly-types/types/summoner.md): a fast light dart that Signals the bug it
  // hits for `signal` s (one bug at a time); little jellies shoot a Signalled bug first and hit it `signalMore` harder
  signal: { signal: 3, signalMore: 0.25, speed: 1.4 },
  // the Prism Jelly's Light Beam (docs/jelly-types/types/prism.md): beam=1 lands at once along a ray (bubbles.js beam), up to
  // `far` more damage at the end of its Range; a Crit splits into `rays` rays `rayAngle` degrees either side, each hitting
  // the first other bug within `rayReach` m for `rayDmg` of the hit
  // Its Attack upgrades' numbers (content/upgrades.kdl, element-up "prism"): bounce off walls at the nearest bug within
  // bounceReach m, bounceMore harder (Backboard); farthest=1 aims at the farthest bug (Far Focus); killRays more rays all
  // round on a Crit kill (Shatter Light); linger s the beam hangs, hitting bugs that cross it for lingerDps x the hit a
  // second (Ribbon Beam); every burstEvery-th volley is `burst` beams 0.1 s apart for burstDmg each (Burst Ray); a
  // Crit Stuns bugs within dazzle m for dazzleStun s (Dazzle)
  // the Plunder Jelly's Doubloon (docs/jelly-types/types/plunder.md): a plain fast coin, 0.72 m/s; its upgrades are words
  // (roll-damage, broadside, wanted-up), not numbers here
  plunder: { speed: 1.26 },
  prism: { beam: 1, far: 0.1, rays: 2, rayDmg: 0.45, rayReach: 0.18, rayAngle: 28, bounce: 0, bounceReach: 0.25, bounceMore: 0.3, farthest: 0, killRays: 0, linger: 0, lingerDps: 0.8, lingerTick: 0.2, burst: 0, burstEvery: 0, burstDmg: 0.6, burstGap: 0.1, dazzle: 0, dazzleStun: 0.8 },
};
// element-up numbers that add (the rest multiply)
export const ELEMENT_ADD = new Set(['rays', 'far', 'bounce', 'farthest', 'killRays', 'linger', 'burst', 'burstEvery', 'dazzle', 'count', 'pierce', 'chain', 'burnTime', 'puddleTime', 'puddles', 'frost', 'slow', 'slowedMul', 'frostbite', 'chillPierce', 'grow', 'chillSpread', 'falloff', 'angle', 'revisit', 'stunFirst']);
// What each of those numbers is, for the balance editor
export const ELEMENT_HINTS = {
  rate: 'shots a second', dmg: 'damage per hit (× attack damage)', count: 'extra shots at once', pierce: 'enemies each shot goes through',
  speed: 'shot speed', range: 'how far it reaches', burn: 'burn damage a second', burnTime: 'seconds a burn lasts',
  spread: 'how far (m) a burning kill spreads the burn', burnStacks: 'Burns one bug can hold at once (each re-hit adds one)', spreadMore: 'Burn damage x on the bugs a burning kill spreads it to', chain: 'enemies a bolt arcs to', bolt: 'arc damage',
  stun: 'stun seconds', chainRange: 'arc reach (m)', revisit: 'arcs may return to a bug already hit (1 = on)', stunFirst: 'arcs go to Stunned bugs first (1 = on)', eliteBolt: 'arc damage on Elites and the boss', chill: 'chill seconds', frost: 'chilling the whole splash (1 = on)',
  slowedMul: 'extra damage slowed enemies take', puddleDmg: 'puddle damage', puddleSize: 'puddle size',
  puddleTime: 'seconds a puddle lasts', puddles: 'most puddles at once', push: 'how far it pushes',
  windup: 'wind-up before each shot (s)', collision: 'damage when a pushed enemy hits furniture',
  falloff: 'damage each gust loses on every bug it goes through past the 3rd (0.2 = 20%)', angle: 'degrees an extra gust fires off to the side',
  width: 'splash width', splash: 'splash damage', slow: 'slow seconds',
  frostbite: 'Chill damage a second, as a share of the hit', chillPierce: 'shards fly through already Chilled bugs (1 = on)', grow: 'how much a shard grows with each bug it hits', chillSpread: 'how far (m) a hit Chills other enemies',
  poison: 'Poison damage a second', poisonTime: 'seconds a Poison stack lasts', poisonStacks: 'Poison stacks one bug can hold',
  bounce: 'times a Light Beam bounces off a wall', bounceReach: 'how far from the wall it finds a bug (m)', bounceMore: 'extra damage after a bounce', farthest: 'aims at the farthest bug (1 = on)', killRays: 'rays all round on a Crit kill',
  linger: 'seconds a beam hangs in the air', lingerDps: 'hanging beam damage a second (x the hit)', burst: 'beams in a burst', burstEvery: 'every Nth volley is a burst', burstDmg: 'each burst beam\'s share of the hit', dazzle: 'Crit Stun radius (m)', dazzleStun: 'Crit Stun seconds',
  far: 'extra damage at the end of Range (0.1 = 10%)', rays: 'rays a Crit splits into', rayDmg: 'each ray\'s share of the hit', rayReach: 'how far a ray reaches (m)', rayAngle: 'degrees each ray turns off the beam',
  signal: 'seconds a Signal lasts', signalMore: 'extra damage little jellies do to the Signalled bug (0.25 = 25%)',
};
export const elementParams = (id) => ({ ...ELEMENT_BASE.common, ...ELEMENT_BASE[id] });

// effects that fire on an `every N { … }` timer; each gets (gadgets, ctx) when it fires
export const TIMED_WORDS = {
  ring: {
    doc: 'A ring around you, `radius` m: stings everything inside for `dmg`, pushes it out by `push` m, freezes it for `freeze` s, slows it for `slow` s, Chills it for `chill` s, Stuns it for `stun` s. `elites=#false` spares elites and the boss; it shows for `show` s; `look` is "ring", "chord" (vibrating arcs), "needles" (streaks to actual targets) or "fire" (a ring of flame with a burst, embers and a boom; blue with Blue Flame).',
    args: ['radius'],
    props: { dmg: 1, push: 0, freeze: 0, slow: 0, chill: 0, stun: 0, elites: true, color: '#ffffff', look: 'ring', show: 0.45 },
    make: ([radius], p) => ({ kind: 'ring', radius, ...p }),
  },
  zap: {
    doc: 'Zaps the `count` nearest enemies within `range` m with a jagged bolt, `dmg` each. `target="toughest"` picks the ones with the most Health left instead (an Elite or the boss counts as the most). `look` is "signal" or "bolt" (a lightning bolt, which counts as a lightning arc).',
    args: ['count'],
    props: { range: 0.45, dmg: 2, target: 'nearest', look: 'signal' },
    make: ([count], p) => {
      if (p.target !== 'nearest' && p.target !== 'toughest') throw new Error('zap: target must be nearest or toughest');
      if (p.look !== 'signal' && p.look !== 'bolt') throw new Error('zap: look must be signal or bolt');
      return { kind: 'zap', count, ...p };
    },
  },
  brick: {
    doc: 'Drops a brick at your feet, `size` times the usual size; the first enemy on the ground to step on it (an Elite or the Boss too) takes `dmg`, and with `burst` (m) so does every enemy within that of the brick. Lasts `last` s, at most `most` on the floor.',
    props: { dmg: 4, last: 14, most: 5, size: 1, burst: 0 },
    make: (_, p) => ({ kind: 'brick', ...p }),
  },
  marble: {
    doc: 'Rolls a marble `size` times the usual size out the way you face at `speed` m/s for `life` s, bouncing off walls; each enemy it bowls through takes `dmg`. Like a pinball, each of its first `bounces` wall hits adds `grow` (0.2 = 20%) of its first damage to it, and lets it bowl the same bugs again.',
    props: { dmg: 2, speed: 0.825, life: 1.47, size: 1, bounces: 0, grow: 0.2 },
    make: (_, p) => ({ kind: 'marble', ...p }),
  },
  swatter: {
    doc: 'A fly swatter slaps down on the nearest flying bug within `range` m for `mult` times your Attack damage and Stuns it for `stun` s; with no flyer that close, it swats the nearest bug for `plain` times instead.',
    props: { mult: 3, plain: 2, stun: 1, range: 0.3 },
    make: (_, p) => ({ kind: 'swatter', ...p }),
  },
  geyser: {
    doc: 'Lobs a fizzing bomb at the biggest crowd within `range` m; after `fuse` s it erupts in a foam column: every bug within `radius` m of it takes `dmg` times your Attack damage and is thrown up into the air (`lift` m/s up, not Elites or the boss), Stunned until it lands.',
    props: { range: 0.4, radius: 0.1, dmg: 2, fuse: 0.6, lift: 0.4 },
    make: (_, p) => ({ kind: 'geyser', ...p }),
  },
  puddle: {
    doc: 'Drops an ice cube at your feet that melts into a slippery puddle `radius` m round for `last` s (at most `most` at once): a bug that walks onto it takes `dmg` times your power, skids on and is Stunned for `skid` s if above 0 (each once per puddle), and loses `slow` (0.5 = 50%) of its speed while on it. Pair it with `while "wet"` for something while you\'re on one.',
    props: { radius: 0.15, last: 5, skid: 0.5, most: 3, dmg: 0, slow: 0 },
    make: (_, p) => ({ kind: 'puddle', ...p }),
  },
  lash: {
    doc: 'In a when-hit block: one of your tentacles lashes the enemy that hit you (if it\'s within `range` m) for `dmg` times your Tentacle damage. `all=#true`: every enemy within your Tentacle reach is lashed instead (`range` is ignored).',
    props: { dmg: 2, range: 0.2, all: false },
    make: (_, p) => ({ kind: 'lash', ...p }),
  },
  grab: {
    doc: 'A tentacle shoots out up to `range` m, grabs the toughest enemy there (most Health left; never the boss) and reels it in to you, slamming it for `dmg` times your Tentacle damage; every other enemy it is dragged through takes the same.',
    props: { range: 0.3, dmg: 3 },
    make: (_, p) => {
      if (!(p.range > 0 && p.dmg > 0)) throw new Error('grab: range and dmg must be above 0');
      return { kind: 'grab', ...p };
    },
  },
  ink: {
    doc: 'In a when-hit block: you squirt an ink cloud; for `time` s, a hit from an enemy within `radius` m of you misses `miss` (0.5 = half) of the time, as a second chance beside your Dodge (so together they stay under 100%).',
    props: { radius: 0.15, time: 2, miss: 0.5 },
    make: (_, p) => {
      if (!(p.radius > 0 && p.time > 0 && p.miss > 0 && p.miss < 1)) throw new Error('ink: radius and time must be above 0, miss between 0 and 1 (not 1)');
      return { kind: 'ink', ...p };
    },
  },
  'reach-flare': {
    doc: 'Your tentacles flare out: the next lash reaches `mult` times as far (then it is back to normal until this goes off again).',
    args: ['mult'],
    make: ([mult]) => {
      if (!(mult > 1)) throw new Error('reach-flare: mult must be above 1');
      return { kind: 'reach-flare', mult };
    },
  },
  'bubble-ring': {
    doc: 'Blows `count` bubbles at once, spread evenly in every direction around you, each doing `dmg` times your Attack damage.',
    args: ['count'],
    props: { dmg: 1 },
    make: ([count], p) => ({ kind: 'bubble-ring', count, ...p }),
  },
  dash: {
    doc: 'A burst of speed: +`speed` Move speed (1 = +100% of your starting speed) for `time` s. With `dmg`, bugs you surge through (within `reach` m of you) are stung once each for `dmg` times your power and shoved `push` m aside.',
    args: ['speed'],
    props: { time: 0.35, dmg: 0, push: 0, reach: 0.05 },
    make: ([speed], p) => ({ kind: 'dash', speed, time: p.time, dmg: p.dmg, push: p.push, reach: p.reach }),
  },
  cone: {
    doc: 'A flame cone toward the nearest bug within `range` m (or the way you face): everything within `angle`° of that way takes `dmg` times your power and is set alight (Burn, as your Fire attack\'s).',
    props: { range: 0.12, angle: 70, dmg: 0.5 },
    make: (_, p) => {
      if (!(p.range > 0 && p.angle > 0 && p.angle <= 180)) throw new Error('cone: range must be above 0 and angle between 0 and 180');
      return { kind: 'cone', ...p };
    },
  },
  shards: {
    doc: 'Ice shards fly out from the spot (an on-kill-of block) or from you at the `count` nearest bugs within `range` m: each takes `dmg` times your power and is Chilled for `chill` s.',
    args: ['count'],
    props: { range: 0.12, dmg: 0.5, chill: 2 },
    make: ([count], p) => {
      if (!(Number.isInteger(count) && count >= 1 && p.range > 0 && p.dmg > 0 && p.chill > 0)) throw new Error('shards: count must be a whole number, 1 or more, and range, dmg and chill above 0');
      return { kind: 'shards', count, ...p };
    },
  },
  xp: {
    doc: 'Drops `xp` worth of XP at your feet.',
    args: ['xp'],
    make: ([n]) => ({ kind: 'xp', xp: n }),
  },
  // --- Poison's Attack upgrades (P8c)
  cloud: {
    doc: 'A cloud of gas `radius` m round where it goes off, for `time` s: every 0.5 s each bug inside gets a Poison stack (as your Poison attack\'s).',
    props: { radius: 0.05, time: 3 },
    make: (_, p) => {
      if (!(p.radius > 0 && p.time > 0)) throw new Error('cloud: radius and time must be above 0');
      return { kind: 'cloud', ...p };
    },
  },
  'pass-stacks': {
    doc: 'In an on-kill-of block: the dead bug\'s stacks of `status` (poisoned) pass to every bug within `radius` m of it.',
    args: ['status'],
    props: { radius: 0.06 },
    make: ([s], p) => {
      if (s !== 'poisoned') throw new Error(`pass-stacks: status must be poisoned, not "${s}"`);
      if (!(p.radius > 0)) throw new Error('pass-stacks: radius must be above 0');
      return { kind: 'pass-stacks', status: s, ...p };
    },
  },
  heal: {
    doc: 'Gives back `health`, at most `most` times a second.',
    args: ['health'],
    props: { most: 3 },
    make: ([n], p) => {
      if (!(n > 0 && p.most > 0)) throw new Error('heal: health and most= must be above 0');
      return { kind: 'heal', health: n, most: p.most };
    },
  },
  blob: {
    doc: '`count` Poison blobs (your Poison attack\'s, its hit and burst) fall from above on as many bugs within `range` m of you.',
    props: { count: 4, range: 0.3 },
    make: (_, p) => {
      if (!(Number.isInteger(p.count) && p.count >= 1 && p.range > 0)) throw new Error('blob: count must be a whole number, 1 or more, and range above 0');
      return { kind: 'blob', ...p };
    },
  },
  // --- the Prism Jelly's Attack upgrades
  'next-crits': {
    doc: 'Your next `count` Light Beams (the Prism Jelly\'s) are Crits. Copies add.',
    args: ['count'],
    make: ([n]) => {
      if (!(Number.isInteger(n) && n > 0)) throw new Error('next-crits: count must be a whole number above 0');
      return { kind: 'next-crits', count: n };
    },
  },
  // --- Glitter's Attack upgrades (P8e)
  'next-attack': {
    doc: 'Your next attack (an Element shot) is a bigger one: its splash or burst `width` times as wide, `size` times bigger and `dmg` times the damage. The bell glows while it waits.',
    props: { width: 1, size: 1, dmg: 1 },
    make: (_, p) => {
      if (!(p.width > 0 && p.size > 0 && p.dmg > 0) || (p.width === 1 && p.size === 1 && p.dmg === 1)) throw new Error('next-attack: width, size and dmg must be above 0, and one of them not 1');
      return { kind: 'next-attack', ...p };
    },
  },
  splash: {
    doc: 'A glitter burst where it goes off (your Glitter attack\'s splash and its upgrades), for `dmg` times its usual damage.',
    props: { dmg: 0.5 },
    make: (_, p) => {
      if (!(p.dmg > 0)) throw new Error('splash: dmg must be above 0');
      return { kind: 'splash', ...p };
    },
  },
  // --- Wind's Attack upgrades (P8d)
  whirl: {
    doc: 'A whirlwind `radius` m across rises at the nearest bug within `range` m of you and stays `time` s, pulling every bug in it toward its middle at `pull` m/s; with `dmg`, every 0.5 s everything in it takes `dmg` times your power, Elites and the boss too (they are never pulled), and it rises at the nearest enemy, one of them if it is nearest. `most`: at most that many at once (0: any number).',
    props: { radius: 0.09, time: 1.6, pull: 0.12, range: 0.3, dmg: 0, most: 0 },
    make: (_, p) => {
      if (!(p.radius > 0 && p.time > 0 && p.pull > 0 && p.range > 0)) throw new Error('whirl: radius, time, pull and range must be above 0');
      if (!(p.dmg >= 0 && Number.isInteger(p.most) && p.most >= 0)) throw new Error('whirl: dmg must be 0 or more and most a whole number, 0 or more');
      return { kind: 'whirl', ...p };
    },
  },
  // Jelly Mould (src/turrets.js)
  turret: {
    doc: 'Sets a little jelly down on the floor under you for `time` s (at most `most` at once: a new one sends the oldest away). It has `health` Health: ordinary bugs nearer it than you go for it, and their hits and touches land on it instead. It fires your jelly type\'s own attack, none of your Treasures or Attack upgrades but attack-scale, at your Fire rate and Range, for `dmg` of your Attack damage. A Tentacle jelly has no shot to give it.',
    props: { time: 8, health: 8, dmg: 0.4, most: 4 },
    make: (_, p) => {
      if (!(p.time > 0 && p.health > 0 && p.dmg > 0 && Number.isInteger(p.most) && p.most >= 1)) throw new Error('turret: time, health and dmg must be above 0, most a whole number, 1 or more');
      return { kind: 'turret', ...p };
    },
  },
  // Lightning jelly (P8b)
  orb: {
    doc: 'A slow ball of lightning drifts out toward the nearest bug (or the way you face) at `speed` m/s for `life` s, zapping every bug within `radius` m of it for `dmg` (once each).',
    props: { speed: 0.07, life: 5, radius: 0.025, dmg: 1.5 },
    make: (_, p) => {
      if (!(p.speed > 0 && p.life > 0 && p.radius > 0)) throw new Error('orb: speed, life and radius must be above 0');
      return { kind: 'orb', ...p };
    },
  },
};

// what an nth-attack block can make its attack (bubbles.js volley)
export const ATTACK_WORDS = {
  big: {
    doc: 'This attack is a big one: `dmg` times the damage, `size` times bigger, `speed` times as fast, through `pierce` more bugs.',
    props: { dmg: 2, size: 1.5, speed: 1, pierce: 0 },
    make: (_, p) => ({ kind: 'big', ...p }),
  },
  sweep: {
    doc: 'This lash is a sweep (tentacles only; bubbles ignore it): every enemy within reach is stung at once, `dmg` times the damage, and each gets `bleed` Bleed stacks (as venom\'s, or 25% of the sting a second for 3 s, up to 5).',
    props: { dmg: 1, bleed: 0 },
    make: (_, p) => {
      if (!(p.dmg > 0 && Number.isInteger(p.bleed) && p.bleed >= 0)) throw new Error('sweep: dmg must be above 0 and bleed a whole number, 0 or more');
      return { kind: 'sweep', ...p };
    },
  },
  // Lightning jelly (P8b)
  bolt: {
    doc: 'This lightning shot is a big bolt (lightning only; other attacks ignore it): `size` times bigger, its arcs `dmg` times as hard and `reach` times as far.',
    props: { dmg: 2, reach: 2, size: 1.5 },
    make: (_, p) => {
      if (!(p.dmg > 0 && p.reach > 0 && p.size > 0)) throw new Error('bolt: dmg, reach and size must be above 0');
      return { kind: 'bolt', ...p };
    },
  },
};

// stack-buff's events: a kill, a hit by your attack, a lightning arc, a splash that kills, a crit, an Elite kill, a level-up, or what you do with a little jelly
export const GROW_LOOKS = ['envelope'];   // grow-on-kills look=: a gain with its own flight to the jelly (luck-looks.js)
export const BUFF_EVENTS = ['kill', 'hit', 'arc', 'splash-kill', 'level-up', 'crit', 'elite-kill', 'turret-touch', 'turret-stayed', 'turret-absorb'];   // turret-*: your little jellies (turrets.js): touched (once each), out for `after` s (once each), stood on for 3 s and absorbed

// When a `while` holds (Run.S checks it each time the stats are read)
// the extra pieces adorn can add (src/adornments.js builds each)
export const ADORNMENTS = ['sail', 'corsair', 'halo', 'moon-ring', 'mane', 'fronds', 'rebound-bands', 'mirage-rim', 'flaming-feet', 'ember', 'barbs', 'toxin', 'frost', 'storm', 'gale', 'sparkle', 'beacon', 'facets', 'fangs'];   // fangs: Bloody Fangs'; ember, barbs, toxin, frost, storm, gale, sparkle, beacon, facets: the Fire, Tentacle, Poison, Ice, Lightning, Wind, Glitter, Summoner and Prism jelly types' looks (content/jellies.kdl adorn=)

export const WHILE_WHEN = ['airborne', 'low-health', 'rooted', 'moving', 'lit', 'unhurt', 'wet'];   // lit: inside a night-light's glow; unhurt: no damage taken for 4 s, from a hit or over time (run.js UNHURT); wet: on one of your puddles

// What `per` can count (Run.S works each one out)
export const PER_SOURCES = ['max-health', 'move-speed-bonus', 'levels', 'chests', 'burning-nearby', 'little-jellies', 'epic-treasures', 'legendary-treasures'];   // burning-nearby: Burning bugs within 30 cm of you; little-jellies: out now (turrets.js); epic-/legendary-treasures: levels owned of that rarity (Legendary counts evolutions too)


// The stats a treasure can raise with `stat`, by the name content files use
export const STAT_NAMES = { bubbles: 'bubbles', range: 'range', 'bubble-damage': 'bubbleDamage', 'fire-rate': 'fireRate', health: 'health', shield: 'shield', 'move-speed': 'moveSpeed', 'health-regen': 'regen', 'tentacle-damage': 'tentacleDamage', dodge: 'dodge', luck: 'luck', 'bubble-size': 'bubbleSize', 'jump-height': 'jumpHeight', tentacles: 'tentacles', 'tentacle-reach': 'reach', 'tentacle-speed': 'tentacleSpeed', pierce: 'pierce', 'burn-damage': 'burnDamage' };

export const TREASURE_WORDS = {
  pierce: { doc: 'Each bubble pops on up to `count` enemies in a line.', args: ['count'], make: ([n]) => (m) => { m.bubbles.pierce = Math.max(m.bubbles.pierce, n); } },
  'echo-bubble': {
    doc: 'Every bubble that pops on an enemy fires again from there at the next enemy within 20 cm, once, doing `dmg` times the first bubble\'s damage. `on="kill"`: only a bubble that killed its enemy does, and the one it fires goes on the same way. `by="tentacles"`: every sting jumps on to the nearest other enemy within your Tentacle reach instead, once, doing `dmg` times the sting. `from="splash"`: every glitter burst fires `count` small shots from its middle at the nearest bugs within 20 cm, each `dmg` times the bomb\'s hit.',
    props: { dmg: 1, by: 'bubbles', on: 'hit', from: 'pop', count: 1 },
    make: (_, p, where) => {
      if (p.by !== 'bubbles' && p.by !== 'tentacles') throw new Error(`${where}: by= must be bubbles or tentacles`);
      if (p.on !== 'hit' && p.on !== 'kill') throw new Error(`${where}: on= must be hit or kill`);
      if (p.on === 'kill' && p.by === 'tentacles') throw new Error(`${where}: on="kill" is for bubbles`);
      if (p.from !== 'pop' && p.from !== 'splash') throw new Error(`${where}: from= must be pop or splash`);
      if (!(Number.isInteger(p.count) && p.count >= 1)) throw new Error(`${where}: count= must be a whole number, 1 or more`);
      if (p.from === 'splash') return (m) => { m.splashShots.push({ min: 0, count: p.count, dmg: p.dmg }); };
      return (m) => { if (p.by === 'tentacles') m.hits.tentacles.echo = { dmg: p.dmg }; else m.bubbles.echo = { dmg: p.dmg, onKill: p.on === 'kill' }; };
    },
  },
  'toy-mouse': { doc: 'Every `every` s a wind-up toy mouse `size` times its usual size scurries (`speed` m/s) to the nearest enemy and slams into it for `dmg` times your power, hitting every enemy within `splash` m of it and shoving them `push` m.', props: { every: 12, dmg: 3, speed: 0.6, size: 1, splash: 0, push: 0 }, make: (_, p) => (m) => { m.mouse = { ...p }; } },
  'golden-bubble': { doc: 'Every `every`th attack (a bubble, an Element shot or a tentacle sting) is golden and does `mult` times damage; a bug a golden attack finishes off drops a big gold XP gem worth `coin` times its XP (0 for none).', props: { every: 10, mult: 5, coin: 0 }, make: (_, p) => (m) => { m.bubbles.golden = p; m.hits.tentacles.golden = p; } },
  'giant-bubble': { doc: 'Every `every`th bubble also blows a giant one: `size` times bigger, `dmg` times the damage, `speed` times as fast.', props: { every: 6, size: 2.5, dmg: 4, speed: 0.6 }, make: (_, p) => (m) => { m.bubbles.giant = p; } },
  'element-up': {
    doc: 'Upgrades one element attack (its base treasure must be owned to be offered: needs="…" on the treasure). Any of its numbers (ELEMENT_BASE in words.js): count, pierce, chain, burnTime, puddleTime, puddles, frost, slow, slowedMul, frostbite, chillPierce, grow, chillSpread, revisit, stunFirst, and the Light Beam\'s rays, far, bounce, farthest, killRays, linger, burst, burstEvery and dazzle add; the rest multiply. E.g. element-up "fire" burn=1.5 burnTime=2.',
    args: ['name'],
    props: Object.fromEntries([...new Set(Object.values(ELEMENT_BASE).flatMap((o) => Object.keys(o)))].map((k) => [k, null])),
    make: ([name], p) => {
      if (!ELEMENT_IDS.includes(name)) throw new Error(`element-up needs an element (${ELEMENT_IDS.join(', ')}), not "${name}"`);
      const has = elementParams(name), set = Object.entries(p).filter(([, v]) => v != null);
      for (const [k] of set) if (!(k in has)) throw new Error(`element-up "${name}" has no "${k}" (it has: ${Object.keys(has).join(', ')})`);
      if (!set.length) throw new Error(`element-up "${name}" changes nothing`);
      return (m) => { const P = (m.element[name] ||= elementParams(name)); for (const [k, v] of set) P[k] = ELEMENT_ADD.has(k) ? P[k] + v : P[k] * v; };
    },
  },
  'mark-on-hit': { doc: 'Enemies you hit (Elites and the Boss too) are marked for `seconds` and take `more` (0.5 = 50%) more damage from everything. `by` as above.', args: ['seconds'], props: { by: 'all', more: 0.5 }, make: ([s], p, where) => { const sc = scopes(p.by, where); return (m) => { for (const k of sc) { m.hits[k].mark = Math.max(m.hits[k].mark, s); m.hits[k].markMore = Math.max(m.hits[k].markMore, p.more); } }; } },
  crit: { doc: '`chance` of a hit doing `mult` times damage. `by` as above. Several crits (or copies) add their chances and use the biggest mult.', props: { chance: 0.2, mult: 2, by: 'all' }, make: (_, p, where) => { const sc = scopes(p.by, where); return (m) => { for (const k of sc) { const c = m.hits[k].crit; m.hits[k].crit = c ? { chance: c.chance + p.chance, mult: Math.max(c.mult, p.mult) } : { chance: p.chance, mult: p.mult }; } }; } },
  'pin-on-crit': { doc: 'A critical hit pins the enemy in place for `seconds` (it can\'t move or attack). `by` as above.', args: ['seconds'], props: { by: 'all' }, make: ([s], p, where) => { const sc = scopes(p.by, where); return (m) => { for (const k of sc) m.hits[k].pin = Math.max(m.hits[k].pin, s); }; } },
  'zap-on-pop': { doc: '`chance` that a bubble popping on an enemy (a piercing one: on its first hit) snaps static to `count` other enemies within `range` m, stunning each for `stun` s (and doing `dmg`, x your attack damage). Copies add their chances.', props: { chance: 0.2, count: 1, range: 0.3, stun: 0.5, dmg: 0 }, make: (_, p) => (m) => { const z = m.popZap; m.popZap = z ? { ...z, chance: z.chance + p.chance, count: Math.max(z.count, p.count) } : { ...p }; } },
  'shot-speed': { doc: 'Your shots (bubbles and Element shots) fly `percent`% faster. Copies add.', args: ['percent'], make: ([n]) => (m) => { m.bubbles.speed = (m.bubbles.speed || 1) + n / 100; } },
  'rear-shot': { doc: 'Every volley also fires `count` more of your shots straight behind you, each for your full Attack damage (no side-by-side share).', args: ['count'], make: ([n]) => (m) => { m.bubbles.rear = (m.bubbles.rear || 0) + n; } },
  'extra-jumps': { doc: '`count` more jumps in mid-air.', args: ['count'], make: ([n]) => (m) => { m.extraJumps += n; } },
  'landing-burn': { doc: 'Landing from a drop of at least `drop` m adds a Burn stack (your Fire attack\'s Burn, up to 1 past its stack limit) to every bug within `radius` m, lighting ones that were not Burning.', args: ['radius'], props: { drop: 0.04 }, make: ([r], p) => { if (!(r > 0)) throw new Error('landing-burn: radius must be above 0'); return (m) => { m.landingBurn = { radius: r, ...p }; }; } },
  'landing-shockwave': { doc: 'Landing from a drop of at least `drop` m sends out a ring of `radius` m that stings enemies on the ground (not in the air: enemies.js inAir) for `dmg` (none if 0) and, with `push` (m), blasts every bug in it that far away from you in a gust. Two of them (Cotton Ball and Updraft) make one ring: the larger radius, sting and push, the smaller drop.', args: ['radius'], props: { dmg: 2, drop: 0.04, push: 0 }, make: ([r], p) => (m) => { const o = m.landingShockwave; m.landingShockwave = o ? { radius: Math.max(o.radius, r), dmg: Math.max(o.dmg, p.dmg), drop: Math.min(o.drop, p.drop), push: Math.max(o.push, p.push) } : { radius: r, ...p }; } },
  'squeak-when-hit': { doc: 'When you get hit, enemies within `radius` m are pushed back `push` m, take `dmg` times your power (0 for none) and are Stunned for `stun` s (not Elites or the boss). Once every `cooldown` s. Several stack.', props: { radius: 0.09, push: 0.06, dmg: 0, stun: 0, cooldown: 5 }, make: (_, p) => (m) => { m.squeaks.push(p); } },
  'on-attack': {
    doc: 'Each attack you make (a volley of bubbles, an Element shot, a round of tentacle stings) counts, and every `every`th does the effects in its { block } (whirl, ring, zap…).',
    props: { every: 10 },
    block: TIMED_WORDS,
    make: (_, p, where, effects) => {
      if (!(Number.isInteger(p.every) && p.every >= 1)) throw new Error('on-attack: every must be a whole number, 1 or more');
      return (m) => { m.onAttack.push({ every: p.every, effects }); };
    },
  },
  'distance-xp': {
    doc: 'Every `every` m you swim (along the floor or in the air), you gain `xp` XP. Copies add their XP.',
    args: ['xp'],
    props: { every: 2 },
    make: ([n], p) => {
      if (!(n > 0 && p.every > 0)) throw new Error('distance-xp: xp and every= must be above 0');
      return (m) => { m.distanceXp.xp += n; m.distanceXp.every = p.every; };
    },
  },
  'wake-bubble': {
    doc: 'Every `every` m you swim (along the floor or in the air), a bubble stays behind where you were, floating for `life` s. It pops on the first bug that touches it, hitting it and every other bug within `reach` m for `dmg` times your Attack damage.',
    props: { dmg: 4, every: 2, life: 4, reach: 0.06 },
    make: (_, p) => {
      if (!(p.dmg > 0 && p.every > 0 && p.life > 0 && p.reach > 0)) throw new Error('wake-bubble: dmg, every, life and reach must be above 0');
      return (m) => { m.wakeBubble = { dmg: p.dmg, every: p.every, life: p.life, reach: p.reach }; };
    },
  },
  'health-drain': {
    doc: 'You lose `health` Health a second (not your Shield), but it never takes you below `least` (or `least-share` of your max Health, 0.25 = 25%: whichever is higher). Copies add.',
    args: ['health'],
    props: { least: 1, 'least-share': 0 },
    make: ([n], p) => {
      if (!(n > 0 && p.least > 0)) throw new Error('health-drain: health and least= must be above 0');
      return (m) => { m.drain.dps += n; m.drain.least = Math.max(m.drain.least, p.least); m.drain.share = Math.max(m.drain.share, p['least-share']); };
    },
  },
  'when-hit': {
    doc: 'When you get hit (not a dodge), does the effects in its { block } (ring, zap…), then waits `cooldown` s before it can again. `once-per-act=#true`: only the first time each act. `low-health` (a share of your max Health, 0.3 = 30%): only when you are at or under that. Copies each have their own.',
    props: { cooldown: 1, 'once-per-act': false, 'low-health': null },
    block: TIMED_WORDS,
    make: (_, p, where, effects) => {
      if (p['low-health'] != null && !(p['low-health'] > 0 && p['low-health'] <= 1)) throw new Error('when-hit: low-health must be above 0 and at most 1');
      return (m, copy = 0) => { m.onHurt.push({ cooldown: p.cooldown, effects, key: `${where}#${copy}`, oncePerAct: p['once-per-act'], lowHealth: p['low-health'] }); };
    },
  },
  reflect: { doc: 'Every `every` s, the first hit you take is sent back at whoever dealt it (if an enemy did) for `dmg` times your power, and you take none of it, then can\'t be hurt for `invuln` s.', props: { every: 20, invuln: 1, dmg: 0 }, make: (_, p) => (m) => { m.reflect = { ...p }; } },
  venom: { doc: 'Every tentacle sting adds a Bleed stack to the enemy (at most `stacks`), each bleeding `dps` times your Tentacle damage a second; stacks last `time` s after the last sting.', props: { dps: 0.5, time: 3, stacks: 5 }, make: (_, p) => (m) => { m.hits.tentacles.venom = { ...p }; } },
  'reach-sweetspot': {
    doc: 'A tentacle sting on an enemy at the very edge of your reach (its nearest side `from` or more of the way out, 0.75 = the outer quarter) does `mult` times the damage. Copies take the biggest.',
    props: { from: 0.75, mult: 2 },
    make: (_, p) => {
      if (!(p.from > 0 && p.from < 1 && p.mult > 1)) throw new Error('reach-sweetspot: from must be between 0 and 1, mult above 1');
      return (m) => { const e = m.hits.tentacles.edge; m.hits.tentacles.edge = e ? { from: Math.min(e.from, p.from), mult: Math.max(e.mult, p.mult) } : { ...p }; };
    },
  },
  'pin-on-stings': {
    doc: 'An enemy stung by your tentacles `hits` times within `within` s is pinned in place (it can\'t move or attack) for `seconds`, then counts again from none.',
    args: ['hits'],
    props: { within: 2, seconds: 1 },
    make: ([n], p) => {
      if (!(Number.isInteger(n) && n >= 2 && p.within > 0 && p.seconds > 0)) throw new Error('pin-on-stings: hits must be a whole number, 2 or more, and within= and seconds= above 0');
      return (m) => { m.hits.tentacles.coil = { hits: n, within: p.within, seconds: p.seconds }; };
    },
  },
  'sting-count': {
    doc: 'Every `every`th tentacle sting (stings from sweeps don\'t count) makes your next lash the one in its { block }: sweep.',
    args: ['every'],
    block: ATTACK_WORDS,
    make: ([n], p, where, effects) => {
      if (!(Number.isInteger(n) && n >= 2)) throw new Error('sting-count: every must be a whole number, 2 or more');
      if (effects.some((ef) => ef.kind !== 'sweep')) throw new Error('sting-count: only sweep goes in its block');
      return (m) => { m.stingCount.push({ every: n, effects }); };
    },
  },
  polyps: { doc: '`count` little polyps orbit you and shoot with you: every time you blow bubbles or fire an element, each polyp fires one of the same at the enemy nearest it, doing `dmg` times the damage.', args: ['count'], props: { dmg: 0.5 }, make: ([n], p) => (m) => { m.polyps = { count: n, dmg: p.dmg }; } },
  rebirth: { doc: 'Once each act, a hit that would take your last Health turns you back into a polyp for `time` s instead: nothing can hurt you, but you can\'t attack. Then you bloom back with full Health.', props: { time: 5 }, make: (_, p) => (m) => { m.rebirth = { ...p }; } },
  rebound: {
    doc: 'Ordinary bubbles return toward the jelly after their outward range or a wall, hitting each target at most once per leg. Elements keep their own flight. `walls-only=#true`: instead a bubble that hits a wall ricochets off it, up to `times` times, and flies on with its Range; nothing comes back to you.',
    props: { 'walls-only': false, times: 1 },
    make: (_, p) => {
      if (!(Number.isInteger(p.times) && p.times >= 1)) throw new Error('rebound: times must be a whole number, 1 or more');
      return (m) => { if (p['walls-only']) m.ricochet = Math.max(m.ricochet, p.times); else m.rebound = true; };
    },
  },
  decoy: {
    doc: 'Every `every` seconds spent moving, leaves a harmless copy for `time` seconds that attracts ordinary bugs within `range` m. Existing projectiles and locked aims stay unchanged.',
    props: { every: 8, time: 3, range: 0.45 },
    make: (_, p) => {
      if (!(p.every > 0 && p.time > 0 && p.range > 0 && p.time <= p.every)) throw new Error('decoy: positive every, time and range required; time cannot exceed every');
      return (m) => { m.decoy = { ...p }; };
    },
  },
  'fire-trail': {
    doc: 'Walking leaves a floor trail for `time` seconds, `radius` m either side of the actual route and `height` m tall. Touching bugs take `dps` times power per second, once per `tick`, without overlap stacking. Air, climbs and vents leave no trail.',
    props: { time: 2, radius: 0.025, height: 0.035, dps: 0.5, tick: 0.25 },
    make: (_, p) => {
      if (!(p.time > 0 && p.radius > 0 && p.height > 0 && p.dps > 0 && p.tick > 0)) throw new Error('fire-trail: time, radius, height, dps and tick must be positive');
      return m => { m.fireTrail = { ...p }; };
    },
  },
  'wake': {
    doc: 'Swimming along anything you stand on leaves a glowing trail `radius` m either side of your path that lasts `time` s. Bugs walking in it lose `slow` (0.3 = 30%) of their speed (Elites and the Boss only a light slow; flying bugs not at all). Jumping off the ground sets the whole trail off: a pulse runs from you to its far end in `ignite` s, and every piece goes off as a Blast `blast` m round for `dmg` x Attack damage (each bug hit once). That uses the trail up; at most once every `cooldown` s. A mid-air jump sets nothing off.',
    props: { time: 4, radius: 0.018, slow: 0.3, dmg: 2, blast: 0.04, ignite: 0.3, cooldown: 1 },
    make: (_, p) => {
      if (!(p.time > 0 && p.radius > 0 && p.slow > 0 && p.slow < 1 && p.dmg > 0 && p.blast > 0 && p.ignite > 0 && p.cooldown >= 0)) throw new Error('wake: time, radius, dmg, blast and ignite must be positive, slow between 0 and 1, cooldown 0 or more');
      return (m) => { m.wake = { ...p }; };
    },
  },
  'tether': {
    doc: 'Every `every`th attack you make ties a beam from your middle to the first bug it hits (an Elite too, never the boss) for `time` s. It breaks early if that bug dies or gets more than `range` m away, and only one is up at a time. Every other bug within `width` m of the beam takes `dps` x Attack damage a second, once per `tick` s (a soft hit). Jumping tilts it, since it runs from wherever you are.',
    props: { every: 5, time: 4, range: 0.6, dps: 1.5, tick: 0.2, width: 0.012 },
    make: (_, p) => {
      if (!(Number.isInteger(p.every) && p.every >= 1 && p.time > 0 && p.range > 0 && p.dps > 0 && p.tick > 0 && p.width > 0)) throw new Error('tether: every= must be a whole number, 1 or more; time, range, dps, tick and width must be positive');
      return (m) => { m.tether = { ...p }; };
    },
  },
  'shield-recharge': {
    doc: 'Your Shield refills `faster` (0.5 = 50%) faster and starts refilling `sooner` s sooner after damage. With `near` (m), only while a Chilled bug is within that of you (then `sooner` is not allowed). Copies add.',
    props: { faster: 0, sooner: 0, near: 0 },
    make: (_, p) => {
      if (!(p.near >= 0) || (p.near > 0 && p.sooner)) throw new Error('shield-recharge: near= is 0 or more, and goes with faster= only');
      return (m) => { if (p.near > 0) m.shield.near.push({ faster: p.faster, radius: p.near }); else { m.shield.faster += p.faster; m.shield.sooner += p.sooner; } };
    },
  },
  'shield-full-damage': { doc: 'While your Shield is full, everything you do hurts `percent`% more. Copies add.', args: ['percent'], make: ([n]) => (m) => { m.shield.fullDamage += n / 100; } },
  'shield-burst': {
    doc: 'When your Shield breaks, a blast hits every enemy within `radius` m of you for `dmg` times your Attack damage (a flat `dmg` with flat=#true), and with `invuln` you can\'t be hurt for that many seconds more (dmg=0 for no blast). `look="pops"`: it goes off as a ring of little pops one after another instead of one blast. Copies add their damage into one blast; different blasts each go off.',
    props: { dmg: 2, radius: 0.3, flat: false, invuln: 0, look: 'blast' },
    make: (_, p) => {
      if (!(p.radius > 0 && p.invuln >= 0 && (p.dmg > 0 || p.invuln > 0))) throw new Error('shield-burst: radius must be positive, and dmg or invuln above 0');
      if (p.look !== 'blast' && p.look !== 'pops') throw new Error('shield-burst: look must be blast or pops');
      return (m) => {
        m.shield.invuln = Math.max(m.shield.invuln, p.invuln);
        if (!(p.dmg > 0)) return;
        const same = m.shield.bursts.find((b) => b.radius === p.radius && b.flat === p.flat && b.look === p.look);
        if (same) same.dmg += p.dmg; else m.shield.bursts.push({ dmg: p.dmg, radius: p.radius, flat: p.flat, look: p.look });
      };
    },
  },
  'health-to-shield': { doc: 'Your max Health stays at 1: the rest of it, now and whatever you gain later, is Shield instead. Health and Health regen cards are no longer offered.', make: () => (m) => { m.shield.fromHealth = true; } },
  'no-regen': { doc: 'Health regen does nothing (from cards, treasures or anything else). `revived=#true`: only once rebirth has saved you this run.', props: { revived: false }, make: (_, p) => (m) => { m.noRegen = m.noRegen === true || !p.revived ? true : 'revived'; } },
  'touch-sting': { doc: 'Enemies touching you (within `reach` m of your body) take `dmg` every `every` s.', props: { dmg: 0.6, every: 0.5, reach: 0.02 }, make: (_, p) => (m) => { m.touch = { ...p }; } },
  adorn: { doc: 'Adds an evolution look (src/adornments.js): sail, halo, moon-ring, mane and fronds add pieces.', args: ['piece'], make: ([k]) => { if (!ADORNMENTS.includes(k)) throw new Error(`adorn: one of ${ADORNMENTS.join(', ')}, not "${k}"`); return (m) => { m.adorn.push(k); }; } },
  'death-save': { doc: 'Once per run, a hit that would take your last Health leaves you at `health` (a share of your max Health) instead.', props: { health: 0.5 }, make: (_, p) => (m) => { m.deathSave = { ...p }; } },
  'damage-taken': { doc: 'Hits take `times` as much health.', args: ['times'], make: ([k]) => (m) => { m.damageTaken *= k; } },
  'land-heal': { doc: 'Landing from a jump (a drop of at least 4 cm) spouts water and gives back `health`, at most once every `every` s.', args: ['health'], props: { every: 4 }, make: ([n], p) => (m) => { m.landHeal = { health: Math.max(m.landHeal?.health || 0, n), every: p.every }; } },
  'heal-on-kill': { doc: 'Every enemy you clear gives back `health`.', args: ['health'], make: ([n]) => (m) => { m.healOnKill += n; } },
  'burst-on-kill': { doc: 'Enemies you finish off burst, stinging everything within `radius` m for `dmg`, Elites and the boss too.', args: ['radius'], props: { dmg: 0.5 }, make: ([r], p) => (m) => { m.burstOnKill = { radius: r, dmg: p.dmg }; } },
  'leave-on-kill': {
    doc: '`chance` that an enemy you clear leaves something on the floor for `last` s; it stays put (no drift) until you swim over it. Picking one up heals `health` and, with `stat`, adds a stack of +`amount` of that stat (a % of its start with percent=#true) for `time` s, up to `stacks`. `look` is "dust" (a grey dust bunny) or "meatball". With `every`, it is every `every`th kill instead of a chance. Several of one look add their chances.',
    props: { chance: 0.1, every: 0, last: 6, health: 0, look: 'dust', stat: '', amount: 0, percent: true, time: 5, stacks: 5 },
    make: (_, p, where) => {
      if (!['dust', 'meatball'].includes(p.look)) throw new Error(`${where}: leave-on-kill look= must be dust or meatball, not "${p.look}"`);
      const key = p.stat && STAT_NAMES[p.stat];
      if (p.stat && !key) throw new Error(`${where}: leave-on-kill stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${p.stat}"`);
      const event = `left:${p.look}`;
      return (m, copy = 0) => {
        const had = m.leaves.find((l) => l.look === p.look);
        if (had) had.chance += p.chance; else m.leaves.push({ chance: p.chance, every: p.every, last: p.last, health: p.health, look: p.look, event });
        if (key && !had) m.buffs.push({ event, stat: key, amount: p.amount, percent: p.percent, time: p.time, stacks: p.stacks, after: p.after, key: `${where}#${copy}` });
      };
    },
  },
  'crumb-on-kill': {
    doc: '`chance` that an enemy you clear leaves a crumb worth `health`; it drifts to you like XP. `drop="level"`: a big XP gem worth the rest of your level instead. Copies add their chances.',
    props: { chance: 0.02, health: 1, drop: 'health' },
    make: (_, p, where) => {
      if (p.drop !== 'health' && p.drop !== 'level') throw new Error(`${where}: drop= must be health or level`);
      if (p.drop === 'level') return (m) => { m.jackpot = { chance: (m.jackpot?.chance || 0) + p.chance }; };
      return (m) => { m.crumbs = m.crumbs ? { chance: m.crumbs.chance + p.chance, health: Math.max(m.crumbs.health, p.health) } : { chance: p.chance, health: p.health }; };
    },
  },
  'dodge-cap': { doc: 'Raises the most Dodge you can have by `percent`% (60% without it). Dodge cards and treasures then close their share of the gap to that higher cap.', args: ['percent'], make: ([c]) => (m) => { m.dodgeCap += c; } },
  'xp-reach': { doc: 'XP drifts to you from `times` as far.', args: ['times'], make: ([k]) => (m) => { m.xpReach *= k; } },
  stat: {
    doc: 'Raises a stat by `amount` (negative lowers it; a % cost to range or tentacle-reach comes off what you have after everything else, so several never reach 0): bubbles, range, bubble-damage, fire-rate, health, shield, move-speed, health-regen (health a second), dodge (% chance a hit misses; each closes that share of the gap to the 60% cap, so several give less and less), luck (rarer cards and treasures), bubble-size, jump-height, tentacles (how many lash at once), tentacle-reach, tentacle-speed, tentacle-damage or burn-damage (how hard Burn hurts, 1 = as usual). `percent=#true` means % of its starting value. `no-penalty=#true` (bubbles only): those extra Attacks cost the others none of their damage.',
    args: ['name', 'amount'],
    props: { percent: false, 'no-penalty': false },
    make: ([name, amount], p) => {
      const key = STAT_NAMES[name];
      if (!key) throw new Error(`stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      if (typeof amount !== 'number') throw new Error(`stat ${name} needs a number`);
      if (p['no-penalty'] && (key !== 'bubbles' || p.percent || !(amount > 0))) throw new Error('stat: no-penalty=#true only goes with a positive whole number of bubbles (Attacks)');
      if (key === 'dodge' && !p.percent && amount > 0) return (m) => { m.stats.dodge.push(amount); };   // Dodge scales like the cards: each copy closes a share of the gap to the cap
      if (p.percent && amount < 0 && (key === 'range' || key === 'reach')) return (m) => { m.stats.times[key] = (m.stats.times[key] ?? 1) * (1 + amount / 100); };
      return (m) => { const t = p.percent ? m.stats.pct : m.stats.add; t[key] = (t[key] || 0) + amount; if (p['no-penalty']) m.freeAttacks += amount; };
    },
  },
  per: {
    doc: 'A stat grows by `amount` (a % of its starting value with percent=#true) for every `every` of `of`: max-health, move-speed-bonus (% above your starting Move speed), levels (gained this run), chests (treasures found this run), burning-nearby (Burning bugs within 30 cm), little-jellies (Jelly Mould\'s, out now), epic-treasures (Epic Treasures owned, each level) or legendary-treasures (Legendary Treasures and evolutions owned), counting at most `most` of them. Stat names as in `stat`, plus tentacle-damage. Recomputed live, so it follows the stat it reads.',
    args: ['name', 'amount'],
    props: { every: 1, of: null, percent: false, most: null },
    make: ([name, amount], p) => {
      const key = STAT_NAMES[name];
      if (!key) throw new Error(`per: stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      if (!PER_SOURCES.includes(p.of)) throw new Error(`per: of= must be one of ${PER_SOURCES.join(', ')}, not "${p.of}"`);
      if (!(p.every > 0)) throw new Error('per: every= must be more than 0');
      if (p.most != null && !(p.most > 0)) throw new Error('per: most= must be more than 0');
      return (m) => { m.per.push({ stat: key, amount, every: p.every, of: p.of, percent: p.percent, most: p.most }); };
    },
  },
  while: {
    doc: 'Raises a stat by `amount` (a % of its starting value with percent=#true) only while `when` holds: airborne (off the ground), low-health (under `under` of your max Health, 0.3 if not given), rooted (standing still on the ground for 1 s or more), moving (swimming at full speed), lit (inside the glow of one of your night-lights), unhurt (no damage taken for 4 s, from a hit or over time) or wet (on one of your puddles). Stat names as in `stat`.',
    args: ['when', 'name', 'amount'],
    props: { percent: false, under: 0.3 },
    make: ([when, name, amount], p) => {
      if (!WHILE_WHEN.includes(when)) throw new Error(`while: when must be one of ${WHILE_WHEN.join(', ')}, not "${when}"`);
      const key = STAT_NAMES[name];
      if (!key) throw new Error(`while: stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      return (m) => { m.whiles.push({ when, stat: key, amount, percent: p.percent, under: p.under }); };
    },
  },
  'status-damage': {
    doc: 'Hits (not damage over time) on a bug that is `status` do `more` (0.5 = 50%) extra damage, plus `per-stack` for each of its stacks. `by` names what must deal the hit (all, bubble, tentacle, splash or an Element); `elites=#true` counts Elites and the boss too, and `bugs=#false` leaves ordinary bugs out; `after` (poisoned only): only once its Poison has run that many seconds (a re-hit keeps the count); `thaw=#true` (frozen only) shatters the ice: the hit ends the freeze. `blast` (m): the hit also bursts in a Blast that round, hurting every other bug in it for `blast-dmg` of the hit. Copies add.',
    args: ['status'],
    props: { more: 0.5, by: 'all', elites: false, bugs: true, 'per-stack': 0, after: 0, thaw: false, blast: 0, 'blast-dmg': 0.5 },
    make: ([s], p) => {
      const st = status(s, 'status-damage'), b = by(p.by, 'status-damage');
      if (p.thaw && st !== 'frozen') throw new Error('status-damage: thaw=#true only goes with "frozen"');
      if (!p.bugs && !p.elites) throw new Error('status-damage: bugs=#false needs elites=#true (or it counts nothing)');
      if (!(p.after >= 0) || (p.after > 0 && st !== 'poisoned')) throw new Error('status-damage: after= is 0 or more, and only goes with "poisoned"');
      if (!(p.blast >= 0 && p['blast-dmg'] > 0)) throw new Error('status-damage: blast= must be 0 or more and blast-dmg= above 0');
      return (m) => { m.statusDamage.push({ status: st, more: p.more, by: b, elites: p.elites, bugs: p.bugs, perStack: p['per-stack'], after: p.after, thaw: p.thaw, blast: p.blast, blastDmg: p['blast-dmg'] }); };
    },
  },
  'status-taken': {
    doc: 'Bugs that are `status` deal `less` (0.2 = 20%) less damage to you. Elites and the boss are exempt. Copies multiply.',
    args: ['status'],
    props: { less: 0.2 },
    make: ([s], p) => { const st = status(s, 'status-taken'); return (m) => { m.statusTaken.push({ status: st, less: p.less }); }; },
  },
  // --- the little jellies (Jelly Mould, src/turrets.js): the Summoner Jelly's Attack upgrades
  'prism-node': {
    doc: 'Every `every` s you keep moving, a light node is set down where you are for `time` s, up to `most` at once (the oldest goes). Each time you fire a Light Beam (the Prism Jelly\'s), every node fires one too, at the nearest bug within `range` m of it, for `dmg` of the hit (0.5 = 50%); with once=#true the node is then gone. Copies are each their own.',
    props: { every: 5, time: 10, most: 3, range: 0.25, dmg: 0.5, once: false },
    make: (_, p) => {
      if (!(p.every > 0 && p.time > 0 && Number.isInteger(p.most) && p.most > 0 && p.range > 0 && p.dmg > 0)) throw new Error('prism-node: every, time, range and dmg above 0, most a whole number above 0');
      const id = JSON.stringify(p);   // its key, so the nodes down outlast a recompile of the mods (a new Treasure or card)
      return (m) => { m.prismNodes.push({ ...p, key: id + '#' + m.prismNodes.filter((N) => N.key.startsWith(id + '#')).length }); };
    },
  },
  'turret-element': {
    doc: 'Little jellies fire `element` (fire, lightning, ice, poison, wind or glitter: its starting numbers) in place of your jelly type\'s attack. With more than one, each little jelly set down takes the next in turn.',
    args: ['element'],
    make: ([el]) => {
      if (!TURRET_ELEMENTS.includes(el)) throw new Error(`turret-element needs one of ${TURRET_ELEMENTS.join(', ')}, not "${el}"`);
      return (m) => { if (!m.turretElements.includes(el)) m.turretElements.push(el); };
    },
  },
  'turret-up': {
    doc: 'Raises the little jellies: one comes `rate` times as often (0.6 = 40% sooner), `most` more at once (never past 6), `health` and `time` times the Health and time, `more-time` more seconds (added before `time` multiplies), `per-element` more damage for each different Element among those out (0.25 = 25%), and `crit` chance their shots Crit for `crit-mult` times damage. Copies multiply rate, health and time and add the rest.',
    props: { rate: 1, most: 0, health: 1, time: 1, 'more-time': 0, 'per-element': 0, crit: 0, 'crit-mult': 2 },
    make: (_, p) => {
      if (!(p.rate > 0 && p.health > 0 && p.time > 0 && p['more-time'] >= 0 && Number.isInteger(p.most) && p.most >= 0 && p['per-element'] >= 0 && p.crit >= 0 && p.crit <= 1 && p['crit-mult'] >= 1)) throw new Error('turret-up: rate, health and time above 0, more-time 0 or more, most a whole number, 0 or more, per-element 0 or more, crit 0 to 1, crit-mult 1 or more');
      return (m) => { const U = m.turretUp; U.rate *= p.rate; U.most += p.most; U.health *= p.health; U.time *= p.time; U.addTime += p['more-time']; U.perElement += p['per-element']; U.crit += p.crit; if (p.crit) U.critMult = Math.max(U.critMult, p['crit-mult']); };
    },
  },
  'turret-on': {
    doc: 'Does the effects in its { block } where a little jelly stands, when `when`: place (it is set down), end (it is gone, by time or popped), popped (bugs popped it) or every (each `every` s it is out, the first after `every`). Ring, zap, cloud and the rest, as `every` has them, round the little jelly in place of you.',
    args: ['when'],
    props: { every: 1 },
    block: TIMED_WORDS,
    make: ([when], p, where, effects) => {
      if (!['place', 'end', 'popped', 'every'].includes(when)) throw new Error(`turret-on: when must be place, end, popped or every, not "${when}"`);
      if (!(p.every > 0)) throw new Error('turret-on: every= must be above 0');
      return (m) => { m.turretOn.push({ when, every: p.every, effects }); };
    },
  },
  'turret-relay': {
    doc: 'Your shots passing within `radius` m of a little jelly that fires an Element take that Element (its Burn, Chill, arcs, Poison, shove or splash) and do `dmg` more damage (0.35 = 35%), once a shot.',
    props: { radius: 0.08, dmg: 0.35 },
    make: (_, p) => {
      if (!(p.radius > 0 && p.dmg >= 0)) throw new Error('turret-relay: radius above 0, dmg 0 or more');
      return (m) => { m.turretRelay = { radius: Math.max(m.turretRelay?.radius || 0, p.radius), dmg: (m.turretRelay?.dmg || 0) + p.dmg }; };
    },
  },
  'on-kill-of': {
    doc: 'When a bug that is `status` dies (with at least `stacks` of it), or one killed by `by` (bubble, tentacle, splash or an Element; give either or both), does the effects in its { block } where it died: ring, zap, shards, brick, bubble-ring, xp, cloud, pass-stacks, heal, splash.',
    props: { status: null, by: null, stacks: 1 },
    block: TIMED_WORDS,
    make: (_, p, where, effects) => {
      if (p.status == null && p.by == null) throw new Error('on-kill-of: needs status= or by=');
      const st = p.status == null ? null : status(p.status, 'on-kill-of'), b = p.by == null ? null : by(p.by, 'on-kill-of');
      if (!(Number.isInteger(p.stacks) && p.stacks >= 1) || (p.stacks > 1 && !st)) throw new Error('on-kill-of: stacks= is a whole number, 1 or more, and goes with status=');
      return (m) => { m.killsOf.push({ status: st, by: b, stacks: p.stacks, effects }); };
    },
  },
  'nth-attack': {
    doc: 'Every `every`th attack (or, with random=#true, a random 1 in `every`) is the one in its { block } instead: big (bubbles), bolt (lightning shots) or sweep (tentacle lashes).',
    args: ['every'],
    props: { random: false },
    block: ATTACK_WORDS,
    make: ([n], p, where, effects) => {
      if (!(Number.isInteger(n) && n >= 2)) throw new Error('nth-attack: every must be a whole number, 2 or more');
      return (m) => { m.nth.push({ every: n, random: p.random, effects }); };
    },
  },
  'stack-buff': {
    doc: 'On each `event` (kill, hit, arc, splash-kill, level-up, crit, elite-kill, turret-touch, turret-stayed or turret-absorb), a stat rises by `amount` (a % of its starting value with percent=#true) for `time` s, up to `stacks` at once; each new one restarts the time. With `extra-stacks`, each level past the first raises the stack cap by `extra-stacks` instead of adding a buff. Stat names as in `stat`. turret-stayed fires once for each little jelly that has been out `after` s.',
    args: ['event', 'name', 'amount'],
    props: { time: 3, stacks: 5, percent: false, 'extra-stacks': 0, after: 0 },
    make: ([event, name, amount], p, where) => {
      if (!BUFF_EVENTS.includes(event)) throw new Error(`stack-buff: event must be one of ${BUFF_EVENTS.join(', ')}, not "${event}"`);
      const key = STAT_NAMES[name];
      if (!key) throw new Error(`stack-buff: stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      const extra = p['extra-stacks'];
      if (!(p.time > 0 && Number.isInteger(p.stacks) && p.stacks >= 1 && Number.isInteger(extra) && extra >= 0)) throw new Error('stack-buff: time must be above 0, stacks a whole number 1 or more, and extra-stacks 0 or more');
      return (m, copy = 0) => {
        if (extra > 0) {
          const existing = m.buffs.find((b) => b.key === where);
          if (existing) { existing.stacks += extra; return; }
          m.buffs.push({ event, stat: key, amount, percent: p.percent, time: p.time, stacks: p.stacks, after: p.after, key: where });
          return;
        }
        m.buffs.push({ event, stat: key, amount, percent: p.percent, time: p.time, stacks: p.stacks, after: p.after, key: `${where}#${copy}` });
      };
    },
  },
  'burn-ramp': {
    doc: 'Burn grows by `step` (0.2 = 20%) for each second a bug keeps burning, up to `most` (1 = +100%). A Burn that runs out starts over. Copies add their steps.',
    args: ['step'],
    props: { most: 1 },
    make: ([n], p) => {
      if (!(n > 0 && p.most > 0)) throw new Error('burn-ramp: step and most= must be above 0');
      return (m) => { m.burnRamp = m.burnRamp ? { step: m.burnRamp.step + n, most: Math.max(m.burnRamp.most, p.most) } : { step: n, most: p.most }; };
    },
  },
  'refresh-all': {
    doc: 'A hit by your attack on a bug that is `status` (burning) refreshes that status on every bug that has it, to its full time.',
    args: ['status'],
    make: ([s]) => { if (s !== 'burning') throw new Error(`refresh-all: status must be burning, not "${s}"`); return (m) => { if (!m.refreshAll.includes(s)) m.refreshAll.push(s); }; },
  },
  'xp-mult': { doc: 'Enemies drop `times` as much XP.', args: ['times'], make: ([k]) => (m) => { m.xpMult *= k; } },
  'card-rarity': { doc: 'Level-up cards roll `steps` rarity higher.', args: ['steps'], make: ([n]) => (m) => { m.cardRarity += n; } },
  'card-choices': { doc: 'Level-ups offer `count` more cards to pick from (fewer when negative; never under 2, run.js rollLevelUp).', args: ['count'], make: ([n]) => {
    if (!Number.isInteger(n) || n === 0) throw new Error('card-choices: count must be a whole number other than 0');
    return (m) => { m.cardChoices += n; };
  } },
  'lucky-save': {
    doc: 'Once per act, a hit that would take your last Health has a chance equal to your Luck as a % (up to `most`, 0.75 = 75%) to leave you at `health` Health instead, unhurt for `invuln` s. It rolls before death-save, rebirth and treasure-save, and a lucky roll spends only itself (one save per hit); a miss lets those try and leaves it for a later hit this act.',
    props: { most: 0.75, health: 1, invuln: 1 },
    make: (_, p) => {
      if (!(p.most > 0 && p.most <= 1 && p.health >= 1 && p.invuln >= 0)) throw new Error('lucky-save: most must be above 0 and at most 1, health 1 or more, invuln 0 or more');
      return (m) => { m.luckySave = { ...p }; };
    },
  },
  'end-sweep': {
    doc: 'At the end of each act, all XP still on the floor is collected for you, +`bonus` more (0.3 = +30%) of that swept XP only. It sweeps when the night ends (before the Boss door or the stage door) and again after the Boss, so the Encore win counts too.',
    props: { bonus: 0.3 },
    make: (_, p) => {
      if (!(p.bonus >= 0)) throw new Error('end-sweep: bonus must be 0 or more');
      return (m) => { m.endSweep = { ...p }; };
    },
  },
  'twin-copy': {
    doc: 'When you take a Treasure from a pick: a chance equal to `share` x your Luck as a % (up to `most`) that it gains 1 more level, if it has one to go. The extra level is not a Treasure found (Spare Change, Piggy Bank).',
    props: { share: 0.5, most: 0.5 },
    make: (_, p) => {
      if (!(p.share > 0 && p.most > 0 && p.most <= 1)) throw new Error('twin-copy: share must be above 0, most above 0 and at most 1');
      return (m) => { m.twinCopy = { ...p }; };
    },
  },
  'crit-per-luck': {
    doc: 'Crit chance grows by 1% for every `every` Luck, up to `most` (0.15 = +15%), recomputed live as your Luck changes (run.js S); its Crits do `mult` x damage. `by` as in crit. It joins the other crits: their chances add, the biggest mult counts.',
    props: { every: 10, most: 0.15, mult: 2, by: 'all' },
    make: (_, p, where) => {
      if (!(p.every > 0 && p.most > 0 && p.mult > 1)) throw new Error('crit-per-luck: every and most must be above 0, mult above 1');
      const sc = scopes(p.by, where);
      return (m) => {
        for (const k of sc) { const c = m.hits[k].crit; m.hits[k].crit = c ? { chance: c.chance, mult: Math.max(c.mult, p.mult) } : { chance: 0, mult: p.mult }; }
        m.luckCrit = { every: p.every, most: p.most, scopes: sc, given: 0 };
      };
    },
  },
  'heal-on-hit': { doc: '`chance` that a bubble or tentacle hit gives back `health` (life steal).', props: { chance: 0.1, health: 1 }, make: (_, p) => (m) => { m.healOnHit = m.healOnHit ? { chance: m.healOnHit.chance + p.chance, health: Math.max(m.healOnHit.health, p.health) } : { ...p }; } },
  'grow-on-kills': {
    doc: 'Every `kills` enemies you clear, a stat grows by `amount` (a % of its starting value with percent=#true) for the rest of the run (stat names as in `stat`; max health also refills by as much). With `cap`, it stops once it has grown that much in all; each level adds its amount and its cap to the one count. elite=#true: only Elite kills count (a bug Elite or a high-ground one). look="envelope": the gain flies from the kill to the jelly as a red envelope (luck-looks.js) instead of the plain burst.',
    args: ['name', 'amount'],
    props: { kills: 10, percent: false, cap: null, elite: false, look: null },
    make: ([name, amount], p, where) => {
      const key = STAT_NAMES[name];
      if (!key) throw new Error(`grow-on-kills: stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      if (p.look != null && !GROW_LOOKS.includes(p.look)) throw new Error(`grow-on-kills: look must be one of ${GROW_LOOKS.join(', ')}, not "${p.look}"`);
      return (m) => {
        const had = m.growth.find((g) => g.key === `${where}#0`);   // (#0: the name saves already keep its count under)
        if (had) { had.amount += amount; if (p.cap != null) had.cap += p.cap; } else m.growth.push({ stat: key, amount, kills: p.kills, percent: p.percent, cap: p.cap, elite: p.elite, look: p.look, key: `${where}#0` });
      };
    },
  },
  stomp: { doc: 'Falling onto a bug (after a drop of at least `drop` m from the top of the jump, its middle within `reach` m of touching sideways) stomps it for `dmg` x Attack damage, `step` x more for each stomp in a row before you touch the ground (at most `most` x) and bounces you back up at jump speed with your mid-air jumps back, safe from bugs for `safe` s (never from Elites or the boss). A bounce is not a landing.', props: { dmg: 4, step: 1, most: 8, safe: 0.3, reach: 0.02, drop: 0.03 }, make: (_, p) => (m) => { m.stomp = { ...p }; } },
  swat: { doc: 'Your attacks swat bug Shots (pushpins, web balls) out of the air: a bubble, Element shot or gust in flight within `reach` m of one, a Glitter or Poison burst round it, or a tentacle lash with it in reach. The swatted Shot flies back at the bug that fired it (else the nearest bug within 30 cm, else it pops) at 1.5x its speed for `back` x Attack damage, and can no longer hurt you. Elite and Boss Shots are not swatted.', props: { back: 3, reach: 0.02 }, make: (_, p) => {
    if (!(p.back > 0 && p.reach >= 0)) throw new Error('swat: back must be above 0 and reach 0 or more');
    return (m) => { m.swat = { ...p }; };
  } },
  'elite-bonus': { doc: 'Every `every`th Elite you beat leaves a second treasure beside the first (the count runs from when you take it, across acts).', props: { every: 2 }, make: (_, p) => (m) => { m.eliteBonus = { every: p.every }; } },
  'more-treasures': { doc: 'Each treasure that turns up in the room on the schedule has a `percent`% chance to bring another one, a little after it goes (so about `percent`% more treasures). Copies add.', args: ['percent'], make: ([n]) => (m) => { m.moreTreasures += n / 100; } },
  // the Plunder Jelly's Treasure picks and hoard (docs/jelly-types/types/plunder.md)
  wanted: {
    doc: 'Every `every` s, if no bug is Wanted, an ordinary bug is (a teal compass ring over it). Killing it brings the next Treasure that turns up in the room `pull` s sooner and gives +`rate`% Fire rate for `time` s (Hot Hand).',
    props: { every: 15, pull: 4, rate: 25, time: 4 },
    make: (_, p) => {
      if (!(p.every > 0 && p.pull >= 0 && p.rate >= 0 && p.time >= 0)) throw new Error('wanted: every must be above 0, pull, rate and time 0 or more');
      return (m) => { m.wanted = { ...p }; };
    },
  },
  'wanted-up': {
    doc: 'Raises wanted: a bug is Wanted `every` times as often apart (0.5: twice as often), a Wanted bug takes `vuln` (0.4 = 40%) more damage, `elites=#true` marks an awake Elite first when there is one, a Wanted Elite killed has an `elite-drop` chance (yours) to leave an extra Treasure, and a Wanted kill takes `cooldown` s off every Treasure cooldown. every multiplies, the rest add.',
    props: { every: 1, vuln: 0, elites: false, 'elite-drop': 0, cooldown: 0 },
    make: (_, p) => {
      if (!(p.every > 0 && p.vuln >= 0 && p['elite-drop'] >= 0 && p['elite-drop'] <= 1 && p.cooldown >= 0)) throw new Error('wanted-up: every must be above 0, vuln and cooldown 0 or more, elite-drop in [0, 1]');
      return (m) => {
        const U = m.wantedUp;
        U.every *= p.every; U.vuln += p.vuln; U.elites ||= p.elites; U.eliteDrop = Math.min(1, U.eliteDrop + p['elite-drop']); U.cooldown += p.cooldown;
      };
    },
  },
  'roll-damage': {
    doc: 'Each hit of your main attack (not little jellies\') rolls: a `chance` (yours) to do `high` times its damage, else `low` times.',
    props: { chance: 0.7, high: 1.35, low: 0.5 },
    make: (_, p) => {
      if (!(p.chance > 0 && p.chance <= 1 && p.high > 0 && p.low > 0)) throw new Error('roll-damage: chance must be in (0, 1], high and low above 0');
      return (m) => { m.rollDamage = { ...p }; };
    },
  },
  broadside: {
    doc: 'Every `every`th volley of your main attack fires 1 more shot per Epic or Legendary Treasure you own (evolutions too), up to `most`, fanned across `spread` degrees.',
    props: { every: 6, most: 6, spread: 28 },
    make: (_, p) => {
      if (!(Number.isInteger(p.every) && p.every >= 1 && Number.isInteger(p.most) && p.most >= 1 && p.spread >= 0)) throw new Error('broadside: every and most must be whole numbers, 1 or more, and spread 0 or more');
      return (m) => { m.broadside = { ...p }; };
    },
  },
  'treasure-respin': {
    doc: 'Treasure picks (not the Boss\'s Legendary pick) get `count` Re-spins: a Re-spin rolls new Treasures and plays the Spin again, each one with `luck` more Luck than the last. Copies add.',
    args: ['count'],
    props: { luck: 0 },
    make: ([n], p) => {
      if (!(Number.isInteger(n) && n >= 1 && p.luck >= 0)) throw new Error('treasure-respin: count must be a whole number, 1 or more, and luck 0 or more');
      return (m) => { m.treasureRespin = { count: m.treasureRespin.count + n, luck: m.treasureRespin.luck + p.luck }; };
    },
  },
  'spin-match': {
    doc: '`need` Treasures of the same rarity (below Legendary) on a Treasure Spin upgrade 1 of them a rarity, not only 3 of a kind. The lowest need wins.',
    args: ['need'],
    make: ([n]) => {
      if (!(Number.isInteger(n) && n >= 2)) throw new Error('spin-match: need must be a whole number, 2 or more');
      return (m) => { m.spinMatch = Math.min(m.spinMatch, n); };
    },
  },
  'spin-option': {
    doc: 'A button on Treasure picks (not the Boss\'s Legendary pick). "trade": skip the offer and level up `count` random Treasures you own (stacking counts). "gamble": a 1 in 2 chance of yours to take `takes` of the offered Treasures, else none and +`speed`% Move speed and +`damage`% Attack damage for the act. Copies: count, speed and damage add, takes takes the most.',
    args: ['kind'],
    props: { count: 0, takes: 0, speed: 0, damage: 0 },
    make: ([kind], p) => {
      if (kind === 'trade' && !(Number.isInteger(p.count) && p.count >= 1)) throw new Error('spin-option "trade": count must be a whole number, 1 or more');
      if (kind === 'gamble' && !(Number.isInteger(p.takes) && p.takes >= 0 && p.speed >= 0 && p.damage >= 0)) throw new Error('spin-option "gamble": takes must be a whole number, speed and damage 0 or more');
      if (kind !== 'trade' && kind !== 'gamble') throw new Error(`spin-option: kind must be trade or gamble, not "${kind}"`);
      return (m) => {
        const O = m.spinOptions[kind] ||= { count: 0, takes: 0, speed: 0, damage: 0 };
        O.count += p.count; O.takes = Math.max(O.takes, p.takes); O.speed += p.speed; O.damage += p.damage;
      };
    },
  },
  'chest-rarity-mult': {
    doc: 'Treasures of `rarity` (common, rare, epic or legendary) turn up `mult` times as often in Treasure picks (0.5: half as often); the Spin\'s Luck panel shows it. Copies multiply.',
    args: ['rarity', 'mult'],
    make: ([r, k]) => {
      if (!['common', 'rare', 'epic', 'legendary'].includes(r)) throw new Error(`chest-rarity-mult: rarity must be common, rare, epic or legendary, not "${r}"`);
      if (!(k > 0)) throw new Error('chest-rarity-mult: mult must be above 0');
      return (m) => { m.chestRarityMult[r] = (m.chestRarityMult[r] ?? 1) * k; };
    },
  },
  'on-treasure-level': {
    doc: 'Each time a Treasure you have levels up (a pick, a Trade, a free level), a stat rises by `amount` (a % of its starting value with percent=#true) for the rest of the run. Stat names as in `stat`.',
    args: ['name', 'amount'],
    props: { percent: false },
    make: ([name, amount], p) => {
      const key = STAT_NAMES[name];
      if (!key) throw new Error(`on-treasure-level: stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      return (m) => { m.onTreasureLevel.push({ stat: key, amount, percent: p.percent }); };
    },
  },
  'on-treasure': {
    doc: 'Touching a Treasure in the room (as it opens, before its pick) does the effects in its { block } round you: ring, zap, shards and the rest of the every words.',
    block: TIMED_WORDS,
    make: (_, p, where, effects) => (m) => { m.onTreasure.push({ effects }); },
  },
  'on-treasure-stats': {
    doc: 'Touching a Treasure in the room gives +`health` Health and +`shield` Shield for the rest of the act; the Shield from it stops at `shield-most`. Copies add.',
    props: { health: 0, shield: 0, 'shield-most': 0 },
    make: (_, p) => {
      if (!(p.health >= 0 && p.shield >= 0 && p['shield-most'] >= 0)) throw new Error('on-treasure-stats: health, shield and shield-most must be 0 or more');
      return (m) => { const O = m.onTreasureStats ||= { health: 0, shield: 0, shieldMost: 0 }; O.health += p.health; O.shield += p.shield; O.shieldMost += p['shield-most']; };
    },
  },
  'treasure-save': {
    doc: 'Once per act, a hit that would take your last Health gives up 1 random Treasure you own (never a Legendary) and leaves you at `health` (a share of your max Health) instead. With no such Treasure, nothing saves you.',
    props: { health: 0.5 },
    make: (_, p) => {
      if (!(p.health > 0 && p.health <= 1)) throw new Error('treasure-save: health must be in (0, 1]');
      return (m) => { m.treasureSave = { health: p.health }; };
    },
  },
  'elite-damage': { doc: 'Everything you do hurts Elites and the boss `percent`% more. Copies add.', args: ['percent'], make: ([n]) => (m) => { m.eliteDamage += n / 100; } },
  'bug-speed': { doc: 'Bugs move at `times` their speed (not elites or the boss). Copies multiply, never below `least` (Chill, Freeze and the wake slow them further).', args: ['times'], props: { least: 0.4 }, make: ([k], p) => (m) => { m.bugSpeed = Math.max(p.least, m.bugSpeed * k); } },
  execute: { doc: 'A hit that leaves an ordinary bug under `under` (0.15 = 15%) of its max Health finishes it off; an Elite goes under `elites` (0 for never). Never the boss. Copies take the biggest.', props: { under: 0.15, elites: 0.08 }, make: (_, p) => (m) => { m.execute = { under: Math.max(m.execute?.under || 0, p.under), elites: Math.max(m.execute?.elites || 0, p.elites) }; } },
  'fresh-damage': { doc: 'Hits (not damage over time) on anything above `above` (0.9 = 90%) of its max Health do `percent`% more. Copies add.', args: ['percent'], props: { above: 0.9 }, make: ([n], p) => (m) => { m.freshMore += n / 100; m.freshAbove = p.above; } },
  'hit-less': { doc: 'Every hit on you takes `amount` less Health, but never less than `least` (a hit already under it is left as it is) or `share` of the hit. Bleed and puddles are not hits. Copies add.', args: ['amount'], props: { least: 0.5, share: 0.25 }, make: ([n], p) => (m) => { m.hitLess += n; m.hitLeast = p.least; m.hitShare = p.share; } },
  'boss-levels': { doc: 'When an act\'s boss falls, `count` of your Treasures that have levels to go (picked at random) go up a level. Several add.', args: ['count'], make: ([n]) => (m) => { m.bossLevels += n; } },
  spotlight: { doc: 'A disco ball hangs over you; every `every` s its spotlight picks the toughest bug within `range` m (an Elite or the boss first) and follows it for `time` s: everything you do hurts it `more` (1 = 100%) more.', props: { every: 4, time: 4, more: 1, range: 0.4 }, make: (_, p) => (m) => { m.spotlight = { ...p }; } },
  'night-light': { doc: 'Each Level-up plugs in a night-light on the floor where you are, glowing `radius` m round it, for the rest of the act; at most `most` at once (a new one unplugs the oldest). With safe=#true ordinary bugs won\'t walk into its glow (Elites, the boss and shots still reach in). Pair it with `while "lit"`.', props: { radius: 0.4, most: 3, safe: false }, make: (_, p) => (m) => { m.nightLight = { ...p }; } },
  bounty: { doc: 'Every `every` s, if no bug has one, an ordinary bug at least `far` m from you (the farthest, if none is) gets a gold target; clearing it raises a stat (names as in `stat`) by `amount` for the rest of the run. With `cap`, it stops paying (and marking) once it has given that much.', args: ['name', 'amount'], props: { every: 20, far: 0.4, cap: null },
    make: ([name, amount], p) => {
      const key = STAT_NAMES[name];
      if (!key) throw new Error(`bounty: stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      return (m) => {
        const had = m.bounty || { amount: 0, cap: 0 };   // (its total: Run.growTotal.bounty)
        m.bounty = { every: p.every, far: p.far, stat: key, amount: had.amount + amount, cap: had.cap + (p.cap ?? Infinity) };
      };
    } },
  ghosts: { doc: '`chance` that a bug you clear rises as a glowing ghost for `time` s: it flies (`speed` m/s) at the nearest bug, slams it for `dmg` times your power, bounces off and goes again after `rest` s. At most `most` at once. Copies add their chances.', props: { chance: 0.1, time: 8, dmg: 0.6, speed: 0.5, rest: 0.5, most: 5 }, make: (_, p) => (m) => { m.ghosts = { ...p, chance: (m.ghosts?.chance || 0) + p.chance }; } },
  'more-bugs': { doc: '`times` as many bugs come out of the vents (the cap on bugs at once grows too).', args: ['times'], make: ([k]) => (m) => { m.moreBugs *= k; } },
  every: {
    doc: 'Every `seconds` (the first time after `first` s, 60% of the period by default), does the effects in its { block }: ring, zap, shards, brick, marble, cone, grab, reach-flare, orb, xp, whirl, next-attack, turret.',
    args: ['seconds'],
    props: { first: null },
    block: TIMED_WORDS,
    make: ([s], p, where, effects) => (m, copy = 0) => { m.timed.push({ every: s, first: p.first ?? s * 0.6, effects, key: `${where}#${copy}` }); },
  },
  'orbit-lights': { doc: '`count` little bulbs circle you `radius` m out and sting whatever they touch for `dmg` (each enemy at most every 0.4 s).', args: ['count'], props: { radius: 0.07, dmg: 0.6 }, make: ([n], p) => (m) => { m.orbit = { count: n, ...p }; } },
  beam: { doc: 'A beam hits the nearest enemy within `range` m for `dmg` every `tick` s: hits, not damage over time, so the hits-only bonuses and overkill count.', props: { range: 0.35, dmg: 0.3, tick: 0.25 }, make: (_, p) => (m) => { m.beam = p; } },
  aura: { doc: 'A glow of `radius` m around you stings everything inside for `dmg` every `tick` s.', args: ['radius'], props: { dmg: 0.4, tick: 0.5 }, make: ([r], p) => (m) => { m.aura = { radius: r, ...p }; } },
  // --- Ice jelly (P8a)
  'chill-to-freeze': {
    doc: 'Your Ice attack hitting one Chilled bug `hits` times in a row freezes it solid for `time` s (bugs only: Elites and the boss are not frozen). The count starts over when the Chill runs out or the bug freezes.',
    args: ['hits'],
    props: { time: 1.5 },
    make: ([n], p) => {
      if (!(Number.isInteger(n) && n >= 2 && p.time > 0)) throw new Error('chill-to-freeze: hits must be a whole number, 2 or more, and time= above 0');
      return (m) => { m.chillFreeze = { hits: n, time: p.time }; };
    },
  },
  'slide-on-hit': {
    doc: 'A hit on a bug that is `status` shoves it `distance` m along the hit, and every other bug it slides into is Chilled for `chill` s (the bug itself stays as it was).',
    args: ['status'],
    props: { distance: 0.12, chill: 2 },
    make: ([s], p) => {
      const st = status(s, 'slide-on-hit');
      if (!(p.distance > 0 && p.chill > 0)) throw new Error('slide-on-hit: distance and chill must be above 0');
      return (m) => { m.slideOnHit.push({ status: st, distance: p.distance, chill: p.chill }); };
    },
  },
  // --- Poison's Attack upgrades (P8c)
  'percent-dot': {
    doc: 'Bugs that are `status` lose `share` (0.01 = 1%) of their max Health a second, Elites too; `boss=#true` counts the boss as well. Copies add.',
    args: ['status'],
    props: { share: 0.01, boss: false },
    make: ([s], p) => {
      const st = status(s, 'percent-dot');
      if (!(p.share > 0 && p.share < 1)) throw new Error('percent-dot: share must be between 0 and 1');
      return (m) => { m.percentDots.push({ status: st, share: p.share, boss: p.boss }); };
    },
  },
  'spread-in-range': {
    doc: 'A bug whose body is within `radius` m (edge to edge) of one that is `status` (poisoned) and isn\'t itself gets 1 stack of it (checked every 0.5 s).',
    args: ['status'],
    props: { radius: 0.05 },
    make: ([s], p) => {
      if (s !== 'poisoned') throw new Error(`spread-in-range: status must be poisoned, not "${s}"`);
      if (!(p.radius > 0)) throw new Error('spread-in-range: radius must be above 0');
      return (m) => { m.spreadInRange.push({ status: s, radius: p.radius }); };
    },
  },
  'split-on-hit': {
    doc: 'A shot that hits a bug splits into `count` smaller ones, fanned `angle`° apart, that fly on from there (missing that bug) and pop on their own, each `dmg` times its damage; a split never splits again.',
    args: ['count'],
    props: { dmg: 0.5, angle: 40 },
    make: ([n], p) => {
      if (!(Number.isInteger(n) && n >= 1 && p.dmg > 0 && p.angle >= 0)) throw new Error('split-on-hit: count must be a whole number, 1 or more, dmg above 0 and angle 0 or more');
      return (m) => { m.split = { count: n, dmg: p.dmg, angle: p.angle }; };
    },
  },

  // --- Glitter's Attack upgrades (P8e)
  'random-status': {
    doc: 'Each glitter bomb rolls one of `statuses` (any of burning, chilled, stunned, slowed) and gives it for `time` s to every bug its burst reaches; its burst shows in that colour.',
    props: { statuses: 'burning chilled stunned', time: 1.5 },
    make: (_, p) => {
      const list = String(p.statuses).split(/\s+/).filter(Boolean);
      if (!list.length || list.some((s) => !RANDOM_STATUSES.includes(s))) throw new Error(`random-status: statuses must be some of ${RANDOM_STATUSES.join(', ')}`);
      if (!(p.time > 0)) throw new Error('random-status: time must be above 0');
      return (m) => { m.randomStatus = { statuses: list, time: p.time }; };
    },
  },
  gild: {
    doc: '`chance` that a bug a glitter burst splashes turns to gold (never an Elite or the boss): held still and shining for `time` s, then it bursts into `bombs` small glitter bombs at the bugs nearest it, each half a bomb.',
    props: { chance: 0.05, time: 3, bombs: 5 },
    make: (_, p) => {
      if (!(p.chance > 0 && p.chance <= 1 && p.time > 0 && Number.isInteger(p.bombs) && p.bombs >= 1)) throw new Error('gild: chance must be above 0 (at most 1), time above 0 and bombs a whole number, 1 or more');
      return (m) => { m.gild = { ...p }; };
    },
  },
  'splash-reflect': { doc: 'A glitter burst that reaches a wall goes off once more, thrown back off it: a second burst one radius back out from the wall, hurting bugs the first missed.', make: () => (m) => { m.splashReflect = true; } },
  wish: {
    doc: 'Once each act, a single splash that kills `kills` bugs or more gives you a free level-up.',
    args: ['kills'],
    make: ([n]) => {
      if (!(Number.isInteger(n) && n >= 3)) throw new Error('wish: kills must be a whole number, 3 or more');
      return (m) => { m.wish = { kills: n }; };
    },
  },
  'splash-shots': {
    doc: 'A glitter burst that reaches `min` bugs or more fires a shot from its middle at each of them (at most `count`, 0 = all), each `dmg` times the bomb\'s hit.',
    props: { min: 5, dmg: 0.5, count: 0 },
    make: (_, p) => {
      if (!(Number.isInteger(p.min) && p.min >= 1 && p.dmg > 0 && Number.isInteger(p.count) && p.count >= 0)) throw new Error('splash-shots: min must be a whole number, 1 or more, dmg above 0 and count a whole number, 0 or more');
      return (m) => { m.splashShots.push({ min: p.min, count: p.count, dmg: p.dmg }); };
    },
  },
  // --- Wind's Attack upgrades (P8d)
  'pushed-hits': {
    doc: 'A bug your gust shoves hits every bug in its way as it slides: each takes the same damage as the shoved one took, once per shoved bug. Not Elites or the boss.',
    make: () => (m) => { m.pushedHits = true; },
  },
  glide: {
    doc: 'Hold jump in the air while falling to drift down at `fall` (0.2 = 20%) of the usual fall speed; gusts blown while you drift push `push` times as far.',
    props: { fall: 0.2, push: 2 },
    make: (_, p) => {
      if (!(p.fall > 0 && p.fall <= 1 && p.push >= 1)) throw new Error('glide: fall must be above 0 and at most 1, push 1 or more');
      return (m) => { m.glide = { fall: p.fall, push: p.push }; };
    },
  },
  'trap-on-hit': {
    doc: 'Each hit has `chance` to trap an ordinary bug in a bubble that holds it still (it can\'t move) for `time` s, then bursts. Elites and the boss are too big to trap.',
    props: { chance: 0.125, time: 1.5 },
    make: (_, p) => {
      if (!(p.chance > 0 && p.chance <= 1 && p.time > 0)) throw new Error('trap-on-hit: chance must be above 0 and at most 1, and time above 0');
      return (m) => { m.trap = m.trap ? { chance: Math.min(1, m.trap.chance + p.chance), time: Math.max(m.trap.time, p.time) } : { chance: p.chance, time: p.time }; };
    },
  },
  homing: {
    doc: 'Bubbles curve toward the nearest bug within `reach` m of them, turning up to `turn` radians a second.',
    args: ['turn'],
    props: { reach: 0.1 },
    make: ([turn], p) => {
      if (!(turn > 0 && p.reach > 0)) throw new Error('homing: turn and reach= must be above 0');
      return (m) => { m.homing = { turn: Math.max(m.homing?.turn ?? 0, turn), reach: Math.max(m.homing?.reach ?? 0, p.reach) }; };
    },
  },
  wobble: {
    doc: 'Bubbles zigzag side to side as they fly, swinging `width` m either side of their line, brushing the bugs along it. `rate` is how fast, in radians a second.',
    args: ['width'],
    props: { rate: 9 },
    make: ([width], p) => {
      if (!(width > 0 && p.rate > 0)) throw new Error('wobble: width and rate= must be above 0');
      return (m) => { m.wobble = { width: Math.max(m.wobble?.width ?? 0, width), rate: p.rate }; };
    },
  },
  'focus-ramp': {
    doc: 'Each hit in a row on the same bug (a bubble, an Element shot or a tentacle sting) does `step` (0.1 = 10%) more than the one before, up to `most` more. Hitting another bug starts over. Copies add.',
    args: ['step'],
    props: { most: 0.5 },
    make: ([step], p) => {
      if (!(step > 0 && p.most >= step)) throw new Error('focus-ramp: step must be above 0 and most= at least step');
      return (m) => { const F = m.focusRamp; m.focusRamp = F ? { step: F.step + step, most: F.most + p.most } : { step, most: p.most }; };
    },
  },
  'big-splash': {
    doc: 'A bubble\'s pop splash reaches `reach` m (at Attack size 1; it grows with the bubble) and hits every other bug in it for `dmg` times the hit, in place of the usual small splash (0.4x). Elements\' splashes are their own.',
    args: ['reach'],
    props: { dmg: 1 },
    make: ([reach], p) => {
      if (!(reach > 0 && p.dmg > 0)) throw new Error('big-splash: reach and dmg= must be above 0');
      return (m) => { m.bigSplash = { reach: Math.max(m.bigSplash?.reach ?? 0, reach), dmg: Math.max(m.bigSplash?.dmg ?? 0, p.dmg) }; };
    },
  },
  'travel-boost': {
    doc: 'A hit does `step` (0.1 = 10%) more for every `per` m the bubble flew before it landed, so a hit from far away does more than one up close. No limit but its Range.',
    args: ['step'],
    props: { per: 0.02 },
    make: ([step], p) => {
      if (!(step > 0 && p.per > 0)) throw new Error('travel-boost: step and per= must be above 0');
      return (m) => { m.travelBoost = { step: (m.travelBoost?.step ?? 0) + step, per: p.per }; };
    },
  },
  // Lightning jelly (P8b)
  'touch-zap': {
    doc: 'A bug touching you (within `reach` m of your body) is zapped for `dmg` (x your power) and Stunned for `stun` s, once every `each` s per bug. Elites and the boss take the zap but not the Stun.',
    props: { dmg: 0.6, stun: 1, each: 2, reach: 0.02 },
    make: (_, p) => {
      if (!(p.dmg >= 0 && p.stun > 0 && p.each > 0)) throw new Error('touch-zap: stun and each must be above 0');
      return (m) => { m.touchZap = { ...p }; };
    },
  },
  // Newton's Cradle
  overkill: {
    doc: 'When a hit of yours finishes off a bug, the damage left over (at least `least`) passes to the nearest bug within `reach` m of it, `passes` times at most. Not from Burn, Poison or Bleed, an execute, or an Elite or the boss.',
    props: { reach: 0.12, passes: 3, least: 1 },
    make: (_, p) => {
      if (!(p.reach > 0 && Number.isInteger(p.passes) && p.passes >= 1 && p.least > 0)) throw new Error('overkill: reach and least must be above 0, and passes a whole number of 1 or more');
      return (m) => { m.overkill = { ...p }; };
    },
  },
  'charged-shot': {
    doc: 'Hold `when` ("rooted": standing still on the ground, or "moving": swimming at full speed) for `seconds` and your next lightning shot is charged: it also strikes every bug within `strike` m of where it lands for `dmg` times its damage, and arcs to `chain` more bugs. A charged Light Beam (the Prism Jelly\'s) is a Crit, 2x as wide, and goes through every bug in its line. Then it starts again from none.',
    args: ['when', 'seconds'],
    props: { strike: 0, chain: 0, dmg: 2 },
    make: ([when, seconds], p, where) => {
      if (!['rooted', 'moving'].includes(when)) throw new Error(`charged-shot: when must be rooted or moving, not "${when}"`);
      if (!(seconds > 0 && p.strike >= 0 && Number.isInteger(p.chain) && p.chain >= 0 && p.dmg > 0)) throw new Error('charged-shot: seconds must be above 0, strike 0 or more, chain a whole number');
      return (m, copy = 0) => { m.charged.push({ when, time: seconds, strike: p.strike, chain: p.chain, dmg: p.dmg, key: `${where}#${copy}` }); };
    },
  },
  'heal-on-treasure': {
    doc: 'Each Treasure you take (a pick, a Trade, a Gamble; not a Twin Cherries level) gives back `share` of your max Health at once (0.25 = 25%), this one included.',
    args: ['share'],
    make: ([n]) => {
      if (!(n > 0 && n <= 1)) throw new Error('heal-on-treasure: share must be above 0 and at most 1');
      return (m) => { m.healOnTreasure += n; };
    },
  },
  'heal-on-crit': {
    doc: 'Each Crit gives back `health` Health. Each level past the first adds `per-stack` (default: the same again).',
    args: ['health'],
    props: { 'per-stack': null },
    make: ([n], p) => {
      if (!(n > 0)) throw new Error('heal-on-crit: health must be above 0');
      const extra = p['per-stack'] ?? n;
      if (!(extra >= 0)) throw new Error('heal-on-crit: per-stack must be 0 or more');
      return (m) => { m.healOnCrit += m.healOnCrit > 0 ? extra : n; };
    },
  },
  'crit-damage': {
    doc: 'Adds `extra` (1 = +100%) to your Crit damage multiplier. Copies add.',
    args: ['extra'],
    make: ([n]) => {
      if (!(n > 0)) throw new Error('crit-damage: extra must be above 0');
      return (m) => { m.critBonus += n; };
    },
  },
  'regen-mult': {
    doc: 'Multiplies all Health healing, Health regen and Shield refill speed by `times`. Copies multiply.',
    args: ['times'],
    make: ([k]) => {
      if (!(k > 0)) throw new Error('regen-mult: times must be above 0');
      return (m) => { m.regenMult *= k; };
    },
  },
  'close-damage': {
    doc: 'Hits (not damage over time) on anything within `range` m of you (to its edge) do `percent`% more damage. Copies add.',
    args: ['percent'],
    props: { range: 0.14 },
    make: ([n], p) => {
      if (!(n > 0 && p.range > 0)) throw new Error('close-damage: percent and range must be above 0');
      return (m) => { m.closeMore += n / 100; m.closeRange = Math.max(m.closeRange, p.range); };
    },
  },
  'far-damage': {
    doc: 'Hits (not damage over time) on anything more than `range` m from you (to its edge) do `percent`% more damage. Copies add.',
    args: ['percent'],
    props: { range: 0.3 },
    make: ([n], p) => {
      if (!(n > 0 && p.range > 0)) throw new Error('far-damage: percent and range must be above 0');
      return (m) => { m.farMore += n / 100; m.farRange = Math.max(m.farRange, p.range); };
    },
  },
  'bleed-on-hit': {
    doc: '`chance` that a hit adds a Bleed stack (at most `stacks`): each stack deals `dmg` times your Attack damage over `time` s, and a new stack refreshes the time. Copies add their chances.',
    props: { chance: 0.1, dmg: 2.4, time: 5, stacks: 5 },
    make: (_, p) => {
      if (!(p.chance > 0 && p.chance <= 1 && p.dmg > 0 && p.time > 0 && Number.isInteger(p.stacks) && p.stacks >= 1)) throw new Error('bleed-on-hit: chance must be in (0, 1], dmg and time above 0, and stacks a whole number of 1 or more');
      return (m) => {
        const b = m.bleedOnHit;
        m.bleedOnHit = b ? { ...b, chance: Math.min(1, b.chance + p.chance), dmg: Math.max(b.dmg, p.dmg), time: Math.max(b.time, p.time), stacks: Math.max(b.stacks, p.stacks) } : { ...p };
      };
    },
  },
  'first-treasure-bonus': {
    doc: 'Once each act, the first Treasure you open offers `count` more pick straight after. Copies add.',
    args: ['count'],
    make: ([n]) => {
      if (!(Number.isInteger(n) && n >= 1)) throw new Error('first-treasure-bonus: count must be a whole number, 1 or more');
      return (m) => { m.firstTreasureBonus += n; };
    },
  },
  'elite-jump': {
    doc: 'After defeating an Elite, you gain +`jumps` mid-air jump for `time` s. Copies take the biggest.',
    args: ['jumps'],
    props: { time: 30 },
    make: ([n], p) => {
      if (!(Number.isInteger(n) && n >= 1 && p.time > 0)) throw new Error('elite-jump: jumps must be a whole number of 1 or more and time above 0');
      return (m) => {
        const e = m.eliteJump;
        m.eliteJump = e ? { jumps: Math.max(e.jumps, n), time: Math.max(e.time, p.time) } : { jumps: n, time: p.time };
      };
    },
  },
  'still-heal': {
    doc: 'After standing still on the ground for `wait` s, a floor zone of `radius` m opens under you and heals `health` Health a second while you stay in it.',
    args: ['health'],
    props: { wait: 2, radius: 0.12 },
    make: ([health], p) => {
      if (!(health > 0 && p.wait > 0 && p.radius > 0)) throw new Error('still-heal: health, wait and radius must be above 0');
      return (m) => { m.stillHeal = { health: (m.stillHeal?.health || 0) + health, wait: p.wait, radius: p.radius }; };
    },
  },
  'bomb-on-hit': {
    doc: 'Every `every`th hit attaches a bomb to the enemy; after `fuse` s (or when it dies) it blasts enemies within `radius` m for `dmg` times your Attack damage.',
    props: { every: 20, dmg: 3, fuse: 1.5, radius: 0.09 },
    make: (_, p) => {
      if (!(Number.isInteger(p.every) && p.every >= 1 && p.dmg > 0 && p.fuse > 0 && p.radius > 0)) throw new Error('bomb-on-hit: every must be a whole number, 1 or more, and dmg, fuse and radius above 0');
      return (m) => { m.bombOnHit = { ...p }; };
    },
  },
  'missile-on-hit': {
    doc: 'Every `every`th hit fires a homing rocket at `speed` m/s (turning up to `turn` rad/s for `life` s) for `dmg` times your Attack damage.',
    props: { every: 10, dmg: 2.5, speed: 0.65, turn: 8, life: 2.5 },
    make: (_, p) => {
      if (!(Number.isInteger(p.every) && p.every >= 1 && p.dmg > 0 && p.speed > 0 && p.turn > 0 && p.life > 0)) throw new Error('missile-on-hit: every must be a whole number, 1 or more, and dmg, speed, turn and life above 0');
      return (m) => { m.missileOnHit = { ...p }; };
    },
  },
  'cooldown-scale': {
    doc: 'Multiplies every Treasure cooldown and timer period by `scale` (0.75 = 25% shorter). Copies multiply.',
    args: ['scale'],
    make: ([s]) => {
      if (!(s > 0 && s <= 1)) throw new Error('cooldown-scale: scale must be in (0, 1]');
      return (m) => { m.cooldownScale *= s; };
    },
  },
  'fall-slow': {
    doc: 'While falling you fall at `scale` (0.4 = 60% slower) of the usual speed, at every height of the fall. Jumps rise as usual; no extra jumps. Copies take the smallest.',
    args: ['scale'],
    make: ([s]) => {
      if (!(s > 0 && s < 1)) throw new Error('fall-slow: scale must be above 0 and below 1');
      return (m) => { m.fallScale = Math.min(m.fallScale, s); };
    },
  },
  'high-damage': {
    doc: 'Hits (not damage over time) do `percent`% more for every whole `step` m your feet are above the bug\'s, up to `most`% more. Elites and the boss too. Copies add.',
    args: ['percent'],
    props: { step: 0.05, most: 90 },
    make: ([n], p) => {
      if (!(n > 0 && p.step > 0 && p.most >= n)) throw new Error('high-damage: percent and step must be above 0, and most at least percent');
      return (m) => { const H = m.highDamage; m.highDamage = H ? { step: Math.min(H.step, p.step), per: H.per + n / 100, most: H.most + p.most / 100 } : { step: p.step, per: n / 100, most: p.most / 100 }; };
    },
  },
  'attack-scale': {
    doc: 'Multiplies your Fire rate by `rate`, the damage of your attacks themselves (bubbles, Element shots, tentacle stings; not Treasures that go off on a hit) by `dmg`, and your Attack size by `size`. The Burn, Poison and Frostbite they set follow your damage a second (`rate` x `dmg`). Copies multiply.',
    props: { rate: 1, dmg: 1, size: 1 },
    make: (_, p) => {
      if (!(p.rate > 0 && p.dmg > 0 && p.size > 0) || (p.rate === 1 && p.dmg === 1 && p.size === 1)) throw new Error('attack-scale: rate, dmg and size must be above 0, and one of them not 1');
      return (m) => { const A = m.attackScale; A.rate *= p.rate; A.dmg *= p.dmg; A.size *= p.size; };
    },
  },
  'wall-spring': {
    doc: 'Swimming into a wall or furniture springs you off it, away along its face, and gives +`speed`% Move speed for `time` s and `invuln` s where you can\'t be hurt. Once every `cooldown` s (Pocket Watch shortens it). Copies take the best of each.',
    props: { speed: 60, time: 1.5, invuln: 0.4, cooldown: 4 },
    make: (_, p) => {
      if (!(p.speed > 0 && p.time > 0 && p.invuln >= 0 && p.cooldown > 0)) throw new Error('wall-spring: speed, time and cooldown must be above 0, invuln 0 or more');
      return (m) => { const W = m.wallSpring; m.wallSpring = W ? { speed: Math.max(W.speed, p.speed), time: Math.max(W.time, p.time), invuln: Math.max(W.invuln, p.invuln), cooldown: Math.min(W.cooldown, p.cooldown) } : { ...p }; };
    },
  },
  'idle-flash': {
    doc: 'While your attack is ready but has nothing to fire at, it charges, up to `charge` s (firing keeps what it has). Once full, your next hit lets off a flash where it lands that hits every enemy within `radius` m for `dmg` times your Attack damage and Stuns it for `stun` s. Elites and the boss take the hit and their own short stun. Copies take the best of each.',
    props: { charge: 3, radius: 0.3, dmg: 5, stun: 1.2 },
    make: (_, p) => {
      if (!(p.charge > 0 && p.radius > 0 && p.dmg > 0 && p.stun >= 0)) throw new Error('idle-flash: charge, radius and dmg must be above 0, and stun 0 or more');
      return (m) => { const F = m.idleFlash; m.idleFlash = F ? { charge: Math.min(F.charge, p.charge), radius: Math.max(F.radius, p.radius), dmg: Math.max(F.dmg, p.dmg), stun: Math.max(F.stun, p.stun) } : { ...p }; };
    },
  },
  'spread-statuses': {
    doc: 'When a bug dies, its statuses (Burn, Poison, Bleed, Frostbite, Chill, Slow, Stun, Frozen, Trapped, Mark) are copied, with the time it had left, to the `count` nearest other bugs within `range` m of it. Not to or from Elites or the boss. Copies take the best of each.',
    props: { count: 3, range: 0.2 },
    make: (_, p) => {
      if (!(Number.isInteger(p.count) && p.count >= 1 && p.range > 0)) throw new Error('spread-statuses: count must be a whole number, 1 or more, and range above 0');
      return (m) => { const D = m.spreadStatuses; m.spreadStatuses = D ? { count: Math.max(D.count, p.count), range: Math.max(D.range, p.range) } : { ...p }; };
    },
  },
  'skip-treasure': {
    doc: 'Every Treasure pick (a Legendary one too) can be skipped; each skip adds `dmg` Attack damage, `rate`% of your starting Fire rate and `health` max Health for the rest of the run. Copies add.',
    props: { dmg: 1, rate: 5, health: 3 },
    make: (_, p) => {
      if (!(p.dmg >= 0 && p.rate >= 0 && p.health >= 0 && p.dmg + p.rate + p.health > 0)) throw new Error('skip-treasure: dmg, rate and health must be 0 or more, and one above 0');
      return (m) => { const S = m.skipTreasure; m.skipTreasure = S ? { dmg: S.dmg + p.dmg, rate: S.rate + p.rate, health: S.health + p.health } : { ...p }; };
    },
  },
  'treasure-reroll': {
    doc: 'Your rerolls (one an act) work on Treasure picks too, and you get `extra` more each act (taking it, one now). Copies add.',
    props: { extra: 1 },
    make: (_, p) => {
      if (!(Number.isInteger(p.extra) && p.extra >= 0)) throw new Error('treasure-reroll: extra must be a whole number, 0 or more');
      return (m) => { m.treasureReroll = true; m.extraRerolls += p.extra; };
    },
  },
  'extra-rerolls': {
    doc: 'Adds `count` more rerolls each act (taking it, that many now). Copies add.',
    args: ['count'],
    make: ([count]) => {
      if (!(Number.isInteger(count) && count > 0)) throw new Error('extra-rerolls: count must be a whole number above 0');
      return (m) => { m.extraRerolls += count; };
    },
  },
  'ripen-xp': {
    doc: 'XP left on the floor for `time` s ripens: it turns a riper gold and is worth `bonus` (0.5 = 50%) more when you pick it up. Unripe XP ignores xp-reach (Fridge Magnet) until the last `time` s of the night. Copies add bonus and take the shortest time.',
    props: { time: 45, bonus: 0.5 },
    make: (_, p) => {
      if (!(p.time > 0 && p.bonus > 0)) throw new Error('ripen-xp: time and bonus must be above 0');
      return (m) => { const R = m.ripenXp; m.ripenXp = R ? { time: Math.min(R.time, p.time), bonus: R.bonus + p.bonus } : { ...p }; };
    },
  },
};

// Who each effect word (TREASURE_WORDS, TIMED_WORDS, ATTACK_WORDS) reaches: a new word goes in one of these. A card has to say
// the same (docs/agents/descriptions.md rule 8); the story vocabulary/cards-say-who-they-reach reads both. `elites=` on a word overrides it, and REACH_BY its other settings.
export const REACH = {
  // bugs, Elites and the Boss: the card says "enemies"
  all: ['ring', 'zap', 'marble', 'swatter', 'geyser', 'lash', 'bubble-ring', 'dash', 'cone', 'shards', 'cloud', 'pass-stacks', 'blob', 'splash', 'turret', 'orb', 'big', 'sweep', 'bolt',
    'pierce', 'echo-bubble', 'giant-bubble', 'pin-on-crit', 'zap-on-pop', 'rear-shot', 'landing-burn', 'wake-bubble', 'reflect', 'venom', 'reach-sweetspot', 'pin-on-stings', 'polyps', 'rebound',
    'fire-trail', 'wake', 'tether', 'brick', 'mark-on-hit', 'landing-shockwave', 'shield-burst', 'touch-sting', 'touch-zap', 'orbit-lights', 'beam', 'aura', 'stomp', 'elite-damage', 'fresh-damage', 'close-damage', 'far-damage', 'high-damage',
    'spotlight', 'overkill', 'bleed-on-hit', 'bomb-on-hit', 'missile-on-hit', 'idle-flash', 'focus-ramp', 'spread-in-range', 'random-status', 'split-on-hit', 'splash-shots', 'big-splash',
    'burst-on-kill', 'whirl', 'charged-shot', 'homing', 'prism-node', 'turret-relay', 'element-up', 'burn-ramp', 'refresh-all', 'wish'],
  // ordinary bugs only: the card says "bug"
  bugs: ['puddle', 'grab', 'squeak-when-hit', 'toy-mouse', 'bug-speed', 'spread-statuses', 'night-light', 'bounty', 'ghosts',
    'swat', 'decoy', 'status-damage', 'status-taken', 'chill-to-freeze', 'slide-on-hit', 'gild', 'pushed-hits', 'trap-on-hit', 'wanted', 'ink', 'glide'],
  'no-boss': ['execute', 'percent-dot'],   // bugs and Elites: "Not the Boss." or "Elites too."
  // no enemy by itself: your stats and your attack's own numbers, XP and picks, or a block word (what is in the block says)
  none: ['reach-flare', 'xp', 'heal', 'next-crits', 'next-attack', 'golden-bubble', 'crit', 'shot-speed', 'extra-jumps', 'on-attack', 'distance-xp', 'health-drain', 'when-hit',
    'sting-count', 'rebirth', 'shield-recharge', 'shield-full-damage', 'health-to-shield', 'no-regen', 'adorn', 'death-save', 'damage-taken', 'land-heal', 'heal-on-kill', 'leave-on-kill',
    'crumb-on-kill', 'dodge-cap', 'xp-reach', 'stat', 'per', 'while', 'turret-element', 'turret-up', 'turret-on', 'on-kill-of', 'nth-attack', 'stack-buff', 'xp-mult',
    'card-rarity', 'card-choices', 'lucky-save', 'end-sweep', 'twin-copy', 'crit-per-luck', 'heal-on-hit', 'grow-on-kills', 'elite-bonus', 'more-treasures', 'wanted-up', 'roll-damage', 'broadside',
    'treasure-respin', 'spin-match', 'spin-option', 'chest-rarity-mult', 'on-treasure-level', 'on-treasure', 'on-treasure-stats', 'treasure-save', 'hit-less', 'boss-levels', 'more-bugs', 'every',
    'splash-reflect', 'wobble', 'travel-boost', 'heal-on-treasure', 'heal-on-crit', 'crit-damage', 'regen-mult', 'first-treasure-bonus', 'elite-jump', 'still-heal', 'cooldown-scale',
    'fall-slow', 'attack-scale', 'wall-spring', 'skip-treasure', 'treasure-reroll', 'extra-rerolls', 'ripen-xp'],
};
// Words whose settings change who they reach, from the .kdl node (undefined: as REACH says)
export const REACH_BY = {
  whirl: ({ props: p }) => (p.dmg ? undefined : 'bugs'),   // only the pull
  'landing-shockwave': ({ props: p }) => (p.dmg === 0 ? 'bugs' : undefined),   // only the gust
  ring: ({ props: p }) => (p.dmg === 0 && !p.chill && !p.slow && !p.stun ? 'bugs' : undefined),   // only a shove or a Freeze
  dash: ({ props: p }) => (p.dmg ? undefined : 'none'),   // only your speed
  'element-up': ({ props: p }) => (Object.keys(p).every((k) => k === 'collision') ? 'bugs' : undefined),   // a Gust shoves only bugs
  'shield-recharge': ({ props: p }) => (p.near ? 'all' : undefined),   // counts a Chilled Elite or Boss
  per: ({ props: p }) => (p.of === 'burning-nearby' ? 'all' : undefined),
  'stack-buff': ({ args }) => (args[0] === 'splash-kill' ? 'all' : undefined),
  'wanted-up': ({ props: p }) => (p.elites ? 'no-boss' : undefined),
};
// The part of a card that is only for bugs, as it says it ("hits enemies ... and shoves bugs")
export const BUGS_PART = {
  'on-kill-of': /When an? [^:]*\bbug\b[^:]* dies\b/, 'element-up': /When an? [^:]*\bbug\b[^:]* dies\b/,   // (an Elite or the Boss dying sets off no on-kill-of and spreads no Burn)
  wanted: /Wanted bugs/, 'status-taken': /ed bugs do \d+% less damage/,
  ring: /shoves? bugs/, 'burst-on-kill': /When a bug dies/, dash: /shoves bugs/, geyser: /lifting bugs into the air/, swatter: /nearest flying bug/,
  wake: /mak(es|ing) bugs \d+% slower/,   // (Elites and the Boss: the 10% any slow does to them, --boss-chill)
};

// ------------------------------------------------------------------ pressure words
// A Pressure (content/pressures.kdl, the Deep End) is a few of these. Only these: a Pressure changes numbers, counts and
// how many come, never a windup, lock, Warning, the attack gap, notice time or the jelly's no-hurt time
// (docs/heat-pact/design.md section 3). The four of its own, then the treasure words it may borrow.
const times = (word) => ([k]) => { if (!(k > 0)) throw new Error(`${word}: times must be above 0`); return k; };
const PRESSURE_STATS = ['health', 'luck'];
export const PRESSURE_WORDS = {
  'bug-health': { doc: 'Bugs come out with `times` their Health (not Elites or the Boss).', args: ['times'], make: (a) => { const k = times('bug-health')(a); return (m) => { m.bugHealth *= k; }; } },
  'elite-health': { doc: 'Elites have `times` their Health (read as the act begins).', args: ['times'], make: (a) => { const k = times('elite-health')(a); return (m) => { m.eliteHealth *= k; }; } },
  'boss-health': { doc: 'The Boss has `times` its Health.', args: ['times'], make: (a) => { const k = times('boss-health')(a); return (m) => { m.bossHealth *= k; }; } },
  'fewer-rerolls': {
    doc: 'Each act starts with `count` fewer level-up rerolls (never under none).',
    args: ['count'],
    make: ([n]) => { if (!(Number.isInteger(n) && n > 0)) throw new Error('fewer-rerolls: count must be a whole number above 0'); return (m) => { m.fewerRerolls += n; }; },
  },
  'bug-guard': {
    doc: 'Each bug the night sends out shrugs off its first `count` direct hits: a pale shell with a ring for each, a "Blocked" in place of the damage, the shell cracking off. Damage over time (Burn, Poison, puddles) passes through and leaves the guard. Not Nests, Elites or the Boss.',
    args: ['count'],
    make: ([n]) => { if (!(Number.isInteger(n) && n > 0 && n <= 2)) throw new Error('bug-guard: count must be 1 or 2 (the shell shows two rings)'); return (m) => { m.bugGuards = Math.max(m.bugGuards, n); }; },
  },
  'bad-night': {
    doc: 'The Boss `boss` (its id in content/bosses.kdl) fights with its bad-night numbers: more of what it already does, every Warning and windup as in its plain fight.',
    args: ['boss'],
    make: ([b]) => {
      if (!CONTENT.bosses[b]?.badNight) throw new Error(`bad-night: "${b}" has no bad-night block in content/bosses.kdl`);
      return (m) => { if (!m.badNight.includes(b)) m.badNight.push(b); };
    },
  },
  ...Object.fromEntries(['damage-taken', 'bug-speed', 'xp-mult', 'card-choices'].map((w) => [w, TREASURE_WORDS[w]])),
  stat: { ...TREASURE_WORDS.stat, doc: `As the treasure word, for ${PRESSURE_STATS.join(' and ')} only.`, make: (a, p, where, c) => {
    if (!PRESSURE_STATS.includes(a[0])) throw new Error(`a Pressure's stat must be one of ${PRESSURE_STATS.join(', ')}, not "${a[0]}"`);
    return TREASURE_WORDS.stat.make(a, p, where, c);
  } },
};
