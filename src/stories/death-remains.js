import { juice } from '../juice.js';
import { bus } from '../events.js';
import { G, fresh, near, ok, phone, prebuilt, record, setupFight, spawn, step, story, stub, tp } from './kit.js';

const setup = () => {
  setupFight({ bubbles: false, lash: false });
  // Fragment directions depend on the running count of parts, including earlier stories' kills.
  stub(G().fx.deaths, '_serial', 0);
  step(120);
};
const kill = (type, offset = 0.24) => {
  const e = spawn(type, near(offset, 0, 0), { still: true });
  step(1);
  bus.emit('damage_taken', { targetId: e.id, amount: 10000, source: 'story' });
  return e;
};

story('words/death-motion', {
  about: 'Death motions are content words. A killed roach crumples and skids as harmless scenery while its reward, target removal and death position resolve immediately.',
  setup,
  play() {
    const { enemies, fx, run } = G(), events = record('enemy_killed'), kills = run.kills;
    const e = kill('roach'), c = fx.deaths.list.at(-1), at = e.pos.clone(), start = c.root.position.clone();
    const immediate = e.dead && !enemies.byId.has(e.id) && run.kills === kills + 1 && events.length === 1;
    step(18);
    const crumple = c.mesh.scale.y < c.mesh.scale.x * 0.6, skid = c.root.position.distanceTo(start) > 0.01;
    enemies.kill(e);
    return ok(immediate && crumple && skid && e.pos.equals(at) && events.length === 1, { immediate, crumple, skid, fixedDeathPosition: e.pos.equals(at) });
  },
});

story('deaths/ant-crumples', {
  about: 'An ant crumples where it falls, its six legs folding out flat.',
  setup,
  play() {
    const { enemies, fx } = G();
    const e = spawn('ants', near(0.3, 0, 0), { still: true });
    step(30); enemies.kill(e);
    const c = fx.deaths.list.at(-1);
    step(18);
    const folded = c.style === 'crumple' && c.parts.length === 6 && c.parts.every((p) => Math.abs(p.mesh.rotation.z - p.rotation.z) > 0.5);
    return ok(folded, { style: c.style, parts: c.parts.length });
  },
});

story('deaths/flyers-fall-and-shells-separate', {
  about: 'Every flyer spins and descends. Armored bugs detach their original recognizable shell geometry, including the ladybug spots, without changing materials.',
  setup,
  play() {
    const { enemies, fx } = G(), flyers = {}, shells = {};
    for (const type of ['mosquito', 'lanternfly', 'housefly', 'dragonfly', 'wasp']) {
      const e = spawn(type, near(0.3, 0, 0.25), { still: true }); step(1); enemies.kill(e);
      const c = fx.deaths.list.at(-1), y = c.root.position.y; step(12);
      flyers[type] = c.root.position.y < y && Math.abs(c.root.rotation.y - c.yaw) > 0.5;
    }
    for (const type of ['ladybug', 'millipede', 'beetle']) {
      const e = spawn(type, near(0.3, 0, 0), { still: true }); step(1);
      const piece = e.deathParts[0], materials = []; piece.traverse(o => { if (o.isMesh) materials.push(o.material); });
      enemies.kill(e); const c = fx.deaths.list.at(-1); step(15);
      const current = []; piece.traverse(o => { if (o.isMesh) current.push(o.material); });
      shells[type] = c.fragment.mesh === piece && piece.parent === fx.scene && piece.position.distanceTo(c.fragment.origin) > 0.01 && materials.every((m, i) => current[i] === m);
    }
    return ok(Object.values(flyers).every(Boolean) && Object.values(shells).every(Boolean), { flyers, shells });
  },
});

