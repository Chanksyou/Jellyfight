// Stories: the firefly (act 4) and its `lob`. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { juice } from '../juice.js';
import { G, fresh, near, night4, ok, record, spawn, step, stub, tp, story } from './kit.js';

// the firefly's lob, as content/enemies.kdl gives it (for pools thrown straight in, below)
const LOB = { flight: 1.2, peak: 0.2, radius: 0.14, dmg: 2, drain: 1, last: 10, most: 12 };
const pools = () => G().enemies.glowPools;
const throwAt = (to, from = to.clone().setY(to.y + 0.15)) => pools().throw(from, to, LOB, -1, 'firefly');
const drained = (log) => log.filter((d) => d.source === 'firefly' && d.drain).reduce((s, d) => s + d.amount, 0);
const settle = () => { const { run } = G(); stub(run, 'song', null); run.beat = 1.3; };

night4('firefly-domes-keep-their-own-timing', {
  about: 'Two simultaneous Firefly Warnings share one draw but retain independent opacity and progress.',
  setup() { fresh({ elites: false }); settle(); },
  play() {
    throwAt(near(0.08, 0)); step(18); throwAt(near(-0.08, 0)); step(5);
    const [a, b] = pools().lobs.map(l => l.mark.vol);
    G().GAME.render();
    const group = G().batcher.all.find(g => g.src === a.batchMaterial);
    const same = group?.n === 2 && group.list.includes(a) && group.list.includes(b);
    const own = same && group.list.every((o, i) => {
      const attrs = group.mesh.geometry.attributes;
      return Math.abs(attrs.instanceExtra.getX(i) - o.material.progress) < 1e-5
        && Math.abs(attrs.instanceOpacity.getX(i) - o.material.opacity) < 1e-5;
    });
    const ahead = a.material.progress > b.material.progress, count = group?.n;
    // End the two lobs and draw the empty frame too. Simulation-only steps in
    // later stories do not update the renderer's last submitted instances.
    pools().clear();
    G().GAME.render();
    const gone = !a.parent && !b.parent && group?.mesh.count === 0 && !group.mesh.visible;
    return ok(same && own && ahead && gone, { same, own, count, ahead, gone });
  },
});

night4('firefly-flies', {
  about: 'A firefly flies low: it drifts 8 to 28 cm above you about 22 cm from you, bobbing up and down, and now and then hangs still in the air.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); settle(); spawn('firefly', near(0.25, 0, 0.4)).lobCd = 1e9; },
  play() {
    const e = G().enemies.list[0], P = G().player.position;
    step(60 * 2);
    let lo = 9, hi = -9, still = 0, flat = 0, n = 0;
    step(60 * 10, () => {
      const h = e.pos.y - P.y;
      lo = Math.min(lo, h); hi = Math.max(hi, h);
      if (e.vel.length() < 0.012) still++;
      flat += Math.hypot(e.pos.x - P.x, e.pos.z - P.z); n++;
    });
    flat /= n;
    return ok(lo > 0.08 && hi < 0.28 && hi - lo > 0.06 && still > 20 && Math.abs(flat - 0.22) < 0.06 && e.T.fly, { lo: +lo.toFixed(3), hi: +hi.toFixed(3), stillFrames: still, flat: +flat.toFixed(3) });
  },
});

