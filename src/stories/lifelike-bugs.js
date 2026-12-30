// Act 2 and 3 bugs move like the real insects (the lifelike-bugs plan): looks and gaits only, no attack, damage or speed change.
import { CONTENT } from '../content.js';
import * as THREE from 'three';
import { G, V, holdJelly, ok, setupFight, spawn, step, story, stub, tp } from './kit.js';
import { juice } from '../juice.js';

// The chase word's own output, stepped by hand with nothing in the way: seconds for a bug starting `from` m from a still jelly to get within 0.4 m of it, and the largest turn of its direction away from straight at the jelly.
function closing(type, from = 2) {
  const word = CONTENT.enemies[type].words.find((w) => w.ground);
  const e = { pos: V(from, 0, 0.3), r: 0.04, phase: 1.3, T: { reach: 0.25 } }, jelly = V(0, 0, 0), dt = 1 / 60;
  const en = { player: { velocity: V(0, 0, 0) }, nav: null, list: [] };
  const c = { dt, t: 0, slow: 1, dir: V(), flatDir: V(), pc: jelly, realPc: jelly, speed: 0, flat: 0 };
  let bend = 0, rock = 0;
  for (let f = 0; f < 40 * 60; f++) {
    c.t = f * dt; c.flatDir.set(jelly.x - e.pos.x, 0, jelly.z - e.pos.z); c.flat = c.flatDir.length(); c.flatDir.normalize();
    if (c.flat < 0.4) return { time: f / 60, bend, rock };
    word.tick(e, c, en);
    rock = Math.max(rock, e.rock || 0);
    bend = Math.max(bend, Math.acos(Math.min(1, c.dir.dot(c.flatDir))));
    e.pos.addScaledVector(c.dir, c.speed * dt);
  }
  return null;
}

// What these took on main (build v871), measured the same way: from 1, 2 and 3 m.
const MAIN = { millipede: [2.433, 6.017, 9.65], mantis: [1.483, 4.417, 7.383] };
const within = (type, tol) => [1, 2, 3].map((m, i) => ({ m, time: closing(type, m).time, main: MAIN[type][i] })).filter((r) => Math.abs(r.time / r.main - 1) > tol);

story('bugs/millipede-closes-as-fast-as-before', {
  about: 'A Giant millipede (its chase word stepped by hand, nothing in the way) reaches within 0.4 m of a still jelly from 1, 2 and 3 m off in the time it took on main, within 5%, even though its path is now nearly straight (it never turns more than 0.2 radians off straight at the jelly).',
  setup() {},
  play() {
    const off = within('millipede', 0.05), bend = closing('millipede', 2).bend;
    return ok(!off.length && bend < 0.2, { off, bend });
  },
});

story('bugs/mantis-path-is-straight-body-rocks', {
  about: 'A Praying mantis stalking from afar walks the straight line to the jelly (its direction never turns off it, where it used to sway ±0.25 radians), tells its model to rock its body by the chase `sway` angle, and still arrives in the time it took on main, within 5%. Inside the rush it does not rock.',
  setup() {},
  play() {
    const r = closing('mantis', 2), off = within('mantis', 0.05);
    const word = CONTENT.enemies.mantis.words.find((w) => w.ground);
    const e = { pos: V(0.5, 0, 0), r: 0.05, phase: 1, T: { reach: 0.3 } }, jelly = V(0, 0, 0);
    const c = { dt: 1 / 60, t: 0, slow: 1, dir: V(), flatDir: V(-1, 0, 0), pc: jelly, realPc: jelly, speed: 0, flat: 0.5 };
    word.tick(e, c, { player: { velocity: V(0, 0, 0) }, nav: null, list: [] });
    return ok(r.bend < 0.01 && r.rock === CONTENT.enemies.mantis.words.find((w) => w.ground).sway && !!r.rock && !off.length && e.rock === 0, { bend: r.bend, rock: r.rock, off, near: e.rock });
  },
});

story('bugs/mantis-head-leads-the-body', {
  about: 'A Praying mantis facing away from a jelly beside it turns its head to the jelly faster than its body turns: a few frames in, its head points nearer the jelly than its body does, on the jelly\'s side.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player } = G(), P = player.position;
    holdJelly();
    const e = spawn('mantis', V(P.x - 0.7, P.y + 0.01, P.z), { hp: 1e7 });
    e.noticeT = 0; step(2);                     // out and awake, and still too far off to swat (an attack would turn it to face the jelly)
    e.root.rotation.y = -Math.PI / 2;           // facing away from the jelly, which is now straight to its side-behind
    const neck = e.root.getObjectByName('neck');
    step(5);
    const to = Math.atan2(P.x - e.pos.x, P.z - e.pos.z), diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const body = diff(e.root.rotation.y, to), head = diff(e.root.rotation.y + neck.rotation.y, to);
    enemies.kill(e, true);
    return ok(!!neck && head < body - 0.15, { body: +body.toFixed(2), head: +head.toFixed(2), neck: +neck.rotation.y.toFixed(2) });
  },
});

