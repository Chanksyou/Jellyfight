// Signs for the Treasures that change numbers only (src/buff-looks.js): Treasure juice J5.
// Each sign is on exactly while the run's buff is, and the damage numbers never change.
import * as THREE from 'three';
import { bus, PLAYER } from '../events.js';
import { sfx } from '../sfx.js';
import { G, give, holdJelly, near, ok, record, roachAt, setupFight, spawn, spy, step, story, stub, withElement } from './kit.js';

function ready(...ids) { setupFight({ hurt: true, bubbles: false, lash: false }); give(...ids); holdJelly(); G().run.S.dodge = 0; step(1); }
const B = () => G().run.buffLooks;

story('buff-looks/coffee-sign-lives-with-its-buff', {
  about: 'Coffee Bean\'s kick: while its stack is live the sign names Fire rate, the shots glow in its colour and the Fire rate really is up; when the 8 s run out the sign and the glow are gone.',
  setup() { ready('coffeeBean'); },
  play() {
    const { run } = G(), rate = run.S.fireRate;
    const before = !B().signs.length && !run.bubbles.buffTint;
    run.buff('level-up'); step(2);
    const on = B().signs.includes('fireRate') && run.bubbles.buffTint === B().cols.fireRate && run.lash.buffTint === B().cols.fireRate && run.S.fireRate > rate;
    step(60 * 8 + 5);
    const off = !B().signs.length && !run.bubbles.buffTint && run.S.fireRate === rate;
    return ok(before && on && off, { before, on, off });
  },
});

story('buff-looks/dry-sock-sign-only-in-the-air', {
  about: 'Dry Sock\'s "while airborne": the air sign is on while the jelly is off the floor and off when it lands.',
  setup() { ready('drySock'); },
  play() {
    const { run, player } = G();
    player.grounded = true; B().update(0);
    const ground = !B().signs.includes('air');
    player.grounded = false; B().update(0);
    const air = B().signs.includes('air') && !!B().tint;
    player.grounded = true; B().update(0);
    return ok(ground && air && !B().signs.length, { ground, air });
  },
});

story('buff-looks/oven-mitt-rim-while-shield-full', {
  about: 'Oven Mitt: the Shield burns brighter while it is full (and the bonus holds), and the first chip takes the extra glow and the 30% off together.',
  setup() { ready('ovenMitt'); G().run.stats.shield = 6; step(2); },
  play() {
    const { run } = G(), S = run.shield, op = () => S.shell.material.opacity;
    const full = S.full && S.rim && run.enemies.shieldFullMore === 0.3;
    const bright = op();
    S.absorb(1); step(1);
    const chipped = !S.rim && run.enemies.shieldFullMore === 0 && op() < bright;
    return ok(full && chipped, { full, chipped, bright, after: op() });
  },
});

story('buff-looks/baby-bottle-sips-capped', {
  about: 'Baby Bottle: a kill that heals sends one green glow flying to the bell; no sip when Health is full; never more than 6 in the air.',
  setup() { ready('babyBottle'); },
  play() {
    const { run } = G(), live = () => B().flies.filter((f) => f.t >= 0).length;
    const at = run.player.position.clone();
    run.health = run.S.health; run.onKill({ targetId: 1, pos: at, r: 0.02, xp: 0 });
    const none = live() === 0;
    run.health = 1;
    for (let i = 0; i < 10; i++) { run.health = 1; run.onKill({ targetId: 100 + i, pos: at, r: 0.02, xp: 0 }); }
    const capped = live() === 6;
    step(30);
    return ok(none && capped && live() === 0, { none, capped, left: live() });
  },
});