story('deaths/mosquito-dies-small', {
  about: 'A killed mosquito falls at the size it was drawn while alive (look.css --mosquito-size), not its full radius: its body never grows as it dies.',
  setup,
  play() {
    const { enemies, fx } = G();
    const e = spawn('mosquito', near(0.3, 0, 0.25), { still: true });
    step(30);
    const alive = e.mesh.scale.x;
    enemies.kill(e);
    const c = fx.deaths.list.at(-1);
    let biggest = 0;
    const mesh = c.mesh;
    for (let i = 0; i < 90 && c.mesh === mesh; i++) { biggest = Math.max(biggest, mesh.scale.x, mesh.scale.y, mesh.scale.z); step(1); }
    return ok(alive < e.r * 0.6 && biggest <= alive * 1.25, { alive: +alive.toFixed(4), biggestWhileDying: +biggest.toFixed(4), r: e.r });
  },
});

story('deaths/cleanup-floor-and-reduced-effects', {
  about: 'Bodies stay above their actual floor, expire, clear on restart, respect Reduce Effects, and never appear for silent removal.',
  setup,
  play() {
    const { enemies, fx, run, THREE } = G(), calm = juice.calm;
    try {
      const e = kill('mosquito'), c = fx.deaths.list.at(-1);
      let above = true;
      for (let i = 0; i < 55; i++) {
        step(1); c.root.updateMatrixWorld(true);
        above &&= new THREE.Box3().setFromObject(c.root).min.y >= c.floor + 0.0009;
      }
      step(125); const expired = !c.root.parent && !fx.deaths.list.length;
      juice.calm = true; kill('roach'); const quiet = !fx.deaths.list.length;
      juice.calm = false;
      const silent = spawn('roach', near(0.3, 0, 0)); enemies.kill(silent, true);
      const noSilent = !fx.deaths.list.length;
      kill('ladybug'); const piece = fx.deaths.list.at(-1).fragment.mesh;
      run.start();
      return ok(e.dead && above && expired && quiet && noSilent && !piece.parent && !fx.deaths.list.length, { above, expired, quiet, noSilent, cleared: !piece.parent });
    } finally { juice.calm = calm; }
  },
});

story('deaths/crowd-cap-and-prepared-shaders', {
  about: 'Crowded kills retain at most twelve bodies, reuse prepared model materials, and release every body and shell after their grounded lifetime.',
  setup,
  play() {
    const { fx, GAME, APT, batcher } = G();
    prebuilt(['roach', 'ants', 'ladybug', 'beetle']);   // the bugs alive first (a load warms only its act's): their deaths then add nothing
    GAME.render(); const programs = APT.renderer.info.programs.length;
    for (let i = 0; i < 30; i++) kill(['roach', 'ants', 'ladybug', 'beetle'][i % 4], 0.24 + i % 4 * 0.08);
    const capped = fx.deaths.list.length === 12;
    batcher.sync(); GAME.render();
    const shaders = APT.renderer.info.programs.length - programs;
    const roots = fx.deaths.list.flatMap(c => [c.root, ...(c.fragment ? [c.fragment.mesh] : [])]);
    step(180); batcher.sync();
    return ok(capped && shaders === 0 && !fx.deaths.list.length && roots.every(r => !r.parent && !batcher.roots.has(r)), { capped, shaders, remaining: fx.deaths.list.length });
  },
});

story('deaths/burning-keeps-ash-treatment', {
  about: 'A burning bug keeps its original ash corpse and never also plays an ordinary body or shell death.',
  setup,
  play() {
    const { run, enemies, fx } = G(), e = spawn('ladybug', near(0.3, 0, 0), { still: true }); step(1);
    run.bubbles.ignite(e, 10, { burn: 1, burnTime: 3 });
    enemies.kill(e); run.bubbles.effects(1 / 60, run.S);
    const ash = fx.fireCorpses.some(c => c.root === e.root);
    return ok(ash && !fx.deaths.list.length && e.deathParts[0].parent !== fx.scene, { ash, ordinary: fx.deaths.list.length });
  },
});

story('deaths/proxy-removal-keeps-position-getter', {
  about: 'Boss transitions can silently remove target proxies with a read-only position; ordinary bug death poses never take ownership of that position.',
  setup,
  play() {
    const { enemies, fx } = G(), position = near(0.3, 0, 0), proxy = enemies.addProxy({ position, r: 0.05 });
    enemies.kill(proxy, true);
    return ok(proxy.dead && proxy.pos === position && !enemies.byId.has(proxy.id) && !fx.deaths.list.length,
      { dead: proxy.dead, samePosition: proxy.pos === position, bodies: fx.deaths.list.length });
  },
});