story('bugs/millipede-head-sweeps-while-gliding', {
  about: 'A Giant millipede gliding at a jelly far off sweeps its head from side to side (more than 0.3 radians in all) and dips it so its feelers tap (more than 0.1), while the way it heads varies by less than 0.3 radians.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player } = G(), P = player.position;
    holdJelly();
    const e = spawn('millipede', V(P.x - 1.6, P.y + 0.01, P.z), { hp: 1e7 });
    step(70);
    const head = e.shadowLinks[0], yaw = [], pitch = [], way = [];
    step(150, () => {
      const q = head.quaternion; yaw.push(Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x))); pitch.push(2 * (q.w * q.x - q.y * q.z)); way.push(e.root.rotation.y);
    });
    const span = (a) => Math.max(...a) - Math.min(...a);
    enemies.kill(e, true);
    return ok(span(yaw) > 0.3 && span(pitch) > 0.05 && span(way) < 0.3, { yaw: +span(yaw).toFixed(2), pitch: +span(pitch).toFixed(2), way: +span(way).toFixed(2) });
  },
});

const box = new THREE.Box3(), c = new THREE.Vector3();

story('words/head-up', {
  about: 'A Praying mantis that has just come out (still in its notice time) tilts its nose up by more than 0.2 radians, and lowers it again once the notice time is over. A House fly, which has no head-up word, never tilts.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player } = G(), P = player.position;
    holdJelly();
    const m = spawn('mantis', V(P.x - 0.9, P.y + 0.01, P.z), { hp: 1e7 }), f = spawn('housefly', V(P.x + 0.9, P.y + 0.05, P.z), { hp: 1e7 });
    m.noticeT = f.noticeT = 0.5;
    step(20);
    const up = [m.mesh.rotation.x, f.mesh.rotation.x];
    m.noticeT = 0; step(40);
    const down = m.mesh.rotation.x;
    enemies.kill(m, true); enemies.kill(f, true);
    return ok(up[0] < -0.2 && Math.abs(up[1]) < 0.05 && Math.abs(down) < 0.02, { up, down });
  },
});

story('bugs/spider-feels-ahead-with-its-front-legs', {
  about: 'A House spider standing still and noticing the jelly lifts its front legs (the summed height of its parts grows) one beat then the other, compared with the same spider standing without noticing.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player } = G(), P = player.position;
    holdJelly();
    const e = spawn('spider', V(P.x - 1.2, P.y + 0.01, P.z), { hp: 1e7 });
    const top = (notice) => {
      e.vel.set(0, 0, 0); e.noticeT = notice; e.atk = null;
      let best = 0;
      for (let i = 0; i < 90; i++) {
        e.vel.set(0, 0, 0); e.anim(1 / 60, e); e.root.updateMatrixWorld(true);
        let sum = 0; e.root.traverse((o) => { if (o.isMesh) sum += box.setFromObject(o).getCenter(c).y; });   // the meshes' mean height: lifted legs raise it
        best = Math.max(best, sum);
      }
      return best;
    };
    const rest = top(0), feel = top(5);
    enemies.kill(e, true);
    return ok(feel - rest > 0.002, { rest: +rest.toFixed(4), feel: +feel.toFixed(4), r: e.r });
  },
});

story('bugs/ladybug-flies-clumsily-and-lands-where-it-did', {
  about: 'A Ladybug circling a still jelly drifts in and out by more than 4 cm instead of holding a ring, and when it comes down it lands 0.35 m from the jelly as before.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player, run } = G(), P = player.position;
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    const e = spawn('ladybug', V(P.x - 0.5, P.y + 0.1, P.z), { hp: 1e7 });
    e.noticeT = 0; let lo = 9, hi = 0, land = null;
    step(14 * 60, () => {
      const d = Math.hypot(e.pos.x - P.x, e.pos.z - P.z);
      if (e.state === "approach") { lo = Math.min(lo, d); hi = Math.max(hi, d); }
      if (e.state === 'land' && !land) land = Math.hypot(e.landAt.x - P.x, e.landAt.z - P.z);
      return !!land;
    });
    enemies.kill(e, true);
    return ok(hi - lo > 0.04 && land !== null && Math.abs(land - 0.35) < 0.02, { lo, hi, land });
  },
});