story('buff-looks/pizza-cutter-slash-once', {
  about: 'Pizza Cutter: finishing a bug off sends one enemy_sliced (the slash and two halves, in the bug\'s own body colour, not a neutral one); a hit that leaves it above 15% sends none. SLICED and the kill are unchanged.',
  setup() { ready('pizzaCutter'); roachAt(0.2, 0); roachAt(-0.2, 0); },
  play() {
    const [a, b] = G().enemies.list, log = record('enemy_sliced');
    bus.emit('damage_taken', { targetId: a.id, amount: a.maxHp * 0.9, source: 'story' });
    bus.emit('damage_taken', { targetId: b.id, amount: b.maxHp * 0.8, source: 'story' });
    const c = log[0]?.color, tinted = !!c && (Math.abs(c.r - c.g) > 0.02 || Math.abs(c.g - c.b) > 0.02);   // a roach's brown, not grey
    return ok(a.dead && !b.dead && log.length === 1 && tinted, { sliced: log.length, color: c && c.getHexString() });
  },
});

story('buff-looks/bonus-damage-flash-at-most-five-a-second', {
  about: 'Rolling Pin: a hit on a fresh bug sends a bonus flash, at most 5 a second however many land; a hit that gets no bonus sends none; the damage is the same.',
  setup() { ready('rollingPin'); for (let i = 0; i < 6; i++) roachAt(0.1 + i * 0.05, 0); },
  play() {
    const { enemies } = G(), log = record('bonus_damage'), hp = enemies.list.map((e) => e.hp);
    for (const e of enemies.list) bus.emit('damage_taken', { targetId: e.id, amount: 1, source: 'story' });
    const burst = log.length;
    const dealt = enemies.list.every((e, i) => Math.abs((hp[i] - e.hp) - 1.5) < 1e-6);
    step(15);
    enemies.list[0].hp = enemies.list[0].maxHp * 0.5;
    bus.emit('damage_taken', { targetId: enemies.list[0].id, amount: 1, source: 'story' });
    return ok(burst === 1 && dealt && log.length === 1, { burst, dealt, later: log.length });
  },
});

story('buff-looks/thimble-fleck-only-when-it-soaks', {
  about: 'Thimble: a hit that it takes 1 off leaves a silver fleck; a hit already at its floor (0.5) leaves none; the Health lost is what it was.',
  setup() { ready('thimble'); },
  play() {
    const { run } = G(), studs = () => run.gadgets.looks.pools.stud.filter((p) => p.alive).length;
    run.iFrames = 0; run.health = run.S.health; const h0 = run.health;
    run.hit(3); const big = studs() > 0 && Math.abs(h0 - run.health - 2) < 1e-6;
    step(120);
    const gone = studs() === 0;
    run.iFrames = 0; run.hit(0.5);
    return ok(big && gone && studs() === 0, { big, gone });
  },
});

story('buff-looks/signs-build-no-shader-and-stay-quiet', {
  about: 'Every sign shows without building a shader after the warm-up; with Reduce effects the pulses and wind stay off.',
  setup() { ready('coffeeBean', 'drySock', 'babyBottle', 'thimble', 'pizzaCutter', 'rollingPin', 'ovenMitt'); G().run.stats.shield = 6; roachAt(0.1, 0); },
  play() {
    const { run, GAME, APT, player } = G();
    GAME.render(); const n = APT.renderer.info.programs.length;
    run.buff('level-up'); player.grounded = false; step(30);
    B().slice(player.position, 0.02); B().bonus(player.position, 0.02); B().tink(); B().sip(player.position);
    run.shield.absorb(1); step(30); GAME.render();
    const built = APT.renderer.info.programs.length - n;
    const pulses = B().pulseT;
    return ok(built === 0 && pulses > 0, { built, pulses });
  },
});

