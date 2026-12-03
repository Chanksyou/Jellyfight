import { sfx, unlock as unlockAudio, loadPack, loadFireFlight, audio } from '../sfx.js';
import { G, V, dmgBy, ok, record, roachAt, setupFight, spy, step, story, stub, withElement } from './kit.js';
import { juice } from '../juice.js';

story('attack/fire-feedback', {
  about: 'A fireball keeps its original damage and burn ticks, makes one contact cue per real hit, and clears on reset. Cosmetic launch and flame animation do not add damage or delay the shot.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, S = run.S, M = run.mods;
    const P = M.element.fire, origin = player.position.clone().add(V(0, 0.06, 0)), e = enemies.list[0];
    let contacts = 0;
    const hit = B.looks.fireHit.bind(B.looks);
    stub(B.looks, 'fireHit', (...args) => { contacts++; hit(...args); });
    const log = record('damage_taken');
    B.elementVolley('fire', P, origin, S, M);
    const immediate = B.list.length === 1 && B.list[0].t === 0;
    const expectedHit = S.bubbleDamage * P.dmg, expectedBurnTick = S.bubbleDamage * 4.5 * 0.17 * P.burn * 0.5;
    for (let i = 0; i < 210; i++) { B.fly(1 / 60, S, M); B.effects(1 / 60, S); }
    const hits = dmgBy(log, 'bubble'), burns = dmgBy(log, 'fire');
    const expired = B.burning.size === 0;
    B.ignite(e, 10, P); B.reset();
    return ok(immediate && contacts === 1 && hits.length === 1 && Math.abs(hits[0].amount - expectedHit) < 1e-8 && burns.length === 6 && burns.every(x => Math.abs(x.amount - expectedBurnTick) < 1e-8) && expired && !B.list.length && !B.burning.size,
      { immediate, contacts, directHits: hits.length, burnTicks: burns.length, expectedHit, expectedBurnTick, expired, resetClear: !B.list.length && !B.burning.size });
  },
});

story('attack/fire-miss', {
  about: 'A fireball that expires without touching an enemy has no contact flash, impact sound, splash, or damage.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); step(2); },
  play() {
    const { run, player } = G(), B = run.bubbles;
    let contacts = 0, sounds = 0;
    stub(B.looks, 'fireHit', () => { contacts++; }); stub(sfx, 'fire', () => { sounds++; });
    const log = record('damage_taken');
    B.blow(player.position.clone().add(V(0, 0.06, 0)), null, { dir: V(1, 0, 0), size: 1, dmg: 3.6, tint: 'fire', elems: ['fire'], ep: run.mods.element.fire, pierce: 1, range: 0.03 });
    for (let i = 0; i < 90; i++) B.fly(1 / 60, run.S, run.mods);
    return ok(!contacts && !sounds && !log.length && !B.list.length && !B.burning.size, { contacts, sounds, damageEvents: log.length, remaining: B.list.length });
  },
});