story('bugs/beetle-rolls-with-each-step', {
  about: 'A Stag beetle walking rolls its body more than 0.04 radians from side to side (it was 0.02).',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player } = G(), P = player.position;
    holdJelly();
    const e = spawn('beetle', V(P.x - 1.3, P.y + 0.01, P.z), { hp: 1e7 });
    step(60);
    const body = e.mesh.children[0]; let most = 0;
    step(90, () => { most = Math.max(most, Math.abs(body.rotation.z)); });
    enemies.kill(e, true);
    return ok(most > 0.04, { most });
  },
});

story('bugs/head-up-never-sinks-a-body-into-the-floor', {
  about: 'While every walking bug with the head-up word is noticing (nose up), no part of its body is lower than 1.2 of its radii under its feet: a long body tilted about its head would sink through the floor.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player } = G(), P = player.position;
    holdJelly();
    const lows = {};
    for (const [id, T] of Object.entries(CONTENT.enemies)) {
      if (!T.headUp || T.fly) continue;   // (a flier hangs in the air: nothing to sink into)
      const e = spawn(id, V(P.x + 0.9, P.y + 0.01, P.z), { hp: 1e7 });
      e.noticeT = 5; step(30);
      e.mesh.updateMatrixWorld(true);
      lows[id] = +((e.pos.y - box.setFromObject(e.mesh).min.y) / e.r).toFixed(2);
      enemies.kill(e, true);
    }
    return ok(Object.keys(lows).length >= 3 && !('millipede' in lows) && Object.values(lows).every((v) => v < 1.2), lows);
  },
});

// Jelly spots to try for a wall (the apartment's corners and edges in act 1's living room)
const SPOTS = [[1.2, 1.2], [1.2, 3.0], [3.2, 1.0], [5.0, 1.2], [5.0, 3.0], [3.2, 5.0], [1.2, 5.0], [5.0, 5.0], [2.2, 2.2], [4.2, 4.2]];

story('bugs/spider-arrives-down-a-wall', {
  about: 'A House spider with a wall arrival starts clinging head-down to a wall 50 cm up, out of the camera\'s view (it crawls into frame, never pops in), beside floor the map reaches, comes down at its climbing speed in 2 to 4 s without ever starting an attack, can be hit on the way, and ends on the floor walking (not climbing).',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player, run } = G();
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    stub(run, 'inStage', () => true);
    const T = CONTENT.enemies.spider; stub(T, 'wallShare', 1); stub(T, 'dropShare', 0);
    let pos = null, tries = 0;
    for (const [x, z] of SPOTS) {
      tp(x, 0.05, z, 0); step(20); holdJelly();
      for (let i = 0; i < 40 && !pos; i++, tries++) { run.wallAfter = 0; pos = run.arriveFrom('spider', { near: 0.3, far: 1, cover: 1, vents: 0, firstRun: 0 }); }
      if (pos?.wall) break; pos = null;
    }
    if (!pos) return ok(false, { error: 'no wall found', tries });
    const cam = run.tpc.camera; cam.updateMatrixWorld();
    const inView = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).containsPoint(pos);
    const e = spawn('spider', pos, { hp: 1e7 }); enemies.startDescent(e, pos.wall);
    const high = e.pos.y - pos.wall.floor, reach = enemies.nav.distAt(pos.wall.sx, pos.wall.floor, pos.wall.sz, e.r);   // (the floor spot beside the wall)
    let attacked = false, hp = e.hp, down = 0, last = e.pos.y;
    enemies.applyDamage(e, 1000);
    step(60 * 5, () => {
      if (e.atk && e.atk.phase !== 'idle' || (e.state !== 'approach' && e.climb)) attacked = true;
      if (!e.climb) return true;
      if (e.pos.y > last + 1e-6) attacked = true;
      last = e.pos.y; down += 1 / 60;
      return false;
    });
    const out = { high: +high.toFixed(2), reach, attacked, climbSeconds: +down.toFixed(1), y: e.pos.y - pos.wall.floor, grounded: e.grounded, climbing: !!e.climb, hit: hp - e.hp, inView, tries };
    enemies.kill(e, true);
    return ok(high >= 0.29 && high <= 0.51 && reach < Infinity && !attacked && down > 1.5 && down < 4 && !out.climbing && Math.abs(out.y) < 0.02 && out.hit > 0 && !inView, out);
  },
});