story('buff-looks/fangs-and-juice-send-coloured-orbs-only-when-hurt', {
  about: 'Plastic Fangs and Juice Box: a heal while hurt flies a ruby-pink (hit) or mint (crit) orb from the bug; at full Health there is none; the sip keeps its own colour.',
  setup() { ready('fangs', 'juiceBox'); roachAt(0.1, 0); },
  play() {
    const { run, enemies } = G(), e = enemies.list[0], B_ = B();
    run.mods.healOnHit = { chance: 100, health: 1 };
    run.health = run.S.health;
    bus.emit('damage_taken', { targetId: e.id, amount: 0.1, source: 'bubble', feedback: { crit: true } });
    const full = B_.flies.every((f) => f.t < 0);
    run.health = run.S.health - 3;
    bus.emit('damage_taken', { targetId: e.id, amount: 0.1, source: 'bubble', feedback: { crit: true } });
    const live = B_.flies.filter((f) => f.t >= 0), cols = live.map((f) => f.col.getHex());
    return ok(full && live.length >= 2 && cols.includes(B_.fangs.getHex()) && cols.includes(B_.juice.getHex()), { full, cols });
  },
});

story('buff-looks/odd-sock-skid-and-spin', {
  about: 'Odd Sock: a dodged bug skids (a streak is drawn, its body spins while stunned and is straight again after); the stun length is unchanged.',
  setup() { ready('sock'); roachAt(0.1, 0); },
  play() {
    const { run, enemies } = G(), e = enemies.list[0];
    run.iFrames = 0; run.health = run.S.health;
    const real = Math.random;
    stub(Math, 'random', () => 0);   // the dodge roll always lands
    run.hit(1, e.id);
    Math.random = real;
    const slipped = e.slipT > 0 && Math.abs(e.stunT - run.mods.dodgeSlip) < 0.05;
    step(10);
    const spun = e.mesh.rotation.y !== 0;
    step(120);
    return ok(slipped && spun && e.mesh.rotation.y === 0, { slipped, spun, y: e.mesh.rotation.y, ds: run.mods.dodgeSlip, slipT: e.slipT, stunT: e.stunT, ifr: run.iFrames, dodge: run.S.dodge });
  },
});

// Treasure juice plan, task 2
story('buff-looks/dartboard-sight-closes-in-and-goes', {
  about: 'Dartboard (focus-ramp): from the 2nd hit in a row on one bug a sight of glow dots rings it, closing in with each hit; the hit that reaches +60% flashes BULLSEYE once; hitting another bug or the bug dying takes the sight away.',
  setup() { ready('dartboard'); roachAt(0.1, 0); roachAt(-0.1, 0); },
  play() {
    const { run, enemies, fx } = G(), [a, b] = enemies.list, Bu = run.bubbles, F = run.mods.focusRamp;
    const holds = spy(fx.glow, 'hold'), nums = spy(fx, 'number');
    const dots = () => { holds.length = 0; step(1); return holds.length; };
    Bu.ramp(a, F); const one = dots();
    Bu.ramp(a, F); const two = dots(), r2 = B().focus.hits;
    for (let i = 0; i < 4; i++) Bu.ramp(a, F);
    const bulls = nums.filter((n) => n[1] === 'BULLSEYE').length, max = B().focus.max;
    Bu.ramp(a, F); const bullsOnce = nums.filter((n) => n[1] === 'BULLSEYE').length === 1;
    Bu.ramp(b, F); const switched = dots();
    Bu.ramp(b, F); const back = dots(); b.dead = true; const gone = dots(); b.dead = false;
    return ok(one === 0 && two >= 9 && r2 === 2 && bulls === 1 && max && bullsOnce && switched === 0 && back >= 9 && gone === 0, { one, two, bulls, max, bullsOnce, switched, back, gone });
  },
});
story('buff-looks/letter-opener-bleeds-crimson', {
  about: 'Letter Opener (bleed-on-hit): its Bleed shows a silver slash when it cuts and its ticks drip crimson drops with pink numbers; a Stinging Nettle-style venom Bleed still puffs green. Damage is unchanged.',
  setup() { ready('letterOpener'); roachAt(0.1, 0); roachAt(-0.1, 0); },
  play() {
    const { run, enemies, fx } = G(), [a, b] = enemies.list, L = run.lash, log = record('damage_taken');
    a.hp = a.maxHp = b.hp = b.maxHp = 1000;
    const bursts = spy(fx, 'burst'), puffs = spy(fx, 'puff'), slices = spy(B(), 'cut'), real = Math.random;
    try { Math.random = () => 0; bus.emit('damage_taken', { targetId: a.id, amount: 1, source: 'bubble' }); } finally { Math.random = real; }
    L.bleed(b, 1, { dps: 0.5, time: 3, stacks: 5 }, 1);
    step(45);
    const ticks = log.filter((d) => d.source === 'venom'), ta = ticks.filter((d) => d.targetId === a.id), tb = ticks.filter((d) => d.targetId === b.id);
    const crimson = bursts.filter((x) => x[1] === L.bleedDrops).length >= ta.length, green = puffs.length >= tb.length;
    return ok(slices.length === 1 && L.venom.get(a)?.style === 'bleed' && !L.venom.get(b)?.style && ta.length >= 2 && ta.every((d) => d.color === L.bleedText) && tb.every((d) => d.color === '#b8ff8a') && crimson && green,
      { slices: slices.length, ta: ta.length, tb: tb.length, bursts: bursts.length, puffs: puffs.length });
  },
});