night4('firefly-lamp-flashes-every-4-beats', {
  about: 'A flying firefly\'s lamp swells and fades once every 4 beats of the song (1.875 s at 128 bpm), brightest just after the bar, dull in between; its wing covers stay raised and its hind wings beat.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); settle(); spawn('firefly', near(0.22, 0, 0.17)).lobCd = 1e9; },
  play() {
    const { run } = G(), e = G().enemies.list[0], lamp = e.mesh.getObjectByName('firefly-lamp'), wing = e.mesh.getObjectByName('firefly-wing').children[0];
    const lum = () => { const c = lamp.userData.color; return c.r + c.g + c.b; };
    step(30);
    let was = false, low = 9, high = 0, beats0 = run.beat, flaps = new Set();
    const flashes = [];
    step(60 * 8, () => {
      const L = lum(), on = L > 1.5;
      low = Math.min(low, L); high = Math.max(high, L);
      if (on && !was) flashes.push(+(run.beat % 4).toFixed(2));
      was = on;
      flaps.add(Math.round(wing.rotation.z * 10));
    });
    const bars = (run.beat - beats0) / 4, cover = e.mesh.getObjectByName('firefly-cover');
    return ok(Math.abs(flashes.length - bars) <= 1 && flashes.every((b) => b < 0.3) && high > 2.5 && low < high / 4 && Math.abs(cover.rotation.x) > 0.4 && flaps.size > 8,
      { flashes, bars: +bars.toFixed(2), high: +high.toFixed(2), low: +low.toFixed(2), coverUp: +cover.rotation.x.toFixed(2), flapSpread: flaps.size });
  },
});

story('words/lob', {
  about: 'lob: on a blink a firefly turns its tail to you, lifts it and lobs a glowing Shot in a high arc from its tail; a Warning circle and dome fill together at where you stood, full the moment it lands there as a Blast that hits you for 3, and a glowing pool is left behind.',
  act: 4,
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); settle(); spawn('firefly', near(0.25, 0, 0.4)).lobCd = 0; },
  play() {
    const { run } = G(), e = G().enemies.list[0], P = G().player.position, log = record('damage_taken');
    let wound = null, L = null, tail = null, at = null, peak = 0, fill = [], landK = null;
    step(60 * 6, () => {
      if (e.state === 'windup' && wound == null) wound = +run.beat.toFixed(3);
      if (!L && pools().lobs.length) {
        L = pools().lobs[0];
        const yaw = e.root.rotation.y, away = Math.atan2(e.pos.x - P.x, e.pos.z - P.z);
        tail = Math.abs(Math.atan2(Math.sin(yaw - away), Math.cos(yaw - away)));   // facing away from you: its tail to you
        at = Math.hypot(L.to.x - P.x, L.to.z - P.z);
        tp(P.x + 0.3, P.y, P.z);                                                     // step out of it, so the Blast misses
      }
      if (L && !L.done) {
        peak = Math.max(peak, L.m.position.y - Math.max(L.from.y, L.to.y));
        const f = L.mark.floor.material.progress, v = L.mark.vol.material.progress;
        fill.push(+(f - v).toFixed(6));
        landK = f;
        if (!L.mark.floor.parent || !L.mark.vol.parent) fill.push(9);
      }
      return L?.done;
    });
    const missed = !log.some((d) => d.source === 'firefly' && !d.drain);
    // and once more, standing still: it lands on you
    const e2 = spawn('firefly', near(-0.25, 0, 0.4)); e2.lobCd = 0; e.lobCd = 1e9;
    step(60 * 6, () => log.some((d) => d.source === 'firefly' && !d.drain));
    const hit = log.find((d) => d.source === 'firefly' && !d.drain);
    return ok(wound != null && wound % 2 < 0.1 && tail < 0.3 && at < 0.01 && peak > 0.09 && fill.every((x) => x === 0) && landK > 0.97 && missed && hit?.amount === 3 && pools().pools.length >= 1,
      { wound, tail: tail && +tail.toFixed(2), at: at && +at.toFixed(4), peak: +peak.toFixed(3), landK, missed, hit: hit?.amount, pools: pools().pools.length });
  },
});

night4('firefly-lobs-on-the-bar', {
  about: 'A firefly\'s lamp blinks on every beat; its lob only winds up on a blink (every second beat), about every 4 s.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); settle(); spawn('firefly', near(0.25, 0, 0.4)).lobCd = 0; },
  play() {
    const { run } = G(), e = G().enemies.list[0], starts = [];
    let was = e.state, pulses = 0;
    step(60 * 14, () => {
      if (e.beatPulse === 1) pulses++;
      if (e.state === 'windup' && was !== 'windup') starts.push({ beat: +run.beat.toFixed(3), t: +run.t.toFixed(2) });
      was = e.state;
      return starts.length >= 2;
    });
    const gap = starts.length >= 2 ? starts[1].t - starts[0].t : 0;
    return ok(starts.length >= 2 && starts.every((s) => s.beat % 2 < 0.1) && gap >= 4 && gap < 7 && pulses >= 12 && !e.dead, { starts, gap: +gap.toFixed(2), pulses });
  },
});