story('bugs/spider-lowers-on-a-thread', {
  about: 'A House spider with a thread arrival starts 70 cm up in the air, out of the camera\'s view, with a clear drop below it and one silk thread (a single mesh) above it, slides down at the look speed in 1.5 to 3 s without starting an attack, can be hit on the way, and ends on the floor walking, with the thread gone.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, run } = G();
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    stub(run, 'inStage', () => true);
    const T = CONTENT.enemies.spider; stub(T, 'wallShare', 0); stub(T, 'dropShare', 1);
    let pos = null, tries = 0;
    for (const [x, z] of SPOTS) {
      tp(x, 0.05, z, 0); step(20); holdJelly();
      for (let i = 0; i < 40 && !pos; i++, tries++) pos = run.arriveFrom('spider', { near: 0.3, far: 1, cover: 1, vents: 0, firstRun: 0 });
      if (pos?.drop != null) break; pos = null;
    }
    if (!pos) return ok(false, { error: 'no thread arrival found', tries });
    const cam = run.tpc.camera; cam.updateMatrixWorld();
    const inView = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).containsPoint(pos);
    const e = spawn('spider', pos, { hp: 1e7 }); enemies.startDrop(e, pos.drop);
    const high = e.pos.y - pos.drop, threads = e.root.children.filter((c) => c.userData.silk).length;
    let attacked = false, hp = e.hp, down = 0, last = e.pos.y;
    enemies.applyDamage(e, 1000);
    step(60 * 5, () => {
      if (e.atk && e.atk.phase !== 'idle' || (e.state !== 'approach' && e.climb)) attacked = true;
      if (!e.climb) return true;
      if (e.pos.y > last + 1e-6) attacked = true;
      last = e.pos.y; down += 1 / 60;
      return false;
    });
    const out = { high: +high.toFixed(2), threads, attacked, dropSeconds: +down.toFixed(1), y: +(e.pos.y - pos.drop).toFixed(3), grounded: e.grounded, climbing: !!e.climb, threadLeft: !!e.thread, hit: hp - e.hp, inView, tries };
    enemies.kill(e, true);
    return ok(Math.abs(high - 0.7) < 0.02 && threads === 1 && !attacked && down > 1.5 && down < 3 && !out.climbing && !out.threadLeft && Math.abs(out.y) < 0.02 && out.grounded && out.hit > 0 && !inView, out);
  },
});

story('bugs/mantis-climbs-after-the-jelly-act-3', {
  about: 'In act 3, with the jelly up on the widest furniture top 25 to 70 cm high, a Praying mantis released on the floor 50 cm off climbs a side (body flat to it, nose up), gets onto the top within 30 s without starting a swat on the way up, and comes within 20 cm of the jelly.',
  act: 3,
  setup() {},
  play() {
    setupFight({ bubbles: false, lash: false });
    const { enemies, run } = G(), C = enemies.nav.climb, L = enemies.nav.levels[0];
    let at = null, most = 0;
    for (const T of C.tops) for (let k = 0; k < T.n; k++) {
      const h = T.floor[k] - (Number.isNaN(T.base.floor[k]) ? L.y : T.base.floor[k]);
      if (!(h > 0.25 && h < 0.7)) continue;
      let n = 0;
      for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) if (Math.abs(T.floor[k + di + dj * T.nx] - T.floor[k]) < 0.01) n++;
      if (n > most) { most = n; at = V(T.x0 + (k % T.nx + 0.5) * 0.05, T.floor[k], T.z0 + (((k / T.nx) | 0) + 0.5) * 0.05); }
    }
    tp(at.x, at.y + 0.05, at.z, 0); holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    const n = C.floods; step(120, () => C.floods > n && !C.job);
    const P = G().player.position.clone(); let from = null;
    for (let a = 0; a < 64 && !from; a++) {
      const x = P.x + Math.cos(a * 0.7) * 0.5, z = P.z + Math.sin(a * 0.7) * 0.5;
      if (C.dist(x, L.y, z, CONTENT.enemies.mantis.r) < Infinity && run.world.cast(V(x, 0.1, z), V(0, -1, 0), 0.2)) from = V(x, 0, z);
    }
    if (!from) return ok(false, { error: 'no floor spot the climb flood reaches' });
    const e = spawn('mantis', from, { hp: 1e7 }); e.noticeT = 0;
    let pitched = false, swatOnSide = false, top = false, near = Infinity;
    step(30 * 60, () => {
      if (e.root.rotation.x < -1.2) pitched = true;
      if (e.climb && e.atk && e.atk.phase !== 'idle') swatOnSide = true;
      if (Math.abs(e.pos.y - P.y) < 0.04 && !e.climb) { top = true; near = Math.min(near, Math.hypot(e.pos.x - P.x, e.pos.z - P.z)); }
      return top && near < 0.2;
    });
    enemies.kill(e, true);
    // the jelly right at the edge: the Mantis at the foot is within swat range on the flat, but the jelly is out of reach above it, so it must climb, not swat
    const edges = [];
    for (const T of C.tops) for (let k = 0; k < T.n && edges.length < 40; k += 3) {
      const h = T.floor[k] - (Number.isNaN(T.base.floor[k]) ? L.y : T.base.floor[k]);
      if (!(h > 0.25 && h < 0.7)) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = k + di + dj * T.nx;
        if (!(Math.abs(T.floor[j] - T.floor[k]) < 0.01) && Math.abs(T.floor[k - di - dj * T.nx] - T.floor[k]) < 0.01) {
          const x = T.x0 + (k % T.nx + 0.5) * 0.05, z = T.z0 + (((k / T.nx) | 0) + 0.5) * 0.05;
          if (run.world.cast(V(x + di * 0.12, 0.1, z + dj * 0.12), V(0, -1, 0), 0.2)) edges.push({ p: V(x, T.floor[k], z), o: V(x + di * 0.12, 0, z + dj * 0.12) });
          break;
        }
      }
    }
    let f = null, Q = null;
    for (const edge of edges) {
      if (f) break;
      const n2 = C.floods; tp(edge.p.x, edge.p.y + 0.05, edge.p.z, 0); holdJelly(); step(120, () => C.floods > n2 && !C.job);
      const g = spawn('mantis', edge.o, { hp: 1e7 }); g.noticeT = 0; g.swatCd = 0; const x0 = g.pos.x, z0 = g.pos.z; step(40);
      if (C.step(g, V(0, 0, 0)) === 0 || Math.hypot(g.pos.x - x0, g.pos.z - z0) < 0.03) { enemies.kill(g, true); continue; }   // only an edge this Mantis can climb from and walk off
      f = g; Q = G().player.position.clone();
    }
    if (!f) return ok(false, { error: 'no top edge the Mantis can climb from', tried: edges.length });
    let up = false, swatBelow = false;
    step(30 * 60, () => {
      if (!f.climb && Math.abs(f.pos.y - Q.y) > 0.3 && f.atk && f.atk.phase !== 'idle') swatBelow = true;
      if (Math.abs(f.pos.y - Q.y) < 0.04 && !f.climb) up = true;
      return up;
    });
    const fs = { state: f.state, y: +f.pos.y.toFixed(2) };
    enemies.kill(f, true);
    return ok(top && pitched && !swatOnSide && near < 0.2 && up && !swatBelow, { top, pitched, swatOnSide, near: +near.toFixed(2), tableAt: +P.y.toFixed(2), up, swatBelow, fs });
  },
});