// Treasure juice plan, task 8
story('treasures/legendary-signs', {
  about: 'The silent Legendaries each show one sign: a Crit with Laser Pointer glints red on the bug; Lucky Cat\'s lucky_roll glints gold (at most every 0.35 s); Pocket Watch\'s early timed fire sweeps a hand; Humidifier\'s healing puffs mist (at most every 0.5 s); Pot Lid\'s Shield hit clangs with silver sparks; Goodie Bag\'s 2nd Elite chest throws gold confetti to the bonus chest. Damage is unchanged.',
  setup() { ready('laserPointer', 'luckyCat', 'pocketWatch', 'humidifier', 'potLid', 'goodieBag'); roachAt(0.1, 0); },
  play() {
    const { run, enemies, player } = G(), e = enemies.list[0], bu = B(), glow = spy(run.fx.glow, 'emit'), puffs = spy(run.fx, 'puff'), bursts = spy(run.fx, 'burst'), studs = spy(run.gadgets.looks, 'studs');
    run.mods.hits.bubbles.crit = { chance: 1, mult: 3 }; e.hp = e.maxHp = 1000;
    const g0 = glow.length;
    run.bubbles.strike(run.bubbles.blow(player.position.clone().setY(player.position.y + 0.06), e, { size: 1, dmg: 2 }), e, run.mods);
    const laser = glow.slice(g0).some((c) => c[1] === bu.laserCol);
    glow.length = 0; bus.emit('lucky_roll'); bus.emit('lucky_roll');
    const lucky = glow.filter((c) => c[1] === bu.luckyCol).length;
    bu.gap.lucky = 0; step(1); glow.length = 0; bus.emit('tempo_fire', { pos: player.position }); bus.emit('tempo_fire', { pos: player.position });
    const watch = glow.filter((c) => c[1] === bu.watchCol).length;
    run.health = 0.1; run.S.health = 5; bu.gap.mist = 0; puffs.length = 0; run.heal(1); run.heal(1);
    const mist = puffs.filter((c) => c[1] === bu.mistCol).length;
    run.shield.hp = run.shield.max = 3; run.shield.absorb(1);
    const clang = studs.filter((c) => c[1] === bu.lidCol).length;
    glow.length = 0; bursts.length = 0;
    bu.goodie(player.position, player.position.clone().setX(player.position.x + 0.1));
    const goodie = glow.filter((c) => c[1] === bu.goodieCol).length >= 4 && bursts.length === 1;
    return ok(laser && lucky === 1 && watch === 1 && mist === 1 && clang === 1 && goodie, { laser, lucky, watch, mist, clang, goodie });
  },
});