phone('enemy-death-personalities', {
  about: 'Roach, ant, flyer and shell death motions remain visible on a phone with bounded bodies and unchanged reward timing.',
  setup,
  play() {
    const { fx, gfx, GAME, run } = G(), kills = run.kills;
    ['roach', 'ants', 'mosquito', 'ladybug'].forEach((type, i) => kill(type, 0.22 + i * 0.07));
    step(12); GAME.render();
    return ok(fx.deaths.list.length === 4 && run.kills === kills + 4, { bodies: fx.deaths.list.length, kills: run.kills - kills, tier: gfx.quality });
  },
});

story('deaths/multi-part-and-part-cap', {
  about: 'Exaggerated deaths detach multiple real bug parts, respect the global part cap, compile zero new shaders, and release every part back to ModelPool on expiry.',
  setup,
  play() {
    const { fx, GAME, APT, batcher } = G();
    prebuilt(['ladybug', 'beetle', 'millipede', 'ants', 'housefly', 'firefly']);
    GAME.render(); const programs = APT.renderer.info.programs.length;
    for (let i = 0; i < 16; i++) kill(['ladybug', 'beetle', 'millipede', 'ants', 'housefly', 'firefly'][i % 6], 0.24 + (i % 4) * 0.07);
    const activeParts = fx.deaths.detached.length;
    const multiPart = activeParts > fx.deaths.list.length;
    const withinCap = activeParts <= fx.deaths.maxParts;
    const parts = fx.deaths.detached.map((p) => p.mesh);
    batcher.sync(); GAME.render();
    const shaders = APT.renderer.info.programs.length - programs;
    step(180); batcher.sync();
    const cleaned = fx.deaths.list.length === 0 && fx.deaths.detached.length === 0 && parts.every((m) => !m.parent);
    return ok(multiPart && withinCap && shaders === 0 && cleaned, { activeParts, maxParts: fx.deaths.maxParts, shaders, cleaned });
  },
});

story('deaths/cause-of-death-treatments', {
  about: 'Lightning zap, stomp pancake, tentacle whip, wind wall-slam, and poison DoT kills each play their own distinct death treatment and clean up.',
  setup,
  play() {
    const { fx, THREE } = G();
    const hitKill = (type, extra) => {
      const e = spawn(type, near(0.28, 0, 0), { still: true }); step(1);
      bus.emit('damage_taken', { targetId: e.id, amount: 10000, ...extra });
      return e;
    };
    hitKill('roach', { source: 'lightning', feedback: { element: 'lightning' } });
    const zap = fx.deaths.list.at(-1)?.cause === 'zap';
    hitKill('ants', { source: 'stomp' });
    const pancake = fx.deaths.list.at(-1)?.cause === 'pancake';
    hitKill('beetle', { source: 'tentacle', feedback: { dir: new THREE.Vector3(1, 0, 0) } });
    const whip = fx.deaths.list.at(-1)?.cause === 'whip';
    hitKill('spider', { source: 'wind-collision', feedback: { element: 'wind', slam: true, dir: new THREE.Vector3(0, 0, 1) } });
    const wallSplat = fx.deaths.list.at(-1)?.cause === 'wall-splat';
    const meltsBefore = fx.acid.melts.length;
    hitKill('roach', { source: 'poison' });
    const poisonMelts = fx.acid.melts.length > meltsBefore;
    step(180);
    const cleaned = fx.deaths.list.length === 0 && fx.deaths.detached.length === 0 && fx.acid.melts.length === 0;
    return ok(zap && pancake && whip && wallSplat && poisonMelts && cleaned, { zap, pancake, whip, wallSplat, poisonMelts, cleaned });
  },
});