// --- the Fire jelly's Attack upgrades show (looks only: every number here is the one it was before)
story('attack/fire-blue-flame', {
  about: 'Blue Flame (a Fire attack with burn=2): its fireball, launch, contact, burning flames, death and its hit and Burn numbers are all blue-white, while a plain Fire attack stays orange. The hit and each Burn tick do exactly what they did.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, S = run.S, L = B.looks, e = enemies.list[0];
    const origin = player.position.clone().add(V(0, 0.06, 0)), out = {};
    for (const burn of [1, 2]) {
      B.reset(); B.burning.clear();
      const P = { ...run.mods.element.fire, burn }, launches = spy(L, 'fireLaunch'), hits = spy(L, 'fireHit'), flames = spy(L, 'fireBurn'), glows = spy(B.fx.glow, 'emit'), log = record('damage_taken');
      B.elementVolley('fire', P, origin, S, run.mods);
      const look = B.list[0]?.m.userData.look;
      for (let i = 0; i < 120; i++) { B.fly(1 / 60, S, run.mods); B.effects(1 / 60, S); }
      const hit = dmgBy(log, 'bubble')[0], tick = dmgBy(log, 'fire')[0];
      const cols = new Set(glows.map((g) => g[1]));
      out[burn] = { blueGlow: cols.has(L.fireBlue.flame) && cols.has(L.fireBlue.core), orangeGlow: cols.has(L.fire.flame) || cols.has(L.fire.core), look, launchBlue: launches[0]?.[2], hitBlue: hits[0]?.[4], flameBlue: flames.at(-1)?.[2]?.blue, hitColor: hit?.color, tickColor: tick?.color,
        hitOk: Math.abs(hit?.amount - S.bubbleDamage * P.dmg) < 1e-8, tickOk: Math.abs(tick?.amount - S.bubbleDamage * 4.5 * 0.17 * burn * 0.5) < 1e-8 };
    }
    let deaths = 0, blueDeath; const D = L.fireDeath.bind(L); stub(L, 'fireDeath', (p, r, blue) => { deaths++; blueDeath = blue; D(p, r, blue); });
    B.ignite(e, 1, { ...run.mods.element.fire, burn: 2 }); enemies.kill(e); B.effects(1 / 60, S);
    const blueText = L.fireBlue.text, O = out[1], Bl = out[2];
    const orange = O.orangeGlow && !O.blueGlow && O.look === 'fire' && !O.launchBlue && !O.hitBlue && !O.flameBlue && O.hitColor !== blueText && O.tickColor === '#ffa65a';
    const blue = Bl.blueGlow && !Bl.orangeGlow && Bl.look === 'fireBlue' && Bl.launchBlue && Bl.hitBlue && Bl.flameBlue && Bl.hitColor === blueText && Bl.tickColor === blueText && deaths === 1 && blueDeath;
    B.reset();
    return ok(orange && blue && O.hitOk && O.tickOk && Bl.hitOk && Bl.tickOk && L.parts.fireBlue.length === L.parts.fire.length, { out, deaths, blueDeath });
  },
});

story('attack/fire-stacks-and-stoke', {
  about: 'Slow Burn: a bug with more Burn stacks licks flame faster and bigger, and each stack past the first circles it as an ember (brighter at its 3rd, ready for Inferno). Stoke: its flames grow toward white-hot as the burn-ramp climbs and flare once when it tops out. The Burn ticks are unchanged.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); roachAt(0.3, -0.18); step(2); },
  play() {
    const { run, enemies } = G(), B = run.bubbles, S = run.S, L = B.looks, [a, b] = enemies.list;
    const P = { ...run.mods.element.fire, burnStacks: 3, burnTime: 30 };
    B.burning.clear();
    B.ignite(a, 1, P); B.ignite(b, 1, P); B.ignite(b, 1, P); B.ignite(b, 1, P);   // a: 1 stack, b: 3
    const flames = spy(L, 'fireBurn'), held = spy(B.fx.glow, 'hold'), launches = spy(L, 'fireLaunch'), log = record('damage_taken');
    const ramp = { ...run.mods, burnRamp: { step: 0.3, most: 1.8 } };
    for (let i = 0; i < 60; i++) B.effects(1 / 60, S, ramp);
    const onA = flames.filter((f) => f[2].stacks === 1).length, onB = flames.filter((f) => f[2].stacks === 3).length;
    const embers = held.length >= 60 * 2;   // b's two circling embers (and their glow), every frame
    for (let i = 0; i < 60 * 6; i++) B.effects(1 / 60, S, ramp);
    const lastRamp = flames.at(-1)[2].ramp, flares = launches.length;
    const glows = spy(B.fx.glow, 'emit'); B.ignite(b, 1, P); for (let i = 0; i < 30; i++) B.effects(1 / 60, S, ramp);
    const once = launches.length === flares, hot = glows.some((g) => g[1] === L.fire.stoke.at(-1)[0]);   // a re-hit at full Stoke doesn't flare again; its flames burn white-hot
    const ticks = dmgBy(log, 'fire').filter((d) => d.targetId === a.id), lastTick = ticks.at(-1).amount, expected = 0.17 * 0.5 * (S.burnDamage ?? 1) * (1 + 1.8);
    B.burning.clear();
    return ok(onB > onA * 1.4 && embers && lastRamp > 0.99 && flares === 2 && once && hot && Math.abs(lastTick - expected) < 1e-8, { onA, onB, held: held.length, lastRamp, flares, once, hot, lastTick, expected });
  },
});