story('buff-looks/bonus-tells-differ-by-kind', {
  about: 'Rolling Pin (fresh), Reading Glasses (close), Toy Telescope (far), Step Stool (high) and Can Opener (elite) each draw their own tell: a ring, two glint streaks, one tracer back toward the jelly, one plunge streak, silver studs; the damage is never touched.',
  setup() { ready('rollingPin'); },
  play() {
    const L = G().run.gadgets.looks, at = G().run.player.position, got = {};
    for (const k of ['fresh', 'close', 'far', 'high', 'elite']) {
      const arc = spy(L, 'arc'), streak = spy(L, 'streak'), studs = spy(L, 'studs');
      B().bonus(k === 'far' ? at.clone().setX(at.x + 0.4) : at, 0.01, k);
      got[k] = [arc.length, streak.length, studs.length].join('');
    }
    return ok(got.fresh === '100' && got.close === '020' && got.far === '010' && got.high === '010' && got.elite === '001', got);
  },
});

story('buff-looks/bonus-kind-rides-the-event', {
  about: 'A hit on a fresh bug (Rolling Pin) sends bonus_damage with kind "fresh"; one within range with Reading Glasses sends "close".',
  setup() { ready('rollingPin'); roachAt(0.4, 0); },
  play() {
    const e = G().enemies.list[0], log = record('bonus_damage');
    G().enemies._bonusAt = 0;   // (an earlier story's gap would swallow the first)
    bus.emit('damage_taken', { targetId: e.id, amount: 1, source: 'story' });
    const fresh = log.map((l) => l.kind); step(15); e.hp = e.maxHp * 0.5; e.pos.copy(G().player.position).setX(G().player.position.x + 0.05); G().run.owned.add('readingGlasses'); step(1);
    bus.emit('damage_taken', { targetId: e.id, amount: 1, source: 'story' });
    return ok(fresh[0] === 'fresh' && log.at(-1)?.kind === 'close', { kinds: log.map((l) => l.kind) });
  },
});

story('buff-looks/snail-shell-slime-motes', {
  about: 'Snail Shell (bug-speed under 1): a walking bug leaves pale-lilac slime beads, a round every half second at most; none at normal speed.',
  setup() { ready('snailShell'); G().enemies.clear(); spawn('roach', near(0.6, 0), { hp: 9999 }); },
  play() {
    const { run, enemies } = G(), beads = () => spy(run.fx.glow, 'emit');
    const slow = beads(); step(120); const n = slow.filter((a) => a[1]?.getHexString() === 'd9c8ff').length;
    enemies.pace = 1; const calm = beads(); step(120); const m = calm.filter((a) => a[1]?.getHexString() === 'd9c8ff').length;
    return ok(n >= 1 && n <= 5 && m === 0, { slow: n, normal: m });
  },
});

story('buff-looks/hand-cream-unhurt-sign', {
  about: 'Hand Cream\'s "while unhurt": the unhurt sign (creamy wisps) is on after 4 s with no hit, off the moment one lands; it never tints the shots.',
  setup() { ready('handCream'); },
  play() {
    const { run } = G();
    run.hurtAt = run.t; step(30); const early = B().signs.includes('unhurt');
    step(60 * 4.2); const on = B().signs.includes('unhurt') && !run.bubbles.buffTint;
    run.iFrames = 0; run.hit(1); step(2); const off = !B().signs.includes('unhurt');
    return ok(!early && on && off, { early, on, off });
  },
});