story('deaths/low-tier-and-calm-budgets', {
  about: 'Low graphics enforces tighter body and detached-part caps; Reduce Effects suppresses death bodies and detached parts completely.',
  setup,
  play() {
    const { fx } = G(), prevLow = fx.low, calm = juice.calm;
    try {
      fx.low = () => true;
      for (let i = 0; i < 16; i++) kill(['ladybug', 'beetle', 'millipede', 'ants'][i % 4], 0.24 + (i % 4) * 0.06);
      const lowBodies = fx.deaths.list.length <= fx.deaths.capLow;
      const lowParts = fx.deaths.detached.length <= fx.deaths.partCapLow;
      fx.deaths.clear();
      juice.calm = true;
      kill('ladybug');
      const calmQuiet = fx.deaths.list.length === 0 && fx.deaths.detached.length === 0;
      return ok(lowBodies && lowParts && calmQuiet, { bodies: fx.deaths.list.length, parts: fx.deaths.detached.length, lowBodies, lowParts, calmQuiet });
    } finally { fx.low = prevLow; juice.calm = calm; }
  },
});

story('deaths/never-disappear-midair', {
  about: 'Airborne dying bodies and detached parts stay full size while falling, hit the floor with a splatter, settle on the ground, and only expire after landing.',
  setup,
  play() {
    const { enemies, fx } = G();
    const e = spawn('mosquito', near(0.28, 0, 0.45), { still: true });
    step(1);
    const splatsBefore = fx.splats.filter((s) => s.alive).length;
    enemies.kill(e);
    const c = fx.deaths.list.at(-1);
    let neverShrankAirborne = true, sawLanded = false;
    for (let i = 0; i < 180 && c.active; i++) {
      step(1);
      if (!c.landed) neverShrankAirborne &&= c.mesh.scale.x >= c.r * 0.85;
      else sawLanded = true;
    }
    const splatted = fx.splats.filter((s) => s.alive).length > splatsBefore || c.splatted;
    step(90);
    const cleaned = fx.deaths.list.length === 0 && fx.deaths.detached.length === 0;
    return ok(neverShrankAirborne && sawLanded && splatted && cleaned, { neverShrankAirborne, sawLanded, splatted, cleaned });
  },
});

story('deaths/flyers-drop-to-the-floor-every-way-they-die', {
  about: 'A flyer killed half a metre up (an ordinary hit, a zap, or fire) leaves a body and parts that all fall with gravity and land; none hangs in the air.',
  setup,
  play() {
    const { enemies, fx, run } = G(), hung = [];
    const drop = (type, source) => {
      const e = spawn(type, near(0.3, 0, 0.5), { still: true }); step(1);
      bus.emit('damage_taken', { targetId: e.id, amount: 10000, source });
      return e;
    };
    for (const type of ['mosquito', 'lanternfly', 'housefly', 'dragonfly', 'wasp', 'ladybug']) {
      for (const source of ['story', 'zap']) {
        drop(type, source); step(75);    // 1.25 s: a half-metre fall takes well under a second
        for (const c of fx.deaths.list) if (!c.landed) hung.push(`${type}/${source} body`);
        for (const p of fx.deaths.detached) if (!p.landed) hung.push(`${type}/${source} part ${p.mode}`);
        fx.deaths.clear();
      }
    }
    const burning = spawn('mosquito', near(0.3, 0, 0.5), { still: true }); step(1);
    run.bubbles.ignite(burning, 10, { burn: 1, burnTime: 3 });
    enemies.kill(burning); run.bubbles.effects(1 / 60, run.S); step(50);
    const corpse = fx.fireCorpses.find(c => c.root === burning.root);
    const charred = !corpse || (corpse.y - corpse.floor > 0.2 && corpse.root.position.y < corpse.floor + 0.05);
    return ok(!hung.length && charred, { hung, corpse: corpse && { y: corpse.y, floor: corpse.floor, now: corpse.root.position.y } });
  },
});