story('attack/fire-wildfire-and-flare-up', {
  about: 'Wildfire: a bug that dies Burning shows its spread, a ring out to 12 cm and a streak of flame to each bug it lights (an unraised spread that lights nothing shows no ring; Reduce effects shows neither, the Burn still spreads). Flare Up: a hit on a Burning bug makes every other Burning bug flare up big, with a whoosh.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); roachAt(0.1, -0.18); roachAt(0.4, -0.18); step(2); },
  play() {
    const { run, enemies } = G(), B = run.bubbles, S = run.S, L = B.looks, [a, b, far] = enemies.list;
    B.treasureLooks ||= { streak() {} };
    const rings = spy(B.fx, 'ring'), streaks = spy(B.treasureLooks, 'streak');
    B.burning.clear();
    B.ignite(a, 1, { ...run.mods.element.fire, spread: 0.12, spreadMore: 1.5 });
    enemies.kill(a); B.effects(1 / 60, S);
    const wild = rings.some((r) => Math.abs(r[2] - 0.12) < 1e-9) && streaks.length === 1 && B.burning.has(b) && !B.burning.has(far);
    rings.length = 0;
    B.burning.clear(); B.ignite(far, 1, run.mods.element.fire); enemies.kill(far); B.effects(1 / 60, S);
    const plainQuiet = rings.length === 0;
    B.burning.clear(); const d = roachAt(0.6, -0.18), d2 = roachAt(0.65, -0.18); stub(juice, 'calm', true);   // Reduce effects: no ring or streak, the spread still happens
    B.ignite(d, 1, { ...run.mods.element.fire, spread: 0.12 }); enemies.kill(d); B.effects(1 / 60, S); juice.calm = false;
    const calmQuiet = rings.length === 0 && streaks.length === 1 && B.burning.has(d2);
    B.burning.clear(); B.ignite(b, 1, run.mods.element.fire);
    const c = spawnBurning(B, run);
    const launches = spy(L, 'fireLaunch'), whoosh = []; let flights = 0; stub(sfx, 'fireLaunch', () => { flights++; }); stub(sfx, 'fireFlare', (...x) => { whoosh.push(x); });
    B.refreshBurns(b);
    const flared = launches.length === 1 && Math.abs(launches[0][1] - c.r * 1.1) < 1e-9 && whoosh.length === 1 && !flights;   // a one-shot flare, never the fireball's flight voice
    B.burning.clear();
    return ok(wild && plainQuiet && calmQuiet && flared, { wild, plainQuiet, calmQuiet, flared, rings: rings.length, streaks: streaks.length });
  },
});
const spawnBurning = (B, run) => { const e = roachAt(-0.1, -0.18); B.ignite(e, 1, run.mods.element.fire); return e; };

story('attack/element-feel', {
  about: 'Lightning, ice, acid and glitter each complete the Attack Feel chain: energy gathers at the bell over the last fifth of the timer (the shot still leaves on time); on the frame it leaves, the bell squeezes, a launch flash and the element\'s launch sound; a hit lands with its own contact effect and hit sound, once; a shot that hits nothing makes neither. Lightning\'s chain draws a bolt to each bug it jumps to, and a stunned bug crackles while the stun lasts.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.06, -0.24); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, origin = player.position.clone().add(V(0, 0.06, 0)), out = {};
    const n = {}, spy = (o, k) => { const fn = o[k].bind(o); stub(o, k, (...a) => { n[k] = (n[k] || 0) + 1; return fn(...a); }); };
    spy(player.avatar, 'pulse'); spy(B.looks, 'gather'); spy(B.looks, 'launch'); spy(B.looks, 'contact'); spy(B.looks, 'strike'); spy(sfx, 'elementLaunch'); spy(sfx, 'elementHit');
    for (const el of ['lightning', 'ice', 'acid', 'glitter']) {
      withElement(el);
      B.reset(); for (const k in n) n[k] = 0;
      const M = run.mods, P = M.element[el];
      B.elTimers[el] = 0.85; Object.getPrototypeOf(B).update.call(B, 1 / 60, origin, run.S, M, false, { kind: el, hit: 1 });   // gathering, not yet fired (the setup stubs update)
      const gathered = n.gather > 0 && !B.list.length;
      B.reset(); for (const k in n) n[k] = 0;
      B.elementVolley(el, P, origin, run.S, M);
      const released = n.pulse === 1 && n.launch === 1 && n.elementLaunch === 1 && B.list.length >= 1;
      const bolts0 = n.strike || 0;
      for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, M); B.effects(1 / 60, run.S); }
      const landed = n.contact === 1 && n.elementHit === 1, chained = el !== 'lightning' || n.strike - bolts0 >= 1;
      const stunned = el !== 'lightning' || enemies.list.some((e) => e.stunT > 0);
      B.reset(); for (const k in n) n[k] = 0;
      B.blow(origin, null, { dir: V(1, 0, 0), size: 1, dmg: 1, tint: el, elems: [el], ep: P, pierce: 1, range: 0.03 });
      for (let i = 0; i < 90 && B.list.length; i++) B.fly(1 / 60, run.S, M);
      const missQuiet = !n.contact && !n.elementHit;
      out[el] = { gathered, released, landed, chained, stunned, missQuiet };
    }
    return ok(Object.values(out).every((o) => Object.values(o).every(Boolean)), out);
  },
});