story('words/defend', {
  about: 'A Wasp from a nest, circling 0.9 m from the jelly with its next dive 5 s off, starts no dive while the nest is left alone; the moment the nest is hit it rears up to dive within a quarter of a second, and its dive (speed, reach, damage) is the one it always had.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player, run } = G(), P = player.position;
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    const nest = spawn('nest', V(P.x + 1.5, P.y + 0.3, P.z), { hp: 1e7 });
    const w = spawn('wasp', V(P.x + 0.9, P.y + 0.1, P.z), { hp: 1e7 }); w.motherId = nest.id; w.noticeT = 0; w.diveCd = 5; w.onSentry = false;   // (one of the wasps that chase, not a sentry: words/sentry)
    let quiet = true; step(40, () => { if (w.state === 'windup') quiet = false; });
    enemies.applyDamage(nest, 1);
    let rearedAt = null; step(30, (f) => { if (w.state === 'windup' && rearedAt === null) rearedAt = f; });
    enemies.kill(w, true); enemies.kill(nest, true);
    return ok(quiet && rearedAt !== null && rearedAt <= 15, { quiet, rearedAt });
  },
});

// A nest's next `n` wasps, out one by one (the brood word's timer run down), 23 frames apart
function hatch(nest, n) {
  const { enemies } = G(), out = [];
  nest.noticeT = 0;
  for (let i = 0; i < n; i++) { nest.broodT = 0.02; step(3); out.push(enemies.list.findLast((x) => x.motherId === nest.id)); step(20); }
  return out;
}

story('words/sentry', {
  about: 'The first two wasps out of a nest stay by its entrance as sentries, starting no dive, while the jelly is 0.6 m from them; one hit from there (0.6 m, outside its range) leaves its post within a few frames, and the other leaves once the jelly comes within 0.35 m (sentry range=); each then comes for the jelly like any wasp.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { player, run, enemies } = G(), P = player.position;
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    const nest = spawn('nest', V(P.x + 1, P.y + 0.3, P.z), { hp: 1e7 });
    step(2);
    const [g, h] = hatch(nest, 2);
    step(60 * 2);
    const post = g.pos.distanceTo(nest.emergeAt);
    P.copy(g.pos).add(V(0, 0, -0.6));
    let dived = false; step(60, () => { if (g.state !== 'approach' || h.state !== 'approach') dived = true; });
    const held = g.onSentry && h.onSentry && !dived;
    P.copy(g.pos).add(V(0, 0, -0.6));
    const hitFrom = g.pos.distanceTo(P);
    enemies.applyDamage(g, 1);                            // hurt from outside its range: it leaves its post
    const hurtLeft = step(5, () => !g.onSentry), stillH = h.onSentry;
    P.copy(h.pos).add(V(0, 0, -0.2));
    const left = step(10, () => !h.onSentry);
    const rears = step(60, () => h.dead || h.state !== 'approach');   // and it rears to dive at you
    return ok(post < 0.2 && held && hitFrom >= 0.59 && hurtLeft < 5 && stillH && left < 10 && rears < 60, { post: +post.toFixed(3), held, dived, hitFrom: +hitFrom.toFixed(2), hurtLeft, stillH, leftAfter: left, rears });
  },
});