// Watches every dead body and part until it goes: how high it was over the real floor or furniture top under it
// (World.castAll, every collider) when it went, and whether it ever shrank while still up in the air
function watchRemains() {
  const { fx, world, THREE } = G(), D = fx.deaths, DOWN = new THREE.Vector3(0, -1, 0), o = new THREE.Vector3(), w = new THREE.Vector3();
  const under = (p) => world.castAll(o.set(p.x, p.y + 0.01, p.z), DOWN, 4)?.point.y ?? null;
  const out = { bodies: 0, parts: 0, upInTheAir: [], shrankInTheAir: [] };
  const high = (what, at, lowest) => { const g = under(at); if (g != null && lowest - g > 0.02) out.upInTheAir.push(`${what} ${(lowest - g).toFixed(3)} m up`); };
  stub(D, 'free', function (c, f) {
    if (c?.active) { out.bodies++; c.root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(c.root); high(`${c.style}/${c.cause} body`, c.root.position, b.min.y); }
    return Object.getPrototypeOf(D).free.call(this, c, f);
  });
  stub(D, 'freePart', function (p) {
    if (p?.active && p.mesh) { out.parts++; const b = new THREE.Box3().setFromObject(p.mesh); high(`${p.mode} part`, p.mesh.getWorldPosition(w), b.min.y); }
    return Object.getPrototypeOf(D).freePart.call(this, p);
  });
  const look = () => {   // each frame: nothing still up in the air may have started to shrink
    for (const c of D.list) if (!c.landed && Math.max(c.mesh.scale.x, c.mesh.scale.y, c.mesh.scale.z) < c.r * 0.85) out.shrankInTheAir.push(`${c.style} body`);   // (squashed or smeared along one side is fine: shrinking is every side at once)
    for (const p of D.detached) if (!p.landed && p.mode !== 'husk' && p.mesh.scale.x < p.baseScale.x * 0.85 && p.mesh.scale.y < p.baseScale.y * 0.85) out.shrankInTheAir.push(`${p.mode} part`);
  };
  return { out, play(n) { for (let i = 0; i < n; i++) { step(1); look(); } } };
}

// a spot on a furniture top within a metre of the jelly whose edge is `edge` m along +x or -x, with the floor past it
function tableEdge(edge = 0.04) {
  const { world, player, THREE } = G(), DOWN = new THREE.Vector3(0, -1, 0), o = new THREE.Vector3(), P = player.position;
  for (let r = 0.3; r < 1.2; r += 0.05) for (let a = 0; a < Math.PI * 2; a += 0.2) {
    const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, top = world.castAll(o.set(x, 1.2, z), DOWN, 1.3)?.point.y;
    if (!(top > 0.2 && top < 0.9)) continue;
    for (const sx of [1, -1]) {
      const past = world.castAll(o.set(x + sx * (edge + 0.05), 1.2, z), DOWN, 1.3)?.point.y, on = world.castAll(o.set(x + sx * (edge - 0.01), 1.2, z), DOWN, 1.3)?.point.y;
      if (past < 0.03 && Math.abs(on - top) < 0.005) return { at: new THREE.Vector3(x, top, z), out: new THREE.Vector3(sx, 0, 0), top };
    }
  }
  return null;
}

story('deaths/remains-fall-past-a-table-edge', {
  about: 'A bug killed at the edge of a table, its body and parts thrown out past the edge (a tentacle whip, or just its own parts flying), falls on to the floor below: nothing comes to rest on thin air at the table\'s height, and nothing shrinks or goes before it is down.',
  setup,
  play() {
    const { THREE } = G(), spot = tableEdge();
    if (!spot) return ok(false, { spot: 'no table edge within a metre of the jelly' });
    const W = watchRemains();
    for (const [type, source] of [['beetle', 'tentacle'], ['roach', 'tentacle'], ['ladybug', 'story'], ['ants', 'story'], ['millipede', 'tentacle']]) {
      const e = spawn(type, spot.at.clone().setY(spot.top + 0.002), { still: true }); step(1);
      bus.emit('damage_taken', { targetId: e.id, amount: 10000, source, feedback: { dir: spot.out.clone() } });
      W.play(240);
    }
    const { out } = W;
    return ok(out.bodies >= 5 && out.parts > 0 && !out.upInTheAir.length && !out.shrankInTheAir.length, { top: +spot.top.toFixed(3), ...out });
  },
});