story('attack/lightning-chain', {
  about: 'Lightning\'s chain only ever joins bugs it really hits: each jump draws a flickering bolt to a bug that takes the bolt\'s damage and is stunned, each jump\'s zap a step higher than the last, a far bug out of chain range gets none; the bolts flicker out within a moment and a reset clears them.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.07, -0.25); roachAt(-0.06, -0.3); roachAt(0.8, 0.8); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, origin = player.position.clone().add(V(0, 0.06, 0));
    withElement('lightning');
    const jumps = [], pitches = [], log = record('damage_taken');
    const zap = B.zap.bind(B); stub(B, 'zap', (from, to, k) => { jumps.push(to.clone()); return zap(from, to, k); });
    stub(sfx, 'chainZap', (k) => { pitches.push(k); });
    B.elementVolley('lightning', run.mods.element.lightning, origin, run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    const bolted = dmgBy(log, 'lightning').map((d) => d.targetId), far = enemies.list[3];
    const honest = jumps.length >= 2 && jumps.every((to) => enemies.list.some((e) => bolted.includes(e.id) && enemies.center(e).distanceTo(to) < 1e-6));
    const stunned = enemies.list.filter((e) => bolted.includes(e.id)).every((e) => e.stunT > 0), farUntouched = !bolted.includes(far.id) && !(far.stunT > 0);
    const live = B.looks.live.length;
    for (let i = 0; i < 30; i++) B.fly(1 / 60, run.S, run.mods);
    const faded = B.looks.live.length === 0;
    B.looks.strike(origin, origin.clone().add(V(0, 0, -0.1))); B.reset();
    const climbing = pitches.every((k, i) => k === i);
    return ok(honest && stunned && farUntouched && live > 0 && faded && !B.looks.live.length && climbing, { jumps: jumps.length, bolted: bolted.length, honest, stunned, farUntouched, live, faded, pitches });
  },
});

story('attack/lightning-recorded-sounds', {
  about: 'Lightning\'s recorded sounds (the lightning sound pack: a launch, hits, heavy strikes and chain zaps, several takes each) load once audio unlocks, and a lightning shot chaining through three bugs plays them on live audio without an error.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.07, -0.25); roachAt(-0.06, -0.3); step(2); },
  async play() {
    unlockAudio();
    const loaded = await loadPack('lightning');
    const { run, player } = G(), B = run.bubbles, origin = player.position.clone().add(V(0, 0.06, 0));
    withElement('lightning');
    const log = record('damage_taken');
    B.elementVolley('lightning', run.mods.element.lightning, origin, run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    await new Promise((r) => setTimeout(r, 300));
    const chained = dmgBy(log, 'lightning').length;
    return ok(loaded && !!audio() && chained >= 2, { loaded, audio: !!audio(), chained });
  },
});

story('attack/lightning-sounds-quieter', {
  about: 'Every lightning sound (launch, hit, chain zap, heavy strike) plays at 0.7 of its mixed loudness, recorded or synthesized, and the sound after it is back to full.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  async play() {
    unlockAudio();
    const loaded = await loadPack('lightning'), { ctx } = audio();
    await new Promise((r) => setTimeout(r, 400));   // past each sound's repeat gap and any voices still ringing
    let peak = 0;
    const make = ctx.createGain.bind(ctx);
    stub(ctx, 'createGain', () => {
      const g = make(), ramp = g.gain.exponentialRampToValueAtTime.bind(g.gain);
      let ramped = false;   // a synthesized sound ramps to its loudness; a recorded one sets it
      g.gain.exponentialRampToValueAtTime = (v, t) => { ramped = true; peak = Math.max(peak, v); return ramp(v, t); };
      queueMicrotask(() => { if (!ramped) peak = Math.max(peak, g.gain.value); });
      return g;
    });
    const loudest = async (play) => { peak = 0; play(); await Promise.resolve(); return +peak.toFixed(4); };
    const got = {
      launch: await loudest(() => sfx.elementLaunch('lightning')), hit: await loudest(() => sfx.elementHit('lightning')),
      chain: await loudest(() => sfx.chainZap(0)), big: await loudest(() => sfx.lightningBig()),
      after: await loudest(() => sfx.elementHit('ice')),
    };
    const want = { launch: 0.084, hit: 0.154, chain: 0.084, big: 0.14, after: 0.3 };
    return ok(loaded && Object.keys(want).every((k) => Math.abs(got[k] - want[k]) < 1e-3), { loaded, got, want });
  },
});