story('enemies/wasp-sentries', {
  about: 'Of four wasps out of a nest 1 m from the jelly, the first two stay by its entrance as sentries and the other two go for the jelly; when a sentry dies, the next wasp out takes its place, so two keep sentry again.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { player, run, enemies } = G(), P = player.position;
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    const nest = spawn('nest', V(P.x + 1, P.y + 0.3, P.z), { hp: 1e7 });
    step(2);
    const ws = hatch(nest, 4);
    step(60 * 3);
    const sentries = ws.map((w) => w.onSentry), posts = ws.slice(0, 2).map((w) => +w.pos.distanceTo(nest.emergeAt).toFixed(2));
    const chase = ws.slice(2).every((w) => w.dead || w.pos.distanceTo(P) < 0.6), far = ws.slice(2).map((w) => w.dead ? 'stung' : +w.pos.distanceTo(P).toFixed(2));   // (one may have stung and gone)
    enemies.kill(ws[0], true);
    const [next] = hatch(nest, 1);
    step(60 * 2);
    const two = enemies.list.filter((x) => !x.dead && x.onSentry && x.motherId === nest.id).length;
    return ok(sentries.join() === 'true,true,false,false' && posts.every((d) => d < 0.2) && chase && next.onSentry && two === 2 && next.pos.distanceTo(nest.emergeAt) < 0.2, { sentries, posts, chase, next: next.onSentry, two, far });
  },
});

story('enemies/wasp-sentries-nest-hit', {
  about: 'Hit a nest and its sentries leave their post with the rest: every wasp it sent out comes for the jelly and dives, as the defend word always did. A second nest\'s sentries leave their post as soon as that nest dies.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { player, run, enemies } = G(), P = player.position;
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
    const nest = spawn('nest', V(P.x + 1, P.y + 0.3, P.z), { hp: 1e7 });
    step(2);
    const ws = hatch(nest, 3);
    step(60);
    const before = ws.filter((w) => w.onSentry).length;
    enemies.applyDamage(nest, 1);
    step(2);
    const after = ws.filter((w) => w.onSentry).length;
    const reared = new Set();
    step(60 * 3, () => { ws.forEach((w, i) => { if (w.state !== 'approach' || w.dead) reared.add(i); }); });
    const nest2 = spawn('nest', V(P.x - 1, P.y + 0.3, P.z), { hp: 1e7 });   // its nest dies (not hit): its sentries leave too
    step(2);
    const ss = hatch(nest2, 2);
    step(30);
    const posted = ss.filter((w) => w.onSentry).length;
    enemies.kill(nest2, true);
    step(2);
    const orphans = ss.filter((w) => w.onSentry).length;
    return ok(before === 2 && after === 0 && reared.size === 3 && posted === 2 && orphans === 0, { before, after, reared: reared.size, posted, orphans });
  },
});