// the nearest wall (or tall side) straight out from the jelly at bug height, the jelly moved half a metre from it
function wallNear() {
  const { world, player, THREE } = G(), P = player.position, o = new THREE.Vector3();
  let wall = null;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), h = world.castAll(o.copy(P).setY(P.y + 0.03), d, 5);
    if (h?.normal && Math.abs(h.normal.y) < 0.3 && (world.castAll(o.copy(P).setY(P.y + 0.15), d, 5)?.distance ?? 9) < h.distance + 0.02 && (!wall || h.distance < wall.dist))
      wall = { d, dist: h.distance, point: h.point.clone(), n: h.normal.clone().multiplyScalar(h.normal.dot(d) > 0 ? -1 : 1) };
  }
  if (wall) { const at = wall.point.clone().addScaledVector(wall.d, -0.45); tp(at.x, P.y, at.z, 0); step(30); }
  return wall;
}

story('deaths/remains-bounce-off-a-wall', {
  about: 'A bug killed against a wall, its body and parts thrown at the wall (a tentacle whip into it), bounce off the wall and fall to the floor on the room side: nothing passes through the wall or up into furniture over it, and nothing comes to rest up in the air.',
  setup,
  play() {
    const { fx, world } = G(), wall = wallNear();
    if (!wall) return ok(false, { wall: 'no wall in sight of the jelly' });
    const spot = wall.point.clone().addScaledVector(wall.n, 0.06), floor = world.groundBelow(spot.clone().setY(G().player.position.y + 0.05));   // (the bugs' own floor: the kitchen mat runs along the cabinets, and the jelly may stand beside it)
    const W = watchRemains(), through = [], began = new Map();
    const side = (v) => v.clone().sub(wall.point).dot(wall.n);   // > 0: the room side of the wall
    for (const type of ['beetle', 'ladybug', 'roach', 'millipede', 'mosquito']) {
      const e = spawn(type, spot.clone().setY(floor + (type === 'mosquito' ? 0.1 : 0)), { still: true }); step(1);
      bus.emit('damage_taken', { targetId: e.id, amount: 1e5, source: 'tentacle', feedback: { dir: wall.d.clone() } });
      for (let i = 0; i < 200; i++) {
        W.play(1);
        // (the wall's face may stand up to 2 cm back from where it was found at bug height, as the search above allows:
        // a part that lands on a skirting board's top sits behind the board's front without passing through anything)
        for (const c of fx.deaths.list) if (side(c.root.position) < -0.005) through.push(`${type} body`);
        for (const p of fx.deaths.detached) { if (!began.has(p.mesh)) began.set(p.mesh, side(p.mesh.position)); if (began.get(p.mesh) > 0 && side(p.mesh.position) < (p.landed && p.floor > floor + 0.02 ? -0.02 : -0.005)) through.push(`${type} ${p.mode} part`); }   // (a long Millipede can start with a link in the wall)
      }
    }
    const { out } = W;
    return ok(out.bodies >= 5 && !through.length && !out.upInTheAir.length && !out.shrankInTheAir.length, { through: [...new Set(through)], ...out });
  },
});