story('attack/acid-puddle-feel', {
  about: 'Acid lands as a living puddle: it splats in (spreading past its size, then settling), bubbles and fumes while it lasts, bites a bug standing in it with a sizzle (still +30% damage taken and its ticks), dries up over its last moments (shrinking and darkening) and is gone at the end of its life; its mesh is reused by the next puddle.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, e = enemies.list[0];
    withElement('acid');
    const n = { live: 0, bite: 0, sizzle: 0 }, spy = (o, k, key) => { const fn = o[k].bind(o); stub(o, k, (...a) => { n[key]++; return fn(...a); }); };
    spy(B.looks, 'puddleLive', 'live'); spy(B.looks, 'acidBite', 'bite'); spy(sfx, 'acidSizzle', 'sizzle');
    const log = record('damage_taken');
    B.elementVolley('acid', run.mods.element.acid, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    const P = B.puddles[0];
    if (!P) return ok(false, { puddle: false });
    let peak = 0, dried = 0;
    const mesh = P.m;
    for (let i = 0; i < 60 * 6 && B.puddles.includes(P); i++) {
      B.effects(1 / 60, run.S);
      peak = Math.max(peak, P.m.scale.x / P.r);
      dried = Math.max(dried, P.m.material.uniforms.uDry.value);
    }
    const gone = !B.puddles.includes(P) && !mesh.parent, ticks = dmgBy(log, 'acid').length;
    B.elementVolley('acid', run.mods.element.acid, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    const reused = B.puddles[0]?.m === mesh;
    return ok(peak > 1.05 && n.live > 0 && n.bite > 0 && ticks > 0 && dried > 0.9 && gone && reused, { peak: +peak.toFixed(2), ...n, ticks, dried: +dried.toFixed(2), gone, reused, softened: e.markT > 0 });
  },
});

story('attack/sound-stops-without-hold', {
  about: 'Browsers without AudioParam.cancelAndHoldAtTime (Firefox) can still cut a fireball\'s flight sound and the wind charge short: stopping them throws nothing and fades to silence.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  async play() {
    unlockAudio();
    const loaded = await loadFireFlight();
    await new Promise((r) => setTimeout(r, 100));   // past the repeat gaps
    const proto = AudioParam.prototype, hold = Object.getOwnPropertyDescriptor(proto, 'cancelAndHoldAtTime');
    delete proto.cancelAndHoldAtTime;
    const errors = [];
    try {
      const fire = sfx.fireLaunch(1), wind = sfx.windCharge(0.5);
      for (const [name, stop] of [['fire', fire], ['fireNow', fire], ['wind', wind]]) {
        try { if (typeof stop !== 'function') throw new Error('no stop'); stop(name === 'fireNow'); } catch (e) { errors.push(`${name}: ${e.message}`); }
      }
    } finally { if (hold) Object.defineProperty(proto, 'cancelAndHoldAtTime', hold); }
    return ok(loaded && !errors.length && !!audio(), { loaded, errors });
  },
});