night4('firefly-pool-lasts-10s', {
  about: 'A firefly\'s pool drains 1 Health a second (before the act\'s power) while you stand in it, nothing while you jump over it, and is gone 10 s after it landed.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { player } = G(), P = player.position, log = record('damage_taken');
    throwAt(P.clone());
    step(60 * 2, () => pools().pools.length);
    let age = 0;
    const t0 = log.length;
    age += step(60);
    const standing = drained(log.slice(t0));
    const t1 = log.length;
    G().input.jumpQueued = true;                                         // a jump over it
    let air = 0;
    age += step(60, () => { if (!player.grounded) air++; return air > 5 && player.grounded; });
    const jumping = drained(log.slice(t1, -1));
    age += step(60 * 9.5 - age);
    const at9 = pools().pools.filter((D) => D.live).length;
    step(60 * 0.7);
    const at10 = pools().pools.length;
    return ok(Math.abs(standing - 1) < 0.05 && air > 5 && jumping === 0 && at9 === 1 && at10 === 0, { standing: +standing.toFixed(3), airFrames: air, jumping, at9, at10 });
  },
});

night4('firefly-pools-burn', {
  about: 'Firefly pools are drawn in one draw by a shader that builds without a complaint; each splashes down white-hot, cools dark within a second, and keeps its full strength until it fades. They are drawn under the bubbles and shadows over them, and lie still with Reduce effects on.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { GAME, APT, batcher } = G(), wasCalm = juice.calm;
    throwAt(near(0.3, 0)); step(30); throwAt(near(-0.3, 0));
    step(60 * 2, () => pools().pools.length === 1); step(1);
    const [a] = pools().pools, splash = a.m.userData.extra;
    step(60 * 2, () => pools().pools.length === 2); step(1);
    const older = a.m.userData.extra, newer = pools().pools[1].m.userData.extra;
    GAME.render();
    const g = batcher.all.find((x) => x.src === a.m.material), bad = APT.renderer.info.programs.filter((p) => p.diagnostics && !p.diagnostics.runnable).length;
    step(60);
    const cooled = pools().pools.every((D) => D.m.userData.extra === 0 && D.m.userData.opacity === 1);
    const clock = a.m.material.uniforms.uTime, churn = clock.value; step(10); const moves = clock.value - churn;
    juice.calm = true; step(10); const still = clock.value - churn - moves; juice.calm = wasCalm;
    const under = g?.mesh.renderOrder;                                    // before the bugs' shadows and every bubble: it covers what it's drawn over
    return ok(splash > 0.9 && newer > 0.9 && older < newer && g?.n === 2 && under < -1 && !bad && cooled && moves > 0.1 && still === 0, { splash, older, newer, drawn: g?.n, under, bad, cooled, moves, still });
  },
});

night4('firefly-pools-stack', {
  about: 'Two firefly pools on top of each other drain twice as fast as one.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const P = G().player.position, log = record('damage_taken');
    throwAt(P.clone()); throwAt(P.clone().add({ x: 0.05, y: 0, z: 0 }));
    step(60 * 1.3, () => pools().pools.length === 2);
    tp(3.2, 0.05, 3.0, 0); step(15);
    const t0 = log.length;
    step(60);
    const both = drained(log.slice(t0));
    return ok(Math.abs(both - 2) < 0.08 && Math.abs(pools().drainAt(P) - 2) < 1e-9, { both: +both.toFixed(3) });
  },
});