story('deaths/parts-never-sink-into-a-wall-between-looks', {
  about: 'A part thrown at a wall at any speed (here 0.3 to 1.5 m/s, from 2 to 14 cm out, at floor and bug height) never sinks into it, not even for one frame: no frame\'s move crosses a wall or furniture side. It looks for walls only every 2 cm it travels, and one a look finds within the next 2 cm makes it look again next frame.',
  setup,
  play() {
    const { fx, world, THREE } = G(), scene = G().APT.scene, P = G().player.position, wall = wallNear();
    if (!wall) return ok(false, { wall: 'no wall in sight of the jelly' });
    const D = fx.deaths, holder = new THREE.Group(), was = new THREE.Vector3(), d = new THREE.Vector3(), sank = [];
    const crossed = (from, to) => { d.subVectors(to, from).setY(0); const len = d.length(); if (len < 1e-5) return false; from.y = to.y; const h = world.castAll(from, d.divideScalar(len), len); return !!h && Math.abs(h.normal?.y ?? 0) < 0.7; };   // level, at its height now: a wall or side between last frame and this one
    scene.add(holder);
    let throws = 0;
    for (const speed of [0.3, 0.5, 0.7, 0.9, 1.1, 1.5]) for (const out of [0.02, 0.05, 0.08, 0.11, 0.14]) for (const y of [0.02, 0.08]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), new THREE.MeshBasicMaterial());
      m.position.copy(wall.point).addScaledVector(wall.n, out).setY(P.y + y); holder.add(m);
      const p = D.detachOne(m, { floor: P.y, r: 0.03 });
      if (!p) continue;
      p.vel.copy(wall.d).multiplyScalar(speed).setY(0.4); p.rotVel.set(0, 0, 0); throws++;
      for (let i = 0; i < 25 && p.active; i++) { was.copy(m.position); step(1); if (crossed(was, m.position)) sank.push(`${speed} m/s from ${out} m at ${y} m, frame ${i}`); }
      if (p.active) D.freePart(p);
    }
    scene.remove(holder);
    return ok(throws === 60 && !sank.length, { throws, sank: sank.slice(0, 8), sankCount: sank.length });
  },
});

story('deaths/a-crowd-of-kills-never-vanishes-in-the-air', {
  about: 'Twenty flyers killed half a metre up in the same frame (more than the body and part caps hold): every body and part falls and lands before it goes. Past the caps only ones already lying on the ground make room, and a part with no room stays on its body and falls with it.',
  setup,
  play() {
    const { fx } = G(), W = watchRemains(), kinds = ['mosquito', 'housefly', 'wasp', 'ladybug', 'dragonfly'];
    const list = Array.from({ length: 20 }, (_, i) => spawn(kinds[i % 5], near(0.25 + (i % 5) * 0.07, -0.15 + (i / 5 | 0) * 0.1, 0.5), { still: true }));
    step(1);
    for (const e of list) bus.emit('damage_taken', { targetId: e.id, amount: 10000, source: 'story' });
    const bodies = fx.deaths.list.length;
    W.play(360);
    const { out } = W;
    return ok(bodies === 20 && out.bodies === 20 && !out.upInTheAir.length && !out.shrankInTheAir.length && !fx.deaths.list.length, { bodiesAtOnce: bodies, cap: fx.deaths.maxBodies, ...out });
  },
});