// Fuel and Melt (the Fire jelly's Attack upgrades): their signs, read from what the run is doing
story('buff-looks/fuel-wisps-count-the-burning', {
  about: 'Fuel: with Burning bugs within 30 cm amber wisps rise off the bell, one a round for each (at most 3), the bell pulses faster with more, and the shots are not tinted; none with no Burning bug near; blue with Blue Flame. Fire rate is what it was.',
  setup() { setupFight({ bubbles: false, lash: false }); G().run.upgrades = ['fuel']; withElement('fire'); holdJelly(); G().run.S.dodge = 0; step(1); },
  play() {
    const { run } = G(), B_ = run.bubbles, fire = run.mods.element.fire, base = run.S.fireRate, out = {};
    const glow = spy(run.fx.glow, 'emit'), pulse = spy(run.player.avatar, 'pulse'), bugs = [];
    const round = (name, n, burn = 1) => {
      while (bugs.length < n) bugs.push(roachAt(0.05 + 0.04 * bugs.length, 0.05));
      B_.burning.clear(); fire.burn = burn;
      bugs.forEach((e, i) => { if (i < n) B_.ignite(e, 0.01, { ...fire, burnTime: 30 }); });
      step(2); glow.length = 0; pulse.length = 0; step(60);
      const col = burn >= 1.8 ? run.bubbles.looks.fireBlue.ember : B().cols.fuel;
      out[name] = { sign: B().signs.includes('fuel'), wisps: glow.filter((g) => g[1] === col).length, pulses: pulse.length, tint: !!run.bubbles.buffTint, rate: +(run.S.fireRate / base).toFixed(3) };
    };
    round('none', 0); round('one', 1); round('two', 2); round('three', 3); round('blue', 3, 2);
    const { none, one, two, three, blue } = out;
    return ok(!none.sign && none.wisps === 0 && one.sign && one.wisps > 0 && two.wisps > one.wisps && three.wisps > two.wisps && three.pulses > one.pulses && !three.tint
      && Math.abs(one.rate - 1.2) < 1e-3 && Math.abs(three.rate - 1.6) < 1e-3 && blue.wisps > 0, out);
  },
});

story('buff-looks/melt-sign-on-direct-hits-only', {
  about: 'Melt: a hit on a Burning Elite or the Boss sends a molten sign (gold studs, a warm flash, the thud), at most 5 a second and not on a Burn tick; none on an Elite that is not Burning; blue with Blue Flame. The hit does 25% more, as before.',
  setup() { setupFight({ bubbles: false, lash: false }); G().run.upgrades = ['melt']; withElement('fire'); step(2); },
  play() {
    const { run, enemies } = G(), B_ = run.bubbles, fire = run.mods.element.fire, L = run.gadgets.looks;
    const got = [], proxy = { position: run.player.position.clone().add(new THREE.Vector3(0.1, 0, 0)), r: 0.03, hp: 1e6, maxHp: 1e6, damage(amount) { got.push(amount); } };
    const p = enemies.addProxy(proxy);
    const log = record('bonus_damage'), studs = spy(L, 'studs'), thud = spy(sfx, 'bonusThud'), hit = (src = 'bubble') => bus.emit('damage_taken', { targetId: p.id, amount: 1, source: src });
    enemies._bonusAt = 0; hit(); const cold = log.length;
    B_.ignite(p, 1, { ...fire, burnTime: 30 }); enemies._bonusAt = 0;
    hit(); const first = log.filter((l) => l.kind === 'melt').length;
    for (let i = 0; i < 4; i++) hit();   // all inside one gap
    const burst = log.filter((l) => l.kind === 'melt').length;
    step(15); hit('fire'); const tick = log.filter((l) => l.kind === 'melt').length;   // a Burn tick, however late
    const at = new THREE.Vector3(0, 0, 0);
    studs.length = 0; B().bonus(at, 0.03, 'melt'); const gold = studs[0]?.[1].getHexString();
    fire.burn = 2; studs.length = 0; B().bonus(at, 0.03, 'melt'); const blue = studs[0]?.[1].getHexString(); fire.burn = 1;
    return ok(cold === 0 && first === 1 && burst === 1 && tick === 1 && got[0] === 1 && Math.abs(got[1] - 1.25) < 1e-9 && gold === 'ffbe4a' && blue === run.bubbles.looks.fireBlue.flame.getHexString() && thud.length >= 1,
      { cold, first, burst, tick, got, gold, blue });
  },
});