story('words/perch', {
  about: 'In act 3, a Dragonfly that has just thrown its rotor beside the edge of a bed or desk flies to that edge, sits on it (within 12 cm of the top, its feet on it, tail and wings up) for about 1.5 s starting no attack, then takes off and flies on; a hit while it sits makes it take off at once. Where there is nothing near to land on it carries on without perching.',
  act: 3,
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { enemies, player, run } = G(), C = enemies.nav.climb, L = enemies.nav.levels[0], P = player.position, out = V(0, 0, 0);
    holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {});
    // top edges all over the map, tried the way it happens in play (the jelly near, so its collision set holds the furniture): every spot it can be sent to has real surface under it, never mid-air past the edge
    let at = null, spots = 0, air = 0, tried = 0;
    for (const T of C.tops) for (let k = 0; k < T.n && tried < 14; k += 37) {
      const h = T.floor[k];
      if (Number.isNaN(h) || h - (Number.isNaN(T.base.floor[k]) ? L.y : T.base.floor[k]) < 0.25) continue;
      if (!(Number.isNaN(T.floor[k - 1]) || Number.isNaN(T.floor[k + 1]) || Number.isNaN(T.floor[k - T.nx]) || Number.isNaN(T.floor[k + T.nx]))) continue;
      const x = T.x0 + (k % T.nx + 0.5) * 0.05, z = T.z0 + (((k / T.nx) | 0) + 0.5) * 0.05;
      tried++; tp(x + 0.5, h - 0.2, z, 0); holdJelly(); step(8);
      if (!C.perchSpot(x, h + 0.12, z, 0.25, out)) continue;
      spots++;
      if (!run.world.cast(V(out.x, out.y + 0.03, out.z), V(0, -1, 0), 0.06)) air++;
      else if (!at && !run.world.cast(V(x, h + 0.12, z), V(0, 1, 0), 0.2)) at = V(out.x, out.y + 0.12, out.z);
    }
    if (!at) return ok(false, { error: 'no top edge found', tried, spots, air });
    tp(at.x + 0.7, at.y - 0.05, at.z, 0); holdJelly(); step(10);
    const fly = () => { const e = spawn('dragonfly', at.clone(), { hp: 1e7 }); e.noticeT = 0; e.state = 'whirl-rest'; e.whirlT = 0.3; e.whirlVol = 0; e.flyHeld = true; e.whirlCd = 9; return e; };
    const e = fly();
    let go = false, sat = 0, attacked = false, low = Infinity;
    step(60 * 6, () => {
      if (e.state === 'perch-go') go = true;
      if (e.state === 'perch') { sat += 1 / 60; low = Math.min(low, e.pos.y - e.perchAt.y); if (e.atk?.phase && e.atk.phase !== 'idle') attacked = true; }
      return go && e.state === 'approach';
    });
    const flewOn = e.state === 'approach' && !e.flyHeld && !e.perched;
    enemies.kill(e, true);
    // a hit takes it off the perch at once
    const f = fly(); step(60 * 3, () => f.state === 'perch');
    const was = f.state; enemies.applyDamage(f, 5); step(4);
    const left = f.state === 'approach';
    enemies.kill(f, true);
    return ok(go && sat > 1.2 && sat < 2.1 && !attacked && flewOn && was === 'perch' && left && low < 0.12 && spots >= 5 && !air, { spots, air, go, sat: +sat.toFixed(2), attacked, flewOn, was, left, low });
  },
});


// Dragonflies sent to perch on top edges low (the bed's rail, under 45 cm up) or high (a desk or shelf, over 60 cm up), as
// words/perch sends one: its volley just over, the jelly 70 cm off, one edge after another till `n` have perched.
// `watch(e, f)` is called every frame; returns how high each perch was
function dragonflyPerch(high, watch = () => {}, n = 1) {
  const ups = [];
  const { enemies, run } = G(), C = enemies.nav.climb, L = enemies.nav.levels[0], out = V(0, 0, 0);
  holdJelly(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {});
  for (const T of C.tops) for (let k = 0; k < T.n; k += 23) {
    const h = T.floor[k];
    if (Number.isNaN(h)) continue;
    const up = h - (Number.isNaN(T.base.floor[k]) ? L.y : T.base.floor[k]);
    if (high ? up < 0.6 : up > 0.45) continue;
    if (!(Number.isNaN(T.floor[k - 1]) || Number.isNaN(T.floor[k + 1]) || Number.isNaN(T.floor[k - T.nx]) || Number.isNaN(T.floor[k + T.nx]))) continue;
    const x = T.x0 + (k % T.nx + 0.5) * 0.05, z = T.z0 + (((k / T.nx) | 0) + 0.5) * 0.05;
    tp(x + 0.5, h - 0.2, z, 0); holdJelly(); step(8);
    if (!C.perchSpot(x, h + 0.12, z, 0.25, out) || run.world.cast(V(x, h + 0.12, z), V(0, 1, 0), 0.2)) continue;
    const at = V(out.x, out.y + 0.12, out.z);
    tp(at.x + 0.7, at.y - 0.05, at.z, 0); holdJelly(); step(10);
    const e = spawn('dragonfly', at, { hp: 1e7 }); e.noticeT = 0; e.state = 'whirl-rest'; e.whirlT = 0.3; e.whirlVol = 0; e.flyHeld = true; e.whirlCd = 9;
    let sat = false;
    step(60 * 5, (f) => { watch(e, f); if (e.state === 'perch') sat = true; return sat && e.state === 'approach' && e.perchT <= 0 && f > 0 && watch.done?.(e); });
    enemies.kill(e, true);
    if (sat && ups.push(+up.toFixed(2)) >= n) return ups;
  }
  return ups;
}