story('deaths/a-bug-far-from-the-jelly-lands-on-its-furniture', {
  about: 'A bug killed on a furniture top across the room (beyond the colliders kept near the jelly) lands on that top: its ground is the top, not the floor through it, and its body rests there.',
  setup,
  play() {
    const { world, player, fx, THREE } = G(), DOWN = new THREE.Vector3(0, -1, 0), o = new THREE.Vector3(), P = player.position, events = record('enemy_killed');
    let spot = null;
    for (let x = 0.2; x < 7 && !spot; x += 0.25) for (let z = 0.2; z < 9 && !spot; z += 0.25) {
      if (Math.hypot(x - P.x, z - P.z) < 2.2) continue;
      const h = world.castAll(o.set(x, 1.2, z), DOWN, 1.3);
      if (h && h.point.y > 0.25 && h.point.y < 1.1 && [[0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].every(([dx, dz]) => Math.abs((world.castAll(o.set(x + dx, 1.2, z + dz), DOWN, 1.3)?.point.y ?? -1) - h.point.y) < 0.003)) spot = h.point.clone();   // a broad top, 10 cm to every side
    }
    if (!spot) return ok(false, { spot: 'no far furniture top' });
    const e = spawn('roach', spot.clone().setY(spot.y + 0.002), { still: true }); step(1);
    bus.emit('damage_taken', { targetId: e.id, amount: 10000, source: 'story' });
    const c = fx.deaths.list.at(-1), ground = events.at(-1)?.ground;
    step(40);
    const resting = c.landed && Math.abs(c.floor - spot.y) < 0.01 && c.root.position.y > spot.y - 0.01;
    return ok(Math.abs(ground - spot.y) < 0.01 && resting, { top: +spot.y.toFixed(3), ground: +ground.toFixed(3), floor: +c.floor.toFixed(3), y: +c.root.position.y.toFixed(3), away: +Math.hypot(spot.x - P.x, spot.z - P.z).toFixed(2) });
  },
});

story('deaths/element-bodies-fall-before-they-go', {
  about: 'A flyer killed a metre up by fire, acid or wind keeps its whole body while it falls: it chars, melts, or tumbles and shrinks only once it has reached the floor (the guts bits too fade only once down).',
  setup,
  play() {
    const { enemies, fx, run, THREE } = G(), shrank = [], landedBits = { early: 0 };
    const watch = (root, floor, what) => { const s = root.scale.y; return () => { if (root.parent && root.position.y > floor + 0.03 && root.scale.y < s * 0.9) shrank.push(what); }; };
    const drop = (how) => {
      const e = spawn('wasp', near(0.3, 0, 1), { still: true }); step(1);
      if (how === 'fire') { run.bubbles.ignite(e, 10, { burn: 1, burnTime: 3 }); enemies.kill(e); run.bubbles.effects(1 / 60, run.S); }
      else { e.lastElement = how; (e.lastDir ||= new THREE.Vector3()).set(1, 0, 0); enemies.kill(e); }
      const check = watch(e.root, e.pos.y - 1, how);
      for (let i = 0; i < 150; i++) {
        step(1); check();
        for (const c of fx.chunks) if (c.alive && !c.down && c.m.userData.opacity < 0.99) landedBits.early++;
      }
    };
    for (const how of ['fire', 'acid', 'wind']) drop(how);
    const gone = !fx.fireCorpses.length && !fx.acid.melts.length && !fx.wind.blown.length;
    return ok(!shrank.length && !landedBits.early && gone, { shrank, fadedInTheAir: landedBits.early, gone });
  },
});

// Every bug of an act, killed on the floor, half a metre up, at a table's edge (where one is near the
// jelly) and then all at once: every body and part lands on whatever is under it before it goes
const ACT_BUGS = {
  1: ['roach', 'ants', 'mosquito', 'lanternfly'],
  2: ['housefly', 'spider', 'millipede', 'ladybug', 'hair'],
  3: ['dragonfly', 'mantis', 'beetle', 'wasp', 'worm', 'nest'],
  4: ['firefly', 'butterfly', 'cicada'],
};
for (const act of [1, 2, 3, 4]) story(`deaths/act${act}-bugs-all-land`, {
  about: `Every act ${act} bug (${ACT_BUGS[act].join(', ')}) killed on the floor, half a metre up, at the edge of a table near the jelly, and then all together: every body and part falls and lands on the floor or furniture under it, and only then fades.`,
  act,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); step(120); },
  play() {
    const { fx } = G(), W = watchRemains(), kinds = ACT_BUGS[act], spot = tableEdge(), die = (e, extra = {}) => bus.emit('damage_taken', { targetId: e.id, amount: 100000, source: 'story', ...extra });
    for (const type of kinds) {
      for (const at of [near(0.3, 0.1), near(0.3, 0.1, 0.5)]) { const e = spawn(type, at, { still: true }); step(1); die(e); W.play(200); }
      if (spot) { const e = spawn(type, spot.at.clone().setY(spot.top + 0.002), { still: true }); step(1); die(e, { source: 'tentacle', feedback: { dir: spot.out.clone() } }); W.play(200); }
    }
    const crowd = Array.from({ length: 16 }, (_, i) => spawn(kinds[i % kinds.length], near(0.25 + (i % 4) * 0.08, -0.12 + (i >> 2) * 0.08, i % 2 ? 0.5 : 0), { still: true }));
    step(1); for (const e of crowd) die(e);
    W.play(360);
    const { out } = W;
    return ok(out.bodies >= kinds.length * 2 && !out.upInTheAir.length && !out.shrankInTheAir.length && !fx.deaths.list.length && !fx.deaths.detached.length, { tableEdge: !!spot, ...out });
  },
});