night4('firefly-pool-cap', {
  about: 'At most 12 firefly pools glow at once: a 13th makes the oldest fade, and it stops draining at once.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const P = G().player.position;
    for (let i = 0; i < 13; i++) { throwAt(P.clone().add({ x: 0.4 + (i % 4) * 0.3, y: 0, z: -0.5 + Math.floor(i / 4) * 0.3 })); step(2); }
    step(60 * 1.4, () => !pools().lobs.length);
    const all = pools().pools, first = all[0], live = all.filter((D) => D.live).length, old = first.live;
    step(30);
    return ok(live === 12 && !old && !pools().pools.includes(first) && pools().pools.length === 12 && pools().drainAt(first.at) === 0,
      { live, oldestLive: old, after: pools().pools.length });
  },
});

night4('firefly-from-the-start', {
  about: 'Act 4\'s night opens with fireflies, at 0:00: a roll favouring the last eligible bug spawns one, and no dragonfly stand-in is left.',
  setup() { fresh({ waves: true, elites: false }); },
  play() {
    const { run, enemies, player } = G();
    stub(Math, 'random', () => 0.999999);
    stub(run, 'spawnPoint', () => player.position.clone());
    enemies.clear(); run.t = 0; run.spawnAcc = 1; run.spawnWaves(0);
    const types = new Set(enemies.list.map((e) => e.type));
    return ok(types.has('firefly') && !types.has('dragonfly'), { types: [...types] });
  },
});

story('bugs/firefly-j-swoop', {
  act: 4,
  about: 'A flying firefly flies a J on each lamp flash: its body sinks over the beat before the flash, is lowest as the lamp starts to light, then climbs back while the lamp is lit; the flash itself still starts on the bar, once every 4 beats.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); settle(); spawn('firefly', near(0.22, 0, 0.17)).lobCd = 1e9; },
  play() {
    const { run } = G(), e = G().enemies.list[0], lamp = e.mesh.getObjectByName('firefly-lamp');
    const body = lamp.parent, lum = () => { const c = lamp.userData.color; return c.r + c.g + c.b; };
    step(30);
    const rows = [];
    step(60 * 8, () => { rows.push({ b: run.beat % 4, y: body.position.y, on: lum() > 1.5 }); });
    const lowest = rows.reduce((m, r) => (r.y < m.y ? r : m)), highest = rows.reduce((m, r) => (r.y > m.y ? r : m));
    if (!rows.length) return ok(false, { rows: 0 });
    if (!rows.some((r) => r.b > 2.9)) return ok(false, { n: rows.length, b0: rows[0].b, b1: rows.at(-1).b, y0: rows[0].y });
    const before = rows.filter((r) => r.b > 2.9), after = rows.filter((r) => r.b > 0.6 && r.b < 1.9);
    const sinks = before.at(-1).y < before[0].y - 0.3, climbs = after.at(-1).y > after[0].y + 0.2;
    const flashes = rows.filter((r, i) => r.on && !rows[i - 1]?.on).map((r) => +r.b.toFixed(2));
    return ok(sinks && climbs && (lowest.b > 3.6 || lowest.b < 0.5) && highest.y - lowest.y > 0.6 && flashes.length >= 3 && flashes.every((b) => b < 0.3),
      { sinks, climbs, lowestAt: +lowest.b.toFixed(2), swing: +(highest.y - lowest.y).toFixed(2), flashes });
  },
});

story('coast/firefly-pools-show-on-land-and-on-what-lies-on-it', {
  coast: true, readback: true,
  about: 'On open hills a Firefly\'s pool is drawn wherever it can burn you: lying on the sand, and whole and flat on a trunk or a stone standing out of it.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); step(2); },
  play() {
    const { APT, batcher, gfx } = G(), gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, land = APT.jungle.land;
    const shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const shown = (over) => {
      const to = near(0, 0.1); to.y = land.at(to.x, to.z) + over;
      pools().clear(); throwAt(to); step(120); const D = pools().pools[0];
      const on = shot(); D.m.visible = false; const off = shot(); D.m.visible = true;
      let n = 0; for (let i = 0; i < on.length; i += 4) if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 60) n++;
      return +(n / (w * h)).toFixed(4);
    };
    const sand = shown(0), trunk = shown(0.07);
    pools().clear();
    return ok(sand > 0.005 && trunk > sand, { sand, trunk });
  },
});