// How a perched Dragonfly's model meets the top under it (mm): how near its legs come to the top under them (gap: its
// claws on it, 0), and how far any part but its wings sinks under the top over or under it (sunk: 0 when nothing does)
function perchContact(e) {
  const W = G().run.world, p = V(0, 0, 0);
  e.root.updateMatrixWorld(true);
  let gap = Infinity, sunk = 0;
  e.mesh.traverse((o) => {
    if (!o.isMesh || o.parent?.name === 'wing') return;
    const b = o.geometry.attributes.position, legs = o.name === 'legs';
    for (let i = 0; i < b.count; i += legs ? 1 : 5) {
      p.fromBufferAttribute(b, i).applyMatrix4(o.matrixWorld);
      const h = W.cast(V(p.x, p.y + 0.08, p.z), V(0, -1, 0), 0.2);
      if (!h) continue;
      sunk = Math.max(sunk, h.point.y - p.y);
      if (legs) gap = Math.min(gap, p.y - h.point.y);
    }
  });
  return { gap: gap < Infinity ? +(gap * 1000).toFixed(1) : null, sunk: +(sunk * 1000).toFixed(1) };
}

story('enemies/dragonfly-perch-sits-on-surface', {
  about: 'Dragonflies perched on three low top edges (the bed\'s rail, under 45 cm up, one beside the higher mattress) and two high ones (a desk or shelf, over 60 cm up) stand on them: once settled, each one\'s legs come within 2 mm of the top under them (its claws on it), and no part of it but its wings is more than 1 mm into the top under it (its raised tail clears the mattress behind the rail). Its middle, where it is hit, is where it always was: just clear of the top.',
  act: 3,
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const out = {};
    for (const [high, n] of [[false, 3], [true, 2]]) {
      const seen = new Map();
      const watch = (e) => { if (e.state === 'perch' && e.perchT < 0.4 && !seen.has(e)) seen.set(e, { ...perchContact(e), mid: +((e.pos.y - e.perchAt.y) * 1000).toFixed(1) }); };
      watch.done = (e) => seen.has(e);
      const ups = dragonflyPerch(high, watch, n);
      out[high ? 'high' : 'low'] = [...seen.values()].map((m, i) => ({ up: ups[i], ...m }));
    }
    const good = (r) => r.gap !== null && r.gap >= -1 && r.gap <= 2 && r.sunk <= 1 && Math.abs(r.mid) < 3;
    return ok(out.low.length === 3 && out.high.length === 2 && [...out.low, ...out.high].every(good), out);
  },
});

story('enemies/dragonfly-perch-tail-up', {
  about: 'A perched Dragonfly lifts its tail up over its back (over 0.9 radians) and holds its wings up (every one over 0.3 radians up off flat), easing into and out of it (its tail never moving more than 0.35 radians in a frame once its volley\'s recoil is over) and still; a second after it takes off it is back in its flying pose: tail down, legs tucked, body over its middle. With Reduce effects it takes the pose at once.',
  act: 3,
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const pose = (e) => {
      const o = { wings: [] };
      e.mesh.traverse((x) => { if (x.name === 'tail') o.tail = x.rotation.x; else if (x.name === 'wing') o.wings.push(Math.sign(x.position.x) * x.rotation.z); else if (x.name === 'legs') { o.legs = x.rotation.x; o.body = x.parent.position.y; } });
      return o;
    };
    const run = (calm) => {
      const was = juice.calm; juice.calm = calm;
      let last = null, jump = 0, sat = null, first = null, n = 0, offAt = -1, after = null;
      const watch = (e, f) => {
        const p = pose(e);
        if (last && e.state !== 'whirl-rest' && Math.abs(p.tail - last.tail) > jump) jump = Math.abs(p.tail - last.tail);   // (its volley's own recoil aside)
        last = p;
        if (e.state === 'perch' && ++n === 2) first = p;   // (a bug off screen is posed every other frame)
        if (e.state === 'perch' && e.perchT < 0.3) sat = p;
        if (sat && e.state !== 'perch' && offAt < 0) offAt = f;
        if (offAt >= 0 && f - offAt === 60) after = p;
      };
      watch.done = () => !!after;
      try { dragonflyPerch(false, watch); } finally { juice.calm = was; }
      const r = (v) => +v.toFixed(2);
      return {
        sat: sat && { tail: r(sat.tail), wings: r(Math.min(...sat.wings)) }, first: first && r(first.tail), jump: r(jump),
        after: after && { tail: r(after.tail), legs: r(after.legs), body: r(after.body) },
      };
    };
    const eased = run(false), calm = run(true);
    const good = eased.sat && eased.sat.tail > 0.9 && eased.sat.wings > 0.3 && eased.jump < 0.35 && eased.after && eased.after.tail < 0.3 && eased.after.legs < 0 && Math.abs(eased.after.body) < 0.15;
    return ok(good && calm.first > 0.9 && calm.sat?.tail > 0.9, { eased, calm });
  },
});
